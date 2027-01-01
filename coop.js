// Hybrid Co-op Multiplayer Module ($0 Cloudflare Pages + D1 HTTPS Relay + Native WebRTC P2P Upgrade)
// - Joining, Lobby, Ready, Kick, and Match-Start run over standard HTTPS (/api/coop),
//   so connecting NEVER fails behind Wi-Fi 6 routers, Android Chrome mDNS, mobile data, or firewalls.
// - Once joined, peers silently attempt a direct native RTCPeerConnection upgrade using /api/coop
//   for signaling (zero PeerJS CDN, zero 0.peerjs.com). If P2P opens, gameplay switches seamlessly
//   to 0ms direct DataChannel; if blocked by firewall/NAT, gameplay continues smoothly over HTTPS relay!

const MAX_PLAYERS = 4;
const COOP_API = "/api/coop";

const RTC_CONFIG = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ],
  iceCandidatePoolSize: 2,
};

const STATE_DROP_TYPES = new Set(["player-state", "enemy-snapshot"]);
const URGENT_EVENT_TYPES = new Set([
  "enemy-hit",
  "enemy-killed",
  "player-damage",
  "enemy-projectile",
  "ability-fx",
  "wave-clear",
  "match-start",
  "match-end",
  "rtc-offer",
  "rtc-answer",
]);
const MAX_BUFFERED_STATE = 65536;

