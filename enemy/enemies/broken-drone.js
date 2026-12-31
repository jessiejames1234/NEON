import {defineEnemy} from "../define-enemy.js";
import {registerSharedEnemyGeometry} from "../model-utils.js";

// ---------------------------------------------------------------------------
// CACHED PROCEDURAL AEROSPACE BATTLE-DAMAGED PBR TEXTURES & GEOMETRIES
// ---------------------------------------------------------------------------
let _droneAssets = null;

function _seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function _buildAerospaceHullTextures(THREE) {
  const size = 256;
  const colCanvas = document.createElement("canvas");
  colCanvas.width = colCanvas.height = size;
  const colCtx = colCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext("2d");

  const rand = _seededRand(20261);

  // Tactical orbital security slate-teal composite fuselage base
  const grad = colCtx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, "#4e7282");
  grad.addColorStop(0.5, "#3c5a68");
  grad.addColorStop(1, "#2c414d");
  colCtx.fillStyle = grad;
  colCtx.fillRect(0, 0, size, size);

  bumpCtx.fillStyle = "#808080";
  bumpCtx.fillRect(0, 0, size, size);

  // Brushed aerospace alloy micro-grain
  for (let i = 0; i < 360; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 16 + rand() * 44;
    const hi = rand() > 0.45;
    colCtx.strokeStyle = hi ? "rgba(210,235,244,0.09)" : "rgba(12,20,26,0.12)";
    colCtx.lineWidth = 1;
    colCtx.beginPath();
    colCtx.moveTo(x, y);
    colCtx.lineTo(x + len, y + (rand() - 0.5) * 2);
    colCtx.stroke();
  }

  // Aerospace access-hatch panel seams & countersunk rivets
  for (const pos of [58, 134, 206]) {
    colCtx.strokeStyle = "rgba(12,18,24,0.78)";
    colCtx.lineWidth = 2.6;
    colCtx.beginPath();
    colCtx.moveTo(0, pos);
    colCtx.lineTo(size, pos);
    colCtx.stroke();

    bumpCtx.strokeStyle = "#222222";
    bumpCtx.lineWidth = 2.6;
    bumpCtx.beginPath();
    bumpCtx.moveTo(0, pos);
    bumpCtx.lineTo(size, pos);
    bumpCtx.stroke();

    colCtx.strokeStyle = "rgba(195,226,238,0.28)";
    colCtx.lineWidth = 1;
    colCtx.beginPath();
    colCtx.moveTo(0, pos + 2);
    colCtx.lineTo(size, pos + 2);
    colCtx.stroke();

    for (let rx = 16; rx < size; rx += 28) {
      colCtx.fillStyle = "rgba(14,20,24,0.72)";
      colCtx.beginPath();
      colCtx.arc(rx + 1, pos - 6 + 1, 2.2, 0, Math.PI * 2);
      colCtx.fill();
      colCtx.fillStyle = "#a8bec8";
      colCtx.beginPath();
      colCtx.arc(rx, pos - 6, 1.9, 0, Math.PI * 2);
      colCtx.fill();
      bumpCtx.fillStyle = "#e6e6e6";
      bumpCtx.beginPath();
      bumpCtx.arc(rx, pos - 6, 2.0, 0, Math.PI * 2);
      bumpCtx.fill();
    }
  }

  // High-visibility weathered amber security stripe along mid-band
  colCtx.fillStyle = "rgba(218,154,48,0.74)";
  colCtx.fillRect(0, 114, size, 16);
  // Chipped paint along stripe
  for (let i = 0; i < 36; i += 1) {
    colCtx.fillStyle = "rgba(44,58,66,0.72)";
    colCtx.fillRect(rand() * size, 112 + rand() * 18, 4 + rand() * 10, 3 + rand() * 6);
  }

  // Plasma-flak soot burns, scorch trails, and shrapnel scratches
  for (let i = 0; i < 32; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 20;
    const g = colCtx.createRadialGradient(x, y, 0, x, y, r);
    const isScorch = rand() > 0.35;
    g.addColorStop(0, isScorch ? "rgba(16,14,14,0.52)" : "rgba(145,74,30,0.34)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    colCtx.fillStyle = g;
    colCtx.beginPath();
    colCtx.arc(x, y, r, 0, Math.PI * 2);
    colCtx.fill();
  }
  for (let i = 0; i < 32; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const ang = (rand() - 0.5) * 0.7;
    const len = 10 + rand() * 26;
    colCtx.strokeStyle = "rgba(225,238,246,0.44)";
    colCtx.lineWidth = 1.1;
    colCtx.beginPath();
    colCtx.moveTo(x, y);
    colCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    colCtx.stroke();
    bumpCtx.strokeStyle = "#303030";
    bumpCtx.beginPath();
    bumpCtx.moveTo(x, y);
    bumpCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bumpCtx.stroke();
  }

  // Crisp aerospace hull stencil
  colCtx.fillStyle = "rgba(12,18,24,0.72)";
  colCtx.fillRect(14, 18, 92, 22);
  colCtx.fillStyle = "rgba(125,236,245,0.88)";
  colCtx.font = "bold 11px monospace";
  colCtx.fillText("U-02 // VTOL", 20, 33);

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  return { map, bump };
}

