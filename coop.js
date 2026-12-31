// Peer-to-peer Co-op multiplayer module powered by PeerJS (WebRTC, $0 hosting).
// Loaded lazily only when the player clicks Host or Join so solo mode has zero overhead.

const PEER_PREFIX = "neon-outpost-coop-";
const PEERJS_CDN = "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js";
const MAX_PLAYERS = 4;

// Two fast primary STUN servers keep internet NAT traversal reliable without
// adding excessive STUN lookup latency on LAN / same-Wi-Fi connections.
const PEER_OPTIONS = {
  debug: 1,
  pingInterval: 5000,
  config: {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun.cloudflare.com:3478" },
    ],
    iceCandidatePoolSize: 2,
  },
};

const UNRELIABLE_DROP_TYPES = new Set(["player-state", "enemy-snapshot"]);
const MAX_BUFFERED_FOR_STATE = 65536;

let peerLoadPromise = null;

function loadPeerJS() {
  if (window.Peer) return Promise.resolve(window.Peer);
  if (peerLoadPromise) return peerLoadPromise;
  peerLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = PEERJS_CDN;
    script.async = true;
    script.onload = () => {
      if (window.Peer) resolve(window.Peer);
      else reject(new Error("PeerJS loaded without exposing Peer."));
    };
    script.onerror = () => {
      peerLoadPromise = null;
      reject(new Error("Could not load PeerJS from CDN. Check internet connection."));
    };
    document.head.appendChild(script);
  });
  return peerLoadPromise;
}

export function preloadPeerJS() {
  return loadPeerJS().catch(() => null);
}

export function normalizeRoomCode(value) {
  return String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .replace(/^NEON-?/, "")
    .slice(0, 6);
}

