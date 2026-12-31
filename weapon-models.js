// ============================================================================
// NEON OUTPOST — AAA Procedural Weapon Arsenal, PBR Materials & Tactical Hands
// 11 completely distinct, non-blocky, real-firearm-inspired 3D weapons with:
// - 100% solidly welded scopes/optics/sights (zero floating mounts or gaps)
// - Anatomically wrapped pistol-grip Right Trigger Hand with animated index
//   finger resting directly on each gun's animated curved trigger shoe
// - Naturally angled Left Support Hand & closed ripstop-cordura forearms
// - Unique color & material finishes + studio PMREM reflections
// ============================================================================

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { batchStaticGroup } from "./mesh-batcher.js";

// ============================================================================
// 1. PROCEDURAL PBR TEXTURES & STUDIO PMREM ENVIRONMENT MAP (CACHED ONCE)
// ============================================================================

function makeCanvas(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  draw(ctx, w, h);
  return canvas;
}

function makeTexture(canvas, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createWeaponEnvMap(renderer) {
  if (!renderer) return null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();

    const domeGeo = new THREE.SphereGeometry(20, 24, 16);
    const domeCanvas = makeCanvas(256, 128, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, "#f0f7ff");
      grad.addColorStop(0.28, "#b9d6ee");
      grad.addColorStop(0.48, "#ffe8ca");
      grad.addColorStop(0.54, "#6f7c8c");
      grad.addColorStop(0.80, "#2f3844");
      grad.addColorStop(1.0, "#1d222b");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.96)";
      ctx.fillRect(28, 12, 74, 18);
      ctx.fillStyle = "rgba(255,232,196,0.92)";
      ctx.fillRect(142, 22, 68, 22);
      ctx.fillStyle = "rgba(170,225,255,0.85)";
      ctx.fillRect(88, 38, 42, 16);
    });
    const domeTex = new THREE.CanvasTexture(domeCanvas);
    domeTex.colorSpace = THREE.SRGBColorSpace;
    const domeMat = new THREE.MeshBasicMaterial({ map: domeTex, side: THREE.BackSide });
    envScene.add(new THREE.Mesh(domeGeo, domeMat));

    const rt = pmrem.fromScene(envScene, 0.035);
    domeGeo.dispose();
    domeMat.dispose();
    domeTex.dispose();
    pmrem.dispose();
    return rt.texture;
  } catch {
    return null;
  }
}

function createBrushedMetalTextures() {
  const albedo = makeTexture(makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#c8cfd6";
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 1) {
      const v = 184 + Math.floor((Math.sin(y * 0.87) * 0.5 + Math.cos(y * 2.13) * 0.5) * 16 + ((y * 37) % 21) - 10);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
      ctx.fillRect(0, y, w, 1);
    }
    // Fine CNC horizontal mill lines + subtle burnished edge wear streaks
    for (let i = 0; i < 480; i += 1) {
      const x = (i * 73) % w;
      const y = (i * 41) % h;
      const len = 20 + ((i * 19) % 72);
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.14)" : "rgba(18,24,32,0.13)";
      ctx.fillRect(x, y, len, 1);
    }
    // Subtle micro-pitting & oil sheen variation for authentic forged steel look
    const oil = ctx.createLinearGradient(0, 0, w, h);
    oil.addColorStop(0.0, "rgba(255,255,255,0.06)");
    oil.addColorStop(0.5, "rgba(16,24,34,0.07)");
    oil.addColorStop(1.0, "rgba(255,255,255,0.05)");
    ctx.fillStyle = oil;
    ctx.fillRect(0, 0, w, h);
  }), { repeatX: 2, repeatY: 2, srgb: true });

  const bump = makeTexture(makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 1) {
      const v = 128 + Math.floor(((y * 53) % 35) - 17);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, w, 1);
    }
    for (let i = 0; i < 240; i += 1) {
      const v = i % 2 === 0 ? 158 : 102;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect((i * 89) % w, (i * 47) % h, 18 + (i % 34), 1);
    }
  }), { repeatX: 3, repeatY: 3, srgb: false });

  return { albedo, bump };
}

function createHeatBluedTexture() {
  return makeTexture(makeCanvas(128, 128, (ctx, w, h) => {
    // Authentic thermal barrel tempering gradient: gunmetal -> cobalt -> violet -> burnt bronze-gold!
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.00, "#4c5460");
    g.addColorStop(0.28, "#3e4e72");
    g.addColorStop(0.52, "#5c3f70");
    g.addColorStop(0.74, "#8a623c");
    g.addColorStop(0.90, "#6d5c48");
    g.addColorStop(1.00, "#2f333a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.08)" : "rgba(10,12,18,0.12)";
      ctx.fillRect(0, (i * 17) % h, w, 1.2);
    }
  }), { repeatX: 1, repeatY: 1, srgb: true });
}

function createKnurlBump() {
  return makeTexture(makeCanvas(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#525252";
    ctx.fillRect(0, 0, w, h);
    const step = 8;
    ctx.fillStyle = "#dedede";
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x + step * 0.5, y + 0.8);
        ctx.lineTo(x + step - 0.8, y + step * 0.5);
        ctx.lineTo(x + step * 0.5, y + step - 0.8);
        ctx.lineTo(x + 0.8, y + step * 0.5);
        ctx.closePath();
        ctx.fill();
      }
    }
  }), { repeatX: 4, repeatY: 4, srgb: false });
}

function createMagWindowTexture() {
  return makeTexture(makeCanvas(64, 128, (ctx, w, h) => {
    // Recessed smoked polymer witness window showing gleaming stacked brass cartridges & spring!
    ctx.fillStyle = "#14181e";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#3c4450";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    for (let i = 0; i < 6; i += 1) {
      const y = 12 + i * 16;
      const g = ctx.createLinearGradient(8, y, w - 8, y + 11);
      g.addColorStop(0.0, "#a87e2d");
      g.addColorStop(0.45, "#f0cf72");
      g.addColorStop(0.75, "#c2923c");
      g.addColorStop(1.0, "#755219");
      ctx.fillStyle = g;
      ctx.fillRect(9, y, w - 18, 10);
      // Copper jacketed bullet tip peek on front edge
      ctx.fillStyle = "#c96e3b";
      ctx.fillRect(w - 18, y + 1, 9, 8);
    }
    // Red-orange high-vis magazine follower mark at bottom
    ctx.fillStyle = "#e85d22";
    ctx.fillRect(10, h - 18, w - 20, 8);
  }), { repeatX: 1, repeatY: 1, srgb: true });
}

function createOrdnanceStampTexture() {
  return makeTexture(makeCanvas(256, 64, (ctx, w, h) => {
    ctx.fillStyle = "#1d222a";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(185,205,220,0.45)";
    ctx.lineWidth = 2;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = "#d8e4ee";
    ctx.font = "900 18px monospace";
    ctx.fillText("VGD-ARMORY // MK-IV", 12, 26);
    ctx.fillStyle = "#92a4b6";
    ctx.font = "700 13px monospace";
    ctx.fillText("SN-04928  SAFE  SEMI  AUTO", 12, 48);
    // Tiny mil-spec DataMatrix / QR square
    ctx.fillStyle = "#dce6ef";
    for (let r = 0; r < 5; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        if ((r * 3 + c * 5) % 2 === 0) ctx.fillRect(w - 32 + c * 4, 14 + r * 4, 3, 3);
      }
    }
  }), { repeatX: 1, repeatY: 1, srgb: true });
}

function createCapacitorGaugeTexture() {
  return makeTexture(makeCanvas(192, 64, (ctx, w, h) => {
    ctx.fillStyle = "#08121a";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#e89234";
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = "#ffb84d";
    ctx.font = "900 20px monospace";
    ctx.fillText("880 kJ", 12, 28);
    ctx.fillStyle = "#43f4d0";
    ctx.font = "700 11px monospace";
    ctx.fillText("COIL READY", 104, 24);
    for (let i = 0; i < 10; i += 1) {
      ctx.fillStyle = i < 8 ? "#ffb84d" : "#ff5238";
      ctx.fillRect(12 + i * 17, 38, 12, 14);
    }
  }), { repeatX: 1, repeatY: 1, srgb: true });
}

function createWoodTextures({ base, mid, dark, hi, seed = 1 }) {
  const albedo = makeTexture(makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 1) {
      for (let band = 0; band < 3; band += 1) {
        const wave = Math.sin(y * 0.08 + band * 1.9 + seed) * 20 + Math.sin(y * 0.22 + seed * 3) * 8;
        const grain = Math.sin((y + wave) * (0.36 + band * 0.14));
        if (grain > 0.30) {
          ctx.fillStyle = dark;
          ctx.globalAlpha = 0.32 * (grain - 0.30);
          ctx.fillRect(0, y, w, 1.5);
        } else if (grain < -0.40) {
          ctx.fillStyle = hi;
          ctx.globalAlpha = 0.26 * (-grain - 0.40);
          ctx.fillRect(0, y, w, 1.3);
        }
      }
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 460; i += 1) {
      const x = (i * 67 + seed * 29) % w;
      const y = (i * 29 + seed * 17) % h;
      const len = 18 + ((i * 23) % 54);
      ctx.fillStyle = i % 3 === 0 ? mid : dark;
      ctx.globalAlpha = i % 3 === 0 ? 0.20 : 0.24;
      ctx.fillRect(x, y, len, 1.3);
    }
    ctx.globalAlpha = 1;
  }), { repeatX: 2.2, repeatY: 1.6, srgb: true });

  const bump = makeTexture(makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i += 1) {
      const x = (i * 59 + seed * 13) % w;
      const y = (i * 31 + seed * 7) % h;
      const len = 16 + ((i * 17) % 44);
      const v = i % 2 === 0 ? 96 : 154;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, len, 1.4);
    }
  }), { repeatX: 2.2, repeatY: 1.6, srgb: false });

  return { albedo, bump };
}

function createCarbonTextures() {
  const albedo = makeTexture(makeCanvas(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#22262d";
    ctx.fillRect(0, 0, w, h);
    const cell = 8;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        const diag = ((x / cell) + (y / cell)) % 2 === 0;
        const grad = ctx.createLinearGradient(x, y, x + cell, y + cell);
        if (diag) {
          grad.addColorStop(0, "#3e4552");
          grad.addColorStop(0.5, "#272d36");
          grad.addColorStop(1, "#181b21");
        } else {
          grad.addColorStop(0, "#1c2026");
          grad.addColorStop(0.5, "#363c48");
          grad.addColorStop(1, "#22262e");
        }
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, cell - 0.5, cell - 0.5);
      }
    }
  }), { repeatX: 5, repeatY: 5, srgb: true });

  const bump = makeTexture(makeCanvas(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#767676";
    ctx.fillRect(0, 0, w, h);
    const cell = 8;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        const diag = ((x / cell) + (y / cell)) % 2 === 0;
        ctx.fillStyle = diag ? "#a6a6a6" : "#5a5a5a";
        ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
      }
    }
  }), { repeatX: 5, repeatY: 5, srgb: false });

  return { albedo, bump };
}

function createFabricTextures() {
  // Pearl-white quilted NASA Ortho-Fabric thermal space-suit sleeve weave (matches 3P Astronaut 1:1!)
  const albedo = makeTexture(makeCanvas(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#e4e9ef";
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 6) {
      ctx.fillStyle = y % 12 === 0 ? "rgba(255,255,255,0.22)" : "rgba(38,52,68,0.07)";
      ctx.fillRect(0, y, w, 1);
    }
    for (let x = 0; x < w; x += 6) {
      ctx.fillStyle = x % 12 === 0 ? "rgba(255,255,255,0.18)" : "rgba(38,52,68,0.06)";
      ctx.fillRect(x, 0, 1, h);
    }
    const band = 32;
    for (let y = 0; y < h; y += band) {
      const g = ctx.createLinearGradient(0, y, 0, y + band);
      g.addColorStop(0.0, "rgba(35,48,66,0.18)");
      g.addColorStop(0.18, "rgba(255,255,255,0.20)");
      g.addColorStop(0.85, "rgba(35,48,66,0.10)");
      g.addColorStop(1.0, "rgba(28,38,52,0.22)");
      ctx.fillStyle = g;
      ctx.fillRect(0, y, w, band);
    }
  }), { repeatX: 2, repeatY: 3, srgb: true });
  return { albedo };
}

function createStippleBump() {
  return makeTexture(makeCanvas(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#666666";
    ctx.fillRect(0, 0, w, h);
    const step = 8;
    ctx.fillStyle = "#bcbcbc";
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const ox = ((y / step) % 2) * (step * 0.5);
        ctx.beginPath();
        ctx.moveTo(x + ox, y + 1);
        ctx.lineTo(x + ox + 3, y + 4);
        ctx.lineTo(x + ox, y + 7);
        ctx.lineTo(x + ox - 3, y + 4);
        ctx.closePath();
        ctx.fill();
      }
    }
  }), { repeatX: 4, repeatY: 4, srgb: false });
}

function createHazardTexture() {
  return makeTexture(makeCanvas(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#eab308";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1c1f24";
    for (let i = -h; i < w + h; i += 28) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 14, 0);
      ctx.lineTo(i + 14 - h, h);
      ctx.lineTo(i - h, h);
      ctx.closePath();
      ctx.fill();
    }
  }), { repeatX: 1, repeatY: 1, srgb: true });
}

