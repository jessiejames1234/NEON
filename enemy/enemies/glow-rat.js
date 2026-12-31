import {defineEnemy} from "../define-enemy.js";
import {registerSharedEnemyGeometry} from "../model-utils.js";

// ---------------------------------------------------------------------------
// CACHED PROCEDURAL ORGANIC FUR + BIOLUMINESCENT VEIN PBR TEXTURES & GEOS
// ---------------------------------------------------------------------------
let _ratAssets = null;

function _seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function _buildMutantFurTextures(THREE, elite = false) {
  const size = 256;
  const colCanvas = document.createElement("canvas");
  colCanvas.width = colCanvas.height = size;
  const colCtx = colCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext("2d");

  const emCanvas = document.createElement("canvas");
  emCanvas.width = emCanvas.height = size;
  const emCtx = emCanvas.getContext("2d");

  const rand = _seededRand(elite ? 91307 : 30319);

  // Organic mottled tunnel-rat base pelt (darker damp dorsal spine, lighter dusty flanks/belly)
  const baseGrad = colCtx.createLinearGradient(0, 0, size, 0);
  if (elite) {
    baseGrad.addColorStop(0.0, "#685838");
    baseGrad.addColorStop(0.25, "#4d3f26");
    baseGrad.addColorStop(0.5, "#756544");
    baseGrad.addColorStop(0.75, "#4a3c24");
    baseGrad.addColorStop(1.0, "#685838");
  } else {
    baseGrad.addColorStop(0.0, "#4f5a52");
    baseGrad.addColorStop(0.25, "#323d36");
    baseGrad.addColorStop(0.5, "#5c665c");
    baseGrad.addColorStop(0.75, "#303b34");
    baseGrad.addColorStop(1.0, "#4f5a52");
  }
  colCtx.fillStyle = baseGrad;
  colCtx.fillRect(0, 0, size, size);

  bumpCtx.fillStyle = "#7c7c7c";
  bumpCtx.fillRect(0, 0, size, size);

  emCtx.fillStyle = "#000000";
  emCtx.fillRect(0, 0, size, size);

  // Soft mottled skin patches & scarred irradiated blotches
  for (let i = 0; i < 48; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 8 + rand() * 22;
    const g = colCtx.createRadialGradient(x, y, 0, x, y, r);
    const dark = rand() > 0.45;
    g.addColorStop(0, dark ? "rgba(18,24,20,0.34)" : "rgba(128,136,120,0.22)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    colCtx.fillStyle = g;
    colCtx.beginPath();
    colCtx.arc(x, y, r, 0, Math.PI * 2);
    colCtx.fill();
  }

  // Hundreds of fine directional layered fur-strand strokes running head-to-tail (along V / Y)
  for (let i = 0; i < 1600; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 7 + rand() * 14;
    const sway = (rand() - 0.5) * 2.2;
    const tone = rand();
    colCtx.strokeStyle = tone < 0.35
      ? "rgba(22,28,24,0.42)"
      : tone < 0.78
        ? (elite ? "rgba(148,128,84,0.32)" : "rgba(110,124,112,0.30)")
        : (elite ? "rgba(218,192,124,0.26)" : "rgba(165,182,162,0.24)");
    colCtx.lineWidth = 1.0 + rand() * 0.8;
    colCtx.beginPath();
    colCtx.moveTo(x, y);
    colCtx.lineTo(x + sway, y + len);
    colCtx.stroke();

    bumpCtx.strokeStyle = tone > 0.5 ? "rgba(215,215,215,0.22)" : "rgba(42,42,42,0.24)";
    bumpCtx.lineWidth = 1.1;
    bumpCtx.beginPath();
    bumpCtx.moveTo(x, y);
    bumpCtx.lineTo(x + sway, y + len);
    bumpCtx.stroke();
  }

  // Organic branching bioluminescent isotope capillaries pulsing beneath the stretched fur!
  const veinStroke = elite ? "rgba(255,214,76,0.92)" : "rgba(142,255,34,0.92)";
  const veinGlow = elite ? "rgba(255,190,42,0.38)" : "rgba(100,245,24,0.38)";
  for (let v = 0; v < 18; v += 1) {
    let vx = (v / 18) * size + (rand() - 0.5) * 14;
    let vy = rand() * size;
    const steps = 4 + Math.floor(rand() * 4);
    const pts = [[vx, vy]];
    for (let s = 0; s < steps; s += 1) {
      vx += (rand() - 0.5) * 26;
      vy += 12 + rand() * 22;
      pts.push([vx, vy]);
    }
    // Soft outer subsurface bloom on both albedo & emissiveMap
    for (const [ctxTarget, width, style] of [
      [emCtx, 5.5, veinGlow],
      [emCtx, 1.8, veinStroke],
      [colCtx, 2.2, veinGlow],
    ]) {
      ctxTarget.strokeStyle = style;
      ctxTarget.lineWidth = width;
      ctxTarget.lineCap = "round";
      ctxTarget.beginPath();
      pts.forEach(([px, py], idx) => {
        if (idx === 0) ctxTarget.moveTo(px, py);
        else ctxTarget.lineTo(px, py);
      });
      ctxTarget.stroke();
    }
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping;

  return { map, bump, emissiveMap };
}

function _buildScalyTailTexture(THREE, elite = false) {
  const w = 64, h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = elite ? "#8f7454" : "#786964";
  ctx.fillRect(0, 0, w, h);

  // Authentic fine horizontal annulated rat-tail scale rings!
  for (let y = 0; y < h; y += 6) {
    ctx.fillStyle = "rgba(28,22,20,0.44)";
    ctx.fillRect(0, y, w, 2);
    ctx.fillStyle = "rgba(195,174,164,0.22)";
    ctx.fillRect(0, y + 2, w, 1.5);
  }
  // Faint dorsal bioluminescent vein running down the tail spine
  const vg = ctx.createLinearGradient(w * 0.35, 0, w * 0.65, 0);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(0.5, elite ? "rgba(255,212,72,0.52)" : "rgba(136,255,36,0.48)");
  vg.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Anatomically sculpted, sleek, hunched rodent torso (2x longer than wide — ZERO pancake shape!).
function _buildRodentTorsoGeo(THREE) {
  const zStations = 18;
  const radialSegs = 20;
  const zStart = -0.66;
  const zEnd = 0.48;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iz = 0; iz <= zStations; iz += 1) {
    const t = iz / zStations; // 0 = rump/tail root, 1 = neck scruff
    const z = zStart + (zEnd - zStart) * t;
    // Muscular hunched haunches around t=0.32, sleek waist around t=0.62, rounded shoulders t=0.82, neck t=1.0
    const haunch = Math.exp(-Math.pow((t - 0.34) / 0.28, 2));
    const shoulder = Math.exp(-Math.pow((t - 0.78) / 0.22, 2));
    const envelope = Math.sin(Math.pow(t, 0.78) * Math.PI);

    const rx = 0.085 + 0.145 * envelope + 0.075 * haunch + 0.045 * shoulder + 0.04 * t;
    const ryTop = 0.08 + 0.135 * envelope + 0.085 * haunch + 0.03 * shoulder + 0.025 * t;
    const ryBot = 0.075 + 0.085 * envelope + 0.025 * haunch + 0.025 * t;
    // Classic rodent hunched arch: rump slopes down, mid-back arches up, shoulders slope forward to neck
    const cy = -0.025 + 0.035 * Math.sin(t * Math.PI) + 0.03 * t;

    for (let ir = 0; ir <= radialSegs; ir += 1) {
      const u = ir / radialSegs;
      const theta = u * Math.PI * 2; // 0 = +X, PI/2 = +Y (dorsal spine), PI = -X, 3PI/2 = -Y (belly)
      const c = Math.cos(theta);
      const s = Math.sin(theta);

      let x = c * rx;
      let y;
      if (s >= 0) {
        // Organic rounded dorsal spine ridge
        const spinePinch = Math.pow(s, 3) * 0.022 * haunch;
        y = cy + s * ryTop + spinePinch;
      } else {
        // Smooth tucked rodent belly
        const belly = Math.pow(-s, 0.85);
        x *= 0.88 + 0.12 * (1 - belly);
        y = cy - belly * ryBot;
      }
      positions.push(x, y, z);
      uvs.push(u * 2.0, t * 2.0);
    }
  }

  const ring = radialSegs + 1;
  for (let iz = 0; iz < zStations; iz += 1) {
    for (let ir = 0; ir < radialSegs; ir += 1) {
      const a = iz * ring + ir;
      const b = a + 1;
      const c = (iz + 1) * ring + ir;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const backIdx = positions.length / 3;
  positions.push(0, -0.025, zStart - 0.02);
  uvs.push(0.5, 0);
  for (let ir = 0; ir < radialSegs; ir += 1) indices.push(backIdx, ir, ir + 1);
  const frontIdx = positions.length / 3;
  const frontStart = zStations * ring;
  positions.push(0, 0.01, zEnd + 0.02);
  uvs.push(0.5, 1);
  for (let ir = 0; ir < radialSegs; ir += 1) indices.push(frontIdx, frontStart + ir + 1, frontStart + ir);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return registerSharedEnemyGeometry(geo);
}

// Continuous sculpted rodent skull-to-snout mesh (authentic compact rat muzzle, ZERO shrew/cone look!).
function _buildRodentHeadGeo(THREE) {
  const zSegs = 16;
  const rSegs = 20;
  const zStart = -0.15;
  const zEnd = 0.39;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iz = 0; iz <= zSegs; iz += 1) {
    const t = iz / zSegs; // 0 = rear neck overlap (-0.15), 1 = rounded rat snout tip (+0.39)
    const z = zStart + (zEnd - zStart) * t;
    const cheek = Math.exp(-Math.pow((t - 0.36) / 0.30, 2));
    const whiskerPad = Math.exp(-Math.pow((t - 0.78) / 0.16, 2));
    const taper = Math.pow(1 - t, 0.72);

    const rx = 0.044 + 0.132 * taper + 0.048 * cheek + 0.022 * whiskerPad;
    const ryTop = 0.036 + 0.114 * taper + 0.038 * cheek;
    const ryBot = 0.026 + 0.082 * taper + 0.022 * cheek;
    const cy = 0.024 * (1 - t) - 0.042 * Math.pow(t, 1.3);

    for (let ir = 0; ir <= rSegs; ir += 1) {
      const u = ir / rSegs;
      const theta = u * Math.PI * 2;
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      const x = c * rx;
      const y = cy + (s >= 0 ? s * ryTop : s * ryBot * 0.84);
      positions.push(x, y, z);
      uvs.push(u * 1.4, t * 1.4);
    }
  }

  const ring = rSegs + 1;
  for (let iz = 0; iz < zSegs; iz += 1) {
    for (let ir = 0; ir < rSegs; ir += 1) {
      const a = iz * ring + ir;
      const b = a + 1;
      const c = (iz + 1) * ring + ir;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const backIdx = positions.length / 3;
  positions.push(0, 0.01, zStart - 0.02);
  uvs.push(0.5, 0);
  for (let ir = 0; ir < rSegs; ir += 1) indices.push(backIdx, ir, ir + 1);
  const noseIdx = positions.length / 3;
  const frontStart = zSegs * ring;
  positions.push(0, -0.042, zEnd + 0.014);
  uvs.push(0.5, 1);
  for (let ir = 0; ir < rSegs; ir += 1) indices.push(noseIdx, frontStart + ir + 1, frontStart + ir);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return registerSharedEnemyGeometry(geo);
}

// Authentic rounded cupped rodent ear shell (broader circular rat ear, clean from front, side & back!).
function _buildRatEarGeo(THREE) {
  const uSegs = 10;
  const vSegs = 8;
  const positions = [];
  const uvs = [];
  const indices = [];

  const addShell = (isFront) => {
    const start = positions.length / 3;
    for (let iv = 0; iv <= vSegs; iv += 1) {
      const v = iv / vSegs; // 0 = ear base, 1 = broad rounded circular ear rim
      const width = Math.sin(Math.pow(v, 0.56) * Math.PI) * 0.155 + (1 - v) * 0.036;
      const y = v * 0.138;
      for (let iu = 0; iu <= uSegs; iu += 1) {
        const u = iu / uSegs;
        const a = (u - 0.5) * 2;
        const x = a * width * 0.5;
        const cupDepth = (1 - a * a) * Math.sin(v * Math.PI) * -0.036;
        const thick = isFront ? 0.008 : -0.008;
        const z = cupDepth + thick;
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }
    return start;
  };

  const frontStart = addShell(true);
  const backStart = addShell(false);
  const stride = uSegs + 1;
  for (let iv = 0; iv < vSegs; iv += 1) {
    for (let iu = 0; iu < uSegs; iu += 1) {
      const fa = frontStart + iv * stride + iu;
      indices.push(fa, fa + 1, fa + stride, fa + 1, fa + stride + 1, fa + stride);
      const ba = backStart + iv * stride + iu;
      indices.push(ba, ba + stride, ba + 1, ba + 1, ba + stride, ba + stride + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return registerSharedEnemyGeometry(geo);
}

// Tapered scaly tail segment oriented along -Z (from z=0 down to z=-len) for seamless parent-child chain!
function _buildTailLinkGeo(THREE, rStart, rEnd, length) {
  const pts = [];
  const rings = 6;
  for (let i = 0; i <= rings; i += 1) {
    const t = i / rings;
    const r = THREE.MathUtils.lerp(rStart, rEnd, t) + Math.sin(t * Math.PI * 6) * 0.0022;
    pts.push(new THREE.Vector2(Math.max(0.005, r), t * length));
  }
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.rotateX(-Math.PI / 2); // +Y -> -Z cleanly!
  return registerSharedEnemyGeometry(geo);
}

function _getRatAssets(THREE) {
  if (_ratAssets) return _ratAssets;

  const furNormal = _buildMutantFurTextures(THREE, false);
  const furElite = _buildMutantFurTextures(THREE, true);
  const tailNormal = _buildScalyTailTexture(THREE, false);
  const tailElite = _buildScalyTailTexture(THREE, true);

  // Curved sweeping cheek whiskers (3 distinct gentle curves)
  const whiskerGeos = [-1, 0, 1].map((row) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.09, row * 0.025, 0.04),
      new THREE.Vector3(0.20, row * 0.055 - 0.01, -0.02),
      new THREE.Vector3(0.28, row * 0.08 - 0.03, -0.10),
    ]);
    return registerSharedEnemyGeometry(new THREE.TubeGeometry(curve, 8, 0.0038, 4, false));
  });

  // Compact sharp curved rodent incisor tooth (ferocious rat fangs, not walrus tusks!)
  const toothCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.024, 0.009),
    new THREE.Vector3(0, -0.046, -0.003),
  ]);
  const incisorGeo = registerSharedEnemyGeometry(new THREE.TubeGeometry(toothCurve, 6, 0.0095, 5, false));

  // Tapered organic toe + curved claw
  const toeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.01, 0),
    new THREE.Vector3(0, 0.008, 0.055),
    new THREE.Vector3(0, -0.006, 0.105),
  ]);
  const toeGeo = registerSharedEnemyGeometry(new THREE.TubeGeometry(toeCurve, 6, 0.011, 5, false));

  // 7 Tapered tail link geometries (base -> whip tip)
  const tailRadii = [0.062, 0.052, 0.044, 0.036, 0.029, 0.022, 0.015, 0.008];
  const tailLinkGeos = [];
  for (let i = 0; i < 7; i += 1) {
    tailLinkGeos.push(_buildTailLinkGeo(THREE, tailRadii[i], tailRadii[i + 1], 0.165));
  }

  // Smooth reusable organic primitives
  const smoothSphereGeo = registerSharedEnemyGeometry(new THREE.SphereGeometry(0.5, 12, 10));
  const smoothCylGeo = registerSharedEnemyGeometry(new THREE.CylinderGeometry(0.5, 0.5, 1, 10));
  const smoothConeGeo = registerSharedEnemyGeometry(new THREE.ConeGeometry(0.5, 1, 10));
  const smoothTorusGeo = registerSharedEnemyGeometry(new THREE.TorusGeometry(0.5, 0.12, 6, 14));

  _ratAssets = {
    furNormal,
    furElite,
    tailNormal,
    tailElite,
    torsoGeo: _buildRodentTorsoGeo(THREE),
    headGeo: _buildRodentHeadGeo(THREE),
    earGeo: _buildRatEarGeo(THREE),
    whiskerGeos,
    incisorGeo,
    toeGeo,
    tailLinkGeos,
    smoothSphereGeo,
    smoothCylGeo,
    smoothConeGeo,
    smoothTorusGeo,
  };
  return _ratAssets;
}

