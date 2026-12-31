import {defineEnemy} from "../define-enemy.js";
import {
  registerSharedEnemyGeometry,
  solveTwoBoneLegIK,
  orientLegSegment,
  crawlerAnimatedHip,
  crawlerAnimatedKnee,
  crawlerAnimatedAnkle,
} from "../model-utils.js";

// ---------------------------------------------------------------------------
// CACHED PROCEDURAL WEATHERED PBR TEXTURES & SCULPTED GEOMETRIES (Built Once)
// ---------------------------------------------------------------------------
let _crawlerAssets = null;

function _seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function _buildWeatheredSteelTextures(THREE) {
  const size = 256;
  const colCanvas = document.createElement("canvas");
  colCanvas.width = colCanvas.height = size;
  const colCtx = colCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext("2d");

  const rand = _seededRand(10137);

  // Bright, richly readable weathered orbital gunmetal steel albedo (pops in both sunlight & dark deck!)
  const grad = colCtx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, "#707d8b");
  grad.addColorStop(0.5, "#596573");
  grad.addColorStop(1, "#444e5a");
  colCtx.fillStyle = grad;
  colCtx.fillRect(0, 0, size, size);

  bumpCtx.fillStyle = "#808080";
  bumpCtx.fillRect(0, 0, size, size);

  // Fine directional brushed metal grain
  for (let i = 0; i < 420; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 18 + rand() * 52;
    const bright = rand() > 0.45;
    colCtx.strokeStyle = bright ? "rgba(225,238,248,0.12)" : "rgba(18,24,30,0.14)";
    colCtx.lineWidth = 1;
    colCtx.beginPath();
    colCtx.moveTo(x, y);
    colCtx.lineTo(x + len, y + (rand() - 0.5) * 2.5);
    colCtx.stroke();

    bumpCtx.strokeStyle = bright ? "rgba(215,215,215,0.1)" : "rgba(38,38,38,0.1)";
    bumpCtx.beginPath();
    bumpCtx.moveTo(x, y);
    bumpCtx.lineTo(x + len, y);
    bumpCtx.stroke();
  }

  // Welded salvage plate seams + dark grease stains + weld beads
  for (const pos of [64, 148, 212]) {
    colCtx.strokeStyle = "rgba(16,20,26,0.82)";
    colCtx.lineWidth = 3.5;
    colCtx.beginPath();
    colCtx.moveTo(0, pos);
    colCtx.lineTo(size, pos);
    colCtx.stroke();

    bumpCtx.strokeStyle = "#1c1c1c";
    bumpCtx.lineWidth = 3.5;
    bumpCtx.beginPath();
    bumpCtx.moveTo(0, pos);
    bumpCtx.lineTo(size, pos);
    bumpCtx.stroke();

    // Bare-metal worn chamfer highlight along seam
    colCtx.strokeStyle = "rgba(220,234,244,0.34)";
    colCtx.lineWidth = 1.4;
    colCtx.beginPath();
    colCtx.moveTo(0, pos + 2.5);
    colCtx.lineTo(size, pos + 2.5);
    colCtx.stroke();

    // Crisp bolts & rivets along plate seams
    for (let rx = 14; rx < size; rx += 26) {
      colCtx.fillStyle = "rgba(16,20,26,0.82)";
      colCtx.beginPath();
      colCtx.arc(rx + 1.2, pos - 7 + 1.2, 3.0, 0, Math.PI * 2);
      colCtx.fill();
      colCtx.fillStyle = "#b0bcc8";
      colCtx.beginPath();
      colCtx.arc(rx, pos - 7, 2.4, 0, Math.PI * 2);
      colCtx.fill();

      bumpCtx.fillStyle = "#f0f0f0";
      bumpCtx.beginPath();
      bumpCtx.arc(rx, pos - 7, 2.6, 0, Math.PI * 2);
      bumpCtx.fill();
    }
  }

  // Oxidized rust patches & oil streaks in crevices
  for (let i = 0; i < 42; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 5 + rand() * 17;
    const g = colCtx.createRadialGradient(x, y, 0, x, y, r);
    const isRust = rand() > 0.32;
    g.addColorStop(0, isRust ? "rgba(168,78,30,0.42)" : "rgba(18,22,26,0.36)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    colCtx.fillStyle = g;
    colCtx.beginPath();
    colCtx.arc(x, y, r, 0, Math.PI * 2);
    colCtx.fill();
  }

  // Sharp battle scratches revealing bright bare steel
  for (let i = 0; i < 38; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const ang = (rand() - 0.5) * 0.9;
    const len = 10 + rand() * 30;
    colCtx.strokeStyle = "rgba(235,244,250,0.48)";
    colCtx.lineWidth = 1.25;
    colCtx.beginPath();
    colCtx.moveTo(x, y);
    colCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    colCtx.stroke();

    bumpCtx.strokeStyle = "#2e2e2e";
    bumpCtx.lineWidth = 1.25;
    bumpCtx.beginPath();
    bumpCtx.moveTo(x, y);
    bumpCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bumpCtx.stroke();
  }

  // Industrial salvage stencil stamp
  colCtx.fillStyle = "rgba(22,26,30,0.65)";
  colCtx.fillRect(16, 20, 82, 22);
  colCtx.fillStyle = "rgba(232,175,82,0.82)";
  colCtx.font = "bold 11px monospace";
  colCtx.fillText("SC-01 // DIG", 21, 35);

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  return { map, bump };
}