function _buildScorchedMetalTexture(THREE) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rand = _seededRand(78413);

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, "#4a3b34");
  grad.addColorStop(0.5, "#362b26");
  grad.addColorStop(1, "#221b18");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Heat-baked rust oxidation, plasma burns & bare exposed alloy tears
  for (let i = 0; i < 64; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 5 + rand() * 18;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const kind = rand();
    g.addColorStop(0, kind < 0.45 ? "rgba(165,78,30,0.52)" : kind < 0.8 ? "rgba(14,12,12,0.62)" : "rgba(190,145,78,0.28)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 40; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.strokeStyle = "rgba(210,218,224,0.38)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 28, y + (rand() - 0.5) * 18);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function _buildHeatBluedNozzleTex(THREE) {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, "#2b3858");
  grad.addColorStop(0.28, "#5c4a7a");
  grad.addColorStop(0.55, "#a67642");
  grad.addColorStop(0.8, "#7e8d9a");
  grad.addColorStop(1.0, "#505d68");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Sculpted aerodynamic VTOL stealth-gunship fuselage (chined flanks, tapered nose & tailcone — ZERO cubes!).
function _buildFuselageGeo(THREE) {
  const zStations = 18;
  const radialSegs = 22;
  const zStart = -0.84;
  const zEnd = 0.64;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iz = 0; iz <= zStations; iz += 1) {
    const t = iz / zStations; // 0 = rear tailcone, 1 = nose gimbal collar
    const z = zStart + (zEnd - zStart) * t;
    const bell = Math.sin(Math.pow(t, 0.78) * Math.PI);
    // Wide muscular mid-hull with crisp stealth chine flanks tapering into nose & tail
    const rx = 0.20 + 0.34 * bell + 0.06 * Math.sin(t * Math.PI * 0.65);
    const ryTop = 0.12 + 0.18 * bell + 0.025 * Math.sin(t * Math.PI);
    const ryBot = 0.11 + 0.16 * bell;
    // Slight upward sweep toward the tail
    const centerY = (1 - t) * 0.04;

    for (let ir = 0; ir <= radialSegs; ir += 1) {
      const u = ir / radialSegs;
      const theta = u * Math.PI * 2;
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      // Subtle stealth-drone lateral chine flare along equator (s near 0)
      const chineFlare = Math.pow(Math.abs(c), 4) * 0.045 * bell;
      const x = c * (rx + chineFlare);
      let y;
      if (s >= 0) {
        // Domed canopy spine with subtle twin dorsal intake ridges
        const ridge = Math.pow(Math.sin(theta * 2), 2) * 0.018 * bell;
        y = centerY + Math.pow(s, 0.92) * ryTop + ridge;
      } else {
        // Flattened armored belly gun-mount pan
        const belly = Math.pow(-s, 0.74);
        y = centerY - belly * ryBot;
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
  positions.push(0, 0.04, zStart - 0.03);
  uvs.push(0.5, 0);
  for (let ir = 0; ir < radialSegs; ir += 1) indices.push(backIdx, ir, ir + 1);
  const frontIdx = positions.length / 3;
  const frontStart = zStations * ring;
  positions.push(0, 0.0, zEnd + 0.02);
  uvs.push(0.5, 1);
  for (let ir = 0; ir < radialSegs; ir += 1) indices.push(frontIdx, frontStart + ir + 1, frontStart + ir);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return registerSharedEnemyGeometry(geo);
}

// Sculpted swept cambered airfoil wing / tail stabilizer (real tapered aerospace cross-section!).
function _buildAirfoilWingGeo(THREE, span, rootChord, tipChord, rootThick, tipThick, sweepZ, dihedralY = 0) {
  const sSegs = 6;
  const pSegs = 14;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let is = 0; is <= sSegs; is += 1) {
    const t = is / sSegs; // 0 = root (x = 0), 1 = tip (x = span)
    const x = t * span;
    const chord = THREE.MathUtils.lerp(rootChord, tipChord, t);
    const thick = THREE.MathUtils.lerp(rootThick, tipThick, t);
    const zOff = t * sweepZ;
    const yOff = t * dihedralY;

    for (let ip = 0; ip <= pSegs; ip += 1) {
      const u = ip / pSegs;
      const ang = u * Math.PI * 2; // 0 = leading edge (+Z), PI = trailing edge (-Z)
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      // Teardrop NACA airfoil profile: rounded leading edge, sharp tapered trailing edge
      const taperTail = c < 0 ? 0.62 + 0.38 * (1 + c) : 1.0;
      const camber = Math.sin((1 - c) * 0.5 * Math.PI) * thick * 0.16;
      const z = zOff + c * chord * 0.5;
      const y = yOff + s * thick * 0.5 * taperTail + camber;
      positions.push(x, y, z);
      uvs.push(t, u);
    }
  }

  const ring = pSegs + 1;
  const flip = span < 0;
  for (let is = 0; is < sSegs; is += 1) {
    for (let ip = 0; ip < pSegs; ip += 1) {
      const a = is * ring + ip;
      const b = a + 1;
      const c = (is + 1) * ring + ip;
      const d = c + 1;
      if (flip) indices.push(a, c, b, b, c, d);
      else indices.push(a, b, c, b, d, c);
    }
  }
  // Root & tip caps
  const rootCap = positions.length / 3;
  positions.push(0, 0, 0);
  uvs.push(0, 0.5);
  for (let ip = 0; ip < pSegs; ip += 1) {
    if (flip) indices.push(rootCap, ip, ip + 1);
    else indices.push(rootCap, ip + 1, ip);
  }
  const tipCap = positions.length / 3;
  const tipStart = sSegs * ring;
  positions.push(span, dihedralY, sweepZ);
  uvs.push(1, 0.5);
  for (let ip = 0; ip < pSegs; ip += 1) {
    if (flip) indices.push(tipCap, tipStart + ip + 1, tipStart + ip);
    else indices.push(tipCap, tipStart + ip, tipStart + ip + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return registerSharedEnemyGeometry(geo);
}

// Sculpted aerodynamic VTOL ducted fan shroud (full 360° for left working fan, partial torn 205° arc for broken right fan!).
function _buildFanDuctGeo(THREE, arcRadians = Math.PI * 2) {
  const pts = [
    new THREE.Vector2(0.35, -0.10),
    new THREE.Vector2(0.39, -0.095),
    new THREE.Vector2(0.44, -0.02),
    new THREE.Vector2(0.45, 0.065),
    new THREE.Vector2(0.415, 0.115),
    new THREE.Vector2(0.365, 0.105),
    new THREE.Vector2(0.345, 0.02),
    new THREE.Vector2(0.35, -0.10),
  ];
  const segs = arcRadians >= Math.PI * 1.99 ? 22 : 16;
  const geo = new THREE.LatheGeometry(pts, segs, 0, arcRadians);
  return registerSharedEnemyGeometry(geo);
}

// Curved dorsal composite cowling shell hugging the upper fuselage spine
function _buildDorsalCowlGeo(THREE) {
  const uSegs = 12;
  const vSegs = 6;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let iv = 0; iv <= vSegs; iv += 1) {
    const v = iv / vSegs;
    const z = -0.46 + v * 0.84;
    const arch = Math.sin(v * Math.PI);
    const rx = 0.24 + 0.14 * arch;
    const ry = 0.12 + 0.08 * arch;
    for (let iu = 0; iu <= uSegs; iu += 1) {
      const u = iu / uSegs;
      const ang = (u - 0.5) * Math.PI * 0.92;
      positions.push(Math.sin(ang) * rx, Math.cos(ang) * ry, z);
      uvs.push(u, v);
    }
  }
  const stride = uSegs + 1;
  for (let iv = 0; iv < vSegs; iv += 1) {
    for (let iu = 0; iu < uSegs; iu += 1) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return registerSharedEnemyGeometry(geo);
}

function _getDroneAssets(THREE) {
  if (_droneAssets) return _droneAssets;

  const hullTex = _buildAerospaceHullTextures(THREE);
  const scorchTex = _buildScorchedMetalTexture(THREE);
  const heatTex = _buildHeatBluedNozzleTex(THREE);

  // Converging-diverging titanium afterburner nozzle
  const nozzlePts = [
    new THREE.Vector2(0.11, 0.0),
    new THREE.Vector2(0.145, 0.05),
    new THREE.Vector2(0.138, 0.22),
    new THREE.Vector2(0.105, 0.34),
    new THREE.Vector2(0.085, 0.34),
    new THREE.Vector2(0.095, 0.14),
  ];
  const thrusterNozzleGeo = new THREE.LatheGeometry(nozzlePts, 16);
  thrusterNozzleGeo.rotateX(-Math.PI / 2);
  registerSharedEnemyGeometry(thrusterNozzleGeo);

  // Sculpted airfoil rotor blade (for 6-blade VTOL turbine)
  const rotorBladeGeo = _buildAirfoilWingGeo(THREE, 0.32, 0.095, 0.055, 0.024, 0.012, -0.025, 0.008);

  // Underslung sculpted autocannon pod fairing
  const gunPodGeo = _buildAirfoilWingGeo(THREE, 0.34, 0.56, 0.42, 0.19, 0.15, -0.03, 0);
  gunPodGeo.translate(-0.17, 0, 0);

  // Curved dangling hydraulic/power cables from blown right nacelle
  const cableMainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.04, -0.17, 0.03),
    new THREE.Vector3(0.09, -0.34, 0.06),
    new THREE.Vector3(0.07, -0.49, 0.04),
  ]);
  const cableMainGeo = registerSharedEnemyGeometry(new THREE.TubeGeometry(cableMainCurve, 12, 0.016, 6, false));

  const cableSideCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.04, -0.14, -0.05),
    new THREE.Vector3(-0.07, -0.29, -0.03),
    new THREE.Vector3(-0.03, -0.38, 0.01),
  ]);
  const cableSideGeo = registerSharedEnemyGeometry(new THREE.TubeGeometry(cableSideCurve, 10, 0.012, 5, false));

  // Curved belly ammunition feed chute from fuselage into gun pod
  const ammoChuteCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.22, 0.16, -0.04),
    new THREE.Vector3(-0.26, 0.04, 0.02),
    new THREE.Vector3(-0.19, -0.02, 0.06),
  ]);
  const ammoChuteGeo = registerSharedEnemyGeometry(new THREE.TubeGeometry(ammoChuteCurve, 10, 0.028, 6, false));

  // Bent whip comm antenna
  const antennaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.05, 0.18, -0.02),
    new THREE.Vector3(-0.18, 0.34, -0.05),
    new THREE.Vector3(-0.27, 0.45, -0.07),
  ]);
  const antennaGeo = registerSharedEnemyGeometry(new THREE.TubeGeometry(antennaCurve, 10, 0.012, 6, false));

  // Smooth reusable aerospace primitives
  const smoothCylGeo = registerSharedEnemyGeometry(new THREE.CylinderGeometry(0.5, 0.5, 1, 12));
  const smoothConeGeo = registerSharedEnemyGeometry(new THREE.ConeGeometry(0.5, 1, 12));
  const smoothSphereGeo = registerSharedEnemyGeometry(new THREE.SphereGeometry(0.5, 12, 10));
  const smoothTorusGeo = registerSharedEnemyGeometry(new THREE.TorusGeometry(0.5, 0.11, 6, 16));

  _droneAssets = {
    hullTex,
    scorchTex,
    heatTex,
    fuselageGeo: _buildFuselageGeo(THREE),
    dorsalCowlGeo: _buildDorsalCowlGeo(THREE),
    leftWingGeo: _buildAirfoilWingGeo(THREE, -0.78, 0.58, 0.34, 0.13, 0.085, -0.14, 0.04),
    brokenWingStubGeo: _buildAirfoilWingGeo(THREE, 0.54, 0.54, 0.28, 0.12, 0.075, -0.06, -0.09),
    intactTailGeo: _buildAirfoilWingGeo(THREE, 0.48, 0.44, 0.20, 0.075, 0.036, -0.22, 0),
    damagedTailGeo: _buildAirfoilWingGeo(THREE, 0.26, 0.36, 0.22, 0.072, 0.045, -0.10, 0),
    fanDuctFullGeo: _buildFanDuctGeo(THREE, Math.PI * 2),
    fanDuctBrokenGeo: _buildFanDuctGeo(THREE, Math.PI * 1.15),
    rotorBladeGeo,
    thrusterNozzleGeo,
    gunPodGeo,
    cableMainGeo,
    cableSideGeo,
    ammoChuteGeo,
    antennaGeo,
    smoothCylGeo,
    smoothConeGeo,
    smoothSphereGeo,
    smoothTorusGeo,
  };
  return _droneAssets;
}

