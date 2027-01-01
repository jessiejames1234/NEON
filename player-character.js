// ============================================================================
// NEON OUTPOST — Ultra-Realistic AAA Orbital EVA Astronaut Space Suit
// Built like a real human inside a full pressurized NASA Artemis xEMU /
// Starfield / Infinite Warfare EVA combat space suit — ZERO skinny robotic
// limbs, ZERO exposed robot hinges or pistons!
// Features:
//   - Pearl-white quilted Ortho-Fabric thermal suit + deep aerospace navy
//     accordion-pleated convolute flex joints (shoulders, elbows, waist, knees)
//   - International NASA safety-orange mission stripes, lanyards & grab handles
//   - True rounded pressurized astronaut helmet with 24K gold solar-reflective
//     bubble faceplate, EVVA sun-shield brow, twin temple LED work headlamps,
//     and circular brushed-aluminum neck disconnect locking ring
//   - Hard Upper Torso (HUT), NASA Chest Display & Control Module (DCM) with
//     live O2/PSI/ECG telemetry OLED, toggle switches, purge valve & twin
//     corrugated umbilical oxygen hoses wrapping cleanly to the PLSS backpack
//   - Full pressurized PLSS Life-Support Backpack with gold Kapton thermal foil,
//     radiator louvres, O2 tanks, top crew grab-handle, comms mast & power bars
//   - Full pressurized quilted legs, thigh cargo/IFAK pockets, drop-leg holster,
//     chunky lunar EVA combat boots & illuminated left-wrist EVA holo-computer
//   - Mounts the REAL 1:1 game weapon models (`buildWeaponModel`, starting with
//     the exact default Pulse Rifle & dynamically swapping to any of the 11
//     weapons!) with exact 2-bone analytical Left-Arm IK onto each gun's real
//     foregrip anchor!
// Every articulated bone segment is statically batched for ultra-high FPS!
// ============================================================================

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { batchStaticGroup } from "./mesh-batcher.js";
import { buildWeaponModel } from "./weapon-models.js";

// ============================================================================
// 1. PROCEDURAL SPACE-SUIT PBR TEXTURES (QUILTED ORTHO-FABRIC, KAPTON FOIL,
//    24K GOLD SOLAR VISOR, CHEST DCM OLED, MISSION PATCH & WRIST COMPUTER)
// ============================================================================

function makeCanvas(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  draw(ctx, w, h);
  return canvas;
}

function makeTex(canvas, { rx = 1, ry = 1, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Authentic NASA Ortho-Fabric quilted thermal space-suit weave (pearl off-white with padded baffle ribs & subtle fold shading)
function createQuiltedSuitTextures() {
  const albedo = makeTex(makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#e4e9ef";
    ctx.fillRect(0, 0, w, h);
    // Fine woven Teflon/Nomex micro-ripstop texture
    for (let i = 0; i < w; i += 6) {
      ctx.fillStyle = i % 12 === 0 ? "rgba(255,255,255,0.22)" : "rgba(42,56,74,0.065)";
      ctx.fillRect(0, i, w, 1);
      ctx.fillRect(i, 0, 1, h);
    }
    // Horizontal pressurized thermal baffle quilting channels (gives soft insulated fabric puffiness!)
    const band = 32;
    for (let y = 0; y < h; y += band) {
      const g = ctx.createLinearGradient(0, y, 0, y + band);
      g.addColorStop(0.0, "rgba(35,48,66,0.16)");
      g.addColorStop(0.14, "rgba(255,255,255,0.20)");
      g.addColorStop(0.55, "rgba(255,255,255,0.05)");
      g.addColorStop(0.88, "rgba(35,48,66,0.10)");
      g.addColorStop(1.0, "rgba(28,38,52,0.20)");
      ctx.fillStyle = g;
      ctx.fillRect(0, y, w, band);
      // Fine double-row stitched seam line
      ctx.strokeStyle = "rgba(70,88,108,0.28)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(0, y + 2);
      ctx.lineTo(w, y + 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // Vertical structural panel seam + subtle orbital dust/wear shading
    ctx.fillStyle = "rgba(40,52,68,0.12)";
    ctx.fillRect(w * 0.5 - 1, 0, 2, h);
    for (let i = 0; i < 90; i += 1) {
      const x = (i * 83) % w;
      const y = (i * 59) % h;
      ctx.fillStyle = "rgba(95,108,124,0.045)";
      ctx.fillRect(x, y, 14, 4);
    }
  }), { rx: 2, ry: 2, srgb: true });

  const bump = makeTex(makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#909090";
    ctx.fillRect(0, 0, w, h);
    const band = 32;
    for (let y = 0; y < h; y += band) {
      const g = ctx.createLinearGradient(0, y, 0, y + band);
      g.addColorStop(0.0, "#464646");
      g.addColorStop(0.22, "#c8c8c8");
      g.addColorStop(0.55, "#dcdcdc");
      g.addColorStop(0.84, "#b2b2b2");
      g.addColorStop(1.0, "#464646");
      ctx.fillStyle = g;
      ctx.fillRect(0, y, w, band);
    }
    // Fine ripstop weave micro-bump
    for (let i = 0; i < w; i += 6) {
      ctx.fillStyle = "rgba(0,0,0,0.08)";
      ctx.fillRect(0, i, w, 1);
      ctx.fillRect(i, 0, 1, h);
    }
  }), { rx: 2, ry: 2, srgb: false });

  return { albedo, bump };
}

// Smooth Hard Upper Torso & Helmet Aerospace Composite Ceramic Pearl with crisp panel seams & rivets
function createShellTextures() {
  const albedo = makeTex(makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#dce3ec";
    ctx.fillRect(0, 0, w, h);
    // Subtle shaded vertical aerospace contour gradient for crisp 3D depth in bright sun
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0.0, "rgba(255,255,255,0.16)");
    g.addColorStop(0.5, "rgba(220,230,240,0.02)");
    g.addColorStop(1.0, "rgba(42,56,74,0.14)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Crisp aerospace panel seam grid
    ctx.strokeStyle = "rgba(42,56,74,0.34)";
    ctx.lineWidth = 2.4;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.beginPath();
    ctx.moveTo(10, h * 0.5);
    ctx.lineTo(w - 10, h * 0.5);
    ctx.stroke();
    // Flush-mount aerospace fasteners
    ctx.fillStyle = "rgba(65,80,98,0.58)";
    for (const [rx, ry] of [[20, 20], [w - 20, 20], [20, h - 20], [w - 20, h - 20]]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Delicate orbital wear micro-streaks
    for (let i = 0; i < 120; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.16)" : "rgba(40,54,72,0.055)";
      ctx.fillRect((i * 71) % w, (i * 41) % h, 14 + (i % 18), 1.2);
    }
  }), { rx: 1, ry: 1, srgb: true });

  const bump = makeTex(makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#a0a0a0";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#3a3a3a";
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, w - 20, h - 20);
  }), { rx: 1, ry: 1, srgb: false });

  return { albedo, bump };
}

// Deep Aerospace Navy Pressure-Bladder Convolute Accordion Fabric
function createConvoluteTextures() {
  const albedo = makeTex(makeCanvas(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#263242";
    ctx.fillRect(0, 0, w, h);
    const rib = 16;
    for (let y = 0; y < h; y += rib) {
      const g = ctx.createLinearGradient(0, y, 0, y + rib);
      g.addColorStop(0.0, "#141b24");
      g.addColorStop(0.35, "#364558");
      g.addColorStop(0.65, "#2b3849");
      g.addColorStop(1.0, "#141b24");
      ctx.fillStyle = g;
      ctx.fillRect(0, y, w, rib);
    }
  }), { rx: 2, ry: 3, srgb: true });

  const bump = makeTex(makeCanvas(128, 128, (ctx, w, h) => {
    const rib = 16;
    for (let y = 0; y < h; y += rib) {
      const g = ctx.createLinearGradient(0, y, 0, y + rib);
      g.addColorStop(0.0, "#242424");
      g.addColorStop(0.45, "#e0e0e0");
      g.addColorStop(1.0, "#242424");
      ctx.fillStyle = g;
      ctx.fillRect(0, y, w, rib);
    }
  }), { rx: 2, ry: 3, srgb: false });

  return { albedo, bump };
}

// Authentic 24K Gold Solar-Reflective Astronaut Visor (warm gold mirror + horizon reflection + faint internal HUD/comms glint!)
function createGoldSolarVisorTexture() {
  return makeTex(makeCanvas(256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w * 0.25, h);
    grad.addColorStop(0.0, "#b86b18");
    grad.addColorStop(0.18, "#f0a938");
    grad.addColorStop(0.38, "#ffe48c");
    grad.addColorStop(0.52, "#fff5cc");
    grad.addColorStop(0.68, "#d48624");
    grad.addColorStop(0.86, "#784210");
    grad.addColorStop(1.0, "#3b220c");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle crisp horizon specular reflection arc across upper dome
    const sky = ctx.createRadialGradient(w * 0.5, h * 0.28, 14, w * 0.5, h * 0.34, w * 0.52);
    sky.addColorStop(0.0, "rgba(255,255,245,0.68)");
    sky.addColorStop(0.45, "rgba(170,235,255,0.22)");
    sky.addColorStop(1.0, "rgba(255,190,80,0.0)");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Subtle internal cyan HUD reflection ticks along outer corners
    ctx.strokeStyle = "rgba(67,244,208,0.26)";
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 90, 26, 12);
    ctx.strokeRect(w - 50, 90, 26, 12);
  }), { rx: 1, ry: 1, srgb: true });
}

