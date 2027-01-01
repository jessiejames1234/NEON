const ROOM_TTL_SECONDS = 28;

const JSON_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function cleanCode(value) {
  return String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
}

function cleanText(value, fallback, maxLen = 28) {
  const cleaned = String(value ?? "")
    .trim()
    .replace(/[^a-zA-Z0-9 _\-]/g, "")
    .replace(/\s+/g, " ")
    .slice(0, maxLen);
  return cleaned || fallback;
}

function cleanInt(value, min, max, fallback = min) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(num)));
}

async function ensureRoomMapColumn(db) {
  try {
    await db.prepare("ALTER TABLE coop_rooms ADD COLUMN map_id TEXT NOT NULL DEFAULT 'orbital'").run();
  } catch { /* column already exists */ }
  try {
    await db.prepare("ALTER TABLE coop_rooms ADD COLUMN started INTEGER NOT NULL DEFAULT 0").run();
  } catch { /* column already exists */ }
}

export async function onRequestGet({ env }) {
  try {
    await ensureRoomMapColumn(env.LEADERBOARD_DB);
    const cutoff = Math.floor(Date.now() / 1000) - ROOM_TTL_SECONDS;
    await env.LEADERBOARD_DB.prepare("DELETE FROM coop_rooms WHERE updated_at < ?1").bind(cutoff).run();
    const result = await env.LEADERBOARD_DB.prepare(`
      SELECT code, name, host_name, map_id, player_count, max_players, wave, started, updated_at
      FROM coop_rooms
      WHERE updated_at >= ?1
      ORDER BY updated_at DESC
      LIMIT 50
    `).bind(cutoff).all();
    const rooms = (result.results ?? []).map((room) => {
      const count = Number(room.player_count || 1);
      const max = Number(room.max_players || 4);
      const isOngoing = Boolean(room.started) || Number(room.wave || 0) > 0;
      const status = count >= max ? "FULL" : isOngoing ? "ONGOING" : "READY";
      const map_id = room.map_id === "beach" ? "beach" : "orbital";
      return { ...room, map_id, status };
    });
    return json({ rooms });
  } catch (error) {
    console.error("Unable to list coop rooms", error);
    return json({ rooms: [], error: "Server list unavailable." }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON request." }, 400);
  }

  const code = cleanCode(body.code);
  if (code.length < 3) return json({ error: "Invalid room code." }, 400);

  if (body.action === "delete") {
    try {
      await env.LEADERBOARD_DB.prepare("DELETE FROM coop_rooms WHERE code = ?1").bind(code).run();
      return json({ success: true });
    } catch (error) {
      console.error("Unable to delete coop room", error);
      return json({ error: "Could not remove room." }, 500);
    }
  }

  const name = cleanText(body.name, `OUTPOST-${code}`, 28);
  const hostName = cleanText(body.hostName, "HOST", 20);
  const mapId = body.mapId === "beach" ? "beach" : "orbital";
  const playerCount = cleanInt(body.playerCount, 1, 4, 1);
  const maxPlayers = cleanInt(body.maxPlayers, 2, 4, 4);
  const wave = cleanInt(body.wave, 0, 50, 0);
  const now = Math.floor(Date.now() / 1000);

  try {
    await ensureRoomMapColumn(env.LEADERBOARD_DB);
    await env.LEADERBOARD_DB.prepare(`
      INSERT INTO coop_rooms (code, name, host_name, map_id, player_count, max_players, wave, updated_at)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
      ON CONFLICT(code) DO UPDATE SET
        name = excluded.name,
        host_name = excluded.host_name,
        map_id = excluded.map_id,
        player_count = excluded.player_count,
        max_players = excluded.max_players,
        wave = excluded.wave,
        updated_at = excluded.updated_at
    `).bind(code, name, hostName, mapId, playerCount, maxPlayers, wave, now).run();
    return json({ success: true, code });
  } catch (error) {
    console.error("Unable to save coop room", error);
    return json({ error: "Could not register room." }, 500);
  }
}

export async function onRequestDelete({ request, env }) {
  const url = new URL(request.url);
  const code = cleanCode(url.searchParams.get("code"));
  if (code.length < 3) return json({ error: "Invalid room code." }, 400);
  try {
    await env.LEADERBOARD_DB.prepare("DELETE FROM coop_rooms WHERE code = ?1").bind(code).run();
    return json({ success: true });
  } catch (error) {
    console.error("Unable to delete coop room", error);
    return json({ error: "Could not remove room." }, 500);
  }
}

export function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: { Allow: "GET, POST, DELETE, OPTIONS", "Cache-Control": "no-store" },
  });
}