function _buildWeatheredRustHazardTexture(THREE) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rand = _seededRand(55821);

  // Sun-baked industrial excavation amber-ochre paint
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, "#d27d22");
  grad.addColorStop(0.55, "#b86218");
  grad.addColorStop(1, "#8c4214");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle dark worn caution chevron strip along lower edge
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 178, size, 48);
  ctx.clip();
  ctx.fillStyle = "rgba(18,22,26,0.86)";
  for (let x = -64; x < size + 64; x += 34) {
    ctx.beginPath();
    ctx.moveTo(x, 178);
    ctx.lineTo(x + 17, 178);
    ctx.lineTo(x - 10, 226);
    ctx.lineTo(x - 27, 226);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Chipped paint exposing gunmetal steel and rust pitting
  for (let i = 0; i < 85; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 3 + rand() * 14;
    const h = 2 + rand() * 8;
    ctx.fillStyle = rand() > 0.45 ? "rgba(56,64,72,0.58)" : "rgba(105,38,14,0.48)";
    ctx.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 45; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.strokeStyle = "rgba(225,232,238,0.4)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 26, y + (rand() - 0.5) * 14);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function _buildHeatBluedTexture(THREE) {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, "#242c44");
  grad.addColorStop(0.22, "#4d3c68");
  grad.addColorStop(0.45, "#9c6d3a");
  grad.addColorStop(0.7, "#808c98");
  grad.addColorStop(1.0, "#505a64");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Smooth organic beetle-thorax-to-abdomen monocoque hull (ZERO boxy corners!).
function _buildMonocoqueHullGeo(THREE) {
  const zStations = 16;
  const radialSegs = 22;
  const zStart = -0.66;
  const zEnd = 0.58;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iz = 0; iz <= zStations; iz += 1) {
    const t = iz / zStations; // 0 = rear tail, 1 = front neck collar
    const z = zStart + (zEnd - zStart) * t;
    // Organic muscular arachnid-beetle silhouette profile
    const archBell = Math.sin(Math.pow(t, 0.85) * Math.PI);
    const rx = 0.21 + 0.25 * archBell + 0.06 * Math.sin(t * Math.PI * 0.5);
    const ryTop = 0.145 + 0.135 * archBell + 0.03 * t;
    const ryBot = 0.125 + 0.068 * archBell;
    const spineDip = 0.022 * Math.sin(t * Math.PI);

    for (let ir = 0; ir <= radialSegs; ir += 1) {
      const u = ir / radialSegs;
      const theta = u * Math.PI * 2; // 0 = +X, PI/2 = +Y (top), PI = -X, 3PI/2 = -Y (belly)
      const c = Math.cos(theta);
      const s = Math.sin(theta);

      let x = c * rx;
      let y;
      if (s >= 0) {
        // Domed armored back with twin subtle dorsal shoulder ridges & recessed spine channel
        const ridge = Math.pow(Math.sin(theta * 2), 2) * 0.024 * archBell;
        const centerTrough = Math.pow(s, 6) * spineDip;
        y = s * ryTop + ridge - centerTrough;
      } else {
        // Tapered beveled underbelly skid profile
        const bellyFlat = Math.pow(-s, 0.78);
        x *= 0.86 + 0.14 * (1 - bellyFlat);
        y = -bellyFlat * ryBot;
      }
      positions.push(x, y, z);
      uvs.push(u * 2.0, t * 2.2);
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

  // Front & rear welded end caps so hull is watertight
  const rearCenterIdx = positions.length / 3;
  positions.push(0, 0.01, zStart - 0.02);
  uvs.push(0.5, 0);
  for (let ir = 0; ir < radialSegs; ir += 1) {
    indices.push(rearCenterIdx, ir, ir + 1);
  }
  const frontCenterIdx = positions.length / 3;
  const frontRingStart = zStations * ring;
  positions.push(0, 0.01, zEnd + 0.02);
  uvs.push(0.5, 1);
  for (let ir = 0; ir < radialSegs; ir += 1) {
    indices.push(frontCenterIdx, frontRingStart + ir + 1, frontRingStart + ir);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return registerSharedEnemyGeometry(geo);
}

// Contoured arched tergite carapace plate hugging the beetle hull seamlessly (NOT a flat slab!).
function _buildArchedCarapacePlateGeo(THREE, width, depth, archHeight, thickness, frontTaper = 0.88) {
  const segsU = 14;
  const segsV = 4;
  const positions = [];
  const uvs = [];
  const indices = [];

  // Build thick curved double-sided shell (outer surface + inner surface + beveled perimeter rim)
  const addLayer = (isOuter) => {
    const baseIdx = positions.length / 3;
    for (let iv = 0; iv <= segsV; iv += 1) {
      const v = iv / segsV; // 0 = rear, 1 = front
      const z = (v - 0.5) * depth;
      const taper = 1 - (1 - frontTaper) * v;
      const slopeY = Math.sin(v * Math.PI) * 0.022;
      const lipDrop = (iv === 0 || iv === segsV) ? (isOuter ? -0.014 : 0) : 0;
      for (let iu = 0; iu <= segsU; iu += 1) {
        const u = iu / segsU; // 0 = left flank, 1 = right flank
        const ang = (u - 0.5) * Math.PI * 1.06;
        const rOff = isOuter ? thickness * 0.5 : -thickness * 0.5;
        const x = Math.sin(ang) * (width * 0.5 * taper + rOff * 0.85);
        const y = Math.cos(ang) * (archHeight + rOff) - archHeight * 0.62 + slopeY + lipDrop;
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }
    return baseIdx;
  };

  const outerStart = addLayer(true);
  const innerStart = addLayer(false);
  const stride = segsU + 1;

  for (let iv = 0; iv < segsV; iv += 1) {
    for (let iu = 0; iu < segsU; iu += 1) {
      const oa = outerStart + iv * stride + iu;
      const ob = oa + 1;
      const oc = oa + stride;
      const od = oc + 1;
      indices.push(oa, oc, ob, ob, oc, od);

      const ia = innerStart + iv * stride + iu;
      const ib = ia + 1;
      const ic = ia + stride;
      const id = ic + 1;
      indices.push(ia, ib, ic, ib, id, ic);
    }
  }
  // Stitch perimeter edges cleanly
  for (let iu = 0; iu < segsU; iu += 1) {
    const o0 = outerStart + iu, i0 = innerStart + iu;
    indices.push(o0, o0 + 1, i0, o0 + 1, i0 + 1, i0);
    const o1 = outerStart + segsV * stride + iu, i1 = innerStart + segsV * stride + iu;
    indices.push(o1, i1, o1 + 1, o1 + 1, i1, i1 + 1);
  }
  for (let iv = 0; iv < segsV; iv += 1) {
    const oL = outerStart + iv * stride, iL = innerStart + iv * stride;
    indices.push(oL, iL, oL + stride, oL + stride, iL, iL + stride);
    const oR = outerStart + iv * stride + segsU, iR = innerStart + iv * stride + segsU;
    indices.push(oR, oR + stride, iR, oR + stride, iR + stride, iR);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return registerSharedEnemyGeometry(geo);
}

// Sculpted tapered predator head cranium shell (smooth dome brow + sloped visor cowl).
function _buildPredatorHeadGeo(THREE) {
  const zSegs = 14;
  const rSegs = 22;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iz = 0; iz <= zSegs; iz += 1) {
    const t = iz / zSegs; // 0 = rear neck base (-0.12), 1 = forward snout brow (+0.29)
    const z = -0.12 + 0.41 * t;
    const swell = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const rx = 0.21 * (1 - t * 0.28) + 0.08 * swell;
    const ryTop = 0.165 * (1 - t * 0.34) + 0.055 * swell;
    const ryBot = 0.135 * (1 - t * 0.42) + 0.025 * swell;
    const browDrop = t > 0.65 ? -(t - 0.65) * 0.11 : 0;

    for (let ir = 0; ir <= rSegs; ir += 1) {
      const u = ir / rSegs;
      const theta = u * Math.PI * 2;
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      const x = c * rx;
      const y = (s >= 0 ? s * ryTop : s * ryBot) + browDrop;
      positions.push(x, y, z);
      uvs.push(u * 1.5, t * 1.4);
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
  positions.push(0, 0, -0.13);
  uvs.push(0.5, 0);
  for (let ir = 0; ir < rSegs; ir += 1) indices.push(backIdx, ir, ir + 1);
  const noseIdx = positions.length / 3;
  const frontStart = zSegs * ring;
  positions.push(0, -0.02, 0.305);
  uvs.push(0.5, 1);
  for (let ir = 0; ir < rSegs; ir += 1) indices.push(noseIdx, frontStart + ir + 1, frontStart + ir);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return registerSharedEnemyGeometry(geo);
}

// Continuous 3D conical helical spiral auger flute (true mining drill bit!).
function _buildHelicalAugerFluteGeo(THREE, handedness = 1) {
  const pts = [];
  const turns = 3.5;
  const samples = 36;
  const length = 0.44;
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const z = 0.03 + t * length;
    const radius = THREE.MathUtils.lerp(0.09, 0.017, Math.pow(t, 0.88));
    const ang = handedness * t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(ang) * radius, Math.sin(ang) * radius, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 34, 0.017, 5, false);
  return registerSharedEnemyGeometry(geo);
}

// Sculpted curved armored leg bone (local +Y = 0..1 from joint to joint, +Z = upper armor face!).
function _buildSculptedLegBoneGeo(THREE, baseRadius, midRadius, tipRadius, armorCrest) {
  const ySegs = 6;
  const rSegs = 10;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= ySegs; iy += 1) {
    const t = iy / ySegs; // 0 = start joint, 1 = end joint
    const bell = Math.sin(t * Math.PI);
    const rx = THREE.MathUtils.lerp(baseRadius, tipRadius, t) + (midRadius - (baseRadius + tipRadius) * 0.5) * bell;
    const rz = rx * 1.18;
    const crest = armorCrest * bell;

    for (let ir = 0; ir <= rSegs; ir += 1) {
      const u = ir / rSegs;
      const theta = u * Math.PI * 2;
      const c = Math.cos(theta);
      const s = Math.sin(theta); // +1 = +Z (outward/top armor shell)
      const x = c * rx * (s > 0 ? 1.12 : 0.82);
      const z = s * rz + (s > 0 ? s * crest : 0);
      positions.push(x, t, z);
      uvs.push(u, t);
    }
  }
  const ring = rSegs + 1;
  for (let iy = 0; iy < ySegs; iy += 1) {
    for (let ir = 0; ir < rSegs; ir += 1) {
      const a = iy * ring + ir;
      const b = a + 1;
      const c = (iy + 1) * ring + ir;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  // End caps
  const botIdx = positions.length / 3;
  positions.push(0, 0, 0);
  uvs.push(0.5, 0);
  for (let ir = 0; ir < rSegs; ir += 1) indices.push(botIdx, ir + 1, ir);
  const topIdx = positions.length / 3;
  const topStart = ySegs * ring;
  positions.push(0, 1, 0);
  uvs.push(0.5, 1);
  for (let ir = 0; ir < rSegs; ir += 1) indices.push(topIdx, topStart + ir, topStart + ir + 1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return registerSharedEnemyGeometry(geo);
}

function _getCrawlerAssets(THREE) {
  if (_crawlerAssets) return _crawlerAssets;

  const steelTex = _buildWeatheredSteelTextures(THREE);
  const hazardTex = _buildWeatheredRustHazardTexture(THREE);
  const heatTex = _buildHeatBluedTexture(THREE);

  // Flexible ribbed neck bellows (5 deep pleats bridging hull collar -> head cranium)
  const bellowsPts = [];
  for (let i = 0; i <= 20; i += 1) {
    const t = i / 20;
    const y = (t - 0.5) * 0.22;
    const pleat = Math.sin(t * Math.PI * 10) * 0.022;
    const r = THREE.MathUtils.lerp(0.245, 0.205, t) + pleat;
    bellowsPts.push(new THREE.Vector2(r, y));
  }
  const neckBellowsGeo = new THREE.LatheGeometry(bellowsPts, 20);
  neckBellowsGeo.rotateX(Math.PI / 2);
  registerSharedEnemyGeometry(neckBellowsGeo);

  // Rear turbine cowling shroud (flared cast-steel nozzle fused onto tail)
  const shroudPts = [
    new THREE.Vector2(0.18, 0.0),
    new THREE.Vector2(0.245, 0.03),
    new THREE.Vector2(0.25, 0.14),
    new THREE.Vector2(0.215, 0.22),
    new THREE.Vector2(0.185, 0.22),
    new THREE.Vector2(0.175, 0.06),
  ];
  const turbineShroudGeo = new THREE.LatheGeometry(shroudPts, 22);
  turbineShroudGeo.rotateX(-Math.PI / 2);
  registerSharedEnemyGeometry(turbineShroudGeo);

  // Curved swept exhaust pipe (left & right mirrored via scale.x)
  const exhaustCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.0, 0.0),
    new THREE.Vector3(0.05, 0.11, -0.05),
    new THREE.Vector3(0.075, 0.23, -0.14),
    new THREE.Vector3(0.08, 0.30, -0.22),
  ]);
  const exhaustPipeGeo = registerSharedEnemyGeometry(new THREE.TubeGeometry(exhaustCurve, 14, 0.036, 10, false));

  // Braided flank hydraulic oil hose looping cleanly between chassis spine & hip housings
  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.14, -0.22),
    new THREE.Vector3(0.09, 0.10, -0.08),
    new THREE.Vector3(0.10, 0.04, 0.08),
    new THREE.Vector3(0.02, 0.06, 0.22),
  ]);
  const flankHoseGeo = registerSharedEnemyGeometry(new THREE.TubeGeometry(hoseCurve, 14, 0.017, 7, false));

  // Dorsal spine copper fuel conduit
  const spinePipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.0, -0.44),
    new THREE.Vector3(0.015, 0.04, -0.14),
    new THREE.Vector3(0.01, 0.035, 0.16),
    new THREE.Vector3(-0.02, -0.01, 0.42),
  ]);
  const spinePipeGeo = registerSharedEnemyGeometry(new THREE.TubeGeometry(spinePipeCurve, 16, 0.015, 7, false));

  // Rear curved roll-cage guard arch
  const bumperCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.27, 0.02, -0.58),
    new THREE.Vector3(-0.25, -0.06, -0.78),
    new THREE.Vector3(0.0, -0.09, -0.84),
    new THREE.Vector3(0.25, -0.06, -0.78),
    new THREE.Vector3(0.27, 0.02, -0.58),
  ]);
  const rearBumperGeo = registerSharedEnemyGeometry(new THREE.TubeGeometry(bumperCurve, 18, 0.02, 8, false));

  // Curved articulated whip antenna
  const feelerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.04, 0.14, 0.06),
    new THREE.Vector3(0.09, 0.25, 0.17),
    new THREE.Vector3(0.11, 0.30, 0.29),
  ]);
  const feelerGeo = registerSharedEnemyGeometry(new THREE.TubeGeometry(feelerCurve, 12, 0.011, 6, false));

  // Curved serrated inner crusher pincer
  const pincerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.02, -0.01, 0.13),
    new THREE.Vector3(-0.04, -0.015, 0.25),
    new THREE.Vector3(-0.11, -0.01, 0.32),
  ]);
  const pincerGeo = registerSharedEnemyGeometry(new THREE.TubeGeometry(pincerCurve, 10, 0.018, 6, false));

  // Curved excavation foot claw (tapered talon)
  const clawCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, 0),
    new THREE.Vector3(0, 0.025, 0.075),
    new THREE.Vector3(0, -0.015, 0.14),
  ]);
  const clawGeo = registerSharedEnemyGeometry(new THREE.TubeGeometry(clawCurve, 8, 0.016, 6, false));

  // Smooth reusable mechanical primitives (balanced segments for crisp silhouettes & low tris)
  const smoothCylGeo = registerSharedEnemyGeometry(new THREE.CylinderGeometry(0.5, 0.5, 1, 10));
  const smoothConeGeo = registerSharedEnemyGeometry(new THREE.ConeGeometry(0.5, 1, 12));
  const smoothSphereGeo = registerSharedEnemyGeometry(new THREE.SphereGeometry(0.5, 10, 8));
  const smoothTorusGeo = registerSharedEnemyGeometry(new THREE.TorusGeometry(0.5, 0.11, 6, 14));
  const halfArchGeo = registerSharedEnemyGeometry(new THREE.TorusGeometry(0.135, 0.019, 6, 10, Math.PI));

  _crawlerAssets = {
    steelTex,
    hazardTex,
    heatTex,
    hullGeo: _buildMonocoqueHullGeo(THREE),
    plateRearGeo: _buildArchedCarapacePlateGeo(THREE, 0.66, 0.32, 0.23, 0.036, 1.12),
    plateMidRearGeo: _buildArchedCarapacePlateGeo(THREE, 0.90, 0.34, 0.27, 0.042, 1.04),
    plateMidFrontGeo: _buildArchedCarapacePlateGeo(THREE, 0.92, 0.34, 0.27, 0.042, 0.94),
    plateShoulderGeo: _buildArchedCarapacePlateGeo(THREE, 0.78, 0.30, 0.24, 0.040, 0.80),
    headShellGeo: _buildPredatorHeadGeo(THREE),
    neckBellowsGeo,
    turbineShroudGeo,
    exhaustPipeGeo,
    flankHoseGeo,
    spinePipeGeo,
    rearBumperGeo,
    feelerGeo,
    pincerGeo,
    clawGeo,
    augerFluteLeftGeo: _buildHelicalAugerFluteGeo(THREE, 1),
    augerFluteRightGeo: _buildHelicalAugerFluteGeo(THREE, -1),
    femurGeo: _buildSculptedLegBoneGeo(THREE, 0.056, 0.072, 0.048, 0.042),
    tibiaGeo: _buildSculptedLegBoneGeo(THREE, 0.052, 0.058, 0.028, 0.032),
    smoothCylGeo,
    smoothConeGeo,
    smoothSphereGeo,
    smoothTorusGeo,
    halfArchGeo,
  };
  return _crawlerAssets;
}

