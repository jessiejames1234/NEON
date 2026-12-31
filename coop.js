// Peer-to-peer Co-op multiplayer module powered by PeerJS (WebRTC, $0 hosting).
// Loaded lazily only when the player clicks Host or Join so solo mode has zero overhead.

const PEER_PREFIX = "neon-outpost-coop-";
const PEERJS_CDN = "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js";
const MAX_PLAYERS = 4;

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
  const clientConns = new Map(); // peerId -> DataConnection
  const roster = new Map(); // peerId -> { id, name, isHost }
  const state = {
    mode: "solo", // "solo" | "host" | "client"
    code: "",
    localId: "",
    localName: "OPERATIVE",
    connected: false,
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

  function broadcast(payload, excludeId = "") {
    const stamped = payload && typeof payload === "object" && !payload.id && state.localId
      ? { ...payload, id: state.localId }
      : payload;
    if (state.mode === "host") {
      for (const [peerId, conn] of clientConns.entries()) {
        if (peerId === excludeId || !conn?.open) continue;
        try { conn.send(stamped); } catch { /* ignore dropped frame */ }
      }
    } else if (state.mode === "client" && hostConn?.open) {
      try { hostConn.send(stamped); } catch { /* ignore dropped frame */ }
    }
  }

  function leave(reason = "Returned to Solo mode.") {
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
    state.connected = false;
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
      console.info(`[CO-OP] ${label} pc states: ice=${pc.iceConnectionState}, conn=${pc.connectionState}, gather=${pc.iceGatheringState}, sig=${pc.signalingState}`);
      pc.addEventListener("iceconnectionstatechange", () => {
        console.info(`[CO-OP] ${label} iceConnectionState -> ${pc.iceConnectionState}`);
      });
      pc.addEventListener("connectionstatechange", () => {
        console.info(`[CO-OP] ${label} connectionState -> ${pc.connectionState}`);
      });
      pc.addEventListener("icegatheringstatechange", () => {
        console.info(`[CO-OP] ${label} iceGatheringState -> ${pc.iceGatheringState}`);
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

  function wireHostConnection(conn) {
    attachConnDebug(`HOST<-${conn.peer}`, conn);
    conn.on("open", () => {
      if (clientConns.size >= MAX_PLAYERS - 1) {
        try { conn.send({ type: "room-full" }); } catch { /* ignore */ }
        window.setTimeout(() => conn.close(), 120);
        return;
      }
      clientConns.set(conn.peer, conn);
      roster.set(conn.peer, { id: conn.peer, name: "TEAMMATE", isHost: false, ready: false });
      emitRoster();
      emitStatus(`HOSTING NEON-${state.code} (${roster.size}/${MAX_PLAYERS})`, "ok");
    });

    conn.on("data", (data) => {
      if (!data || typeof data !== "object") return;
      if (data.type === "hello") {
        const safeName = String(data.name || "TEAMMATE").trim().slice(0, 18) || "TEAMMATE";
        roster.set(conn.peer, { id: conn.peer, name: safeName, isHost: false, ready: false });
        emitRoster();
        emitStatus(`${safeName} joined NEON-${state.code} (${roster.size}/${MAX_PLAYERS})`, "ok");
        try {
          conn.send({
            type: "welcome",
            code: state.code,
            started: state.started,
            mapId: state.mapId,
            roster: Array.from(roster.values()),
          });
        } catch { /* ignore */ }
        broadcast({ type: "roster", started: state.started, mapId: state.mapId, roster: Array.from(roster.values()) }, conn.peer);
        onMessage?.({ type: "peer-joined", id: conn.peer, name: safeName });
        return;
      }
      if (data.type === "set-ready") {
        const entry = roster.get(conn.peer);
        if (entry) {
          entry.ready = Boolean(data.ready);
          emitRoster();
          broadcast({ type: "roster", started: state.started, roster: Array.from(roster.values()) });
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
      clientConns.delete(conn.peer);
      const removed = roster.get(conn.peer);
      roster.delete(conn.peer);
      emitRoster();
      onPeerLeft?.(conn.peer);
      broadcast({ type: "peer-left", id: conn.peer });
      broadcast({ type: "roster", started: state.started, roster: Array.from(roster.values()) });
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
      const p = new Peer(fullId, { debug: 1 });
      peer = p;
      const timer = window.setTimeout(() => {
        leave("Timed out creating Co-op room.");
        reject(new Error("Timed out creating room."));
      }, 18000);

      p.on("open", (id) => {
        window.clearTimeout(timer);
        console.info(`[CO-OP] HOST peer OPEN -> id=${id}`);
        state.mode = "host";
        state.code = code;
        state.localId = id;
        state.connected = true;
        state.started = false;
        state.localReady = true;
        state.mapId = safeMap;
        roster.set(id, { id, name: state.localName, isHost: true, ready: true });
        emitRoster();
        emitStatus(`HOSTING NEON-${code} (1/${MAX_PLAYERS})`, "ok");
        resolve(code);
      });

      p.on("connection", (conn) => {
        console.info(`[CO-OP] HOST received incoming connection from ${conn.peer}`);
        wireHostConnection(conn);
      });
      p.on("disconnected", () => {
        console.warn(`[CO-OP] HOST disconnected from PeerJS signaling`);
        if (state.mode === "host" && !p.destroyed) {
          try { p.reconnect(); } catch { /* ignore */ }
        }
      });

      p.on("error", (err) => {
        console.error(`[CO-OP] HOST peer ERROR:`, err?.type, err);
        window.clearTimeout(timer);
        const msg = err?.type === "unavailable-id"
          ? "Room code busy — try hosting again."
          : `Co-op error: ${err?.message || err?.type || "connection failed"}`;
        leave(msg);
        reject(new Error(msg));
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
      const p = new Peer(undefined, { debug: 1 });
      peer = p;
      let settled = false;
      let stage = "signaling";
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        const msg = stage === "signaling"
          ? "Could not reach PeerJS signaling server."
          : `Host NEON-${code} did not respond (try refreshing host).`;
        console.warn(`[CO-OP] CLIENT join TIMEOUT at stage=${stage} target=${PEER_PREFIX}${code}`);
        leave(msg);
        reject(new Error(msg));
      }, 15000);

      p.on("open", (id) => {
        state.localId = id;
        stage = "peer-connect";
        console.info(`[CO-OP] CLIENT peer OPEN -> id=${id}, connecting to ${PEER_PREFIX}${code}`);
        emitStatus(`Connecting to host NEON-${code}...`, "info");
        const conn = p.connect(`${PEER_PREFIX}${code}`, { reliable: false });
        hostConn = conn;
        attachConnDebug(`CLIENT->${PEER_PREFIX}${code}`, conn);

        conn.on("open", () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          state.mode = "client";
          state.code = code;
          state.connected = true;
          conn.send({ type: "hello", name: state.localName });
          emitStatus(`JOINED NEON-${code} — syncing...`, "ok");
          resolve(code);
        });

        conn.on("data", (data) => {
          if (!data || typeof data !== "object") return;
          if (data.type === "room-full") {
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
            if (typeof data.started === "boolean") state.started = data.started;
            if (data.mapId) {
              state.mapId = data.mapId === "beach" ? "beach" : "orbital";
              onMessage?.({ type: "map-sync", mapId: state.mapId });
            }
            roster.clear();
            (data.roster || []).forEach((m) => roster.set(m.id, m));
            emitRoster();
            emitStatus(`JOINED NEON-${code} (${roster.size}/${MAX_PLAYERS})`, "ok");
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
            reject(new Error(`Room NEON-${code} not found.`));
          }
          leave("Disconnected from Co-op host.");
        };
        conn.on("close", handleDisconnect);
        conn.on("error", handleDisconnect);
      });

      p.on("error", (err) => {
        console.error(`[CO-OP] CLIENT peer ERROR:`, err?.type, err);
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          const msg = `Could not join NEON-${code}: ${err?.type || err?.message || "error"}`;
          leave(msg);
          reject(new Error(msg));
        }
      });
    });
  }

  function setReady(ready) {
    if (state.mode !== "client" || !hostConn?.open) return;
    state.localReady = Boolean(ready);
    try { hostConn.send({ type: "set-ready", ready: state.localReady }); } catch { /* ignore */ }
    const self = roster.get(state.localId);
    if (self) self.ready = state.localReady;
    emitRoster();
  }

  function kickPeer(peerId) {
    if (state.mode !== "host") return;
    const conn = clientConns.get(peerId);
    if (!conn) return;
    try { conn.send({ type: "kicked" }); } catch { /* ignore */ }
    window.setTimeout(() => {
      try { conn.close(); } catch { /* ignore */ }
    }, 100);
  }

  function startMatch() {
    if (state.mode !== "host") return false;
    state.started = true;
    emitRoster();
    broadcast({ type: "match-start", mapId: state.mapId });
    broadcast({ type: "roster", started: true, mapId: state.mapId, roster: Array.from(roster.values()) });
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
    broadcast,
    setReady,
    kickPeer,
    startMatch,
    allNonHostReady,
    getRoster: () => Array.from(roster.values()),
    isHost: () => state.mode === "host" && state.connected,
    isClient: () => state.mode === "client" && state.connected,
    isActive: () => state.mode !== "solo" && state.connected,
  };
}