export function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function createCoopClient({ onStatus, onMessage, onPeerLeft, onRosterChange }) {
  let peer = null;
  let hostConn = null;
  let reconnectTimer = 0;
  let reconnectAttempts = 0;
  let helloRetryTimer = 0;
  const clientConns = new Map(); // peerId -> DataConnection
  const roster = new Map(); // peerId -> { id, name, isHost, ready, slot }
  const state = {
    mode: "solo", // "solo" | "host" | "client"
    code: "",
    localId: "",
    localName: "OPERATIVE",
    localSlot: 0,
    connected: false,
    signalingReady: false,
    started: false,
    localReady: false,
    mapId: "orbital",
  };

  function emitStatus(text, tone = "info") {
    onStatus?.(text, tone, { ...state, playerCount: roster.size || 1 });
  }

  function emitRoster() {
    onRosterChange?.(Array.from(roster.values()));
  }

  function nextFreeSlot() {
    const used = new Set();
    for (const member of roster.values()) {
      if (typeof member.slot === "number") used.add(member.slot);
    }
    for (let s = 1; s < MAX_PLAYERS; s += 1) {
      if (!used.has(s)) return s;
    }
    return Math.min(MAX_PLAYERS - 1, roster.size);
  }

  function safeSend(conn, payload) {
    if (!conn || !conn.open) return false;
    // Never let high-frequency snapshots congest the reliable DataChannel buffer.
    const msgType = payload?.type;
    if (UNRELIABLE_DROP_TYPES.has(msgType)) {
      const buffered = conn.dataChannel?.bufferedAmount ?? 0;
      if (buffered > MAX_BUFFERED_FOR_STATE) return false;
    }
    try {
      conn.send(payload);
      return true;
    } catch {
      return false;
    }
  }

  function sendTo(peerId, payload) {
    if (state.mode !== "host") return false;
    const conn = clientConns.get(peerId);
    if (!conn) return false;
    const stamped = payload && typeof payload === "object" && !payload.id && state.localId
      ? { ...payload, id: state.localId }
      : payload;
    return safeSend(conn, stamped);
  }

  function broadcast(payload, excludeId = "") {
    const stamped = payload && typeof payload === "object" && !payload.id && state.localId
      ? { ...payload, id: state.localId }
      : payload;
    if (state.mode === "host") {
      for (const [peerId, conn] of clientConns.entries()) {
        if (peerId === excludeId) continue;
        safeSend(conn, stamped);
      }
    } else if (state.mode === "client" && hostConn?.open) {
      safeSend(hostConn, stamped);
    }
  }

  function clearTimers() {
    if (reconnectTimer) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = 0;
    }
    if (helloRetryTimer) {
      window.clearInterval(helloRetryTimer);
      helloRetryTimer = 0;
    }
    reconnectAttempts = 0;
  }

  function scheduleHostReconnect(p) {
    if (state.mode !== "host" || !p || p.destroyed || reconnectTimer) return;
    const delay = Math.min(10000, 1500 * Math.pow(1.6, reconnectAttempts));
    reconnectAttempts += 1;
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = 0;
      if (state.mode !== "host" || !p || p.destroyed || !p.disconnected) return;
      console.info(`[CO-OP] HOST reconnecting signaling (attempt ${reconnectAttempts})...`);
      try {
        p.reconnect();
      } catch {
        scheduleHostReconnect(p);
      }
    }, delay);
  }

  function leave(reason = "Returned to Solo mode.") {
    clearTimers();
    try {
      for (const conn of clientConns.values()) conn.close();
      clientConns.clear();
      hostConn?.close();
      hostConn = null;
      peer?.destroy();
    } catch { /* ignore cleanup errors */ }
    peer = null;
    roster.clear();
    state.mode = "solo";
    state.code = "";
    state.localId = "";
    state.localSlot = 0;
    state.connected = false;
    state.signalingReady = false;
    state.started = false;
    state.localReady = false;
    state.mapId = "orbital";
    emitRoster();
    emitStatus(reason, "info");
  }

  function attachConnDebug(label, conn) {
    if (!conn) return;
    console.info(`[CO-OP] ${label} DataConnection created -> peer=${conn.peer}`);
    const hookPc = () => {
      const pc = conn.peerConnection;
      if (!pc || pc._coopLogged) return;
      pc._coopLogged = true;
      console.info(`[CO-OP] ${label} pc states: ice=${pc.iceConnectionState}, conn=${pc.connectionState}, gather=${pc.iceGatheringState}`);
      pc.addEventListener("iceconnectionstatechange", () => {
        console.info(`[CO-OP] ${label} iceConnectionState -> ${pc.iceConnectionState}`);
      });
      pc.addEventListener("connectionstatechange", () => {
        console.info(`[CO-OP] ${label} connectionState -> ${pc.connectionState}`);
      });
      pc.addEventListener("icecandidateerror", (ev) => {
        console.warn(`[CO-OP] ${label} icecandidateerror:`, ev?.errorCode, ev?.errorText, ev?.url);
      });
    };
    hookPc();
    window.setTimeout(hookPc, 250);
    window.setTimeout(hookPc, 1000);
    conn.on("open", () => console.info(`[CO-OP] ${label} DataConnection OPEN`));
    conn.on("close", () => console.info(`[CO-OP] ${label} DataConnection CLOSE`));
    conn.on("error", (err) => console.error(`[CO-OP] ${label} DataConnection ERROR:`, err));
  }

  function buildRosterPacket(extra = {}) {
    return {
      type: "roster",
      started: state.started,
      mapId: state.mapId,
      roster: Array.from(roster.values()),
      ...extra,
    };
  }

  function wireHostConnection(conn) {
    attachConnDebug(`HOST<-${conn.peer}`, conn);
    let registered = false;
    let closed = false;

    const ensureRegistered = () => {
      if (registered || closed) return true;
      if (clientConns.size >= MAX_PLAYERS - 1 && !clientConns.has(conn.peer)) {
        safeSend(conn, { type: "room-full" });
        window.setTimeout(() => { try { conn.close(); } catch {} }, 120);
        return false;
      }
      registered = true;
      clientConns.set(conn.peer, conn);
      if (!roster.has(conn.peer)) {
        roster.set(conn.peer, {
          id: conn.peer,
          name: "TEAMMATE",
          isHost: false,
          ready: false,
          slot: nextFreeSlot(),
        });
      }
      emitRoster();
      emitStatus(`HOSTING NEON-${state.code} (${roster.size}/${MAX_PLAYERS})`, "ok");
      return true;
    };

    conn.on("open", () => {
      ensureRegistered();
    });
    if (conn.open) ensureRegistered();

    conn.on("data", (data) => {
      if (!data || typeof data !== "object") return;
      if (!ensureRegistered()) return;

      if (data.type === "hello") {
        const prev = roster.get(conn.peer);
        const safeName = String(data.name || "TEAMMATE").trim().slice(0, 18) || "TEAMMATE";
        const slot = typeof prev?.slot === "number" ? prev.slot : nextFreeSlot();
        const alreadyWelcomed = Boolean(prev?.welcomed);
        roster.set(conn.peer, {
          id: conn.peer,
          name: safeName,
          isHost: false,
          ready: Boolean(prev?.ready),
          slot,
          welcomed: true,
        });
        emitRoster();
        emitStatus(`${safeName} joined NEON-${state.code} (${roster.size}/${MAX_PLAYERS})`, "ok");
        safeSend(conn, {
          type: "welcome",
          code: state.code,
          slot,
          started: state.started,
          mapId: state.mapId,
          roster: Array.from(roster.values()),
        });
        broadcast(buildRosterPacket(), conn.peer);
        if (!alreadyWelcomed) {
          onMessage?.({ type: "peer-joined", id: conn.peer, name: safeName, slot });
        }
        return;
      }

      if (data.type === "set-ready") {
        const entry = roster.get(conn.peer);
        if (entry) {
          entry.ready = Boolean(data.ready);
          emitRoster();
          broadcast(buildRosterPacket());
        }
        return;
      }

      // Relay player states & shot VFX to other clients
      if (data.type === "player-state" || data.type === "shot") {
        broadcast({ ...data, id: conn.peer }, conn.peer);
      }
      onMessage?.({ ...data, id: conn.peer });
    });

    const handleClose = () => {
      if (closed) return;
      closed = true;
      clientConns.delete(conn.peer);
      const removed = roster.get(conn.peer);
      roster.delete(conn.peer);
      emitRoster();
      onPeerLeft?.(conn.peer);
      broadcast({ type: "peer-left", id: conn.peer });
      broadcast(buildRosterPacket());
      if (state.mode === "host") {
        emitStatus(
          `${removed?.name || "Teammate"} left — NEON-${state.code} (${roster.size}/${MAX_PLAYERS})`,
          "info"
        );
      }
    };
    conn.on("close", handleClose);
    conn.on("error", handleClose);
  }

  async function hostRoom(playerName = "HOST", mapId = "orbital") {
    leave();
    emitStatus("Loading PeerJS...", "info");
    const Peer = await loadPeerJS();
    const code = generateRoomCode();
    const fullId = `${PEER_PREFIX}${code}`;
    state.localName = String(playerName || "HOST").trim().slice(0, 18) || "HOST";
    const safeMap = mapId === "beach" ? "beach" : "orbital";

    return new Promise((resolve, reject) => {
      let settled = false;
      const p = new Peer(fullId, PEER_OPTIONS);
      peer = p;
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        leave("Timed out creating Co-op room.");
        reject(new Error("Timed out creating room."));
      }, 18000);

      p.on("open", (id) => {
        window.clearTimeout(timer);
        if (reconnectTimer) {
          window.clearTimeout(reconnectTimer);
          reconnectTimer = 0;
        }
        reconnectAttempts = 0;
        state.signalingReady = true;
        console.info(`[CO-OP] HOST peer OPEN -> id=${id}`);
        if (!settled) {
          settled = true;
          state.mode = "host";
          state.code = code;
          state.localId = id;
          state.localSlot = 0;
          state.connected = true;
          state.started = false;
          state.localReady = true;
          state.mapId = safeMap;
          roster.set(id, { id, name: state.localName, isHost: true, ready: true, slot: 0 });
          emitRoster();
          emitStatus(`HOSTING NEON-${code} (1/${MAX_PLAYERS})`, "ok");
          resolve(code);
        } else {
          emitStatus(`HOSTING NEON-${state.code} (${roster.size}/${MAX_PLAYERS})`, "ok");
        }
      });

      p.on("connection", (conn) => {
        console.info(`[CO-OP] HOST received incoming connection from ${conn.peer}`);
        wireHostConnection(conn);
      });

      p.on("disconnected", () => {
        state.signalingReady = false;
        console.warn(`[CO-OP] HOST disconnected from PeerJS signaling — scheduling reconnect`);
        scheduleHostReconnect(p);
      });

      p.on("error", (err) => {
        console.error(`[CO-OP] HOST peer ERROR:`, err?.type, err);
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          const msg = err?.type === "unavailable-id"
            ? "Room code busy — try hosting again."
            : `Co-op error: ${err?.message || err?.type || "connection failed"}`;
          leave(msg);
          reject(new Error(msg));
          return;
        }
        // After hosting is active, transient network/socket errors should NOT kick players;
        // trigger signaling reconnect while keeping live WebRTC DataChannels alive!
        if (err?.type === "network" || err?.type === "server-error" || err?.type === "socket-error" || err?.type === "disconnected") {
          state.signalingReady = false;
          scheduleHostReconnect(p);
        }
      });
    });
  }

  async function joinRoom(rawCode, playerName = "PLAYER") {
    const code = normalizeRoomCode(rawCode);
    if (code.length < 3) throw new Error("Enter a valid room code (e.g. ABCD).");
    leave();
    emitStatus(`Connecting to NEON-${code}...`, "info");
    const Peer = await loadPeerJS();
    state.localName = String(playerName || "PLAYER").trim().slice(0, 18) || "PLAYER";

    return new Promise((resolve, reject) => {
      const p = new Peer(undefined, PEER_OPTIONS);
      peer = p;
      let settled = false;
      let welcomed = false;
      let stage = "signaling";
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        const msg = stage === "signaling"
          ? "Could not reach PeerJS signaling server."
          : stage === "handshake"
            ? `Connected to NEON-${code} but host did not finish handshake.`
            : `Host NEON-${code} did not respond (host may have closed or firewall blocked WebRTC).`;
        console.warn(`[CO-OP] CLIENT join TIMEOUT at stage=${stage} target=${PEER_PREFIX}${code}`);
        leave(msg);
        reject(new Error(msg));
      }, 16000);

      p.on("open", (id) => {
        state.localId = id;
        state.signalingReady = true;
        stage = "peer-connect";
        console.info(`[CO-OP] CLIENT peer OPEN -> id=${id}, connecting to ${PEER_PREFIX}${code}`);
        emitStatus(`Connecting to host NEON-${code}...`, "info");
        // RELIABLE ordered channel guarantees handshakes, hits, kills, and match-start never drop!
        const conn = p.connect(`${PEER_PREFIX}${code}`, { reliable: true, serialization: "json" });
        hostConn = conn;
        attachConnDebug(`CLIENT->${PEER_PREFIX}${code}`, conn);

        const sendHello = () => {
          if (welcomed || !conn.open) return;
          safeSend(conn, { type: "hello", name: state.localName });
        };

        conn.on("open", () => {
          stage = "handshake";
          state.mode = "client";
          state.code = code;
          state.connected = true;
          emitStatus(`Connected to NEON-${code} — handshaking...`, "info");
          sendHello();
          if (helloRetryTimer) window.clearInterval(helloRetryTimer);
          helloRetryTimer = window.setInterval(sendHello, 1100);
        });

        conn.on("data", (data) => {
          if (!data || typeof data !== "object") return;
          if (data.type === "room-full") {
            if (!settled) {
              settled = true;
              window.clearTimeout(timer);
              reject(new Error(`Room NEON-${code} is full (${MAX_PLAYERS}/${MAX_PLAYERS}).`));
            }
            leave(`Room NEON-${code} is full (${MAX_PLAYERS}/${MAX_PLAYERS}).`);
            return;
          }
          if (data.type === "kicked") {
            leave("You were kicked by the host.");
            onMessage?.({ type: "kicked" });
            return;
          }
          if (data.type === "match-start") {
            state.started = true;
            if (data.mapId) state.mapId = data.mapId === "beach" ? "beach" : "orbital";
            emitRoster();
            onMessage?.({ type: "match-start", mapId: state.mapId });
            return;
          }
          if (data.type === "welcome" || data.type === "roster") {
            if (data.type === "welcome") {
              welcomed = true;
              if (helloRetryTimer) {
                window.clearInterval(helloRetryTimer);
                helloRetryTimer = 0;
              }
              if (typeof data.slot === "number") state.localSlot = data.slot;
            }
            if (typeof data.started === "boolean") state.started = data.started;
            if (data.mapId) {
              state.mapId = data.mapId === "beach" ? "beach" : "orbital";
              onMessage?.({ type: "map-sync", mapId: state.mapId });
            }
            roster.clear();
            (data.roster || []).forEach((m) => {
              roster.set(m.id, m);
              if (m.id === state.localId && typeof m.slot === "number") state.localSlot = m.slot;
            });
            emitRoster();
            emitStatus(`JOINED NEON-${code} (${roster.size}/${MAX_PLAYERS})`, "ok");
            if (!settled && data.type === "welcome") {
              settled = true;
              window.clearTimeout(timer);
              onMessage?.({ type: "welcome-ready", started: state.started, mapId: state.mapId, slot: state.localSlot });
              resolve(code);
            }
            return;
          }
          if (data.type === "peer-left") {
            roster.delete(data.id);
            emitRoster();
            onPeerLeft?.(data.id);
            return;
          }
          onMessage?.(data);
        });

        const handleDisconnect = () => {
          if (!settled) {
            settled = true;
            window.clearTimeout(timer);
            const msg = `Could not connect to room NEON-${code}.`;
            leave(msg);
            reject(new Error(msg));
            return;
          }
          leave("Disconnected from Co-op host.");
          onMessage?.({ type: "host-disconnected" });
        };
        conn.on("close", handleDisconnect);
        conn.on("error", handleDisconnect);
      });

      p.on("error", (err) => {
        console.error(`[CO-OP] CLIENT peer ERROR:`, err?.type, err);
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          const msg = err?.type === "peer-unavailable"
            ? `Room NEON-${code} is offline or no longer exists.`
            : `Could not join NEON-${code}: ${err?.type || err?.message || "error"}`;
          leave(msg);
          reject(new Error(msg));
        }
      });
    });
  }

  function setReady(ready) {
    if (state.mode !== "client" || !hostConn?.open) return;
    state.localReady = Boolean(ready);
    safeSend(hostConn, { type: "set-ready", ready: state.localReady });
    const self = roster.get(state.localId);
    if (self) self.ready = state.localReady;
    emitRoster();
  }

  function kickPeer(peerId) {
    if (state.mode !== "host") return;
    const conn = clientConns.get(peerId);
    if (!conn) return;
    safeSend(conn, { type: "kicked" });
    window.setTimeout(() => {
      try { conn.close(); } catch { /* ignore */ }
    }, 120);
  }

  function startMatch() {
    if (state.mode !== "host") return false;
    state.started = true;
    emitRoster();
    broadcast({ type: "match-start", mapId: state.mapId });
    broadcast(buildRosterPacket());
    return true;
  }

  function allNonHostReady() {
    for (const member of roster.values()) {
      if (!member.isHost && !member.ready) return false;
    }
    return true;
  }

  return {
    state,
    hostRoom,
    joinRoom,
    leave,
    sendTo,
    broadcast,
    setReady,
    kickPeer,
    startMatch,
    allNonHostReady,
    getRoster: () => Array.from(roster.values()),
    isSignalingHealthy: () => Boolean(state.signalingReady && peer && !peer.destroyed && !peer.disconnected),
    isHost: () => state.mode === "host" && state.connected,
    isClient: () => state.mode === "client" && state.connected,
    isActive: () => state.mode !== "solo" && state.connected,
  };
}
