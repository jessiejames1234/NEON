import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { defineEnemy } from "../define-enemy.js";
import { registerSharedEnemyGeometry } from "../model-utils.js";

// ============================================================================
// NEON OUTPOST — E-04 PATROL BOT (Ultra-Realistic Tactical Security Android)
// Full athletic military-grade armored humanoid proportions (~1.92m unscaled):
//  - Single unified kinematic skeleton (pelvisRig -> legs + upperTorsoRig ->
//    headRig + leftArm + rightArm -> tactical carbine) — ZERO detached parts!
//  - Layered matte military composite armor, ballistic Cordura/Kevlar weave,
//    forged steel hydraulics, MOLLE chest mag pouches, cooling power pack,
//    OPS-CORE-inspired enclosed ballistic sensor helmet with ComTac headset
//    & temple laser rangefinder, and heavy lugged military combat boots
//  - Authentic two-handed tactical security carbine (milled receiver, M-LOK
//    handguard, welded holographic optic, curved brass-window mag, angled
//    foregrip with exact 2-bone Left-Arm IK anchor, flash suppressor)
//  - Realistic material restraint: ZERO cartoon neon blobs or chest reactors!
// ============================================================================

let _patrolAssets = null;

function _seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function _makeCanvas(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  draw(ctx, w, h);
  return c;
}

function _makeTex(THREE, canvas, { rx = 1, ry = 1, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// High-res matte military composite armor texture (CNC seams, recessed Torx fasteners, micro-grit & subtle edge wear)
function _buildCompositeArmorTextures(THREE) {
  const size = 512;
  const rand = _seededRand(40499);

  const albedoCanvas = _makeCanvas(size, size, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0.0, "#687480");
    grad.addColorStop(0.45, "#55616c");
    grad.addColorStop(1.0, "#434e58");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle matte military ceramic powder-coat speckle
    for (let i = 0; i < 1600; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      const light = rand() > 0.5;
      ctx.fillStyle = light ? "rgba(220,232,242,0.055)" : "rgba(15,20,26,0.075)";
      ctx.fillRect(x, y, 2 + rand() * 3, 2 + rand() * 3);
    }

    // Fine directional brushed composite machining micro-lines
    for (let i = 0; i < 420; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 18 + rand() * 68;
      ctx.fillStyle = rand() > 0.48 ? "rgba(228,238,246,0.045)" : "rgba(14,19,25,0.065)";
      ctx.fillRect(x, y, len, 1.2);
    }

    // Precision armored panel seam lines with crisp highlight bevels
    const hLines = [112, 268, 396];
    const vLines = [164, 348];
    ctx.lineCap = "square";
    for (const py of hLines) {
      ctx.strokeStyle = "rgba(14,19,25,0.82)";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();

      ctx.strokeStyle = "rgba(205,218,228,0.26)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, py + 2.5);
      ctx.lineTo(w, py + 2.5);
      ctx.stroke();

      // Countersunk machined Torx armor bolts along each panel seam
      for (let bx = 28; bx < w; bx += 64) {
        ctx.fillStyle = "rgba(12,17,22,0.85)";
        ctx.beginPath();
        ctx.arc(bx, py - 14, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#9aa7b3";
        ctx.beginPath();
        ctx.arc(bx - 0.6, py - 14.6, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#2a333c";
        ctx.fillRect(bx - 1.5, py - 15.6, 2.2, 2.2);
      }
    }
    for (const px of vLines) {
      ctx.strokeStyle = "rgba(14,19,25,0.68)";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
      ctx.strokeStyle = "rgba(200,214,224,0.22)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(px + 2, 0);
      ctx.lineTo(px + 2, h);
      ctx.stroke();
    }

    // Subtle realistic field-wear edge scratches & muted carbon grime near seams
    for (let i = 0; i < 65; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      ctx.strokeStyle = rand() > 0.35 ? "rgba(210,220,228,0.24)" : "rgba(24,29,34,0.28)";
      ctx.lineWidth = 1.0 + rand() * 0.9;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 32, y + (rand() - 0.5) * 14);
      ctx.stroke();
    }

    // Restrained military stencil markings (low-contrast tactical grey, zero neon!)
    ctx.fillStyle = "rgba(212,222,230,0.48)";
    ctx.font = "900 18px monospace";
    ctx.fillText("SEC-04 // PATROL", 22, 46);
    ctx.fillStyle = "rgba(186,198,208,0.34)";
    ctx.font = "700 12px monospace";
    ctx.fillText("MIL-SPEC COMPOSITE  LOT-418", 22, 66);
  });

  const bumpCanvas = _makeCanvas(size, size, (ctx, w, h) => {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, w, h);
    for (const py of [112, 268, 396]) {
      ctx.strokeStyle = "#1c1c1c";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();
      for (let bx = 28; bx < w; bx += 64) {
        ctx.fillStyle = "#262626";
        ctx.beginPath();
        ctx.arc(bx, py - 14, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#d8d8d8";
        ctx.beginPath();
        ctx.arc(bx, py - 14, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const px of [164, 348]) {
      ctx.strokeStyle = "#242424";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
    }
    for (let i = 0; i < 650; i += 1) {
      const v = i % 2 === 0 ? 148 : 110;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect((i * 83) % w, (i * 59) % h, 3, 2);
    }
  });

  return {
    albedo: _makeTex(THREE, albedoCanvas, { rx: 1, ry: 1, srgb: true }),
    bump: _makeTex(THREE, bumpCanvas, { rx: 1, ry: 1, srgb: false }),
  };
}

// Secondary weathered titanium-ash ceramic ballistic strike-plate texture
function _buildCeramicPlateTextures(THREE) {
  const size = 256;
  const rand = _seededRand(77211);
  const albedo = _makeTex(THREE, _makeCanvas(size, size, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0.0, "#9ca7b0");
    grad.addColorStop(0.55, "#87929c");
    grad.addColorStop(1.0, "#707b85");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 420; i += 1) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(20,26,32,0.07)";
      ctx.fillRect(rand() * w, rand() * h, 10 + rand() * 24, 1.2);
    }
    // Clean ballistic plate bevel frame & corner rivets
    ctx.strokeStyle = "rgba(26,34,42,0.52)";
    ctx.lineWidth = 3;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.strokeStyle = "rgba(230,238,244,0.28)";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(15, 15, w - 30, h - 30);

    for (const [rx, ry] of [[24, 24], [w - 24, 24], [24, h - 24], [w - 24, h - 24]]) {
      ctx.fillStyle = "#313a43";
      ctx.beginPath();
      ctx.arc(rx, ry, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#b8c3cc";
      ctx.beginPath();
      ctx.arc(rx - 0.6, ry - 0.6, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }), { rx: 1, ry: 1, srgb: true });

  const bump = _makeTex(THREE, _makeCanvas(size, size, (ctx, w, h) => {
    ctx.fillStyle = "#888888";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#2b2b2b";
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, w - 24, h - 24);
  }), { rx: 1, ry: 1, srgb: false });

  return { albedo, bump };
}

// Matte Cordura / Ballistic Kevlar weave + corrugated flex-joint texture
function _buildBallisticWeaveTextures(THREE) {
  const size = 128;
  const albedo = _makeTex(THREE, _makeCanvas(size, size, (ctx, w, h) => {
    ctx.fillStyle = "#2c3239";
    ctx.fillRect(0, 0, w, h);
    const step = 8;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const diag = ((x / step) + (y / step)) % 2 === 0;
        ctx.fillStyle = diag ? "#384049" : "#22282e";
        ctx.fillRect(x, y, step - 1, step - 1);
      }
    }
    // Subtle padded horizontal flex-rib shading
    for (let y = 0; y < h; y += 16) {
      ctx.fillStyle = "rgba(8,11,15,0.34)";
      ctx.fillRect(0, y, w, 3);
      ctx.fillStyle = "rgba(180,196,210,0.08)";
      ctx.fillRect(0, y + 3, w, 2);
    }
  }), { rx: 3, ry: 3, srgb: true });

  const bump = _makeTex(THREE, _makeCanvas(size, size, (ctx, w, h) => {
    ctx.fillStyle = "#707070";
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      const g = ctx.createLinearGradient(0, y, 0, y + 16);
      g.addColorStop(0.0, "#242424");
      g.addColorStop(0.42, "#dcdcdc");
      g.addColorStop(1.0, "#242424");
      ctx.fillStyle = g;
      ctx.fillRect(0, y, w, 16);
    }
  }), { rx: 3, ry: 3, srgb: false });

  return { albedo, bump };
}

