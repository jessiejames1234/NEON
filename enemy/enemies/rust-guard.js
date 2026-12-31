import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { defineEnemy } from "../define-enemy.js";
import { registerSharedEnemyGeometry } from "../model-utils.js";

// ============================================================================
// NEON OUTPOST — E-05 RUST GUARD (Ultra-Realistic Heavy Foundry Exo-Juggernaut)
// Hulking weathered industrial salvage-armor juggernaut (~1.98m unscaled):
//  - Single unified kinematic skeleton (pelvisRig -> heavy hydraulic legs +
//    upperTorsoRig -> recessed furnace chest, twin exhaust pack, armored
//    juggernaut helmet, left curved Tower Shield arm & right Trench Cleaver arm)
//  - 512x512 corroded riveted iron + 256x256 flaking rust/verdigris patina PBR
//    textures — ZERO cartoon neon blobs, ONLY subtle smoldering furnace embers
//    recessed behind heavy cast-iron firebox grate bars & narrow optic slit!
//  - Massive curved riveted breaching Tower Shield clamped & gripped solidly on
//    left forearm + brutal forged-steel industrial Trench Cleaver in right fist!
// ============================================================================

let _rustAssets = null;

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

// High-res 512x512 weathered riveted cast-iron & flaking ferric-oxide rust texture
function _buildCorrodedIronTextures(THREE) {
  const size = 512;
  const rand = _seededRand(50581);

  const albedoCanvas = _makeCanvas(size, size, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0.0, "#706c67");
    grad.addColorStop(0.45, "#5b5753");
    grad.addColorStop(1.0, "#464340");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Organic flaking rust & pitted iron oxidation blooms
    for (let i = 0; i < 240; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 8 + rand() * 34;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      const tone = rand();
      if (tone < 0.45) {
        g.addColorStop(0, "rgba(138,64,34,0.44)");
        g.addColorStop(0.6, "rgba(96,42,22,0.22)");
        g.addColorStop(1, "rgba(60,32,20,0)");
      } else if (tone < 0.78) {
        g.addColorStop(0, "rgba(166,84,42,0.34)");
        g.addColorStop(0.55, "rgba(112,54,28,0.16)");
        g.addColorStop(1, "rgba(70,38,24,0)");
      } else {
        g.addColorStop(0, "rgba(22,20,19,0.42)");
        g.addColorStop(1, "rgba(22,20,19,0)");
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Coarse pitted cast-iron surface grain
    for (let i = 0; i < 1800; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      ctx.fillStyle = rand() > 0.5 ? "rgba(195,184,172,0.065)" : "rgba(12,10,9,0.11)";
      ctx.fillRect(x, y, 2 + rand() * 3, 2 + rand() * 3);
    }

    // Welded iron armor plate seams, rust drip stains & hammered boiler rivets!
    const hSeams = [124, 276, 408];
    const vSeams = [172, 356];
    for (const py of hSeams) {
      ctx.strokeStyle = "rgba(16,13,11,0.88)";
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();

      // Weld bead ridge along seam
      ctx.strokeStyle = "rgba(162,148,136,0.28)";
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(0, py + 3);
      ctx.lineTo(w, py + 3);
      ctx.stroke();

      for (let rx = 24; rx < w; rx += 52) {
        // Dark rust drip running down beneath each rivet!
        const dripH = 14 + rand() * 28;
        const dg = ctx.createLinearGradient(rx, py - 16, rx, py - 16 + dripH);
        dg.addColorStop(0, "rgba(116,48,22,0.62)");
        dg.addColorStop(1, "rgba(96,40,18,0)");
        ctx.fillStyle = dg;
        ctx.fillRect(rx - 3, py - 14, 6, dripH);

        // Forged dome boiler rivet
        ctx.fillStyle = "#181412";
        ctx.beginPath();
        ctx.arc(rx + 1.2, py - 16 + 1.2, 5.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#8a827a";
        ctx.beginPath();
        ctx.arc(rx, py - 16, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#b8b0a6";
        ctx.beginPath();
        ctx.arc(rx - 1.2, py - 17.2, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const px of vSeams) {
      ctx.strokeStyle = "rgba(16,13,11,0.78)";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
    }

    // Raw battle-scraped bare-steel impact gouges
    for (let i = 0; i < 85; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      ctx.strokeStyle = rand() > 0.3 ? "rgba(196,204,210,0.34)" : "rgba(18,14,12,0.42)";
      ctx.lineWidth = 1.1 + rand() * 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 38, y + (rand() - 0.5) * 16);
      ctx.stroke();
    }

    // Faded chipped industrial foundry stencil
    ctx.fillStyle = "rgba(218,196,158,0.46)";
    ctx.font = "900 20px monospace";
    ctx.fillText("FG-05 // FORGE", 22, 48);
    ctx.fillStyle = "rgba(182,158,128,0.34)";
    ctx.font = "700 12px monospace";
    ctx.fillText("HVY BOILER ARMOR  38MM", 22, 68);
  });

  const bumpCanvas = _makeCanvas(size, size, (ctx, w, h) => {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 950; i += 1) {
      const v = rand() > 0.5 ? 164 : 92;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 5, 2 + rand() * 5);
    }
    for (const py of [124, 276, 408]) {
      ctx.strokeStyle = "#1a1a1a";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();
      for (let rx = 24; rx < w; rx += 52) {
        ctx.fillStyle = "#e8e8e8";
        ctx.beginPath();
        ctx.arc(rx, py - 16, 5.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const px of [172, 356]) {
      ctx.strokeStyle = "#222222";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
    }
  });

  return {
    albedo: _makeTex(THREE, albedoCanvas, { rx: 1, ry: 1, srgb: true }),
    bump: _makeTex(THREE, bumpCanvas, { rx: 1, ry: 1, srgb: false }),
  };
}

// Secondary heavy oxidized rust-iron & copper-verdigris salvage boiler plate texture
function _buildRustedBoilerTextures(THREE) {
  const size = 256;
  const rand = _seededRand(91427);

  const albedo = _makeTex(THREE, _makeCanvas(size, size, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0.0, "#9c5634");
    grad.addColorStop(0.5, "#7e4024");
    grad.addColorStop(1.0, "#5b2d19");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Flaking dark iron under-layer + subtle copper-oxide verdigris patina streaks
    for (let i = 0; i < 160; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 6 + rand() * 22;
      const pick = rand();
      ctx.fillStyle = pick < 0.45
        ? "rgba(56,50,48,0.34)"
        : (pick < 0.82 ? "rgba(176,94,48,0.28)" : "rgba(74,116,104,0.24)");
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Welded border frame & hammered corner rivets
    ctx.strokeStyle = "rgba(24,18,15,0.75)";
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    for (const [rx, ry] of [[22, 22], [w - 22, 22], [22, h - 22], [w - 22, h - 22], [w * 0.5, 22], [w * 0.5, h - 22]]) {
      ctx.fillStyle = "#1c1614";
      ctx.beginPath();
      ctx.arc(rx, ry, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#a68b6c";
      ctx.beginPath();
      ctx.arc(rx - 0.8, ry - 0.8, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Scraped silver metallic impact streaks
    for (let i = 0; i < 42; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      ctx.strokeStyle = "rgba(204,210,214,0.36)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 30, y + (rand() - 0.5) * 12);
      ctx.stroke();
    }
  }), { rx: 1, ry: 1, srgb: true });

  const bump = _makeTex(THREE, _makeCanvas(size, size, (ctx, w, h) => {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 450; i += 1) {
      const v = i % 2 === 0 ? 168 : 88;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect((i * 73) % w, (i * 47) % h, 4, 3);
    }
    ctx.strokeStyle = "#222222";
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 10, w - 20, h - 20);
  }), { rx: 1, ry: 1, srgb: false });

  return { albedo, bump };
}

// Heavy ribbed industrial grease-stained hydraulic rubber & canvas gaiter texture
function _buildHydraulicGaiterTextures(THREE) {
  const size = 128;
  const albedo = _makeTex(THREE, _makeCanvas(size, size, (ctx, w, h) => {
    ctx.fillStyle = "#262422";
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      const g = ctx.createLinearGradient(0, y, 0, y + 16);
      g.addColorStop(0.0, "#141210");
      g.addColorStop(0.38, "#383430");
      g.addColorStop(0.70, "#2a2724");
      g.addColorStop(1.0, "#141210");
      ctx.fillStyle = g;
      ctx.fillRect(0, y, w, 16);
    }
  }), { rx: 2, ry: 3, srgb: true });

  const bump = _makeTex(THREE, _makeCanvas(size, size, (ctx, w, h) => {
    for (let y = 0; y < h; y += 16) {
      const g = ctx.createLinearGradient(0, y, 0, y + 16);
      g.addColorStop(0.0, "#202020");
      g.addColorStop(0.45, "#e2e2e2");
      g.addColorStop(1.0, "#202020");
      ctx.fillStyle = g;
      ctx.fillRect(0, y, w, 16);
    }
  }), { rx: 2, ry: 3, srgb: false });

  return { albedo, bump };
}

// Weathered Shield Front Plate Texture ("05" industrial stencil + chipped hazard stripe + battle gouges!)
function _buildShieldFaceTexture(THREE) {
  const size = 256;
  const rand = _seededRand(55109);
  return _makeTex(THREE, _makeCanvas(size, size, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, "#5c534c");
    g.addColorStop(0.5, "#4c433d");
    g.addColorStop(1.0, "#38312d");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Heavy rust patches around lower edge & bolted frame
    for (let i = 0; i < 120; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 8 + rand() * 28;
      ctx.fillStyle = rand() > 0.35 ? "rgba(142,66,34,0.36)" : "rgba(24,20,18,0.32)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Faded chipped industrial warning chevron band across lower third
    ctx.save();
    ctx.beginPath();
    ctx.rect(18, h * 0.68, w - 36, 34);
    ctx.clip();
    ctx.fillStyle = "#9e6d2c";
    ctx.fillRect(18, h * 0.68, w - 36, 34);
    ctx.fillStyle = "#221e1c";
    for (let sx = -40; sx < w + 40; sx += 28) {
      ctx.beginPath();
      ctx.moveTo(sx, h * 0.68);
      ctx.lineTo(sx + 14, h * 0.68);
      ctx.lineTo(sx - 6, h * 0.68 + 34);
      ctx.lineTo(sx - 20, h * 0.68 + 34);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Heavy chipped industrial sans-serif stencil "05" (zero monospace slash confusion!)
    ctx.fillStyle = "rgba(222,212,196,0.68)";
    ctx.font = "900 62px Arial, Helvetica, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("05", w * 0.5, h * 0.54);

    // Deep melee slash & bullet ricochet scratches across steel face
    for (let i = 0; i < 55; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      ctx.strokeStyle = rand() > 0.3 ? "rgba(215,222,226,0.48)" : "rgba(18,16,14,0.52)";
      ctx.lineWidth = 1.4 + rand() * 1.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 56, y + (rand() - 0.5) * 28);
      ctx.stroke();
    }
  }), { rx: 1, ry: 1, srgb: true });
}

function _extrudeBevel(THREE, pts, depth, bevel = 0.014) {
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
    curveSegments: 6,
  });
  geo.translate(0, 0, -(depth - safeBevel * 2) * 0.5);
  geo.computeVertexNormals();
  return registerSharedEnemyGeometry(geo);
}

