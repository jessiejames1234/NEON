// Cloudflare Pages Function: /api/coop
// Provides 100% firewall-proof HTTPS Co-op room management, reliable event relay,
// batched state sync, and native WebRTC P2P SDP/ICE signaling over D1.

const MEMBER_STALE_MS = 20000;
const EVENT_TTL_MS = 22000;
const ROOM_TTL_SECONDS = 28;
const MAX_PLAYERS = 4;

const JSON_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};

let schemaReadyPromise = null;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function cleanCode(value) {
  return String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
}

function cleanPeerId(value) {
  return String(value ?? "")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 48);
}

function cleanName(value, fallback = "OPERATIVE", maxLen = 20) {
  const cleaned = String(value ?? "")
    .trim()
    .replace(/[^a-zA-Z0-9 _\-']/g, "")
    .replace(/\s+/g, " ")
    .slice(0, maxLen);
  return cleaned || fallback;
}

function cleanMapId(value) {
  return value === "beach" ? "beach" : "orbital";
}

function cleanInt(value, min, max, fallback = min) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

async function ensureCoopSchema(db) {
  if (schemaReadyPromise) return schemaReadyPromise;
  schemaReadyPromise = (async () => {
    const alters = [
      "ALTER TABLE coop_rooms ADD COLUMN map_id TEXT NOT NULL DEFAULT 'orbital'",
      "ALTER TABLE coop_rooms ADD COLUMN host_id TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE coop_rooms ADD COLUMN started INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE coop_rooms ADD COLUMN snapshot_json TEXT NOT NULL DEFAULT ''",
    ];
    for (const sql of alters) {
      try { await db.prepare(sql).run(); } catch { /* column already exists */ }
    }
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS coop_members (
        room_code TEXT NOT NULL,
        peer_id TEXT NOT NULL,
        name TEXT NOT NULL,
        is_host INTEGER NOT NULL DEFAULT 0,
        ready INTEGER NOT NULL DEFAULT 0,
        slot INTEGER NOT NULL DEFAULT 0,
        kicked INTEGER NOT NULL DEFAULT 0,
        state_json TEXT NOT NULL DEFAULT '',
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (room_code, peer_id)
      )
    `).run();
    await db.prepare(`
      CREATE INDEX IF NOT EXISTS coop_members_room_idx
      ON coop_members(room_code, updated_at)
    `).run();
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS coop_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        room_code TEXT NOT NULL,
        sender_id TEXT NOT NULL,
        target_id TEXT NOT NULL DEFAULT '',
        payload_json TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )
    `).run();
    await db.prepare(`
      CREATE INDEX IF NOT EXISTS coop_events_room_id_idx
      ON coop_events(room_code, id)
    `).run();
  })().catch((err) => {
    schemaReadyPromise = null;
    throw err;
  });
  return schemaReadyPromise;
}

function formatRoster(rows) {
  return rows
    .filter((m) => !m.kicked)
    .sort((a, b) => Number(a.slot || 0) - Number(b.slot || 0))
    .map((m) => ({
      id: m.peer_id,
      name: m.name,
      isHost: Boolean(m.is_host),
      ready: Boolean(m.ready),
      slot: Number(m.slot || 0),
    }));
}

async function getActiveMembers(db, code, nowMs) {
  const staleCutoff = nowMs - MEMBER_STALE_MS;
  await db.prepare("DELETE FROM coop_members WHERE room_code = ?1 AND updated_at < ?2")
    .bind(code, staleCutoff)
    .run();
  const res = await db.prepare(`
    SELECT peer_id, name, is_host, ready, slot, kicked, state_json, updated_at
    FROM coop_members
    WHERE room_code = ?1
    ORDER BY slot ASC
  `).bind(code).all();
  return res.results ?? [];
}

async function getLatestEventId(db, code) {
  const row = await db.prepare("SELECT COALESCE(MAX(id), 0) AS max_id FROM coop_events WHERE room_code = ?1")
    .bind(code)
    .first();
  return Number(row?.max_id || 0);
}

function pickNextSlot(members) {
  const used = new Set(members.filter((m) => !m.kicked).map((m) => Number(m.slot || 0)));
  for (let s = 1; s < MAX_PLAYERS; s += 1) {
    if (!used.has(s)) return s;
  }
  return Math.min(MAX_PLAYERS - 1, members.length);
}

async function insertEvents(db, code, senderId, events, nowMs) {
  if (!Array.isArray(events) || events.length === 0) return;
  const statements = [];
  const limit = Math.min(events.length, 32);
  for (let i = 0; i < limit; i += 1) {
    const ev = events[i];
    if (!ev || typeof ev !== "object") continue;
    const targetId = cleanPeerId(ev._targetId || "");
    const payload = { ...ev };
    delete payload._targetId;
    const encoded = JSON.stringify(payload);
    if (encoded.length > 24000) continue;
    statements.push(
      db.prepare(`
        INSERT INTO coop_events (room_code, sender_id, target_id, payload_json, created_at)
        VALUES (?1, ?2, ?3, ?4, ?5)
      `).bind(code, senderId, targetId, encoded, nowMs)
    );
  }
  if (statements.length > 0) {
    await db.batch(statements);
  }
}

export async function onRequestPost({ request, env }) {
  const db = env.LEADERBOARD_DB;
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON body." }, 400);
  }

  try {
    await ensureCoopSchema(db);
  } catch (err) {
    console.error("Co-op schema init failed", err);
    return json({ error: "Co-op database unavailable." }, 500);
  }

  const action = String(body.action || "").trim().toLowerCase();
  const code = cleanCode(body.code);
  const peerId = cleanPeerId(body.peerId);
  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);

  if (code.length < 3 || peerId.length < 3) {
    return json({ error: "Invalid room code or peer ID." }, 400);
  }

  try {
    // -----------------------------------------------------------------------
    // 1) HOST: Create or re-claim a room cleanly in D1
    // -----------------------------------------------------------------------
    if (action === "host") {
      const name = cleanName(body.roomName, `OUTPOST-${code}`, 28);
      const hostName = cleanName(body.playerName, "HOST", 20);
      const mapId = cleanMapId(body.mapId);
      const roomCutoff = nowSec - ROOM_TTL_SECONDS;

      // Remove stale expired rooms & old events periodically
      await db.batch([
        db.prepare("DELETE FROM coop_rooms WHERE updated_at < ?1").bind(roomCutoff),
        db.prepare("DELETE FROM coop_events WHERE created_at < ?1").bind(nowMs - EVENT_TTL_MS),
        db.prepare("DELETE FROM coop_members WHERE room_code = ?1").bind(code),
        db.prepare("DELETE FROM coop_events WHERE room_code = ?1").bind(code),
        db.prepare(`
          INSERT INTO coop_rooms (code, name, host_name, host_id, map_id, player_count, max_players, wave, started, snapshot_json, updated_at)
          VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, 0, 0, '', ?7)
          ON CONFLICT(code) DO UPDATE SET
            name = excluded.name,
            host_name = excluded.host_name,
            host_id = excluded.host_id,
            map_id = excluded.map_id,
            player_count = 1,
            max_players = excluded.max_players,
            wave = 0,
            started = 0,
            snapshot_json = '',
            updated_at = excluded.updated_at
        `).bind(code, name, hostName, peerId, mapId, MAX_PLAYERS, nowSec),
        db.prepare(`
          INSERT INTO coop_members (room_code, peer_id, name, is_host, ready, slot, kicked, state_json, updated_at)
          VALUES (?1, ?2, ?3, 1, 1, 0, 0, '', ?4)
        `).bind(code, peerId, hostName, nowMs),
      ]);

      const lastEventId = await getLatestEventId(db, code);
      return json({
        ok: true,
        code,
        hostId: peerId,
        slot: 0,
        mapId,
        started: false,
        lastEventId,
        roster: [{ id: peerId, name: hostName, isHost: true, ready: true, slot: 0 }],
      });
    }

    // -----------------------------------------------------------------------
    // 2) JOIN: Instantly join an active room over HTTPS (100% firewall-proof!)
    // -----------------------------------------------------------------------
    if (action === "join") {
      const room = await db.prepare(`
        SELECT code, name, host_name, host_id, map_id, player_count, max_players, wave, started, snapshot_json, updated_at
        FROM coop_rooms
        WHERE code = ?1
      `).bind(code).first();

      if (!room || Number(room.updated_at || 0) < nowSec - ROOM_TTL_SECONDS) {
        return json({ error: `Room NEON-${code} is offline or no longer exists.` }, 404);
      }

      const members = await getActiveMembers(db, code, nowMs);
      const hostPresent = members.some((m) => m.is_host && !m.kicked);
      if (!hostPresent) {
        await db.prepare("DELETE FROM coop_rooms WHERE code = ?1").bind(code).run();
        return json({ error: `Host of NEON-${code} has disconnected.` }, 404);
      }

      const activeMembers = members.filter((m) => !m.kicked);
      const existing = activeMembers.find((m) => m.peer_id === peerId);
      const maxPlayers = cleanInt(room.max_players, 2, MAX_PLAYERS, MAX_PLAYERS);
      if (!existing && activeMembers.length >= maxPlayers) {
        return json({ error: `Room NEON-${code} is full (${maxPlayers}/${maxPlayers}).` }, 409);
      }

      const playerName = cleanName(body.playerName, "PLAYER", 20);
      const slot = existing ? Number(existing.slot || 1) : pickNextSlot(activeMembers);

      await db.prepare(`
        INSERT INTO coop_members (room_code, peer_id, name, is_host, ready, slot, kicked, state_json, updated_at)
        VALUES (?1, ?2, ?3, 0, 0, ?4, 0, '', ?5)
        ON CONFLICT(room_code, peer_id) DO UPDATE SET
          name = excluded.name,
          kicked = 0,
          updated_at = excluded.updated_at
      `).bind(code, peerId, playerName, slot, nowMs).run();

      const updatedMembers = await getActiveMembers(db, code, nowMs);
      const roster = formatRoster(updatedMembers);
      await db.prepare("UPDATE coop_rooms SET player_count = ?1 WHERE code = ?2")
        .bind(roster.length, code)
        .run();

      // Notify Host that this peer joined (triggers immediate snapshot & optional P2P upgrade!)
      await insertEvents(db, code, peerId, [{
        type: "peer-joined",
        id: peerId,
        name: playerName,
        slot,
        _targetId: room.host_id || "",
      }], nowMs);

      const lastEventId = await getLatestEventId(db, code);
      let snapshot = null;
      if (room.snapshot_json) {
        try { snapshot = JSON.parse(room.snapshot_json); } catch { snapshot = null; }
      }

      return json({
        ok: true,
        code,
        hostId: room.host_id || "",
        slot,
        mapId: cleanMapId(room.map_id),
        started: Boolean(room.started),
        wave: Number(room.wave || 0),
        lastEventId,
        roster,
        snapshot,
      });
    }

    // -----------------------------------------------------------------------
    // 3) LEAVE / KICK / READY / START: Fast atomic control mutations
    // -----------------------------------------------------------------------
    if (action === "leave") {
      const room = await db.prepare("SELECT host_id FROM coop_rooms WHERE code = ?1").bind(code).first();
      if (room && room.host_id === peerId) {
        await db.batch([
          db.prepare("DELETE FROM coop_rooms WHERE code = ?1").bind(code),
          db.prepare("DELETE FROM coop_members WHERE room_code = ?1").bind(code),
          db.prepare("DELETE FROM coop_events WHERE room_code = ?1").bind(code),
        ]);
      } else {
        await db.prepare("DELETE FROM coop_members WHERE room_code = ?1 AND peer_id = ?2")
          .bind(code, peerId)
          .run();
        const members = await getActiveMembers(db, code, nowMs);
        const roster = formatRoster(members);
        await db.prepare("UPDATE coop_rooms SET player_count = ?1 WHERE code = ?2")
          .bind(Math.max(1, roster.length), code)
          .run();
        await insertEvents(db, code, peerId, [{ type: "peer-left", id: peerId }], nowMs);
      }
      return json({ ok: true });
    }

    if (action === "ready") {
      const ready = body.ready ? 1 : 0;
      await db.prepare(`
        UPDATE coop_members SET ready = ?1, updated_at = ?2
        WHERE room_code = ?3 AND peer_id = ?4
      `).bind(ready, nowMs, code, peerId).run();
      const members = await getActiveMembers(db, code, nowMs);
      return json({ ok: true, roster: formatRoster(members) });
    }

    if (action === "kick") {
      const targetId = cleanPeerId(body.targetId);
      const room = await db.prepare("SELECT host_id FROM coop_rooms WHERE code = ?1").bind(code).first();
      if (!room || room.host_id !== peerId) return json({ error: "Host only." }, 403);
      if (targetId && targetId !== peerId) {
        await db.prepare("UPDATE coop_members SET kicked = 1, updated_at = ?1 WHERE room_code = ?2 AND peer_id = ?3")
          .bind(nowMs, code, targetId)
          .run();
        await insertEvents(db, code, peerId, [
          { type: "kicked", _targetId: targetId },
          { type: "peer-left", id: targetId },
        ], nowMs);
      }
      const members = await getActiveMembers(db, code, nowMs);
      const roster = formatRoster(members);
      await db.prepare("UPDATE coop_rooms SET player_count = ?1 WHERE code = ?2")
        .bind(Math.max(1, roster.length), code)
        .run();
      return json({ ok: true, roster });
    }

    if (action === "start") {
      const room = await db.prepare("SELECT host_id, map_id FROM coop_rooms WHERE code = ?1").bind(code).first();
      if (!room || room.host_id !== peerId) return json({ error: "Host only." }, 403);
      const mapId = cleanMapId(body.mapId || room.map_id);
      await db.prepare("UPDATE coop_rooms SET started = 1, map_id = ?1, updated_at = ?2 WHERE code = ?3")
        .bind(mapId, nowSec, code)
        .run();
      await insertEvents(db, code, peerId, [{ type: "match-start", mapId }], nowMs);
      return json({ ok: true, started: true, mapId });
    }

    // -----------------------------------------------------------------------
    // 4) SYNC: Single batched round-trip uploading state+events & pulling updates
    // -----------------------------------------------------------------------
    if (action === "sync") {
      const room = await db.prepare(`
        SELECT code, host_id, map_id, wave, started, snapshot_json, updated_at
        FROM coop_rooms
        WHERE code = ?1
      `).bind(code).first();

      if (!room || Number(room.updated_at || 0) < nowSec - ROOM_TTL_SECONDS) {
        return json({ ok: false, closed: true, error: "Room closed by host." }, 404);
      }

      const isHost = room.host_id === peerId;
      const me = await db.prepare(`
        SELECT kicked, slot FROM coop_members WHERE room_code = ?1 AND peer_id = ?2
      `).bind(code, peerId).first();

      if (me?.kicked) {
        await db.prepare("DELETE FROM coop_members WHERE room_code = ?1 AND peer_id = ?2")
          .bind(code, peerId)
          .run();
        return json({ ok: false, kicked: true });
      }
      if (!me) {
        return json({ ok: false, closed: true, error: "Removed from room." }, 404);
      }

      // Update sender heartbeat & optional playerState in 1 query
      if (body.playerState && typeof body.playerState === "object") {
        const stateStr = JSON.stringify(body.playerState);
        if (stateStr.length <= 4096) {
          await db.prepare(`
            UPDATE coop_members SET state_json = ?1, updated_at = ?2
            WHERE room_code = ?3 AND peer_id = ?4
          `).bind(stateStr, nowMs, code, peerId).run();
        }
      } else {
        await db.prepare(`
          UPDATE coop_members SET updated_at = ?1
          WHERE room_code = ?2 AND peer_id = ?3
        `).bind(nowMs, code, peerId).run();
      }

      // Insert any queued combat / signaling events
      if (Array.isArray(body.events) && body.events.length > 0) {
        await insertEvents(db, code, peerId, body.events, nowMs);
      }

      // Fetch active members & prune stale ones
      const members = await getActiveMembers(db, code, nowMs);
      if (!isHost && !members.some((m) => m.is_host && !m.kicked)) {
        return json({ ok: false, closed: true, error: "Host disconnected." }, 404);
      }
      const roster = formatRoster(members);

      // Host refreshes room metadata & enemy snapshot in 1 write!
      if (isHost) {
        const nextWave = typeof body.wave === "number"
          ? cleanInt(body.wave, 0, 50, Number(room.wave || 0))
          : Number(room.wave || 0);
        const snapStr = body.snapshot && typeof body.snapshot === "object"
          ? JSON.stringify(body.snapshot)
          : null;
        if (snapStr && snapStr.length <= 48000) {
          await db.prepare(`
            UPDATE coop_rooms
            SET player_count = ?1, wave = ?2, snapshot_json = ?3, updated_at = ?4
            WHERE code = ?5
          `).bind(roster.length, nextWave, snapStr, nowSec, code).run();
        } else {
          await db.prepare(`
            UPDATE coop_rooms
            SET player_count = ?1, wave = ?2, updated_at = ?3
            WHERE code = ?4
          `).bind(roster.length, nextWave, nowSec, code).run();
        }
        // Periodically prune expired events (>22s old) on Host ticks
        if (nowMs % 5 === 0) {
          await db.prepare("DELETE FROM coop_events WHERE room_code = ?1 AND created_at < ?2")
            .bind(code, nowMs - EVENT_TTL_MS)
            .run();
        }
      }

      // Read all events strictly newer than client's cursor addressed to everyone or to this peer
      const sinceId = Math.max(0, Math.floor(Number(body.sinceEventId) || 0));
      const evRes = await db.prepare(`
        SELECT id, sender_id, payload_json
        FROM coop_events
        WHERE room_code = ?1
          AND id > ?2
          AND sender_id != ?3
          AND (target_id = '' OR target_id = ?3)
        ORDER BY id ASC
        LIMIT 80
      `).bind(code, sinceId, peerId).all();

      const evRows = evRes.results ?? [];
      let lastEventId = sinceId;
      const events = [];
      for (const row of evRows) {
        const rid = Number(row.id || 0);
        if (rid > lastEventId) lastEventId = rid;
        try {
          const parsed = JSON.parse(row.payload_json);
          if (parsed && typeof parsed === "object") {
            if (!parsed.id) parsed.id = row.sender_id;
            events.push(parsed);
          }
        } catch { /* skip corrupt row */ }
      }

      // Collect latest states of all OTHER active players
      const playerStates = [];
      for (const m of members) {
        if (m.kicked || m.peer_id === peerId || !m.state_json) continue;
        try {
          const ps = JSON.parse(m.state_json);
          if (ps && typeof ps === "object") {
            ps.id = m.peer_id;
            playerStates.push(ps);
          }
        } catch { /* ignore */ }
      }

      // Include latest Host enemy snapshot for Clients (skip if client already uses direct P2P!)
      let snapshot = null;
      if (!isHost && !body.skipSnapshot && room.snapshot_json) {
        try { snapshot = JSON.parse(room.snapshot_json); } catch { snapshot = null; }
      }

      return json({
        ok: true,
        started: Boolean(room.started),
        mapId: cleanMapId(room.map_id),
        wave: Number(room.wave || 0),
        hostId: room.host_id || "",
        lastEventId,
        roster,
        playerStates,
        snapshot,
        events,
      });
    }

    return json({ error: "Unknown Co-op action." }, 400);
  } catch (err) {
    console.error("Co-op API error", action, err);
    return json({ error: "Co-op relay error." }, 500);
  }
}

export function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: { Allow: "POST, OPTIONS", "Cache-Control": "no-store" },
  });
}