function createWristHudTex() {
  const tex = new THREE.CanvasTexture(makeCanvas(128, 64, (ctx, w, h) => {
    ctx.fillStyle = "#041620";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#43f4d0";
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.strokeStyle = "rgba(67,244,208,0.48)";
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(28, 32, 16, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(28, 32); ctx.lineTo(40, 21); ctx.stroke();
    ctx.fillStyle = "#43f4d0"; ctx.fillRect(54, 14, 58, 7);
    ctx.fillStyle = "#3d9bff"; ctx.fillRect(54, 27, 46, 7);
    ctx.fillStyle = "#ffb84d"; ctx.fillRect(54, 40, 34, 7);
  }));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGaugeTexture() {
  const tex = new THREE.CanvasTexture(makeCanvas(128, 128, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.fillStyle = "#0e1b24";
    ctx.beginPath(); ctx.arc(cx, cy, 60, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#66dcff";
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(cx, cy, 46, Math.PI * 0.75, Math.PI * 2.05); ctx.stroke();
    ctx.strokeStyle = "#ff5566";
    ctx.beginPath(); ctx.arc(cx, cy, 46, Math.PI * 2.05, Math.PI * 2.25); ctx.stroke();
    ctx.strokeStyle = "#eefaff";
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 28, cy - 22); ctx.stroke();
    ctx.fillStyle = "#d9ad54";
    ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.fill();
  }));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMuzzleFlashTexture() {
  const tex = new THREE.CanvasTexture(makeCanvas(256, 256, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.clearRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 118);
    glow.addColorStop(0.0, "rgba(255,255,248,1.0)");
    glow.addColorStop(0.24, "rgba(255,235,175,0.95)");
    glow.addColorStop(0.58, "rgba(255,165,65,0.48)");
    glow.addColorStop(1.0, "rgba(255,110,20,0.0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    const spikes = 6;
    for (let i = 0; i < spikes; i += 1) {
      const a = (i / spikes) * Math.PI * 2 + 0.18;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      const len = i % 2 === 0 ? 120 : 90;
      const wid = i % 2 === 0 ? 25 : 18;
      const sg = ctx.createLinearGradient(0, 0, len, 0);
      sg.addColorStop(0.0, "rgba(255,255,255,0.98)");
      sg.addColorStop(0.35, "rgba(255,220,130,0.80)");
      sg.addColorStop(1.0, "rgba(255,130,30,0.0)");
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(0, -wid * 0.55);
      ctx.quadraticCurveTo(len * 0.55, -wid * 0.25, len, 0);
      ctx.quadraticCurveTo(len * 0.55, wid * 0.25, 0, wid * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMuzzlePlumeTexture() {
  const tex = new THREE.CanvasTexture(makeCanvas(256, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cy = h * 0.5;
    const g = ctx.createLinearGradient(0, cy, w, cy);
    g.addColorStop(0.0, "rgba(255,255,255,1.0)");
    g.addColorStop(0.24, "rgba(255,232,165,0.94)");
    g.addColorStop(0.62, "rgba(255,155,55,0.50)");
    g.addColorStop(1.0, "rgba(255,100,20,0.0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(6, cy - 16);
    ctx.quadraticCurveTo(w * 0.32, cy - 52, w * 0.96, cy);
    ctx.quadraticCurveTo(w * 0.32, cy + 52, 6, cy + 16);
    ctx.closePath();
    ctx.fill();
  }));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHoloReticleTexture(colorHex, style = "eotech") {
  const c = new THREE.Color(colorHex);
  const css = `#${c.getHexString()}`;
  const tex = new THREE.CanvasTexture(makeCanvas(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.strokeStyle = css;
    ctx.fillStyle = css;
    ctx.shadowColor = css;
    ctx.shadowBlur = 7;
    if (style === "dot") {
      ctx.beginPath();
      ctx.arc(cx, cy, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.stroke();
    } else if (style === "chevron") {
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(cx - 14, cy + 10);
      ctx.lineTo(cx, cy - 6);
      ctx.lineTo(cx + 14, cy + 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy + 14, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.arc(cx, cy, 22, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 22, cy + Math.sin(a) * 22);
        ctx.lineTo(cx + Math.cos(a) * 32, cy + Math.sin(a) * 32);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, 4.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSniperScopeTexture() {
  const tex = new THREE.CanvasTexture(makeCanvas(256, 256, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.clearRect(0, 0, w, h);
    const lens = ctx.createRadialGradient(cx, cy, 18, cx, cy, 122);
    lens.addColorStop(0.0, "rgba(185,250,225,0.04)");
    lens.addColorStop(0.78, "rgba(35,115,92,0.12)");
    lens.addColorStop(0.94, "rgba(8,22,18,0.52)");
    lens.addColorStop(1.0, "rgba(5,10,12,0.92)");
    ctx.fillStyle = lens;
    ctx.beginPath();
    ctx.arc(cx, cy, 124, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(10,14,16,0.92)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, cy); ctx.lineTo(w - 10, cy);
    ctx.moveTo(cx, 10); ctx.lineTo(cx, h - 10);
    ctx.stroke();
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(8, cy); ctx.lineTo(cx - 56, cy);
    ctx.moveTo(cx + 56, cy); ctx.lineTo(w - 8, cy);
    ctx.moveTo(cx, cy + 56); ctx.lineTo(cx, h - 8);
    ctx.stroke();
    ctx.fillStyle = "rgba(10,14,16,0.95)";
    for (const d of [-40, -24, 24, 40]) {
      ctx.beginPath(); ctx.arc(cx + d, cy, 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy + d, 2.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = "#ff4757";
    ctx.shadowColor = "#ff4757";
    ctx.shadowBlur = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// 2. GEOMETRY SCULPTING HELPERS & 100% SOLIDLY WELDED REAL-LIFE OPTICS
// ============================================================================

function extrudeSide(pts, width, bevel = 0.008) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const safeBevel = Math.min(bevel, width * 0.42);
  const depth = Math.max(0.004, width - safeBevel * 2);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: safeBevel > 0,
    bevelThickness: safeBevel,
    bevelSize: safeBevel,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geom.translate(0, 0, -depth * 0.5);
  geom.rotateY(Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

function latheForward(profile, radialSegments = 18) {
  const vecs = profile.map(([r, z]) => new THREE.Vector2(Math.max(0.0005, r), z));
  const geom = new THREE.LatheGeometry(vecs, radialSegments);
  geom.rotateX(-Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

function addMesh(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  parent.add(mesh);
  return mesh;
}

function addTube(parent, pts, radius, mat, tubularSegs = 18, radialSegs = 8) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
  const mesh = new THREE.Mesh(geo, mat);
  parent.add(mesh);
  return mesh;
}

function addPicatinnyRail(parent, y, zRear, zFront, width, mat, slotStep = 0.025) {
  const len = Math.abs(zRear - zFront);
  const midZ = (zRear + zFront) * 0.5;
  addMesh(parent, new RoundedBoxGeometry(width, 0.009, len, 1, 0.002), mat, 0, y, midZ);
  const count = Math.min(16, Math.max(2, Math.floor(len / slotStep)));
  const lugGeo = new THREE.BoxGeometry(width * 1.06, 0.0055, slotStep * 0.46);
  for (let i = 0; i < count; i += 1) {
    const z = zRear - (i + 0.5) * (len / count);
    addMesh(parent, lugGeo, mat, 0, y + 0.0058, z);
  }
}

/**
 * Builds the trigger guard loop AND returns an animated `triggerPivot` Group
 * pivoted right at the trigger's top hinge pin so shooting physically pulls
 * the curved trigger shoe rearward!
 */
function addTriggerAssembly(parent, zPos, yPos, guardMat, triggerMat) {
  // Smooth continuous trigger guard welded cleanly into receiver bottom & pistol grip front-strap
  addTube(parent, [
    [0, yPos + 0.008, zPos - 0.044],
    [0, yPos - 0.036, zPos - 0.030],
    [0, yPos - 0.042, zPos + 0.006],
    [0, yPos - 0.020, zPos + 0.038],
  ], 0.0044, guardMat, 14, 6);

  // Pivoting animated trigger shoe
  const triggerPivot = new THREE.Group();
  triggerPivot.position.set(0, yPos + 0.004, zPos + 0.002);
  parent.add(triggerPivot);
  addTube(triggerPivot, [
    [0, 0.0, 0.0],
    [0, -0.016, -0.005],
    [0, -0.031, 0.006],
  ], 0.0042, triggerMat, 8, 6);
  return triggerPivot;
}

function addReceiverControls(parent, xLeft, yMid, zRear, pinMat, leverMat, recessMat) {
  // Countersunk receiver takedown & pivot pins with recessed center dimples
  for (const zp of [zRear - 0.02, zRear - 0.17]) {
    addMesh(parent, new THREE.CylinderGeometry(0.0056, 0.0056, 0.006, 12), pinMat, xLeft, yMid - 0.018, zp, 0, 0, Math.PI / 2);
    addMesh(parent, new THREE.CylinderGeometry(0.0026, 0.0026, 0.007, 8), recessMat, xLeft, yMid - 0.018, zp, 0, 0, Math.PI / 2);
  }
  // Ambidextrous 3-position fire selector drum + sculpted paddle lever + indicator ticks!
  addMesh(parent, new THREE.CylinderGeometry(0.0072, 0.0072, 0.007, 12), leverMat, xLeft, yMid - 0.024, zRear - 0.055, 0, 0, Math.PI / 2);
  addMesh(parent, new RoundedBoxGeometry(0.0065, 0.0065, 0.022, 2, 0.0018), leverMat, xLeft - 0.0025, yMid - 0.019, zRear - 0.063, -0.35, 0, 0);
  // Textured ping-pong paddle bolt-catch release + protective guard ribs
  addMesh(parent, new RoundedBoxGeometry(0.0065, 0.022, 0.015, 2, 0.002), leverMat, xLeft - 0.0022, yMid - 0.006, zRear - 0.135);
  addMesh(parent, new RoundedBoxGeometry(0.0072, 0.003, 0.013, 1, 0.001), pinMat, xLeft - 0.0028, yMid + 0.001, zRear - 0.135);
  addMesh(parent, new RoundedBoxGeometry(0.004, 0.015, 0.118, 2, 0.002), recessMat, xLeft + 0.0005, yMid + 0.016, zRear - 0.095);
}

// ============================================================================
// 2B. REUSABLE AAA MICRO-MECHANICAL & TACTICAL ATTACHMENT KITS
//     (Automatically merged into static weapon batches -> ZERO extra lag!)
// ============================================================================

function addHexScrews(parent, coords, mat, r = 0.0034) {
  const headGeo = new THREE.CylinderGeometry(r, r, 0.004, 6);
  for (const [x, y, z, side = 1] of coords) {
    addMesh(parent, headGeo, mat, x, y, z, 0, 0, side === 0 ? 0 : Math.PI / 2);
  }
}

function addQDSlingSwivel(parent, x, y, z, mat, side = -1) {
  addMesh(parent, new THREE.CylinderGeometry(0.0065, 0.0065, 0.007, 12), mat, x, y, z, 0, 0, Math.PI / 2);
  addMesh(parent, new THREE.TorusGeometry(0.010, 0.0024, 6, 14), mat, x + side * 0.009, y - 0.006, z, 0, Math.PI / 2, 0);
}

function addBrassDeflectorAndDustCover(parent, xRight, yMid, zPort, bodyMat, steelMat) {
  // Classic angled brass shell deflector hump right behind ejection port
  addMesh(parent, extrudeSide([
    [-0.014, 0.012], [0.008, 0.012], [0.014, -0.010], [-0.010, -0.010],
  ], 0.012, 0.003), bodyMat, xRight + 0.004, yMid + 0.002, zPort + 0.062);
  // Forward assist cylindrical housing + knurled plunger button
  addMesh(parent, new THREE.CylinderGeometry(0.0075, 0.0085, 0.030, 12), bodyMat, xRight + 0.006, yMid - 0.004, zPort + 0.095, Math.PI / 2 + 0.16, 0, -0.22);
  addMesh(parent, new THREE.CylinderGeometry(0.0085, 0.0085, 0.007, 12), steelMat, xRight + 0.010, yMid - 0.007, zPort + 0.112, Math.PI / 2 + 0.16, 0, -0.22);
  // Hinged spring-loaded ejection port dust cover swung cleanly open below port
  addMesh(parent, new RoundedBoxGeometry(0.004, 0.016, 0.082, 1, 0.0015), steelMat, xRight + 0.003, yMid - 0.018, zPort, 0, 0, 0.35);
  addMesh(parent, new THREE.CylinderGeometry(0.0016, 0.0016, 0.092, 6), steelMat, xRight + 0.001, yMid - 0.011, zPort, Math.PI / 2, 0, 0);
}

function addMachinedMuzzleBrake(parent, y, zStart, barrelR, mat, heatMat, chambers = 3) {
  const len = 0.022 + chambers * 0.017;
  // Knurled crush-washer locking collar
  addMesh(parent, new THREE.CylinderGeometry(barrelR * 1.32, barrelR * 1.32, 0.014, 14), heatMat, 0, y, zStart, Math.PI / 2, 0, 0);
  // Main faceted CNC compensator body with heat-blued blast crown
  addMesh(parent, new RoundedBoxGeometry(barrelR * 2.35, barrelR * 2.05, len, 2, 0.003), mat, 0, y, zStart - len * 0.5 - 0.006);
  addMesh(parent, new THREE.CylinderGeometry(barrelR * 1.25, barrelR * 1.32, 0.016, 14), heatMat, 0, y, zStart - len - 0.006, Math.PI / 2, 0, 0);
  // Recessed dark side blast baffles
  for (let i = 0; i < chambers; i += 1) {
    const zb = zStart - 0.018 - i * 0.0165;
    addMesh(parent, new RoundedBoxGeometry(barrelR * 2.48, barrelR * 1.15, 0.0085, 1, 0.0015), heatMat, 0, y, zb);
  }
}

function addFlutedBarrelRibs(parent, y, zStart, zEnd, barrelR, mat, count = 6) {
  const len = Math.abs(zEnd - zStart);
  const midZ = (zStart + zEnd) * 0.5;
  const ribGeo = new THREE.CylinderGeometry(0.0022, 0.0022, len, 6);
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    addMesh(parent, ribGeo, mat, Math.cos(a) * barrelR, y + Math.sin(a) * barrelR, midZ, Math.PI / 2, 0, 0);
  }
}

function addWeaponLight(parent, x, y, z, bodyMat, bezelMat, lensMat, wireTo = null) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  const side = x >= 0 ? 1 : -1;
  // Offset Picatinny rail mount bracket clamping light solidly onto handguard!
  addMesh(g, new RoundedBoxGeometry(0.018, 0.010, 0.036, 1, 0.002), bodyMat, -side * 0.010, 0, 0.010);
  addMesh(g, new THREE.CylinderGeometry(0.0028, 0.0028, 0.022, 8), bezelMat, -side * 0.010, 0, 0.020, 0, 0, Math.PI / 2);
  // Machined aluminum Scout flashlight body + heat cooling fins + crenelated strike bezel
  addMesh(g, new THREE.CylinderGeometry(0.011, 0.011, 0.095, 14), bodyMat, 0, 0, 0, Math.PI / 2, 0, 0);
  addMesh(g, new THREE.CylinderGeometry(0.0145, 0.012, 0.026, 16), bezelMat, 0, 0, -0.056, Math.PI / 2, 0, 0);
  for (const zf of [-0.036, -0.044]) {
    addMesh(g, new THREE.TorusGeometry(0.0122, 0.0018, 6, 16), bezelMat, 0, 0, zf);
  }
  // Recessed parabolic reflector glass lens facing forward (-Z!)
  addMesh(g, new THREE.CircleGeometry(0.012, 14), lensMat, 0, 0, -0.070, 0, Math.PI, 0);
  // Rear knurled clicky tailcap
  addMesh(g, new THREE.CylinderGeometry(0.010, 0.011, 0.018, 12), bezelMat, 0, 0, 0.054, Math.PI / 2, 0, 0);
  if (wireTo) {
    addTube(parent, [
      [x, y, z + 0.062],
      [x + side * 0.004, y + 0.012, z + 0.088],
      [(x + wireTo[0]) * 0.5, Math.max(y, wireTo[1]) + 0.006, (z + 0.08 + wireTo[2]) * 0.5],
      wireTo,
    ], 0.0024, bodyMat, 10, 6);
  }
}

function addTacticalPeqLaser(parent, x, y, z, bodyMat, trimMat, lensMat, glowMat) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  addMesh(g, new RoundedBoxGeometry(0.022, 0.020, 0.078, 2, 0.004), bodyMat, 0, 0, 0);
  addMesh(g, new RoundedBoxGeometry(0.016, 0.006, 0.024, 1, 0.0015), trimMat, 0, 0.011, 0.008); // top fire pad
  addMesh(g, new THREE.CylinderGeometry(0.0065, 0.0065, 0.016, 10), trimMat, 0, 0, 0.044, Math.PI / 2, 0, 0); // battery cap
  addMesh(g, new THREE.CylinderGeometry(0.0045, 0.0045, 0.010, 10), trimMat, 0, 0.011, -0.018); // mode dial
  // Dual visible/IR emitter lenses on front face (-Z!)
  addMesh(g, new THREE.CircleGeometry(0.0042, 10), lensMat, -0.0045, 0.002, -0.040, 0, Math.PI, 0);
  addMesh(g, new THREE.CircleGeometry(0.0032, 10), glowMat, 0.0055, -0.002, -0.040, 0, Math.PI, 0);
}

function addFlipUpFrontSight(parent, yBase, zPos, bodyMat, glowMat) {
  addMesh(parent, new RoundedBoxGeometry(0.022, 0.010, 0.028, 1, 0.002), bodyMat, 0, yBase + 0.003, zPos);
  addMesh(parent, new RoundedBoxGeometry(0.018, 0.006, 0.032, 1, 0.0015), bodyMat, 0, yBase + 0.010, zPos + 0.008, 0.14, 0, 0);
  addMesh(parent, new THREE.CircleGeometry(0.0024, 8), glowMat, 0, yBase + 0.011, zPos + 0.0245);
}

// OPTIC STYLE A: Low-profile beveled EOTech EXPS3 Holographic Sight (solid rail clamp + buttons + QD lever!)
function addEotechOptic(parent, yBase, zPos, bodyMat, trimMat, glassMat, reticleColor) {
  const opt = new THREE.Group();
  opt.position.set(0, yBase, zPos);
  parent.add(opt);
  // Deep rail clamp base extending below yBase + quick-detach steel throw lever
  addMesh(opt, new RoundedBoxGeometry(0.036, 0.018, 0.092, 2, 0.003), bodyMat, 0, 0.004, -0.010);
  addMesh(opt, new RoundedBoxGeometry(0.034, 0.022, 0.042, 2, 0.005), trimMat, 0, 0.017, -0.044);
  addMesh(opt, new THREE.CylinderGeometry(0.0085, 0.0085, 0.022, 12), trimMat, 0, 0.017, -0.068, Math.PI / 2, 0, 0); // front battery cap
  addMesh(opt, new RoundedBoxGeometry(0.006, 0.009, 0.034, 1, 0.002), bodyMat, -0.021, 0.006, 0.014); // QD throw lever
  // Side brightness adjustment rubber buttons (clearly visible on left side in 1P!)
  for (const zb of [0.004, -0.008]) {
    addMesh(opt, new RoundedBoxGeometry(0.004, 0.008, 0.008, 1, 0.0015), trimMat, -0.020, 0.017, zb);
  }
  const winY = 0.034;
  // Protective twin beveled aluminum roll-cage hood
  addMesh(opt, new RoundedBoxGeometry(0.0055, 0.042, 0.044, 2, 0.0018), bodyMat, -0.023, winY - 0.002, 0.002, 0, 0, -0.17);
  addMesh(opt, new RoundedBoxGeometry(0.0055, 0.042, 0.044, 2, 0.0018), bodyMat, 0.023, winY - 0.002, 0.002, 0, 0, 0.17);
  addMesh(opt, new RoundedBoxGeometry(0.040, 0.0055, 0.044, 2, 0.002), bodyMat, 0, winY + 0.018, 0.002);
  addMesh(opt, new THREE.CylinderGeometry(0.0038, 0.0038, 0.008, 10), trimMat, 0.022, 0.018, 0.004, 0, 0, Math.PI / 2); // windage dial
  addMesh(opt, new THREE.PlaneGeometry(0.042, 0.032), glassMat, 0, winY, 0.0);
  const retMat = new THREE.MeshBasicMaterial({
    map: createHoloReticleTexture(reticleColor, "eotech"),
    transparent: true, opacity: 0.96, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const reticle = addMesh(opt, new THREE.PlaneGeometry(0.026, 0.026), retMat, 0, winY, 0.004);
  return { opt, reticle, retMat, sightCenterY: yBase + winY };
}

// OPTIC STYLE B: Sleek Circular Trijicon SRO Reflex Ring with sculpted curved cradle & knurled dials!
function addCircularReflexOptic(parent, yBase, zPos, bodyMat, trimMat, glassMat, reticleColor, scale = 1) {
  const opt = new THREE.Group();
  opt.position.set(0, yBase, zPos);
  opt.scale.setScalar(scale);
  parent.add(opt);
  const cy = 0.034;
  addMesh(opt, new RoundedBoxGeometry(0.034, 0.020, 0.058, 2, 0.003), bodyMat, 0, 0.005, 0);
  addMesh(opt, new RoundedBoxGeometry(0.042, 0.012, 0.034, 2, 0.003), bodyMat, 0, 0.015, 0);
  addMesh(opt, new THREE.CylinderGeometry(0.0045, 0.0045, 0.040, 10), trimMat, 0, 0.005, 0.015, 0, 0, Math.PI / 2);
  addMesh(opt, new THREE.CylinderGeometry(0.0045, 0.0045, 0.040, 10), trimMat, 0, 0.005, -0.015, 0, 0, Math.PI / 2);
  addMesh(opt, new THREE.CylinderGeometry(0.023, 0.023, 0.030, 24, 1, true), bodyMat, 0, cy, 0, Math.PI / 2, 0, 0);
  addMesh(opt, new THREE.TorusGeometry(0.0226, 0.0038, 8, 24), trimMat, 0, cy, 0.014);
  addMesh(opt, new THREE.TorusGeometry(0.0226, 0.0038, 8, 24), bodyMat, 0, cy, -0.014);
  addMesh(opt, new THREE.CylinderGeometry(0.006, 0.006, 0.010, 12), trimMat, 0.025, cy, 0, 0, 0, Math.PI / 2);
  addMesh(opt, new THREE.CylinderGeometry(0.005, 0.005, 0.008, 12), trimMat, -0.024, cy - 0.006, 0.004, 0, 0, Math.PI / 2);
  addMesh(opt, new THREE.CircleGeometry(0.0205, 22), glassMat, 0, cy, 0);
  const retMat = new THREE.MeshBasicMaterial({
    map: createHoloReticleTexture(reticleColor, "eotech"),
    transparent: true, opacity: 0.96, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const reticle = addMesh(opt, new THREE.PlaneGeometry(0.024, 0.024), retMat, 0, cy, 0.003);
  return { opt, reticle, retMat, sightCenterY: yBase + cy * scale };
}

// OPTIC STYLE C: Machined Tubular Aimpoint Micro / Ballistic Rangefinder with dual welded clamp rings & flip-caps!
function addTubularRedDot(parent, yBase, zPos, bodyMat, trimMat, glassMat, reticleColor, longTube = false) {
  const opt = new THREE.Group();
  opt.position.set(0, yBase, zPos);
  parent.add(opt);
  const cy = 0.038;
  const len = longTube ? 0.104 : 0.078;
  addMesh(opt, new RoundedBoxGeometry(0.030, 0.016, len * 0.74, 2, 0.003), bodyMat, 0, 0.004, 0);
  const ringZOffsets = longTube ? [-0.028, 0.028] : [-0.019, 0.019];
  for (const rz of ringZOffsets) {
    addMesh(opt, new RoundedBoxGeometry(0.0055, 0.018, 0.014, 1, 0.002), bodyMat, -0.0205, 0.016, rz);
    addMesh(opt, new RoundedBoxGeometry(0.0055, 0.018, 0.014, 1, 0.002), bodyMat, 0.0205, 0.016, rz);
    addMesh(opt, new THREE.TorusGeometry(0.0235, 0.0032, 8, 24), bodyMat, 0, cy, rz);
    addMesh(opt, new THREE.CylinderGeometry(0.0038, 0.0038, 0.038, 8), trimMat, 0, 0.005, rz, 0, 0, Math.PI / 2);
  }
  addMesh(opt, new THREE.CylinderGeometry(0.022, 0.022, len, 24, 1, true), bodyMat, 0, cy, 0, Math.PI / 2, 0, 0);
  addMesh(opt, new THREE.TorusGeometry(0.022, 0.0034, 8, 24), trimMat, 0, cy, len * 0.5);
  addMesh(opt, new THREE.TorusGeometry(0.022, 0.0034, 8, 24), bodyMat, 0, cy, -len * 0.5);
  // Flipped-open rear butler-creek dust cap on top of ocular rim!
  addMesh(opt, new THREE.CylinderGeometry(0.020, 0.020, 0.004, 16), bodyMat, 0, cy + 0.034, len * 0.44, -0.45, 0, 0);
  // Knurled windage, elevation & brightness rheostat turrets
  addMesh(opt, new THREE.CylinderGeometry(0.0070, 0.0070, 0.014, 12), trimMat, 0.025, cy + 0.004, -0.004, 0, 0, Math.PI / 2);
  addMesh(opt, new THREE.CylinderGeometry(0.0065, 0.0065, 0.014, 12), trimMat, 0, cy + 0.025, -0.004);
  if (longTube) {
    addMesh(opt, new RoundedBoxGeometry(0.012, 0.010, 0.044, 1, 0.002), bodyMat, -0.023, cy - 0.002, -0.006);
    addMesh(opt, new RoundedBoxGeometry(0.015, 0.018, 0.072, 2, 0.004), trimMat, -0.031, cy - 0.002, -0.008);
    addMesh(opt, new THREE.CircleGeometry(0.0045, 10), glassMat, -0.031, cy - 0.002, -0.045, 0, Math.PI, 0);
  }
  addMesh(opt, new THREE.CircleGeometry(0.0196, 22), glassMat, 0, cy, len * 0.22);
  const retMat = new THREE.MeshBasicMaterial({
    map: createHoloReticleTexture(reticleColor, longTube ? "chevron" : "dot"),
    transparent: true, opacity: 0.96, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const reticle = addMesh(opt, new THREE.PlaneGeometry(0.022, 0.022), retMat, 0, cy, len * 0.25);
  return { opt, reticle, retMat, sightCenterY: yBase + cy };
}

// OPTIC STYLE D: Ultra-Low Curved Arch RMR Micro Red-Dot with protective ears & clamp bolts!
function addMicroRmrOptic(parent, yBase, zPos, bodyMat, trimMat, glassMat, reticleColor) {
  const opt = new THREE.Group();
  opt.position.set(0, yBase, zPos);
  parent.add(opt);
  const cy = 0.025;
  addMesh(opt, new RoundedBoxGeometry(0.034, 0.016, 0.052, 2, 0.003), bodyMat, 0, 0.003, 0);
  addMesh(opt, new THREE.CylinderGeometry(0.0038, 0.0038, 0.039, 8), trimMat, 0, 0.003, 0.012, 0, 0, Math.PI / 2);
  addMesh(opt, new THREE.CylinderGeometry(0.0038, 0.0038, 0.039, 8), trimMat, 0, 0.003, -0.012, 0, 0, Math.PI / 2);
  const archGeo = new THREE.TorusGeometry(0.0185, 0.0036, 8, 18, Math.PI);
  addMesh(opt, archGeo, bodyMat, 0, cy - 0.003, 0);
  addMesh(opt, new RoundedBoxGeometry(0.0062, 0.021, 0.022, 1, 0.002), trimMat, -0.0185, cy - 0.011, 0);
  addMesh(opt, new RoundedBoxGeometry(0.0062, 0.021, 0.022, 1, 0.002), trimMat, 0.0185, cy - 0.011, 0);
  addMesh(opt, new THREE.CircleGeometry(0.0165, 18, 0, Math.PI), glassMat, 0, cy - 0.003, 0);
  const retMat = new THREE.MeshBasicMaterial({
    map: createHoloReticleTexture(reticleColor, "dot"),
    transparent: true, opacity: 0.96, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const reticle = addMesh(opt, new THREE.PlaneGeometry(0.020, 0.020), retMat, 0, cy + 0.002, 0.002);
  return { opt, reticle, retMat, sightCenterY: yBase + cy + 0.002 };
}

function createMuzzleFlashGroup(flashTex, plumeTex, tintHex, scale = 1, sideBrakeJets = false) {
  const group = new THREE.Group();
  group.visible = false;
  const starMat = new THREE.MeshBasicMaterial({
    map: flashTex,
    color: tintHex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const plumeMat = new THREE.MeshBasicMaterial({
    map: plumeTex,
    color: tintHex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const frontStar = new THREE.Mesh(new THREE.PlaneGeometry(0.28 * scale, 0.28 * scale), starMat);
  group.add(frontStar);
  const plumeGeo = new THREE.PlaneGeometry(0.38 * scale, 0.16 * scale);
  plumeGeo.translate(0.16 * scale, 0, 0);
  for (let i = 0; i < 3; i += 1) {
    const fin = new THREE.Mesh(plumeGeo, plumeMat);
    fin.rotation.y = Math.PI / 2;
    fin.rotation.x = (i * Math.PI) / 3;
    group.add(fin);
  }
  if (sideBrakeJets) {
    // Authentic left + right sideways muzzle-brake blast jets (Striker DMR / Trench Rifle!)
    const sideGeo = new THREE.PlaneGeometry(0.26 * scale, 0.11 * scale);
    sideGeo.translate(0.12 * scale, 0, 0);
    for (const s of [-1, 1]) {
      const jetA = new THREE.Mesh(sideGeo, plumeMat);
      jetA.position.set(0, 0, 0.035);
      jetA.rotation.y = s < 0 ? Math.PI + 0.22 : -0.22;
      group.add(jetA);
      const jetB = new THREE.Mesh(sideGeo, plumeMat);
      jetB.position.set(0, 0, 0.035);
      jetB.rotation.y = s < 0 ? Math.PI + 0.22 : -0.22;
      jetB.rotation.x = Math.PI / 2;
      group.add(jetB);
    }
  }
  group.userData.materials = [starMat, plumeMat];
  group.userData.baseScale = scale;
  return group;
}

// ============================================================================
// 3. ANATOMICALLY WRAPPED FIRST-PERSON HANDS (PISTOL-GRIP TRIGGER HAND + SUPPORT)
// ============================================================================

/**
 * Right Trigger Hand built specifically to wrap vertically around any rifle or
 * pistol grip. Origin (0,0,0) = upper grip web right behind the trigger guard!
 * Exposes `hand.userData.triggerFinger` so firing visibly squeezes the trigger!
 */
function createRightTriggerHand(lib) {
  const hand = new THREE.Group();
  const sleeveMat = lib.materials.sleeve;
  const gloveMat = lib.materials.glove;
  const palmMat = lib.materials.glovePalm;
  const armorMat = lib.materials.gloveArmor;
  const strapMat = lib.materials.gloveStrap;
  const buckleMat = lib.materials.steel;

  // Pressurized pearl-white EVA astronaut forearm + aluminum wrist disconnect ring & NASA orange band!
  const armPivot = new THREE.Group();
  armPivot.position.set(0.026, -0.044, 0.062);
  armPivot.rotation.set(0.28, 0.26, -0.08);
  hand.add(armPivot);
  addMesh(armPivot, new THREE.CylinderGeometry(0.036, 0.052, 0.92, 14), sleeveMat, 0, 0, 0.48, Math.PI / 2, 0, 0);
  // Pressurized dark-navy elbow convolute cuff far back along sleeve so extreme inspect angles never show a cut end!
  addMesh(armPivot, new THREE.TorusGeometry(0.047, 0.006, 6, 14), armorMat, 0, 0, 0.42);
  addMesh(armPivot, new THREE.TorusGeometry(0.048, 0.006, 6, 14), armorMat, 0, 0, 0.45);
  // NASA safety-orange orbital forearm mission stripe & soft thermal panel
  addMesh(armPivot, new THREE.TorusGeometry(0.0415, 0.0055, 8, 16), lib.materials.safetyOrange, 0, 0, 0.145);
  addMesh(armPivot, new THREE.TorusGeometry(0.0435, 0.0040, 6, 16), armorMat, 0, 0, 0.175);
  // Iconic brushed-aluminum EVA Wrist Disconnect Locking Ring!
  addMesh(armPivot, new THREE.CylinderGeometry(0.037, 0.037, 0.028, 16), lib.materials.chrome, 0, 0, 0.042, Math.PI / 2, 0, 0);
  addMesh(armPivot, new THREE.TorusGeometry(0.0385, 0.0042, 6, 16), armorMat, 0, 0, 0.028);
  addMesh(armPivot, new THREE.CylinderGeometry(0.034, 0.037, 0.032, 14), gloveMat, 0, 0, 0.015, Math.PI / 2, 0, 0);

  // Sculpted vertical right palm pressing snugly along the right side & backstrap of the grip
  addMesh(hand, new RoundedBoxGeometry(0.026, 0.072, 0.074, 3, 0.011), gloveMat, 0.024, -0.036, 0.012, 0.22, 0, 0);
  addMesh(hand, new RoundedBoxGeometry(0.044, 0.060, 0.028, 3, 0.011), gloveMat, 0.004, -0.028, 0.038, 0.24, 0, 0);
  // Molded carbon knuckle guard + individual raised armored knuckle domes
  addMesh(hand, new RoundedBoxGeometry(0.011, 0.058, 0.026, 2, 0.005), armorMat, 0.036, -0.036, -0.012, 0.22, 0, 0);
  for (let k = 0; k < 4; k += 1) {
    addMesh(hand, new THREE.SphereGeometry(0.0085, 8, 6), armorMat, 0.039, -0.014 - k * 0.0165, -0.018 + k * 0.003);
  }

  // VISIBLE OPPOSABLE THUMB curving around the LEFT side of the grip/tang right above grip!
  const thumb = new THREE.Group();
  thumb.position.set(-0.016, 0.002, 0.026);
  thumb.rotation.set(0.10, -0.18, 0.12);
  hand.add(thumb);
  addMesh(thumb, new THREE.CapsuleGeometry(0.0095, 0.030, 4, 8), gloveMat, -0.006, 0.0, -0.018, Math.PI / 2, 0, 0);
  addMesh(thumb, new THREE.CapsuleGeometry(0.0085, 0.024, 4, 8), palmMat, -0.008, -0.004, -0.044, Math.PI / 2 + 0.16, 0, 0);
  addMesh(thumb, new RoundedBoxGeometry(0.012, 0.008, 0.016, 1, 0.003), armorMat, -0.007, 0.007, -0.018);

  // ANIMATED INDEX TRIGGER FINGER — reaches forward along frame & bends right onto the trigger shoe!
  const triggerFinger = new THREE.Group();
  triggerFinger.position.set(0.024, -0.008, -0.006);
  hand.add(triggerFinger);
  addMesh(triggerFinger, new THREE.CapsuleGeometry(0.0076, 0.032, 4, 8), gloveMat, -0.004, -0.004, -0.020, Math.PI / 2 + 0.12, -0.16, 0);
  addMesh(triggerFinger, new THREE.CapsuleGeometry(0.0068, 0.024, 4, 8), palmMat, -0.018, -0.012, -0.044, Math.PI / 2 + 0.24, -0.82, 0);

  // 3 Gripping Fingers wrapping tightly around the front strap of the grip!
  for (let i = 0; i < 3; i += 1) {
    const fy = -0.038 - i * 0.0185;
    const fz = -0.016 + i * 0.005;
    const r = 0.0082 - i * 0.0005;
    addMesh(hand, new THREE.CapsuleGeometry(r, 0.022, 4, 8), gloveMat, 0.020, fy, fz - 0.010, Math.PI / 2, -0.35, 0);
    addMesh(hand, new THREE.CapsuleGeometry(r * 0.94, 0.036, 4, 8), palmMat, -0.002, fy, fz - 0.022, 0, 0, Math.PI / 2);
    addMesh(hand, new THREE.CapsuleGeometry(r * 0.88, 0.014, 4, 8), palmMat, -0.022, fy, fz - 0.012, Math.PI / 2, 0.30, 0);
  }

  hand.userData.triggerFinger = triggerFinger;
  hand.userData.thumb = thumb;
  return hand;
}

/**
 * Left Support Hand & Armored Tactical Forearm with Illuminated Wrist Holo-Computer!
 * Matches the Vanguard Operative 3P character design seamlessly.
 */
function createLeftSupportHand(lib) {
  const hand = new THREE.Group();
  const sleeveMat = lib.materials.sleeve;
  const gloveMat = lib.materials.glove;
  const palmMat = lib.materials.glovePalm;
  const armorMat = lib.materials.gloveArmor;
  const strapMat = lib.materials.gloveStrap;
  const buckleMat = lib.materials.steel;
  const wristHudMat = lib.materials.wristHud;

  // Pressurized pearl-white EVA astronaut left forearm extending continuously off screen (even during T inspect!)
  const armPivot = new THREE.Group();
  armPivot.position.set(-0.006, -0.008, 0.036);
  armPivot.rotation.set(0.46, -0.50, 0.14);
  hand.add(armPivot);
  addMesh(armPivot, new THREE.CylinderGeometry(0.036, 0.054, 0.98, 14), sleeveMat, 0, 0, 0.51, Math.PI / 2, 0, 0);
  // Pressurized dark-navy elbow convolute rings mid-sleeve for continuous space-suit realism!
  addMesh(armPivot, new THREE.TorusGeometry(0.048, 0.006, 6, 14), armorMat, 0, 0, 0.44);
  addMesh(armPivot, new THREE.TorusGeometry(0.049, 0.006, 6, 14), armorMat, 0, 0, 0.47);
  // NASA safety-orange orbital forearm band + navy trim cuff
  addMesh(armPivot, new THREE.TorusGeometry(0.0425, 0.0060, 8, 16), lib.materials.safetyOrange, 0, 0, 0.185);
  addMesh(armPivot, new THREE.TorusGeometry(0.0445, 0.0042, 6, 16), armorMat, 0, 0, 0.215);
  // Iconic brushed-aluminum EVA Wrist Disconnect Locking Ring!
  addMesh(armPivot, new THREE.CylinderGeometry(0.037, 0.037, 0.028, 16), lib.materials.chrome, 0, 0, 0.044, Math.PI / 2, 0, 0);
  addMesh(armPivot, new THREE.TorusGeometry(0.0385, 0.0042, 6, 16), armorMat, 0, 0, 0.030);
  addMesh(armPivot, new THREE.CylinderGeometry(0.034, 0.037, 0.032, 14), gloveMat, 0, 0, 0.016, Math.PI / 2, 0, 0);
  // Illuminated EVA Wrist Holo-Computer Cuff strapped neatly behind the wrist ring!
  addMesh(armPivot, new RoundedBoxGeometry(0.044, 0.016, 0.072, 2, 0.005), armorMat, -0.004, 0.040, 0.112, 0, 0, 0.22);
  if (wristHudMat) {
    addMesh(armPivot, new THREE.PlaneGeometry(0.034, 0.056), wristHudMat, -0.006, 0.049, 0.112, -Math.PI / 2, 0.22, 0);
  }

  // Sculpted gloved palm cradling underneath the forend
  addMesh(hand, new RoundedBoxGeometry(0.060, 0.034, 0.080, 3, 0.013), gloveMat, 0, -0.006, -0.012);
  addMesh(hand, new RoundedBoxGeometry(0.054, 0.018, 0.066, 2, 0.008), palmMat, 0.004, 0.006, -0.014);
  addMesh(hand, new RoundedBoxGeometry(0.056, 0.013, 0.028, 2, 0.005), armorMat, -0.004, -0.022, -0.026, -0.10, 0, 0);
  for (let k = 0; k < 4; k += 1) {
    addMesh(hand, new THREE.SphereGeometry(0.0082, 8, 6), armorMat, -0.016 + k * 0.012, -0.024, -0.034);
  }

  // 4 curled fingers wrapping cleanly UP around the right side of the handguard
  const fingerZ = [-0.042, -0.026, -0.010, 0.006];
  const fingerLens = [0.042, 0.046, 0.044, 0.036];
  for (let i = 0; i < 4; i += 1) {
    const f = new THREE.Group();
    f.position.set(0.026, -0.004, fingerZ[i]);
    f.rotation.set(0, 0, 0.36);
    const len = fingerLens[i];
    addMesh(f, new THREE.CapsuleGeometry(0.0072, len * 0.45, 4, 8), gloveMat, 0.008, len * 0.25, 0);
    addMesh(f, new THREE.CapsuleGeometry(0.0064, len * 0.36, 4, 8), palmMat, 0.002, len * 0.62, 0, 0, 0, 0.58);
    hand.add(f);
  }

  // Left thumb gripping forward along the LEFT side of the handguard (clearly visible in 1P!)
  const thumb = new THREE.Group();
  thumb.position.set(-0.026, 0.006, -0.018);
  thumb.rotation.set(-0.18, -0.14, -0.16);
  hand.add(thumb);
  addMesh(thumb, new THREE.CapsuleGeometry(0.0088, 0.028, 4, 8), gloveMat, 0, 0.004, -0.018, Math.PI / 2, 0, 0);
  addMesh(thumb, new THREE.CapsuleGeometry(0.0078, 0.022, 4, 8), palmMat, 0.004, 0.008, -0.044, Math.PI / 2 - 0.18, 0, 0);
  addMesh(thumb, new RoundedBoxGeometry(0.011, 0.008, 0.016, 1, 0.003), armorMat, -0.003, 0.011, -0.018);

  return hand;
}

// ============================================================================
// 4. SHARED TEXTURE & MATERIAL LIBRARY (CREATED ONCE PER RENDERER)
// ============================================================================

export function createWeaponLibrary(renderer) {
  const envMap = createWeaponEnvMap(renderer);
  const metal = createBrushedMetalTextures();
  const carbon = createCarbonTextures();
  const fabric = createFabricTextures();
  const walnut = createWoodTextures({
    base: "#5b351e", mid: "#734427", dark: "#2e180c", hi: "#915d37", seed: 2,
  });
  const mahogany = createWoodTextures({
    base: "#7a3b20", mid: "#964d2b", dark: "#3e1a0c", hi: "#b56a3f", seed: 7,
  });
  const stipple = createStippleBump();
  const hazard = createHazardTexture();
  const gaugeTex = createGaugeTexture();
  const wristHudTex = createWristHudTex();
  const heatBluedTex = createHeatBluedTexture();
  const knurlBump = createKnurlBump();
  const magWindowTex = createMagWindowTexture();
  const ordnanceTex = createOrdnanceStampTexture();
  const capTex = createCapacitorGaugeTexture();
  const flashTex = createMuzzleFlashTexture();
  const plumeTex = createMuzzlePlumeTexture();
  const sniperTex = createSniperScopeTexture();

  const std = (opts) => new THREE.MeshStandardMaterial({
    envMap,
    envMapIntensity: 1.15,
    ...opts,
  });

  const materials = {
    // Pressurized Pearl-White Quilted EVA Space-Suit Sleeves & Insulated EVA Gloves!
    sleeve: std({ color: 0xffffff, map: fabric.albedo, bumpMap: stipple, bumpScale: 0.004, roughness: 0.78, metalness: 0.05, envMapIntensity: 0.48 }),
    glove: std({ color: 0xdce4ec, roughness: 0.70, metalness: 0.08, bumpMap: stipple, bumpScale: 0.005, envMapIntensity: 0.52 }),
    glovePalm: std({ color: 0x353e4a, roughness: 0.86, metalness: 0.06, bumpMap: stipple, bumpScale: 0.006, envMapIntensity: 0.40 }),
    gloveArmor: std({ color: 0x263140, roughness: 0.62, metalness: 0.22, bumpMap: stipple, bumpScale: 0.004, envMapIntensity: 0.55 }),
    gloveStrap: std({ color: 0xe66222, roughness: 0.48, metalness: 0.12 }),
    wristHud: new THREE.MeshBasicMaterial({ map: wristHudTex }),

    chrome: std({ color: 0xdbe3ec, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.003, roughness: 0.18, metalness: 0.94, envMapIntensity: 1.35 }),
    steel: std({ color: 0x6b7784, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.004, roughness: 0.30, metalness: 0.86, envMapIntensity: 1.25 }),
    darkSteel: std({ color: 0x353c45, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.004, roughness: 0.38, metalness: 0.80, envMapIntensity: 1.15 }),
    bluedSteel: std({ color: 0x2d3744, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.004, roughness: 0.28, metalness: 0.88, envMapIntensity: 1.28 }),
    parkerized: std({ color: 0x30343a, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.005, roughness: 0.48, metalness: 0.72, envMapIntensity: 1.05 }),
    polymerBlack: std({ color: 0x22262d, bumpMap: stipple, bumpScale: 0.006, roughness: 0.64, metalness: 0.16, envMapIntensity: 0.80 }),
    rubber: std({ color: 0x191b1f, bumpMap: stipple, bumpScale: 0.004, roughness: 0.84, metalness: 0.08, envMapIntensity: 0.50 }),
    carbon: std({ color: 0xffffff, map: carbon.albedo, bumpMap: carbon.bump, bumpScale: 0.006, roughness: 0.34, metalness: 0.48, envMapIntensity: 1.15 }),
    brass: std({ color: 0xd9ad54, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.003, roughness: 0.24, metalness: 0.92, envMapIntensity: 1.35 }),
    copper: std({ color: 0xc87446, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.004, roughness: 0.26, metalness: 0.90, envMapIntensity: 1.35 }),
    roseCopper: std({ color: 0xb87654, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.003, roughness: 0.22, metalness: 0.92, envMapIntensity: 1.35 }),

    burntBronze: std({ color: 0x8f6241, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.004, roughness: 0.30, metalness: 0.82, envMapIntensity: 1.25 }),
    graphite: std({ color: 0x3b424c, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.004, roughness: 0.38, metalness: 0.70 }),
    pearlTitanium: std({ color: 0xd6dce4, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.003, roughness: 0.22, metalness: 0.86, envMapIntensity: 1.35 }),
    obsidian: std({ color: 0x22262e, map: carbon.albedo, bumpMap: carbon.bump, bumpScale: 0.005, roughness: 0.34, metalness: 0.58 }),
    plumCrimson: std({ color: 0x72233d, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.004, roughness: 0.28, metalness: 0.80, envMapIntensity: 1.25 }),
    tungsten: std({ color: 0x4b515c, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.004, roughness: 0.34, metalness: 0.84 }),
    ceramicWhite: std({ color: 0xe6ebf0, roughness: 0.26, metalness: 0.22, envMapIntensity: 1.1 }),
    emeraldAnod: std({ color: 0x1e8f6b, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.003, roughness: 0.26, metalness: 0.82, envMapIntensity: 1.25 }),
    glacierSilver: std({ color: 0xb9ccd9, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.003, roughness: 0.24, metalness: 0.86, envMapIntensity: 1.3 }),
    cobaltAnod: std({ color: 0x1e4c85, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.004, roughness: 0.28, metalness: 0.80, envMapIntensity: 1.25 }),
    rawGunmetal: std({ color: 0x5c6670, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.005, roughness: 0.32, metalness: 0.86 }),
    hazardStripe: std({ color: 0xffffff, map: hazard, roughness: 0.42, metalness: 0.32 }),
    safetyOrange: std({ color: 0xd9611e, roughness: 0.38, metalness: 0.35 }),
    oliveDrab: std({ color: 0x4e5b42, bumpMap: stipple, bumpScale: 0.003, roughness: 0.48, metalness: 0.34, envMapIntensity: 1.0 }),
    coyoteTan: std({ color: 0x9b825d, bumpMap: stipple, bumpScale: 0.005, roughness: 0.62, metalness: 0.14 }),
    stainless: std({ color: 0xd2dae2, map: metal.albedo, bumpMap: metal.bump, bumpScale: 0.003, roughness: 0.20, metalness: 0.94, envMapIntensity: 1.4 }),
    desertFde: std({ color: 0xa88a62, bumpMap: stipple, bumpScale: 0.004, roughness: 0.50, metalness: 0.24, envMapIntensity: 0.95 }),
    royalBlue: std({ color: 0x2662cc, map: metal.albedo, roughness: 0.26, metalness: 0.82 }),
    walnutWood: std({ color: 0xffffff, map: walnut.albedo, bumpMap: walnut.bump, bumpScale: 0.009, roughness: 0.44, metalness: 0.06, envMapIntensity: 0.92 }),
    shellCrimson: std({ color: 0xb62328, roughness: 0.38, metalness: 0.16 }),
    mahoganyWood: std({ color: 0xffffff, map: mahogany.albedo, bumpMap: mahogany.bump, bumpScale: 0.009, roughness: 0.42, metalness: 0.06, envMapIntensity: 0.92 }),
    cryoGauge: new THREE.MeshBasicMaterial({ map: gaugeTex }),
    heatBlued: std({ color: 0xffffff, map: heatBluedTex, bumpMap: metal.bump, bumpScale: 0.004, roughness: 0.24, metalness: 0.92, envMapIntensity: 1.45 }),
    knurledSteel: std({ color: 0x5c6672, bumpMap: knurlBump, bumpScale: 0.011, roughness: 0.34, metalness: 0.86, envMapIntensity: 1.25 }),
    knurledBrass: std({ color: 0xd9ad54, bumpMap: knurlBump, bumpScale: 0.010, roughness: 0.26, metalness: 0.90, envMapIntensity: 1.35 }),
    knurledCopper: std({ color: 0xc87446, bumpMap: knurlBump, bumpScale: 0.010, roughness: 0.28, metalness: 0.88, envMapIntensity: 1.35 }),
    magWindow: std({ color: 0xffffff, map: magWindowTex, roughness: 0.22, metalness: 0.42, envMapIntensity: 1.1 }),
    ordnanceStamp: std({ color: 0xffffff, map: ordnanceTex, roughness: 0.46, metalness: 0.55 }),
    capDisplay: new THREE.MeshBasicMaterial({ map: capTex }),
    ceramicInsulator: std({ color: 0xe6e0d4, roughness: 0.22, metalness: 0.08, envMapIntensity: 0.95 }),
    lensRuby: std({ color: 0xb82442, emissive: 0x450914, emissiveIntensity: 0.45, roughness: 0.06, metalness: 0.92, envMapIntensity: 1.65 }),
    lensSapphire: std({ color: 0x2c78d8, emissive: 0x0c2c58, emissiveIntensity: 0.45, roughness: 0.06, metalness: 0.92, envMapIntensity: 1.65 }),
    lensEmerald: std({ color: 0x24b878, emissive: 0x093822, emissiveIntensity: 0.45, roughness: 0.06, metalness: 0.92, envMapIntensity: 1.65 }),
    flashlightLens: new THREE.MeshBasicMaterial({ color: 0xfff6dc }),

    opticGlass: new THREE.MeshStandardMaterial({
      color: 0x86e0ff,
      roughness: 0.08,
      metalness: 0.15,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
      envMap,
      envMapIntensity: 1.4,
    }),
    cryoGlass: new THREE.MeshStandardMaterial({
      color: 0xbef2ff,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.36,
      envMap,
      envMapIntensity: 1.5,
    }),
    smokedPoly: new THREE.MeshStandardMaterial({
      color: 0x2a3d38,
      roughness: 0.22,
      metalness: 0.15,
      transparent: true,
      opacity: 0.52,
      envMap,
      envMapIntensity: 1.2,
    }),
    sniperLens: new THREE.MeshBasicMaterial({
      map: sniperTex,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  };

  return { envMap, materials, flashTex, plumeTex, sniperTex };
}

// ============================================================================
// 5. ALL 11 BESPOKE ULTRA-REALISTIC WEAPON BUILDERS
// ============================================================================

export function buildWeaponModel(id, lib, { withHands = true, displayTexture = null } = {}) {
  const m = lib.materials;
  const group = new THREE.Group();
  const reloadPart = new THREE.Group();
  const actionPart = new THREE.Group();
  const drumPart = new THREE.Group();
  group.add(reloadPart, actionPart, drumPart);

  const glowMaterials = [];
  const makeGlow = (hex, opacity = 0.92) => {
    const mat = new THREE.MeshBasicMaterial({ color: hex, transparent: opacity < 1, opacity });
    glowMaterials.push(mat);
    return mat;
  };

  let muzzleY = 0.045;
  let muzzleZ = -0.68;
  let flashColor = 0xffcf7a;
  let flashScale = 1.0;
  let sideBrakeJets = false;
  let sightY = 0.140;
  let adsZ = -0.32;
  let adsFov = 54;
  // Framed slightly forward & raised so BOTH pistol grip/trigger hand AND forend hand read naturally!
  let hipPos = new THREE.Vector3(0.25, -0.205, -0.54);
  let hipRot = new THREE.Euler(0.015, 0.060, -0.025);
  let ejectPos = new THREE.Vector3(0.042, 0.055, -0.02);
  let casingType = "brass-rifle";
  let rightHandPose = { pos: [0.0, -0.056, 0.078], rot: [0.0, 0.0, 0.0] };
  let leftHandPose = { pos: [-0.026, -0.022, -0.295], rot: [0.04, -0.14, 0.22] };
  let leftHandOnAction = false;
  let triggerPart = null;
  let pulseRefs = null;
  let opticReticle = null;

  // --------------------------------------------------------------------------
  // 1. PULSE RIFLE — Burnt Bronze Anodized + Matte Graphite Carbon Carbine
  // --------------------------------------------------------------------------
  if (id === "pulse-rifle") {
    const cyanGlow = makeGlow(0x3df5e0);
    addMesh(group, extrudeSide([
      [-0.14, 0.036], [0.16, 0.036], [0.175, -0.028], [0.08, -0.052], [-0.12, -0.048], [-0.155, -0.008],
    ], 0.058, 0.009), m.graphite);
    addMesh(group, extrudeSide([
      [-0.14, 0.088], [0.46, 0.082], [0.48, 0.044], [0.45, 0.012], [0.16, 0.014], [-0.14, 0.028],
    ], 0.054, 0.009), m.burntBronze);
    for (const s of [-1, 1]) {
      addMesh(group, new RoundedBoxGeometry(0.012, 0.046, 0.28, 2, 0.004), m.carbon, s * 0.029, 0.046, -0.31);
      for (const z of [-0.23, -0.30, -0.37]) {
        addMesh(group, new RoundedBoxGeometry(0.004, 0.011, 0.042, 1, 0.002), m.rubber, s * 0.035, 0.048, z);
      }
    }
    // 1. PULSE RIFLE — Burnt Bronze Anodized + Matte Graphite Carbon Carbine
    //    AAA Upgrades: Brass shell deflector, forward assist, hinged dust cover,
    //    fluted barrel + CNC heat-blued 3-port brake, exposed stainless gas tube,
    //    Scout weapon light + pressure wire, folding front tritium BUIS, ordnance
    //    serial plate, Torx hardware, QD sling loops & brass mag witness window!
    addReceiverControls(group, -0.030, 0.024, 0.12, m.steel, m.darkSteel, m.carbon);
    addBrassDeflectorAndDustCover(group, 0.028, 0.056, -0.03, m.graphite, m.darkSteel);
    // Laser-etched ordnance serial plate flush on left receiver!
    addMesh(group, new THREE.PlaneGeometry(0.088, 0.022), m.ordnanceStamp, -0.0298, 0.014, -0.068, 0, -Math.PI / 2, 0);
    // Countersunk Torx handguard & upper receiver bolts + QD sling sockets
    addHexScrews(group, [
      [-0.030, 0.072, -0.175], [-0.030, 0.024, -0.175],
      [0.030, 0.072, -0.175], [0.030, 0.024, -0.175],
      [-0.030, 0.070, -0.435], [0.030, 0.070, -0.435],
    ], m.chrome, 0.0034);
    addQDSlingSwivel(group, -0.026, 0.016, 0.305, m.darkSteel, -1);
    addQDSlingSwivel(group, -0.033, 0.044, -0.420, m.darkSteel, -1);
    // Exposed stainless steel gas tube + low-profile pinned gas block inside handguard
    addMesh(group, new THREE.CylinderGeometry(0.0032, 0.0032, 0.34, 8), m.chrome, 0, 0.071, -0.32, Math.PI / 2, 0, 0);
    // Side-mounted SureFire Scout tactical flashlight on RIGHT M-LOK rail + pressure cable to top handguard!
    addWeaponLight(group, 0.044, 0.048, -0.41, m.darkSteel, m.knurledSteel, m.flashlightLens, [0.012, 0.088, -0.28]);
    // Compact left-side thumb-index rail panel & M-LOK finger stop
    addMesh(group, new RoundedBoxGeometry(0.010, 0.018, 0.065, 2, 0.003), m.rubber, -0.035, 0.046, -0.30);
    addPicatinnyRail(group, 0.090, 0.13, -0.45, 0.028, m.darkSteel, 0.028);
    addFlipUpFrontSight(group, 0.094, -0.435, m.darkSteel, cyanGlow);

    addMesh(group, latheForward([
      [0.019, 0.0], [0.015, 0.14], [0.014, 0.24], [0.020, 0.255], [0.016, 0.275],
    ], 16), m.steel, 0, 0.052, -0.42);
    addFlutedBarrelRibs(group, 0.052, -0.44, -0.66, 0.0145, m.darkSteel, 6);
    addMachinedMuzzleBrake(group, 0.052, -0.695, 0.0145, m.darkSteel, m.heatBlued, 3);
    addMesh(group, new RoundedBoxGeometry(0.024, 0.034, 0.032, 2, 0.004), m.darkSteel, 0, 0.068, -0.49);
    addMesh(group, new RoundedBoxGeometry(0.008, 0.024, 0.012, 1, 0.002), m.steel, 0, 0.092, -0.49);

    addMesh(group, extrudeSide([
      [-0.38, 0.072], [-0.14, 0.076], [-0.14, 0.010], [-0.26, -0.015], [-0.38, -0.068], [-0.395, 0.02],
    ], 0.046, 0.008), m.graphite);
    // Machined 6-position buffer tube castle nut, length-of-pull adjustment lever & cheek riser bolts!
    addMesh(group, new THREE.CylinderGeometry(0.021, 0.021, 0.020, 14), m.knurledSteel, 0, 0.048, 0.152, Math.PI / 2, 0, 0);
    addMesh(group, new RoundedBoxGeometry(0.018, 0.014, 0.064, 2, 0.003), m.darkSteel, 0, -0.024, 0.275, -0.22, 0, 0);
    addMesh(group, new RoundedBoxGeometry(0.042, 0.018, 0.16, 2, 0.006), m.burntBronze, 0, 0.076, 0.25);
    addMesh(group, new RoundedBoxGeometry(0.046, 0.132, 0.022, 2, 0.006), m.rubber, 0, 0.002, 0.385);

    // Pistol grip + trigger seated directly in front of grip!
    addMesh(group, extrudeSide([
      [-0.022, 0.0], [0.026, 0.0], [0.006, -0.065], [-0.022, -0.142], [-0.066, -0.132], [-0.038, -0.038],
    ], 0.040, 0.009), m.polymerBlack, 0, -0.034, 0.078);
    triggerPart = addTriggerAssembly(group, 0.024, -0.044, m.darkSteel, m.brass);

    addMesh(group, extrudeSide([
      [0.20, 0.012], [0.34, 0.012], [0.33, -0.028], [0.24, -0.046], [0.19, -0.016],
    ], 0.032, 0.006), m.polymerBlack, 0, 0.0, 0);

    addMesh(group, new RoundedBoxGeometry(0.008, 0.022, 0.088, 1, 0.002), m.rubber, 0.028, 0.056, -0.03);
    addMesh(actionPart, new RoundedBoxGeometry(0.010, 0.018, 0.074, 2, 0.003), m.chrome, 0.026, 0.056, -0.03);
    addMesh(actionPart, new THREE.CapsuleGeometry(0.0060, 0.026, 4, 8), m.knurledSteel, 0.044, 0.066, -0.04, 0, 0, Math.PI / 2);

    const mag = new THREE.Group();
    mag.position.set(0, -0.044, -0.088);
    reloadPart.add(mag);
    addMesh(mag, extrudeSide([
      [-0.030, 0.016], [0.032, 0.016], [0.068, -0.155], [0.004, -0.162],
    ], 0.038, 0.007), m.polymerBlack);
    // Translucent witness window on LEFT side of mag showing stacked brass 5.56 cartridges!
    addMesh(mag, new THREE.PlaneGeometry(0.032, 0.095), m.magWindow, -0.0196, -0.076, -0.018, 0, -Math.PI / 2, 0.22);
    // Textured polymer reinforcement ribs along spine
    for (let r = 0; r < 3; r += 1) {
      addMesh(mag, new RoundedBoxGeometry(0.041, 0.007, 0.056, 1, 0.002), m.darkSteel, 0, -0.042 - r * 0.036, -0.008 - r * 0.008, 0.20, 0, 0);
    }
    addMesh(mag, new RoundedBoxGeometry(0.042, 0.018, 0.074, 2, 0.004), m.burntBronze, 0, -0.155, -0.036, 0.14, 0, 0);
    const magCell = addMesh(mag, new RoundedBoxGeometry(0.006, 0.075, 0.016, 1, 0.002), cyanGlow, 0.020, -0.078, -0.018, 0.22, 0, 0);

    const optic = addEotechOptic(group, 0.094, -0.03, m.darkSteel, m.burntBronze, m.opticGlass, 0x3df5e0);
    sightY = optic.sightCenterY;
    opticReticle = optic.reticle;

    const ammoCells = [];
    for (let i = 0; i < 8; i += 1) {
      const cMat = new THREE.MeshBasicMaterial({ color: 0x3df5e0, transparent: true, opacity: 0.92 });
      const pip = addMesh(group, new RoundedBoxGeometry(0.004, 0.009, 0.010, 1, 0.002), cMat, -0.029, 0.060, 0.04 - i * 0.016);
      ammoCells.push(pip);
    }
    const ventMaterials = [cyanGlow];

    if (displayTexture) {
      const oled = new THREE.Group();
      oled.position.set(0, 0.089, 0.118);
      oled.rotation.x = -0.52;
      group.add(oled);
      addMesh(oled, new RoundedBoxGeometry(0.046, 0.024, 0.008, 2, 0.002), m.darkSteel, 0, 0, 0);
      addMesh(oled, new THREE.PlaneGeometry(0.041, 0.018), new THREE.MeshBasicMaterial({
        map: displayTexture, transparent: true, depthWrite: false,
      }), 0, 0, 0.0046);
    }

    pulseRefs = {
      ammoCells, ventMaterials, energyCoreMaterial: cyanGlow,
      reticle: optic.reticle, reticleMaterial: optic.retMat, opticGlassMaterial: m.opticGlass, magCell,
    };

    muzzleY = 0.052; muzzleZ = -0.77;
    flashColor = 0x7ff5ff; flashScale = 0.95;
    adsZ = -0.31; adsFov = 54;
    ejectPos.set(0.034, 0.058, -0.03);
    rightHandPose = { pos: [0.0, -0.048, 0.076], rot: [0.0, 0.0, 0.0] };
    leftHandPose = { pos: [-0.022, -0.018, -0.280], rot: [0.04, -0.12, 0.18] };

  // --------------------------------------------------------------------------
  // 2. SOLARIS RAILGUN — Pearl Satin Titanium + Copper Induction Coils +
  //    Welded Dual-Ring Ballistic Rangefinder Tube + Side Laser Module
  // --------------------------------------------------------------------------
  } else if (id === "solaris-railgun") {
    const amberGlow = makeGlow(0xffb84d);
    const coreGlow = makeGlow(0xffe094);
    addMesh(group, extrudeSide([
      [-0.42, 0.072], [-0.14, 0.082], [0.22, 0.078], [0.26, 0.005], [0.16, -0.048],
      [-0.14, -0.044], [-0.26, -0.078], [-0.42, -0.072], [-0.435, 0.01],
    ], 0.058, 0.010), m.obsidian);
    addMesh(group, extrudeSide([
      [-0.16, 0.095], [0.26, 0.092], [0.30, 0.046], [0.22, 0.026], [-0.16, 0.032],
    ], 0.064, 0.009), m.pearlTitanium);
    for (const s of [-1, 1]) {
      addMesh(group, new RoundedBoxGeometry(0.006, 0.026, 0.24, 2, 0.003), m.obsidian, s * 0.033, 0.062, -0.04);
      for (const zv of [0.05, 0.0, -0.05, -0.10]) {
        addMesh(group, new RoundedBoxGeometry(0.004, 0.010, 0.032, 1, 0.002), amberGlow, s * 0.035, 0.062, zv);
      }
      // Heavy hydraulic recoil-absorption steel buffer pistons running along rear stock cheeks!
      addMesh(group, new THREE.CylinderGeometry(0.0085, 0.0085, 0.175, 10), m.darkSteel, s * 0.031, -0.006, 0.265, Math.PI / 2, 0, 0);
      addMesh(group, new THREE.CylinderGeometry(0.0055, 0.0055, 0.115, 10), m.chrome, s * 0.031, -0.006, 0.365, Math.PI / 2, 0, 0);
      addMesh(group, new THREE.CylinderGeometry(0.008, 0.008, 0.010, 10), m.knurledCopper, s * 0.033, 0.012, 0.07, 0, 0, Math.PI / 2);
      addMesh(group, new THREE.CylinderGeometry(0.008, 0.008, 0.010, 10), m.knurledCopper, s * 0.033, 0.012, -0.15, 0, 0, Math.PI / 2);
      // Machined rear heat-exchanger cooling louvres
      for (let f = 0; f < 5; f += 1) {
        addMesh(group, new RoundedBoxGeometry(0.006, 0.022, 0.008, 1, 0.0015), m.heatBlued, s * 0.032, 0.028, 0.155 - f * 0.016);
      }
    }
    // Illuminated 880 kJ Digital Capacitor Charge Readout mounted flush on LEFT receiver housing!
    addMesh(group, new RoundedBoxGeometry(0.008, 0.032, 0.096, 1, 0.002), m.darkSteel, -0.033, 0.018, -0.04);
    addMesh(group, new THREE.PlaneGeometry(0.088, 0.026), m.capDisplay, -0.0376, 0.018, -0.04, 0, -Math.PI / 2, 0);
    addHexScrews(group, [
      [-0.033, 0.080, 0.12], [-0.033, 0.080, -0.18],
      [0.033, 0.080, 0.12], [0.033, 0.080, -0.18],
    ], m.chrome, 0.0038);
    addQDSlingSwivel(group, -0.030, -0.032, 0.34, m.darkSteel, -1);
    addMesh(group, new RoundedBoxGeometry(0.054, 0.135, 0.024, 2, 0.006), m.rubber, 0, 0.0, 0.425);
    addMesh(group, new RoundedBoxGeometry(0.044, 0.022, 0.14, 2, 0.006), m.pearlTitanium, 0, 0.082, 0.28);

    for (const dy of [0.080, 0.022]) {
      addMesh(actionPart, extrudeSide([
        [0.24, dy + 0.016], [0.88, dy + 0.012], [0.91, dy], [0.88, dy - 0.012], [0.24, dy - 0.014],
      ], 0.052, 0.005), m.pearlTitanium);
      // Heat-blued electromagnetic track inner rail plates!
      addMesh(actionPart, new RoundedBoxGeometry(0.036, 0.006, 0.64, 1, 0.0015), m.heatBlued, 0, dy + (dy > 0.05 ? -0.015 : 0.015), -0.56);
      addMesh(actionPart, new RoundedBoxGeometry(0.022, 0.006, 0.62, 1, 0.0015), amberGlow, 0, dy + (dy > 0.05 ? -0.012 : 0.012), -0.56);
    }
    addMesh(actionPart, new THREE.CylinderGeometry(0.006, 0.006, 0.60, 10), coreGlow, 0, 0.051, -0.55, Math.PI / 2, 0, 0);
    for (let i = 0; i < 5; i += 1) {
      const z = -0.31 - i * 0.115;
      addMesh(actionPart, new THREE.TorusGeometry(0.036, 0.0068, 8, 18), m.knurledCopper, 0, 0.051, z);
      addMesh(actionPart, new THREE.TorusGeometry(0.036, 0.0065, 8, 18), m.copper, 0, 0.051, z - 0.014);
      // Crisp white ceramic high-voltage insulator collars flanking each accelerator coil!
      addMesh(actionPart, new THREE.TorusGeometry(0.038, 0.0034, 6, 16), m.ceramicInsulator, 0, 0.051, z - 0.007);
      for (const s of [-1, 1]) {
        addMesh(actionPart, new RoundedBoxGeometry(0.011, 0.048, 0.026, 2, 0.003), m.obsidian, s * 0.035, 0.051, z - 0.007);
        addMesh(actionPart, new THREE.CylinderGeometry(0.0028, 0.0028, 0.006, 6), m.chrome, s * 0.041, 0.066, z - 0.007, 0, 0, Math.PI / 2);
        addMesh(actionPart, new THREE.CylinderGeometry(0.0028, 0.0028, 0.006, 6), m.chrome, s * 0.041, 0.036, z - 0.007, 0, 0, Math.PI / 2);
      }
    }
    // Dual braided high-voltage copper busbar cables (LEFT & RIGHT) with brass hex bulkhead fittings!
    for (const s of [-1, 1]) {
      addTube(group, [
        [s * 0.036, 0.030, 0.06], [s * 0.048, 0.014, -0.08], [s * 0.046, 0.026, -0.24], [s * 0.034, 0.048, -0.30],
      ], 0.0068, m.knurledCopper, 16, 8);
      addMesh(group, new THREE.CylinderGeometry(0.010, 0.010, 0.016, 6), m.knurledBrass, s * 0.036, 0.030, 0.06, Math.PI / 2, 0, 0);
      addMesh(group, new THREE.CylinderGeometry(0.0095, 0.0095, 0.014, 6), m.knurledBrass, s * 0.034, 0.048, -0.30, Math.PI / 2, 0, 0);
    }

    const core = new THREE.Group();
    core.position.set(0, 0.062, -0.14);
    reloadPart.add(core);
    addMesh(core, new THREE.CylinderGeometry(0.021, 0.021, 0.145, 16), coreGlow, 0, 0, 0, Math.PI / 2, 0, 0);
    for (const zc of [-0.065, -0.024, 0.024, 0.065]) {
      addMesh(core, new THREE.CylinderGeometry(0.025, 0.025, 0.014, 16), m.knurledCopper, 0, 0, zc, Math.PI / 2, 0, 0);
    }
    // Knurled top extraction handle bar on the induction core!
    addMesh(core, new RoundedBoxGeometry(0.012, 0.010, 0.065, 2, 0.003), m.darkSteel, 0, 0.026, 0);

    for (const s of [-1, 1]) {
      addMesh(group, new THREE.CylinderGeometry(0.0065, 0.0055, 0.22, 8), m.darkSteel, s * 0.026, -0.004, -0.45, Math.PI / 2 + 0.06, 0, 0);
      for (const zn of [-0.42, -0.46, -0.50]) {
        addMesh(group, new THREE.TorusGeometry(0.0072, 0.0014, 6, 10), m.steel, s * 0.026, -0.006, zn);
      }
      addMesh(group, new THREE.CylinderGeometry(0.010, 0.010, 0.018, 8), m.rubber, s * 0.026, -0.012, -0.56, Math.PI / 2, 0, 0);
    }

    addMesh(group, extrudeSide([
      [-0.020, 0.0], [0.026, 0.0], [0.006, -0.068], [-0.022, -0.144], [-0.066, -0.135], [-0.036, -0.038],
    ], 0.042, 0.009), m.polymerBlack, 0, -0.038, 0.092);
    triggerPart = addTriggerAssembly(group, 0.038, -0.046, m.pearlTitanium, m.copper);

    addPicatinnyRail(group, 0.098, 0.14, -0.22, 0.030, m.darkSteel);
    const optic = addTubularRedDot(group, 0.102, 0.0, m.obsidian, m.copper, m.opticGlass, 0xffb84d, true);
    sightY = optic.sightCenterY;
    opticReticle = optic.reticle;

    muzzleY = 0.051; muzzleZ = -0.92;
    flashColor = 0xffc45c; flashScale = 1.55;
    adsZ = -0.32; adsFov = 46;
    casingType = null;
    hipPos.set(0.26, -0.215, -0.55);
    rightHandPose = { pos: [0.0, -0.050, 0.090], rot: [0.0, 0.0, 0.0] };
    leftHandPose = { pos: [-0.024, -0.012, -0.305], rot: [0.04, -0.12, 0.18] };

  // --------------------------------------------------------------------------
  // 3. VOID SCATTER — Deep Plum-Crimson + Dark Tungsten + Rotary Drum + SRO Ring
  // --------------------------------------------------------------------------
  } else if (id === "void-scatter") {
    const magentaGlow = makeGlow(0xff4da6);
    addMesh(group, extrudeSide([
      [-0.32, 0.088], [0.28, 0.086], [0.30, 0.015], [0.24, -0.045], [-0.14, -0.045], [-0.32, -0.072], [-0.34, 0.018],
    ], 0.070, 0.011), m.plumCrimson);
    addMesh(group, extrudeSide([
      [-0.28, 0.098], [0.34, 0.095], [0.36, 0.062], [-0.26, 0.062],
    ], 0.058, 0.008), m.tungsten);
    for (const s of [-1, 1]) {
      addMesh(group, new RoundedBoxGeometry(0.008, 0.036, 0.26, 2, 0.004), m.tungsten, s * 0.036, 0.024, -0.04);
      for (const zv of [0.04, -0.02, -0.08, -0.14]) {
        addMesh(group, new RoundedBoxGeometry(0.004, 0.014, 0.026, 1, 0.002), m.rubber, s * 0.040, 0.024, zv);
      }
      addMesh(group, new RoundedBoxGeometry(0.005, 0.006, 0.24, 1, 0.001), magentaGlow, s * 0.038, 0.052, -0.04);
    }
    addReceiverControls(group, -0.037, 0.012, 0.14, m.chrome, m.darkSteel, m.rubber);
    // Heavy bolted armor rivets, ordnance serial plate, QD sling loop & breaching scout flashlight!
    addMesh(group, new THREE.PlaneGeometry(0.088, 0.022), m.ordnanceStamp, -0.0358, -0.016, -0.02, 0, -Math.PI / 2, 0);
    addHexScrews(group, [
      [-0.036, 0.072, 0.16], [-0.036, 0.072, -0.18], [-0.036, -0.030, -0.18],
      [0.036, 0.072, 0.16], [0.036, 0.072, -0.18], [0.036, -0.030, -0.18],
    ], m.chrome, 0.0040);
    addQDSlingSwivel(group, -0.032, -0.016, 0.26, m.darkSteel, -1);
    addWeaponLight(group, 0.050, 0.044, -0.37, m.darkSteel, m.knurledSteel, m.flashlightLens, [0.020, 0.090, -0.22]);
    // Exposed steel recoil buffer guide rods flanking buttstock
    for (const s of [-1, 1]) {
      addMesh(group, new THREE.CylinderGeometry(0.0055, 0.0055, 0.16, 8), m.chrome, s * 0.030, -0.022, 0.23, Math.PI / 2, 0, 0);
    }
    addMesh(group, new RoundedBoxGeometry(0.060, 0.148, 0.026, 2, 0.008), m.rubber, 0, 0.005, 0.335);

    addMesh(group, latheForward([
      [0.038, 0.0], [0.038, 0.24], [0.035, 0.25], [0.035, 0.28],
    ], 18), m.tungsten, 0, 0.046, -0.26);
    // Perforated heavy cooling jacket ports + knurled gas regulator dial under shroud!
    for (const s of [-1, 1]) {
      for (const z of [-0.30, -0.35, -0.40, -0.45, -0.50]) {
        addMesh(group, new THREE.CylinderGeometry(0.0068, 0.0068, 0.008, 10), m.rubber, s * 0.037, 0.048, z, 0, 0, Math.PI / 2);
      }
    }
    addMesh(group, new THREE.CylinderGeometry(0.013, 0.013, 0.032, 14), m.knurledSteel, 0, 0.008, -0.525, Math.PI / 2, 0, 0);
    const triOffsets = [[0, 0.060], [-0.014, 0.036], [0.014, 0.036]];
    for (const [bx, by] of triOffsets) {
      addMesh(group, latheForward([
        [0.0115, 0.0], [0.011, 0.32], [0.0145, 0.34], [0.013, 0.38], [0.0095, 0.385],
      ], 14), m.chrome, bx, by, -0.26);
      // Heat-blued breacher standoff crowns on all 3 rotary choke barrels!
      addMesh(group, new THREE.CylinderGeometry(0.0135, 0.0125, 0.024, 12), m.heatBlued, bx, by, -0.635, Math.PI / 2, 0, 0);
    }
    // Massive serrated standoff breacher ring linking the tri-barrel cluster!
    addMesh(group, new THREE.TorusGeometry(0.037, 0.0046, 8, 20), m.heatBlued, 0, 0.046, -0.555);
    addMesh(group, new THREE.TorusGeometry(0.037, 0.0038, 8, 20), magentaGlow, 0, 0.046, -0.52);

    const drumHub = new THREE.Group();
    drumHub.position.set(0, -0.095, -0.105);
    reloadPart.add(drumHub);
    drumHub.add(drumPart);
    addMesh(drumPart, new THREE.CylinderGeometry(0.088, 0.088, 0.074, 24), m.tungsten, 0, 0, 0, Math.PI / 2, 0, 0);
    addMesh(drumPart, new THREE.CylinderGeometry(0.072, 0.072, 0.080, 20), m.plumCrimson, 0, 0, 0, Math.PI / 2, 0, 0);
    // Center knurled steel drum-winding key & reinforcement hub!
    addMesh(drumPart, new THREE.CylinderGeometry(0.022, 0.024, 0.090, 14), m.knurledSteel, 0, 0, 0, Math.PI / 2, 0, 0);
    addMesh(drumPart, new RoundedBoxGeometry(0.056, 0.010, 0.094, 1, 0.002), m.chrome, 0, 0, 0);
    addMesh(drumPart, new THREE.TorusGeometry(0.074, 0.0045, 8, 22), magentaGlow, 0, 0, 0.040);
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      addMesh(drumPart, new THREE.CylinderGeometry(0.011, 0.011, 0.078, 8), m.darkSteel, Math.cos(a) * 0.076, Math.sin(a) * 0.076, 0, Math.PI / 2, 0, 0);
      addMesh(drumPart, new THREE.CylinderGeometry(0.0075, 0.0075, 0.084, 8), m.brass, Math.cos(a) * 0.052, Math.sin(a) * 0.052, 0, Math.PI / 2, 0, 0);
      addMesh(drumPart, new THREE.CylinderGeometry(0.0028, 0.0028, 0.086, 6), m.chrome, Math.cos(a) * 0.052, Math.sin(a) * 0.052, 0, Math.PI / 2, 0, 0);
    }

    addMesh(group, new RoundedBoxGeometry(0.008, 0.026, 0.095, 1, 0.002), m.rubber, 0.036, 0.054, -0.04);
    addMesh(actionPart, new THREE.CapsuleGeometry(0.0075, 0.030, 4, 8), m.knurledSteel, 0.050, 0.062, -0.04, 0, 0, Math.PI / 2);

    addMesh(group, extrudeSide([
      [-0.020, 0.0], [0.028, 0.0], [0.008, -0.068], [-0.022, -0.145], [-0.068, -0.135], [-0.036, -0.038],
    ], 0.044, 0.009), m.polymerBlack, 0, -0.036, 0.115);
    triggerPart = addTriggerAssembly(group, 0.062, -0.044, m.tungsten, m.chrome);

    addPicatinnyRail(group, 0.100, 0.16, -0.28, 0.034, m.darkSteel);
    const optic = addCircularReflexOptic(group, 0.104, -0.02, m.tungsten, m.plumCrimson, m.opticGlass, 0xff4da6, 1.05);
    sightY = optic.sightCenterY;
    opticReticle = optic.reticle;

    muzzleY = 0.046; muzzleZ = -0.66;
    flashColor = 0xff7ad1; flashScale = 1.45;
    adsZ = -0.31; adsFov = 58;
    casingType = "shell-crimson";
    ejectPos.set(0.042, 0.056, -0.04);
    rightHandPose = { pos: [0.0, -0.048, 0.114], rot: [0.0, 0.0, 0.0] };
    leftHandPose = { pos: [-0.024, -0.016, -0.345], rot: [0.05, -0.14, 0.20] };

  // --------------------------------------------------------------------------
  // 4. HYPERION SMG — Arctic Ceramic White + Carbon + Top P90 Mag + Welded RMR
  // --------------------------------------------------------------------------
  } else if (id === "hyperion-smg") {
    const emeraldGlow = makeGlow(0x4dff9e);
    addMesh(group, extrudeSide([
      [-0.29, 0.062], [0.26, 0.072], [0.32, 0.020], [0.28, -0.045], [0.16, -0.075],
      [0.08, -0.042], [-0.08, -0.045], [-0.14, -0.125], [-0.28, -0.112], [-0.305, -0.02],
    ], 0.056, 0.011), m.ceramicWhite);
    addMesh(group, extrudeSide([
      [-0.25, 0.044], [0.22, 0.052], [0.24, -0.012], [-0.24, -0.024],
    ], 0.062, 0.008), m.carbon);
    addMesh(group, new RoundedBoxGeometry(0.052, 0.155, 0.022, 2, 0.007), m.rubber, 0, -0.026, 0.298);
    for (const s of [-1, 1]) {
      addMesh(group, new RoundedBoxGeometry(0.006, 0.016, 0.24, 2, 0.002), m.emeraldAnod, s * 0.032, 0.030, -0.06);
      addMesh(group, new RoundedBoxGeometry(0.004, 0.005, 0.18, 1, 0.001), emeraldGlow, s * 0.034, 0.030, -0.06);
      // Machined billet side Picatinny accessory rails on front cheek of P90!
      addMesh(group, new RoundedBoxGeometry(0.008, 0.014, 0.105, 1, 0.002), m.darkSteel, s * 0.032, 0.052, -0.22);
      addMesh(group, new THREE.CylinderGeometry(0.006, 0.006, 0.006, 10), m.steel, s * 0.032, -0.006, 0.08, 0, 0, Math.PI / 2);
      addMesh(group, new THREE.CylinderGeometry(0.006, 0.006, 0.006, 10), m.steel, s * 0.032, -0.006, -0.14, 0, 0, Math.PI / 2);
    }
    // Compact emerald-trimmed AN/PEQ laser on LEFT P90 rail + micro tactical light on RIGHT rail!
    addTacticalPeqLaser(group, -0.044, 0.054, -0.22, m.darkSteel, m.emeraldAnod, m.lensEmerald, emeraldGlow);
    addWeaponLight(group, 0.044, 0.054, -0.22, m.darkSteel, m.knurledSteel, m.flashlightLens);
    // Flush serial stencil plate + precision Torx chassis hardware + bottom brass ejection chute
    addMesh(group, new THREE.PlaneGeometry(0.078, 0.020), m.ordnanceStamp, -0.0318, -0.004, 0.16, 0, -Math.PI / 2, 0);
    addHexScrews(group, [
      [-0.032, 0.034, 0.18], [-0.032, -0.032, 0.18], [-0.032, 0.034, -0.18],
      [0.032, 0.034, 0.18], [0.032, -0.032, 0.18], [0.032, 0.034, -0.18],
    ], m.chrome, 0.0032);
    addQDSlingSwivel(group, -0.030, -0.068, 0.22, m.darkSteel, -1);

    addMesh(group, latheForward([
      [0.023, 0.0], [0.022, 0.21], [0.019, 0.235], [0.022, 0.255], [0.018, 0.27],
    ], 18), m.chrome, 0, 0.032, -0.29);
    // Knurled suppressor collar + heat-blued ported muzzle crown!
    addMesh(group, new THREE.CylinderGeometry(0.0245, 0.0245, 0.022, 16), m.knurledSteel, 0, 0.032, -0.31, Math.PI / 2, 0, 0);
    addMesh(group, new THREE.CylinderGeometry(0.0225, 0.021, 0.034, 16), m.heatBlued, 0, 0.032, -0.535, Math.PI / 2, 0, 0);
    for (const zs of [-0.35, -0.41, -0.47]) {
      addMesh(group, new THREE.TorusGeometry(0.0228, 0.0026, 6, 16), m.emeraldAnod, 0, 0.032, zs);
    }

    const topMag = new THREE.Group();
    topMag.position.set(0, 0.082, -0.055);
    reloadPart.add(topMag);
    addMesh(topMag, new RoundedBoxGeometry(0.044, 0.024, 0.30, 2, 0.006), m.smokedPoly);
    // 13 Detailed horizontal 5.7mm brass cartridges with copper bullet tips visible inside smoked P90 mag!
    for (let i = 0; i < 13; i += 1) {
      const zc = 0.118 - i * 0.019;
      addMesh(topMag, new THREE.CylinderGeometry(0.0038, 0.0038, 0.026, 8), m.brass, -0.004, -0.002, zc, 0, 0, Math.PI / 2);
      addMesh(topMag, new THREE.ConeGeometry(0.0038, 0.011, 8), m.copper, 0.014, -0.002, zc, 0, 0, -Math.PI / 2);
    }
    // Dual spring-loaded emerald rear magazine release latches & polymer follower ramp
    addMesh(topMag, new RoundedBoxGeometry(0.046, 0.026, 0.024, 2, 0.004), m.emeraldAnod, 0, 0, 0.145);
    for (const s of [-1, 1]) {
      addMesh(topMag, new RoundedBoxGeometry(0.006, 0.014, 0.028, 1, 0.002), m.knurledSteel, s * 0.024, 0, 0.132);
    }

    addMesh(actionPart, new THREE.CapsuleGeometry(0.0065, 0.024, 4, 8), m.emeraldAnod, -0.036, 0.056, -0.18, 0, 0, Math.PI / 2);

    addMesh(group, extrudeSide([
      [-0.018, 0.0], [0.024, 0.0], [0.008, -0.062], [-0.018, -0.128], [-0.058, -0.122], [-0.032, -0.036],
    ], 0.038, 0.008), m.polymerBlack, 0, -0.028, 0.018);
    triggerPart = addTriggerAssembly(group, -0.036, -0.038, m.ceramicWhite, m.emeraldAnod);

    // Bridge + welded RMR nested squarely into top of bridge
    addMesh(group, extrudeSide([
      [0.10, 0.062], [0.25, 0.062], [0.22, 0.112], [0.12, 0.112],
    ], 0.036, 0.005), m.ceramicWhite);
    const optic = addMicroRmrOptic(group, 0.109, -0.165, m.darkSteel, m.emeraldAnod, m.opticGlass, 0x4dff9e);
    sightY = optic.sightCenterY;
    opticReticle = optic.reticle;

    muzzleY = 0.032; muzzleZ = -0.57;
    flashColor = 0x7effc0; flashScale = 0.62;
    adsZ = -0.28; adsFov = 58;
    casingType = "brass-pistol";
    ejectPos.set(0.032, 0.022, 0.02);
    hipPos.set(0.23, -0.195, -0.49);
    rightHandPose = { pos: [0.0, -0.042, 0.016], rot: [0.0, 0.0, 0.0] };
    leftHandPose = { pos: [-0.020, -0.034, -0.225], rot: [0.06, -0.14, 0.20] };

  // --------------------------------------------------------------------------
  // 5. CRYO CARBINE — Frosted Glacier Silver + Deep Cobalt + Clear N2 Canister
  //    + Welded Dual-Ring Tubular Aimpoint Micro
  // --------------------------------------------------------------------------
  } else if (id === "cryo-carbine") {
    const iceGlow = makeGlow(0x66dcff);
    const frostCore = makeGlow(0xc8f6ff);
    addMesh(group, extrudeSide([
      [-0.35, 0.070], [-0.14, 0.078], [0.22, 0.080], [0.25, 0.008], [0.18, -0.044],
      [-0.14, -0.044], [-0.34, -0.068], [-0.365, 0.012],
    ], 0.056, 0.010), m.cobaltAnod);
    addMesh(group, extrudeSide([
      [-0.14, 0.094], [0.46, 0.088], [0.48, 0.052], [0.44, 0.028], [-0.14, 0.038],
    ], 0.052, 0.008), m.glacierSilver);
    addMesh(group, new RoundedBoxGeometry(0.048, 0.132, 0.022, 2, 0.006), m.rubber, 0, 0.002, 0.358);
    // Brass-bezel analog cryo pressure gauge with protective steel guard ring + serial stencil!
    addMesh(group, new THREE.CylinderGeometry(0.016, 0.016, 0.014, 16), m.knurledBrass, -0.032, 0.054, 0.035, 0, 0, Math.PI / 2);
    addMesh(group, new THREE.CircleGeometry(0.0125, 16), m.cryoGauge, -0.040, 0.054, 0.035, 0, -Math.PI / 2, 0);
    addMesh(group, new THREE.TorusGeometry(0.0165, 0.0022, 6, 16), m.steel, -0.039, 0.054, 0.035, 0, Math.PI / 2, 0);
    addMesh(group, new THREE.PlaneGeometry(0.076, 0.020), m.ordnanceStamp, -0.0288, 0.016, 0.14, 0, -Math.PI / 2, 0);
    addHexScrews(group, [
      [-0.029, 0.078, 0.10], [-0.029, 0.078, -0.18], [-0.029, 0.078, -0.40],
      [0.029, 0.078, 0.10], [0.029, 0.078, -0.18], [0.029, 0.078, -0.40],
    ], m.chrome, 0.0034);
    addQDSlingSwivel(group, -0.026, -0.018, 0.28, m.steel, -1);
    addReceiverControls(group, -0.030, 0.016, 0.14, m.glacierSilver, m.brass, m.darkSteel);
    // Compact cryogenic sapphire-lens tactical rangefinder/light on RIGHT handguard!
    addWeaponLight(group, 0.040, 0.050, -0.36, m.cobaltAnod, m.knurledSteel, m.lensSapphire);

    addMesh(group, latheForward([
      [0.017, 0.0], [0.016, 0.43], [0.024, 0.45], [0.021, 0.50], [0.017, 0.51],
    ], 16), m.glacierSilver, 0, 0.048, -0.22);
    // Frosted cryogenic slotted diffuser muzzle compensator!
    addMesh(group, new THREE.CylinderGeometry(0.0245, 0.022, 0.048, 16), m.knurledSteel, 0, 0.048, -0.69, Math.PI / 2, 0, 0);
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      addMesh(group, new RoundedBoxGeometry(0.004, 0.006, 0.030, 1, 0.001), iceGlow, Math.cos(a) * 0.023, 0.048 + Math.sin(a) * 0.023, -0.69);
    }
    for (let i = 0; i < 9; i += 1) {
      addMesh(group, new THREE.CylinderGeometry(0.0275, 0.0275, 0.0055, 16), i % 3 === 0 ? m.cobaltAnod : m.glacierSilver, 0, 0.048, -0.26 - i * 0.034, Math.PI / 2, 0, 0);
    }
    addMesh(group, new THREE.CylinderGeometry(0.007, 0.007, 0.34, 10), iceGlow, 0, 0.022, -0.41, Math.PI / 2, 0, 0);

    const tank = new THREE.Group();
    tank.position.set(-0.054, 0.018, -0.105);
    reloadPart.add(tank);
    addMesh(tank, new THREE.CylinderGeometry(0.015, 0.015, 0.175, 14), frostCore, 0, 0, 0, Math.PI / 2, 0, 0);
    // Internal metallic thermal exchange core rings visible right inside the frosted glass cylinder!
    for (const zi of [-0.05, 0, 0.05]) {
      addMesh(tank, new THREE.TorusGeometry(0.0175, 0.0022, 6, 14), m.glacierSilver, 0, 0, zi);
    }
    addMesh(tank, new THREE.CylinderGeometry(0.025, 0.025, 0.19, 18), m.cryoGlass, 0, 0, 0, Math.PI / 2, 0, 0);
    for (const zt of [-0.098, 0.098]) {
      addMesh(tank, new THREE.CylinderGeometry(0.0285, 0.0285, 0.024, 16), m.knurledBrass, 0, 0, zt, Math.PI / 2, 0, 0);
    }
    // Knurled quick-release pressure relief valve on rear cap!
    addMesh(tank, new THREE.CylinderGeometry(0.010, 0.010, 0.016, 10), m.chrome, 0, 0, 0.116, Math.PI / 2, 0, 0);
    for (let r = 0; r < 3; r += 1) {
      const a = (r / 3) * Math.PI * 2 + 0.5;
      addMesh(tank, new THREE.CylinderGeometry(0.0030, 0.0030, 0.198, 6), m.steel, Math.cos(a) * 0.027, Math.sin(a) * 0.027, 0, Math.PI / 2, 0, 0);
    }
    // Twin braided cryogenic transfer hoses with brass hex nuts connecting tank to receiver & barrel manifold!
    addTube(group, [
      [-0.054, 0.020, -0.21], [-0.050, 0.036, -0.28], [-0.022, 0.044, -0.32],
    ], 0.006, m.knurledSteel, 12, 8);
    addTube(group, [
      [-0.054, 0.008, -0.01], [-0.048, -0.010, 0.04], [-0.028, -0.004, 0.06],
    ], 0.005, m.knurledSteel, 10, 8);
    addMesh(group, new THREE.CylinderGeometry(0.009, 0.009, 0.012, 6), m.knurledBrass, -0.054, 0.020, -0.21, Math.PI / 2, 0, 0);
    addMesh(actionPart, new THREE.CapsuleGeometry(0.0065, 0.028, 4, 8), m.knurledBrass, 0.038, 0.066, -0.03, 0, 0, Math.PI / 2);

    addMesh(group, extrudeSide([
      [-0.020, 0.0], [0.026, 0.0], [0.006, -0.064], [-0.022, -0.138], [-0.064, -0.130], [-0.036, -0.036],
    ], 0.040, 0.009), m.polymerBlack, 0, -0.036, 0.088);
    triggerPart = addTriggerAssembly(group, 0.034, -0.044, m.glacierSilver, m.brass);

    addPicatinnyRail(group, 0.097, 0.13, -0.32, 0.028, m.darkSteel);
    const optic = addTubularRedDot(group, 0.100, -0.02, m.cobaltAnod, m.glacierSilver, m.opticGlass, 0x66dcff, false);
    sightY = optic.sightCenterY;
    opticReticle = optic.reticle;

    muzzleY = 0.048; muzzleZ = -0.74;
    flashColor = 0x8ae8ff; flashScale = 1.00;
    adsZ = -0.30; adsFov = 54;
    casingType = null;
    rightHandPose = { pos: [0.0, -0.048, 0.086], rot: [0.0, 0.0, 0.0] };
    leftHandPose = { pos: [-0.022, -0.016, -0.315], rot: [0.04, -0.12, 0.18] };

  // --------------------------------------------------------------------------
  // 6. VOLT BURST — Raw Gunmetal + Exposed Copper Coils + Welded Carry-Handle SRO
  // --------------------------------------------------------------------------
  } else if (id === "volt-burst") {
    const arcGlow = makeGlow(0xff8c2b);
    addMesh(group, extrudeSide([
      [-0.34, 0.072], [-0.12, 0.082], [0.34, 0.082], [0.37, 0.015], [0.28, -0.042],
      [-0.14, -0.042], [-0.34, -0.066], [-0.355, 0.016],
    ], 0.056, 0.009), m.rawGunmetal);
    for (const s of [-1, 1]) {
      addMesh(group, new RoundedBoxGeometry(0.008, 0.042, 0.28, 2, 0.004), m.darkSteel, s * 0.030, 0.028, -0.02);
      addMesh(group, new RoundedBoxGeometry(0.006, 0.016, 0.15, 2, 0.003), m.safetyOrange, s * 0.033, 0.044, -0.03);
      addMesh(group, new RoundedBoxGeometry(0.004, 0.006, 0.12, 1, 0.001), arcGlow, s * 0.035, 0.022, -0.04);
    }
    addReceiverControls(group, -0.033, 0.006, 0.12, m.copper, m.safetyOrange, m.rubber);
    // Illuminated high-voltage capacitor bar display + braided safety-orange power conduit on LEFT receiver!
    addMesh(group, new RoundedBoxGeometry(0.006, 0.024, 0.072, 1, 0.002), m.darkSteel, -0.033, 0.032, 0.04);
    addMesh(group, new THREE.PlaneGeometry(0.064, 0.019), m.capDisplay, -0.0365, 0.032, 0.04, 0, -Math.PI / 2, 0);
    addTube(group, [
      [-0.034, 0.010, -0.06], [-0.044, -0.002, -0.14], [-0.042, 0.014, -0.26], [-0.034, 0.042, -0.36],
    ], 0.0052, m.safetyOrange, 14, 8);
    addHexScrews(group, [
      [-0.031, 0.064, 0.14], [-0.031, 0.064, -0.18], [-0.031, 0.064, -0.32],
      [0.031, 0.064, 0.14], [0.031, 0.064, -0.18], [0.031, 0.064, -0.32],
    ], m.chrome, 0.0036);
    addQDSlingSwivel(group, -0.028, -0.024, 0.27, m.darkSteel, -1);
    addWeaponLight(group, 0.044, 0.048, -0.28, m.darkSteel, m.safetyOrange, m.flashlightLens);
    addMesh(group, new RoundedBoxGeometry(0.048, 0.132, 0.024, 2, 0.006), m.rubber, 0, 0.003, 0.348);

    for (const [by, extraLen] of [[0.068, 0.04], [0.032, 0.0]]) {
      addMesh(group, latheForward([
        [0.0125, 0.0], [0.0115, 0.32 + extraLen], [0.016, 0.35 + extraLen], [0.014, 0.40 + extraLen], [0.011, 0.42 + extraLen],
      ], 14), m.darkSteel, 0, by, -0.34);
      // Heat-blued duplex flash compensators on BOTH over-under barrels!
      addMesh(group, new THREE.CylinderGeometry(0.0155, 0.014, 0.042, 12), m.heatBlued, 0, by, -0.71 - extraLen, Math.PI / 2, 0, 0);
    }
    // Front steel figure-8 barrel bridge clamp tying over-under duplex barrels solidly together!
    addMesh(group, new RoundedBoxGeometry(0.034, 0.064, 0.022, 2, 0.004), m.rawGunmetal, 0, 0.050, -0.64);
    for (let i = 0; i < 6; i += 1) {
      const z = -0.37 - i * 0.048;
      addMesh(group, new THREE.TorusGeometry(0.034, 0.0054, 8, 18), m.knurledCopper, 0, 0.050, z);
      addMesh(group, new THREE.TorusGeometry(0.0355, 0.0024, 6, 16), m.ceramicInsulator, 0, 0.050, z - 0.012);
    }
    for (const s of [-1, 1]) {
      addMesh(group, new THREE.CylinderGeometry(0.0045, 0.0045, 0.30, 8), arcGlow, s * 0.035, 0.050, -0.50, Math.PI / 2, 0, 0);
      addMesh(group, new THREE.CylinderGeometry(0.0125, 0.0125, 0.115, 12), m.knurledCopper, s * 0.036, 0.004, -0.18, Math.PI / 2, 0, 0);
      addMesh(group, new THREE.CylinderGeometry(0.0135, 0.0135, 0.014, 10), m.darkSteel, s * 0.036, 0.004, -0.125, Math.PI / 2, 0, 0);
      addMesh(group, new THREE.CylinderGeometry(0.0135, 0.0135, 0.014, 10), m.darkSteel, s * 0.036, 0.004, -0.235, Math.PI / 2, 0, 0);
    }

    const mag = new THREE.Group();
    mag.position.set(0, -0.044, -0.088);
    reloadPart.add(mag);
    addMesh(mag, extrudeSide([
      [-0.032, 0.016], [0.034, 0.016], [0.058, -0.155], [-0.006, -0.155],
    ], 0.040, 0.006), m.darkSteel);
    addMesh(mag, new THREE.PlaneGeometry(0.026, 0.070), m.magWindow, -0.0206, -0.052, -0.014, 0, -Math.PI / 2, 0.14);
    addMesh(mag, new RoundedBoxGeometry(0.044, 0.045, 0.068, 2, 0.004), m.hazardStripe, 0, -0.105, -0.022, 0.14, 0, 0);
    addMesh(mag, new RoundedBoxGeometry(0.044, 0.016, 0.070, 2, 0.004), m.safetyOrange, 0, -0.152, -0.028, 0.14, 0, 0);

    addMesh(actionPart, new THREE.CapsuleGeometry(0.0065, 0.030, 4, 8), m.safetyOrange, -0.038, 0.072, -0.10, 0, 0, Math.PI / 2);

    addMesh(group, extrudeSide([
      [-0.10, 0.078], [-0.06, 0.122], [0.24, 0.122], [0.28, 0.078], [0.24, 0.078],
      [0.21, 0.106], [-0.03, 0.106], [-0.06, 0.078],
    ], 0.030, 0.005), m.rawGunmetal);
    // Seated 3mm down into carry handle spine so zero gap ever shows!
    const optic = addCircularReflexOptic(group, 0.119, -0.08, m.darkSteel, m.safetyOrange, m.opticGlass, 0xff7b29, 0.92);
    sightY = optic.sightCenterY;
    opticReticle = optic.reticle;

    addMesh(group, extrudeSide([
      [-0.020, 0.0], [0.026, 0.0], [0.006, -0.064], [-0.022, -0.140], [-0.064, -0.132], [-0.036, -0.036],
    ], 0.040, 0.009), m.polymerBlack, 0, -0.034, 0.088);
    triggerPart = addTriggerAssembly(group, 0.034, -0.042, m.rawGunmetal, m.safetyOrange);

    muzzleY = 0.052; muzzleZ = -0.79;
    flashColor = 0xff9e44; flashScale = 1.12;
    adsZ = -0.30; adsFov = 54;
    casingType = null;
    rightHandPose = { pos: [0.0, -0.046, 0.086], rot: [0.0, 0.0, 0.0] };
    leftHandPose = { pos: [-0.022, -0.016, -0.305], rot: [0.04, -0.12, 0.18] };

  // --------------------------------------------------------------------------
  // 7. STRIKER DMR — OD Green Cerakote + Solidly Welded Dual Scope Mounts +
  //    Tank Muzzle Brake (Twin Side Flame Jets!) + Turning Sniper Bolt
  // --------------------------------------------------------------------------
  } else if (id === "striker-dmr") {
    addMesh(group, extrudeSide([
      [-0.44, 0.060], [-0.14, 0.072], [0.36, 0.064], [0.38, 0.022], [0.34, 0.006],
      [0.14, 0.002], [0.12, -0.038], [-0.14, -0.036], [-0.24, -0.022], [-0.30, -0.074],
      [-0.44, -0.074], [-0.455, 0.004],
    ], 0.052, 0.009), m.oliveDrab);
    for (const s of [-1, 1]) {
      addMesh(group, new RoundedBoxGeometry(0.006, 0.020, 0.22, 2, 0.003), m.darkSteel, s * 0.027, 0.032, -0.04);
      for (const zm of [-0.21, -0.27, -0.33]) {
        addMesh(group, new RoundedBoxGeometry(0.005, 0.011, 0.034, 1, 0.002), m.rubber, s * 0.027, 0.036, zm);
      }
      // Adjustable cheek-riser steel guide posts & knurled thumbwheel nuts!
      addMesh(group, new THREE.CylinderGeometry(0.009, 0.009, 0.010, 12), m.knurledSteel, s * 0.027, 0.018, 0.24, 0, 0, Math.PI / 2);
      addMesh(group, new THREE.CylinderGeometry(0.009, 0.009, 0.010, 12), m.knurledSteel, s * 0.027, 0.018, 0.32, 0, 0, Math.PI / 2);
    }
    // Ordnance serial plate, QD sling sockets & rear precision stock monopod foot!
    addMesh(group, new THREE.PlaneGeometry(0.082, 0.020), m.ordnanceStamp, -0.0268, 0.026, -0.05, 0, -Math.PI / 2, 0);
    addHexScrews(group, [
      [-0.027, 0.052, 0.08], [-0.027, 0.052, -0.14], [-0.027, 0.012, -0.14],
      [0.027, 0.052, 0.08], [0.027, 0.052, -0.14], [0.027, 0.012, -0.14],
    ], m.chrome, 0.0034);
    addQDSlingSwivel(group, -0.027, -0.018, 0.36, m.darkSteel, -1);
    addQDSlingSwivel(group, -0.027, 0.022, -0.35, m.darkSteel, -1);
    // Adjustable precision rear stock monopod column!
    addMesh(group, new THREE.CylinderGeometry(0.009, 0.009, 0.044, 10), m.knurledSteel, 0, -0.078, 0.38);
    addMesh(group, new THREE.CylinderGeometry(0.013, 0.013, 0.014, 10), m.rubber, 0, -0.102, 0.38);
    addMesh(group, new RoundedBoxGeometry(0.044, 0.026, 0.145, 3, 0.009), m.coyoteTan, 0, 0.076, 0.28);
    for (const zp of [0.24, 0.32]) {
      addMesh(group, new THREE.CylinderGeometry(0.0045, 0.0045, 0.032, 8), m.chrome, 0, 0.062, zp);
    }
    addMesh(group, new RoundedBoxGeometry(0.046, 0.132, 0.022, 2, 0.006), m.rubber, 0, -0.006, 0.448);

    addMesh(group, latheForward([
      [0.025, -0.12], [0.025, 0.22], [0.022, 0.24],
    ], 18), m.parkerized, 0, 0.060, 0);
    addMesh(group, latheForward([
      [0.0175, 0.0], [0.0145, 0.56], [0.0135, 0.62], [0.021, 0.635], [0.018, 0.66],
    ], 18), m.parkerized, 0, 0.060, -0.22);
    // Match-grade longitudinal fluted heavy sniper barrel + massive 3-chamber heat-blued Barrett tank brake!
    addFlutedBarrelRibs(group, 0.060, -0.26, -0.80, 0.0155, m.darkSteel, 6);
    addMesh(group, new THREE.CylinderGeometry(0.019, 0.019, 0.018, 14), m.knurledSteel, 0, 0.060, -0.845, Math.PI / 2, 0, 0);
    addMesh(group, new RoundedBoxGeometry(0.048, 0.028, 0.086, 2, 0.004), m.darkSteel, 0, 0.060, -0.895);
    addMesh(group, new RoundedBoxGeometry(0.050, 0.026, 0.018, 2, 0.003), m.heatBlued, 0, 0.060, -0.935);
    for (const zb of [-0.865, -0.895, -0.922]) {
      addMesh(group, new RoundedBoxGeometry(0.052, 0.015, 0.014, 1, 0.002), m.heatBlued, 0, 0.060, zb);
    }

    const boltPivot = new THREE.Group();
    boltPivot.position.set(0, 0.060, 0.06);
    actionPart.add(boltPivot);
    addMesh(boltPivot, new THREE.CylinderGeometry(0.014, 0.014, 0.14, 14), m.chrome, 0, 0, -0.04, Math.PI / 2, 0, 0);
    // Fluted sniper bolt grooves & oversized diamond-knurled tactical bolt knob!
    addFlutedBarrelRibs(boltPivot, 0, -0.095, 0.015, 0.0145, m.darkSteel, 4);
    addMesh(boltPivot, new THREE.CylinderGeometry(0.0155, 0.0155, 0.016, 14), m.darkSteel, 0, 0, 0.032, Math.PI / 2, 0, 0);
    addTube(boltPivot, [
      [0.016, 0.0, 0.01], [0.044, -0.004, 0.018], [0.056, -0.028, 0.032],
    ], 0.0055, m.darkSteel, 8, 8);
    addMesh(boltPivot, new THREE.SphereGeometry(0.0135, 14, 12), m.knurledSteel, 0.058, -0.034, 0.035);

    // PRECISION VARIABLE SNIPER SCOPE — 100% SOLID FULL-HEIGHT CNC MOUNT PEDESTALS + KNURLED TURRETS + THROW LEVER + SUNSHADE!
    addPicatinnyRail(group, 0.088, 0.11, -0.26, 0.028, m.darkSteel);
    const scopeY = 0.148;
    const scopeExterior = new THREE.Group();
    group.add(scopeExterior);
    addMesh(scopeExterior, new RoundedBoxGeometry(0.026, 0.014, 0.20, 2, 0.003), m.darkSteel, 0, 0.097, -0.06);
    for (const zr of [0.02, -0.14]) {
      addMesh(scopeExterior, new RoundedBoxGeometry(0.030, 0.038, 0.024, 2, 0.003), m.darkSteel, 0, 0.109, zr);
      addMesh(scopeExterior, new THREE.TorusGeometry(0.0272, 0.0048, 8, 22), m.darkSteel, 0, scopeY, zr);
      addMesh(scopeExterior, new THREE.CylinderGeometry(0.0042, 0.0042, 0.036, 8), m.steel, 0, 0.099, zr, 0, 0, Math.PI / 2);
      // 4 silver Torx scope-ring cap screws on each mount ring!
      for (const s of [-1, 1]) {
        addMesh(scopeExterior, new THREE.CylinderGeometry(0.0024, 0.0024, 0.006, 6), m.chrome, s * 0.027, scopeY + 0.012, zr + 0.006);
        addMesh(scopeExterior, new THREE.CylinderGeometry(0.0024, 0.0024, 0.006, 6), m.chrome, s * 0.027, scopeY + 0.012, zr - 0.006);
      }
    }
    addMesh(scopeExterior, latheForward([
      [0.0285, -0.135], [0.0285, -0.075], [0.0258, -0.052], [0.0258, 0.12],
      [0.031, 0.18], [0.0325, 0.29], [0.029, 0.295],
    ], 26), m.darkSteel, 0, scopeY, 0.04);
    // Sapphire-coated objective glass lens & knurled magnification ring + throw lever!
    addMesh(scopeExterior, new THREE.CircleGeometry(0.029, 20), m.lensSapphire, 0, scopeY, -0.254, 0, Math.PI, 0);
    addMesh(scopeExterior, new THREE.CylinderGeometry(0.0282, 0.0282, 0.022, 20), m.knurledSteel, 0, scopeY, 0.092, Math.PI / 2, 0, 0);
    addMesh(scopeExterior, new THREE.CylinderGeometry(0.0036, 0.0036, 0.024, 8), m.coyoteTan, -0.026, scopeY + 0.022, 0.092, 0, 0, 0.65);
    // Knurled micrometer elevation, windage & parallax turrets + side cosine angle indicator!
    addMesh(scopeExterior, new THREE.CylinderGeometry(0.011, 0.011, 0.026, 14), m.knurledSteel, 0, scopeY + 0.032, -0.055);
    addMesh(scopeExterior, new THREE.TorusGeometry(0.0112, 0.0018, 6, 14), m.coyoteTan, 0, scopeY + 0.038, -0.055, Math.PI / 2, 0, 0);
    addMesh(scopeExterior, new THREE.CylinderGeometry(0.010, 0.010, 0.022, 14), m.knurledSteel, 0.031, scopeY, -0.055, 0, 0, Math.PI / 2);
    addMesh(scopeExterior, new THREE.CylinderGeometry(0.010, 0.010, 0.022, 14), m.knurledSteel, -0.031, scopeY, -0.055, 0, 0, Math.PI / 2);
    addMesh(scopeExterior, new RoundedBoxGeometry(0.008, 0.016, 0.028, 1, 0.002), m.coyoteTan, -0.026, scopeY - 0.028, -0.06);
    addMesh(group, new THREE.TorusGeometry(0.0274, 0.0038, 10, 28), m.rubber, 0, scopeY, 0.176);
    addMesh(group, new THREE.CircleGeometry(0.0256, 28), m.sniperLens, 0, scopeY, 0.1755);
    group.userData._scopeExterior = scopeExterior;
    sightY = scopeY;

    // Notched Harris-style folding steel bipod with recoil tension springs & mounting yoke!
    addMesh(group, new RoundedBoxGeometry(0.044, 0.018, 0.036, 2, 0.003), m.darkSteel, 0, 0.002, -0.35);
    for (const s of [-1, 1]) {
      addMesh(group, new THREE.CylinderGeometry(0.0065, 0.0055, 0.24, 8), m.darkSteel, s * 0.024, -0.002, -0.45, Math.PI / 2 + 0.05, 0, 0);
      for (const zn of [-0.41, -0.45, -0.49, -0.53]) {
        addMesh(group, new THREE.TorusGeometry(0.0070, 0.0014, 6, 10), m.steel, s * 0.024, -0.004, zn);
      }
      addMesh(group, new THREE.CylinderGeometry(0.0035, 0.0035, 0.075, 6), m.knurledSteel, s * 0.015, -0.006, -0.40, Math.PI / 2, 0, s * 0.12);
      addMesh(group, new THREE.CylinderGeometry(0.0095, 0.0095, 0.018, 8), m.rubber, s * 0.024, -0.010, -0.57, Math.PI / 2, 0, 0);
    }

    const mag = new THREE.Group();
    mag.position.set(0, -0.036, -0.072);
    reloadPart.add(mag);
    addMesh(mag, new RoundedBoxGeometry(0.036, 0.115, 0.072, 2, 0.006), m.parkerized, 0, -0.052, 0);
    addMesh(mag, new THREE.PlaneGeometry(0.026, 0.068), m.magWindow, -0.0186, -0.052, 0, 0, -Math.PI / 2, 0);
    addMesh(mag, new RoundedBoxGeometry(0.040, 0.016, 0.076, 2, 0.004), m.coyoteTan, 0, -0.108, 0);

    addMesh(group, extrudeSide([
      [-0.020, 0.0], [0.025, 0.0], [0.006, -0.064], [-0.020, -0.138], [-0.062, -0.130], [-0.034, -0.036],
    ], 0.038, 0.009), m.polymerBlack, 0, -0.032, 0.095);
    triggerPart = addTriggerAssembly(group, 0.042, -0.040, m.oliveDrab, m.chrome);

    muzzleY = 0.060; muzzleZ = -0.94;
    flashColor = 0xffc86a; flashScale = 1.40;
    sideBrakeJets = true;
    adsZ = -0.275; adsFov = 36;
    casingType = "brass-heavy";
    ejectPos.set(0.032, 0.066, -0.02);
    hipPos.set(0.26, -0.21, -0.55);
    rightHandPose = { pos: [0.0, -0.044, 0.094], rot: [0.0, 0.0, 0.0] };
    leftHandPose = { pos: [-0.020, -0.010, -0.300], rot: [0.04, -0.12, 0.18] };

  // --------------------------------------------------------------------------
  // 8. SCOUT PISTOL — Brushed Stainless Slide + Visible Two-Handed Pistol Grip
  //    with Gloved Index Finger Right on the Animated Trigger!
  // --------------------------------------------------------------------------
  } else if (id === "scout-pistol") {
    const tritiumGlow = makeGlow(0x4dff9e);
    addMesh(group, extrudeSide([
      [-0.088, 0.034], [0.165, 0.034], [0.175, 0.006], [0.155, -0.004], [0.022, -0.004],
      [0.008, -0.032], [-0.024, -0.148], [-0.084, -0.136], [-0.056, -0.022], [-0.102, 0.018],
    ], 0.034, 0.006), m.polymerBlack);
    addMesh(group, new RoundedBoxGeometry(0.005, 0.008, 0.038, 1, 0.002), m.darkSteel, -0.019, 0.026, 0.004);
    addMesh(group, new THREE.CylinderGeometry(0.006, 0.006, 0.006, 10), m.darkSteel, -0.019, 0.022, -0.062, 0, 0, Math.PI / 2);
    addMesh(group, new THREE.CylinderGeometry(0.0055, 0.0055, 0.006, 10), m.steel, -0.019, -0.016, 0.012, 0, 0, Math.PI / 2);
    // Ambidextrous competition thumb safeties, stainless grip screws & flared rose-copper competition magwell!
    for (const s of [-1, 1]) {
      addMesh(group, new RoundedBoxGeometry(0.006, 0.008, 0.026, 1, 0.002), m.roseCopper, s * 0.019, 0.032, 0.064, -0.18, 0, 0);
      addMesh(group, new RoundedBoxGeometry(0.004, 0.088, 0.040, 2, 0.002), m.carbon, s * 0.0175, -0.068, 0.042, 0.22, 0, 0);
      addMesh(group, new THREE.CylinderGeometry(0.0032, 0.0032, 0.005, 6), m.chrome, s * 0.0195, -0.038, 0.035, 0, 0, Math.PI / 2);
      addMesh(group, new THREE.CylinderGeometry(0.0032, 0.0032, 0.005, 6), m.chrome, s * 0.0195, -0.102, 0.050, 0, 0, Math.PI / 2);
    }
    addMesh(group, new RoundedBoxGeometry(0.044, 0.018, 0.070, 2, 0.005), m.roseCopper, 0, -0.142, 0.056, 0.18, 0, 0);
    triggerPart = addTriggerAssembly(group, -0.030, -0.004, m.polymerBlack, m.roseCopper);
    // Skeletonized competition external hammer + rose-copper beavertail grip safety!
    addMesh(group, new THREE.TorusGeometry(0.009, 0.0032, 6, 12), m.darkSteel, 0, 0.048, 0.098, 0, Math.PI / 2, 0);
    addMesh(group, new RoundedBoxGeometry(0.022, 0.048, 0.014, 2, 0.004), m.roseCopper, 0, -0.008, 0.076, 0.25, 0, 0);

    // Fluted rose-copper match barrel + ported competition compensator with heat-blued blast ports!
    addMesh(group, latheForward([
      [0.0105, 0.0], [0.010, 0.20], [0.012, 0.228], [0.0095, 0.236],
    ], 16), m.roseCopper, 0, 0.056, 0.01);
    addMesh(group, new RoundedBoxGeometry(0.032, 0.034, 0.036, 2, 0.005), m.roseCopper, 0, 0.056, -0.214);
    addMesh(group, new RoundedBoxGeometry(0.016, 0.008, 0.016, 1, 0.002), m.heatBlued, 0, 0.074, -0.214);
    addMesh(group, new RoundedBoxGeometry(0.022, 0.016, 0.048, 2, 0.003), m.roseCopper, 0.004, 0.062, -0.028);

    addMesh(actionPart, extrudeSide([
      [-0.082, 0.080], [0.185, 0.080], [0.194, 0.068], [0.194, 0.034], [-0.088, 0.034], [-0.092, 0.068],
    ], 0.036, 0.0065), m.stainless);
    // CNC top slide lightening windows exposing the gleaming rose-copper match barrel underneath!
    for (const zw of [-0.086, -0.118]) {
      addMesh(actionPart, new RoundedBoxGeometry(0.018, 0.006, 0.022, 1, 0.002), m.roseCopper, 0, 0.0785, zw);
    }
    addMesh(actionPart, new RoundedBoxGeometry(0.006, 0.018, 0.052, 1, 0.002), m.rubber, 0.017, 0.062, -0.028);
    // Angled competition front & rear cocking serrations on stainless slide!
    for (const zs of [0.068, 0.058, 0.048, 0.038, -0.132, -0.142, -0.152]) {
      for (const s of [-1, 1]) {
        addMesh(actionPart, new THREE.BoxGeometry(0.003, 0.030, 0.004), m.darkSteel, s * 0.0185, 0.056, zs, 0.16, 0, 0);
      }
    }
    // Dovetailed 3-dot green tritium iron sights solidly seated into stainless slide!
    addMesh(actionPart, new RoundedBoxGeometry(0.028, 0.006, 0.014, 1, 0.001), m.darkSteel, 0, 0.080, 0.072);
    for (const s of [-1, 1]) {
      addMesh(actionPart, new RoundedBoxGeometry(0.009, 0.014, 0.012, 1, 0.002), m.darkSteel, s * 0.0095, 0.085, 0.072);
      addMesh(actionPart, new THREE.CircleGeometry(0.0024, 10), tritiumGlow, s * 0.0095, 0.087, 0.079);
    }
    addMesh(actionPart, new RoundedBoxGeometry(0.006, 0.015, 0.016, 1, 0.0015), m.darkSteel, 0, 0.085, -0.172);
    addMesh(actionPart, new THREE.CircleGeometry(0.0026, 10), tritiumGlow, 0, 0.087, -0.1635);

    // Upgraded SureFire X300 under-barrel tactical flashlight with crenelated bezel, rocker switches & sapphire lens!
    addMesh(group, new RoundedBoxGeometry(0.030, 0.022, 0.086, 2, 0.005), m.darkSteel, 0, 0.012, -0.132);
    addMesh(group, new THREE.CylinderGeometry(0.013, 0.012, 0.028, 14), m.knurledSteel, 0, 0.012, -0.182, Math.PI / 2, 0, 0);
    addMesh(group, new THREE.CircleGeometry(0.011, 14), m.flashlightLens, 0, 0.012, -0.197, 0, Math.PI, 0);
    for (const s of [-1, 1]) {
      addMesh(group, new RoundedBoxGeometry(0.005, 0.012, 0.016, 1, 0.002), m.steel, s * 0.016, 0.012, -0.088);
    }

    const mag = new THREE.Group();
    mag.position.set(0, -0.115, 0.048);
    reloadPart.add(mag);
    addMesh(mag, new RoundedBoxGeometry(0.026, 0.11, 0.044, 2, 0.004), m.steel, 0, 0.01, -0.006, 0.22, 0, 0);
    addMesh(mag, new THREE.PlaneGeometry(0.018, 0.068), m.magWindow, -0.0136, 0.01, -0.006, 0, -Math.PI / 2, 0.22);
    addMesh(mag, new RoundedBoxGeometry(0.034, 0.024, 0.056, 2, 0.005), m.roseCopper, 0, -0.044, 0.010, 0.22, 0, 0);

    sightY = 0.087;
    muzzleY = 0.056; muzzleZ = -0.238;
    flashColor = 0xffd27a; flashScale = 0.80;
    adsZ = -0.36; adsFov = 60;
    casingType = "brass-pistol";
    ejectPos.set(0.022, 0.068, -0.028);
    hipPos.set(0.21, -0.165, -0.46);
    hipRot.set(0.02, 0.075, -0.02);
    // Right trigger hand wraps snugly right onto the pistol grip beavertail & index finger sits ON the trigger!
    rightHandPose = { pos: [0.0, -0.008, 0.026], rot: [0.0, 0.0, 0.0] };
    // Left support hand cups cleanly around the right hand in a realistic two-handed thumbs-forward stance!
    leftHandPose = { pos: [-0.026, -0.054, 0.014], rot: [0.18, -0.18, 0.36] };

  // --------------------------------------------------------------------------
  // 9. VECTOR REPEATER — Desert FDE + Recessed Charcoal + Welded RMR
  // --------------------------------------------------------------------------
  } else if (id === "vector-repeater") {
    addMesh(group, extrudeSide([
      [-0.08, 0.086], [0.36, 0.086], [0.38, 0.032], [0.30, 0.015], [0.22, -0.072],
      [0.12, -0.078], [0.06, 0.006], [-0.08, 0.006],
    ], 0.056, 0.009), m.desertFde);
    for (const s of [-1, 1]) {
      addMesh(group, extrudeSide([
        [0.08, 0.024], [0.31, 0.024], [0.23, -0.064], [0.13, -0.068],
      ], 0.007, 0.002), m.polymerBlack, s * 0.027, 0, 0);
      addMesh(group, new RoundedBoxGeometry(0.006, 0.014, 0.24, 1, 0.002), m.darkSteel, s * 0.028, 0.052, -0.16);
      addMesh(group, new RoundedBoxGeometry(0.008, 0.013, 0.036, 2, 0.003), m.royalBlue, s * 0.031, 0.032, -0.02);
      addMesh(group, new RoundedBoxGeometry(0.006, 0.008, 0.13, 1, 0.002), m.royalBlue, s * 0.031, 0.064, -0.18);
      addMesh(group, new THREE.CylinderGeometry(0.0055, 0.0055, 0.006, 10), m.darkSteel, s * 0.029, 0.016, -0.06, 0, 0, Math.PI / 2);
      addMesh(group, new THREE.CylinderGeometry(0.0055, 0.0055, 0.006, 10), m.darkSteel, s * 0.029, 0.016, -0.25, 0, 0, Math.PI / 2);
    }
    addMesh(group, extrudeSide([
      [0.12, -0.072], [0.24, -0.072], [0.34, 0.022], [0.54, 0.022], [0.55, -0.032], [0.28, -0.036],
    ], 0.048, 0.008), m.darkSteel);
    addMesh(group, extrudeSide([
      [-0.34, 0.072], [-0.08, 0.072], [-0.08, 0.044], [-0.30, 0.042], [-0.30, -0.042],
      [-0.08, 0.016], [-0.08, -0.004], [-0.34, -0.066],
    ], 0.032, 0.006), m.polymerBlack);
    addMesh(group, new RoundedBoxGeometry(0.038, 0.138, 0.020, 2, 0.005), m.rubber, 0, 0.003, 0.345);
    // Authentic KRISS Vector Super-V side laser/light attachments, Ordnance stencil, QD swivel & Osprey square suppressor!
    const blueGlow = makeGlow(0x4d88ff);
    addMesh(group, new THREE.PlaneGeometry(0.078, 0.018), m.ordnanceStamp, -0.0288, 0.036, -0.16, 0, -Math.PI / 2, 0);
    addHexScrews(group, [
      [-0.029, 0.072, -0.02], [-0.029, 0.072, -0.30], [-0.029, -0.052, -0.18],
      [0.029, 0.072, -0.02], [0.029, 0.072, -0.30], [0.029, -0.052, -0.18],
    ], m.chrome, 0.0034);
    addQDSlingSwivel(group, -0.022, 0.056, 0.22, m.darkSteel, -1);
    addTacticalPeqLaser(group, -0.041, 0.050, -0.30, m.darkSteel, m.royalBlue, m.lensSapphire, blueGlow);
    addWeaponLight(group, 0.041, 0.050, -0.30, m.darkSteel, m.knurledSteel, m.flashlightLens, [0.014, 0.088, -0.22]);

    // Iconic Osprey-style machined square shrouded suppressor with recessed baffle flutes & heat-blued crown!
    addMesh(group, new RoundedBoxGeometry(0.036, 0.044, 0.26, 2, 0.006), m.darkSteel, 0, -0.006, -0.49);
    for (const zb of [-0.42, -0.48, -0.54]) {
      addMesh(group, new RoundedBoxGeometry(0.038, 0.046, 0.006, 1, 0.001), m.knurledSteel, 0, -0.006, zb);
    }
    addMesh(group, new THREE.CylinderGeometry(0.016, 0.016, 0.026, 14), m.heatBlued, 0, -0.006, -0.625, Math.PI / 2, 0, 0);

    const mag = new THREE.Group();
    mag.position.set(0, -0.065, -0.185);
    reloadPart.add(mag);
    addMesh(mag, extrudeSide([
      [-0.022, 0.02], [0.022, 0.02], [0.092, -0.175], [0.046, -0.184],
    ], 0.032, 0.006), m.polymerBlack);
    addMesh(mag, new THREE.PlaneGeometry(0.022, 0.105), m.magWindow, -0.0166, -0.082, -0.034, 0, -Math.PI / 2, 0.34);
    addMesh(mag, new RoundedBoxGeometry(0.038, 0.022, 0.054, 2, 0.004), m.royalBlue, 0, -0.178, -0.070, 0.34, 0, 0);

    // Stippled stubby vertical foregrip + front folding tritium backup sight!
    addMesh(group, new THREE.CylinderGeometry(0.015, 0.013, 0.082, 12), m.knurledSteel, 0, -0.068, -0.36);
    addMesh(group, new THREE.TorusGeometry(0.0145, 0.0022, 6, 12), m.royalBlue, 0, -0.034, -0.36, Math.PI / 2, 0, 0);
    addMesh(actionPart, new THREE.CapsuleGeometry(0.0060, 0.026, 4, 8), m.royalBlue, -0.038, 0.054, -0.22, 0, 0, Math.PI / 2);

    addMesh(group, extrudeSide([
      [-0.020, 0.0], [0.024, 0.0], [0.006, -0.064], [-0.020, -0.136], [-0.062, -0.128], [-0.034, -0.036],
    ], 0.038, 0.009), m.polymerBlack, 0, -0.002, 0.042);
    triggerPart = addTriggerAssembly(group, -0.012, -0.008, m.desertFde, m.royalBlue);

    addPicatinnyRail(group, 0.090, 0.08, -0.35, 0.028, m.darkSteel);
    addFlipUpFrontSight(group, 0.094, -0.335, m.darkSteel, blueGlow);
    const optic = addMicroRmrOptic(group, 0.092, -0.09, m.darkSteel, m.royalBlue, m.opticGlass, 0x4d88ff);
    sightY = optic.sightCenterY;
    opticReticle = optic.reticle;

    muzzleY = -0.006; muzzleZ = -0.64;
    flashColor = 0xffcf7a; flashScale = 0.88;
    adsZ = -0.29; adsFov = 56;
    casingType = "brass-pistol";
    ejectPos.set(0.034, 0.044, -0.12);
    hipPos.set(0.24, -0.20, -0.52);
    rightHandPose = { pos: [0.0, -0.014, 0.040], rot: [0.0, 0.0, 0.0] };
    leftHandPose = { pos: [-0.022, -0.052, -0.355], rot: [0.14, -0.14, 0.24] };

  // --------------------------------------------------------------------------
  // 10. SCRAP SHOTGUN — Oiled Walnut + Rounded 870 Receiver + Solid Ghost-Ring
  //     Rear Sight Base & Protective Wings (ZERO floating ring!)
  // --------------------------------------------------------------------------
  } else if (id === "scrap-shotgun") {
    addMesh(group, extrudeSide([
      [-0.14, 0.056], [0.16, 0.058], [0.172, 0.026], [0.16, -0.022], [-0.14, -0.022], [-0.155, 0.024],
    ], 0.052, 0.009), m.bluedSteel);
    const topArch = new THREE.CylinderGeometry(0.026, 0.026, 0.31, 16, 1, false, -Math.PI * 0.5, Math.PI);
    topArch.rotateX(Math.PI / 2);
    addMesh(group, topArch, m.bluedSteel, 0, 0.056, -0.01);
    for (const zp of [0.08, 0.03]) {
      addMesh(group, new THREE.CylinderGeometry(0.0042, 0.0042, 0.056, 8), m.steel, 0, 0.002, zp, 0, 0, Math.PI / 2);
    }
    addMesh(group, new RoundedBoxGeometry(0.008, 0.024, 0.084, 2, 0.003), m.rubber, 0.027, 0.046, -0.02);
    addMesh(group, new RoundedBoxGeometry(0.007, 0.020, 0.070, 1, 0.002), m.chrome, 0.025, 0.046, -0.02);

    addMesh(group, extrudeSide([
      [-0.45, 0.022], [-0.26, 0.036], [-0.16, 0.048], [-0.12, 0.026],
      [-0.14, -0.024], [-0.24, -0.046], [-0.45, -0.118], [-0.468, -0.048],
    ], 0.046, 0.012), m.walnutWood);
    addMesh(group, new RoundedBoxGeometry(0.044, 0.136, 0.022, 2, 0.007), m.rubber, 0, -0.048, 0.460, 0.08, 0, 0);
    // Trigger positioned right ahead of the curved walnut shotgun wrist!
    triggerPart = addTriggerAssembly(group, 0.105, -0.022, m.bluedSteel, m.chrome);

    addMesh(group, latheForward([
      [0.019, 0.0], [0.0175, 0.60], [0.020, 0.63], [0.018, 0.66],
    ], 18), m.bluedSteel, 0, 0.056, -0.15);
    // Heat-blued ported tactical breacher choke at barrel crown!
    addMesh(group, new THREE.CylinderGeometry(0.0215, 0.020, 0.042, 16), m.heatBlued, 0, 0.056, -0.79, Math.PI / 2, 0, 0);
    addMesh(group, latheForward([
      [0.016, 0.0], [0.0155, 0.54], [0.0175, 0.56], [0.014, 0.585],
    ], 16), m.darkSteel, 0, 0.018, -0.15);
    // Knurled blued-steel mag-tube extension cap + classic trench bayonet lug + front sling loop + clamped tactical light!
    addMesh(group, new THREE.CylinderGeometry(0.0185, 0.0185, 0.028, 14), m.knurledSteel, 0, 0.018, -0.72, Math.PI / 2, 0, 0);
    addMesh(group, new RoundedBoxGeometry(0.040, 0.068, 0.028, 2, 0.006), m.darkSteel, 0, 0.037, -0.66);
    addMesh(group, new RoundedBoxGeometry(0.012, 0.018, 0.036, 1, 0.002), m.darkSteel, 0, 0.000, -0.69); // trench bayonet lug
    addQDSlingSwivel(group, -0.022, 0.018, -0.66, m.steel, -1);
    addQDSlingSwivel(group, 0, -0.092, 0.36, m.brass, -1);
    addWeaponLight(group, 0.034, 0.030, -0.66, m.darkSteel, m.knurledSteel, m.flashlightLens);
    // Brass lifter plate peeking cleanly under receiver loading port + receiver cross-pins & safety button
    addMesh(group, new RoundedBoxGeometry(0.026, 0.006, 0.088, 1, 0.002), m.brass, 0, -0.022, -0.025);
    addMesh(group, new THREE.CylinderGeometry(0.0048, 0.0048, 0.056, 8), m.brass, 0, -0.010, 0.118, 0, 0, Math.PI / 2);

    const shieldGeo = new THREE.CylinderGeometry(0.023, 0.023, 0.38, 16, 1, true, -Math.PI * 0.58, Math.PI * 1.16);
    shieldGeo.rotateX(Math.PI / 2);
    addMesh(group, shieldGeo, m.parkerized, 0, 0.058, -0.44);
    for (let i = 0; i < 8; i += 1) {
      const z = -0.27 - i * 0.048;
      for (const ang of [-0.55, 0, 0.55]) {
        addMesh(group, new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 8), m.rubber,
          Math.sin(ang) * 0.023, 0.058 + Math.cos(ang) * 0.023, z, 0, 0, -ang);
      }
    }

    // SOLID REMINGTON 870 TACTICAL GHOST-RING REAR SIGHT BASE + PROTECTIVE STEEL WINGS + TRITIUM ALIGNMENT DOTS!
    const sightDotGlow = makeGlow(0xfff5cc);
    addMesh(group, new RoundedBoxGeometry(0.034, 0.012, 0.044, 2, 0.003), m.darkSteel, 0, 0.080, 0.088);
    addMesh(group, new RoundedBoxGeometry(0.008, 0.012, 0.012, 1, 0.002), m.darkSteel, 0, 0.086, 0.090);
    for (const s of [-1, 1]) {
      addMesh(group, new RoundedBoxGeometry(0.0045, 0.022, 0.022, 1, 0.0015), m.darkSteel, s * 0.0155, 0.093, 0.090, 0, 0, s * 0.14);
      addMesh(group, new THREE.CircleGeometry(0.0022, 8), sightDotGlow, s * 0.015, 0.096, 0.1015);
    }
    addMesh(group, new THREE.TorusGeometry(0.0105, 0.0024, 8, 18), m.darkSteel, 0, 0.096, 0.090);
    addMesh(group, new RoundedBoxGeometry(0.014, 0.018, 0.028, 2, 0.003), m.darkSteel, 0, 0.078, -0.78);
    addMesh(group, new THREE.SphereGeometry(0.0056, 12, 12), m.brass, 0, 0.091, -0.785);

    // Grooved walnut sliding pump forend + chrome twin action bars & brass front retention collar!
    addMesh(actionPart, latheForward([
      [0.022, 0.0], [0.028, 0.015], [0.028, 0.215], [0.022, 0.230],
    ], 18), m.walnutWood, 0, 0.018, -0.27);
    addMesh(actionPart, new THREE.CylinderGeometry(0.0235, 0.0235, 0.014, 14), m.knurledBrass, 0, 0.018, -0.498, Math.PI / 2, 0, 0);
    for (let i = 0; i < 8; i += 1) {
      addMesh(actionPart, new THREE.TorusGeometry(0.0278, 0.0022, 6, 16), m.rubber, 0, 0.018, -0.30 - i * 0.024);
    }
    for (const s of [-1, 1]) {
      addMesh(actionPart, new THREE.BoxGeometry(0.004, 0.009, 0.18), m.chrome, s * 0.022, 0.018, -0.22);
    }

    // Side-saddle shell carrier with 4 detailed 12-ga shells (crimson hull, brass head & center silver primer!)
    addMesh(group, new RoundedBoxGeometry(0.012, 0.044, 0.146, 2, 0.003), m.polymerBlack, -0.030, 0.028, -0.02);
    for (let i = 0; i < 4; i += 1) {
      const zs = 0.028 - i * 0.032;
      addMesh(group, new THREE.CylinderGeometry(0.0095, 0.0095, 0.044, 12), m.shellCrimson, -0.038, 0.024, zs);
      addMesh(group, new THREE.CylinderGeometry(0.0102, 0.0102, 0.015, 12), m.brass, -0.038, 0.050, zs);
      addMesh(group, new THREE.CylinderGeometry(0.0034, 0.0034, 0.003, 8), m.chrome, -0.038, 0.058, zs);
    }

    const liveShell = new THREE.Group();
    liveShell.position.set(0, -0.045, -0.025);
    reloadPart.add(liveShell);
    addMesh(liveShell, new THREE.CylinderGeometry(0.0095, 0.0095, 0.048, 12), m.shellCrimson, 0, 0, 0, Math.PI / 2, 0, 0);
    addMesh(liveShell, new THREE.CylinderGeometry(0.0102, 0.0102, 0.016, 12), m.brass, 0, 0, 0.028, Math.PI / 2, 0, 0);
    reloadPart.visible = false;

    sightY = 0.096;
    muzzleY = 0.056; muzzleZ = -0.82;
    flashColor = 0xffae4d; flashScale = 1.55;
    adsZ = -0.35; adsFov = 58;
    casingType = "shell-crimson";
    ejectPos.set(0.032, 0.048, -0.02);
    hipPos.set(0.25, -0.20, -0.53);
    rightHandPose = { pos: [0.0, -0.024, 0.158], rot: [0.22, 0.0, 0.0] };
    leftHandPose = { pos: [-0.018, -0.012, -0.380], rot: [0.04, -0.12, 0.18] };
    leftHandOnAction = true;

  // --------------------------------------------------------------------------
  // 11. TRENCH RIFLE — Warm Mahogany Wood + Welded AKM Rear Trunnion & Hooded
  //     Front Sight + Trigger Right Ahead of Wood Grip + Side Muzzle Jets
  // --------------------------------------------------------------------------
  } else {
    addMesh(group, extrudeSide([
      [-0.14, 0.060], [0.16, 0.060], [0.165, -0.026], [-0.14, -0.026],
    ], 0.050, 0.006), m.parkerized);
    // Authentic AKM ribbed stamped dust cover + side dovetail optic mount + classic right-side curved steel AK selector!
    const dustGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.29, 16, 1, false, -Math.PI * 0.5, Math.PI);
    dustGeo.rotateX(Math.PI / 2);
    addMesh(group, dustGeo, m.bluedSteel, 0, 0.058, -0.01);
    for (const zd of [0.08, 0.02, -0.04, -0.10]) {
      addMesh(group, new THREE.TorusGeometry(0.0252, 0.0022, 6, 14, Math.PI), m.parkerized, 0, 0.058, zd, 0, 0, 0);
    }
    // Classic side dovetail rail + rear dust-cover push-button release + right-side stamped AK selector lever!
    addMesh(group, new RoundedBoxGeometry(0.008, 0.022, 0.145, 2, 0.002), m.darkSteel, -0.028, 0.026, 0.01);
    addMesh(group, new RoundedBoxGeometry(0.014, 0.010, 0.016, 1, 0.002), m.steel, 0, 0.058, 0.142);
    addMesh(group, new RoundedBoxGeometry(0.005, 0.014, 0.135, 1, 0.002), m.bluedSteel, 0.027, 0.026, 0.015, 0.16, 0, 0);
    addMesh(group, new RoundedBoxGeometry(0.010, 0.012, 0.016, 1, 0.002), m.steel, 0.030, 0.016, -0.048); // selector thumb tab
    addMesh(group, new RoundedBoxGeometry(0.005, 0.012, 0.038, 1, 0.002), m.rubber, -0.026, 0.004, -0.095);
    addMesh(group, new RoundedBoxGeometry(0.005, 0.012, 0.038, 1, 0.002), m.rubber, 0.026, 0.004, -0.095);
    for (const zr of [0.11, 0.075, -0.085, -0.125]) {
      for (const s of [-1, 1]) {
        addMesh(group, new THREE.SphereGeometry(0.0042, 8, 8), m.steel, s * 0.026, 0.018, zr);
      }
    }
    addQDSlingSwivel(group, -0.025, 0.008, 0.14, m.steel, -1);

    addMesh(group, extrudeSide([
      [-0.45, 0.044], [-0.14, 0.052], [-0.14, -0.022], [-0.26, -0.048], [-0.45, -0.108], [-0.465, -0.032],
    ], 0.044, 0.010), m.mahoganyWood);
    addMesh(group, new RoundedBoxGeometry(0.044, 0.148, 0.018, 2, 0.005), m.darkSteel, 0, -0.032, 0.458);
    addMesh(group, new THREE.CylinderGeometry(0.010, 0.010, 0.006, 10), m.brass, 0, -0.032, 0.468, Math.PI / 2, 0, 0); // trapdoor cleaning kit cap
    addMesh(group, extrudeSide([
      [0.16, 0.042], [0.44, 0.038], [0.44, -0.018], [0.28, -0.026], [0.16, -0.020],
    ], 0.050, 0.011), m.mahoganyWood);
    for (const s of [-1, 1]) {
      addMesh(group, new RoundedBoxGeometry(0.004, 0.007, 0.14, 1, 0.002), m.rubber, s * 0.026, 0.034, -0.30);
    }
    addMesh(group, new THREE.CylinderGeometry(0.017, 0.018, 0.22, 14), m.mahoganyWood, 0, 0.068, -0.30, Math.PI / 2, 0, 0);
    addMesh(group, new RoundedBoxGeometry(0.052, 0.068, 0.020, 2, 0.004), m.darkSteel, 0, 0.026, -0.44);
    addQDSlingSwivel(group, -0.028, 0.026, -0.44, m.steel, -1);

    addMesh(group, latheForward([
      [0.0155, 0.0], [0.0135, 0.50], [0.016, 0.53], [0.014, 0.55],
    ], 16), m.bluedSteel, 0, 0.036, -0.18);
    // Iconic heat-blued AKM DTK-2 multi-port compensator!
    addMachinedMuzzleBrake(group, 0.036, -0.725, 0.0135, m.darkSteel, m.heatBlued, 2);
    addMesh(group, new THREE.CylinderGeometry(0.010, 0.010, 0.14, 12), m.darkSteel, 0, 0.068, -0.48, Math.PI / 2, 0, 0);
    addMesh(group, extrudeSide([
      [0.52, 0.076], [0.58, 0.072], [0.60, 0.024], [0.54, 0.024],
    ], 0.024, 0.003), m.darkSteel);
    addMesh(group, new THREE.CylinderGeometry(0.0035, 0.0035, 0.34, 8), m.steel, 0, 0.012, -0.56, Math.PI / 2, 0, 0);
    addMesh(group, new THREE.CylinderGeometry(0.006, 0.006, 0.010, 8), m.chrome, 0, 0.012, -0.73, Math.PI / 2, 0, 0);

    // Solidly welded AKM front trunnion graduated tangent rear leaf sight + elevation slider + hooded front sight!
    addMesh(group, new RoundedBoxGeometry(0.030, 0.038, 0.068, 2, 0.003), m.darkSteel, 0, 0.076, -0.17);
    addMesh(group, new RoundedBoxGeometry(0.018, 0.006, 0.056, 1, 0.001), m.steel, 0, 0.095, -0.17);
    addMesh(group, new RoundedBoxGeometry(0.024, 0.008, 0.012, 1, 0.002), m.knurledSteel, 0, 0.096, -0.165); // range elevation slider!
    for (const s of [-1, 1]) {
      addMesh(group, new RoundedBoxGeometry(0.007, 0.016, 0.012, 1, 0.0015), m.darkSteel, s * 0.009, 0.097, -0.145);
    }
    addMesh(group, extrudeSide([
      [0.66, 0.036], [0.71, 0.036], [0.70, 0.094], [0.67, 0.094],
    ], 0.020, 0.003), m.darkSteel);
    addMesh(group, new THREE.TorusGeometry(0.015, 0.0030, 8, 18), m.darkSteel, 0, 0.100, -0.685);
    addMesh(group, new THREE.CylinderGeometry(0.0024, 0.0024, 0.018, 8), m.brass, 0, 0.096, -0.685);

    addMesh(group, extrudeSide([
      [-0.018, 0.0], [0.022, 0.0], [0.002, -0.062], [-0.024, -0.132], [-0.062, -0.124], [-0.036, -0.036],
    ], 0.036, 0.009), m.mahoganyWood, 0, -0.022, 0.102);
    triggerPart = addTriggerAssembly(group, 0.048, -0.030, m.parkerized, m.steel);

    const mag = new THREE.Group();
    mag.position.set(0, -0.024, -0.095);
    reloadPart.add(mag);
    addMesh(mag, extrudeSide([
      [-0.030, 0.012], [0.032, 0.012], [0.088, -0.185], [0.024, -0.195],
    ], 0.036, 0.006), m.bluedSteel);
    // Authentic stamped AK steel mag ribs, spine weld ridge & brass round witness slot!
    addMesh(mag, new THREE.PlaneGeometry(0.018, 0.068), m.magWindow, -0.0186, -0.088, -0.026, 0, -Math.PI / 2, 0.28);
    for (const s of [-1, 1]) {
      for (const rib of [-0.045, -0.095, -0.145]) {
        addMesh(mag, new RoundedBoxGeometry(0.005, 0.012, 0.062, 1, 0.002), m.steel, s * 0.019, rib, rib * 0.30, 0.28, 0, 0);
      }
    }
    addMesh(mag, new RoundedBoxGeometry(0.040, 0.014, 0.066, 2, 0.003), m.darkSteel, 0, -0.190, -0.056, 0.28, 0, 0);

    addMesh(actionPart, new RoundedBoxGeometry(0.010, 0.018, 0.085, 2, 0.003), m.chrome, 0.026, 0.044, -0.02);
    addTube(actionPart, [
      [0.026, 0.044, -0.04], [0.048, 0.046, -0.04], [0.056, 0.056, -0.035],
    ], 0.0055, m.chrome, 8, 8);
    // Knurled steel extended AK charging handle sleeve!
    addMesh(actionPart, new THREE.CylinderGeometry(0.0085, 0.0085, 0.024, 10), m.knurledSteel, 0.056, 0.056, -0.035, 0, 0, Math.PI / 2);

    sightY = 0.100;
    muzzleY = 0.036; muzzleZ = -0.785;
    flashColor = 0xffc45e; flashScale = 1.25;
    sideBrakeJets = true;
    adsZ = -0.32; adsFov = 56;
    casingType = "brass-rifle";
    ejectPos.set(0.034, 0.048, -0.02);
    hipPos.set(0.25, -0.20, -0.53);
    rightHandPose = { pos: [0.0, -0.036, 0.100], rot: [0.0, 0.0, 0.0] };
    leftHandPose = { pos: [-0.020, -0.014, -0.320], rot: [0.04, -0.12, 0.18] };
  }

  const muzzleFlash = createMuzzleFlashGroup(lib.flashTex, lib.plumeTex, flashColor, flashScale, sideBrakeJets);
  muzzleFlash.position.set(0, muzzleY, muzzleZ);
  group.add(muzzleFlash);

  const ejectAnchor = new THREE.Object3D();
  ejectAnchor.position.copy(ejectPos);
  group.add(ejectAnchor);

  let rightHand = null;
  let leftHand = null;
  if (withHands) {
    rightHand = createRightTriggerHand(lib);
    rightHand.position.set(...rightHandPose.pos);
    rightHand.rotation.set(...rightHandPose.rot);
    group.add(rightHand);

    leftHand = createLeftSupportHand(lib);
    leftHand.position.set(...leftHandPose.pos);
    leftHand.rotation.set(...leftHandPose.rot);
    if (leftHandOnAction) {
      actionPart.add(leftHand);
    } else {
      group.add(leftHand);
    }
  }

  // Visceral, punchy per-weapon recoil & mechanical feel!
  const handling = {
    "pulse-rifle":     { kickZ: 0.068, climbX: 0.095, rollZ: 0.032, yawY: 0.016, stiffness: 175, damping: 16, boltDist: 0.072, boltSpeed: 26, sprintRot: [-0.18, 0.48, 0.24], sprintPos: [-0.04, -0.07, 0.03] },
    "solaris-railgun": { kickZ: 0.145, climbX: 0.195, rollZ: 0.052, yawY: 0.022, stiffness: 105, damping: 13, boltDist: -0.088, boltSpeed: 9, sprintRot: [-0.15, 0.44, 0.20], sprintPos: [-0.04, -0.08, 0.04] },
    "void-scatter":    { kickZ: 0.135, climbX: 0.185, rollZ: 0.058, yawY: 0.028, stiffness: 120, damping: 14, boltDist: 0.085, boltSpeed: 20, sprintRot: [-0.16, 0.46, 0.22], sprintPos: [-0.04, -0.07, 0.04] },
    "hyperion-smg":    { kickZ: 0.045, climbX: 0.058, rollZ: 0.022, yawY: 0.014, stiffness: 235, damping: 19, boltDist: 0.048, boltSpeed: 36, sprintRot: [-0.14, 0.42, 0.20], sprintPos: [-0.03, -0.05, 0.02] },
    "cryo-carbine":    { kickZ: 0.064, climbX: 0.085, rollZ: 0.028, yawY: 0.015, stiffness: 170, damping: 16, boltDist: 0.062, boltSpeed: 22, sprintRot: [-0.18, 0.48, 0.24], sprintPos: [-0.04, -0.07, 0.03] },
    "volt-burst":      { kickZ: 0.062, climbX: 0.082, rollZ: 0.030, yawY: 0.018, stiffness: 185, damping: 16, boltDist: 0.065, boltSpeed: 26, sprintRot: [-0.18, 0.46, 0.22], sprintPos: [-0.04, -0.07, 0.03] },
    "striker-dmr":     { kickZ: 0.125, climbX: 0.175, rollZ: 0.042, yawY: 0.020, stiffness: 122, damping: 14, boltDist: 0.095, boltSpeed: 13, sprintRot: [-0.14, 0.46, 0.20], sprintPos: [-0.05, -0.08, 0.04] },
    "scout-pistol":    { kickZ: 0.058, climbX: 0.185, rollZ: 0.038, yawY: 0.020, stiffness: 220, damping: 18, boltDist: 0.074, boltSpeed: 30, sprintRot: [0.34, 0.18, -0.10], sprintPos: [-0.02, -0.06, 0.04] },
    "vector-repeater": { kickZ: 0.048, climbX: 0.062, rollZ: 0.024, yawY: 0.014, stiffness: 220, damping: 18, boltDist: 0.054, boltSpeed: 32, sprintRot: [-0.16, 0.44, 0.22], sprintPos: [-0.04, -0.06, 0.03] },
    "scrap-shotgun":   { kickZ: 0.142, climbX: 0.210, rollZ: 0.062, yawY: 0.030, stiffness: 115, damping: 13, boltDist: 0.145, boltSpeed: 11, sprintRot: [-0.16, 0.48, 0.22], sprintPos: [-0.04, -0.07, 0.04] },
    "trench-rifle":    { kickZ: 0.096, climbX: 0.138, rollZ: 0.044, yawY: 0.022, stiffness: 148, damping: 15, boltDist: 0.088, boltSpeed: 22, sprintRot: [-0.18, 0.48, 0.24], sprintPos: [-0.04, -0.07, 0.03] },
  }[id];

  const scopeExterior = group.userData._scopeExterior || null;

  // Batch static weapon & hand sub-parts by material (cuts ~103 draw calls/gun
  // down to ~18 draw calls with ZERO change to moving bolts/mags/triggers/hands!)
  const staticSkip = new Set([
    reloadPart, actionPart, drumPart, triggerPart, muzzleFlash,
    ...(rightHand ? [rightHand] : []),
    ...(leftHand ? [leftHand] : []),
    ...(opticReticle ? [opticReticle] : []),
    ...(scopeExterior ? [scopeExterior] : []),
    ...(pulseRefs?.ammoCells || []),
    ...(pulseRefs?.magCell ? [pulseRefs.magCell] : []),
    ...(pulseRefs?.reticle ? [pulseRefs.reticle] : []),
  ]);
  batchStaticGroup(group, { skipRoots: staticSkip });
  batchStaticGroup(reloadPart, { skipRoots: new Set([drumPart, ...(pulseRefs?.magCell ? [pulseRefs.magCell] : [])]) });
  if (id !== "striker-dmr") {
    batchStaticGroup(actionPart, { skipRoots: new Set(leftHand ? [leftHand] : []) });
  }
  if (drumPart.children.length > 1) batchStaticGroup(drumPart);
  if (rightHand) {
    const rhSkip = new Set();
    if (rightHand.userData?.triggerFinger) rhSkip.add(rightHand.userData.triggerFinger);
    if (rightHand.userData?.thumb) rhSkip.add(rightHand.userData.thumb);
    batchStaticGroup(rightHand, { skipRoots: rhSkip });
  }
  if (leftHand) batchStaticGroup(leftHand);

  group.userData = {
    id,
    reloadPart,
    actionPart,
    drumPart,
    triggerPart,
    muzzleFlash,
    ejectAnchor,
    rightHand,
    leftHand,
    leftHandOnAction,
    rightHandRestPos: new THREE.Vector3(...rightHandPose.pos),
    rightHandRestRot: new THREE.Euler(...rightHandPose.rot),
    leftHandRestPos: new THREE.Vector3(...leftHandPose.pos),
    leftHandRestRot: new THREE.Euler(...leftHandPose.rot),
    opticReticle,
    scopeExterior,
    glowMaterials,
    pulseRefs,
    spec: {
      sightY,
      adsZ,
      adsFov,
      hipPos,
      hipRot,
      casingType,
      handling,
      muzzleY,
      muzzleZ,
    },
  };

  return { group, muzzleOffset: new THREE.Vector3(0, muzzleY, muzzleZ) };
}