// Watertight double-sided curved heavy breaching Tower Shield (verified outward normals on ALL faces!)
function _buildCurvedTowerShieldGeo(THREE) {
  const uSegs = 8;
  const vSegs = 6;
  const positions = [];
  const uvs = [];
  const indices = [];

  const addLayer = (isOuter) => {
    const start = positions.length / 3;
    for (let iv = 0; iv <= vSegs; iv += 1) {
      const v = iv / vSegs; // 0 = bottom ram wedge, 1 = top brow
      const y = (v - 0.5) * 0.90;
      // Wide upper breaching shoulders tapering into heavy lower ramming wedge!
      const halfW = 0.235 + 0.055 * Math.sin(Math.pow(v, 0.72) * Math.PI) + (v > 0.75 ? -0.025 * ((v - 0.75) / 0.25) : 0);
      for (let iu = 0; iu <= uSegs; iu += 1) {
        const u = iu / uSegs;
        const ang = (u - 0.5) * 0.88; // curved heavy boiler-plate arc
        const thick = isOuter ? 0.032 : -0.032;
        const r = halfW / Math.sin(0.44);
        const x = Math.sin(ang) * (r + thick);
        const z = (Math.cos(ang) - Math.cos(0.44)) * r + thick;
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }
    return start;
  };

  const outerStart = addLayer(true);
  const innerStart = addLayer(false);
  const stride = uSegs + 1;
  for (let iv = 0; iv < vSegs; iv += 1) {
    for (let iu = 0; iu < uSegs; iu += 1) {
      // Outer (+Z): (+X) x (+Y) = +Z outward!
      const oa = outerStart + iv * stride + iu;
      indices.push(oa, oa + 1, oa + stride, oa + 1, oa + stride + 1, oa + stride);
      // Inner (-Z): reverse winding!
      const ia = innerStart + iv * stride + iu;
      indices.push(ia, ia + stride, ia + 1, ia + 1, ia + stride, ia + stride + 1);
    }
  }
  // Watertight welded rim walls
  for (let iu = 0; iu < uSegs; iu += 1) {
    const o0 = outerStart + iu, i0 = innerStart + iu;
    indices.push(o0, i0, o0 + 1, o0 + 1, i0, i0 + 1);
    const o1 = outerStart + vSegs * stride + iu, i1 = innerStart + vSegs * stride + iu;
    indices.push(o1, o1 + 1, i1, o1 + 1, i1 + 1, i1);
  }
  for (let iv = 0; iv < vSegs; iv += 1) {
    const oL = outerStart + iv * stride, iL = innerStart + iv * stride;
    indices.push(oL, oL + stride, iL, oL + stride, iL + stride, iL);
    const oR = outerStart + iv * stride + uSegs, iR = innerStart + iv * stride + uSegs;
    indices.push(oR, iR, oR + stride, oR + stride, iR, iR + stride);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return registerSharedEnemyGeometry(geo);
}

// Sculpted battle-notched forged industrial Trench Cleaver blade (tapered real steel wedge, NOT a box!)
function _buildCleaverBladeGeo(THREE) {
  const geo = _extrudeBevel(THREE, [
    [0.00, 0.055],
    [0.54, 0.072],
    [0.64, 0.045], // clipped industrial tip
    [0.60, -0.098],
    [0.44, -0.118],
    [0.41, -0.088], // battle-chipped scrap gut-notch!
    [0.37, -0.116],
    [0.08, -0.102],
    [0.00, -0.052],
  ], 0.032, 0.009);
  geo.rotateY(-Math.PI / 2); // +X -> +Z forward, -Y -> sharp cutting edge down!
  return geo;
}

// Thin honed raw-steel sharpened lower cutting bevel protruding along the cleaver's cutting edge
function _buildCleaverEdgeGeo(THREE) {
  const geo = _extrudeBevel(THREE, [
    [0.04, -0.085],
    [0.37, -0.102],
    [0.41, -0.076],
    [0.44, -0.104],
    [0.59, -0.086],
    [0.62, -0.112],
    [0.44, -0.140],
    [0.41, -0.106],
    [0.37, -0.138],
    [0.05, -0.122],
  ], 0.012, 0.004);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function _makeShared(geo) {
  return registerSharedEnemyGeometry(geo);
}

function _getRustAssets(THREE) {
  if (_rustAssets) return _rustAssets;

  const ironTex = _buildCorrodedIronTextures(THREE);
  const boilerTex = _buildRustedBoilerTextures(THREE);
  const gaiterTex = _buildHydraulicGaiterTextures(THREE);
  const shieldFaceTex = _buildShieldFaceTexture(THREE);

  // Massive broad armored pelvis chassis (broad heavy juggernaut hips!)
  const pelvisLathe = new THREE.LatheGeometry([
    new THREE.Vector2(0.205, -0.115),
    new THREE.Vector2(0.268, -0.032),
    new THREE.Vector2(0.282, 0.055),
    new THREE.Vector2(0.270, 0.135),
    new THREE.Vector2(0.252, 0.180),
  ], 14);
  pelvisLathe.scale(1.08, 1.0, 0.88);
  _makeShared(pelvisLathe);

  // Hulking barrel-chested foundry boiler torso (broad hunched industrial silhouette!)
  const torsoLathe = new THREE.LatheGeometry([
    new THREE.Vector2(0.246, -0.040),
    new THREE.Vector2(0.274, 0.085),
    new THREE.Vector2(0.318, 0.245),
    new THREE.Vector2(0.342, 0.395),
    new THREE.Vector2(0.305, 0.505),
    new THREE.Vector2(0.196, 0.565),
  ], 16);
  torsoLathe.scale(1.08, 1.0, 0.88);
  _makeShared(torsoLathe);

  // Heavy beveled riveted boiler-plate breastplate
  const breastplateGeo = _extrudeBevel(THREE, [
    [-0.245, 0.165], [-0.145, 0.235], [0.145, 0.235], [0.245, 0.165],
    [0.262, -0.005], [0.205, -0.155], [-0.205, -0.155], [-0.262, -0.005],
  ], 0.105, 0.026);

  // Heavy riveted pelvic groin apron guard
  const groinGeo = _extrudeBevel(THREE, [
    [-0.128, 0.062], [0.128, 0.062], [0.102, -0.068], [0.0, -0.108], [-0.102, -0.068],
  ], 0.056, 0.016);

  // Heavy muscular-hydraulic armored thighs & shins (visibly heavier than Patrol Bot!)
  const thighLathe = new THREE.LatheGeometry([
    new THREE.Vector2(0.114, -0.405),
    new THREE.Vector2(0.130, -0.295),
    new THREE.Vector2(0.146, -0.165),
    new THREE.Vector2(0.148, -0.048),
    new THREE.Vector2(0.130, 0.028),
  ], 14);
  thighLathe.scale(0.98, 1.0, 1.08);
  _makeShared(thighLathe);

  const shinLathe = new THREE.LatheGeometry([
    new THREE.Vector2(0.098, -0.375),
    new THREE.Vector2(0.112, -0.255),
    new THREE.Vector2(0.130, -0.128),
    new THREE.Vector2(0.120, -0.030),
  ], 14);
  shinLathe.scale(0.98, 1.0, 1.08);
  _makeShared(shinLathe);

  // Heavy bolted curved thigh & shin armor greaves + brutal angular knee-ram shell
  const thighPlateGeo = _extrudeBevel(THREE, [
    [-0.086, 0.135], [0.086, 0.135], [0.098, 0.012], [0.070, -0.135], [-0.070, -0.135], [-0.098, 0.012],
  ], 0.044, 0.013);

  const kneeRamGeo = _extrudeBevel(THREE, [
    [-0.084, 0.074], [0.084, 0.074], [0.096, 0.0], [0.068, -0.078], [-0.068, -0.078], [-0.096, 0.0],
  ], 0.056, 0.015);

  const shinPlateGeo = _extrudeBevel(THREE, [
    [-0.078, 0.138], [0.078, 0.138], [0.068, -0.124], [0.0, -0.146], [-0.068, -0.124],
  ], 0.046, 0.013);

  // Hulking hydraulic armored arms
  const upperArmLathe = new THREE.LatheGeometry([
    new THREE.Vector2(0.090, -0.315),
    new THREE.Vector2(0.104, -0.200),
    new THREE.Vector2(0.114, -0.085),
    new THREE.Vector2(0.108, 0.018),
  ], 12);
  upperArmLathe.scale(0.98, 1.0, 1.06);
  _makeShared(upperArmLathe);

  const forearmLathe = new THREE.LatheGeometry([
    new THREE.Vector2(0.074, -0.285),
    new THREE.Vector2(0.090, -0.185),
    new THREE.Vector2(0.102, -0.078),
    new THREE.Vector2(0.096, 0.012),
  ], 12);
  forearmLathe.scale(0.98, 1.0, 1.08);
  _makeShared(forearmLathe);

  // Heavy forged curved boiler-plate shoulder pauldrons (larger asymmetrical shield-side + cleaver-side!)
  const heavyPauldronGeo = new THREE.SphereGeometry(0.142, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56);
  heavyPauldronGeo.scale(0.98, 0.92, 1.12);
  _makeShared(heavyPauldronGeo);

  // Heavy welded juggernaut / foundry-knight dome helmet (menacing rounded-iron sallet/boiler dome!)
  const helmetDomeGeo = new THREE.SphereGeometry(0.168, 16, 12);
  helmetDomeGeo.scale(0.98, 0.95, 1.08);
  _makeShared(helmetDomeGeo);

  const helmetBrowGeo = new THREE.SphereGeometry(
    0.182, 16, 8,
    Math.PI * 0.04, Math.PI * 0.92,
    Math.PI * 0.08, Math.PI * 0.34
  );
  helmetBrowGeo.scale(1.0, 0.96, 1.10);
  _makeShared(helmetBrowGeo);

  // Heavy sloped iron welder-knight face mask / jaw plate
  const jawMaskGeo = _extrudeBevel(THREE, [
    [-0.128, 0.056], [0.128, 0.056], [0.102, -0.070], [0.0, -0.088], [-0.102, -0.070],
  ], 0.092, 0.018);

  // Curved steel roll-cage pipe arching behind shoulders over the heavy collar!
  const rollCageGeo = _makeShared(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.26, 0.44, -0.14),
    new THREE.Vector3(-0.22, 0.66, -0.16),
    new THREE.Vector3(0.00, 0.72, -0.18),
    new THREE.Vector3(0.22, 0.66, -0.16),
    new THREE.Vector3(0.26, 0.44, -0.14),
  ]), 14, 0.022, 7, false));

  // Braided copper-iron steam/oil pressure pipes wrapping smoothly around boiler backpack -> waist!
  const steamPipeGeo = _makeShared(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.06, 0.28, -0.26),
    new THREE.Vector3(0.18, 0.20, -0.28),
    new THREE.Vector3(0.24, 0.08, -0.20),
    new THREE.Vector3(0.18, -0.02, -0.15),
  ]), 12, 0.018, 6, false));

  // Heavy diagonal forged iron chain loop draped tightly across chest!
  const chestChainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.23, 0.45, 0.14),
    new THREE.Vector3(-0.14, 0.36, 0.255),
    new THREE.Vector3(-0.02, 0.24, 0.270),
    new THREE.Vector3(0.12, 0.14, 0.255),
    new THREE.Vector3(0.23, 0.10, 0.15),
  ]);
  const chestChainGeo = _makeShared(new THREE.TubeGeometry(chestChainCurve, 14, 0.014, 6, false));

  // Reusable smooth primitives (tight segment budget for ~24-26K total tris!)
  const cylGeo = _makeShared(new THREE.CylinderGeometry(0.5, 0.5, 1, 10));
  const sphereGeo = _makeShared(new THREE.SphereGeometry(0.5, 10, 8));
  const torusGeo = _makeShared(new THREE.TorusGeometry(0.5, 0.16, 5, 10));
  const capGeo = _makeShared(new THREE.CapsuleGeometry(0.5, 1.0, 2, 6));
  const rBoxGeo = _makeShared(new RoundedBoxGeometry(1, 1, 1, 1, 0.16));
  const toeCapGeo = new THREE.SphereGeometry(0.094, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
  toeCapGeo.scale(1.04, 0.72, 1.30);
  _makeShared(toeCapGeo);

  _rustAssets = {
    ironTex,
    boilerTex,
    gaiterTex,
    shieldFaceTex,
    pelvisLathe,
    torsoLathe,
    breastplateGeo,
    groinGeo,
    thighLathe,
    shinLathe,
    thighPlateGeo,
    kneeRamGeo,
    shinPlateGeo,
    upperArmLathe,
    forearmLathe,
    heavyPauldronGeo,
    helmetDomeGeo,
    helmetBrowGeo,
    jawMaskGeo,
    shieldGeo: _buildCurvedTowerShieldGeo(THREE),
    cleaverBladeGeo: _buildCleaverBladeGeo(THREE),
    cleaverEdgeGeo: _buildCleaverEdgeGeo(THREE),
    rollCageGeo,
    steamPipeGeo,
    chestChainGeo,
    cylGeo,
    sphereGeo,
    torusGeo,
    capGeo,
    rBoxGeo,
    toeCapGeo,
  };
  return _rustAssets;
}