export function preloadPeerJS() {
  // No external CDN script required anymore — kept as a no-op export for API compatibility.
  return Promise.resolve(true);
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

function generatePeerId() {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let id = "p_";
  for (let i = 0; i < 12; i += 1) {
    id += chars[Math.floor(Math.random() * chars.length)];
  }
  return id;
}

async function postCoop(payload) {
  const res = await fetch(COOP_API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify(payload),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = new Error(data?.error || `Server error (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data || {};
}

export function createCoopClient({ onStatus, onMessage, onPeerLeft, onRosterChange }) {
  const roster = new Map(); // peerId -> { id, name, isHost, ready, slot }
  const p2pLinks = new Map(); // remotePeerId -> { pc, dc, open, sdpSent, outboundIce: [], pendingIce: [] }
  const earlyIce = new Map(); // remotePeerId -> RTCIceCandidateInit[] arrived before rtc-offer

  let syncTimer = 0;
  let syncInFlight = false;
  let syncErrors = 0;
  let lastEventId = 0;
  let matchStartNotified = false;
  let latestPlayerState = null;
  let latestHostSnapshot = null;
  let latestHostWave = 0;
  let pendingRelayEvents = [];
  let lastSentStateJson = "";
  let lastStateWriteAt = 0;
  let sessionToken = 0;

  const state = {
    mode: "solo", // "solo" | "host" | "client"
    code: "",
    localId: "",
    hostId: "",
    localName: "OPERATIVE",
    localSlot: 0,
    connected: false,
    signalingReady: false,
    started: false,
    localReady: false,
    mapId: "orbital",
    transport: "relay", // "relay" | "p2p" | "hybrid"
  };

  function computeTransportMode() {
    if (!state.connected) return "relay";
    if (state.mode === "client") {
      const link = p2pLinks.get(state.hostId);
      return link?.open ? "p2p" : "relay";
    }
    if (state.mode === "host") {
      const otherIds = Array.from(roster.keys()).filter((id) => id !== state.localId);
      if (otherIds.length === 0) return "relay";
      let openCount = 0;
      for (const id of otherIds) {
        if (p2pLinks.get(id)?.open) openCount += 1;
      }
      if (openCount === otherIds.length) return "p2p";
      if (openCount > 0) return "hybrid";
      return "relay";
    }
    return "relay";
  }

  function transportTag() {
    state.transport = computeTransportMode();
    if (state.transport === "p2p") return "P2P";
    if (state.transport === "hybrid") return "P2P+CLOUD";
    return "CLOUD";
  }

  function emitStatus(text, tone = "info") {
    state.transport = computeTransportMode();
    onStatus?.(text, tone, { ...state, playerCount: roster.size || 1 });
  }

  function emitRoster() {
    state.transport = computeTransportMode();
    onRosterChange?.(Array.from(roster.values()));
  }

  function updateRoomStatusLine() {
    if (!state.connected) return;
    const tag = transportTag();
    if (state.mode === "host") {
      emitStatus(`HOSTING NEON-${state.code} (${roster.size}/${MAX_PLAYERS} · ${tag})`, "ok");
    } else if (state.mode === "client") {
      emitStatus(`JOINED NEON-${state.code} (${roster.size}/${MAX_PLAYERS} · ${tag})`, "ok");
    }
  }

  function closeP2P(remoteId) {
    earlyIce.delete(remoteId);
    const link = p2pLinks.get(remoteId);
    if (!link) return;
    p2pLinks.delete(remoteId);
    try { link.dc?.close(); } catch { /* ignore */ }
    try { link.pc?.close(); } catch { /* ignore */ }
    state.transport = computeTransportMode();
  }

  function closeAllP2P() {
    for (const id of Array.from(p2pLinks.keys())) closeP2P(id);
  }

  function safeDcSend(dc, payload) {
    if (!dc || dc.readyState !== "open") return false;
    if (STATE_DROP_TYPES.has(payload?.type) && dc.bufferedAmount > MAX_BUFFERED_STATE) {
      return false;
    }
    try {
      dc.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  function queueRelayEvent(payload, targetId = "") {
    if (!state.connected) return;
    const ev = targetId ? { ...payload, _targetId: targetId } : { ...payload };
    pendingRelayEvents.push(ev);
    if (pendingRelayEvents.length > 48) {
      pendingRelayEvents.splice(0, pendingRelayEvents.length - 48);
    }
    if (URGENT_EVENT_TYPES.has(payload?.type)) {
      triggerUrgentSync(22);
    } else if (payload?.type === "shot" || payload?.type === "reload") {
      // Flush teammate gunshots & reloads briskly (~55ms) while coalescing rapid-fire bursts into 1 batch
      triggerUrgentSync(55);
    }
  }

  function triggerUrgentSync(delayMs = 22) {
    if (!state.connected || syncInFlight) return;
    if (syncTimer) {
      // Do not delay an already-sooner urgent flush!
      if (delayMs > 25) return;
      window.clearTimeout(syncTimer);
      syncTimer = 0;
    }
    syncTimer = window.setTimeout(() => {
      syncTimer = 0;
      runSyncTick();
    }, delayMs);
  }

  // -------------------------------------------------------------------------
  // OPTIONAL BACKGROUND NATIVE WEBRTC P2P UPGRADE (Signaled over /api/coop!)
  // If firewall/Wi-Fi blocks WebRTC, this fails silently and HTTPS relay keeps running!
  // -------------------------------------------------------------------------
  function canAttemptWebRTC() {
    return typeof window !== "undefined"
      && typeof window.RTCPeerConnection === "function"
      && !window.__coopForceRelayOnly;
  }

  function wireDataChannel(remoteId, dc) {
    const link = p2pLinks.get(remoteId);
    if (!link) return;
    link.dc = dc;

    dc.onopen = () => {
      link.open = true;
      console.info(`[CO-OP] Direct WebRTC P2P upgraded with ${remoteId}`);
      updateRoomStatusLine();
      if (state.mode === "host") {
        // Trigger immediate snapshot over the fresh fast P2P link
        onMessage?.({ type: "peer-joined", id: remoteId });
      }
    };

    dc.onmessage = (ev) => {
      let data = null;
      try { data = JSON.parse(ev.data); } catch { return; }
      if (!data || typeof data !== "object") return;
      handleIncomingGameMessage(data, remoteId, true);
    };

    const onDrop = () => {
      if (!link.open && !p2pLinks.has(remoteId)) return;
      console.info(`[CO-OP] P2P link closed for ${remoteId} — seamless CLOUD relay active`);
      closeP2P(remoteId);
      updateRoomStatusLine();
    };
    dc.onclose = onDrop;
    dc.onerror = onDrop;
  }

  function createPeerConnection(remoteId) {
    closeP2P(remoteId);
    if (!canAttemptWebRTC()) return null;
    try {
      const pc = new RTCPeerConnection(RTC_CONFIG);
      const link = { pc, dc: null, open: false, sdpSent: false, outboundIce: [], pendingIce: [] };
      p2pLinks.set(remoteId, link);

      pc.onicecandidate = (ev) => {
        if (!ev.candidate || !state.connected) return;
        const cand = ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate;
        if (!link.sdpSent) {
          link.outboundIce.push(cand);
          return;
        }
        queueRelayEvent({
          type: "rtc-ice",
          candidate: cand,
        }, remoteId);
      };

      pc.oniceconnectionstatechange = () => {
        const st = pc.iceConnectionState;
        if (st === "failed" || st === "closed") {
          closeP2P(remoteId);
          updateRoomStatusLine();
        }
      };

      // Non-blocking timeout: if WebRTC doesn't open within 9s (e.g. strict Wi-Fi/NAT),
      // clean up quietly while HTTPS Cloud Relay keeps playing with zero interruption!
      window.setTimeout(() => {
        const current = p2pLinks.get(remoteId);
        if (current === link && !link.open) {
          console.info(`[CO-OP] P2P upgrade timed out for ${remoteId} — staying on CLOUD relay`);
          closeP2P(remoteId);
        }
      }, 9000);

      return link;
    } catch {
      return null;
    }
  }

  async function initiateP2PUpgrade(remoteId) {
    if (!canAttemptWebRTC() || !remoteId || remoteId === state.localId) return;
    const link = createPeerConnection(remoteId);
    if (!link) return;
    try {
      const dc = link.pc.createDataChannel("coop", { ordered: true });
      wireDataChannel(remoteId, dc);
      const offer = await link.pc.createOffer();
      await link.pc.setLocalDescription(offer);
      queueRelayEvent({
        type: "rtc-offer",
        sdp: link.pc.localDescription,
      }, remoteId);
      link.sdpSent = true;
      for (const cand of link.outboundIce) {
        queueRelayEvent({ type: "rtc-ice", candidate: cand }, remoteId);
      }
      link.outboundIce.length = 0;
    } catch {
      closeP2P(remoteId);
    }
  }

  async function handleRtcSignal(msg, fromId) {
    if (!canAttemptWebRTC() || !fromId || fromId === state.localId) return;
    try {
      if (msg.type === "rtc-offer" && msg.sdp) {
        const queuedEarly = earlyIce.get(fromId) || [];
        const link = createPeerConnection(fromId);
        if (!link) return;
        if (queuedEarly.length) link.pendingIce.push(...queuedEarly);
        link.pc.ondatachannel = (ev) => wireDataChannel(fromId, ev.channel);
        await link.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        for (const c of link.pendingIce) {
          try { await link.pc.addIceCandidate(new RTCIceCandidate(c)); } catch { /* ignore */ }
        }
        link.pendingIce.length = 0;
        const answer = await link.pc.createAnswer();
        await link.pc.setLocalDescription(answer);
        queueRelayEvent({
          type: "rtc-answer",
          sdp: link.pc.localDescription,
        }, fromId);
        link.sdpSent = true;
        for (const cand of link.outboundIce) {
          queueRelayEvent({ type: "rtc-ice", candidate: cand }, fromId);
        }
        link.outboundIce.length = 0;
        return;
      }
      if (msg.type === "rtc-answer" && msg.sdp) {
        const link = p2pLinks.get(fromId);
        if (!link || link.pc.signalingState !== "have-local-offer") return;
        await link.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        for (const c of link.pendingIce) {
          try { await link.pc.addIceCandidate(new RTCIceCandidate(c)); } catch { /* ignore */ }
        }
        link.pendingIce.length = 0;
        return;
      }
      if (msg.type === "rtc-ice" && msg.candidate) {
        const link = p2pLinks.get(fromId);
        if (!link) {
          const list = earlyIce.get(fromId) || [];
          if (list.length < 24) list.push(msg.candidate);
          earlyIce.set(fromId, list);
          return;
        }
        if (link.pc.remoteDescription && link.pc.remoteDescription.type) {
          try { await link.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)); } catch { /* ignore */ }
        } else {
          link.pendingIce.push(msg.candidate);
        }
      }
    } catch {
      closeP2P(fromId);
    }
  }

  // -------------------------------------------------------------------------
  // UNIFIED MESSAGE DISPATCH (P2P + HTTPS CLOUD RELAY)
  // -------------------------------------------------------------------------
  function handleIncomingGameMessage(data, senderId = "", viaP2P = false) {
    if (!data || typeof data !== "object") return;
    const fromId = senderId || data.id || "";
    if (fromId && fromId === state.localId) return;

    if (data.type === "rtc-offer" || data.type === "rtc-answer" || data.type === "rtc-ice") {
      handleRtcSignal(data, fromId);
      return;
    }

    if (data.type === "kicked") {
      leave("You were kicked by the host.", { notifyServer: false });
      onMessage?.({ type: "kicked" });
      return;
    }

    if (data.type === "match-start") {
      state.started = true;
      if (data.mapId) state.mapId = data.mapId === "beach" ? "beach" : "orbital";
      emitRoster();
      if (!matchStartNotified) {
        matchStartNotified = true;
        onMessage?.({ type: "match-start", mapId: state.mapId });
      }
      return;
    }

    if (data.type === "peer-left" && data.id) {
      if (roster.has(data.id)) {
        const removed = roster.get(data.id);
        roster.delete(data.id);
        closeP2P(data.id);
        emitRoster();
        onPeerLeft?.(data.id);
        if (state.mode === "host") {
          emitStatus(`${removed?.name || "Teammate"} left — NEON-${state.code} (${roster.size}/${MAX_PLAYERS} · ${transportTag()})`, "info");
        }
      }
      return;
    }

    // Host relays P2P player-state / shot / reload packets to other connected P2P clients
    if (viaP2P && state.mode === "host" && (data.type === "player-state" || data.type === "shot" || data.type === "reload")) {
      const stamped = { ...data, id: fromId };
      for (const [peerId, link] of p2pLinks.entries()) {
        if (peerId === fromId || !link.open) continue;
        safeDcSend(link.dc, stamped);
      }
      // If any client is still on HTTPS relay, forward shots & reloads through relay too
      if (data.type === "shot" || data.type === "reload") {
        for (const memberId of roster.keys()) {
          if (memberId === state.localId || memberId === fromId) continue;
          if (!p2pLinks.get(memberId)?.open) {
            queueRelayEvent(stamped, memberId);
          }
        }
      }
    }

    onMessage?.(fromId ? { ...data, id: fromId } : data);
  }

  function sendTo(peerId, payload) {
    if (!state.connected || !peerId || peerId === state.localId) return false;
    const stamped = payload && typeof payload === "object" && !payload.id && state.localId
      ? { ...payload, id: state.localId }
      : payload;
    const link = p2pLinks.get(peerId);
    if (link?.open && safeDcSend(link.dc, stamped)) return true;
    queueRelayEvent(stamped, peerId);
    return true;
  }

  function broadcast(payload, excludeId = "") {
    if (!state.connected || !payload || typeof payload !== "object") return;
    const stamped = !payload.id && state.localId ? { ...payload, id: state.localId } : payload;

    // 1) Local player state: send immediately to open P2P peers, and stash latest for relay sync
    if (stamped.type === "player-state") {
      latestPlayerState = stamped;
      if (state.mode === "host") {
        for (const [peerId, link] of p2pLinks.entries()) {
          if (peerId === excludeId || !link.open) continue;
          safeDcSend(link.dc, stamped);
        }
      } else if (state.mode === "client") {
        const hostLink = p2pLinks.get(state.hostId);
        if (hostLink?.open) safeDcSend(hostLink.dc, stamped);
      }
      return;
    }

    // 2) Host enemy snapshot: send immediately to open P2P clients, and stash latest for relay sync
    if (stamped.type === "enemy-snapshot" && state.mode === "host") {
      latestHostSnapshot = stamped;
      if (typeof stamped.wave === "number") latestHostWave = stamped.wave;
      for (const [peerId, link] of p2pLinks.entries()) {
        if (peerId === excludeId || !link.open) continue;
        safeDcSend(link.dc, stamped);
      }
      return;
    }

    // 3) Combat / control events: route over P2P where available, and queue for HTTPS relay peers!
    if (state.mode === "host") {
      let needsRelay = false;
      const relayTargets = [];
      for (const peerId of roster.keys()) {
        if (peerId === state.localId || peerId === excludeId) continue;
        const link = p2pLinks.get(peerId);
        if (link?.open) {
          if (!safeDcSend(link.dc, stamped)) {
            needsRelay = true;
            relayTargets.push(peerId);
          }
        } else {
          needsRelay = true;
          relayTargets.push(peerId);
        }
      }
      if (needsRelay) {
        // If all non-host clients need relay, insert 1 broadcast event row; else target specifically
        const nonHostCount = Math.max(0, roster.size - 1);
        if (relayTargets.length === nonHostCount && !excludeId) {
          queueRelayEvent(stamped, "");
        } else {
          for (const tid of relayTargets) queueRelayEvent(stamped, tid);
        }
      }
      return;
    }

    if (state.mode === "client") {
      const hostLink = p2pLinks.get(state.hostId);
      if (hostLink?.open && safeDcSend(hostLink.dc, stamped)) return;
      queueRelayEvent(stamped, "");
    }
  }

  // -------------------------------------------------------------------------
  // ADAPTIVE CLOUDFLARE D1 HTTPS SYNC LOOP (100% Firewall-Proof!)
  // -------------------------------------------------------------------------
  function computeNextPollDelay() {
    if (!state.connected) return 0;
    if (pendingRelayEvents.length > 0) return 90;
    const mode = computeTransportMode();
    if (!state.started) return 850; // Snappy lobby roster/ready/start updates
    if (mode === "p2p") return 3500; // All peers on direct P2P -> lightweight heartbeat only!
    return 160; // Smooth ~6.2 Hz batched HTTPS relay during live combat!
  }

  function scheduleNextSync() {
    if (syncTimer) {
      window.clearTimeout(syncTimer);
      syncTimer = 0;
    }
    if (!state.connected) return;
    const delay = computeNextPollDelay();
    syncTimer = window.setTimeout(() => {
      syncTimer = 0;
      runSyncTick();
    }, delay);
  }

  function applyRosterUpdate(list) {
    const incoming = Array.isArray(list) ? list : [];
    const nextIds = new Set(incoming.map((m) => m.id));
    let changed = incoming.length !== roster.size;

    // Detect departed peers
    for (const oldId of Array.from(roster.keys())) {
      if (!nextIds.has(oldId)) {
        changed = true;
        roster.delete(oldId);
        closeP2P(oldId);
        if (oldId !== state.localId) onPeerLeft?.(oldId);
      }
    }

    for (const m of incoming) {
      const prev = roster.get(m.id);
      if (!prev || prev.ready !== m.ready || prev.name !== m.name || prev.slot !== m.slot) {
        changed = true;
      }
      roster.set(m.id, m);
      if (m.id === state.localId && typeof m.slot === "number") {
        state.localSlot = m.slot;
      }
    }

    if (changed) {
      emitRoster();
      updateRoomStatusLine();
    }
  }

  async function runSyncTick() {
    if (!state.connected || syncInFlight) return;
    const myToken = sessionToken;
    syncInFlight = true;

    const eventsToSend = pendingRelayEvents.splice(0, 28);
    const mode = computeTransportMode();
    const now = performance.now();

    // Only write playerState to D1 if someone actually needs HTTPS relay (or 4s keepalive)
    let stateToSend = null;
    if (latestPlayerState && (mode !== "p2p" || now - lastStateWriteAt >= 4000)) {
      const encoded = JSON.stringify(latestPlayerState);
      if (encoded !== lastSentStateJson || now - lastStateWriteAt >= 3500) {
        stateToSend = latestPlayerState;
        lastSentStateJson = encoded;
        lastStateWriteAt = now;
      }
    }

    // Host only writes enemy snapshot to D1 when at least 1 client is on HTTPS relay
    const hostNeedsRelaySnap = state.mode === "host" && latestHostSnapshot && mode !== "p2p";
    const clientUsesP2P = state.mode === "client" && mode === "p2p";

    try {
      const data = await postCoop({
        action: "sync",
        code: state.code,
        peerId: state.localId,
        sinceEventId: lastEventId,
        wave: state.mode === "host" ? latestHostWave : undefined,
        playerState: stateToSend,
        snapshot: hostNeedsRelaySnap ? latestHostSnapshot : null,
        skipSnapshot: clientUsesP2P,
        events: eventsToSend,
      });

      if (myToken !== sessionToken || !state.connected) return;
      syncErrors = 0;
      state.signalingReady = true;

      if (data.kicked) {
        leave("You were kicked by the host.", { notifyServer: false });
        onMessage?.({ type: "kicked" });
        return;
      }
      if (data.closed) {
        leave(data.error || "Disconnected from Co-op host.", { notifyServer: false });
        onMessage?.({ type: "host-disconnected" });
        return;
      }

      if (typeof data.lastEventId === "number" && data.lastEventId > lastEventId) {
        lastEventId = data.lastEventId;
      }
      if (data.hostId) state.hostId = data.hostId;
      if (data.mapId && data.mapId !== state.mapId) {
        state.mapId = data.mapId === "beach" ? "beach" : "orbital";
        onMessage?.({ type: "map-sync", mapId: state.mapId });
      }
      if (Array.isArray(data.roster)) applyRosterUpdate(data.roster);

      // Process player states for peers not actively arriving over direct P2P
      if (Array.isArray(data.playerStates)) {
        for (const ps of data.playerStates) {
          if (!ps?.id || ps.id === state.localId) continue;
          if (p2pLinks.get(ps.id)?.open) continue;
          onMessage?.(ps);
        }
      }

      // Process reliable relayed events FIRST (so enemy-killed triggers death anim & match-start runs BEFORE snapshot!)
      if (Array.isArray(data.events)) {
        for (const ev of data.events) {
          handleIncomingGameMessage(ev, ev.id || "", false);
          if (myToken !== sessionToken || !state.connected) return;
        }
      }

      // Catch match-start from room state even if event was pruned
      if (state.mode === "client" && data.started && !state.started) {
        state.started = true;
        emitRoster();
        if (!matchStartNotified) {
          matchStartNotified = true;
          onMessage?.({ type: "match-start", mapId: state.mapId });
        }
      }

      // Process Host enemy snapshot for Client when on HTTPS relay
      if (state.mode === "client" && data.snapshot && !clientUsesP2P) {
        onMessage?.(data.snapshot);
      }
    } catch (err) {
      if (myToken !== sessionToken || !state.connected) return;
      // Re-queue critical unsent events on transient network blip
      if (eventsToSend.length > 0 && pendingRelayEvents.length < 20) {
        pendingRelayEvents = eventsToSend.concat(pendingRelayEvents).slice(0, 48);
      }
      if (err?.status === 404 || err?.data?.closed) {
        leave(err.message || "Disconnected from Co-op host.", { notifyServer: false });
        onMessage?.({ type: "host-disconnected" });
        return;
      }
      syncErrors += 1;
      if (syncErrors >= 12) {
        state.signalingReady = false;
        leave("Lost connection to Co-op server.", { notifyServer: false });
        onMessage?.({ type: "host-disconnected" });
        return;
      }
    } finally {
      syncInFlight = false;
      if (myToken === sessionToken && state.connected) {
        scheduleNextSync();
      }
    }
  }

  // -------------------------------------------------------------------------
  // PUBLIC ROOM LIFECYCLE METHODS
  // -------------------------------------------------------------------------
  function leave(reason = "Returned to Solo mode.", { notifyServer = true } = {}) {
    const oldCode = state.code;
    const oldId = state.localId;
    const wasConnected = state.connected;

    sessionToken += 1;
    if (syncTimer) {
      window.clearTimeout(syncTimer);
      syncTimer = 0;
    }
    syncInFlight = false;
    syncErrors = 0;
    lastEventId = 0;
    matchStartNotified = false;
    latestPlayerState = null;
    latestHostSnapshot = null;
    latestHostWave = 0;
    pendingRelayEvents = [];
    lastSentStateJson = "";
    lastStateWriteAt = 0;
    closeAllP2P();
    earlyIce.clear();

    roster.clear();
    state.mode = "solo";
    state.code = "";
    state.localId = "";
    state.hostId = "";
    state.localSlot = 0;
    state.connected = false;
    state.signalingReady = false;
    state.started = false;
    state.localReady = false;
    state.mapId = "orbital";
    state.transport = "relay";

    let leavePromise = Promise.resolve();
    if (notifyServer && wasConnected && oldCode && oldId) {
      leavePromise = fetch(COOP_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({ action: "leave", code: oldCode, peerId: oldId }),
      }).catch(() => {});
    }

    emitRoster();
    emitStatus(reason, "info");
    return leavePromise;
  }

  async function hostRoom(playerName = "HOST", mapId = "orbital", roomName = "") {
    leave("Creating server...", { notifyServer: true });
    const myToken = sessionToken;
    const code = generateRoomCode();
    const peerId = generatePeerId();
    const safeName = String(playerName || "HOST").trim().slice(0, 18) || "HOST";
    const safeMap = mapId === "beach" ? "beach" : "orbital";
    const safeRoomName = String(roomName || `${safeName}'s Server`).trim().slice(0, 28);

    emitStatus(`Creating server NEON-${code}...`, "info");
    const data = await postCoop({
      action: "host",
      code,
      peerId,
      playerName: safeName,
      roomName: safeRoomName,
      mapId: safeMap,
    });

    if (myToken !== sessionToken) return code;
    state.mode = "host";
    state.code = data.code || code;
    state.localId = peerId;
    state.hostId = peerId;
    state.localName = safeName;
    state.localSlot = 0;
    state.connected = true;
    state.signalingReady = true;
    state.started = false;
    state.localReady = true;
    state.mapId = data.mapId || safeMap;
    lastEventId = Number(data.lastEventId || 0);
    matchStartNotified = false;

    roster.clear();
    (data.roster || [{ id: peerId, name: safeName, isHost: true, ready: true, slot: 0 }]).forEach((m) => {
      roster.set(m.id, m);
    });
    emitRoster();
    updateRoomStatusLine();
    scheduleNextSync();
    return state.code;
  }

  async function joinRoom(rawCode, playerName = "PLAYER") {
    const code = normalizeRoomCode(rawCode);
    if (code.length < 3) throw new Error("Enter a valid room code (e.g. ABCD).");
    leave(`Joining NEON-${code}...`, { notifyServer: true });
    const myToken = sessionToken;
    const peerId = generatePeerId();
    const safeName = String(playerName || "PLAYER").trim().slice(0, 18) || "PLAYER";

    emitStatus(`Connecting to NEON-${code}...`, "info");
    const data = await postCoop({
      action: "join",
      code,
      peerId,
      playerName: safeName,
    });

    if (myToken !== sessionToken) return code;
    state.mode = "client";
    state.code = data.code || code;
    state.localId = peerId;
    state.hostId = data.hostId || "";
    state.localName = safeName;
    state.localSlot = typeof data.slot === "number" ? data.slot : 1;
    state.connected = true;
    state.signalingReady = true;
    state.started = Boolean(data.started);
    state.localReady = false;
    state.mapId = data.mapId === "beach" ? "beach" : "orbital";
    lastEventId = Number(data.lastEventId || 0);
    matchStartNotified = Boolean(data.started);

    roster.clear();
    (data.roster || []).forEach((m) => roster.set(m.id, m));
    onMessage?.({ type: "map-sync", mapId: state.mapId });
    emitRoster();
    updateRoomStatusLine();
    onMessage?.({
      type: "welcome-ready",
      started: state.started,
      mapId: state.mapId,
      slot: state.localSlot,
    });
    if (data.snapshot) {
      onMessage?.(data.snapshot);
    }

    scheduleNextSync();
    // Silently attempt fast direct WebRTC P2P upgrade in the background — if blocked, CLOUD relay stays active!
    if (state.hostId) {
      initiateP2PUpgrade(state.hostId);
    }
    return state.code;
  }

  function setReady(ready) {
    if (state.mode !== "client" || !state.connected) return;
    state.localReady = Boolean(ready);
    const self = roster.get(state.localId);
    if (self) self.ready = state.localReady;
    emitRoster();
    postCoop({
      action: "ready",
      code: state.code,
      peerId: state.localId,
      ready: state.localReady,
    }).then((data) => {
      if (Array.isArray(data?.roster)) applyRosterUpdate(data.roster);
    }).catch(() => {});
  }

  function kickPeer(peerId) {
    if (state.mode !== "host" || !state.connected || !peerId) return;
    const link = p2pLinks.get(peerId);
    if (link?.open) safeDcSend(link.dc, { type: "kicked", id: state.localId });
    closeP2P(peerId);
    roster.delete(peerId);
    emitRoster();
    onPeerLeft?.(peerId);
    postCoop({
      action: "kick",
      code: state.code,
      peerId: state.localId,
      targetId: peerId,
    }).catch(() => {});
  }

  function startMatch() {
    if (state.mode !== "host" || !state.connected) return false;
    state.started = true;
    matchStartNotified = true;
    emitRoster();
    // Deliver immediately to any open P2P peers AND persist in D1 for CLOUD relay clients!
    for (const [, link] of p2pLinks.entries()) {
      if (link.open) safeDcSend(link.dc, { type: "match-start", id: state.localId, mapId: state.mapId });
    }
    postCoop({
      action: "start",
      code: state.code,
      peerId: state.localId,
      mapId: state.mapId,
    }).catch(() => {});
    triggerUrgentSync();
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
    isSignalingHealthy: () => Boolean(state.connected && state.signalingReady),
    isHost: () => state.mode === "host" && state.connected,
    isClient: () => state.mode === "client" && state.connected,
    isActive: () => state.mode !== "solo" && state.connected,
  };
}