function buildModel(ctx) {
  const {
    add, group, parts, box, sphere, cone, diamond, torus,
    bodyMaterial, THREE, elite,
  } = ctx;
  const A = _getRatAssets(THREE);
  const furTex = elite ? A.furElite : A.furNormal;
  const tailTex = elite ? A.tailElite : A.tailNormal;

  const acidHex = elite ? 0xffd35c : 0x98ff24;

  // Per-instance organic fur material with glowing subsurface isotope veins!
  bodyMaterial.color.setHex(elite ? 0xd8c8a2 : 0xbcc8be);
  bodyMaterial.map = furTex.map;
  bodyMaterial.bumpMap = furTex.bump;
  bodyMaterial.bumpScale = 0.022;
  bodyMaterial.emissive.setHex(acidHex);
  bodyMaterial.emissiveMap = furTex.emissiveMap;
  bodyMaterial.emissiveIntensity = 0.72;
  bodyMaterial.metalness = 0.05;
  bodyMaterial.roughness = 0.86;

  const darkSkinMat = new THREE.MeshStandardMaterial({
    color: elite ? 0x5c4c34 : 0x3a463d,
    bumpMap: furTex.bump,
    bumpScale: 0.018,
    emissive: elite ? 0x201504 : 0x0b160c,
    emissiveIntensity: 0.16,
    metalness: 0.05,
    roughness: 0.84,
  });
  const fleshEarMat = new THREE.MeshStandardMaterial({
    color: elite ? 0xb48c64 : 0x8f7470,
    emissive: elite ? 0x382406 : 0x1e2c14,
    emissiveIntensity: 0.25,
    metalness: 0.04,
    roughness: 0.74,
  });
  const pawSkinMat = new THREE.MeshStandardMaterial({
    color: elite ? 0x866d54 : 0x70625e,
    metalness: 0.04,
    roughness: 0.78,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xd0c4bc,
    map: tailTex,
    emissive: acidHex,
    emissiveIntensity: 0.18,
    metalness: 0.05,
    roughness: 0.72,
  });
  const noseWetMat = new THREE.MeshStandardMaterial({
    color: 0x8c4e56,
    emissive: 0x280e12,
    emissiveIntensity: 0.22,
    metalness: 0.12,
    roughness: 0.24,
  });
  const toothIvoryMat = new THREE.MeshStandardMaterial({
    color: 0xe8ddaa,
    emissive: 0x262008,
    emissiveIntensity: 0.12,
    metalness: 0.08,
    roughness: 0.36,
  });
  const darkMouthMat = new THREE.MeshStandardMaterial({
    color: 0x261216,
    metalness: 0.05,
    roughness: 0.7,
  });
  const eyeSocketMat = new THREE.MeshStandardMaterial({
    color: 0x161b18,
    metalness: 0.1,
    roughness: 0.5,
  });
  const eyeIrisMat = new THREE.MeshBasicMaterial({ color: elite ? 0xffd35c : 0xb8ff34 });
  const eyePupilMat = new THREE.MeshBasicMaterial({ color: 0x0c1008 });
  const whiskerMat = new THREE.MeshStandardMaterial({
    color: 0xc8cfc4,
    metalness: 0.04,
    roughness: 0.65,
  });

  const acidSacMat = new THREE.MeshStandardMaterial({
    color: elite ? 0xffc83c : 0x76e818,
    emissive: acidHex,
    emissiveIntensity: 0.78,
    metalness: 0.06,
    roughness: 0.24,
  });
  const acidGlow = new THREE.MeshBasicMaterial({ color: acidHex });
  const softGlow = new THREE.MeshBasicMaterial({ color: elite ? 0xffc438 : 0x6ef018, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending });
  const auraGlow = new THREE.MeshBasicMaterial({ color: acidHex, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide });
  const rushEchoMaterial = new THREE.MeshBasicMaterial({ color: acidHex, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide });
  const explosionHot = new THREE.MeshBasicMaterial({ color: 0xfff2a6, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
  const explosionFire = new THREE.MeshBasicMaterial({ color: 0xff8a16, transparent: true, opacity: 0.94, depthWrite: false, blending: THREE.AdditiveBlending });
  const explosionEmber = new THREE.MeshBasicMaterial({ color: 0xf13a12, transparent: true, opacity: 0.88, depthWrite: false, blending: THREE.AdditiveBlending });
  const ruptureSmoke = new THREE.MeshBasicMaterial({ color: 0x20272a, transparent: true, opacity: 0.46, depthWrite: false });

  const addTo = (parent, geo, mat, scale, pos, rot = [0, 0, 0], name = "body") => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.set(...scale);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    mesh.name = name;
    mesh.castShadow = false;
    mesh.userData.basePosition = mesh.position.clone();
    mesh.userData.baseRotation = mesh.rotation.clone();
    mesh.userData.baseScale = mesh.scale.clone();
    parent.add(mesh);
    return mesh;
  };
  const makeRig = (parent, name, pos, rot = [0, 0, 0]) => {
    const rig = new THREE.Group();
    rig.name = name;
    rig.position.set(...pos);
    rig.rotation.set(...rot);
    rig.userData.basePosition = rig.position.clone();
    rig.userData.baseRotation = rig.rotation.clone();
    rig.userData.baseScale = rig.scale.clone();
    parent.add(rig);
    return rig;
  };

  const glowParts = [], ears = [], whiskers = [], teeth = [], eyes = [];

  // =========================================================================
  // 1) UNIFIED SLEEK HUNCHED RODENT BODY RIG (2x LONGER THAN WIDE — ZERO PANCAKE!)
  // =========================================================================
  const bodyRig = makeRig(group, "glow-rat-body-rig", [0, 0.32, -0.06]);
  parts.body = bodyRig;

  // Seamless sculpted organic torso (haunches -> arched back -> hunched shoulders -> neck scruff)
  addTo(bodyRig, A.torsoGeo, bodyMaterial, [1, 1, 1], [0, 0, 0]);
  // Death-rupture aura flash (hidden during normal combat so there is zero ghost-rim clipping!)
  const bodyAura = addTo(bodyRig, A.torsoGeo, auraGlow, [1.05, 1.06, 1.04], [0, 0, 0]);
  bodyAura.visible = false;
  bodyAura.userData.enemyVisualFx = true;

  // Subtle blended muscular haunch thighs & shoulder contour bulges (seamless side profile!)
  for (const side of [-1, 1]) {
    addTo(bodyRig, A.smoothSphereGeo, bodyMaterial, [0.22, 0.25, 0.36], [side * 0.19, -0.04, -0.32], [0.18, side * 0.14, side * 0.16]);
    addTo(bodyRig, A.smoothSphereGeo, bodyMaterial, [0.18, 0.20, 0.26], [side * 0.15, -0.03, 0.24], [-0.14, -side * 0.12, side * 0.12]);
  }

  // 5 Embedded organic bioluminescent dorsal isotope blisters nestled deeply into the arched spine!
  let dorsalCore = null;
  let dorsalHalo = null;
  const sacLayout = [
    { z: -0.37, y: 0.198, s: 0.084 },
    { z: -0.22, y: 0.230, s: 0.118, isMain: true },
    { z: -0.06, y: 0.218, s: 0.105 },
    { z: 0.10, y: 0.194, s: 0.086 },
    { z: 0.24, y: 0.168, s: 0.068 },
  ];
  sacLayout.forEach((cfg) => {
    // Dark scarred organic follicle rim seated flush into dorsal fur
    addTo(bodyRig, A.smoothTorusGeo, darkSkinMat, [cfg.s * 1.15, cfg.s * 1.35, cfg.s * 0.72], [0, cfg.y - 0.004, cfg.z], [Math.PI / 2, 0, 0]);
    const blister = addTo(bodyRig, A.smoothSphereGeo, acidSacMat, [cfg.s, cfg.s * 0.62, cfg.s * 1.22], [0, cfg.y + 0.002, cfg.z]);
    parts.glows.push(blister);
    glowParts.push(blister);
    if (cfg.isMain) {
      dorsalCore = blister;
      dorsalHalo = addTo(bodyRig, A.smoothSphereGeo, softGlow, [cfg.s * 1.35, cfg.s * 0.65, cfg.s * 1.55], [0, cfg.y + 0.006, cfg.z]);
      dorsalHalo.visible = false;
      dorsalHalo.userData.enemyVisualFx = true;
    }
  });

  // =========================================================================
  // 2) SEAMLESS SCULPTED RODENT HEAD (CHILD OF BODY RIG — NEVER DETACHES!)
  // =========================================================================
  const headRig = makeRig(bodyRig, "glow-rat-head-rig", [0, 0.02, 0.43], [0.06, 0, 0]);
  parts.head = headRig;

  // Continuous sculpted skull -> cheeks -> compact rat snout (ZERO floating cones!)
  addTo(headRig, A.headGeo, bodyMaterial, [1, 1, 1], [0, 0, 0], [0, 0, 0], "head");
  const headAura = addTo(headRig, A.headGeo, auraGlow, [1.06, 1.06, 1.04], [0, 0, 0], [0, 0, 0], "head");
  headAura.visible = false;
  headAura.userData.enemyVisualFx = true;

  // Wet glossy pink-dark split rodent nose right at snout tip
  const nose = addTo(headRig, A.smoothSphereGeo, noseWetMat, [0.066, 0.050, 0.054], [0, -0.042, 0.398], [0, 0, 0], "head");

  // Articulated furred lower jaw sealed seamlessly under chin (opens smoothly on bite — ZERO snout poke-through!)
  const lowerJaw = makeRig(headRig, "glow-rat-lower-jaw", [0, -0.052, 0.06]);
  addTo(lowerJaw, A.smoothSphereGeo, bodyMaterial, [0.145, 0.062, 0.27], [0, -0.018, 0.145], [0.04, 0, 0], "head");
  addTo(lowerJaw, A.smoothSphereGeo, darkMouthMat, [0.095, 0.028, 0.20], [0, -0.002, 0.145], [0, 0, 0], "head");
  const mouth = addTo(lowerJaw, A.smoothSphereGeo, acidSacMat, [0.054, 0.016, 0.13], [0, 0.004, 0.145], [0, 0, 0], "head");

  for (const side of [-1, 1]) {
    // Curved sharp yellowed-ivory upper incisors emerging neatly from upper lip
    const upperTooth = addTo(headRig, A.incisorGeo, toothIvoryMat, [1, 1, 1], [side * 0.020, -0.064, 0.342], [0.10, 0, side * 0.05], "head");
    upperTooth.userData.glowRatSide = side;
    teeth.push(upperTooth);
    // Matching lower incisors on articulated lower jaw
    const lowerTooth = addTo(lowerJaw, A.incisorGeo, toothIvoryMat, [0.82, -0.74, 0.82], [side * 0.016, 0.002, 0.245], [-0.14, 0, -side * 0.04], "head");
    lowerTooth.userData.glowRatSide = side;
    teeth.push(lowerTooth);

    // Sculpted rounded cupped organic rat ear (clean from FRONT, SIDE, and BACK!)
    const earRig = makeRig(headRig, `glow-rat-ear-${side > 0 ? "r" : "l"}`, [side * 0.118, 0.098, -0.01], [-0.14, side * 0.44, -side * 0.38]);
    earRig.userData.glowRatSide = side;
    addTo(earRig, A.earGeo, darkSkinMat, [1, 1, 1], [0, 0, 0], [0, 0, 0], "head");
    addTo(earRig, A.earGeo, fleshEarMat, [0.76, 0.78, 0.82], [0, 0.016, 0.011], [0, 0, 0], "head");
    ears.push(earRig);

    // Predatory glowing recessed mutant eye with dark lid rim + luminous iris + vertical slit pupil!
    const eyeRig = makeRig(headRig, `glow-rat-eye-${side > 0 ? "r" : "l"}`, [side * 0.128, 0.036, 0.125], [0.05, side * 0.48, 0]);
    eyeRig.userData.glowRatSide = side;
    addTo(eyeRig, A.smoothSphereGeo, eyeSocketMat, [0.076, 0.060, 0.048], [0, 0, -0.008], [0, 0, 0], "head");
    const iris = addTo(eyeRig, A.smoothSphereGeo, eyeIrisMat, [0.054, 0.046, 0.038], [0, 0, 0.006], [0, 0, 0], "head");
    addTo(eyeRig, A.smoothSphereGeo, eyePupilMat, [0.015, 0.036, 0.022], [0, 0, 0.022], [0, 0, 0], "head");
    eyes.push(eyeRig, iris);

    // 3 Delicate curved sweeping whiskers emerging from whisker pads
    for (let w = 0; w < 3; w += 1) {
      const feeler = addTo(headRig, A.whiskerGeos[w], whiskerMat, [side, 1, 1], [side * 0.076, -0.036 + (w - 1) * 0.012, 0.28 + (w - 1) * 0.012], [0, 0, 0], "head");
      feeler.userData.glowRatSide = side;
      feeler.userData.glowRatRow = w;
      whiskers.push(feeler);
    }
  }

  // =========================================================================
  // 3) 7-SEGMENT HIERARCHICAL S-CURVE SCALY RAT TAIL (CHILD CHAIN — NEVER BREAKS!)
  // =========================================================================
  const tailSegments = [];
  let tailParent = bodyRig;
  const restCurveYaw = [0.04, 0.09, 0.06, -0.06, -0.10, -0.05, 0.04]; // sleek organic trailing S-wave!
  const restCurvePitch = [-0.24, -0.10, 0.06, 0.14, 0.12, 0.08, 0.05]; // drops cleanly to skim floor then curls up slightly at tip!
  for (let i = 0; i < 7; i += 1) {
    const pos = i === 0 ? [0, -0.02, -0.62] : [0, 0, -0.16];
    const segRig = makeRig(tailParent, `glow-rat-tail-${i}`, pos, [restCurvePitch[i], restCurveYaw[i], 0]);
    segRig.userData.glowRatTailIndex = i;
    addTo(segRig, A.tailLinkGeos[i], tailMat, [1, 1, 1], [0, 0, 0]);
    // Overlapping rounded joint bulb at each link base so bending stays 100% seamless
    const jRad = Math.max(0.018, 0.062 - i * 0.0068) * 1.95;
    addTo(segRig, A.smoothSphereGeo, tailMat, [jRad, jRad, jRad], [0, 0, 0]);
    // Subtle embedded bioluminescent pulse ring on alternating mid-tail nodes
    if (i === 2 || i === 4) {
      const nodeGlow = addTo(segRig, A.smoothTorusGeo, acidGlow, [jRad * 0.56, jRad * 0.56, jRad * 0.42], [0, 0, -0.08]);
      parts.glows.push(nodeGlow);
      glowParts.push(nodeGlow);
    }
    tailSegments.push(segRig);
    tailParent = segRig;
  }

  // =========================================================================
  // 4) 4 ANATOMICAL CROUCHED DIGITIGRADE RODENT LIMBS (FLUSH TO HIPS & FLOOR!)
  // =========================================================================
  // Order: [rearL, rearR, frontL, frontR] matching animateGlowRat leg index convention!
  const legSpecs = [
    { x: -0.22, y: 0.26, z: -0.36, side: -1, front: false },
    { x: 0.22, y: 0.26, z: -0.36, side: 1, front: false },
    { x: -0.18, y: 0.25, z: 0.20, side: -1, front: true },
    { x: 0.18, y: 0.25, z: 0.20, side: 1, front: true },
  ];
  parts.legs = legSpecs.map((spec, index) => {
    const legRig = makeRig(group, `glow-rat-leg-${index}-rig`, [spec.x, spec.y, spec.z]);
    legRig.userData.glowRatLegIndex = index;

    if (spec.front) {
      // Sculpted crouched foreleg: upper arm angled slightly back, forearm down-forward, 4-toed forepaw flat on floor!
      addTo(legRig, A.smoothSphereGeo, bodyMaterial, [0.13, 0.18, 0.15], [0, -0.04, -0.01], [-0.28, 0, spec.side * 0.14]);
      addTo(legRig, A.smoothCylGeo, darkSkinMat, [0.072, 0.16, 0.076], [spec.side * 0.025, -0.15, 0.025], [0.22, 0, -spec.side * 0.12]);
      // Flat nimble forepaw seated right at y = 0.02 world (local y = -0.23)
      const pawY = -0.225;
      addTo(legRig, A.smoothSphereGeo, pawSkinMat, [0.11, 0.044, 0.13], [spec.side * 0.04, pawY, 0.075]);
      for (const toeIdx of [-1.5, -0.5, 0.5, 1.5]) {
        const ang = toeIdx * 0.18 + spec.side * 0.08;
        addTo(legRig, A.toeGeo, pawSkinMat, [0.75, 0.8, 0.78], [spec.side * 0.04 + toeIdx * 0.018, pawY, 0.105], [0, ang, 0]);
        addTo(legRig, A.smoothConeGeo, toothIvoryMat, [0.014, 0.036, 0.014], [spec.side * 0.04 + toeIdx * 0.024, pawY - 0.004, 0.185], [Math.PI / 2 + 0.15, 0, -ang]);
      }
    } else {
      // Powerful muscular hind leg: broad haunch thigh -> angled rear hock -> shin -> long flat 4-toed hind paw!
      addTo(legRig, A.smoothSphereGeo, bodyMaterial, [0.16, 0.22, 0.22], [0, -0.02, -0.02], [0.32, 0, spec.side * 0.12]);
      addTo(legRig, A.smoothSphereGeo, darkSkinMat, [0.095, 0.095, 0.11], [spec.side * 0.025, -0.115, -0.10]);
      addTo(legRig, A.smoothCylGeo, pawSkinMat, [0.068, 0.18, 0.072], [spec.side * 0.035, -0.18, -0.02], [0.58, 0, -spec.side * 0.08]);
      const pawY = -0.235;
      addTo(legRig, A.smoothSphereGeo, pawSkinMat, [0.12, 0.048, 0.18], [spec.side * 0.045, pawY, 0.065]);
      for (const toeIdx of [-1.5, -0.5, 0.5, 1.5]) {
        const ang = toeIdx * 0.15 + spec.side * 0.06;
        addTo(legRig, A.toeGeo, pawSkinMat, [0.82, 0.85, 0.88], [spec.side * 0.045 + toeIdx * 0.02, pawY, 0.125], [0, ang, 0]);
        addTo(legRig, A.smoothConeGeo, toothIvoryMat, [0.015, 0.04, 0.015], [spec.side * 0.045 + toeIdx * 0.026, pawY - 0.004, 0.215], [Math.PI / 2 + 0.15, 0, -ang]);
      }
    }
    return legRig;
  });

  // =========================================================================
  // 5) REUSABLE DEATH EXPLOSION RUPTURE & RADIATION RUSH FX (ZERO ALLOCS!)
  // =========================================================================
  const explosionOrigin = new THREE.Vector3(0, 0.36, 0.02);
  const explosionShards = [], explosionFragments = [], explosionFireballs = [], explosionWisps = [];
  const explosionUp = new THREE.Vector3(0, 1, 0);
  for (let index = 0; index < 14; index += 1) {
    const angle = index * Math.PI * 2 / 14 + (index % 2) * 0.19;
    const direction = new THREE.Vector3(Math.cos(angle), -0.22 + (index % 5) * 0.18, Math.sin(angle)).normalize();
    const shardMaterial = index % 4 === 0 ? explosionHot : index % 3 === 0 ? explosionEmber : explosionFire;
    const shard = add(cone, shardMaterial, [0.025, 0.21 + (index % 4) * 0.04, 0.025], explosionOrigin.toArray(), [0, 0, 0], "glow-rat-explosion-fx");
    shard.quaternion.setFromUnitVectors(explosionUp, direction);
    shard.userData.baseRotation.copy(shard.rotation);
    shard.userData.glowRatExplosionDirection = direction;
    shard.userData.glowRatExplosionSpeed = 1.35 + (index % 4) * 0.2;
    shard.visible = false;
    explosionShards.push(shard);
  }
  for (let index = 0; index < 16; index += 1) {
    const angle = index * 2.399963 + (index % 3) * 0.11;
    const direction = new THREE.Vector3(Math.cos(angle), -0.14 + (index % 6) * 0.17, Math.sin(angle)).normalize();
    const fragmentMaterial = index % 5 === 0 ? darkSkinMat : index % 3 === 0 ? explosionEmber : explosionFire;
    const fragment = add(index % 3 === 0 ? cone : diamond, fragmentMaterial, [0.035 + (index % 3) * 0.012, 0.045 + (index % 4) * 0.014, 0.035 + (index % 2) * 0.012], explosionOrigin.toArray(), [index * 0.31, index * 0.47, index * 0.23], "glow-rat-explosion-fx");
    fragment.userData.glowRatExplosionDirection = direction;
    fragment.userData.glowRatExplosionSpeed = 0.85 + (index % 5) * 0.19;
    fragment.visible = false;
    explosionFragments.push(fragment);
  }
  for (let index = 0; index < 12; index += 1) {
    const angle = index * 2.399963 + 0.31;
    const direction = new THREE.Vector3(Math.cos(angle), -0.1 + (index % 5) * 0.17, Math.sin(angle)).normalize();
    const fireball = add(sphere, index % 4 === 0 ? explosionHot : index % 3 === 0 ? explosionEmber : explosionFire, [0.12 + (index % 4) * 0.025, 0.1 + (index % 3) * 0.026, 0.12 + (index % 5) * 0.018], explosionOrigin.toArray(), [index * 0.17, index * 0.29, index * 0.13], "glow-rat-explosion-fx");
    fireball.userData.glowRatExplosionDirection = direction;
    fireball.userData.glowRatExplosionSpeed = 0.18 + (index % 5) * 0.045;
    fireball.userData.glowRatExplosionPhase = index * 0.71;
    fireball.visible = false;
    explosionFireballs.push(fireball);
  }
  for (let index = 0; index < 7; index += 1) {
    const angle = index * Math.PI * 2 / 7 + 0.27;
    const direction = new THREE.Vector3(Math.cos(angle) * 0.72, 0.18 + (index % 3) * 0.18, Math.sin(angle) * 0.72).normalize();
    const wisp = add(sphere, ruptureSmoke, [0.16 + (index % 3) * 0.035, 0.12 + (index % 2) * 0.035, 0.16 + (index % 4) * 0.025], explosionOrigin.toArray(), [0, 0, 0], "glow-rat-explosion-fx");
    wisp.userData.glowRatExplosionDirection = direction;
    wisp.userData.glowRatExplosionSpeed = 0.38 + (index % 4) * 0.1;
    wisp.visible = false;
    explosionWisps.push(wisp);
  }
  const explosionCore = add(sphere, explosionHot, [0.28, 0.24, 0.28], explosionOrigin.toArray(), [0, 0, 0], "glow-rat-explosion-fx");
  explosionCore.visible = false;

  const rushMotes = [], rushStreaks = [], rushRings = [], rushEchoes = [];
  for (let index = 0; index < 10; index += 1) {
    const mote = add(diamond, index % 3 === 0 ? softGlow : acidGlow, [0.025, 0.025, 0.025], [0, 0.36, 0.05], [0, 0, 0], "glow-rat-rush-fx");
    mote.userData.glowRatRushPhase = index / 10;
    mote.visible = false;
    rushMotes.push(mote);
  }
  for (let index = 0; index < 8; index += 1) {
    const side = index % 2 === 0 ? -1 : 1, row = Math.floor(index / 2);
    const streak = add(box, index % 3 === 0 ? softGlow : acidGlow, [0.016, 0.012, 0.22 + row * 0.055], [side * (0.12 + row * 0.045), 0.22 + row * 0.07, -0.45 - row * 0.18], [0, 0, side * 0.08], "glow-rat-rush-fx");
    streak.userData.glowRatRushSide = side;
    streak.userData.glowRatRushRow = row;
    streak.visible = false;
    rushStreaks.push(streak);
  }
  for (let index = 0; index < 3; index += 1) {
    const ring = add(torus, softGlow, [0.58 + index * 0.14, 0.58 + index * 0.14, 0.58 + index * 0.14], [0, 0.24, -0.15], [Math.PI / 2, 0, 0], "glow-rat-rush-fx");
    ring.userData.glowRatRushPhase = index / 3;
    ring.visible = false;
    rushRings.push(ring);
  }
  for (let index = 0; index < 3; index += 1) {
    const echo = add(A.torsoGeo, rushEchoMaterial.clone(), [1.0, 1.0, 1.0], [0, 0.32, -0.28 - index * 0.32], [0, 0, 0], "glow-rat-rush-fx");
    echo.userData.glowRatRushPhase = index / 3;
    echo.visible = false;
    rushEchoes.push(echo);
  }
  for (const effect of [
    explosionCore, ...explosionShards, ...explosionFragments, ...explosionFireballs, ...explosionWisps,
    ...rushMotes, ...rushStreaks, ...rushRings, ...rushEchoes,
  ]) effect.userData.enemyVisualFx = true;

  group.updateMatrixWorld(true);
  const excludedExplosionMeshes = new Set([
    bodyAura, headAura, dorsalHalo, explosionCore, ...explosionShards, ...explosionFragments, ...explosionFireballs, ...explosionWisps,
    ...rushMotes, ...rushStreaks, ...rushRings, ...rushEchoes,
  ]);
  const explosionPieces = [], pieceWorldPosition = new THREE.Vector3();
  group.traverse((piece) => {
    if (!piece.isMesh || excludedExplosionMeshes.has(piece)) return;
    piece.getWorldPosition(pieceWorldPosition);
    const index = explosionPieces.length, angle = index * 2.399963 + (index % 5) * 0.07;
    const direction = pieceWorldPosition.clone().sub(explosionOrigin);
    direction.x += Math.cos(angle) * 0.28;
    direction.y += 0.1 + (index % 7) * 0.035;
    direction.z += Math.sin(angle) * 0.28;
    if (direction.lengthSq() < 0.001) direction.set(Math.cos(angle), 0.35, Math.sin(angle));
    piece.userData.glowRatExplosionDirection = direction.normalize();
    piece.userData.glowRatExplosionSpeed = 0.45 + (index % 9) * 0.055;
    piece.userData.glowRatExplosionSpin = new THREE.Vector3(0.8 + (index % 5) * 0.31, 1.1 + (index % 7) * 0.27, 0.65 + (index % 6) * 0.33);
    explosionPieces.push(piece);
  });

  parts.glowRat = {
    bodyRig, headRig, lowerJaw, dorsalCore, dorsalHalo, glowParts, tailSegments, ears, whiskers, teeth, eyes, nose, mouth,
    bodyAura, headAura, explosionOrigin, explosionPieces, explosionShards, explosionFragments,
    explosionFireballs, explosionWisps, explosionCore, rushMotes, rushStreaks, rushRings, rushEchoes,
  };
}

function signature({level,base,tone}){
  tone(base*2.2,.09,level,"triangle",1.75);
  tone(base*3.1,.045,level*.55,"sine",.8,.055);
}

const ruptureBass={filterType:"lowpass",filterFrequency:220,q:1.1,attack:.002};
const ruptureBody={filterType:"lowpass",filterFrequency:560,q:.72,attack:.001};
const ruptureCrack={filterType:"highpass",filterFrequency:1850,q:.8,attack:.001};
function deathExplosion(volume,{tone,noise}){
  noise(.065,volume*1.7,0,ruptureCrack);
  noise(.78,volume*1.42,0,ruptureBody);
  noise(.42,volume*.88,.012,{filterType:"bandpass",filterFrequency:920,q:.85,attack:.001});
  tone(48,.86,volume*1.38,"sawtooth",.16,0,ruptureBass);
  tone(82,.48,volume*.72,"triangle",.24,.008,ruptureBass);
  [[.12,.085,.52,780],[.21,.07,.42,620],[.34,.06,.34,510],[.5,.05,.27,430]].forEach(([delay,duration,gain,frequency])=>{
    noise(duration,volume*gain,delay,{filterType:"bandpass",filterFrequency:frequency,q:1.35,attack:.001});
  });
}

function radiationRushSound(volume,{tone,noise}){
  const charge={filterType:"bandpass",filterFrequency:980,q:1.6,attack:.006,vibratoRate:18,vibratoDepth:13};
  tone(118,.62,volume*.74,"sawtooth",3.6,0,charge);
  tone(410,.48,volume*.5,"triangle",1.8,.08,{...charge,filterFrequency:1750});
  noise(.34,volume*.4,.04,{filterType:"highpass",filterFrequency:1350,q:.8,attack:.01});
  tone(72,.28,volume*1.05,"sawtooth",.32,.43,{filterType:"lowpass",filterFrequency:360,q:1.2,attack:.002});
  noise(.21,volume*.92,.43,{filterType:"bandpass",filterFrequency:720,q:.75,attack:.001});
  [0,.055,.11,.17].forEach((offset,index)=>tone(680+index*210,.045,volume*(.48-index*.055),"square",.38,.48+offset,{filterType:"highpass",filterFrequency:1500,q:1.1,attack:.001}));
}

export default defineEnemy({
  id:3,name:"Glow Rat",slug:"glow-rat",
  stats:{health:35,damage:8,speed:4.3,range:1.2,cooldown:1.4,color:0x82d957,scale:0.6,style:"skirmisher"},
  model:{build:buildModel,builder:"glow-rat",flying:false,surface:"organic",hazardArmor:false},
  sound:{base:330,wave:"triangle",attack:1.35,recipe:"squeak",signature,events:{death:deathExplosion,explosion:deathExplosion,skill:radiationRushSound}},
  animations:{idleDuration:3,locomotion:"walk",locomotionDuration:2.4,attackDuration:3.2,skillDuration:2.6,skillMotion:"radiationRush",stunnedDuration:2.2,deathDuration:2.4},
  skill:{name:"Radiation Rush",handler:"glowRatRush",cooldown:9,color:0xb7ff4a,targetDistance:0,projectile:false,indicator:{type:"buff",radius:4,anchor:"self"}},
});