// Crinkled Gold Kapton Foil Thermal Blanket Texture (authentic NASA PLSS insulation!)
function createKaptonFoilTextures() {
  const albedo = makeTex(makeCanvas(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#d9982c";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 65; i += 1) {
      const x = (i * 37) % w;
      const y = (i * 53) % h;
      const r = 10 + (i % 18);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + r, y + (i % 7) - 3);
      ctx.lineTo(x + r * 0.4, y + r * 0.8);
      ctx.closePath();
      ctx.fillStyle = i % 3 === 0 ? "rgba(255,234,148,0.45)" : (i % 3 === 1 ? "rgba(145,82,12,0.38)" : "rgba(225,155,42,0.35)");
      ctx.fill();
    }
  }), { rx: 2, ry: 2, srgb: true });

  const bump = makeTex(makeCanvas(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 65; i += 1) {
      const x = (i * 37) % w;
      const y = (i * 53) % h;
      const r = 10 + (i % 18);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + r, y + (i % 7) - 3);
      ctx.lineTo(x + r * 0.4, y + r * 0.8);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? "#d2d2d2" : "#3a3a3a";
      ctx.fill();
    }
  }), { rx: 2, ry: 2, srgb: false });

  return { albedo, bump };
}

// NASA Chest DCM (Display & Control Module) OLED Telemetry Panel
function createChestDcmTexture() {
  return makeTex(makeCanvas(256, 160, (ctx, w, h) => {
    ctx.fillStyle = "#16202b";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#54697e";
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    // Top NASA-style orange caution header bar
    ctx.fillStyle = "#e46224";
    ctx.fillRect(10, 10, w - 20, 26);
    ctx.fillStyle = "#0b1118";
    ctx.font = "900 16px monospace";
    ctx.fillText("EVA-01 // LIFE SUPPORT", 18, 29);

    // Recessed biometric OLED display
    ctx.fillStyle = "#05141e";
    ctx.fillRect(12, 44, 152, 74);
    ctx.strokeStyle = "#43f4d0";
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 44, 152, 74);

    ctx.fillStyle = "#43f4d0";
    ctx.font = "900 18px monospace";
    ctx.fillText("O2  98%", 20, 68);
    ctx.fillStyle = "#7dd4ff";
    ctx.font = "700 15px monospace";
    ctx.fillText("4.3 PSI // SEAL", 20, 88);

    // Live cyan ECG heartbeat waveform
    ctx.strokeStyle = "#43f4d0";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(20, 106);
    ctx.lineTo(54, 106);
    ctx.lineTo(62, 96);
    ctx.lineTo(70, 114);
    ctx.lineTo(78, 92);
    ctx.lineTo(86, 106);
    ctx.lineTo(154, 106);
    ctx.stroke();

    // Right status indicator grid
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i === 0 ? "#43f4d0" : (i === 1 ? "#ffb84d" : "#44c2ff");
      ctx.fillRect(174, 48 + i * 24, 66, 14);
    }

    // Bottom mechanical label strip
    ctx.fillStyle = "#b8c8d8";
    ctx.font = "700 12px monospace";
    ctx.fillText("PURGE   COMMS   TEMP", 18, 142);
  }), { rx: 1, ry: 1, srgb: true });
}

// Authentic Circular Space Mission Patch ("NEON OUTPOST")
function createMissionPatchTexture() {
  return makeTex(makeCanvas(128, 128, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.fillStyle = "#18283e";
    ctx.beginPath();
    ctx.arc(cx, cy, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#e86424";
    ctx.lineWidth = 7;
    ctx.stroke();
    // Orbital horizon arc & star
    ctx.fillStyle = "#43f4d0";
    ctx.beginPath();
    ctx.arc(cx, cy + 28, 36, Math.PI * 1.12, Math.PI * 1.88);
    ctx.fill();
    // Crisp white rocket/chevron silhouette
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(cx, 24);
    ctx.lineTo(cx + 18, 66);
    ctx.lineTo(cx, 54);
    ctx.lineTo(cx - 18, 66);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffd966";
    ctx.font = "900 14px monospace";
    ctx.textAlign = "center";
    ctx.fillText("OUTPOST", cx, 102);
  }), { rx: 1, ry: 1, srgb: true });
}

function createWristHudTexture() {
  return makeTex(makeCanvas(128, 64, (ctx, w, h) => {
    ctx.fillStyle = "#041620";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#43f4d0";
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.strokeStyle = "rgba(67,244,208,0.52)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(28, 32, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(28, 32);
    ctx.lineTo(40, 21);
    ctx.stroke();
    ctx.fillStyle = "#43f4d0";
    ctx.fillRect(54, 14, 58, 7);
    ctx.fillStyle = "#3d9bff";
    ctx.fillRect(54, 27, 46, 7);
    ctx.fillStyle = "#ffb84d";
    ctx.fillRect(54, 40, 34, 7);
  }), { rx: 1, ry: 1, srgb: true });
}

// ============================================================================
// 2. SHARED SPACE-SUIT MATERIAL LIBRARY (CACHED ONCE FOR LOCAL + CO-OP!)
// ============================================================================

export function createCharacterLibrary(envMap = null) {
  const quilt = createQuiltedSuitTextures();
  const shell = createShellTextures();
  const conv = createConvoluteTextures();
  const visorTex = createGoldSolarVisorTexture();
  const kapton = createKaptonFoilTextures();
  const dcmTex = createChestDcmTexture();
  const patchTex = createMissionPatchTexture();
  const wristHudTex = createWristHudTexture();

  const std = (opts) => new THREE.MeshStandardMaterial({
    envMap,
    envMapIntensity: envMap ? 1.15 : 0.85,
    ...opts,
  });

  const materials = {
    // Pearl-white insulated quilted Ortho-Fabric thermal space suit (soft matte fabric with crisp depth!)
    suitWhite: std({ color: 0xf0f4f8, map: quilt.albedo, bumpMap: quilt.bump, bumpScale: 0.016, roughness: 0.80, metalness: 0.05, envMapIntensity: 0.45 }),
    // Cooler aerospace titanium-grey quilted reinforcement panels for realistic multi-tone paneling
    suitLightGrey: std({ color: 0xb8c4d2, map: quilt.albedo, bumpMap: quilt.bump, bumpScale: 0.013, roughness: 0.74, metalness: 0.10, envMapIntensity: 0.52 }),
    // Smooth Pearl-Titanium Aerospace Composite (Hard Upper Torso, Helmet Dome, PLSS Shell)
    shellWhite: std({ color: 0xe6edf4, map: shell.albedo, bumpMap: shell.bump, bumpScale: 0.008, roughness: 0.36, metalness: 0.18, envMapIntensity: 0.95 }),
    // Deep Aerospace Navy pressurized accordion convolute bellows (knees, elbows, shoulders, waist)
    convoluteNavy: std({ color: 0xffffff, map: conv.albedo, bumpMap: conv.bump, bumpScale: 0.018, roughness: 0.74, metalness: 0.10, envMapIntensity: 0.45 }),
    // Dark Graphite Ballistic Nylon (harness straps, knee-pad trims, holster, boot collar)
    navyStraps: std({ color: 0x263140, roughness: 0.82, metalness: 0.08, envMapIntensity: 0.35 }),
    // International NASA Safety Orange (high-vis EVA stripes, latches, grab-handles, tether rings!)
    nasaOrange: std({ color: 0xe66222, roughness: 0.44, metalness: 0.14, envMapIntensity: 0.75 }),
    // Brushed Aerospace Aluminum (neck disconnect ring, wrist locking rings, waist bearing, buckles)
    aluminum: std({ color: 0xcfd8e2, roughness: 0.24, metalness: 0.88, envMapIntensity: 1.40 }),
    // Anodized Titanium-Charcoal (visor bezel, helmet headlamp housings, DCM switches)
    darkTitanium: std({ color: 0x343e4c, roughness: 0.34, metalness: 0.78, envMapIntensity: 1.15 }),
    // Crinkled 24K Gold Kapton Thermal Foil Insulation (PLSS vents & thermal trim)
    kaptonGold: std({ color: 0xffffff, map: kapton.albedo, bumpMap: kapton.bump, bumpScale: 0.015, roughness: 0.24, metalness: 0.90, envMapIntensity: 1.45 }),
    // Insulated Lunar EVA Boot Silicone Rubber & Glove Grip Palms
    bootRubber: std({ color: 0x242a33, roughness: 0.88, metalness: 0.05, envMapIntensity: 0.25 }),
    gloveWhite: std({ color: 0xe6ecf2, bumpMap: quilt.bump, bumpScale: 0.008, roughness: 0.72, metalness: 0.06, envMapIntensity: 0.45 }),
    gloveGrip: std({ color: 0x39424e, roughness: 0.84, metalness: 0.08, envMapIntensity: 0.30 }),
    // 24K Gold Solar-Reflective Astronaut Bubble Visor!
    goldVisor: std({
      color: 0xffffff,
      map: visorTex,
      emissive: 0x5c3608,
      emissiveIntensity: 0.22,
      roughness: 0.06,
      metalness: 0.92,
      envMapIntensity: 1.85,
    }),
    // Chest DCM Display & Control Module OLED
    chestDcm: std({ map: dcmTex, emissive: 0x10363a, emissiveIntensity: 0.35, roughness: 0.42, metalness: 0.18 }),
    // Mission Shoulder Patch
    missionPatch: std({ map: patchTex, roughness: 0.78, metalness: 0.05 }),
    // Glowing elements
    headlampGlow: new THREE.MeshBasicMaterial({ color: 0xfff4d6 }),
    wristHud: new THREE.MeshBasicMaterial({ map: wristHudTex }),
    cyanGlow: new THREE.MeshBasicMaterial({ color: 0x43f4d0 }),
    redIff: new THREE.MeshBasicMaterial({ color: 0xff4057 }),
    amberGlow: new THREE.MeshBasicMaterial({ color: 0xffaa3b }),
  };

  return { materials, wristHudTex };
}

// ============================================================================
// 3. GEOMETRY SCULPTING & ZERO-GC 2-BONE ARM IK HELPERS
// ============================================================================

