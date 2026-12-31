// ============================================================================
// NEON OUTPOST — AAA Name-Matched Weapon Ballistics, Muzzle Atmosphere & Impacts
// ZERO-GC POOLED 60-FPS ENGINE:
// Pre-allocates reusable GPU pools for sprites, spark streaks, 3D ice shards,
// shock rings, 3D ogive projectiles, vapor/railgun beams, dynamic-buffer Tesla
// lightning arcs, and surface decals. ZERO material/geometry/Vector3 allocations
// and ZERO scene.add/remove or GPU dispose() churn during active combat!
// ============================================================================

import * as THREE from "three";

function makeCanvasTex(size, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  draw(ctx, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVfxTextures() {
  const softGlow = makeCanvasTex(128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0.0, "rgba(255,255,255,1.0)");
    g.addColorStop(0.25, "rgba(255,255,255,0.85)");
    g.addColorStop(0.58, "rgba(255,255,255,0.28)");
    g.addColorStop(1.0, "rgba(255,255,255,0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });

  const smokePuff = makeCanvasTex(128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const puffs = [
      [0.50, 0.50, 0.42, 0.65],
      [0.36, 0.44, 0.28, 0.50],
      [0.64, 0.46, 0.27, 0.48],
      [0.48, 0.62, 0.29, 0.46],
      [0.54, 0.34, 0.24, 0.42],
    ];
    for (const [px, py, r, a] of puffs) {
      const g = ctx.createRadialGradient(px * w, py * h, 2, px * w, py * h, r * w);
      g.addColorStop(0.0, `rgba(255,255,255,${a})`);
      g.addColorStop(0.55, `rgba(235,240,245,${a * 0.45})`);
      g.addColorStop(1.0, "rgba(220,225,230,0.0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px * w, py * h, r * w, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  const shockRing = makeCanvasTex(128, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const g = ctx.createRadialGradient(cx, cy, w * 0.24, cx, cy, w * 0.5);
    g.addColorStop(0.0, "rgba(255,255,255,0.0)");
    g.addColorStop(0.52, "rgba(255,255,255,0.12)");
    g.addColorStop(0.76, "rgba(255,255,255,0.95)");
    g.addColorStop(0.90, "rgba(255,255,255,0.45)");
    g.addColorStop(1.0, "rgba(255,255,255,0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });

  const bulletHole = makeCanvasTex(128, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.clearRect(0, 0, w, h);
    const soot = ctx.createRadialGradient(cx, cy, 10, cx, cy, 58);
    soot.addColorStop(0.0, "rgba(12,14,18,0.94)");
    soot.addColorStop(0.45, "rgba(28,30,35,0.68)");
    soot.addColorStop(0.78, "rgba(42,44,48,0.22)");
    soot.addColorStop(1.0, "rgba(30,30,34,0.0)");
    ctx.fillStyle = soot;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(10,12,16,0.85)";
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + (i % 2) * 0.19;
      const len = 28 + (i % 3) * 10;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10);
      ctx.lineTo(cx + Math.cos(a + 0.08) * (len * 0.6), cy + Math.sin(a + 0.08) * (len * 0.6));
      ctx.lineTo(cx + Math.cos(a - 0.04) * len, cy + Math.sin(a - 0.04) * len);
      ctx.stroke();
    }
    ctx.fillStyle = "#07080a";
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
  });

  const frostStar = makeCanvasTex(128, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.clearRect(0, 0, w, h);
    const frost = ctx.createRadialGradient(cx, cy, 4, cx, cy, 58);
    frost.addColorStop(0.0, "rgba(235,252,255,0.95)");
    frost.addColorStop(0.42, "rgba(120,225,255,0.68)");
    frost.addColorStop(0.78, "rgba(95,205,255,0.20)");
    frost.addColorStop(1.0, "rgba(100,210,255,0.0)");
    ctx.fillStyle = frost;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(225,250,255,0.92)";
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
      ctx.stroke();
      for (const side of [-1, 1]) {
        const bx = cx + Math.cos(a) * 32;
        const by = cy + Math.sin(a) * 32;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a + side * 0.6) * 14, by + Math.sin(a + side * 0.6) * 14);
        ctx.stroke();
      }
    }
  });

  const slagCrater = makeCanvasTex(128, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.clearRect(0, 0, w, h);
    const outer = ctx.createRadialGradient(cx, cy, 12, cx, cy, 60);
    outer.addColorStop(0.0, "rgba(255,245,195,0.96)");
    outer.addColorStop(0.28, "rgba(255,155,40,0.88)");
    outer.addColorStop(0.55, "rgba(110,35,12,0.72)");
    outer.addColorStop(0.82, "rgba(18,16,18,0.48)");
    outer.addColorStop(1.0, "rgba(15,15,18,0.0)");
    ctx.fillStyle = outer;
    ctx.fillRect(0, 0, w, h);
  });

  return { softGlow, smokePuff, shockRing, bulletHole, frostStar, slagCrater };
}

const BULLET_SPECS = Object.freeze({
  "pulse-rifle":     { speed: 175, radius: 0.018, length: 1.15, headColor: 0xe6ffff, glowColor: 0x3df5e0, trailR: 0.011, trailCol: 0x4df5e6, trailLife: 0.24 },
  "void-scatter":    { speed: 140, radius: 0.022, length: 0.72, headColor: 0xffd0ee, glowColor: 0xff3da0, trailR: 0.013, trailCol: 0x99286e, trailLife: 0.24 },
  "hyperion-smg":    { speed: 215, radius: 0.011, length: 0.85, headColor: 0xeafff2, glowColor: 0x4dff9e, trailR: 0.006, trailCol: 0x6bffb2, trailLife: 0.12 },
  "cryo-carbine":    { speed: 170, radius: 0.018, length: 1.05, headColor: 0xffffff, glowColor: 0x66dcff, trailR: 0.020, trailCol: 0xd0f6ff, trailLife: 0.38 },
  "striker-dmr":     { speed: 265, radius: 0.018, length: 1.45, headColor: 0xfff3c8, glowColor: 0xffb84d, trailR: 0.020, trailCol: 0xe2eaef, trailLife: 0.58 },
  "scout-pistol":    { speed: 175, radius: 0.012, length: 0.66, headColor: 0xfff0c2, glowColor: 0xffb347, trailR: 0.007, trailCol: 0xd8dce0, trailLife: 0.15 },
  "vector-repeater": { speed: 195, radius: 0.013, length: 0.76, headColor: 0xfff2cc, glowColor: 0x70a8ff, trailR: 0.007, trailCol: 0xc2d4ea, trailLife: 0.16 },
  "scrap-shotgun":   { speed: 135, radius: 0.016, length: 0.55, headColor: 0xfff0b8, glowColor: 0xff8c2b, trailR: 0.012, trailCol: 0xb6bac0, trailLife: 0.26 },
  "trench-rifle":    { speed: 190, radius: 0.016, length: 1.05, headColor: 0xfff1bf, glowColor: 0xffae3d, trailR: 0.013, trailCol: 0xc8cfd4, trailLife: 0.36 },
});

