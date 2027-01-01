// ============================================================================
// NEON OUTPOST — Real-Recorded Firearm Acoustics & Foley Engine
// Powered by 46 studio-mastered CC0 real-world firearm & mechanical foley MP3s
// (The Free Firearm Sound Library + OpenGameArt CC0 reload/ice/electric packs)
// with multi-take randomization, real duplex bursts, post-shot shotgun pump,
// last-round Trench Rifle clip ping, map acoustics, and zero-latency playback.
// ============================================================================

const BASE_PATH = "./assets/sounds/weapons/";

const WEAPON_SAMPLE_MAP = {
  "pulse-rifle": {
    shots: ["shot_pulse-rifle_a.mp3", "shot_pulse-rifle_b.mp3"],
    shotGain: 0.78,
    roomSend: 0.14,
    reload: "reload_pulse-rifle.mp3",
    reloadGain: 0.72,
    equip: "equip_rifle.mp3",
    dryFire: "dryfire_rifle.mp3",
    casing: "brass-rifle",
    weight: "mid",
  },
  "solaris-railgun": {
    shots: ["shot_solaris-railgun_a.mp3", "shot_solaris-railgun_b.mp3"],
    shotGain: 0.94,
    roomSend: 0.24,
    reload: "reload_solaris-railgun.mp3",
    reloadGain: 0.80,
    equip: "equip_heavy.mp3",
    dryFire: "dryfire_heavy.mp3",
    casing: null,
    weight: "heavy",
  },
  "void-scatter": {
    shots: ["shot_void-scatter_a.mp3", "shot_void-scatter_b.mp3"],
    shotGain: 0.92,
    roomSend: 0.22,
    reload: "reload_void-scatter.mp3",
    reloadGain: 0.80,
    equip: "equip_heavy.mp3",
    dryFire: "dryfire_heavy.mp3",
    casing: "shell-plastic",
    weight: "heavy",
  },
  "hyperion-smg": {
    shots: ["shot_hyperion-smg_a.mp3", "shot_hyperion-smg_b.mp3"],
    shotGain: 0.64,
    roomSend: 0.10,
    reload: "reload_hyperion-smg.mp3",
    reloadGain: 0.72,
    equip: "equip_smg.mp3",
    dryFire: "dryfire_light.mp3",
    casing: "brass-pistol",
    weight: "light",
  },
  "cryo-carbine": {
    shots: ["shot_cryo-carbine_a.mp3", "shot_cryo-carbine_b.mp3"],
    shotGain: 0.78,
    roomSend: 0.16,
    reload: "reload_cryo-carbine.mp3",
    reloadGain: 0.76,
    equip: "equip_cryo.mp3",
    dryFire: "dryfire_rifle.mp3",
    casing: null,
    weight: "mid",
  },
  "volt-burst": {
    shots: ["shot_volt-burst_a.mp3", "shot_volt-burst_b.mp3"],
    shotGain: 0.72,
    roomSend: 0.14,
    duplexDelay: 0.044,
    reload: "reload_volt-burst.mp3",
    reloadGain: 0.75,
    equip: "equip_volt.mp3",
    dryFire: "dryfire_rifle.mp3",
    casing: null,
    weight: "mid",
  },
  "striker-dmr": {
    shots: ["shot_striker-dmr_a.mp3", "shot_striker-dmr_b.mp3"],
    shotGain: 0.88,
    roomSend: 0.24,
    reload: "reload_striker-dmr.mp3",
    reloadGain: 0.78,
    equip: "equip_heavy.mp3",
    dryFire: "dryfire_rifle.mp3",
    casing: "brass-heavy",
    weight: "heavy",
  },
  "scout-pistol": {
    shots: ["shot_scout-pistol_a.mp3", "shot_scout-pistol_b.mp3"],
    shotGain: 0.72,
    roomSend: 0.14,
    reload: "reload_scout-pistol.mp3",
    reloadGain: 0.74,
    equip: "equip_pistol.mp3",
    dryFire: "dryfire_light.mp3",
    casing: "brass-pistol",
    weight: "light",
  },
  "vector-repeater": {
    shots: ["shot_vector-repeater_a.mp3", "shot_vector-repeater_b.mp3"],
    shotGain: 0.72,
    roomSend: 0.12,
    reload: "reload_vector-repeater.mp3",
    reloadGain: 0.74,
    equip: "equip_smg.mp3",
    dryFire: "dryfire_light.mp3",
    casing: "brass-pistol",
    weight: "light",
  },
  "scrap-shotgun": {
    shots: ["shot_scrap-shotgun_a.mp3", "shot_scrap-shotgun_b.mp3"],
    shotGain: 0.90,
    roomSend: 0.22,
    pumpAfterShot: 0.175,
    reload: "reload_scrap-shotgun.mp3",
    reloadGain: 0.82,
    equip: "equip_shotgun.mp3",
    dryFire: "dryfire_heavy.mp3",
    casing: "shell-plastic",
    weight: "heavy",
  },
  "trench-rifle": {
    shots: ["shot_trench-rifle_a.mp3", "shot_trench-rifle_b.mp3"],
    shotGain: 0.84,
    roomSend: 0.20,
    lastRoundPing: true,
    reload: "reload_trench-rifle.mp3",
    reloadGain: 0.78,
    equip: "equip_rifle.mp3",
    dryFire: "dryfire_rifle.mp3",
    casing: "brass-rifle",
    weight: "mid",
  },
};