function addPart(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function addBox(parent, w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, rFrac = 0.22) {
  const radius = Math.min(w, h, d) * rFrac;
  const geo = new RoundedBoxGeometry(w, h, d, 2, radius);
  return addPart(parent, geo, mat, x, y, z, rx, ry, rz);
}

function addTube(parent, pts, radius, mat, segs = 14, radial = 8) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = new THREE.TubeGeometry(curve, segs, radius, radial, false);
  const m = new THREE.Mesh(geo, mat);
  parent.add(m);
  return m;
}

// Adds stacked organic pressurized accordion convolute bellows rings (real space-suit joint!)
function addConvoluteBellows(parent, mat, x, y, z, radius, count, spacing, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (rx || ry || rz) g.rotation.set(rx, ry, rz);
  const half = (count - 1) * 0.5;
  for (let i = 0; i < count; i += 1) {
    const t = i - half;
    const bulge = 1 - Math.abs(t / (count * 0.72)) * 0.12;
    addPart(
      g,
      new THREE.TorusGeometry(radius * bulge, spacing * 0.58, 7, 16),
      mat,
      0,
      t * spacing,
      0,
      Math.PI / 2,
      0,
      0
    );
  }
  parent.add(g);
  return g;
}

function extrudeProfile(pts, depth, bevel = 0.012) {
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
    curveSegments: 10,
  });
  geo.translate(0, 0, -(depth - safeBevel * 2) * 0.5);
  geo.computeVertexNormals();
  return geo;
}

// Shared scratch objects for zero-GC 2-bone analytical Left-Arm IK
const _ikTargetLocal = new THREE.Vector3();
const _ikShoulderPos = new THREE.Vector3();
const _ikDir = new THREE.Vector3();
const _ikPole = new THREE.Vector3();
const _ikElbowPos = new THREE.Vector3();
const _ikBendDir = new THREE.Vector3();
const _ikUpperDir = new THREE.Vector3();
const _ikForeDir = new THREE.Vector3();
const _ikAxisX = new THREE.Vector3();
const _ikAxisY = new THREE.Vector3();
const _ikAxisZ = new THREE.Vector3();
const _ikMat = new THREE.Matrix4();
const _ikUpperQ = new THREE.Quaternion();
const _ikInvUpperQ = new THREE.Quaternion();
const _ikForeQ = new THREE.Quaternion();
const _ikWorldPt = new THREE.Vector3();
const _ikWorldUp = new THREE.Vector3(0, 1, 0);

function solveTwoBoneArmIK(shoulder, elbow, upperLen, foreLen, targetLocal, poleLocal) {
  _ikShoulderPos.copy(shoulder.position);
  _ikDir.subVectors(targetLocal, _ikShoulderPos);
  const maxReach = (upperLen + foreLen) * 0.985;
  const minReach = Math.abs(upperLen - foreLen) + 0.04;
  const rawDist = _ikDir.length();
  const dist = THREE.MathUtils.clamp(rawDist, minReach, maxReach);
  if (rawDist < 1e-5) return;
  _ikDir.multiplyScalar(1 / rawDist);

  const cosAngle = THREE.MathUtils.clamp(
    (upperLen * upperLen + dist * dist - foreLen * foreLen) / (2 * upperLen * dist),
    -1,
    1
  );
  const sinAngle = Math.sqrt(Math.max(0, 1 - cosAngle * cosAngle));

  _ikPole.subVectors(poleLocal, _ikShoulderPos);
  _ikBendDir.copy(_ikPole).addScaledVector(_ikDir, -_ikPole.dot(_ikDir));
  if (_ikBendDir.lengthSq() < 1e-5) _ikBendDir.set(-0.6, -0.7, 0.3);
  _ikBendDir.normalize();

  _ikElbowPos
    .copy(_ikShoulderPos)
    .addScaledVector(_ikDir, upperLen * cosAngle)
    .addScaledVector(_ikBendDir, upperLen * sinAngle);

  _ikUpperDir.subVectors(_ikElbowPos, _ikShoulderPos).normalize();
  _ikAxisY.copy(_ikUpperDir).negate();
  _ikAxisZ.copy(_ikBendDir);
  _ikAxisX.crossVectors(_ikAxisY, _ikAxisZ);
  if (_ikAxisX.lengthSq() < 1e-5) _ikAxisX.set(1, 0, 0);
  else _ikAxisX.normalize();
  _ikAxisZ.crossVectors(_ikAxisX, _ikAxisY).normalize();
  _ikMat.makeBasis(_ikAxisX, _ikAxisY, _ikAxisZ);
  _ikUpperQ.setFromRotationMatrix(_ikMat);
  shoulder.quaternion.copy(_ikUpperQ);

  _ikForeDir.subVectors(targetLocal, _ikElbowPos).normalize();
  _ikAxisY.copy(_ikForeDir).negate();
  _ikAxisX.crossVectors(_ikAxisY, _ikBendDir);
  if (_ikAxisX.lengthSq() < 1e-5) _ikAxisX.copy(_ikWorldUp);
  else _ikAxisX.normalize();
  _ikAxisZ.crossVectors(_ikAxisX, _ikAxisY).normalize();
  _ikMat.makeBasis(_ikAxisX, _ikAxisY, _ikAxisZ);
  _ikForeQ.setFromRotationMatrix(_ikMat);

  _ikInvUpperQ.copy(_ikUpperQ).invert();
  elbow.quaternion.copy(_ikInvUpperQ).multiply(_ikForeQ);
}

// ============================================================================
// 4. REALISTIC ORBITAL EVA ASTRONAUT BUILDER (LOCAL PLAYER + CO-OP)
//    Character faces -Z, feet on y = 0, eye level = 1.68m, total height ~1.86m
// ============================================================================