function buildModel(ctx) {
  const { group, parts, bodyMaterial, darkMaterial, accentMaterial, THREE, elite } = ctx;
  const A = _getRustAssets(THREE);

  // =========================================================================
  // REALISTIC CORRODED FOUNDRY IRON & SALVAGE PBR PALETTE (ZERO NEON BLOBS!)
  // =========================================================================
  // 1) Primary Riveted Corroded Cast-Iron Armor (rich non-HDR industrial gunmetal-iron readability!)
  bodyMaterial.color.setHex(elite ? 0xe0ccb0 : 0xd8d2cc);
  bodyMaterial.map = A.ironTex.albedo;
  bodyMaterial.bumpMap = A.ironTex.bump;
  bodyMaterial.bumpScale = 0.022;
  bodyMaterial.emissive.setHex(0x16100c);
  bodyMaterial.emissiveIntensity = 0.14;
  bodyMaterial.metalness = 0.38;
  bodyMaterial.roughness = 0.62;

  // 2) Secondary Flaking Oxidized Rust Boiler Plate
  accentMaterial.color.setHex(elite ? 0xe4be80 : 0xdca88a);
  accentMaterial.map = A.boilerTex.albedo;
  accentMaterial.bumpMap = A.boilerTex.bump;
  accentMaterial.bumpScale = 0.020;
  accentMaterial.emissive.setHex(0x160a05);
  accentMaterial.emissiveIntensity = 0.12;
  accentMaterial.metalness = 0.32;
  accentMaterial.roughness = 0.68;

  // 3) Soot-Blackened Structural Iron Frame, Chains & Smokestacks
  darkMaterial.color.setHex(0x3a3735);
  darkMaterial.bumpMap = A.ironTex.bump;
  darkMaterial.bumpScale = 0.014;
  darkMaterial.emissive.setHex(0x0c0a09);
  darkMaterial.emissiveIntensity = 0.12;
  darkMaterial.metalness = 0.42;
  darkMaterial.roughness = 0.60;

  // 4) Grimy Ribbed Hydraulic Rubber / Canvas Joint Shrouds
  const gaiterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: A.gaiterTex.albedo,
    bumpMap: A.gaiterTex.bump,
    bumpScale: 0.018,
    emissive: 0x060504,
    emissiveIntensity: 0.08,
    metalness: 0.12,
    roughness: 0.84,
  });

  // 5) Honed Battle-Scraped Forged Steel (hydraulics, cleaver cutting edge, rivets!)
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xb6bec4,
    bumpMap: A.ironTex.bump,
    bumpScale: 0.008,
    emissive: 0x0e1012,
    emissiveIntensity: 0.12,
    metalness: 0.60,
    roughness: 0.32,
  });

  // 6) Tarnished Industrial Foundry Brass & Copper-Bronze Patina
  const brassMat = new THREE.MeshStandardMaterial({
    color: elite ? 0xcfa452 : 0x9c7b48,
    bumpMap: A.boilerTex.bump,
    bumpScale: 0.010,
    emissive: 0x120c04,
    emissiveIntensity: 0.08,
    metalness: 0.52,
    roughness: 0.44,
  });

  // 7) Shield Front Plate with Faded "05" Stencil & Chipped Warning Chevrons
  const shieldFaceMat = new THREE.MeshStandardMaterial({
    color: 0xd8d0c8,
    map: A.shieldFaceTex,
    bumpMap: A.ironTex.bump,
    bumpScale: 0.018,
    emissive: 0x0c0806,
    emissiveIntensity: 0.10,
    metalness: 0.40,
    roughness: 0.62,
  });

  // 8) ONLY subtle recessed coal-furnace ember (peeking behind cast-iron grate bars) & tiny narrow optic glint!
  const emberMat = new THREE.MeshStandardMaterial({
    color: elite ? 0xffc852 : 0xe85a20,
    emissive: elite ? 0xffaa28 : 0xd44210,
    emissiveIntensity: 1.15,
    metalness: 0.10,
    roughness: 0.40,
  });
  const opticSlitMat = new THREE.MeshBasicMaterial({ color: elite ? 0xffcf58 : 0xd95424 });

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
        [r * scaleXZ[0], r * scaleXZ[1], spacing * 4.2],
        [pos[0], pos[1] + t * spacing, pos[2]],
        [Math.PI / 2 + rot[0], rot[1], rot[2]],
        name
      );
    }
  };

  // =========================================================================
  // 1) UNIFIED HEAVY PELVIS CHASSIS, HYDRAULIC WAIST & CHAIN UTILITY BELT
  //    EVERY limb (legs + upper torso) is a child of pelvisRig -> ONE BODY!
  // =========================================================================
  const pelvisRig = makeRig(group, "e05-pelvis-rig", [0, 0.880, 0]);
  parts.body = pelvisRig;

  addTo(pelvisRig, A.pelvisLathe, bodyMaterial, [1, 1, 1], [0, 0, 0]);
  // Heavy riveted pelvic groin apron & rear lumbar boiler guard
  addTo(pelvisRig, A.groinGeo, accentMaterial, [1, 1, 1], [0, -0.032, 0.198], [-0.20, 0, 0]);
  addTo(pelvisRig, A.rBoxGeo, darkMaterial, [0.22, 0.14, 0.068], [0, -0.015, -0.215], [0.12, 0, 0]);

  // Heavy ribbed industrial hydraulic waist jacket bridging pelvis straight INSIDE torso -> ZERO gap!
  addTo(pelvisRig, A.cylGeo, gaiterMat, [0.495, 0.22, 0.410], [0, 0.150, 0]);
  addBellows(pelvisRig, gaiterMat, [0, 0.145, 0], 0.256, 3, 0.030, [1.06, 0.86]);
  // Overlapping riveted iron abdominal plates
  addTo(pelvisRig, A.rBoxGeo, bodyMaterial, [0.27, 0.075, 0.072], [0, 0.120, 0.205], [-0.08, 0, 0]);
  addTo(pelvisRig, A.rBoxGeo, accentMaterial, [0.29, 0.072, 0.068], [0, 0.190, 0.212], [-0.05, 0, 0]);

  // Heavy steel furnace-belt with forged brass buckle, dangling side chain & hip armor tassets!
  addTo(pelvisRig, A.cylGeo, darkMaterial, [0.575, 0.072, 0.475], [0, 0.055, 0]);
  addTo(pelvisRig, A.rBoxGeo, brassMat, [0.115, 0.076, 0.044], [0, 0.055, 0.242]);
  addTo(pelvisRig, A.rBoxGeo, darkMaterial, [0.062, 0.040, 0.052], [0, 0.055, 0.246]);
  for (const side of [-1, 1]) {
    // Heavy sloped bolted iron hip tasset armor plates hugging outer thighs seamlessly
    addTo(pelvisRig, A.rBoxGeo, accentMaterial, [0.072, 0.185, 0.225], [side * 0.296, -0.030, 0.01], [0, 0, side * 0.14]);
    addTo(pelvisRig, A.rBoxGeo, darkMaterial, [0.078, 0.032, 0.230], [side * 0.298, 0.042, 0.01], [0, 0, side * 0.14]);
    // Side industrial salvage pouches & iron shackle rings
    addTo(pelvisRig, A.rBoxGeo, gaiterMat, [0.076, 0.122, 0.115], [side * 0.300, 0.068, -0.065], [0, -side * 0.16, 0]);
    addTo(pelvisRig, A.torusGeo, steelMat, [0.062, 0.062, 0.062], [side * 0.295, 0.052, 0.075], [0, Math.PI / 2, 0]);
  }
  // Rear waist forged iron tool-box & twin pressurized brass oil canisters
  addTo(pelvisRig, A.rBoxGeo, darkMaterial, [0.24, 0.132, 0.105], [0.04, 0.055, -0.252], [0.06, 0, 0]);
  for (const cx of [-0.125, -0.190]) {
    addTo(pelvisRig, A.cylGeo, brassMat, [0.058, 0.118, 0.058], [cx, 0.065, -0.242]);
    addTo(pelvisRig, A.cylGeo, darkMaterial, [0.064, 0.022, 0.064], [cx, 0.102, -0.242]);
  }

  // =========================================================================
  // 2) MASSIVE HYDRAULIC ARMORED JUGGERNAUT LEGS (CHILDREN OF pelvisRig!)
  //    Exact ground check: 0.880 - 0.020 - 0.405 - 0.375 - 0.080 = 0.000!
  // =========================================================================
  const knees = [];
  const feet = [];
  for (const side of [-1, 1]) {
    // side = -1 -> RIGHT LEG (-X); side = +1 -> LEFT LEG (+X)
    const legRig = makeRig(pelvisRig, side < 0 ? "e05-right-leg" : "e05-left-leg", [side * 0.175, -0.020, 0]);
    parts.legs.push(legRig);

    // Massive hip socket + thick sculpted iron thigh + bolted front quad armor plate!
    addTo(legRig, A.sphereGeo, gaiterMat, [0.268, 0.268, 0.268], [0, -0.010, 0]);
    addTo(legRig, A.thighLathe, bodyMaterial, [1, 1, 1], [0, 0, 0]);
    addTo(legRig, A.thighPlateGeo, accentMaterial, [1, 1, 1], [0, -0.180, 0.130], [0.05, 0, 0]);
    // Heavy bolted steel leg-brace strap rings
    addTo(legRig, A.torusGeo, darkMaterial, [0.290, 0.308, 0.095], [0, -0.125, 0], [Math.PI / 2, 0, 0]);
    addTo(legRig, A.torusGeo, darkMaterial, [0.265, 0.284, 0.090], [0, -0.275, 0], [Math.PI / 2, 0, 0]);
    // External heavy pneumatic femur hydraulic piston strut on outer thigh!
    addTo(legRig, A.cylGeo, darkMaterial, [0.058, 0.195, 0.058], [side * 0.148, -0.115, -0.015], [0, 0, -side * 0.04]);
    addTo(legRig, A.cylGeo, steelMat, [0.034, 0.225, 0.034], [side * 0.144, -0.275, -0.015], [0, 0, -side * 0.04]);
    addTo(legRig, A.cylGeo, brassMat, [0.068, 0.032, 0.068], [side * 0.148, -0.205, -0.015]);

    // ARTICULATED JUGGERNAUT KNEE JOINT + BRUTAL CAST-IRON KNEE RAM!
    const kneeRig = makeRig(legRig, side < 0 ? "e05-right-knee" : "e05-left-knee", [0, -0.405, 0]);
    knees.push(kneeRig);

    addTo(kneeRig, A.sphereGeo, gaiterMat, [0.224, 0.224, 0.224], [0, 0, 0]);
    addBellows(kneeRig, gaiterMat, [0, 0, 0], 0.112, 3, 0.024);
    addTo(kneeRig, A.cylGeo, steelMat, [0.058, 0.245, 0.058], [0, 0, 0], [0, 0, Math.PI / 2]);
    addTo(kneeRig, A.cylGeo, brassMat, [0.072, 0.262, 0.072], [0, 0, 0], [0, 0, Math.PI / 2]);
    // Heavy cast-iron angled knee ram + bolted central bumper rib
    addTo(kneeRig, A.kneeRamGeo, darkMaterial, [1, 1, 1], [0, 0.006, 0.112], [-0.08, 0, 0]);
    addTo(kneeRig, A.rBoxGeo, accentMaterial, [0.105, 0.064, 0.032], [0, 0.010, 0.138], [-0.08, 0, 0]);

    // Massive riveted iron shin greave + twin rear heavy hydraulic Achilles shocks!
    addTo(kneeRig, A.shinLathe, bodyMaterial, [1, 1, 1], [0, 0, -0.005]);
    addTo(kneeRig, A.shinPlateGeo, accentMaterial, [1, 1, 1], [0, -0.195, 0.112], [0.04, 0, 0]);
    addTo(kneeRig, A.rBoxGeo, darkMaterial, [0.082, 0.155, 0.042], [0, -0.195, 0.134], [0.04, 0, 0]);
    addTo(kneeRig, A.torusGeo, brassMat, [0.220, 0.232, 0.075], [0, -0.305, -0.004], [Math.PI / 2, 0, 0]);
    for (const px of [-0.044, 0.044]) {
      addTo(kneeRig, A.cylGeo, darkMaterial, [0.042, 0.17, 0.042], [px, -0.120, -0.126], [0.08, 0, 0]);
      addTo(kneeRig, A.cylGeo, steelMat, [0.026, 0.22, 0.026], [px, -0.245, -0.114], [0.08, 0, 0]);
    }

    // OVERSIZED WEIGHTED MAGNETIC FOUNDRY BOOTS (sole bottom EXACTLY y = -0.080 -> world y = 0.000!)
    const footRig = makeRig(kneeRig, side < 0 ? "e05-right-foot" : "e05-left-foot", [0, -0.375, 0]);
    feet.push(footRig);

    addBellows(footRig, gaiterMat, [0, 0.018, -0.004], 0.092, 2, 0.018);
    addTo(footRig, A.rBoxGeo, bodyMaterial, [0.184, 0.074, 0.192], [0, -0.012, -0.006]);
    addTo(footRig, A.rBoxGeo, darkMaterial, [0.196, 0.078, 0.335], [0, -0.038, 0.068]);
    // Reinforced steel-plated boot toe dome + bolted iron instep guard + heavy heel claw
    addTo(footRig, A.toeCapGeo, accentMaterial, [1, 1, 1], [0, -0.062, 0.156]);
    addTo(footRig, A.rBoxGeo, steelMat, [0.152, 0.026, 0.084], [0, -0.006, 0.106], [0.34, 0, 0]);
    addTo(footRig, A.rBoxGeo, steelMat, [0.198, 0.050, 0.088], [0, -0.038, -0.066]);
    // Thick magnetic iron-lugged sole (bottom EXACTLY y = -0.080!)
    addTo(footRig, A.rBoxGeo, gaiterMat, [0.206, 0.028, 0.352], [0, -0.064, 0.068]);
    for (const tz of [-0.072, -0.018, 0.038, 0.092, 0.146, 0.198]) {
      addTo(footRig, A.rBoxGeo, darkMaterial, [0.210, 0.012, 0.028], [0, -0.074, tz]);
    }
  }

  // =========================================================================
  // 3) HULKING BOILER-PLATE TORSO, RECESSED IRON FIREBOX & TWIN EXHAUST PACK
  //    Child of pelvisRig overlapping deeply into waist -> ONE UNIFIED BODY!
  // =========================================================================
  const upperTorsoRig = makeRig(pelvisRig, "e05-upper-torso", [0, 0.155, 0]);

  addTo(upperTorsoRig, A.torsoLathe, bodyMaterial, [1, 1, 1], [0, 0, 0]);
  // Massive bolted sloped boiler-plate breastplate
  addTo(upperTorsoRig, A.breastplateGeo, accentMaterial, [1, 1, 1], [0, 0.305, 0.188], [0.08, 0, 0]);

  // Heavy forged shoulder yoke plates, riveted iron straps & bolted rib armor
  for (const side of [-1, 1]) {
    addTo(upperTorsoRig, A.rBoxGeo, bodyMaterial, [0.135, 0.064, 0.335], [side * 0.210, 0.510, 0.005], [-0.06, 0, side * 0.20]);
    addTo(upperTorsoRig, A.rBoxGeo, darkMaterial, [0.056, 0.370, 0.038], [side * 0.198, 0.295, 0.236], [0.08, 0, 0]);
    // Oversized brass boiler bolts anchoring the breastplate straps
    addTo(upperTorsoRig, A.cylGeo, brassMat, [0.044, 0.032, 0.044], [side * 0.198, 0.435, 0.258], [Math.PI / 2, 0, 0]);
    addTo(upperTorsoRig, A.cylGeo, brassMat, [0.044, 0.032, 0.044], [side * 0.198, 0.165, 0.242], [Math.PI / 2, 0, 0]);
    // Heavy sloped side rib boiler-plates
    addTo(upperTorsoRig, A.rBoxGeo, bodyMaterial, [0.088, 0.255, 0.280], [side * 0.300, 0.235, 0.010], [0, 0, side * 0.05]);
  }

  // RECESSED CAST-IRON CHEST FIREBOX GRATE (cleanly proud of breastplate — ZERO Z-clipping!)
  const furnaceFrame = makeRig(upperTorsoRig, "e05-furnace-box", [0, 0.312, 0.282], [0.08, 0, 0]);
  addTo(furnaceFrame, A.rBoxGeo, darkMaterial, [0.225, 0.175, 0.056], [0, 0, 0]);
  addTo(furnaceFrame, A.rBoxGeo, brassMat, [0.196, 0.146, 0.022], [0, 0, 0.022]);
  // Deeply recessed smoldering firebox core (small realistic glowing coals INSIDE the dark grate!)
  const furnace = addTo(furnaceFrame, A.rBoxGeo, emberMat, [0.152, 0.106, 0.016], [0, 0, 0.028]);
  parts.glows.push(furnace);
  // 4 thick vertical cast-iron furnace grate bars + horizontal latch bar shielding the firebox!
  for (const gx of [-0.056, -0.019, 0.019, 0.056]) {
    addTo(furnaceFrame, A.rBoxGeo, darkMaterial, [0.016, 0.128, 0.024], [gx, 0, 0.040]);
  }
  addTo(furnaceFrame, A.rBoxGeo, steelMat, [0.185, 0.020, 0.026], [0, 0, 0.044]);
  // Brass boiler pressure dial gauge mounted beside upper-left chest (+X)
  addTo(upperTorsoRig, A.cylGeo, brassMat, [0.068, 0.032, 0.068], [0.135, 0.445, 0.242], [Math.PI / 2 - 0.12, 0, 0]);
  addTo(upperTorsoRig, A.cylGeo, steelMat, [0.048, 0.036, 0.048], [0.135, 0.445, 0.244], [Math.PI / 2 - 0.12, 0, 0]);

  // Heavy diagonal iron chain draped tightly across chest + forged iron roll-cage arching behind collar!
  addTo(upperTorsoRig, A.chestChainGeo, darkMaterial, [1, 1, 1], [0, 0, 0]);
  addTo(upperTorsoRig, A.rollCageGeo, darkMaterial, [1, 1, 1], [0, 0, 0]);

  // MASSIVE RIVETED IRON GORGET COLLAR + HEAVY NECK SHROUD (ZERO STICK NECK!)
  addTo(upperTorsoRig, A.cylGeo, accentMaterial, [0.405, 0.095, 0.375], [0, 0.545, 0.010]);
  addTo(upperTorsoRig, A.torusGeo, darkMaterial, [0.385, 0.355, 0.18], [0, 0.585, 0.010], [Math.PI / 2 + 0.08, 0, 0]);
  addTo(upperTorsoRig, A.cylGeo, gaiterMat, [0.255, 0.160, 0.245], [0, 0.612, 0.016]);
  addBellows(upperTorsoRig, gaiterMat, [0, 0.610, 0.016], 0.128, 3, 0.022);

  // MASSIVE DIESEL / STEAM FURNACE BACKPACK + TWIN ANGLED SMOKESTACKS WITH HINGED RAIN-FLAPPER CAPS!
  const backPack = makeRig(upperTorsoRig, "e05-furnace-pack", [0, 0.310, -0.255]);
  // Main horizontal & vertical riveted cylindrical boiler drum fused solidly to backplate!
  addTo(backPack, A.rBoxGeo, darkMaterial, [0.420, 0.440, 0.185], [0, 0.010, -0.055]);
  addTo(backPack, A.cylGeo, bodyMaterial, [0.250, 0.390, 0.215], [0, 0.025, -0.105], [0, 0, Math.PI / 2]);
  addTo(backPack, A.cylGeo, accentMaterial, [0.262, 0.042, 0.228], [-0.115, 0.025, -0.105], [0, 0, Math.PI / 2]);
  addTo(backPack, A.cylGeo, accentMaterial, [0.262, 0.042, 0.228], [0.115, 0.025, -0.105], [0, 0, Math.PI / 2]);
  // Heavy iron vent louvers + brass steam shutoff valve wheel on back center!
  for (let i = 0; i < 4; i += 1) {
    addTo(backPack, A.rBoxGeo, steelMat, [0.195, 0.016, 0.028], [0, -0.125 - i * 0.028, -0.165]);
  }
  addTo(backPack, A.torusGeo, brassMat, [0.115, 0.115, 0.08], [0, 0.030, -0.218]);
  addTo(backPack, A.rBoxGeo, brassMat, [0.105, 0.016, 0.016], [0, 0.030, -0.218]);
  addTo(backPack, A.rBoxGeo, brassMat, [0.016, 0.105, 0.016], [0, 0.030, -0.218]);

  const exhaustFlaps = [];
  for (const side of [-1, 1]) {
    // Tightly routed copper-iron steam pipes curving into lower back
    addTo(upperTorsoRig, A.steamPipeGeo, brassMat, [side, 1, 1], [0, 0, 0]);
    // Heavy twin angled iron exhaust smokestacks with heat-shield rings!
    const stackRig = makeRig(backPack, side < 0 ? "e05-stack-r" : "e05-stack-l", [side * 0.185, 0.205, -0.075], [-0.14, 0, -side * 0.12]);
    addTo(stackRig, A.cylGeo, darkMaterial, [0.088, 0.420, 0.088], [0, 0.175, 0]);
    addTo(stackRig, A.cylGeo, accentMaterial, [0.110, 0.175, 0.110], [0, 0.185, 0]); // perforated rust heat-shield wrap
    addTo(stackRig, A.torusGeo, brassMat, [0.118, 0.118, 0.08], [0, 0.275, 0], [Math.PI / 2, 0, 0]);
    addTo(stackRig, A.torusGeo, brassMat, [0.118, 0.118, 0.08], [0, 0.095, 0], [Math.PI / 2, 0, 0]);
    // Articulated hinged exhaust rain-flapper cap (clacks open during march & Charge!)
    const flapRig = makeRig(stackRig, side < 0 ? "e05-flap-r" : "e05-flap-l", [0, 0.390, -0.044], [-0.18, 0, 0]);
    addTo(flapRig, A.cylGeo, steelMat, [0.102, 0.016, 0.102], [0, 0.006, 0.044]);
    exhaustFlaps.push(flapRig);
  }

  // =========================================================================
  // 4) INTIMIDATING WELDED JUGGERNAUT HELMET (ALL MESHES TAGGED "head"!)
  //    Heavy forged sallet/welder-knight dome seated low inside iron gorget!
  // =========================================================================
  const headRig = makeRig(upperTorsoRig, "e05-head", [0, 0.678, 0.025]);
  parts.head = headRig;

  // Main forged cast-iron helmet dome + heavy overhanging riveted brow plate
  addTo(headRig, A.helmetDomeGeo, bodyMaterial, [1, 1, 1], [0, 0.010, -0.010], [0, 0, 0], "head");
  addTo(headRig, A.helmetBrowGeo, accentMaterial, [1, 1, 1], [0, 0.022, -0.002], [0.14, 0, 0], "head");
  // Forged central iron weld-ridge crest along crown (industrial knight silhouette — ZERO silly horns!)
  addTo(headRig, A.rBoxGeo, darkMaterial, [0.042, 0.036, 0.255], [0, 0.165, -0.018], [0.08, 0, 0], "head");
  addTo(headRig, A.rBoxGeo, steelMat, [0.018, 0.018, 0.220], [0, 0.182, -0.018], [0.08, 0, 0], "head");

  // Deeply shadowed armored furnace-visor eye-slit with heavy vertical reinforcement bars!
  addTo(headRig, A.rBoxGeo, darkMaterial, [0.255, 0.082, 0.072], [0, 0.005, 0.142], [0, 0, 0], "head");
  addTo(headRig, A.rBoxGeo, accentMaterial, [0.268, 0.034, 0.082], [0, 0.056, 0.148], [0.22, 0, 0], "head"); // fierce armored brow visor
  // Narrow subtle recessed amber optic glint tucked deep behind iron visor bars (ZERO neon glow bar!)
  const visor = addTo(headRig, A.rBoxGeo, opticSlitMat, [0.185, 0.016, 0.014], [0, 0.008, 0.172], [0, 0, 0], "head");
  parts.glows.push(visor);
  for (const bx of [-0.068, 0.0, 0.068]) {
    addTo(headRig, A.rBoxGeo, steelMat, [0.014, 0.056, 0.022], [bx, 0.006, 0.180], [0, 0, 0], "head");
  }

  // Heavy bolted industrial respirator jaw mask + twin side particulate filter canisters!
  addTo(headRig, A.jawMaskGeo, bodyMaterial, [1, 1, 1], [0, -0.072, 0.125], [0.16, 0, 0], "head");
  addTo(headRig, A.rBoxGeo, darkMaterial, [0.115, 0.055, 0.038], [0, -0.080, 0.168], [0.18, 0, 0], "head");
  for (let i = 0; i < 3; i += 1) {
    addTo(headRig, A.rBoxGeo, steelMat, [0.092, 0.008, 0.016], [0, -0.064 - i * 0.014, 0.184], [0.18, 0, 0], "head");
  }
  // Smooth lower helmet neck seal sitting deep inside gorget -> ZERO floating gap!
  addTo(headRig, A.cylGeo, darkMaterial, [0.258, 0.084, 0.255], [0, -0.110, -0.008], [0, 0, 0], "head");
  for (const side of [-1, 1]) {
    // Side armored cheek plates + brass bolted ear-valve caps + industrial filter pods!
    addTo(headRig, A.rBoxGeo, accentMaterial, [0.055, 0.086, 0.125], [side * 0.136, -0.058, 0.058], [0.10, side * 0.34, 0], "head");
    addTo(headRig, A.cylGeo, darkMaterial, [0.092, 0.048, 0.092], [side * 0.168, -0.008, -0.012], [0, 0, Math.PI / 2], "head");
    addTo(headRig, A.cylGeo, brassMat, [0.058, 0.054, 0.058], [side * 0.175, -0.008, -0.012], [0, 0, Math.PI / 2], "head");
    addTo(headRig, A.cylGeo, darkMaterial, [0.062, 0.058, 0.062], [side * 0.092, -0.092, 0.162], [Math.PI / 2 + 0.18, side * 0.42, 0], "head");
    addTo(headRig, A.torusGeo, brassMat, [0.064, 0.064, 0.04], [side * 0.104, -0.098, 0.184], [0.18, side * 0.42, 0], "head");
  }

  // =========================================================================
  // 5) HEAVY ASYMMETRICAL ARMS: LEFT TOWER SHIELD (+X) & RIGHT CLEAVER (-X)!
  // =========================================================================
  const UPPER_ARM_LEN = 0.315;
  const FORE_ARM_LEN = 0.285;
  const elbows = [];
  const hands = [];

  // Index 0 = RIGHT CLEAVER ARM (-X); Index 1 = LEFT SHIELD ARM (+X)
  for (const side of [-1, 1]) {
    const isRight = side < 0;
    const shoulderRig = makeRig(upperTorsoRig, isRight ? "e05-cleaver-arm" : "e05-shield-arm", [side * 0.352, 0.435, isRight ? 0.012 : 0.022]);
    shoulderRig.rotation.order = "YXZ";
    parts.arms.push(shoulderRig);

    // Massive seamless nested shoulder joint + heavy boiler-plate pauldron (shield side slightly broader!)
    addTo(shoulderRig, A.sphereGeo, gaiterMat, [0.220, 0.220, 0.220], [-side * 0.018, 0.002, 0]);
    addTo(shoulderRig, A.torusGeo, darkMaterial, [0.214, 0.214, 0.12], [-side * 0.026, 0.004, 0], [0, Math.PI / 2, 0]);
    addBellows(shoulderRig, gaiterMat, [side * 0.006, -0.048, 0], 0.098, 3, 0.022);
    const pScale = isRight ? [1.0, 1.0, 1.0] : [1.14, 1.08, 1.12];
    addTo(shoulderRig, A.heavyPauldronGeo, isRight ? accentMaterial : bodyMaterial, pScale, [side * 0.012, 0.016, 0], [0, 0, -side * 0.34]);
    // Welded iron reinforcement bumper bar & brass bolts across pauldron!
    addTo(shoulderRig, A.rBoxGeo, darkMaterial, [0.068, 0.145, 0.175], [side * 0.088, -0.098, 0], [0, 0, -side * 0.10]);
    addTo(shoulderRig, A.rBoxGeo, steelMat, [0.074, 0.026, 0.185], [side * 0.092, -0.070, 0], [0, 0, -side * 0.10]);
    addTo(shoulderRig, A.cylGeo, brassMat, [0.036, 0.030, 0.036], [side * 0.126, -0.118, 0.055], [0, 0, Math.PI / 2]);
    addTo(shoulderRig, A.cylGeo, brassMat, [0.036, 0.030, 0.036], [side * 0.126, -0.118, -0.055], [0, 0, Math.PI / 2]);

    // Thick armored hydraulic upper arm + external steel triceps piston
    addTo(shoulderRig, A.upperArmLathe, bodyMaterial, [1, 1, 1], [0, 0, 0]);
    addTo(shoulderRig, A.cylGeo, steelMat, [0.032, 0.235, 0.032], [0, -0.158, -0.102]);

    // Articulated Heavy Iron Elbow Joint + Cast-Iron Elbow Bumper!
    const elbowRig = makeRig(shoulderRig, isRight ? "e05-cleaver-elbow" : "e05-shield-elbow", [0, -UPPER_ARM_LEN, 0]);
    elbowRig.rotation.order = "YXZ";
    elbows.push(elbowRig);

    addTo(elbowRig, A.sphereGeo, gaiterMat, [0.184, 0.184, 0.184], [0, 0, 0]);
    addBellows(elbowRig, gaiterMat, [0, 0, 0], 0.090, 3, 0.020);
    addTo(elbowRig, A.cylGeo, brassMat, [0.052, 0.205, 0.052], [0, 0, 0], [0, 0, Math.PI / 2]);
    addTo(elbowRig, A.rBoxGeo, darkMaterial, [0.112, 0.124, 0.056], [0, -0.008, -0.078], [0.14, 0, 0]);

    // Massive riveted armored forearm vambrace + heavy iron wrist cuff
    addTo(elbowRig, A.forearmLathe, isRight ? bodyMaterial : accentMaterial, [1, 1, 1], [0, 0, 0]);
    addTo(elbowRig, A.rBoxGeo, isRight ? accentMaterial : darkMaterial, [0.068, 0.185, 0.112], [side * 0.062, -0.140, -0.008], [0, 0, -side * 0.06]);
    addTo(elbowRig, A.cylGeo, brassMat, [0.150, 0.036, 0.150], [0, -FORE_ARM_LEN + 0.024, 0]);

    // Heavy 5-Finger Forged-Iron Crusher Gauntlet at exact end of forearm!
    const handRig = makeRig(elbowRig, isRight ? "e05-cleaver-hand" : "e05-shield-hand", [0, -FORE_ARM_LEN, 0]);
    hands.push(handRig);
    addTo(handRig, A.rBoxGeo, darkMaterial, [0.102, 0.100, 0.068], [0, -0.034, 0]);
    addTo(handRig, A.rBoxGeo, steelMat, [0.096, 0.056, 0.036], [side * 0.005, -0.028, -0.026]);
    addTo(handRig, A.capGeo, darkMaterial, [0.036, 0.052, 0.036], [-side * 0.044, -0.052, 0.026], [-0.48, 0, side * 0.34]);
    for (let f = 0; f < 4; f += 1) {
      addTo(handRig, A.capGeo, darkMaterial, [0.026, 0.056, 0.026], [-0.032 + f * 0.021, -0.086, 0.020], [-0.66, 0, 0]);
    }
  }

  // =========================================================================
  // 6) MASSIVE CURVED WELDED FOUNDRY TOWER SHIELD (SOLIDLY MOUNTED ON LEFT ARM!)
  //    Interior handle gripped inside left gauntlet + steel forearm clamp cuffs!
  // =========================================================================
  const leftElbow = elbows[1]; // side = +1 (+X)
  // Oriented with rx = +PI/2 so when left elbow bends ~90° forward, shield stands DEAD VERTICAL facing forward!
  const shieldRig = makeRig(leftElbow, "e05-tower-shield", [0.055, -0.265, 0.020], [Math.PI * 0.5, 0, 0]);
  shieldRig.rotation.order = "YXZ";

  // Heavy interior forged-iron grip handle (DEAD-CENTER inside left gauntlet!) + bolted forearm clamp cradle!
  addTo(shieldRig, A.cylGeo, steelMat, [0.038, 0.165, 0.038], [-0.055, -0.020, -0.068]); // vertical grip bar in left palm
  addTo(shieldRig, A.rBoxGeo, darkMaterial, [0.050, 0.048, 0.115], [-0.055, 0.060, -0.032]); // upper handle strut
  addTo(shieldRig, A.rBoxGeo, darkMaterial, [0.050, 0.048, 0.115], [-0.055, -0.100, -0.032]); // lower handle strut
  addTo(shieldRig, A.rBoxGeo, darkMaterial, [0.135, 0.075, 0.135], [-0.055, -0.020, -0.135]); // steel forearm clamp bracket

  // Massive curved double-sided boiler-plate Tower Shield shell!
  const shieldMesh = addTo(shieldRig, A.shieldGeo, shieldFaceMat, [1, 1, 1], [0, 0.020, 0.020], [0, 0, 0], "e05-tower-shield");
  // Heavy welded perimeter iron ramming ribs + bolted corner gusset plates + iron horizontal ram bars!
  addTo(shieldRig, A.rBoxGeo, darkMaterial, [0.545, 0.078, 0.062], [0, 0.435, 0.062]); // top armored crown beam
  addTo(shieldRig, A.rBoxGeo, darkMaterial, [0.475, 0.088, 0.068], [0, -0.395, 0.058]); // bottom breaching ram wedge
  addTo(shieldRig, A.rBoxGeo, steelMat, [0.445, 0.024, 0.078], [0, -0.435, 0.064]); // scraped steel lower ram edge
  // Horizontal heavy steel battering-ram I-beams bolted across outer face (NO neon core!)
  addTo(shieldRig, A.rBoxGeo, accentMaterial, [0.510, 0.088, 0.046], [0, 0.175, 0.110]);
  addTo(shieldRig, A.rBoxGeo, darkMaterial, [0.485, 0.042, 0.058], [0, 0.175, 0.122]);
  addTo(shieldRig, A.rBoxGeo, accentMaterial, [0.495, 0.084, 0.046], [0, -0.185, 0.106]);
  addTo(shieldRig, A.rBoxGeo, darkMaterial, [0.470, 0.040, 0.056], [0, -0.185, 0.118]);
  // Narrow armored armored-glass/iron-barred breaching viewport slit near upper third!
  addTo(shieldRig, A.rBoxGeo, darkMaterial, [0.275, 0.082, 0.042], [0, 0.305, 0.112]);
  for (const vx of [-0.085, 0.0, 0.085]) {
    addTo(shieldRig, A.rBoxGeo, steelMat, [0.016, 0.070, 0.052], [vx, 0.305, 0.118]);
  }
  // Forged brass bolts & side armored flange plates
  for (const sx of [-1, 1]) {
    addTo(shieldRig, A.rBoxGeo, bodyMaterial, [0.065, 0.785, 0.052], [sx * 0.255, 0.020, 0.025], [0, -sx * 0.38, 0]);
    for (const by of [-0.185, 0.175]) {
      addTo(shieldRig, A.cylGeo, brassMat, [0.044, 0.036, 0.044], [sx * 0.195, by, 0.132], [Math.PI / 2, 0, 0]);
    }
  }

  // =========================================================================
  // 7) BRUTAL INDUSTRIAL FORGED-STEEL TRENCH CLEAVER (GRIPPED IN RIGHT FIST!)
  //    Handle seated DEAD-CENTER inside right gauntlet; sharp steel edge faces -Y!
  // =========================================================================
  const rightHand = hands[0]; // side = -1 (-X)
  const weaponRig = makeRig(rightHand, "e05-cleaver", [0.004, -0.046, 0.016], [Math.PI * 0.5, 0, 0]);
  weaponRig.rotation.order = "YXZ";
  parts.weapons.push(weaponRig);

  // Heavy leather/cord-wrapped steel haft + brass counterweight pommel + forged knuckle-bow guard!
  addTo(weaponRig, A.cylGeo, gaiterMat, [0.048, 0.365, 0.048], [0, 0, 0.010], [Math.PI / 2, 0, 0]);
  addTo(weaponRig, A.cylGeo, brassMat, [0.076, 0.054, 0.076], [0, 0, -0.175], [Math.PI / 2, 0, 0]); // heavy pommel
  addTo(weaponRig, A.rBoxGeo, darkMaterial, [0.060, 0.165, 0.062], [0, -0.018, 0.175]); // heavy forged crossguard bolster
  addTo(weaponRig, A.cylGeo, brassMat, [0.094, 0.050, 0.094], [0, 0, 0.170], [Math.PI / 2, 0, 0]);
  addTo(weaponRig, A.rBoxGeo, darkMaterial, [0.026, 0.024, 0.245], [0, -0.088, 0.030]); // knuckle-bow bar hugging gauntlet!

  // Massive battle-notched forged iron cleaver blade + gleaming raw-steel sharpened lower edge!
  const blade = addTo(weaponRig, A.cleaverBladeGeo, bodyMaterial, [1, 1, 1], [0, 0.005, 0.205], [0, 0, 0], "e05-cleaver-blade");
  addTo(weaponRig, A.cleaverEdgeGeo, steelMat, [1, 1, 1], [0, 0.005, 0.205], [0, 0, 0], "e05-cleaver-edge");
  // Heavy rusted steel spine reinforcement strap + bolted hydraulic shock rod along top spine!
  addTo(weaponRig, A.rBoxGeo, accentMaterial, [0.046, 0.042, 0.565], [0, 0.068, 0.485]);
  addTo(weaponRig, A.cylGeo, steelMat, [0.026, 0.345, 0.026], [0, 0.098, 0.405], [Math.PI / 2, 0, 0]);
  for (const bz of [0.30, 0.45, 0.60, 0.72]) {
    addTo(weaponRig, A.cylGeo, brassMat, [0.036, 0.056, 0.036], [0, 0.066, bz], [0, 0, Math.PI / 2]);
  }

  parts.rustGuard = {
    pelvisRig,
    upperTorsoRig,
    cleaverArm: parts.arms[0],
    cleaverElbow: elbows[0],
    shieldArm: parts.arms[1],
    shieldElbow: elbows[1],
    hands,
    knees,
    feet,
    furnace,
    visor,
    exhaustFlaps,
    shield: shieldRig,
    shieldMesh,
    weapon: weaponRig,
    blade,
  };
}

function signature({ level, base, tone, noise }) {
  tone(base * .7, .18, level, "sawtooth", .45);
  tone(base * .42, .12, level * .6, "square", .36, .08);
  noise(.1, level * .65, .045);
}

export default defineEnemy({
  id: 5,
  name: "Rust Guard",
  slug: "rust-guard",
  stats: { health: 65, damage: 10, speed: 2.4, range: 1.35, cooldown: 1, color: 0x9a6548, scale: 0.9, style: "melee" },
  model: { build: buildModel, builder: "rust-guard", flying: false, surface: "metal", hazardArmor: false },
  sound: { base: 78, wave: "sawtooth", attack: 1.1, recipe: "rust", signature },
  animations: { idleDuration: 3, locomotion: "walk", locomotionDuration: 2.4, attackDuration: 3.2, skillDuration: 2.2, skillMotion: "dash", stunnedDuration: 2.2, deathDuration: 2.4 },
  skill: { name: "Charge", handler: "charge", cooldown: 9, maxRange: 7, requiresLineOfSight: true, color: 0xff7b45, targetDistance: 10, projectile: false },
});