function buildModel(ctx) {
  const { group, parts, box, sphere, bodyMaterial, darkMaterial, accentMaterial, glowMaterial, redGlow, THREE } = ctx;
  const A = _getDroneAssets(THREE);

  // Balanced non-HDR PBR materials: crisp slate-teal composite, brushed steel, scorched titanium, brass & copper!
  bodyMaterial.color.setHex(0xc8dce6);
  bodyMaterial.map = A.hullTex.map;
  bodyMaterial.bumpMap = A.hullTex.bump;
  bodyMaterial.bumpScale = 0.018;
  bodyMaterial.emissive.setHex(0x102028);
  bodyMaterial.emissiveIntensity = 0.14;
  bodyMaterial.metalness = 0.42;
  bodyMaterial.roughness = 0.44;

  accentMaterial.color.setHex(0x6496ad);
  accentMaterial.map = A.hullTex.map;
  accentMaterial.bumpMap = A.hullTex.bump;
  accentMaterial.bumpScale = 0.014;
  accentMaterial.emissive.setHex(0x102630);
  accentMaterial.emissiveIntensity = 0.14;
  accentMaterial.metalness = 0.46;
  accentMaterial.roughness = 0.42;

  darkMaterial.color.setHex(0x303b46);
  darkMaterial.bumpMap = A.hullTex.bump;
  darkMaterial.bumpScale = 0.012;
  darkMaterial.emissive.setHex(0x0b1016);
  darkMaterial.emissiveIntensity = 0.12;
  darkMaterial.metalness = 0.48;
  darkMaterial.roughness = 0.5;

  const scorchedMat = new THREE.MeshStandardMaterial({
    color: 0x826d62,
    map: A.scorchTex,
    bumpMap: A.hullTex.bump,
    bumpScale: 0.022,
    emissive: 0x1e0e08,
    emissiveIntensity: 0.14,
    metalness: 0.36,
    roughness: 0.62,
  });
  const rustMat = new THREE.MeshStandardMaterial({
    color: 0xd4763e,
    map: A.scorchTex,
    bumpMap: A.hullTex.bump,
    bumpScale: 0.022,
    emissive: 0x240f05,
    emissiveIntensity: 0.14,
    metalness: 0.34,
    roughness: 0.58,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0xb8c8d6,
    bumpMap: A.hullTex.bump,
    bumpScale: 0.01,
    emissive: 0x121c24,
    emissiveIntensity: 0.12,
    metalness: 0.56,
    roughness: 0.3,
  });
  const heatBluedMat = new THREE.MeshStandardMaterial({
    color: 0xd0dce8,
    map: A.heatTex,
    emissive: 0x181624,
    emissiveIntensity: 0.14,
    metalness: 0.52,
    roughness: 0.32,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xe2ac42,
    emissive: 0x221404,
    emissiveIntensity: 0.12,
    metalness: 0.56,
    roughness: 0.34,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xd67a44,
    emissive: 0x200d04,
    emissiveIntensity: 0.12,
    metalness: 0.56,
    roughness: 0.36,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x1a2026,
    metalness: 0.12,
    roughness: 0.84,
  });
  const thrusterPlasmaMat = new THREE.MeshBasicMaterial({ color: 0x52ebff, transparent: true, opacity: 0.72, depthWrite: false });
  const washMat = new THREE.MeshBasicMaterial({ color: 0x3adfff, transparent: true, opacity: 0.18, depthWrite: false });
  const muzzleFlashMat = new THREE.MeshBasicMaterial({ color: 0x7df6ff, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
  const eyeOuterLensMat = new THREE.MeshStandardMaterial({ color: 0x3a0814, emissive: 0x640a1c, emissiveIntensity: 0.55, metalness: 0.45, roughness: 0.12 });
  const eyeCoreMat = new THREE.MeshBasicMaterial({ color: 0xff2c48 });
  const eyePupilMat = new THREE.MeshBasicMaterial({ color: 0xffccd6 });
  const navCyanMat = new THREE.MeshBasicMaterial({ color: 0x4cf4ff });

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

  // =========================================================================
  // 1) UNIFIED AEROSPACE VTOL FUSELAGE RIG (ONE SOLID ATTACHED AIRFRAME!)
  // =========================================================================
  const fuselageRig = makeRig(group, "broken-drone-fuselage", [0, 0.92, 0]);
  parts.body = fuselageRig;

  // Seamless sculpted composite VTOL stealth-gunship hull
  addTo(fuselageRig, A.fuselageGeo, bodyMaterial, [1, 1, 1], [0, 0, 0]);
  // Contoured curved dorsal cowling seated flush along upper spine
  addTo(fuselageRig, A.dorsalCowlGeo, accentMaterial, [1, 1, 1], [-0.03, 0.145, -0.02], [0.02, 0, 0.05]);
  // Exposed dark internal blast-breach recess on starboard upper shoulder + copper busbars
  addTo(fuselageRig, A.smoothCylGeo, rubberMat, [0.22, 0.34, 0.12], [0.26, 0.14, -0.14], [Math.PI / 2, 0.18, -0.35]);
  addTo(fuselageRig, A.smoothCylGeo, copperMat, [0.024, 0.30, 0.024], [0.24, 0.17, -0.14], [Math.PI / 2, 0.12, -0.25]);
  addTo(fuselageRig, A.smoothCylGeo, copperMat, [0.02, 0.26, 0.02], [0.29, 0.15, -0.12], [Math.PI / 2, 0.25, -0.4]);

  // Hinged buckled starboard blast-damage access plate (attached along inner edge — rattles in flight!)
  const loosePlate = makeRig(fuselageRig, "drone-loose-plate", [0.16, 0.23, -0.18], [0.06, -0.18, -0.32]);
  addTo(loosePlate, A.dorsalCowlGeo, rustMat, [0.46, 0.36, 0.42], [0.12, 0.01, 0.02], [0.05, 0.12, -0.18]);

  // Bent whip communications antenna bolted cleanly into dorsal mast collar
  addTo(fuselageRig, A.smoothCylGeo, brassMat, [0.07, 0.06, 0.07], [-0.20, 0.27, -0.24]);
  const antenna = makeRig(fuselageRig, "drone-antenna", [-0.20, 0.29, -0.24]);
  addTo(antenna, A.antennaGeo, titaniumMat, [1, 1, 1], [0, 0, 0]);
  const antTip = addTo(antenna, A.smoothSphereGeo, navCyanMat, [0.044, 0.044, 0.044], [-0.27, 0.45, -0.07]);
  parts.glows.push(antTip);

  // =========================================================================
  // 2) STABILIZED CYCLOPS OPTICAL GIMBAL TURRET (CHILD OF FUSELAGE!)
  // =========================================================================
  // Machined collar ring recessed into forward nose cone
  addTo(fuselageRig, A.smoothTorusGeo, darkMaterial, [0.44, 0.40, 0.44], [0, -0.01, 0.56]);
  const headRig = makeRig(fuselageRig, "drone-cyclops-gimbal", [0, -0.01, 0.64]);
  parts.head = headRig;

  // Armored spherical gimbal turret housing + brow sunshield + crooked cracked chin guard
  addTo(headRig, A.smoothSphereGeo, darkMaterial, [0.46, 0.42, 0.44], [0, 0, 0], [0, 0, 0], "head");
  addTo(headRig, A.dorsalCowlGeo, accentMaterial, [0.76, 0.72, 0.46], [0, 0.10, 0.02], [0.18, 0, 0], "head");
  // Machined brass optical lens barrel + deep ruby-glass outer dome + sharp glowing targeting iris!
  addTo(headRig, A.smoothTorusGeo, brassMat, [0.34, 0.34, 0.36], [0, 0.01, 0.20], [0, 0, 0], "head");
  addTo(headRig, A.smoothCylGeo, rubberMat, [0.27, 0.08, 0.27], [0, 0.01, 0.20], [Math.PI / 2, 0, 0], "head");
  addTo(headRig, A.smoothSphereGeo, eyeOuterLensMat, [0.245, 0.245, 0.10], [0, 0.01, 0.215], [0, 0, 0], "head");
  const eye = makeRig(headRig, "drone-cyclops-iris", [0, 0.01, 0.255]);
  addTo(eye, A.smoothTorusGeo, eyeCoreMat, [0.15, 0.15, 0.12], [0, 0, 0], [0, 0, 0], "head");
  addTo(eye, A.smoothSphereGeo, eyeCoreMat, [0.105, 0.105, 0.055], [0, 0, 0.008], [0, 0, 0], "head");
  addTo(eye, A.smoothSphereGeo, eyePupilMat, [0.044, 0.044, 0.035], [0, 0, 0.025], [0, 0, 0], "head");
  // Secondary tactical laser rangefinder lens tucked beside main optic
  addTo(headRig, A.smoothTorusGeo, titaniumMat, [0.09, 0.09, 0.09], [-0.17, 0.06, 0.16], [0, -0.45, 0], "head");
  addTo(headRig, A.smoothSphereGeo, navCyanMat, [0.055, 0.055, 0.04], [-0.18, 0.06, 0.175], [0, -0.45, 0], "head");
  // Bent/cracked lower chin guard hanging crookedly on one surviving bolt
  addTo(headRig, A.dorsalCowlGeo, scorchedMat, [0.72, 0.48, 0.34], [0.03, -0.17, 0.06], [Math.PI + 0.16, 0.08, -0.22], "head");

  // =========================================================================
  // 3) INTACT PORT (LEFT) SWEPT AIRFOIL WING & DUCTED 6-BLADE VTOL TURBOFAN
  // =========================================================================
  const intactWing = makeRig(fuselageRig, "drone-left-wing", [-0.34, 0.03, -0.06]);
  // Tapered swept airfoil wing blending seamlessly out of fuselage flank
  addTo(intactWing, A.leftWingGeo, accentMaterial, [1, 1, 1], [0, 0, 0]);
  // Structural brushed-titanium wing-root fairing collar & navigation strobe
  addTo(intactWing, A.smoothCylGeo, darkMaterial, [0.14, 0.62, 0.14], [-0.34, -0.02, -0.04], [0, 0.16, Math.PI / 2]);
  const portNavLight = addTo(intactWing, A.smoothSphereGeo, navCyanMat, [0.06, 0.045, 0.09], [-0.74, 0.05, 0.16]);
  parts.glows.push(portNavLight);

  // Flared aerodynamic circular VTOL fan duct attached cleanly to wingtip
  const ductCenter = [-1.06, 0.01, -0.14];
  addTo(intactWing, A.fanDuctFullGeo, bodyMaterial, [1, 1, 1], ductCenter, [0, 0, -0.05]);
  addTo(intactWing, A.smoothTorusGeo, brassMat, [0.85, 0.85, 0.48], [ductCenter[0], ductCenter[1] + 0.095, ductCenter[2]], [Math.PI / 2, 0, -0.05]);
  // 3 Radial stator struts holding central motor hub cleanly inside the duct!
  for (let s = 0; s < 3; s += 1) {
    const ang = (s / 3) * Math.PI * 2 + 0.4;
    addTo(intactWing, A.smoothCylGeo, darkMaterial, [0.032, 0.36, 0.045], [
      ductCenter[0] + Math.cos(ang) * 0.18,
      ductCenter[1] - 0.035,
      ductCenter[2] + Math.sin(ang) * 0.18,
    ], [0, -ang, Math.PI / 2]);
  }
  addTo(intactWing, A.smoothCylGeo, darkMaterial, [0.15, 0.22, 0.15], ductCenter);

  // Spinning 6-blade pitched airfoil turbofan rotor
  const workingRotor = makeRig(intactWing, "drone-working-rotor", [ductCenter[0], ductCenter[1] + 0.02, ductCenter[2]], [0, 0, -0.05]);
  parts.rotors.push(workingRotor);
  addTo(workingRotor, A.smoothSphereGeo, titaniumMat, [0.15, 0.13, 0.15], [0, 0.045, 0]);
  const hubGlow = addTo(workingRotor, A.smoothTorusGeo, navCyanMat, [0.17, 0.17, 0.15], [0, 0.05, 0], [Math.PI / 2, 0, 0]);
  parts.glows.push(hubGlow);
  for (let b = 0; b < 6; b += 1) {
    const ang = (b / 6) * Math.PI * 2;
    addTo(workingRotor, A.rotorBladeGeo, titaniumMat, [1, 1, 1], [0, 0.01, 0], [0.24, ang, 0]);
  }
  // Subtle translucent downward VTOL hover thruster wash plume + inner cyan duct glow ring
  addTo(intactWing, A.smoothTorusGeo, navCyanMat, [0.71, 0.71, 0.18], [ductCenter[0], ductCenter[1] - 0.075, ductCenter[2]], [Math.PI / 2, 0, -0.05]);
  const leftDownwash = addTo(intactWing, A.smoothConeGeo, washMat, [0.54, 0.42, 0.54], [ductCenter[0], ductCenter[1] - 0.27, ductCenter[2]], [0, 0, Math.PI]);
  leftDownwash.userData.enemyVisualFx = true;

  // =========================================================================
  // 4) DESTROYED STARBOARD (RIGHT) LIFT NACELLE — REALISTIC BATTLE DAMAGE!
  // =========================================================================
  const rightBrokenRig = makeRig(fuselageRig, "drone-right-broken", [0.34, 0.02, -0.06]);
  // Torn scorched wing stub bent downward from plasma impact
  addTo(rightBrokenRig, A.brokenWingStubGeo, scorchedMat, [1, 1, 1], [0, 0, 0]);
  // Exposed bent structural titanium spar & ruptured copper conduit extending to ruined hub
  addTo(rightBrokenRig, A.smoothCylGeo, titaniumMat, [0.09, 0.58, 0.09], [0.46, -0.08, -0.05], [0.08, 0.12, Math.PI / 2 + 0.24]);
  addTo(rightBrokenRig, A.smoothCylGeo, copperMat, [0.028, 0.44, 0.028], [0.42, -0.03, 0.04], [0.15, 0.22, Math.PI / 2 + 0.30]);

  // Shattered partial duct shroud arc cradling the rear/inner side so blown-open front exposes the sparking copper hub!
  const brokenShard = makeRig(rightBrokenRig, "drone-broken-shroud", [0.76, -0.13, -0.08], [0.14, 2.35, -0.26]);
  addTo(brokenShard, A.fanDuctBrokenGeo, rustMat, [0.95, 1.0, 0.95], [0, 0, 0]);
  addTo(brokenShard, A.smoothCylGeo, scorchedMat, [0.036, 0.36, 0.042], [0.18, -0.02, 0.02], [0, 0, Math.PI / 2]);
  // Two torn jagged sheared-metal shrapnel ribs at the broken duct edges
  addTo(brokenShard, A.smoothConeGeo, titaniumMat, [0.055, 0.20, 0.035], [0.39, 0.02, 0.08], [0.35, 0.2, -0.45]);
  addTo(brokenShard, A.smoothConeGeo, scorchedMat, [0.052, 0.18, 0.035], [-0.36, -0.02, -0.14], [-0.25, -0.4, 0.55]);

  // Exposed burnt motor hub with gleaming copper stator coils & 2 buckled stub blades
  const brokenHub = makeRig(rightBrokenRig, "drone-broken-hub", [0.76, -0.13, -0.08], [0.14, 0.18, -0.34]);
  addTo(brokenHub, A.smoothCylGeo, scorchedMat, [0.16, 0.24, 0.16], [0, 0, 0]);
  addTo(brokenHub, A.smoothTorusGeo, copperMat, [0.19, 0.19, 0.22], [0, 0.04, 0], [Math.PI / 2, 0, 0]);
  addTo(brokenHub, A.smoothTorusGeo, copperMat, [0.19, 0.19, 0.22], [0, -0.04, 0], [Math.PI / 2, 0, 0]);
  const brokenBladeUpper = addTo(brokenHub, A.rotorBladeGeo, rustMat, [0.82, 1.1, 1.0], [0, 0.03, 0], [0.42, 0.35, 0.38]);
  const brokenBladeLower = addTo(brokenHub, A.rotorBladeGeo, scorchedMat, [0.58, 1.0, 0.92], [0, 0.01, 0], [-0.45, 2.85, -0.52]);

  // Curved dangling severed cables & shorted blinking red fault diode hanging from torn nacelle
  const hangingCable = makeRig(rightBrokenRig, "drone-hanging-cables", [0.56, -0.12, -0.02]);
  addTo(hangingCable, A.cableMainGeo, rubberMat, [1, 1, 1], [0, 0, 0]);
  addTo(hangingCable, A.cableSideGeo, copperMat, [1, 1, 1], [0.10, -0.02, -0.04]);
  const faultLight = addTo(hangingCable, A.smoothSphereGeo, eyeCoreMat, [0.068, 0.068, 0.068], [0.07, -0.49, 0.04]);

  // =========================================================================
  // 5) UNDERSLUNG TRIPLE-BARREL BARRAGE POD (ATTACHED VIA BELLY PYLON!)
  // =========================================================================
  const weaponPodRig = makeRig(fuselageRig, "drone-weapon-pod", [-0.02, -0.34, 0.24], [0.04, 0, 0]);
  // Heavy cast-steel belly mounting pylon & curved ammunition feed chute linking cleanly to fuselage
  addTo(weaponPodRig, A.smoothCylGeo, darkMaterial, [0.22, 0.22, 0.32], [0, 0.14, -0.06]);
  addTo(weaponPodRig, A.ammoChuteGeo, brassMat, [1, 1, 1], [0, 0, 0]);
  // Sculpted contoured gun receiver pod + side ammo drum
  addTo(weaponPodRig, A.gunPodGeo, darkMaterial, [1, 1, 1], [0, 0, 0]);
  addTo(weaponPodRig, A.smoothCylGeo, rustMat, [0.16, 0.18, 0.16], [-0.21, 0.01, -0.04], [0, 0, Math.PI / 2]);

  // 3 Machined recoil barrels with heat-blued muzzle brakes, plasma rings & 3D muzzle flashes!
  const barrageBarrels = [];
  const muzzleFlashes = [];
  const barrelOffsets = [[-0.125, -0.015, 0.24], [0, -0.045, 0.26], [0.125, -0.015, 0.24]];
  barrelOffsets.forEach(([bx, by, bz], idx) => {
    const barrelRig = makeRig(weaponPodRig, `drone-barrel-${idx}`, [bx, by, bz]);
    addTo(barrelRig, A.smoothCylGeo, titaniumMat, [0.056, 0.56, 0.056], [0, 0, 0.24], [Math.PI / 2, 0, 0]);
    addTo(barrelRig, A.smoothCylGeo, heatBluedMat, [0.076, 0.14, 0.076], [0, 0, 0.44], [Math.PI / 2, 0, 0]);
    const ring = addTo(barrelRig, A.smoothTorusGeo, navCyanMat, [0.088, 0.088, 0.08], [0, 0, 0.52]);
    parts.glows.push(ring);
    const flash = makeRig(barrelRig, `drone-flash-${idx}`, [0, 0, 0.56]);
    addTo(flash, A.smoothConeGeo, muzzleFlashMat, [0.09, 0.24, 0.09], [0, 0, 0.11], [Math.PI / 2, 0, 0]);
    addTo(flash, A.smoothSphereGeo, navCyanMat, [0.11, 0.11, 0.09], [0, 0, 0.02]);
    flash.visible = false;
    flash.userData.enemyVisualFx = true;
    muzzleFlashes.push(flash);
    parts.weapons.push(barrelRig);
    barrageBarrels.push(barrelRig);
  });

  // =========================================================================
  // 6) ASYMMETRIC REAR THRUSTERS, V-TAIL STABILIZERS & BELLY GYRO-REACTOR
  // =========================================================================
  // Port (left) active converging-diverging titanium afterburner thruster
  addTo(fuselageRig, A.thrusterNozzleGeo, heatBluedMat, [1, 1, 1], [-0.28, -0.02, -0.74]);
  const workingThruster = addTo(fuselageRig, A.smoothConeGeo, thrusterPlasmaMat, [0.18, 0.44, 0.18], [-0.28, -0.02, -1.24], [-Math.PI / 2, 0, 0]);
  parts.glows.push(workingThruster);

  // Starboard (right) crushed dead soot-blackened thruster
  const deadThruster = makeRig(fuselageRig, "drone-dead-thruster", [0.28, -0.06, -0.72], [0.16, 0.24, -0.22]);
  addTo(deadThruster, A.thrusterNozzleGeo, scorchedMat, [0.95, 0.85, 0.88], [0, 0, 0]);

  // Swept aerodynamic V-tail stabilizers (port intact, starboard half-sheared!)
  const intactTail = makeRig(fuselageRig, "drone-left-tail", [-0.24, 0.14, -0.62], [0, 0, 0.42]);
  addTo(intactTail, A.intactTailGeo, accentMaterial, [1, 1, 1], [0, 0, 0], [0, 0, Math.PI / 2]);

  const damagedTail = makeRig(fuselageRig, "drone-right-tail", [0.24, 0.12, -0.64], [0.22, -0.18, -0.68]);
  addTo(damagedTail, A.damagedTailGeo, rustMat, [1, 1, 1], [0, 0, 0], [0, 0, Math.PI / 2]);

  // Underbelly recessed gyroscopic stabilizer reactor (seated inside protective belly cradle!)
  const reactorCenter = [0, -0.25, -0.24];
  addTo(fuselageRig, A.smoothTorusGeo, darkMaterial, [0.44, 0.44, 0.36], reactorCenter, [Math.PI / 2, 0, 0]);
  const reactor = addTo(fuselageRig, A.smoothSphereGeo, navCyanMat, [0.22, 0.18, 0.22], reactorCenter);
  parts.glows.push(reactor);
  const reactorRing = addTo(fuselageRig, A.smoothTorusGeo, brassMat, [0.36, 0.36, 0.30], reactorCenter, [Math.PI / 2, 0, 0]);
  parts.rings.push(reactorRing);

  // =========================================================================
  // 7) LOCALIZED MALFUNCTION SMOKE & ELECTRIC ARC SPARKS (CHILDREN OF FUSELAGE!)
  // =========================================================================
  [[0.58, -0.02, -0.06], [0.76, -0.10, -0.12], [0.92, -0.06, -0.18], [1.06, -0.14, -0.10], [0.84, 0.04, -0.04]].forEach((origin, index) => {
    const smokeMaterial = new THREE.MeshBasicMaterial({ color: index % 2 ? 0x1a2228 : 0x0b0f13, transparent: true, opacity: 0, depthWrite: false });
    const puff = addTo(fuselageRig, sphere, smokeMaterial, [0.14, 0.11, 0.14], origin);
    puff.visible = false;
    puff.userData.crawlerDamageFx = true;
    puff.userData.fxPhase = index * 0.31;
    parts.crawlerSmoke.push(puff);
  });
  [[0.56, -0.01, -0.02], [0.74, -0.11, -0.06], [0.88, -0.18, -0.04], [0.98, -0.04, -0.16], [1.10, -0.14, -0.12], [0.66, -0.32, -0.02], [0.28, 0.16, -0.14]].forEach((origin, index) => {
    const sparkMaterial = new THREE.MeshBasicMaterial({ color: index % 2 ? 0x5ae2ff : 0xdcf9ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const spark = addTo(fuselageRig, box, sparkMaterial, [0.016, 0.10, 0.016], origin, [index * 0.63, 0, index * 0.91]);
    spark.visible = false;
    spark.userData.crawlerDamageFx = true;
    spark.userData.fxPhase = index * 0.77;
    parts.crawlerSparks.push(spark);
  });

  // Secondary full-airframe smoke & sparks for stunned & death crash states
  const failureSmoke = [];
  [[-0.92, 0.06, -0.14], [-0.36, -0.05, 0.34], [-0.04, 0.22, -0.24], [0.28, -0.16, 0.32], [0.28, -0.08, -0.74], [0, -0.26, -0.22]].forEach((origin, index) => {
    const smokeMaterial = new THREE.MeshBasicMaterial({ color: index % 2 ? 0x1c242a : 0x0a0e12, transparent: true, opacity: 0, depthWrite: false });
    const puff = addTo(fuselageRig, sphere, smokeMaterial, [0.15, 0.11, 0.15], origin);
    puff.visible = false;
    puff.userData.crawlerDamageFx = true;
    puff.userData.fxPhase = index * 0.19;
    failureSmoke.push(puff);
  });
  const failureSparks = [];
  [[-1.34, 0.04, -0.14], [-0.68, 0.08, -0.08], [-0.26, -0.34, 0.44], [0, 0, 0.84], [0.22, 0.22, -0.26], [0.36, -0.24, 0.42], [0.28, -0.08, -0.82], [-0.34, 0.18, -0.66], [0, -0.26, -0.24]].forEach((origin, index) => {
    const sparkMaterial = new THREE.MeshBasicMaterial({ color: index % 3 === 0 ? 0xffb247 : index % 2 ? 0x55d9ff : 0xdafaff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const spark = addTo(fuselageRig, box, sparkMaterial, [0.017, 0.11, 0.017], origin, [index * 0.47, 0, index * 0.83]);
    spark.visible = false;
    spark.userData.crawlerDamageFx = true;
    spark.userData.fxPhase = index * 0.59;
    failureSparks.push(spark);
  });

  parts.brokenDrone = {
    fuselageRig,
    eye,
    intactWing,
    workingRotor,
    leftDownwash,
    rightBrokenRig,
    brokenHub,
    brokenBladeUpper,
    brokenBladeLower,
    brokenShard,
    hangingCable,
    faultLight,
    weaponPodRig,
    barrageBarrels,
    muzzleFlashes,
    workingThruster,
    deadThruster,
    intactTail,
    damagedTail,
    reactor,
    reactorRing,
    antenna,
    loosePlate,
    failureSmoke,
    failureSparks,
  };
}

function signature({level,base,tone}){[0,.045,.1].forEach((delay,index)=>tone(base*(index===1?2.15:1.25),.032,level*.75,"square",.7,delay));}

export default defineEnemy({
  id:2,name:"Broken Drone",slug:"broken-drone",
  stats:{health:30,damage:6,speed:2,range:10,cooldown:1.8,color:0x729c9a,scale:0.7,style:"ranged"},
  model:{build:buildModel,builder:"broken-drone",flying:true,surface:"metal",hazardArmor:false},
  sound:{base:245,wave:"sine",attack:1.8,recipe:"glitch",signature},
  animations:{idleDuration:3,locomotion:"hover",locomotionDuration:2.4,attackDuration:2.2,skillDuration:2.4,skillMotion:"rangedBurst",stunnedDuration:2.2,deathDuration:2.4},
  skill:{name:"Barrage",handler:"brokenDroneBarrage",cooldown:8,maxRange:10,requiresLineOfSight:true,color:0x68e7ff,targetDistance:10,projectile:true},
});