function buildModel(ctx) {
  const { group, parts, box, sphere, bodyMaterial, darkMaterial, accentMaterial, THREE } = ctx;
  const A = _getCrawlerAssets(THREE);

  // Per-instance PBR materials tuned for crisp readability without HDR cubemap darkening!
  bodyMaterial.color.setHex(0xb8c5d1);
  bodyMaterial.map = A.steelTex.map;
  bodyMaterial.bumpMap = A.steelTex.bump;
  bodyMaterial.bumpScale = 0.022;
  bodyMaterial.emissive.setHex(0x161d24);
  bodyMaterial.emissiveIntensity = 0.14;
  bodyMaterial.metalness = 0.44;
  bodyMaterial.roughness = 0.48;

  accentMaterial.color.setHex(0xf2e4d4);
  accentMaterial.map = A.hazardTex;
  accentMaterial.bumpMap = A.steelTex.bump;
  accentMaterial.bumpScale = 0.018;
  accentMaterial.emissive.setHex(0x2a1406);
  accentMaterial.emissiveIntensity = 0.12;
  accentMaterial.metalness = 0.28;
  accentMaterial.roughness = 0.54;

  darkMaterial.color.setHex(0x2c3540);
  darkMaterial.bumpMap = A.steelTex.bump;
  darkMaterial.bumpScale = 0.015;
  darkMaterial.emissive.setHex(0x0b1016);
  darkMaterial.emissiveIntensity = 0.1;
  darkMaterial.metalness = 0.42;
  darkMaterial.roughness = 0.56;

  const castIronMat = new THREE.MeshStandardMaterial({
    color: 0x6f7c8a,
    map: A.steelTex.map,
    bumpMap: A.steelTex.bump,
    bumpScale: 0.024,
    emissive: 0x10161d,
    emissiveIntensity: 0.12,
    metalness: 0.46,
    roughness: 0.5,
  });
  const rustPlateMat = new THREE.MeshStandardMaterial({
    color: 0xc26938,
    map: A.steelTex.map,
    bumpMap: A.steelTex.bump,
    bumpScale: 0.024,
    emissive: 0x1e0c05,
    emissiveIntensity: 0.1,
    metalness: 0.34,
    roughness: 0.62,
  });
  const brightSteelMat = new THREE.MeshStandardMaterial({
    color: 0xcad6e2,
    bumpMap: A.steelTex.bump,
    bumpScale: 0.012,
    emissive: 0x141c24,
    emissiveIntensity: 0.12,
    metalness: 0.56,
    roughness: 0.3,
  });
  const heatBluedMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e2,
    map: A.heatTex,
    emissive: 0x161420,
    emissiveIntensity: 0.14,
    metalness: 0.52,
    roughness: 0.32,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xe2ac42,
    emissive: 0x221404,
    emissiveIntensity: 0.12,
    metalness: 0.58,
    roughness: 0.34,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xd47942,
    emissive: 0x1e0c04,
    emissiveIntensity: 0.12,
    metalness: 0.54,
    roughness: 0.38,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x1c2229,
    metalness: 0.12,
    roughness: 0.84,
  });
  const furnaceGlowMat = new THREE.MeshBasicMaterial({ color: 0xff6b24 });
  const hotTipMat = new THREE.MeshBasicMaterial({ color: 0xff8c36 });
  const opticRedMat = new THREE.MeshBasicMaterial({ color: 0xff283e });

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
  // 1) UNIFIED MONOCOQUE CHASSIS RIG (ONE SOLID ATTACHED BODY — ZERO FLOATING!)
  // =========================================================================
  const chassisRig = makeRig(group, "crawler-chassis-rig", [0, 0.36, -0.06]);
  parts.body = chassisRig;

  // Seamless sculpted beetle-thorax-to-abdomen core hull
  addTo(chassisRig, A.hullGeo, bodyMaterial, [1, 1, 1], [0, 0, 0]);

  // 4 Contoured overlapping arched carapace plates seated flush onto the unified hull
  const plateConfigs = [
    { geo: A.plateRearGeo, mat: rustPlateMat, pos: [0, 0.245, -0.44], rot: [-0.14, 0, 0] },
    { geo: A.plateMidRearGeo, mat: bodyMaterial, pos: [0, 0.295, -0.16], rot: [-0.02, 0, 0] },
    { geo: A.plateMidFrontGeo, mat: castIronMat, pos: [0, 0.302, 0.11], rot: [0.05, 0, 0] },
    { geo: A.plateShoulderGeo, mat: accentMaterial, pos: [0, 0.268, 0.36], rot: [0.16, 0, 0] },
  ];
  plateConfigs.forEach((cfg, idx) => {
    const plate = addTo(chassisRig, cfg.geo, cfg.mat, [1, 1, 1], cfg.pos, cfg.rot);
    plate.userData.crawlerPlateIndex = idx;
    parts.crawlerArmor.push(plate);
  });

  // Recessed molten-slag spine furnace vents seated cleanly ON the upper dorsal ridge!
  addTo(chassisRig, A.smoothCylGeo, darkMaterial, [0.16, 0.64, 0.075], [0, 0.388, -0.05], [Math.PI / 2, 0, 0]);
  const furnaceCore = addTo(chassisRig, A.smoothCylGeo, furnaceGlowMat, [0.105, 0.56, 0.048], [0, 0.402, -0.05], [Math.PI / 2, 0, 0]);
  parts.glows.push(furnaceCore);
  for (let i = 0; i < 6; i += 1) {
    const z = -0.32 + i * 0.108;
    addTo(chassisRig, A.halfArchGeo, brightSteelMat, [0.76, 0.44, 1.15], [0, 0.388, z], [0, 0, 0]);
  }
  for (const side of [-1, 1]) {
    addTo(chassisRig, A.spinePipeGeo, copperMat, [side, 1, 1], [side * 0.135, 0.372, -0.02]);
    // Brass hex bolt rows pinning the arched carapace shoulders visibly on the outer surface
    for (const [z, y, x] of [[-0.40, 0.305, 0.25], [-0.15, 0.365, 0.28], [0.12, 0.372, 0.29], [0.35, 0.335, 0.24]]) {
      addTo(chassisRig, A.smoothSphereGeo, brassMat, [0.032, 0.024, 0.032], [side * x, y, z]);
    }
  }

  // Sculpted underbelly excavation skid runners (clean underside during burrow/rear-up!)
  for (const x of [-0.15, 0, 0.15]) {
    addTo(chassisRig, A.smoothCylGeo, castIronMat, [0.04, 0.88, 0.025], [x, -0.185, -0.04], [Math.PI / 2, 0, 0]);
  }

  // 6 Integrated cast-metal hip sockets fused seamlessly into hull flanks + hydraulic dampers + hoses
  const legRows = [
    { rowIndex: 0, hipZ: 0.35, hipX: 0.37, hipY: -0.02, len1: 0.36, len2: 0.44, footX: 0.78, footZ: 0.54, sweep: 0.16 },
    { rowIndex: 1, hipZ: 0.02, hipX: 0.43, hipY: -0.01, len1: 0.38, len2: 0.45, footX: 0.86, footZ: -0.04, sweep: 0.0 },
    { rowIndex: 2, hipZ: -0.32, hipX: 0.37, hipY: -0.02, len1: 0.36, len2: 0.44, footX: 0.78, footZ: -0.62, sweep: -0.16 },
  ];
  for (const side of [-1, 1]) {
    for (const row of legRows) {
      // Machined collar ring & dark gimbal cup welded into the curved hull flank
      addTo(chassisRig, A.smoothTorusGeo, castIronMat, [0.16, 0.16, 0.19], [side * (row.hipX - 0.03), row.hipY, row.hipZ], [0, Math.PI / 2, 0]);
      addTo(chassisRig, A.smoothSphereGeo, rubberMat, [0.125, 0.125, 0.125], [side * (row.hipX - 0.01), row.hipY, row.hipZ]);
      addTo(chassisRig, A.smoothSphereGeo, brassMat, [0.055, 0.055, 0.055], [side * (row.hipX - 0.02), row.hipY + 0.085, row.hipZ]);
    }
    // Dual flank hydraulic rams & curved braided hydraulic hoses bridging the hip sockets
    addTo(chassisRig, A.smoothCylGeo, darkMaterial, [0.068, 0.24, 0.068], [side * 0.45, 0.05, 0.19], [Math.PI / 2, 0, 0]);
    const frontPiston = addTo(chassisRig, A.smoothCylGeo, brassMat, [0.038, 0.34, 0.038], [side * 0.45, 0.05, 0.18], [Math.PI / 2, 0, 0]);
    frontPiston.userData.crawlerSide = side;
    parts.crawlerPistons.push(frontPiston);

    addTo(chassisRig, A.smoothCylGeo, darkMaterial, [0.068, 0.24, 0.068], [side * 0.45, 0.05, -0.16], [Math.PI / 2, 0, 0]);
    const rearPiston = addTo(chassisRig, A.smoothCylGeo, brassMat, [0.038, 0.34, 0.038], [side * 0.45, 0.05, -0.16], [Math.PI / 2, 0, 0]);
    rearPiston.userData.crawlerSide = side;
    parts.crawlerPistons.push(rearPiston);

    addTo(chassisRig, A.flankHoseGeo, rubberMat, [side, 1, 1], [side * 0.40, 0.06, 0.02]);
  }

  // Integrated rear slag-turbine reactor, spinning turbine blades & dual swept exhaust stacks
  addTo(chassisRig, A.turbineShroudGeo, castIronMat, [1, 1, 1], [0, 0.02, -0.62]);
  addTo(chassisRig, A.smoothTorusGeo, heatBluedMat, [0.43, 0.43, 0.40], [0, 0.02, -0.83]);
  const rearCore = addTo(chassisRig, A.smoothSphereGeo, furnaceGlowMat, [0.24, 0.24, 0.14], [0, 0.02, -0.77]);
  parts.glows.push(rearCore);

  // Spinning 8-blade radial exhaust turbine fan
  const turbineFan = makeRig(chassisRig, "crawler-turbine-fan", [0, 0.02, -0.80]);
  addTo(turbineFan, A.smoothSphereGeo, brassMat, [0.085, 0.085, 0.075], [0, 0, 0]);
  for (let b = 0; b < 8; b += 1) {
    const ang = (b / 8) * Math.PI * 2;
    addTo(turbineFan, box, brightSteelMat, [0.026, 0.16, 0.014], [Math.cos(ang) * 0.095, Math.sin(ang) * 0.095, 0], [0.28, 0, ang]);
  }

  // Dual swept-back exhaust stacks with heat-blued crowns & rattling rain-flapper caps
  const exhaustFlaps = [];
  for (const side of [-1, 1]) {
    addTo(chassisRig, A.exhaustPipeGeo, heatBluedMat, [side, 1, 1], [side * 0.22, 0.16, -0.44]);
    addTo(chassisRig, A.smoothTorusGeo, brassMat, [0.092, 0.092, 0.092], [side * 0.295, 0.455, -0.655], [Math.PI / 2 - 0.35, 0, 0]);
    const flapPivot = makeRig(chassisRig, `exhaust-flap-${side > 0 ? "r" : "l"}`, [side * 0.295, 0.472, -0.68]);
    addTo(flapPivot, A.smoothCylGeo, castIronMat, [0.086, 0.014, 0.086], [0, 0.004, 0.025], [-0.28, 0, 0]);
    exhaustFlaps.push(flapPivot);
  }
  addTo(chassisRig, A.rearBumperGeo, castIronMat, [1, 1, 1], [0, 0, 0]);

  // Flexible ribbed rubber neck bellows bridging chassis front collar -> head cranium seamlessly
  const neckBellows = addTo(chassisRig, A.neckBellowsGeo, rubberMat, [1, 1, 1], [0, 0.02, 0.55]);

  // =========================================================================
  // 2) ARTICULATED PREDATOR EXCAVATOR HEAD RIG (CHILD OF CHASSIS — NEVER DETACHES!)
  // =========================================================================
  const headRig = makeRig(chassisRig, "crawler-head-rig", [0, 0.02, 0.62]);
  parts.head = headRig;

  // Sculpted armored predator cranium & angled brow cowl
  addTo(headRig, A.headShellGeo, castIronMat, [1, 1, 1], [0, 0.02, 0.0], [0, 0, 0], "head");
  // Weathered hazard salvage forehead hood plate hugging the upper cranium
  addTo(headRig, A.plateShoulderGeo, accentMaterial, [0.54, 0.66, 0.84], [0, 0.165, 0.07], [0.22, 0, 0], "head");
  // Heavy cast-iron lower jaw yoke
  addTo(headRig, A.smoothCylGeo, darkMaterial, [0.36, 0.12, 0.24], [0, -0.095, 0.12], [0, 0, 0], "head");

  // Recessed dark visor bay + 5-optic compound crimson arachnid camera array
  addTo(headRig, A.smoothCylGeo, rubberMat, [0.38, 0.09, 0.12], [0, 0.032, 0.215], [0, 0, 0], "head");
  const eyeLayout = [
    { x: 0, y: 0.035, z: 0.282, s: 0.068, ry: 0 },
    { x: -0.09, y: 0.032, z: 0.264, s: 0.048, ry: -0.28 },
    { x: 0.09, y: 0.032, z: 0.264, s: 0.048, ry: 0.28 },
    { x: -0.162, y: 0.024, z: 0.225, s: 0.038, ry: -0.56 },
    { x: 0.162, y: 0.024, z: 0.225, s: 0.038, ry: 0.56 },
  ];
  eyeLayout.forEach((cfg) => {
    addTo(headRig, A.smoothTorusGeo, brassMat, [cfg.s * 1.15, cfg.s * 1.15, cfg.s * 0.9], [cfg.x, cfg.y, cfg.z - 0.008], [0, cfg.ry, 0], "head");
    const eye = addTo(headRig, A.smoothSphereGeo, opticRedMat, [cfg.s, cfg.s, cfg.s * 0.72], [cfg.x, cfg.y, cfg.z], [0, cfg.ry, 0], "head");
    parts.crawlerEyes.push(eye);
  });

  // Glowing thermal plasma/slag cutter throat between the twin augers
  const throatCore = addTo(headRig, A.smoothSphereGeo, furnaceGlowMat, [0.115, 0.082, 0.08], [0, -0.075, 0.255], [0, 0, 0], "head");
  parts.glows.push(throatCore);
  addTo(headRig, A.smoothTorusGeo, brassMat, [0.15, 0.11, 0.12], [0, -0.075, 0.245], [0, 0, 0], "head");

  // Twin curved whip sensor antennae mounted on machined brow ball-turrets
  for (const side of [-1, 1]) {
    addTo(headRig, A.smoothSphereGeo, brassMat, [0.048, 0.048, 0.048], [side * 0.145, 0.175, 0.08], [0, 0, 0], "head");
    const feelerRig = makeRig(headRig, `crawler-feeler-${side > 0 ? "r" : "l"}`, [side * 0.145, 0.175, 0.08]);
    feelerRig.userData.crawlerSide = side;
    addTo(feelerRig, A.feelerGeo, brightSteelMat, [side, 1, 1], [0, 0, 0], [0, 0, 0], "head");
    addTo(feelerRig, A.smoothSphereGeo, opticRedMat, [0.028, 0.028, 0.028], [side * 0.11, 0.30, 0.29], [0, 0, 0], "head");
    parts.crawlerFeelers.push(feelerRig);
  }

  // Twin articulated hydraulic mandible arms + REAL counter-rotating 3D helical bore augers!
  const mandibles = [];
  const augers = [];
  const pincers = [];
  for (const side of [-1, 1]) {
    // Heavy brass jaw hinge pin attached cleanly into the head's lower cheek socket
    addTo(headRig, A.smoothCylGeo, brassMat, [0.068, 0.14, 0.068], [side * 0.195, -0.075, 0.21], [0, 0, 0], "head");

    const mandibleRig = makeRig(headRig, `crawler-mandible-${side > 0 ? "r" : "l"}`, [side * 0.195, -0.075, 0.21], [0.03, -side * 0.09, side * 0.04]);
    mandibleRig.userData.crawlerSide = side;
    mandibles.push(mandibleRig);
    parts.jaws.push(mandibleRig);

    // Rotary motor drive housing + weathered cheek fairing + brass feed collar
    addTo(mandibleRig, A.smoothCylGeo, castIronMat, [0.135, 0.24, 0.135], [0, 0, 0.11], [Math.PI / 2, 0, 0], "head");
    addTo(mandibleRig, A.smoothSphereGeo, side < 0 ? rustPlateMat : accentMaterial, [0.155, 0.135, 0.22], [side * 0.02, 0.015, 0.09], [0, 0, 0], "head");
    addTo(mandibleRig, A.smoothTorusGeo, brassMat, [0.165, 0.165, 0.18], [0, 0, 0.21], [0, 0, 0], "head");
    // Hydraulic mandible clamping actuator connecting back toward lower jaw
    addTo(mandibleRig, A.smoothCylGeo, copperMat, [0.026, 0.18, 0.026], [-side * 0.045, 0.045, 0.05], [Math.PI / 2, 0, -side * 0.22], "head");

    // Counter-rotating 3D helical tungsten-carbide bore auger (rotates around local Z!)
    const augerRig = makeRig(mandibleRig, `crawler-auger-${side > 0 ? "r" : "l"}`, [0, 0, 0.22]);
    augerRig.userData.crawlerSide = side;
    augers.push(augerRig);

    // Heat-blued rotary chuck collar
    addTo(augerRig, A.smoothCylGeo, heatBluedMat, [0.145, 0.075, 0.145], [0, 0, 0.03], [Math.PI / 2, 0, 0], "head");
    // Tapered central tungsten drill cone
    addTo(augerRig, A.smoothConeGeo, brightSteelMat, [0.145, 0.44, 0.145], [0, 0, 0.26], [Math.PI / 2, 0, 0], "head");
    // REAL continuous 3D conical helical spiral flute wrapping 3.6 turns to the tip!
    addTo(augerRig, side < 0 ? A.augerFluteLeftGeo : A.augerFluteRightGeo, heatBluedMat, [1, 1, 1], [0, 0, 0.02], [0, 0, 0], "head");
    // Superheated glowing carbide cutting point
    const tip = addTo(augerRig, A.smoothConeGeo, hotTipMat, [0.058, 0.12, 0.058], [0, 0, 0.50], [Math.PI / 2, 0, 0], "head");
    parts.glows.push(tip);

    // Inner serrated crusher pincer tucked below the auger drive housing
    const pincerMesh = addTo(mandibleRig, A.pincerGeo, brightSteelMat, [side, 1, 1], [-side * 0.03, -0.055, 0.12], [0, 0, 0], "head");
    pincerMesh.userData.crawlerSide = side;
    pincers.push(pincerMesh);
  }

  // =========================================================================
  // 3) 6 SCULPTED BIOMECHANICAL ARTHROPOD LEGS (REAL 2-BONE IK, ZERO STICKS!)
  // =========================================================================
  const initPole = new THREE.Vector3();
  for (const side of [-1, 1]) {
    legRows.forEach((row) => {
      const hipLocal = new THREE.Vector3(side * row.hipX, row.hipY, row.hipZ);
      const hipWorld = hipLocal.clone().add(chassisRig.position);
      const ankleRest = new THREE.Vector3(side * row.footX, 0.045, row.footZ);

      // Rotating hip gimbal ball seated directly inside chassis socket
      const hipBall = addTo(group, A.smoothSphereGeo, brassMat, [0.115, 0.115, 0.115], hipWorld.toArray());

      // Sculpted armored femur (length = 1 along +Y) with integrated chrome hydraulic actuator strut!
      const upper = makeRig(group, `crawler-femur-${side > 0 ? "r" : "l"}-${row.rowIndex}`, [0, 0, 0]);
      addTo(upper, A.femurGeo, bodyMaterial, [1, 1, 1], [0, 0, 0]);
      addTo(upper, A.smoothCylGeo, brightSteelMat, [0.026, 0.74, 0.026], [0, 0.50, -0.056]);
      addTo(upper, A.smoothCylGeo, brassMat, [0.038, 0.32, 0.038], [0, 0.26, -0.056]);

      // Machined knee clevis & weathered orange knee guard
      const joint = makeRig(group, `crawler-knee-${side > 0 ? "r" : "l"}-${row.rowIndex}`, [0, 0, 0]);
      addTo(joint, A.smoothSphereGeo, row.rowIndex === 1 ? accentMaterial : rustPlateMat, [0.12, 0.115, 0.132], [0, 0.012, 0.012]);
      addTo(joint, A.smoothCylGeo, brassMat, [0.052, 0.148, 0.052], [0, 0, 0], [0, 0, Math.PI / 2]);

      // Sculpted tapered blade tibia with bright brushed tungsten shin ridge
      const lower = makeRig(group, `crawler-tibia-${side > 0 ? "r" : "l"}-${row.rowIndex}`, [0, 0, 0]);
      addTo(lower, A.tibiaGeo, castIronMat, [1, 1, 1], [0, 0, 0]);
      addTo(lower, A.smoothCylGeo, brightSteelMat, [0.022, 0.66, 0.026], [0, 0.48, 0.044]);

      // Articulated twin-claw excavation foot
      const foot = makeRig(group, `crawler-foot-${side > 0 ? "r" : "l"}-${row.rowIndex}`, ankleRest.toArray(), [0, side * Math.PI * 0.5 - row.sweep * side * 1.4, 0]);
      addTo(foot, A.smoothSphereGeo, brassMat, [0.072, 0.068, 0.072], [0, 0.012, 0]);
      addTo(foot, A.smoothCylGeo, rubberMat, [0.11, 0.036, 0.12], [0, -0.022, 0.03]);
      addTo(foot, A.clawGeo, brightSteelMat, [1, 1, 1], [-0.032, -0.008, 0.02], [0, -0.18, 0]);
      addTo(foot, A.clawGeo, brightSteelMat, [1, 1, 1], [0.032, -0.008, 0.02], [0, 0.18, 0]);

      // Solve exact rest pose immediately so initial bind pose & captureEnemySkillPose are 100% locked!
      crawlerAnimatedHip.copy(hipWorld);
      crawlerAnimatedAnkle.copy(ankleRest);
      solveTwoBoneLegIK(crawlerAnimatedHip, crawlerAnimatedAnkle, side, row.len1, row.len2, crawlerAnimatedKnee, initPole);
      orientLegSegment(upper, crawlerAnimatedHip, crawlerAnimatedKnee, initPole, row.len1);
      orientLegSegment(lower, crawlerAnimatedKnee, crawlerAnimatedAnkle, initPole, row.len2);
      joint.position.copy(crawlerAnimatedKnee);
      joint.quaternion.copy(upper.quaternion);

      for (const seg of [hipBall, upper, joint, lower, foot]) {
        seg.userData.basePosition = seg.position.clone();
        seg.userData.baseRotation = seg.rotation.clone();
        seg.userData.baseScale = seg.scale.clone();
      }

      const legEntry = {
        side,
        rowIndex: row.rowIndex,
        hipLocal,
        hip: hipWorld.clone(),
        knee: crawlerAnimatedKnee.clone(),
        ankle: ankleRest.clone(),
        len1: row.len1,
        len2: row.len2,
        hipBall,
        upper,
        joint,
        lower,
        foot,
      };
      parts.crawlerLegSets.push(legEntry);
      parts.legs.push(hipBall, upper, joint, lower, foot);
    });
  }

  // =========================================================================
  // 4) REUSABLE MALFUNCTION SMOKE & HIGH-VOLTAGE SPARK FX (STUNNED / DEATH)
  // =========================================================================
  const smokeOrigins = [[-0.22, 0.62, -0.26], [0.20, 0.56, -0.04], [-0.08, 0.64, 0.20], [0.24, 0.56, 0.30]];
  smokeOrigins.forEach((origin, index) => {
    const smokeMat = new THREE.MeshBasicMaterial({ color: index % 2 ? 0x1e242a : 0x0b0f13, transparent: true, opacity: 0, depthWrite: false });
    const puff = addTo(group, sphere, smokeMat, [0.16, 0.12, 0.16], origin);
    puff.visible = false;
    puff.userData.crawlerDamageFx = true;
    puff.userData.fxPhase = index * 0.23;
    parts.crawlerSmoke.push(puff);
  });
  const sparkOrigins = [[-0.28, 0.58, -0.08], [0.29, 0.48, 0.18], [-0.12, 0.66, 0.28], [0.16, 0.62, -0.34], [0, 0.52, 0.46], [0.32, 0.36, -0.18]];
  sparkOrigins.forEach((origin, index) => {
    const sparkMat = new THREE.MeshBasicMaterial({ color: index % 2 ? 0xffa042 : 0xffea9a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const spark = addTo(group, box, sparkMat, [0.02, 0.13, 0.02], origin, [index * 0.7, 0, index * 1.1]);
    spark.visible = false;
    spark.userData.crawlerDamageFx = true;
    spark.userData.fxPhase = index * 0.71;
    parts.crawlerSparks.push(spark);
  });

  // Dedicated rich rig handle for ultra-realistic animations in animation-runtime.js & skill-presentation.js
  parts.scrapCrawler = {
    chassisRig,
    headRig,
    neckBellows,
    mandibles,
    augers,
    pincers,
    turbineFan,
    exhaustFlaps,
    furnaceCore,
    rearCore,
    throatCore,
  };
}

const motor={filterType:"lowpass",filterFrequency:620,q:1.35,vibratoRate:8.2,vibratoDepth:5.5};
const strainedMotor={filterType:"lowpass",filterFrequency:880,q:1.6,vibratoRate:13,vibratoDepth:11,vibratoWave:"triangle"};
const metal={filterType:"bandpass",filterFrequency:1380,q:3.2,attack:.002};
const heavyMetal={filterType:"bandpass",filterFrequency:720,q:2.4,attack:.002};
const grit={filterType:"bandpass",filterFrequency:1050,q:.9};
const dirt={filterType:"lowpass",filterFrequency:540,q:.8};
const sparks={filterType:"highpass",filterFrequency:1850,q:1.5};

function signature({attack,death,idle,level,base,tone,noise}){
  if(death){crawlerSoundEvents.death(level,{tone,noise});return;}
  if(idle){crawlerSoundEvents.idle(level,{tone,noise});return;}
  if(attack){crawlerSoundEvents.attack(level,{tone,noise});return;}
  crawlerSoundEvents.hurt(level,{tone,noise});
}

const crawlerSoundEvents={
  spawn(volume,{tone,noise}){
    tone(39,.42,volume*.72,"triangle",2.85,0,motor);
    tone(78,.31,volume*.5,"sawtooth",1.65,.07,strainedMotor);
    noise(.11,volume*.42,.08,heavyMetal);
    tone(317,.045,volume*.54,"triangle",.48,.22,metal);
    tone(521,.028,volume*.34,"sine",.72,.31,{filterType:"bandpass",filterFrequency:2100,q:4,attack:.002});
  },
  idle(volume,{tone,noise}){
    tone(54,.36,volume*.43,"sawtooth",1.07,0,motor);
    tone(109,.22,volume*.22,"triangle",.94,.035,{...motor,vibratoRate:5.4,vibratoDepth:3});
    noise(.045,volume*.18,.105,grit);
    tone(287,.038,volume*.37,"triangle",.52,.14,metal);
    tone(173,.05,volume*.25,"square",1.28,.245,{filterType:"bandpass",filterFrequency:1180,q:2.7,attack:.002});
  },
  step(volume,{tone,noise}){
    tone(41,.085,volume*.66,"triangle",.48,0,{filterType:"lowpass",filterFrequency:240,q:1.2,attack:.002});
    noise(.047,volume*.53,.004,heavyMetal);
    tone(293,.032,volume*.35,"triangle",.43,.016,metal);
  },
  attack(volume,{tone,noise}){
    tone(57,.24,volume*.72,"sawtooth",4.8,0,strainedMotor);
    tone(114,.2,volume*.4,"square",2.65,.025,{...strainedMotor,filterFrequency:1250,vibratoRate:22,vibratoDepth:18});
    noise(.18,volume*.76,.035,grit);
    tone(337,.055,volume*.58,"triangle",.31,.13,metal);
    tone(49,.17,volume*.84,"triangle",.38,.19,{filterType:"lowpass",filterFrequency:260,q:1.4,attack:.002});
    noise(.07,volume*.56,.205,heavyMetal);
  },
  hurt(volume,{tone,noise}){
    noise(.105,volume*.76,0,sparks);
    tone(428,.075,volume*.72,"sawtooth",.19,0,{filterType:"bandpass",filterFrequency:1800,q:2.5,attack:.002,vibratoRate:31,vibratoDepth:24});
    tone(69,.18,volume*.68,"triangle",.42,.028,{filterType:"lowpass",filterFrequency:310,q:1.4,attack:.002});
    tone(817,.024,volume*.38,"square",.36,.082,{filterType:"highpass",filterFrequency:1550,q:2.2,attack:.001});
  },
  stunned(volume,{tone,noise}){
    tone(66,.34,volume*.53,"sawtooth",.76,0,{...strainedMotor,vibratoRate:17,vibratoDepth:15});
    noise(.22,volume*.46,0,sparks);
    [0,.067,.154,.263].forEach((delay,index)=>{
      tone(index%2?693:421,.027,volume*(.5-index*.055),"square",.24,delay,{filterType:"highpass",filterFrequency:1600,q:2.8,attack:.001});
      if(index===1||index===3)noise(.026,volume*.32,delay,sparks);
    });
  },
  death(volume,{tone,noise}){
    tone(104,.34,volume,"sawtooth",.19,0,{...strainedMotor,vibratoRate:19,vibratoDepth:14});
    noise(.32,volume*.88,.015,heavyMetal);
    tone(47,.72,volume*.84,"triangle",.22,.12,{filterType:"lowpass",filterFrequency:250,q:1.5,attack:.004});
    [
      [.07,311,1,.6],[.18,197,.42,.54],[.32,433,.3,.43],[.49,151,.24,.36],
    ].forEach(([delay,frequency,endRatio,level])=>{
      tone(frequency,.065,volume*level,"triangle",endRatio,delay,metal);
      noise(.052,volume*level*.8,delay,grit);
    });
    tone(29,.16,volume*.58,"square",.7,.64,{filterType:"lowpass",filterFrequency:180,q:1.2,attack:.002});
  },
};
function burrowSound(phase,volume,{tone,noise}){
  if(phase==="enter"){
    tone(132,.9,volume*.88,"sawtooth",.24,0,{...strainedMotor,vibratoRate:24,vibratoDepth:21});
    tone(49,.96,volume*.74,"triangle",.57,.025,{filterType:"lowpass",filterFrequency:310,q:1.3,attack:.01});
    noise(.82,volume*.76,0,dirt);noise(.42,volume*.42,.12,grit);
    [0,.115,.235,.365,.505,.66,.82].forEach((delay,index)=>tone(118+index*9,.042,volume*(.46+index*.035),index%2?"square":"triangle",.38,delay,heavyMetal));
  }else if(phase==="travel"){
    tone(43,.24,volume*.76,"triangle",.82,0,{filterType:"lowpass",filterFrequency:230,q:1.2,vibratoRate:12,vibratoDepth:3});
    tone(91,.1,volume*.34,"sawtooth",.68,.018,{...motor,filterFrequency:460,vibratoRate:21,vibratoDepth:8});
    noise(.19,volume*.5,0,dirt);noise(.075,volume*.28,.025,grit);
  }else{
    tone(38,.78,volume*.92,"sawtooth",5.2,0,{...strainedMotor,vibratoRate:20,vibratoDepth:17});
    noise(.52,volume*.9,0,dirt);noise(.28,volume*.58,.1,grit);
    tone(52,.22,volume*.9,"triangle",.31,.05,{filterType:"lowpass",filterFrequency:270,q:1.5,attack:.003});
    [0,.085,.18,.29,.425,.58,.75].forEach((delay,index)=>tone(97+index*41,.058,volume*(.52+index*.03),index<3?"square":"triangle",1.35,delay,index<3?heavyMetal:metal));
  }
}

export default defineEnemy({
  id:1,name:"Scrap Crawler",slug:"scrap-crawler",
  stats:{health:55,damage:5,speed:2.5,range:1.2,cooldown:1.1,color:0x7e8c82,scale:0.65,style:"melee"},
  model:{build:buildModel,builder:"scrap-crawler",flying:false,surface:"metal",hazardArmor:false},
  sound:{base:92,wave:"square",attack:1.15,recipe:"scrape",signature,events:crawlerSoundEvents,burrow:burrowSound},
  animations:{idleDuration:3,locomotion:"walk",locomotionDuration:2.4,attackDuration:3.2,skillDuration:4,skillMotion:"burrow",stunnedDuration:2.2,deathDuration:2.4,vanishDuration:1},
  skill:{name:"Burrow",handler:"scrapBurrow",cooldown:5,minDistance:4,maxRange:9,requiresLineOfSight:true,color:0xd8883b,targetDistance:10,projectile:false,indicator:{type:"damage",radius:.42,anchor:"origin"}},
});