// Matte ruggedized chest diagnostic plaque (realistic non-glowing military stencil & status readout)
function _buildChestPlaqueTexture(THREE) {
  return _makeTex(THREE, _makeCanvas(256, 128, (ctx, w, h) => {
    ctx.fillStyle = "#1c2228";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#5c6874";
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    // Muted coyote-amber military ID band
    ctx.fillStyle = "#b8742a";
    ctx.fillRect(10, 10, w - 20, 24);
    ctx.fillStyle = "#101418";
    ctx.font = "900 16px monospace";
    ctx.fillText("UNIT 04 // TACTICAL PATROL", 16, 27);
    // Recessed matte olive-slate diagnostic display (subtle realistic readability, zero neon glare!)
    ctx.fillStyle = "#10191d";
    ctx.fillRect(12, 42, 158, 72);
    ctx.strokeStyle = "#3c4b54";
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 42, 158, 72);
    ctx.fillStyle = "#9ab5b0";
    ctx.font = "700 14px monospace";
    ctx.fillText("SYS: NOMINAL", 20, 64);
    ctx.fillText("PWR: 96%  OPT", 20, 84);
    ctx.fillStyle = "#7a9592";
    ctx.font = "700 12px monospace";
    ctx.fillText("CH-04  SEC-GRID", 20, 104);
    // Mechanical physical switch icons & barcode block
    ctx.fillStyle = "#7d8892";
    for (let i = 0; i < 6; i += 1) {
      ctx.fillRect(182 + i * 10, 48, i % 2 === 0 ? 5 : 3, 28);
    }
    ctx.fillStyle = "#94a2ae";
    ctx.font = "700 11px monospace";
    ctx.fillText("SN-0419B", 182, 94);
    ctx.fillStyle = "#b8742a";
    ctx.fillRect(182, 102, 58, 10);
  }), { rx: 1, ry: 1, srgb: true });
}

// Realistic dark smoked polymer magazine witness window showing brass cartridges
function _buildMagWindowTexture(THREE) {
  return _makeTex(THREE, _makeCanvas(64, 128, (ctx, w, h) => {
    ctx.fillStyle = "#171b20";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#3b434d";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    for (let i = 0; i < 6; i += 1) {
      const y = 12 + i * 16;
      const g = ctx.createLinearGradient(8, y, w - 8, y + 10);
      g.addColorStop(0.0, "#8f6c27");
      g.addColorStop(0.5, "#d8b862");
      g.addColorStop(1.0, "#684b18");
      ctx.fillStyle = g;
      ctx.fillRect(10, y, w - 20, 10);
      ctx.fillStyle = "#ad5e32";
      ctx.fillRect(w - 18, y + 1, 8, 8);
    }
    ctx.fillStyle = "#b86826";
    ctx.fillRect(10, h - 18, w - 20, 8);
  }), { rx: 1, ry: 1, srgb: true });
}

function _extrudeBevel(THREE, pts, depth, bevel = 0.012) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const safeBevel = Math.min(bevel, depth * 0.36);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, depth - safeBevel * 2),
    bevelEnabled: safeBevel > 0,
    bevelThickness: safeBevel,
    bevelSize: safeBevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -(depth - safeBevel * 2) * 0.5);
  geo.computeVertexNormals();
  return registerSharedEnemyGeometry(geo);
}

function _makeShared(geo) {
  return registerSharedEnemyGeometry(geo);
}

function _getPatrolAssets(THREE) {
  if (_patrolAssets) return _patrolAssets;

  const armorTex = _buildCompositeArmorTextures(THREE);
  const ceramicTex = _buildCeramicPlateTextures(THREE);
  const kevlarTex = _buildBallisticWeaveTextures(THREE);
  const chestPlaqueTex = _buildChestPlaqueTexture(THREE);
  const magWindowTex = _buildMagWindowTexture(THREE);

  // Full muscular armored pelvis lathe (broad hip stability, zero thigh gap!)
  const pelvisLathe = new THREE.LatheGeometry([
    new THREE.Vector2(0.175, -0.105),
    new THREE.Vector2(0.232, -0.030),
    new THREE.Vector2(0.244, 0.048),
    new THREE.Vector2(0.234, 0.125),
    new THREE.Vector2(0.218, 0.165),
  ], 14);
  pelvisLathe.scale(1.06, 1.0, 0.84);
  _makeShared(pelvisLathe);

  // Broad athletic armored chest torso lathe (overlaps deeply into waist bellows -> ONE body!)
  const torsoLathe = new THREE.LatheGeometry([
    new THREE.Vector2(0.214, -0.035),
    new THREE.Vector2(0.228, 0.075),
    new THREE.Vector2(0.258, 0.225),
    new THREE.Vector2(0.276, 0.365),
    new THREE.Vector2(0.242, 0.465),
    new THREE.Vector2(0.156, 0.515),
  ], 16);
  torsoLathe.scale(1.06, 1.0, 0.82);
  _makeShared(torsoLathe);

  // Beveled SAPI ballistic front chest armor plate
  const chestPlateGeo = _extrudeBevel(THREE, [
    [-0.195, 0.155], [-0.115, 0.205], [0.115, 0.205], [0.195, 0.155],
    [0.210, 0.005], [0.168, -0.135], [-0.168, -0.135], [-0.210, 0.005],
  ], 0.088, 0.024);

  // Beveled pelvic groin armor guard
  const groinPlateGeo = _extrudeBevel(THREE, [
    [-0.106, 0.056], [0.106, 0.056], [0.082, -0.052], [0.0, -0.090], [-0.082, -0.052],
  ], 0.048, 0.015);

  // Beveled rear armored cooling & power pack housing
  const backpackGeo = _extrudeBevel(THREE, [
    [-0.168, 0.205], [-0.110, 0.248], [0.110, 0.248], [0.168, 0.205],
    [0.184, -0.155], [0.120, -0.215], [-0.120, -0.215], [-0.184, -0.155],
  ], 0.155, 0.028);

  // Sculpted thick armored athletic thigh lathe (NO skinny legs!)
  const thighLathe = new THREE.LatheGeometry([
    new THREE.Vector2(0.096, -0.405),
    new THREE.Vector2(0.110, -0.300),
    new THREE.Vector2(0.126, -0.165),
    new THREE.Vector2(0.130, -0.050),
    new THREE.Vector2(0.114, 0.025),
  ], 16);
  thighLathe.scale(0.96, 1.0, 1.08);
  _makeShared(thighLathe);

  // Beveled outer thigh ballistic quad armor plate
  const quadPlateGeo = _extrudeBevel(THREE, [
    [-0.072, 0.125], [0.072, 0.125], [0.084, 0.015], [0.058, -0.125], [-0.058, -0.125], [-0.084, 0.015],
  ], 0.036, 0.012);

  // Sculpted contoured multi-plate ballistic kneecap shell
  const kneePadGeo = _extrudeBevel(THREE, [
    [-0.068, 0.062], [0.068, 0.062], [0.078, 0.0], [0.058, -0.064], [-0.058, -0.064], [-0.078, 0.0],
  ], 0.042, 0.014);

  // Sculpted thick athletic armored shin/calf lathe
  const shinLathe = new THREE.LatheGeometry([
    new THREE.Vector2(0.084, -0.370),
    new THREE.Vector2(0.094, -0.255),
    new THREE.Vector2(0.110, -0.130),
    new THREE.Vector2(0.102, -0.032),
  ], 16);
  shinLathe.scale(0.96, 1.0, 1.08);
  _makeShared(shinLathe);

  // Beveled front tibia shin greave plate
  const shinPlateGeo = _extrudeBevel(THREE, [
    [-0.062, 0.125], [0.062, 0.125], [0.054, -0.118], [0.0, -0.135], [-0.054, -0.118],
  ], 0.038, 0.012);

  // Sculpted athletic armored upper arm & forearm lathes (full soldier proportions!)
  const upperArmLathe = new THREE.LatheGeometry([
    new THREE.Vector2(0.076, -0.300),
    new THREE.Vector2(0.086, -0.195),
    new THREE.Vector2(0.096, -0.085),
    new THREE.Vector2(0.092, 0.015),
  ], 14);
  upperArmLathe.scale(0.98, 1.0, 1.06);
  _makeShared(upperArmLathe);

  const forearmLathe = new THREE.LatheGeometry([
    new THREE.Vector2(0.060, -0.278),
    new THREE.Vector2(0.072, -0.185),
    new THREE.Vector2(0.084, -0.080),
    new THREE.Vector2(0.078, 0.010),
  ], 14);
  forearmLathe.scale(0.96, 1.0, 1.08);
  _makeShared(forearmLathe);

  // Sleek low-profile military shoulder armor cap (compact athletic fit — ZERO bulky ball!)
  const pauldronGeo = new THREE.SphereGeometry(0.098, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.50);
  pauldronGeo.scale(0.94, 0.88, 1.06);
  _makeShared(pauldronGeo);

  // Tactical OPS-CORE-inspired sculpted combat android helmet shell (sleek armored military silhouette!)
  const helmetDomeGeo = new THREE.SphereGeometry(0.148, 18, 12);
  helmetDomeGeo.scale(0.94, 0.94, 1.12);
  _makeShared(helmetDomeGeo);

  // Overhanging angular ballistic brow visor hood centered strictly on +Z front!
  const helmetBrowGeo = new THREE.SphereGeometry(
    0.158, 16, 8,
    Math.PI * 0.06, Math.PI * 0.88,
    Math.PI * 0.08, Math.PI * 0.34
  );
  helmetBrowGeo.scale(0.96, 0.96, 1.14);
  _makeShared(helmetBrowGeo);

  // Recessed dark ballistic visor faceplate hugging front +Z cleanly!
  const faceplateGeo = new THREE.SphereGeometry(
    0.151, 18, 10,
    Math.PI * 0.14, Math.PI * 0.72,
    Math.PI * 0.30, Math.PI * 0.32
  );
  faceplateGeo.scale(0.95, 0.92, 1.10);
  _makeShared(faceplateGeo);

  // Sculpted armored mandible / chin guard wrapping seamlessly into throat gorget
  const mandibleGeo = _extrudeBevel(THREE, [
    [-0.112, 0.048], [0.112, 0.048], [0.088, -0.058], [0.0, -0.072], [-0.088, -0.058],
  ], 0.082, 0.018);

  // Tight spine hydraulic cooling cable (runs flush along rear backpack -> lower back, ZERO floating loops!)
  const spineCableGeo = _makeShared(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.22, -0.22),
    new THREE.Vector3(0.055, 0.13, -0.245),
    new THREE.Vector3(0.068, 0.04, -0.215),
    new THREE.Vector3(0.055, -0.03, -0.175),
  ]), 12, 0.014, 7, false));

  // Top steel crew-extraction grab handle bar on rear pack
  const packHandleGeo = _makeShared(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.105, 0.235, -0.03),
    new THREE.Vector3(-0.105, 0.292, -0.03),
    new THREE.Vector3(0.105, 0.292, -0.03),
    new THREE.Vector3(0.105, 0.235, -0.03),
  ]), 12, 0.012, 7, false));

  // Helmet rear battery-to-collar braided data cord
  const neckCordGeo = _makeShared(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.04, -0.03, -0.175),
    new THREE.Vector3(0.055, -0.095, -0.172),
    new THREE.Vector3(0.04, -0.155, -0.138),
  ]), 8, 0.0085, 6, false));

  // ULTRA-REALISTIC TACTICAL CARBINE MILLED RECEIVER & CURVED 30-ROUND MAGAZINE!
  const carbineReceiverGeo = _extrudeBevel(THREE, [
    [-0.145, -0.032], [0.165, -0.032], [0.185, -0.005],
    [0.185, 0.068], [0.155, 0.078], [-0.125, 0.078], [-0.155, 0.048], [-0.155, -0.008],
  ], 0.056, 0.008);
  carbineReceiverGeo.rotateY(-Math.PI / 2); // +X -> +Z cleanly!

  const carbineStockGeo = _extrudeBevel(THREE, [
    [-0.215, -0.048], [-0.115, -0.010], [-0.115, 0.060], [-0.215, 0.066], [-0.228, 0.044], [-0.228, -0.036],
  ], 0.044, 0.008);
  carbineStockGeo.rotateY(-Math.PI / 2);

  const carbineMagGeo = _extrudeBevel(THREE, [
    [0.052, -0.025], [0.122, -0.025], [0.148, -0.172], [0.082, -0.184],
  ], 0.034, 0.005);
  carbineMagGeo.rotateY(-Math.PI / 2);

  const carbineGripGeo = _extrudeBevel(THREE, [
    [-0.085, -0.022], [-0.032, -0.022], [-0.062, -0.135], [-0.114, -0.125],
  ], 0.036, 0.006);
  carbineGripGeo.rotateY(-Math.PI / 2);

  // Reusable smooth primitives (optimized segments for ~24K tri budget at 60 FPS!)
  const cylGeo = _makeShared(new THREE.CylinderGeometry(0.5, 0.5, 1, 10));
  const sphereGeo = _makeShared(new THREE.SphereGeometry(0.5, 10, 8));
  const torusGeo = _makeShared(new THREE.TorusGeometry(0.5, 0.14, 5, 10));
  const coneGeo = _makeShared(new THREE.ConeGeometry(0.5, 1, 8));
  const capGeo = _makeShared(new THREE.CapsuleGeometry(0.5, 1.0, 2, 6));
  const rBoxGeo = _makeShared(new RoundedBoxGeometry(1, 1, 1, 1, 0.16));
  const toeCapGeo = new THREE.SphereGeometry(0.080, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
  toeCapGeo.scale(1.0, 0.72, 1.28);
  _makeShared(toeCapGeo);

  _patrolAssets = {
    armorTex,
    ceramicTex,
    kevlarTex,
    chestPlaqueTex,
    magWindowTex,
    pelvisLathe,
    torsoLathe,
    chestPlateGeo,
    groinPlateGeo,
    backpackGeo,
    thighLathe,
    quadPlateGeo,
    kneePadGeo,
    shinLathe,
    shinPlateGeo,
    upperArmLathe,
    forearmLathe,
    pauldronGeo,
    helmetDomeGeo,
    helmetBrowGeo,
    faceplateGeo,
    mandibleGeo,
    spineCableGeo,
    packHandleGeo,
    neckCordGeo,
    carbineReceiverGeo,
    carbineStockGeo,
    carbineMagGeo,
    carbineGripGeo,
    cylGeo,
    sphereGeo,
    torusGeo,
    coneGeo,
    capGeo,
    rBoxGeo,
    toeCapGeo,
  };
  return _patrolAssets;
}

