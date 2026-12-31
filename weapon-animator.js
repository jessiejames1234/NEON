// ============================================================================
// NEON OUTPOST — AAA First-Person Weapon Animation & Shell Ejection Controller
// Handles 2nd-order spring recoil, per-weapon mechanical shot cycles (slide
// blowback + empty lock, automatic shotgun pump-rack, sniper bolt turn/cycle,
// rotary drum indexing, twin-rail shudder), pooled 3D spinning brass & 12-ga
// shell casings, organic multi-frequency breathing idle, mouse-look inertia,
// strafe banking, tactical sprint cant, jump/landing weight, equip draw,
// cinematic weapon inspect (T), and 11 bespoke physical reload animations.
// ============================================================================

import * as THREE from "three";

function clamp01(v) {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function phase(progress, start, end) {
  return smoothstep(start, end, progress);
}

function bell(progress, start, end) {
  const t = clamp01((progress - start) / (end - start));
  return Math.sin(t * Math.PI);
}

// ============================================================================
// 1. POOLED 3D PHYSICAL SHELL CASINGS (ZERO GC PER SHOT, LIGHTWEIGHT)
// ============================================================================

class ShellCasingPool {
  constructor(scene, lib) {
    this.scene = scene;
    this.casings = [];
    this.maxCount = 14;
    this._v = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._fwd = new THREE.Vector3();

    const brassGeo = new THREE.CylinderGeometry(0.0046, 0.0046, 0.022, 8);
    brassGeo.rotateZ(Math.PI / 2);
    const pistolGeo = new THREE.CylinderGeometry(0.0042, 0.0042, 0.015, 8);
    pistolGeo.rotateZ(Math.PI / 2);
    const heavyGeo = new THREE.CylinderGeometry(0.0058, 0.0054, 0.032, 8);
    heavyGeo.rotateZ(Math.PI / 2);

    // 12-gauge shotgun hull (crimson plastic tube + brass head rim!)
    const hullGeo = new THREE.CylinderGeometry(0.0082, 0.0082, 0.030, 10);
    const rimGeo = new THREE.CylinderGeometry(0.0088, 0.0088, 0.011, 10);

    this.geos = { brassGeo, pistolGeo, heavyGeo, hullGeo, rimGeo };
    this.brassMat = lib.materials.brass;
    this.crimsonMat = lib.materials.shellCrimson;

    for (let i = 0; i < this.maxCount; i += 1) {
      const root = new THREE.Group();
      root.visible = false;
      const rifleMesh = new THREE.Mesh(brassGeo, this.brassMat);
      const pistolMesh = new THREE.Mesh(pistolGeo, this.brassMat);
      const heavyMesh = new THREE.Mesh(heavyGeo, this.brassMat);
      const shellGroup = new THREE.Group();
      const sHull = new THREE.Mesh(hullGeo, this.crimsonMat);
      const sRim = new THREE.Mesh(rimGeo, this.brassMat);
      sRim.position.y = -0.016;
      shellGroup.add(sHull, sRim);
      shellGroup.rotation.z = Math.PI / 2;

      root.add(rifleMesh, pistolMesh, heavyMesh, shellGroup);
      scene.add(root);
      this.casings.push({
        root,
        variants: {
          "brass-rifle": rifleMesh,
          "brass-pistol": pistolMesh,
          "brass-heavy": heavyMesh,
          "shell-crimson": shellGroup,
        },
        active: false,
        age: 0,
        life: 0.78,
        vel: new THREE.Vector3(),
        spin: new THREE.Vector3(),
      });
    }
    this.cursor = 0;
  }

  spawn(type, anchor, camera) {
    if (!type || !anchor || !camera) return;
    const item = this.casings[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxCount;

    for (const [k, mesh] of Object.entries(item.variants)) {
      mesh.visible = k === type;
    }

    anchor.getWorldPosition(this._v);
    camera.getWorldQuaternion(this._q);
    this._right.set(1, 0, 0).applyQuaternion(this._q);
    this._up.set(0, 1, 0).applyQuaternion(this._q);
    this._fwd.set(0, 0, -1).applyQuaternion(this._q);

    item.root.position.copy(this._v);
    item.root.quaternion.copy(this._q);
    item.root.scale.setScalar(1);
    item.root.visible = true;

    const isShotgun = type === "shell-crimson";
    const rightSpeed = (isShotgun ? 1.55 : 1.95) + Math.random() * 0.75;
    const upSpeed = (isShotgun ? 1.35 : 1.15) + Math.random() * 0.65;
    const backSpeed = -0.35 + Math.random() * 0.55;

    item.vel
      .copy(this._right).multiplyScalar(rightSpeed)
      .addScaledVector(this._up, upSpeed)
      .addScaledVector(this._fwd, backSpeed);
    item.spin.set(
      (Math.random() - 0.5) * 28,
      14 + Math.random() * 18,
      (Math.random() - 0.5) * 26
    );
    item.active = true;
    item.age = 0;
    item.life = isShotgun ? 1.35 : 1.10;
  }

  update(delta) {
    for (let i = 0; i < this.casings.length; i += 1) {
      const c = this.casings[i];
      if (!c.active) continue;
      c.age += delta;
      if (c.age >= c.life) {
        c.active = false;
        c.root.visible = false;
        continue;
      }
      c.vel.y -= 13.5 * delta;
      c.root.position.addScaledVector(c.vel, delta);
      // Realistic bouncing brass / 12-gauge shells off the floor!
      if (c.root.position.y < 0.03) {
        c.root.position.y = 0.03;
        if (Math.abs(c.vel.y) > 0.45) {
          c.vel.y = Math.abs(c.vel.y) * 0.42;
          c.vel.x *= 0.68;
          c.vel.z *= 0.68;
          c.spin.multiplyScalar(0.62);
        } else {
          c.vel.y = 0;
          c.vel.x *= 0.85;
          c.vel.z *= 0.85;
          c.spin.multiplyScalar(0.8);
        }
      }
      c.root.rotation.x += c.spin.x * delta;
      c.root.rotation.y += c.spin.y * delta;
      c.root.rotation.z += c.spin.z * delta;
      if (c.age > c.life * 0.78) {
        const s = 1 - (c.age - c.life * 0.78) / (c.life * 0.22);
        c.root.scale.setScalar(Math.max(0.01, s));
      }
    }
  }

  clear() {
    for (const c of this.casings) {
      c.active = false;
      c.root.visible = false;
    }
  }
}

// ============================================================================
// 2. WEAPON ANIMATION CONTROLLER
// ============================================================================

export function createWeaponAnimator({ scene, camera, lib }) {
  const casings = new ShellCasingPool(scene, lib);

  // One shared, zero-allocation momentary muzzle illumination light attached to camera
  const muzzleLight = new THREE.PointLight(0xffcf7a, 0, 7.5, 1.8);
  muzzleLight.position.set(0.18, -0.05, -0.95);
  camera.add(muzzleLight);

  // 2nd-order recoil spring state
  const rec = {
    z: 0, vz: 0,
    pitch: 0, vPitch: 0,
    roll: 0, vRoll: 0,
    yaw: 0, vYaw: 0,
  };

  // Mouse-look inertia sway spring
  const look = { x: 0, y: 0, targetX: 0, targetY: 0 };

  // Movement, sprint, jump/land, equip, inspect & shot-cycle states
  const state = {
    walkPhase: 0,
    walkAmp: 0,
    strafeRoll: 0,
    sprintBlend: 0,
    wasAirborne: false,
    landSpring: 0,
    landVel: 0,
    equipProgress: 1,
    inspectActive: false,
    inspectTime: 0,
    inspectDuration: 2.85,
    flashTimer: 0,
    flashDuration: 0.072,
    flashModel: null,
    // Shot mechanical action cycle + physical trigger-finger pull!
    actionKick: 0,
    triggerPull: 0,
    handRecoil: 0,
    shotAge: 10,
    lastShotWeaponId: null,
    pendingShellModel: null,
    pendingShellAt: -1,
    pendingDuplexAt: -1,
    pendingDuplexModel: null,
    drumAngle: 0,
    drumTarget: 0,
    slideLocked: false,
    // Smooth left hand local pose interpolation
    lhPos: new THREE.Vector3(),
    lhRot: new THREE.Euler(),
  };

  function addLookDelta(dx, dy) {
    look.targetX = THREE.MathUtils.clamp(look.targetX - dx * 0.00048, -0.055, 0.055);
    look.targetY = THREE.MathUtils.clamp(look.targetY + dy * 0.00042, -0.042, 0.042);
  }

  function triggerEquip() {
    state.equipProgress = 0;
    state.inspectActive = false;
    state.shotAge = 10;
    state.actionKick = 0;
    state.pendingShellAt = -1;
    state.pendingDuplexAt = -1;
    rec.z = 0; rec.vz = 0;
    rec.pitch = 0; rec.vPitch = 0;
    rec.roll = 0; rec.vRoll = 0;
    rec.yaw = 0; rec.vYaw = 0;
  }

  function triggerInspect(startTime = 0) {
    state.inspectActive = true;
    state.inspectTime = startTime;
  }

  function cancelInspect() {
    state.inspectActive = false;
  }

  function triggerJumpImpulse() {
    state.landVel += 0.34;
    state.wasAirborne = true;
  }

  function triggerShot(model, { isLastRound = false, adsAmount = 0, povDetail = 1, enableCasings = true } = {}) {
    if (!model?.userData?.spec) return;
    const id = model.userData.id;
    const h = model.userData.spec.handling;
    const adsScale = 1 - adsAmount * 0.52;

    state.inspectActive = false;
    state.shotAge = 0;
    state.lastShotWeaponId = id;
    state.actionKick = 1;
    state.triggerPull = 1;
    state.handRecoil = 1;
    state.slideLocked = (id === "scout-pistol" || id === "trench-rifle") && isLastRound;

    // Crisp 2nd-order spring velocity impulse (authentic punch + organic micro-variance!)
    const signRoll = Math.random() < 0.5 ? -1 : 1;
    const signYaw = (Math.random() - 0.5) * 2;
    rec.vz += h.kickZ * 17.5 * adsScale;
    rec.vPitch += h.climbX * 16.5 * adsScale;
    rec.vRoll += h.rollZ * 14.5 * signRoll * adsScale;
    rec.vYaw += h.yawY * 14.5 * signYaw * adsScale;

    // Multi-layered radial star muzzle flash + momentary dynamic light illuminating gun & world!
    const flash = model.userData.muzzleFlash;
    if (flash) {
      flash.visible = true;
      flash.rotation.z = Math.random() * Math.PI * 2;
      const s = (0.76 + Math.random() * 0.45) * (0.75 + povDetail * 0.25);
      flash.scale.set(s, s, s * (0.85 + Math.random() * 0.4));
      for (const mat of flash.userData.materials) {
        mat.opacity = 0.78 + povDetail * 0.22;
      }
      state.flashModel = flash;
      state.flashTimer = state.flashDuration;
      if (povDetail > 0) {
        muzzleLight.color.copy(flash.userData.materials[0].color);
        muzzleLight.intensity = id === "solaris-railgun" ? 5.2 : (id === "scrap-shotgun" || id === "void-scatter") ? 4.4 : id === "hyperion-smg" ? 1.8 : 3.2;
      }
    }

    // Rotary drum advances cleanly by 36° on every Void Scatter blast!
    if (id === "void-scatter") {
      state.drumTarget += (Math.PI * 2) / 10;
    }

    // Volt Burst: crisp 44ms secondary duplex barrel kick matching duplex audio!
    if (id === "volt-burst") {
      state.pendingDuplexAt = 0.044;
      state.pendingDuplexModel = model;
    } else {
      state.pendingDuplexAt = -1;
    }

    // 3D physical shell ejection timing
    const cType = model.userData.spec.casingType;
    if (enableCasings && cType) {
      if (id === "scrap-shotgun") {
        // Eject crimson 12-gauge hull right as the pump pulls back (syncs with pump_rack.mp3!)
        state.pendingShellAt = 0.255;
        state.pendingShellModel = model;
      } else if (id === "striker-dmr") {
        // Eject heavy .308 brass right as the bolt pulls back
        state.pendingShellAt = 0.165;
        state.pendingShellModel = model;
      } else {
        casings.spawn(cType, model.userData.ejectAnchor, camera);
      }
    }
  }

  function resetAllSubparts(modelsMap, activeId) {
    for (const [id, model] of modelsMap.entries()) {
      if (!model?.userData) continue;
      const { reloadPart, actionPart, leftHand, leftHandRestPos, leftHandRestRot, leftHandOnAction, rightHand, rightHandRestPos, rightHandRestRot } = model.userData;
      if (reloadPart) {
        reloadPart.position.set(0, 0, 0);
        reloadPart.rotation.set(0, 0, 0);
        reloadPart.visible = id !== "scrap-shotgun";
      }
      if (actionPart) {
        actionPart.position.set(0, 0, 0);
        actionPart.rotation.set(0, 0, 0);
      }
      if (leftHand && id !== activeId) {
        if (leftHandOnAction && leftHand.parent !== actionPart) actionPart.add(leftHand);
        else if (!leftHandOnAction && leftHand.parent !== model) model.add(leftHand);
        leftHand.position.copy(leftHandRestPos);
        leftHand.rotation.copy(leftHandRestRot);
      }
      if (rightHand) {
        rightHand.position.copy(rightHandRestPos);
        rightHand.rotation.copy(rightHandRestRot);
      }
    }
  }

  // Zero-GC piecewise smoothstep keyframe evaluator for silky, snap-free hand & part splines!
  const _kfOut = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  function evalTrack(t, keys, out = _kfOut) {
    if (t <= keys[0][0]) {
      const k = keys[0];
      out.x = k[1]; out.y = k[2]; out.z = k[3]; out.rx = k[4]; out.ry = k[5]; out.rz = k[6];
      return out;
    }
    const last = keys[keys.length - 1];
    if (t >= last[0]) {
      out.x = last[1]; out.y = last[2]; out.z = last[3]; out.rx = last[4]; out.ry = last[5]; out.rz = last[6];
      return out;
    }
    for (let i = 0; i < keys.length - 1; i += 1) {
      const a = keys[i];
      const b = keys[i + 1];
      if (t >= a[0] && t <= b[0]) {
        const span = Math.max(0.0001, b[0] - a[0]);
        const u = clamp01((t - a[0]) / span);
        const s = u * u * (3 - 2 * u);
        out.x = a[1] + (b[1] - a[1]) * s;
        out.y = a[2] + (b[2] - a[2]) * s;
        out.z = a[3] + (b[3] - a[3]) * s;
        out.rx = a[4] + (b[4] - a[4]) * s;
        out.ry = a[5] + (b[5] - a[5]) * s;
        out.rz = a[6] + (b[6] - a[6]) * s;
        return out;
      }
    }
    return out;
  }

  function applyPoseTo(obj, pose) {
    if (!obj) return;
    obj.position.set(pose.x, pose.y, pose.z);
    obj.rotation.set(pose.rx, pose.ry, pose.rz);
  }

  /**
   * 100% physically accurate, hand-tracked reload choreography for all 11 weapons!
   * - Smooth multi-keyframe hand tracks (ZERO teleporting or mid-air snaps!)
   * - True right-hand bolt/charging cycling on right-side weapons (striker-dmr,
   *   trench-rifle, void-scatter, cryo-carbine) so left forearm NEVER clips across receiver!
   * - Magazines sweep cleanly down to belt pouch WITH the left hand & return locked in grip!
   */
  function applyReloadChoreography(model, progress) {
    const id = model.userData.id;
    const {
      reloadPart: rp,
      actionPart: ap,
      drumPart,
      leftHand: lh,
      leftHandRestPos: lp,
      leftHandRestRot: lr,
      rightHand: rh,
      rightHandRestPos: rhp,
      rightHandRestRot: rhr,
      leftHandOnAction,
    } = model.userData;

    const p = clamp01(progress);
    const out = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };

    // Left hand rest keyframe helper
    const L0 = [lp.x, lp.y, lp.z, lr.x, lr.y, lr.z];
    const R0 = rhp ? [rhp.x, rhp.y, rhp.z, rhr.x, rhr.y, rhr.z] : [0, 0, 0, 0, 0, 0];

    // Smoothly detach/re-attach left hand on scrap-shotgun pump without snapping
    if (lh && leftHandOnAction) {
      if (p < 0.74) {
        if (lh.parent !== model) model.add(lh);
      } else {
        if (lh.parent !== ap) ap.add(lh);
      }
    }

    // ------------------------------------------------------------------------
    // 1. PULSE RIFLE — Tactical AR Mag Swap + Left-Side Bolt-Release Slap!
    //    Mag at (0, -0.044, -0.088); Bolt-catch paddle on LEFT at (-0.032, 0.018, -0.015)
    // ------------------------------------------------------------------------
    if (id === "pulse-rifle") {
      const seatBump = bell(p, 0.56, 0.66);
      const slapJolt = bell(p, 0.77, 0.87);
      evalTrack(p, [
        [0.00, 0, 0, 0, 0, 0, 0],
        [0.12, -0.055, 0.048, 0.020, 0.22, 0.20, -0.26], // lift & cant right so magwell + left hand frame cleanly!
        [0.36, -0.060, 0.052, 0.022, 0.24, 0.22, -0.30],
        [0.58, -0.055, 0.048, 0.020, 0.22, 0.20, -0.26],
        [0.74, -0.042, 0.028, 0.018, 0.10, 0.18, -0.36], // expose LEFT bolt-release paddle clearly!
        [0.86, -0.028, 0.014, 0.012, 0.05, 0.10, -0.18],
        [1.00, 0, 0, 0, 0, 0, 0],
      ], out);
      out.y += 0.020 * seatBump;
      out.rx += -0.08 * seatBump + 0.04 * slapJolt;
      out.rz += 0.09 * slapJolt;

      if (rp) {
        const magHidden = p >= 0.36 && p < 0.42;
        rp.visible = !magHidden;
        evalTrack(p, [
          [0.00, 0, 0, 0, 0, 0, 0],
          [0.15, 0, 0, 0, 0, 0, 0],
          [0.24, -0.010, -0.095, -0.018, 0.06, 0, 0.08],
          [0.36, -0.045, -0.320, -0.045, 0.22, 0, 0.22],
          [0.42, -0.045, -0.320, -0.045, 0.18, 0, 0.20],
          [0.52, -0.006, -0.068, -0.012, 0.04, 0, 0.05],
          [0.60, 0, 0, 0, 0, 0, 0],
          [1.00, 0, 0, 0, 0, 0, 0],
        ]);
        applyPoseTo(rp, _kfOut);
      }
      if (ap) {
        const boltBack = p < 0.78 ? phase(p, 0.04, 0.12) : 1 - phase(p, 0.78, 0.84);
        ap.position.z = 0.072 * boltBack;
      }
      if (lh) {
        evalTrack(p, [
          [0.00, ...L0],
          [0.14, -0.020, -0.135, -0.105, 0.24, -0.22, 0.44],
          [0.24, -0.030, -0.228, -0.122, 0.30, -0.24, 0.50],
          [0.36, -0.065, -0.425, -0.148, 0.38, -0.28, 0.56],
          [0.42, -0.065, -0.425, -0.148, 0.36, -0.26, 0.54],
          [0.52, -0.026, -0.200, -0.116, 0.26, -0.22, 0.46],
          [0.60, -0.020, -0.135, -0.105, 0.22, -0.22, 0.44],
          [0.65, -0.024, -0.152, -0.108, 0.26, -0.22, 0.44], // firm mag tap!
          [0.74, -0.082, 0.012, -0.055, 0.08, -0.32, 0.62],  // wind up outside left bolt catch
          [0.79, -0.038, 0.018, -0.052, 0.06, -0.28, 0.54],  // SLAP left bolt-release paddle!
          [0.86, -0.062, -0.006, -0.145, 0.06, -0.22, 0.38],
          [1.00, ...L0],
        ]);
        applyPoseTo(lh, _kfOut);
      }

    // ------------------------------------------------------------------------
    // 2. SOLARIS RAILGUN — Break-Rail Slide Open + Top Energy Core Swap + Slam Shut!
    //    Twin rails (actionPart) slide forward; Copper core (reloadPart) at (0, 0.062, -0.14)
    //    Forearm kept cleanly DOWN-LEFT (+rx, -ry) so glowing core stays 100% unobstructed!
    // ------------------------------------------------------------------------
    } else if (id === "solaris-railgun") {
      const unlockKick = bell(p, 0.08, 0.20);
      const seatClick = bell(p, 0.56, 0.66);
      const railSlam = bell(p, 0.76, 0.88);
      evalTrack(p, [
        [0.00, 0, 0, 0, 0, 0, 0],
        [0.14, -0.048, -0.010, -0.030, -0.12, 0.24, -0.36], // expose top open core chamber cleanly!
        [0.64, -0.050, -0.012, -0.032, -0.12, 0.24, -0.38],
        [0.78, -0.036, -0.018, -0.010, -0.06, 0.16, -0.22],
        [1.00, 0, 0, 0, 0, 0, 0],
      ], out);
      out.z += -0.020 * unlockKick + 0.046 * railSlam;
      out.rx += -0.05 * unlockKick + 0.11 * railSlam;
      out.y += -0.014 * seatClick + 0.018 * railSlam;

      if (ap) {
        const railsOpen = p < 0.74 ? phase(p, 0.06, 0.18) : 1 - phase(p, 0.74, 0.84);
        ap.position.z = -0.128 * railsOpen;
        ap.position.y = 0.014 * railsOpen;
      }
      if (rp) {
        const coreHidden = p >= 0.37 && p < 0.43;
        rp.visible = !coreHidden;
        evalTrack(p, [
          [0.00, 0, 0, 0, 0, 0, 0],
          [0.17, 0, 0.020, 0, 0, 0, 0],
          [0.25, -0.042, 0.105, -0.010, -0.10, 0, 0.22], // glowing copper core lifts cleanly UP-LEFT!
          [0.37, -0.185, -0.160, 0.020, -0.22, 0, 0.45],
          [0.43, -0.185, -0.160, 0.020, -0.18, 0, 0.40],
          [0.52, -0.034, 0.088, -0.008, -0.08, 0, 0.16], // fresh core hovering cleanly over split rails!
          [0.61, 0, 0, 0, 0, 0, 0],
          [1.00, 0, 0, 0, 0, 0, 0],
        ]);
        applyPoseTo(rp, _kfOut);
      }
      if (lh) {
        // Positive rx + negative ry directs forearm cleanly DOWN-LEFT off screen — ZERO camera obstruction!
        evalTrack(p, [
          [0.00, ...L0],
          [0.12, -0.042, 0.006, -0.355, 0.14, -0.26, 0.18],  // push front rail open
          [0.18, -0.048, 0.064, -0.175, 0.34, -0.44, 0.24],  // pinch copper core from LEFT side!
          [0.25, -0.084, 0.142, -0.185, 0.38, -0.48, 0.30],  // lift glowing core clear of rails!
          [0.37, -0.215, -0.115, -0.155, 0.42, -0.44, 0.42], // swap core at belt pouch
          [0.43, -0.215, -0.115, -0.155, 0.42, -0.44, 0.42],
          [0.52, -0.076, 0.126, -0.182, 0.38, -0.48, 0.28],  // lower fresh core directly above chamber
          [0.61, -0.046, 0.052, -0.175, 0.32, -0.44, 0.22],  // press copper core into cradle
          [0.72, -0.038, 0.002, -0.425, 0.14, -0.26, 0.18],  // grab open magnetic rail
          [0.83, -0.032, -0.012, -0.305, 0.10, -0.20, 0.16], // SLAM twin rails shut!
          [1.00, ...L0],
        ]);
        applyPoseTo(lh, _kfOut);
      }

    // ------------------------------------------------------------------------
    // 3. VOID SCATTER — Heavy Drum Drop & Lock + Right-Hand Charging Handle Rack!
    //    Drum at (0, -0.095, -0.105); Right chrome handle at (0.048, 0.062, -0.04)
    // ------------------------------------------------------------------------
    } else if (id === "void-scatter") {
      const seatBump = bell(p, 0.58, 0.68);
      const rack = bell(p, 0.77, 0.90);
      evalTrack(p, [
        [0.00, 0, 0, 0, 0, 0, 0],
        [0.14, -0.062, 0.072, 0.018, 0.20, 0.22, -0.32],  // lift high & cant right so ENTIRE drum swap is visible!
        [0.64, -0.062, 0.072, 0.018, 0.20, 0.22, -0.34],
        [0.76, -0.105, 0.036, -0.025, 0.08, -0.16, 0.48], // roll top LEFT (+rz!) exposing RIGHT chrome handle & right hand!
        [0.92, -0.065, 0.018, -0.012, 0.04, -0.08, 0.24],
        [1.00, 0, 0, 0, 0, 0, 0],
      ], out);
      out.y += 0.026 * seatBump;
      out.z += 0.032 * rack;
      out.rx += -0.09 * seatBump + 0.06 * rack;

      if (rp) {
        const drumHidden = p >= 0.36 && p < 0.43;
        rp.visible = !drumHidden;
        evalTrack(p, [
          [0.00, 0, 0, 0, 0, 0, 0],
          [0.15, 0, 0, 0, 0, 0, 0],
          [0.24, -0.044, -0.095, 0.010, 0, 0, 0.24],
          [0.36, -0.125, -0.320, 0.030, 0, 0, 0.60],
          [0.43, -0.125, -0.320, 0.030, 0, 0, 0.52],
          [0.52, -0.034, -0.078, 0.008, 0, 0, 0.16],
          [0.62, 0, 0, 0, 0, 0, 0],
          [1.00, 0, 0, 0, 0, 0, 0],
        ]);
        applyPoseTo(rp, _kfOut);
      }
      if (drumPart) {
        drumPart.rotation.z = state.drumAngle + phase(p, 0.58, 0.68) * ((Math.PI * 2) / 10);
      }
      if (ap) ap.position.z = 0.085 * rack;
      if (lh) {
        evalTrack(p, [
          [0.00, ...L0],
          [0.14, -0.046, -0.148, -0.105, 0.26, -0.24, 0.52],
          [0.24, -0.088, -0.242, -0.096, 0.30, -0.26, 0.58],
          [0.36, -0.165, -0.440, -0.078, 0.36, -0.28, 0.64],
          [0.43, -0.165, -0.440, -0.078, 0.34, -0.26, 0.62],
          [0.52, -0.076, -0.224, -0.098, 0.28, -0.24, 0.54],
          [0.62, -0.046, -0.148, -0.105, 0.24, -0.24, 0.52],
          [0.72, ...L0],
          [1.00, ...L0],
        ]);
        applyPoseTo(lh, _kfOut);
      }
      if (rh) {
        evalTrack(p, [
          [0.00, ...R0],
          [0.70, ...R0],
          [0.77, 0.044, 0.064, -0.032, -0.12, 0.18, -0.24], // clearly visible gripping right chrome handle!
          [0.83, 0.044, 0.064, 0.056, -0.08, 0.18, -0.24],  // rack straight back!
          [0.89, 0.050, 0.052, 0.068, -0.06, 0.12, -0.14],
          [0.97, ...R0],
          [1.00, ...R0],
        ]);
        applyPoseTo(rh, _kfOut);
      }

    // ------------------------------------------------------------------------
    // 4. HYPERION SMG — Authentic FN P90 Top-Mounted Mag Lift, Rear Slap & Left Cock!
    //    Top mag at (0, 0.082, -0.055); Left emerald cocking knob at (-0.036, 0.056, -0.18)
    //    Pushed slightly forward + forearm angled DOWN-LEFT (+rx, -ry) -> ZERO lens block!
    // ------------------------------------------------------------------------
    } else if (id === "hyperion-smg") {
      const slapDown = bell(p, 0.56, 0.66);
      const rack = bell(p, 0.74, 0.89);
      evalTrack(p, [
        [0.00, 0, 0, 0, 0, 0, 0],
        [0.14, -0.032, -0.018, -0.050, -0.12, 0.28, -0.40], // angled forward showing entire top P90 mag!
        [0.64, -0.034, -0.020, -0.052, -0.12, 0.28, -0.42],
        [0.75, -0.026, -0.006, -0.020, -0.02, 0.22, -0.34], // show LEFT emerald cocking knob cleanly!
        [1.00, 0, 0, 0, 0, 0, 0],
      ], out);
      out.y += -0.022 * slapDown;
      out.rx += 0.085 * slapDown + 0.05 * rack;
      out.z += 0.026 * rack;

      if (rp) {
        const magHidden = p >= 0.36 && p < 0.42;
        rp.visible = !magHidden;
        evalTrack(p, [
          [0.00, 0, 0, 0, 0, 0, 0],
          [0.15, 0, 0, 0, 0, 0, 0],
          [0.24, -0.024, 0.082, 0.018, 0.24, 0, 0.10],  // tilt rear end UP off P90 catch!
          [0.36, -0.165, 0.150, 0.035, 0.36, 0, 0.32],  // pull cleanly LEFT away from gun
          [0.42, -0.165, 0.150, 0.035, 0.32, 0, 0.28],
          [0.51, -0.022, 0.068, 0.012, 0.20, 0, 0.08],  // align fresh P90 mag front lug first
          [0.59, 0, 0, 0, 0, 0, 0],                     // slap rear down flush onto top rail!
          [1.00, 0, 0, 0, 0, 0, 0],
        ]);
        applyPoseTo(rp, _kfOut);
      }
      if (ap) ap.position.z = 0.062 * rack;
      if (lh) {
        // Grip mid-front of top P90 mag with +rx / -ry so forearm drops cleanly off bottom-left edge!
        evalTrack(p, [
          [0.00, ...L0],
          [0.14, -0.046, 0.078, -0.118, 0.36, -0.48, 0.24],  // pinch smoked top mag from LEFT side
          [0.24, -0.070, 0.145, -0.105, 0.40, -0.52, 0.28],  // lift mag cleanly up & left!
          [0.36, -0.205, 0.190, -0.090, 0.44, -0.54, 0.34],
          [0.42, -0.205, 0.190, -0.090, 0.42, -0.52, 0.32],
          [0.51, -0.066, 0.132, -0.110, 0.38, -0.50, 0.26],  // lower fresh mag onto P90 track
          [0.57, -0.050, 0.112, -0.098, 0.34, -0.46, 0.24],  // cock palm above rear mag
          [0.62, -0.038, 0.076, -0.098, 0.30, -0.42, 0.20],  // crisp downward P90 magazine SLAP!
          [0.74, -0.048, 0.052, -0.185, 0.14, -0.32, 0.42],  // slide forward to LEFT emerald cocking knob!
          [0.82, -0.048, 0.052, -0.120, 0.14, -0.32, 0.42],  // pull emerald knob back!
          [0.89, -0.056, 0.040, -0.158, 0.10, -0.24, 0.34],
          [1.00, ...L0],
        ]);
        applyPoseTo(lh, _kfOut);
      }

    // ------------------------------------------------------------------------
    // 5. CRYO CARBINE — Twist-Unlock Left N2 Glass Canister + Right Brass Bolt!
    //    N2 Canister at (-0.054, 0.018, -0.105); Right brass bolt at (0.038, 0.066, -0.03)
    // ------------------------------------------------------------------------
    } else if (id === "cryo-carbine") {
      const twistVent = bell(p, 0.16, 0.26);
      const lockTwist = bell(p, 0.58, 0.67);
      const rack = bell(p, 0.77, 0.90);
      evalTrack(p, [
        [0.00, 0, 0, 0, 0, 0, 0],
        [0.14, 0.024, 0.006, 0.015, -0.04, -0.14, -0.46], // expose LEFT frosted N2 canister!
        [0.66, 0.024, 0.006, 0.015, -0.04, -0.14, -0.46],
        [0.76, -0.105, 0.032, -0.028, 0.08, -0.16, 0.48], // roll top LEFT (+rz!) exposing RIGHT brass bolt & right hand!
        [0.92, -0.060, 0.016, -0.012, 0.04, -0.08, 0.22],
        [1.00, 0, 0, 0, 0, 0, 0],
      ], out);
      out.rz += -0.06 * twistVent + 0.07 * lockTwist;
      out.z += 0.026 * rack;
      out.rx += 0.05 * rack;

      if (rp) {
        const tankHidden = p >= 0.37 && p < 0.43;
        rp.visible = !tankHidden;
        evalTrack(p, [
          [0.00, 0, 0, 0, 0, 0, 0],
          [0.16, 0, 0, 0, 0, 0, 0],
          [0.24, -0.022, 0, 0, 0, 0, 1.55],
          [0.37, -0.185, -0.220, -0.035, 0.15, 0, 1.75],
          [0.43, -0.185, -0.220, -0.035, 0.15, 0, 1.55],
          [0.54, -0.024, -0.004, 0, 0, 0, 1.55],
          [0.64, 0, 0, 0, 0, 0, 0],
          [1.00, 0, 0, 0, 0, 0, 0],
        ]);
        applyPoseTo(rp, _kfOut);
      }
      if (ap) ap.position.z = 0.066 * rack;
      if (lh) {
        evalTrack(p, [
          [0.00, ...L0],
          [0.15, -0.068, 0.002, -0.105, 0.10, -0.24, 0.62],
          [0.24, -0.086, 0.002, -0.105, 0.14, -0.26, 1.15],
          [0.37, -0.220, -0.215, -0.135, 0.24, -0.28, 1.22],
          [0.43, -0.220, -0.215, -0.135, 0.24, -0.28, 1.15],
          [0.54, -0.086, -0.002, -0.105, 0.14, -0.26, 1.15],
          [0.64, -0.068, 0.002, -0.105, 0.10, -0.24, 0.62],
          [0.72, ...L0],
          [1.00, ...L0],
        ]);
        applyPoseTo(lh, _kfOut);
      }
      if (rh) {
        evalTrack(p, [
          [0.00, ...R0],
          [0.70, ...R0],
          [0.77, 0.036, 0.068, -0.025, -0.12, 0.16, -0.22], // clearly visible gripping RIGHT brass bolt knob!
          [0.83, 0.036, 0.068, 0.048, -0.08, 0.16, -0.22],  // pull bolt straight back!
          [0.90, 0.042, 0.056, 0.060, -0.06, 0.10, -0.12],
          [0.98, ...R0],
          [1.00, ...R0],
        ]);
        applyPoseTo(rh, _kfOut);
      }

    // ------------------------------------------------------------------------
    // 6. VOLT BURST — Curved Hazard Mag Swap + Left Safety-Orange Charging Handle!
    //    Mag at (0, -0.044, -0.088); Left orange handle at (-0.038, 0.072, -0.10)
    // ------------------------------------------------------------------------
    } else if (id === "volt-burst") {
      const seatBump = bell(p, 0.56, 0.66);
      const rack = bell(p, 0.74, 0.89);
      evalTrack(p, [
        [0.00, 0, 0, 0, 0, 0, 0],
        [0.14, -0.055, 0.056, 0.018, 0.24, 0.20, -0.28], // lift & cant right showing curved hazard mag!
        [0.64, -0.055, 0.056, 0.018, 0.22, 0.20, -0.28],
        [0.74, -0.036, 0.020, 0.018, 0.08, 0.18, -0.34], // expose LEFT safety-orange charging handle!
        [1.00, 0, 0, 0, 0, 0, 0],
      ], out);
      out.y += 0.020 * seatBump;
      out.rx += -0.08 * seatBump + 0.06 * rack;
      out.z += 0.028 * rack;

      if (rp) {
        const magHidden = p >= 0.36 && p < 0.42;
        rp.visible = !magHidden;
        evalTrack(p, [
          [0.00, 0, 0, 0, 0, 0, 0],
          [0.15, 0, 0, 0, 0, 0, 0],
          [0.24, -0.012, -0.100, -0.014, 0.06, 0, 0.08],
          [0.36, -0.052, -0.340, -0.042, 0.22, 0, 0.24],
          [0.42, -0.052, -0.340, -0.042, 0.18, 0, 0.20],
          [0.52, -0.008, -0.072, -0.010, 0.04, 0, 0.06],
          [0.60, 0, 0, 0, 0, 0, 0],
          [1.00, 0, 0, 0, 0, 0, 0],
        ]);
        applyPoseTo(rp, _kfOut);
      }
      if (ap) ap.position.z = 0.075 * rack;
      if (lh) {
        evalTrack(p, [
          [0.00, ...L0],
          [0.14, -0.022, -0.142, -0.102, 0.24, -0.22, 0.48],
          [0.24, -0.034, -0.240, -0.116, 0.30, -0.24, 0.54],
          [0.36, -0.072, -0.450, -0.142, 0.38, -0.26, 0.62],
          [0.42, -0.072, -0.450, -0.142, 0.36, -0.26, 0.60],
          [0.52, -0.028, -0.212, -0.112, 0.26, -0.22, 0.50],
          [0.60, -0.022, -0.142, -0.102, 0.24, -0.22, 0.48],
          [0.73, -0.052, 0.066, -0.100, 0.08, -0.26, 0.44],
          [0.82, -0.052, 0.066, -0.025, 0.08, -0.26, 0.44],
          [0.89, -0.062, 0.050, -0.060, 0.06, -0.20, 0.36],
          [1.00, ...L0],
        ]);
        applyPoseTo(lh, _kfOut);
      }

    // ------------------------------------------------------------------------
    // 7. STRIKER DMR — Precision .308 Mag Swap + TRUE RIGHT-HAND TURNING BOLT!
    //    Mag at (0, -0.036, -0.072); Turning bolt knob on RIGHT at (0.058, 0.026, 0.095)
    // ------------------------------------------------------------------------
    } else if (id === "striker-dmr") {
      const seatBump = bell(p, 0.54, 0.63);
      const boltLift = p < 0.70 ? 0 : p < 0.94 ? Math.min(1, bell(p, 0.70, 0.94) * 2.4) : 0;
      const boltPull = bell(p, 0.76, 0.89);
      evalTrack(p, [
        [0.00, 0, 0, 0, 0, 0, 0],
        [0.14, -0.058, 0.064, 0.016, 0.14, 0.20, -0.32],  // lift & cant right showing .308 steel mag swap cleanly!
        [0.60, -0.058, 0.064, 0.016, 0.14, 0.20, -0.32],
        [0.72, -0.120, 0.028, -0.058, 0.06, -0.16, 0.48], // roll top LEFT (+rz!) & shift forward-left so RIGHT HAND + BOLT SPHERE are crystal-clear!
        [0.92, -0.075, 0.016, -0.030, 0.03, -0.08, 0.24],
        [1.00, 0, 0, 0, 0, 0, 0],
      ], out);
      out.y += 0.018 * seatBump;
      out.z += 0.032 * boltPull;
      out.rx += -0.06 * seatBump + 0.055 * boltPull;
      out.rz += 0.07 * boltLift;

      if (rp) {
        const magHidden = p >= 0.34 && p < 0.40;
        rp.visible = !magHidden;
        evalTrack(p, [
          [0.00, 0, 0, 0, 0, 0, 0],
          [0.15, 0, 0, 0, 0, 0, 0],
          [0.24, -0.006, -0.095, 0.005, 0, 0, 0.05],
          [0.34, -0.035, -0.310, 0.020, 0.12, 0, 0.16],
          [0.40, -0.035, -0.310, 0.020, 0.10, 0, 0.14],
          [0.51, -0.004, -0.068, 0.004, 0, 0, 0.04],
          [0.58, 0, 0, 0, 0, 0, 0],
          [1.00, 0, 0, 0, 0, 0, 0],
        ]);
        applyPoseTo(rp, _kfOut);
      }
      if (ap) {
        if (ap.children[0]) ap.children[0].rotation.z = 0.98 * boltLift;
        ap.position.z = 0.095 * boltPull;
      }
      if (lh) {
        evalTrack(p, [
          [0.00, ...L0],
          [0.14, -0.020, -0.120, -0.072, 0.24, -0.22, 0.48],
          [0.24, -0.026, -0.215, -0.068, 0.30, -0.24, 0.54],
          [0.34, -0.055, -0.410, -0.058, 0.38, -0.26, 0.60],
          [0.40, -0.055, -0.410, -0.058, 0.36, -0.24, 0.58],
          [0.51, -0.024, -0.188, -0.070, 0.26, -0.22, 0.50],
          [0.58, -0.020, -0.120, -0.072, 0.24, -0.22, 0.48],
          [0.68, ...L0],
          [1.00, ...L0],
        ]);
        applyPoseTo(lh, _kfOut);
      }
      if (rh) {
        evalTrack(p, [
          [0.00, ...R0],
          [0.65, ...R0],
          [0.71, 0.048, 0.032, 0.090, -0.12, 0.16, -0.16],
          [0.76, 0.050, 0.080, 0.088, -0.18, 0.20, -0.28], // lift sniper bolt UP 60°!
          [0.83, 0.050, 0.080, 0.182, -0.14, 0.20, -0.26], // pull bolt straight BACK!
          [0.89, 0.050, 0.080, 0.088, -0.18, 0.20, -0.28], // drive bolt FORWARD!
          [0.94, 0.048, 0.032, 0.090, -0.12, 0.16, -0.16], // lock bolt DOWN!
          [1.00, ...R0],
        ]);
        applyPoseTo(rh, _kfOut);
      }

    // ------------------------------------------------------------------------
    // 8. SCOUT PISTOL — Exact 22° Grip-Axis Mag Swap + Over-Slide Rack!
    //    Mag at (0, -0.115, 0.048) sloped +0.22 rad; Stainless slide at y = 0.056
    // ------------------------------------------------------------------------
    } else if (id === "scout-pistol") {
      const seatBump = bell(p, 0.55, 0.65);
      const rack = bell(p, 0.72, 0.88);
      evalTrack(p, [
        [0.00, 0, 0, 0, 0, 0, 0],
        [0.12, -0.048, 0.068, 0.010, 0.44, 0.22, -0.32], // raise & cant pistol so mag eject & slam shine in frame!
        [0.60, -0.048, 0.068, 0.010, 0.44, 0.22, -0.32],
        [0.72, -0.030, 0.008, 0.018, 0.14, 0.18, 0.20],  // crisp over-slide rack angle!
        [1.00, 0, 0, 0, 0, 0, 0],
      ], out);
      out.y += 0.024 * seatBump;
      out.rx += -0.11 * seatBump + 0.07 * rack;
      out.z += 0.028 * rack;

      if (rp) {
        const magHidden = p >= 0.34 && p < 0.40;
        rp.visible = !magHidden;
        evalTrack(p, [
          [0.00, 0, 0, 0, 0, 0, 0],
          [0.13, 0, 0, 0, 0, 0, 0],
          [0.24, 0, -0.120, 0.026, 0, 0, 0],
          [0.34, -0.020, -0.300, 0.066, 0.08, 0, 0.12],
          [0.40, -0.020, -0.300, 0.066, 0.06, 0, 0.10],
          [0.51, 0, -0.075, 0.017, 0, 0, 0],
          [0.58, 0, 0, 0, 0, 0, 0],
          [1.00, 0, 0, 0, 0, 0, 0],
        ]);
        applyPoseTo(rp, _kfOut);
      }
      if (ap) ap.position.z = 0.074 * rack;
      if (lh) {
        evalTrack(p, [
          [0.00, ...L0],
          [0.13, -0.024, -0.148, 0.054, 0.28, -0.22, 0.42],
          [0.24, -0.028, -0.262, 0.080, 0.32, -0.24, 0.46],
          [0.34, -0.048, -0.425, 0.118, 0.38, -0.26, 0.52],
          [0.40, -0.048, -0.425, 0.118, 0.36, -0.24, 0.50],
          [0.51, -0.020, -0.220, 0.070, 0.28, -0.22, 0.42],
          [0.58, -0.016, -0.148, 0.054, 0.26, -0.20, 0.40],
          [0.70, -0.030, 0.068, 0.022, -0.08, -0.24, 0.58],
          [0.80, -0.030, 0.068, 0.096, -0.06, -0.24, 0.58],
          [0.88, -0.048, 0.045, 0.085, 0.00, -0.20, 0.44],
          [1.00, ...L0],
        ]);
        applyPoseTo(lh, _kfOut);
      }

    // ------------------------------------------------------------------------
    // 9. VECTOR REPEATER — Exact Forward-Sloped KRISS Mag Axis + Left Blue Slap!
    //    Mag at (0, -0.065, -0.185) sloped fwd (dy=-0.18, dz=-0.07); Left handle at (-0.038, 0.054, -0.22)
    // ------------------------------------------------------------------------
    } else if (id === "vector-repeater") {
      const seatBump = bell(p, 0.56, 0.66);
      const rack = bell(p, 0.74, 0.89);
      evalTrack(p, [
        [0.00, 0, 0, 0, 0, 0, 0],
        [0.14, -0.052, 0.062, 0.016, 0.22, 0.22, -0.32], // raise & cant right showing angled KRISS stick mag!
        [0.64, -0.052, 0.062, 0.016, 0.22, 0.22, -0.32],
        [0.76, -0.034, 0.016, 0.016, 0.06, 0.18, -0.32], // expose LEFT royal-blue charging handle!
        [1.00, 0, 0, 0, 0, 0, 0],
      ], out);
      out.y += 0.018 * seatBump;
      out.rx += -0.075 * seatBump + 0.055 * rack;
      out.z += 0.024 * rack;

      if (rp) {
        const magHidden = p >= 0.35 && p < 0.41;
        rp.visible = !magHidden;
        evalTrack(p, [
          [0.00, 0, 0, 0, 0, 0, 0],
          [0.15, 0, 0, 0, 0, 0, 0],
          [0.24, 0, -0.105, -0.040, 0, 0, 0],
          [0.35, -0.035, -0.310, -0.114, 0.08, 0, 0.14],
          [0.41, -0.035, -0.310, -0.114, 0.06, 0, 0.12],
          [0.52, 0, -0.078, -0.030, 0, 0, 0],
          [0.60, 0, 0, 0, 0, 0, 0],
          [1.00, 0, 0, 0, 0, 0, 0],
        ]);
        applyPoseTo(rp, _kfOut);
      }
      if (ap) ap.position.z = 0.066 * rack;
      if (lh) {
        evalTrack(p, [
          [0.00, ...L0],
          [0.14, -0.022, -0.198, -0.232, 0.26, -0.22, 0.48],
          [0.24, -0.024, -0.302, -0.272, 0.30, -0.24, 0.52],
          [0.35, -0.058, -0.485, -0.340, 0.36, -0.26, 0.58],
          [0.41, -0.058, -0.485, -0.340, 0.34, -0.24, 0.56],
          [0.52, -0.022, -0.274, -0.262, 0.26, -0.22, 0.48],
          [0.60, -0.022, -0.198, -0.232, 0.24, -0.22, 0.46],
          [0.73, -0.048, 0.048, -0.220, 0.08, -0.24, 0.44],
          [0.82, -0.048, 0.048, -0.154, 0.08, -0.24, 0.44],
          [0.89, -0.056, 0.032, -0.200, 0.06, -0.20, 0.36],
          [1.00, ...L0],
        ]);
        applyPoseTo(lh, _kfOut);
      }

    // ------------------------------------------------------------------------
    // 10. SCRAP SHOTGUN — Roll Top RIGHT (-rz = -1.24!) Turning Bottom Loading
    //     Port WIDE OPEN Toward Camera & Left Hand -> 3 Crimson/Brass 12-Ga
    //     Shell Feeds -> Smooth Re-Grip of Walnut Pump -> Heavy Pump-Rack!
    // ------------------------------------------------------------------------
    } else if (id === "scrap-shotgun") {
      const feedStart = 0.12;
      const feedEnd = 0.68;
      const feeding = p >= feedStart && p < feedEnd;
      const shellFrac = feeding ? ((p - feedStart) / (feedEnd - feedStart)) * 3 : 0;
      const localShell = feeding ? shellFrac % 1 : 0;
      const bringUp = feeding ? phase(localShell, 0.0, 0.42) : 0;
      const pushIn = feeding ? phase(localShell, 0.42, 0.80) : 0;
      const dipBack = feeding ? phase(localShell, 0.80, 1.0) : 0;
      const shellTap = feeding ? bell(localShell, 0.55, 0.82) : 0;
      const pumpRack = bell(p, 0.77, 0.95);

      evalTrack(p, [
        [0.00, 0, 0, 0, 0, 0, 0],
        [0.11, -0.032, 0.054, 0.015, 0.18, 0.24, -1.24],  // roll top RIGHT (-1.24 rad!) turning underside loading port directly toward camera & left hand!
        [0.68, -0.032, 0.054, 0.015, 0.18, 0.24, -1.24],
        [0.76, -0.024, 0.008, 0.018, 0.04, 0.04, -0.08],  // flip upright crisply as left hand grips walnut pump!
        [0.95, -0.010, 0.000, 0.010, 0.02, 0.02, -0.04],
        [1.00, 0, 0, 0, 0, 0, 0],
      ], out);
      out.y += 0.018 * shellTap;
      out.rx += 0.055 * shellTap + 0.12 * pumpRack;
      out.rz += -0.14 * pumpRack;
      out.z += 0.046 * pumpRack;

      if (rp) {
        rp.visible = feeding && localShell < 0.86;
        if (rp.visible) {
          // Under -1.24 roll: local +X is DOWN toward belt, local -Y is LEFT toward camera!
          // Shell rises cleanly from below (+X, -Y) directly into visible under-receiver gate (0, 0.018, 0.01), then thumbs FORWARD into tube (-Z)!
          const sx = THREE.MathUtils.lerp(0.085, 0.0, bringUp);
          const sy = THREE.MathUtils.lerp(-0.115, 0.018, bringUp) + 0.010 * pushIn;
          const sz = THREE.MathUtils.lerp(0.045, 0.018, bringUp) - 0.082 * pushIn;
          rp.position.set(sx, sy, sz);
          rp.rotation.set(0.24 * (1 - bringUp), 0.18 * (1 - bringUp), 0);
        }
      }
      if (ap) ap.position.z = 0.148 * pumpRack;

      if (lh) {
        if (p < feedStart) {
          evalTrack(p, [
            [0.00, ...L0],
            [feedStart, 0.088, -0.185, 0.035, 0.16, -0.18, 0.96],
          ]);
          applyPoseTo(lh, _kfOut);
        } else if (feeding) {
          // Left hand carries each crimson/brass 12-ga shell right into the visible upturned loading port!
          // Adding +1.15 on lh.rz counter-rotates the weapon's -1.24 roll so forearm extends naturally down-left!
          const handUp = bringUp * (1 - dipBack);
          const hx = THREE.MathUtils.lerp(0.088, 0.006, handUp);
          const hy = THREE.MathUtils.lerp(-0.185, -0.068, handUp) + 0.014 * pushIn * (1 - dipBack);
          const hz = THREE.MathUtils.lerp(0.035, -0.010, handUp) - 0.062 * pushIn * (1 - dipBack);
          lh.position.set(hx, hy, hz);
          lh.rotation.set(
            THREE.MathUtils.lerp(0.18, 0.10, handUp),
            -0.22,
            THREE.MathUtils.lerp(1.02, 1.18, handUp)
          );
        } else if (p < 0.74) {
          evalTrack(p, [
            [feedEnd, 0.025, -0.095, -0.125, 0.14, -0.18, 0.65],
            [0.74, ...L0],
          ]);
          applyPoseTo(lh, _kfOut);
        } else {
          lh.position.copy(lp);
          lh.rotation.copy(lr);
        }
      }

    // ------------------------------------------------------------------------
    // 11. TRENCH RIFLE — Authentic AKM Rock-and-Lock Curved Steel Mag +
    //     Canted Right-Hand Chrome Bolt Carrier Rack!
    //     Mag at (0, -0.024, -0.095); Right chrome handle at (0.056, 0.056, -0.035)
    // ------------------------------------------------------------------------
    } else {
      const rockLock = bell(p, 0.56, 0.66);
      const rack = bell(p, 0.77, 0.90);
      evalTrack(p, [
        [0.00, 0, 0, 0, 0, 0, 0],
        [0.14, -0.058, 0.068, 0.018, 0.20, 0.22, -0.32],  // lift high & cant right showing curved AK mag rock-and-lock!
        [0.64, -0.058, 0.068, 0.018, 0.20, 0.22, -0.32],
        [0.75, -0.112, 0.036, -0.028, 0.08, -0.18, 0.52], // roll top LEFT (+rz!) exposing RIGHT chrome AK bolt & right hand!
        [0.92, -0.062, 0.016, -0.012, 0.04, -0.08, 0.24],
        [1.00, 0, 0, 0, 0, 0, 0],
      ], out);
      out.y += 0.022 * rockLock;
      out.rx += -0.09 * rockLock + 0.07 * rack;
      out.z += 0.034 * rack;

      if (rp) {
        const magHidden = p >= 0.36 && p < 0.42;
        rp.visible = !magHidden;
        evalTrack(p, [
          [0.00, 0, 0, 0, 0, 0, 0],
          [0.15, 0, 0, 0, 0, 0, 0],
          [0.24, -0.008, -0.055, -0.036, -0.44, 0, 0.06], // authentic AK rock-forward off rear paddle!
          [0.36, -0.045, -0.310, -0.082, -0.62, 0, 0.20],
          [0.42, -0.045, -0.310, -0.082, -0.58, 0, 0.18],
          [0.52, -0.006, -0.048, -0.032, -0.46, 0, 0.04], // hook front AK locking lug into receiver!
          [0.61, 0, 0, 0, 0, 0, 0],                        // rock rearward into steel lock!
          [1.00, 0, 0, 0, 0, 0, 0],
        ]);
        applyPoseTo(rp, _kfOut);
      }
      if (ap) ap.position.z = 0.088 * rack;
      if (lh) {
        evalTrack(p, [
          [0.00, ...L0],
          [0.14, -0.020, -0.148, -0.128, 0.26, -0.22, 0.48],
          [0.24, -0.028, -0.205, -0.162, 0.12, -0.24, 0.54],
          [0.36, -0.065, -0.435, -0.200, 0.22, -0.26, 0.60],
          [0.42, -0.065, -0.435, -0.200, 0.20, -0.26, 0.58],
          [0.52, -0.026, -0.195, -0.158, 0.14, -0.22, 0.52],
          [0.61, -0.020, -0.148, -0.128, 0.28, -0.22, 0.48],
          [0.71, ...L0],
          [1.00, ...L0],
        ]);
        applyPoseTo(lh, _kfOut);
      }
      if (rh) {
        evalTrack(p, [
          [0.00, ...R0],
          [0.69, ...R0],
          [0.76, 0.048, 0.056, -0.032, -0.12, 0.18, -0.24], // clearly visible gripping RIGHT chrome AK bolt handle!
          [0.83, 0.048, 0.056, 0.058, -0.08, 0.18, -0.24],  // rack carrier straight back!
          [0.90, 0.052, 0.042, 0.070, -0.06, 0.12, -0.12],
          [0.98, ...R0],
          [1.00, ...R0],
        ]);
        applyPoseTo(rh, _kfOut);
      }
    }

    return out;
  }

  /**
   * Per-frame AAA animation update for the active weapon rig.
   */
  function update({
    delta,
    elapsed,
    weaponPivot,
    activeModel,
    modelsMap,
    gameplayActive,
    moving,
    sprinting,
    strafeInput,
    onGround,
    reloading,
    reloadProgress,
    adsAmount,
    ammo,
    povDetail = 1,
    enableCasings = true,
  }) {
    const dt = Math.min(delta, 0.05);
    casings.update(dt);

    // Update muzzle flash & momentary dynamic muzzle illumination cleanly
    if (state.flashTimer > 0 && state.flashModel) {
      state.flashTimer -= dt;
      if (state.flashTimer <= 0) {
        state.flashModel.visible = false;
        for (const mat of state.flashModel.userData.materials) mat.opacity = 0;
        state.flashModel = null;
        muzzleLight.intensity = 0;
      } else {
        const frac = state.flashTimer / state.flashDuration;
        for (const mat of state.flashModel.userData.materials) mat.opacity = frac * (0.80 + povDetail * 0.20);
        muzzleLight.intensity *= Math.pow(frac, 0.35);
      }
    } else if (muzzleLight.intensity > 0) {
      muzzleLight.intensity = THREE.MathUtils.damp(muzzleLight.intensity, 0, 28, dt);
    }

    if (!activeModel?.userData?.spec) return;
    const id = activeModel.userData.id;
    const spec = activeModel.userData.spec;
    const h = spec.handling;

    // 1. Reset all weapon sub-parts cleanly before applying current frame pose
    resetAllSubparts(modelsMap, id);

    // Clear empty slide-lock once reloaded or has ammo
    if (ammo > 0 || reloading) state.slideLocked = false;

    // 2. Advance delayed shot mechanical triggers (pump shell eject, duplex 2nd kick)
    state.shotAge += dt;
    if (state.pendingShellAt > 0 && state.shotAge >= state.pendingShellAt) {
      if (enableCasings && state.pendingShellModel === activeModel) {
        casings.spawn(spec.casingType, activeModel.userData.ejectAnchor, camera);
      }
      state.pendingShellAt = -1;
    }
    if (state.pendingDuplexAt > 0 && state.shotAge >= state.pendingDuplexAt) {
      if (state.pendingDuplexModel === activeModel) {
        rec.vz += h.kickZ * 10.5 * (1 - adsAmount * 0.5);
        rec.vPitch += h.climbX * 9.5 * (1 - adsAmount * 0.5);
        state.actionKick = 0.85;
      }
      state.pendingDuplexAt = -1;
    }

    // 3. 2nd-order recoil spring integration (snappy punch + weighty physical settle)
    const k = h.stiffness;
    const d = h.damping;
    rec.vz += (-k * rec.z - d * rec.vz) * dt;
    rec.z += rec.vz * dt;
    rec.vPitch += (-k * rec.pitch - d * rec.vPitch) * dt;
    rec.pitch += rec.vPitch * dt;
    rec.vRoll += (-k * 1.1 * rec.roll - d * 1.1 * rec.vRoll) * dt;
    rec.roll += rec.vRoll * dt;
    rec.vYaw += (-k * 1.1 * rec.yaw - d * 1.1 * rec.vYaw) * dt;
    rec.yaw += rec.vYaw * dt;

    // 4. Mouse-look inertia sway spring
    look.targetX = THREE.MathUtils.damp(look.targetX, 0, 12, dt);
    look.targetY = THREE.MathUtils.damp(look.targetY, 0, 12, dt);
    look.x = THREE.MathUtils.damp(look.x, look.targetX, 11, dt);
    look.y = THREE.MathUtils.damp(look.y, look.targetY, 11, dt);

    // 5. Jump / landing vertical weight compression spring
    if (!onGround) {
      state.wasAirborne = true;
    } else if (state.wasAirborne) {
      state.wasAirborne = false;
      state.landVel -= 0.48; // weighty touchdown compression!
    }
    state.landVel += (-145 * state.landSpring - 14 * state.landVel) * dt;
    state.landSpring += state.landVel * dt;

    // 6. Movement walk bob, strafe banking & tactical sprint transition
    const canSprint = Boolean(sprinting && moving && gameplayActive && !reloading && adsAmount < 0.15 && state.shotAge > 0.22);
    if (canSprint || reloading || adsAmount > 0.1) state.inspectActive = false;
    state.sprintBlend = THREE.MathUtils.damp(state.sprintBlend, canSprint ? 1 : 0, 10, dt);

    const targetWalkAmp = (moving && gameplayActive && onGround) ? (canSprint ? 1.45 : 1.0) : 0;
    state.walkAmp = THREE.MathUtils.damp(state.walkAmp, targetWalkAmp, 9, dt);
    if (state.walkAmp > 0.01) {
      state.walkPhase += dt * (canSprint ? 13.5 : 9.4);
    }
    state.strafeRoll = THREE.MathUtils.damp(state.strafeRoll, gameplayActive ? -strafeInput * 0.052 : 0, 9, dt);

    // 7. Weapon equip / draw spring curve
    if (state.equipProgress < 1) {
      state.equipProgress = Math.min(1, state.equipProgress + dt / 0.36);
    }
    const eq = 1 - Math.pow(1 - state.equipProgress, 3);
    const eqOvershoot = Math.sin(state.equipProgress * Math.PI) * 0.032 * (1 - state.equipProgress);
    const equipDrop = (1 - eq) * 0.28;
    const equipPitch = -(1 - eq) * 0.58 + eqOvershoot;
    const equipRoll = (1 - eq) * 0.36;

    // 8. Cinematic weapon inspect animation (KeyT)
    let inspX = 0, inspY = 0, inspZ = 0, inspRx = 0, inspRy = 0, inspRz = 0;
    if (state.inspectActive) {
      state.inspectTime += dt;
      const p = state.inspectTime / state.inspectDuration;
      if (p >= 1) {
        state.inspectActive = false;
      } else {
        const lift = p < 0.16 ? phase(p, 0, 0.16) : p > 0.84 ? 1 - phase(p, 0.84, 1.0) : 1;
        const flipSide = phase(p, 0.42, 0.62);
        inspX = -0.105 * lift + 0.04 * flipSide * lift;
        inspY = 0.048 * lift + Math.sin(p * Math.PI * 2) * 0.010;
        inspZ = 0.065 * lift;
        inspRx = (0.08 + 0.12 * Math.sin(p * Math.PI * 2)) * lift;
        inspRy = THREE.MathUtils.lerp(0.68, -0.58, flipSide) * lift;
        inspRz = THREE.MathUtils.lerp(0.54, -0.46, flipSide) * lift;
      }
    }

    // 9. Organic non-repetitive living idle breathing (dual incommensurate frequencies)
    const idleScale = (1 - adsAmount * 0.84) * (1 - state.sprintBlend * 0.55);
    const breathX = (Math.sin(elapsed * 1.38) * 0.0032 + Math.sin(elapsed * 0.67 + 1.1) * 0.0020) * idleScale;
    const breathY = (Math.cos(elapsed * 1.38 * 2.0) * 0.0024 + Math.sin(elapsed * 0.91) * 0.0022) * idleScale;
    const breathRoll = (Math.sin(elapsed * 0.73 + 0.4) * 0.011 + Math.cos(elapsed * 1.49) * 0.005) * idleScale;
    const breathPitch = Math.sin(elapsed * 1.15) * 0.006 * idleScale;

    // 10. Walk / sprint figure-8 stride bob
    const bobScale = (1 - adsAmount * 0.82) * state.walkAmp;
    const strideX = Math.sin(state.walkPhase) * 0.013 * bobScale;
    const strideY = -Math.abs(Math.cos(state.walkPhase)) * 0.015 * bobScale;
    const strideRoll = Math.sin(state.walkPhase) * 0.022 * bobScale;
    const stridePitch = Math.cos(state.walkPhase * 2) * 0.009 * bobScale;

    // 11. Mechanical action-part animation + physical trigger & right-hand trigger-finger squeeze!
    state.triggerPull = THREE.MathUtils.damp(state.triggerPull, 0, 22, dt);
    state.handRecoil = THREE.MathUtils.damp(state.handRecoil, 0, 16, dt);
    const { triggerPart, rightHand, rightHandRestPos, rightHandRestRot } = activeModel.userData;
    if (triggerPart) {
      triggerPart.rotation.x = -0.44 * state.triggerPull;
    }
    if (rightHand) {
      const squeeze = state.handRecoil;
      rightHand.position.set(
        rightHandRestPos.x,
        rightHandRestPos.y + squeeze * 0.004,
        rightHandRestPos.z + squeeze * 0.011
      );
      rightHand.rotation.set(
        rightHandRestRot.x - squeeze * 0.075,
        rightHandRestRot.y,
        rightHandRestRot.z + squeeze * 0.025
      );
      const tf = rightHand.userData?.triggerFinger;
      if (tf) {
        tf.rotation.y = 0.28 * state.triggerPull;
        tf.rotation.x = 0.14 * state.triggerPull;
        tf.position.z = -0.006 + 0.011 * state.triggerPull;
      }
      const th = rightHand.userData?.thumb;
      if (th) {
        th.rotation.x = 0.10 + squeeze * 0.12 + Math.sin(elapsed * 1.4) * 0.02;
      }
    }

    let pumpBodyRoll = 0;
    let pumpBodyPitch = 0;
    let reloadPose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };

    if (reloading) {
      reloadPose = applyReloadChoreography(activeModel, reloadProgress);
    } else {
      const { actionPart: ap, drumPart, leftHand, leftHandRestPos, leftHandRestRot, leftHandOnAction } = activeModel.userData;
      if (leftHand) {
        if (leftHandOnAction && leftHand.parent !== ap) ap.add(leftHand);
        else if (!leftHandOnAction && leftHand.parent !== activeModel) activeModel.add(leftHand);
        leftHand.position.copy(leftHandRestPos);
        leftHand.rotation.copy(leftHandRestRot);
      }
      if (ap) {
        if (id === "scrap-shotgun" && state.lastShotWeaponId === id && state.shotAge >= 0.14 && state.shotAge <= 0.40) {
          // Automatic post-shot 12-gauge walnut pump cycle (left hand rides pump back & forward!)
          const pump = bell(state.shotAge, 0.14, 0.40);
          ap.position.z = h.boltDist * pump;
          pumpBodyRoll = 0.16 * pump;
          pumpBodyPitch = 0.07 * pump;
        } else if (id === "striker-dmr" && state.lastShotWeaponId === id && state.shotAge >= 0.09 && state.shotAge <= 0.34) {
          // Crisp bolt lift & cycle right after sniper shot!
          const lift = Math.min(1, bell(state.shotAge, 0.09, 0.34) * 1.8);
          const pull = bell(state.shotAge, 0.13, 0.30);
          if (ap.children[0]) ap.children[0].rotation.z = 0.88 * lift;
          ap.position.z = h.boltDist * pull;
          pumpBodyRoll = 0.09 * lift;
        } else {
          // Reciprocating bolt / stainless slide blowback / railgun shudder
          state.actionKick = THREE.MathUtils.damp(state.actionKick, 0, h.boltSpeed, dt);
          const lockAmt = state.slideLocked ? 0.86 : 0;
          ap.position.z = h.boltDist * Math.max(state.actionKick, lockAmt);
        }
      }
      if (drumPart && id === "void-scatter") {
        state.drumAngle = THREE.MathUtils.damp(state.drumAngle, state.drumTarget, 16, dt);
        drumPart.rotation.z = state.drumAngle;
      }
    }

    // 12. Subtle living weapon-specific material shimmer & sniper scope eye-relief bore clearing
    if (activeModel.userData.scopeExterior) {
      activeModel.userData.scopeExterior.visible = adsAmount < 0.72;
    }
    if (activeModel.userData.opticReticle) {
      activeModel.userData.opticReticle.scale.setScalar(1 + Math.abs(rec.z) * 1.4 + Math.sin(elapsed * 3.2) * 0.025);
    }
    if (id === "solaris-railgun" && activeModel.userData.glowMaterials?.length) {
      const pulse = 0.86 + Math.sin(elapsed * 5.5) * 0.12 + Math.min(0.4, Math.abs(rec.z) * 5);
      for (const gm of activeModel.userData.glowMaterials) gm.opacity = Math.min(1, pulse);
    } else if (id === "cryo-carbine" && activeModel.userData.glowMaterials?.length) {
      const frost = 0.82 + Math.sin(elapsed * 3.4) * 0.14;
      for (const gm of activeModel.userData.glowMaterials) gm.opacity = frost;
    }

    // 13. Combine Hip <-> ADS base pose + Sprint + Look Sway + Breathing + Walk + Recoil + Reload + Inspect + Equip!
    const swayScale = 1 - adsAmount * 0.74;
    const baseX = THREE.MathUtils.lerp(spec.hipPos.x, 0, adsAmount);
    const baseY = THREE.MathUtils.lerp(spec.hipPos.y, -spec.sightY, adsAmount);
    const baseZ = THREE.MathUtils.lerp(spec.hipPos.z, spec.adsZ, adsAmount);

    const baseRx = THREE.MathUtils.lerp(spec.hipRot.x, 0, adsAmount);
    const baseRy = THREE.MathUtils.lerp(spec.hipRot.y, 0, adsAmount);
    const baseRz = THREE.MathUtils.lerp(spec.hipRot.z, 0, adsAmount);

    const sp = state.sprintBlend;
    const spPos = h.sprintPos;
    const spRot = h.sprintRot;

    weaponPivot.position.set(
      baseX + breathX + strideX + look.x * swayScale + spPos[0] * sp + reloadPose.x + inspX,
      baseY + breathY + strideY + look.y * swayScale + state.landSpring * 0.55 - equipDrop + spPos[1] * sp + rec.z * 0.18 + reloadPose.y + inspY,
      baseZ + rec.z + spPos[2] * sp + reloadPose.z + inspZ
    );

    weaponPivot.rotation.set(
      baseRx + breathPitch + stridePitch + look.y * 1.45 * swayScale + state.landSpring * 1.3 + equipPitch + rec.pitch + spRot[0] * sp + reloadPose.rx + pumpBodyPitch + inspRx,
      baseRy + look.x * 1.8 * swayScale + rec.yaw + spRot[1] * sp + reloadPose.ry + inspRy,
      baseRz + breathRoll + strideRoll + state.strafeRoll * swayScale - look.x * 2.1 * swayScale + equipRoll + rec.roll + spRot[2] * sp + reloadPose.rz + pumpBodyRoll + inspRz
    );
  }

  function clear() {
    casings.clear();
    state.inspectActive = false;
    state.slideLocked = false;
    state.pendingShellAt = -1;
    state.pendingDuplexAt = -1;
  }

  return {
    addLookDelta,
    triggerEquip,
    triggerInspect,
    cancelInspect,
    triggerJumpImpulse,
    triggerShot,
    update,
    clear,
  };
}