// ============================================================================
// ZERO-GC POOLED VFX ENGINE
// ============================================================================

export function createWeaponVfx({
  scene,
  camera,
  getEnvironment = () => ({ mapId: "orbital", onSand: false }),
}) {
  const tex = createVfxTextures();
  const vfxRoot = new THREE.Group();
  vfxRoot.name = "weapon-vfx-pool";
  scene.add(vfxRoot);

  // Shared immutable geometries (allocated ONCE at startup)
  const unitBeamGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
  const bulletProfile = [
    [0.001, -0.50], [0.75, -0.48], [1.0, -0.20], [0.95, 0.16], [0.55, 0.38], [0.001, 0.52],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const bulletOgiveGeo = new THREE.LatheGeometry(bulletProfile, 10);
  const sparkStreakGeo = new THREE.BoxGeometry(0.016, 0.016, 0.18);
  const iceShardGeo = new THREE.ConeGeometry(0.032, 0.125, 5);
  const planeGeo = new THREE.PlaneGeometry(1, 1);

  // Shared momentary impact PointLight
  const impactLight = new THREE.PointLight(0xffb84d, 0, 9.0, 1.8);
  scene.add(impactLight);
  let impactLightTimer = 0;

  // Scratch math temporaries (ZERO per-shot Vector3/Quaternion heap churn!)
  const _dir = new THREE.Vector3();
  const _dirNorm = new THREE.Vector3();
  const _mid = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
  const _fwd = new THREE.Vector3(0, 0, 1);
  const _quat = new THREE.Quaternion();
  const _ringQuat = new THREE.Quaternion();
  const _surfQuat = new THREE.Quaternion();
  const _right = new THREE.Vector3();
  const _normal = new THREE.Vector3();
  const _pos = new THREE.Vector3();
  const _vel = new THREE.Vector3();
  const _pt = new THREE.Vector3();
  const _forkEnd = new THREE.Vector3();
  const _look = new THREE.Vector3();
  const MAX_BOLT_VERTS = 16;
  const _mainBoltPts = Array.from({ length: MAX_BOLT_VERTS }, () => new THREE.Vector3());

  // --------------------------------------------------------------------------
  // PRE-ALLOCATED GPU POOLS
  // --------------------------------------------------------------------------
  const spritePool = [];
  let spriteCursor = 0;
  for (let i = 0; i < 84; i += 1) {
    const mat = new THREE.SpriteMaterial({
      map: tex.softGlow,
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const mesh = new THREE.Sprite(mat);
    mesh.visible = false;
    vfxRoot.add(mesh);
    spritePool.push({
      active: false, mesh, mat,
      vel: new THREE.Vector3(),
      size: 0.2, endScale: 2.0, baseOpacity: 0.7,
      age: 0, life: 0.3, drag: 0.94, rise: 0.35,
    });
  }

  const sparkPool = [];
  let sparkCursor = 0;
  for (let i = 0; i < 72; i += 1) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffb640,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(sparkStreakGeo, mat);
    mesh.visible = false;
    vfxRoot.add(mesh);
    sparkPool.push({
      active: false, mesh, mat,
      vel: new THREE.Vector3(),
      length: 1.0, gravity: 15, baseOpacity: 0.96, age: 0, life: 0.25,
    });
  }

  const shardPool = [];
  let shardCursor = 0;
  for (let i = 0; i < 28; i += 1) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xb6f2ff,
      emissive: 0x3ec8ff,
      emissiveIntensity: 0.45,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0,
    });
    const mesh = new THREE.Mesh(iceShardGeo, mat);
    mesh.visible = false;
    vfxRoot.add(mesh);
    shardPool.push({
      active: false, mesh, mat,
      vel: new THREE.Vector3(),
      spinX: 0, spinY: 0, spinZ: 0,
      baseScale: 1, baseOpacity: 0.88, age: 0, life: 0.5,
    });
  }

  const ringPool = [];
  let ringCursor = 0;
  for (let i = 0; i < 32; i += 1) {
    const mat = new THREE.MeshBasicMaterial({
      map: tex.shockRing,
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(planeGeo, mat);
    mesh.visible = false;
    vfxRoot.add(mesh);
    ringPool.push({
      active: false, mesh, mat,
      startSize: 0.1, endSize: 0.5, baseOpacity: 0.9, age: 0, life: 0.2,
    });
  }

  const projPool = [];
  let projCursor = 0;
  for (let i = 0; i < 36; i += 1) {
    const group = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x3df5e0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const haloMesh = new THREE.Mesh(bulletOgiveGeo, haloMat);
    const coreMesh = new THREE.Mesh(bulletOgiveGeo, coreMat);
    group.add(haloMesh, coreMesh);
    group.visible = false;
    vfxRoot.add(group);
    projPool.push({
      active: false, group, coreMesh, haloMesh, coreMat, haloMat,
      start: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      totalLen: 1, age: 0, life: 0.1, baseOpacity: 0.98,
    });
  }

  const trailPool = [];
  let trailCursor = 0;
  for (let i = 0; i < 48; i += 1) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const mesh = new THREE.Mesh(unitBeamGeo, mat);
    mesh.visible = false;
    vfxRoot.add(mesh);
    trailPool.push({
      active: false, mesh, mat,
      radius: 0.01, totalLen: 1, expand: 2.0, baseOpacity: 0.35,
      fadePower: 1.35, age: 0, life: 0.25,
    });
  }

  const boltPool = [];
  let boltCursor = 0;
  for (let i = 0; i < 36; i += 1) {
    const positions = new Float32Array(MAX_BOLT_VERTS * 3);
    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", posAttr);
    geo.setDrawRange(0, 2);
    const mat = new THREE.LineBasicMaterial({
      color: 0xff8c2b,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });
    const line = new THREE.Line(geo, mat);
    line.visible = false;
    line.frustumCulled = false;
    vfxRoot.add(line);
    boltPool.push({ active: false, line, geo, posAttr, mat, age: 0, life: 0.12 });
  }

  const decalPool = [];
  let decalCursor = 0;
  for (let i = 0; i < 42; i += 1) {
    const group = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({
      map: tex.bulletHole,
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const coreMesh = new THREE.Mesh(planeGeo, coreMat);
    const glowMat = new THREE.MeshBasicMaterial({
      map: tex.softGlow,
      color: 0xffa838,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const glowMesh = new THREE.Mesh(planeGeo, glowMat);
    glowMesh.position.z = 0.004;
    group.add(coreMesh, glowMesh);
    group.visible = false;
    vfxRoot.add(group);
    decalPool.push({
      active: false, group, coreMesh, glowMesh, coreMat, glowMat,
      hasGlow: false, glowBaseOpacity: 0.85, coreBaseOpacity: 0.9,
      age: 0, life: 4.5,
    });
  }

  // --------------------------------------------------------------------------
  // ZERO-ALLOCATION SPAWNERS
  // --------------------------------------------------------------------------
  function spawnSprite(px, py, pz, vx, vy, vz, color, map, size, endScale, opacity, life, additive = false, drag = 0.94, rise = 0.35) {
    const p = spritePool[spriteCursor];
    spriteCursor = (spriteCursor + 1) % spritePool.length;
    p.active = true;
    p.mesh.visible = true;
    p.mesh.position.set(px, py, pz);
    p.mesh.scale.setScalar(size);
    p.mat.map = map;
    p.mat.color.setHex(color);
    p.mat.opacity = opacity;
    p.mat.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    p.vel.set(vx, vy, vz);
    p.size = size;
    p.endScale = endScale;
    p.baseOpacity = opacity;
    p.age = 0;
    p.life = life;
    p.drag = drag;
    p.rise = rise;
  }

  function spawnSparkStreak(px, py, pz, vx, vy, vz, color, length = 1.0, life = 0.28, gravity = 15) {
    const p = sparkPool[sparkCursor];
    sparkCursor = (sparkCursor + 1) % sparkPool.length;
    p.active = true;
    p.mesh.visible = true;
    p.mesh.position.set(px, py, pz);
    p.mesh.scale.set(1, 1, length);
    p.mat.color.setHex(color);
    p.mat.opacity = 0.96;
    p.vel.set(vx, vy, vz);
    _look.set(px + vx, py + vy, pz + vz);
    p.mesh.lookAt(_look);
    p.length = length;
    p.gravity = gravity;
    p.baseOpacity = 0.96;
    p.age = 0;
    p.life = life;
  }

  function spawnIceShard(px, py, pz, vx, vy, vz, life = 0.55) {
    const p = shardPool[shardCursor];
    shardCursor = (shardCursor + 1) % shardPool.length;
    p.active = true;
    p.mesh.visible = true;
    p.mesh.position.set(px, py, pz);
    const s = 0.55 + Math.random() * 0.85;
    p.mesh.scale.set(s, s * (0.9 + Math.random() * 0.5), s);
    p.mesh.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
    p.mat.opacity = 0.88;
    p.vel.set(vx, vy, vz);
    p.spinX = (Math.random() - 0.5) * 18;
    p.spinY = (Math.random() - 0.5) * 18;
    p.spinZ = (Math.random() - 0.5) * 18;
    p.baseScale = s;
    p.baseOpacity = 0.88;
    p.age = 0;
    p.life = life;
  }

  function spawnShockRing(px, py, pz, quat, lookAtCamera, color, startSize, endSize, opacity, life) {
    const p = ringPool[ringCursor];
    ringCursor = (ringCursor + 1) % ringPool.length;
    p.active = true;
    p.mesh.visible = true;
    p.mesh.position.set(px, py, pz);
    if (quat) p.mesh.quaternion.copy(quat);
    else if (lookAtCamera) p.mesh.lookAt(camera.position);
    p.mesh.scale.setScalar(startSize);
    p.mat.color.setHex(color);
    p.mat.opacity = opacity;
    p.startSize = startSize;
    p.endSize = endSize;
    p.baseOpacity = opacity;
    p.age = 0;
    p.life = life;
  }

  function spawnBeamSegment(mx, my, mz, quat, radius, len, color, opacity, life, additive = false, expand = 0, fadePower = 1.0) {
    const p = trailPool[trailCursor];
    trailCursor = (trailCursor + 1) % trailPool.length;
    p.active = true;
    p.mesh.visible = true;
    p.mesh.position.set(mx, my, mz);
    p.mesh.quaternion.copy(quat);
    p.mesh.scale.set(radius, len, radius);
    p.mat.color.setHex(color);
    p.mat.opacity = opacity;
    p.mat.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    p.radius = radius;
    p.totalLen = len;
    p.expand = expand;
    p.baseOpacity = opacity;
    p.fadePower = fadePower;
    p.age = 0;
    p.life = life;
  }

  function writeBoltLine(a, b, colorHex, jitter, segCount, life, recordPts = false) {
    const segs = Math.min(MAX_BOLT_VERTS - 1, Math.max(2, segCount));
    const slot = boltPool[boltCursor];
    boltCursor = (boltCursor + 1) % boltPool.length;
    slot.active = true;
    slot.line.visible = true;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.98;
    slot.age = 0;
    slot.life = life;

    const attr = slot.posAttr;
    attr.setXYZ(0, a.x, a.y, a.z);
    if (recordPts) _mainBoltPts[0].copy(a);
    for (let i = 1; i < segs; i += 1) {
      const u = i / segs;
      const taper = Math.sin(u * Math.PI) * jitter;
      const x = a.x + (b.x - a.x) * u + (Math.random() - 0.5) * taper;
      const y = a.y + (b.y - a.y) * u + (Math.random() - 0.5) * taper;
      const z = a.z + (b.z - a.z) * u + (Math.random() - 0.5) * taper;
      attr.setXYZ(i, x, y, z);
      if (recordPts) _mainBoltPts[i].set(x, y, z);
    }
    attr.setXYZ(segs, b.x, b.y, b.z);
    if (recordPts) _mainBoltPts[segs].copy(b);
    slot.geo.setDrawRange(0, segs + 1);
    attr.needsUpdate = true;
    return segs;
  }

  function spawnLightningArc(startPt, endPt, colorHex, jitter = 0.24, life = 0.11, branches = 0) {
    const dist = startPt.distanceTo(endPt);
    const segs = Math.min(14, Math.max(5, Math.floor(dist / 1.4)));
    const usedSegs = writeBoltLine(startPt, endPt, colorHex, jitter, segs, life, branches > 0);
    // Bright white-hot inner core filament
    writeBoltLine(startPt, endPt, 0xffffff, jitter * 0.55, Math.max(4, segs - 2), life, false);

    for (let b = 0; b < branches; b += 1) {
      const idx = 1 + Math.floor(Math.random() * Math.max(1, usedSegs - 1));
      const root = _mainBoltPts[idx];
      _forkEnd.set(
        root.x + (Math.random() - 0.5) * 1.1,
        root.y + (Math.random() - 0.5) * 1.1,
        root.z + (Math.random() - 0.5) * 1.1
      );
      writeBoltLine(root, _forkEnd, 0x9ce4ff, jitter * 0.7, 4, life, false);
    }
  }

  // --------------------------------------------------------------------------
  // OUTSIDE-THE-GUN BARREL & MUZZLE ATMOSPHERE (PER-WEAPON SIGNATURE!)
  // --------------------------------------------------------------------------
  function spawnMuzzleAtmosphere(startPos, dir, weapon, povDetail) {
    if (povDetail <= 0) return;
    const id = weapon?.id || "pulse-rifle";
    _right.crossVectors(dir, _up);
    if (_right.lengthSq() < 0.01) _right.set(1, 0, 0);
    else _right.normalize();

    if (id === "cryo-carbine") {
      for (let i = 0; i < 3; i += 1) {
        const back = -0.10 - i * 0.07;
        const rSpread = (Math.random() - 0.5) * 1.1;
        spawnSprite(
          startPos.x + dir.x * back, startPos.y + dir.y * back, startPos.z + dir.z * back,
          _right.x * rSpread + dir.x * 0.7, _right.y * rSpread - 0.25 + Math.random() * 0.4 + dir.y * 0.7, _right.z * rSpread + dir.z * 0.7,
          0xc8f4ff, tex.smokePuff, 0.14 + Math.random() * 0.06, 2.6, 0.36, 0.44, false, 0.94, -0.35
        );
      }
      spawnSprite(
        startPos.x, startPos.y, startPos.z,
        dir.x * 1.4, dir.y * 1.4, dir.z * 1.4,
        0x7ae6ff, tex.softGlow, 0.24, 1.8, 0.65, 0.11, true, 0.94, 0.35
      );
    } else if (id === "solaris-railgun") {
      _ringQuat.setFromUnitVectors(_fwd, dir);
      spawnShockRing(
        startPos.x + dir.x * 0.12, startPos.y + dir.y * 0.12, startPos.z + dir.z * 0.12,
        _ringQuat, false, 0xffcf6a, 0.12, 0.62, 0.85, 0.16
      );
      for (let i = 0; i < 4; i += 1) {
        const b = -0.15 * Math.random();
        const spd = 5 + Math.random() * 4;
        const rs = (Math.random() - 0.5) * 2.5;
        spawnSparkStreak(
          startPos.x + dir.x * b, startPos.y + dir.y * b, startPos.z + dir.z * b,
          dir.x * spd + _right.x * rs, dir.y * spd + _right.y * rs + Math.random() * 1.8, dir.z * spd + _right.z * rs,
          0xffd26a, 1.4, 0.22, 5
        );
      }
      spawnSprite(
        startPos.x, startPos.y, startPos.z,
        dir.x * 1.2, dir.y * 1.2 + 0.55, dir.z * 1.2,
        0xffcf94, tex.smokePuff, 0.22, 2.8, 0.32, 0.48, false, 0.94, 0.35
      );
    } else if (id === "volt-burst") {
      for (let i = 0; i < 3; i += 1) {
        const b = -0.12 - Math.random() * 0.14;
        const rs = (Math.random() - 0.5) * 3.8;
        spawnSparkStreak(
          startPos.x + dir.x * b, startPos.y + dir.y * b, startPos.z + dir.z * b,
          _right.x * rs, _right.y * rs + (Math.random() - 0.3) * 3.0, _right.z * rs,
          i === 0 ? 0xaee8ff : 0xff9838, 1.1, 0.14, 6
        );
      }
    } else if (id === "striker-dmr") {
      for (let si = 0; si < 2; si += 1) {
        const s = si === 0 ? -1 : 1;
        spawnSprite(
          startPos.x - dir.x * 0.04 + _right.x * s * 0.06,
          startPos.y - dir.y * 0.04 + _right.y * s * 0.06,
          startPos.z - dir.z * 0.04 + _right.z * s * 0.06,
          _right.x * s * 3.2, _right.y * s * 3.2 + 0.35, _right.z * s * 3.2,
          0xd9dee3, tex.smokePuff, 0.16, 2.5, 0.34, 0.36, false, 0.88, 0.35
        );
      }
      _ringQuat.setFromUnitVectors(_fwd, dir);
      spawnShockRing(
        startPos.x + dir.x * 0.08, startPos.y + dir.y * 0.08, startPos.z + dir.z * 0.08,
        _ringQuat, false, 0xffd78c, 0.08, 0.44, 0.62, 0.12
      );
    } else if (id === "scrap-shotgun") {
      for (let i = 0; i < 2; i += 1) {
        const spd = 1.8 + i * 0.8;
        spawnSprite(
          startPos.x + dir.x * 0.06 * i, startPos.y + dir.y * 0.06 * i, startPos.z + dir.z * 0.06 * i,
          dir.x * spd + (Math.random() - 0.5) * 0.5, dir.y * spd + 0.45, dir.z * spd + (Math.random() - 0.5) * 0.5,
          0xc2c6ca, tex.smokePuff, 0.22 + i * 0.05, 2.8, 0.36, 0.52, false, 0.90, 0.35
        );
      }
      for (let i = 0; i < 4; i += 1) {
        const spd = 6 + Math.random() * 5;
        const rs = (Math.random() - 0.5) * 3.2;
        spawnSparkStreak(
          startPos.x, startPos.y, startPos.z,
          dir.x * spd + _right.x * rs, dir.y * spd + _right.y * rs + (Math.random() - 0.3) * 2.2, dir.z * spd + _right.z * rs,
          0xffa63d, 1.2, 0.18, 11
        );
      }
    } else if (id === "void-scatter") {
      _ringQuat.setFromUnitVectors(_fwd, dir);
      spawnShockRing(
        startPos.x + dir.x * 0.08, startPos.y + dir.y * 0.08, startPos.z + dir.z * 0.08,
        _ringQuat, false, 0xff4da6, 0.10, 0.52, 0.78, 0.15
      );
      spawnSprite(
        startPos.x, startPos.y, startPos.z,
        dir.x * 1.4, dir.y * 1.4 + 0.35, dir.z * 1.4,
        0x6b2050, tex.smokePuff, 0.20, 2.4, 0.38, 0.38, false, 0.94, 0.35
      );
    } else if (id === "pulse-rifle") {
      spawnSprite(
        startPos.x, startPos.y, startPos.z,
        dir.x * 1.3, dir.y * 1.3 + 0.4, dir.z * 1.3,
        0x9cf7ec, tex.smokePuff, 0.12, 2.1, 0.24, 0.28, false, 0.94, 0.35
      );
    } else if (id === "hyperion-smg") {
      spawnSprite(
        startPos.x, startPos.y, startPos.z,
        dir.x * 0.9, dir.y * 0.9 + 0.35, dir.z * 0.9,
        0xaef7d0, tex.smokePuff, 0.085, 1.8, 0.18, 0.22, false, 0.94, 0.35
      );
    } else {
      const puffSize = id === "trench-rifle" ? 0.16 : 0.10;
      spawnSprite(
        startPos.x, startPos.y, startPos.z,
        dir.x * 1.2, dir.y * 1.2 + 0.42, dir.z * 1.2,
        0xc8cdd2, tex.smokePuff, puffSize, 2.4, id === "trench-rifle" ? 0.30 : 0.22, id === "trench-rifle" ? 0.42 : 0.28, false, 0.91, 0.35
      );
    }
  }

  // --------------------------------------------------------------------------
  // ALL 11 ULTRA-REALISTIC BULLET / PROJECTILE FLIGHT EFFECTS
  // --------------------------------------------------------------------------
  function spawnShotVfx(start, end, weaponOrColor = 0x3df5e0, preset = { povDetail: 1, tracerStride: 1 }, isFirstPellet = true) {
    const weapon = typeof weaponOrColor === "object" && weaponOrColor ? weaponOrColor : null;
    const id = weapon?.id || "pulse-rifle";
    const povDetail = preset?.povDetail ?? 1;

    _dir.subVectors(end, start);
    const len = Math.max(0.15, _dir.length());
    _dirNorm.copy(_dir).multiplyScalar(1 / len);
    _mid.addVectors(start, end).multiplyScalar(0.5);
    _quat.setFromUnitVectors(_up, _dirNorm);

    if (isFirstPellet) {
      spawnMuzzleAtmosphere(start, _dirNorm, weapon, povDetail);
    }

    // 1. SOLARIS RAILGUN — Hypersonic Solar-Amber Railbeam + Expanding Mach Shock Rings!
    if (id === "solaris-railgun") {
      const beamLife = 0.24 + povDetail * 0.12;
      spawnBeamSegment(_mid.x, _mid.y, _mid.z, _quat, 0.062, len, 0xffa838, 0.72, beamLife, true, 0, 1.0);
      spawnBeamSegment(_mid.x, _mid.y, _mid.z, _quat, 0.022, len, 0xfff8dc, 0.98, beamLife, true, 0, 1.0);

      const ringCount = Math.min(6, Math.max(2, Math.floor(len / 4.2)));
      _ringQuat.setFromUnitVectors(_fwd, _dirNorm);
      for (let r = 1; r <= ringCount; r += 1) {
        const f = r / (ringCount + 1);
        spawnShockRing(
          start.x + (end.x - start.x) * f,
          start.y + (end.y - start.y) * f,
          start.z + (end.z - start.z) * f,
          _ringQuat, false, 0xffdc7a, 0.14, 0.72, 0.88, 0.24 + r * 0.025
        );
      }
      return;
    }

    // 2. VOLT BURST — Twin Forked Crackling High-Voltage Tesla Lightning Bolts!
    if (id === "volt-burst") {
      spawnLightningArc(start, end, 0xff8c2b, 0.28, 0.16 + povDetail * 0.05, povDetail > 0 ? 3 : 0);
      spawnLightningArc(start, end, 0x8ce4ff, 0.18, 0.13 + povDetail * 0.04, povDetail > 0 ? 1 : 0);
      return;
    }

    // 3. REAL 3D FLYING BULLETS, PLASMA BOLTS, CRYO LANCES, VOID ORBS & BUCKSHOT!
    const sp = BULLET_SPECS[id] || BULLET_SPECS["pulse-rifle"];
    const flightLife = THREE.MathUtils.clamp(len / sp.speed, 0.045, 0.18);

    const proj = projPool[projCursor];
    projCursor = (projCursor + 1) % projPool.length;
    proj.active = true;
    proj.group.visible = true;
    proj.coreMat.color.setHex(sp.headColor);
    proj.coreMat.opacity = 0.98;
    proj.haloMat.color.setHex(sp.glowColor);
    proj.haloMat.opacity = 0.72;
    proj.coreMesh.scale.set(sp.radius * 0.72, sp.length * 0.68, sp.radius * 0.72);
    proj.haloMesh.scale.set(sp.radius * 1.65, sp.length, sp.radius * 1.65);
    proj.group.quaternion.copy(_quat);
    const spawnOffset = Math.min(len * 0.35, sp.length * 0.55);
    proj.start.copy(start).addScaledVector(_dirNorm, spawnOffset);
    proj.dir.copy(_dirNorm);
    proj.group.position.copy(proj.start);
    proj.totalLen = Math.max(0.2, len - spawnOffset);
    proj.age = 0;
    proj.life = flightLife;
    proj.baseOpacity = 0.98;

    // Supersonic vapor / cordite smoke / cryo nitrogen mist contrail!
    if (sp.trailR > 0 && povDetail > 0) {
      const trailOpacity = id === "pulse-rifle" ? 0.44 : id === "cryo-carbine" ? 0.42 : id === "striker-dmr" ? 0.36 : 0.28;
      const expand = id === "cryo-carbine" ? 3.2 : 2.4;
      spawnBeamSegment(_mid.x, _mid.y, _mid.z, _quat, sp.trailR, len, sp.trailCol, trailOpacity, sp.trailLife, false, expand, 1.35);
    }

    // Extra cryo floating frost wisps along the Cryo Carbine path!
    if (id === "cryo-carbine" && povDetail > 0 && len > 2.5) {
      const steps = Math.min(3, Math.floor(len / 5));
      for (let i = 1; i <= steps; i += 1) {
        const f = i / (steps + 1);
        spawnSprite(
          start.x + (end.x - start.x) * f,
          start.y + (end.y - start.y) * f,
          start.z + (end.z - start.z) * f,
          (Math.random() - 0.5) * 0.4, -0.2, (Math.random() - 0.5) * 0.4,
          0xc2f4ff, tex.smokePuff, 0.16, 2.4, 0.28, 0.42, false, 0.94, -0.25
        );
      }
    }
  }

  // --------------------------------------------------------------------------
  // ALL 11 ULTRA-REALISTIC, SURFACE-AWARE BULLET IMPACTS
  // --------------------------------------------------------------------------
  function spawnImpactVfx(point, weapon = null, hit = null, preset = { povDetail: 1 }) {
    const id = weapon?.id || "pulse-rifle";
    const color = weapon?.color ?? 0x3df5e0;
    const povDetail = preset?.povDetail ?? 1;
    const env = getEnvironment() || { mapId: "orbital", onSand: false };
    const hitEnemy = Boolean(hit?.object?.userData?.enemy || hit?.object?.userData?.abilityEffect);

    if (hit && hit.face) {
      _normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
    } else {
      _normal.subVectors(camera.position, point).normalize();
    }
    _surfQuat.setFromUnitVectors(_fwd, _normal);

    // 1. Pooled bespoke surface decal (frost star, molten slag crater, energy scorch, or bullet hole)
    if (hit && hit.face && !hitEnemy && povDetail > 0) {
      const d = decalPool[decalCursor];
      decalCursor = (decalCursor + 1) % decalPool.length;
      d.active = true;
      d.group.visible = true;
      d.group.position.copy(point).addScaledVector(_normal, 0.015);
      d.group.quaternion.copy(_surfQuat);
      d.group.rotateZ(Math.random() * Math.PI * 2);

      const isCryo = id === "cryo-carbine";
      const isRail = id === "solaris-railgun";
      const isEnergy = isRail || id === "void-scatter" || id === "volt-burst" || id === "pulse-rifle";
      const dSize = isRail ? 0.48 : isCryo ? 0.38 : (id === "void-scatter" || id === "striker-dmr" || id === "scrap-shotgun") ? 0.28 : 0.20;

      d.coreMat.map = isCryo ? tex.frostStar : isRail ? tex.slagCrater : tex.bulletHole;
      d.coreMat.color.setHex(isCryo ? 0xdaf8ff : 0xffffff);
      d.coreBaseOpacity = isCryo ? 0.88 : 0.92;
      d.coreMat.opacity = d.coreBaseOpacity;
      d.coreMesh.scale.setScalar(dSize);

      d.hasGlow = isEnergy || id === "striker-dmr" || id === "trench-rifle" || id === "scrap-shotgun";
      d.glowMesh.visible = d.hasGlow;
      if (d.hasGlow) {
        d.glowMat.color.setHex(isRail ? 0xffa838 : isEnergy ? color : 0xff8c30);
        d.glowBaseOpacity = isRail ? 0.92 : isEnergy ? 0.72 : 0.48;
        d.glowMat.opacity = d.glowBaseOpacity;
        d.glowMesh.scale.setScalar(dSize * (isRail ? 1.55 : 1.15));
      }
      d.age = 0;
      d.life = isRail ? 6.8 : isCryo ? 5.6 : 4.5;
    }

    // 2. Momentary Impact Flash Light + Bright Core Glow Sprite
    const isHeavy = id === "solaris-railgun" || id === "void-scatter" || id === "striker-dmr" || id === "scrap-shotgun";
    const flashCol = (id === "scout-pistol" || id === "trench-rifle" || id === "scrap-shotgun" || id === "striker-dmr") ? 0xffc66e : color;
    if (povDetail > 0 && (isHeavy || id === "cryo-carbine" || id === "volt-burst" || id === "pulse-rifle")) {
      impactLight.position.copy(point).addScaledVector(_normal, 0.25);
      impactLight.color.setHex(flashCol);
      impactLight.intensity = id === "solaris-railgun" ? 6.5 : isHeavy ? 3.8 : 2.6;
      impactLightTimer = id === "solaris-railgun" ? 0.14 : 0.08;
    }

    const nx = _normal.x, ny = _normal.y, nz = _normal.z;
    spawnSprite(
      point.x + nx * 0.05, point.y + ny * 0.05, point.z + nz * 0.05,
      nx * 0.3, ny * 0.3, nz * 0.3,
      0xffffff, tex.softGlow, id === "solaris-railgun" ? 0.85 : isHeavy ? 0.44 : 0.28,
      0.35, 0.95, id === "solaris-railgun" ? 0.18 : 0.09, true
    );
    spawnSprite(
      point.x + nx * 0.06, point.y + ny * 0.06, point.z + nz * 0.06,
      nx * 0.4, ny * 0.4, nz * 0.4,
      flashCol, tex.softGlow, id === "solaris-railgun" ? 1.35 : isHeavy ? 0.65 : 0.40,
      1.45, 0.78, id === "solaris-railgun" ? 0.26 : 0.13, true
    );

    // 3. Name-Matched Bespoke Impact Explosions / Shards / Lightning / Dust!
    const dustColor = hitEnemy
      ? 0x7b8894
      : env.mapId === "beach"
        ? (env.onSand ? 0xdec494 : 0xc6b08c)
        : 0x9aa6b2;

    if (id === "solaris-railgun") {
      spawnShockRing(point.x + nx * 0.06, point.y + ny * 0.06, point.z + nz * 0.06, _surfQuat, false, 0xffd268, 0.18, 1.55, 0.95, 0.28);
      spawnShockRing(point.x + nx * 0.08, point.y + ny * 0.08, point.z + nz * 0.08, null, true, 0xfff0b0, 0.12, 0.95, 0.85, 0.18);
      const count = povDetail > 0 ? 11 : 4;
      for (let i = 0; i < count; i += 1) {
        const ns = 3.5 + Math.random() * 5.5;
        spawnSparkStreak(
          point.x, point.y, point.z,
          nx * ns + (Math.random() - 0.5) * 9, ny * ns + 2 + Math.random() * 5.5, nz * ns + (Math.random() - 0.5) * 9,
          i % 3 === 0 ? 0xffffff : 0xffb640, 1.8, 0.36 + Math.random() * 0.22, 15
        );
      }
      if (povDetail > 0) {
        for (let i = 0; i < 3; i += 1) {
          const ns = 1.2 + Math.random();
          spawnSprite(
            point.x + nx * 0.12, point.y + ny * 0.12, point.z + nz * 0.12,
            nx * ns + (Math.random() - 0.5) * 1.4, ny * ns + 1.4 + Math.random(), nz * ns + (Math.random() - 0.5) * 1.4,
            i === 0 ? 0xffb066 : 0x5c5c62, tex.smokePuff, 0.34 + i * 0.10, 2.9, 0.42, 0.65, false, 0.94, 0.85
          );
        }
      }
    } else if (id === "cryo-carbine") {
      spawnShockRing(point.x + nx * 0.05, point.y + ny * 0.05, point.z + nz * 0.05, _surfQuat, false, 0x8aeaff, 0.10, 0.72, 0.88, 0.22);
      const shardCount = povDetail > 0 ? 6 : 2;
      for (let i = 0; i < shardCount; i += 1) {
        const ns = 2.4 + Math.random() * 3.8;
        spawnIceShard(
          point.x + nx * 0.05, point.y + ny * 0.05, point.z + nz * 0.05,
          nx * ns + (Math.random() - 0.5) * 5.2, ny * ns + 1.6 + Math.random() * 3.8, nz * ns + (Math.random() - 0.5) * 5.2,
          0.48 + Math.random() * 0.25
        );
      }
      if (povDetail > 0) {
        for (let i = 0; i < 3; i += 1) {
          const ns = 0.9 + Math.random() * 0.8;
          spawnSprite(
            point.x + nx * 0.10, point.y + ny * 0.10, point.z + nz * 0.10,
            nx * ns + (Math.random() - 0.5) * 1.2, ny * ns + 0.3 + Math.random() * 0.5, nz * ns + (Math.random() - 0.5) * 1.2,
            0xc8f4ff, tex.smokePuff, 0.28 + Math.random() * 0.12, 2.6, 0.44, 0.56, false, 0.94, -0.35
          );
        }
      }
    } else if (id === "volt-burst") {
      spawnShockRing(point.x + nx * 0.04, point.y + ny * 0.04, point.z + nz * 0.04, null, true, 0xff9a38, 0.08, 0.56, 0.88, 0.14);
      if (povDetail > 0) {
        for (let a = 0; a < 3; a += 1) {
          const push = 0.18 + Math.random() * 0.42;
          _pt.set(
            point.x + nx * push + (Math.random() - 0.5) * 0.85,
            point.y + ny * push + (Math.random() - 0.5) * 0.85,
            point.z + nz * push + (Math.random() - 0.5) * 0.85
          );
          spawnLightningArc(point, _pt, a === 0 ? 0x9ce8ff : 0xff8c2b, 0.16, 0.12, 0);
        }
      }
      for (let i = 0; i < (povDetail > 0 ? 6 : 2); i += 1) {
        const ns = 2.8 + Math.random() * 4.2;
        spawnSparkStreak(
          point.x, point.y, point.z,
          nx * ns + (Math.random() - 0.5) * 6, ny * ns + 1.5 + Math.random() * 4, nz * ns + (Math.random() - 0.5) * 6,
          i % 2 === 0 ? 0xa6ecff : 0xff9a36, 1.3, 0.24 + Math.random() * 0.14
        );
      }
    } else if (id === "void-scatter") {
      spawnShockRing(point.x + nx * 0.05, point.y + ny * 0.05, point.z + nz * 0.05, _surfQuat, false, 0xff4da6, 0.10, 0.62, 0.90, 0.20);
      for (let i = 0; i < (povDetail > 0 ? 5 : 2); i += 1) {
        const ns = 2.5 + Math.random() * 4.5;
        spawnSparkStreak(
          point.x, point.y, point.z,
          nx * ns + (Math.random() - 0.5) * 6, ny * ns + 1.2 + Math.random() * 3.8, nz * ns + (Math.random() - 0.5) * 6,
          i % 2 === 0 ? 0xff8ad4 : 0xb84dff, 1.3, 0.26
        );
      }
      if (povDetail > 0) {
        spawnSprite(
          point.x + nx * 0.08, point.y + ny * 0.08, point.z + nz * 0.08,
          nx * 0.8, ny * 0.8 + 0.5, nz * 0.8,
          0x5c1a4a, tex.smokePuff, 0.24, 2.3, 0.42, 0.42
        );
      }
    } else if (id === "pulse-rifle") {
      spawnShockRing(point.x + nx * 0.04, point.y + ny * 0.04, point.z + nz * 0.04, _surfQuat, false, 0x3df5e0, 0.07, 0.44, 0.85, 0.15);
      for (let i = 0; i < (povDetail > 0 ? 5 : 2); i += 1) {
        const ns = 2.5 + Math.random() * 3.8;
        spawnSparkStreak(
          point.x, point.y, point.z,
          nx * ns + (Math.random() - 0.5) * 5.2, ny * ns + 1.4 + Math.random() * 3.2, nz * ns + (Math.random() - 0.5) * 5.2,
          i === 0 ? 0xffffff : 0x54f7e6, 1.15, 0.22 + Math.random() * 0.12
        );
      }
      if (povDetail > 0) {
        spawnSprite(
          point.x + nx * 0.06, point.y + ny * 0.06, point.z + nz * 0.06,
          nx * 0.7, ny * 0.7 + 0.6, nz * 0.7,
          hitEnemy ? 0x9cf7ec : dustColor, tex.smokePuff, 0.18, 2.2, 0.30, 0.34
        );
      }
    } else if (id === "striker-dmr" || id === "trench-rifle" || id === "scrap-shotgun") {
      if (id === "striker-dmr") {
        spawnShockRing(point.x + nx * 0.05, point.y + ny * 0.05, point.z + nz * 0.05, _surfQuat, false, dustColor, 0.12, 0.85, 0.65, 0.22);
      }
      const spkCount = povDetail > 0 ? (id === "striker-dmr" ? 8 : 5) : 2;
      for (let i = 0; i < spkCount; i += 1) {
        const ns = 3.2 + Math.random() * 5.5;
        spawnSparkStreak(
          point.x, point.y, point.z,
          nx * ns + (Math.random() - 0.5) * 7.2, ny * ns + 1.6 + Math.random() * 4.5, nz * ns + (Math.random() - 0.5) * 7.2,
          i % 3 === 0 ? 0xfff2c0 : 0xffa638, id === "striker-dmr" ? 1.7 : 1.3, 0.28 + Math.random() * 0.16
        );
      }
      if (povDetail > 0) {
        const puffs = id === "striker-dmr" ? 3 : 2;
        for (let i = 0; i < puffs; i += 1) {
          const ns = 1.3 + Math.random() * 1.4;
          spawnSprite(
            point.x + nx * 0.08, point.y + ny * 0.08, point.z + nz * 0.08,
            nx * ns + (Math.random() - 0.5) * 1.4, ny * ns + 0.8 + Math.random() * 1.1, nz * ns + (Math.random() - 0.5) * 1.4,
            dustColor, tex.smokePuff, (id === "striker-dmr" ? 0.28 : 0.22) + Math.random() * 0.08, 2.7, hitEnemy ? 0.28 : 0.44, 0.46 + Math.random() * 0.14
          );
        }
      }
    } else {
      const spkCol = id === "hyperion-smg" ? 0x86ffc0 : id === "vector-repeater" ? 0x8cbaff : 0xffbe5c;
      for (let i = 0; i < (povDetail > 0 ? 5 : 1); i += 1) {
        const ns = 2.6 + Math.random() * 4.2;
        spawnSparkStreak(
          point.x, point.y, point.z,
          nx * ns + (Math.random() - 0.5) * 5.6, ny * ns + 1.3 + Math.random() * 3.2, nz * ns + (Math.random() - 0.5) * 5.6,
          i === 0 ? 0xfff5d4 : spkCol, 1.35, 0.24 + Math.random() * 0.12
        );
      }
      if (povDetail > 0) {
        spawnSprite(
          point.x + nx * 0.06, point.y + ny * 0.06, point.z + nz * 0.06,
          nx + (Math.random() - 0.5) * 0.8, ny + 0.65, nz + (Math.random() - 0.5) * 0.8,
          dustColor, tex.smokePuff, 0.16, 2.3, hitEnemy ? 0.24 : 0.38, 0.34
        );
      }
    }
  }

  // --------------------------------------------------------------------------
  // ZERO-ALLOCATION PER-FRAME POOL UPDATE LOOP
  // --------------------------------------------------------------------------
  function update(delta) {
    const dt = Math.min(delta, 0.05);

    if (impactLightTimer > 0) {
      impactLightTimer -= dt;
      if (impactLightTimer <= 0) impactLight.intensity = 0;
      else impactLight.intensity *= Math.max(0.4, 1 - dt * 12);
    }

    const dt60 = dt * 60;

    for (let i = 0; i < spritePool.length; i += 1) {
      const p = spritePool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) { p.active = false; p.mesh.visible = false; continue; }
      const t = p.age / p.life;
      p.vel.multiplyScalar(Math.pow(p.drag, dt60));
      p.vel.y += p.rise * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(p.size + (p.size * p.endScale - p.size) * t);
      p.mat.opacity = Math.pow(1 - t, 1.4) * p.baseOpacity;
    }

    for (let i = 0; i < sparkPool.length; i += 1) {
      const p = sparkPool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) { p.active = false; p.mesh.visible = false; continue; }
      const t = p.age / p.life;
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.03) {
        p.mesh.position.y = 0.03;
        p.vel.y = Math.abs(p.vel.y) * 0.42;
        p.vel.x *= 0.70;
        p.vel.z *= 0.70;
      }
      _look.copy(p.mesh.position).add(p.vel);
      p.mesh.lookAt(_look);
      p.mesh.scale.set(1 - t * 0.45, 1 - t * 0.45, Math.max(0.25, p.length * (1 - t * 0.65)));
      p.mat.opacity = (1 - t) * p.baseOpacity;
    }

    for (let i = 0; i < shardPool.length; i += 1) {
      const p = shardPool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) { p.active = false; p.mesh.visible = false; continue; }
      const t = p.age / p.life;
      p.vel.y -= 15.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.04) {
        p.mesh.position.y = 0.04;
        p.vel.y = Math.abs(p.vel.y) * 0.32;
        p.vel.x *= 0.65;
        p.vel.z *= 0.65;
      }
      p.mesh.rotation.x += p.spinX * dt;
      p.mesh.rotation.y += p.spinY * dt;
      p.mesh.rotation.z += p.spinZ * dt;
      if (t > 0.65) {
        const fade = 1 - (t - 0.65) / 0.35;
        p.mat.opacity = fade * p.baseOpacity;
        p.mesh.scale.setScalar(Math.max(0.01, p.baseScale * fade));
      }
    }

    for (let i = 0; i < ringPool.length; i += 1) {
      const p = ringPool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) { p.active = false; p.mesh.visible = false; continue; }
      const t = p.age / p.life;
      const ease = 1 - Math.pow(1 - t, 2.2);
      p.mesh.scale.setScalar(p.startSize + (p.endSize - p.startSize) * ease);
      p.mat.opacity = Math.pow(1 - t, 1.5) * p.baseOpacity;
    }

    for (let i = 0; i < projPool.length; i += 1) {
      const p = projPool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) { p.active = false; p.group.visible = false; continue; }
      const t = p.age / p.life;
      p.group.position.copy(p.start).addScaledVector(p.dir, p.totalLen * t);
      p.coreMat.opacity = (1 - t * 0.25) * p.baseOpacity;
      p.haloMat.opacity = (1 - t * 0.35) * 0.72;
    }

    for (let i = 0; i < trailPool.length; i += 1) {
      const p = trailPool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) { p.active = false; p.mesh.visible = false; continue; }
      const t = p.age / p.life;
      p.mat.opacity = Math.pow(1 - t, p.fadePower) * p.baseOpacity;
      if (p.expand > 0) {
        const w = p.radius * (1 + t * p.expand);
        p.mesh.scale.set(w, p.totalLen, w);
      }
    }

    for (let i = 0; i < boltPool.length; i += 1) {
      const p = boltPool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) { p.active = false; p.line.visible = false; continue; }
      p.mat.opacity = (1 - p.age / p.life) * 0.98;
    }

    for (let i = 0; i < decalPool.length; i += 1) {
      const d = decalPool[i];
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= d.life) { d.active = false; d.group.visible = false; continue; }
      if (d.hasGlow) {
        d.glowMat.opacity = Math.max(0, (1 - d.age / 1.45) * d.glowBaseOpacity);
      }
      if (d.age > d.life - 0.8) {
        const fade = Math.max(0, (d.life - d.age) / 0.8);
        d.coreMat.opacity = fade * d.coreBaseOpacity;
      }
    }
  }

  function clear() {
    for (let i = 0; i < spritePool.length; i += 1) { spritePool[i].active = false; spritePool[i].mesh.visible = false; }
    for (let i = 0; i < sparkPool.length; i += 1) { sparkPool[i].active = false; sparkPool[i].mesh.visible = false; }
    for (let i = 0; i < shardPool.length; i += 1) { shardPool[i].active = false; shardPool[i].mesh.visible = false; }
    for (let i = 0; i < ringPool.length; i += 1) { ringPool[i].active = false; ringPool[i].mesh.visible = false; }
    for (let i = 0; i < projPool.length; i += 1) { projPool[i].active = false; projPool[i].group.visible = false; }
    for (let i = 0; i < trailPool.length; i += 1) { trailPool[i].active = false; trailPool[i].mesh.visible = false; }
    for (let i = 0; i < boltPool.length; i += 1) { boltPool[i].active = false; boltPool[i].line.visible = false; }
    for (let i = 0; i < decalPool.length; i += 1) { decalPool[i].active = false; decalPool[i].group.visible = false; }
    impactLight.intensity = 0;
    impactLightTimer = 0;
  }

  return {
    spawnShotVfx,
    spawnImpactVfx,
    update,
    clear,
  };
}