function buildModel(ctx) {
  const { group, parts, bodyMaterial, darkMaterial, accentMaterial, THREE, elite } = ctx;
  const A = _getPatrolAssets(THREE);

  // =========================================================================
  // REALISTIC MILITARY-GRADE PBR MATERIAL PALETTE (ZERO CARTOON GLOWS!)
  // =========================================================================
  // 1) Primary Matte Urban-Slate Military Composite Armor
  bodyMaterial.color.setHex(elite ? 0xd2c4a0 : 0xc6cfd6);
  bodyMaterial.map = A.armorTex.albedo;
  bodyMaterial.bumpMap = A.armorTex.bump;
  bodyMaterial.bumpScale = 0.016;
  bodyMaterial.emissive.setHex(0x0b0f13);
  bodyMaterial.emissiveIntensity = 0.12;
  bodyMaterial.metalness = 0.34;
  bodyMaterial.roughness = 0.54;

  // 2) Secondary Weathered Titanium-Ash Ceramic Strike Plates
  accentMaterial.color.setHex(elite ? 0xe8ddc2 : 0xdbe2e8);
  accentMaterial.map = A.ceramicTex.albedo;
  accentMaterial.bumpMap = A.ceramicTex.bump;
  accentMaterial.bumpScale = 0.012;
  accentMaterial.emissive.setHex(0x0e1318);
  accentMaterial.emissiveIntensity = 0.10;
  accentMaterial.metalness = 0.28;
  accentMaterial.roughness = 0.46;

  // 3) Matte Dark Gunmetal Polymer / Rifle Receiver / Boot & Pouch Trim
  darkMaterial.color.setHex(0x2d333b);
  darkMaterial.bumpMap = A.armorTex.bump;
  darkMaterial.bumpScale = 0.010;
  darkMaterial.emissive.setHex(0x070a0d);
  darkMaterial.emissiveIntensity = 0.10;
  darkMaterial.metalness = 0.36;
  darkMaterial.roughness = 0.62;

  // 4) Ballistic Cordura / Kevlar Weave (under-suit, waist/elbow/knee bellows, pouches)
  const kevlarMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: A.kevlarTex.albedo,
    bumpMap: A.kevlarTex.bump,
    bumpScale: 0.018,
    emissive: 0x06090c,
    emissiveIntensity: 0.10,
    metalness: 0.12,
    roughness: 0.80,
  });

  // 5) Forged Brushed Steel & Titanium Hydraulics (rails, barrels, pistons, bolts, buckles)
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xb6c0c9,
    bumpMap: A.armorTex.bump,
    bumpScale: 0.008,
    emissive: 0x0d1216,
    emissiveIntensity: 0.12,
    metalness: 0.56,
    roughness: 0.30,
  });

  // 6) Restrained Matte Dark-Coyote / Gunmetal-Bronze Tactical Accent (muted realistic clasps ONLY!)
  const coyoteMat = new THREE.MeshStandardMaterial({
    color: elite ? 0xc29848 : 0x7c6240,
    emissive: 0x0e0a05,
    emissiveIntensity: 0.06,
    metalness: 0.24,
    roughness: 0.64,
  });

  // 7) Smoked Anti-Reflective Ballistic Optical Faceplate Glass
  const opticGlassMat = new THREE.MeshStandardMaterial({
    color: 0x121820,
    emissive: 0x060b10,
    emissiveIntensity: 0.14,
    metalness: 0.66,
    roughness: 0.12,
  });

  // 8) Matte Chest Diagnostic Plaque & Magazine Witness Window
  const plaqueMat = new THREE.MeshStandardMaterial({
    map: A.chestPlaqueTex,
    emissive: 0x091012,
    emissiveIntensity: 0.18,
    metalness: 0.20,
    roughness: 0.48,
  });
  const magWindowMat = new THREE.MeshStandardMaterial({
    map: A.magWindowTex,
    metalness: 0.32,
    roughness: 0.38,
  });

  // ONLY tiny razor-sharp realistic functional micro-optics + realistic warm ballistic muzzle flash!
  const opticDotMat = new THREE.MeshBasicMaterial({ color: elite ? 0xffc84d : 0xd9383a });
  const rangeLaserMat = new THREE.MeshBasicMaterial({ color: elite ? 0xffd260 : 0x52d4c8 });
  const flashCoreMat = new THREE.MeshBasicMaterial({
    color: 0xfff0c2,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const flashOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff8c28,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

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
  const addBellows = (parent, mat, pos, radius, count, spacing, scaleXZ = [1, 1], rot = [0, 0, 0], name = "body") => {
    const half = (count - 1) * 0.5;
    for (let i = 0; i < count; i += 1) {
      const t = i - half;
      const bulge = 1 - Math.abs(t / (count * 0.78)) * 0.10;
      const r = radius * bulge * 2.0;
      addTo(
        parent,
        A.torusGeo,
        mat,
        [r * scaleXZ[0], r * scaleXZ[1], spacing * 4.4],
        [pos[0], pos[1] + t * spacing, pos[2]],
        [Math.PI / 2 + rot[0], rot[1], rot[2]],
        name
      );
    }
  };

  // =========================================================================
  // 1) UNIFIED PELVIS CHASSIS, CORRUGATED BALLISTIC WAIST & DUTY BELT RIG
  //    EVERY limb (legs + upper torso) is a child of pelvisRig -> ONE BODY!
  // =========================================================================
  const pelvisRig = makeRig(group, "e04-pelvis-rig", [0, 0.875, 0]);
  parts.body = pelvisRig;

  // Full sculpted armored pelvic core + overlapping front groin & rear kidney guards
  addTo(pelvisRig, A.pelvisLathe, bodyMaterial, [1, 1, 1], [0, 0, 0]);
  addTo(pelvisRig, A.groinPlateGeo, accentMaterial, [1, 1, 1], [0, -0.025, 0.168], [-0.22, 0, 0]);
  addTo(pelvisRig, A.rBoxGeo, darkMaterial, [0.16, 0.12, 0.055], [0, -0.015, -0.185], [0.12, 0, 0]);

  // Continuous ribbed Kevlar ballistic waist jacket bridging pelvis straight INSIDE lower torso!
  addTo(pelvisRig, A.cylGeo, kevlarMat, [0.435, 0.21, 0.355], [0, 0.145, 0]);
  addBellows(pelvisRig, kevlarMat, [0, 0.140, 0], 0.224, 4, 0.026, [1.05, 0.84]);
  // Interlocking curved front abdominal ballistic plate segments
  addTo(pelvisRig, A.rBoxGeo, bodyMaterial, [0.23, 0.068, 0.065], [0, 0.115, 0.176], [-0.08, 0, 0]);
  addTo(pelvisRig, A.rBoxGeo, accentMaterial, [0.25, 0.066, 0.062], [0, 0.182, 0.182], [-0.05, 0, 0]);

  // Heavy military MOLLE duty belt + machined steel cobra buckle + side pouches + hip armor tassets!
  addTo(pelvisRig, A.cylGeo, darkMaterial, [0.495, 0.064, 0.405], [0, 0.055, 0]);
  addTo(pelvisRig, A.rBoxGeo, steelMat, [0.095, 0.062, 0.036], [0, 0.055, 0.205]);
  addTo(pelvisRig, A.rBoxGeo, coyoteMat, [0.044, 0.028, 0.042], [0, 0.055, 0.208]);
  for (const side of [-1, 1]) {
    // Articulated armored hip-joint tasset flap hugging upper outer hip socket seamlessly
    addTo(pelvisRig, A.rBoxGeo, accentMaterial, [0.058, 0.155, 0.185], [side * 0.252, -0.025, 0.01], [0, 0, side * 0.12]);
    // Side utility / smoke-grenade MOLLE pouch with coyote clasp
    addTo(pelvisRig, A.rBoxGeo, kevlarMat, [0.068, 0.115, 0.105], [side * 0.260, 0.062, -0.045], [0, -side * 0.16, 0]);
    addTo(pelvisRig, A.rBoxGeo, coyoteMat, [0.072, 0.018, 0.108], [side * 0.262, 0.095, -0.045], [0, -side * 0.16, 0]);
    addTo(pelvisRig, A.torusGeo, steelMat, [0.048, 0.048, 0.048], [side * 0.252, 0.055, 0.065], [0, Math.PI / 2, 0]);
  }
  // Rear waist ruggedized IFAK / field tool pack + twin cylindrical utility canisters
  addTo(pelvisRig, A.rBoxGeo, kevlarMat, [0.20, 0.122, 0.092], [0.04, 0.055, -0.220], [0.06, 0, 0]);
  addTo(pelvisRig, A.rBoxGeo, darkMaterial, [0.17, 0.026, 0.098], [0.04, 0.088, -0.222], [0.06, 0, 0]);
  for (const cx of [-0.105, -0.162]) {
    addTo(pelvisRig, A.cylGeo, steelMat, [0.050, 0.105, 0.050], [cx, 0.062, -0.212]);
    addTo(pelvisRig, A.cylGeo, coyoteMat, [0.054, 0.018, 0.054], [cx, 0.095, -0.212]);
  }

  // =========================================================================
  // 2) HEAVY ATHLETIC ARMORED LEGS (CHILDREN OF pelvisRig — NEVER DETACH!)
  //    Ground contact verified exact: 0.875 - 0.015 - 0.405 - 0.375 - 0.080 = 0.000!
  // =========================================================================
  const knees = [];
  const feet = [];
  for (const side of [-1, 1]) {
    // side = -1 -> anatomical RIGHT (-X); side = +1 -> anatomical LEFT (+X)
    const legRig = makeRig(pelvisRig, side < 0 ? "e04-right-leg" : "e04-left-leg", [side * 0.148, -0.015, 0]);
    parts.legs.push(legRig);

    // Seamless hip pressure joint sphere + thick sculpted armored thigh!
    addTo(legRig, A.sphereGeo, kevlarMat, [0.236, 0.236, 0.236], [0, -0.010, 0]);
    addTo(legRig, A.thighLathe, bodyMaterial, [1, 1, 1], [0, 0, 0]);
    // Contoured front ballistic quad armor plate + steel retention bolt studs
    addTo(legRig, A.quadPlateGeo, accentMaterial, [1, 1, 1], [0, -0.175, 0.112], [0.05, 0, 0]);
    // Dual tactical nylon leg-rig straps wrapped smoothly around thigh
    addTo(legRig, A.torusGeo, darkMaterial, [0.252, 0.268, 0.095], [0, -0.135, 0], [Math.PI / 2, 0, 0]);
    addTo(legRig, A.torusGeo, darkMaterial, [0.232, 0.248, 0.090], [0, -0.265, 0], [Math.PI / 2, 0, 0]);
    // Rear hydraulic hamstring piston housing + chrome rod
    addTo(legRig, A.cylGeo, darkMaterial, [0.048, 0.18, 0.048], [0, -0.125, -0.122], [-0.04, 0, 0]);
    addTo(legRig, A.cylGeo, steelMat, [0.028, 0.22, 0.028], [0, -0.265, -0.116], [-0.04, 0, 0]);

    if (side < 0) {
      // RIGHT THIGH (-X): Drop-leg tactical sidearm holster with seated backup pistol!
      addTo(legRig, A.rBoxGeo, darkMaterial, [0.068, 0.175, 0.122], [-0.126, -0.205, 0.008], [-0.05, 0, 0.05]);
      addTo(legRig, A.rBoxGeo, kevlarMat, [0.038, 0.092, 0.056], [-0.142, -0.118, -0.022], [-0.34, 0, 0.06]);
      addTo(legRig, A.rBoxGeo, steelMat, [0.040, 0.044, 0.098], [-0.140, -0.148, 0.016], [-0.10, 0, 0.05]);
      addTo(legRig, A.rBoxGeo, coyoteMat, [0.026, 0.018, 0.126], [-0.130, -0.185, 0.008]);
    } else {
      // LEFT THIGH (+X): Drop-leg armored spare rifle-magazine & diagnostics carrier!
      addTo(legRig, A.rBoxGeo, kevlarMat, [0.072, 0.165, 0.136], [0.124, -0.205, 0.006], [0, 0, -0.05]);
      addTo(legRig, A.rBoxGeo, darkMaterial, [0.076, 0.028, 0.138], [0.126, -0.142, 0.006], [0, 0, -0.05]);
      addTo(legRig, A.rBoxGeo, steelMat, [0.024, 0.055, 0.042], [0.156, -0.215, 0.006]);
    }

    // ARTICULATED ARMORED KNEE JOINT (dark corrugated ballistic bellows + steel pins + multi-plate kneecap!)
    const kneeRig = makeRig(legRig, side < 0 ? "e04-right-knee" : "e04-left-knee", [0, -0.405, 0]);
    knees.push(kneeRig);

    addTo(kneeRig, A.sphereGeo, kevlarMat, [0.194, 0.194, 0.194], [0, 0, 0]);
    addBellows(kneeRig, kevlarMat, [0, 0, 0], 0.096, 3, 0.024);
    addTo(kneeRig, A.cylGeo, steelMat, [0.048, 0.210, 0.048], [0, 0, 0], [0, 0, Math.PI / 2]);
    // Overlapping matte dark-ceramic ballistic kneecap shell (ZERO orange ball!)
    addTo(kneeRig, A.kneePadGeo, darkMaterial, [1, 1, 1], [0, 0.004, 0.094], [-0.08, 0, 0]);
    addTo(kneeRig, A.rBoxGeo, accentMaterial, [0.086, 0.050, 0.024], [0, 0.008, 0.114], [-0.08, 0, 0]);

    // Thick sculpted athletic armored shin/calf greave + front tibia plate + twin hydraulic Achilles pistons!
    addTo(kneeRig, A.shinLathe, bodyMaterial, [1, 1, 1], [0, 0, -0.004]);
    addTo(kneeRig, A.shinPlateGeo, accentMaterial, [1, 1, 1], [0, -0.195, 0.094], [0.04, 0, 0]);
    addTo(kneeRig, A.rBoxGeo, darkMaterial, [0.068, 0.145, 0.036], [0, -0.195, 0.112], [0.04, 0, 0]);
    addTo(kneeRig, A.torusGeo, darkMaterial, [0.188, 0.198, 0.068], [0, -0.302, -0.004], [Math.PI / 2, 0, 0]);
    // Twin rear machined calf actuator pistons
    for (const px of [-0.036, 0.036]) {
      addTo(kneeRig, A.cylGeo, darkMaterial, [0.034, 0.16, 0.034], [px, -0.120, -0.106], [0.08, 0, 0]);
      addTo(kneeRig, A.cylGeo, steelMat, [0.022, 0.22, 0.022], [px, -0.245, -0.095], [0.08, 0, 0]);
    }

    // HEAVY-DUTY GROUNDED MILITARY TACTICAL COMBAT BOOT (sole bottom at local y = -0.080 -> world y = 0.000!)
    const footRig = makeRig(kneeRig, side < 0 ? "e04-right-foot" : "e04-left-foot", [0, -0.375, 0]);
    feet.push(footRig);

    addBellows(footRig, kevlarMat, [0, 0.016, -0.004], 0.078, 2, 0.018);
    addTo(footRig, A.rBoxGeo, bodyMaterial, [0.152, 0.070, 0.165], [0, -0.014, -0.005]);
    // Molded armored boot chassis + steel ankle buckle
    addTo(footRig, A.rBoxGeo, darkMaterial, [0.160, 0.076, 0.292], [0, -0.040, 0.056]);
    addTo(footRig, A.toeCapGeo, accentMaterial, [1, 1, 1], [0, -0.062, 0.132]);
    addTo(footRig, A.rBoxGeo, bodyMaterial, [0.128, 0.024, 0.072], [0, -0.008, 0.092], [0.34, 0, 0]);
    addTo(footRig, A.rBoxGeo, steelMat, [0.164, 0.046, 0.076], [0, -0.040, -0.058]); // heel stabilizer
    // Thick vulcanized rubber combat sole + 6 deep steel-reinforced tread lugs (bottom EXACTLY y = -0.080!)
    addTo(footRig, A.rBoxGeo, kevlarMat, [0.170, 0.028, 0.308], [0, -0.064, 0.056]);
    for (const tz of [-0.062, -0.014, 0.036, 0.084, 0.130, 0.174]) {
      addTo(footRig, A.rBoxGeo, darkMaterial, [0.174, 0.012, 0.024], [0, -0.074, tz]);
    }
  }

  // =========================================================================
  // 3) BROAD LAYERED TACTICAL TORSO, MOLLE PLATE CARRIER & COOLING BACKPACK
  //    Child of pelvisRig overlapping deeply into waist -> ONE UNIFIED BODY!
  // =========================================================================
  const upperTorsoRig = makeRig(pelvisRig, "e04-upper-torso", [0, 0.155, 0]);

  // Sculpted broad armored thoracic hull
  addTo(upperTorsoRig, A.torsoLathe, bodyMaterial, [1, 1, 1], [0, 0, 0]);
  // Contoured beveled ceramic SAPI ballistic front breastplate
  addTo(upperTorsoRig, A.chestPlateGeo, accentMaterial, [1, 1, 1], [0, 0.295, 0.154], [0.06, 0, 0]);
  // Sloped upper ballistic collarbone & shoulder yoke armor
  for (const side of [-1, 1]) {
    addTo(upperTorsoRig, A.rBoxGeo, accentMaterial, [0.105, 0.052, 0.290], [side * 0.165, 0.468, 0.004], [-0.06, 0, side * 0.20]);
    addTo(upperTorsoRig, A.rBoxGeo, darkMaterial, [0.044, 0.355, 0.028], [side * 0.155, 0.275, 0.194], [0.06, 0, 0]);
    addTo(upperTorsoRig, A.torusGeo, steelMat, [0.044, 0.044, 0.044], [side * 0.155, 0.415, 0.208]);
    // Wrap-around ballistic side rib / cummerbund plates
    addTo(upperTorsoRig, A.rBoxGeo, bodyMaterial, [0.076, 0.230, 0.240], [side * 0.244, 0.215, 0.008], [0, 0, side * 0.04]);
    addTo(upperTorsoRig, A.rBoxGeo, kevlarMat, [0.032, 0.175, 0.168], [side * 0.272, 0.215, 0.008], [0, 0, side * 0.04]);
  }

  // AUTHENTIC MILITARY CHEST ADMIN & DIAGNOSTIC UNIT (matte non-glowing ruggedized readout + switches!)
  const chestRig = makeRig(upperTorsoRig, "e04-chest-rig", [0, 0.315, 0.215], [0.10, 0, 0]);
  addTo(chestRig, A.rBoxGeo, darkMaterial, [0.228, 0.132, 0.058], [0, 0, 0]);
  addTo(chestRig, A.rBoxGeo, steelMat, [0.212, 0.114, 0.020], [0, 0.002, 0.024]);
  const plaquePlane = new THREE.Mesh(
    _makeShared(new THREE.PlaneGeometry(0.192, 0.098)),
    plaqueMat
  );
  plaquePlane.position.set(0, 0.002, 0.036);
  plaquePlane.name = "body";
  chestRig.add(plaquePlane);
  // Tactile armored toggle switches & recessed rotary selector underneath admin panel
  for (const sx of [-0.062, -0.022, 0.018]) {
    addTo(chestRig, A.cylGeo, steelMat, [0.010, 0.024, 0.010], [sx, -0.074, 0.014], [-0.35, 0, 0]);
  }
  addTo(chestRig, A.cylGeo, coyoteMat, [0.032, 0.022, 0.032], [0.078, -0.072, 0.016], [Math.PI / 2, 0, 0]);

  // 3 Stitched Cordura Rifle Magazine Pouches across lower chest with quick-pull shock cords!
  for (const mx of [-0.082, 0.0, 0.082]) {
    addTo(upperTorsoRig, A.rBoxGeo, kevlarMat, [0.072, 0.116, 0.058], [mx, 0.140, 0.212], [-0.04, 0, 0]);
    addTo(upperTorsoRig, A.rBoxGeo, darkMaterial, [0.074, 0.024, 0.062], [mx, 0.172, 0.214], [-0.04, 0, 0]);
    addTo(upperTorsoRig, A.rBoxGeo, coyoteMat, [0.024, 0.014, 0.066], [mx, 0.198, 0.215], [-0.04, 0, 0]);
  }
  // Tactical PTT radio mic clipped neatly to left upper chest harness strap (+X)
  addTo(upperTorsoRig, A.rBoxGeo, darkMaterial, [0.046, 0.064, 0.034], [0.156, 0.365, 0.212], [0.08, 0, 0]);
  addTo(upperTorsoRig, A.cylGeo, coyoteMat, [0.020, 0.014, 0.020], [0.156, 0.372, 0.230], [Math.PI / 2, 0, 0]);

  // HIGH-COLLAR ARMORED BALLISTIC GORGET + SEAMLESS KEVLAR NECK SHROUD (ZERO STICK NECK!)
  addTo(upperTorsoRig, A.cylGeo, accentMaterial, [0.335, 0.076, 0.315], [0, 0.502, 0.005]);
  addTo(upperTorsoRig, A.torusGeo, steelMat, [0.315, 0.295, 0.16], [0, 0.532, 0.005], [Math.PI / 2 + 0.06, 0, 0]);
  addTo(upperTorsoRig, A.cylGeo, kevlarMat, [0.220, 0.155, 0.215], [0, 0.575, 0.008]);
  addBellows(upperTorsoRig, kevlarMat, [0, 0.572, 0.008], 0.112, 3, 0.022);
  for (const side of [-1, 1]) {
    // Embedded steel hydraulic sternocleidomastoid struts hugging the neck cleanly
    addTo(upperTorsoRig, A.cylGeo, steelMat, [0.026, 0.140, 0.026], [side * 0.095, 0.562, 0.032], [-0.14, 0, -side * 0.14]);
    addTo(upperTorsoRig, A.rBoxGeo, bodyMaterial, [0.042, 0.056, 0.115], [side * 0.155, 0.525, -0.012], [0, 0, -side * 0.18]);
  }

  // SCULPTED ARMORED MILITARY POWER & THERMAL COOLING PACK (fused flush onto rear spine!)
  const backPack = makeRig(upperTorsoRig, "e04-backpack", [0, 0.295, -0.205]);
  addTo(backPack, A.backpackGeo, bodyMaterial, [1, 1, 1], [0, 0, -0.055]);
  addTo(backPack, A.rBoxGeo, darkMaterial, [0.235, 0.310, 0.046], [0, 0.010, -0.128]);
  // Horizontal machined aluminum heatsink radiator fins
  for (let i = 0; i < 6; i += 1) {
    addTo(backPack, A.rBoxGeo, steelMat, [0.195, 0.014, 0.028], [0, 0.115 - i * 0.032, -0.150]);
  }
  // Recessed circular intake cooling turbine grille in lower bay
  addTo(backPack, A.cylGeo, steelMat, [0.118, 0.024, 0.118], [0, -0.105, -0.148], [Math.PI / 2, 0, 0]);
  addTo(backPack, A.cylGeo, kevlarMat, [0.094, 0.030, 0.094], [0, -0.105, -0.150], [Math.PI / 2, 0, 0]);
  // Top forged-steel crew extraction grab-handle bar
  addTo(backPack, A.packHandleGeo, steelMat, [1, 1, 1], [0, 0, 0]);
  // Twin side armored cylindrical battery/coolant cells with clamp bands + tight flush spine cables!
  for (const side of [-1, 1]) {
    addTo(backPack, A.cylGeo, accentMaterial, [0.096, 0.300, 0.096], [side * 0.165, 0.00, -0.055]);
    addTo(backPack, A.cylGeo, darkMaterial, [0.104, 0.026, 0.104], [side * 0.165, 0.098, -0.055]);
    addTo(backPack, A.cylGeo, steelMat, [0.104, 0.024, 0.104], [side * 0.165, -0.092, -0.055]);
    addTo(upperTorsoRig, A.spineCableGeo, kevlarMat, [side, 1, 1], [side * 0.04, 0, 0]);
  }
  // Low-profile matte-black military comms whip antenna on left rear pack shoulder (+X, ZERO glowing ball!)
  addTo(backPack, A.cylGeo, darkMaterial, [0.028, 0.065, 0.028], [0.145, 0.245, -0.045]);
  addTo(backPack, A.cylGeo, darkMaterial, [0.011, 0.360, 0.011], [0.155, 0.435, -0.072], [-0.14, 0, -0.06]);

  // =========================================================================
  // 4) MODERN MILITARY BALLISTIC COMBAT HELMET (ALL MESHES TAGGED "head"!)
  //    Sleek ODST / Titanfall Spectre armored faceplate — ZERO cartoon eyes!
  // =========================================================================
  const headRig = makeRig(upperTorsoRig, "e04-head", [0, 0.645, 0.012]);
  parts.head = headRig;

  // Main ballistic composite helmet dome + overhanging sharp tactical brow hood
  addTo(headRig, A.helmetDomeGeo, accentMaterial, [1, 1, 1], [0, 0.012, -0.010], [0, 0, 0], "head");
  addTo(headRig, A.helmetBrowGeo, bodyMaterial, [1, 1, 1], [0, 0.022, -0.002], [0.10, 0, 0], "head");
  // Low-profile matte forehead NVG / tactical optical shroud plate (authentic OPS-CORE detail!)
  addTo(headRig, A.rBoxGeo, darkMaterial, [0.072, 0.044, 0.028], [0, 0.094, 0.162], [-0.36, 0, 0], "head");
  addTo(headRig, A.rBoxGeo, steelMat, [0.038, 0.022, 0.018], [0, 0.094, 0.172], [-0.36, 0, 0], "head");
  // Recessed matte ballistic spine ribs along top of helmet crown (sleek & military, ZERO fin!)
  for (const sx of [-0.040, 0.040]) {
    addTo(headRig, A.rBoxGeo, darkMaterial, [0.016, 0.016, 0.205], [sx, 0.152, -0.016], [0.06, 0, 0], "head");
  }

  // Sleek recessed smoky obsidian ballistic optical visor slit + chamfered armored brow & cheek frame!
  addTo(headRig, A.faceplateGeo, opticGlassMat, [1, 1, 1], [0, 0.004, 0.006], [0, 0, 0], "head");
  addTo(headRig, A.rBoxGeo, bodyMaterial, [0.228, 0.026, 0.056], [0, 0.052, 0.152], [0.18, 0, 0], "head"); // sculpted angry brow rim
  addTo(headRig, A.rBoxGeo, darkMaterial, [0.212, 0.018, 0.048], [0, -0.038, 0.150], [-0.14, 0, 0], "head"); // lower visor bezel

  // Subtle asymmetric recessed military sensor housing inside dark visor (NO googly binocular circles!)
  addTo(headRig, A.rBoxGeo, darkMaterial, [0.150, 0.026, 0.024], [0, 0.008, 0.156], [0, 0, 0], "head");
  // Tiny dark-bezel precision optical targeting sensor subtly offset right + sleek narrow scanning slit
  addTo(headRig, A.rBoxGeo, steelMat, [0.042, 0.010, 0.014], [0.038, 0.008, 0.165], [0, -0.14, 0], "head");
  addTo(headRig, A.cylGeo, darkMaterial, [0.030, 0.022, 0.030], [-0.038, 0.008, 0.164], [Math.PI / 2, 0.12, 0], "head");
  const scanLens = addTo(headRig, A.sphereGeo, opticDotMat, [0.017, 0.017, 0.010], [-0.038, 0.008, 0.175], [0, 0, 0], "head");
  parts.glows.push(scanLens);

  // Sculpted armored ballistic mandible / chin guard + vocalizer louvers + cheek filtration pods
  addTo(headRig, A.mandibleGeo, bodyMaterial, [0.96, 0.94, 0.96], [0, -0.068, 0.114], [0.16, 0, 0], "head");
  addTo(headRig, A.rBoxGeo, darkMaterial, [0.090, 0.044, 0.028], [0, -0.074, 0.150], [0.18, 0, 0], "head");
  for (let i = 0; i < 3; i += 1) {
    addTo(headRig, A.rBoxGeo, steelMat, [0.070, 0.006, 0.012], [0, -0.061 - i * 0.012, 0.164], [0.18, 0, 0], "head");
  }
  // Smooth lower skull base blending directly into Kevlar neck bellows -> ZERO floating head!
  addTo(headRig, A.cylGeo, darkMaterial, [0.228, 0.076, 0.232], [0, -0.104, -0.008], [0, 0, 0], "head");

  // Side ARC Helmet Rails + Armored ComTac Acoustic Ear Pods + Right-Temple Laser Rangefinder!
  for (const side of [-1, 1]) {
    addTo(headRig, A.rBoxGeo, darkMaterial, [0.020, 0.042, 0.138], [side * 0.146, 0.024, -0.006], [0, 0, 0], "head");
    addTo(headRig, A.cylGeo, kevlarMat, [0.090, 0.044, 0.104], [side * 0.150, -0.018, -0.014], [0, 0, Math.PI / 2], "head");
    addTo(headRig, A.cylGeo, bodyMaterial, [0.072, 0.036, 0.084], [side * 0.160, -0.018, -0.014], [0, 0, Math.PI / 2], "head");
    addTo(headRig, A.cylGeo, steelMat, [0.016, 0.054, 0.016], [side * 0.158, 0.018, -0.014], [0, 0, 0], "head");
    addTo(headRig, A.rBoxGeo, accentMaterial, [0.044, 0.070, 0.100], [side * 0.118, -0.064, 0.060], [0.10, side * 0.34, 0], "head");
  }
  // Right-temple (-X) compact Laser Rangefinder / Target Designator Pod (Scanning Lock emitter!)
  addTo(headRig, A.rBoxGeo, darkMaterial, [0.036, 0.036, 0.106], [-0.164, 0.032, 0.048], [0, 0, 0], "head");
  addTo(headRig, A.cylGeo, steelMat, [0.024, 0.022, 0.024], [-0.166, 0.032, 0.102], [Math.PI / 2, 0, 0], "head");
  const rangefinderLens = addTo(headRig, A.sphereGeo, rangeLaserMat, [0.015, 0.015, 0.010], [-0.166, 0.032, 0.112], [0, 0, 0], "head");
  parts.glows.push(rangefinderLens);

  // Left-temple (+X) tiny matte helmet IR strobe module + single 8mm pinpoint status indicator
  addTo(headRig, A.rBoxGeo, darkMaterial, [0.022, 0.030, 0.054], [0.160, 0.042, -0.024], [0, 0, 0], "head");
  const statusLed = addTo(headRig, A.sphereGeo, rangeLaserMat, [0.010, 0.010, 0.010], [0.171, 0.044, -0.024], [0, 0, 0], "head");
  parts.glows.push(statusLed);

  // Rear helmet counterweight battery pack + braided cord tucking straight into neck collar!
  addTo(headRig, A.rBoxGeo, darkMaterial, [0.118, 0.068, 0.044], [0, -0.008, -0.170], [0, 0, 0], "head");
  addTo(headRig, A.rBoxGeo, coyoteMat, [0.050, 0.014, 0.012], [0, 0.008, -0.194], [0, 0, 0], "head");
  addTo(headRig, A.neckCordGeo, kevlarMat, [1, 1, 1], [0, 0, 0], [0, 0, 0], "head");

  // =========================================================================
  // 5) ATHLETIC ARMORED ARMS & 5-FINGER MECHANICAL HANDS (EXACT 2-BONE IK!)
  //    side = -1 -> RIGHT ARM (-X, Trigger Hand); side = +1 -> LEFT ARM (+X, Foregrip IK!)
  // =========================================================================
  const UPPER_ARM_LEN = 0.305;
  const FORE_ARM_LEN = 0.285;
  const elbows = [];
  const hands = [];

  for (const side of [-1, 1]) {
    const isRight = side < 0;
    const shoulderRig = makeRig(upperTorsoRig, isRight ? "e04-right-arm" : "e04-left-arm", [side * 0.278, 0.412, isRight ? 0.008 : 0.022]);
    shoulderRig.rotation.order = "YXZ";
    parts.arms.push(shoulderRig);

    // Seamless nested ballistic shoulder socket + Kevlar bellows + sleek athletic ballistic shoulder armor!
    addTo(shoulderRig, A.sphereGeo, kevlarMat, [0.184, 0.184, 0.184], [-side * 0.014, 0.002, 0]);
    addTo(shoulderRig, A.torusGeo, steelMat, [0.178, 0.178, 0.10], [-side * 0.022, 0.004, 0], [0, Math.PI / 2, 0]);
    addBellows(shoulderRig, kevlarMat, [side * 0.004, -0.042, 0], 0.084, 3, 0.019);
    // Compact contoured upper ceramic shoulder cap (hugs joint cleanly without spinning into a giant sphere!)
    addTo(shoulderRig, A.pauldronGeo, accentMaterial, [1, 1, 1], [side * 0.006, 0.012, 0], [0, 0, -side * 0.36]);
    // Lower overlapping deltoid ballistic plate + subtle coyote unit stripe
    addTo(shoulderRig, A.rBoxGeo, bodyMaterial, [0.052, 0.130, 0.138], [side * 0.068, -0.095, 0], [0, 0, -side * 0.08]);
    addTo(shoulderRig, A.rBoxGeo, coyoteMat, [0.056, 0.018, 0.130], [side * 0.070, -0.118, 0], [0, 0, -side * 0.08]);

    // Thick sculpted athletic armored upper arm + rear steel triceps actuator
    addTo(shoulderRig, A.upperArmLathe, bodyMaterial, [1, 1, 1], [0, 0, 0]);
    addTo(shoulderRig, A.cylGeo, steelMat, [0.026, 0.220, 0.026], [0, -0.155, -0.086]);

    // Articulated Elbow Joint (dark corrugated ballistic gaiter + steel pin + contoured rear elbow armor!)
    const elbowRig = makeRig(shoulderRig, isRight ? "e04-right-elbow" : "e04-left-elbow", [0, -UPPER_ARM_LEN, 0]);
    elbowRig.rotation.order = "YXZ";
    elbows.push(elbowRig);

    addTo(elbowRig, A.sphereGeo, kevlarMat, [0.156, 0.156, 0.156], [0, 0, 0]);
    addBellows(elbowRig, kevlarMat, [0, 0, 0], 0.076, 3, 0.018);
    addTo(elbowRig, A.cylGeo, steelMat, [0.042, 0.165, 0.042], [0, 0, 0], [0, 0, Math.PI / 2]);
    addTo(elbowRig, A.rBoxGeo, darkMaterial, [0.088, 0.102, 0.046], [0, -0.005, -0.064], [0.12, 0, 0]);

    // Sculpted armored forearm vambrace + machined wrist collar
    addTo(elbowRig, A.forearmLathe, accentMaterial, [1, 1, 1], [0, 0, 0]);
    addTo(elbowRig, A.rBoxGeo, bodyMaterial, [0.056, 0.175, 0.095], [side * 0.052, -0.135, -0.008], [0, 0, -side * 0.06]);
    addTo(elbowRig, A.cylGeo, darkMaterial, [0.124, 0.032, 0.124], [0, -FORE_ARM_LEN + 0.022, 0]);
    addTo(elbowRig, A.torusGeo, steelMat, [0.128, 0.128, 0.065], [0, -FORE_ARM_LEN + 0.010, 0], [Math.PI / 2, 0, 0]);

    if (!isRight) {
      // LEFT FOREARM (+X): Sleek matte ruggedized wrist tactical data pad (non-glowing dark tactical screen!)
      addTo(elbowRig, A.rBoxGeo, darkMaterial, [0.038, 0.094, 0.064], [0.068, -0.162, 0.004]);
      addTo(elbowRig, A.rBoxGeo, opticGlassMat, [0.012, 0.074, 0.046], [0.086, -0.162, 0.004]);
    }

    // Articulated 5-Finger Armored Mechanical Combat Hand at exact end of forearm!
    const handRig = makeRig(elbowRig, isRight ? "e04-right-hand" : "e04-left-hand", [0, -FORE_ARM_LEN, 0]);
    hands.push(handRig);
    addTo(handRig, A.rBoxGeo, darkMaterial, [0.082, 0.086, 0.056], [0, -0.030, 0]);
    addTo(handRig, A.rBoxGeo, bodyMaterial, [0.078, 0.048, 0.028], [side * 0.004, -0.024, -0.022]); // dorsal knuckle plate
    addTo(handRig, A.capGeo, kevlarMat, [0.030, 0.044, 0.030], [-side * 0.036, -0.046, 0.022], [-0.48, 0, side * 0.34]);
    for (let f = 0; f < 4; f += 1) {
      addTo(handRig, A.capGeo, kevlarMat, [0.022, 0.048, 0.022], [-0.026 + f * 0.017, -0.076, 0.016], [-0.62, 0, 0]);
    }
  }

  // =========================================================================
  // 6) ULTRA-REALISTIC TWO-HANDED TACTICAL SECURITY CARBINE (HK416 / MCX STYLE)
  //    Pistol grip seated DEAD-CENTER inside right hand; left hand locks onto
  //    foregripAnchor via exact 2-bone analytical IK! ZERO glowing bricks!
  // =========================================================================
  const rightHand = hands[0]; // side = -1 -> index 0
  const weaponRig = makeRig(rightHand, "e04-carbine", [0.006, -0.044, 0.016], [Math.PI * 0.5, 0, 0]);
  weaponRig.rotation.order = "YXZ";
  parts.weapons.push(weaponRig);

  // Rifle local space: +Z = muzzle forward, +Y = top rail, pistol grip sits cleanly at (0, 0, 0)!
  const gunOffsetZ = 0.068;
  const gunOffsetY = 0.068;

  // Sculpted beveled milled upper + lower receiver
  addTo(weaponRig, A.carbineReceiverGeo, darkMaterial, [1, 1, 1], [0, gunOffsetY, gunOffsetZ]);
  // Forged brushed steel bolt carrier visible inside recessed right-side ejection port + brass deflector
  addTo(weaponRig, A.rBoxGeo, steelMat, [0.012, 0.024, 0.066], [-0.028, gunOffsetY + 0.034, gunOffsetZ + 0.032]);
  addTo(weaponRig, A.rBoxGeo, darkMaterial, [0.022, 0.024, 0.020], [-0.032, gunOffsetY + 0.034, gunOffsetZ - 0.012]);
  // Angled textured polymer pistol grip seated straight inside right palm + trigger guard + curved trigger!
  addTo(weaponRig, A.carbineGripGeo, kevlarMat, [1, 1, 1], [0, gunOffsetY, gunOffsetZ]);
  addTo(weaponRig, A.rBoxGeo, darkMaterial, [0.018, 0.008, 0.058], [0, gunOffsetY - 0.052, gunOffsetZ + 0.005]);
  addTo(weaponRig, A.rBoxGeo, steelMat, [0.008, 0.028, 0.010], [0, gunOffsetY - 0.038, gunOffsetZ + 0.004], [0.28, 0, 0]);

  // Adjustable telescoping military combat stock extending cleanly back into right shoulder pocket!
  addTo(weaponRig, A.cylGeo, steelMat, [0.038, 0.115, 0.038], [0, gunOffsetY + 0.036, gunOffsetZ - 0.140], [Math.PI / 2, 0, 0]);
  addTo(weaponRig, A.carbineStockGeo, bodyMaterial, [1, 1, 1], [0, gunOffsetY, gunOffsetZ]);
  addTo(weaponRig, A.rBoxGeo, kevlarMat, [0.048, 0.114, 0.018], [0, gunOffsetY + 0.008, gunOffsetZ - 0.232]); // rubber buttpad

  // Curved 30-round tactical polymer magazine with realistic brass-cartridge witness window!
  addTo(weaponRig, A.carbineMagGeo, darkMaterial, [1, 1, 1], [0, gunOffsetY, gunOffsetZ]);
  addTo(weaponRig, A.rBoxGeo, coyoteMat, [0.040, 0.016, 0.072], [0, gunOffsetY - 0.180, gunOffsetZ + 0.115], [0.16, 0, 0]);
  const magWinL = new THREE.Mesh(_makeShared(new THREE.PlaneGeometry(0.032, 0.095)), magWindowMat);
  magWinL.position.set(0.020, gunOffsetY - 0.105, gunOffsetZ + 0.100);
  magWinL.rotation.set(0, Math.PI / 2, -0.16);
  weaponRig.add(magWinL);
  const magWinR = new THREE.Mesh(_makeShared(new THREE.PlaneGeometry(0.032, 0.095)), magWindowMat);
  magWinR.position.set(-0.020, gunOffsetY - 0.105, gunOffsetZ + 0.100);
  magWinR.rotation.set(0, -Math.PI / 2, 0.16);
  weaponRig.add(magWinR);

  // Ventilated M-LOK aluminum handguard + full-length machined top Picatinny rail!
  addTo(weaponRig, A.rBoxGeo, bodyMaterial, [0.062, 0.066, 0.245], [0, gunOffsetY + 0.026, gunOffsetZ + 0.290]);
  addTo(weaponRig, A.rBoxGeo, darkMaterial, [0.034, 0.016, 0.445], [0, gunOffsetY + 0.082, gunOffsetZ + 0.180]); // full top rail
  for (let i = 0; i < 4; i += 1) {
    const rz = gunOffsetZ + 0.205 + i * 0.052;
    addTo(weaponRig, A.rBoxGeo, kevlarMat, [0.068, 0.016, 0.032], [0, gunOffsetY + 0.028, rz]); // M-LOK cooling slots
  }

  // Solidly welded holographic / reflex combat optic on top rail (ZERO floating gap!)
  addTo(weaponRig, A.rBoxGeo, darkMaterial, [0.052, 0.020, 0.105], [0, gunOffsetY + 0.094, gunOffsetZ + 0.048]); // rail mount base
  addTo(weaponRig, A.rBoxGeo, bodyMaterial, [0.058, 0.054, 0.082], [0, gunOffsetY + 0.122, gunOffsetZ + 0.052]); // armored hood
  addTo(weaponRig, A.rBoxGeo, opticGlassMat, [0.044, 0.036, 0.086], [0, gunOffsetY + 0.122, gunOffsetZ + 0.052]); // recessed sight glass
  // Compact rail-mounted PEQ-15 tactical laser/IR unit on forward upper rail
  addTo(weaponRig, A.rBoxGeo, darkMaterial, [0.056, 0.026, 0.078], [-0.014, gunOffsetY + 0.096, gunOffsetZ + 0.345]);

  // Angled tactical vertical foregrip under forward handguard + EXACT Left-Arm IK anchor!
  addTo(weaponRig, A.rBoxGeo, darkMaterial, [0.036, 0.022, 0.086], [0, gunOffsetY - 0.012, gunOffsetZ + 0.205]);
  addTo(weaponRig, A.cylGeo, kevlarMat, [0.034, 0.092, 0.038], [0, gunOffsetY - 0.054, gunOffsetZ + 0.212], [0.22, 0, 0]);
  const foregripAnchor = new THREE.Object3D();
  foregripAnchor.name = "e04-foregrip-anchor";
  // Positioned right where the left wrist seats so the curled left palm + fingers wrap DEAD-ON the foregrip!
  foregripAnchor.position.set(0.036, gunOffsetY - 0.038, gunOffsetZ + 0.195);
  weaponRig.add(foregripAnchor);

  // Fluted forged steel barrel + gas block + machined 3-prong tactical muzzle brake!
  addTo(weaponRig, A.cylGeo, steelMat, [0.026, 0.185, 0.026], [0, gunOffsetY + 0.030, gunOffsetZ + 0.485], [Math.PI / 2, 0, 0]);
  addTo(weaponRig, A.rBoxGeo, darkMaterial, [0.036, 0.044, 0.036], [0, gunOffsetY + 0.042, gunOffsetZ + 0.435]); // gas block
  addTo(weaponRig, A.cylGeo, darkMaterial, [0.038, 0.078, 0.038], [0, gunOffsetY + 0.030, gunOffsetZ + 0.578], [Math.PI / 2, 0, 0]);
  addTo(weaponRig, A.torusGeo, steelMat, [0.038, 0.038, 0.028], [0, gunOffsetY + 0.030, gunOffsetZ + 0.595]);

  // Sleek realistic incandescent ballistic propellant flash (compact 3D cone + fine radial spikes — NEVER a chunky X block!)
  const muzzle = makeRig(weaponRig, "e04-muzzle", [0, gunOffsetY + 0.030, gunOffsetZ + 0.625]);
  addTo(muzzle, A.coneGeo, flashOuterMat, [0.064, 0.24, 0.064], [0, 0, 0.11], [Math.PI / 2, 0, 0]);
  addTo(muzzle, A.coneGeo, flashCoreMat, [0.036, 0.14, 0.036], [0, 0, 0.06], [Math.PI / 2, 0, 0]);
  addTo(muzzle, A.coneGeo, flashOuterMat, [0.026, 0.13, 0.026], [0.045, 0.045, 0.02], [0.25, 0, -Math.PI * 0.25]);
  addTo(muzzle, A.coneGeo, flashOuterMat, [0.026, 0.13, 0.026], [-0.045, -0.045, 0.02], [-0.25, 0, Math.PI * 0.75]);
  addTo(muzzle, A.coneGeo, flashOuterMat, [0.026, 0.13, 0.026], [-0.045, 0.045, 0.02], [0.25, 0, Math.PI * 0.25]);
  addTo(muzzle, A.coneGeo, flashOuterMat, [0.026, 0.13, 0.026], [0.045, -0.045, 0.02], [-0.25, 0, -Math.PI * 0.75]);
  muzzle.visible = false;
  muzzle.userData.enemyVisualFx = true;

  parts.patrolBot = {
    pelvisRig,
    upperTorsoRig,
    elbows,
    hands,
    knees,
    feet,
    upperArmLen: UPPER_ARM_LEN,
    foreArmLen: FORE_ARM_LEN,
    foregripAnchor,
    scanLens,
    rangefinderLens,
    statusLed,
    weapon: weaponRig,
    muzzle,
  };
}

function signature({ level, base, tone, noise }) {
  tone(base, .055, level, "square", 1);
  tone(base * 1.5, .07, level * .8, "square", .72, .075);
  tone(base * .52, .1, level * .4, "sawtooth", .45, .11);
  noise(.035, level * .25, .04);
}

export default defineEnemy({
  id: 4,
  name: "Patrol Bot",
  slug: "patrol-bot",
  stats: { health: 50, damage: 8, speed: 2.2, range: 11, cooldown: 1.55, color: 0x5b8795, scale: 0.85, style: "ranged" },
  model: { build: buildModel, builder: "patrol-bot", flying: false, surface: "metal", hazardArmor: false },
  sound: { base: 185, wave: "square", attack: 1.55, recipe: "radio", signature },
  animations: { idleDuration: 3, locomotion: "walk", locomotionDuration: 2.4, attackDuration: 2.2, skillDuration: 2.5, skillMotion: "scanning", stunnedDuration: 2.2, deathDuration: 2.4 },
  skill: { name: "Scanning Lock", handler: "scanningLock", cooldown: 8, maxRange: 11, requiresLineOfSight: true, color: 0x43f4d0, targetDistance: 10, projectile: true, indicator: { type: "damage", radius: 1.1, anchor: "target" } },
});