const SHARED_SAMPLES = [
  "pump_rack.mp3",
  "ads_in.mp3",
  "ads_out.mp3",
  "dryfire_light.mp3",
  "dryfire_rifle.mp3",
  "dryfire_heavy.mp3",
  "equip_pistol.mp3",
  "equip_smg.mp3",
  "equip_rifle.mp3",
  "equip_shotgun.mp3",
  "equip_heavy.mp3",
  "equip_cryo.mp3",
  "equip_volt.mp3",
];

export function createWeaponAudio({
  getContext,
  getDestination,
  getEnvironment = () => ({ mapId: "orbital", onSand: false }),
} = {}) {
  let boundCtx = null;
  const rawBufferCache = new Map();     // filename -> ArrayBuffer (context-independent!)
  const decodedCache = new Map();       // filename -> AudioBuffer (for current boundCtx)
  const inflightFetches = new Map();    // filename -> Promise<AudioBuffer|null>
  const lastTakeIndex = new Map();      // weaponId -> 0 or 1 so consecutive shots alternate takes!
  let preloadStarted = false;
  let activeReloadSource = null;
  let activeReloadGain = null;
  let reloadSamplePlaying = false;
  let lastCasingAt = 0;

  let hangarConv = null;
  let beachConv = null;
  let noiseBuf = null;

  function ensureBuses() {
    const ctx = getContext?.();
    const dest = getDestination?.();
    if (!ctx || !dest) return null;
    if (ctx !== boundCtx) {
      boundCtx = ctx;
      decodedCache.clear();
      inflightFetches.clear();
      hangarConv = null;
      beachConv = null;
      noiseBuf = null;
      preloadStarted = false;
    }
    if (!hangarConv) {
      // Subtle shared indoor hangar & outdoor coastal reverb buses for acoustic glue
      const buildIR = (dur, taps, lpFactor) => {
        const len = Math.floor(ctx.sampleRate * dur);
        const buf = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch += 1) {
          const d = buf.getChannelData(ch);
          let lp = 0;
          for (let i = 0; i < len; i += 1) {
            const w = Math.random() * 2 - 1;
            lp = lp * lpFactor + w * (1 - lpFactor);
            d[i] = lp * Math.pow(1 - i / len, 2.8) * 0.22;
          }
          for (const [sec, amp] of taps) {
            const idx = Math.floor((sec + ch * 0.003) * ctx.sampleRate);
            for (let k = 0; k < 28 && idx + k < len; k += 1) {
              d[idx + k] += (Math.random() * 2 - 1) * amp * (1 - k / 28) * 0.55;
            }
          }
        }
        return buf;
      };
      hangarConv = ctx.createConvolver();
      hangarConv.buffer = buildIR(0.30, [[0.02, 0.45], [0.05, 0.30], [0.09, 0.18]], 0.25);
      const hWet = ctx.createGain();
      hWet.gain.value = 0.24;
      hangarConv.connect(hWet).connect(dest);

      beachConv = ctx.createConvolver();
      beachConv.buffer = buildIR(0.48, [[0.08, 0.30], [0.16, 0.22], [0.26, 0.14]], 0.65);
      const bWet = ctx.createGain();
      bWet.gain.value = 0.24;
      beachConv.connect(bWet).connect(dest);

      // Tiny shared noise buffer for micro hit-confirm & muffled sand landings
      const nLen = Math.floor(ctx.sampleRate * 0.08);
      noiseBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
      const nd = noiseBuf.getChannelData(0);
      for (let i = 0; i < nLen; i += 1) {
        nd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / nLen, 2.0);
      }
    }
    return { ctx, dest };
  }

  async function loadSample(filename) {
    const audio = ensureBuses();
    if (!audio || !filename) return null;
    if (decodedCache.has(filename)) return decodedCache.get(filename);
    if (inflightFetches.has(filename)) return inflightFetches.get(filename);

    const ctxAtStart = audio.ctx;
    const promise = (async () => {
      try {
        let raw = rawBufferCache.get(filename);
        if (!raw) {
          const resp = await fetch(`${BASE_PATH}${filename}`);
          if (!resp.ok) return null;
          raw = await resp.arrayBuffer();
          rawBufferCache.set(filename, raw);
        }
        // decodeAudioData detaches the passed ArrayBuffer, so slice a fresh copy
        const decoded = await ctxAtStart.decodeAudioData(raw.slice(0));
        if (ctxAtStart === boundCtx) decodedCache.set(filename, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        inflightFetches.delete(filename);
      }
    })();
    inflightFetches.set(filename, promise);
    return promise;
  }

  function preload() {
    const audio = ensureBuses();
    if (!audio || preloadStarted) return;
    preloadStarted = true;
    // Priority 1: Primary weapon + shared foley first so the very first click has real audio immediately!
    const priority = [
      ...WEAPON_SAMPLE_MAP["pulse-rifle"].shots,
      WEAPON_SAMPLE_MAP["pulse-rifle"].reload,
      ...SHARED_SAMPLES,
    ];
    const rest = [];
    for (const [id, cfg] of Object.entries(WEAPON_SAMPLE_MAP)) {
      if (id === "pulse-rifle") continue;
      rest.push(...cfg.shots, cfg.reload);
    }
    Promise.all(priority.map(loadSample)).then(() => {
      rest.forEach((f) => loadSample(f));
    });
  }

  function playBuffer(buf, {
    gain = 0.8, rate = 1.0, delay = 0, roomSend = 0, trackAsReload = false,
  } = {}) {
    const audio = ensureBuses();
    if (!audio || !buf) return null;
    const { ctx, dest } = audio;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(rate, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    src.connect(g).connect(dest);
    let send = null;
    if (roomSend > 0) {
      const rb = getEnvironment().mapId === "beach" ? beachConv : hangarConv;
      if (rb) {
        send = ctx.createGain();
        send.gain.value = roomSend;
        g.connect(send).connect(rb);
      }
    }
    const cleanupNodes = () => {
      try { src.disconnect(); } catch {}
      try { g.disconnect(); } catch {}
      if (send) { try { send.disconnect(); } catch {} }
    };
    if (trackAsReload) {
      stopReload();
      activeReloadSource = src;
      activeReloadGain = g;
      reloadSamplePlaying = true;
      src.onended = () => {
        cleanupNodes();
        if (activeReloadSource === src) {
          activeReloadSource = null;
          activeReloadGain = null;
          reloadSamplePlaying = false;
        }
      };
    } else {
      src.onended = cleanupNodes;
    }
    src.start(t0);
    return src;
  }

  function stopReload() {
    reloadSamplePlaying = false;
    if (!activeReloadSource) return;
    try {
      const ctx = boundCtx;
      if (ctx && activeReloadGain) {
        const t = ctx.currentTime;
        activeReloadGain.gain.cancelScheduledValues(t);
        activeReloadGain.gain.setTargetAtTime(0.0001, t, 0.015);
      }
      activeReloadSource.stop((boundCtx?.currentTime || 0) + 0.05);
    } catch {}
    activeReloadSource = null;
    activeReloadGain = null;
  }

  // Inharmonic metallic modal ring (for authentic brass casing pings, Garand clip ping, and headshot helmet dink)
  function metallicPing(ctx, dest, now, freqs, dur, vol, delay = 0) {
    const t0 = now + delay;
    const per = vol / Math.max(1, freqs.length);
    for (let i = 0; i < freqs.length; i += 1) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freqs[i], t0);
      const g = ctx.createGain();
      const modeDur = Math.max(0.02, dur * (1 - i * 0.16));
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(per * (1 - i * 0.14), t0 + 0.0018);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + modeDur);
      osc.connect(g).connect(dest);
      osc.onended = () => {
        try { osc.disconnect(); } catch {}
        try { g.disconnect(); } catch {}
      };
      osc.start(t0);
      osc.stop(t0 + modeDur + 0.015);
    }
  }

  function noiseBurst(ctx, dest, now, freq, q, dur, vol, delay = 0) {
    if (!noiseBuf) return;
    const t0 = now + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(freq, t0);
    bp.Q.setValueAtTime(q, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0002, vol), t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp).connect(g).connect(dest);
    src.onended = () => {
      try { src.disconnect(); } catch {}
      try { bp.disconnect(); } catch {}
      try { g.disconnect(); } catch {}
    };
    src.start(t0);
    src.stop(t0 + dur + 0.01);
  }

  // Surface-aware delayed spent shell casing landing (ringing on Orbital steel & Beach pier, muted on Beach sand!)
  function scheduleShellCasing(ctx, dest, now, kind) {
    if (!kind || now - lastCasingAt < 0.09) return;
    lastCasingAt = now;
    const onSand = Boolean(getEnvironment().onSand);
    const d0 = 0.32 + Math.random() * 0.14;
    const j = 0.94 + Math.random() * 0.12;

    if (kind === "shell-plastic") {
      if (onSand) {
        noiseBurst(ctx, dest, now, 620 * j, 1.8, 0.035, 0.05, d0);
      } else {
        noiseBurst(ctx, dest, now, 1180 * j, 3.0, 0.032, 0.09, d0);
        metallicPing(ctx, dest, now, [2950 * j, 5120 * j], 0.042, 0.036, d0);
        noiseBurst(ctx, dest, now, 1320 * j, 3.2, 0.024, 0.055, d0 + 0.115);
      }
      return;
    }

    const f = kind === "brass-heavy" ? 3150 : kind === "brass-pistol" ? 5450 : 4350;
    const ring = kind === "brass-heavy" ? 0.105 : kind === "brass-pistol" ? 0.052 : 0.072;
    if (onSand) {
      noiseBurst(ctx, dest, now, 900 * j, 1.4, 0.028, 0.038, d0);
      metallicPing(ctx, dest, now, [f * j, f * 1.62 * j], ring * 0.38, 0.015, d0);
    } else {
      const modes = [f * j, f * 1.59 * j, f * 2.27 * j];
      metallicPing(ctx, dest, now, modes, ring, 0.044, d0);
      metallicPing(ctx, dest, now, modes.map((m) => m * 1.03), ring * 0.7, 0.028, d0 + 0.095 + Math.random() * 0.025);
      metallicPing(ctx, dest, now, modes.map((m) => m * 1.05), ring * 0.45, 0.016, d0 + 0.175 + Math.random() * 0.02);
    }
  }

  // Emergency lightweight fallback if player clicks shoot in the very first 15ms before fetch completes
  function fallbackTransient(ctx, dest, now, gain = 0.35) {
    noiseBurst(ctx, dest, now, 1400, 0.9, 0.075, gain, 0);
  }

  // ==========================================================================
  // PUBLIC API
  // ==========================================================================

  function playShot(weapon, { isLastRound = false, volumeScale = 1, isRemote = false } = {}) {
    const audio = ensureBuses();
    if (!audio) return;
    preload();
    const { ctx, dest } = audio;
    const now = ctx.currentTime;
    const id = weapon?.id || "pulse-rifle";
    const cfg = WEAPON_SAMPLE_MAP[id] || WEAPON_SAMPLE_MAP["pulse-rifle"];
    const vol = Math.max(0.05, Math.min(1.2, Number(volumeScale) || 1));

    // Alternate between real firing-range takes (_a / _b) + subtle natural micro pitch variance
    const prevIdx = lastTakeIndex.get(id) ?? 1;
    const nextIdx = (prevIdx + 1) % cfg.shots.length;
    lastTakeIndex.set(id, nextIdx);

    const fileA = cfg.shots[nextIdx];
    const fileB = cfg.shots[(nextIdx + 1) % cfg.shots.length];
    const bufA = decodedCache.get(fileA) || decodedCache.get(fileB);
    const rate = 0.97 + Math.random() * 0.06;

    if (bufA) {
      playBuffer(bufA, { gain: cfg.shotGain * vol, rate, roomSend: cfg.roomSend * (isRemote ? 1.35 : 1) });
      // Volt Burst: real staggered 2-round duplex fire!
      if (cfg.duplexDelay) {
        const bufSecond = decodedCache.get(fileB) || bufA;
        playBuffer(bufSecond, {
          gain: cfg.shotGain * 0.86 * vol,
          rate: rate * 1.045,
          delay: cfg.duplexDelay,
          roomSend: cfg.roomSend * 0.7 * (isRemote ? 1.35 : 1),
        });
      }
      // Scrap Shotgun: real recorded post-shot pump action CHUK-CHUK!
      if (cfg.pumpAfterShot && !isLastRound && !isRemote) {
        const rackBuf = decodedCache.get("pump_rack.mp3");
        if (rackBuf) {
          playBuffer(rackBuf, { gain: 0.62 * vol, rate: 0.97 + Math.random() * 0.06, delay: cfg.pumpAfterShot });
        }
      }
    } else {
      loadSample(fileA);
      fallbackTransient(ctx, dest, now, cfg.shotGain * 0.5 * vol);
    }

    // Trench Rifle: iconic M1 Garand metallic steel clip PING on the final round!
    if (cfg.lastRoundPing && isLastRound && !isRemote) {
      metallicPing(ctx, dest, now, [2185, 4895, 7460], 0.48, 0.24 * vol, 0.03);
    }

    if (cfg.casing && !isRemote) {
      scheduleShellCasing(ctx, dest, now, cfg.casing);
    }
  }

  function playReload(stage, weapon) {
    const audio = ensureBuses();
    if (!audio) return;
    preload();
    const id = weapon?.id || "pulse-rifle";
    const cfg = WEAPON_SAMPLE_MAP[id] || WEAPON_SAMPLE_MAP["pulse-rifle"];

    // Stage 0 starts that weapon's dedicated real-recorded reload sequence (exact-length matched to animation!)
    if (stage === 0) {
      const buf = decodedCache.get(cfg.reload);
      if (buf) {
        playBuffer(buf, {
          gain: cfg.reloadGain,
          rate: 0.985 + Math.random() * 0.03,
          trackAsReload: true,
        });
      } else {
        loadSample(cfg.reload).then((loaded) => {
          if (loaded) playBuffer(loaded, { gain: cfg.reloadGain, trackAsReload: true });
        });
      }
      return;
    }

    // Stages 1..4 are already seamlessly inside the real recorded reload clip; no extra synth noise!
    if (reloadSamplePlaying) return;
    if (stage === 3) {
      const fallbackClick = decodedCache.get(cfg.equip);
      if (fallbackClick) playBuffer(fallbackClick, { gain: 0.45 });
    }
  }

  function playEquip(weapon) {
    const audio = ensureBuses();
    if (!audio) return;
    preload();
    stopReload();
    const id = weapon?.id || "pulse-rifle";
    const cfg = WEAPON_SAMPLE_MAP[id] || WEAPON_SAMPLE_MAP["pulse-rifle"];
    const buf = decodedCache.get(cfg.equip);
    if (buf) {
      playBuffer(buf, { gain: 0.60, rate: 0.96 + Math.random() * 0.08 });
    } else {
      loadSample(cfg.equip);
    }
  }

  function playDryFire(weapon) {
    const audio = ensureBuses();
    if (!audio) return;
    preload();
    const id = weapon?.id || "pulse-rifle";
    const cfg = WEAPON_SAMPLE_MAP[id] || WEAPON_SAMPLE_MAP["pulse-rifle"];
    const buf = decodedCache.get(cfg.dryFire);
    if (buf) {
      playBuffer(buf, { gain: 0.62, rate: 0.96 + Math.random() * 0.08 });
    } else {
      loadSample(cfg.dryFire);
      noiseBurst(audio.ctx, audio.dest, audio.ctx.currentTime, 3200, 4.0, 0.025, 0.16);
    }
  }

  function playAds(entering, weapon) {
    const audio = ensureBuses();
    if (!audio) return;
    preload();
    const id = weapon?.id || "pulse-rifle";
    const cfg = WEAPON_SAMPLE_MAP[id] || WEAPON_SAMPLE_MAP["pulse-rifle"];
    const file = entering ? "ads_in.mp3" : "ads_out.mp3";
    const buf = decodedCache.get(file);
    if (buf) {
      const rate = cfg.weight === "heavy" ? 0.82 : cfg.weight === "light" ? 1.15 : 1.0;
      playBuffer(buf, { gain: entering ? 0.34 : 0.25, rate });
    }
  }

  function playHitConfirm(isHeadshot = false) {
    const audio = ensureBuses();
    if (!audio) return;
    const { ctx, dest } = audio;
    const now = ctx.currentTime;
    const j = 0.96 + Math.random() * 0.08;
    if (isHeadshot) {
      // Crisp armored-helmet metallic CRACK-DINK!
      noiseBurst(ctx, dest, now, 4200 * j, 2.2, 0.028, 0.22);
      metallicPing(ctx, dest, now, [2860 * j, 5420 * j, 7950 * j], 0.13, 0.16);
    } else {
      // Clean muted ballistic hit thwack
      noiseBurst(ctx, dest, now, 1950 * j, 1.8, 0.024, 0.15);
    }
  }

  return {
    preload,
    stopReload,
    playShot,
    playReload,
    playEquip,
    playDryFire,
    playAds,
    playHitConfirm,
    _sampleMap: WEAPON_SAMPLE_MAP,
    _sharedSamples: SHARED_SAMPLES,
  };
}