export function createOperativeCharacter(lib, {
  accentHex = 0x43f4d0,
  weaponLib = null,
  defaultWeaponId = "pulse-rifle",
} = {}) {
  const m = lib.materials;
  const accentMat = accentHex === 0x43f4d0 ? m.cyanGlow : new THREE.MeshBasicMaterial({ color: accentHex });
  const weaponAccentMat = new THREE.MeshBasicMaterial({ color: accentHex });

  const group = new THREE.Group();

  // --------------------------------------------------------------------------
  // A. LOWER BODY — Full Pressurized Waist Bearing, Padded Hip Assembly & Utility Rig
  // --------------------------------------------------------------------------
  const lowerBody = new THREE.Group();
  group.add(lowerBody);

  // Full insulated pressurized pelvis/brief assembly (NO skinny waist!)
  const pelvisLathe = new THREE.LatheGeometry([
    new THREE.Vector2(0.165, 0.80),
    new THREE.Vector2(0.228, 0.88),
    new THREE.Vector2(0.236, 0.96),
    new THREE.Vector2(0.224, 1.02),
  ], 18);
  pelvisLathe.scale(1.06, 1.0, 0.84);
  addPart(lowerBody, pelvisLathe, m.suitWhite, 0, 0, 0);

  // Real EVA waist mobility accordion convolute (matched to elliptical pelvis!) & brushed aluminum bearing ring!
  const waistConv = addConvoluteBellows(lowerBody, m.convoluteNavy, 0, 0.985, 0, 0.222, 3, 0.022);
  waistConv.scale.set(1.06, 1.0, 0.84);
  const waistRingGeo = new THREE.TorusGeometry(0.232, 0.016, 10, 22);
  waistRingGeo.scale(1.06, 0.84, 1.0);
  addPart(lowerBody, waistRingGeo, m.aluminum, 0, 0.955, 0, Math.PI / 2, 0, 0);

  // Heavy tactical astronaut EVA tether belt & titanium locking buckle
  const beltGeo = new THREE.CylinderGeometry(0.236, 0.234, 0.056, 20);
  beltGeo.scale(1.05, 1.0, 0.85);
  addPart(lowerBody, beltGeo, m.navyStraps, 0, 0.920, 0);
  addBox(lowerBody, 0.095, 0.062, 0.036, m.aluminum, 0, 0.920, -0.206, 0, 0, 0, 0.22);
  addBox(lowerBody, 0.048, 0.030, 0.042, m.nasaOrange, 0, 0.920, -0.210, 0, 0, 0, 0.24);
  // Flush contoured padded pelvic protection panel (blends cleanly in side profile!)
  const groinGeo = extrudeProfile([
    [-0.102, 0.048], [0.102, 0.048], [0.078, -0.055], [0.0, -0.088], [-0.078, -0.055],
  ], 0.046, 0.018);
  addPart(lowerBody, groinGeo, m.suitLightGrey, 0, 0.852, -0.156, 0.26, 0, 0);

  // Side EVA waist tether D-rings, safety-orange pull loops & hip pouches
  for (const s of [-1, 1]) {
    addPart(lowerBody, new THREE.TorusGeometry(0.026, 0.006, 8, 14), m.aluminum, s * 0.246, 0.920, -0.05, 0, Math.PI / 2, 0);
    addBox(lowerBody, 0.072, 0.105, 0.115, m.suitLightGrey, s * 0.248, 0.915, 0.055, 0, s * 0.15, 0, 0.26);
    addBox(lowerBody, 0.078, 0.022, 0.118, m.nasaOrange, s * 0.250, 0.942, 0.055, 0, s * 0.15, 0, 0.20);
  }
  // Rear waist pressurized EVA sample/tool pack + twin rescue oxygen canisters
  addBox(lowerBody, 0.185, 0.125, 0.088, m.navyStraps, -0.04, 0.915, 0.222, -0.06, 0, 0, 0.26);
  addBox(lowerBody, 0.155, 0.024, 0.094, m.nasaOrange, -0.04, 0.948, 0.225, -0.06, 0, 0, 0.20);
  for (const gx of [0.10, 0.158]) {
    addPart(lowerBody, new THREE.CylinderGeometry(0.026, 0.026, 0.095, 12), m.aluminum, gx, 0.925, 0.215);
    addPart(lowerBody, new THREE.CylinderGeometry(0.028, 0.028, 0.018, 12), m.nasaOrange, gx, 0.958, 0.215);
  }

  // --------------------------------------------------------------------------
  // B. FULL QUILTED PRESSURIZED LEGS, ACCORDION KNEES & LUNAR EVA COMBAT BOOTS
  //    (Full athletic human volume — ZERO skinny sticks, ZERO robot pistons!)
  // --------------------------------------------------------------------------
  function buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.146, 0.855, 0);
    lowerBody.add(hip);

    // Full padded upper hip pressure joint + thick quilted pressurized thigh!
    addPart(hip, new THREE.SphereGeometry(0.116, 14, 10), m.suitWhite, 0, -0.015, 0);
    const thighLathe = new THREE.LatheGeometry([
      new THREE.Vector2(0.096, -0.39),
      new THREE.Vector2(0.108, -0.29),
      new THREE.Vector2(0.122, -0.16),
      new THREE.Vector2(0.124, -0.05),
      new THREE.Vector2(0.110, 0.02),
    ], 16);
    thighLathe.scale(0.96, 1.0, 1.06);
    addPart(hip, thighLathe, m.suitWhite, 0, 0, 0);

    // Sculpted padded thermal reinforcement panel along outer thigh + continuous elliptical mission rings!
    addBox(hip, 0.092, 0.235, 0.145, m.suitLightGrey, side * 0.068, -0.185, -0.01, 0, 0, -side * 0.04, 0.28);
    const thighOrangeRing = new THREE.TorusGeometry(0.123, 0.012, 8, 20);
    thighOrangeRing.scale(0.96, 1.06, 1.0);
    addPart(hip, thighOrangeRing, m.nasaOrange, 0, -0.115, 0, Math.PI / 2, 0, 0);
    const thighNavyRing = new THREE.TorusGeometry(0.113, 0.010, 8, 20);
    thighNavyRing.scale(0.96, 1.06, 1.0);
    addPart(hip, thighNavyRing, m.navyStraps, 0, -0.275, 0, Math.PI / 2, 0, 0);

    if (side > 0) {
      // RIGHT THIGH: Contoured EVA sidearm holster with seated pistol & orange retention strap!
      addBox(hip, 0.068, 0.172, 0.124, m.navyStraps, 0.124, -0.205, -0.012, 0.05, 0, -0.05, 0.24);
      addBox(hip, 0.038, 0.095, 0.058, m.bootRubber, 0.140, -0.115, 0.024, 0.34, 0, -0.06, 0.22);
      addBox(hip, 0.040, 0.046, 0.098, m.aluminum, 0.138, -0.145, -0.014, 0.10, 0, -0.05, 0.20);
      addBox(hip, 0.026, 0.018, 0.128, m.nasaOrange, 0.128, -0.185, -0.012);
    } else {
      // LEFT THIGH: Padded quilted EVA cargo/IFAK medical pouch with red cross & orange pull tab!
      addBox(hip, 0.068, 0.165, 0.136, m.suitLightGrey, -0.122, -0.205, -0.008, 0, 0, 0.05, 0.28);
      addBox(hip, 0.072, 0.022, 0.138, m.nasaOrange, -0.124, -0.142, -0.008, 0, 0, 0.05, 0.20);
      addBox(hip, 0.026, 0.052, 0.052, m.navyStraps, -0.150, -0.212, -0.008, 0, 0, 0, 0.20);
      addBox(hip, 0.008, 0.032, 0.010, m.redIff, -0.164, -0.212, -0.008);
      addBox(hip, 0.008, 0.010, 0.032, m.redIff, -0.164, -0.212, -0.008);
    }

    // KNEE PIVOT — Authentic Pressurized Accordion Convolute Knee Bellows (ZERO robot hinge!)
    const knee = new THREE.Group();
    knee.position.set(0, -0.395, 0);
    hip.add(knee);

    addPart(knee, new THREE.SphereGeometry(0.094, 14, 10), m.convoluteNavy, 0, 0, 0);
    addConvoluteBellows(knee, m.convoluteNavy, 0, 0.0, 0, 0.094, 4, 0.022);
    // Low-profile contoured ergonomic EVA thermal knee shell hugging the bellows cleanly!
    const kneePadGeo = extrudeProfile([
      [-0.062, 0.056], [0.062, 0.056], [0.072, 0.0], [0.054, -0.058], [-0.054, -0.058], [-0.072, 0.0],
    ], 0.036, 0.014);
    addPart(knee, kneePadGeo, m.suitLightGrey, 0, 0.002, -0.088, 0.08, 0, 0);
    addBox(knee, 0.084, 0.046, 0.020, m.navyStraps, 0, 0.002, -0.104, 0.08, 0, 0, 0.34);

    // Full quilted pressurized calf sleeve tapering smoothly into boot gaiter!
    const calfLathe = new THREE.LatheGeometry([
      new THREE.Vector2(0.082, -0.365),
      new THREE.Vector2(0.092, -0.255),
      new THREE.Vector2(0.106, -0.135),
      new THREE.Vector2(0.098, -0.035),
    ], 16);
    calfLathe.scale(0.95, 1.0, 1.05);
    addPart(knee, calfLathe, m.suitWhite, 0, 0, 0.006);

    // Contoured padded thermal shin guard + orange orbital cuff stripe & subtle telemetry bar
    addBox(knee, 0.118, 0.215, 0.048, m.suitLightGrey, 0, -0.195, -0.076, -0.04, 0, 0, 0.34);
    addPart(knee, new THREE.TorusGeometry(0.092, 0.011, 8, 18), m.nasaOrange, 0, -0.305, 0.004, Math.PI / 2, 0, 0);
    addBox(knee, 0.016, 0.105, 0.018, accentMat, side * 0.096, -0.195, -0.018, 0, 0, 0, 0.30);

    // CHUNKY GROUNDED LUNAR / ORBITAL EVA COMBAT BOOT!
    const foot = new THREE.Group();
    foot.position.set(0, -0.375, 0);
    knee.add(foot);
    // Insulated ankle mobility bellows + orange ankle lock collar
    addConvoluteBellows(foot, m.convoluteNavy, 0, 0.014, 0.004, 0.076, 2, 0.018);
    addBox(foot, 0.148, 0.068, 0.162, m.shellWhite, 0, -0.016, 0.006, 0, 0, 0, 0.30);
    // Main molded lunar boot body (sturdy, grounded, rounded!)
    addBox(foot, 0.156, 0.082, 0.288, m.shellWhite, 0, -0.046, -0.056, 0, 0, 0, 0.34);
    // Rounded reinforced graphite toe bumper + metallic lunar kick plate
    const toeCap = new THREE.SphereGeometry(0.076, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
    toeCap.scale(1.0, 0.72, 1.25);
    addPart(foot, toeCap, m.navyStraps, 0, -0.068, -0.128);
    addBox(foot, 0.118, 0.016, 0.032, m.nasaOrange, 0, -0.016, -0.112, 0.28, 0, 0, 0.25);
    addBox(foot, 0.154, 0.058, 0.086, m.navyStraps, 0, -0.046, 0.058, 0, 0, 0, 0.28);
    // Thick ribbed vulcanized lunar silicone-rubber sole with deep tread lugs!
    addBox(foot, 0.166, 0.034, 0.304, m.bootRubber, 0, -0.076, -0.056, 0, 0, 0, 0.16);
    for (const tz of [-0.172, -0.128, -0.084, -0.036, 0.014, 0.060]) {
      addBox(foot, 0.170, 0.016, 0.024, m.darkTitanium, 0, -0.088, tz, 0, 0, 0, 0.14);
    }

    return { hip, knee, foot };
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // --------------------------------------------------------------------------
  // C. UPPER BODY — Hard Upper Torso (HUT), Chest DCM Telemetry Module,
  //    Pressurized Umbilical Hoses & Full NASA PLSS Life-Support Backpack
  // --------------------------------------------------------------------------
  const upperBody = new THREE.Group();
  group.add(upperBody);

  // Full sculpted pressurized torso core (broad, grounded human EVA volume!)
  const torsoLathe = new THREE.LatheGeometry([
    new THREE.Vector2(0.212, 0.96),
    new THREE.Vector2(0.224, 1.08),
    new THREE.Vector2(0.252, 1.24),
    new THREE.Vector2(0.264, 1.38),
    new THREE.Vector2(0.228, 1.48),
    new THREE.Vector2(0.145, 1.525),
  ], 20);
  torsoLathe.scale(1.06, 1.0, 0.80);
  addPart(upperBody, torsoLathe, m.suitWhite, 0, 0, 0);

  // Contoured Pearl-White Composite Hard Upper Torso (HUT) Front Breastplate
  const hutFrontGeo = extrudeProfile([
    [-0.195, 0.155], [-0.115, 0.205], [0.115, 0.205], [0.195, 0.155],
    [0.210, 0.005], [0.165, -0.145], [-0.165, -0.145], [-0.210, 0.005],
  ], 0.095, 0.028);
  addPart(upperBody, hutFrontGeo, m.shellWhite, 0, 1.32, -0.155, -0.06, 0, 0);

  // NASA Safety-Orange shoulder mission stripes & navy load-bearing EVA harness straps
  for (const s of [-1, 1]) {
    addBox(upperBody, 0.072, 0.044, 0.285, m.shellWhite, s * 0.162, 1.495, -0.005, 0.06, 0, -s * 0.18, 0.30);
    addBox(upperBody, 0.044, 0.018, 0.255, m.nasaOrange, s * 0.162, 1.515, -0.012, 0.06, 0, -s * 0.18, 0.22);
    // Vertical front navy harness straps with brushed aluminum D-rings
    addBox(upperBody, 0.042, 0.36, 0.026, m.navyStraps, s * 0.152, 1.29, -0.196, -0.06, 0, 0, 0.20);
    addPart(upperBody, new THREE.TorusGeometry(0.020, 0.005, 8, 14), m.aluminum, s * 0.152, 1.425, -0.212);
    // Contoured ribbed side EVA torso bolsters
    addBox(upperBody, 0.068, 0.22, 0.225, m.suitLightGrey, s * 0.238, 1.24, -0.01, 0, 0, -s * 0.04, 0.30);
    addBox(upperBody, 0.024, 0.17, 0.155, m.navyStraps, s * 0.264, 1.24, -0.01, 0, 0, -s * 0.04, 0.24);
  }

  // AUTHENTIC NASA CHEST DCM (Display & Control Module) with OLED Telemetry, Switches & Purge Valve!
  const dcm = new THREE.Group();
  dcm.position.set(0, 1.325, -0.218);
  dcm.rotation.x = -0.10;
  upperBody.add(dcm);
  addBox(dcm, 0.238, 0.162, 0.068, m.shellWhite, 0, 0, 0, 0, 0, 0, 0.24);
  addBox(dcm, 0.218, 0.140, 0.024, m.darkTitanium, 0, 0.004, -0.028, 0, 0, 0, 0.16);
  // Crisp flush OLED display facing -Z (FRONT!)
  addPart(dcm, new THREE.PlaneGeometry(0.196, 0.122), m.chestDcm, 0, 0.004, -0.042, 0, Math.PI, 0);
  // Physical underside toggle switches + orange emergency O2 purge rotary valve!
  for (const sx of [-0.055, -0.015, 0.025]) {
    addPart(dcm, new THREE.CylinderGeometry(0.004, 0.004, 0.022, 6), m.aluminum, sx, -0.088, -0.016, 0.35, 0, 0);
  }
  addPart(dcm, new THREE.CylinderGeometry(0.018, 0.018, 0.024, 12), m.nasaOrange, 0.082, -0.085, -0.014, Math.PI / 2, 0, 0);
  addPart(dcm, new THREE.CylinderGeometry(0.011, 0.011, 0.028, 10), m.redIff, -0.095, -0.085, -0.014, Math.PI / 2, 0, 0);

  // Subtle padded lower-chest spare ammo & tool strip beneath DCM
  for (const mx of [-0.075, 0.0, 0.075]) {
    addBox(upperBody, 0.064, 0.098, 0.046, m.navyStraps, mx, 1.155, -0.214, 0.04, 0, 0, 0.24);
    addBox(upperBody, 0.066, 0.016, 0.050, m.nasaOrange, mx, 1.182, -0.216);
  }

  // Circular "NEON OUTPOST" Mission Patch cleanly visible on upper-left chest beside harness strap!
  addPart(upperBody, new THREE.CircleGeometry(0.038, 18), m.missionPatch, -0.078, 1.448, -0.205, -0.08, Math.PI, 0);
  // Crisp aerospace-navy collarbone accent trim bars framing the upper Hard Upper Torso
  addBox(upperBody, 0.145, 0.024, 0.022, m.navyStraps, 0.048, 1.452, -0.200, -0.08, 0, 0, 0.24);
  addBox(upperBody, 0.042, 0.012, 0.024, m.nasaOrange, 0.095, 1.452, -0.202, -0.08, 0, 0, 0.24);

  // ICONIC BRUSHED-ALUMINUM EVA HELMET NECK DISCONNECT RING (with NASA-orange locking latches!)
  addPart(upperBody, new THREE.CylinderGeometry(0.148, 0.166, 0.058, 22), m.aluminum, 0, 1.522, -0.004);
  addPart(upperBody, new THREE.TorusGeometry(0.152, 0.012, 8, 24), m.darkTitanium, 0, 1.548, -0.004, Math.PI / 2, 0, 0);
  for (const s of [-1, 1]) {
    addBox(upperBody, 0.036, 0.024, 0.048, m.nasaOrange, s * 0.156, 1.526, -0.028, 0, s * 0.25, 0, 0.22);
  }

  // TWIN CORRUGATED PRESSURIZED UMBILICAL OXYGEN HOSES (Chest DCM -> Ribs -> PLSS Backpack!)
  for (const s of [-1, 1]) {
    addTube(upperBody, [
      [s * 0.115, 1.255, -0.215],
      [s * 0.235, 1.195, -0.155],
      [s * 0.278, 1.165, 0.010],
      [s * 0.225, 1.175, 0.165],
      [s * 0.145, 1.205, 0.235],
    ], 0.017, m.convoluteNavy, 16, 8);
    // Aluminum quick-disconnect couplings on hose ends
    addPart(upperBody, new THREE.CylinderGeometry(0.022, 0.022, 0.028, 10), m.aluminum, s * 0.125, 1.248, -0.212, 0.4, 0, s * 0.7);
  }

  // FULL PRESSURIZED NASA PLSS (Primary Life Support System) EVA BACKPACK
  const backPack = new THREE.Group();
  backPack.position.set(0, 1.325, 0.225);
  upperBody.add(backPack);
  // Contoured white thermal-blanket main shell with generous rounded chamfers!
  const packGeo = extrudeProfile([
    [-0.175, 0.215], [-0.115, 0.255], [0.115, 0.255], [0.175, 0.215],
    [0.190, -0.165], [0.125, -0.225], [-0.125, -0.225], [-0.190, -0.165],
  ], 0.175, 0.032);
  addPart(backPack, packGeo, m.shellWhite, 0, 0, 0.055);
  // Gold Kapton thermal foil insulation bay + dark radiator louvre panel
  addBox(backPack, 0.245, 0.345, 0.036, m.kaptonGold, 0, 0.015, 0.135, 0, 0, 0, 0.20);
  addBox(backPack, 0.155, 0.295, 0.044, m.darkTitanium, 0, 0.015, 0.145, 0, 0, 0, 0.18);
  // 4 Glowing Neon Outpost Cyan Life-Support / Suit Power Telemetry Bars!
  for (let i = 0; i < 4; i += 1) {
    addBox(backPack, 0.088, 0.024, 0.016, accentMat, 0, 0.112 - i * 0.064, 0.170, 0, 0, 0, 0.25);
  }
  // NASA Safety-Orange top crew-rescue grab handle bar & side O2 tanks!
  addTube(backPack, [
    [-0.115, 0.245, 0.045],
    [-0.115, 0.305, 0.045],
    [0.115, 0.305, 0.045],
    [0.115, 0.245, 0.045],
  ], 0.014, m.nasaOrange, 12, 8);
  for (const s of [-1, 1]) {
    addPart(backPack, new THREE.CylinderGeometry(0.052, 0.052, 0.30, 14), m.suitLightGrey, s * 0.165, 0.00, 0.065);
    addPart(backPack, new THREE.CylinderGeometry(0.055, 0.055, 0.024, 14), m.nasaOrange, s * 0.165, 0.11, 0.065);
    addPart(backPack, new THREE.CylinderGeometry(0.055, 0.055, 0.024, 14), m.aluminum, s * 0.165, -0.10, 0.065);
    // Lower EVA attitude micro-thruster nozzles (cleanly recessed under PLSS!)
    addPart(backPack, new THREE.CylinderGeometry(0.028, 0.042, 0.075, 12), m.darkTitanium, s * 0.115, -0.235, 0.075, 0.26, 0, s * 0.10);
    addPart(backPack, new THREE.CylinderGeometry(0.022, 0.032, 0.026, 10), m.kaptonGold, s * 0.118, -0.262, 0.082, 0.26, 0, s * 0.10);
  }
  // Telescoping S-Band Orbital Comms Mast + glowing rescue strobe!
  addPart(backPack, new THREE.CylinderGeometry(0.0055, 0.009, 0.34, 8), m.aluminum, 0.145, 0.37, 0.055, -0.12, 0, -0.05);
  addPart(backPack, new THREE.SphereGeometry(0.016, 10, 8), m.nasaOrange, 0.136, 0.54, 0.035);
  addPart(backPack, new THREE.SphereGeometry(0.010, 8, 6), accentMat, 0.136, 0.56, 0.035);

  // --------------------------------------------------------------------------
  // D. TRUE ROUNDED PRESSURIZED ASTRONAUT HELMET WITH FULL 24K GOLD SOLAR VISOR
  //    In Three.js SphereGeometry: z = r * sin(phi) * sin(theta), so FRONT (-Z)
  //    is centered EXACTLY at phi = 1.5 * PI! Zero half-white clipping!
  // --------------------------------------------------------------------------
  const head = new THREE.Group();
  head.position.set(0, 1.705, -0.006);
  upperBody.add(head);

  // Smooth rounded aerospace composite pressure helmet shell
  const helmetDomeGeo = new THREE.SphereGeometry(0.158, 24, 18);
  helmetDomeGeo.scale(0.96, 1.02, 1.05);
  addPart(head, helmetDomeGeo, m.shellWhite, 0, 0.006, 0.014);

  // Brushed aluminum panoramic visor bezel ring + recessed dark titanium pressure gasket
  const visorBezelGeo = new THREE.TorusGeometry(0.126, 0.014, 10, 26);
  visorBezelGeo.scale(1.04, 0.88, 1.0);
  addPart(head, visorBezelGeo, m.aluminum, 0, 0.008, -0.106, 0.06, 0, 0);
  const innerGasketGeo = new THREE.TorusGeometry(0.120, 0.011, 8, 24);
  innerGasketGeo.scale(1.03, 0.86, 1.0);
  addPart(head, innerGasketGeo, m.darkTitanium, 0, 0.008, -0.114, 0.06, 0, 0);

  // ICONIC FULL 24K GOLD-COATED SOLAR REFLECTIVE PANORAMIC BUBBLE FACEPLATE!
  // Centered symmetrically on phi = 1.5*PI (-Z FRONT) protruding smoothly proud of helmet front!
  const goldBubbleGeo = new THREE.SphereGeometry(
    0.156, 28, 20,
    Math.PI * 1.12, Math.PI * 0.76,
    Math.PI * 0.24, Math.PI * 0.52
  );
  goldBubbleGeo.scale(0.98, 0.94, 1.06);
  addPart(head, goldBubbleGeo, m.goldVisor, 0, 0.008, -0.018);

  // Authentic NASA Extravehicular Visor Assembly (EVVA) curved sun-shield brow shell centered on -Z!
  const sunBrowGeo = new THREE.SphereGeometry(
    0.168, 22, 12,
    Math.PI * 1.04, Math.PI * 0.92,
    Math.PI * 0.06, Math.PI * 0.26
  );
  sunBrowGeo.scale(0.97, 1.02, 1.07);
  addPart(head, sunBrowGeo, m.shellWhite, 0, 0.014, 0.008, -0.06, 0, 0);
  // Crisp symmetric NASA safety-orange racing stripe running front-to-back right over helmet centerline!
  const crownStripeGeo = new THREE.TorusGeometry(0.163, 0.014, 8, 24, Math.PI * 0.72);
  addPart(head, crownStripeGeo, m.nasaOrange, 0, 0.010, 0.014, 0, Math.PI / 2, Math.PI * 0.14);

  // Smooth rounded chin pressure collar below faceplate (blends cleanly into neck ring!)
  addPart(head, new THREE.CylinderGeometry(0.132, 0.144, 0.072, 20), m.shellWhite, 0, -0.118, -0.002);
  addBox(head, 0.088, 0.024, 0.022, m.darkTitanium, 0, -0.112, -0.136, 0.15, 0, 0, 0.25); // tiny anti-fog breath intake

  // Twin Temple EVA Work Headlamps (with glowing warm-white LED lenses!) & Side Comms Pods
  for (const s of [-1, 1]) {
    addBox(head, 0.044, 0.062, 0.112, m.navyStraps, s * 0.158, 0.020, 0.008, 0, 0, 0, 0.28);
    addPart(head, new THREE.CylinderGeometry(0.022, 0.024, 0.055, 12), m.darkTitanium, s * 0.164, 0.036, -0.048, Math.PI / 2, 0, 0);
    addPart(head, new THREE.CircleGeometry(0.017, 12), m.headlampGlow, s * 0.164, 0.036, -0.077, 0, Math.PI, 0);
    // Sun-visor side titanium pivot discs
    addPart(head, new THREE.CylinderGeometry(0.030, 0.030, 0.022, 14), m.aluminum, s * 0.158, -0.016, 0.022, 0, 0, Math.PI / 2);
    addBox(head, 0.012, 0.016, 0.048, accentMat, s * 0.178, 0.024, 0.035, 0, 0, 0, 0.30);
  }
  // Rear helmet bump pad & red rear EVA beacon
  addBox(head, 0.118, 0.072, 0.042, m.navyStraps, 0, 0.002, 0.168, 0, 0, 0, 0.28);
  addBox(head, 0.038, 0.016, 0.014, m.redIff, 0, 0.016, 0.192, 0, 0, 0, 0.30);

  // --------------------------------------------------------------------------
  // E. FULL QUILTED PRESSURIZED ARMS, CONVOLUTE ELBOWS & PADDED EVA GLOVES
  // --------------------------------------------------------------------------
  const UPPER_ARM_LEN = 0.275;
  const FORE_ARM_LEN = 0.258;

  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.282, 1.420, 0);
    upperBody.add(shoulder);

    // Metallic Scye shoulder mobility bearing + padded insulated deltoid cap & accordion shoulder bellows!
    addPart(shoulder, new THREE.SphereGeometry(0.096, 14, 12), m.suitWhite, -side * 0.016, 0.002, 0);
    addPart(shoulder, new THREE.TorusGeometry(0.092, 0.012, 8, 18), m.aluminum, -side * 0.024, 0.004, 0, 0, Math.PI / 2, 0);
    addConvoluteBellows(shoulder, m.convoluteNavy, side * 0.004, -0.045, 0, 0.084, 3, 0.020);
    // Smooth contoured pearl-white shoulder thermal cap (rounded, zero boxy spike!)
    const shoulderCap = new THREE.SphereGeometry(0.094, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
    shoulderCap.scale(0.95, 1.0, 1.08);
    addPart(shoulder, shoulderCap, m.shellWhite, side * 0.010, 0.012, 0, 0, 0, -side * 0.42);

    // Full quilted pressurized upper sleeve (thick human EVA arm!) + NASA safety-orange commander bands!
    addPart(shoulder, new THREE.CylinderGeometry(0.086, 0.074, UPPER_ARM_LEN * 0.85, 14), m.suitWhite, 0, -UPPER_ARM_LEN * 0.54, 0);
    addPart(shoulder, new THREE.TorusGeometry(0.083, 0.011, 8, 16), m.nasaOrange, 0, -0.145, 0, Math.PI / 2, 0, 0);
    addPart(shoulder, new THREE.TorusGeometry(0.081, 0.008, 6, 16), m.nasaOrange, 0, -0.174, 0, Math.PI / 2, 0, 0);
    // Circular mission patch cleanly on BOTH outer upper sleeves!
    addPart(shoulder, new THREE.CircleGeometry(0.036, 16), m.missionPatch, side * 0.085, -0.110, 0, 0, side * Math.PI / 2, 0);

    // ELBOW PIVOT — Authentic Pressurized Accordion Convolute Elbow Bellows!
    const elbow = new THREE.Group();
    elbow.position.set(0, -UPPER_ARM_LEN, 0);
    shoulder.add(elbow);

    addPart(elbow, new THREE.SphereGeometry(0.072, 12, 10), m.convoluteNavy, 0, 0, 0);
    addConvoluteBellows(elbow, m.convoluteNavy, 0, 0, 0, 0.070, 3, 0.018);
    // Soft contoured rear elbow thermal bumper
    addBox(elbow, 0.082, 0.092, 0.042, m.suitLightGrey, 0, -0.005, 0.056, -0.12, 0, 0, 0.36);

    // Full quilted pressurized forearm tapering into brushed-aluminum Wrist Disconnect Ring!
    addPart(elbow, new THREE.CylinderGeometry(0.072, 0.058, FORE_ARM_LEN * 0.88, 14), m.suitWhite, 0, -FORE_ARM_LEN * 0.48, 0);
    addPart(elbow, new THREE.TorusGeometry(0.064, 0.009, 8, 16), m.nasaOrange, 0, -0.165, 0, Math.PI / 2, 0, 0);
    // Iconic brushed-aluminum EVA Wrist Disconnect Locking Ring!
    addPart(elbow, new THREE.CylinderGeometry(0.058, 0.058, 0.030, 16), m.aluminum, 0, -FORE_ARM_LEN + 0.022, 0);
    addPart(elbow, new THREE.TorusGeometry(0.060, 0.006, 6, 16), m.darkTitanium, 0, -FORE_ARM_LEN + 0.010, 0, Math.PI / 2, 0, 0);

    if (side < 0) {
      // LEFT WRIST: Illuminated EVA Wrist Checklist / Tactical Holo-Computer Cuff!
      addBox(elbow, 0.046, 0.092, 0.032, m.navyStraps, -0.056, -0.155, 0.004, 0, 0, 0, 0.24);
      addPart(elbow, new THREE.PlaneGeometry(0.072, 0.038), m.wristHud, -0.080, -0.155, 0.004, 0, -Math.PI / 2, Math.PI / 2);
    }

    // PADDED INSULATED EVA ASTRONAUT GLOVE at exact end of forearm (-FORE_ARM_LEN)
    const hand = new THREE.Group();
    hand.position.set(0, -FORE_ARM_LEN, 0);
    elbow.add(hand);
    addBox(hand, 0.080, 0.084, 0.054, m.gloveWhite, 0, -0.030, 0, 0, 0, 0, 0.34);
    addBox(hand, 0.076, 0.036, 0.026, m.navyStraps, side * 0.006, -0.024, 0.024, 0, 0, 0, 0.34);
    addPart(hand, new THREE.CapsuleGeometry(0.016, 0.042, 4, 8), m.gloveGrip, -side * 0.036, -0.046, -0.022, 0.48, 0, side * 0.35);
    for (let f = 0; f < 4; f += 1) {
      addPart(hand, new THREE.CapsuleGeometry(0.0115, 0.046, 4, 8), m.gloveGrip, -0.026 + f * 0.017, -0.076, -0.016, 0.62, 0, 0);
    }

    return { shoulder, elbow, hand };
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // --------------------------------------------------------------------------
  // F. REAL 1:1 EQUIPPED GAME WEAPONS MOUNTED DIRECTLY IN THE ASTRONAUT'S HANDS!
  //    Defaults to the EXACT real Pulse Rifle and dynamically swaps to ANY of
  //    the 11 weapons when equipped, with exact per-gun foregrip IK anchor!
  // --------------------------------------------------------------------------
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(-0.012, -0.044, -0.016);
  weaponPivot.rotation.set(-Math.PI * 0.5, 0, 0);
  rightArm.hand.add(weaponPivot);

  const foregripAnchor = new THREE.Object3D();
  foregripAnchor.position.set(-0.018, 0.028, -0.268);
  weaponPivot.add(foregripAnchor);

  const mountedWeapons = new Map();
  let currentWeaponId = null;
  const TP_WEAPON_SCALE = 0.72;

  // 3rd-person dynamic combat state (recoil, muzzle flash, reciprocating bolt/slide, drum spin)
  let tpRecoil = 0;
  let tpRecoilKick = 0;
  let tpRecoilSign = 1;
  let tpActionKick = 0;
  let tpFlashTimer = 0;
  let tpFlashDuration = 0.085;
  let tpFlashWeapon = null;
  let tpDrumAngle = 0;
  let tpDrumTarget = 0;
  let tpShotAge = 99;
  let tpLastShotId = "";

  function ensureWeaponMounted(weaponId = "pulse-rifle") {
    const id = weaponId || "pulse-rifle";
    if (id === currentWeaponId && mountedWeapons.has(id)) return mountedWeapons.get(id);

    for (const [k, entry] of mountedWeapons.entries()) {
      entry.wrapper.visible = k === id;
      if (k !== id && entry.model?.userData?.muzzleFlash) {
        entry.model.userData.muzzleFlash.visible = false;
      }
    }

    let entry = mountedWeapons.get(id);
    if (!entry && weaponLib) {
      const built = buildWeaponModel(id, weaponLib, { withHands: false });
      const model = built.group;
      const rPos = model.userData?.rightHandRestPos || new THREE.Vector3(0, -0.056, 0.078);
      const lPos = model.userData?.leftHandRestPos || new THREE.Vector3(-0.026, -0.022, -0.295);
      // Scale pistol slightly closer to realistic sidearm size; rifles/shotguns at exact 0.72 scale!
      const s = id === "scout-pistol" ? 0.82 : TP_WEAPON_SCALE;

      const wrapper = new THREE.Group();
      model.scale.setScalar(s);
      // Position model so its exact pistol grip (rightHandRestPos) sits DEAD-CENTER in right EVA glove!
      model.position.set(-rPos.x * s, -rPos.y * s, -rPos.z * s);
      wrapper.add(model);
      weaponPivot.add(wrapper);

      // Exact barrel tip anchor on the real 3D weapon model (used to emit remote bullets & muzzle light!)
      const muzzleAnchor = new THREE.Object3D();
      const mOff = built.muzzleOffset || new THREE.Vector3(0, 0.048, -0.72);
      muzzleAnchor.position.copy(mOff);
      model.add(muzzleAnchor);

      // Exact reload magazine target anchor in weaponPivot space (for visible 3P reload hand motion!)
      const magAnchorLocal = new THREE.Vector3(
        -rPos.x * s,
        (-0.09 - rPos.y) * s,
        (-0.16 - rPos.z) * s
      );

      // Compute exact corresponding foregrip IK anchor in weaponPivot local space!
      const anchorLocal = new THREE.Vector3(
        (lPos.x - rPos.x) * s,
        (lPos.y - rPos.y) * s - 0.012,
        (lPos.z - rPos.z) * s
      );
      entry = { wrapper, model, muzzleAnchor, anchorLocal, magAnchorLocal, scale: s };
      mountedWeapons.set(id, entry);
    }

    if (entry) {
      entry.wrapper.visible = true;
      foregripAnchor.position.copy(entry.anchorLocal);
      currentWeaponId = id;
    }
    return entry || null;
  }

  function triggerShot({ weaponId = null, heavy = false } = {}) {
    const entry = ensureWeaponMounted(weaponId || currentWeaponId || defaultWeaponId);
    const id = currentWeaponId || defaultWeaponId;
    const isHeavy = heavy || id === "solaris-railgun" || id === "scrap-shotgun" || id === "void-scatter" || id === "striker-dmr";
    tpRecoil = 1.0;
    tpRecoilKick = isHeavy ? 1.35 : (id === "hyperion-smg" || id === "vector-repeater" ? 0.72 : 1.0);
    tpRecoilSign = Math.random() < 0.5 ? -1 : 1;
    tpActionKick = 1.0;
    tpShotAge = 0;
    tpLastShotId = id;

    if (id === "void-scatter") {
      tpDrumTarget += (Math.PI * 2) / 10;
    }

    const flash = entry?.model?.userData?.muzzleFlash;
    if (flash) {
      flash.visible = true;
      flash.rotation.z = Math.random() * Math.PI * 2;
      const baseScale = flash.userData?.baseScale || 1;
      const s = baseScale * (isHeavy ? 2.15 : 1.75) * (0.90 + Math.random() * 0.30);
      flash.scale.set(s, s, s * (1.05 + Math.random() * 0.35));
      if (Array.isArray(flash.userData?.materials)) {
        for (const mat of flash.userData.materials) mat.opacity = 1.0;
      }
      tpFlashWeapon = flash;
      tpFlashDuration = isHeavy ? 0.16 : 0.13;
      tpFlashTimer = tpFlashDuration;
    }
  }

  function getMuzzleWorldPosition(out = new THREE.Vector3()) {
    const entry = mountedWeapons.get(currentWeaponId);
    group.updateMatrixWorld(true);
    if (entry?.muzzleAnchor) {
      return entry.muzzleAnchor.getWorldPosition(out);
    }
    return weaponPivot.getWorldPosition(out);
  }

  // Mount the exact default Pulse Rifle immediately!
  if (weaponLib) {
    ensureWeaponMounted(defaultWeaponId);
  }

  // --------------------------------------------------------------------------
  // G. STATIC RIG BATCHING (200+ sculpted space-suit parts -> ~22 draw calls!)
  // --------------------------------------------------------------------------
  batchStaticGroup(lowerBody, { skipRoots: new Set([leftLeg.hip, rightLeg.hip]) });
  batchStaticGroup(leftLeg.hip, { skipRoots: new Set([leftLeg.knee]) });
  batchStaticGroup(leftLeg.knee, { skipRoots: new Set([leftLeg.foot]) });
  batchStaticGroup(leftLeg.foot);
  batchStaticGroup(rightLeg.hip, { skipRoots: new Set([rightLeg.knee]) });
  batchStaticGroup(rightLeg.knee, { skipRoots: new Set([rightLeg.foot]) });
  batchStaticGroup(rightLeg.foot);
  batchStaticGroup(upperBody, { skipRoots: new Set([head, leftArm.shoulder, rightArm.shoulder]) });
  batchStaticGroup(head);
  batchStaticGroup(leftArm.shoulder, { skipRoots: new Set([leftArm.elbow]) });
  batchStaticGroup(leftArm.elbow, { skipRoots: new Set([leftArm.hand]) });
  batchStaticGroup(leftArm.hand);
  batchStaticGroup(rightArm.shoulder, { skipRoots: new Set([rightArm.elbow]) });
  batchStaticGroup(rightArm.elbow, { skipRoots: new Set([rightArm.hand]) });
  batchStaticGroup(rightArm.hand, { skipRoots: new Set([weaponPivot]) });

  const _leftElbowPole = new THREE.Vector3(-0.50, 1.02, 0.10);
  const _upperInvMat = new THREE.Matrix4();
  const _aimX = new THREE.Vector3();
  const _aimY = new THREE.Vector3();
  const _aimZ = new THREE.Vector3();
  const _aimMat = new THREE.Matrix4();
  const _aimLocalQ = new THREE.Quaternion();
  const _aimRollQ = new THREE.Quaternion();
  const _groupWorldQ = new THREE.Quaternion();
  const _handWorldQ = new THREE.Quaternion();
  const _invHandQ = new THREE.Quaternion();
  const _kickLocal = new THREE.Vector3();
  const _reloadAnchor = new THREE.Object3D();
  weaponPivot.add(_reloadAnchor);

  // --------------------------------------------------------------------------
  // H. NATURAL HUMAN LOCOMOTION, EXACT AIM ALIGNMENT & 3P SHOOT/RELOAD POSE
  // --------------------------------------------------------------------------
  function updatePose({
    delta = 0.016,
    elapsed = 0,
    moveAmt = 0,
    walkPhase = 0,
    airborne = false,
    pitch = 0,
    introActive = false,
    showFull = true,
    carriedEnemy = false,
    recoil = 0,
    ads = 0,
    firing = false,
    reloading = false,
    reloadProgress = 0,
    weaponColorHex = null,
    weaponId = null,
  } = {}) {
    if (weaponColorHex != null) weaponAccentMat.color.setHex(weaponColorHex);
    if (weaponId && weaponLib) ensureWeaponMounted(weaponId);

    const dt = Math.min(0.05, Math.max(0.001, delta));
    tpShotAge = Math.min(10, tpShotAge + dt);
    tpRecoil = THREE.MathUtils.damp(tpRecoil, 0, 9.2, dt);
    tpRecoilKick = THREE.MathUtils.damp(tpRecoilKick, 0, 10.5, dt);
    tpActionKick = THREE.MathUtils.damp(tpActionKick, 0, 16.0, dt);

    // Fade 3rd-person muzzle flash smoothly so it stays unmistakably readable on 30-60 FPS screens
    if (tpFlashTimer > 0) {
      tpFlashTimer = Math.max(0, tpFlashTimer - dt);
      if (tpFlashWeapon) {
        const t = tpFlashDuration > 0 ? tpFlashTimer / tpFlashDuration : 0;
        if (t <= 0) {
          tpFlashWeapon.visible = false;
        } else if (Array.isArray(tpFlashWeapon.userData?.materials)) {
          const alpha = Math.min(1, Math.pow(t, 0.72));
          for (const mat of tpFlashWeapon.userData.materials) mat.opacity = alpha;
        }
      }
    }

    // Drive mechanical gun parts on the 3rd-person weapon (slide/bolt blowback, pump rack, drum, reload mag!)
    const activeEntry = mountedWeapons.get(currentWeaponId);
    const activeModel = activeEntry?.model;
    if (activeModel?.userData) {
      const { actionPart: ap, reloadPart: rp, drumPart, spec } = activeModel.userData;
      const boltDist = spec?.handling?.boltDist ?? 0.045;
      if (ap) {
        if (currentWeaponId === "scrap-shotgun" && tpLastShotId === currentWeaponId && tpShotAge >= 0.14 && tpShotAge <= 0.40) {
          const p = Math.sin(((tpShotAge - 0.14) / 0.26) * Math.PI);
          ap.position.z = boltDist * p;
        } else if (reloading && reloadProgress > 0.72 && reloadProgress < 0.94) {
          const rack = Math.sin(((reloadProgress - 0.72) / 0.22) * Math.PI);
          ap.position.z = boltDist * rack;
        } else {
          ap.position.z = boltDist * tpActionKick;
        }
      }
      if (drumPart && currentWeaponId === "void-scatter") {
        tpDrumAngle = THREE.MathUtils.damp(tpDrumAngle, tpDrumTarget, 16, dt);
        drumPart.rotation.z = tpDrumAngle;
      }
      if (rp) {
        if (reloading) {
          // Physically drop magazine out (0.14..0.52), bring fresh mag up & seat it (0.52..0.72)
          let drop = 0;
          if (reloadProgress > 0.14 && reloadProgress < 0.74) {
            const p = (reloadProgress - 0.14) / 0.60;
            drop = Math.sin(p * Math.PI);
          }
          rp.position.y = -0.18 * drop;
          rp.position.z = 0.03 * drop;
          rp.rotation.x = 0.22 * drop;
        } else {
          rp.position.set(0, 0, 0);
          rp.rotation.set(0, 0, 0);
        }
      }
    }

    const combinedRecoil = Math.min(1.5, Math.max(recoil || 0, tpRecoil * tpRecoilKick));
    const clampMove = Math.min(1, moveAmt);
    const stride = Math.sin(walkPhase) * 0.58 * clampMove;
    const leftKneeLift = Math.max(0, -Math.sin(walkPhase)) * 0.64 * clampMove;
    const rightKneeLift = Math.max(0, Math.sin(walkPhase)) * 0.64 * clampMove;

    if (airborne) {
      leftLeg.hip.rotation.set(0.32, 0, -0.05);
      leftLeg.knee.rotation.x = 0.58;
      leftLeg.foot.rotation.x = -0.22;
      rightLeg.hip.rotation.set(-0.20, 0, 0.05);
      rightLeg.knee.rotation.x = 0.42;
      rightLeg.foot.rotation.x = -0.16;
    } else {
      const idleBlend = 1 - clampMove;
      leftLeg.hip.rotation.set(stride - 0.04 * idleBlend, 0.09 * idleBlend, -0.06 * idleBlend);
      leftLeg.knee.rotation.x = leftKneeLift + 0.08 * idleBlend + clampMove * 0.08;
      leftLeg.foot.rotation.x = -leftKneeLift * 0.40 - 0.04 * idleBlend;
      rightLeg.hip.rotation.set(-stride + 0.04 * idleBlend, -0.09 * idleBlend, 0.06 * idleBlend);
      rightLeg.knee.rotation.x = rightKneeLift + 0.08 * idleBlend + clampMove * 0.08;
      rightLeg.foot.rotation.x = -rightKneeLift * 0.40 - 0.04 * idleBlend;
    }

    const clampedPitch = THREE.MathUtils.clamp(pitch, -0.85, 0.85);
    const breath = Math.sin(elapsed * 2.1) * 0.010;
    const bounce = airborne ? 0 : Math.abs(Math.cos(walkPhase)) * 0.024 * clampMove;
    const reloadBlend = reloading ? Math.sin(THREE.MathUtils.clamp(reloadProgress, 0, 1) * Math.PI) : 0;
    const combatEngage = Math.max(THREE.MathUtils.clamp(ads || 0, 0, 1), firing ? 0.65 : 0, Math.min(1, combinedRecoil * 1.1));
    const stanceTwist = showFull && !carriedEnemy ? (introActive ? 0.14 : 0.22 + combatEngage * 0.06) : 0;
    upperBody.position.y = bounce + breath;
    upperBody.rotation.y = stanceTwist + Math.sin(walkPhase) * 0.045 * clampMove - combinedRecoil * 0.09;
    // Upper torso pitches slightly with aim + visibly braces backward on each shot!
    upperBody.rotation.x = clampMove * 0.045 + clampedPitch * 0.20 - combinedRecoil * 0.14;

    // Helmet tracks player's true look pitch cleanly
    head.rotation.x = clampedPitch * 0.48 - combinedRecoil * 0.045;
    head.rotation.y = -upperBody.rotation.y * 0.88 + (introActive ? Math.sin(elapsed * 1.4) * 0.08 : 0);

    const aimKick = combinedRecoil * 0.42;
    if (introActive) {
      // HEROIC ASTRONAUT LOW-READY: Holding the real Pulse Rifle diagonally across chest with BOTH hands!
      rightArm.shoulder.rotation.set(0.22, 0.36, 0.20);
      rightArm.elbow.rotation.set(1.16, 0.42, 0.04);
      weaponPivot.position.set(-0.012, -0.044, -0.016);
      weaponPivot.rotation.set(-Math.PI * 0.42, 0.34, -0.10);
    } else if (showFull) {
      // 3P / CO-OP COMBAT STANCE: Shouldered at chest/eye firing weld, punching back visibly on every shot!
      const armPitch = clampedPitch * 0.68;
      rightArm.shoulder.rotation.set(
        0.78 + armPitch + aimKick + combatEngage * 0.14 - reloadBlend * 0.34,
        0.16 + combatEngage * 0.06 + reloadBlend * 0.24,
        0.12 - combatEngage * 0.04 + reloadBlend * 0.14
      );
      rightArm.elbow.rotation.set(
        0.86 + clampedPitch * 0.14 - aimKick * 0.52 + combatEngage * 0.08 + reloadBlend * 0.26,
        0.10 + reloadBlend * 0.18,
        -0.06
      );
      weaponPivot.position.set(-0.012, -0.044, -0.016);

      if (reloadBlend > 0.02) {
        // Visible 3P tactical reload tilt across chest so teammates immediately see you reloading!
        weaponPivot.rotation.set(
          -Math.PI * 0.46 + reloadBlend * 0.22,
          0.32 * reloadBlend,
          -0.38 * reloadBlend
        );
      } else {
        // EXACT QUATERNION BARREL ALIGNMENT:
        // Points the weapon barrel (-Z) 100.0% straight down the shooter's true aim pitch & yaw
        // plus crisp physical muzzle climb & shoulder recoil kickback on every shot!
        group.updateMatrixWorld(true);
        const effPitch = THREE.MathUtils.clamp(clampedPitch + combinedRecoil * 0.24, -1.15, 1.15);
        const cosP = Math.cos(effPitch);
        const sinP = Math.sin(effPitch);
        _aimZ.set(0, -sinP, cosP).normalize(); // +Z = opposite of barrel (-Z)
        _aimX.crossVectors(_ikWorldUp, _aimZ);
        if (_aimX.lengthSq() < 1e-5) _aimX.set(1, 0, 0);
        else _aimX.normalize();
        _aimY.crossVectors(_aimZ, _aimX).normalize();
        _aimMat.makeBasis(_aimX, _aimY, _aimZ);
        _aimLocalQ.setFromRotationMatrix(_aimMat);

        if (combinedRecoil > 0.005) {
          _aimRollQ.setFromAxisAngle(_aimZ, tpRecoilSign * combinedRecoil * 0.095);
          _aimLocalQ.premultiply(_aimRollQ);
        }

        group.getWorldQuaternion(_groupWorldQ);
        rightArm.hand.getWorldQuaternion(_handWorldQ);
        _invHandQ.copy(_handWorldQ).invert();
        weaponPivot.quaternion.copy(_invHandQ).multiply(_groupWorldQ).multiply(_aimLocalQ);

        // Physical backward recoil slam along barrel axis into astronaut's shoulder!
        if (combinedRecoil > 0.005) {
          _kickLocal.set(0, 0, combinedRecoil * 0.095).applyQuaternion(weaponPivot.quaternion);
          weaponPivot.position.add(_kickLocal);
        }
      }
    } else {
      rightArm.shoulder.rotation.set(Math.PI * 0.5 + clampedPitch * 0.65, 0, 0.04);
      rightArm.elbow.rotation.set(0.25, 0, 0);
      leftArm.shoulder.rotation.set(-stride * 0.40, 0, 0.06);
      leftArm.elbow.rotation.set(0.32, 0, 0);
      return;
    }

    if (carriedEnemy) {
      leftArm.shoulder.rotation.set(0.95, -0.18, -0.08);
      leftArm.elbow.rotation.set(0.62, 0, 0);
    } else {
      upperBody.updateMatrixWorld(true);
      if (reloading && activeEntry?.magAnchorLocal && reloadProgress > 0.12 && reloadProgress < 0.88) {
        // Left hand leaves foregrip to physically pull spent mag down to belt & slam fresh mag in!
        const reach = Math.sin(((reloadProgress - 0.12) / 0.76) * Math.PI);
        _reloadAnchor.position.copy(activeEntry.magAnchorLocal);
        _reloadAnchor.position.y -= 0.14 * reach;
        _reloadAnchor.getWorldPosition(_ikWorldPt);
      } else {
        foregripAnchor.getWorldPosition(_ikWorldPt);
      }
      _upperInvMat.copy(upperBody.matrixWorld).invert();
      _ikTargetLocal.copy(_ikWorldPt).applyMatrix4(_upperInvMat);
      solveTwoBoneArmIK(
        leftArm.shoulder,
        leftArm.elbow,
        UPPER_ARM_LEN,
        FORE_ARM_LEN,
        _ikTargetLocal,
        _leftElbowPole
      );
    }
  }

  function dispose() {
    group.traverse((obj) => {
      if (obj.isMesh && obj.geometry) obj.geometry.dispose();
    });
    weaponAccentMat.dispose();
    if (accentMat !== m.cyanGlow) accentMat.dispose();
  }

  return {
    group,
    lowerBody,
    upperBody,
    head,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    weaponPivot,
    weaponAccentMat,
    ensureWeaponMounted,
    triggerShot,
    getMuzzleWorldPosition,
    updatePose,
    dispose,
  };
}
