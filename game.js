import * as THREE from "three";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  ENEMY_TYPES, buildEnemyModel, setEnemyModelAnisotropy,
  unitBoxGeometry, unitSphereGeometry, unitCylinderGeometry, unitConeGeometry,
  unitTorusGeometry, unitCapsuleGeometry, unitDiamondGeometry,
  ENEMY_SOUND_PROFILES,emitEnemySoundRecipe,emitScrapBurrowRecipe,
  ENEMY_DEFINITIONS,getEnemyDefinition,
} from "./enemy/index.js";
import {createAbilityVisual,advanceAbilityVisual,disposeAbilityVisual,indicatorColor} from "./enemy/ability-visuals.js";
import {applyEnemyPose,applyEnemyDeathPose,applyCrawlerMalfunctionEffects,setEnemyEffectQuality} from "./enemy/animation-runtime.js";
import {applyEnemySkillPose,captureEnemySkillPose,getScrapBurrowGroundPosition,getScrapBurrowPhase,setEnemySkillEffectQuality} from "./enemy/skill-presentation.js";
import {createCoopClient} from "./coop.js";

const PLAYER = Object.freeze({ eyeHeight: 1.7, radius: 0.36, walk: 5.6, sprint: 9, jump: 7.2, maxHealth: 100 });
const ARENA_HALF = 23.5;
const MAX_WAVES = 50;
const MAGAZINE_CAPACITY = 32;
const CAPTURABLE_LIFETIME = 60;
const RELOAD_DURATION = 1.9;

const PLAYABLE_AREAS = Object.freeze([
  {minX:-ARENA_HALF,maxX:ARENA_HALF,minZ:-ARENA_HALF,maxZ:ARENA_HALF},
  {minX:-10.1,maxX:-6.4,minZ:-30.2,maxZ:-21.8},
  {minX:6.4,maxX:10.1,minZ:-30.2,maxZ:-21.8},
  {minX:-16,maxX:16,minZ:-49.5,maxZ:-29},
]);

function insidePlayableArea(x,z,radius=0){
  return PLAYABLE_AREAS.some((area)=>
    x-radius>=area.minX&&x+radius<=area.maxX&&
    z-radius>=area.minZ&&z+radius<=area.maxZ
  );
}

const gameRoot = document.querySelector("#game");
const menu = document.querySelector("#menu");
const completeScreen = document.querySelector("#complete");
const errorScreen = document.querySelector("#error");
const hud = document.querySelector("#hud");
const scoreEl = document.querySelector("#score");
const totalEl = document.querySelector("#total");
const runPointsEl = document.querySelector("#run-points");
const pointsPopupsEl = document.querySelector("#points-popups");
const runCreditsEl = document.querySelector("#run-credits");
const creditsPopupsEl = document.querySelector("#credits-popups");
const statusEl = document.querySelector("#status");
const speedLines = document.querySelector("#speed-lines");
const weaponNameEl = document.querySelector("#weapon-name");
const weaponRarityEl = document.querySelector("#weapon-rarity");
const ammoMaxEl = document.querySelector("#ammo-max");
const weaponSlotHintEl = document.querySelector("#weapon-slot-hint");
const ammoEl = document.querySelector("#ammo");
const ammoWarningEl = document.querySelector("#ammo-warning");
const crosshair = document.querySelector("#crosshair");
const hitMarkerEl = document.querySelector("#hit-marker");
let hitMarkerTimer = 0;
const enemyCountEl = document.querySelector("#enemy-count");
const healthValueEl = document.querySelector("#health-value");
const healthFillEl = document.querySelector("#health-fill");
const healthHudEl = document.querySelector(".health");
const regenStatusEl = document.querySelector("#regen-status");
const nanoShieldEl = document.querySelector(".nano-shield");
const nanoShieldValueEl = document.querySelector("#nano-shield-value");
const nanoShieldFillEl = document.querySelector("#nano-shield-fill");
const nanoShieldAlertEl = document.querySelector("#nano-shield-alert");
const damageFlashEl = document.querySelector("#damage-flash");
const nanoShieldImpactEl = document.querySelector("#nano-shield-impact");

// Fifty compact cells form a connected perimeter around the visor. Keeping
// the cells out of the central region guarantees an unobstructed sight picture.
if(nanoShieldImpactEl){
  const svgNamespace="http://www.w3.org/2000/svg";
  const addShieldPentagon=(centerX,centerY,rotation=0,scaleX=1,scaleY=1)=>{
    const points="0,-40 38,-12 24,34 -24,34 -38,-12";
    const pentagon=document.createElementNS(svgNamespace,"polygon");
    pentagon.setAttribute("points",points);
    pentagon.setAttribute("transform",`translate(${centerX} ${centerY}) rotate(${rotation}) scale(${scaleX} ${scaleY})`);
    nanoShieldImpactEl.appendChild(pentagon);
  };
  // 14 upper + 14 lower + 11 left + 11 right = exactly 50 shield cells.
  for(let cell=0;cell<14;cell+=1){
    const x=32+cell*72;
    const normalized=(x-500)/500;
    const curve=1-normalized*normalized;
    const tangent=normalized*8;
    const horizontalStretch=.94+curve*.24;
    addShieldPentagon(x,18+curve*38,tangent,horizontalStretch,.7);
    addShieldPentagon(x,582-curve*43,180-tangent,horizontalStretch,.74);
  }
  for(let cell=0;cell<11;cell+=1){
    const y=52+cell*49.6;
    const normalized=(y-300)/300;
    const curve=1-normalized*normalized;
    const tangent=normalized*7;
    const verticalStretch=.92+curve*.2;
    addShieldPentagon(18+curve*34,y,-90-tangent,.72,verticalStretch);
    addShieldPentagon(982-curve*34,y,90+tangent,.72,verticalStretch);
  }
}
const godModeIndicatorEl = document.querySelector("#god-mode-indicator");
const godModeButtonEl = document.querySelector("#god-mode-button");
const godModeStateEl = document.querySelector("#god-mode-state");
const noClipButtonEl = document.querySelector("#no-clip-button");
const noClipStateEl = document.querySelector("#no-clip-state");
const noReloadButtonEl = document.querySelector("#no-reload-button");
const noReloadStateEl = document.querySelector("#no-reload-state");
const godSpeedButtonEl = document.querySelector("#god-speed-button");
const godSpeedStateEl = document.querySelector("#god-speed-state");
const oneHitButtonEl = document.querySelector("#one-hit-button");
const oneHitStateEl = document.querySelector("#one-hit-state");
const tamedGodButtonEl = document.querySelector("#tamed-god-button");
const grantCashButtonEl = document.querySelector("#grant-cash-button");
const tamedGodStateEl = document.querySelector("#tamed-god-state");
const waveSelectEl = document.querySelector("#wave-select");
const changeWaveButtonEl = document.querySelector("#change-wave-button");
const squadPanelEl = document.querySelector("#squad-panel");
const squadListEl = document.querySelector("#match-points-list");
const squadCountEl = document.querySelector("#scoreboard-count");
const squadAttackEl = null;
const squadProtectEl = null;
const squadModeCopyEl = null;
const volumeButtonEl = document.querySelector("#volume-button");
const volumeStateEl = document.querySelector("#volume-state");
const volumePercentageEl = document.querySelector("#volume-percentage");
const volumeRangeEl = document.querySelector("#volume-range");
const voiceButtonEl = document.querySelector("#voice-button");
const voiceStateEl = document.querySelector("#voice-state");
const graphicsSelectEl = document.querySelector("#graphics-select");
const graphicsEffectiveEl = document.querySelector("#graphics-effective");
const graphicsDetailsEl = document.querySelector("#graphics-details");
const performanceFpsEl = document.querySelector("#performance-fps");
const performancePingEl = document.querySelector("#performance-ping");
const performanceNetworkEl = document.querySelector("#performance-network");
const settingsFpsEl = document.querySelector("#settings-fps");
const settingsPingEl = document.querySelector("#settings-ping");
const settingsNetworkEl = document.querySelector("#settings-network");
const menuSecondaryEl = document.querySelector("#menu-secondary");
const settingsButtonEl = document.querySelector("#settings-button");
const settingsCloseButtonEl = document.querySelector("#settings-close-button");
const refreshPingButtonEl = document.querySelector("#refresh-ping-button");
const resultLabelEl = document.querySelector("#result-label");
const resultTitleEl = document.querySelector("#result-title");
const resultCopyEl = document.querySelector("#result-copy");
const restartButtonEl = document.querySelector("#restart-button");
const playButtonEl = document.querySelector("#play-button");
const playButtonLabelEl = document.querySelector("#play-button-label");
const soloMapPickerEl = document.querySelector("#solo-map-picker");
const mobileControlsEl = document.querySelector("#mobile-controls");
const mobileLookZoneEl = document.querySelector("#mobile-look-zone");
const mobileJoystickEl = document.querySelector("#mobile-joystick");
const mobileJoystickThumbEl = document.querySelector("#mobile-joystick-thumb");
const mobileFireEl = document.querySelector("#mobile-fire");
const mobileReloadEl = document.querySelector("#mobile-reload");
const mobileInteractEl = document.querySelector("#mobile-interact");
const mobileJumpEl = document.querySelector("#mobile-jump");
const mobileAttackEl = document.querySelector("#mobile-attack");
const mobileProtectEl = document.querySelector("#mobile-protect");
const mobilePauseEl = document.querySelector("#mobile-pause");
const mobileWorldUiEl = document.querySelector("#mobile-world-ui");
const mobileCaptureMarkerEl = document.querySelector("#mobile-capture-marker");
const mobileTrashMarkerEl = document.querySelector("#mobile-trash-marker");
const mobileCaptureTitleEl = mobileCaptureMarkerEl.querySelector("strong");
const mobileCaptureStatusEl = mobileCaptureMarkerEl.querySelector("span");
const mobileTrashTitleEl = mobileTrashMarkerEl.querySelector("strong");
const mobileTrashStatusEl = mobileTrashMarkerEl.querySelector("span");
const isMobileDevice = navigator.maxTouchPoints > 0 && window.matchMedia("(pointer: coarse)").matches;
const mobileLandscapeQuery = window.matchMedia("(orientation: landscape)");
document.body.classList.toggle("mobile-device", isMobileDevice);

const GRAPHICS_STORAGE_KEY="neon-outpost-graphics-v1";
const GRAPHICS_ORDER=["very-low","low","medium","high","very-high"];
const GRAPHICS_PRESETS=Object.freeze({
  "very-low":{label:"VERY LOW",pixelRatio:.5,particles:.06,anisotropy:1,cameraFar:42,skyline:.1,modelDetail:1,animationNearStride:1,crowdThreshold:7,crowdAnimationStride:2,animationFarStride:4,animationFarDistance:9,visibilityInterval:.5,sightInterval:.55,navInterval:.55,abilityVisualStride:3,effectDensity:.1,povDetail:.3,povVisualStride:3,tracerStride:4,impactLimit:3,audioDistance:20,enemySoundBudget:1,hitFeedbackMs:120,repairDrones:4,repairSparkStride:5,toneMapping:false,transparentDetail:true},
  low:{label:"LOW",pixelRatio:.65,particles:.2,anisotropy:2,cameraFar:54,skyline:.32,modelDetail:1,animationNearStride:1,crowdThreshold:9,crowdAnimationStride:2,animationFarStride:3,animationFarDistance:12,visibilityInterval:.38,sightInterval:.42,navInterval:.42,abilityVisualStride:2,effectDensity:.25,povDetail:.5,povVisualStride:2,tracerStride:2,impactLimit:6,audioDistance:28,enemySoundBudget:2,hitFeedbackMs:90,repairDrones:4,repairSparkStride:3,toneMapping:false,transparentDetail:true},
  medium:{label:"MEDIUM",pixelRatio:.85,particles:.5,anisotropy:4,cameraFar:68,skyline:.65,modelDetail:1,animationNearStride:1,crowdThreshold:99,crowdAnimationStride:1,animationFarStride:2,animationFarDistance:17,visibilityInterval:.2,sightInterval:.32,navInterval:.32,abilityVisualStride:1,effectDensity:.55,povDetail:.75,povVisualStride:1,tracerStride:1,impactLimit:10,audioDistance:36,enemySoundBudget:3,hitFeedbackMs:65,repairDrones:4,repairSparkStride:2,toneMapping:true,transparentDetail:true},
  high:{label:"HIGH",pixelRatio:1,particles:.82,anisotropy:8,cameraFar:80,skyline:1,modelDetail:1,animationNearStride:1,crowdThreshold:99,crowdAnimationStride:1,animationFarStride:1,animationFarDistance:21,visibilityInterval:.12,sightInterval:.22,navInterval:.24,abilityVisualStride:1,effectDensity:.85,povDetail:.9,povVisualStride:1,tracerStride:1,impactLimit:16,audioDistance:44,enemySoundBudget:4,hitFeedbackMs:45,repairDrones:4,repairSparkStride:1,toneMapping:true,transparentDetail:true},
  "very-high":{label:"VERY HIGH",pixelRatio:1.3,particles:1,anisotropy:16,cameraFar:95,skyline:1,modelDetail:1,animationNearStride:1,crowdThreshold:99,crowdAnimationStride:1,animationFarStride:1,animationFarDistance:26,visibilityInterval:.075,sightInterval:.16,navInterval:.18,abilityVisualStride:1,effectDensity:1,povDetail:1,povVisualStride:1,tracerStride:1,impactLimit:24,audioDistance:50,enemySoundBudget:6,hitFeedbackMs:35,repairDrones:4,repairSparkStride:1,toneMapping:true,transparentDetail:true},
});

function readGraphicsPreference(){
  try{
    const value=localStorage.getItem(GRAPHICS_STORAGE_KEY);
    return value==="auto"||GRAPHICS_PRESETS[value]?value:"auto";
  }catch{return "auto";}
}

function detectGraphicsPreset(){
  const memory=Number(navigator.deviceMemory)||0;
  const cores=Number(navigator.hardwareConcurrency)||0;
  const displayPixels=window.innerWidth*window.innerHeight*Math.min(window.devicePixelRatio||1,2)**2;
  let score=isMobileDevice?0:2;
  if(memory){if(memory<=2)score-=2;else if(memory<=4)score-=1;else if(memory>=8)score+=1;}
  if(cores){if(cores<=2)score-=2;else if(cores<=4)score-=1;else if(cores>=8)score+=1;}
  if(displayPixels>5000000)score-=1;
  if(score<=-2)return "very-low";
  if(score<=0)return "low";
  if(score<=2)return "medium";
  if(score<=4)return "high";
  return "very-high";
}

let graphicsMode=readGraphicsPreference();
let activeGraphicsPreset=graphicsMode==="auto"?detectGraphicsPreset():graphicsMode;
let autoResolutionMultiplier=1;
let worldParticles=null;

let renderer;
{
  const wantAntialias = !isMobileDevice && !['very-low', 'low'].includes(activeGraphicsPreset) && (window.devicePixelRatio || 1) <= 1.5 && (navigator.hardwareConcurrency || 8) > 4;
  const attempts = [
    { antialias: wantAntialias, powerPreference: "high-performance" },
    { antialias: false, powerPreference: "default" },
    { antialias: false, failIfMajorPerformanceCaveat: false },
  ];
  let lastErr = null;
  for (const opts of attempts) {
    try {
      renderer = new THREE.WebGLRenderer(opts);
      break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!renderer) {
    console.error(lastErr);
    errorScreen.classList.remove("hidden");
    throw lastErr;
  }
  renderer.domElement.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
  }, false);
}

let renderScale = Math.min(window.devicePixelRatio,GRAPHICS_PRESETS[activeGraphicsPreset].pixelRatio);
renderer.setPixelRatio(renderScale);
setEnemyModelAnisotropy(Math.min(GRAPHICS_PRESETS[activeGraphicsPreset].anisotropy,renderer.capabilities.getMaxAnisotropy()));
renderer.setSize(window.innerWidth, window.innerHeight);
// Dynamic shadows multiplied every detailed enemy into another render pass.
// Baked-looking directional lighting and emissive accents keep the scene readable
// without that large GPU cost.
renderer.shadowMap.enabled = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.32;
gameRoot.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const orbitalEnvGroup = new THREE.Group();
scene.add(orbitalEnvGroup);
const beachEnvGroup = new THREE.Group();
beachEnvGroup.visible = false;
scene.add(beachEnvGroup);
let activeMapId = "orbital";
let soloMapSelected = false;
let matchStarted = false;
let coop = null;
const sharedObstacles = [];
const orbitalObstacles = [];
const beachObstacles = [];
const beachPalmCrowns = [];
const beachWaveBands = [];
const beachSeagulls = [];
const beachFireEmbers = [];
const beachBoats = [];
const beachEmberSparks = [];
let beachLighthouseBeacon = null;
const BEACH_DAY_SECONDS = 600;   // 10 minutes of Day
const BEACH_NIGHT_SECONDS = 600; // 10 minutes of Night
const BEACH_CYCLE_SECONDS = BEACH_DAY_SECONDS + BEACH_NIGHT_SECONDS;
let beachDayTime = 165; // Start in crisp sunlit late-morning tropical Day
let beachCycleRefs = null;
scene.background = new THREE.Color(0x030712);
scene.fog = new THREE.FogExp2(0x060d1c, 0.0105);
const skyDome=new THREE.Mesh(new THREE.SphereGeometry(118,28,16),new THREE.ShaderMaterial({
  side:THREE.BackSide,depthWrite:false,fog:false,
  uniforms:{
    topColor:{value:new THREE.Color(0x02040a)},
    midColor:{value:new THREE.Color(0x061224)},
    horizonColor:{value:new THREE.Color(0x0b2138)},
    glowColor:{value:new THREE.Color(0x3ad6ff)},
    accentColor:{value:new THREE.Color(0x3b2c6e)},
  },
  vertexShader:"varying vec3 vPos; void main(){vPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
  fragmentShader:"uniform vec3 topColor;uniform vec3 midColor;uniform vec3 horizonColor;uniform vec3 glowColor;uniform vec3 accentColor;varying vec3 vPos;void main(){vec3 d=normalize(vPos);float h=clamp(d.y,0.0,1.0);vec3 c=mix(horizonColor,midColor,smoothstep(0.0,0.28,h));c=mix(c,topColor,smoothstep(0.24,0.82,h));float band=exp(-pow((d.y-0.02)*11.0,2.0));float neb=exp(-pow((d.y-0.36)*3.6,2.0))*max(0.0,sin(d.x*2.8-d.z*2.4)*0.5+0.5);c+=glowColor*band*0.18;c+=accentColor*neb*0.2;gl_FragColor=vec4(c,1.0);}",
}));
scene.add(skyDome);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 165);
camera.position.set(0, PLAYER.eyeHeight, 18);
scene.add(camera);
const controls = new PointerLockControls(camera, document.body);
controls.pointerSpeed = 0.75;
controls.minPolarAngle = Math.PI * 0.08;
controls.maxPolarAngle = Math.PI * 0.92;
camera.rotation.order = "YXZ";

const clock = new THREE.Clock();
let qualityTime = 0;
let qualityFrames = 0;
let qualityRecoverySamples=0;
let qualityLowSamples=0;
let renderFrame=0;
const keys = new Set();
const obstacles = [];
const shootableSurfaces = [];
const enemies = [];
const enemyHitMeshes = [];
const enemyProjectiles = [];
const abilityEffects = [];
const abilityHitMeshes = [];
const activeImpacts = [];
const tamedEnemies = [];
const nanoDrops = [];
const tamingMachines = [];
const machineHitMeshes = [];
let trashStation = null;
let slotMachine = null;
const SLOT_ROLL_COST = 1500;
const PRIMARY_WEAPON = {
  id: "pulse-rifle",
  name: "Pulse Rifle",
  rarity: "base",
  rarityLabel: "PRIMARY",
  color: 0x3df5e0,
  hex: "#3df5e0",
  damage: 25,
  mag: MAGAZINE_CAPACITY,
  fireRate: 125,
  pellets: 1,
  spread: 0,
};
const RARITY_WEIGHTS = [
  { rarity: "legendary", label: "LEGENDARY", chance: 0.05, hex: "#ffd76a", color: 0xffd76a },
  { rarity: "epic", label: "EPIC", chance: 0.15, hex: "#c47dff", color: 0xc47dff },
  { rarity: "rare", label: "RARE", chance: 0.25, hex: "#55b8ff", color: 0x55b8ff },
  { rarity: "common", label: "COMMON", chance: 0.55, hex: "#d2e0e2", color: 0xd2e0e2 },
];
// Exactly 10 slot-machine weapons with distinct, non-rarity finishes & tracer colors.
const SLOT_WEAPONS = [
  { id: "solaris-railgun", name: "Solaris Railgun", rarity: "legendary", rarityLabel: "LEGENDARY", color: 0xffb84d, hex: "#ffb84d", damage: 145, mag: 8, fireRate: 360, pellets: 1, spread: 0 },
  { id: "void-scatter", name: "Void Scatter", rarity: "epic", rarityLabel: "EPIC", color: 0xff4da6, hex: "#ff4da6", damage: 22, mag: 10, fireRate: 390, pellets: 5, spread: 0.045 },
  { id: "hyperion-smg", name: "Hyperion SMG", rarity: "epic", rarityLabel: "EPIC", color: 0x4dff9e, hex: "#4dff9e", damage: 24, mag: 60, fireRate: 68, pellets: 1, spread: 0.012 },
  { id: "cryo-carbine", name: "Cryo Carbine", rarity: "rare", rarityLabel: "RARE", color: 0x66dcff, hex: "#66dcff", damage: 38, mag: 28, fireRate: 120, pellets: 1, spread: 0.004 },
  { id: "volt-burst", name: "Volt Burst", rarity: "rare", rarityLabel: "RARE", color: 0xff7b29, hex: "#ff7b29", damage: 32, mag: 30, fireRate: 100, pellets: 2, spread: 0.014 },
  { id: "striker-dmr", name: "Striker DMR", rarity: "rare", rarityLabel: "RARE", color: 0xff4757, hex: "#ff4757", damage: 68, mag: 14, fireRate: 240, pellets: 1, spread: 0.001 },
  { id: "scout-pistol", name: "Scout Pistol", rarity: "common", rarityLabel: "COMMON", color: 0x7bffb8, hex: "#7bffb8", damage: 22, mag: 18, fireRate: 155, pellets: 1, spread: 0.006 },
  { id: "vector-repeater", name: "Vector Repeater", rarity: "common", rarityLabel: "COMMON", color: 0x4d88ff, hex: "#4d88ff", damage: 26, mag: 34, fireRate: 118, pellets: 1, spread: 0.008 },
  { id: "scrap-shotgun", name: "Scrap Shotgun", rarity: "common", rarityLabel: "COMMON", color: 0xff9436, hex: "#ff9436", damage: 14, mag: 8, fireRate: 440, pellets: 4, spread: 0.055 },
  { id: "trench-rifle", name: "Trench Rifle", rarity: "common", rarityLabel: "COMMON", color: 0xffcc4d, hex: "#ffcc4d", damage: 34, mag: 24, fireRate: 165, pellets: 1, spread: 0.005 },
];
let activeWeaponSlot = 0;
let secondaryWeapon = null;
let primaryAmmo = MAGAZINE_CAPACITY;
let secondaryAmmo = 0;

function activeWeapon() {
  return activeWeaponSlot === 1 && secondaryWeapon ? secondaryWeapon : PRIMARY_WEAPON;
}

function activeMagCapacity() {
  return activeWeapon().mag;
}

function syncWeaponHud() {
  const weapon = activeWeapon();
  if (weaponNameEl) weaponNameEl.textContent = weapon.name.toUpperCase();
  if (weaponRarityEl) {
    weaponRarityEl.textContent = weapon.rarityLabel;
    weaponRarityEl.className = `weapon-rarity weapon-rarity-${weapon.rarity}`;
  }
  if (ammoEl) ammoEl.textContent = String(ammo);
  if (ammoMaxEl) ammoMaxEl.textContent = `/ ${weapon.mag}`;
  if (weaponSlotHintEl) {
    if (secondaryWeapon) {
      const otherName = activeWeaponSlot === 0 ? secondaryWeapon.name : PRIMARY_WEAPON.name;
      weaponSlotHintEl.textContent = `SLOT ${activeWeaponSlot + 1} · [1] ${otherName.toUpperCase()}`;
    } else {
      weaponSlotHintEl.textContent = "SLOT 1 · ROLL AT AUX PLATFORM";
    }
  }
  if (typeof syncWeaponModels === "function") syncWeaponModels();
  gunDisplayState = "";
}

function switchWeapon() {
  if (!gameplayActive() || missionComplete || gameOver) return;
  if (!secondaryWeapon) {
    statusEl.textContent = "No secondary weapon yet — roll the Slot Machine on the Auxiliary Platform ($1,500)";
    return;
  }
  if (activeWeaponSlot === 0) {
    primaryAmmo = ammo;
    activeWeaponSlot = 1;
    ammo = secondaryAmmo;
  } else {
    secondaryAmmo = ammo;
    activeWeaponSlot = 0;
    ammo = primaryAmmo;
  }
  reloading = false;
  reloadHand.visible = false;
  gunMagazine.visible = true;
  chargingHandle.position.set(.13, .12, .04);
  const weapon = activeWeapon();
  initAudio();
  tone(activeWeaponSlot === 1 ? 520 : 380, .06, .045, "triangle");
  syncWeaponHud();
  statusEl.textContent = `Equipped ${weapon.name} (${weapon.rarityLabel})`;
}

function rollSlotWeapon() {
  const roll = Math.random();
  let cumulative = 0;
  let chosenRarity = "common";
  for (const tier of RARITY_WEIGHTS) {
    cumulative += tier.chance;
    if (roll <= cumulative) {
      chosenRarity = tier.rarity;
      break;
    }
  }
  const candidates = SLOT_WEAPONS.filter((weapon) => weapon.rarity === chosenRarity);
  return candidates[Math.floor(Math.random() * candidates.length)] || SLOT_WEAPONS[SLOT_WEAPONS.length - 1];
}
let carriedEnemy = null;
let carryTutorialSeen = false;
let carryTutorialActive = false;
let carryTutorialRefreshAt = 0;
const carryTutorialLines = [];
const velocity = new THREE.Vector3();
const moveDirection = new THREE.Vector3();
const forward = new THREE.Vector3();
const right = new THREE.Vector3();
let canJump = true;
let missionComplete = false;
let gameOver = false;
let playerHealth = PLAYER.maxHealth;
let deathAnimationActive = false;
let deathAnimationStartedAt = 0;
let deathStartY = PLAYER.eyeHeight;
const deathStartRotation = new THREE.Euler();
const NANO_SHIELD_MAX = 500;
const NANO_CELL_REPAIR = NANO_SHIELD_MAX * .15;
let nanoShield = NANO_SHIELD_MAX;
let nanoWarningState = "stable";
let lastPlayerDamageAt = Number.NEGATIVE_INFINITY;
const pendingPlayerDamageFeedback={shield:0,health:0,source:"enemy"};
let playerHealthHudDirty=false;
let nextPlayerHitFeedbackAt=0;
let ammo = MAGAZINE_CAPACITY;
let reloading = false;
let reloadStartedAt = 0;
let reloadSoundStage = 0;
let lastShot = 0;
let firingHeld = false;
let aimingHeld = false;
let adsAmount = 0;
let mobilePlaying = false;
const mobileMove = { x: 0, z: 0 };
let joystickPointerId = null;
let lookPointerId = null;
let lastLookX = 0;
let lastLookY = 0;
let recoil = 0;
let tracerSequence = 0;
let hostileCrowdCount=0;
let enemySoundWindowAt=0;
let enemySoundEvents=0;
let slowedUntil = 0;
let sprintDisabledUntil = 0;
let playerRadiationRushUntil = 0;
let squadMode = "attack";
let squadUiAt = 0;
let godMode = false;
let noClipMode = false;
let noReloadMode = false;
let godSpeedMode = false;
let oneHitMode = false;
let tamedGodMode = false;
let currentWave = 0;
let runPoints = 0;
let runCredits = 0;
let runKills = 0;
let scoreSaveDirty=false;
let lastSubmittedScoreSnapshot="";
let scoreSubmissionRequest=null;
let runScoreGeneration=0;
let waveActive = false;
let spawnQueue = [];
let spawnCooldown = 0;
let nextWaveTimer;
let waveStartedAt = 0;
let nextWaveAt = 0;
const spawnPoints = [
  [-18,-21],[0,-21],[18,-21],
  [-21,-10],[-21,0],[-21,10],[21,-10],[21,0],[21,10],
  [-18,21],[-9,21],[0,21],[9,21],[18,21],
];
const spawnGates=[];

const hemisphereLight=new THREE.HemisphereLight(0xc2ecff,0x1c2838,1.72);
scene.add(hemisphereLight);

const moonLight = new THREE.DirectionalLight(0xd5faff, 2.4);
moonLight.position.set(-14, 24, 8);
scene.add(moonLight);
const moonDisc=new THREE.Mesh(new THREE.CircleGeometry(3.2,32),new THREE.MeshBasicMaterial({color:0xc7f5ff,transparent:true,opacity:.72,depthWrite:false}));
moonDisc.position.set(-24,25,-52);moonDisc.lookAt(camera.position);orbitalEnvGroup.add(moonDisc);
const moonHalo=new THREE.Mesh(new THREE.RingGeometry(3.8,6.2,40),new THREE.MeshBasicMaterial({color:0x65d9f0,transparent:true,opacity:.09,side:THREE.DoubleSide,depthWrite:false}));
moonHalo.position.copy(moonDisc.position);moonHalo.quaternion.copy(moonDisc.quaternion);orbitalEnvGroup.add(moonHalo);

const staticMaterialCache=new Map();
const boxGeometryCache=new Map();

function material(color, roughness = 0.75, metalness = 0.12) {
  const key=`${color}:${roughness}:${metalness}`;
  if(!staticMaterialCache.has(key))staticMaterialCache.set(key,new THREE.MeshStandardMaterial({color,roughness,metalness}));
  return staticMaterialCache.get(key);
}

function boxGeometry(width,height,depth){
  const key=`${width}:${height}:${depth}`;
  if(!boxGeometryCache.has(key))boxGeometryCache.set(key,new THREE.BoxGeometry(width,height,depth));
  return boxGeometryCache.get(key);
}

function addBox(x, y, z, width, height, depth, color = 0x26343a, collidable = true, targetGroup = scene, targetObstacles = obstacles) {
  const mesh = new THREE.Mesh(boxGeometry(width,height,depth), material(color));
  mesh.position.set(x, y, z);
  targetGroup.add(mesh);
  shootableSurfaces.push(mesh);
  if (collidable) {
    targetObstacles.push({
      minX: x - width / 2,
      maxX: x + width / 2,
      minZ: z - depth / 2,
      maxZ: z + depth / 2,
      height: y + height / 2,
    });
  }
  return mesh;
}

function addStrip(x, z, width, depth, color = 0x43f4d0, targetGroup = scene) {
  const key=`strip:${color}`;
  if(!staticMaterialCache.has(key))staticMaterialCache.set(key,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9}));
  const strip = new THREE.Mesh(boxGeometry(width,.025,depth),staticMaterialCache.get(key));
  strip.position.set(x, 0.026, z);
  targetGroup.add(strip);
}

function createWorldPanel(text,color=0x43f4d0){
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=96;
  const context=canvas.getContext("2d");context.fillStyle="rgba(3,10,15,.92)";context.fillRect(3,3,506,90);
  context.strokeStyle=`#${color.toString(16).padStart(6,"0")}`;context.lineWidth=5;context.strokeRect(5.5,5.5,501,85);
  context.fillStyle="#e9ffff";context.font="800 27px monospace";context.textAlign="center";context.fillText(text,256,58);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthWrite:false}));
}

function createInteractionHighlight(group,color){
  const highlightMaterial=new THREE.MeshBasicMaterial({
    color,transparent:true,opacity:.38,depthTest:false,depthWrite:false,
    side:THREE.BackSide,blending:THREE.AdditiveBlending,
  });
  const sourceMeshes=[];
  group.traverse((part)=>{if(part.isMesh&&!part.userData.interactionHighlight)sourceMeshes.push(part);});
  const shells=sourceMeshes.map((part)=>{
    const shell=new THREE.Mesh(part.geometry,highlightMaterial);
    shell.scale.setScalar(1.075);shell.visible=false;shell.renderOrder=48;shell.frustumCulled=true;
    shell.userData.interactionHighlight=true;shell.raycast=()=>{};part.add(shell);
    return shell;
  });
  return {material:highlightMaterial,shells};
}

function createArenaFloorTexture() {
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;
  const context=canvas.getContext("2d");
  context.fillStyle="#152329";context.fillRect(0,0,512,512);
  for(let y=0;y<512;y+=64){
    for(let x=0;x<512;x+=64){
      const alternate=((x+y)/64)%2;
      context.fillStyle=alternate?"#182a30":"#132229";context.fillRect(x+2,y+2,60,60);
      context.strokeStyle="rgba(115,175,180,.18)";context.lineWidth=2;context.strokeRect(x+3,y+3,58,58);
      context.fillStyle="rgba(3,10,14,.6)";
      for(const [bx,by] of [[9,9],[53,9],[9,53],[53,53]]){context.beginPath();context.arc(x+bx,y+by,2.2,0,Math.PI*2);context.fill();}
    }
  }
  context.strokeStyle="rgba(67,244,208,.22)";context.lineWidth=5;
  context.beginPath();context.moveTo(256,0);context.lineTo(256,512);context.moveTo(0,256);context.lineTo(512,256);context.stroke();
  context.strokeStyle="rgba(255,139,61,.3)";context.lineWidth=3;context.setLineDash([18,12]);
  context.strokeRect(96,96,320,320);context.setLineDash([]);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  return texture;
}

// Ground and navigation markings.
const groundMaterial=material(0xffffff,.84,.12);groundMaterial.map=createArenaFloorTexture();
const ground = new THREE.Mesh(new THREE.PlaneGeometry(50, 50),groundMaterial);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
shootableSurfaces.push(ground);

const grid = new THREE.GridHelper(50, 50, 0x32605c, 0x23383a);
grid.position.y = 0.012;
grid.material.opacity = 0.32;
grid.material.transparent = true;
orbitalEnvGroup.add(grid);

addStrip(0, 19.5, 7, 0.08, 0x43f4d0, orbitalEnvGroup);
addStrip(0, -19.5, 7, 0.08, 0x43f4d0, orbitalEnvGroup);
addStrip(-19.5, 0, 0.08, 7, 0x43f4d0, orbitalEnvGroup);
addStrip(19.5, 0, 0.08, 7, 0x43f4d0, orbitalEnvGroup);

// Four readable movement lanes and a central command seal.
for(const offset of [-12,-6,6,12]){
  addStrip(offset,0,.045,43,0x275f69, orbitalEnvGroup);
  addStrip(0,offset,43,.045,0x275f69, orbitalEnvGroup);
}
const commandSeal=new THREE.Group();commandSeal.position.y=.035;orbitalEnvGroup.add(commandSeal);
for(const radius of [2.2,3.3,4.5]){
  const ring=new THREE.Mesh(new THREE.TorusGeometry(radius,.035,5,48),new THREE.MeshBasicMaterial({color:radius===3.3?0xff8b3d:0x43f4d0,transparent:true,opacity:.55}));
  ring.rotation.x=Math.PI/2;commandSeal.add(ring);
}
for(let arm=0;arm<8;arm+=1){const angle=arm*Math.PI/4;addStrip(Math.sin(angle)*3.7,Math.cos(angle)*3.7,.08,1.25,arm%2?0x43f4d0:0xff8b3d, orbitalEnvGroup);}

// Perimeter walls (shared colliders, visual panels inside orbitalEnvGroup).
addBox(-17.5, 2.5, -25, 15, 5, 1, 0x1e3035, true, orbitalEnvGroup, sharedObstacles);
addBox(0, 2.5, -25, 13, 5, 1, 0x1e3035, true, orbitalEnvGroup, sharedObstacles);
addBox(17.5, 2.5, -25, 15, 5, 1, 0x1e3035, true, orbitalEnvGroup, sharedObstacles);
addBox(0, 2.5, 25, 50, 5, 1, 0x1e3035, true, orbitalEnvGroup, sharedObstacles);
addBox(-25, 2.5, 0, 1, 5, 50, 0x1e3035, true, orbitalEnvGroup, sharedObstacles);
addBox(25, 2.5, 0, 1, 5, 50, 0x1e3035, true, orbitalEnvGroup, sharedObstacles);

// Industrial cover and structures (Orbital Station only).
addBox(-10, 1.4, 10, 5.5, 2.8, 3.2, 0x35464b, true, orbitalEnvGroup, orbitalObstacles);
addBox(10, 1.2, 11, 3.2, 2.4, 5.5, 0x39494d, true, orbitalEnvGroup, orbitalObstacles);
addBox(-12, 2.25, -8, 3, 4.5, 7, 0x293b41, true, orbitalEnvGroup, orbitalObstacles);
addBox(11, 1.75, -10, 7, 3.5, 3, 0x304248, true, orbitalEnvGroup, orbitalObstacles);
addBox(0, 1.1, -2, 3.4, 2.2, 7, 0x3a484b, true, orbitalEnvGroup, orbitalObstacles);
addBox(-4.8, .75, 3.8, 2.6, 1.5, 2.6, 0x48554f, true, orbitalEnvGroup, orbitalObstacles);
addBox(5.4, .9, 4.5, 3.2, 1.8, 2.5, 0x415058, true, orbitalEnvGroup, orbitalObstacles);
addBox(18, 1.5, 1, 2.4, 3, 7, 0x283a40, true, orbitalEnvGroup, orbitalObstacles);

// Layered armor, service rails and readable district landmarks around the original cover.
const coverDetails=[
  [-10,2.95,10,4.8,.12,2.55,0x43f4d0],[10,2.5,11,2.5,.12,4.7,0xff8b3d],
  [-12,4.62,-8,2.4,.12,6.1,0x43f4d0],[11,3.62,-10,6.1,.12,2.35,0xff8b3d],
  [0,2.3,-2,2.7,.12,6.15,0x43f4d0],[18,3.08,1,1.75,.12,6.15,0xff8b3d],
];
for(const detail of coverDetails)addBox(...detail,false,orbitalEnvGroup,orbitalObstacles);
for(const [x,z,color] of [[-16,15,0x43f4d0],[15,15,0x4e8fff],[-16,-15,0xff8b3d],[15,-15,0xff3f68]]){
  const base=new THREE.Mesh(new THREE.CylinderGeometry(1.3,1.55,.18,8),material(0x1d3038,.5,.55));base.position.set(x,.1,z);base.receiveShadow=true;orbitalEnvGroup.add(base);
  const beacon=new THREE.Mesh(new THREE.OctahedronGeometry(.38,0),new THREE.MeshBasicMaterial({color}));beacon.position.set(x,1.35,z);orbitalEnvGroup.add(beacon);
  addBox(x,.7,z,.22,1.2,.22,0x233a43,false,orbitalEnvGroup,orbitalObstacles);
  for(let spoke=0;spoke<4;spoke+=1){const angle=spoke*Math.PI/2;addStrip(x+Math.sin(angle)*1.2,z+Math.cos(angle)*1.2,.07,1.1,color,orbitalEnvGroup);}
}

// A playable auxiliary map linked to the main outpost by two ground-level bridges.
const auxiliaryFloor=new THREE.Mesh(new THREE.PlaneGeometry(32,20.5),groundMaterial);
auxiliaryFloor.rotation.x=-Math.PI/2;auxiliaryFloor.position.set(0,.002,-39.25);
auxiliaryFloor.receiveShadow=true;scene.add(auxiliaryFloor);shootableSurfaces.push(auxiliaryFloor);
const auxiliaryGrid=new THREE.GridHelper(32,32,0x4e8fff,0x203d49);
auxiliaryGrid.position.set(0,.014,-39.25);auxiliaryGrid.scale.z=.64;
auxiliaryGrid.material.opacity=.3;auxiliaryGrid.material.transparent=true;orbitalEnvGroup.add(auxiliaryGrid);

for(const [bridgeX,bridgeColor] of [[-8.25,0x43f4d0],[8.25,0x4e8fff]]){
  const deck=addBox(bridgeX,-.08,-26.1,3.7,.18,8.4,0x263b43,false,orbitalEnvGroup,sharedObstacles);
  deck.material.roughness=.48;deck.material.metalness=.58;
  // Reinforced undercarriage and segmented deck panels (Orbital Station only).
  addBox(bridgeX-.92,-.28,-26.1,.18,.28,8.2,0x15272f,false,orbitalEnvGroup,sharedObstacles);
  addBox(bridgeX+.92,-.28,-26.1,.18,.28,8.2,0x15272f,false,orbitalEnvGroup,sharedObstacles);
  for(let z=-29.35;z<=-22.85;z+=1.3){
    addBox(bridgeX,-.16,z,3.55,.12,.16,0x3b525b,false,orbitalEnvGroup,sharedObstacles);
    addBox(bridgeX,.025,z,2.72,.025,.045,bridgeColor,false,orbitalEnvGroup,sharedObstacles);
  }
  addBox(bridgeX-.5,.03,-26.1,.055,.035,7.8,bridgeColor,false,orbitalEnvGroup,sharedObstacles);
  addBox(bridgeX+.5,.03,-26.1,.055,.035,7.8,bridgeColor,false,orbitalEnvGroup,sharedObstacles);
  for(const railX of [bridgeX-1.78,bridgeX+1.78]){
    addBox(railX,.45,-26.1,.14,.9,8.4,0x263d47,false,orbitalEnvGroup,sharedObstacles);
    addBox(railX,.94,-26.1,.2,.14,8.4,bridgeColor,false,orbitalEnvGroup,sharedObstacles);
    addBox(railX,.5,-26.1,.08,.08,8.15,0x65909a,false,orbitalEnvGroup,sharedObstacles);
    for(let z=-29.5;z<=-22.7;z+=1.7)addBox(railX,.7,z,.2,1.35,.2,0x314d58,false,orbitalEnvGroup,sharedObstacles);
  }
  // Low-profile entrance pylons make the route readable without blocking the walkway.
  for(const endZ of [-22.45,-29.72]){
    for(const side of [-1,1]){
      const postX=bridgeX+side*1.72;
      addBox(postX,1.15,endZ,.28,2.3,.28,0x203944,false,orbitalEnvGroup,sharedObstacles);
      const lampBulb=new THREE.Mesh(new THREE.OctahedronGeometry(.16,0),new THREE.MeshBasicMaterial({color:bridgeColor}));
      lampBulb.position.set(postX,2.25,endZ);orbitalEnvGroup.add(lampBulb);
    }
  }
}

// Auxiliary platform perimeter, leaving two bridge-aligned entrances in its south wall (shared colliders).
addBox(-16.5,2.5,-39.25,1,5,21.5,0x182e38,true,orbitalEnvGroup,sharedObstacles);
addBox(16.5,2.5,-39.25,1,5,21.5,0x182e38,true,orbitalEnvGroup,sharedObstacles);
addBox(0,2.5,-50,33,5,1,0x182e38,true,orbitalEnvGroup,sharedObstacles);
addBox(-13.25,2.5,-29.55,6.5,5,1,0x182e38,true,orbitalEnvGroup,sharedObstacles);
addBox(0,2.5,-29.55,12.8,5,1,0x182e38,true,orbitalEnvGroup,sharedObstacles);
addBox(13.25,2.5,-29.55,6.5,5,1,0x182e38,true,orbitalEnvGroup,sharedObstacles);

// Open machine bay, power relays and readable lanes on the second map.
for(const x of [-12,0,12])addStrip(x,-39.25,.055,17.5,0x275f69,orbitalEnvGroup);
for(const z of [-34,-40,-46])addStrip(0,z,27,.055,z===-40?0xff8b3d:0x315f75,orbitalEnvGroup);
for(const [x,z,color] of [[-13.5,-47,0x43f4d0],[13.5,-47,0x4e8fff],[-13.5,-32,0xff8b3d],[13.5,-32,0x43f4d0]]){
  addBox(x,1.5,z,.5,3,.5,0x28424c,true,orbitalEnvGroup,orbitalObstacles);
  const bulb=new THREE.Mesh(new THREE.OctahedronGeometry(.22),new THREE.MeshBasicMaterial({color}));bulb.position.set(x,3,z);orbitalEnvGroup.add(bulb);
}

// Five physical squad slots: captured units are processed behind glass, one per machine.
function createRepairDroneModel(bodyMaterial,metalMaterial,darkMaterial,glowMaterial){
  const group=new THREE.Group();
  group.scale.setScalar(.7);

  // Compact armored fuselage with a layered medical-tool silhouette.
  const body=new THREE.Mesh(unitBoxGeometry,bodyMaterial);body.scale.set(.42,.18,.34);group.add(body);
  const canopy=new THREE.Mesh(unitBoxGeometry,darkMaterial);canopy.scale.set(.25,.075,.22);canopy.position.set(0,.14,-.015);group.add(canopy);
  const armor=new THREE.Mesh(unitBoxGeometry,metalMaterial);armor.scale.set(.3,.035,.25);armor.position.set(0,.205,-.015);group.add(armor);
  const spine=new THREE.Mesh(unitBoxGeometry,darkMaterial);spine.scale.set(.1,.055,.4);spine.position.set(0,.06,-.02);group.add(spine);

  const crossbar=new THREE.Mesh(unitBoxGeometry,metalMaterial);crossbar.scale.set(.84,.045,.075);crossbar.position.y=.035;group.add(crossbar);
  const rotors=[];
  for(const side of [-1,1]){
    const nacelle=new THREE.Mesh(unitBoxGeometry,bodyMaterial);nacelle.scale.set(.17,.12,.25);nacelle.position.set(side*.4,.045,0);group.add(nacelle);
    const rotorAssembly=new THREE.Group();rotorAssembly.position.set(side*.4,.19,0);group.add(rotorAssembly);rotors.push(rotorAssembly);
    const rotor=new THREE.Mesh(unitTorusGeometry,glowMaterial);rotor.scale.setScalar(.115);rotor.rotation.x=Math.PI/2;rotorAssembly.add(rotor);
    const bladeA=new THREE.Mesh(unitBoxGeometry,metalMaterial);bladeA.scale.set(.19,.012,.026);rotorAssembly.add(bladeA);
    const bladeB=bladeA.clone();bladeB.rotation.y=Math.PI/2;rotorAssembly.add(bladeB);
    const rotorHub=new THREE.Mesh(unitSphereGeometry,glowMaterial);rotorHub.scale.setScalar(.036);rotorAssembly.add(rotorHub);
    const guard=new THREE.Mesh(unitTorusGeometry,darkMaterial);guard.scale.setScalar(.145);guard.position.set(side*.4,.185,0);guard.rotation.x=Math.PI/2;group.add(guard);
    const stabilizer=new THREE.Mesh(unitBoxGeometry,metalMaterial);stabilizer.scale.set(.055,.055,.21);stabilizer.position.set(side*.5,.015,-.13);stabilizer.rotation.y=side*.28;group.add(stabilizer);
  }

  // Forward sensor face and articulated-looking repair prongs.
  const visor=new THREE.Mesh(unitBoxGeometry,darkMaterial);visor.scale.set(.29,.085,.055);visor.position.set(0,.015,.325);group.add(visor);
  const eyes=[];
  for(const x of [-.085,0,.085]){
    const lens=new THREE.Mesh(unitSphereGeometry,glowMaterial);lens.scale.set(.035,.035,.018);lens.position.set(x,.02,.36);group.add(lens);eyes.push(lens);
  }
  const eye=eyes[1];
  for(const side of [-1,1]){
    const prong=new THREE.Mesh(unitBoxGeometry,metalMaterial);prong.scale.set(.055,.045,.25);prong.position.set(side*.13,-.09,.35);prong.rotation.x=-.18;prong.rotation.y=-side*.12;group.add(prong);
    const tip=new THREE.Mesh(unitConeGeometry,glowMaterial);tip.scale.set(.045,.1,.045);tip.position.set(side*.16,-.13,.49);tip.rotation.x=Math.PI/2;group.add(tip);
  }
  const emitter=new THREE.Mesh(unitCylinderGeometry,glowMaterial);emitter.scale.set(.075,.035,.075);emitter.position.set(0,-.18,.035);group.add(emitter);
  const emitterGuard=new THREE.Mesh(unitTorusGeometry,darkMaterial);emitterGuard.scale.setScalar(.105);emitterGuard.position.set(0,-.185,.035);emitterGuard.rotation.x=Math.PI/2;group.add(emitterGuard);

  group.userData.repairDroneParts={rotors,eye,eyes,emitter};
  applyRepairDroneGraphicsDetail(group);
  return group;
}

// Shared repair-station shell assets keep all five machines detailed without
// allocating a separate material and geometry set for every chamber.
const repairStationArmor=material(0x18313a,.3,.88);
const repairStationEdge=material(0x456773,.22,.92);
const repairStationDark=material(0x071116,.5,.76);
const repairStationCopper=material(0x9b6127,.3,.82);
const repairStationGlow=new THREE.MeshBasicMaterial({color:0x43f4d0,transparent:true,opacity:.82});
const repairStationDimGlow=new THREE.MeshBasicMaterial({color:0x1c9d91,transparent:true,opacity:.42});
const repairStationBaseGeometry=new RoundedBoxGeometry(3.82,.18,2.48,3,.06);
const repairStationFasciaGeometry=new RoundedBoxGeometry(3.36,.34,.22,2,.045);
const repairStationBeamGeometry=new RoundedBoxGeometry(3.44,.24,.28,2,.04);
const repairStationBraceGeometry=new RoundedBoxGeometry(.18,3.12,.18,2,.035);
const repairStationPodGeometry=new RoundedBoxGeometry(.34,1.36,.46,2,.055);
const repairStationPanelGeometry=new RoundedBoxGeometry(1.72,.72,.1,2,.035);
const repairStationCollarGeometry=new THREE.TorusGeometry(1.31,.075,8,28);
const repairStationCollarMaterial=material(0x294b55,.25,.9);

for(let slot=0;slot<5;slot+=1){
  const machine=new THREE.Group();machine.position.set(-10+slot*5,0,-47);scene.add(machine);
  const baseMat=material(0x1c3039,.42,.72);
  const lowerPlinth=new THREE.Mesh(repairStationBaseGeometry,repairStationDark);lowerPlinth.position.y=.09;lowerPlinth.receiveShadow=true;machine.add(lowerPlinth);
  const base=new THREE.Mesh(new THREE.BoxGeometry(3.5,.35,2.2),baseMat);base.position.y=.18;base.receiveShadow=true;machine.add(base);shootableSurfaces.push(base);
  const frontFascia=new THREE.Mesh(repairStationFasciaGeometry,repairStationArmor);frontFascia.position.set(0,.35,1.12);machine.add(frontFascia);
  for(const x of [-1.22,-.72,.72,1.22]){
    const vent=new THREE.Mesh(unitBoxGeometry,repairStationGlow);vent.scale.set(.26,.045,.018);vent.position.set(x,.35,1.238);machine.add(vent);
  }
  const back=new THREE.Mesh(new THREE.BoxGeometry(3.25,3.25,.35),material(0x243d47,.38,.68));back.position.set(0,1.8,-.92);machine.add(back);shootableSurfaces.push(back);
  for(const x of [-1.48,1.48]){
    const pillar=new THREE.Mesh(new THREE.BoxGeometry(.22,3.15,.22),material(0x314d58,.34,.7));pillar.position.set(x,1.72,0);machine.add(pillar);
  }
  // Reinforced exoskeleton, overhead gantry, and hydraulic service columns.
  for(const x of [-1.52,1.52])for(const z of [-.77,.77]){
    const brace=new THREE.Mesh(repairStationBraceGeometry,repairStationEdge);brace.position.set(x,1.72,z);machine.add(brace);
    const foot=new THREE.Mesh(unitBoxGeometry,repairStationCopper);foot.scale.set(.32,.13,.38);foot.position.set(x,.36,z);machine.add(foot);
  }
  const crownFront=new THREE.Mesh(repairStationBeamGeometry,repairStationEdge);crownFront.position.set(0,3.22,.78);machine.add(crownFront);
  const crownRear=new THREE.Mesh(repairStationBeamGeometry,repairStationArmor);crownRear.position.set(0,3.22,-.78);machine.add(crownRear);
  for(const side of [-1,1]){
    const powerPod=new THREE.Mesh(repairStationPodGeometry,repairStationArmor);powerPod.position.set(side*1.53,1.64,-.47);machine.add(powerPod);
    const pistonCase=new THREE.Mesh(unitCylinderGeometry,repairStationDark);pistonCase.scale.set(.12,.62,.12);pistonCase.position.set(side*1.53,1.52,.47);machine.add(pistonCase);
    const pistonRod=new THREE.Mesh(unitCylinderGeometry,repairStationCopper);pistonRod.scale.set(.052,.51,.052);pistonRod.position.set(side*1.53,1.54,.47);machine.add(pistonRod);
    const podLight=new THREE.Mesh(unitBoxGeometry,repairStationDimGlow);podLight.scale.set(.045,.42,.245);podLight.position.set(side*1.708,1.68,-.47);machine.add(podLight);
  }
  const glassMaterial=new THREE.MeshStandardMaterial({color:0x6fdbef,emissive:0x07151a,emissiveIntensity:.08,roughness:.22,metalness:.08,transparent:true,opacity:.18,depthWrite:false,side:THREE.DoubleSide});
  const glass=new THREE.Mesh(new THREE.CylinderGeometry(1.28,1.28,2.85,20,1,true),glassMaterial);glass.position.set(0,1.65,0);machine.add(glass);
  for(const y of [.3,3.08]){
    const collar=new THREE.Mesh(repairStationCollarGeometry,repairStationCollarMaterial);collar.rotation.x=Math.PI/2;collar.position.y=y;machine.add(collar);
  }
  // Rear diagnostic console and animated-looking energy bus details.
  const diagnosticPanel=new THREE.Mesh(repairStationPanelGeometry,repairStationDark);diagnosticPanel.position.set(0,1.76,-.73);machine.add(diagnosticPanel);
  for(let line=0;line<3;line+=1){
    const trace=new THREE.Mesh(unitBoxGeometry,line===1?repairStationGlow:repairStationDimGlow);trace.scale.set(.58-line*.09,.035,.018);trace.position.set(-.18+line*.09,1.98-line*.22,-.665);machine.add(trace);
  }
  for(const x of [-.68,.68]){
    const dial=new THREE.Mesh(unitCylinderGeometry,repairStationCopper);dial.scale.set(.065,.026,.065);dial.rotation.x=Math.PI/2;dial.position.set(x,1.52,-.66);machine.add(dial);
  }
  // Compact ceiling hub; the actual repair tools deploy from the hidden side bays.
  const ceilingHub=new THREE.Mesh(unitCylinderGeometry,repairStationArmor);ceilingHub.scale.set(.31,.1,.31);ceilingHub.position.set(0,2.99,0);machine.add(ceilingHub);
  const ringMaterial=new THREE.MeshBasicMaterial({color:0x43f4d0,transparent:true,opacity:.2});
  const ring=new THREE.Mesh(new THREE.RingGeometry(1.12,1.38,24),ringMaterial);ring.rotation.x=-Math.PI/2;ring.position.y=.38;machine.add(ring);
  const buttonMaterial=new THREE.MeshBasicMaterial({color:0x641b26});
  const removeButton=new THREE.Mesh(new THREE.BoxGeometry(.48,.48,.12),buttonMaterial);removeButton.position.set(1.18,2.75,.98);removeButton.userData.machineSlot=slot;machine.add(removeButton);machineHitMeshes.push(removeButton);
  const slashA=new THREE.Mesh(new THREE.BoxGeometry(.31,.055,.025),new THREE.MeshBasicMaterial({color:0xff6272}));slashA.position.copy(removeButton.position);slashA.position.z+=.07;slashA.rotation.z=.78;machine.add(slashA);
  const slashB=slashA.clone();slashB.rotation.z=-.78;machine.add(slashB);
  const slotLight=new THREE.Mesh(new THREE.SphereGeometry(.1,8,6),new THREE.MeshBasicMaterial({color:0x43f4d0,transparent:true,opacity:.3}));slotLight.position.set(0,2.5,.3);machine.add(slotLight);
  // The scanners stay in the chamber, while the two articulated tools retract
  // into armored side bays whenever the five-second taming cycle is inactive.
  const repairRig=new THREE.Group();repairRig.visible=true;machine.add(repairRig);
  const repairArmRig=new THREE.Group();repairArmRig.visible=false;repairRig.add(repairArmRig);
  const repairArms=[],repairHatches=[];
  const repairMetal=material(0x415b66,.26,.9),repairDark=material(0x101a20,.42,.78);
  const repairCopper=material(0xa96c2d,.25,.88),repairArmor=material(0x284a55,.24,.92);
  const repairGlow=new THREE.MeshBasicMaterial({color:0x72f6ff,transparent:true,opacity:.9});
  for(const side of [-1,1]){
    const bay=new THREE.Group();bay.position.set(side*1.29,2.38,-.48);repairRig.add(bay);
    const recess=new THREE.Mesh(new RoundedBoxGeometry(.62,1.22,.24,2,.055),repairDark);bay.add(recess);
    const bayFrame=new THREE.Mesh(new THREE.TorusGeometry(.39,.045,6,4),repairMetal);bayFrame.scale.y=1.45;bayFrame.rotation.z=Math.PI/4;bayFrame.position.z=.14;bay.add(bayFrame);
    const upperHatch=new THREE.Mesh(new RoundedBoxGeometry(.55,.48,.1,2,.035),repairArmor);upperHatch.position.set(0,.27,.2);bay.add(upperHatch);
    const lowerHatch=new THREE.Mesh(new RoundedBoxGeometry(.55,.48,.1,2,.035),repairArmor);lowerHatch.position.set(0,-.27,.2);bay.add(lowerHatch);
    const hatchSeam=new THREE.Mesh(unitBoxGeometry,repairGlow.clone());hatchSeam.scale.set(.21,.018,.012);hatchSeam.position.set(0,0,.26);bay.add(hatchSeam);
    repairHatches.push({bay,upperHatch,lowerHatch,hatchSeam});

    const pivot=new THREE.Group();pivot.position.set(side*1.31,2.38,-.34);repairArmRig.add(pivot);
    const shoulder=new THREE.Mesh(new THREE.CylinderGeometry(.22,.25,.32,12),repairDark);shoulder.rotation.x=Math.PI/2;pivot.add(shoulder);
    const shoulderRing=new THREE.Mesh(new THREE.TorusGeometry(.225,.035,7,14),repairGlow.clone());shoulderRing.position.z=.17;pivot.add(shoulderRing);
    const upper=new THREE.Mesh(new RoundedBoxGeometry(1.05,.2,.22,2,.045),repairMetal);upper.position.x=-side*.49;pivot.add(upper);
    const upperArmor=new THREE.Mesh(new RoundedBoxGeometry(.64,.26,.12,2,.035),repairArmor);upperArmor.position.set(-side*.42,.08,.08);pivot.add(upperArmor);
    const upperPiston=new THREE.Mesh(unitCylinderGeometry,repairCopper);upperPiston.scale.set(.045,.36,.045);upperPiston.rotation.z=Math.PI/2;upperPiston.position.set(-side*.48,-.13,.03);pivot.add(upperPiston);
    const elbow=new THREE.Group();elbow.position.x=-side*.98;pivot.add(elbow);
    const joint=new THREE.Mesh(new THREE.SphereGeometry(.18,12,8),repairDark);elbow.add(joint);
    const jointRing=new THREE.Mesh(new THREE.TorusGeometry(.185,.03,6,14),repairCopper);jointRing.position.z=.12;elbow.add(jointRing);
    const lower=new THREE.Mesh(new RoundedBoxGeometry(.19,.8,.18,2,.035),repairMetal);lower.position.y=-.38;elbow.add(lower);
    const lowerPiston=new THREE.Mesh(unitCylinderGeometry,repairCopper);lowerPiston.scale.set(.04,.29,.04);lowerPiston.position.set(side*.13,-.37,.04);elbow.add(lowerPiston);
    const wrist=new THREE.Group();wrist.position.y=-.82;elbow.add(wrist);
    const wristBody=new THREE.Mesh(new THREE.CylinderGeometry(.13,.16,.25,10),repairDark);wristBody.position.y=-.08;wrist.add(wristBody);
    const emitter=new THREE.Mesh(new THREE.SphereGeometry(.105,10,7),repairGlow.clone());emitter.position.y=-.23;wrist.add(emitter);
    const prongs=[];
    for(const clawSide of [-1,1]){
      const prong=new THREE.Mesh(unitBoxGeometry,repairCopper);prong.scale.set(.045,.22,.045);prong.position.set(clawSide*.1,-.37,0);prong.rotation.z=clawSide*.24;wrist.add(prong);prongs.push(prong);
    }
    const beamMaterial=new THREE.MeshBasicMaterial({color:0x72f6ff,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending});
    const beam=new THREE.Mesh(unitCylinderGeometry,beamMaterial);beam.scale.set(.025,.34,.025);beam.position.y=-.58;beam.visible=false;wrist.add(beam);
    repairArms.push({side,pivot,elbow,wrist,emitter,prongs,beam,shoulderRing});
  }
  const repairScanners=[];
  for(const height of [.72,1.55,2.38]){
    const scanner=new THREE.Mesh(new THREE.TorusGeometry(1.04,.025,6,28),repairGlow.clone());
    scanner.rotation.x=Math.PI/2;scanner.position.y=height;repairRig.add(scanner);repairScanners.push(scanner);
  }
  const repairSparks=[];
  for(let sparkIndex=0;sparkIndex<8;sparkIndex+=1){
    const spark=new THREE.Mesh(new THREE.OctahedronGeometry(.035,0),new THREE.MeshBasicMaterial({color:sparkIndex%2?0x43f4d0:0xffd35c,transparent:true,opacity:0}));
    spark.visible=false;repairRig.add(spark);repairSparks.push(spark);
  }
  // Four permanent drone docks: two stacked chambers on each side.
  const droneDocks=[];
  const dockFrameMaterial=material(0x263d47,.3,.86);
  const dockDarkMaterial=material(0x071015,.52,.72);
  const dockDroneMaterial=new THREE.MeshStandardMaterial({color:0x165331,emissive:0x0b5e32,emissiveIntensity:.58,roughness:.26,metalness:.82});
  const dockGlowMaterial=new THREE.MeshBasicMaterial({color:0x4dff8a});
  for(const side of [-1,1])for(let tier=0;tier<2;tier+=1){
    const dock=new THREE.Group();dock.position.set(side*1.72,.82+tier*1.12,.18);machine.add(dock);
    const backplate=new THREE.Mesh(unitBoxGeometry,dockDarkMaterial);backplate.scale.set(.64,.54,.12);backplate.position.z=-.22;dock.add(backplate);
    for(const y of [-.29,.29]){const rail=new THREE.Mesh(unitBoxGeometry,dockFrameMaterial);rail.scale.set(.72,.07,.58);rail.position.y=y;dock.add(rail);}
    for(const x of [-.36,.36]){const rail=new THREE.Mesh(unitBoxGeometry,dockFrameMaterial);rail.scale.set(.07,.58,.58);rail.position.x=x;dock.add(rail);}
    const droneModel=createRepairDroneModel(dockDroneMaterial,dockFrameMaterial,dockDarkMaterial,dockGlowMaterial);droneModel.position.set(0,0,.08);dock.add(droneModel);
    droneDocks.push({group:dock,droneModel});
  }
  const recoveryRingGreenMaterial=new THREE.MeshBasicMaterial({color:0x39ff78,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending});
  const recoveryRingYellowMaterial=new THREE.MeshBasicMaterial({color:0xffd35c,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending});
  const recoveryRingGreen=new THREE.Mesh(new THREE.TorusGeometry(1.48,.027,6,32),recoveryRingGreenMaterial);recoveryRingGreen.rotation.x=Math.PI/2;recoveryRingGreen.position.y=.43;recoveryRingGreen.visible=false;machine.add(recoveryRingGreen);
  const recoveryRingYellow=new THREE.Mesh(new THREE.TorusGeometry(1.65,.023,6,32),recoveryRingYellowMaterial);recoveryRingYellow.rotation.x=Math.PI/2;recoveryRingYellow.position.y=.45;recoveryRingYellow.visible=false;machine.add(recoveryRingYellow);
  const label=createWorldPanel(`TAMING MACHINE ${slot+1}`);label.position.set(0,3.5,.2);label.scale.set(2.7,.5,1);label.visible=!isMobileDevice;machine.add(label);
  const carryLabel=createCarryActionLabel(
    isMobileDevice?"TAP USE - INSTALL ROBOT":"PRESS E - INSTALL ROBOT",
    "TAMES AFTER 5 SECONDS",
    0x35ff82
  );
  carryLabel.position.set(0,4.15,.2);carryLabel.visible=false;machine.add(carryLabel);
  const interactionHighlight=createInteractionHighlight(machine,0x35ff82);
  const repairCosts=[0,500,1000,2000,3000];
  const repairCost=repairCosts[slot]??0;
  const initiallyBroken=repairCost>0;
  const brokenOverlay=new THREE.Group();
  const hazardBarMat=new THREE.MeshBasicMaterial({color:0xff4d33,transparent:true,opacity:.72});
  for(const angle of [.55,-.55]){
    const bar=new THREE.Mesh(new THREE.BoxGeometry(2.35,.14,.05),hazardBarMat);
    bar.position.set(0,1.62,1.16);
    bar.rotation.z=angle;
    brokenOverlay.add(bar);
  }
  const crackMat=new THREE.MeshBasicMaterial({color:0x1a0806,transparent:true,opacity:.55,side:THREE.DoubleSide,depthWrite:false});
  const crackPlate=new THREE.Mesh(new THREE.PlaneGeometry(2.1,2.2),crackMat);
  crackPlate.position.set(0,1.62,1.12);
  brokenOverlay.add(crackPlate);
  brokenOverlay.visible=initiallyBroken;
  machine.add(brokenOverlay);
  const brokenLabel=createCarryActionLabel(
    isMobileDevice?`BROKEN · TAP USE ($${repairCost.toLocaleString()})`:`BROKEN · PRESS E ($${repairCost.toLocaleString()})`,
    "REPAIR TO UNLOCK SLOT",
    0xff6d4a
  );
  brokenLabel.position.set(0,4.15,.2);
  brokenLabel.visible=false;
  machine.add(brokenLabel);
  if(initiallyBroken)removeButton.visible=false;
  const machineData={index:slot,group:machine,glass,glassMaterial,ring,ringMaterial,removeButton,buttonMaterial,slotLight,carryLabel,brokenLabel,brokenOverlay,hazardBarMat,broken:initiallyBroken,repairCost,interactionHighlight,repairRig,repairArmRig,repairArms,repairHatches,repairScanners,repairSparks,droneDocks,recoveryRingGreen,recoveryRingYellow,recoveryRingGreenMaterial,recoveryRingYellowMaterial,processingEnemy:null,tamedEnemy:null,display:null,storedDisplay:null,readyAt:0,repairSoundAt:0,repairDeploy:0,mobileMarker:null,mobileMarkerTitle:null,mobileMarkerStatus:null,mobileRemoveButton:null};
  const mobileMarker=document.createElement("div");mobileMarker.className="mobile-world-marker mobile-machine-marker";
  const mobileCopy=document.createElement("div");
  const mobileTitle=document.createElement("strong");mobileTitle.textContent=`TAMING MACHINE ${slot+1}`;
  const mobileStatus=document.createElement("span");mobileStatus.textContent="EMPTY CHAMBER";
  const mobileRemove=document.createElement("button");mobileRemove.className="mobile-machine-remove";mobileRemove.type="button";mobileRemove.textContent="×";mobileRemove.hidden=true;
  mobileRemove.setAttribute("aria-label",`Remove robot from taming machine ${slot+1}`);
  mobileCopy.append(mobileTitle,mobileStatus);mobileMarker.append(mobileCopy,mobileRemove);mobileWorldUiEl.append(mobileMarker);
  machineData.mobileMarker=mobileMarker;machineData.mobileMarkerTitle=mobileTitle;machineData.mobileMarkerStatus=mobileStatus;machineData.mobileRemoveButton=mobileRemove;
  mobileRemove.addEventListener("pointerdown",(event)=>{
    event.preventDefault();event.stopPropagation();firingHeld=false;
    if(!mobilePlaying||playerDistanceTo(machineData.group.position)>9)return;
    initAudio();removeMachineCompanion(machineData);
  });
  removeButton.userData.machine=machineData;tamingMachines.push(machineData);
  sharedObstacles.push({minX:machine.position.x-1.72,maxX:machine.position.x+1.72,minZ:-48.2,maxZ:-46.05,height:3.5});
}

// Demolition chute for carried robots the player does not want to tame.
{
  const group=new THREE.Group();group.position.set(13,0,-39);scene.add(group);
  const armorMat=new THREE.MeshStandardMaterial({color:0x271c22,roughness:.42,metalness:.78});
  const edgeMat=new THREE.MeshStandardMaterial({color:0x53616a,roughness:.3,metalness:.9});
  const darkMat=new THREE.MeshStandardMaterial({color:0x090b0e,roughness:.6,metalness:.72});
  const redMat=new THREE.MeshBasicMaterial({color:0xff3048,transparent:true,opacity:.78});
  const hazardMat=new THREE.MeshBasicMaterial({color:0xff9b35});
  const base=new THREE.Mesh(new RoundedBoxGeometry(4.7,.38,4.15,3,.12),edgeMat);base.position.y=.2;group.add(base);shootableSurfaces.push(base);
  const body=new THREE.Mesh(new RoundedBoxGeometry(3.75,3.15,2.7,3,.14),armorMat);body.position.set(0,1.82,-.38);group.add(body);shootableSurfaces.push(body);
  const rearPlate=new THREE.Mesh(new THREE.BoxGeometry(3.35,2.7,.16),edgeMat);rearPlate.position.set(0,1.85,-1.78);group.add(rearPlate);

  // Deep intake hopper with armored frame and a recessed black crusher chamber.
  const mouth=new THREE.Mesh(new THREE.PlaneGeometry(2.72,1.65),new THREE.MeshBasicMaterial({color:0x020305,side:THREE.DoubleSide}));mouth.position.set(0,1.62,1.42);group.add(mouth);
  for(const side of [-1,1]){
    const cheek=new THREE.Mesh(new RoundedBoxGeometry(.48,2.55,.88,2,.08),edgeMat);cheek.position.set(side*1.64,1.65,1.08);cheek.rotation.z=side*.08;group.add(cheek);
    const pistonCase=new THREE.Mesh(new THREE.CylinderGeometry(.17,.2,1.65,10),darkMat);pistonCase.position.set(side*2.02,1.75,.15);group.add(pistonCase);
    const pistonRod=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,1.22,8),new THREE.MeshBasicMaterial({color:0xff5669}));pistonRod.position.set(side*2.02,1.8,.5);group.add(pistonRod);
    const sideVent=new THREE.Mesh(new THREE.BoxGeometry(.13,1.15,1.05),darkMat);sideVent.position.set(side*1.94,1.65,-.55);group.add(sideVent);
    for(let vent=0;vent<4;vent+=1){const fin=new THREE.Mesh(new THREE.BoxGeometry(.06,.1,.88),edgeMat);fin.position.set(side*2.02,1.28+vent*.25,-.55);group.add(fin);}
  }
  const topBeam=new THREE.Mesh(new RoundedBoxGeometry(3.45,.5,.92,2,.08),edgeMat);topBeam.position.set(0,2.98,1.04);group.add(topBeam);
  const lowerLip=new THREE.Mesh(new RoundedBoxGeometry(3.42,.42,1.05,2,.07),edgeMat);lowerLip.position.set(0,.48,1.14);lowerLip.rotation.x=-.09;group.add(lowerLip);

  // Counter-rotating dismantling drums remain visible inside the intake.
  const crusherDrums=[];
  for(const y of [1.28,1.9]){
    const drum=new THREE.Mesh(new THREE.CylinderGeometry(.25,.25,2.45,12),darkMat);drum.position.set(0,y,1.52);drum.rotation.z=Math.PI/2;group.add(drum);crusherDrums.push(drum);
    for(let tooth=0;tooth<8;tooth+=1){
      const angle=tooth/8*Math.PI*2;
      const ridge=new THREE.Mesh(new THREE.BoxGeometry(.12,2.58,.07),edgeMat);ridge.rotation.z=Math.PI/2;ridge.rotation.y=angle;drum.add(ridge);
    }
  }
  const crusherJaws=[];
  for(const [jawY,direction] of [[2.42,-1],[.82,1]]){
    const jaw=new THREE.Group();jaw.position.y=jawY;group.add(jaw);crusherJaws.push({group:jaw,baseY:jawY,direction});
    for(let tooth=0;tooth<7;tooth+=1){
      const fang=new THREE.Mesh(new THREE.ConeGeometry(.13,.38,4),edgeMat);fang.position.set(-1.14+tooth*.38,0,1.58);fang.rotation.z=direction<0?Math.PI:0;jaw.add(fang);
    }
  }

  // High-contrast hazard lip, inspection bolts and warning beacons.
  for(let stripe=0;stripe<10;stripe+=1){
    const strip=new THREE.Mesh(new THREE.BoxGeometry(.28,.07,.16),stripe%2===0?hazardMat:darkMat);strip.position.set(-1.3+stripe*.29,.68,1.7);strip.rotation.z=-.32;group.add(strip);
  }
  for(const x of [-1.7,1.7])for(const y of [.65,2.72]){
    const bolt=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,.045,8),edgeMat);bolt.position.set(x,y,1.55);bolt.rotation.x=Math.PI/2;group.add(bolt);
  }
  const warningLights=[];
  for(const x of [-1.25,1.25]){
    const beaconBase=new THREE.Mesh(new THREE.CylinderGeometry(.17,.2,.12,10),darkMat);beaconBase.position.set(x,3.33,.5);group.add(beaconBase);
    const beacon=new THREE.Mesh(new THREE.CylinderGeometry(.12,.15,.24,10),redMat.clone());beacon.position.set(x,3.5,.5);group.add(beacon);warningLights.push(beacon);
  }
  for(const x of [-.7,.7]){
    const exhaust=new THREE.Mesh(new THREE.CylinderGeometry(.13,.16,.8,10),edgeMat);exhaust.position.set(x,3.48,-.8);group.add(exhaust);
    const cap=new THREE.Mesh(new THREE.CylinderGeometry(.22,.15,.16,10),darkMat);cap.position.set(x,3.9,-.8);group.add(cap);
  }
  const screenMaterial=new THREE.MeshBasicMaterial({color:0xff4057,transparent:true,opacity:.62});
  const terminal=new THREE.Mesh(new RoundedBoxGeometry(.72,.72,.18,2,.04),darkMat);terminal.position.set(1.78,2.45,1.32);terminal.rotation.y=-.16;group.add(terminal);
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(.5,.4),screenMaterial);screen.position.set(1.72,2.47,1.43);screen.rotation.y=-.16;group.add(screen);
  const core=new THREE.Mesh(new THREE.RingGeometry(.34,.52,16),redMat.clone());core.position.set(0,2,-1.81);core.rotation.y=Math.PI;group.add(core);
  const ringMaterial=new THREE.MeshBasicMaterial({color:0xff4057,transparent:true,opacity:.2});
  const ring=new THREE.Mesh(new THREE.RingGeometry(1.85,2.15,32),ringMaterial);ring.rotation.x=-Math.PI/2;ring.position.y=.415;group.add(ring);
  const light=new THREE.Mesh(new THREE.OctahedronGeometry(.15,0),redMat.clone());light.position.set(0,3.35,1.22);group.add(light);
  const label=createWorldPanel("ROBOT DEMOLITION STATION",0xff4057);label.position.set(0,4.35,.1);label.scale.set(3.65,.62,1);label.visible=!isMobileDevice;group.add(label);
  const carryLabel=createCarryActionLabel(
    isMobileDevice?"TAP USE - DEMOLISH ROBOT":"PRESS E - DEMOLISH ROBOT",
    "PERMANENTLY DESTROYS UNIT",
    0xff4057
  );
  carryLabel.position.set(0,5.08,.2);carryLabel.visible=false;group.add(carryLabel);
  const interactionHighlight=createInteractionHighlight(group,0xff203f);
  trashStation={group,ring,ringMaterial,light,carryLabel,interactionHighlight,crusherDrums,crusherJaws,warningLights,screenMaterial,core,activeUntil:0,demolition:null};
  sharedObstacles.push({minX:10.65,maxX:15.35,minZ:-41.05,maxZ:-36.85,height:4});
}

// Weapon Slot Machine on the west side of the Auxiliary Platform.
{
  const group = new THREE.Group();
  group.position.set(-13.6, 0, -39);
  group.rotation.y = Math.PI / 2;
  scene.add(group);
  const cabinetMat = new THREE.MeshStandardMaterial({ color: 0x16222c, roughness: .35, metalness: .82 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xffd76a, emissive: 0x6b4e00, emissiveIntensity: .45, roughness: .28, metalness: .92 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x070c12, roughness: .5, metalness: .7 });
  const base = new THREE.Mesh(new RoundedBoxGeometry(3.4, .36, 2.2, 2, .08), cabinetMat);
  base.position.y = .18;
  group.add(base);
  shootableSurfaces.push(base);
  const body = new THREE.Mesh(new RoundedBoxGeometry(2.85, 3.05, 1.65, 3, .12), cabinetMat);
  body.position.set(0, 1.82, -.15);
  group.add(body);
  shootableSurfaces.push(body);
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new RoundedBoxGeometry(.16, 3.18, .22, 2, .04), trimMat);
    pillar.position.set(side * 1.46, 1.86, .66);
    group.add(pillar);
  }
  const marquee = new THREE.Mesh(new RoundedBoxGeometry(3.15, .52, .34, 2, .06), trimMat);
  marquee.position.set(0, 3.55, .58);
  group.add(marquee);
  // Compact spinning reels moved to the top bar under the marquee.
  const reelBack = new THREE.Mesh(new THREE.BoxGeometry(1.52, .42, .16), darkMat);
  reelBack.position.set(0, 3.06, .68);
  group.add(reelBack);
  const reels = [];
  const reelColors = [0x43f4d0, 0x55b8ff, 0xc47dff, 0xffd76a];
  for (let i = 0; i < 3; i += 1) {
    const reelMat = new THREE.MeshStandardMaterial({
      color: reelColors[i],
      emissive: reelColors[i],
      emissiveIntensity: .6,
      roughness: .25,
      metalness: .4,
    });
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(.15, .15, .36, 12), reelMat);
    reel.rotation.z = Math.PI / 2;
    reel.position.set((i - 1) * .46, 3.06, .74);
    group.add(reel);
    reels.push({ mesh: reel, material: reelMat });
  }

  // Central illuminated glass display chamber for rolled weapons.
  const chamberBack = new THREE.Mesh(
    new THREE.BoxGeometry(2.44, 1.06, .08),
    new THREE.MeshBasicMaterial({ color: 0x050d14 })
  );
  chamberBack.position.set(0, 2.24, .68);
  group.add(chamberBack);
  const chamberShelf = new THREE.Mesh(new RoundedBoxGeometry(2.5, .08, .58, 2, .02), trimMat);
  chamberShelf.position.set(0, 1.72, .94);
  group.add(chamberShelf);
  const chamberRoof = new THREE.Mesh(new RoundedBoxGeometry(2.5, .08, .58, 2, .02), trimMat);
  chamberRoof.position.set(0, 2.76, .94);
  group.add(chamberRoof);
  for (const side of [-1, 1]) {
    const glassSide = new THREE.Mesh(
      new THREE.PlaneGeometry(.52, 1.0),
      new THREE.MeshBasicMaterial({ color: 0x8be8ff, transparent: true, opacity: .1, side: THREE.DoubleSide, depthWrite: false })
    );
    glassSide.rotation.y = Math.PI / 2;
    glassSide.position.set(side * 1.22, 2.24, .94);
    group.add(glassSide);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(.06, 1.08, .06), trimMat);
    rail.position.set(side * 1.22, 2.24, 1.2);
    group.add(rail);
  }
  const glassFrontMat = new THREE.MeshBasicMaterial({
    color: 0x8be8ff,
    transparent: true,
    opacity: .14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const glassFront = new THREE.Mesh(new THREE.PlaneGeometry(2.44, 1.0), glassFrontMat);
  glassFront.position.set(0, 2.24, 1.2);
  group.add(glassFront);
  const glassGlint = new THREE.Mesh(
    new THREE.PlaneGeometry(.24, 1.1),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .06, depthWrite: false })
  );
  glassGlint.position.set(-.62, 2.24, 1.21);
  glassGlint.rotation.z = -.28;
  group.add(glassGlint);
  const leverArm = new THREE.Mesh(new THREE.CylinderGeometry(.045, .055, 1.15, 8), trimMat);
  leverArm.position.set(1.62, 1.95, .25);
  leverArm.rotation.z = -.22;
  group.add(leverArm);
  const leverKnob = new THREE.Mesh(new THREE.SphereGeometry(.16, 12, 10), new THREE.MeshBasicMaterial({ color: 0xff4057 }));
  leverKnob.position.set(1.76, 2.48, .25);
  group.add(leverKnob);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: .85 });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(.2, 12, 10), beaconMat);
  beacon.position.set(0, 4.02, .55);
  group.add(beacon);

  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = 512;
  screenCanvas.height = 192;
  const screenTexture = new THREE.CanvasTexture(screenCanvas);
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(2.48, .92),
    new THREE.MeshBasicMaterial({ map: screenTexture, transparent: true })
  );
  screen.position.set(0, 1.12, .72);
  group.add(screen);

  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: .28 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.05, 32), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, .06, 1.05);
  group.add(ring);

  const label = createWorldPanel("WEAPON SLOT MACHINE", 0xffd76a);
  label.position.set(0, 4.75, .2);
  label.scale.set(3.45, .58, 1);
  label.visible = !isMobileDevice;
  group.add(label);

  const promptLabel = createCarryActionLabel(
    isMobileDevice ? "TAP USE - ROLL ($1,500)" : "PRESS E - ROLL ($1,500)",
    "10 WEAPONS · 5% LEGENDARY",
    0xffd76a
  );
  promptLabel.position.set(0, 5.45, .2);
  promptLabel.visible = false;
  group.add(promptLabel);

  const displayPivot = new THREE.Group();
  displayPivot.position.set(0, 2.24, .94);
  displayPivot.visible = false;
  group.add(displayPivot);
  const displayHaloMat = new THREE.MeshBasicMaterial({
    color: 0xffd76a,
    transparent: true,
    opacity: .26,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const displayHalo = new THREE.Mesh(new THREE.TorusGeometry(.42, .018, 8, 24), displayHaloMat);
  displayHalo.rotation.y = Math.PI / 2;
  displayPivot.add(displayHalo);

  slotMachine = {
    group,
    reels,
    leverArm,
    leverKnob,
    beacon,
    beaconMat,
    ring,
    ringMat,
    promptLabel,
    screenCanvas,
    screenTexture,
    glassFrontMat,
    displayPivot,
    displayHalo,
    displayHaloMat,
    displayModel: null,
    pendingWeapon: null,
    rolling: false,
    rollStartedAt: 0,
    rollDuration: 6.0,
    nextTickAt: 0,
    targetWeapon: null,
    lastWonWeapon: null,
    lastScreenKey: "",
  };
  sharedObstacles.push({ minX: -15.3, maxX: -11.9, minZ: -41.0, maxZ: -37.0, height: 3.8 });
  updateSlotMachineScreen("READY", "$1,500 PER ROLL", "5% LEGENDARY · 15% EPIC", "#ffd76a");
}

function updateSlotMachineScreen(title, line1, line2, colorHex = "#ffd76a") {
  if (!slotMachine) return;
  const key = `${title}|${line1}|${line2}|${colorHex}`;
  if (key === slotMachine.lastScreenKey) return;
  slotMachine.lastScreenKey = key;
  const ctx = slotMachine.screenCanvas.getContext("2d");
  ctx.fillStyle = "rgba(6, 14, 22, 0.96)";
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 184);
  ctx.fillStyle = colorHex;
  ctx.textAlign = "center";
  ctx.font = "900 38px monospace";
  ctx.fillText(title, 256, 62);
  ctx.fillStyle = "#eef8f7";
  ctx.font = "700 28px monospace";
  ctx.fillText(line1, 256, 118);
  ctx.fillStyle = "rgba(210, 232, 234, 0.78)";
  ctx.font = "700 20px monospace";
  ctx.fillText(line2, 256, 158);
  slotMachine.screenTexture.needsUpdate = true;
}

function clearSlotMachineDisplay() {
  if (!slotMachine) return;
  if (slotMachine.displayModel) {
    slotMachine.displayModel.visible = false;
    slotMachine.displayModel = null;
  }
  slotMachine.displayPivot.visible = false;
  slotMachine.pendingWeapon = null;
  slotMachine.glassFrontMat.color.setHex(0x8be8ff);
}

function showSlotMachineDisplayWeapon(weapon, isPending = true) {
  if (!slotMachine || !weapon) return;
  if (!slotMachine.displayModels) slotMachine.displayModels = new Map();
  if (slotMachine.displayModel) {
    slotMachine.displayModel.visible = false;
    slotMachine.displayModel = null;
  }
  let cached = slotMachine.displayModels.get(weapon.id);
  if (!cached) {
    const built = buildSecondaryWeaponModel(weapon.id);
    built.group.scale.setScalar(.86);
    built.group.rotation.set(0, Math.PI / 2, 0);
    built.group.position.set(0, -.02, 0);
    if (built.group.userData?.muzzleFlash) built.group.userData.muzzleFlash.visible = false;
    slotMachine.displayPivot.add(built.group);
    cached = built.group;
    slotMachine.displayModels.set(weapon.id, cached);
  }
  cached.visible = true;
  slotMachine.displayModel = cached;
  slotMachine.displayPivot.rotation.set(0, 0, 0);
  slotMachine.displayPivot.position.y = 2.24;
  slotMachine.displayHaloMat.color.setHex(weapon.color);
  slotMachine.glassFrontMat.color.setHex(weapon.color);
  slotMachine.displayPivot.visible = true;
  slotMachine.pendingWeapon = isPending ? weapon : null;
}

function takeSlotMachineWeapon() {
  if (!gameplayActive() || !slotMachine || !slotMachine.pendingWeapon) return false;
  if (playerDistanceTo(slotMachine.group.position) >= 4.4) return false;
  const won = slotMachine.pendingWeapon;
  clearSlotMachineDisplay();

  // Save current primary ammo if switching straight from Slot 1.
  if (activeWeaponSlot === 0) primaryAmmo = ammo;
  secondaryWeapon = won;
  secondaryAmmo = won.mag;
  activeWeaponSlot = 1;
  ammo = won.mag;
  reloading = false;
  reloadHand.visible = false;
  gunMagazine.visible = true;
  chargingHandle.position.set(.13, .12, .04);
  syncWeaponHud();

  initAudio();
  tone(520, .08, .08, "triangle");
  tone(780, .14, .09, "triangle", sfxBus, .08);
  updateSlotMachineScreen("READY", "$1,500 PER ROLL", "5% LEGENDARY · 15% EPIC", "#ffd76a");
  slotMachine.beaconMat.color.setHex(0xffd76a);
  slotMachine.reels.forEach((reel, idx) => {
    const idleColors = [0x43f4d0, 0x55b8ff, 0xc47dff];
    reel.material.color.setHex(idleColors[idx]);
    reel.material.emissive.setHex(idleColors[idx]);
  });
  statusEl.textContent = `Equipped ${won.rarityLabel} ${won.name} to Slot 2! Press 1 to swap with Pulse Rifle.`;
  return true;
}

function startSlotMachineRoll() {
  if (!slotMachine) return false;
  if (slotMachine.rolling) {
    statusEl.textContent = "Slot Machine is spinning...";
    return true;
  }
  if (runCredits < SLOT_ROLL_COST) {
    initAudio();
    tone(180, .08, .08, "square");
    statusEl.textContent = `Need $${SLOT_ROLL_COST.toLocaleString()} cash to roll (have $${runCredits.toLocaleString()})`;
    updateSlotMachineScreen("LOW CASH", `NEED $${SLOT_ROLL_COST.toLocaleString()}`, `HAVE $${runCredits.toLocaleString()}`, "#ff5d73");
    return true;
  }
  clearSlotMachineDisplay();
  runCredits -= SLOT_ROLL_COST;
  if (runCreditsEl) runCreditsEl.textContent = `$${runCredits.toLocaleString()}`;
  slotMachine.rolling = true;
  slotMachine.rollStartedAt = clock.elapsedTime;
  slotMachine.nextTickAt = clock.elapsedTime;
  slotMachine.targetWeapon = rollSlotWeapon();
  initAudio();
  tone(320, .09, .08, "triangle");
  tone(480, .1, .06, "triangle", sfxBus, .08);
  statusEl.textContent = "Spinning Slot Machine... (-$1,500)";
  return true;
}

function updateSlotMachine(delta, elapsed) {
  if (!slotMachine) return;
  const near = playerDistanceTo(slotMachine.group.position) < 4.4 && !carriedEnemy;
  slotMachine.promptLabel.visible = near && !isMobileDevice;
  if (near) {
    slotMachine.promptLabel.material.opacity = .82 + Math.sin(elapsed * 6) * .16;
    slotMachine.promptLabel.position.y = 5.45 + Math.sin(elapsed * 4) * .08;
    slotMachine.ringMat.opacity = .78 + Math.sin(elapsed * 7) * .18;
    slotMachine.ring.scale.setScalar(1 + Math.sin(elapsed * 6) * .06);
  } else {
    slotMachine.ringMat.opacity = .26;
    slotMachine.ring.scale.setScalar(1);
  }

  if (slotMachine.displayPivot.visible) {
    slotMachine.displayPivot.position.y = 2.24;
    slotMachine.displayPivot.rotation.y = 0;
    slotMachine.displayHaloMat.opacity = .24 + Math.sin(elapsed * 3) * .06;
  }

  if (slotMachine.rolling) {
    const progress = Math.min(1, Math.max(0, (elapsed - slotMachine.rollStartedAt) / slotMachine.rollDuration));
    const easeRemain = Math.pow(1 - progress, 2.2);
    slotMachine.leverArm.rotation.z = -.22 - Math.sin(Math.min(1, progress * 6) * Math.PI) * .65;
    slotMachine.reels.forEach((reel, idx) => {
      reel.mesh.rotation.x += delta * (1.2 + (22 + idx * 5) * easeRemain);
    });
    if (elapsed >= slotMachine.nextTickAt && progress < .985) {
      const preview = SLOT_WEAPONS[Math.floor(Math.random() * SLOT_WEAPONS.length)];
      slotMachine.reels.forEach((reel) => {
        reel.material.color.setHex(preview.color);
        reel.material.emissive.setHex(preview.color);
      });
      slotMachine.beaconMat.color.setHex(preview.color);
      showSlotMachineDisplayWeapon(preview, false);
      updateSlotMachineScreen("ROLLING...", preview.name.toUpperCase(), preview.rarityLabel, preview.hex);
      tone(260 + easeRemain * 180 + Math.random() * 80, .035, .045, "square");
      slotMachine.nextTickAt = elapsed + .065 + Math.pow(progress, 2.6) * .62;
    }
    if (progress >= 1) {
      const won = slotMachine.targetWeapon || SLOT_WEAPONS[0];
      slotMachine.rolling = false;
      slotMachine.lastWonWeapon = won;
      slotMachine.leverArm.rotation.z = -.22;
      slotMachine.reels.forEach((reel) => {
        reel.material.color.setHex(won.color);
        reel.material.emissive.setHex(won.color);
      });
      slotMachine.beaconMat.color.setHex(won.color);
      showSlotMachineDisplayWeapon(won, true);
      updateSlotMachineScreen(won.rarityLabel, won.name.toUpperCase(), "PRESS F TO TAKE  ·  E RE-ROLL", won.hex);

      if (won.rarity === "legendary") {
        tone(523, .18, .12, "triangle");
        tone(659, .18, .12, "triangle", sfxBus, .12);
        tone(784, .26, .14, "triangle", sfxBus, .24);
        tone(1046, .35, .16, "sine", sfxBus, .36);
      } else if (won.rarity === "epic") {
        tone(440, .14, .1, "triangle");
        tone(660, .22, .12, "triangle", sfxBus, .12);
      } else {
        tone(420, .12, .08, "sine");
        tone(560, .16, .08, "sine", sfxBus, .1);
      }
      statusEl.textContent = `ROLLED ${won.rarityLabel}: ${won.name}! Press F to take it (or E to re-roll $1,500).`;
    }
  } else {
    slotMachine.reels.forEach((reel, idx) => {
      reel.mesh.rotation.x += delta * (.6 + idx * .25);
    });
    slotMachine.beaconMat.opacity = .55 + Math.sin(elapsed * 4) * .3;
  }
}
const bridgeSignCanvas=document.createElement("canvas");bridgeSignCanvas.width=512;bridgeSignCanvas.height=96;
const bridgeSignContext=bridgeSignCanvas.getContext("2d");bridgeSignContext.fillStyle="rgba(3,12,18,.92)";bridgeSignContext.fillRect(0,0,512,96);
bridgeSignContext.strokeStyle="#43f4d0";bridgeSignContext.lineWidth=5;bridgeSignContext.strokeRect(3,3,506,90);
bridgeSignContext.fillStyle="#bffff3";bridgeSignContext.font="700 31px monospace";bridgeSignContext.textAlign="center";bridgeSignContext.fillText("AUXILIARY PLATFORM",256,59);
const bridgeSignTexture=new THREE.CanvasTexture(bridgeSignCanvas);bridgeSignTexture.colorSpace=THREE.SRGBColorSpace;
const bridgeSign=new THREE.Mesh(new THREE.PlaneGeometry(7.5,1.4),new THREE.MeshBasicMaterial({map:bridgeSignTexture,transparent:true,side:THREE.DoubleSide}));bridgeSign.position.set(0,4,-49.42);scene.add(bridgeSign);

// Outpost architectural makeover: Orbital Space Station (starfield + giant ringed planet + titanium hangar).
// Procedural canvas PBR textures + shared geometry + zero extra shadow maps or point lights.
let cyberBeacons = [];
let cyberCones = [];
let orbitalPlanet = null;
let orbitalRing = null;
{
  const archGroup = new THREE.Group();
  orbitalEnvGroup.add(archGroup);

  function createTitaniumWallTexture(accentHex = "#43f4d0", repeatX = 4) {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 256;
    const ctx = c.getContext("2d");
    // Sleek brushed titanium gradient
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#2d3d4e");
    grad.addColorStop(0.5, "#233140");
    grad.addColorStop(0.88, "#17222f");
    grad.addColorStop(1, "#101824");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    // Clean horizontal aerospace hull plating
    for (let y = 0; y < 256; y += 64) {
      ctx.fillStyle = y % 128 === 0 ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.05)";
      ctx.fillRect(0, y, 512, 62);
      ctx.fillStyle = "rgba(6,12,20,0.55)";
      ctx.fillRect(0, y + 62, 512, 2);
      ctx.fillStyle = "rgba(180,225,255,0.14)";
      ctx.fillRect(0, y, 512, 1.5);
    }
    // Precision vertical bulkhead seams + small recessed fasteners
    for (let x = 0; x < 512; x += 128) {
      ctx.fillStyle = "rgba(6,12,20,0.6)";
      ctx.fillRect(x, 0, 2.5, 256);
      ctx.fillStyle = "rgba(190,230,255,0.16)";
      ctx.fillRect(x + 2.5, 0, 1.5, 256);
      ctx.fillStyle = "rgba(220,245,255,0.28)";
      for (let y = 16; y < 220; y += 64) {
        ctx.beginPath(); ctx.arc(x + 12, y, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 116, y, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Crisp flush neon aerospace trim strips
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(16, 48, 96, 4);
    ctx.fillRect(272, 48, 96, 4);
    ctx.globalAlpha = 0.55;
    ctx.fillRect(0, 218, 512, 3);
    ctx.globalAlpha = 1;
    // Subtle clean titanium sheen band at bottom
    ctx.fillStyle = "rgba(15, 24, 36, 0.9)";
    ctx.fillRect(0, 224, 512, 32);
    ctx.fillStyle = "rgba(180, 225, 255, 0.14)";
    for (let sx = 12; sx < 512; sx += 64) {
      ctx.fillRect(sx, 236, 40, 4);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(repeatX, 1);
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return tex;
  }

  function createPlanetTexture() {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 256;
    const ctx = c.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "#102448");
    g.addColorStop(0.22, "#1c4b7a");
    g.addColorStop(0.42, "#2f89a8");
    g.addColorStop(0.55, "#1f5e88");
    g.addColorStop(0.75, "#33689c");
    g.addColorStop(1, "#0d1b38");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);
    // Atmospheric swirled bands
    const bands = [
      [34, 18, "rgba(120,220,255,0.22)"],
      [78, 12, "rgba(220,248,255,0.26)"],
      [112, 22, "rgba(40,120,175,0.28)"],
      [148, 14, "rgba(145,235,255,0.24)"],
      [190, 20, "rgba(90,150,230,0.22)"],
    ];
    for (const [by, bh, col] of bands) {
      ctx.fillStyle = col;
      ctx.fillRect(0, by, 512, bh);
    }
    // Subtle oval storm eye
    ctx.fillStyle = "rgba(175,240,255,0.28)";
    ctx.beginPath(); ctx.ellipse(290, 118, 42, 14, -0.06, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(65,160,210,0.35)";
    ctx.beginPath(); ctx.ellipse(290, 118, 22, 8, -0.06, 0, Math.PI * 2); ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createPlanetRingTexture() {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 32;
    const ctx = c.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0.0, "rgba(110,200,255,0)");
    g.addColorStop(0.18, "rgba(140,225,255,0.45)");
    g.addColorStop(0.35, "rgba(220,245,255,0.65)");
    g.addColorStop(0.48, "rgba(90,170,230,0.16)");
    g.addColorStop(0.62, "rgba(165,235,255,0.58)");
    g.addColorStop(0.84, "rgba(120,205,255,0.35)");
    g.addColorStop(1.0, "rgba(110,200,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 32);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createBaySign(text, subtext, hexColor) {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 112;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "rgba(7, 16, 28, 0.9)";
    ctx.fillRect(0, 0, 512, 112);
    ctx.strokeStyle = hexColor;
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 504, 104);
    ctx.fillStyle = hexColor;
    ctx.fillRect(14, 14, 10, 84);
    ctx.fillRect(488, 14, 10, 84);
    ctx.textAlign = "center";
    ctx.font = "900 42px monospace";
    ctx.fillText(text, 256, 58);
    ctx.fillStyle = "#e6f6ff";
    ctx.globalAlpha = 0.84;
    ctx.font = "700 18px monospace";
    ctx.fillText(subtext, 256, 88);
    ctx.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // --- Deep-space starfield (700 crisp stars, zero fog) ---
  const starCount = 700;
  const starPositions = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  const starPalette = [
    new THREE.Color(0xffffff),
    new THREE.Color(0xbce7ff),
    new THREE.Color(0xffe6b8),
    new THREE.Color(0x9bd2ff),
  ];
  for (let i = 0; i < starCount; i += 1) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 0.88 + 0.08);
    const r = 96 + Math.random() * 14;
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi);
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 18;
    const col = starPalette[i % starPalette.length];
    const bright = .55 + Math.random() * .45;
    starColors[i * 3] = col.r * bright;
    starColors[i * 3 + 1] = col.g * bright;
    starColors[i * 3 + 2] = col.b * bright;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute("color", new THREE.BufferAttribute(starColors, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    size: .65,
    vertexColors: true,
    transparent: true,
    opacity: .92,
    depthWrite: false,
    fog: false,
  }));
  archGroup.add(stars);

  // --- Giant ringed orbital planet looming overhead behind the Auxiliary Platform ---
  const planetGroup = new THREE.Group();
  planetGroup.position.set(-22, 34, -84);
  archGroup.add(planetGroup);
  orbitalPlanet = new THREE.Mesh(
    new THREE.SphereGeometry(21, 32, 24),
    new THREE.MeshBasicMaterial({ map: createPlanetTexture(), fog: false })
  );
  planetGroup.add(orbitalPlanet);
  const planetHalo = new THREE.Mesh(
    new THREE.SphereGeometry(22.6, 28, 20),
    new THREE.MeshBasicMaterial({ color: 0x4cc9ff, transparent: true, opacity: .16, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
  );
  planetGroup.add(planetHalo);
  orbitalRing = new THREE.Mesh(
    new THREE.RingGeometry(26, 40, 64),
    new THREE.MeshBasicMaterial({ map: createPlanetRingTexture(), transparent: true, opacity: .82, side: THREE.DoubleSide, depthWrite: false, fog: false })
  );
  orbitalRing.rotation.set(Math.PI * .41, .18, -.22);
  planetGroup.add(orbitalRing);

  const steelMat = material(0x2e4152, .3, .88);
  const trimSteelMat = material(0x4e677d, .22, .94);
  const crateMat = material(0x324657, .42, .68);
  const cyanStripMat = new THREE.MeshBasicMaterial({ color: 0x43f4d0, transparent: true, opacity: .9 });
  const iceStripMat = new THREE.MeshBasicMaterial({ color: 0x8be2ff, transparent: true, opacity: .9 });
  const goldStripMat = new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: .9 });
  const redStripMat = new THREE.MeshBasicMaterial({ color: 0xff5a6a, transparent: true, opacity: .88 });
  const blueStripMat = new THREE.MeshBasicMaterial({ color: 0x5ca8ff, transparent: true, opacity: .86 });
  const violetStripMat = new THREE.MeshBasicMaterial({ color: 0xc292ff, transparent: true, opacity: .86 });
  const bayLightMat = new THREE.MeshBasicMaterial({ color: 0xe6faff, transparent: true, opacity: .92 });

  const northWallMat = new THREE.MeshStandardMaterial({ map: createTitaniumWallTexture("#43f4d0", 5), roughness: .32, metalness: .84 });
  const westWallMat = new THREE.MeshStandardMaterial({ map: createTitaniumWallTexture("#ffd76a", 3), roughness: .32, metalness: .84 });
  const eastWallMat = new THREE.MeshStandardMaterial({ map: createTitaniumWallTexture("#ff5a6a", 3), roughness: .32, metalness: .84 });

  const addArchBox = (w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(unitBoxGeometry, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    archGroup.add(m);
    return m;
  };
  const addFloorLine = (w, d, mat, x, z, y = .018) => {
    const m = new THREE.Mesh(unitBoxGeometry, mat);
    m.scale.set(w, .012, d);
    m.position.set(x, y, z);
    archGroup.add(m);
    return m;
  };
  const addCoolantPipe = (x, z, height, glowMat) => {
    const pipe = new THREE.Mesh(unitCylinderGeometry, trimSteelMat);
    pipe.scale.set(.105, height, .105);
    pipe.position.set(x, height * .5, z);
    archGroup.add(pipe);
    for (let y = 1.1; y < height - .4; y += 1.45) {
      const collar = new THREE.Mesh(unitCylinderGeometry, glowMat);
      collar.scale.set(.14, .08, .14);
      collar.position.set(x, y, z);
      archGroup.add(collar);
    }
  };
  const addVolumetricCone = (x, z, hexColor, radius = 2.8, height = 7.0) => {
    const mat = new THREE.MeshBasicMaterial({
      color: hexColor,
      transparent: true,
      opacity: .06,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 18, 1, true), mat);
    cone.position.set(x, height * .5, z);
    archGroup.add(cone);
    cyberCones.push({ mesh: cone, mat, base: .06, phase: Math.random() * Math.PI * 2 });
  };

  // --- Auxiliary Platform: sleek titanium hangar walls ---
  const northClad = new THREE.Mesh(new THREE.PlaneGeometry(31.4, 5.2), northWallMat);
  northClad.position.set(0, 2.6, -49.18);
  archGroup.add(northClad);
  const westClad = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 5.2), westWallMat);
  westClad.rotation.y = Math.PI / 2;
  westClad.position.set(-15.58, 2.6, -39.25);
  archGroup.add(westClad);
  const eastClad = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 5.2), eastWallMat);
  eastClad.rotation.y = -Math.PI / 2;
  eastClad.position.set(15.58, 2.6, -39.25);
  archGroup.add(eastClad);

  for (let x = -15; x <= 15; x += 5) {
    addArchBox(.46, 5.6, .34, steelMat, x, 2.8, -49.06);
    addArchBox(.08, 4.1, .08, iceStripMat, x, 2.7, -48.88);
  }
  addArchBox(31.4, .28, .3, trimSteelMat, 0, 5.25, -49.02);
  addArchBox(30.8, .08, .1, iceStripMat, 0, 5.06, -48.86);
  addCoolantPipe(-14.2, -48.7, 6.2, cyanStripMat);
  addCoolantPipe(14.2, -48.7, 6.2, cyanStripMat);
  addCoolantPipe(-15.1, -34.2, 6.2, goldStripMat);
  addCoolantPipe(-15.1, -43.8, 6.2, goldStripMat);
  addCoolantPipe(15.1, -34.2, 6.2, redStripMat);
  addCoolantPipe(15.1, -43.8, 6.2, redStripMat);

  // Backlit bay signs
  const tamingSign = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 1.85), new THREE.MeshBasicMaterial({ map: createBaySign("TAMING BAY", "CONTAINMENT UNITS 01–05", "#43f4d0"), transparent: true }));
  tamingSign.position.set(0, 6.1, -48.8);
  archGroup.add(tamingSign);
  const armorySign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.4), new THREE.MeshBasicMaterial({ map: createBaySign("ARMORY ROLL", "SLOT MACHINE · $1,500", "#ffd76a"), transparent: true }));
  armorySign.rotation.y = Math.PI / 2;
  armorySign.position.set(-15.42, 5.95, -39.0);
  archGroup.add(armorySign);
  const crushSign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.4), new THREE.MeshBasicMaterial({ map: createBaySign("DISMANTLER", "SCRAP RECOVERY CHUTE", "#ff5a6a"), transparent: true }));
  crushSign.rotation.y = -Math.PI / 2;
  crushSign.position.set(15.42, 5.95, -39.0);
  archGroup.add(crushSign);

  // Sleek open-top orbital arches (framing the giant ringed planet overhead!)
  for (const tz of [-34.2, -43.5]) {
    addArchBox(31.8, .34, .48, steelMat, 0, 7.25, tz);
    addArchBox(24.0, .09, .14, bayLightMat, 0, 7.04, tz);
    for (const sx of [-15.5, 15.5]) {
      addArchBox(.52, 7.4, .52, steelMat, sx, 3.7, tz);
      addArchBox(2.2, .22, .26, trimSteelMat, sx + (sx < 0 ? 1.0 : -1.0), 6.45, tz, 0, 0, sx < 0 ? .58 : -.58);
    }
  }
  addVolumetricCone(-13.2, -39.0, 0xffd76a, 2.7, 7.1);
  addVolumetricCone(12.8, -39.0, 0xff5a6a, 3.0, 7.1);
  addVolumetricCone(0, -46.2, 0x43f4d0, 4.4, 7.1);

  // Crisp neon floor zones & guidance lanes
  addFloorLine(25.2, .16, cyanStripMat, 0, -44.2);
  addFloorLine(25.2, .08, iceStripMat, 0, -43.75);
  addFloorLine(4.6, .11, goldStripMat, -13.1, -36.4);
  addFloorLine(4.6, .11, goldStripMat, -13.1, -41.6);
  addFloorLine(.11, 5.3, goldStripMat, -10.8, -39.0);
  addFloorLine(.11, 5.3, goldStripMat, -15.4, -39.0);
  for (let gx = -9.6; gx <= -2.4; gx += 1.8) addFloorLine(.95, .12, goldStripMat, gx, -39.0);
  addFloorLine(5.4, .11, redStripMat, 12.9, -36.2);
  addFloorLine(5.4, .11, redStripMat, 12.9, -41.8);
  addFloorLine(.11, 5.7, redStripMat, 10.2, -39.0);
  addFloorLine(.11, 5.7, redStripMat, 15.5, -39.0);
  for (let rx = 2.4; rx <= 9.2; rx += 1.7) addFloorLine(.95, .12, redStripMat, rx, -39.0);

  // Non-blocking titanium corner crates & bridge bollards
  for (const [cx, cz, cw, ch, cd] of [
    [-14.5, -31.2, 1.15, .92, 1.15],
    [-14.4, -32.4, .85, .65, .85],
    [14.5, -31.2, 1.15, .95, 1.15],
    [14.4, -32.5, .85, .62, .85],
    [-14.5, -47.8, 1.0, .82, 1.0],
    [14.5, -47.8, 1.0, .82, 1.0],
  ]) {
    addArchBox(cw, ch, cd, crateMat, cx, ch * .5, cz);
    addArchBox(cw * 1.05, .06, cd * 1.05, trimSteelMat, cx, ch * .86, cz);
  }
  for (const bx of [-10.35, -6.15, 6.15, 10.35]) {
    addArchBox(.22, .96, .22, steelMat, bx, .48, -29.35);
    addArchBox(.26, .1, .26, iceStripMat, bx, .88, -29.35);
  }

  // --- Main Arena: central orbital seal, bridge portals, sector ribs ---
  for (const [rIn, rOut, rMat] of [[3.2, 3.45, cyanStripMat], [4.75, 4.92, iceStripMat], [6.2, 6.32, blueStripMat]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, 48), rMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = .022;
    archGroup.add(ring);
  }
  for (const [bx, pMat] of [[-8.25, cyanStripMat], [8.25, iceStripMat]]) {
    addArchBox(5.2, .46, .62, trimSteelMat, bx, 4.2, -24.75);
    addArchBox(4.3, .11, .16, pMat, bx, 3.92, -24.5);
    for (const sx of [-2.35, 2.35]) {
      addArchBox(.44, 4.35, .56, steelMat, bx + sx, 2.17, -24.75);
      addArchBox(.1, 3.6, .1, pMat, bx + sx, 2.0, -24.44);
    }
  }
  for (let z = -16; z <= 16; z += 8) {
    addArchBox(.32, 4.8, .5, steelMat, 24.42, 2.4, z);
    addArchBox(.08, 3.8, .1, iceStripMat, 24.22, 2.45, z);
    addArchBox(.32, 4.8, .5, steelMat, -24.42, 2.4, z);
    addArchBox(.08, 3.8, .1, violetStripMat, -24.22, 2.45, z);
  }
  for (let x = -16; x <= 16; x += 8) {
    addArchBox(.5, 4.8, .32, steelMat, x, 2.4, 24.42);
    addArchBox(.1, 3.8, .08, blueStripMat, x, 2.45, 24.22);
  }
  for (const [tx, tz, tMat] of [
    [-20, -20, cyanStripMat],
    [20, -20, iceStripMat],
    [-20, 20, violetStripMat],
    [20, 20, blueStripMat],
  ]) {
    addArchBox(.18, 7.0, .18, tMat, tx + (tx < 0 ? .52 : -.52), 3.6, tz + (tz < 0 ? .52 : -.52));
  }

  // --- Distant orbital station wings, solar arrays, and navigation beacons ---
  const solarMat = new THREE.MeshBasicMaterial({ color: 0x164468, transparent: true, opacity: .85, fog: false });
  const beaconGeo = new THREE.SphereGeometry(.42, 8, 8);
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2 + .25;
    const dist = 58 + (i % 2) * 10;
    const ox = Math.cos(angle) * dist;
    const oz = Math.sin(angle) * dist - 14;
    const oy = 6 + (i % 3) * 5;
    // Sleek titanium pylon + solar wing fins
    const pylon = new THREE.Mesh(unitBoxGeometry, trimSteelMat);
    pylon.scale.set(1.2, 22, 1.2);
    pylon.position.set(ox, oy - 6, oz);
    archGroup.add(pylon);
    const wing = new THREE.Mesh(unitBoxGeometry, solarMat);
    wing.scale.set(14, 3.6, .25);
    wing.position.set(ox, oy + 2, oz);
    wing.rotation.y = -angle;
    archGroup.add(wing);
    const bMat = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x43f4d0 : 0x8be2ff, transparent: true, opacity: .9, fog: false });
    const beacon = new THREE.Mesh(beaconGeo, bMat);
    beacon.position.set(ox, oy + 5.6, oz);
    archGroup.add(beacon);
    cyberBeacons.push({ mat: bMat, phase: i * 1.1 });
  }
}

// Towers, overhead crossbeams and signal lights.
for (const x of [-20, 20]) {
  for (const z of [-20, 20]) {
    addBox(x, 4, z, 1, 8, 1, 0x273b40, true, orbitalEnvGroup, orbitalObstacles);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(.14, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0x43f4d0 })
    );
    bulb.position.set(x,7.7,z);
    orbitalEnvGroup.add(bulb);
  }
}
addBox(0, 6.5, -18, 12, .35, .35, 0x354a4e, false, orbitalEnvGroup, orbitalObstacles);
addBox(0, 6.5, 18, 12, .35, .35, 0x354a4e, false, orbitalEnvGroup, orbitalObstacles);

// Layered perimeter panels make the arena read as a fortified outpost instead of a plain box.
for(let coordinate=-20;coordinate<=20;coordinate+=5){
  for(const side of [-1,1]){
    if(side>0||Math.abs(Math.abs(coordinate)-10)>2.6)addBox(coordinate,2.4,side*24.42,4.35,3.7,.12,coordinate%10===0?0x29434a:0x22363d,false,orbitalEnvGroup,orbitalObstacles);
    addBox(side*24.42,2.4,coordinate,.12,3.7,4.35,coordinate%10===0?0x29434a:0x22363d,false,orbitalEnvGroup,orbitalObstacles);
    if(side>0||Math.abs(Math.abs(coordinate)-10)>2.6)addStrip(coordinate,side*23.82,2.5,.055,side>0?0x43f4d0:0xff8b3d,orbitalEnvGroup);
    addStrip(side*23.82,coordinate,.055,2.5,side>0?0x4e8fff:0xff526e,orbitalEnvGroup);
  }
}

// =========================================================================
// TROPICAL BEACH OUTPOST MAP (AAA Coastal Paradise — mobile/laptop friendly)
// =========================================================================
function createBeachSandMaps() {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = S; c.height = S;
  const ctx = c.getContext("2d");

  const b = document.createElement("canvas");
  b.width = S; b.height = S;
  const bCtx = b.getContext("2d");

  // 100% SEAMLESS uniform warm coral-gold base (ZERO linear gradient seams!)
  ctx.fillStyle = "#e6ca94";
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, S, S);

  // Helper to paint wrapped radial blobs seamlessly across all 4 edges
  const drawWrappedBlob = (targetCtx, x, y, r, colorInner) => {
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        const cx = x + ox, cy = y + oy;
        if (cx + r < 0 || cx - r > S || cy + r < 0 || cy - r > S) continue;
        const rg = targetCtx.createRadialGradient(cx, cy, 4, cx, cy, r);
        rg.addColorStop(0, colorInner);
        rg.addColorStop(1, "rgba(0,0,0,0)");
        targetCtx.fillStyle = rg;
        targetCtx.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
    }
  };

  for (let i = 0; i < 28; i += 1) {
    const px = (i * 197 + 37) % S;
    const py = (i * 251 + 73) % S;
    const rad = 52 + (i % 5) * 18;
    drawWrappedBlob(ctx, px, py, rad, i % 2 === 0 ? "rgba(255,246,220,0.16)" : "rgba(184,142,84,0.14)");
    drawWrappedBlob(bCtx, px, py, rad, i % 2 === 0 ? "rgba(190,190,190,0.18)" : "rgba(75,75,75,0.18)");
  }

  // Mathematically periodic seamless wind-sculpted sand ripples (exact 2*PI multiples!)
  const TAU = Math.PI * 2;
  const rows = 32;
  for (let r = 0; r < rows; r += 1) {
    const baseY = (r / rows) * S;
    const drawWave = (targetCtx, yOff, stroke, lw) => {
      targetCtx.strokeStyle = stroke;
      targetCtx.lineWidth = lw;
      for (const wrapY of [-S, 0, S]) {
        targetCtx.beginPath();
        for (let xi = 0; xi <= 64; xi += 1) {
          const u = xi / 64;
          const x = u * S;
          const wy = baseY + wrapY + yOff
            + Math.sin(u * TAU * 2 + (r / rows) * TAU) * 3.4
            + Math.cos(u * TAU * 4 - (r / rows) * TAU * 2) * 1.4;
          if (xi === 0) targetCtx.moveTo(x, wy);
          else targetCtx.lineTo(x, wy);
        }
        targetCtx.stroke();
      }
    };
    drawWave(ctx, 0, "rgba(166, 124, 68, 0.16)", 2.2);
    drawWave(ctx, -2.1, "rgba(255, 248, 226, 0.17)", 1.5);
    drawWave(bCtx, 0, "rgba(58, 58, 58, 0.36)", 2.8);
    drawWave(bCtx, -2.1, "rgba(210, 210, 210, 0.36)", 2.1);
  }

  // Fine mineral sand grains & tiny quartz sparkles (deterministic, seamless)
  for (let i = 0; i < 4800; i += 1) {
    const gx = (i * 97 + (i % 13) * 19) % S;
    const gy = (i * 151 + (i % 11) * 29) % S;
    const kind = i % 9;
    ctx.fillStyle = kind === 0 ? "rgba(255,252,240,0.44)"
      : kind === 1 || kind === 2 ? "rgba(146,108,58,0.2)"
        : "rgba(218,184,128,0.22)";
    ctx.fillRect(gx, gy, 1.5, 1.5);
    bCtx.fillStyle = kind === 0 ? "rgba(235,235,235,0.35)" : "rgba(92,92,92,0.25)";
    bCtx.fillRect(gx, gy, 1.5, 1.5);
  }

  const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 6);
  map.anisotropy = aniso;

  const bump = new THREE.CanvasTexture(b);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(6, 6);
  bump.anisotropy = aniso;
  return { map, bump };
}

const beachSandMaps = createBeachSandMaps();
const beachSandMaterial = new THREE.MeshStandardMaterial({
  map: beachSandMaps.map,
  bumpMap: beachSandMaps.bump,
  bumpScale: .09,
  roughness: .92,
  metalness: .02,
});
let beachOceanUniforms = null;
const beachGateDecos = [];

(function buildTropicalBeachMap() {
  const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  // 1. Procedural weathered driftwood plank texture + bump
  const makeWoodPlankMaps = () => {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 512;
    const ctx = c.getContext("2d");
    const b = document.createElement("canvas");
    b.width = 512; b.height = 512;
    const bCtx = b.getContext("2d");
    ctx.fillStyle = "#825b3b";
    ctx.fillRect(0, 0, 512, 512);
    bCtx.fillStyle = "#888888";
    bCtx.fillRect(0, 0, 512, 512);
    const plankColors = ["#946a46", "#835c3b", "#9e734e", "#795436", "#8c6342"];
    for (let row = 0; row < 12; row += 1) {
      const y = row * (512 / 12);
      const h = 512 / 12;
      ctx.fillStyle = plankColors[row % plankColors.length];
      ctx.fillRect(0, y + 2, 512, h - 3);
      for (let g = 0; g < 10; g += 1) {
        const gy = y + 4 + g * ((h - 8) / 10);
        ctx.strokeStyle = g % 2 === 0 ? "rgba(52,30,14,0.16)" : "rgba(255,228,192,0.1)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(170, gy + Math.sin(row + g) * 2.5, 340, gy - Math.cos(row + g) * 2.5, 512, gy);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(28,16,8,0.68)";
      ctx.fillRect(0, y, 512, 2.5);
      bCtx.fillStyle = "#1a1a1a";
      bCtx.fillRect(0, y, 512, 3);
      const jointX = ((row * 179 + 64) % 440) + 36;
      ctx.fillRect(jointX, y, 2.5, h);
      bCtx.fillRect(jointX, y, 3, h);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(4, 3);
    map.anisotropy = aniso;
    const bump = new THREE.CanvasTexture(b);
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(4, 3);
    return { map, bump };
  };

  // 2. Soft sunlit sunset glow sprite texture (ZERO concentric rings!)
  const makeSunGlowTex = () => {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 256;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 126);
    g.addColorStop(0.0, "rgba(255, 253, 236, 1.0)");
    g.addColorStop(0.16, "rgba(255, 242, 194, 0.96)");
    g.addColorStop(0.32, "rgba(255, 206, 128, 0.62)");
    g.addColorStop(0.58, "rgba(255, 148, 86, 0.24)");
    g.addColorStop(0.82, "rgba(255, 118, 76, 0.06)");
    g.addColorStop(1.0, "rgba(255, 118, 76, 0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // 3. Layered backlit tropical sunset cumulus cloud sprites (flat sunset-lit bases + sculpted billowing puffs!)
  const makeCloudTex = (variant = 0) => {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 192;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 512, 192);
    const sets = [
      // Wide majestic tropical cumulus bank
      [
        [108, 128, 66, 26, "rgba(255,168,126,0.58)"],
        [205, 130, 96, 30, "rgba(255,158,118,0.66)"],
        [318, 128, 92, 28, "rgba(255,166,126,0.62)"],
        [412, 130, 58, 22, "rgba(255,176,138,0.5)"],
        [148, 108, 64, 38, "rgba(232,202,212,0.52)"],
        [248, 102, 82, 46, "rgba(238,214,222,0.56)"],
        [346, 110, 68, 38, "rgba(232,204,214,0.5)"],
        [168, 88, 54, 38, "rgba(255,244,230,0.88)"],
        [232, 68, 68, 48, "rgba(255,252,245,0.94)"],
        [296, 76, 62, 42, "rgba(255,248,238,0.9)"],
        [356, 94, 48, 32, "rgba(255,240,224,0.82)"],
        [118, 106, 44, 24, "rgba(255,234,212,0.78)"],
      ],
      // Sweeping trade-wind stratus & twin puffs
      [
        [130, 126, 84, 24, "rgba(255,172,130,0.56)"],
        [260, 124, 118, 26, "rgba(255,160,120,0.64)"],
        [384, 126, 78, 22, "rgba(255,174,134,0.52)"],
        [192, 98, 68, 38, "rgba(244,220,222,0.54)"],
        [314, 102, 74, 36, "rgba(242,216,220,0.5)"],
        [204, 78, 58, 38, "rgba(255,250,242,0.92)"],
        [268, 86, 56, 34, "rgba(255,244,232,0.88)"],
        [334, 82, 54, 36, "rgba(255,248,238,0.86)"],
      ],
      // Compact golden-hour cumulus tuft
      [
        [180, 124, 74, 24, "rgba(255,170,128,0.55)"],
        [278, 124, 88, 26, "rgba(255,162,122,0.62)"],
        [360, 126, 62, 22, "rgba(255,176,136,0.48)"],
        [234, 96, 66, 40, "rgba(242,218,224,0.52)"],
        [252, 74, 60, 42, "rgba(255,252,245,0.94)"],
        [312, 86, 54, 34, "rgba(255,244,232,0.86)"],
        [192, 96, 46, 28, "rgba(255,238,220,0.82)"],
      ],
    ];
    for (const [x, y, rx, ry, col] of sets[variant % sets.length]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, -rx * .1, rx * .18, 0, 0, rx);
      g.addColorStop(0, col);
      g.addColorStop(0.68, col.replace(/[\d.]+\)$/, "0.52)"));
      g.addColorStop(0.88, col.replace(/[\d.]+\)$/, "0.14)"));
      g.addColorStop(1, "rgba(255,240,225,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Crisp flat cloud underside trim so clouds sit naturally over the horizon
    ctx.globalCompositeOperation = "destination-in";
    const mask = ctx.createLinearGradient(0, 20, 0, 154);
    mask.addColorStop(0, "rgba(0,0,0,1)");
    mask.addColorStop(0.76, "rgba(0,0,0,1)");
    mask.addColorStop(0.92, "rgba(0,0,0,0.45)");
    mask.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, 512, 192);
    ctx.globalCompositeOperation = "source-over";
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // 4. Authentic matte coastal limestone / granite stone texture (fine mineral grain & hairline fissures — ZERO spots!)
  const makeRockTex = (baseHex, veinHex, lightHex) => {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 256;
    const ctx = c.getContext("2d");
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    // Soft seamless broad mineral mottling
    for (let i = 0; i < 36; i += 1) {
      const x = (i * 97 + 23) % 256;
      const y = (i * 149 + 53) % 256;
      const r = 34 + (i % 4) * 14;
      for (const ox of [-256, 0, 256]) {
        for (const oy of [-256, 0, 256]) {
          const cx = x + ox, cy = y + oy;
          if (cx + r < 0 || cx - r > 256 || cy + r < 0 || cy - r > 256) continue;
          const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
          rg.addColorStop(0, i % 2 === 0 ? lightHex : veinHex);
          rg.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = rg;
          ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
        }
      }
    }
    // Fine natural weathered rock fractures & strata cracks
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 28; k += 1) {
      let sx = (k * 71 + 11) % 256;
      let sy = (k * 103 + 17) % 256;
      ctx.strokeStyle = k % 3 === 0 ? "rgba(74,66,56,0.22)" : "rgba(255,248,236,0.14)";
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      for (let seg = 0; seg < 4; seg += 1) {
        sx += 14 + ((k + seg) % 3) * 8;
        sy += (((k * 5 + seg * 7) % 9) - 4) * 3.5;
        ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }
    // Fine matte stone grit
    for (let i = 0; i < 3200; i += 1) {
      ctx.fillStyle = i % 3 === 0 ? "rgba(68,60,50,0.12)" : "rgba(255,250,240,0.11)";
      ctx.fillRect((i * 73 + (i % 7) * 13) % 256, (i * 137 + (i % 11) * 17) % 256, 1.5, 1.5);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    return tex;
  };

  // Tropical hibiscus & broad-leaf coastal fern foliage cutout texture
  const makeTropicalBushTex = () => {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 256;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 256, 256);
    // Arching lush tropical broad leaves fanning out from base
    for (let i = 0; i < 14; i += 1) {
      const t = i / 13;
      const ang = -1.18 + t * 2.36;
      const len = 124 + (i % 3) * 28;
      const w = 18 + (i % 3) * 5;
      const ex = 128 + Math.sin(ang) * len;
      const ey = 248 - Math.cos(ang) * len;
      const cx = 128 + Math.sin(ang) * len * .55;
      const cy = 248 - Math.cos(ang) * len * .62 - 14;
      const lg = ctx.createLinearGradient(128, 248, ex, ey);
      lg.addColorStop(0, "#1c5426");
      lg.addColorStop(0.55, i % 2 === 0 ? "#2e7f34" : "#3b963d");
      lg.addColorStop(1, "#72be49");
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(128, 252);
      ctx.quadraticCurveTo(cx - Math.cos(ang) * w, cy - Math.sin(ang) * w, ex, ey);
      ctx.quadraticCurveTo(cx + Math.cos(ang) * w, cy + Math.sin(ang) * w, 128, 252);
      ctx.closePath();
      ctx.fill();
      // Leaf center vein
      ctx.strokeStyle = "rgba(180,230,118,0.4)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(128, 248);
      ctx.quadraticCurveTo(cx, cy, ex, ey);
      ctx.stroke();
    }
    // Delicate 5-petal tropical hibiscus blooms tucked among leaves
    for (const [fx, fy, petalCol, centerCol] of [
      [88, 134, "#ff5872", "#ffe066"],
      [164, 126, "#ff7854", "#fff08a"],
      [128, 102, "#ffcf48", "#ff6a42"],
    ]) {
      ctx.fillStyle = petalCol;
      for (let p = 0; p < 5; p += 1) {
        const pa = (p / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(pa) * 9, fy + Math.sin(pa) * 9, 8.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = centerCol;
      ctx.beginPath();
      ctx.arc(fx, fy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // White coastal beach-shack clapboard wood siding texture for the watchtower cabin
  const makeClapboardTex = () => {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 256;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#f4ebda";
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 22) {
      const g = ctx.createLinearGradient(0, y, 0, y + 22);
      g.addColorStop(0, "#faf4e8");
      g.addColorStop(0.84, "#ebe0ca");
      g.addColorStop(1, "#c8b89c");
      ctx.fillStyle = g;
      ctx.fillRect(0, y, 256, 21);
      ctx.fillStyle = "rgba(85,68,48,0.34)";
      ctx.fillRect(0, y + 20, 256, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  };

  // 5. Ringed coconut palm bark texture
  const makePalmBarkTex = () => {
    const c = document.createElement("canvas");
    c.width = 128; c.height = 256;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#7a5b40";
    ctx.fillRect(0, 0, 128, 256);
    for (let y = 0; y < 256; y += 14) {
      ctx.fillStyle = "rgba(44,28,16,0.48)";
      ctx.fillRect(0, y, 128, 4);
      ctx.fillStyle = "rgba(196,162,126,0.28)";
      ctx.fillRect(0, y + 4, 128, 3);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 2);
    return tex;
  };

  // 6. Feathered tropical palm frond alpha-cutout texture
  const makePalmFrondTex = () => {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 512;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 256, 512);
    const stemGrad = ctx.createLinearGradient(0, 512, 0, 0);
    stemGrad.addColorStop(0, "#4e7426");
    stemGrad.addColorStop(0.6, "#74ac36");
    stemGrad.addColorStop(1, "#a2d44e");
    ctx.strokeStyle = stemGrad;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(128, 512);
    ctx.lineTo(128, 10);
    ctx.stroke();
    for (let i = 1; i < 28; i += 1) {
      const t = (i - 1) / 26;
      const y = 478 - t * 452;
      const envelope = Math.sin(Math.pow(t, .72) * Math.PI);
      const len = 24 + envelope * 102;
      const width = 5.5 + envelope * 4.6;
      const droop = (1 - t) * 12 + 20;
      const col = i % 3 === 0 ? "#38943e" : i % 3 === 1 ? "#48ad49" : "#5dc24e";
      const tipCol = "#9ce05a";
      for (const side of [-1, 1]) {
        const lg = ctx.createLinearGradient(128, y, 128 + side * len, y - droop);
        lg.addColorStop(0, col);
        lg.addColorStop(1, tipCol);
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(128, y + width * .4);
        ctx.quadraticCurveTo(128 + side * len * .55, y - droop * .7 - width * .4, 128 + side * len, y - droop);
        ctx.quadraticCurveTo(128 + side * len * .5, y - droop * .35 + width * .55, 128, y - width * .35);
        ctx.closePath();
        ctx.fill();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = aniso;
    return tex;
  };

  // 7. Coastal sea-grass & tropical fern alpha-cutout texture
  const makeSeaGrassTex = () => {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 256;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 16; i += 1) {
      const bx = 42 + (i / 15) * 172;
      const lean = (i - 7.5) * 14 + Math.sin(i * 2.1) * 14;
      const h = 128 + (i % 4) * 30;
      const g = ctx.createLinearGradient(bx, 256, bx + lean, 256 - h);
      g.addColorStop(0, "#2f642f");
      g.addColorStop(0.55, "#4d943c");
      g.addColorStop(1, "#acc758");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(bx - 6.5, 256);
      ctx.quadraticCurveTo(bx + lean * .4 - 4, 256 - h * .55, bx + lean, 256 - h);
      ctx.quadraticCurveTo(bx + lean * .4 + 5, 256 - h * .55, bx + 6.5, 256);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // 8. Rich golden honey-palm thatch roof texture
  const makeThatchTex = () => {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 256;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#c29448";
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 26) {
      ctx.fillStyle = "rgba(86,54,18,0.38)";
      ctx.fillRect(0, y, 256, 5);
      ctx.fillStyle = "rgba(246,214,136,0.22)";
      ctx.fillRect(0, y + 5, 256, 3);
    }
    for (let i = 0; i < 880; i += 1) {
      const x = (i * 53) % 256;
      const y = (i * 89) % 256;
      ctx.strokeStyle = i % 3 === 0 ? "#ebd088" : i % 2 === 0 ? "#9c7030" : "#d4aa5a";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (i % 5 - 2) * 2.2, y + 18 + (i % 10));
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(7, 2);
    return tex;
  };

  // Warm additive halo sprite for tiki torches, campfire & pier lanterns
  const makeWarmGlowTex = (inner = "rgba(255,244,196,0.95)", mid = "rgba(255,156,58,0.42)") => {
    const c = document.createElement("canvas");
    c.width = 128; c.height = 128;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, inner);
    g.addColorStop(0.36, mid);
    g.addColorStop(1, "rgba(255,120,30,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // 9. Woven burlap sandbag & striped beach umbrella textures
  const makeBurlapTex = () => {
    const c = document.createElement("canvas");
    c.width = 128; c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#c8b082";
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = "rgba(112,88,54,0.24)";
    ctx.lineWidth = 1;
    for (let p = 0; p < 128; p += 5) {
      ctx.beginPath();
      ctx.moveTo(p, 0); ctx.lineTo(p, 128);
      ctx.moveTo(0, p); ctx.lineTo(128, p);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    return tex;
  };
  const makeUmbrellaTex = (c1, c2) => {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 64;
    const ctx = c.getContext("2d");
    for (let i = 0; i < 12; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? c1 : c2;
      ctx.fillRect(i * (256 / 12), 0, 256 / 12 + 1, 56);
    }
    ctx.fillStyle = "rgba(0,0,0,0.16)";
    ctx.fillRect(0, 54, 256, 10);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // Indexed smooth sculpted coastal limestone/granite rock (deep flared base extending underground — ZERO floating!)
  const createCoastalRockGeo = (seed) => {
    const g = new THREE.SphereGeometry(1, 22, 16);
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const colLow = new THREE.Color(0xe5d3b0);     // sand-dusted base blending into the beach
    const colStone = new THREE.Color(0xc2b7a6);   // sun-bleached coastal granite/limestone
    const colCrevice = new THREE.Color(0x989083); // cool weathered stone cleavage
    const colMoss = new THREE.Color(0xadb58f);    // subtle sunlit coastal lichen/moss crown
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const ang = Math.atan2(z, x);
      const ridge = 1 - Math.abs(Math.sin(ang * 2.0 + y * 2.4 + seed));
      const shelf = Math.sin(y * 5.2 + x * 1.4 + seed) * 0.06;
      const disp = Math.sin(x * 2.5 + seed) * Math.cos(z * 2.3 - seed) * 0.18
                 + (ridge - 0.5) * 0.16
                 + shelf;
      // Flare outward slightly toward the lower base so boulder anchors deeply & naturally into beach sand
      const baseFlare = 1 + Math.max(0, -y) * 0.22;
      const s = (1 + disp) * baseFlare;
      const rawY = y > 0.72 ? 0.72 + (y - 0.72) * 0.45 : y;
      const ny = rawY * (1 + disp * 0.75) * 0.92;
      pos.setXYZ(i, x * s, ny, z * s);
      const h = THREE.MathUtils.clamp((ny + 0.12) / 0.98, 0, 1);
      if (h < 0.34) tmp.lerpColors(colLow, colStone, h / 0.34);
      else tmp.lerpColors(colStone, colMoss, Math.min(.7, (h - 0.34) / 0.95));
      tmp.lerp(colCrevice, (1 - ridge) * 0.3);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  };

  // Dramatic multi-peak Pacific volcanic island (ridged canyons, basalt cliffs, emerald jungle & sandy cove!)
  const createVolcanicIslandGeo = (radius, height, seed) => {
    const g = new THREE.PlaneGeometry(radius * 2.4, radius * 2.4, 44, 44);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const colBeach = new THREE.Color(0xe6ca96);
    const colDeepJungle = new THREE.Color(0x1f5246);
    const colSunJungle = new THREE.Color(0x3f7856);
    const colBasalt = new THREE.Color(0x4b585f);
    const colMist = new THREE.Color(0x88a8b2);
    const tmp = new THREE.Color();
    // Secondary shoulder peak offset so silhouette looks like Bora Bora / Kauai, never a single cone!
    const secX = Math.cos(seed * 1.7) * radius * .44;
    const secZ = Math.sin(seed * 1.7) * radius * .36;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i), z = pos.getZ(i);
      const r1 = Math.hypot(x, z) / radius;
      const r2 = Math.hypot(x - secX, z - secZ) / (radius * .66);
      const ang = Math.atan2(z, x);
      // Sharp eroded volcanic mountain ridges radiating down the flanks
      const canyon = (1 - Math.abs(Math.sin(ang * 5 + seed + r1 * 2.2))) * .24
                   + (1 - Math.abs(Math.cos(ang * 8 - seed * 1.3 - r1 * 1.8))) * .12;
      const h1 = Math.pow(Math.max(0, 1 - (r1 / (1 + canyon * .65)) ** 2), 1.65) * height;
      const h2 = Math.pow(Math.max(0, 1 - r2 * r2), 1.55) * (height * .62);
      const crag = Math.sin(x * .24 + seed) * Math.cos(z * .26 - seed) * 1.35;
      const peak = Math.max(h1, h2) + (Math.max(h1, h2) > 1.2 ? canyon * height * .26 + crag * (Math.max(h1, h2) / height) : 0);
      const y = peak <= .05 ? -1.4 : peak - 0.35;
      pos.setY(i, y);

      if (y < 0.75) {
        tmp.copy(colBeach);
      } else {
        const elev = THREE.MathUtils.clamp((y - 0.75) / (height * .92), 0, 1);
        const sunSide = THREE.MathUtils.clamp((x * .5 - z * .85) / (radius * 1.1) + .45, 0, 1);
        tmp.lerpColors(colDeepJungle, colSunJungle, sunSide * .78);
        // Steep high volcanic rock ridges
        if (elev > 0.45 && canyon > 0.16) {
          tmp.lerp(colBasalt, Math.min(.72, (elev - 0.45) * 1.3));
        }
        // Soft atmospheric tropical haze toward the summit
        tmp.lerp(colMist, Math.pow(elev, 1.8) * 0.45);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  };

  // True curved palm-frond blade mesh (clamped t in [0,1] so Math.pow never produces NaN normals at the crown!)
  const createCurvedFrondGeo = () => {
    const g = new THREE.PlaneGeometry(1.9, 4.3, 4, 10);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      const t = THREE.MathUtils.clamp((ly + 2.15) / 4.3, 0, 1);
      const zOut = t * 4.05;
      const archY = Math.sin(t * Math.PI * .76) * .98 - Math.pow(t, 2.2) * 1.42;
      const vFold = -Math.abs(lx) * (.18 + t * .15);
      pos.setXYZ(i, lx * (1 - t * .18), archY + vFold, zOut);
    }
    g.computeVertexNormals();
    return g;
  };

  // --- AAA ANIMATED TROPICAL OCEAN SHADER (Dynamic Day/Sunset/Night lighting, non-grid waves & curving surf) ---
  beachOceanUniforms = {
    uTime: { value: 0 },
    uFogColor: { value: new THREE.Color(0x88cde0) },
    uSunPos: { value: new THREE.Vector3(36, 48, -76) },
    uSkyReflLow: { value: new THREE.Color(0x66c4e6) },
    uSkyReflHigh: { value: new THREE.Color(0xdcf5ff) },
    uSpecColor: { value: new THREE.Color(0xfff6dc) },
    uDayFactor: { value: 1.0 },
  };
  const oceanGeo = new THREE.PlaneGeometry(300, 300, 64, 64);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanShaderMat = new THREE.ShaderMaterial({
    uniforms: beachOceanUniforms,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float d = length(wp.xz - vec2(0.0, -6.0));
        float swell = sin(wp.x * 0.11 + wp.z * 0.14 - uTime * 1.15) * 0.10
                    + cos(wp.x * 0.19 - wp.z * 0.13 + uTime * 1.42) * 0.05;
        wp.y += swell * smoothstep(30.0, 48.0, d);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform vec3 uSunPos;
      uniform vec3 uSkyReflLow;
      uniform vec3 uSkyReflHigh;
      uniform vec3 uSpecColor;
      uniform float uDayFactor;
      varying vec3 vWorldPos;
      void main() {
        vec2 p = vWorldPos.xz;
        // Organic rounded beach perimeter aligned cleanly to islandSkirt waterline
        vec2 q = abs(p - vec2(0.0, -6.0)) - vec2(28.5, 32.5);
        float boxDist = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
        float shoreWobble = sin(p.x * 0.11) * 2.1 + cos(p.y * 0.12) * 1.9 + sin((p.x - p.y) * 0.21) * 0.7;
        float shoreDist = boxDist + shoreWobble;
        float radDist = length(p - vec2(0.0, -6.0));
        vec3 viewDir = normalize(cameraPosition - vWorldPos);

        // Domain-warped non-orthogonal 5-octave ocean waves (ZERO waffle/grid repetition!)
        float w0 = sin(dot(p, vec2(0.36, 0.19)) + uTime * 1.15);
        float w1 = cos(dot(p, vec2(-0.18, 0.49)) - uTime * 1.38);
        vec2 wp = p + vec2(w0 * 0.65, w1 * 0.65);
        float w2 = sin(dot(wp, vec2(0.79, -0.58)) - uTime * 1.95);
        float w3 = cos(dot(wp, vec2(-1.24, -0.66)) + uTime * 2.45);
        float w4 = sin(dot(wp, vec2(0.51, 1.88)) + uTime * 2.95);
        vec3 N = normalize(vec3(
          (w0 * 0.32 + w2 * 0.34 + w3 * 0.22 + w4 * 0.12) * 0.11,
          1.0,
          (w1 * 0.32 - w2 * 0.28 + w3 * 0.24 + w4 * 0.16) * 0.11
        ));

        // Tropical emerald-turquoise lagoon in daylight -> moonlit sapphire-teal at night
        float depthT = smoothstep(0.0, 44.0, max(0.0, shoreDist));
        vec3 shallowCol = mix(vec3(0.04, 0.22, 0.32), vec3(0.14, 0.82, 0.80), uDayFactor);
        vec3 midCol = mix(vec3(0.02, 0.11, 0.24), vec3(0.05, 0.54, 0.70), uDayFactor);
        vec3 deepCol = mix(vec3(0.01, 0.05, 0.14), vec3(0.02, 0.25, 0.48), uDayFactor);
        vec3 waterCol = mix(shallowCol, midCol, smoothstep(0.0, 0.44, depthT));
        waterCol = mix(waterCol, deepCol, smoothstep(0.38, 1.0, depthT));

        // Organic sunlit caustics in day, soft bioluminescent shimmer at night
        float caustic = pow(max(0.0, 0.5 + 0.32 * w2 + 0.26 * w3 + 0.22 * w4), 3.6);
        waterCol += mix(vec3(0.05, 0.14, 0.20), vec3(0.16, 0.34, 0.30), uDayFactor) * caustic * (1.0 - depthT) * 0.44;

        // Physically grounded Fresnel sky reflection synced with Day/Sunset/Night sky
        float fresnel = pow(1.0 - max(dot(viewDir, N), 0.0), 3.6);
        vec3 skyRefl = mix(uSkyReflLow, uSkyReflHigh, smoothstep(0.05, 0.85, -viewDir.z));
        vec3 col = mix(waterCol, skyRefl, clamp(fresnel * 0.56 + 0.05, 0.0, 0.68));

        // Dynamic sun-path golden glitter during day/sunset OR silver moon-path shimmer at night
        vec3 celestialDir = normalize(uSunPos - vWorldPos);
        vec3 H = normalize(celestialDir + viewDir);
        float specTight = pow(max(dot(N, H), 0.0), 115.0);
        float specMed = pow(max(dot(N, H), 0.0), 22.0);
        col += uSpecColor * (specTight * 1.55 + specMed * 0.25);

        // Soft organic foaming surf lace gently rolling onto the sandy shoreline
        float foamWave = sin(shoreDist * 0.95 - uTime * 2.1 + w2 * 0.9 + w3 * 0.4);
        float nearShore = smoothstep(8.5, 0.0, shoreDist) * smoothstep(-4.5, 0.6, shoreDist);
        float lace = nearShore * smoothstep(0.55, 0.96, foamWave) * (0.68 + 0.32 * w4);
        float edgeKiss = smoothstep(2.6, -1.2, shoreDist) * (0.65 + 0.35 * sin(uTime * 1.7 + p.x * 0.35 + w2));
        vec3 foamCol = mix(vec3(0.45, 0.62, 0.78), vec3(0.96, 0.99, 1.0), uDayFactor);
        col = mix(col, foamCol, clamp(lace * 0.72 + edgeKiss * 0.65, 0.0, 0.88));

        // Soft distant horizon haze synced with time of day
        float fogT = smoothstep(78.0, 148.0, radDist);
        col = mix(col, uFogColor, fogT * 0.88);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const woodMaps = makeWoodPlankMaps();
  const woodPlankMat = new THREE.MeshStandardMaterial({ map: woodMaps.map, bumpMap: woodMaps.bump, bumpScale: .06, roughness: .78, metalness: .04 });
  const darkWoodMat = material(0x634024, .84, .04);
  const lightWoodMat = material(0xbc9362, .8, .04);
  const ropeMat = material(0xdac596, .92, .02);
  const barkMat = new THREE.MeshStandardMaterial({ map: makePalmBarkTex(), roughness: .88, metalness: .03 });
  const frondTex = makePalmFrondTex();
  // Warm sunlit translucent emissive bounce prevents dark undersides when looking up under palm crowns!
  const frondMat = new THREE.MeshStandardMaterial({
    map: frondTex,
    alphaTest: .35,
    roughness: .52,
    metalness: .03,
    emissive: new THREE.Color(0x286824),
    emissiveIntensity: .56,
    side: THREE.DoubleSide,
  });
  const seaGrassTex = makeSeaGrassTex();
  const seaGrassMat = new THREE.MeshStandardMaterial({ map: seaGrassTex, alphaTest: .35, roughness: .68, metalness: .02, side: THREE.DoubleSide });
  const rockTexA = makeRockTex("#dbd2c2", "rgba(138,128,112,0.22)", "rgba(246,240,226,0.18)");
  const rockTexB = makeRockTex("#dfd0b8", "rgba(154,132,106,0.22)", "rgba(250,242,226,0.18)");
  const rockMat = new THREE.MeshStandardMaterial({ map: rockTexA, bumpMap: rockTexA, bumpScale: .075, vertexColors: true, roughness: .96, metalness: .01 });
  const coralRockMat = new THREE.MeshStandardMaterial({ map: rockTexB, bumpMap: rockTexB, bumpScale: .075, vertexColors: true, roughness: .95, metalness: .01 });
  const tropicalBushTex = makeTropicalBushTex();
  const tropicalBushMat = new THREE.MeshStandardMaterial({ map: tropicalBushTex, alphaTest: .35, roughness: .68, metalness: .02, side: THREE.DoubleSide });
  const clapboardMat = new THREE.MeshStandardMaterial({ map: makeClapboardTex(), roughness: .82, metalness: .03 });
  const coconutMat = material(0x5b381b, .82, .05);
  const burlapTex = makeBurlapTex();
  const sandbagMat = new THREE.MeshStandardMaterial({ map: burlapTex, bumpMap: burlapTex, bumpScale: .05, color: 0xe6d0a6, roughness: .92, metalness: .02 });
  const sandbagDarkMat = new THREE.MeshStandardMaterial({ map: burlapTex, bumpMap: burlapTex, bumpScale: .05, color: 0xd0b68a, roughness: .92, metalness: .02 });
  const thatchMat = new THREE.MeshStandardMaterial({ map: makeThatchTex(), roughness: .88, metalness: .02, emissive: new THREE.Color(0x281a08), emissiveIntensity: .35, side: THREE.DoubleSide });
  const lanternGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });
  const warmGlassMat = new THREE.MeshBasicMaterial({ color: 0xffebb8, transparent: true, opacity: .9 });
  const warmGlowSpriteMat = new THREE.SpriteMaterial({ map: makeWarmGlowTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const torchFlameOuterMat = new THREE.MeshBasicMaterial({ color: 0xff7722, transparent: true, opacity: .92 });
  const torchFlameInnerMat = new THREE.MeshBasicMaterial({ color: 0xffea8a });

  // Warm coastal sand-bounce fill light (Beach only! Eliminates harsh black backlit rock/palm shadows!)
  const beachFillLight = new THREE.DirectionalLight(0xffe0b5, 1.38);
  beachFillLight.position.set(-26, 18, 44);
  beachEnvGroup.add(beachFillLight);

  // 1. Vast 3D animated tropical ocean
  const ocean = new THREE.Mesh(oceanGeo, oceanShaderMat);
  ocean.position.set(0, -.36, -6);
  beachEnvGroup.add(ocean);

  // 2. Seamless organic sloping beach shoreline skirt (exact world-matched sand UVs — ZERO straight edge line!)
  const skirtSandMap = beachSandMaps.map.clone();
  skirtSandMap.needsUpdate = true;
  skirtSandMap.repeat.set(11.52, 13.44);
  const skirtSandBump = beachSandMaps.bump.clone();
  skirtSandBump.needsUpdate = true;
  skirtSandBump.repeat.set(11.52, 13.44);

  const skirtGeo = new THREE.PlaneGeometry(96, 112, 68, 76);
  skirtGeo.rotateX(-Math.PI / 2);
  const sPos = skirtGeo.attributes.position;
  const sCols = new Float32Array(sPos.count * 3);
  const cDry = new THREE.Color(0xffffff);
  const cDamp = new THREE.Color(0xdfb982);
  const cWet = new THREE.Color(0xb28f5e);
  const cSub = new THREE.Color(0x5d948d);
  const sTmp = new THREE.Color();
  for (let i = 0; i < sPos.count; i += 1) {
    const x = sPos.getX(i);
    const z = sPos.getZ(i) - 10;
    sPos.setZ(i, z);
    const dx = Math.max(0, Math.abs(x) - 24.9);
    const dz = z < -24.9 ? (-24.9 - z) : Math.max(0, z - 24.9);
    const edgeDist = Math.hypot(dx, dz);
    const coveWobble = Math.sin(x * .11) * 2.1 + Math.cos(z * .12) * 1.9;
    // Stay neatly tucked just below playable sand inside, then feather seamlessly outward for ~3m of dry beach before sloping into the lagoon!
    let y;
    if (edgeDist <= 0.01) {
      y = -0.025;
    } else {
      const beachMargin = Math.max(1.2, 2.9 + coveWobble * .6);
      const slopeDist = Math.max(0, edgeDist - beachMargin);
      const slopeT = THREE.MathUtils.clamp(slopeDist / 12.0, 0, 1);
      y = -0.004 - Math.pow(slopeT, 1.45) * 1.08;
    }
    sPos.setY(i, y);
    if (y > -0.06) sTmp.copy(cDry);
    else if (y > -0.22) sTmp.lerpColors(cDry, cDamp, (-0.06 - y) / 0.16);
    else if (y > -0.44) sTmp.lerpColors(cDamp, cWet, (-0.22 - y) / 0.22);
    else sTmp.lerpColors(cWet, cSub, Math.min(1, (-0.44 - y) / 0.45));
    sCols[i * 3] = sTmp.r;
    sCols[i * 3 + 1] = sTmp.g;
    sCols[i * 3 + 2] = sTmp.b;
  }
  skirtGeo.setAttribute("color", new THREE.BufferAttribute(sCols, 3));
  skirtGeo.computeVertexNormals();
  const islandSkirt = new THREE.Mesh(skirtGeo, new THREE.MeshStandardMaterial({
    map: skirtSandMap,
    bumpMap: skirtSandBump,
    bumpScale: .09,
    vertexColors: true,
    roughness: .88,
    metalness: .03,
  }));
  beachEnvGroup.add(islandSkirt);

  // 3. Dramatic sculpted volcanic tropical islands on the ocean horizon
  const volcanoMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, metalness: .02 });
  for (const [ix, iz, r, h, seed] of [
    [-86, -82, 34, 21, 1.2], [90, -76, 38, 25, 3.8],
    [-102, 46, 30, 16, 5.1], [98, 58, 28, 15, 2.4], [10, 108, 34, 17, 4.3],
  ]) {
    const isl = new THREE.Mesh(createVolcanicIslandGeo(r, h, seed), volcanoMat);
    isl.position.set(ix, -.25, iz);
    beachEnvGroup.add(isl);
  }

  // 4. Dynamic Day/Night celestial bodies: Radiant Sun + Luminous Full Moon + Starry Night Sky + Layered Clouds
  const sunSpriteMat = new THREE.SpriteMaterial({
    map: makeSunGlowTex(),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const sunSprite = new THREE.Sprite(sunSpriteMat);
  sunSprite.position.set(26, 42, -88);
  sunSprite.scale.set(44, 44, 1);
  beachEnvGroup.add(sunSprite);

  // Soft silver-cyan Full Moon sprite for the 10-minute Night half of the cycle
  const makeMoonGlowTex = () => {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 256;
    const ctx = c.getContext("2d");
    const halo = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
    halo.addColorStop(0.0, "rgba(235, 246, 255, 1.0)");
    halo.addColorStop(0.24, "rgba(216, 236, 255, 0.94)");
    halo.addColorStop(0.32, "rgba(150, 198, 255, 0.42)");
    halo.addColorStop(0.62, "rgba(102, 162, 238, 0.14)");
    halo.addColorStop(1.0, "rgba(102, 162, 238, 0.0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 256, 256);
    // Subtle lunar craters on the disc
    ctx.fillStyle = "rgba(165, 186, 212, 0.25)";
    for (const [cx, cy, cr] of [[116, 118, 11], [140, 126, 8], [124, 140, 9], [134, 112, 6]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const beachMoonMat = new THREE.SpriteMaterial({
    map: makeMoonGlowTex(),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const beachMoonSprite = new THREE.Sprite(beachMoonMat);
  beachMoonSprite.position.set(-28, 38, -88);
  beachMoonSprite.scale.set(32, 32, 1);
  beachEnvGroup.add(beachMoonSprite);

  // Twinkling tropical night starfield (fades in smoothly during twilight -> full night -> dawn!)
  const bStarCount = 520;
  const bStarPos = new Float32Array(bStarCount * 3);
  const bStarCols = new Float32Array(bStarCount * 3);
  const bStarPalette = [new THREE.Color(0xffffff), new THREE.Color(0xd2e8ff), new THREE.Color(0xfff0d4)];
  for (let i = 0; i < bStarCount; i += 1) {
    const theta = (i * 2.399963) % (Math.PI * 2);
    const elev = 0.14 + ((i * 37) % 100) / 118; // stay cleanly above horizon
    const r = 104 + (i % 5) * 2.2;
    const horiz = Math.cos(elev * Math.PI * .5) * r;
    bStarPos[i * 3] = Math.cos(theta) * horiz;
    bStarPos[i * 3 + 1] = Math.sin(elev * Math.PI * .5) * r;
    bStarPos[i * 3 + 2] = Math.sin(theta) * horiz - 10;
    const sc = bStarPalette[i % bStarPalette.length];
    const br = .65 + ((i * 19) % 35) / 100;
    bStarCols[i * 3] = sc.r * br;
    bStarCols[i * 3 + 1] = sc.g * br;
    bStarCols[i * 3 + 2] = sc.b * br;
  }
  const bStarGeo = new THREE.BufferGeometry();
  bStarGeo.setAttribute("position", new THREE.BufferAttribute(bStarPos, 3));
  bStarGeo.setAttribute("color", new THREE.BufferAttribute(bStarCols, 3));
  const beachStarsMat = new THREE.PointsMaterial({
    size: .68,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const beachStars = new THREE.Points(bStarGeo, beachStarsMat);
  beachEnvGroup.add(beachStars);

  const cloudTexSet = [makeCloudTex(0), makeCloudTex(1), makeCloudTex(2)];
  const beachCloudMats = [];
  const cloudPlacements = [
    [-58, 25, -88, 66, 22, 0.88, 0],
    [-4, 29, -96, 58, 20, 0.84, 1],
    [66, 26, -82, 64, 22, 0.86, 2],
    [94, 24, -14, 62, 20, 0.80, 0],
    [76, 28, 68, 60, 20, 0.82, 1],
    [6, 27, 94, 68, 22, 0.84, 0],
    [-72, 25, 62, 58, 19, 0.80, 2],
    [-96, 26, -12, 66, 22, 0.84, 1],
  ];
  for (const [cx, cy, cz, cw, ch, op, variant] of cloudPlacements) {
    const cMat = new THREE.SpriteMaterial({
      map: cloudTexSet[variant],
      transparent: true,
      opacity: op,
      depthWrite: false,
      fog: false,
    });
    beachCloudMats.push({ mat: cMat, baseOpacity: op });
    const sp = new THREE.Sprite(cMat);
    sp.position.set(cx, cy, cz);
    sp.scale.set(cw, ch, 1);
    beachEnvGroup.add(sp);
  }

  // 5. Lush coastal sea-grass / fern tufts
  const grassPlaneGeo = new THREE.PlaneGeometry(1.25, 1.0);
  grassPlaneGeo.translate(0, .46, 0);
  const addGrassTuft = (x, z, scale = 1) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);
    for (let i = 0; i < 3; i += 1) {
      const blade = new THREE.Mesh(grassPlaneGeo, seaGrassMat);
      blade.rotation.y = (i / 3) * Math.PI + (x + z) * .2;
      g.add(blade);
    }
    beachEnvGroup.add(g);
  };

  // 6. Sculpted natural coastal granite/coral rock formations (deeply anchored underground — ZERO floating!)
  const rockVariants = [createCoastalRockGeo(1.1), createCoastalRockGeo(3.7), createCoastalRockGeo(6.4)];
  const addRockCover = (x, z, rx, ry, rz, rotY = 0, useCoral = false) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const matA = useCoral ? coralRockMat : rockMat;
    const matB = useCoral ? rockMat : coralRockMat;
    // Anchored deep into the beach sand so bottom vertices sit well below y=0 from every angle
    const main = new THREE.Mesh(rockVariants[1], matA);
    main.scale.set(rx * .94, ry * .9, rz * .94);
    main.position.y = ry * .12;
    g.add(main);
    const spire = new THREE.Mesh(rockVariants[2], matB);
    spire.scale.set(rx * .58, ry * .76, rz * .58);
    spire.position.set(rx * .38, ry * .08, -rz * .24);
    g.add(spire);
    const shoulder = new THREE.Mesh(rockVariants[0], matA);
    shoulder.scale.set(rx * .54, ry * .52, rz * .56);
    shoulder.position.set(-rx * .46, ry * .02, rz * .28);
    g.add(shoulder);
    beachEnvGroup.add(g);
    shootableSurfaces.push(main, spire, shoulder);
    addGrassTuft(x + rx * .76, z + rz * .54, .95);
    addGrassTuft(x - rx * .72, z - rz * .48, .8);
    beachObstacles.push({
      minX: x - rx * .92,
      maxX: x + rx * .92,
      minZ: z - rz * .92,
      maxZ: z + rz * .92,
      height: ry * 1.05,
    });
  };

  // 7. Botanical Coconut Palm Trees (13 lush arching feathered fronds + coconuts + sandy root mound!)
  const curvedFrondGeo = createCurvedFrondGeo();
  const addPalmTree = (x, z, height = 7.0, lean = .13, rotY = 0, collidable = true) => {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    tree.rotation.y = rotY;
    const rootMound = new THREE.Mesh(new THREE.ConeGeometry(.88, .44, 12), beachSandMaterial);
    rootMound.position.y = .18;
    tree.add(rootMound);
    const segs = 8;
    let curX = 0, curY = 0;
    const segH = height / segs;
    for (let s = 0; s < segs; s += 1) {
      const t = s / (segs - 1);
      const rBot = .36 - t * .15 + (s === 0 ? .1 : 0);
      const rTop = .31 - t * .14;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH + .1, 9), barkMat);
      const tilt = lean * (s + 1);
      seg.position.set(curX + Math.sin(tilt) * segH * .5, curY + segH * .5, 0);
      seg.rotation.z = -tilt;
      tree.add(seg);
      curX += Math.sin(tilt) * segH;
      curY += Math.cos(tilt) * segH;
    }
    const crown = new THREE.Group();
    crown.position.set(curX, curY - .06, 0);
    tree.add(crown);
    // Lush fibrous palm heart hub hiding the top cylinder seam so every frond emerges organically from the trunk!
    const crownHub = new THREE.Mesh(new THREE.SphereGeometry(.34, 10, 8), barkMat);
    crownHub.scale.set(1.05, .92, 1.05);
    crownHub.position.y = .02;
    crown.add(crownHub);
    const crownSheath = new THREE.Mesh(new THREE.ConeGeometry(.38, .48, 10), material(0x4b7428, .78, .04));
    crownSheath.position.y = .18;
    crown.add(crownSheath);
    for (let c = 0; c < 4; c += 1) {
      const nut = new THREE.Mesh(new THREE.SphereGeometry(.19, 8, 6), coconutMat);
      nut.scale.set(.9, 1.15, .9);
      const ca = (c / 4) * Math.PI * 2 + .3;
      nut.position.set(Math.cos(ca) * .28, -.16, Math.sin(ca) * .28);
      crown.add(nut);
    }
    for (let f = 0; f < 13; f += 1) {
      const isUpper = f >= 7;
      const frond = new THREE.Mesh(curvedFrondGeo, frondMat);
      const countInTier = isUpper ? 6 : 7;
      const idx = isUpper ? f - 7 : f;
      frond.rotation.y = (idx / countInTier) * Math.PI * 2 + (isUpper ? .4 : 0);
      frond.rotation.x = isUpper ? -.28 : .06;
      frond.scale.setScalar(isUpper ? .85 : 1.08);
      crown.add(frond);
    }
    beachPalmCrowns.push({ crown, phase: x * .3 + z * .2 });
    beachEnvGroup.add(tree);
    addGrassTuft(x + .62, z + .5, .95);
    addGrassTuft(x - .55, z - .42, .75);
    if (collidable) {
      beachObstacles.push({ minX: x - .45, maxX: x + .45, minZ: z - .45, maxZ: z + .45, height });
    }
  };

  // 8. Woven burlap sandbag bunkers with driftwood stakes
  const bagGeo = new THREE.SphereGeometry(.42, 8, 6);
  bagGeo.scale(1.48, .56, .92);
  const addSandbagWall = (x, z, len = 3.6, rotY = 0) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const cols = Math.max(3, Math.round(len / .92));
    for (let row = 0; row < 3; row += 1) {
      const count = row === 2 ? cols - 1 : cols;
      for (let c = 0; c < count; c += 1) {
        const bx = (c - (count - 1) * .5) * .9;
        const bag = new THREE.Mesh(bagGeo, (row + c) % 2 === 0 ? sandbagMat : sandbagDarkMat);
        bag.position.set(bx, .22 + row * .35, (row % 2 - .5) * .12);
        bag.rotation.y = ((row + c) % 3 - 1) * .06;
        g.add(bag);
        shootableSurfaces.push(bag);
      }
    }
    for (const sx of [-len * .48, 0, len * .48]) {
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(.065, .085, 1.32, 7), darkWoodMat);
      stake.position.set(sx, .65, .26);
      g.add(stake);
    }
    beachEnvGroup.add(g);
    addGrassTuft(x + .95, z + .58, .85);
    const halfX = Math.abs(Math.cos(rotY)) * (len * .5 + .4) + Math.abs(Math.sin(rotY)) * .55;
    const halfZ = Math.abs(Math.sin(rotY)) * (len * .5 + .4) + Math.abs(Math.cos(rotY)) * .55;
    beachObstacles.push({ minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ, height: 1.35 });
  };

  // 9. Striped beach umbrellas
  const addUmbrella = (x, z, c1, c2, tiltZ = .08) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.z = tiltZ;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, 3.15, 8), darkWoodMat);
    pole.position.y = 1.58;
    g.add(pole);
    const canopyMat = new THREE.MeshStandardMaterial({ map: makeUmbrellaTex(c1, c2), roughness: .72, side: THREE.DoubleSide });
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(2.25, .78, 16, 1, true), canopyMat);
    canopy.position.y = 3.08;
    g.add(canopy);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), darkWoodMat);
    cap.position.y = 3.48;
    g.add(cap);
    beachEnvGroup.add(g);
    beachObstacles.push({ minX: x - .25, maxX: x + .25, minZ: z - .25, maxZ: z + .25, height: 3.1 });
  };

  // 10. Natural sagging catenary rope between two posts
  const addCatenaryRope = (x1, y1, z1, x2, y2, z2, sag = .2, radius = .038, mat = ropeMat) => {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(x1, y1, z1),
      new THREE.Vector3((x1 + x2) * .5, (y1 + y2) * .5 - sag, (z1 + z2) * .5),
      new THREE.Vector3(x2, y2, z2),
    );
    const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, radius, 5, false), mat);
    beachEnvGroup.add(rope);
    return curve;
  };

  // --- COMBAT COVER (Natural Sculpted Coastal Cliffs + Burlap Sandbag Bunkers) ---
  addRockCover(-10, 10, 2.7, 2.2, 1.8, .3, false);
  addRockCover(10, 11, 1.9, 2.0, 2.7, -.4, true);
  addRockCover(-12, -8, 2.0, 3.4, 3.2, .2, false);
  addRockCover(11, -10, 3.2, 2.6, 1.9, -.25, true);
  addRockCover(0, -2, 2.1, 1.7, 3.3, .1, false);
  addSandbagWall(-4.8, 3.8, 2.8, .35);
  addSandbagWall(5.4, 4.5, 3.1, -.3);
  addRockCover(18, 1, 1.6, 2.4, 3.1, .15, true);

  // --- BOTANICAL PALM TREES ---
  addPalmTree(-19, 17, 7.2, .11, .4, true);
  addPalmTree(19, 17, 6.8, .12, 2.7, true);
  addPalmTree(-19, -17, 7.4, .10, -.5, true);
  addPalmTree(19, -17, 7.0, .11, 3.4, true);
  addPalmTree(-22, 2, 6.4, .13, .1, true);
  addPalmTree(22, -4, 6.6, .13, 3.1, true);
  // Outer shoreline palms
  addPalmTree(-26.5, 11, 7.8, .14, .2, false);
  addPalmTree(27.5, 9, 7.5, .14, 2.9, false);
  addPalmTree(-27, -10, 7.2, .13, -.3, false);
  addPalmTree(27.5, -13, 7.9, .13, 3.2, false);
  addPalmTree(-14, 26.5, 7.1, .14, 1.4, false);
  addPalmTree(15, 26.8, 7.4, .14, 1.8, false);

  // --- BEACH UMBRELLAS, LOUNGERS, SURFBOARDS & WOODEN WALKWAY PLANKS ---
  addUmbrella(-15, 13, "#ff4d5a", "#fff7eb", .08);
  addUmbrella(14.5, 14, "#1fb6c8", "#fff7eb", -.07);
  addUmbrella(-16.5, -13.5, "#ff9f43", "#fff7eb", .06);

  // Scattered stepping driftwood walkway planks leading gently toward the pier bridges
  for (const bx of [-8.25, 8.25]) {
    for (let z = -21.2; z <= -12.5; z += 1.45) {
      const plank = new THREE.Mesh(new RoundedBoxGeometry(2.5, .05, .52, 1, .015), woodPlankMat);
      plank.position.set(bx + Math.sin(z * .5) * .18, .018, z);
      plank.rotation.y = Math.cos(z * .7) * .06;
      beachEnvGroup.add(plank);
    }
  }

  const addLounger = (x, z, rotY, towelColor) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const frame = new THREE.Mesh(new RoundedBoxGeometry(.85, .12, 1.95, 1, .03), woodPlankMat);
    frame.position.set(0, .24, 0);
    g.add(frame);
    const cushion = new THREE.Mesh(new RoundedBoxGeometry(.76, .08, 1.82, 1, .025), material(0xfff4e0, .82, .02));
    cushion.position.set(0, .32, 0);
    g.add(cushion);
    const towel = new THREE.Mesh(new RoundedBoxGeometry(.78, .05, .86, 1, .02), material(towelColor, .85, .02));
    towel.position.set(0, .54, -.64);
    towel.rotation.x = .5;
    g.add(towel);
    beachEnvGroup.add(g);
    const lx = Math.abs(Math.cos(rotY)) * .52 + Math.abs(Math.sin(rotY)) * 1.05;
    const lz = Math.abs(Math.sin(rotY)) * .52 + Math.abs(Math.cos(rotY)) * 1.05;
    beachObstacles.push({ minX: x - lx, maxX: x + lx, minZ: z - lz, maxZ: z + lz, height: .85 });
  };
  const addSurfboard = (x, z, rotY, colorHex, stripeHex) => {
    const g = new THREE.Group();
    g.position.set(x, 1.05, z);
    g.rotation.set(-.18, rotY, .12);
    const board = new THREE.Mesh(new THREE.SphereGeometry(.38, 12, 10), material(colorHex, .22, .25));
    board.scale.set(1, 2.95, .14);
    g.add(board);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(.09, 1.85, .12), material(stripeHex, .3, .1));
    g.add(stripe);
    beachEnvGroup.add(g);
    beachObstacles.push({ minX: x - .36, maxX: x + .36, minZ: z - .36, maxZ: z + .36, height: 2.2 });
  };
  addLounger(-16.5, 12.2, .45, 0xff5a6a);
  addLounger(16.2, 13.0, -.5, 0x1fb6c8);
  addSurfboard(-13.8, 13.6, .35, 0xffc64d, 0xffffff);
  addSurfboard(13.2, 14.4, -.4, 0x2de0cc, 0xff5a6a);

  // --- SCATTERED STARFISH, SHELLS, DRIFTWOOD & COASTAL GRASS ---
  const starfishGeo = new THREE.ConeGeometry(.18, .05, 5);
  const starMat = material(0xff6b57, .7, .05);
  const shellMat = material(0xfff1dc, .45, .1);
  for (let i = 0; i < 28; i += 1) {
    const a = i * 2.39996;
    const r = 6.5 + (i % 7) * 2.95;
    const sx = Math.cos(a) * r;
    const sz = Math.sin(a) * r;
    const prop = new THREE.Mesh(i % 3 === 0 ? starfishGeo : rockVariants[0], i % 3 === 0 ? starMat : shellMat);
    prop.position.set(sx, .03, sz);
    if (i % 3 !== 0) prop.scale.set(.15, .07, .12);
    prop.rotation.y = a;
    beachEnvGroup.add(prop);
    if (i % 3 === 0 && r > 16) addGrassTuft(sx, sz, .85);
  }

  // --- STONE-RINGED BEACH CAMPFIRE WITH CHARRED LOGS & RISING SPARKS ---
  const fireGroup = new THREE.Group();
  fireGroup.position.set(-13.5, 0, -21.5);
  for (let s = 0; s < 8; s += 1) {
    const a = (s / 8) * Math.PI * 2;
    const stone = new THREE.Mesh(rockVariants[s % 3], rockMat);
    stone.scale.set(.26, .17, .22);
    stone.position.set(Math.cos(a) * .62, .08, Math.sin(a) * .62);
    fireGroup.add(stone);
  }
  for (let l = 0; l < 3; l += 1) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(.07, .08, .95, 7), darkWoodMat);
    log.position.set(0, .14, 0);
    log.rotation.set(Math.PI / 2 - .22, (l / 3) * Math.PI, 0);
    fireGroup.add(log);
  }
  const outerFlameMat = new THREE.MeshBasicMaterial({ color: 0xff6e1a, transparent: true, opacity: .88 });
  const innerFlameMat = new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: .94 });
  const outerFlame = new THREE.Mesh(new THREE.ConeGeometry(.38, .95, 7), outerFlameMat);
  outerFlame.position.y = .48;
  const innerFlame = new THREE.Mesh(new THREE.ConeGeometry(.2, .62, 6), innerFlameMat);
  innerFlame.position.y = .38;
  fireGroup.add(outerFlame, innerFlame);
  beachFireEmbers.push({ mesh: outerFlame, mat: outerFlameMat }, { mesh: innerFlame, mat: innerFlameMat });
  const sparkGeo = new THREE.SphereGeometry(.045, 5, 5);
  for (let sp = 0; sp < 6; sp += 1) {
    const sMat = new THREE.MeshBasicMaterial({ color: 0xffc65c, transparent: true, opacity: .9 });
    const spark = new THREE.Mesh(sparkGeo, sMat);
    fireGroup.add(spark);
    beachEmberSparks.push({ mesh: spark, mat: sMat, phase: sp * 1.15 });
  }
  beachEnvGroup.add(fireGroup);
  beachObstacles.push({ minX: -14.35, maxX: -12.65, minZ: -22.35, maxZ: -20.65, height: 1.15 });

  // --- DETAILED COASTAL WATCHTOWER / LIFEGUARD OUTPOST (Cross-braced stilts, railings, stairs, dual-tier thatch!) ---
  const tower = new THREE.Group();
  tower.position.set(29.5, -.15, 20.5);
  tower.rotation.y = -.65;
  for (const [tx, tz] of [[-1.55, -1.55], [1.55, -1.55], [-1.55, 1.55], [1.55, 1.55]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.14, .18, 5.2, 8), darkWoodMat);
    leg.position.set(tx, 2.5, tz);
    tower.add(leg);
  }
  // X-bracing timber struts between legs
  for (const side of [-1, 1]) {
    const braceA = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 4.3, 6), lightWoodMat);
    braceA.position.set(0, 2.2, side * 1.55);
    braceA.rotation.z = .72;
    const braceB = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 4.3, 6), lightWoodMat);
    braceB.position.set(0, 2.2, side * 1.55);
    braceB.rotation.z = -.72;
    tower.add(braceA, braceB);
  }
  const deck = new THREE.Mesh(new RoundedBoxGeometry(4.5, .26, 4.5, 1, .04), woodPlankMat);
  deck.position.y = 4.2;
  tower.add(deck);
  // Deck perimeter wooden railing + corner posts
  for (const [rx, rz] of [[-2.05, -2.05], [2.05, -2.05], [-2.05, 2.05], [2.05, 2.05]]) {
    const rp = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 1.05, 6), darkWoodMat);
    rp.position.set(rx, 4.75, rz);
    tower.add(rp);
  }
  for (const s of [-1, 1]) {
    const rBarX = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, 4.15, 6), lightWoodMat);
    rBarX.rotation.z = Math.PI / 2;
    rBarX.position.set(0, 5.18, s * 2.05);
    const rBarZ = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, 4.15, 6), lightWoodMat);
    rBarZ.rotation.x = Math.PI / 2;
    rBarZ.position.set(s * 2.05, 5.18, 0);
    tower.add(rBarX, rBarZ);
  }
  const cabin = new THREE.Mesh(new RoundedBoxGeometry(2.85, 2.15, 2.85, 1, .04), clapboardMat);
  cabin.position.y = 5.38;
  tower.add(cabin);
  // Corner timber trim strips & window sill frame around watchtower cabin
  for (const [cx, cz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) {
    const cornerTrim = new THREE.Mesh(new THREE.BoxGeometry(.16, 2.18, .16), darkWoodMat);
    cornerTrim.position.set(cx, 5.38, cz);
    tower.add(cornerTrim);
  }
  const windowFrame = new THREE.Mesh(new THREE.BoxGeometry(2.94, .88, 2.94), darkWoodMat);
  windowFrame.position.y = 5.65;
  const windowBand = new THREE.Mesh(new THREE.BoxGeometry(2.98, .66, 2.98), warmGlassMat);
  windowBand.position.y = 5.65;
  tower.add(windowFrame, windowBand);
  // Dual-tier thatched roof for lush tropical silhouette
  const towerRoofLow = new THREE.Mesh(new THREE.ConeGeometry(3.8, 1.2, 4), thatchMat);
  towerRoofLow.rotation.y = Math.PI / 4;
  towerRoofLow.position.y = 6.95;
  const towerRoofTop = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.15, 4), thatchMat);
  towerRoofTop.rotation.y = Math.PI / 4;
  towerRoofTop.position.y = 7.75;
  tower.add(towerRoofLow, towerRoofTop);
  const beaconArm = new THREE.Group();
  beaconArm.position.y = 8.55;
  const beaconBulb = new THREE.Mesh(new THREE.SphereGeometry(.26, 10, 8), lanternGlowMat);
  const beaconConeMat = new THREE.MeshBasicMaterial({ color: 0xffe49c, transparent: true, opacity: .14, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const beaconCone = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 8.2, 10, 1, true),
    beaconConeMat
  );
  beaconCone.rotation.z = Math.PI / 2;
  beaconCone.position.x = 4.1;
  beaconArm.add(beaconBulb, beaconCone);
  tower.add(beaconArm);
  beachLighthouseBeacon = beaconArm;
  const buoy = new THREE.Mesh(new THREE.TorusGeometry(.38, .11, 8, 16), material(0xff4252, .45, .1));
  buoy.position.set(-2.08, 4.78, 1.15);
  buoy.rotation.y = Math.PI / 2;
  tower.add(buoy);
  beachEnvGroup.add(tower);

  // --- REAL SCULPTED COASTAL SAILBOATS / YACHTS (Pointed upturned bow, curved V-hull, cabin, teak deck, billowing sails & wake!) ---
  const createSailboatHull = (length = 7.8, beam = 2.6, hullMat, stripeMat, deckMat) => {
    const hullGroup = new THREE.Group();
    const stations = 14;
    const profilePts = 9; // keel -> port chine -> port sheer -> ... mirrored symmetrically
    const halfWAt = (t) => {
      const env = Math.pow(Math.sin(Math.pow(t, .68) * Math.PI * .84 + .16 * Math.PI), .78);
      return (beam * .5) * env * (1 - Math.pow(t, 5.2));
    };
    const sheerAt = (t) => .68 + Math.pow(t, 2.1) * .36 + Math.pow(1 - t, 2.4) * .12;
    const keelAt = (t) => -.55 + Math.pow(t, 2.8) * .52;
    const zAt = (t) => -length * .44 + t * length;

    // Build curved left & right hull sides + keel
    const verts = [];
    const indices = [];
    for (let s = 0; s <= stations; s += 1) {
      const t = s / stations;
      const hw = halfWAt(t);
      const sy = sheerAt(t);
      const ky = keelAt(t);
      const z = zAt(t);
      for (let p = 0; p < profilePts; p += 1) {
        const u = (p / (profilePts - 1)) * 2 - 1; // -1 (port gunwale) .. 0 (keel) .. +1 (starboard gunwale)
        const absU = Math.abs(u);
        const sign = Math.sign(u);
        // Classic flared sailboat cross-section curve
        const px = sign * hw * Math.pow(absU, .68);
        const py = ky + (sy - ky) * Math.pow(absU, 1.45);
        verts.push(px, py, z);
      }
    }
    for (let s = 0; s < stations; s += 1) {
      for (let p = 0; p < profilePts - 1; p += 1) {
        const a = s * profilePts + p;
        const b = a + 1;
        const c = (s + 1) * profilePts + p;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const hullGeo = new THREE.BufferGeometry();
    hullGeo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    hullGeo.setIndex(indices);
    hullGeo.computeVertexNormals();
    hullGroup.add(new THREE.Mesh(hullGeo, hullMat));

    // Close flat stern transom cleanly at t=0
    const sternShape = new THREE.Shape();
    const hw0 = halfWAt(0), sy0 = sheerAt(0), ky0 = keelAt(0);
    sternShape.moveTo(-hw0, sy0);
    for (let p = 0; p < profilePts; p += 1) {
      const u = (p / (profilePts - 1)) * 2 - 1;
      sternShape.lineTo(Math.sign(u) * hw0 * Math.pow(Math.abs(u), .68), ky0 + (sy0 - ky0) * Math.pow(Math.abs(u), 1.45));
    }
    sternShape.closePath();
    const sternMesh = new THREE.Mesh(new THREE.ShapeGeometry(sternShape), hullMat);
    sternMesh.position.z = zAt(0);
    sternMesh.rotation.y = Math.PI;
    hullGroup.add(sternMesh);

    // Matching tapered teak wood top deck (follows the exact gunwale outline!)
    const deckVerts = [];
    const deckIdx = [];
    for (let s = 0; s <= stations; s += 1) {
      const t = s / stations;
      const hw = halfWAt(t) * .96;
      const sy = sheerAt(t) - .06;
      const z = zAt(t);
      deckVerts.push(-hw, sy, z, 0, sy + .04, z, hw, sy, z);
    }
    for (let s = 0; s < stations; s += 1) {
      const r0 = s * 3, r1 = (s + 1) * 3;
      deckIdx.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
      deckIdx.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
    }
    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute("position", new THREE.Float32BufferAttribute(deckVerts, 3));
    deckGeo.setIndex(deckIdx);
    deckGeo.computeVertexNormals();
    hullGroup.add(new THREE.Mesh(deckGeo, deckMat));

    // Crisp colored sheer boot-stripe hugging port & starboard sides
    for (const side of [-1, 1]) {
      const stripePts = [];
      for (let s = 0; s <= stations; s += 1) {
        const t = s / stations;
        stripePts.push(new THREE.Vector3(side * (halfWAt(t) + .025), sheerAt(t) - .24, zAt(t)));
      }
      const stripeCurve = new THREE.CatmullRomCurve3(stripePts);
      hullGroup.add(new THREE.Mesh(new THREE.TubeGeometry(stripeCurve, 16, .048, 5, false), stripeMat));
    }
    return hullGroup;
  };

  // Wind-filled curved 3D triangular sail mesh (billows organically in the sea breeze!)
  const createCurvedSailGeo = (pTop, pFootA, pFootB, billow = .42) => {
    const segU = 6, segV = 6;
    const pos = [];
    const idx = [];
    for (let v = 0; v <= segV; v += 1) {
      const tv = v / segV; // 0 = foot, 1 = top peak
      for (let u = 0; u <= segU; u += 1) {
        const tu = u / segU; // 0 = luff (mast), 1 = leech
        const footX = THREE.MathUtils.lerp(pFootA[0], pFootB[0], tu);
        const footY = THREE.MathUtils.lerp(pFootA[1], pFootB[1], tu);
        const footZ = THREE.MathUtils.lerp(pFootA[2], pFootB[2], tu);
        const px = THREE.MathUtils.lerp(footX, pTop[0], tv);
        const py = THREE.MathUtils.lerp(footY, pTop[1], tv);
        const pz = THREE.MathUtils.lerp(footZ, pTop[2], tv);
        const belly = Math.sin(tu * Math.PI) * Math.sin(tv * Math.PI) * billow;
        pos.push(px + belly, py, pz);
      }
    }
    const stride = segU + 1;
    for (let v = 0; v < segV; v += 1) {
      for (let u = 0; u < segU; u += 1) {
        const a = v * stride + u;
        const b = a + 1;
        const c = (v + 1) * stride + u;
        const d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };

  const addSailboat = (x, z, rotY, hullHex, stripeHex, sailHex) => {
    const boat = new THREE.Group();
    boat.position.set(x, -.32, z);
    boat.rotation.y = rotY;

    const hullMat = new THREE.MeshStandardMaterial({ color: hullHex, roughness: .32, metalness: .16, side: THREE.DoubleSide });
    const stripeMat = material(stripeHex, .35, .15);
    const cabinMat = material(0xf7f2e8, .42, .1);
    const winMat = material(0x163148, .18, .65);
    const cableMat = material(0xcfd8df, .5, .4);

    // Sculpted curved V-keel yacht hull + teak deck + waterline boot-stripe
    boat.add(createSailboatHull(7.8, 2.55, hullMat, stripeMat, woodPlankMat));

    // Sleek low-profile coachroof cabin + tinted side windows + cockpit bench
    const cabin = new THREE.Mesh(new RoundedBoxGeometry(1.42, .56, 2.65, 2, .12), cabinMat);
    cabin.position.set(0, .92, .35);
    boat.add(cabin);
    const cabinWin = new THREE.Mesh(new RoundedBoxGeometry(1.48, .22, 1.85, 1, .04), winMat);
    cabinWin.position.set(0, .98, .42);
    boat.add(cabinWin);
    const helmBench = new THREE.Mesh(new RoundedBoxGeometry(1.45, .18, .55, 1, .04), darkWoodMat);
    helmBench.position.set(0, .82, -2.15);
    boat.add(helmBench);

    // Tapered wooden mast, horizontal boom, crosstree spreader & standing rigging
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(.055, .095, 6.8, 8), darkWoodMat);
    mast.position.set(0, 4.15, .65);
    boat.add(mast);
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(.045, .055, 3.65, 7), darkWoodMat);
    boom.rotation.x = Math.PI / 2;
    boom.position.set(0, 1.72, -1.15);
    boat.add(boom);
    const spreader = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, 1.35, 6), lightWoodMat);
    spreader.rotation.z = Math.PI / 2;
    spreader.position.set(0, 4.85, .65);
    boat.add(spreader);

    // Standing stays (forestay + backstay)
    const addStay = (a, b) => {
      const curve = new THREE.LineCurve3(new THREE.Vector3(...a), new THREE.Vector3(...b));
      boat.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 2, .016, 4, false), cableMat));
    };
    addStay([0, 7.35, .65], [0, 1.05, 4.25]);  // forestay to bow
    addStay([0, 7.45, .65], [0, .82, -3.35]);  // backstay to stern

    // Billowing wind-filled curved 3D Mainsail & Foresail/Jib
    const mainSailMat = new THREE.MeshStandardMaterial({ color: sailHex, roughness: .72, side: THREE.DoubleSide });
    const jibSailMat = new THREE.MeshStandardMaterial({ color: 0xfff8ec, roughness: .74, side: THREE.DoubleSide });
    const mainSail = new THREE.Mesh(createCurvedSailGeo([0, 7.35, .62], [0, 1.82, .62], [0, 1.78, -2.92], .48), mainSailMat);
    const jibSail = new THREE.Mesh(createCurvedSailGeo([0, 6.9, .78], [0, 1.72, .95], [0, 1.25, 4.12], .38), jibSailMat);
    boat.add(mainSail, jibSail);

    // Bright coral pennant fluttering at top of mast
    const pennant = new THREE.Mesh(createCurvedSailGeo([0, 7.62, .65], [0, 7.45, .65], [0, 7.52, -.28], .06), material(0xff4d5a, .6, .05));
    boat.add(pennant);

    // Soft translucent ocean waterline wake ring hugging the hull
    const wakeRing = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.65, 24),
      new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: .34, side: THREE.DoubleSide, depthWrite: false })
    );
    wakeRing.rotation.x = -Math.PI / 2;
    wakeRing.scale.set(1.0, 2.75, 1);
    wakeRing.position.set(0, .02, .25);
    boat.add(wakeRing);

    beachEnvGroup.add(boat);
    beachBoats.push({ group: boat, baseY: -.32, baseRotY: rotY, phase: x * .12 + z * .09 });
  };
  addSailboat(-45, -22, .62, 0xf7f9fc, 0x1d5f8a, 0xfffbf0);
  addSailboat(47, -28, -1.05, 0x1e4766, 0xffc65c, 0xffe4b0);

  // --- SOARING COASTAL SEAGULLS ---
  const gullWingMat = material(0xf7fbff, .6, .05);
  for (let gIdx = 0; gIdx < 5; gIdx += 1) {
    const gull = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(.07, .28, 4, 6), gullWingMat);
    body.rotation.x = Math.PI / 2;
    const lw = new THREE.Mesh(new THREE.ConeGeometry(.14, .82, 4), gullWingMat);
    lw.rotation.z = Math.PI * .42;
    lw.position.x = -.36;
    const rw = new THREE.Mesh(new THREE.ConeGeometry(.14, .82, 4), gullWingMat);
    rw.rotation.z = -Math.PI * .42;
    rw.position.x = .36;
    gull.add(body, lw, rw);
    beachEnvGroup.add(gull);
    beachSeagulls.push({ group: gull, lw, rw, angle: gIdx * 1.26, radius: 34 + gIdx * 5.5, height: 13 + (gIdx % 3) * 3 });
  }

  // --- COASTAL ROPE-POST PERIMETER & WARM TIKI LANTERNS ---
  for (const [lx, lz] of [[-16, 15], [15, 15], [-16, -15], [15, -15]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.12, .16, 1.85, 8), darkWoodMat);
    post.position.set(lx, .92, lz);
    beachEnvGroup.add(post);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(.36, .3, 6), thatchMat);
    cap.position.set(lx, 2.12, lz);
    beachEnvGroup.add(cap);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(.2, 10, 8), lanternGlowMat);
    lantern.position.set(lx, 1.88, lz);
    const lanternHalo = new THREE.Sprite(warmGlowSpriteMat);
    lanternHalo.position.set(lx, 1.88, lz);
    lanternHalo.scale.set(1.45, 1.45, 1);
    beachEnvGroup.add(lantern, lanternHalo);
    beachObstacles.push({ minX: lx - .26, maxX: lx + .26, minZ: lz - .26, maxZ: lz + .26, height: 2.3 });
  }
  for (let p = -20; p <= 20; p += 5) {
    for (const side of [-1, 1]) {
      if (side > 0 || Math.abs(Math.abs(p) - 10) > 2.6) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(.12, .16, 1.15, 8), darkWoodMat);
        post.position.set(p, .55, side * 24.5);
        beachEnvGroup.add(post);
        if (p < 20 && (side > 0 || Math.abs(Math.abs(p + 2.5) - 8.25) > 2.4)) {
          addCatenaryRope(p, .88, side * 24.5, p + 5, .88, side * 24.5, .18);
        }
      }
      const sidePost = new THREE.Mesh(new THREE.CylinderGeometry(.12, .16, 1.15, 8), darkWoodMat);
      sidePost.position.set(side * 24.5, .55, p);
      beachEnvGroup.add(sidePost);
      if (p < 20) {
        addCatenaryRope(side * 24.5, .88, p, side * 24.5, .88, p + 5, .18);
      }
    }
  }

  // --- TROPICAL TIKI-PORTAL ACCENTS FOR EVERY SPAWN GATE (Pitched A-frame thatch roof + bamboo torches!) ---
  const gateSlopeGeo = new THREE.PlaneGeometry(3.45, 1.45);
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-1.02, 0);
  gableShape.lineTo(1.02, 0);
  gableShape.lineTo(0, .78);
  gableShape.closePath();
  const gableGeo = new THREE.ShapeGeometry(gableShape);
  const gableMat = new THREE.MeshStandardMaterial({ color: 0xb68a58, roughness: .84, metalness: .04, side: THREE.DoubleSide });
  for (let gi = 0; gi < spawnPoints.length; gi += 1) {
    const [gx, gz] = spawnPoints[gi];
    const edgeZ = Math.abs(gz) > 20;
    const inwardSign = edgeZ ? (gz > 0 ? -1 : 1) : (gx > 0 ? -1 : 1);
    const deco = new THREE.Group();
    deco.position.set(gx, 0, gz);
    if (!edgeZ) deco.rotation.y = Math.PI / 2;
    // Authentic pitched Polynesian A-frame thatched roof (ridge pole rests flush along the peak — ZERO floating bar!)
    for (const s of [-1, 1]) {
      const slope = new THREE.Mesh(gateSlopeGeo, thatchMat);
      slope.position.set(0, 3.24, s * .56);
      slope.rotation.x = -s * .94;
      deco.add(slope);
    }
    const ridgePole = new THREE.Mesh(new THREE.CylinderGeometry(.085, .085, 3.62, 7), darkWoodMat);
    ridgePole.rotation.z = Math.PI / 2;
    ridgePole.position.set(0, 3.66, 0);
    const fascia = new THREE.Mesh(new RoundedBoxGeometry(2.95, .18, .64, 1, .03), darkWoodMat);
    fascia.position.set(0, 2.88, 0);
    for (const endX of [-1.42, 1.42]) {
      const gable = new THREE.Mesh(gableGeo, gableMat);
      gable.rotation.y = Math.PI / 2;
      gable.position.set(endX, 2.88, 0);
      deco.add(gable);
    }
    deco.add(ridgePole, fascia);
    for (const side of [-1, 1]) {
      // Diagonal timber knee-brace
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .74, 6), lightWoodMat);
      brace.position.set(side * .88, 2.42, 0);
      brace.rotation.z = side * .78;
      // Angled bamboo tiki torch sconce mounted cleanly on the arena-facing side of each post
      const torchGroup = new THREE.Group();
      torchGroup.position.set(side * 1.24, 1.92, inwardSign * .34);
      torchGroup.rotation.x = inwardSign * .22;
      const sconceStick = new THREE.Mesh(new THREE.CylinderGeometry(.045, .035, .58, 6), lightWoodMat);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(.13, .08, .22, 7), darkWoodMat);
      cup.position.y = .32;
      const flameOut = new THREE.Mesh(new THREE.ConeGeometry(.11, .28, 6), torchFlameOuterMat);
      flameOut.position.y = .54;
      const flameIn = new THREE.Mesh(new THREE.ConeGeometry(.055, .16, 5), torchFlameInnerMat);
      flameIn.position.y = .50;
      const glow = new THREE.Sprite(warmGlowSpriteMat);
      glow.position.y = .55;
      glow.scale.set(.85, .85, 1);
      torchGroup.add(sconceStick, cup, flameOut, flameIn, glow);
      deco.add(brace, torchGroup);
    }
    beachEnvGroup.add(deco);
    beachGateDecos.push(deco);
  }

  // --- WEATHERED TIMBER PIER & MULTI-TIER THATCHED TIKI CANOPY (5 Taming Machines + Slot Machine) ---
  const pierDeck = new THREE.Mesh(new RoundedBoxGeometry(32.2, .32, 20.6, 1, .04), woodPlankMat);
  pierDeck.position.set(0, -.14, -39.25);
  beachEnvGroup.add(pierDeck);

  // Pier wooden perimeter deck railing (leaving both bridge walkways open)
  for (const px of [-15.8, -11.5, -5, 0, 5, 11.5, 15.8]) {
    for (const pz of [-49.2, -29.4]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(.26, .32, 2.35, 8), darkWoodMat);
      piling.position.set(px, -.58, pz);
      beachEnvGroup.add(piling);
    }
  }
  for (const sx of [-15.8, 15.8]) {
    for (let pz = -48; pz <= -31; pz += 4.25) {
      const rp = new THREE.Mesh(new THREE.CylinderGeometry(.1, .12, 1.05, 7), darkWoodMat);
      rp.position.set(sx, .52, pz);
      beachEnvGroup.add(rp);
      if (pz < -31.5) addCatenaryRope(sx, .88, pz, sx, .88, pz + 4.25, .14);
    }
  }

  for (const bx of [-8.25, 8.25]) {
    const bridgeWood = new THREE.Mesh(new RoundedBoxGeometry(3.65, .26, 8.5, 1, .03), woodPlankMat);
    bridgeWood.position.set(bx, -.10, -26.1);
    beachEnvGroup.add(bridgeWood);
    for (const rx of [bx - 1.72, bx + 1.72]) {
      for (const rz of [-22.6, -26.1, -29.6]) {
        const bPost = new THREE.Mesh(new THREE.CylinderGeometry(.14, .17, 2.15, 8), darkWoodMat);
        bPost.position.set(rx, .08, rz);
        beachEnvGroup.add(bPost);
      }
      addCatenaryRope(rx, .96, -22.6, rx, .96, -26.1, .14);
      addCatenaryRope(rx, .96, -26.1, rx, .96, -29.6, .14);
    }
  }

  const pierCols = [[-14, -48], [0, -48], [14, -48], [-14, -31], [0, -31], [14, -31]];
  for (const [px, pz] of pierCols) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(.22, .27, 4.75, 8), darkWoodMat);
    col.position.set(px, 2.35, pz);
    beachEnvGroup.add(col);
    beachObstacles.push({ minX: px - .34, maxX: px + .34, minZ: pz - .34, maxZ: pz + .34, height: 4.8 });
    // Properly connected diagonal timber knee-braces (flush from column up into overhead beams — ZERO floating ends!)
    const braceDirs = px === 0 ? [-1, 1] : [-Math.sign(px)];
    for (const braceDir of braceDirs) {
      const knee = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 1.38, 6), lightWoodMat);
      knee.position.set(px + braceDir * .48, 4.14, pz);
      knee.rotation.z = -braceDir * (Math.PI / 4);
      beachEnvGroup.add(knee);
    }
    const zBraceDir = pz < -40 ? 1 : -1;
    const kneeZ = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 1.38, 6), lightWoodMat);
    kneeZ.position.set(px, 4.14, pz + zBraceDir * .48);
    kneeZ.rotation.x = zBraceDir * (Math.PI / 4);
    beachEnvGroup.add(kneeZ);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.2, 10, 8), lanternGlowMat);
    lamp.position.set(px, 4.35, pz);
    const lampHalo = new THREE.Sprite(warmGlowSpriteMat);
    lampHalo.position.set(px, 4.35, pz);
    lampHalo.scale.set(1.6, 1.6, 1);
    beachEnvGroup.add(lamp, lampHalo);
  }
  for (const pz of [-48, -31]) {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.17, .17, 29.4, 8), darkWoodMat);
    beam.rotation.z = Math.PI / 2;
    beam.position.set(0, 4.65, pz);
    beachEnvGroup.add(beam);
    const wireCurve = addCatenaryRope(-14, 4.5, pz, 0, 4.5, pz, .62, .022, darkWoodMat);
    const wireCurve2 = addCatenaryRope(0, 4.5, pz, 14, 4.5, pz, .62, .022, darkWoodMat);
    const bulbGeo = new THREE.SphereGeometry(.12, 7, 6);
    for (const curve of [wireCurve, wireCurve2]) {
      for (let b = 1; b <= 5; b += 1) {
        const pt = curve.getPoint(b / 6);
        const bulb = new THREE.Mesh(bulbGeo, lanternGlowMat);
        bulb.position.copy(pt);
        bulb.position.y -= .08;
        const bGlow = new THREE.Sprite(warmGlowSpriteMat);
        bGlow.position.copy(bulb.position);
        bGlow.scale.set(.85, .85, 1);
        beachEnvGroup.add(bulb, bGlow);
      }
    }
  }
  for (const px of [-14, 0, 14]) {
    const sideBeam = new THREE.Mesh(new THREE.CylinderGeometry(.17, .17, 17.8, 8), darkWoodMat);
    sideBeam.rotation.x = Math.PI / 2;
    sideBeam.position.set(px, 4.65, -39.5);
    beachEnvGroup.add(sideBeam);
  }
  // TRUE full-coverage rectangular hipped thatched canopy (100% covers ALL corners, machines, slot & demolition stations!)
  const createHippedRoofGeo = (w, d, h, ridgeW) => {
    const hw = w * .5, hd = d * .5, hr = ridgeW * .5;
    const FL = [-hw, 0, hd], FR = [hw, 0, hd], BR = [hw, 0, -hd], BL = [-hw, 0, -hd];
    const RL = [-hr, h, 0], RR = [hr, h, 0];
    const pos = [
      // Front (+Z) slope
      ...FL, ...FR, ...RR,   ...FL, ...RR, ...RL,
      // Back (-Z) slope
      ...BR, ...BL, ...RL,   ...BR, ...RL, ...RR,
      // Right (+X) hip slope
      ...FR, ...BR, ...RR,
      // Left (-X) hip slope
      ...BL, ...FL, ...RL,
    ];
    const uFront = w / 8, uSide = d / 8, vSlope = 1.4;
    const uvs = [
      0, 0, uFront, 0, uFront * .72, vSlope,   0, 0, uFront * .72, vSlope, uFront * .28, vSlope,
      0, 0, uFront, 0, uFront * .72, vSlope,   0, 0, uFront * .72, vSlope, uFront * .28, vSlope,
      0, 0, uSide, 0, uSide * .5, vSlope,
      0, 0, uSide, 0, uSide * .5, vSlope,
    ];
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return g;
  };
  const canopyRoof = new THREE.Mesh(createHippedRoofGeo(32.8, 21.8, 2.75, 13.5), thatchMat);
  canopyRoof.position.set(0, 4.62, -39.5);
  beachEnvGroup.add(canopyRoof);
  const canopyCrown = new THREE.Mesh(createHippedRoofGeo(15.2, 6.8, 1.25, 8.6), thatchMat);
  canopyCrown.position.set(0, 6.72, -39.5);
  beachEnvGroup.add(canopyCrown);
  const pierRidgePole = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, 9.4, 8), darkWoodMat);
  pierRidgePole.rotation.z = Math.PI / 2;
  pierRidgePole.position.set(0, 7.98, -39.5);
  beachEnvGroup.add(pierRidgePole);

  // Store dynamic Day/Night cycle material & object references
  beachCycleRefs = {
    sunSprite,
    sunSpriteMat,
    beachMoonSprite,
    beachMoonMat,
    beachStarsMat,
    beachCloudMats,
    beachFillLight,
    frondMat,
    thatchMat,
    warmGlowSpriteMat,
    beaconConeMat,
  };

  // Lush leafy tropical fern & hibiscus foliage clusters (alpha-cutout rosettes — ZERO green spheres!) + weathered driftwood logs
  const bushPlaneGeo = new THREE.PlaneGeometry(1.7, 1.45);
  bushPlaneGeo.translate(0, .68, 0);
  for (const [bx, bz, sc] of [
    [-18.2, 15.8, 1.1], [18.2, 16.0, 1.05], [-18.4, -15.6, 1.15], [18.4, -15.8, 1.0],
    [-21.2, 3.2, .95], [21.0, -2.6, 1.0], [-12.2, 11.4, .92], [11.6, 12.2, .96],
  ]) {
    const bush = new THREE.Group();
    bush.position.set(bx, 0, bz);
    bush.scale.setScalar(sc);
    for (let k = 0; k < 3; k += 1) {
      const fan = new THREE.Mesh(bushPlaneGeo, tropicalBushMat);
      fan.rotation.y = (k / 3) * Math.PI + (bx * .25);
      bush.add(fan);
    }
    beachEnvGroup.add(bush);
  }
  for (const [dx, dz, rot] of [[-14.5, 19.5, .42], [14.8, 18.8, -.58], [-19.5, -5.2, 1.25], [19.2, -11.5, -1.1]]) {
    const drift = new THREE.Mesh(new THREE.CylinderGeometry(.18, .24, 2.7, 7), lightWoodMat);
    drift.rotation.set(Math.PI / 2 - .05, rot, .04);
    drift.position.set(dx, .13, dz);
    beachEnvGroup.add(drift);
    addGrassTuft(dx + .45, dz + .3, .75);
    const halfX = Math.abs(Math.sin(rot)) * 1.38 + .28;
    const halfZ = Math.abs(Math.cos(rot)) * 1.38 + .28;
    beachObstacles.push({ minX: dx - halfX, maxX: dx + halfX, minZ: dz - halfZ, maxZ: dz + halfZ, height: .45 });
  }
})();

// --- REALISTIC CONTINUOUS 10-MIN DAY / 10-MIN NIGHT CYCLE FOR TROPICAL BEACH ---
const BEACH_CYCLE_KEYFRAMES = [
  { // 0.00 Dawn Sunrise (0:00)
    t: 0.00, day: 0.45, starOp: 0.14, moonOp: 0.12, sunOp: 0.85,
    top: 0x163974, mid: 0x628eb8, hor: 0xffa676, glow: 0xffd59c, acc: 0xff7b88, fog: 0xa4949c,
    hemiSky: 0xffdcc0, hemiGnd: 0x9b7a5e, hemiInt: 1.75, keyCol: 0xffbe86, keyInt: 2.0, fillCol: 0xd9a888, fillInt: 0.95,
    cloudTint: 0xffd8be, reflLow: 0x4c8ab8, reflHigh: 0xffae7c, spec: 0xffcf88,
  },
  { // 0.12 Bright Sunlit Morning -> Midday (2:24)
    t: 0.12, day: 1.00, starOp: 0.00, moonOp: 0.00, sunOp: 1.00,
    top: 0x1264b8, mid: 0x4fc0e8, hor: 0xd4f0f7, glow: 0xfff8dc, acc: 0x8ad8f0, fog: 0x8ccfe2,
    hemiSky: 0xf4fbff, hemiGnd: 0xd8bb86, hemiInt: 2.28, keyCol: 0xfff4d6, keyInt: 2.55, fillCol: 0xffe8c2, fillInt: 1.42,
    cloudTint: 0xffffff, reflLow: 0x48b6e0, reflHigh: 0xdaf4ff, spec: 0xfff8e2,
  },
  { // 0.36 Sunlit Warm Afternoon (7:12)
    t: 0.36, day: 0.96, starOp: 0.00, moonOp: 0.00, sunOp: 1.00,
    top: 0x155ea8, mid: 0x52b6de, hor: 0xf2dfc0, glow: 0xffeec2, acc: 0xffb88c, fog: 0x89c2d4,
    hemiSky: 0xfff6e4, hemiGnd: 0xd6b47e, hemiInt: 2.22, keyCol: 0xffebd0, keyInt: 2.5, fillCol: 0xffe2b8, fillInt: 1.38,
    cloudTint: 0xfff8ee, reflLow: 0x42a8d2, reflHigh: 0xffe8c4, spec: 0xfff0cc,
  },
  { // 0.46 Golden Hour Tropical Sunset (9:12)
    t: 0.46, day: 0.62, starOp: 0.04, moonOp: 0.00, sunOp: 1.00,
    top: 0x164a86, mid: 0x4a8cb0, hor: 0xff9b5c, glow: 0xffe09c, acc: 0xff7866, fog: 0x7da4b8,
    hemiSky: 0xffe4c4, hemiGnd: 0xbe9564, hemiInt: 1.98, keyCol: 0xffca8a, keyInt: 2.32, fillCol: 0xffcca0, fillInt: 1.2,
    cloudTint: 0xffd2b4, reflLow: 0x3b7ca8, reflHigh: 0xffa66b, spec: 0xffd688,
  },
  { // 0.52 Twilight / Deep Dusk (10:24)
    t: 0.52, day: 0.24, starOp: 0.52, moonOp: 0.55, sunOp: 0.22,
    top: 0x091938, mid: 0x1d3560, hor: 0xa65c6b, glow: 0xc27b72, acc: 0x624578, fog: 0x314362,
    hemiSky: 0x8fa8d4, hemiGnd: 0x5a4c48, hemiInt: 1.48, keyCol: 0xa8c2e8, keyInt: 1.48, fillCol: 0xb68d6c, fillInt: 0.82,
    cloudTint: 0x8b7e96, reflLow: 0x1c345a, reflHigh: 0x9c6278, spec: 0xcbd8f0,
  },
  { // 0.60 Starry Moonlit Tropical Night (12:00)
    t: 0.60, day: 0.08, starOp: 0.96, moonOp: 1.00, sunOp: 0.00,
    top: 0x030918, mid: 0x091c3a, hor: 0x15355a, glow: 0x3a6a9c, acc: 0x182b4d, fog: 0x102542,
    hemiSky: 0x8ab8ea, hemiGnd: 0x3b4858, hemiInt: 1.38, keyCol: 0xbedeff, keyInt: 1.55, fillCol: 0x869cb8, fillInt: 0.85,
    cloudTint: 0x3d5575, reflLow: 0x0c213d, reflHigh: 0x2c5680, spec: 0xd4ebff,
  },
  { // 0.90 Late Moonlit Night (18:00)
    t: 0.90, day: 0.08, starOp: 0.94, moonOp: 0.96, sunOp: 0.00,
    top: 0x040a1a, mid: 0x0b1f40, hor: 0x1a385c, glow: 0x426f9e, acc: 0x243154, fog: 0x132845,
    hemiSky: 0x8db9ea, hemiGnd: 0x3e4b5a, hemiInt: 1.38, keyCol: 0xc2e0ff, keyInt: 1.52, fillCol: 0x889db8, fillInt: 0.85,
    cloudTint: 0x415978, reflLow: 0x0e2340, reflHigh: 0x305982, spec: 0xd4ebff,
  },
  { // 0.96 Pre-Dawn Twilight (19:12)
    t: 0.96, day: 0.25, starOp: 0.48, moonOp: 0.45, sunOp: 0.25,
    top: 0x0c1e42, mid: 0x29446e, hor: 0xd67474, glow: 0xffa87a, acc: 0x7b4c7c, fog: 0x4b516e,
    hemiSky: 0xc2b0cc, hemiGnd: 0x6b5852, hemiInt: 1.52, keyCol: 0xffb894, keyInt: 1.65, fillCol: 0xba9076, fillInt: 0.88,
    cloudTint: 0xb69aa8, reflLow: 0x26446b, reflHigh: 0xc47882, spec: 0xffcda4,
  },
];
const _dnColA = new THREE.Color();
const _dnColB = new THREE.Color();
const _dnCloudCol = new THREE.Color();

function updateBeachDayNightCycle(delta = 0) {
  if (activeMapId !== "beach" || !beachCycleRefs) return;
  if (delta > 0) {
    beachDayTime = (beachDayTime + delta) % BEACH_CYCLE_SECONDS;
  }
  const phase = ((beachDayTime / BEACH_CYCLE_SECONDS) % 1 + 1) % 1;

  // Locate surrounding keyframes (wrapping cleanly from 0.96 -> 1.00/0.00)
  let kfA = BEACH_CYCLE_KEYFRAMES[BEACH_CYCLE_KEYFRAMES.length - 1];
  let kfB = BEACH_CYCLE_KEYFRAMES[0];
  let span = 1 - kfA.t;
  let local = phase >= kfA.t ? (phase - kfA.t) : (phase + (1 - kfA.t));
  for (let i = 0; i < BEACH_CYCLE_KEYFRAMES.length - 1; i += 1) {
    const a = BEACH_CYCLE_KEYFRAMES[i];
    const b = BEACH_CYCLE_KEYFRAMES[i + 1];
    if (phase >= a.t && phase <= b.t) {
      kfA = a;
      kfB = b;
      span = b.t - a.t;
      local = phase - a.t;
      break;
    }
  }
  const rawT = span > 0 ? THREE.MathUtils.clamp(local / span, 0, 1) : 0;
  const s = rawT * rawT * (3 - 2 * rawT); // smoothstep for silky atmospheric transitions

  const lerpHex = (target, hexA, hexB) => {
    _dnColA.setHex(hexA);
    _dnColB.setHex(hexB);
    target.copy(_dnColA).lerp(_dnColB, s);
  };
  const lerpNum = (a, b) => a + (b - a) * s;

  // 1. Sky Dome, background & fog
  lerpHex(skyDome.material.uniforms.topColor.value, kfA.top, kfB.top);
  lerpHex(skyDome.material.uniforms.midColor.value, kfA.mid, kfB.mid);
  lerpHex(skyDome.material.uniforms.horizonColor.value, kfA.hor, kfB.hor);
  lerpHex(skyDome.material.uniforms.glowColor.value, kfA.glow, kfB.glow);
  lerpHex(skyDome.material.uniforms.accentColor.value, kfA.acc, kfB.acc);
  lerpHex(scene.background, kfA.mid, kfB.mid);
  lerpHex(scene.fog.color, kfA.fog, kfB.fog);

  // 2. Smooth Sun arc (Day: 0.0 -> 0.5) & Full Moon arc (Night: 0.5 -> 1.0)
  const sunArc = (phase / 0.5) * Math.PI; // 0 = east rise, PI/2 = zenith, PI = west set
  const sunX = Math.cos(sunArc) * 86;
  const sunY = Math.sin(sunArc) * 58 + 2;
  const sunZ = -84 - Math.sin(sunArc) * 8;
  beachCycleRefs.sunSprite.position.set(sunX, Math.max(-16, sunY), sunZ);
  beachCycleRefs.sunSpriteMat.opacity = lerpNum(kfA.sunOp, kfB.sunOp);
  beachCycleRefs.sunSprite.visible = beachCycleRefs.sunSpriteMat.opacity > 0.01;

  const moonPhase = ((phase - 0.5 + 1) % 1) / 0.5;
  const moonArc = THREE.MathUtils.clamp(moonPhase, 0, 1) * Math.PI;
  const moonX = Math.cos(moonArc) * 78;
  const moonY = Math.sin(moonArc) * 48 + 4;
  const moonZ = -86;
  beachCycleRefs.beachMoonSprite.position.set(moonX, Math.max(-16, moonY), moonZ);
  beachCycleRefs.beachMoonMat.opacity = lerpNum(kfA.moonOp, kfB.moonOp);
  beachCycleRefs.beachMoonSprite.visible = beachCycleRefs.beachMoonMat.opacity > 0.01;

  // 3. Twinkling stars & clouds tint
  const dayFactor = lerpNum(kfA.day, kfB.day);
  beachCycleRefs.beachStarsMat.opacity = lerpNum(kfA.starOp, kfB.starOp);
  lerpHex(_dnCloudCol, kfA.cloudTint, kfB.cloudTint);
  for (let i = 0; i < beachCycleRefs.beachCloudMats.length; i += 1) {
    const c = beachCycleRefs.beachCloudMats[i];
    c.mat.color.copy(_dnCloudCol);
    c.mat.opacity = c.baseOpacity * (0.72 + dayFactor * 0.28);
  }

  // 4. Lighting (Hemisphere, Key Sun/Moon Light & Coastal Bounce Fill)
  lerpHex(hemisphereLight.color, kfA.hemiSky, kfB.hemiSky);
  lerpHex(hemisphereLight.groundColor, kfA.hemiGnd, kfB.hemiGnd);
  hemisphereLight.intensity = lerpNum(kfA.hemiInt, kfB.hemiInt);

  lerpHex(moonLight.color, kfA.keyCol, kfB.keyCol);
  moonLight.intensity = lerpNum(kfA.keyInt, kfB.keyInt);
  const isNightDominant = phase >= 0.51 && phase <= 0.97;
  if (isNightDominant) {
    moonLight.position.set(moonX * .55, Math.max(16, moonY * .7), moonZ * .6);
  } else {
    moonLight.position.set(sunX * .55, Math.max(16, sunY * .7), sunZ * .6);
  }

  lerpHex(beachCycleRefs.beachFillLight.color, kfA.fillCol, kfB.fillCol);
  beachCycleRefs.beachFillLight.intensity = lerpNum(kfA.fillInt, kfB.fillInt);

  // 5. Foliage translucency + cozy night lantern/lighthouse boost
  beachCycleRefs.frondMat.emissiveIntensity = 0.20 + dayFactor * 0.42;
  beachCycleRefs.thatchMat.emissiveIntensity = 0.22 + (1 - dayFactor) * 0.24;
  beachCycleRefs.warmGlowSpriteMat.opacity = 0.42 + (1 - dayFactor) * 0.58;
  beachCycleRefs.beaconConeMat.opacity = 0.06 + (1 - dayFactor) * 0.28;

  // 6. Sync animated ocean shader uniforms seamlessly
  if (beachOceanUniforms) {
    beachOceanUniforms.uFogColor.value.copy(scene.fog.color);
    beachOceanUniforms.uDayFactor.value = dayFactor;
    if (isNightDominant) beachOceanUniforms.uSunPos.value.set(moonX, Math.max(10, moonY), moonZ);
    else beachOceanUniforms.uSunPos.value.set(sunX, Math.max(10, sunY), sunZ);
    lerpHex(beachOceanUniforms.uSkyReflLow.value, kfA.reflLow, kfB.reflLow);
    lerpHex(beachOceanUniforms.uSkyReflHigh.value, kfA.reflHigh, kfB.reflHigh);
    lerpHex(beachOceanUniforms.uSpecColor.value, kfA.spec, kfB.spec);
  }
}
window.__setBeachCyclePhase = (p) => {
  beachDayTime = (((Number(p) || 0) % 1) + 1) % 1 * BEACH_CYCLE_SECONDS;
  updateBeachDayNightCycle(0);
};

function applyArenaMap(mapId = "orbital") {
  activeMapId = mapId === "beach" ? "beach" : "orbital";
  const isBeach = activeMapId === "beach";
  orbitalEnvGroup.visible = !isBeach;
  beachEnvGroup.visible = isBeach;

  obstacles.length = 0;
  obstacles.push(...sharedObstacles, ...(isBeach ? beachObstacles : orbitalObstacles));

  ground.material = isBeach ? beachSandMaterial : groundMaterial;
  auxiliaryFloor.material = isBeach ? beachSandMaterial : groundMaterial;

  if (isBeach) {
    if (worldParticles?.material) {
      worldParticles.material.color.setHex(0xffe8b0);
      worldParticles.material.opacity = .16;
    }
    updateBeachDayNightCycle(0);
  } else {
    scene.background = new THREE.Color(0x030712);
    scene.fog.color.setHex(0x060d1c);
    skyDome.material.uniforms.topColor.value.setHex(0x02040a);
    skyDome.material.uniforms.midColor.value.setHex(0x061224);
    skyDome.material.uniforms.horizonColor.value.setHex(0x0b2138);
    skyDome.material.uniforms.glowColor.value.setHex(0x3ad6ff);
    skyDome.material.uniforms.accentColor.value.setHex(0x3b2c6e);
    hemisphereLight.color.setHex(0xc2ecff);
    hemisphereLight.groundColor.setHex(0x1c2838);
    hemisphereLight.intensity = 1.72;
    moonLight.color.setHex(0xd5faff);
    moonLight.position.set(-14, 24, 8);
    moonLight.intensity = 2.4;
    if (worldParticles?.material) {
      worldParticles.material.color.setHex(0x8edfd5);
      worldParticles.material.opacity = .68;
    }
  }

  // Theme spawn gate archways so Beach uses weathered timber + turquoise/coral glow instead of dark steel
  for (const gate of spawnGates) {
    if (gate.frameMaterial) {
      gate.frameMaterial.color.setHex(isBeach ? (gate.index % 2 ? 0x6b4628 : 0x7c5332) : (gate.index % 2 ? 0x2d444c : 0x344d53));
      gate.frameMaterial.roughness = isBeach ? .82 : .38;
      gate.frameMaterial.metalness = isBeach ? .1 : .72;
    }
    const gColor = isBeach ? (gate.index % 2 ? 0xffa047 : 0x38e8d6) : (gate.index % 2 ? 0xff8b3d : 0x43f4d0);
    if (gate.portalMaterial) gate.portalMaterial.color.setHex(gColor);
    if (gate.padMaterial) gate.padMaterial.color.setHex(gColor);
    if (gate.stripMaterial) gate.stripMaterial.color.setHex(gColor);
  }

  const inGameLock = matchStarted && !missionComplete && !gameOver;
  const mapLocked = inGameLock || Boolean(coop?.isActive?.());
  document.querySelectorAll("#solo-map-picker .map-chip").forEach((chip) => {
    const selected = (soloMapSelected || mapLocked) && chip.dataset.map === activeMapId;
    chip.classList.toggle("active", selected);
    chip.setAttribute("aria-pressed", String(selected));
    chip.disabled = mapLocked;
  });
  const coopMapSelect = document.querySelector("#coop-map-select");
  if (coopMapSelect && coopMapSelect.value !== activeMapId && !coop?.isActive?.()) {
    coopMapSelect.value = activeMapId;
  }
}

function buildSpawnGate(point,index){
  const [x,z]=point;const edgeZ=Math.abs(z)>20;
  const group=new THREE.Group();group.position.set(x,0,z);if(!edgeZ)group.rotation.y=Math.PI/2;scene.add(group);
  const frameMaterial=new THREE.MeshStandardMaterial({color:index%2?0x2d444c:0x344d53,roughness:.38,metalness:.72});
  const gateColor=index%2?0xff8b3d:0x43f4d0;
  const stripMaterial=new THREE.MeshBasicMaterial({color:gateColor});
  const portalMaterial=new THREE.MeshBasicMaterial({color:gateColor,transparent:true,opacity:.1,depthWrite:false,side:THREE.DoubleSide});
  for(const side of [-1,1]){
    const pillar=new THREE.Mesh(new RoundedBoxGeometry(.24,2.8,.42,2,.04),frameMaterial);pillar.position.set(side*1.15,1.4,0);group.add(pillar);
    const strip=new THREE.Mesh(new THREE.BoxGeometry(.055,2.15,.035),stripMaterial);strip.position.set(side*1.15,1.42,.24);group.add(strip);
    const px = edgeZ ? x + side * 1.15 : x;
    const pz = edgeZ ? z : z + side * 1.15;
    sharedObstacles.push({ minX: px - .24, maxX: px + .24, minZ: pz - .26, maxZ: pz + .26, height: 3.1, playerOnly: true });
  }
  // Block player from walking into/through enemy spawn portals while still letting enemies spawn and walk out cleanly
  if (edgeZ) {
    sharedObstacles.push({ minX: x - 1.35, maxX: x + 1.35, minZ: z - .36, maxZ: z + .36, height: 3.1, playerOnly: true });
  } else {
    sharedObstacles.push({ minX: x - .36, maxX: x + .36, minZ: z - 1.35, maxZ: z + 1.35, height: 3.1, playerOnly: true });
  }
  const header=new THREE.Mesh(new RoundedBoxGeometry(2.55,.3,.5,2,.05),frameMaterial);header.position.set(0,2.72,0);group.add(header);
  const portal=new THREE.Mesh(new THREE.PlaneGeometry(1.95,2.25),portalMaterial);portal.position.set(0,1.25,.04);group.add(portal);
  const padMaterial=new THREE.MeshBasicMaterial({color:gateColor,transparent:true,opacity:.48});
  const pad=new THREE.Mesh(new THREE.RingGeometry(.7,1.08,24),padMaterial);pad.rotation.x=-Math.PI/2;pad.position.set(0,.035,edgeZ?(z>0?-.9:.9):(x>0?-.9:.9));group.add(pad);
  spawnGates.push({group,portal,pad,frameMaterial,stripMaterial,portalMaterial,padMaterial,flash:0,index});
}
spawnPoints.forEach(buildSpawnGate);

// Initialize obstacles for default Orbital Station map (after spawn gates & machines registered into sharedObstacles!)
applyArenaMap("orbital");

function updateSpawnGates(delta,elapsed){
  for(const gate of spawnGates){
    gate.flash=Math.max(0,gate.flash-delta*1.4);
    const idle=.09+Math.sin(elapsed*1.7+gate.index)*.025;
    gate.portalMaterial.opacity=idle+gate.flash*.72;
    gate.padMaterial.opacity=.35+Math.sin(elapsed*2.4+gate.index)*.1+gate.flash*.5;
    gate.pad.rotation.z+=delta*(.35+gate.flash*3);
  }
}

// Distant skyline silhouettes (Orbital Station only so skyscrapers never float in the Beach ocean!).
const skylineDecorations=[];
for (let i = 0; i < 18; i += 1) {
  const angle = (i / 32) * Math.PI * 2;
  const radius = 37 + Math.random() * 10;
  const height = 4 + Math.random() * 14;
  skylineDecorations.push(addBox(Math.cos(angle) * radius, height / 2 - .5, Math.sin(angle) * radius,
    2 + Math.random() * 5, height, 2 + Math.random() * 5, 0x0d181e, false, orbitalEnvGroup, orbitalObstacles));
}

// Star-like dust particles.
const particleCount = 220;
const particlePositions = new Float32Array(particleCount * 3);
for (let i = 0; i < particleCount; i += 1) {
  let x,z,clearOfGate;
  do{
    x=(Math.random()-.5)*100;z=(Math.random()-.5)*100;
    clearOfGate=spawnPoints.every(([sx,sz])=>(x-sx)**2+(z-sz)**2>25);
  }while(!clearOfGate);
  particlePositions[i * 3]=x;
  particlePositions[i * 3 + 1]=2+Math.random()*28;
  particlePositions[i * 3 + 2]=z;
}
const particlesGeometry = new THREE.BufferGeometry();
particlesGeometry.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
worldParticles=new THREE.Points(particlesGeometry, new THREE.PointsMaterial({
  color: 0x8edfd5, size: .045, transparent: true, opacity: .55,
}));
scene.add(worldParticles);

function updateGraphicsReadout(fps=0){
  const preset=GRAPHICS_PRESETS[activeGraphicsPreset];
  if(graphicsEffectiveEl)graphicsEffectiveEl.textContent=graphicsMode==="auto"
    ?`AUTO // ${preset.label}`
    :preset.label;
  if(graphicsDetailsEl){
    const dust=Math.max(0,Math.round(particleCount*preset.particles));
    const fpsCopy=fps>0?` // ${Math.round(fps)} FPS`:"";
    graphicsDetailsEl.textContent=`${renderScale.toFixed(2)}X RENDER // FULL MODELS // ${Math.round(preset.povDetail*100)}% POV FX // ${dust} PARTICLES // ${preset.repairDrones} REPAIR DRONES${fpsCopy}${graphicsMode==="auto"?" // LIVE TUNING":" // MANUAL LOCK"}`;
  }
}

function modelMeshImportance(mesh){
  const scale=mesh.userData.baseScale||mesh.scale;
  const volume=Math.abs(scale.x*scale.y*scale.z);
  const footprint=Math.max(Math.abs(scale.x),Math.abs(scale.y),Math.abs(scale.z));
  const name=String(mesh.name||"").toLowerCase();
  let score=Math.cbrt(Math.max(.000001,volume))*.7+footprint*.3;
  if(/shield|weapon|carbine|baton|blade|cleaver|cannon|visor|eye|fang|foot/.test(name))score+=3;
  if(mesh.material?.transparent||Number(mesh.material?.transmission)>0)score-=.45;
  return score;
}

function addLargestRigMeshes(part,count,target){
  if(!part)return;
  const meshes=[];
  if(part.isMesh)meshes.push(part);
  else part.traverse((child)=>{if(child.isMesh&&!child.userData.enemyVisualFx&&!child.userData.crawlerDamageFx)meshes.push(child);});
  meshes.sort((a,b)=>modelMeshImportance(b)-modelMeshImportance(a));
  meshes.slice(0,count).forEach((mesh)=>target.add(mesh));
}

function prepareEnemyGraphicsDetail(enemy){
  if(enemy.graphicsModelMeshes)return;
  const all=[];
  enemy.group.traverse((child)=>{
    if(!child.isMesh||child.userData.enemyVisualFx||child.userData.crawlerDamageFx||child.userData.hostileTrackingShell)return;
    child.userData.graphicsBaseVisible=child.visible;
    all.push(child);
  });
  const essential=new Set();
  addLargestRigMeshes(enemy.parts.body,4,essential);
  addLargestRigMeshes(enemy.parts.head,3,essential);
  enemy.parts.legs.forEach((part)=>addLargestRigMeshes(part,2,essential));
  enemy.parts.arms.forEach((part)=>addLargestRigMeshes(part,2,essential));
  enemy.parts.weapons.forEach((part)=>addLargestRigMeshes(part,3,essential));
  all.forEach((mesh)=>{
    if(/shield|weapon|carbine|baton|blade|cleaver|cannon|visor|eye|fang|foot/.test(String(mesh.name||"").toLowerCase()))essential.add(mesh);
  });
  enemy.graphicsModelMeshes=all;
  enemy.graphicsEssentialMeshes=essential;
  enemy.graphicsOptionalMeshes=all.filter((mesh)=>!essential.has(mesh)).sort((a,b)=>modelMeshImportance(b)-modelMeshImportance(a));
}

function setEnemyMeshLodAllowed(mesh,allowed){
  mesh.userData.graphicsLodAllowed=allowed;
  if(!allowed){mesh.userData.graphicsLodHidden=true;mesh.visible=false;}
  else if(mesh.userData.graphicsLodHidden){mesh.userData.graphicsLodHidden=false;mesh.visible=mesh.userData.graphicsBaseVisible!==false;}
}

function applyEnemyGraphicsDetail(enemy){
  prepareEnemyGraphicsDetail(enemy);
  const preset=GRAPHICS_PRESETS[activeGraphicsPreset];
  const visibleOptional=Math.ceil(enemy.graphicsOptionalMeshes.length*preset.modelDetail);
  enemy.graphicsEssentialMeshes.forEach((mesh)=>{
    const costlyTransparency=(mesh.material?.transparent||Number(mesh.material?.transmission)>0)&&/viewport|glass|smoke|aura|halo/.test(String(mesh.name||"").toLowerCase());
    setEnemyMeshLodAllowed(mesh,preset.transparentDetail||!costlyTransparency);
  });
  enemy.graphicsOptionalMeshes.forEach((mesh,index)=>{
    const transparent=mesh.material?.transparent||Number(mesh.material?.transmission)>0;
    setEnemyMeshLodAllowed(mesh,index<visibleOptional&&(preset.transparentDetail||!transparent));
  });
}

function enforceEnemyGraphicsDetail(enemy){
  enemy.graphicsModelMeshes?.forEach((mesh)=>{if(mesh.userData.graphicsLodAllowed===false)mesh.visible=false;});
}

function applyRepairDroneGraphicsDetail(group){
  if(!group)return;
  if(!group.userData.graphicsOptionalMeshes){
    const meshes=[];group.traverse((child)=>{if(child.isMesh){child.userData.graphicsBaseVisible=child.visible;meshes.push(child);}});
    const ordered=[...meshes].sort((a,b)=>modelMeshImportance(b)-modelMeshImportance(a));
    const essential=new Set(ordered.slice(0,8));
    const droneParts=group.userData.repairDroneParts;
    if(droneParts){essential.add(droneParts.eye);essential.add(droneParts.emitter);droneParts.rotors.forEach((rotor)=>addLargestRigMeshes(rotor,1,essential));}
    group.userData.graphicsEssentialMeshes=essential;
    group.userData.graphicsOptionalMeshes=meshes.filter((mesh)=>!essential.has(mesh)).sort((a,b)=>modelMeshImportance(b)-modelMeshImportance(a));
  }
  const preset=GRAPHICS_PRESETS[activeGraphicsPreset];
  const optional=group.userData.graphicsOptionalMeshes,visibleCount=Math.ceil(optional.length*preset.modelDetail);
  group.userData.graphicsEssentialMeshes.forEach((mesh)=>setEnemyMeshLodAllowed(mesh,true));
  optional.forEach((mesh,index)=>setEnemyMeshLodAllowed(mesh,index<visibleCount&&(preset.transparentDetail||!mesh.material?.transparent)));
}

function targetRenderScale(preset=GRAPHICS_PRESETS[activeGraphicsPreset]){
  const multiplier=graphicsMode==="auto"?autoResolutionMultiplier:1;
  return Math.max(.45,Math.min(window.devicePixelRatio||1,preset.pixelRatio*multiplier));
}

function applyRenderScale(){
  const nextScale=targetRenderScale();
  if(Math.abs(nextScale-renderScale)<.005)return;
  renderScale=nextScale;
  renderer.setPixelRatio(renderScale);
  renderer.setSize(window.innerWidth,window.innerHeight);
}

function applyGraphicsPreset(presetName,{resetSamples=true}={}){
  if(!GRAPHICS_PRESETS[presetName])return;
  activeGraphicsPreset=presetName;
  const preset=GRAPHICS_PRESETS[presetName];
  applyRenderScale();
  setEnemyModelAnisotropy(Math.min(preset.anisotropy,renderer.capabilities.getMaxAnisotropy()));
  const visibleParticles=Math.round(particleCount*preset.particles);
  worldParticles.geometry.setDrawRange(0,visibleParticles);
  worldParticles.visible=visibleParticles>0;
  camera.far=Math.max(preset.cameraFar,165);camera.updateProjectionMatrix();
  renderer.toneMapping=preset.toneMapping?THREE.ACESFilmicToneMapping:THREE.NoToneMapping;
  renderer.toneMappingExposure=preset.toneMapping?1.32:1.08;
  hemisphereLight.intensity=preset.toneMapping?1.72:1.4;
  moonHalo.visible=preset.effectDensity>=.7;
  const showCones=preset.effectDensity>=.5;
  for(let i=0;i<cyberCones.length;i+=1){if(cyberCones[i].mesh)cyberCones[i].mesh.visible=showCones;}
  setEnemyEffectQuality(preset.effectDensity);
  setEnemySkillEffectQuality(preset.effectDensity);
  const visibleSkyline=Math.ceil(skylineDecorations.length*preset.skyline);
  skylineDecorations.forEach((mesh,index)=>{mesh.visible=index<visibleSkyline;});
  enemies.forEach((enemy)=>{
    applyEnemyGraphicsDetail(enemy);
    enemy.repairDrones?.forEach((drone)=>applyRepairDroneGraphicsDetail(drone.group));
  });
  abilityEffects.forEach((effect)=>{
    if(effect.mesh.children.length<=1)return;
    const visibleChildren=Math.max(1,Math.ceil(effect.mesh.children.length*preset.effectDensity));
    effect.mesh.children.forEach((child,index)=>{child.visible=index<visibleChildren;});
  });
  document.body.dataset.graphics=activeGraphicsPreset;
  if(resetSamples){qualityTime=0;qualityFrames=0;qualityRecoverySamples=0;qualityLowSamples=0;}
  updateGraphicsReadout();
}

if(graphicsMode==="auto"&&renderer.capabilities.maxTextureSize<=4096&&GRAPHICS_ORDER.indexOf(activeGraphicsPreset)>2){
  activeGraphicsPreset="medium";
}
if(graphicsSelectEl){
  graphicsSelectEl.value=graphicsMode;
  graphicsSelectEl.addEventListener("change",()=>{
    const requested=graphicsSelectEl.value;
    graphicsMode=requested==="auto"||GRAPHICS_PRESETS[requested]?requested:"auto";
    autoResolutionMultiplier=1;
    try{localStorage.setItem(GRAPHICS_STORAGE_KEY,graphicsMode);}catch{}
    applyGraphicsPreset(graphicsMode==="auto"?detectGraphicsPreset():graphicsMode);
  });
}
applyGraphicsPreset(activeGraphicsPreset);


// Each entry is [enemy type, amount]. Low-tier pressure units remain relevant
// throughout the game while stronger control, support and siege units are added.
const WAVE_PLAN = [
  [[1,6]], [[1,6],[2,2]], [[1,5],[2,3],[3,2]], [[1,4],[2,3],[3,3]], [[1,4],[2,4],[3,3]],
  [[1,3],[2,4],[3,4],[4,1]], [[1,3],[2,3],[3,4],[4,3]], [[1,3],[2,3],[3,4],[4,4]], [[1,3],[2,3],[3,4],[4,4],[5,1]], [[1,3],[2,3],[3,4],[4,4],[5,2]],
  [[1,3],[3,3],[4,3],[5,3],[6,2]], [[1,3],[2,2],[4,3],[5,3],[6,3]], [[2,3],[3,3],[4,3],[5,3],[6,3]], [[1,2],[3,3],[5,3],[6,4],[7,3]], [[2,3],[4,3],[5,3],[6,4],[7,3]],
  [[1,3],[3,3],[5,3],[6,4],[7,4]], [[2,3],[4,3],[6,4],[7,4],[8,3]], [[1,3],[3,3],[5,3],[7,4],[8,4]], [[2,3],[4,3],[6,4],[7,4],[8,3],[9,2]], [[1,3],[3,3],[5,3],[7,3],[8,3],[9,2],[10,2]],
  [[1,3],[4,3],[6,3],[8,3],[9,3],[10,2],[11,2]], [[2,3],[3,3],[5,3],[7,3],[9,3],[10,2],[11,3]], [[1,3],[4,3],[6,3],[8,3],[10,3],[11,3],[12,2]], [[2,3],[5,3],[7,3],[9,3],[10,3],[11,3],[12,3]], [[1,3],[3,3],[6,3],[8,3],[10,3],[11,3],[12,3],[13,2]],
  [[2,3],[4,3],[7,3],[9,3],[11,4],[12,3],[13,3]], [[1,3],[5,3],[8,3],[10,3],[11,4],[12,3],[13,3]], [[2,3],[3,3],[7,3],[9,3],[11,4],[12,3],[13,3]], [[1,3],[4,3],[6,3],[8,3],[10,3],[12,3],[13,3],[14,2]], [[2,3],[5,3],[7,3],[9,3],[11,3],[12,3],[13,3],[14,3]],
  [[1,3],[4,3],[6,3],[9,3],[11,3],[13,3],[14,3],[15,2]], [[2,3],[5,3],[7,3],[10,3],[12,3],[13,3],[14,3],[15,3]], [[1,3],[6,3],[8,3],[11,3],[13,3],[14,3],[15,3],[16,2]], [[2,3],[4,3],[7,3],[9,3],[12,3],[14,3],[15,3],[16,3]], [[1,3],[5,3],[8,3],[10,3],[13,3],[15,3],[16,3]],
  [[2,3],[7,3],[9,3],[12,3],[15,3],[16,3],[17,2]], [[1,3],[6,3],[8,3],[11,3],[15,3],[16,3],[17,3]], [[2,3],[7,3],[10,3],[12,3],[15,3],[16,3],[17,3]], [[1,3],[6,3],[9,3],[11,3],[16,3],[17,3],[18,2]], [[2,3],[7,3],[10,3],[12,3],[15,3],[17,3],[18,3]],
  [[1,4],[4,3],[7,3],[10,3],[12,3],[14,3],[16,3],[18,2]], [[2,4],[5,3],[6,3],[9,3],[11,3],[13,3],[17,3],[18,2]], [[1,3],[3,3],[7,3],[8,3],[10,2],[12,3],[14,3],[16,3],[18,3]], [[2,3],[4,3],[5,2],[6,3],[9,3],[11,3],[13,3],[15,3],[17,3],[18,2]], [[1,3],[3,3],[7,3],[10,3],[12,3],[14,3],[16,3],[18,3],[19,1]],
  [[2,3],[4,3],[8,3],[9,2],[11,3],[13,3],[17,3],[18,3],[19,2]], [[1,3],[5,3],[7,3],[10,3],[12,3],[16,3],[17,3],[18,3],[19,2]], [[2,3],[3,3],[6,3],[8,3],[9,2],[11,3],[14,3],[17,3],[18,3],[19,2]], [[1,3],[4,3],[7,3],[10,3],[12,3],[14,3],[16,3],[17,3],[18,3],[19,3]], [[20,1],[1,3],[3,3],[6,3],[8,3],[12,3],[14,3],[16,3],[17,3],[18,3],[19,2]],
];

totalEl.textContent = String(MAX_WAVES);

const enemyBodyGeometry = new THREE.BoxGeometry(.72, 1.15, .58);
const enemyHeadGeometry = new THREE.BoxGeometry(.52, .42, .48);
const enemyEyeGeometry = new THREE.SphereGeometry(.085, 8, 6);
const enemyShieldGeometry = new THREE.BoxGeometry(.95, 1.25, .1);
const miniRepairDroneBodyMaterial=new THREE.MeshStandardMaterial({color:0x164b2d,emissive:0x0c6a38,emissiveIntensity:.72,roughness:.28,metalness:.82});
const miniRepairDroneMetalMaterial=new THREE.MeshStandardMaterial({color:0x74d99a,roughness:.2,metalness:.92});
const miniRepairDroneDarkMaterial=new THREE.MeshStandardMaterial({color:0x06110c,emissive:0x062416,emissiveIntensity:.35,roughness:.36,metalness:.88});
const miniRepairDroneGlowMaterial=new THREE.MeshBasicMaterial({color:0x4dff8a,transparent:true,opacity:.95});
const repairDroneUp=new THREE.Vector3(0,1,0),repairDroneBeamDirection=new THREE.Vector3(),repairDroneTarget=new THREE.Vector3();
const repairDroneCurveA=new THREE.Vector3(),repairDroneCurveC=new THREE.Vector3();
const repairDroneAnchor=new THREE.Vector3(),repairDroneOutward=new THREE.Vector3(),repairDroneRaycaster=new THREE.Raycaster();
const repairDroneModelBounds=new THREE.Box3(),repairDronePartBounds=new THREE.Box3(),repairDroneBoundsCenter=new THREE.Vector3(),repairDroneBoundsSize=new THREE.Vector3();
const enemyFloorBounds=new THREE.Box3(),enemyFloorMeshBounds=new THREE.Box3();

function keepEnemyAboveArenaFloor(enemy,clearance=.012){
  if(!enemy?.group||!enemy.repairSurfaceMeshes?.length)return;
  enemy.group.updateMatrixWorld(true);enemyFloorBounds.makeEmpty();
  for(const mesh of enemy.repairSurfaceMeshes){
    if(!mesh.visible||!mesh.geometry)continue;
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    if(!mesh.geometry.boundingBox)continue;
    enemyFloorMeshBounds.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
    enemyFloorBounds.union(enemyFloorMeshBounds);
  }
  if(Number.isFinite(enemyFloorBounds.min.y)&&enemyFloorBounds.min.y<clearance)enemy.group.position.y+=clearance-enemyFloorBounds.min.y;
}

function enemyRepairAnchorPosition(enemy,index,target=repairDroneAnchor){
  const anchors=enemy.parts?.repairAnchors;
  if(anchors?.length){anchors[index%anchors.length].getWorldPosition(target);return target;}
  return target.set(enemy.group.position.x,enemy.group.position.y+Math.max(.45,enemy.type.scale*.65),enemy.group.position.z);
}

function enemyRandomRepairSectionPosition(enemy,droneIndex,cycleIndex,target=repairDroneAnchor){
  const surfaces=enemy.repairSurfaceMeshes;
  if(!surfaces?.length)return enemyRepairAnchorPosition(enemy,droneIndex,target);
  // A stable hash changes only when a new repair route begins. This avoids
  // flicker while distributing the four lasers across different real meshes.
  const hash=Math.abs(Math.sin((cycleIndex+1)*91.733+(droneIndex+1)*37.719+(enemy.seed||0)*11.17));
  const meshIndex=Math.min(surfaces.length-1,Math.floor(hash*surfaces.length));
  surfaces[meshIndex].getWorldPosition(target);
  return target;
}

function measureRepairDroneOrbit(enemy){
  const repairKey=enemy.tamedRepairStartedAt??-1;
  if(enemy.repairDroneOrbitMetrics?.repairKey===repairKey)return enemy.repairDroneOrbitMetrics;
  enemy.group.updateMatrixWorld(true);
  repairDroneModelBounds.makeEmpty();
  for(const mesh of enemy.repairSurfaceMeshes||[]){
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    repairDronePartBounds.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
    repairDroneModelBounds.union(repairDronePartBounds);
  }
  if(repairDroneModelBounds.isEmpty()){
    repairDroneBoundsCenter.set(enemy.group.position.x,enemy.group.position.y+Math.max(.45,enemy.type.scale*.65),enemy.group.position.z);
    repairDroneBoundsSize.set(enemy.type.scale*1.4,enemy.type.scale,enemy.type.scale*1.4);
  }else{
    repairDroneModelBounds.getCenter(repairDroneBoundsCenter);
    repairDroneModelBounds.getSize(repairDroneBoundsSize);
  }
  const bodyRadius=Math.max(repairDroneBoundsSize.x,repairDroneBoundsSize.z)*.5;
  const clearance=THREE.MathUtils.clamp(.38+bodyRadius*.14,.46,.9);
  enemy.repairDroneOrbitMetrics={
    repairKey,
    center:repairDroneBoundsCenter.clone(),
    radius:Math.max(.9,bodyRadius+clearance),
    minRadius:Math.max(.75,bodyRadius+clearance*.68),
    minY:Math.max(.34,repairDroneModelBounds.isEmpty()?repairDroneBoundsCenter.y-.1:repairDroneModelBounds.min.y+.18),
    maxY:Math.max(.8,repairDroneModelBounds.isEmpty()?repairDroneBoundsCenter.y+.65:repairDroneModelBounds.max.y+clearance*.72),
  };
  return enemy.repairDroneOrbitMetrics;
}

function enemyRepairSurfacePosition(enemy,dronePosition,anchorPosition,target=repairDroneTarget){
  repairDroneBeamDirection.subVectors(anchorPosition,dronePosition);
  const distance=repairDroneBeamDirection.length();
  if(distance>.001&&enemy.repairSurfaceMeshes?.length){
    repairDroneRaycaster.set(dronePosition,repairDroneBeamDirection.multiplyScalar(1/distance));
    repairDroneRaycaster.near=.02;repairDroneRaycaster.far=distance+.45;
    const hit=repairDroneRaycaster.intersectObjects(enemy.repairSurfaceMeshes,false)[0];
    if(hit){target.copy(hit.point);return target;}
  }
  return target.copy(anchorPosition);
}

function buildRepairDroneRoute(start,end){
  const startCell=nearestWalkableCell(worldToNav(start.x),worldToNav(start.z));
  const endCell=nearestWalkableCell(worldToNav(end.x),worldToNav(end.z));
  const direct={points:[start.clone(),end.clone()],cumulative:[0,Math.hypot(end.x-start.x,end.z-start.z)]};direct.totalLength=direct.cumulative[1];
  if(!startCell||!endCell)return direct;
  const parents=new Int32Array(NAV_SIZE*NAV_SIZE);parents.fill(-1);
  const queue=new Int32Array(NAV_SIZE*NAV_SIZE);let head=0,tail=0;
  const startIndex=navIndex(startCell.x,startCell.z),endIndex=navIndex(endCell.x,endCell.z);
  queue[tail++]=startIndex;parents[startIndex]=startIndex;
  const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  while(head<tail&&parents[endIndex]===-1){
    const current=queue[head++],cx=current%NAV_SIZE,cz=Math.floor(current/NAV_SIZE);
    for(const [dx,dz] of directions){
      const nx=cx+dx,nz=cz+dz;if(nx<0||nz<0||nx>=NAV_SIZE||nz>=NAV_SIZE)continue;
      const next=navIndex(nx,nz);if(!navWalkable[next]||parents[next]!==-1)continue;
      if(dx!==0&&dz!==0&&(!navWalkable[navIndex(cx+dx,cz)]||!navWalkable[navIndex(cx,cz+dz)]))continue;
      parents[next]=current;queue[tail++]=next;
    }
  }
  if(parents[endIndex]===-1)return direct;
  const cells=[];let current=endIndex;
  while(current!==startIndex){cells.push(current);current=parents[current];}cells.push(startIndex);cells.reverse();
  const points=[start.clone()];
  let previousDx=null,previousDz=null;
  for(let index=1;index<cells.length;index+=1){
    const previous=cells[index-1],cell=cells[index];
    const dx=cell%NAV_SIZE-previous%NAV_SIZE,dz=Math.floor(cell/NAV_SIZE)-Math.floor(previous/NAV_SIZE);
    if(previousDx!==null&&(dx!==previousDx||dz!==previousDz)){
      points.push(new THREE.Vector3(navToWorld(previous%NAV_SIZE),0,navToWorld(Math.floor(previous/NAV_SIZE))));
    }
    previousDx=dx;previousDz=dz;
  }
  if(cells.length>1){const last=cells[cells.length-1];points.push(new THREE.Vector3(navToWorld(last%NAV_SIZE),0,navToWorld(Math.floor(last/NAV_SIZE))));}
  points.push(end.clone());
  const cumulative=[0];
  for(let index=1;index<points.length;index+=1)cumulative.push(cumulative[index-1]+Math.hypot(points[index].x-points[index-1].x,points[index].z-points[index-1].z));
  return {points,cumulative,totalLength:Math.max(.001,cumulative[cumulative.length-1])};
}

function setRepairDroneRoutePosition(output,start,end,route,t){
  const travel=THREE.MathUtils.smootherstep(t,0,1),distance=route.totalLength*travel;
  let segment=1;while(segment<route.cumulative.length-1&&route.cumulative[segment]<distance)segment+=1;
  const segmentStart=route.cumulative[segment-1],segmentLength=Math.max(.001,route.cumulative[segment]-segmentStart),segmentProgress=(distance-segmentStart)/segmentLength;
  output.copy(route.points[segment-1]).lerp(route.points[segment],segmentProgress);
  output.y=THREE.MathUtils.lerp(start.y,end.y,travel);
  return output;
}

function steerRepairDroneAlongFlight(drone,delta,roll=0){
  repairDroneCurveC.subVectors(drone.group.position,drone.previousFlightPosition);
  if(repairDroneCurveC.lengthSq()>.000001){
    const targetYaw=Math.atan2(repairDroneCurveC.x,repairDroneCurveC.z);
    const yawDifference=Math.atan2(Math.sin(targetYaw-drone.group.rotation.y),Math.cos(targetYaw-drone.group.rotation.y));
    drone.group.rotation.y+=yawDifference*Math.min(1,delta*9);
  }
  drone.group.rotation.z=THREE.MathUtils.lerp(drone.group.rotation.z,roll,Math.min(1,delta*8));
  drone.previousFlightPosition.copy(drone.group.position);
}

function pulseRepairDroneLights(drone,pulse=1){
  drone.eyes?.forEach((lens,lensIndex)=>{
    const lensPulse=pulse*(lensIndex===1?1.12:.92);
    lens.scale.set(.035*lensPulse,.035*lensPulse,.018*lensPulse);
  });
  if(drone.emitter)drone.emitter.scale.set(.075*pulse,.035,.075*pulse);
}

const hostileArrowCanvas=document.createElement("canvas");hostileArrowCanvas.width=256;hostileArrowCanvas.height=256;
const hostileArrowContext=hostileArrowCanvas.getContext("2d");
hostileArrowContext.shadowColor="#ff243f";hostileArrowContext.shadowBlur=20;hostileArrowContext.fillStyle="#ff3048";
hostileArrowContext.fillRect(108,22,40,94);
hostileArrowContext.beginPath();hostileArrowContext.moveTo(48,104);hostileArrowContext.lineTo(208,104);hostileArrowContext.lineTo(128,220);hostileArrowContext.closePath();hostileArrowContext.fill();
hostileArrowContext.shadowBlur=0;hostileArrowContext.fillStyle="#fff0f2";hostileArrowContext.font="900 18px monospace";hostileArrowContext.textAlign="center";hostileArrowContext.fillText("HOSTILE",128,85);
const hostileArrowTexture=new THREE.CanvasTexture(hostileArrowCanvas);hostileArrowTexture.colorSpace=THREE.SRGBColorSpace;

// Lightweight first-person weapon built from simple geometry.
const gun = new THREE.Group();
gun.position.set(.48, -.4, -.78);
camera.add(gun);

// Distinct first-person 3D models for all 10 Slot Machine weapons.
const secondaryGunPivot = new THREE.Group();
secondaryGunPivot.position.copy(gun.position);
secondaryGunPivot.visible = false;
camera.add(secondaryGunPivot);
const secondaryGunModels = new Map();
const secondaryMuzzleOffsets = new Map();

function buildSecondaryWeaponModel(id) {
  const group = new THREE.Group();
  const polymer = material(0x11161c, .7, .2);
  const rubber = material(0x0b0e11, .86, .08);
  const gunmetal = material(0x28313b, .32, .88);
  const darkAlloy = material(0x161c24, .44, .78);
  const chrome = material(0x8898a6, .18, .96);
  const brass = material(0xb88b3a, .26, .92);
  const ceramicWhite = material(0xd7dee5, .36, .22);
  const coyoteFde = material(0x7c684f, .58, .18);
  const oliveDrab = material(0x3a4738, .62, .2);
  const cobaltAnodized = material(0x1f3d68, .28, .82);
  const copperAlloy = material(0x8c4f32, .28, .88);
  const crimsonAlloy = material(0x521d2b, .34, .78);
  const glove = material(0x18222a, .65, .35);
  const opticGlass = new THREE.MeshStandardMaterial({
    color: 0x0e2a36,
    roughness: .08,
    metalness: .95,
    transparent: true,
    opacity: .42,
  });

  const addPart = (geom, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = group) => {
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(x, y, z);
    if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
    parent.add(mesh);
    return mesh;
  };
  const makeSubGroup = () => {
    const sg = new THREE.Group();
    group.add(sg);
    return sg;
  };
  const reloadPart = makeSubGroup();
  const actionPart = makeSubGroup();
  group.userData.reloadPart = reloadPart;
  group.userData.actionPart = actionPart;
  const glow = (hex, opacity = .9) => new THREE.MeshBasicMaterial({
    color: hex,
    transparent: opacity < 1,
    opacity,
  });
  // Extrude a sleek 2D (z, y) side-profile centered on X = 0 for non-blocky contoured bodies/stocks/mags.
  const extrudeProfile = (pts, width, bevel = .012) => {
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) shape.lineTo(pts[i][0], pts[i][1]);
    shape.closePath();
    const depth = Math.max(.008, width - bevel * 2);
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 8,
    });
    geom.translate(0, 0, -depth * 0.5);
    geom.rotateY(-Math.PI / 2); // Local shape X becomes -Z (forward), shape Y stays Y (up)
    return geom;
  };
  // Tapered cylindrical barrel / suppressor / muzzle-brake profile along -Z.
  const latheBarrel = (rzPairs, segs = 18) => {
    const pts = rzPairs.map(([r, z]) => new THREE.Vector2(Math.max(0.001, r), z));
    const geom = new THREE.LatheGeometry(pts, segs);
    geom.rotateX(-Math.PI / 2);
    return geom;
  };
  const addRail = (y, zStart, zEnd, width = .062, mat = darkAlloy) => {
    const len = Math.abs(zEnd - zStart);
    const zMid = (zStart + zEnd) * .5;
    addPart(new RoundedBoxGeometry(width, .014, len, 2, .004), mat, 0, y, zMid);
    const steps = Math.max(3, Math.floor(len / .055));
    for (let i = 0; i < steps; i += 1) {
      const z = zStart - (i + .5) * (len / steps);
      addPart(new RoundedBoxGeometry(width * 1.05, .012, .022, 1, .003), gunmetal, 0, y + .01, z);
    }
  };
  const addBolts = (xOffset, y, zValues, mat = chrome) => {
    for (const side of [-1, 1]) {
      for (const z of zValues) {
        addPart(new THREE.CylinderGeometry(.008, .008, .012, 10), mat, side * xOffset, y, z, 0, 0, Math.PI / 2);
      }
    }
  };
  const addGripAndGuard = (gripZ, stockLen = .32, hasStock = true, gripMat = polymer, stockMat = darkAlloy) => {
    // Contoured ergonomic pistol grip + beaver-tail backstrap
    addPart(extrudeProfile([
      [-.035, 0], [.05, 0], [.095, -.16], [.085, -.2], [.01, -.185], [-.035, -.05]
    ], .052, .014), gripMat, 0, -.02, gripZ);
    // Curved trigger guard & contoured trigger
    addPart(extrudeProfile([
      [.03, -.02], [.145, -.02], [.155, -.095], [.035, -.105], [.03, -.085], [.125, -.078], [.122, -.038], [.03, -.038]
    ], .02, .004), darkAlloy, 0, -.035, gripZ - .17);
    addPart(new THREE.CylinderGeometry(.005, .006, .044, 8), chrome, 0, -.09, gripZ - .082, .28, 0, 0);
    if (hasStock) {
      // Sleek swept skeletonized/adjustable space carbine stock
      addPart(extrudeProfile([
        [-.02, .045], [stockLen, .038], [stockLen + .04, -.085], [stockLen - .02, -.09], [.12, -.035], [-.02, -.045]
      ], .058, .014), stockMat, 0, 0, gripZ + .02);
      addPart(new RoundedBoxGeometry(.068, .125, .03, 2, .012), rubber, 0, -.02, gripZ + stockLen + .045);
    }
  };
  const addHoloOptic = (y, z, dotHex, housingMat = darkAlloy) => {
    addPart(new RoundedBoxGeometry(.078, .022, .13, 2, .006), housingMat, 0, y, z);
    // Swept angled reflex shroud
    addPart(new THREE.CylinderGeometry(.044, .05, .095, 16, 1, true, -Math.PI * 0.62, Math.PI * 1.24), gunmetal, 0, y + .045, z - .004, Math.PI / 2);
    addPart(new THREE.CircleGeometry(.036, 18), opticGlass, 0, y + .046, z - .005);
    addPart(new THREE.RingGeometry(.008, .012, 16), glow(dotHex, .95), 0, y + .046, z - .004);
    addPart(new THREE.SphereGeometry(.004, 8, 8), glow(dotHex, 1), 0, y + .046, z - .003);
  };
  const addVents = (xOffset, y, zStart, count, spacing, glowMat) => {
    for (let i = 0; i < count; i += 1) {
      const z = zStart - i * spacing;
      for (const side of [-1, 1]) {
        addPart(new THREE.CylinderGeometry(.007, .007, .026, 8), rubber, side * xOffset, y, z);
        if (glowMat) addPart(new THREE.CylinderGeometry(.004, .004, .018, 8), glowMat, side * (xOffset - .002), y, z);
      }
    }
  };

  // Contoured tactical gloved right hand gripping the frame
  addPart(new THREE.CapsuleGeometry(.048, .12, 6, 12), glove, .01, -.185, .24, -.32, 0, 0);
  addPart(new RoundedBoxGeometry(.105, .042, .095, 2, .014), gunmetal, .01, -.13, .21, -.24, 0, 0);

  let muzzleZ = -1.05;
  let muzzleY = .04;

  if (id === "solaris-railgun") {
    const amber = glow(0xffb84d, .95);
    // Sculpted obsidian-tungsten electromagnetic railgun with copper induction coils
    addPart(extrudeProfile([
      [-.32, .095], [.26, .085], [.32, .01], [.28, -.075], [-.24, -.075], [-.34, -.01]
    ], .155, .02), darkAlloy, 0, .01, 0);
    addPart(extrudeProfile([
      [-.26, .088], [.22, .08], [.25, .025], [-.26, .025]
    ], .172, .016), copperAlloy, 0, .015, -.02);
    addRail(.108, .2, -.24, .066);
    addBolts(.088, .055, [.14, .02, -.1, -.2]);
    // Tapered twin accelerator rails (actionPart) + removable solar power core (reloadPart)
    for (const side of [-1, 1]) {
      addPart(extrudeProfile([
        [.22, .082], [1.24, .055], [1.26, -.01], [.22, -.028]
      ], .038, .01), gunmetal, side * .066, .02, 0, 0, 0, 0, actionPart);
      addPart(new THREE.CylinderGeometry(.012, .018, 1.0, 14), chrome, side * .086, .032, -.72, Math.PI / 2, 0, 0, actionPart);
      addPart(new THREE.CylinderGeometry(.005, .005, .94, 10), amber, side * .044, .03, -.7, Math.PI / 2, 0, 0, actionPart);
    }
    addPart(new THREE.CylinderGeometry(.028, .028, .22, 14), copperAlloy, 0, .032, -.16, Math.PI / 2, 0, 0, reloadPart);
    addPart(new THREE.CylinderGeometry(.02, .02, .24, 12), amber, 0, .032, -.16, Math.PI / 2, 0, 0, reloadPart);
    addPart(new THREE.CylinderGeometry(.009, .009, 1.04, 12), amber, 0, .03, -.72, Math.PI / 2);
    for (let c = 0; c < 5; c += 1) {
      const cz = -.36 - c * .175;
      addPart(new THREE.TorusGeometry(.104 - c * .003, .01, 8, 20), copperAlloy, 0, .03, cz);
      addPart(new THREE.TorusGeometry(.092 - c * .003, .0045, 8, 20), amber, 0, .03, cz);
    }
    addPart(latheBarrel([[.068, 0], [.076, .04], [.062, .11], [.045, .11]], 16), darkAlloy, 0, .03, -1.21);
    addHoloOptic(.116, -.02, 0xffb84d, copperAlloy);
    addGripAndGuard(.24, .34, true, polymer, darkAlloy);
    muzzleZ = -1.33; muzzleY = .03;
  } else if (id === "void-scatter") {
    const magenta = glow(0xff4da6, .95);
    // Sleek crimson-plum & slate triple-barrel combat scattergun
    addPart(extrudeProfile([
      [-.28, .09], [.26, .085], [.3, -.01], [.22, -.085], [-.28, -.075]
    ], .19, .024), darkAlloy, 0, 0, .02);
    addPart(extrudeProfile([
      [-.22, .095], [.2, .09], [.22, .025], [-.22, .025]
    ], .205, .018), crimsonAlloy, 0, .01, -.04);
    addRail(.108, .18, -.28, .068);
    addBolts(.104, .045, [.14, .0, -.14]);
    // Tapered ventilated shroud + 3 fluted barrels
    addPart(extrudeProfile([
      [.22, .082], [.58, .068], [.56, -.042], [.22, -.055]
    ], .18, .02), gunmetal, 0, .018, 0);
    addVents(.092, .025, -.28, 4, .062, magenta);
    for (const [bx, by] of [[-.048, .056], [.048, .056], [0, -.014]]) {
      addPart(latheBarrel([[.036, 0], [.034, .48], [.042, .52], [.038, .6]], 16), chrome, bx, by, -.32);
      addPart(new THREE.TorusGeometry(.036, .0045, 8, 16), magenta, bx, by, -.92);
    }
    // Contoured rotary drum capacitor (reloadPart) + side bolt handle (actionPart)
    addPart(new THREE.CylinderGeometry(.104, .104, .14, 24), crimsonAlloy, 0, -.14, -.12, 0, 0, Math.PI / 2, reloadPart);
    addPart(new THREE.CylinderGeometry(.088, .088, .15, 24), gunmetal, 0, -.14, -.12, 0, 0, Math.PI / 2, reloadPart);
    addPart(new THREE.TorusGeometry(.088, .007, 8, 20), magenta, .076, -.14, -.12, 0, Math.PI / 2, 0, reloadPart);
    addPart(new THREE.TorusGeometry(.088, .007, 8, 20), magenta, -.076, -.14, -.12, 0, Math.PI / 2, 0, reloadPart);
    addPart(new THREE.CapsuleGeometry(.014, .055, 4, 8), chrome, .112, .05, .02, Math.PI / 2, 0, 0, actionPart);
    addHoloOptic(.114, -.04, 0xff4da6, crimsonAlloy);
    addGripAndGuard(.24, .32, true, polymer, crimsonAlloy);
    muzzleZ = -.94; muzzleY = .03;
  } else if (id === "hyperion-smg") {
    const lime = glow(0x4dff9e, .95);
    // Ceramic white & carbon-fiber bullpup space SMG
    addPart(extrudeProfile([
      [-.24, .085], [.24, .08], [.28, -.01], [.22, -.078], [-.22, -.072]
    ], .12, .02), ceramicWhite, 0, .01, .02);
    addPart(extrudeProfile([
      [-.22, .09], [.2, .085], [.22, .028], [-.22, .028]
    ], .13, .014), darkAlloy, 0, .015, -.01);
    addRail(.108, .18, -.22, .06);
    addBolts(.066, .052, [.14, .01, -.12]);
    // Tapered integral suppressor shroud + glowing cooling flutes
    addPart(latheBarrel([[.042, 0], [.045, .18], [.038, .34], [.034, .36]], 18), darkAlloy, 0, .042, -.22);
    addPart(new THREE.CylinderGeometry(.02, .022, .38, 14), chrome, 0, .042, -.38, Math.PI / 2);
    addVents(.042, .042, -.26, 3, .052, lime);
    // Swept twin-feed side magazines (reloadPart) + charging handle (actionPart)
    for (const side of [-1, 1]) {
      addPart(extrudeProfile([
        [-.04, 0], [.045, 0], [.09, -.21], [.01, -.22]
      ], .032, .008), darkAlloy, side * .078, -.03, -.08, 0, 0, 0, reloadPart);
      addPart(new THREE.CylinderGeometry(.004, .004, .16, 8), lime, side * .096, -.12, -.11, .22, 0, 0, reloadPart);
    }
    addPart(new THREE.CapsuleGeometry(.011, .045, 4, 8), chrome, -.072, .062, -.02, Math.PI / 2, 0, 0, actionPart);
    // Angled ergonomic foregrip
    addPart(extrudeProfile([
      [-.02, 0], [.035, 0], [.06, -.11], [.01, -.115]
    ], .042, .01), rubber, 0, -.05, -.26);
    addHoloOptic(.114, -.02, 0x4dff9e, ceramicWhite);
    addGripAndGuard(.2, .22, true, polymer, ceramicWhite);
    muzzleZ = -.6; muzzleY = .042;
  } else if (id === "cryo-carbine") {
    const ice = glow(0x66dcff, .95);
    // Arctic silver-titanium & cobalt cryo carbine
    addPart(extrudeProfile([
      [-.26, .085], [.28, .08], [.3, -.01], [.22, -.075], [-.26, -.068]
    ], .128, .02), chrome, 0, 0, .02);
    addPart(extrudeProfile([
      [-.24, .092], [.24, .086], [.24, .024], [-.24, .024]
    ], .134, .014), cobaltAnodized, 0, .012, -.01);
    addRail(.108, .22, -.28, .06);
    addBolts(.068, .052, [.16, .02, -.12, -.24]);
    // Tapered cryo shroud + radial finned heat exchangers
    addPart(extrudeProfile([
      [.24, .078], [.6, .064], [.58, -.025], [.24, -.04]
    ], .098, .016), darkAlloy, 0, .022, 0);
    addPart(latheBarrel([[.024, 0], [.022, .48], [.03, .52], [.024, .62]], 16), chrome, 0, .035, -.26);
    addVents(.05, .035, -.28, 4, .068, ice);
    for (let f = 0; f < 4; f += 1) {
      addPart(new THREE.CylinderGeometry(.042, .042, .014, 16), chrome, 0, .035, -.61 - f * .045, Math.PI / 2);
      addPart(new THREE.TorusGeometry(.036, .004, 8, 16), ice, 0, .035, -.61 - f * .045);
    }
    // Pressurized cryo canister with machined collars (reloadPart) + bolt (actionPart)
    addPart(new THREE.CylinderGeometry(.04, .04, .34, 18), opticGlass, -.092, -.015, -.1, Math.PI / 2, 0, 0, reloadPart);
    addPart(new THREE.CylinderGeometry(.026, .026, .3, 14), ice, -.092, -.015, -.1, Math.PI / 2, 0, 0, reloadPart);
    for (const cz of [.05, -.1, -.25]) {
      addPart(new THREE.CylinderGeometry(.046, .046, .028, 16), cobaltAnodized, -.092, -.015, cz, Math.PI / 2, 0, 0, reloadPart);
    }
    addPart(new THREE.CapsuleGeometry(.012, .05, 4, 8), chrome, .076, .048, .02, Math.PI / 2, 0, 0, actionPart);
    addPart(extrudeProfile([
      [-.04, 0], [.048, 0], [.085, -.19], [-.005, -.2]
    ], .05, .01), polymer, 0, -.06, -.13);
    addHoloOptic(.114, -.03, 0x66dcff, cobaltAnodized);
    addGripAndGuard(.22, .32, true, polymer, cobaltAnodized);
    muzzleZ = -.9; muzzleY = .035;
  } else if (id === "volt-burst") {
    const orange = glow(0xff7b29, .95);
    // Gunmetal + copper over/under electromagnetic burst rifle
    addPart(extrudeProfile([
      [-.24, .088], [.26, .082], [.28, -.015], [.2, -.08], [-.24, -.072]
    ], .135, .02), gunmetal, 0, 0, .02);
    addPart(extrudeProfile([
      [-.22, .092], [.2, .088], [.22, .028], [-.22, .028]
    ], .145, .014), darkAlloy, 0, .012, -.01);
    addBolts(.074, .05, [.14, .0, -.14]);
    // Over/under tapered twin barrels + copper induction clamps
    addPart(latheBarrel([[.026, 0], [.022, .56], [.03, .6], [.024, .64]], 16), chrome, 0, .068, -.24);
    addPart(latheBarrel([[.026, 0], [.022, .56], [.03, .6], [.024, .64]], 16), chrome, 0, -.006, -.24);
    addPart(new THREE.CylinderGeometry(.007, .007, .54, 10), orange, 0, .031, -.51, Math.PI / 2);
    for (let c = 0; c < 4; c += 1) {
      addPart(new RoundedBoxGeometry(.074, .122, .026, 2, .008), copperAlloy, 0, .031, -.32 - c * .125);
    }
    // Swept tactical carry-handle bridge
    addPart(extrudeProfile([
      [-.1, .08], [.22, .08], [.24, .155], [-.06, .155], [-.1, .11], [.16, .11], [.16, .135], [-.06, .135]
    ], .046, .008), gunmetal, 0, .01, -.04);
    addRail(.17, .08, -.2, .044);
    addPart(extrudeProfile([
      [-.04, 0], [.045, 0], [.078, -.185], [-.005, -.19]
    ], .05, .01), polymer, 0, -.06, -.12, 0, 0, 0, reloadPart);
    addPart(new THREE.CylinderGeometry(.005, .005, .12, 8), orange, .028, -.14, -.13, .18, 0, 0, reloadPart);
    addPart(new THREE.CapsuleGeometry(.012, .05, 4, 8), chrome, -.08, .052, .01, Math.PI / 2, 0, 0, actionPart);
    addGripAndGuard(.22, .32, true, polymer, copperAlloy);
    muzzleZ = -.9; muzzleY = .035;
  } else if (id === "striker-dmr") {
    const crimson = glow(0xff4757, .95);
    // Olive-drab ceramic & parkerized steel precision marksman rifle
    addPart(extrudeProfile([
      [-.28, .082], [.34, .078], [.36, -.01], [.28, -.072], [-.28, -.068]
    ], .122, .018), oliveDrab, 0, -.005, .05);
    addPart(extrudeProfile([
      [-.24, .086], [.26, .082], [.28, .024], [-.24, .024]
    ], .132, .012), darkAlloy, 0, .01, 0);
    addRail(.096, .24, -.46, .058);
    addBolts(.068, .046, [.18, .06, -.06, -.18]);
    // Tapered M-LOK handguard + long fluted sniper barrel + contoured suppressor
    addPart(extrudeProfile([
      [.24, .074], [.68, .06], [.66, -.02], [.24, -.035]
    ], .09, .014), oliveDrab, 0, .018, 0);
    addVents(.046, .032, -.28, 5, .065, crimson);
    addPart(latheBarrel([[.024, 0], [.02, .65], [.035, .68], [.035, .96], [.03, .98]], 18), darkAlloy, 0, .032, -.38);
    for (let r = 0; r < 5; r += 1) {
      addPart(new THREE.TorusGeometry(.036, .004, 8, 16), gunmetal, 0, .032, -1.09 - r * .045);
    }
    // Variable sniper scope with flared objective bell
    addPart(latheBarrel([[.036, 0], [.032, .12], [.032, .34], [.048, .44], [.048, .5]], 20), gunmetal, 0, .162, .12);
    addPart(new THREE.CircleGeometry(.044, 18), opticGlass, 0, .162, -.382);
    addPart(new THREE.TorusGeometry(.044, .004, 8, 18), crimson, 0, .162, -.382);
    addPart(new THREE.CylinderGeometry(.016, .018, .032, 12), chrome, 0, .202, -.06);
    for (const rz of [.06, -.18]) {
      addPart(new THREE.CylinderGeometry(.022, .022, .075, 10), darkAlloy, 0, .118, rz);
    }
    addPart(extrudeProfile([
      [-.05, 0], [.055, 0], [.072, -.14], [-.035, -.14]
    ], .052, .01), polymer, 0, -.06, -.14, 0, 0, 0, reloadPart);
    addPart(new THREE.CylinderGeometry(.009, .009, .065, 8), chrome, .085, .052, .08, 0, 0, Math.PI / 2, actionPart);
    addPart(new THREE.SphereGeometry(.015, 8, 8), chrome, .12, .052, .08, 0, 0, 0, actionPart);
    addGripAndGuard(.24, .36, true, polymer, oliveDrab);
    muzzleZ = -1.36; muzzleY = .032;
  } else if (id === "scout-pistol") {
    const mint = glow(0x7bffb8, .95);
    // Brushed stainless slide (actionPart) + removable magazine (reloadPart)
    addPart(extrudeProfile([
      [-.16, .078], [.24, .076], [.26, .02], [-.14, .02]
    ], .074, .012), chrome, 0, .018, -.05, 0, 0, 0, actionPart);
    addPart(extrudeProfile([
      [-.12, .02], [.18, .02], [.18, -.03], [-.1, -.03]
    ], .068, .01), polymer, 0, 0, -.01);
    addPart(extrudeProfile([
      [-.028, 0], [.032, 0], [.06, -.14], [0, -.145]
    ], .04, .006), darkAlloy, 0, -.05, .09, 0, 0, 0, reloadPart);
    addPart(latheBarrel([[.018, 0], [.018, .09], [.021, .11], [.016, .12]], 14), gunmetal, 0, .042, -.26);
    for (let s = 0; s < 4; s += 1) {
      for (const side of [-1, 1]) {
        addPart(new THREE.CylinderGeometry(.004, .004, .04, 6), darkAlloy, side * .038, .052, .11 - s * .022, 0, 0, 0, actionPart);
      }
    }
    addPart(new RoundedBoxGeometry(.01, .02, .016, 1, .003), mint, -.018, .098, .12, 0, 0, 0, actionPart);
    addPart(new RoundedBoxGeometry(.01, .02, .016, 1, .003), mint, .018, .098, .12, 0, 0, 0, actionPart);
    addPart(new RoundedBoxGeometry(.009, .022, .016, 1, .003), mint, 0, .098, -.22, 0, 0, 0, actionPart);
    // Sleek under-barrel weapon light
    addPart(new THREE.CylinderGeometry(.018, .02, .12, 14), darkAlloy, 0, -.048, -.16, Math.PI / 2);
    addPart(new THREE.CircleGeometry(.015, 14), mint, 0, -.048, -.222);
    addGripAndGuard(.1, 0, false, polymer, darkAlloy);
    muzzleZ = -.38; muzzleY = .042;
  } else if (id === "vector-repeater") {
    const cobalt = glow(0x4d88ff, .95);
    // Stealth charcoal + anodized cobalt PDW
    addPart(extrudeProfile([
      [-.22, .085], [.24, .08], [.26, -.01], [.18, -.075], [-.22, -.068]
    ], .122, .018), darkAlloy, 0, .015, .02);
    addPart(extrudeProfile([
      [-.2, .09], [.2, .084], [.22, .028], [-.2, .028]
    ], .128, .012), cobaltAnodized, 0, .018, -.01);
    addRail(.108, .2, -.22, .058);
    addBolts(.066, .045, [.14, .0, -.14]);
    // Signature swept Vector magwell + extended stick mag
    addPart(extrudeProfile([
      [-.05, 0], [.09, 0], [.14, -.2], [.01, -.21]
    ], .088, .014), polymer, 0, -.03, -.14);
    addPart(extrudeProfile([
      [-.03, -.08], [.045, -.08], [.08, -.26], [0, -.265]
    ], .048, .008), darkAlloy, 0, -.05, -.155, 0, 0, 0, reloadPart);
    addPart(new THREE.CapsuleGeometry(.011, .042, 4, 8), chrome, -.072, .055, -.06, Math.PI / 2, 0, 0, actionPart);
    // Shrouded barrel + fluted compensator
    addPart(latheBarrel([[.026, 0], [.024, .32], [.036, .36], [.034, .46]], 16), gunmetal, 0, .042, -.2);
    addVents(.036, .042, -.5, 2, .042, cobalt);
    addHoloOptic(.116, -.02, 0x4d88ff, cobaltAnodized);
    addGripAndGuard(.2, .26, true, polymer, darkAlloy);
    muzzleZ = -.66; muzzleY = .042;
  } else if (id === "scrap-shotgun") {
    const ember = glow(0xff9436, .95);
    // Weathered steel + desert ceramic pump-action combat shotgun
    addPart(extrudeProfile([
      [-.26, .078], [.24, .072], [.28, -.01], [.22, -.072], [-.24, -.065]
    ], .128, .018), coyoteFde, 0, 0, .08);
    addPart(extrudeProfile([
      [-.18, .082], [.16, .078], [.18, .022], [-.18, .022]
    ], .136, .012), gunmetal, 0, .01, .04);
    addBolts(.068, .036, [.14, .04, -.08]);
    // Tapered steel barrel + perforated heat shield + mag tube
    addPart(latheBarrel([[.036, 0], [.034, .62], [.042, .66], [.036, .74]], 16), chrome, 0, .052, -.16);
    addPart(new THREE.CylinderGeometry(.044, .044, .44, 14, 1, false, -Math.PI * .65, Math.PI * 1.3), darkAlloy, 0, .055, -.4, Math.PI / 2);
    addPart(new THREE.CylinderGeometry(.025, .025, .62, 14), gunmetal, 0, -.025, -.47, Math.PI / 2);
    // Contoured ribbed pump forend (actionPart) + live loading shell (reloadPart)
    addPart(new THREE.CapsuleGeometry(.046, .18, 6, 12), coyoteFde, 0, -.035, -.44, Math.PI / 2, 0, 0, actionPart);
    for (let r = 0; r < 5; r += 1) {
      addPart(new THREE.TorusGeometry(.048, .005, 6, 14), rubber, 0, -.035, -.35 - r * .045, 0, 0, 0, actionPart);
    }
    addPart(new THREE.CylinderGeometry(.014, .014, .062, 10), ember, 0, -.045, .02, Math.PI / 2, 0, 0, reloadPart);
    addPart(new THREE.CylinderGeometry(.0145, .0145, .02, 10), brass, 0, -.045, .046, Math.PI / 2, 0, 0, reloadPart);
    reloadPart.visible = false;
    // Side shell saddle with 4 brass-capped shells
    addPart(new RoundedBoxGeometry(.016, .074, .23, 2, .005), rubber, -.072, .03, .02);
    for (let s = 0; s < 4; s += 1) {
      const sz = .1 - s * .052;
      addPart(new THREE.CylinderGeometry(.014, .014, .062, 10), ember, -.084, .038, sz);
      addPart(new THREE.CylinderGeometry(.0145, .0145, .02, 10), brass, -.084, .012, sz);
    }
    addPart(new THREE.SphereGeometry(.009, 8, 8), ember, 0, .096, -.84);
    addGripAndGuard(.24, .32, true, polymer, coyoteFde);
    muzzleZ = -.92; muzzleY = .052;
  } else {
    // trench-rifle — Coyote FDE & parkerized steel modular infantry space rifle
    const gold = glow(0xffcc4d, .95);
    addPart(extrudeProfile([
      [-.26, .08], [.28, .076], [.3, -.01], [.22, -.072], [-.26, -.068]
    ], .126, .018), coyoteFde, 0, 0, .04);
    addPart(extrudeProfile([
      [-.22, .086], [.24, .08], [.24, .024], [-.22, .024]
    ], .134, .012), darkAlloy, 0, .012, -.01);
    addRail(.1, .22, -.28, .058);
    addBolts(.068, .05, [.18, .04, -.1, -.22]);
    // Tapered ventilated handguard + precision barrel + muzzle brake
    addPart(extrudeProfile([
      [.22, .075], [.58, .062], [.56, -.02], [.22, -.035]
    ], .092, .014), coyoteFde, 0, .018, 0);
    addVents(.048, .032, -.26, 4, .068, gold);
    addPart(latheBarrel([[.024, 0], [.021, .56], [.032, .6], [.028, .7]], 16), chrome, 0, .032, -.34);
    addPart(new RoundedBoxGeometry(.02, .084, .022, 1, .004), darkAlloy, 0, .076, -.82);
    addPart(new THREE.SphereGeometry(.007, 8, 8), gold, 0, .122, -.82);
    // Curved polymer magazine (reloadPart) + charging handle (actionPart)
    addPart(extrudeProfile([
      [-.042, 0], [.048, 0], [.095, -.22], [.005, -.23]
    ], .05, .01), polymer, 0, -.06, -.14, 0, 0, 0, reloadPart);
    addPart(new THREE.CapsuleGeometry(.012, .05, 4, 8), chrome, .076, .05, .02, Math.PI / 2, 0, 0, actionPart);
    addHoloOptic(.11, -.02, 0xffcc4d, coyoteFde);
    addGripAndGuard(.24, .34, true, polymer, coyoteFde);
    muzzleZ = -1.06; muzzleY = .032;
  }

  // Dedicated muzzle flash sphere on each weapon model.
  const flash = new THREE.Mesh(
    new THREE.SphereGeometry(.09, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })
  );
  flash.position.set(0, muzzleY, muzzleZ);
  group.add(flash);
  group.userData.muzzleFlash = flash;

  return { group, muzzleOffset: new THREE.Vector3(0, muzzleY, muzzleZ) };
}

for (const w of SLOT_WEAPONS) {
  const built = buildSecondaryWeaponModel(w.id);
  built.group.visible = false;
  secondaryGunPivot.add(built.group);
  secondaryGunModels.set(w.id, built.group);
  secondaryMuzzleOffsets.set(w.id, built.muzzleOffset);
}

function syncWeaponModels() {
  const usingSecondary = activeWeaponSlot === 1 && secondaryWeapon;
  gun.visible = !usingSecondary;
  secondaryGunPivot.visible = Boolean(usingSecondary);
  for (const [id, model] of secondaryGunModels.entries()) {
    model.visible = Boolean(usingSecondary && secondaryWeapon.id === id);
  }
}

function activeMuzzleObject() {
  if (activeWeaponSlot === 1 && secondaryWeapon) {
    const model = secondaryGunModels.get(secondaryWeapon.id);
    if (model?.userData?.muzzleFlash) return model.userData.muzzleFlash;
  }
  return muzzleFlash;
}

const carryRig=new THREE.Group();
carryRig.position.set(-.4,-.36,-.82);carryRig.rotation.set(-.08,.12,0);carryRig.visible=false;camera.add(carryRig);
const carryGlove=new THREE.Mesh(new THREE.BoxGeometry(.18,.16,.32),material(0x17242c,.5,.55));
carryGlove.position.set(0,-.06,.08);carryGlove.rotation.x=-.28;carryRig.add(carryGlove);
const carryPalmGlow=new THREE.Mesh(new THREE.BoxGeometry(.12,.035,.19),new THREE.MeshBasicMaterial({color:0x43f4d0}));
carryPalmGlow.position.set(0,.035,-.02);carryRig.add(carryPalmGlow);
const carryField=new THREE.Mesh(new THREE.SphereGeometry(.42,12,8),new THREE.MeshBasicMaterial({color:0x2587ff,transparent:true,opacity:.16,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));
carryField.position.set(0,.15,-.08);carryField.scale.set(.55,.7,.55);carryRig.add(carryField);
const carryFieldRing=new THREE.Mesh(new THREE.TorusGeometry(.36,.018,6,24),new THREE.MeshBasicMaterial({color:0x70baff,transparent:true,opacity:.82,depthWrite:false}));
carryFieldRing.position.copy(carryField.position);carryFieldRing.scale.setScalar(.62);carryFieldRing.rotation.x=Math.PI/2;carryRig.add(carryFieldRing);

const gunDark = new THREE.MeshStandardMaterial({ color: 0x13191f, roughness: .42, metalness: .74 });
const gunMetal = new THREE.MeshStandardMaterial({ color: 0x3a4a54, roughness: .26, metalness: .86 });
const gunGlow = new THREE.MeshBasicMaterial({ color: 0x3df5e0 });
const gunArmor = new THREE.MeshStandardMaterial({ color: 0x1b2b36, roughness: .32, metalness: .82 });
const gunEdge = new THREE.MeshStandardMaterial({ color: 0x7e96a3, roughness: .2, metalness: .94 });
const gunOrange = new THREE.MeshBasicMaterial({ color: 0xff8b3d });

function extrudeGunShape(pts, width, bevel = .018) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const depth = Math.max(.01, width - bevel * 2);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geom.translate(0, 0, -depth * .5);
  geom.rotateY(-Math.PI / 2);
  return geom;
}

// Sculpted carbon-titanium Pulse Rifle receiver + swept upper shroud
const receiver = new THREE.Mesh(extrudeGunShape([
  [-.24, .11], [.38, .105], [.42, -.01], [.28, -.105], [-.24, -.095], [-.28, .02]
], .25, .024), gunDark);
gun.add(receiver);

const upper = new THREE.Mesh(extrudeGunShape([
  [-.2, .125], [.42, .12], [.44, .055], [-.2, .055]
], .17, .016), gunMetal);
gun.add(upper);

// Tapered fluted barrel + slotted space-carbine muzzle brake
const barrelPts = [[.046, 0], [.038, .44], [.054, .48], [.048, .58], [.036, .62]].map(([r, z]) => new THREE.Vector2(r, z));
const barrelGeom = new THREE.LatheGeometry(barrelPts, 18);
barrelGeom.rotateX(-Math.PI / 2);
const barrel = new THREE.Mesh(barrelGeom, gunEdge);
barrel.position.set(0, .045, -.38);
gun.add(barrel);

// Contoured ergonomic pistol grip
const grip = new THREE.Mesh(extrudeGunShape([
  [-.05, 0], [.06, 0], [.12, -.24], [.105, -.28], [.01, -.26], [-.05, -.07]
], .115, .02), gunDark);
grip.position.set(0, -.05, .06);
gun.add(grip);

// Curved tactical magazine
const gunMagazine = new THREE.Group();
gunMagazine.position.set(0, -.14, -.015); gun.add(gunMagazine);
const magazineBody = new THREE.Mesh(extrudeGunShape([
  [-.055, .02], [.06, .02], [.125, -.24], [.005, -.25]
], .12, .016), gunDark);
gunMagazine.add(magazineBody);
const magazineRib = new THREE.Mesh(new RoundedBoxGeometry(.13, .028, .135, 2, .008), gunMetal);
magazineRib.position.set(0, -.18, -.03); gunMagazine.add(magazineRib);
const magazineCell = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, .14, 10), gunGlow);
magazineCell.position.set(.066, -.09, -.01); magazineCell.rotation.x = .24; gunMagazine.add(magazineCell);

const chargingHandle = new THREE.Mesh(new THREE.CapsuleGeometry(.018, .08, 6, 10), gunEdge);
chargingHandle.rotation.x = Math.PI / 2;
chargingHandle.position.set(.13, .12, .04); gun.add(chargingHandle);

// Contoured support arm & gloved reload hand (non-blocky)
const reloadHand = new THREE.Group(); reloadHand.visible = false; camera.add(reloadHand);
const reloadForearm = new THREE.Mesh(new THREE.CapsuleGeometry(.088, .28, 6, 12), gunDark);
reloadForearm.position.set(-.04, -.2, .12); reloadForearm.rotation.z = -.2; reloadHand.add(reloadForearm);
const reloadWrist = new THREE.Mesh(new THREE.CylinderGeometry(.105, .095, .13, 14), gunMetal);
reloadWrist.position.set(0, .035, .02); reloadHand.add(reloadWrist);
const reloadGlove = new THREE.Mesh(new RoundedBoxGeometry(.18, .13, .26, 3, .035), gunDark);
reloadGlove.position.y = .12; reloadGlove.rotation.x = -.12; reloadHand.add(reloadGlove);
const reloadKnuckle = new THREE.Mesh(new RoundedBoxGeometry(.165, .04, .19, 2, .014), gunMetal);
reloadKnuckle.position.set(0, .2, -.01); reloadHand.add(reloadKnuckle);
for (let finger = 0; finger < 4; finger += 1) {
  const digit = new THREE.Mesh(new THREE.CapsuleGeometry(.018, .13, 4, 8), gunDark);
  digit.position.set(-.064 + finger * .043, .13, -.19); digit.rotation.x = Math.PI / 2 - .28; reloadHand.add(digit);
}
const reloadWristGlow = new THREE.Mesh(new THREE.TorusGeometry(.102, .012, 8, 18), gunGlow);
reloadWristGlow.position.set(0, -.02, .06); reloadWristGlow.rotation.x = Math.PI / 2; reloadHand.add(reloadWristGlow);

const energyStrip = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .34, 10), gunGlow);
energyStrip.rotation.x = Math.PI / 2;
energyStrip.position.set(.105, .085, -.1);
gun.add(energyStrip);

// Sleek layered carbine shroud & swept stock housing
const rifleShell = new THREE.Mesh(extrudeGunShape([
  [-.24, .105], [.44, .095], [.46, -.02], [.32, -.095], [-.22, -.09]
], .27, .026), gunArmor);
gun.add(rifleShell);
const rearHousing = new THREE.Mesh(extrudeGunShape([
  [-.52, .085], [-.2, .09], [-.2, -.085], [-.48, -.095], [-.54, -.02]
], .23, .024), gunDark);
gun.add(rearHousing);
const rearCap = new THREE.Mesh(new RoundedBoxGeometry(.22, .15, .065, 3, .022), gunEdge);
rearCap.position.set(0, -.005, .52); gun.add(rearCap);
const lowerRail = new THREE.Mesh(new RoundedBoxGeometry(.13, .032, .48, 2, .01), gunEdge);
lowerRail.position.set(0, -.12, -.14); gun.add(lowerRail);

// Recessed lateral energy chamber
const gunEnergyCoreMaterial = new THREE.MeshBasicMaterial({ color: 0x3df5e0, transparent: true, opacity: .88 });
const gunEnergyCore = new THREE.Mesh(new RoundedBoxGeometry(.018, .05, .28, 2, .008), gunEnergyCoreMaterial);
gunEnergyCore.position.set(-.152, .045, -.15); gun.add(gunEnergyCore);
for (const y of [.082, .008]) {
  const coreRail = new THREE.Mesh(new RoundedBoxGeometry(.022, .014, .32, 1, .004), gunEdge);
  coreRail.position.set(-.148, y, -.15); gun.add(coreRail);
}

// Tapered M-LOK handguard shroud + inset cooling strips
const barrelShroud = new THREE.Mesh(extrudeGunShape([
  [.32, .095], [.88, .072], [.86, -.045], [.32, -.065]
], .17, .022), gunArmor);
gun.add(barrelShroud);
const barrelVentTop = new THREE.Mesh(new RoundedBoxGeometry(.095, .028, .5, 2, .01), gunEdge);
barrelVentTop.position.set(0, .112, -.6); gun.add(barrelVentTop);
for (const z of [-.44, -.56, -.68, -.8]) {
  const stripMaterial = new THREE.MeshBasicMaterial({ color: z === -.68 ? 0xff8b3d : 0x3df5e0 });
  const strip = new THREE.Mesh(new RoundedBoxGeometry(.04, .01, .065, 1, .003), stripMaterial);
  strip.position.set(0, .128, z); gun.add(strip);
}
const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(.068, .082, .16, 16), gunEdge);
muzzleBrake.rotation.x = Math.PI / 2; muzzleBrake.position.set(0, .045, -.94); gun.add(muzzleBrake);

// Sleek curved holographic reflex sight
const opticBase = new THREE.Mesh(new RoundedBoxGeometry(.14, .038, .24, 2, .014), gunDark);
opticBase.position.set(0, .148, -.08); gun.add(opticBase);
const opticHood = new THREE.Mesh(new THREE.CylinderGeometry(.082, .092, .16, 18, 1, true, -Math.PI * 0.62, Math.PI * 1.24), gunEdge);
opticHood.rotation.x = Math.PI / 2; opticHood.position.set(0, .235, -.14); gun.add(opticHood);
const opticGlassMaterial = new THREE.MeshBasicMaterial({ color: 0x54e8ff, transparent: true, opacity: .18, side: THREE.DoubleSide, depthWrite: false });
const opticGlass = new THREE.Mesh(new THREE.CircleGeometry(.072, 18), opticGlassMaterial);
opticGlass.position.set(0, .235, -.14); gun.add(opticGlass);
const gunReticleMaterial = new THREE.MeshBasicMaterial({ color: 0xff8b3d, transparent: true, opacity: .9, depthWrite: false });
const gunReticle = new THREE.Mesh(new THREE.RingGeometry(.015, .022, 16), gunReticleMaterial);
gunReticle.position.set(0, .235, -.136); gun.add(gunReticle);

// Side ammunition cells visually drain as the magazine empties.
const gunAmmoCells = [];
for (let cell = 0; cell < 8; cell += 1) {
  const cellMaterial = new THREE.MeshBasicMaterial({ color: 0x3df5e0, transparent: true, opacity: .9 });
  const indicator = new THREE.Mesh(new RoundedBoxGeometry(.02, .03, .04, 1, .005), cellMaterial);
  indicator.position.set(.152, .072, .18 - cell * .06); gun.add(indicator); gunAmmoCells.push(indicator);
}
const gunVentMaterials = [];
for (let vent = 0; vent < 4; vent += 1) {
  const ventMaterial = new THREE.MeshBasicMaterial({ color: 0x3df5e0, transparent: true, opacity: .52 });
  const ventMesh = new THREE.Mesh(new RoundedBoxGeometry(.02, .022, .07, 1, .005), ventMaterial);
  ventMesh.position.set(-.152, -.04, .14 - vent * .1); ventMesh.rotation.z = -.12; gun.add(ventMesh); gunVentMaterials.push(ventMaterial);
}

// Rear-facing digital weapon display.
const gunDisplayCanvas = document.createElement("canvas"); gunDisplayCanvas.width = 256; gunDisplayCanvas.height = 96;
const gunDisplayTexture = new THREE.CanvasTexture(gunDisplayCanvas); gunDisplayTexture.colorSpace = THREE.SRGBColorSpace;
const gunDisplay = new THREE.Mesh(new THREE.PlaneGeometry(.2, .075), new THREE.MeshBasicMaterial({ map: gunDisplayTexture, transparent: true, depthWrite: false }));
gunDisplay.position.set(0, .075, .515); gun.add(gunDisplay);
let gunDisplayState = "";

// Contoured trigger hand & forearm
const firingHand = new THREE.Group(); firingHand.position.set(.015, -.33, .13); firingHand.rotation.set(-.18, 0, -.06); gun.add(firingHand);
const firingGlove = new THREE.Mesh(new THREE.CapsuleGeometry(.088, .14, 6, 12), gunDark);
firingGlove.rotation.x = Math.PI / 2; firingHand.add(firingGlove);
const firingKnuckle = new THREE.Mesh(new RoundedBoxGeometry(.16, .04, .16, 2, .015), gunEdge);
firingKnuckle.position.set(0, .082, -.02); firingHand.add(firingKnuckle);
const firingWrist = new THREE.Mesh(new THREE.CapsuleGeometry(.092, .14, 6, 12), gunArmor);
firingWrist.position.set(.015, -.18, .1); firingWrist.rotation.z = -.08; firingHand.add(firingWrist);
const firingWristLight = new THREE.Mesh(new THREE.TorusGeometry(.095, .012, 8, 18), gunGlow);
firingWristLight.position.set(.015, -.08, .1); firingWristLight.rotation.x = Math.PI / 2; firingHand.add(firingWristLight);

const muzzleFlash = new THREE.Mesh(
  new THREE.OctahedronGeometry(.12, 0),
  new THREE.MeshBasicMaterial({ color: 0xffb15c, transparent: true, opacity: 0 })
);
muzzleFlash.position.set(0, .045, -1.06);
gun.add(muzzleFlash);


const raycaster = new THREE.Raycaster();
raycaster.far = 55;
const screenCenter = new THREE.Vector2(0, 0);
const impactGeometry = new THREE.SphereGeometry(.035, 6, 4);
const impactMaterial = new THREE.MeshBasicMaterial({ color: 0xffb15c });

// Procedural audio avoids loading large sound files and starts after the first click.
let audioContext;
let masterBus;
let sfxBus;
let musicBus;
let musicMuted = false;
let masterMuted=false;
let masterVolume=1;
let squadVoiceEnabled=false;
let preferredSquadVoice=null;
let musicTimer;
let musicStep = 0;
let musicNoiseBuffer;
const enemyNoiseBufferCache=new Map();
let nextAmbientEnemySoundAt=0;

function initAudio() {
  if (audioContext) {
    if (audioContext.state === "suspended") audioContext.resume();
    return;
  }
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  audioContext = new AudioContextClass();
  masterBus = audioContext.createGain();
  masterBus.gain.value = masterMuted?0:masterVolume;
  masterBus.connect(audioContext.destination);
  sfxBus = audioContext.createGain();
  sfxBus.gain.value = .72;
  sfxBus.connect(masterBus);
  musicBus = audioContext.createGain();
  musicBus.gain.value = .16;
  musicBus.connect(masterBus);

  const padFilter = audioContext.createBiquadFilter();
  padFilter.type = "lowpass";
  padFilter.frequency.value = 240;
  padFilter.Q.value = 2.5;
  padFilter.connect(musicBus);
  [55, 82.5].forEach((frequency, index) => {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = index ? "triangle" : "sawtooth";
    oscillator.frequency.value = frequency;
    oscillator.detune.value = index ? 5 : -5;
    gain.gain.value = index ? .15 : .1;
    oscillator.connect(gain).connect(padFilter);
    oscillator.start();
  });

  musicNoiseBuffer=audioContext.createBuffer(1,Math.floor(audioContext.sampleRate*.07),audioContext.sampleRate);
  const musicNoiseData=musicNoiseBuffer.getChannelData(0);
  for(let i=0;i<musicNoiseData.length;i+=1)musicNoiseData[i]=(Math.random()*2-1)*(1-i/musicNoiseData.length);

  musicTimer = window.setInterval(playMusicNote, 300);
}

function updateMasterVolumeUI(){
  const percentage=Math.round(masterVolume*100);
  volumeStateEl.textContent=masterMuted?"OFF":"ON";
  volumePercentageEl.textContent=`${percentage}%`;
  volumePercentageEl.classList.toggle("hidden",masterMuted);
  volumeButtonEl.setAttribute("aria-pressed",String(!masterMuted));
  volumeRangeEl.value=String(percentage);
}

function applyMasterVolume(){
  if(audioContext&&masterBus)masterBus.gain.setTargetAtTime(masterMuted?0:masterVolume,audioContext.currentTime,.035);
  updateMasterVolumeUI();
}

function setMasterVolume(value){
  masterVolume=THREE.MathUtils.clamp(value,0,1);
  masterMuted=masterVolume<=0;
  applyMasterVolume();
  statusEl.textContent=masterMuted?"Overall volume off":`Overall volume ${Math.round(masterVolume*100)}%`;
}

function toggleMasterVolume(){
  initAudio();
  if(masterMuted&&masterVolume<=0)masterVolume=1;
  masterMuted=!masterMuted;
  applyMasterVolume();
  statusEl.textContent=masterMuted?"Overall volume off":`Overall volume on - ${Math.round(masterVolume*100)}%`;
}

function chooseSquadVoice(){
  if(!("speechSynthesis" in window))return;
  const voices=window.speechSynthesis.getVoices().filter((voice)=>voice.lang?.toLowerCase().startsWith("en"));
  const score=(voice)=>{
    const name=voice.name.toLowerCase();
    return (name.includes("natural")?12:0)+(name.includes("neural")?11:0)+(name.includes("ava")?8:0)+
      (name.includes("samantha")?7:0)+(name.includes("google")?6:0)+(name.includes("microsoft")?4:0)+(voice.localService?2:0)-
      (name.includes("robot")||name.includes("espeak")?10:0);
  };
  preferredSquadVoice=voices.sort((a,b)=>score(b)-score(a))[0]||null;
}

function setSquadVoiceEnabled(enabled){
  squadVoiceEnabled=Boolean(enabled);
  voiceButtonEl.setAttribute("aria-pressed",String(squadVoiceEnabled));
  voiceStateEl.textContent=squadVoiceEnabled?"ON":"OFF";
  if(!squadVoiceEnabled&&"speechSynthesis" in window)window.speechSynthesis.cancel();
  statusEl.textContent=`Squad voice ${squadVoiceEnabled?"enabled":"disabled"}`;
}

function tone(frequency, duration, volume, type = "sine", destination = sfxBus, delay = 0) {
  if (!audioContext || !destination) return;
  const now = audioContext.currentTime + delay;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);
  gain.gain.setValueAtTime(.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + .012);
  gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
  oscillator.connect(gain).connect(destination);
  oscillator.start(now);
  oscillator.stop(now + duration + .03);
}

const spatialAudioPosition=new THREE.Vector3();
function worldSoundAudibility(source,nearDistance=4,farDistance=42){
  if(!source)return 1;
  if(source.isObject3D)source.getWorldPosition(spatialAudioPosition);
  else if(source.group?.isObject3D)source.group.getWorldPosition(spatialAudioPosition);
  else spatialAudioPosition.copy(source);
  farDistance=Math.min(farDistance,GRAPHICS_PRESETS[activeGraphicsPreset].audioDistance);
  const distance=spatialAudioPosition.distanceTo(camera.position);
  if(distance<=nearDistance)return 1;
  if(distance>=farDistance)return 0;
  return 1-THREE.MathUtils.smootherstep((distance-nearDistance)/(farDistance-nearDistance),0,1);
}

function worldTone(source,frequency,duration,volume,type="sine",destination=sfxBus,delay=0){
  const audibility=worldSoundAudibility(source);
  if(audibility<=.001)return;
  tone(frequency,duration,volume*audibility,type,destination,delay);
}

function playNanoShieldWarningSound(state){
  if(state==="warning"){
    tone(510,.1,.065,"triangle",sfxBus,0);
    tone(390,.14,.055,"triangle",sfxBus,.12);
    return;
  }
  if(state==="critical"){
    tone(245,.11,.085,"square",sfxBus,0);
    tone(175,.14,.075,"sawtooth",sfxBus,.14);
    tone(245,.11,.085,"square",sfxBus,.31);
  }
}

function playTamedRepairSound(source=camera) {
  if (!audioContext || !sfxBus) return;
  worldTone(source,185,.16,.075,"sawtooth",sfxBus,0);
  worldTone(source,370,.18,.085,"triangle",sfxBus,.1);
  worldTone(source,555,.2,.075,"sine",sfxBus,.21);
  worldTone(source,740,.28,.065,"sine",sfxBus,.32);
}

function speakSquadAlert(message) {
  if (masterMuted || !squadVoiceEnabled || !("speechSynthesis" in window)) return;
  tone(880,.055,.035,"sine",sfxBus,0);tone(1175,.06,.028,"sine",sfxBus,.07);
  window.setTimeout(()=>{
    if(masterMuted||!squadVoiceEnabled)return;
    const alert=new window.SpeechSynthesisUtterance(message);
    if(preferredSquadVoice)alert.voice=preferredSquadVoice;
    alert.volume=THREE.MathUtils.clamp(masterVolume,0,1);
    alert.rate=1.02;
    alert.pitch=1;
    window.speechSynthesis.speak(alert);
  },150);
}

function playMusicKick(volume) {
  if(!audioContext||!musicBus)return;
  const now=audioContext.currentTime,oscillator=audioContext.createOscillator(),gain=audioContext.createGain();
  oscillator.type="sine";oscillator.frequency.setValueAtTime(105,now);oscillator.frequency.exponentialRampToValueAtTime(38,now+.14);
  gain.gain.setValueAtTime(volume,now);gain.gain.exponentialRampToValueAtTime(.0001,now+.18);
  oscillator.connect(gain).connect(musicBus);oscillator.start(now);oscillator.stop(now+.2);
}

function playMusicHat(volume) {
  if(!audioContext||!musicBus||!musicNoiseBuffer)return;
  const source=audioContext.createBufferSource(),filter=audioContext.createBiquadFilter(),gain=audioContext.createGain();
  source.buffer=musicNoiseBuffer;filter.type="highpass";filter.frequency.value=4200;gain.gain.value=volume;
  source.connect(filter).connect(gain).connect(musicBus);source.start();
}

function playMusicNote() {
  if (!audioContext || musicMuted) return;
  const step=musicStep%16;
  const intensity=THREE.MathUtils.clamp(.2+currentWave/50*.55+livingHostiles().length/12*.3,.2,1);
  const roots=[55,49,65.41,43.65];
  const root=roots[Math.floor(musicStep/16)%roots.length];
  const minorRatios=[1,1.122,1.189,1.335,1.498,1.587,1.782,2];
  const melodyPattern=[0,2,4,2,5,4,2,1,0,2,6,5,4,2,1,3];
  if(step%2===0)tone(root*(step===8?.5:1),.42,.045+intensity*.025,"sawtooth",musicBus);
  if(step%4===0){
    playMusicKick(.12+intensity*.1);
    tone(root*2,.55,.025+intensity*.018,"sine",musicBus);
  }
  if(step%2===1)playMusicHat(.025+intensity*.035);
  if(intensity>.38||step%4===2){
    const note=root*2*minorRatios[melodyPattern[step]];
    tone(note,.2,.025+intensity*.035,step%3?"triangle":"square",musicBus);
  }
  if(step===0||step===8){
    [1,minorRatios[2],minorRatios[4]].forEach((ratio,index)=>tone(root*ratio,.95,.016+intensity*.01,"sine",musicBus,index*.025));
  }
  if(currentWave%10===0&&currentWave>0&&step===12)tone(root*4*.943,.62,.045,"sawtooth",musicBus);
  musicStep += 1;
}

const shotNoiseBufferCache = new Map();
function getCachedNoiseBuffer(duration, decayPower = 1) {
  const key = `${Math.max(.02, Math.round(duration * 100) / 100)}_${decayPower}`;
  let buffer = shotNoiseBufferCache.get(key);
  if (!buffer) {
    const length = Math.max(64, Math.floor(audioContext.sampleRate * duration));
    buffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decayPower);
    }
    shotNoiseBufferCache.set(key, buffer);
  }
  return buffer;
}

const _sharedUnitBeamGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
const _sharedImpactDotGeo = new THREE.SphereGeometry(1, 8, 8);
const _sharedImpactRingGeo = new THREE.TorusGeometry(1, .09, 6, 16);
const _tracerUp = new THREE.Vector3(0, 1, 0);
const _tracerDir = new THREE.Vector3();
const _tracerMid = new THREE.Vector3();
const _tracerQuat = new THREE.Quaternion();
const _tracerStart = new THREE.Vector3();
const _aimOffset = new THREE.Vector2();
const _shootTargets = [];

let _gunSatCurve = null;
let _gunRoomBuffer = null;
function getGunSatCurve() {
  if (_gunSatCurve) return _gunSatCurve;
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * 2.4);
  }
  _gunSatCurve = curve;
  return curve;
}
function getGunRoomBuffer() {
  if (_gunRoomBuffer || !audioContext) return _gunRoomBuffer;
  const len = Math.floor(audioContext.sampleRate * 0.14);
  const buf = audioContext.createBuffer(1, len, audioContext.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) * 0.35;
  }
  _gunRoomBuffer = buf;
  return buf;
}

function playShotSound(weapon = activeWeapon()) {
  if (!audioContext || !sfxBus) return;
  const now = audioContext.currentTime;
  const id = weapon?.id || "pulse-rifle";
  const jitter = 0.94 + Math.random() * 0.12;
  // Realistic firearm punch + filtered gunpowder/plasma crack + mechanical bolt cycle (no robotic square/saw sweeps).
  const profiles = {
    "pulse-rifle":     { thumpStart: 155, thumpEnd: 46, thumpDur: .075, thumpGain: .34, crackStart: 3200, crackEnd: 680, crackDur: .09, crackGain: .32, boltFreq: 2500, boltDelay: .018, sciFreq: 740, sciDur: .055, sciGain: .07 },
    "solaris-railgun": { thumpStart: 118, thumpEnd: 28, thumpDur: .22,  thumpGain: .52, crackStart: 5200, crackEnd: 420, crackDur: .24, crackGain: .48, boltFreq: 1450, boltDelay: .035, sciFreq: 1180, sciDur: .16, sciGain: .11 },
    "void-scatter":    { thumpStart: 105, thumpEnd: 26, thumpDur: .18,  thumpGain: .54, crackStart: 2400, crackEnd: 280, crackDur: .2,  crackGain: .52, boltFreq: 1100, boltDelay: .028, sciFreq: 260, sciDur: .14, sciGain: .1 },
    "hyperion-smg":    { thumpStart: 195, thumpEnd: 68, thumpDur: .048, thumpGain: .24, crackStart: 4100, crackEnd: 1150, crackDur: .052, crackGain: .25, boltFreq: 3400, boltDelay: .012, sciFreq: 0, sciDur: 0, sciGain: 0 },
    "cryo-carbine":    { thumpStart: 165, thumpEnd: 52, thumpDur: .072, thumpGain: .28, crackStart: 4600, crackEnd: 1400, crackDur: .11, crackGain: .3, boltFreq: 2900, boltDelay: .02, sciFreq: 1650, sciDur: .075, sciGain: .06 },
    "volt-burst":      { thumpStart: 170, thumpEnd: 54, thumpDur: .065, thumpGain: .3,  crackStart: 3800, crackEnd: 880, crackDur: .08, crackGain: .3, boltFreq: 2750, boltDelay: .016, sciFreq: 980, sciDur: .05, sciGain: .08 },
    "striker-dmr":     { thumpStart: 138, thumpEnd: 36, thumpDur: .12,  thumpGain: .42, crackStart: 2900, crackEnd: 520, crackDur: .14, crackGain: .34, boltFreq: 2150, boltDelay: .024, sciFreq: 0, sciDur: 0, sciGain: 0 },
    "scout-pistol":    { thumpStart: 210, thumpEnd: 64, thumpDur: .055, thumpGain: .26, crackStart: 3900, crackEnd: 980, crackDur: .068, crackGain: .28, boltFreq: 3600, boltDelay: .014, sciFreq: 0, sciDur: 0, sciGain: 0 },
    "vector-repeater": { thumpStart: 180, thumpEnd: 58, thumpDur: .058, thumpGain: .28, crackStart: 3500, crackEnd: 920, crackDur: .065, crackGain: .27, boltFreq: 3150, boltDelay: .014, sciFreq: 0, sciDur: 0, sciGain: 0 },
    "scrap-shotgun":   { thumpStart: 112, thumpEnd: 28, thumpDur: .16,  thumpGain: .52, crackStart: 2600, crackEnd: 320, crackDur: .19, crackGain: .5,  boltFreq: 1350, boltDelay: .03, sciFreq: 0, sciDur: 0, sciGain: 0 },
    "trench-rifle":    { thumpStart: 148, thumpEnd: 44, thumpDur: .085, thumpGain: .38, crackStart: 3100, crackEnd: 640, crackDur: .11, crackGain: .36, boltFreq: 2350, boltDelay: .02, sciFreq: 0, sciDur: 0, sciGain: 0 },
  };
  const p = profiles[id] || profiles["pulse-rifle"];

  // 1. Sub-bass chest punch through warm soft-clipping saturator
  const shaper = audioContext.createWaveShaper();
  shaper.curve = getGunSatCurve();
  const thumpOsc = audioContext.createOscillator();
  const thumpGain = audioContext.createGain();
  thumpOsc.type = "sine";
  thumpOsc.frequency.setValueAtTime(p.thumpStart * jitter, now);
  thumpOsc.frequency.exponentialRampToValueAtTime(Math.max(22, p.thumpEnd * jitter), now + p.thumpDur);
  thumpGain.gain.setValueAtTime(p.thumpGain, now);
  thumpGain.gain.exponentialRampToValueAtTime(.0001, now + p.thumpDur + .018);
  thumpOsc.connect(shaper).connect(thumpGain).connect(sfxBus);
  thumpOsc.start(now);
  thumpOsc.stop(now + p.thumpDur + .025);

  // 2. Filtered gunpowder/plasma transient crack + room tail
  const crackBuf = getCachedNoiseBuffer(p.crackDur, 1.35);
  const crackSrc = audioContext.createBufferSource();
  crackSrc.buffer = crackBuf;
  crackSrc.playbackRate.value = jitter;
  const crackFilter = audioContext.createBiquadFilter();
  crackFilter.type = "lowpass";
  crackFilter.Q.value = 1.1;
  crackFilter.frequency.setValueAtTime(p.crackStart * jitter, now);
  crackFilter.frequency.exponentialRampToValueAtTime(p.crackEnd, now + p.crackDur);
  const crackGain = audioContext.createGain();
  crackGain.gain.setValueAtTime(p.crackGain, now);
  crackGain.gain.exponentialRampToValueAtTime(.0001, now + p.crackDur);
  crackSrc.connect(crackFilter).connect(crackGain).connect(sfxBus);
  crackSrc.start(now);

  // Subtle acoustic room reflection for heavy shots
  const roomBuf = getGunRoomBuffer();
  if (roomBuf && p.crackGain >= 0.3) {
    const conv = audioContext.createConvolver();
    conv.buffer = roomBuf;
    const wet = audioContext.createGain();
    wet.gain.value = 0.22;
    crackGain.connect(conv).connect(wet).connect(sfxBus);
  }

  // 3. Crisp mechanical bolt / slide action tick
  const boltSrc = audioContext.createBufferSource();
  boltSrc.buffer = getCachedNoiseBuffer(0.025, 2.0);
  const boltFilter = audioContext.createBiquadFilter();
  boltFilter.type = "bandpass";
  boltFilter.frequency.setValueAtTime(p.boltFreq * jitter, now + p.boltDelay);
  boltFilter.Q.value = 3.2;
  const boltGain = audioContext.createGain();
  boltGain.gain.setValueAtTime(0.0001, now);
  boltGain.gain.setValueAtTime(0.16, now + p.boltDelay);
  boltGain.gain.exponentialRampToValueAtTime(0.0001, now + p.boltDelay + 0.024);
  boltSrc.connect(boltFilter).connect(boltGain).connect(sfxBus);
  boltSrc.start(now + p.boltDelay);

  // 4. Optional subtle sci-fi coil/cryo harmonic (only on energy/cryo weapons, never an 8-bit beep)
  if (p.sciFreq > 0) {
    const sciOsc = audioContext.createOscillator();
    const sciFilter = audioContext.createBiquadFilter();
    const sciGain = audioContext.createGain();
    sciOsc.type = "triangle";
    sciOsc.frequency.setValueAtTime(p.sciFreq * jitter, now);
    sciOsc.frequency.exponentialRampToValueAtTime(p.sciFreq * 0.48, now + p.sciDur);
    sciFilter.type = "bandpass";
    sciFilter.frequency.setValueAtTime(p.sciFreq * 1.1, now);
    sciFilter.Q.value = 2.0;
    sciGain.gain.setValueAtTime(p.sciGain, now);
    sciGain.gain.exponentialRampToValueAtTime(0.0001, now + p.sciDur);
    sciOsc.connect(sciFilter).connect(sciGain).connect(sfxBus);
    sciOsc.start(now);
    sciOsc.stop(now + p.sciDur + 0.01);
  }
}

function playPlayerHurtSound(amount) {
  if(!healthHudEl.classList.contains("hurt")){
    healthHudEl.classList.add("hurt");
    window.setTimeout(()=>healthHudEl.classList.remove("hurt"),380);
  }
  if(!damageFlashEl.classList.contains("hit")){
    damageFlashEl.classList.remove("shield-hit");
    damageFlashEl.classList.add("hit");
    window.setTimeout(() => damageFlashEl.classList.remove("hit"), 360);
  }
  if (!audioContext || !sfxBus) return;
  const now = audioContext.currentTime;
  const severity = THREE.MathUtils.clamp(amount / 35, .35, 1.2);
  const voice = audioContext.createOscillator();
  const voiceGain = audioContext.createGain();
  const voiceFilter = audioContext.createBiquadFilter();
  voice.type = "sawtooth";
  voice.frequency.setValueAtTime(165 - severity * 25, now);
  voice.frequency.exponentialRampToValueAtTime(62, now + .22);
  voiceFilter.type = "lowpass";
  voiceFilter.frequency.setValueAtTime(720, now);
  voiceFilter.frequency.exponentialRampToValueAtTime(240, now + .22);
  voiceGain.gain.setValueAtTime(.0001, now);
  voiceGain.gain.exponentialRampToValueAtTime(.24 * severity, now + .012);
  voiceGain.gain.exponentialRampToValueAtTime(.0001, now + .24);
  voice.connect(voiceFilter).connect(voiceGain).connect(sfxBus);
  voice.start(now);
  voice.stop(now + .26);

  const breathLength = Math.floor(audioContext.sampleRate * .16);
  const breathBuffer = audioContext.createBuffer(1, breathLength, audioContext.sampleRate);
  const breathData = breathBuffer.getChannelData(0);
  for (let i=0;i<breathLength;i+=1) breathData[i] = (Math.random()*2-1) * Math.sin(Math.PI*i/breathLength);
  const breath = audioContext.createBufferSource();
  const breathFilter = audioContext.createBiquadFilter();
  const breathGain = audioContext.createGain();
  breath.buffer = breathBuffer;
  breathFilter.type = "bandpass";
  breathFilter.frequency.value = 520;
  breathFilter.Q.value = .8;
  breathGain.gain.value = .18 * severity;
  breath.connect(breathFilter).connect(breathGain).connect(sfxBus);
  breath.start(now + .035);

}

function playPlayerDeathSound(){
  if(!audioContext||!sfxBus)return;
  const now=audioContext.currentTime;
  const shutdown=audioContext.createOscillator();
  const shutdownGain=audioContext.createGain();
  shutdown.type="sawtooth";
  shutdown.frequency.setValueAtTime(190,now);
  shutdown.frequency.exponentialRampToValueAtTime(28,now+1.05);
  shutdownGain.gain.setValueAtTime(.18,now);
  shutdownGain.gain.exponentialRampToValueAtTime(.0001,now+1.12);
  shutdown.connect(shutdownGain).connect(sfxBus);
  shutdown.start(now);shutdown.stop(now+1.15);
  tone(92,.32,.16,"square",sfxBus,.34);
  tone(54,.5,.14,"triangle",sfxBus,.72);
  const noiseLength=Math.floor(audioContext.sampleRate*.38);
  const noiseBuffer=audioContext.createBuffer(1,noiseLength,audioContext.sampleRate);
  const noiseData=noiseBuffer.getChannelData(0);
  for(let index=0;index<noiseLength;index+=1)noiseData[index]=(Math.random()*2-1)*(1-index/noiseLength);
  const impact=audioContext.createBufferSource();
  const impactFilter=audioContext.createBiquadFilter();
  const impactGain=audioContext.createGain();
  impact.buffer=noiseBuffer;impactFilter.type="lowpass";impactFilter.frequency.value=520;impactGain.gain.value=.24;
  impact.connect(impactFilter).connect(impactGain).connect(sfxBus);impact.start(now+.7);
}

function syncNanoShieldImpactColor(){
  const warning=nanoShield>100&&nanoShield<=250;
  const critical=nanoShield<=100;
  [damageFlashEl,nanoShieldImpactEl].forEach((element)=>{
    if(!element)return;
    element.classList.toggle("shield-warning",warning);
    element.classList.toggle("shield-critical",critical);
  });
}

function playNanoShieldHitSound(amount){
  syncNanoShieldImpactColor();
  if(audioContext&&sfxBus){
    const severity=THREE.MathUtils.clamp(amount/45,.3,1.15);
    tone(760,.08,.055*severity,"sine");
    tone(240,.18,.045*severity,"triangle",sfxBus,.025);
  }
  if(!damageFlashEl.classList.contains("shield-hit")){
    damageFlashEl.classList.remove("hit");
    damageFlashEl.classList.add("shield-hit");
    window.setTimeout(()=>damageFlashEl.classList.remove("shield-hit"),360);
  }
  if(nanoShieldImpactEl&&!nanoShieldImpactEl.classList.contains("shield-hit")){
    nanoShieldImpactEl.classList.add("shield-hit");
    window.setTimeout(()=>nanoShieldImpactEl.classList.remove("shield-hit"),480);
  }
}

const enemyAudioWorldPosition=new THREE.Vector3();

function enemySpatialTone(enemy, frequency, duration, volume, wave, endRatio = 1, delay = 0, timbre = {}) {
  if (!audioContext || !sfxBus) return;
  const now = audioContext.currentTime + delay;
  const oscillator = audioContext.createOscillator();
  const filter = audioContext.createBiquadFilter();
  const gain = audioContext.createGain();
  oscillator.type = wave;
  oscillator.frequency.setValueAtTime(Math.max(20, frequency), now);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, frequency * endRatio), now + duration);
  filter.type = timbre.filterType || "lowpass";
  filter.frequency.value = timbre.filterFrequency ?? Math.min(4200, Math.max(300, frequency * 8));
  filter.Q.value = timbre.q ?? .7;
  gain.gain.setValueAtTime(.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(.0002, volume), now + Math.min(duration * .35, timbre.attack ?? .012));
  gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
  oscillator.connect(filter).connect(gain);
  if (timbre.vibratoRate && timbre.vibratoDepth) {
    const lfo = audioContext.createOscillator();
    const lfoGain = audioContext.createGain();
    lfo.type = timbre.vibratoWave || "sine";
    lfo.frequency.value = timbre.vibratoRate;
    lfoGain.gain.value = timbre.vibratoDepth;
    lfo.connect(lfoGain).connect(oscillator.frequency);
    lfo.start(now);
    lfo.stop(now + duration + .03);
  }
  if (audioContext.createStereoPanner) {
    const panner = audioContext.createStereoPanner();
    enemy.group.getWorldPosition(enemyAudioWorldPosition);
    const relative = enemyAudioWorldPosition.sub(camera.position).normalize();
    const cameraRight = new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion);
    panner.pan.value = THREE.MathUtils.clamp(relative.dot(cameraRight), -1, 1);
    gain.connect(panner).connect(sfxBus);
  } else gain.connect(sfxBus);
  oscillator.start(now);
  oscillator.stop(now + duration + .03);
}

function enemyNoise(enemy, duration, volume, delay = 0, timbre = {}) {
  if (!audioContext || !sfxBus) return;
  const durationKey=Math.max(.025,Math.round(duration/.025)*.025);
  let buffer=enemyNoiseBufferCache.get(durationKey);
  if(!buffer){
    const length=Math.floor(audioContext.sampleRate*durationKey);
    buffer=audioContext.createBuffer(1,length,audioContext.sampleRate);
    const data=buffer.getChannelData(0);
    for(let i=0;i<length;i+=1)data[i]=(Math.random()*2-1)*(1-i/length);
    enemyNoiseBufferCache.set(durationKey,buffer);
  }
  const source = audioContext.createBufferSource();
  const gain = audioContext.createGain();
  source.buffer = buffer;
  const now = audioContext.currentTime + delay;
  gain.gain.setValueAtTime(Math.max(.0002, volume), now);
  gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
  let output = source;
  if (timbre.filterType || timbre.filterFrequency) {
    const filter = audioContext.createBiquadFilter();
    filter.type = timbre.filterType || "bandpass";
    filter.frequency.value = timbre.filterFrequency ?? 900;
    filter.Q.value = timbre.q ?? 1;
    source.connect(filter);
    output = filter;
  }
  output.connect(gain);
  if (audioContext.createStereoPanner) {
    const panner = audioContext.createStereoPanner();
    enemy.group.getWorldPosition(enemyAudioWorldPosition);
    const relative = enemyAudioWorldPosition.sub(camera.position).normalize();
    const cameraRight = new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion);
    panner.pan.value = THREE.MathUtils.clamp(relative.dot(cameraRight), -1, 1);
    gain.connect(panner).connect(sfxBus);
  } else gain.connect(sfxBus);
  source.start(now, 0, duration);
}

function playEnemySignature(enemy, event, volume) {
  const profile = ENEMY_SOUND_PROFILES[enemy.typeId];
  const attack = event === "attack";
  const death = event === "death";
  const idle = event === "idle";
  const level = volume * (death ? 1.45 : attack ? 1.15 : idle ? .48 : .8);
  const base = profile.base;
  switch (enemy.typeId) {
    case 1: // dragging scrap and jaw clank
      if (death) {
        enemySpatialTone(enemy, base * 1.25, .38, level * 1.05, "sawtooth", .18);
        enemyNoise(enemy, .32, level * .9);
        [0,.08,.17].forEach((delay,index) => enemySpatialTone(enemy, base*(1.8-index*.35), .055, level*.65, "square", .35, delay));
      } else if (idle) {
        enemySpatialTone(enemy, base * .72, .16, level * .6, "sawtooth", 1.12);
        enemySpatialTone(enemy, base * 1.65, .035, level * .45, "square", .62, .12);
      } else {
        enemyNoise(enemy, attack ? .15 : .07, level * .55);
        enemySpatialTone(enemy, base, .12, level, "square", .48);
        enemySpatialTone(enemy, base * 1.9, .035, level * .7, "triangle", .7, .075);
      }
      break;
    case 2: // broken digital drone stutter
      [0, .045, .1].forEach((delay, index) =>
        enemySpatialTone(enemy, base * (index === 1 ? 2.15 : 1.25), .032, level * .75, "square", .7, delay));
      break;
    case 3: // sharp animal squeak
      enemySpatialTone(enemy, base * 2.2, .09, level, "triangle", 1.75);
      enemySpatialTone(enemy, base * 3.1, .045, level * .55, "sine", .8, .055);
      break;
    case 4: // patrol radio acknowledgement
      enemySpatialTone(enemy, base, .055, level, "square", 1);
      enemySpatialTone(enemy, base * 1.5, .07, level * .8, "square", .72, .075);
      enemyNoise(enemy, .035, level * .25, .04);
      break;
    case 5: // heavy rusted servo and armor clang
      enemySpatialTone(enemy, base * .7, .18, level, "sawtooth", .45);
      enemyNoise(enemy, .1, level * .65, .045);
      break;
    case 6: // three-note pulse burst
      [1, 1.35, 1.8].forEach((ratio, index) =>
        enemySpatialTone(enemy, base * ratio, .045, level * .78, "square", .6, index * .055));
      break;
    case 7: // electrical spider crackle
      enemyNoise(enemy, .1, level * .8);
      enemySpatialTone(enemy, base * 1.7, .08, level, "sawtooth", .35);
      enemySpatialTone(enemy, base * 3.2, .025, level * .65, "square", .5, .035);
      break;
    case 8: // riot shield hydraulic thump
      enemySpatialTone(enemy, base * .65, .15, level * 1.2, "square", .42);
      enemyNoise(enemy, .055, level * .35, .025);
      enemySpatialTone(enemy, base * 2.4, .035, level * .4, "triangle", .8, .09);
      break;
    case 9: // toxic bubbling oscillator
      [0, .065, .13].forEach((delay, index) =>
        enemySpatialTone(enemy, base * (.75 + index * .18), .09, level * .65, "sine", 1.18, delay));
      break;
    case 10: // sniper charge followed by discharge
      enemySpatialTone(enemy, base * .45, .16, level * .7, "sine", 3.2);
      enemySpatialTone(enemy, base * 2.5, .045, level * 1.25, "sawtooth", .25, .15);
      break;
    case 11: // cloaked phase whisper
      enemySpatialTone(enemy, base * 2.1, .22, level * .7, "sine", .28);
      enemySpatialTone(enemy, base * .72, .26, level * .5, "triangle", 1.6, .035);
      break;
    case 12: // repair confirmation arpeggio
      [1, 1.25, 1.5, 2].forEach((ratio, index) =>
        enemySpatialTone(enemy, base * ratio, .07, level * .62, "sine", .92, index * .065));
      break;
    case 13: // flamethrower ignition and hiss
      enemySpatialTone(enemy, base * .8, .14, level, "sawtooth", .45);
      enemyNoise(enemy, attack ? .28 : .12, level * .95, .035);
      break;
    case 14: // phantom bell pair
      enemySpatialTone(enemy, base, .32, level * .72, "sine", .52);
      enemySpatialTone(enemy, base * 1.5, .38, level * .52, "sine", .7, .04);
      break;
    case 15: // minigun motor chatter
      enemySpatialTone(enemy, base, .16, level, "square", 1.8);
      [0,.035,.07,.105].forEach((delay) => enemyNoise(enemy, .025, level * .55, delay));
      break;
    case 16: // plasma warble
      enemySpatialTone(enemy, base * .65, .24, level * .8, "triangle", 2.4);
      enemySpatialTone(enemy, base * 1.8, .17, level * .62, "sine", .55, .08);
      break;
    case 17: // siege launch boom
      enemySpatialTone(enemy, base * .55, .25, level * 1.35, "sawtooth", .3);
      enemyNoise(enemy, .22, level, .02);
      enemySpatialTone(enemy, base * 3.5, .045, level * .35, "square", .4, .12);
      break;
    case 18: // void reverse chirp and blade ring
      enemySpatialTone(enemy, base * .45, .15, level * .7, "sine", 4.2);
      enemySpatialTone(enemy, base * 2.2, .11, level, "square", .3, .11);
      break;
    case 19: // titan bass roar and armor impact
      enemySpatialTone(enemy, base, .38, level * 1.4, "sawtooth", .32);
      enemySpatialTone(enemy, base * 2.2, .12, level * .6, "square", .55, .08);
      enemyNoise(enemy, .18, level * .8, .04);
      break;
    case 20: // layered Core alarm
      [1, 1.5, 2.25].forEach((ratio, index) =>
        enemySpatialTone(enemy, base * ratio, .42-index*.06, level * (1-index*.18), index===1?"square":"sawtooth", .45, index*.055));
      enemyNoise(enemy, .25, level * .75, .08);
      break;
  }
}

function playEnemySound(enemy, event, volumeMultiplier=1) {
  if (!audioContext || !sfxBus) return;
  const now=performance.now();
  if(now-enemySoundWindowAt>=250){enemySoundWindowAt=now;enemySoundEvents=0;}
  const preset=GRAPHICS_PRESETS[activeGraphicsPreset];
  const cosmetic=event==="idle"||event==="move"||event==="step";
  const eventLimit=cosmetic?Math.max(0,preset.enemySoundBudget-1):preset.enemySoundBudget+1;
  if(enemySoundEvents>=eventLimit)return;
  enemy.group.getWorldPosition(enemyAudioWorldPosition);
  const audibility=worldSoundAudibility(enemyAudioWorldPosition);
  if(audibility<=.001)return;
  enemySoundEvents+=1;
  const sizeBoost = enemy.typeId >= 19 ? 1.45 : enemy.elite ? 1.2 : 1;
  const volume = .075 * audibility * sizeBoost * volumeMultiplier;
  emitEnemySoundRecipe(enemy.typeId,event,volume,{
    tone:(...parameters)=>enemySpatialTone(enemy,...parameters),
    noise:(...parameters)=>enemyNoise(enemy,...parameters),
  });
}

function updateCrawlerStunnedSound(enemy,elapsed){
  if(enemy.typeId!==1||elapsed<(enemy.nextCrawlerStunnedSound||0))return;
  playEnemySound(enemy,"stunned");
  enemy.nextCrawlerStunnedSound=elapsed+1.05;
}

function playScrapBurrowSound(enemy, phase) {
  if (!audioContext || !sfxBus) return;
  enemy.group.getWorldPosition(enemyAudioWorldPosition);
  const audibility=worldSoundAudibility(enemyAudioWorldPosition);
  if(audibility<=.001)return;
  const volume=.085*audibility;
  emitScrapBurrowRecipe(phase,volume,{
    tone:(...parameters)=>enemySpatialTone(enemy,...parameters),
    noise:(...parameters)=>enemyNoise(enemy,...parameters),
  });
}

const _sharedSparkGeo = new THREE.OctahedronGeometry(1, 0);
const _sharedSmokeGeo = new THREE.SphereGeometry(1, 6, 6);
const _sharedDecalGeo = new THREE.CircleGeometry(1, 12);
const _sharedDecalRingGeo = new THREE.RingGeometry(.62, 1, 14);
const _decalNormal = new THREE.Vector3();
const _decalForward = new THREE.Vector3(0, 0, 1);
const _decalQuat = new THREE.Quaternion();
const activeBulletVfx = [];
const activeBulletDecals = [];

function triggerHitMarker(isHeadshot = false) {
  if (!hitMarkerEl) return;
  hitMarkerEl.classList.remove("active", "headshot");
  void hitMarkerEl.offsetWidth;
  hitMarkerEl.classList.add("active");
  if (isHeadshot) hitMarkerEl.classList.add("headshot");
  window.clearTimeout(hitMarkerTimer);
  hitMarkerTimer = window.setTimeout(() => {
    hitMarkerEl.classList.remove("active", "headshot");
  }, isHeadshot ? 170 : 115);

  if (audioContext && sfxBus) {
    const now = audioContext.currentTime;
    const osc = audioContext.createOscillator();
    const g = audioContext.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(isHeadshot ? 1950 : 1320, now);
    osc.frequency.exponentialRampToValueAtTime(isHeadshot ? 980 : 720, now + .035);
    g.gain.setValueAtTime(isHeadshot ? .16 : .1, now);
    g.gain.exponentialRampToValueAtTime(.0001, now + .04);
    osc.connect(g).connect(sfxBus);
    osc.start(now);
    osc.stop(now + .045);
  }
}

function updateBulletVfx(delta) {
  for (let i = activeBulletVfx.length - 1; i >= 0; i -= 1) {
    const fx = activeBulletVfx[i];
    fx.age += delta;
    const t = Math.min(1, fx.age / fx.life);
    if (fx.kind === "slug") {
      const dist = fx.totalLen * t;
      const tailDist = Math.max(0, dist - fx.slugLen);
      const midDist = (dist + tailDist) * 0.5;
      const curLen = Math.max(0.08, dist - tailDist);
      fx.mesh.position.copy(fx.start).addScaledVector(fx.dir, midDist);
      fx.mesh.scale.set(fx.radius, curLen, fx.radius);
      fx.mat.opacity = (1 - t * 0.35) * fx.baseOpacity;
    } else if (fx.kind === "trail") {
      fx.mat.opacity = (1 - t) * fx.baseOpacity;
      if (fx.expand) {
        const w = fx.radius * (1 + t * fx.expand);
        fx.mesh.scale.set(w, fx.totalLen, w);
      }
    } else if (fx.kind === "spark") {
      fx.vel.y -= 16 * delta;
      fx.mesh.position.addScaledVector(fx.vel, delta);
      if (fx.mesh.position.y < 0.03) {
        fx.mesh.position.y = 0.03;
        fx.vel.y = Math.abs(fx.vel.y) * 0.35;
        fx.vel.x *= 0.72;
        fx.vel.z *= 0.72;
      }
      fx.mat.opacity = (1 - t) * fx.baseOpacity;
      fx.mesh.scale.setScalar(fx.size * (1 - t * 0.6));
    } else if (fx.kind === "smoke") {
      fx.mesh.position.addScaledVector(fx.vel, delta);
      fx.mesh.scale.setScalar(fx.size * (1 + t * 1.9));
      fx.mat.opacity = (1 - t) * fx.baseOpacity;
    }
    if (fx.age >= fx.life) {
      scene.remove(fx.mesh);
      fx.mat.dispose();
      activeBulletVfx.splice(i, 1);
    }
  }
}

function createImpact(point, weapon = PRIMARY_WEAPON, hit = null) {
  const preset = GRAPHICS_PRESETS[activeGraphicsPreset];
  while (activeImpacts.length >= preset.impactLimit) { scene.remove(activeImpacts.shift()); }
  const id = weapon?.id || "pulse-rifle";
  const color = weapon?.color ?? 0x3df5e0;

  // Surface bullet hole / scorch / frost mark when hitting walls, pillars, or floors
  if (hit && hit.face && !hit.object?.userData?.enemy && !hit.object?.userData?.abilityEffect && preset.povDetail > 0) {
    while (activeBulletDecals.length >= 40) {
      const oldest = activeBulletDecals.shift();
      scene.remove(oldest.group);
      oldest.coreMat.dispose();
      oldest.rimMat.dispose();
    }
    _decalNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
    _decalQuat.setFromUnitVectors(_decalForward, _decalNormal);

    const decalGroup = new THREE.Group();
    decalGroup.position.copy(point).addScaledVector(_decalNormal, 0.014);
    decalGroup.quaternion.copy(_decalQuat);

    const isCryo = id === "cryo-carbine";
    const isRail = id === "solaris-railgun";
    const isEnergy = isRail || id === "void-scatter" || id === "volt-burst" || id === "pulse-rifle";
    const radius = isRail ? .16 : (id === "void-scatter" || id === "striker-dmr" || id === "scrap-shotgun") ? .085 : .055;

    const coreMat = new THREE.MeshBasicMaterial({
      color: isCryo ? 0xbbeeff : 0x0b0e12,
      transparent: true,
      opacity: isCryo ? .72 : .86,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const core = new THREE.Mesh(_sharedDecalGeo, coreMat);
    core.scale.setScalar(radius);
    decalGroup.add(core);

    const rimMat = new THREE.MeshBasicMaterial({
      color: isCryo ? 0x66dcff : isEnergy ? color : 0xff9b4a,
      transparent: true,
      opacity: isEnergy || isCryo ? .75 : .42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const rim = new THREE.Mesh(_sharedDecalRingGeo, rimMat);
    rim.scale.setScalar(radius * 1.45);
    decalGroup.add(rim);

    scene.add(decalGroup);
    const entry = { group: decalGroup, coreMat, rimMat };
    activeBulletDecals.push(entry);
    window.setTimeout(() => {
      rimMat.opacity = isCryo ? .25 : .06;
    }, 320);
    window.setTimeout(() => {
      scene.remove(decalGroup);
      coreMat.dispose();
      rimMat.dispose();
      const idx = activeBulletDecals.indexOf(entry);
      if (idx >= 0) activeBulletDecals.splice(idx, 1);
    }, isRail ? 6500 : 4500);
  }

  const group = new THREE.Group();
  group.position.copy(point);
  const isHeavy = id === "solaris-railgun" || id === "void-scatter" || id === "striker-dmr";
  const dotSize = id === "solaris-railgun" ? .22 : isHeavy ? .13 : .08;
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .96, depthWrite: false, blending: THREE.AdditiveBlending });
  const dotMesh = new THREE.Mesh(_sharedImpactDotGeo, dotMat);
  dotMesh.scale.setScalar(dotSize);
  group.add(dotMesh);

  let ringMat = null;
  if (id === "solaris-railgun" || id === "void-scatter" || id === "cryo-carbine" || id === "volt-burst" || id === "striker-dmr" || id === "pulse-rifle") {
    const ringScale = id === "solaris-railgun" ? .42 : isHeavy ? .24 : .14;
    ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .88, depthWrite: false, blending: THREE.AdditiveBlending });
    const ring = new THREE.Mesh(_sharedImpactRingGeo, ringMat);
    ring.scale.setScalar(ringScale);
    ring.lookAt(camera.position);
    group.add(ring);
  }

  scene.add(group);
  activeImpacts.push(group);
  const life = id === "solaris-railgun" ? 360 : id === "cryo-carbine" ? 280 : isHeavy ? 220 : 140;
  window.setTimeout(() => {
    scene.remove(group);
    dotMat.dispose();
    ringMat?.dispose();
    const index = activeImpacts.indexOf(group);
    if (index >= 0) activeImpacts.splice(index, 1);
  }, life + preset.povDetail * 120);

  // Physics sparks + gunsmoke puffs (capped for smooth FPS)
  if (activeBulletVfx.length < 140) {
    const sparkCount = preset.povDetail <= 0 ? 1 : id === "solaris-railgun" ? 6 : id === "scrap-shotgun" || id === "void-scatter" ? 4 : 3;
    const sparkColor = (id === "scout-pistol" || id === "trench-rifle" || id === "scrap-shotgun") ? 0xffc166 : color;
    for (let s = 0; s < sparkCount; s += 1) {
      const sMat = new THREE.MeshBasicMaterial({ color: sparkColor, transparent: true, opacity: .95, depthWrite: false, blending: THREE.AdditiveBlending });
      const sMesh = new THREE.Mesh(_sharedSparkGeo, sMat);
      sMesh.position.copy(point);
      const speed = (id === "solaris-railgun" ? 9.5 : 5.5) + Math.random() * 4.5;
      const theta = Math.random() * Math.PI * 2;
      const vel = new THREE.Vector3(Math.cos(theta) * speed * .7, 1.8 + Math.random() * speed * .65, Math.sin(theta) * speed * .7);
      const size = id === "cryo-carbine" ? .045 : .032;
      sMesh.scale.setScalar(size);
      scene.add(sMesh);
      activeBulletVfx.push({ kind: "spark", mesh: sMesh, mat: sMat, vel, size, age: 0, life: .22 + Math.random() * .16, baseOpacity: .95 });
    }
    // Subtle real-life dust/smoke puff on ballistic hits
    if (preset.povDetail > 0 && (id === "trench-rifle" || id === "scrap-shotgun" || id === "striker-dmr" || id === "scout-pistol" || id === "cryo-carbine")) {
      const smMat = new THREE.MeshBasicMaterial({
        color: id === "cryo-carbine" ? 0xbbeeff : 0x9aa4ab,
        transparent: true,
        opacity: id === "cryo-carbine" ? .36 : .26,
        depthWrite: false,
      });
      const smMesh = new THREE.Mesh(_sharedSmokeGeo, smMat);
      smMesh.position.copy(point);
      const size = id === "scrap-shotgun" || id === "striker-dmr" ? .14 : .09;
      smMesh.scale.setScalar(size);
      scene.add(smMesh);
      activeBulletVfx.push({
        kind: "smoke",
        mesh: smMesh,
        mat: smMat,
        vel: new THREE.Vector3((Math.random() - .5) * .6, .9 + Math.random() * .5, (Math.random() - .5) * .6),
        size,
        age: 0,
        life: .38,
        baseOpacity: id === "cryo-carbine" ? .36 : .26,
      });
    }
  }
}

function createTracer(start, end, weaponOrColor = 0x3df5e0) {
  const preset = GRAPHICS_PRESETS[activeGraphicsPreset];
  tracerSequence += 1;
  const weapon = typeof weaponOrColor === "object" && weaponOrColor ? weaponOrColor : null;
  const id = weapon?.id || "pulse-rifle";
  if (id !== "solaris-railgun" && preset.tracerStride > 1 && tracerSequence % preset.tracerStride !== 0) return;
  const color = weapon ? weapon.color : weaponOrColor;

  _tracerDir.subVectors(end, start);
  const len = Math.max(.1, _tracerDir.length());
  _tracerMid.addVectors(start, end).multiplyScalar(.5);
  _tracerQuat.setFromUnitVectors(_tracerUp, _tracerDir.normalize());

  if (id === "solaris-railgun") {
    // Superheated solar-amber railgun beam + white-hot core + shockwave rings
    const beamGroup = new THREE.Group();
    const outerMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .68, depthWrite: false, blending: THREE.AdditiveBlending });
    const outer = new THREE.Mesh(_sharedUnitBeamGeo, outerMat);
    outer.scale.set(.058, len, .058); outer.position.copy(_tracerMid); outer.quaternion.copy(_tracerQuat); beamGroup.add(outer);

    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .98, depthWrite: false, blending: THREE.AdditiveBlending });
    const core = new THREE.Mesh(_sharedUnitBeamGeo, coreMat);
    core.scale.set(.018, len, .018); core.position.copy(_tracerMid); core.quaternion.copy(_tracerQuat); beamGroup.add(core);

    const ringDisposables = [];
    const ringCount = Math.min(5, Math.max(2, Math.floor(len / 5)));
    for (let r = 1; r <= ringCount; r += 1) {
      const t = r / (ringCount + 1);
      const rMat = new THREE.MeshBasicMaterial({ color: 0xffe49c, transparent: true, opacity: .88, depthWrite: false, blending: THREE.AdditiveBlending });
      const ring = new THREE.Mesh(_sharedImpactRingGeo, rMat);
      ring.scale.setScalar(.2);
      ring.position.lerpVectors(start, end, t);
      ring.quaternion.copy(_tracerQuat);
      ring.rotateX(Math.PI / 2);
      beamGroup.add(ring);
      ringDisposables.push(rMat);
    }
    scene.add(beamGroup);
    window.setTimeout(() => {
      scene.remove(beamGroup);
      outerMat.dispose(); coreMat.dispose();
      ringDisposables.forEach((d) => d.dispose());
    }, 180 + preset.povDetail * 110);
    return;
  }

  if (id === "volt-burst") {
    // Arc-tangerine jagged lightning bolt + white-hot core
    const points = [start.clone()];
    const segs = Math.min(10, Math.max(4, Math.floor(len / 2.2)));
    for (let s = 1; s < segs; s += 1) {
      const pt = new THREE.Vector3().lerpVectors(start, end, s / segs);
      pt.x += (Math.random() - .5) * .26;
      pt.y += (Math.random() - .5) * .26;
      pt.z += (Math.random() - .5) * .26;
      points.push(pt);
    }
    points.push(end.clone());
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const tracerMaterial = new THREE.LineBasicMaterial({ color, transparent: true, opacity: .98, blending: THREE.AdditiveBlending });
    const tracer = new THREE.Line(geometry, tracerMaterial);
    scene.add(tracer);
    window.setTimeout(() => { scene.remove(tracer); geometry.dispose(); tracerMaterial.dispose(); }, 80 + preset.povDetail * 45);
    return;
  }

  // Real flying ballistic tracer slug + optional supersonic vapor/smoke contrail
  const dirClone = _tracerDir.clone();
  const startClone = start.clone();
  const slugSpec = {
    "pulse-rifle":     { radius: .015, slugLen: 2.8, speed: 175, trail: .006, trailLife: .14, trailColor: color },
    "void-scatter":    { radius: .022, slugLen: 2.4, speed: 135, trail: .012, trailLife: .18, trailColor: color },
    "hyperion-smg":    { radius: .011, slugLen: 2.2, speed: 195, trail: 0,    trailLife: 0,   trailColor: color },
    "cryo-carbine":    { radius: .017, slugLen: 3.0, speed: 165, trail: .016, trailLife: .28, trailColor: 0xbbeeff },
    "striker-dmr":     { radius: .022, slugLen: 4.5, speed: 250, trail: .018, trailLife: .42, trailColor: 0xdbe4ea },
    "scout-pistol":    { radius: .012, slugLen: 1.7, speed: 165, trail: 0,    trailLife: 0,   trailColor: color },
    "vector-repeater": { radius: .013, slugLen: 2.1, speed: 185, trail: 0,    trailLife: 0,   trailColor: color },
    "scrap-shotgun":   { radius: .016, slugLen: 1.5, speed: 130, trail: .012, trailLife: .2,  trailColor: 0x9aa4ab },
    "trench-rifle":    { radius: .016, slugLen: 2.6, speed: 180, trail: .011, trailLife: .26, trailColor: 0xbfc8cf },
  }[id] || { radius: .015, slugLen: 2.5, speed: 175, trail: 0, trailLife: 0, trailColor: color };

  const flightLife = THREE.MathUtils.clamp(len / slugSpec.speed, .035, .18);
  const slugMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .96, depthWrite: false, blending: THREE.AdditiveBlending });
  const slugMesh = new THREE.Mesh(_sharedUnitBeamGeo, slugMat);
  slugMesh.quaternion.copy(_tracerQuat);
  slugMesh.position.copy(startClone);
  slugMesh.scale.set(slugSpec.radius, .2, slugSpec.radius);
  scene.add(slugMesh);
  activeBulletVfx.push({
    kind: "slug",
    mesh: slugMesh,
    mat: slugMat,
    start: startClone,
    dir: dirClone,
    totalLen: len,
    slugLen: Math.min(len, slugSpec.slugLen),
    radius: slugSpec.radius,
    age: 0,
    life: flightLife,
    baseOpacity: .96,
  });

  // Supersonic smoke / cryo vapor contrail for rifles, cryo, shotguns, and DMR
  if (slugSpec.trail > 0 && preset.povDetail > 0) {
    const trailMat = new THREE.MeshBasicMaterial({ color: slugSpec.trailColor, transparent: true, opacity: .28, depthWrite: false });
    const trailMesh = new THREE.Mesh(_sharedUnitBeamGeo, trailMat);
    trailMesh.position.copy(_tracerMid);
    trailMesh.quaternion.copy(_tracerQuat);
    trailMesh.scale.set(slugSpec.trail, len, slugSpec.trail);
    scene.add(trailMesh);
    activeBulletVfx.push({
      kind: "trail",
      mesh: trailMesh,
      mat: trailMat,
      totalLen: len,
      radius: slugSpec.trail,
      expand: 2.2,
      age: 0,
      life: slugSpec.trailLife,
      baseOpacity: .28,
    });
  }

  // Muzzle gunsmoke puff for realistic kinetic weapons
  if ((id === "scrap-shotgun" || id === "trench-rifle" || id === "striker-dmr") && preset.povDetail > 0) {
    const mMat = new THREE.MeshBasicMaterial({ color: 0xb0bac2, transparent: true, opacity: .22, depthWrite: false });
    const mMesh = new THREE.Mesh(_sharedSmokeGeo, mMat);
    mMesh.position.copy(startClone);
    mMesh.scale.setScalar(id === "scrap-shotgun" ? .12 : .075);
    scene.add(mMesh);
    activeBulletVfx.push({
      kind: "smoke",
      mesh: mMesh,
      mat: mMat,
      vel: dirClone.clone().multiplyScalar(2.4).add(new THREE.Vector3(0, .5, 0)),
      size: id === "scrap-shotgun" ? .12 : .075,
      age: 0,
      life: .28,
      baseOpacity: .22,
    });
  }
}

function gameplayActive() {
  return controls.isLocked || (mobilePlaying && mobileLandscapeQuery.matches);
}

function shoot() {
  if (!gameplayActive() || missionComplete || gameOver || reloading) return;
  initAudio();
  const weapon = activeWeapon();
  const now = performance.now();
  if (now - lastShot < weapon.fireRate) return;
  lastShot = now;
  raycaster.setFromCamera(screenCenter,camera);
  const machineButtonHit=raycaster.intersectObjects(machineHitMeshes,false)[0];
  if(machineButtonHit&&machineButtonHit.distance<5&&removeMachineCompanion(machineButtonHit.object.userData.machine))return;
  if (ammo <= 0 && !noReloadMode) {
    tone(190, .055, .08, "square");
    statusEl.textContent = "Magazine empty - press R";
    return;
  }

  if(!noReloadMode)ammo -= 1;
  else ammo=weapon.mag;
  if (activeWeaponSlot === 0) primaryAmmo = ammo;
  else secondaryAmmo = ammo;
  ammoEl.textContent = String(ammo);
  recoil = 1;
  const povDetail=GRAPHICS_PRESETS[activeGraphicsPreset].povDetail;
  const activeMuzzle = activeMuzzleObject();
  activeMuzzle.material.color.setHex(weapon.color);
  activeMuzzle.material.opacity = .45+povDetail*.55;
  activeMuzzle.scale.setScalar((.55 + Math.random() * .65)*(.72+povDetail*.28));
  crosshair.classList.add("firing");
  window.setTimeout(() => {
    activeMuzzle.material.opacity = 0;
    crosshair.classList.remove("firing");
  }, 55);
  playShotSound(weapon);

  activeMuzzle.getWorldPosition(_tracerStart);
  _shootTargets.length = 0;
  for (let i = 0; i < shootableSurfaces.length; i += 1) _shootTargets.push(shootableSurfaces[i]);
  for (let i = 0; i < enemyHitMeshes.length; i += 1) _shootTargets.push(enemyHitMeshes[i]);
  for (let i = 0; i < abilityHitMeshes.length; i += 1) _shootTargets.push(abilityHitMeshes[i]);
  const pellets = weapon.pellets || 1;
  for (let p = 0; p < pellets; p += 1) {
    const effectiveSpread = weapon.spread * (1 - adsAmount * 0.68);
    if (pellets > 1 || effectiveSpread > 0) {
      _aimOffset.set((Math.random() - .5) * effectiveSpread * 2, (Math.random() - .5) * effectiveSpread * 2);
      raycaster.setFromCamera(_aimOffset, camera);
    } else {
      raycaster.setFromCamera(screenCenter, camera);
    }
    const hit = raycaster.intersectObjects(_shootTargets, false)[0];
    const tracerEnd = hit
      ? hit.point.clone()
      : raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, raycaster.far);
    createTracer(_tracerStart, tracerEnd, weapon);
    if (coop?.isActive()) {
      coop.broadcast({
        type: "shot",
        sx: +_tracerStart.x.toFixed(2), sy: +_tracerStart.y.toFixed(2), sz: +_tracerStart.z.toFixed(2),
        ex: +tracerEnd.x.toFixed(2), ey: +tracerEnd.y.toFixed(2), ez: +tracerEnd.z.toFixed(2),
        weaponId: weapon.id,
      });
    }
    if (hit) {
      createImpact(hit.point, weapon, hit);
      if (hit.object.userData.enemy) {
        triggerHitMarker(hit.object.name === "head");
        damageEnemy(hit.object.userData.enemy, weapon.damage, hit.object.name, true);
      } else if (hit.object.userData.abilityEffect) {
        triggerHitMarker(false);
        damageAbilityEffect(hit.object.userData.abilityEffect, weapon.damage);
      }
    }
  }
  if (ammo === 0 && !noReloadMode) statusEl.textContent = "Magazine empty - press R";
}

function updateAmmoWarning(){
  ammoWarningEl.classList.toggle("hidden",noReloadMode||ammo>0||reloading||!gameplayActive()||missionComplete||gameOver);
}

function mechFoleyNoise(freq, q, duration, volume, delay = 0, filterType = "bandpass") {
  if (!audioContext || !sfxBus) return;
  const now = audioContext.currentTime + delay;
  const buffer = getCachedNoiseBuffer(duration, 1.8);
  const source = audioContext.createBufferSource();
  source.buffer = buffer;
  const filter = audioContext.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freq, now);
  filter.Q.setValueAtTime(q, now);
  const gain = audioContext.createGain();
  gain.gain.setValueAtTime(Math.max(.0002, volume), now);
  gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
  source.connect(filter).connect(gain).connect(sfxBus);
  source.start(now);
  source.stop(now + duration + .01);
}

function mechFoleyThud(startFreq, endFreq, duration, volume, delay = 0) {
  if (!audioContext || !sfxBus) return;
  const now = audioContext.currentTime + delay;
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(startFreq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), now + duration);
  gain.gain.setValueAtTime(Math.max(.0002, volume), now);
  gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
  osc.connect(gain).connect(sfxBus);
  osc.start(now);
  osc.stop(now + duration + .02);
}

function playReloadSound(stage, weapon = activeWeapon()) {
  initAudio();
  const id = weapon?.id || "pulse-rifle";
  // Heavy steel, crisp pistol, pressurized cryo hiss, pump shotgun, or rifle bolt foley.
  const pitch = id === "solaris-railgun" ? .68
    : id === "void-scatter" ? .76
      : id === "scrap-shotgun" ? .82
        : id === "striker-dmr" ? .88
          : id === "trench-rifle" ? .95
            : id === "hyperion-smg" ? 1.28
              : id === "scout-pistol" ? 1.38
                : id === "vector-repeater" ? 1.15
                  : id === "cryo-carbine" ? 1.05
                    : id === "volt-burst" ? 1.12
                      : 1.0;

  if (stage === 0) {
    // Magazine release latch click
    mechFoleyNoise(2400 * pitch, 3.2, .05, .24);
    mechFoleyThud(160 * pitch, 72 * pitch, .06, .16, .01);
  } else if (stage === 1) {
    // Slide out / eject / cryo vent hiss
    if (id === "cryo-carbine") {
      mechFoleyNoise(4600, 1.4, .22, .16, 0, "highpass");
    } else if (id === "scrap-shotgun") {
      mechFoleyNoise(1300, 2.2, .07, .24);
      mechFoleyThud(120, 62, .06, .18, .02);
      mechFoleyNoise(1450, 2.2, .07, .24, .18);
      mechFoleyThud(128, 66, .06, .18, .2);
    } else {
      mechFoleyNoise(1500 * pitch, 2.0, .1, .2);
      mechFoleyThud(110 * pitch, 55 * pitch, .07, .14, .03);
    }
  } else if (stage === 2) {
    // Fresh magazine seat / drum slam
    mechFoleyNoise(1900 * pitch, 2.6, .065, .26);
    mechFoleyThud(135 * pitch, 52 * pitch, .1, .28, .005);
    mechFoleyNoise(3200 * pitch, 4.0, .035, .18, .04);
  } else if (stage === 3) {
    // Bolt rack / slide pull / pump rack / rail lock
    if (id === "scrap-shotgun") {
      // Classic chuk-chuk pump action
      mechFoleyNoise(1200, 2.4, .085, .3);
      mechFoleyThud(105, 55, .07, .22);
      mechFoleyNoise(2200, 3.0, .075, .3, .11);
      mechFoleyThud(140, 68, .08, .26, .115);
    } else if (id === "solaris-railgun") {
      // Heavy mechanical breech slam + lock latch
      mechFoleyNoise(900, 2.2, .12, .32);
      mechFoleyThud(95, 36, .16, .34);
      mechFoleyNoise(2800, 3.6, .05, .22, .12);
    } else if (id === "striker-dmr") {
      // Crisp bolt-action pull & forward lock
      mechFoleyNoise(2600, 3.5, .06, .24);
      mechFoleyNoise(1700, 2.5, .09, .26, .08);
      mechFoleyNoise(3100, 4.0, .05, .24, .18);
      mechFoleyThud(150, 70, .07, .2, .18);
    } else {
      // Crisp metallic charging handle / slide snap
      mechFoleyNoise(2300 * pitch, 2.8, .075, .24);
      mechFoleyThud(125 * pitch, 62 * pitch, .065, .18, .01);
      mechFoleyNoise(3400 * pitch, 3.8, .055, .26, .095);
      mechFoleyThud(170 * pitch, 78 * pitch, .07, .22, .1);
    }
  } else {
    // Subtle settled latch tick (not a sci-fi beep)
    mechFoleyNoise(3800 * pitch, 4.5, .03, .12);
  }
}

function reload() {
  const maxMag = activeMagCapacity();
  if(noReloadMode){ammo=maxMag;if(activeWeaponSlot===0)primaryAmmo=ammo;else secondaryAmmo=ammo;ammoEl.textContent=String(ammo);statusEl.textContent="No Reload active - magazine locked at full";return;}
  if (reloading || ammo === maxMag || !gameplayActive()) return;
  reloading = true;
  firingHeld=false;
  reloadStartedAt=performance.now();
  reloadSoundStage=1;
  statusEl.textContent = "Reloading - ejecting power magazine";
  playReloadSound(0);
}

function toggleMusic() {
  initAudio();
  musicMuted = !musicMuted;
  if (musicBus) musicBus.gain.setTargetAtTime(musicMuted ? 0 : .16, audioContext.currentTime, .05);
  statusEl.textContent = musicMuted ? "Music muted" : "Music enabled";
}

const projectileGeometry = new THREE.SphereGeometry(.11, 7, 5);
const projectileMaterials = new Map();
const navDirection = new THREE.Vector3();
const enemySightRaycaster = new THREE.Raycaster();
const enemySightOrigin = new THREE.Vector3();
const enemySightDirection = new THREE.Vector3();
const tamedVisibilityRaycaster = new THREE.Raycaster();
const tamedVisibilityPoint = new THREE.Vector3();
const tamedVisibilityDirection = new THREE.Vector3();
const hostileVisibilityRaycaster = new THREE.Raycaster();
const hostileVisibilityPoint = new THREE.Vector3();
const hostileProjectedPoint = new THREE.Vector3();
const hostileVisibilityDirection = new THREE.Vector3();
const NAV_STEP = 1.4;
const NAV_MIN = -50.4;
const NAV_SIZE = 55;
const navWalkable = new Uint8Array(NAV_SIZE * NAV_SIZE);
const navDistance = new Int16Array(NAV_SIZE * NAV_SIZE);
let navRefresh = 0;
let navVersion = 0;
let navTargetIndex = -1;

function enemyCollides(x, z, radius = .42) {
  if (!insidePlayableArea(x,z,radius)) return true;
  return obstacles.some((box) =>
    !box.playerOnly &&
    x + radius > box.minX && x - radius < box.maxX &&
    z + radius > box.minZ && z - radius < box.maxZ
  );
}

function navIndex(x, z) {
  return z * NAV_SIZE + x;
}

function worldToNav(value) {
  return THREE.MathUtils.clamp(Math.round((value - NAV_MIN) / NAV_STEP), 0, NAV_SIZE - 1);
}

function navToWorld(cell) {
  return NAV_MIN + cell * NAV_STEP;
}

function buildNavigationGrid() {
  for (let z = 0; z < NAV_SIZE; z += 1) {
    for (let x = 0; x < NAV_SIZE; x += 1) {
      navWalkable[navIndex(x, z)] = enemyCollides(navToWorld(x), navToWorld(z), .52) ? 0 : 1;
    }
  }
}

function nearestWalkableCell(startX, startZ) {
  if (navWalkable[navIndex(startX, startZ)]) return { x: startX, z: startZ };
  for (let radius = 1; radius < 6; radius += 1) {
    for (let z = startZ - radius; z <= startZ + radius; z += 1) {
      for (let x = startX - radius; x <= startX + radius; x += 1) {
        if (x < 0 || z < 0 || x >= NAV_SIZE || z >= NAV_SIZE) continue;
        if (navWalkable[navIndex(x, z)]) return { x, z };
      }
    }
  }
  return null;
}

function rebuildFlowField() {
  navDistance.fill(-1);
  const requestedX = worldToNav(camera.position.x);
  const requestedZ = worldToNav(camera.position.z);
  const target = nearestWalkableCell(requestedX, requestedZ);
  if (!target) return;
  const queue = new Int32Array(NAV_SIZE * NAV_SIZE);
  let head = 0;
  let tail = 0;
  const targetIndex = navIndex(target.x, target.z);
  navTargetIndex = navIndex(requestedX, requestedZ);
  navVersion += 1;
  navDistance[targetIndex] = 0;
  queue[tail++] = targetIndex;
  const directions = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  while (head < tail) {
    const current = queue[head++];
    const cx = current % NAV_SIZE;
    const cz = Math.floor(current / NAV_SIZE);
    for (const [dx, dz] of directions) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= NAV_SIZE || nz >= NAV_SIZE) continue;
      const nextIndex = navIndex(nx, nz);
      if (!navWalkable[nextIndex] || navDistance[nextIndex] !== -1) continue;
      if (dx !== 0 && dz !== 0 &&
          (!navWalkable[navIndex(cx + dx, cz)] || !navWalkable[navIndex(cx, cz + dz)])) continue;
      navDistance[nextIndex] = navDistance[current] + 1;
      queue[tail++] = nextIndex;
    }
  }
}

function getFlowDirection(position, output) {
  const cx = worldToNav(position.x);
  const cz = worldToNav(position.z);
  let bestX = cx;
  let bestZ = cz;
  let bestDistance = navDistance[navIndex(cx, cz)];
  for (let dz = -1; dz <= 1; dz += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dz === 0) continue;
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= NAV_SIZE || nz >= NAV_SIZE) continue;
      const distance = navDistance[navIndex(nx, nz)];
      if (distance >= 0 && (bestDistance < 0 || distance < bestDistance)) {
        bestDistance = distance;
        bestX = nx;
        bestZ = nz;
      }
    }
  }
  output.set(navToWorld(bestX) - position.x, 0, navToWorld(bestZ) - position.z);
  if (output.lengthSq() < .01 || bestDistance < 0) {
    output.set(camera.position.x - position.x, 0, camera.position.z - position.z);
  }
  return output.normalize();
}

function buildWaypointPath(position) {
  const start = nearestWalkableCell(worldToNav(position.x), worldToNav(position.z));
  if (!start) return [];
  const path = [];
  let cx = start.x;
  let cz = start.z;
  let previousDx = 99;
  let previousDz = 99;
  for (let step = 0; step < NAV_SIZE * 2; step += 1) {
    const currentDistance = navDistance[navIndex(cx, cz)];
    if (currentDistance <= 0) break;
    let bestX = cx;
    let bestZ = cz;
    let bestDistance = currentDistance;
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dz === 0) continue;
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= NAV_SIZE || nz >= NAV_SIZE) continue;
        if (dx !== 0 && dz !== 0 &&
            (!navWalkable[navIndex(cx + dx, cz)] || !navWalkable[navIndex(cx, cz + dz)])) continue;
        const distance = navDistance[navIndex(nx, nz)];
        if (distance >= 0 && distance < bestDistance) {
          bestDistance = distance;
          bestX = nx;
          bestZ = nz;
        }
      }
    }
    if (bestX === cx && bestZ === cz) break;
    const directionX = bestX - cx;
    const directionZ = bestZ - cz;
    if (directionX !== previousDx || directionZ !== previousDz || path.length === 0) {
      path.push(new THREE.Vector3(navToWorld(bestX), 0, navToWorld(bestZ)));
      previousDx = directionX;
      previousDz = directionZ;
    } else {
      path[path.length - 1].set(navToWorld(bestX), 0, navToWorld(bestZ));
    }
    cx = bestX;
    cz = bestZ;
  }
  return path;
}

function getWaypointDirection(enemy, output) {
  if (enemy.pathVersion !== navVersion || !enemy.path) {
    enemy.path = buildWaypointPath(enemy.group.position);
    enemy.pathIndex = 0;
    enemy.pathVersion = navVersion;
  }
  while (enemy.pathIndex < enemy.path.length) {
    const waypoint = enemy.path[enemy.pathIndex];
    const dx = waypoint.x - enemy.group.position.x;
    const dz = waypoint.z - enemy.group.position.z;
    if (dx * dx + dz * dz > .3) return output.set(dx, 0, dz).normalize();
    enemy.pathIndex += 1;
  }
  return output.set(camera.position.x - enemy.group.position.x, 0, camera.position.z - enemy.group.position.z).normalize();
}

buildNavigationGrid();
rebuildFlowField();

function pickSpawnPoint() {
  const candidates=spawnPoints.map((point,index)=>({point,index}));
  const valid = candidates.filter(({point:[x,z]}) => {
    const dx = x - camera.position.x;
    const dz = z - camera.position.z;
    return dx * dx + dz * dz > 90 && !enemyCollides(x, z, .5);
  });
  const source=valid.length?valid:candidates;
  const selected=source[Math.floor(Math.random()*source.length)];
  const [x,z]=selected.point;
  return {x:x+(Math.random()-.5)*1.1,z:z+(Math.random()-.5)*1.1,gateIndex:selected.index};
}


function addHostileTracking(enemy){
  const sourceMeshes=[
    enemy.parts.body,enemy.parts.head,
    ...enemy.parts.legs,...enemy.parts.arms,...enemy.parts.rotors,...enemy.parts.weapons,
  ].filter((part)=>part?.isMesh).slice(0,14);
  const silhouetteMaterial=new THREE.MeshBasicMaterial({
    color:0xff203d,transparent:true,opacity:.58,depthTest:false,depthWrite:false,
    side:THREE.BackSide,blending:THREE.AdditiveBlending,
  });
  enemy.hostileTrackingShells=sourceMeshes.map((part)=>{
    const shell=new THREE.Mesh(part.geometry,silhouetteMaterial);shell.scale.setScalar(1.065);shell.visible=false;shell.renderOrder=52;
    shell.userData.hostileTrackingShell=true;shell.raycast=()=>{};part.add(shell);return shell;
  });
  enemy.hostileTrackingMaterial=silhouetteMaterial;
  const arrowMaterial=new THREE.SpriteMaterial({map:hostileArrowTexture,color:0xffffff,transparent:true,opacity:.92,depthTest:false,depthWrite:false});
  const arrow=new THREE.Sprite(arrowMaterial);arrow.scale.set(.72,.72,1);arrow.visible=false;arrow.renderOrder=54;scene.add(arrow);enemy.hostileArrow=arrow;
}

function hideHostileTracking(enemy){
  enemy.hostileTrackingShells?.forEach((shell)=>{shell.visible=false;});
  if(enemy.hostileArrow)enemy.hostileArrow.visible=false;
}

function removeHostileTracking(enemy){
  enemy.hostileTrackingShells?.forEach((shell)=>shell.parent?.remove(shell));
  enemy.hostileTrackingMaterial?.dispose();enemy.hostileTrackingShells=[];enemy.hostileTrackingMaterial=null;
  if(enemy.hostileArrow){scene.remove(enemy.hostileArrow);enemy.hostileArrow.material.dispose();enemy.hostileArrow=null;}
}

function spawnEnemy(typeId, elite = false) {
  const type = ENEMY_TYPES[typeId];
  const model = buildEnemyModel(typeId, type, elite);
  const { group, bodyMaterial, parts, flying } = model;
  const spawn = pickSpawnPoint();
  const size = type.scale * (elite ? 1.2 : 1);
  group.scale.setScalar(size);
  group.position.set(spawn.x, flying ? 1.15 : 0, spawn.z);
  // Scrap Crawler Burrow pitches around its own local X axis. YXZ keeps that
  // pitch local after gameplay yaw; default XYZ made the side/rear dive first
  // whenever the crawler was facing away from the showroom's zero-yaw angle.
  if(typeId===1)group.rotation.order="YXZ";
  scene.add(group);
  if(spawnGates[spawn.gateIndex])spawnGates[spawn.gateIndex].flash=1;

  const healthScale = 1 + Math.floor((currentWave - 1) / 5) * .1;
  const damageScale = 1 + Math.floor((currentWave - 1) / 10) * .08;
  const maxHealth = Math.round(type.health * healthScale * (elite ? 1.5 : 1));
  const enemy = {
    typeId, type, group, bodyMaterial, parts, flying, elite, maxHealth, health: maxHealth,
    damage: Math.round(type.damage * damageScale * (elite ? 1.2 : 1)),
    speed: type.speed * (elite ? 1.08 : 1),
    nextAttack: clock.elapsedTime + 1 + Math.random(),
    abilityAt: clock.elapsedTime + 3 + Math.random() * 3,
    seed: Math.random() * Math.PI * 2,
    alive: true, dying: false, deathTime: 0, attackAnimation: 0, walkPhase: Math.random() * Math.PI * 2,
    steering: new THREE.Vector3(), path: null, pathIndex: 0, pathVersion: -1,
    nextIdleSound: clock.elapsedTime + (typeId === 1 ? .8 + Math.random() : 1.5 + Math.random() * 2.5),
    nextStepSound: clock.elapsedTime + (typeId === 1 ? .08 : Math.random() * .3),
    animationBaseY: 0, baseScale: group.scale.clone(), deathBaseY: group.position.y,
    deathBaseRotationY: group.rotation.y, deathDuration: (typeId===1||typeId===2||typeId===3)?(getEnemyDefinition(typeId).animations.deathDuration||2.4):1.2,
  };
  applyEnemyGraphicsDetail(enemy);
  const nonRepairSurfaces=new Set([...parts.rings,...parts.glows,...parts.crawlerSmoke,...parts.crawlerSparks]);
  enemy.repairSurfaceMeshes=[];
  group.traverse((child)=>{if(child.isMesh&&!child.userData.crawlerDamageFx&&!child.userData.enemyVisualFx&&!nonRepairSurfaces.has(child))enemy.repairSurfaceMeshes.push(child);});
  if(typeId===1)enemy.skillPoseSnapshots=captureEnemySkillPose(group);
  group.traverse((child) => {
    if (!child.isMesh||child.userData.crawlerDamageFx||child.userData.enemyVisualFx) return;
    child.userData.enemy = enemy;
    enemyHitMeshes.push(child);
  });
  addHostileTracking(enemy);
  if (!enemy.netId) enemy.netId = nextEnemyNetId++;
  enemies.push(enemy);
  playEnemySound(enemy, "spawn");
  updateEnemyCount();
  queueEnemyIntroIfNew(enemy);
  return enemy;
}

function livingHostiles() {
  return enemies.filter((enemy) => enemy.alive && !enemy.tamed);
}

function createEnemyPortrait(enemy) {
  const canvas = document.createElement("canvas");
  canvas.width = 80;
  canvas.height = 80;
  const context = canvas.getContext("2d");
  const color = `#${enemy.type.color.toString(16).padStart(6,"0")}`;
  const gradient = context.createRadialGradient(40,34,4,40,40,52);
  gradient.addColorStop(0,color);
  gradient.addColorStop(1,"#06101d");
  context.fillStyle=gradient; context.fillRect(0,0,80,80);
  context.fillStyle="rgba(2,8,15,.82)"; context.strokeStyle="#76bdff"; context.lineWidth=4; context.lineCap="round"; context.lineJoin="round";
  const line=(x1,y1,x2,y2)=>{context.beginPath();context.moveTo(x1,y1);context.lineTo(x2,y2);context.stroke();};
  const circle=(x,y,r,fill=true)=>{context.beginPath();context.arc(x,y,r,0,Math.PI*2);fill?context.fill():context.stroke();};
  const box=(x,y,w,h)=>context.fillRect(x,y,w,h);
  switch(enemy.typeId){
    case 1: box(22,34,36,17); box(50,30,16,15); for(const y of [34,42,50]){line(23,y,10,y+7);line(57,y,70,y+7);} break;
    case 2: circle(40,39,15); line(12,31,68,31); circle(14,31,6,false);circle(66,31,6,false);box(34,50,12,8); break;
    case 3: context.beginPath();context.ellipse(38,44,23,13,0,0,Math.PI*2);context.fill();circle(59,37,11);line(18,45,7,57);line(7,57,12,63); break;
    case 4: box(25,29,30,30);box(29,18,22,14);line(40,18,40,9);circle(40,8,3,false);break;
    case 5: box(22,28,36,33);box(17,24,13,18);box(50,24,13,18);box(27,17,26,14);break;
    case 6: circle(40,39,14);circle(40,39,25,false);box(17,35,10,8);box(53,35,10,8);break;
    case 7: circle(40,39,13);for(let i=0;i<4;i++){line(31,31+i*6,10,20+i*13);line(49,31+i*6,70,20+i*13);}break;
    case 8: box(29,24,25,37);box(11,20,25,44);line(17,28,30,56);box(37,14,17,14);break;
    case 9: box(26,26,28,35);circle(29,22,8,false);circle(51,22,8,false);line(29,15,29,55);line(51,15,51,55);break;
    case 10: box(20,27,23,34);box(24,17,18,13);line(33,43,70,22);circle(51,32,5,false);break;
    case 11: context.beginPath();context.moveTo(40,12);context.lineTo(20,34);context.lineTo(27,63);context.lineTo(53,63);context.lineTo(60,34);context.closePath();context.fill();line(18,58,6,29);line(62,58,74,29);break;
    case 12: box(24,25,31,36);box(18,30,10,25);line(55,42,70,18);circle(70,18,6,false);line(65,13,75,23);break;
    case 13: box(24,26,28,35);circle(31,25,9,false);circle(49,25,9,false);line(50,43,72,34);line(72,34,76,27);break;
    case 14: context.beginPath();context.moveTo(40,14);context.lineTo(58,40);context.lineTo(40,65);context.lineTo(22,40);context.closePath();context.fill();circle(40,40,29,false);break;
    case 15: box(17,24,40,39);box(10,20,16,22);box(48,20,16,22);circle(56,49,10,false);for(const y of [44,49,54])line(56,y,76,y);break;
    case 16: context.beginPath();context.moveTo(40,10);context.lineTo(18,43);context.lineTo(62,43);context.closePath();context.fill();box(27,40,26,23);line(60,58,68,17);circle(68,15,7,false);break;
    case 17: box(20,24,40,28);for(const x of [26,54]){line(x,50,x-8,66);line(x,50,x+8,66);}box(8,20,15,20);box(57,20,15,20);break;
    case 18: context.beginPath();context.moveTo(40,13);context.lineTo(25,28);context.lineTo(29,60);context.lineTo(51,60);context.lineTo(55,28);context.closePath();context.fill();line(25,47,8,18);line(55,47,72,18);break;
    case 19: box(19,22,42,41);box(7,18,21,22);box(52,18,21,22);circle(40,38,11,false);line(18,17,18,8);line(62,17,62,8);break;
    case 20: circle(40,40,16);circle(40,40,29,false);context.setLineDash([5,5]);circle(40,40,36,false);context.setLineDash([]);for(let i=0;i<6;i++){const a=i*Math.PI/3;circle(40+Math.cos(a)*29,40+Math.sin(a)*29,3);}break;
  }
  context.fillStyle="#55aaff"; context.fillRect(31,36,18,4);
  context.fillStyle="rgba(255,255,255,.75)"; context.font="bold 12px monospace";
  context.fillText(`E${enemy.typeId}`,6,15);
  context.fillStyle="rgba(255,255,255,.13)";
  for(let i=0;i<6;i+=1) context.fillRect(8+i*13,67-(i%2)*4,8,2);
  return canvas.toDataURL("image/png");
}

function removeEnemyFromHitMeshes(enemy) {
  for (let i=enemyHitMeshes.length-1;i>=0;i-=1) {
    if (enemyHitMeshes[i].userData.enemy === enemy) enemyHitMeshes.splice(i,1);
  }
}

function addEnemyToHitMeshes(enemy){
  if(!enemy?.alive||enemy.tamed||enemy.capturable)return;
  enemy.group.traverse((child)=>{
    if(!child.isMesh||child.userData.crawlerDamageFx||child.userData.enemy!==enemy||enemyHitMeshes.includes(child))return;
    enemyHitMeshes.push(child);
  });
}

function isScrapCrawlerUnderground(enemy){
  return Boolean(enemy?.typeId===1&&enemy.burrowState?.phase==="travel");
}

function addTamedAura(enemy) {
  const bodyMeshes=[];
  enemy.group.traverse((child)=>{
    if(!child.isMesh)return;
    bodyMeshes.push(child);
    const materials=Array.isArray(child.material)?child.material:[child.material];
    materials.forEach((entry)=>{
      if(entry?.emissive){entry.emissive.setHex(0x0b63c9);entry.emissiveIntensity=Math.max(.2,entry.emissiveIntensity||0);}
    });
  });
  const aura = new THREE.Group();
  const blue = new THREE.MeshBasicMaterial({color:0x3d9bff,transparent:true,opacity:.78,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending});
  const ring = new THREE.Mesh(unitTorusGeometry,blue);
  ring.scale.set(1.05,1.05,1.05);
  ring.rotation.x=Math.PI/2;
  ring.position.y=.12;
  aura.add(ring);
  for(let i=0;i<6;i+=1){
    const particle=new THREE.Mesh(unitSphereGeometry,blue);
    particle.scale.setScalar(.075);
    particle.userData.auraAngle=i*Math.PI/3;
    particle.renderOrder=50;particle.frustumCulled=true;
    aura.add(particle);
  }
  ring.renderOrder=50;ring.frustumCulled=true;
  enemy.group.add(aura);
  enemy.tameAura=aura;
  enemy.tameAuraMaterial=blue;
  const silhouetteMaterial=new THREE.MeshBasicMaterial({color:0x2587ff,transparent:true,opacity:.48,depthTest:false,depthWrite:false,side:THREE.BackSide,blending:THREE.AdditiveBlending});
  const importantParts=new Set([enemy.parts.body,enemy.parts.head,...enemy.parts.legs,...enemy.parts.arms,...enemy.parts.rotors,...enemy.parts.weapons,...enemy.parts.rings,...enemy.parts.glows].filter((part)=>part?.isMesh));
  const highlightParts=[...importantParts].slice(0,28);
  enemy.tameHighlightMeshes=highlightParts.map((bodyPart)=>{
    const shell=new THREE.Mesh(bodyPart.geometry,silhouetteMaterial);
    shell.scale.setScalar(1.075);shell.renderOrder=49;shell.frustumCulled=true;
    shell.userData.tamedHighlightShell=true;
    bodyPart.add(shell);
    return shell;
  });
  enemy.tameHighlightMaterial=silhouetteMaterial;
}

function createCarryActionLabel(title,subtitle,color){
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=128;
  const context=canvas.getContext("2d");
  const cssColor=`#${color.toString(16).padStart(6,"0")}`;
  context.fillStyle="rgba(3,12,18,.94)";context.fillRect(7,7,498,114);
  context.strokeStyle=cssColor;context.lineWidth=5;context.strokeRect(9.5,9.5,493,109);
  context.fillStyle=cssColor;context.font="800 27px monospace";context.textAlign="center";context.fillText(title,256,57);
  context.fillStyle="rgba(235,248,248,.78)";context.font="700 16px monospace";context.fillText(subtitle,256,88);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false,depthWrite:false}));
  sprite.scale.set(3.1,.78,1);sprite.renderOrder=55;
  return sprite;
}

function createCaptureArrow(enemy){
  const canvas=document.createElement("canvas");canvas.width=256;canvas.height=256;
  const context=canvas.getContext("2d");
  context.shadowColor="#ffd35c";context.shadowBlur=18;context.fillStyle="#ffd35c";
  context.fillRect(108,28,40,96);
  context.beginPath();context.moveTo(50,112);context.lineTo(206,112);context.lineTo(128,218);context.closePath();context.fill();
  context.shadowBlur=0;context.fillStyle="#071019";context.font="900 18px monospace";context.textAlign="center";context.fillText("RECOVER",128,92);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const arrow=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false,depthWrite:false}));
  arrow.scale.set(.72,.72,1);arrow.visible=false;arrow.renderOrder=56;scene.add(arrow);enemy.captureArrow=arrow;
}

function createCaptureLabel(enemy){
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=112;
  const context=canvas.getContext("2d");
  context.fillStyle="rgba(5,13,18,.9)";context.fillRect(8,8,496,96);
  context.strokeStyle="#ffd35c";context.lineWidth=5;context.strokeRect(10.5,10.5,491,91);
  context.fillStyle="#ffd35c";context.font="800 30px monospace";context.textAlign="center";context.fillText(isMobileDevice?"TAP USE TO PICK UP":"PRESS E TO PICK UP",256,59);
  context.fillStyle="rgba(255,255,255,.68)";context.font="700 15px monospace";context.fillText("TAKE TO AUXILIARY PLATFORM",256,84);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:true,depthWrite:false}));
  sprite.scale.set(1.75,.385,1);sprite.visible=false;sprite.renderOrder=45;scene.add(sprite);
  enemy.captureLabel=sprite;
  createCaptureArrow(enemy);
}

function removeCaptureLabel(enemy){
  if(!enemy)return;
  if(enemy.captureLabel){
    scene.remove(enemy.captureLabel);
    enemy.captureLabel.material.map?.dispose();enemy.captureLabel.material.dispose();enemy.captureLabel=null;
  }
  if(enemy.captureArrow){
    scene.remove(enemy.captureArrow);
    enemy.captureArrow.material.map?.dispose();enemy.captureArrow.material.dispose();enemy.captureArrow=null;
  }
}

function ensureCarryTutorialLines(){
  if(carryTutorialLines.length)return;
  for(const color of [0x35ff82,0xff4057]){
    const geometry=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]);
    const material=new THREE.LineDashedMaterial({color,transparent:true,opacity:.84,dashSize:.55,gapSize:.28,depthWrite:false});
    const line=new THREE.Line(geometry,material);line.visible=false;line.renderOrder=18;scene.add(line);carryTutorialLines.push(line);
  }
}

function buildCarryTutorialPath(target){
  const points=[new THREE.Vector3(camera.position.x,.07,camera.position.z)];
  if(camera.position.z>-29&&target.z<-29){
    const bridgeX=Math.abs(target.x+8.25)<Math.abs(target.x-8.25)?-8.25:8.25;
    points.push(new THREE.Vector3(bridgeX,.07,-21.7),new THREE.Vector3(bridgeX,.07,-30.35));
  }
  points.push(new THREE.Vector3(target.x,.07,target.z));
  return points;
}

function stopCarryTutorial(){
  carryTutorialActive=false;
  carryTutorialLines.forEach((line)=>{line.visible=false;});
}

function updateCarryTutorial(elapsed){
  if(!carryTutorialActive||!carriedEnemy){stopCarryTutorial();return;}
  if(elapsed<carryTutorialRefreshAt)return;
  carryTutorialRefreshAt=elapsed+.12;
  ensureCarryTutorialLines();
  const available=tamingMachines.filter((machine)=>!machine.broken&&!machine.processingEnemy&&!machine.tamedEnemy)
    .sort((a,b)=>playerDistanceTo(a.group.position)-playerDistanceTo(b.group.position))[0];
  const targets=[available?.group.position,trashStation.demolition?null:trashStation.group.position];
  carryTutorialLines.forEach((line,index)=>{
    const target=targets[index];line.visible=Boolean(target);
    if(!target)return;
    line.geometry.dispose();line.geometry=new THREE.BufferGeometry().setFromPoints(buildCarryTutorialPath(target));line.computeLineDistances();
    line.material.opacity=.62+Math.sin(elapsed*7+index*Math.PI)*.25;
  });
}

function renderSquadUI() {
  if (!squadListEl) return;
  const rows = [
    { name: localPlayerDisplayName(), points: runPoints, isMe: true },
  ];
  for (const avatar of remotePlayers.values()) {
    rows.push({ name: avatar.name || "TEAMMATE", points: Number(avatar.points) || 0, isMe: false });
  }
  rows.sort((a, b) => b.points - a.points);
  squadListEl.replaceChildren();
  if (squadCountEl) squadCountEl.textContent = String(rows.length);
  rows.forEach((entry, idx) => {
    const li = document.createElement("li");
    li.className = `match-points-row${entry.isMe ? " is-me" : ""}`;
    const rank = document.createElement("span");
    rank.textContent = String(idx + 1);
    const name = document.createElement("strong");
    name.textContent = entry.isMe ? `${entry.name} (YOU)` : entry.name;
    const pts = document.createElement("b");
    pts.textContent = entry.points.toLocaleString();
    li.append(rank, name, pts);
    squadListEl.append(li);
  });
}

function updateSquadUI(elapsed) {
  if (elapsed < squadUiAt) return;
  squadUiAt = elapsed + .25;
  renderSquadUI();
}

function setSquadMode() {
  // Captured robots automatically stay in Attack mode (keys 2 & 3 removed).
  squadMode = "attack";
}

function makeEnemyCapturable(enemy) {
  removeHostileTracking(enemy);
  enemy.alive=false; enemy.dying=false; enemy.capturable=true; enemy.captureTimeRemaining=CAPTURABLE_LIFETIME;
  enemy.group.visible=true; enemy.group.position.y=Math.max(0,enemy.group.position.y);
  enemy.group.rotation.x=0; enemy.group.rotation.z=(enemy.typeId===1||enemy.typeId===2)?0:.92;
  enemy.steering.set(0,0,0);
  removeEnemyFromHitMeshes(enemy);
  if(enemy.typeId===1){enemy.burrowState=null;removeScrapBurrowMarker(enemy);}
  if(enemy.typeId===1){playEnemySound(enemy,"stunned");enemy.nextCrawlerStunnedSound=clock.elapsedTime+1.05;}
  const markerMaterial=new THREE.MeshBasicMaterial({color:0xffd35c,transparent:true,opacity:.88,depthWrite:false});
  const marker=new THREE.Mesh(unitTorusGeometry,markerMaterial);
  marker.rotation.x=Math.PI/2; marker.position.y=Math.max(1.2,enemy.type.scale*1.5); marker.scale.setScalar(.72);
  enemy.group.add(marker); enemy.captureMarker=marker;
  createCaptureLabel(enemy);
  worldTone(enemy.group,520,.18,.08,"triangle");worldTone(enemy.group,780,.2,.06,"sine",sfxBus,.12);
  statusEl.textContent=`${enemy.type.name} recoverable - ${isMobileDevice?"tap USE":"press E"} to pick it up`;
  updateEnemyCount();
}

function clearCarryDisplay(){
  if(carriedEnemy?.carriedDisplay){
    carryRig.remove(carriedEnemy.carriedDisplay);disposeDisplayMaterials(carriedEnemy.carriedDisplay);carriedEnemy.carriedDisplay=null;
  }
  carryRig.visible=false;
}

function disposeDisplayMaterials(display){
  if(!display||display.userData.actualCarriedEnemy||display.userData.sharedMachineDisplay)return;
  const disposed=new Set();
  display.traverse((child)=>{
    const materials=child.isMesh?(Array.isArray(child.material)?child.material:[child.material]):[];
    materials.forEach((entry)=>{if(entry&&!disposed.has(entry)){entry.dispose();disposed.add(entry);}});
  });
}

function createStoredMachineDisplay(source){
  const savedUserData=[];
  source.traverse((part)=>{savedUserData.push([part,part.userData]);part.userData={};});
  let display;
  try{display=source.clone(true);}
  catch(error){console.warn("Could not prepare the chamber display; taming will still complete.",error);return null;}
  finally{savedUserData.forEach(([part,userData])=>{part.userData=userData;});}
  display.userData.actualCarriedEnemy=null;display.userData.sharedMachineDisplay=true;
  display.traverse((child)=>{
    if(!child.isMesh)return;
    child.userData={};child.castShadow=false;child.frustumCulled=true;
  });
  display.position.set(0,.35,0);display.rotation.set(0,0,0);display.scale.setScalar(.42);display.visible=true;
  const poseSourceNodes=[],poseDisplayNodes=[];
  source.traverse((node)=>{if(node!==source)poseSourceNodes.push(node);});
  display.traverse((node)=>{if(node!==display)poseDisplayNodes.push(node);});
  display.userData.poseSourceNodes=poseSourceNodes;display.userData.poseDisplayNodes=poseDisplayNodes;
  return display;
}

function syncStoredMachineStunnedPose(machine,ally){
  const display=machine.display;if(!display)return;
  const sourceNodes=display.userData.poseSourceNodes,displayNodes=display.userData.poseDisplayNodes;
  if(sourceNodes&&displayNodes){
    const count=Math.min(sourceNodes.length,displayNodes.length);
    for(let index=0;index<count;index+=1){
      const source=sourceNodes[index],target=displayNodes[index];
      target.position.copy(source.position);target.quaternion.copy(source.quaternion);target.scale.copy(source.scale);target.visible=source.visible;
    }
  }
  display.position.set(0,.35,0);
  display.rotation.set(ally.group.rotation.x,0,ally.group.rotation.z);
  display.scale.setScalar(.42);
  display.visible=true;
}

function resetMachineTransport(clearLinked=false){
  stopCarryTutorial();
  clearDemolitionSequence();
  if(clearLinked)carryTutorialSeen=false;
  clearCarryDisplay();
  if(carriedEnemy){carriedEnemy.carried=false;carriedEnemy=null;}
  for(const machine of tamingMachines){
    if(machine.display&&(clearLinked||machine.processingEnemy)){
      machine.group.remove(machine.display);disposeDisplayMaterials(machine.display);machine.display=null;
    }
    machine.storedDisplay=null;
    if(machine.processingEnemy){machine.processingEnemy.processing=false;machine.processingEnemy.processingMachine=null;}
    machine.processingEnemy=null;machine.readyAt=0;
    if(clearLinked)machine.tamedEnemy=null;
  }
}

function pickUpCapturableEnemy(enemy){
  if(!enemy?.capturable||carriedEnemy||enemies.some((candidate)=>candidate.carried)){
    statusEl.textContent="You can carry only one robot - place or demolish the current unit first";return false;
  }
  enemy.capturable=false;enemy.carried=true;enemy.steering.set(0,0,0);
  if(enemy.typeId===1)applyCrawlerMalfunctionEffects(enemy,clock.elapsedTime,0);
  if(enemy.captureMarker){enemy.group.remove(enemy.captureMarker);enemy.captureMarker.material.dispose();enemy.captureMarker=null;}
  removeCaptureLabel(enemy);
  enemy.originalWorldScale=enemy.group.scale.x;
  const display=enemy.group;display.visible=true;display.position.set(0,.05,-.08);display.rotation.set(0,0,0);display.scale.setScalar(.12);
  display.userData.actualCarriedEnemy=true;
  carryRig.add(display);carryRig.visible=true;enemy.carriedDisplay=display;carriedEnemy=enemy;
  if(!carryTutorialSeen){
    carryTutorialSeen=true;carryTutorialActive=true;carryTutorialRefreshAt=0;ensureCarryTutorialLines();
  }
  worldTone(enemy.group,420,.1,.07,"triangle");worldTone(enemy.group,620,.16,.06,"sine",sfxBus,.09);
  statusEl.textContent=carryTutorialActive
    ? `Tutorial: follow green to install ${enemy.type.name}, or red to demolish it`
    : `Carrying ${enemy.type.name} - highlighted chambers tame it; red chute demolishes it`;
  updateEnemyCount();return true;
}

function repairBrokenMachine(machine) {
  if (!machine || !machine.broken) return false;
  if (runCredits < machine.repairCost) {
    initAudio();
    tone(180, .09, .08, "square");
    statusEl.textContent = `Need $${machine.repairCost.toLocaleString()} cash to repair Taming Machine ${machine.index + 1} (have $${runCredits.toLocaleString()})`;
    return true;
  }
  runCredits -= machine.repairCost;
  if (runCreditsEl) runCreditsEl.textContent = `$${runCredits.toLocaleString()}`;
  machine.broken = false;
  machine.brokenOverlay.visible = false;
  machine.brokenLabel.visible = false;
  machine.removeButton.visible = true;
  initAudio();
  mechFoleyNoise(2400, 3.0, .08, .28);
  mechFoleyThud(140, 62, .12, .26, .02);
  tone(360, .1, .07, "triangle", sfxBus, .04);
  tone(540, .14, .08, "triangle", sfxBus, .12);
  tone(720, .2, .08, "sine", sfxBus, .2);
  statusEl.textContent = `Taming Machine ${machine.index + 1} repaired! Chamber unlocked (-$${machine.repairCost.toLocaleString()}).`;
  return true;
}

function depositCarriedEnemy(machine){
  if(!carriedEnemy||!machine||machine.broken||machine.processingEnemy||machine.tamedEnemy)return false;
  const enemy=carriedEnemy,display=enemy.carriedDisplay;
  carryRig.remove(display);machine.group.add(display);display.position.set(0,.35,0);display.rotation.set(0,0,0);display.scale.setScalar(.42);
  display.traverse((child)=>{if(child.isMesh)child.frustumCulled=true;});
  carryRig.visible=false;enemy.carriedDisplay=null;enemy.carried=false;enemy.processing=true;enemy.processingMachine=machine;
  machine.processingEnemy=enemy;machine.display=display;machine.readyAt=clock.elapsedTime+5;machine.repairSoundAt=clock.elapsedTime;carriedEnemy=null;
  stopCarryTutorial();
  const prepareStoredDisplay=()=>{
    if(machine.processingEnemy===enemy&&!machine.storedDisplay)machine.storedDisplay=createStoredMachineDisplay(enemy.group);
  };
  if("requestIdleCallback" in window)window.requestIdleCallback(prepareStoredDisplay,{timeout:2500});
  else window.setTimeout(prepareStoredDisplay,30);
  worldTone(machine.group,300,.14,.08,"square");worldTone(machine.group,520,.2,.07,"triangle",sfxBus,.1);
  statusEl.textContent=`Machine ${machine.index+1} processing ${enemy.type.name} - 5 seconds`;
  return true;
}

function createDemolitionEffects(){
  const effects=new THREE.Group();trashStation.group.add(effects);
  const sparkGeometry=new THREE.OctahedronGeometry(.055,0);
  const sparkMaterials=[
    new THREE.MeshBasicMaterial({color:0xffb347,transparent:true,opacity:1}),
    new THREE.MeshBasicMaterial({color:0xff4057,transparent:true,opacity:1}),
  ];
  const sparks=[];
  for(let index=0;index<18;index+=1){
    const spark=new THREE.Mesh(sparkGeometry,sparkMaterials[index%2]);
    spark.position.set((Math.random()-.5)*.65,1.55+Math.random()*.55,1.7);
    spark.userData.velocity=new THREE.Vector3((Math.random()-.5)*2.4,1+Math.random()*2.1,.4+Math.random()*1.4);
    spark.visible=false;effects.add(spark);sparks.push(spark);
  }
  const smoke=[];
  for(let index=0;index<4;index+=1){
    const smokeMaterial=new THREE.MeshBasicMaterial({color:0x788086,transparent:true,opacity:0,depthWrite:false});
    const puff=new THREE.Mesh(new THREE.SphereGeometry(.2,7,5),smokeMaterial);
    puff.position.set((index-1.5)*.16,2,1.52);puff.visible=false;effects.add(puff);smoke.push(puff);
  }
  return {group:effects,sparks,smoke,sparkGeometry,sparkMaterials};
}

function playDemolitionStage(stage){
  const source=trashStation?.group;
  if(stage===0){worldTone(source,78,.35,.09,"sawtooth");worldTone(source,42,.45,.06,"square",sfxBus,.08);}
  else if(stage===1){worldTone(source,155,.1,.095,"square");worldTone(source,62,.22,.075,"sawtooth",sfxBus,.035);}
  else if(stage===2){worldTone(source,49,.4,.12,"sawtooth");worldTone(source,98,.24,.08,"square",sfxBus,.04);worldTone(source,235,.06,.05,"triangle",sfxBus,.14);}
  else if(stage===3){worldTone(source,72,.28,.09,"square");worldTone(source,360,.045,.055,"triangle",sfxBus,.18);}
  else {worldTone(source,210,.07,.05,"square");worldTone(source,520,.09,.035,"sine",sfxBus,.06);}
}

function clearDemolitionSequence(){
  const sequence=trashStation?.demolition;
  if(!sequence)return;
  sequence.model.visible=false;trashStation.group.remove(sequence.model);
  trashStation.group.remove(sequence.effects.group);
  sequence.effects.sparkGeometry.dispose();sequence.effects.sparkMaterials.forEach((entry)=>entry.dispose());
  sequence.effects.smoke.forEach((puff)=>{puff.geometry.dispose();puff.material.dispose();});
  disposeEnemyResources(sequence.enemy);trashStation.demolition=null;
}

function demolishCarriedEnemy(){
  if(!carriedEnemy)return false;
  if(trashStation.demolition){statusEl.textContent="Demolition station busy - wait for crusher cycle";return false;}
  const enemy=carriedEnemy;const display=enemy.carriedDisplay;
  carryRig.remove(display);carryRig.visible=false;enemy.carriedDisplay=null;carriedEnemy=null;enemy.carried=false;
  stopCarryTutorial();
  display.position.set(0,1.5,2.55);display.rotation.set(0,Math.PI,0);display.scale.setScalar(.4);display.visible=true;
  trashStation.group.add(display);
  const index=enemies.indexOf(enemy);if(index>=0)enemies.splice(index,1);
  const startAt=clock.elapsedTime;
  trashStation.demolition={enemy,model:display,effects:createDemolitionEffects(),startAt,stage:0,duration:2.25};
  trashStation.activeUntil=startAt+2.35;
  playDemolitionStage(0);
  const scrapReward = Math.round((25 + enemy.typeId * 6) * (enemy.elite ? 1.5 : 1));
  awardCredits(scrapReward, "SCRAP");
  statusEl.textContent=`Demolition started - dismantling ${enemy.type.name} (+$${scrapReward.toLocaleString()})`;updateEnemyCount();return true;
}

function captureEnemy(enemy,machine=enemy?.processingMachine) {
  if(!enemy||!machine||tamedEnemies.length>=5) return false;
  enemy.capturable=false;enemy.processing=false;enemy.processingMachine=null; enemy.tamed=true; enemy.alive=true; enemy.dying=false;
  enemy.health=enemy.maxHealth;
  if(enemy.captureMarker){enemy.group.remove(enemy.captureMarker);enemy.captureMarker.material.dispose();enemy.captureMarker=null;}
  removeCaptureLabel(enemy);
  let storedDisplay=machine.storedDisplay;
  if(machine.display){
    machine.group.remove(machine.display);if(machine.display!==enemy.group)disposeDisplayMaterials(machine.display);machine.display=null;
  }
  machine.storedDisplay=null;
  if(enemy.group.parent!==scene)scene.add(enemy.group);
  enemy.group.userData.actualCarriedEnemy=null;
  enemy.group.scale.setScalar(enemy.originalWorldScale||enemy.type.scale);
  enemy.group.rotation.set(0,enemy.group.rotation.y,0);enemy.group.position.set(machine.group.position.x,enemy.flying?1.15:0,machine.group.position.z+2.4);enemy.group.visible=true;
  if(storedDisplay){machine.group.add(storedDisplay);machine.display=storedDisplay;}
  machine.processingEnemy=null;machine.readyAt=0;machine.tamedEnemy=enemy;enemy.machineSlot=machine.index;
  addTamedAura(enemy);
  enemy.tamedNextAttack=clock.elapsedTime+.4;enemy.tamedStunnedUntil=0;enemy.tamedRepairStartedAt=null;enemy.abilityAt=clock.elapsedTime+2+Math.random()*2;enemy.followSlot=tamedEnemies.length;
  tamedEnemies.push(enemy); renderSquadUI(); updateEnemyCount();
  playTamedRepairSound(machine.group);
  speakSquadAlert(`${enemy.type.name} linked to the squad.`);
  statusEl.textContent=`${enemy.type.name} captured - squad ${tamedEnemies.length}/5`;
  return true;
}

function captureNearestEnemy() {
  if(!gameplayActive()) return;
  if(!carriedEnemy)carriedEnemy=enemies.find((candidate)=>candidate.carried)||null;
  if(carriedEnemy){
    let nearestMachine=null,nearestDistance=3.2;
    for(const machine of tamingMachines){
      if(machine.broken||machine.processingEnemy||machine.tamedEnemy)continue;
      const distance=playerDistanceTo(machine.group.position);
      if(distance<nearestDistance){nearestMachine=machine;nearestDistance=distance;}
    }
    if(nearestMachine){depositCarriedEnemy(nearestMachine);return;}
    let nearestBroken=null,nearestBrokenDistance=3.2;
    for(const machine of tamingMachines){
      if(!machine.broken)continue;
      const distance=playerDistanceTo(machine.group.position);
      if(distance<nearestBrokenDistance){nearestBroken=machine;nearestBrokenDistance=distance;}
    }
    if(nearestBroken){repairBrokenMachine(nearestBroken);return;}
    if(playerDistanceTo(trashStation.group.position)<3.3){demolishCarriedEnemy();return;}
    statusEl.textContent="Carry unit to a highlighted empty glass chamber or the red demolition chute";return;
  }
  let nearestBroken=null,nearestBrokenDistance=3.3;
  for(const machine of tamingMachines){
    if(!machine.broken)continue;
    const distance=playerDistanceTo(machine.group.position);
    if(distance<nearestBrokenDistance){nearestBroken=machine;nearestBrokenDistance=distance;}
  }
  if(nearestBroken){repairBrokenMachine(nearestBroken);return;}
  let nearest=null,nearestDistance=2.8;
  for(const enemy of enemies){
    if(!enemy.capturable) continue;
    const distance=playerDistanceTo(enemy.group.position);
    if(distance<nearestDistance){nearest=enemy;nearestDistance=distance;}
  }
  if(nearest){ pickUpCapturableEnemy(nearest); return; }
  if(slotMachine && playerDistanceTo(slotMachine.group.position) < 4.2){ startSlotMachineRoll(); return; }
  statusEl.textContent="No recoverable enemy nearby";
}

function updateCapturePrompt() {
  let nearest=null,nearestDistance=2.8;
  for(const enemy of enemies){
    if(!enemy.capturable)continue;
    const distance=playerDistanceTo(enemy.group.position);
    if(distance<nearestDistance){nearest=enemy;nearestDistance=distance;}
  }
  if(nearest){
    statusEl.textContent=carriedEnemy?"Carry unit to a highlighted destination":`${isMobileDevice?"Tap USE":"Press E"} to pick up ${nearest.type.name}`;
  } else {
    const brokenNear=tamingMachines.find((m)=>m.broken&&playerDistanceTo(m.group.position)<3.3);
    if(brokenNear){
      statusEl.textContent=`Taming Machine ${brokenNear.index+1} broken — ${isMobileDevice?"Tap USE":"Press E"} to repair ($${brokenNear.repairCost.toLocaleString()})`;
    } else if(!carriedEnemy && slotMachine && playerDistanceTo(slotMachine.group.position)<4.4){
      statusEl.textContent=slotMachine.rolling
        ? "Slot Machine spinning..."
        : slotMachine.pendingWeapon
          ? `Press F to take ${slotMachine.pendingWeapon.name} (${slotMachine.pendingWeapon.rarityLabel})  ·  Press E to re-roll ($${SLOT_ROLL_COST.toLocaleString()})`
          : `${isMobileDevice?"Tap USE":"Press E"} to roll Weapon Slot Machine ($${SLOT_ROLL_COST.toLocaleString()})`;
    }
  }
}

const mobileMarkerWorldPosition=new THREE.Vector3();
const mobileMarkerProjectedPosition=new THREE.Vector3();
let mobileWorldUiAt=0;

function placeMobileWorldMarker(element,worldPosition,maxDistance){
  const distance=playerDistanceTo(worldPosition);
  mobileMarkerProjectedPosition.copy(worldPosition).project(camera);
  const inFront=mobileMarkerProjectedPosition.z>=-1&&mobileMarkerProjectedPosition.z<=1;
  const insideView=Math.abs(mobileMarkerProjectedPosition.x)<=.94&&mobileMarkerProjectedPosition.y<=.82&&mobileMarkerProjectedPosition.y>=-.78;
  if(!inFront||!insideView||distance>maxDistance){element.classList.remove("visible","edge");return false;}
  const rawX=(mobileMarkerProjectedPosition.x*.5+.5)*window.innerWidth;
  const rawY=(-mobileMarkerProjectedPosition.y*.5+.5)*window.innerHeight;
  const safeX=THREE.MathUtils.clamp(rawX,92,window.innerWidth-92);
  const safeY=THREE.MathUtils.clamp(rawY,66,window.innerHeight-94);
  element.style.left=`${safeX}px`;element.style.top=`${safeY}px`;
  element.classList.add("visible");
  element.classList.toggle("edge",Math.abs(rawX-safeX)>2||Math.abs(rawY-safeY)>2);
  return true;
}

function updateMobileWorldUI(elapsed){
  if(!isMobileDevice)return;
  if(!mobilePlaying||!mobileLandscapeQuery.matches){
    mobileWorldUiEl.querySelectorAll(".mobile-world-marker.visible").forEach((marker)=>marker.classList.remove("visible"));
    return;
  }
  if(elapsed<mobileWorldUiAt)return;
  mobileWorldUiAt=elapsed+.05;
  for(const machine of tamingMachines){machine.mobileMarker.classList.remove("visible","edge");machine.mobileRemoveButton.hidden=true;}
  const eligibleMachines=carriedEnemy
    ? tamingMachines.filter((machine)=>!machine.broken&&!machine.processingEnemy&&!machine.tamedEnemy)
    : tamingMachines.filter((machine)=>machine.processingEnemy||machine.tamedEnemy);
  let relevantMachine=eligibleMachines.sort((a,b)=>playerDistanceTo(a.group.position)-playerDistanceTo(b.group.position))[0]||null;
  if(!relevantMachine&&!carriedEnemy){
    const nearestEmpty=[...tamingMachines].sort((a,b)=>playerDistanceTo(a.group.position)-playerDistanceTo(b.group.position))[0];
    if(nearestEmpty&&playerDistanceTo(nearestEmpty.group.position)<=5.5)relevantMachine=nearestEmpty;
  }
  if(relevantMachine){
    relevantMachine.removeButton.getWorldPosition(mobileMarkerWorldPosition);mobileMarkerWorldPosition.y+=.38;
    const distance=playerDistanceTo(relevantMachine.group.position);
    const visible=placeMobileWorldMarker(relevantMachine.mobileMarker,mobileMarkerWorldPosition,carriedEnemy?24:10);
    if(visible){
      relevantMachine.mobileMarker.classList.remove("action","processing","occupied");
      if(relevantMachine.tamedEnemy){
        relevantMachine.mobileMarker.classList.add("occupied");
        relevantMachine.mobileMarkerTitle.textContent=`M${relevantMachine.index+1} · ${relevantMachine.tamedEnemy.type.name}`;
        relevantMachine.mobileMarkerStatus.textContent=distance<=6.5?"TAP × TO REMOVE":"MOVE CLOSER TO MANAGE";
        relevantMachine.mobileRemoveButton.hidden=distance>6.5;
      }else if(relevantMachine.processingEnemy){
        relevantMachine.mobileMarker.classList.add("processing");
        relevantMachine.mobileMarkerTitle.textContent=`M${relevantMachine.index+1} · PROCESSING`;
        relevantMachine.mobileMarkerStatus.textContent=`TAMING · ${Math.max(0,Math.ceil(relevantMachine.readyAt-elapsed))}S`;
      }else{
        relevantMachine.mobileMarkerTitle.textContent=`M${relevantMachine.index+1} · EMPTY`;
        relevantMachine.mobileMarkerStatus.textContent=carriedEnemy?"TAP USE TO INSTALL":"ROBOT CHAMBER READY";
        relevantMachine.mobileMarker.classList.toggle("action",Boolean(carriedEnemy));
      }
    }
  }
  mobileMarkerWorldPosition.copy(trashStation.group.position);mobileMarkerWorldPosition.y+=4.35;
  const trashDistance=playerDistanceTo(trashStation.group.position);
  const showTrash=Boolean(carriedEnemy)||trashDistance<=6.5;
  if(showTrash&&placeMobileWorldMarker(mobileTrashMarkerEl,mobileMarkerWorldPosition,carriedEnemy?24:6.5)){
    mobileTrashTitleEl.textContent="DEMOLITION STATION";
    mobileTrashStatusEl.textContent=carriedEnemy?(playerDistanceTo(trashStation.group.position)<3.3?"TAP USE TO DEMOLISH":"BRING ROBOT TO RED CHUTE"):"PERMANENT ROBOT REMOVAL";
    mobileTrashMarkerEl.classList.toggle("action",Boolean(carriedEnemy));
  }else mobileTrashMarkerEl.classList.remove("visible","edge");
  let nearestCapture=null,nearestCaptureDistance=8;
  if(!carriedEnemy){
    for(const enemy of enemies){
      if(!enemy.capturable)continue;
      const distance=playerDistanceTo(enemy.group.position);
      if(distance<nearestCaptureDistance){nearestCapture=enemy;nearestCaptureDistance=distance;}
    }
  }
  if(nearestCapture){
    mobileMarkerWorldPosition.copy(nearestCapture.group.position);mobileMarkerWorldPosition.y+=Math.max(1.5,nearestCapture.type.scale*1.9);
    if(placeMobileWorldMarker(mobileCaptureMarkerEl,mobileMarkerWorldPosition,8)){
      mobileCaptureTitleEl.textContent=`RECOVER · ${nearestCapture.type.name}`;
      mobileCaptureStatusEl.textContent=nearestCaptureDistance<=2.8?"TAP USE TO PICK UP":`${Math.ceil(nearestCaptureDistance)}M · MOVE CLOSER`;
      mobileCaptureMarkerEl.classList.toggle("action",nearestCaptureDistance<=2.8);
    }
  }else mobileCaptureMarkerEl.classList.remove("visible");
}

function removeMachineCompanion(machine){
  if(!machine?.tamedEnemy)return false;
  const name=machine.tamedEnemy.type.name;
  removeTamedEnemy(machine.tamedEnemy);
  worldTone(machine.group,210,.12,.075,"square");worldTone(machine.group,105,.24,.065,"sawtooth",sfxBus,.08);
  statusEl.textContent=`Machine ${machine.index+1}: ${name} removed from squad`;
  return true;
}

function updateDemolitionSequence(delta,elapsed){
  const sequence=trashStation.demolition;
  if(!sequence)return;
  const progress=THREE.MathUtils.clamp((elapsed-sequence.startAt)/sequence.duration,0,1);
  const model=sequence.model;
  const intake=reloadPhase(progress,0,.27);
  const feed=reloadPhase(progress,.24,.6);
  const crush=reloadPhase(progress,.48,.82);
  model.position.z=THREE.MathUtils.lerp(2.55,1.52,intake)-.83*feed;
  model.position.y=THREE.MathUtils.lerp(1.5,1.58,intake)-.18*crush;
  model.position.x=Math.sin(elapsed*38)*.045*crush;
  model.rotation.y=Math.PI+Math.sin(elapsed*17)*.09*feed;
  model.rotation.x=-.18*feed+Math.sin(elapsed*31)*.055*crush;
  model.rotation.z=Math.sin(elapsed*42)*.08*crush;
  model.scale.set(.4-.13*crush,.4-.34*crush,.4-.2*crush);
  model.visible=progress<.89;

  if(sequence.stage<1&&progress>=.22){sequence.stage=1;playDemolitionStage(1);statusEl.textContent="Crusher rollers engaged";}
  if(sequence.stage<2&&progress>=.47){sequence.stage=2;playDemolitionStage(2);statusEl.textContent="Hydraulic compression active";}
  if(sequence.stage<3&&progress>=.72){sequence.stage=3;playDemolitionStage(3);statusEl.textContent="Separating reusable components";}
  if(sequence.stage<4&&progress>=.93){sequence.stage=4;playDemolitionStage(4);}

  sequence.effects.sparks.forEach((spark,index)=>{
    const effectLimit=Math.ceil(sequence.effects.sparks.length*GRAPHICS_PRESETS[activeGraphicsPreset].effectDensity);
    if(index>=effectLimit||progress<.39+index*.006||progress>.86){spark.visible=false;return;}
    if(!spark.visible){spark.visible=true;spark.position.set((Math.random()-.5)*.65,1.45+Math.random()*.65,1.62);}
    spark.position.addScaledVector(spark.userData.velocity,delta);
    spark.userData.velocity.y-=4.2*delta;
    spark.rotation.x+=delta*15;spark.rotation.z+=delta*11;
    spark.scale.setScalar(.7+Math.sin(elapsed*35+index)*.3);
  });
  sequence.effects.sparkMaterials.forEach((entry)=>{entry.opacity=progress>.72?Math.max(0,(.88-progress)/.16):1;});
  sequence.effects.smoke.forEach((puff,index)=>{
    const effectLimit=Math.ceil(sequence.effects.smoke.length*GRAPHICS_PRESETS[activeGraphicsPreset].effectDensity);
    if(index>=effectLimit||progress<.57+index*.035){puff.visible=false;return;}
    puff.visible=true;
    const smokeAge=Math.max(0,progress-.57-index*.035);
    puff.position.y=1.85+smokeAge*2.3;puff.position.z=1.5-smokeAge*.45;
    puff.position.x=(index-1.5)*.16+Math.sin(elapsed*2.5+index)*.1;
    puff.scale.setScalar(1+smokeAge*4.5);
    puff.material.opacity=Math.max(0,.28-smokeAge*.42);
  });

  if(progress>=1){
    const name=sequence.enemy.type.name;
    clearDemolitionSequence();
    statusEl.textContent=`${name} fully dismantled - station ready`;
  }
}

function animateTransportedEnemy(enemy,elapsed,placement){
  if(!enemy?.group)return;
  const stunnedDuration=getEnemyDefinition(enemy.typeId).animations.stunnedDuration||2.2;
  applyEnemyPose(enemy,{elapsed,stunnedProgress:(elapsed%stunnedDuration)/stunnedDuration});
  const carried=placement==="carry";
  enemy.group.position.set(0,carried ? .05 : .35,carried ? -.08 : 0);
  enemy.group.rotation.x=0;
  enemy.group.rotation.y=0;
  // Keep the robot readable in the hand, but never spin it inside the chamber.
  enemy.group.rotation.z=carried?Math.sin(elapsed*17+(enemy.seed||0))*.018:0;
  enemy.group.scale.setScalar(carried ? .12 : .42);
  enforceEnemyGraphicsDetail(enemy);
  if(enemy.typeId===1)updateCrawlerStunnedSound(enemy,elapsed);
}

function updateMachineRepairAnimation(machine,delta,elapsed,progress,linkedRecovery=false){
  const active=Boolean(machine.processingEnemy);
  const effectDensity=GRAPHICS_PRESETS[activeGraphicsPreset].effectDensity;
  const scannerLimit=Math.max(1,Math.ceil(machine.repairScanners.length*effectDensity));
  machine.repairRig.visible=true;
  machine.repairDeploy=THREE.MathUtils.damp(machine.repairDeploy||0,active?1:0,active?7.5:5.5,delta);
  const deploy=machine.repairDeploy*machine.repairDeploy*(3-2*machine.repairDeploy);
  machine.repairArmRig.visible=machine.repairDeploy>.012;
  machine.repairHatches.forEach((hatch,index)=>{
    const stagger=THREE.MathUtils.clamp(deploy*1.18-index*.06,0,1);
    hatch.upperHatch.position.y=.27+stagger*.36;
    hatch.lowerHatch.position.y=-.27-stagger*.36;
    hatch.upperHatch.rotation.z=(index?1:-1)*stagger*.08;
    hatch.lowerHatch.rotation.z=(index?-1:1)*stagger*.08;
    hatch.hatchSeam.material.opacity=.2+stagger*.78;
    hatch.hatchSeam.scale.x=.21+stagger*.12;
  });
  machine.repairArms.forEach((arm,index)=>{
    arm.pivot.position.set(arm.side*THREE.MathUtils.lerp(1.42,1.31,deploy),THREE.MathUtils.lerp(2.42,2.38,deploy),THREE.MathUtils.lerp(-.34,.28,deploy));
    const armScale=.12+deploy*.88;arm.pivot.scale.setScalar(armScale);
    arm.pivot.rotation.y=arm.side*THREE.MathUtils.lerp(.72,0,deploy);
    arm.shoulderRing.material.opacity=.18+deploy*.72;
    if(!active){
      arm.pivot.rotation.z=arm.side*THREE.MathUtils.lerp(1.18,.08,deploy);
      arm.elbow.rotation.z=-arm.side*.08;
      arm.elbow.position.y=0;
      arm.wrist.rotation.y=0;
      arm.emitter.material.opacity=.08*deploy;
      arm.beam.visible=false;arm.beam.material.opacity=0;
      arm.prongs.forEach((prong,prongIndex)=>{prong.rotation.z=(prongIndex?1:-1)*.12;});
    }
  });
  if(linkedRecovery){
    // A recovering companion keeps its stunned pose while the station itself
    // remains parked. Only the internal scanner circles run, using the same
    // sweep as the five-second taming sequence but in recovery green.
    const cycle=elapsed*5.2+machine.index*.7;
    machine.repairScanners.forEach((scanner,index)=>{
      scanner.visible=index<scannerLimit;
      scanner.material.color.setHex(0x39ff78);
      scanner.position.y=.58+((elapsed*1.25+index*.7)%2.05);
      scanner.rotation.z+=delta*(index%2?1.7:-1.7);
      scanner.material.opacity=.26+.48*Math.max(0,Math.sin(cycle+index*1.4));
      scanner.scale.setScalar(.9+Math.sin(cycle*.7+index)*.08);
    });
    machine.repairSparks.forEach((spark)=>{spark.visible=false;});
    return;
  }
  if(!active){
    machine.repairScanners.forEach((scanner,index)=>{
      scanner.visible=index<scannerLimit;
      scanner.material.color.setHex(0x72f6ff);
      scanner.position.y=.72+index*.83;
      scanner.rotation.z+=delta*(index%2?.12:-.12);
      scanner.material.opacity=.1;
      scanner.scale.setScalar(1);
    });
    machine.repairSparks.forEach((spark)=>{spark.visible=false;});
    return;
  }
  const cycle=elapsed*5.2+machine.index*.7;
  machine.repairArms.forEach((arm,index)=>{
    const calibration=THREE.MathUtils.smoothstep(deploy,.45,.92);
    const workingStroke=.5+.5*Math.sin(cycle+index*Math.PI);
    const precisionWave=Math.sin(cycle*1.35+index);
    arm.pivot.rotation.z=arm.side*THREE.MathUtils.lerp(.82,.13+.18*workingStroke,calibration);
    arm.elbow.rotation.z=-arm.side*(.08+calibration*(.12+.16*precisionWave));
    arm.elbow.position.y=-workingStroke*.11*calibration;
    arm.wrist.rotation.y=cycle*(index?-.34:.34)*calibration;
    arm.wrist.rotation.z=Math.sin(cycle*1.8+index)*.12*calibration;
    arm.prongs.forEach((prong,prongIndex)=>{
      const direction=prongIndex?1:-1;
      prong.rotation.z=direction*(.12+.22*workingStroke*calibration);
    });
    const toolPulse=Math.max(0,Math.sin(cycle*2.4+index*Math.PI))*calibration;
    arm.emitter.material.opacity=.12*deploy+.84*toolPulse;
    arm.emitter.scale.setScalar(.72+deploy*.18+toolPulse*.42);
    arm.beam.visible=calibration>.25&&toolPulse>.18;
    arm.beam.material.opacity=arm.beam.visible?toolPulse*.48:0;
    arm.beam.scale.y=.22+workingStroke*.26;
    arm.beam.position.y=-.47-arm.beam.scale.y;
  });
  machine.repairScanners.forEach((scanner,index)=>{
    scanner.visible=index<scannerLimit;
    scanner.material.color.setHex(0x72f6ff);
    scanner.position.y=.58+((elapsed*1.25+index*.7)%2.05);
    scanner.rotation.z+=delta*(index%2?1.7:-1.7);
    scanner.material.opacity=.26+.48*Math.max(0,Math.sin(cycle+index*1.4));
    scanner.scale.setScalar(.9+Math.sin(cycle*.7+index)*.08);
  });
  machine.repairSparks.forEach((spark,index)=>{
    const burst=Math.sin(cycle*2.6+index*1.91);
    const sparkLimit=Math.ceil(machine.repairSparks.length*effectDensity);
    spark.visible=index<sparkLimit&&burst>.58;
    if(!spark.visible)return;
    const side=index%2?-1:1,age=(burst-.58)/.42;
    spark.position.set(side*(.28+age*.42),.72+(index%4)*.36+age*.16,(index%3-.9)*.18);
    spark.rotation.x+=delta*18;spark.rotation.z+=delta*13;
    spark.scale.setScalar(.7+age*.8);spark.material.opacity=(1-age)*.9;
  });
  if(elapsed>=machine.repairSoundAt){
    worldTone(machine.group,126+progress*74,.1,.035,"square");
    worldTone(machine.group,365+progress*180,.055,.025,"triangle",sfxBus,.045);
    machine.repairSoundAt=elapsed+.72;
  }
}

function updateTamingMachines(delta,elapsed){
  updateDemolitionSequence(delta,elapsed);
  const carrying=Boolean(carriedEnemy);
  if(carriedEnemy)animateTransportedEnemy(carriedEnemy,elapsed,"carry");
  for(const machine of tamingMachines){
    if(machine.broken){
      const flicker=.5+.5*Math.sin(elapsed*11+machine.index*2.3);
      const nearBroken=playerDistanceTo(machine.group.position)<5.5;
      machine.brokenOverlay.visible=true;
      machine.hazardBarMat.opacity=.5+flicker*.32;
      machine.removeButton.visible=false;
      machine.ring.visible=true;
      machine.ringMaterial.color.setHex(0xff5733);
      machine.ringMaterial.opacity=nearBroken?(.48+flicker*.32):(.14+flicker*.14);
      machine.ring.scale.setScalar(nearBroken?1+flicker*.04:1);
      machine.glassMaterial.emissive.setHex(0x4a120a);
      machine.glassMaterial.emissiveIntensity=.14+flicker*.22;
      machine.slotLight.material.color.setHex(0xff5733);
      machine.slotLight.material.opacity=.18+flicker*.38;
      machine.carryLabel.visible=false;
      machine.brokenLabel.visible=!isMobileDevice&&(nearBroken||playerDistanceTo(machine.group.position)<12);
      if(machine.brokenLabel.visible){
        machine.brokenLabel.material.opacity=.78+flicker*.2;
        machine.brokenLabel.position.y=4.15+Math.sin(elapsed*4+machine.index)*.06;
      }
      machine.interactionHighlight.shells.forEach((shell)=>{shell.visible=false;});
      updateMachineRepairAnimation(machine,delta,elapsed,0);
      continue;
    }
    machine.brokenOverlay.visible=false;
    machine.brokenLabel.visible=false;
    machine.removeButton.visible=true;
    const linkedRecovery=Boolean(machine.tamedEnemy&&elapsed<(machine.tamedEnemy.tamedStunnedUntil||0));
    const machineRepairing=Boolean(machine.processingEnemy)||linkedRecovery;
    const available=!machine.processingEnemy&&!machine.tamedEnemy;
    const highlighted=carrying&&available;
    machine.ringMaterial.opacity=highlighted ? .88 : machineRepairing ? .7 : machine.tamedEnemy ? .38 : .16;
    machine.ringMaterial.color.setHex(linkedRecovery?0xffd35c:machine.processingEnemy?0x43f4d0:machine.tamedEnemy?0x2587ff:0x43f4d0);
    machine.glassMaterial.emissive.setHex(highlighted?0x176c78:machineRepairing?0x66551a:machine.tamedEnemy?0x124c9a:0x07151a);
    machine.glassMaterial.emissiveIntensity=highlighted ? .75 : machineRepairing ? .68 : machine.tamedEnemy ? .28 : .08;
    machine.slotLight.material.color.setHex(machineRepairing?0xffd35c:machine.tamedEnemy?0x2587ff:0x43f4d0);
    machine.slotLight.material.opacity=highlighted ? .95 : machineRepairing ? .92 : machine.tamedEnemy ? .6 : .25;
    // During linked 20-second recovery, remove all three floor rings. The
    // internal green scanner circles provide the only recovery indicator.
    machine.ring.visible=!linkedRecovery;
    machine.recoveryRingGreen.visible=false;machine.recoveryRingYellow.visible=false;
    machine.recoveryRingGreenMaterial.opacity=0;machine.recoveryRingYellowMaterial.opacity=0;
    machine.recoveryRingGreen.scale.setScalar(1);machine.recoveryRingYellow.scale.setScalar(1);
    machine.buttonMaterial.color.setHex(machine.tamedEnemy?0xff3048:0x641b26);
    machine.interactionHighlight.shells.forEach((shell)=>{shell.visible=highlighted;});
    machine.interactionHighlight.material.opacity=.32+Math.sin(elapsed*7+machine.index)*.12;
    machine.carryLabel.visible=highlighted&&!isMobileDevice;
    if(highlighted){machine.carryLabel.material.opacity=.8+Math.sin(elapsed*6+machine.index)*.18;machine.carryLabel.position.y=4.15+Math.sin(elapsed*4+machine.index)*.08;}
    if(highlighted){const pulse=1+Math.sin(elapsed*6+machine.index)*.08;machine.ring.scale.setScalar(pulse);}
    else machine.ring.scale.setScalar(1);
    if(machine.processingEnemy){
      const progress=THREE.MathUtils.clamp(1-(machine.readyAt-elapsed)/5,0,1);
      if(machine.display)animateTransportedEnemy(machine.processingEnemy,elapsed,"machine");
      updateMachineRepairAnimation(machine,delta,elapsed,progress);
      machine.ring.scale.setScalar(.85+progress*.22);
      if(elapsed>=machine.readyAt){
        if(!machine.storedDisplay)machine.storedDisplay=createStoredMachineDisplay(machine.processingEnemy.group);
        captureEnemy(machine.processingEnemy,machine);
      }
    }else if(linkedRecovery){
      const ally=machine.tamedEnemy;
      const progress=THREE.MathUtils.clamp((elapsed-(ally.tamedRepairStartedAt??elapsed))/20,0,1);
      syncStoredMachineStunnedPose(machine,ally);
      updateMachineRepairAnimation(machine,delta,elapsed,progress,true);
    }else{
      if(machine.display){machine.display.position.set(0,.35,0);machine.display.rotation.set(0,0,0);}
      updateMachineRepairAnimation(machine,delta,elapsed,0);
    }
  }
  const trashAvailable=!trashStation.demolition;
  const trashHighlighted=carrying&&trashAvailable;
  trashStation.ringMaterial.opacity=trashHighlighted ? .9 : .16;
  const crusherActive=carrying||elapsed<trashStation.activeUntil;
  trashStation.light.material.opacity=crusherActive ? .95 : .25;
  trashStation.interactionHighlight.shells.forEach((shell)=>{shell.visible=trashHighlighted;});
  trashStation.interactionHighlight.material.opacity=.38+Math.sin(elapsed*8)*.12;
  trashStation.carryLabel.visible=trashHighlighted&&!isMobileDevice;
  if(trashHighlighted){trashStation.carryLabel.material.opacity=.8+Math.sin(elapsed*6)*.18;trashStation.carryLabel.position.y=5.08+Math.sin(elapsed*4)*.08;}
  if(trashHighlighted)trashStation.ring.scale.setScalar(1+Math.sin(elapsed*7)*.08);else trashStation.ring.scale.setScalar(1);
  trashStation.crusherDrums.forEach((drum,index)=>{drum.rotation.y+=delta*(crusherActive?7.5:.55)*(index%2===0?1:-1);});
  const crushAmount=crusherActive ? .08+.09*(.5+.5*Math.sin(elapsed*13)) : .018*(.5+.5*Math.sin(elapsed*2.2));
  trashStation.crusherJaws.forEach((jaw)=>{jaw.group.position.y=jaw.baseY+jaw.direction*crushAmount;});
  trashStation.warningLights.forEach((beacon,index)=>{
    beacon.material.opacity=crusherActive ? .4+.6*Math.max(0,Math.sin(elapsed*10+index*Math.PI)) : .18;
    beacon.scale.y=crusherActive?1+Math.max(0,Math.sin(elapsed*10+index*Math.PI))*.18:1;
  });
  trashStation.screenMaterial.opacity=crusherActive ? .7+.25*Math.sin(elapsed*9) : .38+.12*Math.sin(elapsed*2);
  trashStation.core.rotation.z+=delta*(crusherActive?3.8:.55);
  trashStation.core.material.opacity=crusherActive ? .9 : .42;
}

function removeTamedEnemy(enemy) {
  if(!enemy?.tamed) return;
  removeCompanionRepairDrones(enemy);
  enemy.tamed=false;enemy.alive=false;
  const machine=tamingMachines[enemy.machineSlot];
  if(machine?.tamedEnemy===enemy){
    machine.tamedEnemy=null;
    if(machine.display){machine.group.remove(machine.display);disposeDisplayMaterials(machine.display);machine.display=null;}
  }
  for(let i=abilityEffects.length-1;i>=0;i-=1){
    if(abilityEffects[i].owner===enemy||abilityEffects[i].target===enemy)removeAbilityEffect(i);
  }
  const teamIndex=tamedEnemies.indexOf(enemy); if(teamIndex>=0)tamedEnemies.splice(teamIndex,1);
  const enemyIndex=enemies.indexOf(enemy); if(enemyIndex>=0)enemies.splice(enemyIndex,1);
  scene.remove(enemy.group); disposeEnemyResources(enemy);
  tamedEnemies.forEach((ally,index)=>{ally.followSlot=index;});
  renderSquadUI(); updateEnemyCount();
  statusEl.textContent=`${enemy.type.name} removed from squad`;
}

function expireCapturableEnemies() {
  const expired=enemies.filter((enemy)=>enemy.capturable && enemy.captureTimeRemaining<=0);
  for(const enemy of expired){
    enemy.capturable=false; enemy.dying=true; enemy.deathTime=0;
    if(enemy.captureMarker){enemy.group.remove(enemy.captureMarker);enemy.captureMarker.material.dispose();enemy.captureMarker=null;}
    removeCaptureLabel(enemy);
    playEnemySound(enemy,"death");
  }
}

function updateEnemyCount() {
  enemyCountEl.textContent = String(livingHostiles().length + spawnQueue.length);
}

function beginWave(waveNumber) {
  if (gameOver || missionComplete) return;
  currentWave = waveNumber;
  markRunScoreDirty();
  expireCapturableEnemies();
  waveSelectEl.value = String(currentWave);
  scoreEl.textContent = String(currentWave);
  waveActive = true;
  waveStartedAt=performance.now();
  nextWaveAt=0;
  spawnCooldown = .15;
  spawnQueue = [];
  const composition = WAVE_PLAN[currentWave - 1];
  composition.forEach(([typeId, amount], compositionIndex) => {
    for (let i = 0; i < amount; i += 1) {
      const isElite = currentWave % 5 === 0 && currentWave < 50 &&
        compositionIndex === composition.length - 1 && i === amount - 1;
      spawnQueue.push({ typeId, elite: isElite });
    }
  });
  // Mix roles so swarms, ranged units, support and heavy enemies overlap instead
  // of arriving in predictable type blocks. The final boss always deploys first.
  for(let index=spawnQueue.length-1;index>0;index-=1){
    const swapIndex=Math.floor(Math.random()*(index+1));
    [spawnQueue[index],spawnQueue[swapIndex]]=[spawnQueue[swapIndex],spawnQueue[index]];
  }
  if(currentWave===50){
    const bossIndex=spawnQueue.findIndex((entry)=>entry.typeId===20);
    if(bossIndex>0)spawnQueue.unshift(spawnQueue.splice(bossIndex,1)[0]);
  }
  statusEl.textContent = currentWave === 50 ? "FINAL WAVE - DESTROY THE OUTPOST CORE" : `Wave ${currentWave} incoming`;
  tone(currentWave % 10 === 0 ? 110 : 220, .4, .12, "sawtooth");
  updateEnemyCount();
}

function updateSpawning(delta) {
  if (coop?.isClient()) return;
  if (!waveActive || spawnQueue.length === 0) return;
  spawnCooldown -= delta;
  // Graphics quality never changes wave difficulty or active-enemy pacing.
  const livingLimit = Math.min(11, 6 + Math.floor(currentWave / 5));
  if (spawnCooldown <= 0 && livingHostiles().length < livingLimit) {
    const next = spawnQueue.shift();
    spawnEnemy(next.typeId, next.elite);
    spawnCooldown = currentWave === 50 ? 1.05 : .55;
    updateEnemyCount();
  }
}

function projectileMaterial(color) {
  if (!projectileMaterials.has(color)) {
    projectileMaterials.set(color, new THREE.MeshBasicMaterial({ color }));
  }
  return projectileMaterials.get(color);
}

function fireEnemyProjectile(enemy, homing = false) {
  const color = enemy.type.style === "toxic" ? 0x76ff52 :
    enemy.type.style === "sniper" ? 0xff334f :
    enemy.type.style === "rocket" ? 0xff8b3d : enemy.type.color;
  const mesh = new THREE.Mesh(projectileGeometry, projectileMaterial(color));
  const start = enemy.group.position.clone();
  start.y = enemy.flying ? enemy.group.position.y + .5 : Math.max(1, enemy.type.scale);
  mesh.position.copy(start);
  scene.add(mesh);
  const target = new THREE.Vector3(camera.position.x, PLAYER.eyeHeight * .75, camera.position.z);
  const direction = target.sub(start).normalize();
  const speed = enemy.type.style === "sniper" ? 17 : enemy.type.style === "rocket" ? 5 : 8;
  enemyProjectiles.push({ mesh, direction, speed, damage: enemy.damage, homing, life: 5 });
}

const nanoCellGeometry=new THREE.DodecahedronGeometry(.28,0);
const nanoCellMaterial=new THREE.MeshBasicMaterial({color:0x42a5ff,transparent:true,opacity:.9});
const nanoCellRingGeometry=new THREE.TorusGeometry(.42,.035,6,18);
const nanoCellMarkerGeometry=new THREE.ConeGeometry(.12,.3,5);
const nanoCellRingMaterial=new THREE.MeshBasicMaterial({color:0x83ccff,transparent:true,opacity:.72,depthWrite:false,blending:THREE.AdditiveBlending});

function spawnNanoCell(position){
  const group=new THREE.Group();group.position.set(position.x,.55,position.z);
  const core=new THREE.Mesh(nanoCellGeometry,nanoCellMaterial);core.scale.set(.72,1.18,.72);group.add(core);
  const ring=new THREE.Mesh(nanoCellRingGeometry,nanoCellRingMaterial);ring.rotation.x=Math.PI/2;group.add(ring);
  const marker=new THREE.Mesh(nanoCellMarkerGeometry,nanoCellRingMaterial);marker.position.y=.75;marker.rotation.z=Math.PI;group.add(marker);
  scene.add(group);nanoDrops.push({group,core,ring,baseY:.55});
}

function removeNanoCell(index){
  const drop=nanoDrops[index];if(!drop)return;
  scene.remove(drop.group);nanoDrops.splice(index,1);
}

function clearNanoCells(){
  for(let index=nanoDrops.length-1;index>=0;index-=1)removeNanoCell(index);
}

function updateNanoCells(delta,elapsed){
  for(let index=nanoDrops.length-1;index>=0;index-=1){
    const drop=nanoDrops[index];
    drop.group.position.y=drop.baseY+Math.sin(elapsed*3+index)*.12;
    drop.core.rotation.y+=delta*2.4;drop.core.rotation.x+=delta*.8;drop.ring.rotation.z+=delta*1.7;
    if(gameplayActive()&&nanoShield<NANO_SHIELD_MAX&&playerDistanceTo(drop.group.position)<1.45){
      const restored=Math.min(NANO_CELL_REPAIR,NANO_SHIELD_MAX-nanoShield);
      nanoShield+=restored;updateHealthHud();
      tone(520,.1,.075,"sine");tone(880,.2,.06,"triangle",sfxBus,.06);
      statusEl.textContent=`Nano Cell collected +${Math.round(restored)} shield`;
      removeNanoCell(index);
    }
  }
}

function damagePlayer(amount, source = "enemy") {
  if (gameOver || missionComplete) return;
  if (godMode) {
    statusEl.textContent = `God Mode blocked ${amount} damage`;
    return;
  }
  lastPlayerDamageAt=clock.elapsedTime;
  let remainingDamage=amount;
  let shieldDamage=0;
  if(nanoShield>0){
    shieldDamage=Math.min(nanoShield,remainingDamage);
    nanoShield=Math.max(0,nanoShield-shieldDamage);
    remainingDamage-=shieldDamage;
  }
  if(remainingDamage>0){
    playerHealth=Math.max(0,playerHealth-remainingDamage);
  }
  pendingPlayerDamageFeedback.shield+=shieldDamage;
  pendingPlayerDamageFeedback.health+=remainingDamage;
  pendingPlayerDamageFeedback.source=source;
  playerHealthHudDirty=true;
  if (playerHealth <= 0){
    updateHealthHud();playerHealthHudDirty=false;
    resetPlayerDamageFeedback();
    finishGame(false);
  }
}

function resetPlayerDamageFeedback(){
  pendingPlayerDamageFeedback.shield=0;
  pendingPlayerDamageFeedback.health=0;
  pendingPlayerDamageFeedback.source="enemy";
  playerHealthHudDirty=false;
  nextPlayerHitFeedbackAt=0;
}

function flushPlayerDamageFeedback(){
  if(playerHealthHudDirty){updateHealthHud();playerHealthHudDirty=false;}
  const shieldDamage=pendingPlayerDamageFeedback.shield;
  const healthDamage=pendingPlayerDamageFeedback.health;
  if(shieldDamage<=0&&healthDamage<=0)return;
  const now=performance.now();
  if(now<nextPlayerHitFeedbackAt)return;
  const source=pendingPlayerDamageFeedback.source;
  pendingPlayerDamageFeedback.shield=0;
  pendingPlayerDamageFeedback.health=0;
  nextPlayerHitFeedbackAt=now+GRAPHICS_PRESETS[activeGraphicsPreset].hitFeedbackMs;
  if(healthDamage>0)playPlayerHurtSound(healthDamage);
  else playNanoShieldHitSound(shieldDamage);
  statusEl.textContent=healthDamage>0
    ? `${source} -${Math.ceil(shieldDamage)} shield / -${Math.ceil(healthDamage)} integrity`
    : `${source} hit Nano Shield -${Math.ceil(shieldDamage)}`;
}

function updatePlayerRegeneration(delta,elapsed){
  if(godMode||playerHealth>=PLAYER.maxHealth){
    regenStatusEl.textContent="AUTO-REPAIR STANDBY";regenStatusEl.classList.remove("active");return;
  }
  const safeTime=elapsed-lastPlayerDamageAt;
  if(safeTime<2){
    regenStatusEl.textContent=`REGEN IN ${Math.max(1,Math.ceil(2-safeTime))}S`;regenStatusEl.classList.remove("active");return;
  }
  const repair=Math.min(delta*2,PLAYER.maxHealth-playerHealth);
  if(repair<=0)return;
  playerHealth+=repair;updateHealthHud();
  regenStatusEl.textContent=`REPAIRING ${Math.ceil(playerHealth)}/${PLAYER.maxHealth}`;
  regenStatusEl.classList.add("active");
}

function updateHealthHud() {
  healthValueEl.textContent = String(Math.ceil(playerHealth));
  const percent = Math.max(0, playerHealth / PLAYER.maxHealth * 100);
  healthFillEl.style.width = `${percent}%`;
  healthFillEl.classList.toggle("danger", percent <= 30);
  const shieldPercent=Math.max(0,nanoShield/NANO_SHIELD_MAX*100);
  nanoShieldValueEl.textContent=String(Math.ceil(nanoShield));
  nanoShieldFillEl.style.width=`${shieldPercent}%`;
  nanoShieldEl.classList.toggle("depleted",nanoShield<=0);
  const nextWarningState=nanoShield<=100?"critical":nanoShield<=250?"warning":"stable";
  nanoShieldEl.classList.toggle("warning",nextWarningState==="warning");
  nanoShieldEl.classList.toggle("critical",nextWarningState==="critical");
  syncNanoShieldImpactColor();
  nanoShieldAlertEl.textContent=nextWarningState==="critical"?"!!":nextWarningState==="warning"?"!":"";
  nanoShieldEl.setAttribute("aria-label",`Nano Shield ${Math.ceil(nanoShield)} of ${NANO_SHIELD_MAX}${nextWarningState==="stable"?"":` - ${nextWarningState}`}`);
  if(nextWarningState!==nanoWarningState&&nextWarningState!=="stable")playNanoShieldWarningSound(nextWarningState);
  nanoWarningState=nextWarningState;
}

function enemyHasLineOfSight(enemy, distance, elapsed, targetPosition = camera.position, forceRefresh = false) {
  if (!forceRefresh && elapsed < (enemy.sightRefreshAt || 0)) return enemy.lineOfSight;
  enemySightOrigin.copy(enemy.group.position);
  enemySightOrigin.y += enemy.flying ? .55 : Math.max(.8, enemy.type.scale);
  enemySightDirection.set(targetPosition.x, targetPosition === camera.position ? camera.position.y - .2 : Math.max(.65,targetPosition.y+.65), targetPosition.z)
    .sub(enemySightOrigin).normalize();
  enemySightRaycaster.set(enemySightOrigin, enemySightDirection);
  enemySightRaycaster.far = distance;
  const obstruction = enemySightRaycaster.intersectObjects(shootableSurfaces, false)[0];
  enemy.lineOfSight = !obstruction || obstruction.distance >= distance - .55;
  enemy.sightRefreshAt = elapsed + GRAPHICS_PRESETS[activeGraphicsPreset].sightInterval + Math.random() * .08;
  return enemy.lineOfSight;
}

function updateEnemyAnimation(enemy, delta, elapsed, movementSpeed) {
  enemy.attackAnimation = THREE.MathUtils.damp(enemy.attackAnimation, 0, 4.5, delta);
  const movementAmount = THREE.MathUtils.clamp(movementSpeed / Math.max(.1, enemy.speed), 0, 1);
  if (movementAmount > .04) enemy.walkPhase += delta * enemy.speed * 4.2;
  const listenerDistance = enemy.group.position.distanceTo(camera.position);
  if (elapsed >= enemy.nextIdleSound && listenerDistance < 34 && elapsed>=nextAmbientEnemySoundAt) {
    playEnemySound(enemy, "idle");
    nextAmbientEnemySoundAt=elapsed+.12;
    enemy.nextIdleSound = elapsed + (enemy.typeId === 1 ? 1.35 + Math.random() * 1.1 : 2.8 + Math.random() * 3.5);
  }
  if (movementAmount > .15 && elapsed >= enemy.nextStepSound && listenerDistance < 26 && elapsed>=nextAmbientEnemySoundAt) {
    playEnemySound(enemy, enemy.flying ? "move" : "step");
    nextAmbientEnemySoundAt=elapsed+.065;
    enemy.nextStepSound = elapsed + (enemy.typeId === 1 ? .22 : enemy.flying ? .48 : THREE.MathUtils.clamp(.62 / enemy.speed, .2, .48));
  }
  // Gameplay movement and attacks remain full-rate. Presets only sample the
  // expensive articulated model pose less often, mostly for distant actors.
  const graphicsPreset=GRAPHICS_PRESETS[activeGraphicsPreset];
  const crowdedNearStride=hostileCrowdCount>=graphicsPreset.crowdThreshold
    ?graphicsPreset.crowdAnimationStride
    :graphicsPreset.animationNearStride;
  const animationStride=listenerDistance>graphicsPreset.animationFarDistance
    ?graphicsPreset.animationFarStride
    :crowdedNearStride;
  if(animationStride>1&&(renderFrame+Math.floor(enemy.seed*10))%animationStride!==0)return;
  const stunned=elapsed<(enemy.stunnedUntil||0),stunnedDuration=stunned?(getEnemyDefinition(enemy.typeId).animations.stunnedDuration||2.2):1;
  if(stunned)updateCrawlerStunnedSound(enemy,elapsed);
  else if(enemy.typeId===1)enemy.nextCrawlerStunnedSound=0;
  const stunnedProgress=stunned?(elapsed%stunnedDuration)/stunnedDuration:null;
  applyEnemyPose(enemy,{elapsed,movementAmount,walkPhase:enemy.walkPhase,attackStrength:enemy.attackAnimation,stunnedProgress});
  if(stunned)keepEnemyAboveArenaFloor(enemy);
  if(enemy.skillAnimation&&elapsed<enemy.skillAnimation.endsAt){
    applyEnemySkillPose(enemy,getEnemyDefinition(enemy.typeId),elapsed-enemy.skillAnimation.startedAt,enemy.skillAnimation.duration);
  }else if(enemy.skillAnimation)enemy.skillAnimation=null;
  enforceEnemyGraphicsDetail(enemy);
}

function updateDyingEnemy(enemy, delta) {
  if(enemy.deathTime===0){
    enemy.deathBaseY=enemy.group.position.y;
    enemy.deathBaseRotationY=enemy.group.rotation.y;
    enemy.baseScale.copy(enemy.group.scale);
    enemy.group.traverse((child)=>{if(child.isMesh&&child.material)child.userData.baseOpacity=child.material.opacity;});
  }
  enemy.deathTime += delta;
  const complete=applyEnemyDeathPose(enemy,enemy.deathTime);
  enforceEnemyGraphicsDetail(enemy);
  // E03 disassembles into independently falling pieces. Measuring those
  // pieces as one floor-bound body moved the whole explosion upward each frame.
  if(!complete&&enemy.typeId!==1&&enemy.typeId!==3)keepEnemyAboveArenaFloor(enemy);
  return complete;
}

const ABILITY_COOLDOWNS=Object.freeze(ENEMY_DEFINITIONS.map((definition)=>definition?.skill.cooldown||0));
const abilityColor=Object.freeze(ENEMY_DEFINITIONS.map((definition)=>definition?.skill.color||0));
const TAMED_ABILITY_COLOR = 0x2587ff;

function combatAbilityColor(enemy){
  if(enemy?.tamed)return TAMED_ABILITY_COLOR;
  const definition=enemy?getEnemyDefinition(enemy.typeId):null;
  return indicatorColor(definition?.skill.indicator,abilityColor[enemy?.typeId]||0xff496c);
}

function createAbilityEffect(kind, position, options = {}) {
  const visual=createAbilityVisual(scene,kind,position,options),mesh=visual.mesh;
  const effect = {
    ...visual,damage: options.damage ?? 0,
    owner: options.owner ?? null, target: options.target ?? null, activeAfter: options.activeAfter ?? 0, tickAt: 0,
    hp: options.hp ?? 0, onExpire: options.onExpire ?? null, hitPlayer: false,
  };
  mesh.userData.abilityEffect = effect;
  if(mesh.children.length>1){
    const visibleChildren=Math.max(1,Math.ceil(mesh.children.length*GRAPHICS_PRESETS[activeGraphicsPreset].effectDensity));
    mesh.children.forEach((child,index)=>{child.visible=index<visibleChildren;});
  }
  if (effect.hp > 0) abilityHitMeshes.push(mesh);
  abilityEffects.push(effect);
  return effect;
}

function removeAbilityEffect(index) {
  const effect = abilityEffects[index];
  if (!effect) return;
  disposeAbilityVisual(scene,effect);
  const hitIndex = abilityHitMeshes.indexOf(effect.mesh);
  if (hitIndex >= 0) abilityHitMeshes.splice(hitIndex, 1);
  abilityEffects.splice(index, 1);
}

function clearAbilityEffects() {
  for (let i = abilityEffects.length - 1; i >= 0; i -= 1) removeAbilityEffect(i);
}

function damageAbilityEffect(effect, amount) {
  if (!effect || effect.hp <= 0) return;
  effect.hp -= amount;
  effect.material.opacity = .95;
  statusEl.textContent = `${effect.kind.replaceAll("-", " ")} ${Math.max(0, effect.hp)} HP`;
  if (effect.hp <= 0) {
    const destroyedAt=effect.mesh.position.clone();
    const index = abilityEffects.indexOf(effect);
    if (index >= 0) removeAbilityEffect(index);
    worldTone(destroyedAt,760,.12,.08,"square");
  }
}

function playerDistanceTo(position) {
  return Math.hypot(camera.position.x - position.x, camera.position.z - position.z);
}

function combatTargetPosition(target) {
  return target?.group?.position || camera.position;
}

function combatTargetDistance(target, position) {
  const targetPosition=combatTargetPosition(target);
  return Math.hypot(targetPosition.x-position.x,targetPosition.z-position.z);
}

function damageCombatTarget(target, amount, source, attacker = null) {
  if(!target){damagePlayer(amount,source);return;}
  if(target.tamed)damageTamedEnemy(target,amount,source);
  else if(target.alive){
    if(attacker?.tamed){target.aggroTarget=attacker;target.aggroUntil=clock.elapsedTime+6;}
    damageEnemy(target,amount,"body");
  }
}

function pushCombatTargetFrom(target, position, strength) {
  if(!target){pushPlayerFrom(position,strength);return;}
  const targetPosition=target.group.position;
  let dx=targetPosition.x-position.x,dz=targetPosition.z-position.z;
  const length=Math.max(.01,Math.hypot(dx,dz));dx/=length;dz/=length;
  const nx=targetPosition.x+dx*strength,nz=targetPosition.z+dz*strength;
  if(!enemyCollides(nx,targetPosition.z,.4))targetPosition.x=nx;
  if(!enemyCollides(targetPosition.x,nz,.4))targetPosition.z=nz;
}

function pushPlayerFrom(position, strength) {
  let dx = camera.position.x - position.x;
  let dz = camera.position.z - position.z;
  const length = Math.max(.01, Math.hypot(dx, dz));
  dx /= length; dz /= length;
  const nx = camera.position.x + dx * strength;
  const nz = camera.position.z + dz * strength;
  if (!collides(nx, camera.position.z)) camera.position.x = nx;
  if (!collides(camera.position.x, nz)) camera.position.z = nz;
}

function updateAbilityEffects(delta) {
  for (let i = abilityEffects.length - 1; i >= 0; i -= 1) {
    const effect = abilityEffects[i];
    if (!effect) continue;
    if(effect.kind==="radiation-pack"&&effect.owner?.group){effect.mesh.position.copy(effect.owner.group.position);effect.mesh.position.y=.04;}
    const visualStride=GRAPHICS_PRESETS[activeGraphicsPreset].abilityVisualStride;
    const precisionVisual=effect.kind==="scrap-burrow"||effect.kind==="scrap-emerge";
    const animateVisual=precisionVisual||visualStride===1||(renderFrame+i)%visualStride===0;
    advanceAbilityVisual(effect,delta,animateVisual,delta*visualStride);
    if (effect.kind === "toxic-cloud" || effect.kind === "electric-web" || effect.kind === "flame-wall") {
      if (effect.age >= effect.activeAfter && effect.age >= effect.tickAt && combatTargetDistance(effect.target,effect.mesh.position) <= effect.radius) {
        damageCombatTarget(effect.target,effect.damage,effect.kind.replaceAll("-", " "),effect.owner);
        if (effect.kind === "electric-web" && !effect.target) slowedUntil = performance.now() + 1100;
        effect.tickAt = effect.age + .55;
      }
    } else if (effect.kind === "gravity-orb") {
      const targetPosition=combatTargetPosition(effect.target);
      const distance = combatTargetDistance(effect.target,effect.mesh.position);
      if (distance < effect.radius) {
        const pull = Math.max(0, 1 - distance / effect.radius) * delta * 4.5;
        targetPosition.x += (effect.mesh.position.x - targetPosition.x) * pull;
        targetPosition.z += (effect.mesh.position.z - targetPosition.z) * pull;
        if (effect.age >= effect.tickAt && distance < 1.4) {
          damageCombatTarget(effect.target,effect.damage,"Gravity Orb",effect.owner);
          effect.tickAt = effect.age + .8;
        }
      }
    } else if (effect.kind === "repair-station") {
      effect.mesh.rotation.y += delta * 3;
      if (effect.age >= effect.tickAt) {
        enemies.forEach((ally) => {
          if (ally.alive && ally.tamed===Boolean(effect.owner?.tamed) && ally.group.position.distanceTo(effect.mesh.position) < effect.radius) {
            ally.health = Math.min(ally.maxHealth, ally.health + ally.maxHealth * .07);
          }
        });
        effect.tickAt = effect.age + 1;
      }
    } else if (effect.kind === "shockwave") {
      const waveRadius = effect.radius * Math.min(1, effect.age / effect.life);
      effect.mesh.scale.set(waveRadius * 2, 1, waveRadius * 2);
      const distance = combatTargetDistance(effect.target,effect.mesh.position);
      const targetCanBeHit=effect.target ? true : camera.position.y < PLAYER.eyeHeight + .7;
      if (!effect.hitPlayer && distance <= waveRadius && distance >= waveRadius - 1 && targetCanBeHit) {
        effect.hitPlayer = true;
        damageCombatTarget(effect.target,effect.damage,"Titan shockwave",effect.owner);
        pushCombatTargetFrom(effect.target,effect.mesh.position,1.8);
      }
    } else if (effect.kind === "laser" && effect.owner?.alive) {
      effect.mesh.position.x = effect.owner.group.position.x;
      effect.mesh.position.z = effect.owner.group.position.z;
      effect.mesh.rotation.y += delta * 1.7;
      const targetPosition=combatTargetPosition(effect.target);
      const dx = targetPosition.x - effect.mesh.position.x;
      const dz = targetPosition.z - effect.mesh.position.z;
      const perpendicular = Math.abs(-Math.sin(effect.mesh.rotation.y) * dx + Math.cos(effect.mesh.rotation.y) * dz);
      const along = Math.abs(Math.cos(effect.mesh.rotation.y) * dx + Math.sin(effect.mesh.rotation.y) * dz);
      if (perpendicular < .32 && along < (effect.mesh.scale.x * .5) && effect.age >= effect.tickAt) {
        damageCombatTarget(effect.target,effect.damage,"Core laser",effect.owner);
        effect.tickAt = effect.age + .45;
      }
    }
    if (effect.age >= effect.life) {
      const callback = effect.onExpire;
      removeAbilityEffect(i);
      if (callback) callback();
    }
  }
}

function telegraphStrike(enemy, position, radius, delay, damage, label, target = null) {
  createAbilityEffect("warning", position, {
    color: combatAbilityColor(enemy), radius, life: delay, owner: enemy, target,
    onExpire: () => {
      if (!enemy.alive) return;
      createAbilityEffect("impact", position, { color: combatAbilityColor(enemy), radius, life: .35 });
      if (combatTargetDistance(target,position) <= radius) damageCombatTarget(target,damage,label,enemy);
      playEnemySound(enemy, "attack");
    },
  });
}

function teleportNearCombatTarget(enemy, target = null, behind = false) {
  const targetPosition=combatTargetPosition(target);
  if(!target){camera.getWorldDirection(forward);forward.y=0;forward.normalize();}
  else forward.set(targetPosition.x-enemy.group.position.x,0,targetPosition.z-enemy.group.position.z).normalize();
  const side = Math.random() > .5 ? 1 : -1;
  const nx = targetPosition.x + (behind ? -forward.x * 2.4 : -forward.z * side * 4.5);
  const nz = targetPosition.z + (behind ? -forward.z * 2.4 : forward.x * side * 4.5);
  if (!enemyCollides(nx, nz, .55)) enemy.group.position.set(nx, enemy.flying ? 1.15 : 0, nz);
  enemy.steering.set(0,0,0);
  enemy.pathVersion = -1;
}

function activateSignatureAbility(enemy, elapsed, distance, target = null) {
  const id = enemy.typeId;
  const definition=getEnemyDefinition(id);
  const skill=definition.skill;
  if(Number.isFinite(skill.maxRange)&&distance>skill.maxRange){
    enemy.abilityAt=elapsed+.35;
    return false;
  }
  if(skill.requiresLineOfSight&&!enemyHasLineOfSight(enemy,distance,elapsed,combatTargetPosition(target),true)){
    enemy.abilityAt=elapsed+.35;
    return false;
  }
  const visualColor=combatAbilityColor(enemy);
  if (id === 1 && distance <= (definition.skill.minDistance || enemy.type.range)) {
    // Stay above ground and use direct combat when the target is already near.
    // The crawler's melee range is intentionally smaller than its safe dig
    // distance, so use the skill-specific threshold here.
      enemy.abilityAt = elapsed + .5;
      return false;
  }
  // Scrap Burrow begins its cooldown after the full four-second animation finishes.
  enemy.abilityAt = id === 1 ? Number.POSITIVE_INFINITY : elapsed + ABILITY_COOLDOWNS[id] + Math.random() * 2;
  enemy.abilityTarget=target;
  statusEl.textContent = `${enemy.type.name}: signature ability`;
  enemy.skillAnimation={startedAt:elapsed,duration:definition.animations.skillDuration,endsAt:elapsed+definition.animations.skillDuration};
  if (id !== 1) playEnemySound(enemy,id===3?"skill":"attack");
  switch (definition.skill.handler) {
    case "scrapBurrow": {
      // Burrow owns the complete crawler pose.  Clear any gait/attack blending so
      // every activation begins from the same neutral frame.
      enemy.attackAnimation = 0;
      enemy.crawlerMovementBlend = 0;
      enemy.steering.set(0,0,0);
      faceScrapCrawlerBurrowTarget(enemy,target);
      applyEnemySkillPose(enemy,definition,0,definition.animations.skillDuration);
      const entryMarkerPosition=getScrapBurrowGroundPosition(enemy);
      enemy.burrowState = { startedAt: elapsed, animationTime:0, phase: "enter", lockedYaw:enemy.group.rotation.y, entryMarkerPosition:entryMarkerPosition.clone(), nextTravelSound: elapsed + 1.15, damaged: false, target };
      enemy.burrowMarker = createAbilityEffect("scrap-burrow", entryMarkerPosition, {
        color: visualColor, radius: .42, life: 5, owner: enemy, opacity: .72,
      });
      playScrapBurrowSound(enemy, "enter");
      statusEl.textContent = "Scrap Crawler digging down - move away";
      break;
    }
    case "brokenDroneBarrage":
      // Barrage is a planted firing animation, not a stun. The old
      // crashAfterBurst flag fed E02 into the shared knockdown pose and made the
      // whole drone roll/drop after shooting.
      enemy.burstShots = 4;
      enemy.burstAt = elapsed;
      enemy.crashAfterBurst = false;
      enemy.rootedUntil = elapsed + definition.animations.skillDuration;
      enemy.steering.set(0, 0, 0);
      break;
    case "glowRatRush":
      {
        const buffRadius=definition.skill.indicator?.radius||4,buffUntil=elapsed+5;
        let buffedAllies=0;
        enemies.forEach((ally)=>{
          if(!ally.alive||ally.dying||ally.capturable||ally.tamed!==enemy.tamed)return;
          if(ally.group.position.distanceTo(enemy.group.position)>=buffRadius)return;
          ally.speedBoostUntil=Math.max(ally.speedBoostUntil||0,buffUntil);
          buffedAllies+=1;
        });
        if(enemy.tamed&&playerDistanceTo(enemy.group.position)<buffRadius){
          playerRadiationRushUntil=Math.max(playerRadiationRushUntil,buffUntil);
          statusEl.textContent=`Radiation Rush - operative and ${buffedAllies} squad unit${buffedAllies===1?"":"s"} accelerated`;
        }else statusEl.textContent=`Radiation Rush - ${buffedAllies} hostile unit${buffedAllies===1?"":"s"} accelerated`;
      }
      enemy.explodesOnDeath = true;
      createAbilityEffect("radiation-pack", enemy.group.position, { color: visualColor, radius: 4, life: definition.animations.skillDuration, owner: enemy, opacity: .72 });
      break;
    case "scanningLock":
      telegraphStrike(enemy, combatTargetPosition(target).clone(), 1.1, 1.15, enemy.damage * 1.5, "Scanning Lock",target);
      break;
    case "charge": enemy.chargeUntil = elapsed + 1.5; break;
    case "empPulse":
      createAbilityEffect("emp-pulse", enemy.group.position, { color: visualColor, radius: 7, life: .65 });
      if (distance < 7) {
        if(!target){sprintDisabledUntil=performance.now()+3500;statusEl.textContent="EMP hit - sprint disabled";}
        else if(target.tamed&&!tamedGodMode)target.tamedStunnedUntil=Math.max(target.tamedStunnedUntil||0,elapsed+2);
        else target.stunnedUntil=elapsed+2;
      }
      break;
    case "electricLeap":
      createAbilityEffect("electric-web", combatTargetPosition(target).clone(), { color: visualColor, radius: 2.2, life: 7, damage: 4, hp: 50, target });
      break;
    case "shieldBash":
      if (distance < 4) { damageCombatTarget(target,enemy.damage*.8,"Shield Bash",enemy);pushCombatTargetFrom(target,enemy.group.position,2.4); }
      else enemy.chargeUntil = elapsed + 1;
      break;
    case "toxicCloud":
      createAbilityEffect("toxic-cloud", enemy.group.position, { color: visualColor, radius: 3.6, life: 7, damage: 4, target });
      break;
    case "sniperLaser":
      telegraphStrike(enemy, combatTargetPosition(target).clone(), 1, 1.5, enemy.damage * 2, "Sniper Laser",target);
      break;
    case "cloakedStrike":
      teleportNearCombatTarget(enemy,target,true); enemy.cloakUntil=elapsed+1; enemy.pendingStrikeAt=elapsed+.75; break;
    case "repairStation":
      createAbilityEffect("repair-station", enemy.group.position, { color: visualColor, shape: "orb", y: .7, radius: 4.5, life: 10, hp: 100, owner: enemy });
      break;
    case "flameWall": {
      const targetPosition=combatTargetPosition(target);
      const dx=targetPosition.x-enemy.group.position.x,dz=targetPosition.z-enemy.group.position.z;
      const length = Math.max(.01, Math.hypot(dx,dz)), px = -dz/length, pz = dx/length;
      for (const offset of [-2.4,0,2.4]) createAbilityEffect("flame-wall",new THREE.Vector3(targetPosition.x+px*offset,0,targetPosition.z+pz*offset),{color:visualColor,radius:1.5,life:5,damage:5,target});
      break;
    }
    case "phantomShift":
      for (let i=0;i<3;i+=1) {
        const angle=i*Math.PI*2/3;
        createAbilityEffect("phantom-copy", new THREE.Vector3(enemy.group.position.x+Math.cos(angle)*2,1,enemy.group.position.z+Math.sin(angle)*2), { color: visualColor, shape:"orb", radius:.7, life:5, hp:25 });
      }
      teleportNearCombatTarget(enemy,target);
      break;
    case "minigunBurst": enemy.burstShots = 12; enemy.burstAt = elapsed; enemy.rootedUntil = elapsed + 3; break;
    case "gravityOrb":
      createAbilityEffect("gravity-orb", combatTargetPosition(target).clone(), { color: visualColor, shape:"orb", y:1, radius:5, life:5, damage:7, hp:75, target });
      break;
    case "bombardment":
      for (let i=0;i<3;i+=1){const p=combatTargetPosition(target);telegraphStrike(enemy,new THREE.Vector3(p.x+(i-1)*2.2,0,p.z+(i%2?.8:-.8)),1.5,1.5+i*.25,enemy.damage,"Siege Bombardment",target);}
      break;
    case "voidStrike":
      teleportNearCombatTarget(enemy,target,true);enemy.pendingStrikeAt=elapsed+.45;enemy.cloakUntil=elapsed+.55;break;
    case "titanStomp":
      createAbilityEffect("shockwave",enemy.group.position,{color:visualColor,radius:10,life:1.8,damage:enemy.damage,target});
      break;
    case "coreProtocol": {
      const phase = enemy.health / enemy.maxHealth > .67 ? 1 : enemy.health / enemy.maxHealth > .34 ? 2 : 3;
      enemy.coreAbility = (enemy.coreAbility || 0) + 1;
      if (phase === 1) createAbilityEffect("laser",enemy.group.position,{color:visualColor,shape:"beam",y:1.2,length:15,life:5,damage:10,owner:enemy,target});
      else if (phase === 2) for(let i=0;i<4;i+=1){const p=combatTargetPosition(target);telegraphStrike(enemy,new THREE.Vector3(p.x+(Math.random()-.5)*6,0,p.z+(Math.random()-.5)*6),1.7,1.4,22,"Core Bombardment",target);}
      else {
        createAbilityEffect("gravity-orb",combatTargetPosition(target).clone(),{color:visualColor,shape:"orb",y:1,radius:7,life:5,damage:10,hp:120,target});
        if (!enemy.tamed&&(enemy.coreAbility%2)===0){spawnQueue.push({typeId:14,elite:false},{typeId:18,elite:false});updateEnemyCount();}
      }
      break;
    }
  }
  return true;
}

function removeScrapBurrowMarker(enemy) {
  if (!enemy.burrowMarker) return;
  const index = abilityEffects.indexOf(enemy.burrowMarker);
  if (index >= 0) removeAbilityEffect(index);
  enemy.burrowMarker = null;
}

function faceScrapCrawlerBurrowTarget(enemy,target){
  const targetPosition=combatTargetPosition(target);
  const dx=targetPosition.x-enemy.group.position.x;
  const dz=targetPosition.z-enemy.group.position.z;
  if(Math.hypot(dx,dz)>.001)enemy.group.rotation.y=Math.atan2(dx,dz);
}

function findSafeCrawlerEmergence(enemy,target){
  const targetPosition=combatTargetPosition(target);
  const fromX=enemy.group.position.x,fromZ=enemy.group.position.z;
  const targetDx=targetPosition.x-fromX,targetDz=targetPosition.z-fromZ;
  const targetYaw=Math.atan2(targetDx,targetDz);
  const bodyRadius=Math.max(.4,enemy.type.scale*.34);
  const openingDistance=Math.max(.5,(enemy.group.scale.z||enemy.type.scale||1)*1.08);
  const angleOffsets=[0,.3,-.3,.62,-.62,.95,-.95,1.3,-1.3,Math.PI];
  const radii=[.9,1.2,1.55,2,2.55,3.2,4];
  for(const radius of radii){
    for(const offset of angleOffsets){
      const candidateAngle=targetYaw+Math.PI+offset;
      const x=targetPosition.x+Math.sin(candidateAngle)*radius;
      const z=targetPosition.z+Math.cos(candidateAngle)*radius;
      const yaw=Math.atan2(targetPosition.x-x,targetPosition.z-z);
      const openingX=x+Math.sin(yaw)*openingDistance;
      const openingZ=z+Math.cos(yaw)*openingDistance;
      if(enemyCollides(x,z,bodyRadius)||enemyCollides(openingX,openingZ,.24))continue;
      return {position:new THREE.Vector3(x,-.78,z),yaw};
    }
  }
  const targetCellX=worldToNav(targetPosition.x),targetCellZ=worldToNav(targetPosition.z);
  for(let cellRadius=0;cellRadius<12;cellRadius+=1){
    for(let cellZ=targetCellZ-cellRadius;cellZ<=targetCellZ+cellRadius;cellZ+=1){
      for(let cellX=targetCellX-cellRadius;cellX<=targetCellX+cellRadius;cellX+=1){
        if(cellX<0||cellZ<0||cellX>=NAV_SIZE||cellZ>=NAV_SIZE||Math.max(Math.abs(cellX-targetCellX),Math.abs(cellZ-targetCellZ))!==cellRadius)continue;
        const x=navToWorld(cellX),z=navToWorld(cellZ),yaw=Math.atan2(targetPosition.x-x,targetPosition.z-z);
        const openingX=x+Math.sin(yaw)*openingDistance,openingZ=z+Math.cos(yaw)*openingDistance;
        if(!navWalkable[navIndex(cellX,cellZ)]||enemyCollides(x,z,bodyRadius)||enemyCollides(openingX,openingZ,.24))continue;
        return {position:new THREE.Vector3(x,-.78,z),yaw};
      }
    }
  }
  // The current standing point was valid before the ability began, making it
  // the safest final fallback if the surrounding map has no usable cell.
  return {position:new THREE.Vector3(fromX,-.78,fromZ),yaw:targetYaw};
}

function updateScrapCrawlerBurrow(enemy, delta, elapsed) {
  const state = enemy.burrowState;
  if (!state) return false;
  // Advance through every important pose even when gameplay drops frames.
  // The lighter showroom rarely skips these frames, which is why it appeared
  // more consistent than gameplay before this capped animation clock.
  state.animationTime=Math.min(4,(state.animationTime||0)+Math.min(delta,.05));
  const time=state.animationTime;
  const burrowPhase=getScrapBurrowPhase(time);
  if (burrowPhase.name === "enter") {
    // Match the showroom: the visible dive keeps one fixed heading so the
    // torso cannot rotate around the hole while the player is moving.
    enemy.group.rotation.y=state.lockedYaw;
    const definition=getEnemyDefinition(enemy.typeId);
    applyEnemySkillPose(enemy,definition,time,definition.animations.skillDuration);
  } else if (burrowPhase.name === "travel") {
    if (state.phase !== "travel") {
      state.phase = "travel";
      removeEnemyFromHitMeshes(enemy);
      enemy.group.visible = false;
      enemy.group.position.y = -.78;
      enemy.group.rotation.x = .65;
      const safeEmergence=findSafeCrawlerEmergence(enemy,state.target);
      state.emergePosition=safeEmergence.position;
      state.emergeYaw=safeEmergence.yaw;
      state.travelRoute=buildRepairDroneRoute(enemy.group.position.clone(),state.emergePosition);
      state.travelPreviousPosition=enemy.group.position.clone();
      playScrapBurrowSound(enemy, "travel");
    }
    setRepairDroneRoutePosition(enemy.group.position,state.travelRoute.points[0],state.emergePosition,state.travelRoute,burrowPhase.progress);
    enemy.group.position.y=-.78;
    const travelDx=enemy.group.position.x-state.travelPreviousPosition.x,travelDz=enemy.group.position.z-state.travelPreviousPosition.z;
    if(Math.hypot(travelDx,travelDz)>.001)enemy.group.rotation.y=Math.atan2(travelDx,travelDz);
    state.travelPreviousPosition.copy(enemy.group.position);
    if (elapsed >= state.nextTravelSound) {
      playScrapBurrowSound(enemy, "travel");
      state.nextTravelSound = elapsed + .34;
    }
  } else if (burrowPhase.name === "emerge") {
    if (state.phase !== "emerge") {
      state.phase = "emerge";
      enemy.group.position.x=state.emergePosition.x;enemy.group.position.z=state.emergePosition.z;
      enemy.group.rotation.y=state.emergeYaw;
      enemy.group.visible = true;
      addEnemyToHitMeshes(enemy);
      removeScrapBurrowMarker(enemy);
      state.emergeMarkerPosition=getScrapBurrowGroundPosition(enemy).clone();
      enemy.burrowMarker = createAbilityEffect("scrap-emerge", state.emergeMarkerPosition, {
        color: combatAbilityColor(enemy), radius: .55, life: 1.05, owner: enemy, opacity: .78,
      });
      playScrapBurrowSound(enemy, "emerge");
      statusEl.textContent = "Scrap Crawler emerging - clear the small circle";
    }
    const definition=getEnemyDefinition(enemy.typeId);
    applyEnemySkillPose(enemy,definition,time,definition.animations.skillDuration);
  } else {
    const definition=getEnemyDefinition(enemy.typeId);
    applyEnemySkillPose(enemy,definition,definition.animations.skillDuration,definition.animations.skillDuration);
    enemy.group.visible = true;
    enemy.group.position.y = 0;
    enemy.group.rotation.x = 0;
    enemy.group.rotation.z = 0;
    enemy.parts.legs.forEach((leg) => {
      leg.rotation.copy(leg.userData.baseRotation);
    });
    if (enemy.parts.body) enemy.parts.body.rotation.copy(enemy.parts.body.userData.baseRotation);
    if (enemy.parts.head) enemy.parts.head.rotation.copy(enemy.parts.head.userData.baseRotation);
    const eruptionPosition=state.emergeMarkerPosition||enemy.group.position;
    if (!state.damaged && combatTargetDistance(state.target,eruptionPosition) <= .55) {
      damageCombatTarget(state.target,enemy.damage*1.5,"Scrap Crawler eruption",enemy);
      state.damaged = true;
    }
    removeScrapBurrowMarker(enemy);
    enemy.burrowState = null;
    enemy.abilityAt = elapsed + 5;
    enemy.attackAnimation = 1;
    enemy.nextAttack = elapsed + 1;
    statusEl.textContent = "Scrap Crawler surfaced";
    return false;
  }
  if(enemy.burrowMarker&&state.phase==="enter")enemy.burrowMarker.mesh.position.copy(state.entryMarkerPosition);
  return true;
}

function isTamedDirectlyVisible(enemy,elapsed){
  if(elapsed<(enemy.visibilityCheckAt||0))return Boolean(enemy.directlyVisible);
  tamedVisibilityPoint.copy(enemy.group.position);
  tamedVisibilityPoint.y+=Math.max(.65,(enemy.type?.scale||1)*.85);
  const projected=tamedVisibilityPoint.clone().project(camera);
  const onScreen=projected.z>-1&&projected.z<1&&Math.abs(projected.x)<.98&&Math.abs(projected.y)<.98;
  enemy.tamedOnScreen=onScreen;
  let unobstructed=false;
  if(onScreen){
    tamedVisibilityDirection.subVectors(tamedVisibilityPoint,camera.position);
    const distance=tamedVisibilityDirection.length();
    tamedVisibilityRaycaster.set(camera.position,tamedVisibilityDirection.normalize());
    tamedVisibilityRaycaster.far=Math.max(0,distance-.35);
    unobstructed=tamedVisibilityRaycaster.intersectObjects(shootableSurfaces,false).length===0;
  }
  enemy.directlyVisible=onScreen&&unobstructed;
  enemy.visibilityCheckAt=elapsed+GRAPHICS_PRESETS[activeGraphicsPreset].visibilityInterval;
  return enemy.directlyVisible;
}

function updateHostileTracking(enemy,elapsed){
  if(!enemy.group.visible){hideHostileTracking(enemy);return;}
  if(elapsed>=(enemy.hostileVisibilityCheckAt||0)){
    hostileVisibilityPoint.copy(enemy.group.position);
    hostileVisibilityPoint.y+=Math.max(.7,(enemy.type?.scale||1)*.9);
    hostileProjectedPoint.copy(hostileVisibilityPoint).project(camera);
    const onScreen=hostileProjectedPoint.z>-1&&hostileProjectedPoint.z<1&&Math.abs(hostileProjectedPoint.x)<.98&&Math.abs(hostileProjectedPoint.y)<.98;
    let unobstructed=false;
    if(onScreen){
      hostileVisibilityDirection.subVectors(hostileVisibilityPoint,camera.position);
      const distance=hostileVisibilityDirection.length();
      hostileVisibilityRaycaster.set(camera.position,hostileVisibilityDirection.normalize());
      hostileVisibilityRaycaster.far=Math.max(0,distance-.35);
      unobstructed=hostileVisibilityRaycaster.intersectObjects(shootableSurfaces,false).length===0;
    }
    enemy.hostileDirectlyVisible=onScreen&&unobstructed;
    enemy.hostileVisibilityCheckAt=elapsed+GRAPHICS_PRESETS[activeGraphicsPreset].visibilityInterval;
  }
  const directlyVisible=Boolean(enemy.hostileDirectlyVisible);
  enemy.hostileTrackingShells?.forEach((shell)=>{shell.visible=!directlyVisible;});
  if(enemy.hostileTrackingMaterial)enemy.hostileTrackingMaterial.opacity=.48+Math.sin(elapsed*4+enemy.seed)*.12;
  if(enemy.hostileArrow){
    enemy.hostileArrow.visible=directlyVisible;
    enemy.hostileArrow.position.copy(enemy.group.position);
    enemy.hostileArrow.position.y+=Math.max(1.75,enemy.type.scale*(enemy.elite?2.85:2.45));
    const pulse=.68+Math.sin(elapsed*5+enemy.seed)*.07;enemy.hostileArrow.scale.set(pulse,pulse,1);
    enemy.hostileArrow.material.opacity=.72+Math.sin(elapsed*5+enemy.seed)*.22;
  }
}

function animateTamedAura(enemy, delta, elapsed) {
  if(!enemy.tameAura)return;
  const directlyVisible=isTamedDirectlyVisible(enemy,elapsed);
  const hidden=Boolean(enemy.tamedOnScreen&&!directlyVisible);
  enemy.tameAura.visible=hidden;
  enemy.tameHighlightMeshes?.forEach((shell)=>{shell.visible=hidden;});
  enemy.tameAura.rotation.y+=delta*1.8;
  const auraLimit=Math.max(2,Math.ceil(enemy.tameAura.children.length*GRAPHICS_PRESETS[activeGraphicsPreset].effectDensity));
  enemy.tameAura.children.forEach((part,index)=>{
    if(index===0)return;
    part.visible=index<auraLimit;
    if(!part.visible)return;
    const angle=(part.userData.auraAngle||0)+elapsed*1.7;
    part.position.set(Math.cos(angle)*.85,.55+Math.sin(elapsed*3+index)*.24,Math.sin(angle)*.85);
    part.scale.setScalar(.055+Math.sin(elapsed*4+index)*.018);
  });
  enemy.tameAuraMaterial.opacity=.55+Math.sin(elapsed*3+enemy.seed)*.2;
  if(enemy.tameHighlightMaterial)enemy.tameHighlightMaterial.opacity=.4+Math.sin(elapsed*3+enemy.seed)*.1;
}

function configureRepairDroneDeployment(enemy,drone,index,startPosition){
  drone.launchPosition.copy(startPosition);
  const arrivalAngle=index*Math.PI*.5,arrivalRadius=1.05+(index%2)*.14;
  enemy.group.updateMatrixWorld(true);
  enemyRepairAnchorPosition(enemy,index,repairDroneAnchor);
  // Capture a stable orbit center. The repair laser may continue following the
  // animated body surface, but the drone itself must not inherit the stunned
  // pose's shake, roll, or electrical jolts.
  if(!drone.orbitCenter)drone.orbitCenter=new THREE.Vector3();
  // Measure the actual animated model rather than estimating from its type
  // scale. Wide, tall, flat, and irregular enemies therefore receive the
  // correct drone clearance.
  const orbitMetrics=measureRepairDroneOrbit(enemy);
  drone.orbitCenter.copy(orbitMetrics.center);
  drone.orbitRadius=orbitMetrics.radius;
  drone.orbitMinRadius=orbitMetrics.minRadius;
  drone.orbitMinY=orbitMetrics.minY;
  drone.orbitMaxY=orbitMetrics.maxY;
  repairDroneOutward.set(repairDroneAnchor.x-enemy.group.position.x,0,repairDroneAnchor.z-enemy.group.position.z);
  if(repairDroneOutward.lengthSq()<.01)repairDroneOutward.set(Math.cos(arrivalAngle),0,Math.sin(arrivalAngle));else repairDroneOutward.normalize();
  drone.deployTarget.copy(repairDroneAnchor).addScaledVector(repairDroneOutward,arrivalRadius);
  drone.deployTarget.y+=.34+(index%2)*.16;
  enemyRepairSurfacePosition(enemy,drone.deployTarget,repairDroneAnchor,drone.contactTarget);
  drone.deployRoute=buildRepairDroneRoute(drone.launchPosition,drone.deployTarget);
  drone.deployDuration=THREE.MathUtils.clamp(drone.deployRoute.totalLength/5.6,.55,4.2);
  drone.previousFlightPosition.copy(drone.launchPosition);
  drone.beam.visible=false;drone.contactGlow.visible=false;drone.contactRing.visible=false;
  drone.repairSparks.forEach((spark)=>{spark.visible=false;});
}

function createCompanionRepairDrones(enemy){
  if(enemy.repairDroneSwarm){
    enemy.repairDroneSwarm.visible=true;
    if(enemy.repairDroneReturnStartedAt!=null){
      enemy.repairDroneReturnStartedAt=null;
      enemy.repairDroneDeployStartedAt=clock.elapsedTime;
      enemy.repairDrones.forEach((drone,index)=>configureRepairDroneDeployment(enemy,drone,index,drone.group.position));
      worldTone(enemy.group,285,.12,.04,"sawtooth");worldTone(enemy.group,570,.16,.035,"triangle",sfxBus,.055);
    }
    return;
  }
  const swarm=new THREE.Group();scene.add(swarm);
  enemy.repairDroneSwarm=swarm;enemy.repairDrones=[];enemy.repairDroneDeployStartedAt=clock.elapsedTime;
  const linkedMachine=tamingMachines[enemy.machineSlot];
  linkedMachine?.group.updateMatrixWorld(true);
  for(let index=0;index<4;index+=1){
    const group=createRepairDroneModel(miniRepairDroneBodyMaterial,miniRepairDroneMetalMaterial,miniRepairDroneDarkMaterial,miniRepairDroneGlowMaterial);swarm.add(group);
    const {rotors,eye,eyes,emitter}=group.userData.repairDroneParts;
    const beamMaterial=new THREE.MeshBasicMaterial({color:0x39ff78,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending});
    const beam=new THREE.Mesh(unitCylinderGeometry,beamMaterial);beam.visible=false;swarm.add(beam);
    const contactMaterial=beamMaterial.clone();
    const contactGlow=new THREE.Mesh(unitSphereGeometry,contactMaterial);contactGlow.visible=false;swarm.add(contactGlow);
    const contactRing=new THREE.Mesh(unitTorusGeometry,contactMaterial);contactRing.rotation.x=Math.PI/2;contactRing.visible=false;swarm.add(contactRing);
    const repairSparks=[];
    for(let sparkIndex=0;sparkIndex<3;sparkIndex+=1){const spark=new THREE.Mesh(unitDiamondGeometry,contactMaterial);spark.visible=false;swarm.add(spark);repairSparks.push(spark);}
    const launchPosition=new THREE.Vector3();
    if(linkedMachine?.droneDocks?.[index]){
      linkedMachine.droneDocks[index].droneModel.getWorldPosition(launchPosition);
      linkedMachine.droneDocks[index].droneModel.visible=false;
    }else launchPosition.copy(enemy.group.position).add(new THREE.Vector3((index%2?1:-1)*1.2,1.1,index<2?-1:1));
    group.position.copy(launchPosition);
    const drone={
      group,rotors,beam,eye,eyes,emitter,contactMaterial,contactGlow,contactRing,repairSparks,
      launchPosition:launchPosition.clone(),deployTarget:new THREE.Vector3(),deployRoute:null,
      contactTarget:new THREE.Vector3(),orbitCenter:new THREE.Vector3(),previousFlightPosition:launchPosition.clone(),deployDuration:1.15,settleDuration:.72
    };
    configureRepairDroneDeployment(enemy,drone,index,launchPosition);
    enemy.repairDrones.push(drone);
  }
  worldTone(linkedMachine?.group||enemy.group,245,.16,.055,"sawtooth");worldTone(linkedMachine?.group||enemy.group,490,.2,.045,"triangle",sfxBus,.08);
}

function updateCompanionRepairDrones(enemy,delta,elapsed,repairProgress){
  createCompanionRepairDrones(enemy);
  enemy.group.updateMatrixWorld(true);
  const linkedMachine=tamingMachines[enemy.machineSlot];
  const visibleDroneCount=GRAPHICS_PRESETS[activeGraphicsPreset].repairDrones;
  enemy.repairDrones.forEach((drone,index)=>{
    const droneVisible=index<visibleDroneCount;
    drone.group.visible=droneVisible;
    if(linkedMachine?.droneDocks?.[index])linkedMachine.droneDocks[index].droneModel.visible=!droneVisible;
    if(!droneVisible){
      drone.beam.visible=false;drone.contactGlow.visible=false;drone.contactRing.visible=false;
      drone.repairSparks.forEach((spark)=>{spark.visible=false;});
      return;
    }
    const deployAge=Math.max(0,elapsed-(enemy.repairDroneDeployStartedAt??elapsed));
    const deployment=Math.min(1,deployAge/drone.deployDuration);
    if(deployment<1){
      setRepairDroneRoutePosition(drone.group.position,drone.launchPosition,drone.deployTarget,drone.deployRoute,deployment);
      steerRepairDroneAlongFlight(drone,delta,Math.sin(deployment*Math.PI)*(.1-(index%2)*.2));
      drone.rotors.forEach((rotor,rotorIndex)=>{rotor.rotation.y+=delta*(rotorIndex?24:-24);});
      drone.beam.visible=false;drone.contactGlow.visible=false;drone.contactRing.visible=false;drone.repairSparks.forEach((spark)=>{spark.visible=false;});pulseRepairDroneLights(drone,1+.18*Math.sin(elapsed*12+index));
      return;
    }
    // Travel through a large arc, stop to weld, then continue from that exact
    // location. Equal phase spacing keeps the four drones separated while the
    // repeated arcs eventually inspect every side of the tamed unit.
    const repairTime=deployAge-drone.deployDuration;
    const settledTime=Math.max(0,repairTime-drone.settleDuration),cycleDuration=THREE.MathUtils.clamp(3.08+(drone.orbitRadius||1.4)*.38,3.55,4.65),cycleIndex=Math.floor(settledTime/cycleDuration),cycle=(settledTime%cycleDuration)/cycleDuration;
    const travelFraction=.7,arcStep=Math.PI*2/3,formationAngle=index*Math.PI*.5;
    const previousAngle=formationAngle+cycleIndex*arcStep;
    const nextAngle=previousAngle+arcStep;
    const moveProgress=THREE.MathUtils.smootherstep(Math.min(1,cycle/travelFraction),0,1);
    // Deterministic pseudo-random values make every pass different without
    // introducing frame-to-frame noise or shaking.
    const routeSeed=(cycleIndex+1)*12.9898+(index+1)*78.233;
    const sideRandom=Math.sin(routeSeed*1.17);
    const radialRandom=Math.sin(routeSeed*2.31+.7);
    const heightRandom=Math.sin(routeSeed*3.73+1.9);
    const travelArc=Math.sin(moveProgress*Math.PI);
    // One wide lateral bow per route looks deliberate and keeps velocity
    // continuous. The following cycle can bow to the opposite side.
    const sideWeave=travelArc*(.2+Math.abs(sideRandom)*.44)*Math.sign(sideRandom||1);
    const angle=THREE.MathUtils.lerp(previousAngle,nextAngle,moveProgress)+sideWeave;
    const baseRadius=drone.orbitRadius||THREE.MathUtils.clamp(.9+enemy.type.scale*.62,1.2,2.2);
    const previousRadius=baseRadius+Math.sin(cycleIndex*2.17+index*1.3)*.16;
    const nextRadius=baseRadius+Math.sin((cycleIndex+1)*2.17+index*1.3)*.16;
    const radialExcursion=radialRandom<0?radialRandom*.18:radialRandom*Math.min(.52,baseRadius*.24);
    const radius=Math.max(drone.orbitMinRadius||.86,THREE.MathUtils.lerp(previousRadius,nextRadius,moveProgress)+travelArc*radialExcursion);
    const previousHeight=.08+.84*(.5+.5*Math.sin(cycleIndex*1.73+index*1.57));
    const nextHeight=.08+.84*(.5+.5*Math.sin((cycleIndex+1)*1.73+index*1.57));
    enemyRandomRepairSectionPosition(enemy,index,cycleIndex,repairDroneAnchor);
    const orbitCenter=drone.orbitCenter||repairDroneAnchor;
    const routeHeight=THREE.MathUtils.clamp(THREE.MathUtils.lerp(previousHeight,nextHeight,moveProgress)+travelArc*heightRandom*.3,0,1);
    const flightY=THREE.MathUtils.lerp(drone.orbitMinY??.34,drone.orbitMaxY??1.2,routeHeight);
    repairDroneCurveA.set(
      orbitCenter.x+Math.cos(angle)*radius,
      flightY,
      orbitCenter.z+Math.sin(angle)*radius
    );
    if(repairTime<drone.settleDuration){
      const settleProgress=THREE.MathUtils.smootherstep(repairTime/drone.settleDuration,0,1);
      drone.group.position.copy(drone.deployTarget).lerp(repairDroneCurveA,settleProgress);
    }else{
      // Low-pass the procedural destination so animation remains fluid during
      // frame-rate drops and at the boundary between travel and welding.
      const flightSmoothing=1-Math.exp(-delta*7.5);
      drone.group.position.lerp(repairDroneCurveA,flightSmoothing);
    }
    enemyRepairSurfacePosition(enemy,drone.group.position,repairDroneAnchor,repairDroneTarget);
    drone.contactTarget.lerp(repairDroneTarget,1-Math.exp(-delta*18));
    repairDroneTarget.copy(drone.contactTarget);
    const targetYaw=Math.atan2(repairDroneTarget.x-drone.group.position.x,repairDroneTarget.z-drone.group.position.z);
    const yawDifference=Math.atan2(Math.sin(targetYaw-drone.group.rotation.y),Math.cos(targetYaw-drone.group.rotation.y));
    drone.group.rotation.y+=yawDifference*(1-Math.exp(-delta*7));
    const flightBank=cycle<travelFraction?THREE.MathUtils.clamp(sideWeave*.24+radialRandom*travelArc*.11,-.2,.2):0;
    drone.group.rotation.z=THREE.MathUtils.lerp(drone.group.rotation.z,flightBank,1-Math.exp(-delta*5.5));
    drone.previousFlightPosition.copy(drone.group.position);
    drone.rotors.forEach((rotor,rotorIndex)=>{rotor.rotation.y+=delta*(rotorIndex?19:-19);});
    const stopped=repairTime>=drone.settleDuration&&cycle>=travelFraction,laserPulse=stopped?Math.max(0,Math.sin((cycle-travelFraction)/(1-travelFraction)*Math.PI*8)):0;
    repairDroneBeamDirection.subVectors(repairDroneTarget,drone.group.position);
    const beamLength=repairDroneBeamDirection.length();
    drone.beam.position.copy(drone.group.position).lerp(repairDroneTarget,.5);
    drone.beam.scale.set(.014,beamLength*.5,.014);
    drone.beam.quaternion.setFromUnitVectors(repairDroneUp,repairDroneBeamDirection.normalize());
    drone.beam.visible=stopped&&laserPulse>.08;drone.beam.material.opacity=laserPulse*.82;
    drone.contactGlow.visible=stopped&&laserPulse>.04;drone.contactGlow.position.copy(repairDroneTarget);drone.contactGlow.scale.setScalar(.035+laserPulse*.075);
    drone.contactRing.visible=stopped&&laserPulse>.06;drone.contactRing.position.copy(repairDroneTarget);drone.contactRing.scale.setScalar(.11+laserPulse*.22);drone.contactMaterial.opacity=.18+laserPulse*.78;
    const sparkStride=GRAPHICS_PRESETS[activeGraphicsPreset].repairSparkStride;
    drone.repairSparks.forEach((spark,sparkIndex)=>{
      const sparkLimit=Math.ceil(drone.repairSparks.length*GRAPHICS_PRESETS[activeGraphicsPreset].effectDensity);
      const shouldShowSpark=sparkIndex<sparkLimit&&stopped&&laserPulse>.22;
      const updateSpark=!spark.visible||sparkStride===1||(renderFrame+index+sparkIndex)%sparkStride===0;
      spark.visible=shouldShowSpark;
      if(!shouldShowSpark||!updateSpark)return;
      const sparkPhase=elapsed*18+index*3.7+sparkIndex*2.1;
      spark.position.set(repairDroneTarget.x+Math.cos(sparkPhase)*(.05+sparkIndex*.035),repairDroneTarget.y+.04+Math.sin(sparkPhase*1.3)*(.08+sparkIndex*.025),repairDroneTarget.z+Math.sin(sparkPhase)*(.05+sparkIndex*.035));
      spark.scale.setScalar(.018+laserPulse*.018);spark.rotation.y=sparkPhase;
    });
    pulseRepairDroneLights(drone,1+laserPulse*.7);
  });
  enemy.repairDroneSwarm.visible=repairProgress<1;
}

function beginCompanionRepairDroneReturn(enemy,elapsed){
  if(!enemy?.repairDroneSwarm||enemy.repairDroneReturnStartedAt!=null)return;
  const linkedMachine=tamingMachines[enemy.machineSlot];
  linkedMachine?.group.updateMatrixWorld(true);
  enemy.repairDroneSwarm.visible=true;enemy.repairDroneReturnStartedAt=elapsed;
  let coordinatedReturnDuration=0;
  enemy.repairDrones.forEach((drone,index)=>{
    drone.beam.visible=false;
    drone.contactGlow.visible=false;drone.contactRing.visible=false;drone.repairSparks.forEach((spark)=>{spark.visible=false;});
    drone.returnStartPosition=drone.group.position.clone();
    drone.returnTarget=new THREE.Vector3();
    drone.returnDockQuaternion=new THREE.Quaternion();
    if(linkedMachine?.droneDocks?.[index]){
      linkedMachine.droneDocks[index].droneModel.getWorldPosition(drone.returnTarget);
      linkedMachine.droneDocks[index].droneModel.getWorldQuaternion(drone.returnDockQuaternion);
    }else{
      drone.returnTarget.copy(drone.launchPosition);drone.returnDockQuaternion.identity();
    }
    drone.returnRoute=buildRepairDroneRoute(drone.returnStartPosition,drone.returnTarget);
    const distance=drone.returnRoute.totalLength;
    drone.previousFlightPosition.copy(drone.returnStartPosition);
    drone.returnDuration=THREE.MathUtils.clamp(distance/5.6,1.15,4.6);
    coordinatedReturnDuration=Math.max(coordinatedReturnDuration,drone.returnDuration);
  });
  // Keep the formation moving until every drone reaches its own dock. Previously
  // short routes finished early and those drones visibly froze while waiting.
  enemy.repairDrones.forEach((drone)=>{drone.returnDuration=coordinatedReturnDuration;});
  worldTone(enemy.group,520,.14,.045,"triangle");worldTone(enemy.group,260,.2,.04,"sawtooth",sfxBus,.07);
}

function updateReturningCompanionRepairDrones(enemy,delta,elapsed){
  if(!enemy?.repairDroneSwarm||enemy.repairDroneReturnStartedAt==null)return false;
  const returnAge=Math.max(0,elapsed-enemy.repairDroneReturnStartedAt);
  let allDocked=true;
  enemy.repairDrones.forEach((drone,index)=>{
    const droneVisible=index<GRAPHICS_PRESETS[activeGraphicsPreset].repairDrones;
    drone.group.visible=droneVisible;
    const linkedMachine=tamingMachines[enemy.machineSlot];
    if(linkedMachine?.droneDocks?.[index])linkedMachine.droneDocks[index].droneModel.visible=!droneVisible;
    const progress=Math.min(1,returnAge/drone.returnDuration);
    allDocked=allDocked&&progress>=1;
    setRepairDroneRoutePosition(drone.group.position,drone.returnStartPosition,drone.returnTarget,drone.returnRoute,progress);
    steerRepairDroneAlongFlight(drone,delta,-Math.sin(progress*Math.PI)*(.1-(index%2)*.2));
    const docking=THREE.MathUtils.smootherstep(THREE.MathUtils.clamp((progress-.76)/.24,0,1),0,1);
    if(docking>0)drone.group.quaternion.rotateTowards(drone.returnDockQuaternion,delta*(1.4+docking*5.2));
    const rotorSpeed=THREE.MathUtils.lerp(25,4,docking);
    drone.rotors.forEach((rotor,rotorIndex)=>{rotor.rotation.y+=delta*(rotorIndex?rotorSpeed:-rotorSpeed);});
    pulseRepairDroneLights(drone,1+.16*Math.sin(elapsed*13+index));
    drone.beam.visible=false;drone.contactGlow.visible=false;drone.contactRing.visible=false;drone.repairSparks.forEach((spark)=>{spark.visible=false;});
  });
  if(allDocked){
    removeCompanionRepairDrones(enemy);
    const linkedMachine=tamingMachines[enemy.machineSlot];
    worldTone(linkedMachine?.group||enemy.group,330,.1,.035,"square");worldTone(linkedMachine?.group||enemy.group,660,.12,.03,"sine",sfxBus,.06);
    return true;
  }
  return false;
}

function removeCompanionRepairDrones(enemy){
  if(!enemy?.repairDroneSwarm)return;
  const linkedMachine=tamingMachines[enemy.machineSlot];
  linkedMachine?.droneDocks?.forEach((dock)=>{dock.droneModel.visible=true;});
  enemy.repairDrones?.forEach((drone)=>{drone.beam.material.dispose();drone.contactMaterial.dispose();});
  scene.remove(enemy.repairDroneSwarm);enemy.repairDroneSwarm=null;enemy.repairDrones=null;enemy.repairDroneDeployStartedAt=null;enemy.repairDroneReturnStartedAt=null;
}

function damageTamedEnemy(enemy, amount, source) {
  if(!enemy?.tamed || clock.elapsedTime<(enemy.tamedStunnedUntil||0))return;
  if(tamedGodMode){statusEl.textContent=`Tamed God Mode protected ${enemy.type.name}`;return;}
  enemy.health=Math.max(0,enemy.health-amount);
  enemy.bodyMaterial.emissive.setHex(0x1677ff); enemy.bodyMaterial.emissiveIntensity=1.3;
  window.setTimeout(()=>{if(enemy.tamed)enemy.bodyMaterial.emissiveIntensity=.2;},90);
  if(enemy.health<=0){
    enemy.tamedRepairStartedAt=clock.elapsedTime;
    enemy.tamedStunnedUntil=enemy.tamedRepairStartedAt+20;
    enemy.group.rotation.z=(enemy.typeId===1||enemy.typeId===2||enemy.typeId===3)?0:1.15; enemy.steering.set(0,0,0);
    if(enemy.typeId===2||enemy.typeId===3){const stunnedDuration=getEnemyDefinition(enemy.typeId).animations.stunnedDuration||2.2;applyEnemyPose(enemy,{elapsed:clock.elapsedTime,stunnedProgress:0});enforceEnemyGraphicsDetail(enemy);}
    enemy.group.updateMatrixWorld(true);
    createCompanionRepairDrones(enemy);
    if(enemy.typeId===1){playEnemySound(enemy,"stunned");enemy.nextCrawlerStunnedSound=clock.elapsedTime+1.05;}
    if(enemy.typeId===1&&enemy.burrowState){enemy.burrowState=null;enemy.group.visible=true;enemy.group.position.y=0;removeScrapBurrowMarker(enemy);}
    worldTone(enemy.group,175,.32,.09,"sawtooth");worldTone(enemy.group,88,.45,.075,"square",sfxBus,.12);
    speakSquadAlert(`${enemy.type.name} is down. Repairs are underway.`);
    statusEl.textContent=`${enemy.type.name} downed - repairing for 20 seconds`;
  } else statusEl.textContent=`${source} hit companion ${enemy.type.name}`;
  updateSquadUI(clock.elapsedTime);
}

function nearestHostile(position) {
  let target=null,best=Infinity;
  for(const enemy of enemies){
    if(!enemy.alive||enemy.tamed||isScrapCrawlerUnderground(enemy))continue;
    const distance=enemy.group.position.distanceTo(position);
    if(distance<best){best=distance;target=enemy;}
  }
  return {target,distance:best};
}

function companionTransitTarget(position,target){
  const fromMain=position.z>-23.2;
  const fromAuxiliary=position.z<-29.4;
  const targetMain=target.z>-23.2;
  const targetAuxiliary=target.z<-29.4;
  if((fromMain&&targetAuxiliary)||(fromAuxiliary&&targetMain)){
    const bridgeX=Math.abs(position.x+8.25)+Math.abs(target.x+8.25)<Math.abs(position.x-8.25)+Math.abs(target.x-8.25)?-8.25:8.25;
    // Put the entrance waypoint beyond the region boundary. Previously the
    // main waypoint (-23.05) remained inside `fromMain` (> -23.2), and the
    // auxiliary waypoint (-29.25) remained inside `fromAuxiliary` (< -29.4).
    // The .2 stopping distance therefore let companions stop forever without
    // advancing to the bridge-crossing stage.
    return {x:bridgeX,z:fromMain?-23.55:-29.05};
  }
  if(!fromMain&&!fromAuxiliary)return {x:position.x<0?-8.25:8.25,z:targetAuxiliary?-30:-22.8};
  return target;
}

function moveCompanionToward(enemy, target, delta, stopDistance) {
  const travelTarget=companionTransitTarget(enemy.group.position,target);
  const crossing=travelTarget!==target;
  const dx=travelTarget.x-enemy.group.position.x,dz=travelTarget.z-enemy.group.position.z;
  const distance=Math.max(.01,Math.hypot(dx,dz));
  const elapsed=clock.elapsedTime;
  const movementLocked=elapsed<(enemy.stunnedUntil||0)||elapsed<(enemy.rootedUntil||0);
  const abilitySpeed=movementLocked?0:elapsed<(enemy.chargeUntil||0)?2.5:elapsed<(enemy.speedBoostUntil||0)?1.45:1;
  const desiredSpeed=distance>(crossing ? .2 : stopDistance)?enemy.speed*1.08*abilitySpeed:0;
  enemy.steering.x=THREE.MathUtils.damp(enemy.steering.x,dx/distance*desiredSpeed,6,delta);
  enemy.steering.z=THREE.MathUtils.damp(enemy.steering.z,dz/distance*desiredSpeed,6,delta);
  const radius=.32*enemy.type.scale;
  const nx=enemy.group.position.x+enemy.steering.x*delta;
  const nz=enemy.group.position.z+enemy.steering.z*delta;
  if(!enemyCollides(nx,enemy.group.position.z,radius))enemy.group.position.x=nx;else enemy.steering.x=0;
  if(!enemyCollides(enemy.group.position.x,nz,radius))enemy.group.position.z=nz;else enemy.steering.z=0;
  const yaw=Math.atan2(dx/distance,dz/distance);
  const difference=Math.atan2(Math.sin(yaw-enemy.group.rotation.y),Math.cos(yaw-enemy.group.rotation.y));
  enemy.group.rotation.y+=difference*Math.min(1,delta*10);
  return Math.hypot(enemy.steering.x,enemy.steering.z);
}

function updateTamedEnemy(enemy, delta, elapsed) {
  animateTamedAura(enemy,delta,elapsed);
  if(enemy.repairDroneReturnStartedAt!=null)updateReturningCompanionRepairDrones(enemy,delta,elapsed);
  if(enemy.typeId===1&&enemy.burrowState){updateScrapCrawlerBurrow(enemy,delta,elapsed);return;}
  if(elapsed<(enemy.tamedStunnedUntil||0)){
    updateCrawlerStunnedSound(enemy,elapsed);
    const repairProgress=THREE.MathUtils.clamp((elapsed-(enemy.tamedRepairStartedAt??elapsed))/20,0,1);
    enemy.health=enemy.maxHealth*repairProgress;
    if(enemy.typeId===1||enemy.typeId===2||enemy.typeId===3){const stunnedDuration=getEnemyDefinition(enemy.typeId).animations.stunnedDuration||2.2;applyEnemyPose(enemy,{elapsed,stunnedProgress:(elapsed%stunnedDuration)/stunnedDuration});enforceEnemyGraphicsDetail(enemy);}
    enemy.bodyMaterial.emissiveIntensity=.2+Math.sin(elapsed*8)*.08+repairProgress*.18;
    if(enemy.typeId===1){enemy.group.rotation.z=Math.sin(elapsed*7)*.012;enemy.group.position.y=Math.sin(elapsed*5)*.025;}
    else if(enemy.typeId!==2&&enemy.typeId!==3){enemy.group.rotation.z=1.15+Math.sin(elapsed*7)*.025;enemy.group.position.y=(enemy.flying?.25:0)+Math.sin(elapsed*5)*.025;}
    keepEnemyAboveArenaFloor(enemy);
    // Update the complete stunned pose before resolving animated anchors and
    // body-surface raycasts, eliminating the previous one-frame beam lag.
    enemy.group.updateMatrixWorld(true);
    updateCompanionRepairDrones(enemy,delta,elapsed,repairProgress);
    return;
  }
  if(enemy.tamedRepairStartedAt!=null){
    enemy.health=enemy.maxHealth;
    enemy.tamedRepairStartedAt=null;
    beginCompanionRepairDroneReturn(enemy,elapsed);
    enemy.group.rotation.z=0; enemy.group.position.y=enemy.flying?1.15:0;
    enemy.bodyMaterial.emissive.setHex(0x1677ff); enemy.bodyMaterial.emissiveIntensity=.2;
    playTamedRepairSound(enemy.group);
    speakSquadAlert(`${enemy.type.name} is repaired and back in the fight.`);
    statusEl.textContent=`${enemy.type.name} recovered and rejoined the fight`;
  }
  const nearest=nearestHostile(enemy.group.position);
  const shouldEngage=nearest.target && (squadMode==="attack" || nearest.distance<=10 || playerDistanceTo(nearest.target.group.position)<=10);
  let movementSpeed=0;
  if(shouldEngage){
    const target=nearest.target;
    enemy.abilityTarget=target;
    if(enemy.pendingStrikeAt&&elapsed>=enemy.pendingStrikeAt){
      if(combatTargetDistance(target,enemy.group.position)<3.2)damageCombatTarget(target,enemy.damage*1.25,enemy.typeId===18?"Tamed Shadow Strike":"Tamed Predator Strike",enemy);
      enemy.pendingStrikeAt=0;enemy.attackAnimation=1;
    }
    if(enemy.burstShots>0&&elapsed>=enemy.burstAt){
      const start=enemy.group.position.clone();start.y+=Math.max(.6,enemy.type.scale);
      const end=target.group.position.clone();end.y+=Math.max(.6,target.type.scale);
      createTracer(start,end,TAMED_ABILITY_COLOR);target.aggroTarget=enemy;target.aggroUntil=elapsed+6;damageEnemy(target,Math.max(4,Math.round(enemy.damage*.55)),"body");
      enemy.burstShots-=1;enemy.burstAt=elapsed+(enemy.typeId===15?.14:.25);
      if(enemy.burstShots===0&&enemy.crashAfterBurst){
        // Compatibility cleanup for an E02 spawned before Barrage was changed
        // from a false stun to a rooted firing recovery.
        enemy.rootedUntil=Math.max(enemy.rootedUntil||0,elapsed+.35);
        enemy.crashAfterBurst=false;
      }
    }
    if(elapsed>=enemy.abilityAt)activateSignatureAbility(enemy,elapsed,nearest.distance,target);
    if(enemy.typeId===1&&enemy.burrowState){updateScrapCrawlerBurrow(enemy,delta,elapsed);return;}
    const desiredRange=enemy.type.range>5?Math.min(7,enemy.type.range*.65):Math.max(.85,enemy.type.range*.8);
    movementSpeed=moveCompanionToward(enemy,target.group.position,delta,desiredRange);
    const distance=enemy.group.position.distanceTo(target.group.position);
    if(distance<=desiredRange+1&&elapsed>=enemy.tamedNextAttack&&!(enemy.burstShots>0)){
      enemy.attackAnimation=1; playEnemySound(enemy,"attack");
      const allyDamage=Math.max(5,Math.round(enemy.damage*.72));
      if(enemy.type.range>5){
        const start=enemy.group.position.clone(); start.y+=Math.max(.6,enemy.type.scale);
        const end=target.group.position.clone(); end.y+=Math.max(.6,target.type.scale);
        createTracer(start,end,TAMED_ABILITY_COLOR);
      }
      target.aggroTarget=enemy;target.aggroUntil=elapsed+6;damageEnemy(target,allyDamage,"body");
      enemy.tamedNextAttack=elapsed+Math.max(.55,enemy.type.cooldown);
    }
  }else{
    const slot=enemy.followSlot||0;
    const angle=camera.rotation.y+Math.PI+(slot-2)*.38;
    const followDistance=2.2+Math.floor(slot/2)*.7;
    const followTarget=new THREE.Vector3(camera.position.x+Math.sin(angle)*followDistance,0,camera.position.z+Math.cos(angle)*followDistance);
    movementSpeed=moveCompanionToward(enemy,followTarget,delta,1);
  }
  updateEnemyAnimation(enemy,delta,elapsed,movementSpeed);
}

function updateCapturableEnemy(enemy, delta, elapsed) {
  enemy.captureTimeRemaining=Math.max(0,(enemy.captureTimeRemaining??CAPTURABLE_LIFETIME)-delta);
  if(enemy.typeId===1||enemy.typeId===2||enemy.typeId===3){
    updateCrawlerStunnedSound(enemy,elapsed);
    const stunnedDuration=getEnemyDefinition(enemy.typeId).animations.stunnedDuration||2.2;
    applyEnemyPose(enemy,{elapsed,stunnedProgress:(elapsed%stunnedDuration)/stunnedDuration});
    enforceEnemyGraphicsDetail(enemy);
    if(enemy.typeId===1)enemy.group.rotation.z=Math.sin(elapsed*8)*.012;
  }else enemy.group.rotation.z=THREE.MathUtils.damp(enemy.group.rotation.z,.92,5,delta);
  keepEnemyAboveArenaFloor(enemy);
  if(enemy.captureMarker){
    enemy.captureMarker.rotation.z+=delta*2.2;
    const pulse=1+Math.sin(elapsed*5+enemy.seed)*.12;
    enemy.captureMarker.scale.setScalar(.72*pulse);
  }
  if(enemy.captureLabel){
    const distance=playerDistanceTo(enemy.group.position);
    enemy.captureLabel.position.copy(enemy.group.position);
    enemy.captureLabel.position.y+=Math.max(1.55,enemy.type.scale*2.05)+Math.sin(elapsed*3+enemy.seed)*.08;
    enemy.captureLabel.visible=gameplayActive()&&!isMobileDevice&&distance<=6.5;
    enemy.captureLabel.material.opacity=.82+Math.sin(elapsed*4+enemy.seed)*.16;
    if(enemy.captureArrow){
      enemy.captureArrow.position.copy(enemy.group.position);
      enemy.captureArrow.position.y+=Math.max(2.05,enemy.type.scale*2.35)+Math.sin(elapsed*4+enemy.seed)*.18;
      enemy.captureArrow.visible=gameplayActive()&&distance>6.5&&distance<24;
      const arrowPulse=.68+Math.sin(elapsed*5+enemy.seed)*.08;enemy.captureArrow.scale.set(arrowPulse,arrowPulse,1);
      enemy.captureArrow.material.opacity=.72+Math.sin(elapsed*5+enemy.seed)*.24;
    }
  }
  if(enemy.typeId!==1&&enemy.typeId!==2&&enemy.typeId!==3)enemy.parts.legs.forEach((leg,index)=>{leg.rotation.x=leg.userData.baseRotation.x+Math.sin(elapsed*7+index)*.05;});
}

function updateEnemies(delta, elapsed) {
  hostileCrowdCount=0;
  for(const unit of enemies)if(unit.alive&&!unit.tamed&&!unit.dying&&!unit.capturable)hostileCrowdCount+=1;
  navRefresh -= delta;
  if (navRefresh <= 0) {
    const playerCellIndex = navIndex(worldToNav(camera.position.x), worldToNav(camera.position.z));
    if (playerCellIndex !== navTargetIndex) rebuildFlowField();
    navRefresh = GRAPHICS_PRESETS[activeGraphicsPreset].navInterval;
  }
  const deadToRemove = [];
  for (const enemy of enemies) {
    if (gameOver || missionComplete) break;
    if (enemy.dying) {
      hideHostileTracking(enemy);
      if (updateDyingEnemy(enemy, delta)) deadToRemove.push(enemy);
      continue;
    }
    if(enemy.capturable){hideHostileTracking(enemy);updateCapturableEnemy(enemy,delta,elapsed);continue;}
    if(enemy.tamed){hideHostileTracking(enemy);updateTamedEnemy(enemy,delta,elapsed);continue;}
    if (!enemy.alive){hideHostileTracking(enemy);continue;}
    updateHostileTracking(enemy,elapsed);
    if (enemy.typeId === 1 && updateScrapCrawlerBurrow(enemy, delta, elapsed)) continue;
    const playerDistance = playerDistanceTo(enemy.group.position);
    // Hostiles choose the physically closest valid target. A companion that
    // damaged this enemy can gain aggro feedback, but never distance priority.
    let companionTarget=null,companionDistance=playerDistance;
    for(const ally of tamedEnemies){
      if(!ally.alive||elapsed<(ally.tamedStunnedUntil||0)||isScrapCrawlerUnderground(ally))continue;
      const candidateDistance=combatTargetDistance(ally,enemy.group.position);
      if(candidateDistance<companionDistance){companionTarget=ally;companionDistance=candidateDistance;}
    }
    const targetPosition=companionTarget?companionTarget.group.position:camera.position;
    const dx = targetPosition.x - enemy.group.position.x;
    const dz = targetPosition.z - enemy.group.position.z;
    const distance = Math.max(.001, Math.hypot(dx, dz));
    const dirX = dx / distance;
    const dirZ = dz / distance;
    const style = enemy.type.style;

    if (style === "cloak") enemy.bodyMaterial.opacity = elapsed < (enemy.cloakUntil || 0) ? .1 : .3 + Math.abs(Math.sin(elapsed * 1.7 + enemy.seed)) * .28;
    if (enemy.pendingStrikeAt && elapsed >= enemy.pendingStrikeAt) {
      if(combatTargetDistance(enemy.abilityTarget,enemy.group.position)<3.2)damageCombatTarget(enemy.abilityTarget,enemy.damage*1.25,enemy.typeId===18?"Shadow Strike":"Predator Strike",enemy);
      enemy.attackAnimation = 1;
      enemy.pendingStrikeAt = 0;
    }
    if (enemy.burstShots > 0 && elapsed >= enemy.burstAt) {
      if(enemy.abilityTarget?.tamed){
        const start=enemy.group.position.clone();start.y+=Math.max(.6,enemy.type.scale);
        const end=enemy.abilityTarget.group.position.clone();end.y+=Math.max(.6,enemy.abilityTarget.type.scale);
        createTracer(start,end);damageTamedEnemy(enemy.abilityTarget,enemy.damage,enemy.type.name);
      }else fireEnemyProjectile(enemy,false);
      enemy.attackAnimation = 1;
      enemy.burstShots -= 1;
      enemy.burstAt = elapsed + (enemy.typeId === 15 ? .14 : .25);
      if (enemy.burstShots === 0 && enemy.crashAfterBurst) {
        // Do not invoke the shared stunned/knockdown pose after E02's Barrage.
        enemy.rootedUntil = Math.max(enemy.rootedUntil || 0, elapsed + .35);
        enemy.crashAfterBurst = false;
      }
    }
    if (elapsed >= enemy.abilityAt) activateSignatureAbility(enemy,elapsed,companionTarget?distance:playerDistance,companionTarget);
    if (enemy.typeId === 1 && enemy.burrowState) {
      updateScrapCrawlerBurrow(enemy, delta, elapsed);
      continue;
    }

    const ranged = enemy.type.range > 5;
    const hasSight = enemyHasLineOfSight(enemy, distance, elapsed, targetPosition);
    let moveSign = distance > enemy.type.range * (ranged ? .76 : .92) ? 1 : 0;
    if (ranged && !hasSight) moveSign = 1;
    if (moveSign > 0 && (hasSight || companionTarget)) navDirection.set(dirX, 0, dirZ);
    else if (moveSign > 0) getWaypointDirection(enemy, navDirection);
    else navDirection.set(0, 0, 0);
    const movementLocked=elapsed<(enemy.stunnedUntil||0)||elapsed<(enemy.rootedUntil||0);
    const abilitySpeed = movementLocked ? 0 : elapsed < (enemy.chargeUntil || 0) ? 2.5 : elapsed < (enemy.speedBoostUntil || 0) ? 1.45 : 1;
    const stepX = navDirection.x * enemy.speed * abilitySpeed * moveSign;
    const stepZ = navDirection.z * enemy.speed * abilitySpeed * moveSign;
    enemy.steering.x = THREE.MathUtils.damp(enemy.steering.x, stepX, 5, delta);
    enemy.steering.z = THREE.MathUtils.damp(enemy.steering.z, stepZ, 5, delta);
    const radius = .36 * enemy.type.scale;
    const previousX = enemy.group.position.x;
    const previousZ = enemy.group.position.z;
    const nextX = previousX + enemy.steering.x * delta;
    if (!enemyCollides(nextX, enemy.group.position.z, radius)) enemy.group.position.x = nextX;
    else { enemy.steering.x = 0; enemy.pathVersion = -1; }
    const nextZ = previousZ + enemy.steering.z * delta;
    if (!enemyCollides(enemy.group.position.x, nextZ, radius)) enemy.group.position.z = nextZ;
    else { enemy.steering.z = 0; enemy.pathVersion = -1; }

    const movedX = enemy.group.position.x - previousX;
    const movedZ = enemy.group.position.z - previousZ;
    const movementSpeed = Math.hypot(movedX, movedZ) / Math.max(delta, .001);
    const targetYaw = Math.atan2(dirX, dirZ);
    const yawDifference = Math.atan2(Math.sin(targetYaw - enemy.group.rotation.y), Math.cos(targetYaw - enemy.group.rotation.y));
    enemy.group.rotation.y += yawDifference * Math.min(1, delta * (style === "assassin" ? 14 : 9));
    if (distance <= enemy.type.range && hasSight && elapsed >= enemy.nextAttack && !(enemy.burstShots > 0)) {
      enemy.attackAnimation = 1;
      playEnemySound(enemy, "attack");
      if (ranged) {
        if(companionTarget){
          const start=enemy.group.position.clone();start.y+=Math.max(.6,enemy.type.scale);
          const end=companionTarget.group.position.clone();end.y+=Math.max(.6,companionTarget.type.scale);
          createTracer(start,end); damageTamedEnemy(companionTarget,enemy.damage,enemy.type.name);
        }else fireEnemyProjectile(enemy, style === "homing" || style === "boss");
        if (style === "burst" || style === "heavy") enemy.nextAttack = elapsed + enemy.type.cooldown * .62;
        else enemy.nextAttack = elapsed + enemy.type.cooldown;
      } else {
        if(companionTarget)damageTamedEnemy(companionTarget,enemy.damage,enemy.type.name);
        else damagePlayer(enemy.damage, enemy.type.name);
        if (!companionTarget && style === "leaper") {
          slowedUntil = performance.now() + 1600;
          statusEl.textContent = "Shock field - movement slowed";
        }
        if (!companionTarget && style === "flame") {
          window.setTimeout(() => damagePlayer(3, "Burn"), 350);
          window.setTimeout(() => damagePlayer(3, "Burn"), 700);
        }
        enemy.nextAttack = elapsed + enemy.type.cooldown;
      }
      if (style === "boss") {
        const phase = enemy.health / enemy.maxHealth < .34 ? .55 : enemy.health / enemy.maxHealth < .67 ? .75 : 1;
        enemy.nextAttack = elapsed + enemy.type.cooldown * phase;
      }
    }
    updateEnemyAnimation(enemy, delta, elapsed, movementSpeed);
  }
  deadToRemove.forEach((enemy) => {
    scene.remove(enemy.group);
    const index = enemies.indexOf(enemy);
    if (index >= 0) enemies.splice(index, 1);
    disposeEnemyResources(enemy);
  });
}

function updateOnlyEnemyDeaths(delta) {
  const expired = [];
  enemies.forEach((enemy) => {
    if (enemy.dying && updateDyingEnemy(enemy, delta)) expired.push(enemy);
  });
  expired.forEach((enemy) => {
    scene.remove(enemy.group);
    const index = enemies.indexOf(enemy);
    if (index >= 0) enemies.splice(index, 1);
    disposeEnemyResources(enemy);
  });
}

function removeProjectile(index) {
  scene.remove(enemyProjectiles[index].mesh);
  enemyProjectiles.splice(index, 1);
}

function updateProjectiles(delta) {
  for (let i = enemyProjectiles.length - 1; i >= 0; i -= 1) {
    const projectile = enemyProjectiles[i];
    projectile.life -= delta;
    if (projectile.homing) {
      const desired = new THREE.Vector3(camera.position.x, PLAYER.eyeHeight * .75, camera.position.z)
        .sub(projectile.mesh.position).normalize();
      projectile.direction.lerp(desired, Math.min(1, delta * 1.2)).normalize();
    }
    projectile.mesh.position.addScaledVector(projectile.direction, projectile.speed * delta);
    const dx = projectile.mesh.position.x - camera.position.x;
    const dy = projectile.mesh.position.y - camera.position.y;
    const dz = projectile.mesh.position.z - camera.position.z;
    if (dx * dx + dy * dy + dz * dz < .5) {
      damagePlayer(projectile.damage, "Projectile");
      removeProjectile(i);
    } else if (projectile.life <= 0 || enemyCollides(projectile.mesh.position.x, projectile.mesh.position.z, .08)) {
      removeProjectile(i);
    }
  }
}

function damageEnemy(enemy, amount, hitPart,playerShot=false) {
  if (!enemy?.alive||isScrapCrawlerUnderground(enemy)) return;
  if (coop?.isClient() && playerShot && enemy.netId) {
    // Forward hit to the Host so every player damages the same enemy.
    enemy.bodyMaterial.emissiveIntensity = 1.4;
    window.setTimeout(() => { if (enemy.alive) enemy.bodyMaterial.emissiveIntensity = .12; }, 70);
    if (!enemy.hurtSoundAt || performance.now() > enemy.hurtSoundAt) {
      playEnemySound(enemy, "hurt");
      enemy.hurtSoundAt = performance.now() + 120;
    }
    coop.broadcast({ type: "enemy-hit", netId: enemy.netId, damage: amount, hitPart: hitPart || "body" });
    return;
  }
  let actualDamage = amount;
  if(oneHitMode&&playerShot)actualDamage=Math.max(enemy.health,enemy.maxHealth);
  else{
    if (hitPart === "head") actualDamage *= 2;
    if (enemy.type.style === "shield" && hitPart !== "head") actualDamage *= .35;
  }
  enemy.health -= actualDamage;
  enemy.bodyMaterial.emissiveIntensity = 1.4;
  window.setTimeout(() => { if (enemy.alive) enemy.bodyMaterial.emissiveIntensity = .12; }, 70);
  if (!enemy.hurtSoundAt || performance.now() > enemy.hurtSoundAt) {
    playEnemySound(enemy, "hurt");
    enemy.hurtSoundAt = performance.now() + 120;
  }
  statusEl.textContent = `${enemy.type.name} ${Math.max(0, Math.ceil(enemy.health))}/${enemy.maxHealth}`;
  if (enemy.health <= 0) killEnemy(enemy, playerShot && hitPart === "head");
}

function disposeEnemyResources(enemy) {
  removeCompanionRepairDrones(enemy);
  removeCaptureLabel(enemy);
  if(enemy.hostileArrow){scene.remove(enemy.hostileArrow);enemy.hostileArrow.material.dispose();enemy.hostileArrow=null;}
  const sharedGeometries = new Set([
    enemyBodyGeometry, enemyHeadGeometry, enemyEyeGeometry, enemyShieldGeometry,
    unitBoxGeometry, unitSphereGeometry, unitCylinderGeometry, unitConeGeometry, unitTorusGeometry,
    unitCapsuleGeometry, unitDiamondGeometry,
  ]);
  const disposedMaterials = new Set();
  enemy.group.traverse((child) => {
    if (!child.isMesh) return;
    if (child.geometry && !child.userData.hostileTrackingShell && !sharedGeometries.has(child.geometry)) child.geometry.dispose();
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach((entry) => {
      if (entry && !disposedMaterials.has(entry)) {
        entry.dispose();
        disposedMaterials.add(entry);
      }
    });
  });
}

function enemyKillCredits(enemy) {
  const base = 10 + enemy.typeId * 4 + (enemy.typeId >= 15 ? 20 : 0);
  const bossBonus = enemy.typeId === 20 ? 190 : 0;
  return Math.round((base + bossBonus) * (enemy.elite ? 2 : 1));
}

function awardCredits(amount, label = "") {
  const value = Math.max(0, Math.round(Number(amount) || 0));
  if (!value) return;
  runCredits += value;
  if (runCreditsEl) runCreditsEl.textContent = `$${runCredits.toLocaleString()}`;
  if (!creditsPopupsEl) return;
  const popup = document.createElement("span");
  popup.textContent = label ? `+$${value.toLocaleString()} ${label}` : `+$${value.toLocaleString()}`;
  popup.style.setProperty("--points-shift", `${(Math.random() - .5) * 12}px`);
  popup.style.top = `${Math.min(creditsPopupsEl.childElementCount, 4) * 13}px`;
  creditsPopupsEl.appendChild(popup);
  window.setTimeout(() => popup.remove(), 1100);
}

function killEnemy(enemy, isHeadshot = false) {
  if (!enemy.alive || enemy.tamed) return;
  runKills += 1;
  const earnedPoints=Math.round((100 + enemy.typeId * 35 + currentWave * 12) * (enemy.elite ? 2 : 1));
  runPoints += earnedPoints;
  markRunScoreDirty();
  runPointsEl.textContent=runPoints.toLocaleString();
  showPointsAward(earnedPoints);
  const killCash = enemyKillCredits(enemy);
  awardCredits(killCash);
  if (isHeadshot) awardCredits(10, "HS");
  if (coop?.isHost() && enemy.netId) {
    coop.broadcast({
      type: "enemy-killed",
      netId: enemy.netId,
      typeId: enemy.typeId,
      elite: Boolean(enemy.elite),
      points: earnedPoints,
      cash: killCash,
    });
  }
  hideHostileTracking(enemy);
  if (enemy.typeId === 1) {
    enemy.group.visible = true;
    enemy.group.position.y = Math.max(0, enemy.group.position.y);
    enemy.group.rotation.x = 0;
    enemy.group.rotation.z = 0;
    enemy.burrowState = null;
    removeScrapBurrowMarker(enemy);
  }
  removeEnemyFromHitMeshes(enemy);
  if(Math.random()<.2)spawnNanoCell(enemy.group.position);
  if(Math.random()<.25){
    makeEnemyCapturable(enemy);
  }else{
    enemy.alive=false; enemy.dying=true; enemy.deathTime=0;
    const explosiveDeath=enemy.typeId===3||enemy.explodesOnDeath;
    playEnemySound(enemy,explosiveDeath?"explosion":"death",explosiveDeath?1.65:1);
    if (enemy.explodesOnDeath) {
      // The damaging radius remains exactly aligned with the visible indicator.
      createAbilityEffect("radiation-blast", enemy.group.position, { color: abilityColor[3], radius: 2.6, life: .45 });
      if (playerDistanceTo(enemy.group.position) < 2.6) damagePlayer(enemy.damage * 1.5, "Radiation Blast");
    }
  }
  updateEnemyCount();
  if (waveActive && livingHostiles().length===0 && spawnQueue.length === 0) completeWave();
}

function showPointsAward(points){
  if(!pointsPopupsEl)return;
  const popup=document.createElement("span");
  popup.textContent=`+${points.toLocaleString()} PTS`;
  popup.style.setProperty("--points-shift",`${(Math.random()-.5)*12}px`);
  popup.style.top=`${Math.min(pointsPopupsEl.childElementCount,4)*13}px`;
  pointsPopupsEl.appendChild(popup);
  window.setTimeout(()=>popup.remove(),1000);
}

function completeWave() {
  waveActive = false;
  clearAbilityEffects();
  const waveBonus = 50 + currentWave * 25;
  awardCredits(waveBonus, "WAVE");
  if (currentWave >= MAX_WAVES) {
    nextWaveAt=performance.now()+30000;
    statusEl.textContent=`Final wave cleared (+$${waveBonus.toLocaleString()}) - 30 seconds to recover and process a robot`;
    clearTimeout(nextWaveTimer);
    nextWaveTimer=window.setTimeout(()=>finishGame(true),30000);
    return;
  }
  let reward = `Wave cleared (+$${waveBonus.toLocaleString()})`;
  if (currentWave % 5 === 0) {
    playerHealth = Math.min(PLAYER.maxHealth, playerHealth + 30);
    ammo = MAGAZINE_CAPACITY;
    ammoEl.textContent = String(MAGAZINE_CAPACITY);
    updateHealthHud();
    reward = `Wave cleared (+$${waveBonus.toLocaleString()}) - health and ammo restored`;
  }
  statusEl.textContent = `${reward}. Next wave in 6 seconds`;
  tone(440, .15, .08, "sine");
  tone(660, .22, .06, "sine", sfxBus, .12);
  clearTimeout(nextWaveTimer);
  nextWaveAt=performance.now()+10000;
  nextWaveTimer = window.setTimeout(() => beginWave(currentWave + 1), 10000);
}

function finishGame(won) {
  gameOver = !won;
  missionComplete = won;
  waveActive = false;
  nextWaveAt=0;
  spawnQueue = [];
  clearAbilityEffects();
  clearTimeout(nextWaveTimer);
  resultLabelEl.textContent = won ? "MISSION COMPLETE" : "SUIT FAILURE";
  resultTitleEl.innerHTML = won ? "OUTPOST<br><span>RESTORED</span>" : "WAVE<br><span>FAILED</span>";
  resultCopyEl.textContent = won
    ? `You survived all 50 waves with ${runPoints.toLocaleString()} points and $${runCredits.toLocaleString()} earned.`
    : `You reached wave ${currentWave} with ${runPoints.toLocaleString()} points and $${runCredits.toLocaleString()} earned. Recalibrate and try again.`;
  const isGuestRun = !window.neonAuth?.user;
  document.querySelector("#result-guest-note")?.classList.toggle("hidden", !isGuestRun);
  document.querySelector("#result-signin-button")?.classList.toggle("hidden", !isGuestRun);
  submitRunScore();
  if(!won){
    firingHeld=false;aimingHeld=false;keys.clear();reloading=false;reloadHand.visible=false;
    deathAnimationActive=true;deathAnimationStartedAt=performance.now();deathStartY=camera.position.y;deathStartRotation.copy(camera.rotation);
    damageFlashEl.classList.remove("hit","shield-hit");damageFlashEl.classList.add("fatal-hit");
    playPlayerDeathSound();
  }
  window.setTimeout(() => mobilePlaying ? leaveMobileGame() : controls.unlock(), won?250:1750);
}

function currentRunScorePayload(){
  if(!window.neonAuth?.user||currentWave<1||runPoints<1)return null;
  return {name:window.neonAuth.user.username,score:runPoints,wave:currentWave,kills:runKills};
}

function markRunScoreDirty(){
  scoreSaveDirty=true;
}

async function submitRunScore({force=false}={}) {
  const payload=currentRunScorePayload();
  if(!payload)return;
  const snapshot=JSON.stringify(payload);
  if(snapshot===lastSubmittedScoreSnapshot){scoreSaveDirty=false;return;}
  if(!force&&!scoreSaveDirty)return;
  if(scoreSubmissionRequest){
    await scoreSubmissionRequest;
    return submitRunScore({force});
  }
  const generation=runScoreGeneration;
  scoreSaveDirty=false;
  scoreSubmissionRequest=(async()=>{
    try {
      const response = await fetch("/api/leaderboard", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: snapshot,
      });
      if (!response.ok) throw new Error(`Score submission failed (${response.status}).`);
      if(generation===runScoreGeneration)lastSubmittedScoreSnapshot=snapshot;
      window.dispatchEvent(new CustomEvent("neon-score-submitted"));
    } catch (error) {
      if(generation===runScoreGeneration)scoreSaveDirty=true;
      console.error("Unable to submit run score", error);
    } finally {
      scoreSubmissionRequest=null;
    }
  })();
  return scoreSubmissionRequest;
}

function submitRunScoreBeacon(){
  const payload=currentRunScorePayload();
  if(!payload)return;
  const snapshot=JSON.stringify(payload);
  if(!scoreSaveDirty&&snapshot===lastSubmittedScoreSnapshot)return;
  const body=new Blob([snapshot],{type:"application/json"});
  if(navigator.sendBeacon?.("/api/leaderboard",body)){
    lastSubmittedScoreSnapshot=snapshot;scoreSaveDirty=false;return;
  }
  fetch("/api/leaderboard",{
    method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:snapshot,keepalive:true,
  }).catch(()=>{});
}

function updatePlayerDeathAnimation(){
  if(!deathAnimationActive)return;
  const progress=THREE.MathUtils.clamp((performance.now()-deathAnimationStartedAt)/1500,0,1);
  const fall=1-Math.pow(1-progress,3);
  const impact=Math.sin(Math.min(1,progress/.72)*Math.PI)*.025;
  camera.position.y=THREE.MathUtils.lerp(deathStartY,.46,fall)-impact;
  camera.rotation.x=THREE.MathUtils.lerp(deathStartRotation.x,.32,fall);
  camera.rotation.y=deathStartRotation.y;
  camera.rotation.z=THREE.MathUtils.lerp(deathStartRotation.z,1.02,fall);
  gun.position.x=THREE.MathUtils.lerp(.48,.82,fall);
  gun.position.y=THREE.MathUtils.lerp(-.4,-1.28,fall);
  gun.position.z=THREE.MathUtils.lerp(-.78,-.48,fall);
  gun.rotation.x=THREE.MathUtils.lerp(0,.55,fall);
  gun.rotation.z=THREE.MathUtils.lerp(0,.72,fall);
}

function collides(x, z) {
  if (!insidePlayableArea(x,z,PLAYER.radius)) return true;
  return obstacles.some((box) =>
    camera.position.y - PLAYER.eyeHeight < box.height &&
    x + PLAYER.radius > box.minX && x - PLAYER.radius < box.maxX &&
    z + PLAYER.radius > box.minZ && z - PLAYER.radius < box.maxZ
  );
}

function movePlayer(delta) {
  const inputX = THREE.MathUtils.clamp(Number(keys.has("KeyD")) - Number(keys.has("KeyA")) + mobileMove.x, -1, 1);
  const inputZ = THREE.MathUtils.clamp(Number(keys.has("KeyW")) - Number(keys.has("KeyS")) + mobileMove.z, -1, 1);
  const sprinting = (keys.has("ShiftLeft") || keys.has("ShiftRight")) && inputZ > 0 && performance.now() >= sprintDisabledUntil;
  const slowMultiplier = godSpeedMode?1:(performance.now() < slowedUntil ? .58 : 1);
  const testingSpeedMultiplier=godSpeedMode?3:1;
  const radiationRushMultiplier=clock.elapsedTime<playerRadiationRushUntil?1.45:1;
  const speed = (sprinting ? PLAYER.sprint : PLAYER.walk) * slowMultiplier * testingSpeedMultiplier * radiationRushMultiplier;
  speedLines.classList.toggle("active", (sprinting||godSpeedMode||radiationRushMultiplier>1) && gameplayActive()&&(Math.abs(inputX)+Math.abs(inputZ)>.05));

  if(noClipMode){
    camera.getWorldDirection(forward).normalize();
    right.crossVectors(forward,camera.up).normalize();
    const verticalInput=Number(keys.has("Space"))-Number(keys.has("ControlLeft")||keys.has("ControlRight"));
    moveDirection.set(0,0,0).addScaledVector(forward,inputZ).addScaledVector(right,inputX);
    moveDirection.y+=verticalInput;
    if(moveDirection.lengthSq()>0)camera.position.addScaledVector(moveDirection.normalize(),speed*delta);
    velocity.y=0;
    canJump=true;
    return;
  }

  camera.getWorldDirection(forward);
  forward.y = 0;
  forward.normalize();
  right.crossVectors(forward, camera.up).normalize();
  moveDirection.set(0, 0, 0).addScaledVector(forward, inputZ).addScaledVector(right, inputX);
  if (moveDirection.lengthSq() > 0) moveDirection.normalize().multiplyScalar(speed * delta);

  const nextX = camera.position.x + moveDirection.x;
  if (!collides(nextX, camera.position.z)) camera.position.x = nextX;
  const nextZ = camera.position.z + moveDirection.z;
  if (!collides(camera.position.x, nextZ)) camera.position.z = nextZ;

  velocity.y -= 20 * delta;
  camera.position.y += velocity.y * delta;
  if (camera.position.y <= PLAYER.eyeHeight) {
    camera.position.y = PLAYER.eyeHeight;
    velocity.y = 0;
    canJump = true;
  }
}

function resetGame({ clearMapSelection = false } = {}) {
  clearTimeout(nextWaveTimer);
  nextWaveTimer = undefined;
  matchStarted = false;
  if (clearMapSelection) soloMapSelected = false;
  beachDayTime = 165;
  if (activeMapId === "beach") updateBeachDayNightCycle(0);
  runScoreGeneration+=1;
  scoreSaveDirty=false;
  lastSubmittedScoreSnapshot="";
  resetMachineTransport(true);
  for(const machine of tamingMachines){
    machine.broken=machine.repairCost>0;
    machine.brokenOverlay.visible=machine.broken;
    machine.brokenLabel.visible=false;
    machine.removeButton.visible=!machine.broken;
  }
  enemies.forEach((enemy) => {
    scene.remove(enemy.group);
    disposeEnemyResources(enemy);
  });
  enemies.length = 0;
  tamedEnemies.length = 0;
  renderSquadUI();
  enemyHitMeshes.length = 0;
  for (let i = enemyProjectiles.length - 1; i >= 0; i -= 1) removeProjectile(i);
  clearAbilityEffects();
  clearNanoCells();
  spawnQueue = [];
  waveSelectEl.value = "1";
  currentWave = 0;
  runPoints = 0;
  runCredits = 0;
  runKills = 0;
  activeWeaponSlot = 0;
  secondaryWeapon = null;
  primaryAmmo = MAGAZINE_CAPACITY;
  secondaryAmmo = 0;
  runPointsEl.textContent="0";
  if (runCreditsEl) runCreditsEl.textContent = "$0";
  pointsPopupsEl.replaceChildren();
  creditsPopupsEl?.replaceChildren();
  if (slotMachine) {
    slotMachine.rolling = false;
    slotMachine.lastWonWeapon = null;
    clearSlotMachineDisplay();
    updateSlotMachineScreen("READY", "$1,500 PER ROLL", "5% LEGENDARY · 15% EPIC", "#ffd76a");
  }
  waveActive = false;
  introActive = false;
  introCompletedThisRun = false;
  const resetVisorEl = document.querySelector(".helmet-visor");
  if (resetVisorEl) resetVisorEl.style.opacity = thirdPersonMode ? "0" : "";
  syncWeaponHud();
  introducedEnemyTypes.clear();
  enemyIntroQueue.length = 0;
  finishEnemyIntro(false);
  waveStartedAt=0;
  nextWaveAt=0;
  missionComplete = false;
  gameOver = false;
  deathAnimationActive=false;damageFlashEl.classList.remove("fatal-hit");
  playerHealth = PLAYER.maxHealth;
  nanoShield=NANO_SHIELD_MAX;
  resetPlayerDamageFeedback();
  lastPlayerDamageAt=Number.NEGATIVE_INFINITY;
  scoreEl.textContent = "0";
  statusEl.textContent = "Prepare for wave 1";
  camera.position.set(0, PLAYER.eyeHeight, 18);
  camera.rotation.set(0, 0, 0);
  velocity.set(0, 0, 0);
  ammo = MAGAZINE_CAPACITY;
  ammoEl.textContent = String(MAGAZINE_CAPACITY);
  reloading = false;
  slowedUntil = 0;
  sprintDisabledUntil = 0;
  playerRadiationRushUntil = 0;
  updateHealthHud();
  updateEnemyCount();
  updateMenuState();
}

function clearCurrentCombat() {
  clearTimeout(nextWaveTimer);
  resetMachineTransport(false);
  nextWaveTimer = undefined;
  waveActive = false;
  spawnQueue = [];
  const retainedCompanions=enemies.filter((enemy)=>enemy.tamed);
  enemies.filter((enemy)=>!enemy.tamed).forEach((enemy) => {
    enemy.alive = false;
    scene.remove(enemy.group);
    disposeEnemyResources(enemy);
  });
  enemies.length = 0;
  enemies.push(...retainedCompanions);
  enemyHitMeshes.length = 0;
  for (let i = enemyProjectiles.length - 1; i >= 0; i -= 1) removeProjectile(i);
  clearAbilityEffects();
  clearNanoCells();
  updateEnemyCount();
}

function setGodMode(enabled) {
  if (enabled && !["admin", "owner"].includes(window.neonAuth?.user?.role)) return;
  godMode = Boolean(enabled);
  updateTestingToggle(godModeButtonEl,godModeStateEl,godMode);
  if (godMode) {
    playerHealth = PLAYER.maxHealth;
    nanoShield=NANO_SHIELD_MAX;
    resetPlayerDamageFeedback();
    updateHealthHud();
  }
  updateTestingIndicator();
  statusEl.textContent = godMode ? "God Mode enabled - damage immunity active" : "God Mode disabled";
}

function testingAccessAllowed(){return ["admin","owner"].includes(window.neonAuth?.user?.role);}

function updateTestingToggle(button,state,enabled){
  button?.classList.toggle("active",enabled);
  button?.setAttribute("aria-pressed",String(enabled));
  if(state)state.textContent=enabled?"ON":"OFF";
}

function updateTestingIndicator(){
  const enabled=[];
  if(godMode)enabled.push("GOD");
  if(noClipMode)enabled.push("NO CLIP");
  if(noReloadMode)enabled.push("NO RELOAD");
  if(godSpeedMode)enabled.push("3X SPEED");
  if(oneHitMode)enabled.push("ONE HIT");
  if(tamedGodMode)enabled.push("TAMED GOD");
  godModeIndicatorEl.textContent=enabled.length?`TEST // ${enabled.join(" · ")}`:"";
  godModeIndicatorEl.classList.toggle("hidden",enabled.length===0);
}

function setNoClipMode(enabled){
  if(enabled&&!testingAccessAllowed())return;
  noClipMode=Boolean(enabled);
  velocity.y=0;canJump=true;
  if(!noClipMode){
    const overlapsObstacle=obstacles.some((box)=>camera.position.x+PLAYER.radius>box.minX&&camera.position.x-PLAYER.radius<box.maxX&&camera.position.z+PLAYER.radius>box.minZ&&camera.position.z-PLAYER.radius<box.maxZ);
    if(!insidePlayableArea(camera.position.x,camera.position.z,PLAYER.radius)||overlapsObstacle)camera.position.set(0,PLAYER.eyeHeight,18);
    else camera.position.y=Math.max(PLAYER.eyeHeight,camera.position.y);
  }
  updateTestingToggle(noClipButtonEl,noClipStateEl,noClipMode);
  updateTestingIndicator();
  statusEl.textContent=noClipMode?"No Clip enabled - WASD fly, Space up, Ctrl down":"No Clip disabled - collision restored";
}

function setNoReloadMode(enabled){
  if(enabled&&!testingAccessAllowed())return;
  noReloadMode=Boolean(enabled);
  if(noReloadMode){
    ammo=MAGAZINE_CAPACITY;ammoEl.textContent=String(ammo);reloading=false;reloadHand.visible=false;gunMagazine.visible=true;
  }
  updateTestingToggle(noReloadButtonEl,noReloadStateEl,noReloadMode);
  updateTestingIndicator();
  updateAmmoWarning();
  statusEl.textContent=noReloadMode?"No Reload enabled - magazine stays full":"No Reload disabled";
}

function setGodSpeedMode(enabled){
  if(enabled&&!testingAccessAllowed())return;
  godSpeedMode=Boolean(enabled);
  updateTestingToggle(godSpeedButtonEl,godSpeedStateEl,godSpeedMode);
  updateTestingIndicator();
  statusEl.textContent=godSpeedMode?"God Speed enabled - movement increased to 3X":"God Speed disabled";
}

function setOneHitMode(enabled){
  if(enabled&&!testingAccessAllowed())return;
  oneHitMode=Boolean(enabled);
  updateTestingToggle(oneHitButtonEl,oneHitStateEl,oneHitMode);
  updateTestingIndicator();
  statusEl.textContent=oneHitMode?"One Hit enabled - player shots eliminate targets":"One Hit disabled";
}

function setTamedGodMode(enabled){
  if(enabled&&!testingAccessAllowed())return;
  tamedGodMode=Boolean(enabled);
  if(tamedGodMode){
    tamedEnemies.forEach((enemy)=>{
      enemy.health=enemy.maxHealth;enemy.tamedStunnedUntil=0;enemy.tamedRepairStartedAt=null;
      enemy.group.rotation.z=0;enemy.group.position.y=0;enemy.steering.set(0,0,0);
      removeCompanionRepairDrones(enemy);
      applyEnemyPose(enemy,{elapsed:clock.elapsedTime});
      enforceEnemyGraphicsDetail(enemy);
    });
    updateSquadUI(clock.elapsedTime);
  }
  updateTestingToggle(tamedGodButtonEl,tamedGodStateEl,tamedGodMode);
  updateTestingIndicator();
  statusEl.textContent=tamedGodMode?"Tamed God Mode enabled - companions cannot be downed":"Tamed God Mode disabled";
}

function disableTestingModes(){
  setGodMode(false);setNoClipMode(false);setNoReloadMode(false);setGodSpeedMode(false);setOneHitMode(false);setTamedGodMode(false);
}

function changeWaveLevel() {
  if (!["admin", "owner"].includes(window.neonAuth?.user?.role)) return;
  const selectedWave = THREE.MathUtils.clamp(Number.parseInt(waveSelectEl.value, 10) || 1, 1, MAX_WAVES);
  initAudio();
  clearCurrentCombat();
  missionComplete = false;
  gameOver = false;
  deathAnimationActive=false;damageFlashEl.classList.remove("fatal-hit");
  playerHealth = PLAYER.maxHealth;
  nanoShield=NANO_SHIELD_MAX;
  resetPlayerDamageFeedback();
  lastPlayerDamageAt=Number.NEGATIVE_INFINITY;
  ammo = MAGAZINE_CAPACITY;
  ammoEl.textContent = String(MAGAZINE_CAPACITY);
  reloading = false;
  slowedUntil = 0;
  sprintDisabledUntil = 0;
  playerRadiationRushUntil = 0;
  completeScreen.classList.add("hidden");
  updateHealthHud();
  beginWave(selectedWave);
  startGameInput();
}

for (let waveNumber = 1; waveNumber <= MAX_WAVES; waveNumber += 1) {
  const option = document.createElement("option");
  option.value = String(waveNumber);
  option.textContent = `Wave ${waveNumber}`;
  waveSelectEl.append(option);
}
waveSelectEl.value = "1";
godModeButtonEl.addEventListener("click", () => {
  if (["admin", "owner"].includes(window.neonAuth?.user?.role)) setGodMode(!godMode);
});
noClipButtonEl.addEventListener("click",()=>setNoClipMode(!noClipMode));
noReloadButtonEl.addEventListener("click",()=>setNoReloadMode(!noReloadMode));
godSpeedButtonEl.addEventListener("click",()=>setGodSpeedMode(!godSpeedMode));
oneHitButtonEl.addEventListener("click",()=>setOneHitMode(!oneHitMode));
tamedGodButtonEl.addEventListener("click",()=>setTamedGodMode(!tamedGodMode));
grantCashButtonEl?.addEventListener("click", () => {
  if (!testingAccessAllowed()) return;
  initAudio();
  awardCredits(1_000_000, "ADMIN");
  tone(660, .1, .08, "triangle");
  tone(880, .14, .08, "triangle", sfxBus, .08);
  statusEl.textContent = "Admin cheat: granted +$1,000,000 cash";
});
changeWaveButtonEl.addEventListener("click", () => {
  if (["admin", "owner"].includes(window.neonAuth?.user?.role)) changeWaveLevel();
});
volumeButtonEl.addEventListener("click",toggleMasterVolume);
volumeRangeEl.addEventListener("input",()=>{initAudio();setMasterVolume(Number(volumeRangeEl.value)/100);});
voiceButtonEl.addEventListener("click",()=>setSquadVoiceEnabled(!squadVoiceEnabled));
if("speechSynthesis" in window){chooseSquadVoice();window.speechSynthesis.addEventListener("voiceschanged",chooseSquadVoice);}
updateMasterVolumeUI();

function isMatchInProgress() {
  return matchStarted && !missionComplete && !gameOver;
}

function showGameplayUI() {
  matchStarted = true;
  document.body.classList.add("play-mode");
  menu.classList.add("hidden");
  completeScreen.classList.add("hidden");
  hud.classList.remove("hidden");
  squadPanelEl.classList.remove("hidden");
  updateMenuState();
  clock.getDelta();
  if (currentWave === 0 && !waveActive && !introActive && !introCompletedThisRun) {
    clearTimeout(nextWaveTimer);
    if (coop?.isClient()) {
      // Client joins slightly to the side of Host so both players immediately see each other!
      introCompletedThisRun = true;
      camera.position.set(2.2, PLAYER.eyeHeight, 18);
      statusEl.textContent = "CO-OP CONNECTED — SYNCING WITH HOST";
    } else {
      startIntroCinematic();
    }
  }
}

function updateMenuState(){
  const resumable = isMatchInProgress();
  const inCoop = Boolean(coop?.isActive?.());
  const mapLocked = resumable || inCoop;
  const canReset = resumable && !coop?.isClient?.();
  restartButtonEl.classList.toggle("hidden", !canReset);
  playButtonLabelEl.textContent = resumable ? "RESUME GAME" : "PLAY SOLO";
  const canPlay = resumable || soloMapSelected;
  if (playButtonEl) {
    playButtonEl.disabled = !canPlay;
    playButtonEl.title = canPlay ? "" : "Select a map above first";
  }
  soloMapPickerEl?.classList.toggle("locked", mapLocked);
  document.querySelectorAll("#solo-map-picker .map-chip").forEach((chip) => {
    const selected = (soloMapSelected || mapLocked) && chip.dataset.map === activeMapId;
    chip.classList.toggle("active", selected);
    chip.setAttribute("aria-pressed", String(selected));
    chip.disabled = mapLocked;
  });
}

function setMenuSettingsOpen(open){
  menuSecondaryEl?.classList.toggle("settings-open",open);
  settingsButtonEl?.classList.toggle("active",open);
  settingsButtonEl?.setAttribute("aria-pressed",String(open));
  if(open){
    updateNetworkEstimate();
    measureServerPing();
  }
}

settingsButtonEl?.addEventListener("click",()=>setMenuSettingsOpen(!menuSecondaryEl?.classList.contains("settings-open")));
settingsCloseButtonEl?.addEventListener("click",()=>setMenuSettingsOpen(false));
refreshPingButtonEl?.addEventListener("click",measureServerPing);

function enterMobileGame() {
  mobilePlaying = true;
  document.body.classList.add("mobile-play");
  showGameplayUI();
}

function leaveMobileGame() {
  mobilePlaying = false;
  firingHeld = false;
  joystickPointerId = null;
  lookPointerId = null;
  mobileMove.x = 0;
  mobileMove.z = 0;
  mobileJoystickThumbEl.style.transform = "translate(-50%, -50%)";
  keys.clear();
  document.body.classList.remove("play-mode", "mobile-play");
  speedLines.classList.remove("active");
  hud.classList.add("hidden");
  squadPanelEl.classList.add("hidden");
  if (missionComplete || gameOver) completeScreen.classList.remove("hidden");
  else {updateMenuState();menu.classList.remove("hidden");}
}

function startGameInput() {
  if (isMobileDevice) enterMobileGame();
  else controls.lock();
}

playButtonEl?.addEventListener("click", () => {
  if (!isMatchInProgress() && !soloMapSelected) return;
  initAudio();
  startGameInput();
});
restartButtonEl.addEventListener("click",async()=>{
  initAudio();
  await Promise.race([
    submitRunScore({force:true}),
    new Promise((resolve)=>window.setTimeout(resolve,900)),
  ]);
  completeScreen.classList.add("hidden");
  resetGame({ clearMapSelection: true });
  menu.classList.remove("hidden");
});
document.querySelector("#again-button").addEventListener("click", () => {
  completeScreen.classList.add("hidden");
  resetGame({ clearMapSelection: false });
  startGameInput();
});
updateMenuState();

window.addEventListener("pagehide",submitRunScoreBeacon);

controls.addEventListener("lock", () => {
  showGameplayUI();
});

controls.addEventListener("unlock", () => {
  document.body.classList.remove("play-mode");
  firingHeld=false;
  keys.clear();
  speedLines.classList.remove("active");
  hud.classList.add("hidden");
  squadPanelEl.classList.add("hidden");
  if (missionComplete || gameOver) completeScreen.classList.remove("hidden");
  else {updateMenuState();menu.classList.remove("hidden");}
});

window.addEventListener("keydown", (event) => {
  keys.add(event.code);
  if (event.code === "Space" && canJump && gameplayActive()&&!noClipMode) {
    velocity.y = PLAYER.jump;
    canJump = false;
  }
  if (event.code === "KeyR") reload();
  if (event.code === "KeyM" && !event.repeat) toggleMusic();
  if (event.code === "KeyG" && !event.repeat && ["admin", "owner"].includes(window.neonAuth?.user?.role)) setGodMode(!godMode);
  if (event.code === "KeyE" && !event.repeat) captureNearestEnemy();
  if (event.code === "KeyF" && !event.repeat) takeSlotMachineWeapon();
  if ((event.code === "Digit1" || event.code === "Numpad1") && !event.repeat) switchWeapon();
  if (event.code === "Tab" && (introActive || enemyIntroActive) && !event.repeat) {
    event.preventDefault();
    if (introActive) finishIntroCinematic();
    else finishEnemyIntro();
    return;
  }
  if ((event.code === "Space" || event.code === "Enter") && (introActive || enemyIntroActive) && !event.repeat) {
    if (introActive) finishIntroCinematic();
    else finishEnemyIntro();
    return;
  }
  if (event.code === "KeyV" && !event.repeat) toggleMasterVolume();
  if (event.code === "KeyC" && !event.repeat && gameplayActive()) toggleThirdPersonCamera();
  if (event.code === "Minus" || event.code === "NumpadSubtract") {initAudio();setMasterVolume(masterVolume-.05);}
  if (event.code === "Equal" || event.code === "NumpadAdd") {initAudio();setMasterVolume(masterVolume+.05);}
});
window.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => {keys.clear();firingHeld=false;aimingHeld=false;});
window.addEventListener("neon-auth-changed", (event) => {
  if (!["admin", "owner"].includes(event.detail?.role)&&(godMode||noClipMode||noReloadMode||godSpeedMode||oneHitMode||tamedGodMode))disableTestingModes();
});
window.addEventListener("contextmenu", (event) => {
  if (controls.isLocked) event.preventDefault();
});
window.addEventListener("mousedown", (event) => {
  if (event.target.closest?.("#squad-panel") || !controls.isLocked) return;
  if (event.button === 0) { firingHeld = true; shoot(); }
  else if (event.button === 2) { aimingHeld = true; }
});
window.addEventListener("mouseup", (event) => {
  if (event.button === 0) firingHeld = false;
  else if (event.button === 2) aimingHeld = false;
});

function updateMobileJoystick(event) {
  const rect = mobileJoystickEl.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const maxRadius = rect.width * .32;
  let dx = event.clientX - centerX;
  let dy = event.clientY - centerY;
  const distance = Math.hypot(dx, dy);
  if (distance > maxRadius) {
    dx = dx / distance * maxRadius;
    dy = dy / distance * maxRadius;
  }
  mobileMove.x = dx / maxRadius;
  mobileMove.z = -dy / maxRadius;
  mobileJoystickThumbEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
}

function releaseMobileJoystick(event) {
  if (event.pointerId !== joystickPointerId) return;
  joystickPointerId = null;
  mobileMove.x = 0;
  mobileMove.z = 0;
  mobileJoystickThumbEl.style.transform = "translate(-50%, -50%)";
}

mobileJoystickEl.addEventListener("pointerdown", (event) => {
  if (!mobilePlaying || joystickPointerId !== null) return;
  event.preventDefault();
  joystickPointerId = event.pointerId;
  mobileJoystickEl.setPointerCapture(event.pointerId);
  updateMobileJoystick(event);
});
mobileJoystickEl.addEventListener("pointermove", (event) => {
  if (event.pointerId === joystickPointerId) updateMobileJoystick(event);
});
mobileJoystickEl.addEventListener("pointerup", releaseMobileJoystick);
mobileJoystickEl.addEventListener("pointercancel", releaseMobileJoystick);

mobileLookZoneEl.addEventListener("pointerdown", (event) => {
  if (!mobilePlaying || lookPointerId !== null) return;
  event.preventDefault();
  lookPointerId = event.pointerId;
  lastLookX = event.clientX;
  lastLookY = event.clientY;
  mobileLookZoneEl.setPointerCapture(event.pointerId);
});
mobileLookZoneEl.addEventListener("pointermove", (event) => {
  if (event.pointerId !== lookPointerId) return;
  event.preventDefault();
  const dx = event.clientX - lastLookX;
  const dy = event.clientY - lastLookY;
  lastLookX = event.clientX;
  lastLookY = event.clientY;
  camera.rotation.y -= dx * .0042;
  camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x - dy * .0036, -1.32, 1.32);
});
const releaseMobileLook = (event) => {
  if (event.pointerId === lookPointerId) lookPointerId = null;
};
mobileLookZoneEl.addEventListener("pointerup", releaseMobileLook);
mobileLookZoneEl.addEventListener("pointercancel", releaseMobileLook);

mobileFireEl.addEventListener("pointerdown", (event) => {
  if (!mobilePlaying) return;
  event.preventDefault();
  event.stopPropagation();
  firingHeld = true;
  mobileFireEl.classList.add("pressed");
  shoot();
});
const releaseMobileFire = (event) => {
  event.preventDefault();
  firingHeld = false;
  mobileFireEl.classList.remove("pressed");
};
mobileFireEl.addEventListener("pointerup", releaseMobileFire);
mobileFireEl.addEventListener("pointercancel", releaseMobileFire);
mobileFireEl.addEventListener("pointerleave", releaseMobileFire);
mobileReloadEl.addEventListener("pointerdown", (event) => { event.preventDefault(); reload(); });
mobileInteractEl.addEventListener("pointerdown", (event) => { event.preventDefault(); captureNearestEnemy(); });
mobileJumpEl.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  if (mobilePlaying && canJump) { velocity.y = PLAYER.jump; canJump = false; }
});
mobileAttackEl.addEventListener("pointerdown", (event) => { event.preventDefault(); setSquadMode("attack"); });
mobileProtectEl.addEventListener("pointerdown", (event) => { event.preventDefault(); setSquadMode("protect"); });
mobilePauseEl.addEventListener("pointerdown", (event) => { event.preventDefault(); leaveMobileGame(); });
mobileControlsEl.addEventListener("contextmenu", (event) => event.preventDefault());

if (isMobileDevice) {
  const reloadHint = ammoWarningEl.querySelector("span");
  if (reloadHint) reloadHint.textContent = "TAP RELOAD";
}

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderScale=targetRenderScale();
  renderer.setPixelRatio(renderScale);
  renderer.setSize(window.innerWidth, window.innerHeight);
  updateGraphicsReadout();
});

function reloadPhase(value,start,end){
  const progress=THREE.MathUtils.clamp((value-start)/(end-start),0,1);
  return progress*progress*(3-2*progress);
}

function reloadDurationForWeapon(weapon = activeWeapon()) {
  const durations = {
    "solaris-railgun": 1.85,
    "void-scatter": 1.65,
    "hyperion-smg": 1.0,
    "cryo-carbine": 1.45,
    "volt-burst": 1.25,
    "striker-dmr": 1.6,
    "scout-pistol": .9,
    "vector-repeater": 1.05,
    "scrap-shotgun": 1.55,
    "trench-rifle": 1.35,
  };
  return durations[weapon?.id] || RELOAD_DURATION;
}

function updateReloadAnimation(){
  gunMagazine.position.set(0,-.16,-.015);gunMagazine.rotation.set(.08,0,0);gunMagazine.visible=true;
  chargingHandle.position.set(.13,.12,.04);
  reloadHand.visible=false;
  // Reset any secondary reload/action sub-parts every frame so switching guns never leaves parts offset.
  for (const [wid, model] of secondaryGunModels.entries()) {
    const rp = model?.userData?.reloadPart;
    const ap = model?.userData?.actionPart;
    if (rp) {
      rp.position.set(0, 0, 0);
      rp.rotation.set(0, 0, 0);
      rp.visible = wid !== "scrap-shotgun";
    }
    if (ap) {
      ap.position.set(0, 0, 0);
      ap.rotation.set(0, 0, 0);
    }
  }
  if(!reloading)return {drop:0,tilt:0,pitch:0,roll:0,slideZ:0,sideX:0};

  const weapon = activeWeapon();
  const usingSecondary = activeWeaponSlot === 1 && secondaryWeapon;
  const duration = reloadDurationForWeapon(weapon);
  const progress = THREE.MathUtils.clamp((performance.now() - reloadStartedAt) / (duration * 1000), 0, 1);

  if (usingSecondary) {
    const id = weapon.id;
    const model = secondaryGunModels.get(id);
    const rp = model?.userData?.reloadPart;
    const ap = model?.userData?.actionPart;
    let drop = 0, tilt = 0, pitch = 0, roll = 0, slideZ = 0, sideX = 0;
    const dip = Math.sin(Math.min(1, progress) * Math.PI);
    const hold = progress < .85 ? reloadPhase(progress, 0, .14) : 1 - reloadPhase(progress, .85, 1);
    const eject = progress < .36 ? reloadPhase(progress, .14, .36) : 1;
    const insert = reloadPhase(progress, .48, .7);
    const magOff = progress < .36 ? eject : progress < .48 ? 1 : 1 - insert;
    const lockKick = progress > .72 ? Math.sin(reloadPhase(progress, .72, .92) * Math.PI) : 0;

    if (id === "solaris-railgun") {
      // Twin accelerator rails slide forward open, spent solar core drops out, fresh core slams in, rails snap shut!
      const railsOpen = progress < .12 ? 0 : progress < .75 ? Math.sin(reloadPhase(progress, .12, .75) * Math.PI) : 0;
      drop = hold * 1.15;
      pitch = -.26 * hold + .18 * lockKick;
      roll = .28 * hold;
      sideX = -.06 * hold;
      slideZ = .12 * lockKick;
      if (ap) ap.position.z = -.18 * Math.min(1, railsOpen * 1.4);
      if (rp) {
        rp.visible = !(progress >= .36 && progress < .48);
        rp.position.set(0, .22 * magOff, .06 * magOff);
        rp.rotation.x = -.35 * magOff;
      }
      if (progress >= .1 && progress < .72) {
        reloadHand.visible = true;
        const h = progress < .36 ? reloadPhase(progress, .1, .36) : 1 - reloadPhase(progress, .46, .72);
        reloadHand.position.set(.28 - .12 * h, -.55 + .22 * (1 - h), -.78);
        reloadHand.rotation.set(-.3, .1, -.25);
      }
    } else if (id === "void-scatter") {
      // Roll gun right to expose under-slung rotary plasma drum, drop empty drum, slam fresh drum, rack side bolt!
      drop = hold * 1.1 - .2 * lockKick;
      roll = .72 * hold;
      pitch = .14 * hold;
      sideX = -.09 * hold;
      slideZ = .08 * lockKick;
      if (rp) {
        rp.visible = !(progress >= .36 && progress < .48);
        rp.position.set(-.18 * magOff, -.28 * magOff, 0);
        rp.rotation.z = .8 * magOff;
      }
      if (ap) ap.position.z = .12 * lockKick;
      if (progress >= .08 && progress < .92) {
        reloadHand.visible = true;
        if (progress < .72) {
          reloadHand.position.set(.24 - .16 * magOff, -.74 - .18 * magOff, -.72);
          reloadHand.rotation.set(-.2, .12, -.45 + .2 * magOff);
        } else {
          reloadHand.position.set(.52, -.42, -.62 + .12 * lockKick);
          reloadHand.rotation.set(-.45, -.1, -.2);
        }
      }
    } else if (id === "hyperion-smg") {
      // Snappy bullpup twin-side-mag flick + quick bolt slap
      drop = dip * .75;
      roll = -.44 * Math.sin(progress * Math.PI * 2);
      pitch = .2 * dip;
      slideZ = .06 * lockKick;
      if (rp) {
        rp.visible = !(progress >= .35 && progress < .47);
        rp.position.set(0, -.26 * magOff, .06 * magOff);
        rp.rotation.x = .3 * magOff;
      }
      if (ap) ap.position.z = .09 * lockKick;
      if (progress >= .1 && progress < .88) {
        reloadHand.visible = true;
        reloadHand.position.set(.28 - .14 * magOff, -.65 - .16 * magOff, -.68 + .1 * lockKick);
        reloadHand.rotation.set(-.25, .1, -.35);
      }
    } else if (id === "cryo-carbine") {
      // Cant gun left so pressurized frost canister is centered -> unscrew & slide out old canister -> lock fresh tank!
      drop = hold * .82;
      roll = -.62 * hold;
      pitch = -.12 * dip;
      sideX = .06 * hold;
      slideZ = .09 * lockKick;
      if (rp) {
        rp.visible = !(progress >= .36 && progress < .48);
        rp.position.set(-.22 * magOff, -.08 * magOff, -.12 * magOff);
        rp.rotation.z = .9 * magOff;
      }
      if (ap) ap.position.z = .1 * lockKick;
      if (progress >= .1 && progress < .9) {
        reloadHand.visible = true;
        reloadHand.position.set(.18 - .22 * magOff, -.58 - .12 * magOff, -.74 + .1 * lockKick);
        reloadHand.rotation.set(-.3, .15, -.15 - .4 * magOff);
      }
    } else if (id === "volt-burst") {
      // High-cant mag eject + upward slap + left-side charging handle rack
      drop = hold * .72;
      pitch = .28 * Math.sin(reloadPhase(progress, .08, .55) * Math.PI) - .12 * lockKick;
      roll = .42 * hold;
      slideZ = .09 * lockKick;
      if (rp) {
        rp.visible = !(progress >= .36 && progress < .48);
        rp.position.set(-.1 * magOff, -.26 * magOff, .05 * magOff);
        rp.rotation.z = .35 * magOff;
      }
      if (ap) ap.position.z = .11 * lockKick;
      if (progress >= .08 && progress < .9) {
        reloadHand.visible = true;
        reloadHand.position.set(.28 - .12 * magOff, -.66 - .18 * magOff, -.72 + .12 * lockKick);
        reloadHand.rotation.set(-.28, .08, -.32);
      }
    } else if (id === "striker-dmr") {
      // Precision sniper cant -> drop box mag -> insert fresh mag -> lift & pull sniper bolt back & forward!
      drop = hold * .78;
      tilt = hold * .95;
      roll = .38 * hold;
      pitch = -.08 * hold + .12 * lockKick;
      slideZ = .14 * lockKick;
      if (rp) {
        rp.visible = !(progress >= .36 && progress < .48);
        rp.position.set(-.08 * magOff, -.24 * magOff, .04 * magOff);
        rp.rotation.x = .2 * magOff;
      }
      if (ap && progress >= .7) {
        const boltPhase = reloadPhase(progress, .7, .94);
        const lift = Math.sin(boltPhase * Math.PI);
        ap.rotation.z = -.55 * Math.min(1, lift * 1.6);
        ap.position.z = .14 * lift;
      }
      if (progress >= .08 && progress < .93) {
        reloadHand.visible = true;
        if (progress < .7) {
          reloadHand.position.set(.3 - .12 * magOff, -.68 - .18 * magOff, -.72);
          reloadHand.rotation.set(-.24, .1, -.36);
        } else {
          reloadHand.position.set(.54, -.36, -.6 + .16 * lockKick);
          reloadHand.rotation.set(-.52, -.12, -.22);
        }
      }
    } else if (id === "scout-pistol") {
      // Fast tactical speed-reload: snap upright, eject pistol mag, slam fresh mag up, rack stainless slide back!
      drop = dip * .85;
      pitch = .42 * dip;
      roll = .26 * Math.sin(progress * Math.PI);
      slideZ = .08 * lockKick;
      if (rp) {
        rp.visible = !(progress >= .35 && progress < .47);
        rp.position.set(0, -.28 * magOff, .1 * magOff);
      }
      if (ap) ap.position.z = .11 * lockKick;
      if (progress >= .08 && progress < .92) {
        reloadHand.visible = true;
        if (progress < .7) {
          reloadHand.position.set(.32 - .08 * magOff, -.64 - .2 * magOff, -.62);
          reloadHand.rotation.set(-.3, .1, -.3);
        } else {
          reloadHand.position.set(.38, -.38, -.68 + .13 * lockKick);
          reloadHand.rotation.set(-.45, -.1, -.28);
        }
      }
    } else if (id === "vector-repeater") {
      // Tight CQB inward cant: drop angled stick mag, slam fresh mag up, slap side charging handle!
      drop = hold * .85 - .15 * lockKick;
      roll = .48 * hold;
      pitch = .14 * hold;
      sideX = -.05 * hold;
      slideZ = .07 * lockKick;
      if (rp) {
        rp.visible = !(progress >= .36 && progress < .48);
        rp.position.set(0, -.28 * magOff, .06 * magOff);
      }
      if (ap) ap.position.z = .1 * lockKick;
      if (progress >= .08 && progress < .9) {
        reloadHand.visible = true;
        reloadHand.position.set(.26 - .1 * magOff, -.68 - .18 * magOff, -.74 + .12 * lockKick);
        reloadHand.rotation.set(-.25, .1, -.34);
      }
    } else if (id === "scrap-shotgun") {
      // Tip muzzle down, feed 3 live shells upward into the receiver one-by-one, then rack ribbed pump back & forth!
      const shellFeed = progress > .16 && progress < .68 ? ((progress - .16) / .52) * 3 % 1 : 0;
      const feedBump = progress > .16 && progress < .68 ? Math.sin(shellFeed * Math.PI) : 0;
      const rack = progress > .72 && progress < .95 ? Math.sin(reloadPhase(progress, .72, .95) * Math.PI) : 0;
      drop = hold * .88 - feedBump * .18;
      pitch = -.26 * hold + feedBump * .12 + rack * .16;
      roll = -.36 * hold;
      slideZ = .14 * rack;
      if (rp) {
        rp.visible = progress > .16 && progress < .68;
        rp.position.set(-.04 * (1 - feedBump), -.14 * (1 - feedBump), 0);
      }
      if (ap) ap.position.z = .16 * rack;
      if (progress >= .12 && progress < .94) {
        reloadHand.visible = true;
        if (progress < .7) {
          reloadHand.position.set(.28, -.78 + .22 * feedBump, -.68);
          reloadHand.rotation.set(-.22 + .18 * feedBump, .12, -.35);
        } else {
          reloadHand.position.set(.32, -.56, -.96 + .18 * rack);
          reloadHand.rotation.set(-.38, .05, -.2);
        }
      }
    } else {
      // trench-rifle: classic AK/space-rifle rock-and-lock mag + crisp charging handle pull!
      const rock = progress > .45 && progress < .72 ? Math.sin(reloadPhase(progress, .45, .72) * Math.PI) : 0;
      drop = hold * .88;
      roll = .44 * hold;
      pitch = -.16 * rock + .1 * lockKick;
      slideZ = .12 * lockKick;
      sideX = -.05 * hold;
      if (rp) {
        rp.visible = !(progress >= .36 && progress < .48);
        rp.position.set(-.06 * magOff, -.26 * magOff, .06 * magOff);
        rp.rotation.x = -.42 * magOff;
      }
      if (ap) ap.position.z = .13 * lockKick;
      if (progress >= .08 && progress < .92) {
        reloadHand.visible = true;
        if (progress < .72) {
          reloadHand.position.set(.32 - .1 * magOff, -.68 - .18 * magOff, -.74);
          reloadHand.rotation.set(-.26 + .2 * rock, .1, -.36);
        } else {
          reloadHand.position.set(.52, -.36, -.64 + .15 * lockKick);
          reloadHand.rotation.set(-.48, -.1, -.22);
        }
      }
    }

    if (reloadSoundStage < 2 && progress >= .2) { reloadSoundStage = 2; playReloadSound(1, weapon); statusEl.textContent = `Reloading ${weapon.name}`; }
    if (reloadSoundStage < 3 && progress >= .55) { reloadSoundStage = 3; playReloadSound(2, weapon); statusEl.textContent = `Reloading ${weapon.name} - magazine seated`; }
    if (reloadSoundStage < 4 && progress >= .75) { reloadSoundStage = 4; playReloadSound(3, weapon); statusEl.textContent = `Reloading ${weapon.name} - cycling action`; }
    if (progress >= 1) {
      const maxMag = activeMagCapacity();
      ammo = maxMag;
      secondaryAmmo = ammo;
      ammoEl.textContent = String(ammo);
      reloading = false;
      reloadHand.visible = false;
      playReloadSound(4, weapon);
      statusEl.textContent = `${weapon.name} ready`;
      syncWeaponHud();
      return { drop: 0, tilt: 0, pitch: 0, roll: 0, slideZ: 0, sideX: 0 };
    }
    return { drop, tilt, pitch, roll, slideZ, sideX };
  }

  const lower=progress<.86?reloadPhase(progress,0,.13):1-reloadPhase(progress,.86,1);
  let magazineOffset=0;
  if(progress>=.15&&progress<.36)magazineOffset=reloadPhase(progress,.15,.36);
  else if(progress>=.36&&progress<.52){magazineOffset=1;gunMagazine.visible=false;}
  else if(progress>=.52&&progress<.72)magazineOffset=1-reloadPhase(progress,.52,.72);
  gunMagazine.position.x=-.12*magazineOffset;
  gunMagazine.position.y=-.16-.27*magazineOffset;
  gunMagazine.position.z=-.015+.1*magazineOffset;
  gunMagazine.rotation.set(.08,0,.38*magazineOffset);

  // Reach from the lower-left, grip and remove the old cell.
  if(progress>=.035&&progress<.39){
    reloadHand.visible=true;
    const reach=reloadPhase(progress,.035,.14);
    const remove=reloadPhase(progress,.15,.36);
    reloadHand.position.set(
      THREE.MathUtils.lerp(-.48,.34,reach)-.08*remove,
      THREE.MathUtils.lerp(-.72,-.58,reach)-.27*remove,
      THREE.MathUtils.lerp(-.58,-.73,reach)+.09*remove
    );
    reloadHand.rotation.set(-.25+.2*reach,.12,-.5+.38*reach+.18*remove);
  // Bring a fresh magazine up from below and firmly seat it.
  }else if(progress>=.45&&progress<.75){
    reloadHand.visible=true;
    const enter=reloadPhase(progress,.45,.54);
    const insert=reloadPhase(progress,.52,.72);
    reloadHand.position.set(
      THREE.MathUtils.lerp(-.05,.25,enter)+.1*insert,
      THREE.MathUtils.lerp(-.84,-.82,enter)+.24*insert,
      THREE.MathUtils.lerp(-.6,-.64,enter)-.1*insert
    );
    reloadHand.rotation.set(-.2+.14*insert,.08,-.3+.2*insert);
  // Move to the upper receiver, pull the charging handle and release it.
  }else if(progress>=.72&&progress<.96){
    reloadHand.visible=true;
    const reachHandle=reloadPhase(progress,.72,.8);
    const rack=Math.sin(reloadPhase(progress,.79,.93)*Math.PI);
    reloadHand.position.set(
      THREE.MathUtils.lerp(.35,.57,reachHandle),
      THREE.MathUtils.lerp(-.58,-.32,reachHandle),
      THREE.MathUtils.lerp(-.74,-.69,reachHandle)+.16*rack
    );
    reloadHand.rotation.set(-.5*reachHandle,-.12,-.1-.25*reachHandle);
  }
  if(progress>=.73&&progress<.9){
    const charge=Math.sin(reloadPhase(progress,.73,.9)*Math.PI);
    chargingHandle.position.z=.04+.19*charge;
  }

  if(reloadSoundStage<2&&progress>=.2){reloadSoundStage=2;playReloadSound(1, weapon);statusEl.textContent="Reloading - ejecting magazine";}
  if(reloadSoundStage<3&&progress>=.55){reloadSoundStage=3;playReloadSound(2, weapon);statusEl.textContent="Reloading - magazine seated";}
  if(reloadSoundStage<4&&progress>=.75){reloadSoundStage=4;playReloadSound(3, weapon);statusEl.textContent="Reloading - charging pulse rifle";}
  if(progress>=1){
    const maxMag = activeMagCapacity();
    ammo=maxMag;
    if(activeWeaponSlot===0)primaryAmmo=ammo;else secondaryAmmo=ammo;
    ammoEl.textContent=String(ammo);reloading=false;
    gunMagazine.visible=true;reloadHand.visible=false;chargingHandle.position.set(.13,.12,.04);
    playReloadSound(4, weapon);statusEl.textContent="Weapon ready";
    syncWeaponHud();
    return {drop:0,tilt:0,pitch:0,roll:0,slideZ:0,sideX:0};
  }
  return {drop:lower,tilt:lower,pitch:0,roll:0,slideZ:0,sideX:0};
}

function updateGunDisplay(){
  const weapon = activeWeapon();
  const state=`${weapon.id}:${ammo}:${reloading?1:0}`;
  if(state===gunDisplayState)return;
  gunDisplayState=state;
  const context=gunDisplayCanvas.getContext("2d");
  const lowAmmo = ammo <= Math.ceil(weapon.mag * .25);
  context.clearRect(0,0,gunDisplayCanvas.width,gunDisplayCanvas.height);
  context.fillStyle="rgba(2,12,18,.94)";context.fillRect(2,2,252,92);
  context.strokeStyle=lowAmmo?"#ff4057":weapon.hex;context.lineWidth=5;context.strokeRect(4.5,4.5,247,87);
  context.fillStyle=lowAmmo?"#ff5268":weapon.hex;context.font="900 45px monospace";context.textAlign="left";context.fillText(String(ammo).padStart(2,"0"),18,59);
  context.font="800 13px monospace";context.textAlign="right";context.fillText(reloading?"RECHARGE":weapon.name.slice(0,14).toUpperCase(),238,34);
  context.fillStyle="rgba(220,245,245,.55)";context.font="700 12px monospace";context.fillText(`${weapon.mag} CELL MAG`,238,60);
  for(let bar=0;bar<8;bar+=1){context.fillStyle=bar<Math.ceil(ammo/(weapon.mag/8))?(lowAmmo?"#ff4057":weapon.hex):"#183139";context.fillRect(112+bar*16,72,11,6);}
  gunDisplayTexture.needsUpdate=true;
}

function updateWeapon(delta, elapsed) {
  recoil = THREE.MathUtils.damp(recoil, 0, 15, delta);
  const moving = keys.has("KeyW") || keys.has("KeyA") || keys.has("KeyS") || keys.has("KeyD") || Math.abs(mobileMove.x) + Math.abs(mobileMove.z) > .08;
  const bob = moving && gameplayActive() ? Math.sin(elapsed * 10) : 0;
  const reloadMotion=updateReloadAnimation();
  const wId = activeWeapon().id;
  const adsSpec = {
    "striker-dmr":     { fov: 40, y: -.162, z: -.48 },
    "solaris-railgun": { fov: 48, y: -.162, z: -.58 },
    "pulse-rifle":     { fov: 54, y: -.235, z: -.62 },
    "scout-pistol":    { fov: 58, y: -.098, z: -.56 },
    "scrap-shotgun":   { fov: 60, y: -.096, z: -.56 },
    "volt-burst":      { fov: 54, y: -.175, z: -.58 },
  }[wId] || { fov: 56, y: -.16, z: -.58 };
  const targetAds = (aimingHeld && gameplayActive() && !reloading && !thirdPersonMode) ? 1 : 0;
  adsAmount += (targetAds - adsAmount) * Math.min(1, delta * 14);
  const hipWeight = 1 - adsAmount * .82;
  const targetFov = THREE.MathUtils.lerp(72, adsSpec.fov, adsAmount);
  if (Math.abs(camera.fov - targetFov) > 0.04) {
    camera.fov = targetFov;
    camera.updateProjectionMatrix();
  }
  controls.pointerSpeed = 0.75 * (1 - adsAmount * 0.42);
  crosshair?.classList.toggle("aiming", adsAmount > 0.35);

  gun.position.x = THREE.MathUtils.lerp(.48, 0, adsAmount) + bob * .008 * hipWeight - reloadMotion.drop*.1 + (reloadMotion.sideX || 0);
  gun.position.y = THREE.MathUtils.lerp(-.4, adsSpec.y, adsAmount) + Math.abs(bob) * .012 * hipWeight + recoil * .045 * hipWeight - reloadMotion.drop*.055;
  gun.position.z = THREE.MathUtils.lerp(-.78, adsSpec.z, adsAmount) + recoil * (.13 - adsAmount * .07) + reloadMotion.drop*.055 + (reloadMotion.slideZ || 0);
  gun.rotation.x = recoil * .08 * hipWeight - reloadMotion.tilt*.055 + (reloadMotion.pitch || 0);
  gun.rotation.z = bob * .008 * hipWeight + reloadMotion.tilt*.17 + (reloadMotion.roll || 0);
  secondaryGunPivot.position.copy(gun.position);
  secondaryGunPivot.rotation.copy(gun.rotation);
  updateGunDisplay();
  const graphicsPreset=GRAPHICS_PRESETS[activeGraphicsPreset];
  const updatePovMaterials=graphicsPreset.povVisualStride===1||renderFrame%graphicsPreset.povVisualStride===0;
  if(updatePovMaterials){
    const energyPulse=.82+Math.sin(elapsed*7)*.14+recoil*.3;
    gunEnergyCoreMaterial.opacity=THREE.MathUtils.clamp(.5+energyPulse*graphicsPreset.povDetail,.45,1);
    const maxMag = activeMagCapacity();
    const lowAmmo = ammo <= Math.ceil(maxMag * .25);
    const activeHex = activeWeapon().color;
    gunAmmoCells.forEach((cell,index)=>{
      const active=index<Math.ceil(ammo/(maxMag/gunAmmoCells.length));
      cell.visible=active;cell.material.color.setHex(lowAmmo?0xff4057:activeHex);
      cell.material.opacity=.55+graphicsPreset.povDetail*(.17+Math.sin(elapsed*5+index)*.2);
    });
    gunVentMaterials.forEach((ventMaterial,index)=>{
      ventMaterial.color.setHex(reloading?0xff8b3d:lowAmmo?0xff4057:activeHex);
      ventMaterial.opacity=.24+graphicsPreset.povDetail*(.11+Math.sin(elapsed*(reloading?11:4)+index)*.22+recoil*.25);
    });
    gunReticle.scale.setScalar(1+recoil*.5+Math.sin(elapsed*3)*.04);
    gunReticleMaterial.opacity=reloading ? .35 : .62+graphicsPreset.povDetail*(.1+Math.sin(elapsed*4)*.2);
    opticGlassMaterial.opacity=.06+graphicsPreset.povDetail*(.07+Math.sin(elapsed*2.5)*.035);
  }
  firingHand.position.y=-.34+Math.abs(bob)*.008+recoil*.025;
  firingHand.rotation.x=-.18+recoil*.035;
  if(carryRig.visible){
    carryRig.position.y=-.36+Math.abs(bob)*.012;
    carryRig.rotation.z=-.04+bob*.012;
    carryFieldRing.rotation.z+=delta*1.7;
    carryField.material.opacity=.12+Math.sin(elapsed*4)*.045;
  }
}

function adaptQuality(delta) {
  if(graphicsMode!=="auto"||!gameplayActive()){
    qualityTime=0;qualityFrames=0;qualityRecoverySamples=0;qualityLowSamples=0;
    return;
  }
  qualityTime += delta;
  qualityFrames += 1;
  if (qualityTime < 2) return;
  const fps = qualityFrames / qualityTime;
  const presetIndex=GRAPHICS_ORDER.indexOf(activeGraphicsPreset);
  const preset=GRAPHICS_PRESETS[activeGraphicsPreset];
  const minimumMultiplier=Math.max(.45/preset.pixelRatio,.7);
  if(fps<50){
    qualityLowSamples+=1;qualityRecoverySamples=0;
    if(autoResolutionMultiplier>minimumMultiplier+.015){
      autoResolutionMultiplier=Math.max(minimumMultiplier,autoResolutionMultiplier-.08);
      applyRenderScale();qualityLowSamples=0;
    }else if(qualityLowSamples>=2&&presetIndex>0){
      autoResolutionMultiplier=.94;
      applyGraphicsPreset(GRAPHICS_ORDER[presetIndex-1]);
    }
  }else if(fps>58){
    qualityRecoverySamples+=1;qualityLowSamples=0;
    if(qualityRecoverySamples>=3){
      if(autoResolutionMultiplier<.985){
        autoResolutionMultiplier=Math.min(1,autoResolutionMultiplier+.06);
        applyRenderScale();qualityRecoverySamples=0;
      }else if(presetIndex<GRAPHICS_ORDER.length-1){
        autoResolutionMultiplier=.9;
        applyGraphicsPreset(GRAPHICS_ORDER[presetIndex+1]);
      }
    }
  }else{qualityRecoverySamples=0;qualityLowSamples=0;}
  updateGraphicsReadout(fps);
  qualityTime = 0;
  qualityFrames = 0;
}

let performanceSampleFrames=0;
let displayedFps=0;
let pingRequestActive=false;
let performanceSampleStarted=performance.now();

function setPerformanceLevel(element,value,warnAt,dangerAt){
  if(!element)return;
  element.classList.toggle("performance-warning",value>=warnAt&&value<dangerAt);
  element.classList.toggle("performance-danger",value>=dangerAt);
}

function updateNetworkEstimate(){
  const connection=navigator.connection||navigator.mozConnection||navigator.webkitConnection;
  const downlink=Number(connection?.downlink);
  if(Number.isFinite(downlink)&&downlink>0){
    const value=downlink>=10?downlink.toFixed(0):downlink.toFixed(1);
    if(performanceNetworkEl)performanceNetworkEl.textContent=value;
    if(settingsNetworkEl)settingsNetworkEl.textContent=value;
    if(performanceNetworkEl)performanceNetworkEl.parentElement.title=`${String(connection.effectiveType||"network").toUpperCase()} connection // browser estimate`;
  }else{
    if(performanceNetworkEl)performanceNetworkEl.textContent="N/A";
    if(settingsNetworkEl)settingsNetworkEl.textContent="N/A";
    if(performanceNetworkEl)performanceNetworkEl.parentElement.title="Bandwidth estimate unavailable in this browser";
  }
}

async function measureServerPing(){
  if(pingRequestActive||document.hidden||!performancePingEl)return;
  pingRequestActive=true;
  const started=performance.now();
  try{
    const pingUrl=new URL("./favicon.svg",window.location.href);
    pingUrl.searchParams.set("ping",String(Date.now()));
    const response=await fetch(pingUrl,{method:"HEAD",cache:"no-store",credentials:"same-origin"});
    if(!response.ok)throw new Error(`Ping failed: ${response.status}`);
    const ping=Math.max(1,Math.round(performance.now()-started));
    performancePingEl.textContent=String(ping);
    if(settingsPingEl)settingsPingEl.textContent=String(ping);
    setPerformanceLevel(performancePingEl,ping,100,200);
    setPerformanceLevel(settingsPingEl,ping,100,200);
  }catch{
    performancePingEl.textContent="OFF";
    if(settingsPingEl)settingsPingEl.textContent="OFF";
    performancePingEl.classList.remove("performance-warning");
    performancePingEl.classList.add("performance-danger");
    settingsPingEl?.classList.remove("performance-warning");
    settingsPingEl?.classList.add("performance-danger");
  }finally{pingRequestActive=false;}
}

function updatePerformanceMonitor(){
  performanceSampleFrames+=1;
  const sampleSeconds=(performance.now()-performanceSampleStarted)/1000;
  if(sampleSeconds<.5)return;
  const instantFps=performanceSampleFrames/sampleSeconds;
  displayedFps=displayedFps?displayedFps*.65+instantFps*.35:instantFps;
  if(performanceFpsEl){
    const roundedFps=Math.max(1,Math.round(displayedFps));
    performanceFpsEl.textContent=String(roundedFps);
    if(settingsFpsEl)settingsFpsEl.textContent=String(roundedFps);
    performanceFpsEl.classList.toggle("performance-warning",roundedFps<45&&roundedFps>=30);
    performanceFpsEl.classList.toggle("performance-danger",roundedFps<30);
    settingsFpsEl?.classList.toggle("performance-warning",roundedFps<45&&roundedFps>=30);
    settingsFpsEl?.classList.toggle("performance-danger",roundedFps<30);
  }
  performanceSampleFrames=0;
  performanceSampleStarted=performance.now();
}

updateNetworkEstimate();
const browserConnection=navigator.connection||navigator.mozConnection||navigator.webkitConnection;
browserConnection?.addEventListener?.("change",updateNetworkEstimate);
window.setTimeout(measureServerPing,700);
window.setInterval(measureServerPing,10000);

function updateWaveStatusHud(){
  if(currentWave===0){statusEl.textContent="PREPARE FOR WAVE 1";return;}
  if(missionComplete){statusEl.textContent="ALL 50 WAVES CLEARED";return;}
  if(gameOver){statusEl.textContent=`WAVE ${currentWave} FAILED`;return;}
  if(waveActive){
    if(currentWave===50)statusEl.textContent="FINAL WAVE // OUTPOST CORE ACTIVE";
    else if(performance.now()-waveStartedAt<2000)statusEl.textContent=`WAVE ${currentWave} // INCOMING`;
    else statusEl.textContent=`WAVE ${currentWave} // COMBAT ACTIVE`;
    return;
  }
  if(nextWaveAt>0){
    const seconds=Math.max(0,Math.ceil((nextWaveAt-performance.now())/1000));
    statusEl.textContent=currentWave>=MAX_WAVES
      ? `WAVE 50 CLEARED // MISSION COMPLETE IN ${seconds}S`
      : currentWave === 0
        ? `PREPARATION PHASE // WAVE 1 IN ${seconds}S`
        : `WAVE ${currentWave} CLEARED // WAVE ${currentWave+1} IN ${seconds}S`;
    return;
  }
  statusEl.textContent=`WAVE ${currentWave} // STANDBY`;
}

// First-time enemy introduction: 3-second 0.1x slow-mo smooth camera flyover + intel card.
const enemyIntroCardEl = document.querySelector("#enemy-intro-card");
const enemyIntroIdEl = document.querySelector("#enemy-intro-id");
const enemyIntroNameEl = document.querySelector("#enemy-intro-name");
const enemyIntroRoleEl = document.querySelector("#enemy-intro-role");
const enemyIntroSkillNameEl = document.querySelector("#enemy-intro-skill-name");
const enemyIntroSkillDescEl = document.querySelector("#enemy-intro-skill-desc");
const enemyIntroProgressEl = document.querySelector("#enemy-intro-progress");

const ENEMY_INTRO_DURATION_MS = 3000;
const ENEMY_INTEL = {
  1: { role: "Fast close-range robotic predator that rushes in to bite.", skill: "Scrap Burrow", desc: "Digs underground, travels toward you, and erupts from a warning circle." },
  2: { role: "Floating ranged drone that fires steady energy bolts.", skill: "Malfunction Barrage", desc: "Fires 4 rapid erratic shots, then stalls briefly — strike while stunned." },
  3: { role: "Fast pack runner that rushes in and retreats.", skill: "Radiation Pack", desc: "Boosts nearby Glow Rats and explodes when eliminated." },
  4: { role: "Disciplined mid-range security unit.", skill: "Scanning Lock", desc: "Marks your position before firing a high-accuracy strike." },
  5: { role: "Relentless close-quarters brawler.", skill: "Rust Charge", desc: "Triggers a rapid speed surge — sidestep behind cover." },
  6: { role: "Airborne rapid-fire pulse drone.", skill: "EMP Pulse", desc: "Emits a 7-meter shockwave that temporarily disables sprinting." },
  7: { role: "Agile eight-legged ambush spider.", skill: "Electric Web", desc: "Deploys a damaging web that slows movement. Shoot or avoid it." },
  8: { role: "Heavy front-line trooper with a damage-reducing shield.", skill: "Shield Bash", desc: "Charges in and knocks you back — aim for the head." },
  9: { role: "Hazardous close-range bio-mechanical unit.", skill: "Toxic Cloud", desc: "Releases a lingering poison zone that deals continuous damage." },
  10: { role: "Long-range precision marksman.", skill: "Laser Mark", desc: "Telegraphs a devastating double-damage sniper shot — move fast." },
  11: { role: "Stealth melee assassin with active camouflage.", skill: "Predator Cloak", desc: "Cloaks, teleports behind you, and performs a delayed strike." },
  12: { role: "Support unit that keeps hostile squads alive.", skill: "Repair Station", desc: "Deploys a glowing device that heals nearby enemies — destroy it first." },
  13: { role: "Short-range incendiary bruiser.", skill: "Flame Wall", desc: "Places 3 persistent burning zones across your path." },
  14: { role: "Elusive teleporting air unit.", skill: "Phantom Copies", desc: "Teleports and spawns 3 shootable holographic decoys." },
  15: { role: "Heavily armored rapid-fire powerhouse.", skill: "Suppression Mode", desc: "Locks down and unleashes a 12-shot heavy barrage." },
  16: { role: "High-threat caster firing homing plasma.", skill: "Gravity Orb", desc: "Creates a shootable orb that pulls you inward and deals damage." },
  17: { role: "Massive rocket-armed artillery walker.", skill: "Targeted Bombardment", desc: "Marks 3 delayed explosive zones around you — keep moving." },
  18: { role: "Ultra-fast melee teleporting duelist.", skill: "Shadow Strike", desc: "Teleports right behind you for a lethal delayed slash." },
  19: { role: "Colossal armored guardian with heavy fire.", skill: "Titan Stomp", desc: "Sends a wide expanding ground shockwave — jump over the ring." },
  20: { role: "FINAL BOSS — Multi-phase orbital core entity.", skill: "Core Protocols", desc: "Rotating lasers, bombardment, gravity orbs, and reinforcements." },
};

const introducedEnemyTypes = new Set();
const enemyIntroQueue = [];
let enemyIntroActive = false;
let enemyIntroTarget = null;
let enemyIntroStartedAt = 0;
const _eiSavedPos = new THREE.Vector3();
const _eiSavedQuat = new THREE.Quaternion();
const _eiEnemyPos = new THREE.Vector3();
const _eiEnemyForward = new THREE.Vector3();
const _eiLookAt = new THREE.Vector3();
const _eiCamGoal = new THREE.Vector3();

function queueEnemyIntroIfNew(enemy) {
  if (!enemy || enemy.tamed || introducedEnemyTypes.has(enemy.typeId)) return;
  if (coop?.isActive()) return; // Keep Co-op timing synced between all players
  introducedEnemyTypes.add(enemy.typeId);
  if (enemyIntroActive) {
    enemyIntroQueue.push(enemy);
    return;
  }
  if (introActive || !gameplayActive() || missionComplete || gameOver) {
    enemyIntroQueue.push(enemy);
    return;
  }
  startEnemyIntro(enemy);
}

function startEnemyIntro(enemy) {
  if (!enemy || !enemy.alive || !enemy.group) return;
  enemyIntroActive = true;
  enemyIntroTarget = enemy;
  enemyIntroStartedAt = performance.now();
  firingHeld = false;
  keys.clear();

  const intel = ENEMY_INTEL[enemy.typeId] || {
    role: "Hostile combat unit deployed to the outpost.",
    skill: enemy.type?.skill?.name || "Signature Attack",
    desc: "Stay mobile and eliminate on sight.",
  };
  if (enemyIntroIdEl) enemyIntroIdEl.textContent = `NEW HOSTILE // E${enemy.typeId}`;
  if (enemyIntroNameEl) enemyIntroNameEl.textContent = enemy.type?.name || `ENEMY ${enemy.typeId}`;
  if (enemyIntroRoleEl) enemyIntroRoleEl.textContent = intel.role;
  if (enemyIntroSkillNameEl) enemyIntroSkillNameEl.textContent = `SKILL: ${intel.skill}`;
  if (enemyIntroSkillDescEl) enemyIntroSkillDescEl.textContent = intel.desc;
  if (enemyIntroProgressEl) enemyIntroProgressEl.style.transform = "scaleX(1)";
  enemyIntroCardEl?.classList.remove("hidden");

  const visorEl = document.querySelector(".helmet-visor");
  if (visorEl) visorEl.style.opacity = "0";
  gun.visible = false;
  secondaryGunPivot.visible = false;
}

function finishEnemyIntro(checkQueue = true) {
  if (!enemyIntroActive && !enemyIntroCardEl) return;
  enemyIntroActive = false;
  enemyIntroTarget = null;
  enemyIntroCardEl?.classList.add("hidden");
  const visorEl = document.querySelector(".helmet-visor");
  if (visorEl) visorEl.style.opacity = (thirdPersonMode || introActive) ? "0" : "";
  if (!thirdPersonMode && !introActive && typeof syncWeaponModels === "function") syncWeaponModels();
  if (checkQueue && enemyIntroQueue.length > 0 && !introActive && gameplayActive() && !missionComplete && !gameOver) {
    while (enemyIntroQueue.length > 0) {
      const next = enemyIntroQueue.shift();
      if (next && next.alive && !next.tamed) {
        startEnemyIntro(next);
        break;
      }
    }
  }
}

// 5-second cinematic intro camera sweep ("flex") before Wave 1 begins.
let introActive = false;
let introCompletedThisRun = false;
let introStartedAt = 0;
const INTRO_DURATION_MS = 5000;
const _introSavedPos = new THREE.Vector3();
const _introSavedQuat = new THREE.Quaternion();
const _introTarget = new THREE.Vector3();

function startIntroCinematic() {
  introActive = true;
  introStartedAt = performance.now();
  firingHeld = false;
  keys.clear();
  const visorEl = document.querySelector(".helmet-visor");
  if (visorEl) visorEl.style.opacity = "0";
  gun.visible = false;
  secondaryGunPivot.visible = false;
  statusEl.textContent = "OPERATIVE DEPLOYING // TAB TO SKIP (5)";
}

function finishIntroCinematic() {
  if (!introActive) return;
  introActive = false;
  introCompletedThisRun = true;
  const visorEl = document.querySelector(".helmet-visor");
  if (visorEl) visorEl.style.opacity = thirdPersonMode ? "0" : "";
  if (!thirdPersonMode && typeof syncWeaponModels === "function") syncWeaponModels();
  if (currentWave === 0 && !waveActive && !nextWaveAt && !missionComplete && !gameOver && !coop?.isClient()) {
    clearTimeout(nextWaveTimer);
    nextWaveAt = performance.now() + 30000;
    statusEl.textContent = "PREPARATION PHASE // WAVE 1 IN 30S";
    nextWaveTimer = window.setTimeout(() => beginWave(1), 30000);
  }
}

// Full armored sci-fi operative character model (legs visible in 1P, complete body in 3P).
let thirdPersonMode = false;
let playerWalkPhase = 0;
const _tpCamSavedPos = new THREE.Vector3();
const _tpForward = new THREE.Vector3();
const _tpRight = new THREE.Vector3();
const _tpWorldUp = new THREE.Vector3(0, 1, 0);
const _tpLastPlayerPos = new THREE.Vector3();
let _tpHasLastPos = false;

const playerChar = new THREE.Group();
playerChar.name = "player-operative";
scene.add(playerChar);

const _pSuitMat = material(0x161f29, .62, .25);
const _pArmorMat = material(0x3a4d5f, .32, .86);
const _pTrimMat = material(0x5b7287, .24, .92);
const _pRubberMat = material(0x0c1117, .82, .12);
const _pCyanMat = new THREE.MeshBasicMaterial({ color: 0x43f4d0 });
const _pGunAccentMat = new THREE.MeshBasicMaterial({ color: 0x43f4d0 });
const _pVisorMat = new THREE.MeshBasicMaterial({ color: 0x55f7ff });

function _addCharPart(parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * .16), mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

// Lower body (legs & boots) — visible in BOTH 1P (looking down) and 3P!
const playerLowerBody = new THREE.Group();
playerChar.add(playerLowerBody);
// Armored utility belt / pelvis
_addCharPart(playerLowerBody, .42, .14, .26, _pArmorMat, 0, .92, 0);
_addCharPart(playerLowerBody, .1, .06, .04, _pCyanMat, 0, .92, -.135);
for (const side of [-1, 1]) {
  _addCharPart(playerLowerBody, .08, .1, .08, _pRubberMat, side * .22, .91, 0);
}

function _buildLeg(side) {
  const hip = new THREE.Group();
  hip.position.set(side * .135, .86, 0);
  playerLowerBody.add(hip);
  // Thigh + side armor plate
  _addCharPart(hip, .165, .38, .175, _pSuitMat, 0, -.19, 0);
  _addCharPart(hip, .18, .22, .18, _pArmorMat, side * .01, -.16, -.01);
  // Knee pivot
  const knee = new THREE.Group();
  knee.position.set(0, -.39, 0);
  hip.add(knee);
  _addCharPart(knee, .14, .11, .14, _pTrimMat, 0, -.01, -.045);
  // Shin + armored greave
  _addCharPart(knee, .145, .34, .16, _pSuitMat, 0, -.2, 0);
  _addCharPart(knee, .16, .24, .09, _pArmorMat, 0, -.2, -.055);
  _addCharPart(knee, .06, .12, .025, _pCyanMat, 0, -.18, -.105);
  // Armored combat boot
  _addCharPart(knee, .16, .11, .28, _pRubberMat, 0, -.42, -.05);
  _addCharPart(knee, .17, .05, .18, _pArmorMat, 0, -.39, -.09);
  return { hip, knee };
}
const playerLeftLeg = _buildLeg(-1);
const playerRightLeg = _buildLeg(1);

// Upper body (torso, backpack, head/helmet, arms, 3P weapon) — hidden in 1P so it never clips the camera!
const playerUpperBody = new THREE.Group();
playerChar.add(playerUpperBody);

// Torso & layered titanium chest armor
_addCharPart(playerUpperBody, .42, .52, .26, _pSuitMat, 0, 1.24, 0);
_addCharPart(playerUpperBody, .46, .28, .3, _pArmorMat, 0, 1.34, -.01);
_addCharPart(playerUpperBody, .28, .12, .05, _pTrimMat, 0, 1.36, -.155);
_addCharPart(playerUpperBody, .16, .04, .03, _pCyanMat, 0, 1.36, -.18);
_addCharPart(playerUpperBody, .05, .16, .03, _pCyanMat, 0, 1.21, -.14);
// Armored neck collar
_addCharPart(playerUpperBody, .26, .08, .24, _pTrimMat, 0, 1.52, 0);
// Rear life-support / thruster backpack
_addCharPart(playerUpperBody, .34, .42, .18, _pArmorMat, 0, 1.3, .19);
_addCharPart(playerUpperBody, .22, .28, .08, _pRubberMat, 0, 1.3, .29);
for (const side of [-1, 1]) {
  _addCharPart(playerUpperBody, .06, .18, .05, _pCyanMat, side * .09, 1.29, .325);
  _addCharPart(playerUpperBody, .09, .09, .1, _pTrimMat, side * .1, 1.07, .23);
}

// Head & tactical sci-fi helmet
const playerHead = new THREE.Group();
playerHead.position.set(0, 1.67, 0);
playerUpperBody.add(playerHead);
_addCharPart(playerHead, .25, .26, .27, _pArmorMat, 0, 0, 0);
_addCharPart(playerHead, .265, .09, .2, _pTrimMat, 0, .09, -.02);
// Glowing curved visor (front = -Z)
_addCharPart(playerHead, .22, .095, .055, _pVisorMat, 0, .01, -.132);
_addCharPart(playerHead, .235, .05, .1, _pRubberMat, 0, -.09, -.1);
// Side ear comm pods + subtle antenna
for (const side of [-1, 1]) {
  _addCharPart(playerHead, .045, .1, .1, _pTrimMat, side * .14, .01, 0);
}
_addCharPart(playerHead, .018, .16, .018, _pTrimMat, .135, .14, .04);
_addCharPart(playerHead, .028, .028, .028, _pCyanMat, .135, .22, .04);

// Arms
function _buildArm(side) {
  const shoulder = new THREE.Group();
  shoulder.position.set(side * .29, 1.44, 0);
  playerUpperBody.add(shoulder);
  // Pauldron armor
  _addCharPart(shoulder, .15, .13, .17, _pArmorMat, side * .02, .02, 0, 0, 0, -side * .22);
  _addCharPart(shoulder, .04, .06, .12, _pCyanMat, side * .09, .02, 0);
  // Upper arm
  _addCharPart(shoulder, .115, .28, .12, _pSuitMat, 0, -.15, 0);
  // Forearm & tactical bracer + glove
  _addCharPart(shoulder, .125, .26, .13, _pArmorMat, 0, -.41, -.03, -.15, 0, 0);
  _addCharPart(shoulder, .11, .11, .12, _pRubberMat, 0, -.57, -.05);
  return shoulder;
}
const playerLeftArm = _buildArm(-1);
const playerRightArm = _buildArm(1);

// 3P Weapon silhouette mounted cleanly on the right hand aiming straight forward (-Z).
const playerThirdPersonGun = new THREE.Group();
playerThirdPersonGun.position.set(0, -.54, -.12);
playerThirdPersonGun.rotation.set(-Math.PI / 2, 0, 0);
_addCharPart(playerThirdPersonGun, .085, .115, .58, _pRubberMat, 0, 0, -.2);
_addCharPart(playerThirdPersonGun, .062, .072, .44, _pTrimMat, 0, .025, -.46);
_addCharPart(playerThirdPersonGun, .072, .028, .38, _pGunAccentMat, 0, .068, -.32);
playerRightArm.add(playerThirdPersonGun);

function toggleThirdPersonCamera() {
  thirdPersonMode = !thirdPersonMode;
  const visorEl = document.querySelector(".helmet-visor");
  if (visorEl) visorEl.style.opacity = thirdPersonMode ? "0" : "";
  if (thirdPersonMode) {
    gun.visible = false;
    secondaryGunPivot.visible = false;
    statusEl.textContent = "Third-Person Camera ON (press C for First-Person)";
  } else {
    if (typeof syncWeaponModels === "function") syncWeaponModels();
    statusEl.textContent = "First-Person Camera ON (press C for Third-Person)";
  }
}

function updatePlayerCharacter(delta, elapsed) {
  const active = gameplayActive();
  const showFull = introActive || (thirdPersonMode && active);
  playerUpperBody.visible = introActive || active || thirdPersonMode;
  playerLowerBody.visible = introActive || active || thirdPersonMode;
  // In 1P keep torso/chest + legs visible when looking down; hide head & arms so they never clip the camera.
  playerHead.visible = showFull;
  playerLeftArm.visible = showFull;
  playerRightArm.visible = showFull;
  if (showFull) {
    gun.visible = false;
    secondaryGunPivot.visible = false;
    _pGunAccentMat.color.setHex(activeWeapon().color);
  }

  // Place operative cleanly at player's true foot position (allow going below floor during No Clip)
  const feetY = noClipMode ? camera.position.y - PLAYER.eyeHeight : Math.max(0, camera.position.y - PLAYER.eyeHeight);
  playerChar.position.set(camera.position.x, feetY, camera.position.z);

  // Align character body yaw to camera look yaw (front = -Z)
  camera.getWorldDirection(_tpForward);
  _tpForward.y = 0;
  if (_tpForward.lengthSq() > 1e-5) {
    playerChar.rotation.y = Math.atan2(-_tpForward.x, -_tpForward.z);
  }
  // Slightly push torso/legs back in 1P so looking straight down frames chest, belt, thighs, and boots cleanly
  if (!thirdPersonMode && !introActive) {
    playerChar.position.x += Math.sin(playerChar.rotation.y) * 0.18;
    playerChar.position.z += Math.cos(playerChar.rotation.y) * 0.18;
  }

  // Compute movement speed from position delta
  let speed = 0;
  if (_tpHasLastPos && delta > 0.0001) {
    speed = Math.hypot(camera.position.x - _tpLastPlayerPos.x, camera.position.z - _tpLastPlayerPos.z) / delta;
  }
  _tpLastPlayerPos.copy(camera.position);
  _tpHasLastPos = true;

  const moveAmt = THREE.MathUtils.clamp(speed / 6.5, 0, 1.35);
  const airborne = !canJump && !noClipMode;
  if (moveAmt > 0.05 && !airborne) {
    playerWalkPhase += delta * (6.5 + moveAmt * 5.2);
  }

  const stride = Math.sin(playerWalkPhase) * 0.62 * Math.min(1, moveAmt);
  const leftLift = Math.max(0, -Math.sin(playerWalkPhase)) * 0.45 * Math.min(1, moveAmt);
  const rightLift = Math.max(0, Math.sin(playerWalkPhase)) * 0.45 * Math.min(1, moveAmt);

  if (airborne) {
    playerLeftLeg.hip.rotation.x = .32;
    playerLeftLeg.knee.rotation.x = .55;
    playerRightLeg.hip.rotation.x = -.22;
    playerRightLeg.knee.rotation.x = .42;
  } else {
    playerLeftLeg.hip.rotation.x = stride;
    playerLeftLeg.knee.rotation.x = leftLift;
    playerRightLeg.hip.rotation.x = -stride;
    playerRightLeg.knee.rotation.x = rightLift;
  }

  // Slight torso/head breathing & aim tilt
  const breath = Math.sin(elapsed * 2.4) * 0.012;
  playerUpperBody.position.y = Math.abs(Math.cos(playerWalkPhase)) * 0.03 * Math.min(1, moveAmt) + breath;
  const pitch = THREE.MathUtils.clamp(camera.rotation.x, -0.55, 0.55);
  playerHead.rotation.x = pitch * 0.55;
  // Right arm holds rifle in a cool low-ready tactical stance during deploy intro, or aims forward when playing.
  playerRightArm.rotation.x = introActive ? 0.62 : (Math.PI / 2 + pitch * 0.65);
  playerRightArm.rotation.y = introActive ? -0.25 : 0;
  playerRightArm.rotation.z = 0.04;
  playerLeftArm.rotation.x = carriedEnemy ? Math.PI * 0.42 : (introActive ? 0.55 : (showFull ? Math.PI * 0.22 - stride * 0.28 : -stride * 0.45));
  playerLeftArm.rotation.z = 0.08;
}

// --- PeerJS Co-op Multiplayer Integration ($0 P2P, host-authoritative enemies) ---
let nextEnemyNetId = 1;
const remotePlayers = new Map(); // peerId -> { group, leftLeg, rightLeg, rightArm, gunAccent, targetPos, targetYaw, targetPitch, walking, airborne, walkPhase, name }
const remoteEnemies = new Map(); // netId -> enemy
const _coopTeamColors = [0x43f4d0, 0x55b8ff, 0xffd76a, 0xc47dff];
const _coopTempStart = new THREE.Vector3();
const _coopTempEnd = new THREE.Vector3();
let _coopLastPlayerSend = 0;
let _coopLastEnemySend = 0;

const coopCountEl = document.querySelector("#coop-count");
const coopHostBtn = document.querySelector("#coop-host-button");
const coopRefreshBtn = document.querySelector("#coop-refresh-button");
const coopBackBtn = document.querySelector("#coop-back-button");
const coopEnterBtn = document.querySelector("#coop-enter-button");
const coopReadyBtn = document.querySelector("#coop-ready-button");
const coopRosterListEl = document.querySelector("#coop-roster-list");
const coopRoomStatusEl = document.querySelector("#coop-room-status");
const coopServerNameInput = document.querySelector("#coop-server-name");
const coopActiveBar = document.querySelector("#coop-active-bar");
const coopRoomCodeEl = document.querySelector("#coop-room-code");
const coopCopyBtn = document.querySelector("#coop-copy-button");
const coopLeaveBtn = document.querySelector("#coop-leave-button");
const coopStatusEl = document.querySelector("#coop-status");
const multiplayerBtn = document.querySelector("#multiplayer-button");
const multiplayerLobbyEl = document.querySelector("#multiplayer-lobby");
const serverListEl = document.querySelector("#server-list");
let coopHeartbeatTimer = 0;
let coopLobbyRefreshTimer = 0;

function createNameplateSprite(name, hexColor = "#43f4d0") {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 64;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "rgba(6, 16, 26, 0.85)";
  ctx.fillRect(10, 12, 236, 40);
  ctx.strokeStyle = hexColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 12, 236, 40);
  ctx.fillStyle = "#eef8f7";
  ctx.font = "800 22px monospace";
  ctx.textAlign = "center";
  ctx.fillText(String(name || "MATE").slice(0, 14).toUpperCase(), 128, 39);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.5, .38, 1);
  sprite.position.set(0, 2.08, 0);
  return sprite;
}

function createRemotePlayerAvatar(id, name = "TEAMMATE") {
  const colorIdx = remotePlayers.size % _coopTeamColors.length;
  const accentHex = _coopTeamColors[colorIdx];
  const accentStr = `#${accentHex.toString(16).padStart(6, "0")}`;
  const group = new THREE.Group();
  const accentMat = new THREE.MeshBasicMaterial({ color: accentHex });
  const gunAccent = new THREE.MeshBasicMaterial({ color: accentHex });

  _addCharPart(group, .42, .14, .26, _pArmorMat, 0, .92, 0);
  const mkLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * .135, .86, 0);
    group.add(hip);
    _addCharPart(hip, .165, .42, .175, _pSuitMat, 0, -.21, 0);
    _addCharPart(hip, .16, .36, .16, _pArmorMat, 0, -.58, 0);
    _addCharPart(hip, .16, .11, .28, _pRubberMat, 0, -.8, -.04);
    return hip;
  };
  const leftLeg = mkLeg(-1);
  const rightLeg = mkLeg(1);

  _addCharPart(group, .44, .52, .28, _pArmorMat, 0, 1.24, 0);
  _addCharPart(group, .16, .045, .03, accentMat, 0, 1.36, -.16);
  _addCharPart(group, .34, .42, .18, _pArmorMat, 0, 1.3, .19);
  for (const side of [-1, 1]) _addCharPart(group, .06, .18, .05, accentMat, side * .09, 1.29, .32);

  // Helmet + visor
  _addCharPart(group, .25, .26, .27, _pArmorMat, 0, 1.67, 0);
  _addCharPart(group, .22, .095, .055, accentMat, 0, 1.68, -.132);

  // Right arm with weapon pointing forward (-Z)
  const rightArm = new THREE.Group();
  rightArm.position.set(.29, 1.44, 0);
  rightArm.rotation.x = Math.PI / 2;
  _addCharPart(rightArm, .12, .52, .12, _pSuitMat, 0, -.26, 0);
  const gunM = new THREE.Group();
  gunM.position.set(0, -.54, -.12);
  gunM.rotation.set(-Math.PI / 2, 0, 0);
  _addCharPart(gunM, .085, .115, .58, _pRubberMat, 0, 0, -.2);
  _addCharPart(gunM, .062, .072, .44, _pTrimMat, 0, .025, -.46);
  _addCharPart(gunM, .072, .028, .38, gunAccent, 0, .068, -.32);
  rightArm.add(gunM);
  group.add(rightArm);

  const leftArm = _addCharPart(group, .12, .5, .12, _pSuitMat, -.29, 1.2, 0);
  const tag = createNameplateSprite(name, accentStr);
  group.add(tag);

  scene.add(group);
  const avatar = {
    id, name, group, leftLeg, rightLeg, rightArm, leftArm, gunAccent, tag,
    targetPos: new THREE.Vector3(0, 0, 14),
    targetYaw: 0,
    targetPitch: 0,
    walking: false,
    airborne: false,
    walkPhase: 0,
  };
  remotePlayers.set(id, avatar);
  return avatar;
}

function removeRemotePlayer(id) {
  const avatar = remotePlayers.get(id);
  if (!avatar) return;
  scene.remove(avatar.group);
  avatar.tag?.material?.map?.dispose();
  avatar.tag?.material?.dispose();
  remotePlayers.delete(id);
}

function clearRemoteEnemies() {
  for (const enemy of remoteEnemies.values()) {
    const idx = enemies.indexOf(enemy);
    if (idx >= 0) enemies.splice(idx, 1);
    removeEnemyFromHitMeshes(enemy);
    hideHostileTracking(enemy);
    scene.remove(enemy.group);
    disposeEnemyResources(enemy);
  }
  remoteEnemies.clear();
  updateEnemyCount();
}

function updateCoopUI(text, tone, state) {
  if (coopStatusEl) {
    coopStatusEl.textContent = text;
    coopStatusEl.className = `coop-status${tone === "ok" ? " ok" : tone === "error" ? " error" : ""}`;
  }
  if (coopCountEl) coopCountEl.textContent = `${state?.playerCount || 1} / 4`;
  const active = state?.mode && state.mode !== "solo";
  coopActiveBar?.classList.toggle("hidden", !active);
  if (coopRoomCodeEl && active) coopRoomCodeEl.textContent = `NEON-${state.code}`;
}

function handleCoopMessage(msg) {
  if (!msg) return;
  if (msg.type === "player-state" && msg.id && msg.id !== coop.state.localId) {
    let avatar = remotePlayers.get(msg.id);
    if (!avatar) avatar = createRemotePlayerAvatar(msg.id, msg.name || "TEAMMATE");
    avatar.targetPos.set(msg.x || 0, msg.y || 0, msg.z || 0);
    avatar.targetYaw = msg.yaw || 0;
    avatar.targetPitch = msg.pitch || 0;
    avatar.walking = Boolean(msg.walking);
    avatar.airborne = Boolean(msg.airborne);
    if (typeof msg.points === "number") avatar.points = msg.points;
    if (msg.name) avatar.name = msg.name;
    if (msg.weaponColor) avatar.gunAccent.color.setHex(msg.weaponColor);
    return;
  }
  if (msg.type === "shot" && msg.id !== coop.state.localId) {
    _coopTempStart.set(msg.sx || 0, msg.sy || 0, msg.sz || 0);
    _coopTempEnd.set(msg.ex || 0, msg.ey || 0, msg.ez || 0);
    const w = msg.weaponId === "pulse-rifle"
      ? PRIMARY_WEAPON
      : SLOT_WEAPONS.find((entry) => entry.id === msg.weaponId) || PRIMARY_WEAPON;
    createTracer(_coopTempStart, _coopTempEnd, w);
    return;
  }
  if (msg.type === "kicked") {
    for (const id of Array.from(remotePlayers.keys())) removeRemotePlayer(id);
    clearRemoteEnemies();
    updateCoopUI("You were kicked by the host.", "error", coop.state);
    loadServerList();
    return;
  }
  if (msg.type === "map-sync" && msg.mapId) {
    applyArenaMap(msg.mapId);
    const roomMapEl = document.querySelector("#coop-room-map");
    if (roomMapEl) roomMapEl.textContent = msg.mapId === "beach" ? "BEACH" : "ORBITAL";
    return;
  }
  if (msg.type === "match-start") {
    if (msg.mapId) applyArenaMap(msg.mapId);
    window.clearInterval(coopLobbyRefreshTimer);
    coopLobbyRefreshTimer = 0;
    multiplayerLobbyEl?.classList.add("hidden");
    initAudio();
    startGameInput();
    return;
  }
  if (msg.type === "peer-joined" && coop.isHost()) {
    // Immediately sync the ongoing wave & enemies to a late-joining player!
    _coopLastEnemySend = 0;
    _coopLastPlayerSend = 0;
    publishHostRoom();
    return;
  }
  if (msg.type === "enemy-killed" && coop.isClient()) {
    const enemy = remoteEnemies.get(msg.netId);
    if (enemy) {
      playEnemySound(enemy, "death", 1);
      remoteEnemies.delete(msg.netId);
      const idx = enemies.indexOf(enemy);
      if (idx >= 0) enemies.splice(idx, 1);
      removeEnemyFromHitMeshes(enemy);
      hideHostileTracking(enemy);
      scene.remove(enemy.group);
      disposeEnemyResources(enemy);
    }
    const pts = Math.max(0, Math.round(Number(msg.points) || 0));
    const cash = Math.max(0, Math.round(Number(msg.cash) || 0));
    if (pts) {
      runKills += 1;
      runPoints += pts;
      markRunScoreDirty();
      runPointsEl.textContent = runPoints.toLocaleString();
      showPointsAward(pts);
    }
    if (cash) awardCredits(cash);
    updateEnemyCount();
    return;
  }
  if (msg.type === "enemy-hit" && coop.isHost()) {
    const enemy = enemies.find((e) => e.netId === msg.netId && e.alive && !e.tamed);
    if (enemy) damageEnemy(enemy, Math.min(300, Math.max(1, Number(msg.damage) || 25)), msg.hitPart || "body", true);
    return;
  }
  if (msg.type === "enemy-snapshot" && coop.isClient()) {
    if (typeof msg.wave === "number" && msg.wave !== currentWave) {
      currentWave = msg.wave;
      scoreEl.textContent = String(currentWave);
      statusEl.textContent = `CO-OP WAVE ${currentWave}`;
    }
    waveActive = Boolean(msg.active);
    const seen = new Set();
    const list = Array.isArray(msg.enemies) ? msg.enemies : [];
    for (const snap of list) {
      seen.add(snap.netId);
      let enemy = remoteEnemies.get(snap.netId);
      if (!enemy) {
        enemy = spawnEnemy(snap.typeId, Boolean(snap.elite));
        if (!enemy) continue;
        enemy.netId = snap.netId;
        enemy.isRemote = true;
        enemy.targetPos = new THREE.Vector3(snap.x, snap.y, snap.z);
        enemy.targetRy = snap.ry || 0;
        remoteEnemies.set(snap.netId, enemy);
      }
      enemy.health = snap.hp;
      enemy.maxHealth = snap.maxHp;
      enemy.targetPos.set(snap.x, snap.y, snap.z);
      enemy.targetRy = snap.ry || 0;
    }
    for (const [netId, enemy] of remoteEnemies.entries()) {
      if (!seen.has(netId)) {
        remoteEnemies.delete(netId);
        const idx = enemies.indexOf(enemy);
        if (idx >= 0) enemies.splice(idx, 1);
        removeEnemyFromHitMeshes(enemy);
        hideHostileTracking(enemy);
        scene.remove(enemy.group);
        disposeEnemyResources(enemy);
      }
    }
    updateEnemyCount();
  }
}

function renderCoopRoster(list = coop.getRoster()) {
  const count = Math.max(1, list.length);
  if (coopCountEl) coopCountEl.textContent = `${count} / 4`;
  if (coopRoomStatusEl) {
    const statusText = count >= 4 ? "FULL" : coop.state.started ? "ONGOING" : "READY";
    coopRoomStatusEl.textContent = statusText;
    coopRoomStatusEl.className = `server-status-badge status-${statusText.toLowerCase()}`;
  }
  if (coopRosterListEl) {
    coopRosterListEl.replaceChildren();
    list.forEach((member) => {
      const li = document.createElement("li");
      li.className = "coop-roster-row";
      const nameEl = document.createElement("strong");
      nameEl.textContent = member.id === coop.state.localId ? `${member.name} (YOU)` : member.name;
      const roleEl = document.createElement("span");
      if (member.isHost) {
        roleEl.className = "coop-role-badge";
        roleEl.textContent = "HOST";
      }
      const readyEl = document.createElement("span");
      if (!member.isHost) {
        readyEl.className = `coop-ready-badge ${member.ready ? "is-ready" : "not-ready"}`;
        readyEl.textContent = member.ready ? "READY" : "NOT READY";
      }
      const actionEl = document.createElement("div");
      if (coop.isHost() && !member.isHost) {
        const kickBtn = document.createElement("button");
        kickBtn.type = "button";
        kickBtn.className = "coop-kick-btn";
        kickBtn.textContent = "KICK";
        kickBtn.addEventListener("click", () => {
          coop.kickPeer(member.id);
        });
        actionEl.append(kickBtn);
      }
      li.append(nameEl, roleEl, readyEl, actionEl);
      coopRosterListEl.append(li);
    });
  }
  // Host has NO Ready button — only START MATCH (enabled when alone or all clients are ready).
  if (coop.isHost()) {
    coopReadyBtn?.classList.add("hidden");
    if (coopEnterBtn) {
      coopEnterBtn.classList.remove("hidden");
      const canStart = coop.state.started || coop.allNonHostReady();
      coopEnterBtn.disabled = !canStart;
      coopEnterBtn.textContent = coop.state.started ? "RETURN TO MATCH →" : canStart ? "START MATCH →" : "WAITING FOR READY...";
    }
  } else if (coop.isClient()) {
    if (coop.state.started) {
      coopReadyBtn?.classList.add("hidden");
      if (coopEnterBtn) {
        coopEnterBtn.classList.remove("hidden");
        coopEnterBtn.disabled = false;
        coopEnterBtn.textContent = "JOIN MATCH →";
      }
    } else {
      coopEnterBtn?.classList.add("hidden");
      if (coopReadyBtn) {
        coopReadyBtn.classList.remove("hidden");
        coopReadyBtn.classList.toggle("is-ready", coop.state.localReady);
        coopReadyBtn.textContent = coop.state.localReady ? "READY ✓" : "READY";
      }
    }
  }
}

coop = createCoopClient({
  onStatus: updateCoopUI,
  onMessage: handleCoopMessage,
  onPeerLeft: (id) => {
    removeRemotePlayer(id);
    if (coop.isHost()) publishHostRoom();
  },
  onRosterChange: (list) => renderCoopRoster(list),
});

function localPlayerDisplayName() {
  return window.neonAuth?.user?.username || "GUEST";
}

function stopRoomHeartbeat() {
  window.clearInterval(coopHeartbeatTimer);
  coopHeartbeatTimer = 0;
}

async function publishHostRoom() {
  if (!coop.isHost() || !coop.state.code) return;
  const customName = coopServerNameInput?.value.trim() || `${localPlayerDisplayName()}'s Server`;
  try {
    await fetch("/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: coop.state.code,
        name: customName,
        hostName: localPlayerDisplayName(),
        mapId: coop.state.mapId || activeMapId,
        playerCount: Math.max(1, coop.getRoster().length),
        maxPlayers: 4,
        wave: coop.state.started ? Math.max(1, currentWave) : 0,
      }),
    });
  } catch { /* ignore transient offline errors */ }
}

async function removeHostRoom(code) {
  if (!code) return;
  try {
    await fetch(`/api/rooms?code=${encodeURIComponent(code)}`, { method: "DELETE" });
  } catch { /* ignore */ }
}

async function loadServerList() {
  if (!serverListEl) return;
  try {
    const res = await fetch("/api/rooms", { cache: "no-store" });
    const data = await res.json();
    const rooms = Array.isArray(data.rooms) ? data.rooms : [];
    serverListEl.replaceChildren();
    if (rooms.length === 0) {
      const empty = document.createElement("li");
      empty.className = "server-list-empty";
      empty.textContent = "NO ACTIVE SERVERS — CLICK CREATE SERVER TO HOST ONE";
      serverListEl.append(empty);
      return;
    }
    rooms.forEach((room) => {
      const li = document.createElement("li");
      li.className = "server-row";
      const nameWrap = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = room.name || `OUTPOST-${room.code}`;
      const code = document.createElement("small");
      code.textContent = `NEON-${room.code}`;
      nameWrap.append(title, code);
      const host = document.createElement("span");
      host.textContent = room.host_name || "HOST";
      const mapBadge = document.createElement("em");
      const roomMap = room.map_id === "beach" ? "beach" : "orbital";
      mapBadge.className = "server-map-badge";
      mapBadge.textContent = roomMap === "beach" ? "BEACH" : "ORBITAL";
      const count = document.createElement("span");
      count.textContent = `${room.player_count || 1} / ${room.max_players || 4}`;
      const wave = document.createElement("span");
      wave.textContent = room.wave > 0 ? `W${room.wave}` : "---";
      const statusBadge = document.createElement("em");
      const statusLabel = room.status || (Number(room.player_count || 1) >= Number(room.max_players || 4) ? "FULL" : Number(room.wave || 0) > 0 ? "ONGOING" : "READY");
      statusBadge.className = `server-status-badge status-${statusLabel.toLowerCase()}`;
      statusBadge.textContent = statusLabel;
      const btn = document.createElement("button");
      btn.type = "button";
      const isCurrent = coop.isActive() && coop.state.code === room.code;
      const isFull = statusLabel === "FULL";
      btn.textContent = isCurrent ? "IN ROOM" : isFull ? "FULL" : "JOIN";
      btn.disabled = isCurrent || isFull;
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        btn.textContent = "...";
        try {
          applyArenaMap(roomMap);
          await coop.joinRoom(room.code, localPlayerDisplayName());
          loadServerList();
        } catch (err) {
          updateCoopUI(err.message || "Could not join server.", "error", coop.state);
          btn.disabled = false;
          btn.textContent = "JOIN";
        }
      });
      li.append(nameWrap, host, mapBadge, count, wave, statusBadge, btn);
      serverListEl.append(li);
    });
  } catch {
    serverListEl.replaceChildren();
    const empty = document.createElement("li");
    empty.className = "server-list-empty";
    empty.textContent = "COULD NOT LOAD SERVER LIST — TRY REFRESH";
    serverListEl.append(empty);
  }
}

function openMultiplayerLobby() {
  menu.classList.add("hidden");
  multiplayerLobbyEl?.classList.remove("hidden");
  loadServerList();
  window.clearInterval(coopLobbyRefreshTimer);
  coopLobbyRefreshTimer = window.setInterval(loadServerList, 8000);
}

function closeMultiplayerLobby() {
  window.clearInterval(coopLobbyRefreshTimer);
  coopLobbyRefreshTimer = 0;
  multiplayerLobbyEl?.classList.add("hidden");
  updateMenuState();
  menu.classList.remove("hidden");
}

multiplayerBtn?.addEventListener("click", openMultiplayerLobby);
coopBackBtn?.addEventListener("click", closeMultiplayerLobby);
coopRefreshBtn?.addEventListener("click", loadServerList);

coopReadyBtn?.addEventListener("click", () => {
  if (!coop.isClient()) return;
  coop.setReady(!coop.state.localReady);
});

coopEnterBtn?.addEventListener("click", () => {
  if (coop.isHost()) {
    if (!coop.state.started && !coop.allNonHostReady()) {
      updateCoopUI("Wait for all players to click READY before starting.", "error", coop.state);
      return;
    }
    coop.startMatch();
    publishHostRoom();
  }
  window.clearInterval(coopLobbyRefreshTimer);
  coopLobbyRefreshTimer = 0;
  multiplayerLobbyEl?.classList.add("hidden");
  initAudio();
  startGameInput();
});

document.querySelectorAll("#solo-map-picker .map-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    if (isMatchInProgress() || coop?.isActive()) return;
    soloMapSelected = true;
    applyArenaMap(chip.dataset.map || "orbital");
    updateMenuState();
  });
});

const coopMapSelectEl = document.querySelector("#coop-map-select");
coopMapSelectEl?.addEventListener("change", () => {
  if (!coop.isActive() && !isMatchInProgress()) applyArenaMap(coopMapSelectEl.value || "orbital");
});

coopHostBtn?.addEventListener("click", async () => {
  coopHostBtn.disabled = true;
  try {
    const selectedMap = coopMapSelectEl?.value === "beach" ? "beach" : "orbital";
    applyArenaMap(selectedMap);
    const roomMapEl = document.querySelector("#coop-room-map");
    if (roomMapEl) roomMapEl.textContent = selectedMap === "beach" ? "BEACH" : "ORBITAL";
    await coop.hostRoom(localPlayerDisplayName(), selectedMap);
    await publishHostRoom();
    stopRoomHeartbeat();
    coopHeartbeatTimer = window.setInterval(publishHostRoom, 15000);
    loadServerList();
  } catch (err) {
    updateCoopUI(err.message || "Could not create server.", "error", coop.state);
  } finally {
    coopHostBtn.disabled = false;
  }
});

coopCopyBtn?.addEventListener("click", () => {
  if (!coop.state.code) return;
  navigator.clipboard?.writeText(`NEON-${coop.state.code}`).then(() => {
    updateCoopUI(`Copied room code NEON-${coop.state.code}!`, "ok", coop.state);
  }).catch(() => {});
});

coopLeaveBtn?.addEventListener("click", async () => {
  const wasHost = coop.isHost();
  const oldCode = coop.state.code;
  stopRoomHeartbeat();
  for (const id of Array.from(remotePlayers.keys())) removeRemotePlayer(id);
  clearRemoteEnemies();
  coop.leave("Left server — returned to lobby.");
  if (matchStarted) resetGame({ clearMapSelection: true });
  else updateMenuState();
  if (wasHost && oldCode) await removeHostRoom(oldCode);
  loadServerList();
});

window.addEventListener("beforeunload", () => {
  if (coop?.isHost() && coop.state.code) {
    navigator.sendBeacon?.(
      "/api/rooms",
      new Blob([JSON.stringify({ action: "delete", code: coop.state.code })], { type: "application/json" })
    );
  }
});

function _lerpAngle(current, target, alpha) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

function updateCoop(delta, elapsed) {
  // Smoothly interpolate all remote teammates (position, yaw, pitch, and walk cycle)
  const smooth = Math.min(1, delta * 14);
  for (const avatar of remotePlayers.values()) {
    avatar.group.position.lerp(avatar.targetPos, smooth);
    avatar.group.rotation.y = _lerpAngle(avatar.group.rotation.y, avatar.targetYaw, smooth);
    avatar.rightArm.rotation.x = THREE.MathUtils.lerp(
      avatar.rightArm.rotation.x,
      Math.PI / 2 + avatar.targetPitch * 0.65,
      smooth
    );
    if (avatar.walking && !avatar.airborne) {
      avatar.walkPhase += delta * 10;
      const s = Math.sin(avatar.walkPhase) * 0.52;
      avatar.leftLeg.rotation.x = s;
      avatar.rightLeg.rotation.x = -s;
      avatar.leftArm.rotation.x = -s * 0.45;
    } else {
      avatar.leftLeg.rotation.x = THREE.MathUtils.damp(avatar.leftLeg.rotation.x, 0, 10, delta);
      avatar.rightLeg.rotation.x = THREE.MathUtils.damp(avatar.rightLeg.rotation.x, 0, 10, delta);
      avatar.leftArm.rotation.x = THREE.MathUtils.damp(avatar.leftArm.rotation.x, 0, 10, delta);
    }
  }

  // Smoothly interpolate remote enemies for Clients (no local AI fighting the Host!)
  if (coop.isClient()) {
    for (const enemy of remoteEnemies.values()) {
      const distSq = enemy.group.position.distanceToSquared(enemy.targetPos);
      enemy.group.position.lerp(enemy.targetPos, smooth);
      enemy.group.rotation.y = _lerpAngle(enemy.group.rotation.y, enemy.targetRy, smooth);
      try {
        applyEnemyPose(enemy, { elapsed, moving: distSq > 0.002 });
      } catch { /* ignore if pose helper skips */ }
    }
  }

  if (!coop.isActive()) return;

  const now = performance.now();
  // Broadcast local player state (~15 Hz)
  if (now - _coopLastPlayerSend >= 66) {
    _coopLastPlayerSend = now;
    const moving = keys.has("KeyW") || keys.has("KeyA") || keys.has("KeyS") || keys.has("KeyD");
    const feetY = noClipMode ? camera.position.y - PLAYER.eyeHeight : Math.max(0, camera.position.y - PLAYER.eyeHeight);
    camera.getWorldDirection(_tpForward);
    _tpForward.y = 0;
    const yaw = _tpForward.lengthSq() > 1e-5 ? Math.atan2(-_tpForward.x, -_tpForward.z) : 0;
    coop.broadcast({
      type: "player-state",
      id: coop.state.localId,
      name: localPlayerDisplayName(),
      x: +camera.position.x.toFixed(2),
      y: +feetY.toFixed(2),
      z: +camera.position.z.toFixed(2),
      yaw: +yaw.toFixed(3),
      pitch: +camera.rotation.x.toFixed(3),
      weaponColor: activeWeapon().color,
      points: runPoints,
      walking: moving,
      airborne: !canJump && !noClipMode,
    });
  }

  // Host broadcasts authoritative enemy snapshot (~12 Hz)
  if (coop.isHost() && now - _coopLastEnemySend >= 85) {
    _coopLastEnemySend = now;
    const snapshot = [];
    for (const enemy of enemies) {
      if (!enemy.alive || enemy.tamed || !enemy.netId) continue;
      snapshot.push({
        netId: enemy.netId,
        typeId: enemy.typeId,
        elite: Boolean(enemy.elite),
        x: +enemy.group.position.x.toFixed(2),
        y: +enemy.group.position.y.toFixed(2),
        z: +enemy.group.position.z.toFixed(2),
        ry: +enemy.group.rotation.y.toFixed(3),
        hp: Math.ceil(enemy.health),
        maxHp: enemy.maxHealth,
      });
    }
    coop.broadcast({ type: "enemy-snapshot", wave: currentWave, active: waveActive, enemies: snapshot });
  }
}

function animate() {
  renderFrame+=1;
  const rawDelta = Math.min(clock.getDelta(), 0.05);
  const delta = enemyIntroActive ? rawDelta * 0.1 : rawDelta;
  const elapsed = clock.elapsedTime;
  if (!enemyIntroActive && !introActive && enemyIntroQueue.length > 0 && gameplayActive() && !missionComplete && !gameOver) {
    while (enemyIntroQueue.length > 0) {
      const next = enemyIntroQueue.shift();
      if (next && next.alive && !next.tamed) {
        startEnemyIntro(next);
        break;
      }
    }
  }
  const worldRunning = (gameplayActive() || currentWave > 0) && !missionComplete && !gameOver && !introActive;
  if (worldRunning) {
    if (gameplayActive() && firingHeld && !enemyIntroActive) shoot();
    if (gameplayActive() && !enemyIntroActive) movePlayer(delta);
    updatePlayerRegeneration(delta,elapsed);
    updateSpawning(delta);
    if (!coop?.isClient()) updateEnemies(delta, elapsed);
    if (!coop?.isClient()) expireCapturableEnemies();
    updateProjectiles(delta);
    updateBulletVfx(delta);
    updateAbilityEffects(delta);
    updateNanoCells(delta,elapsed);
    updateSquadUI(elapsed);
    if (gameplayActive()) updateCapturePrompt();
  } else {updateOnlyEnemyDeaths(delta);updateNanoCells(delta,elapsed);}
  flushPlayerDamageFeedback();
  updateSpawnGates(delta,elapsed);
  updateTamingMachines(delta,elapsed);
  updateSlotMachine(delta,elapsed);
  if (activeMapId === "orbital") {
    for (let i = 0; i < cyberBeacons.length; i += 1) {
      const b = cyberBeacons[i];
      b.mat.opacity = .2 + .78 * Math.pow(.5 + .5 * Math.sin(elapsed * 2.2 + b.phase), 3);
    }
    for (let i = 0; i < cyberCones.length; i += 1) {
      const c = cyberCones[i];
      if (!c.mesh || c.mesh.visible) c.mat.opacity = c.base + Math.sin(elapsed * 1.4 + c.phase) * .018;
    }
    if (orbitalPlanet) orbitalPlanet.rotation.y += delta * .018;
    if (orbitalRing) orbitalRing.rotation.z -= delta * .006;
  } else {
    updateBeachDayNightCycle(delta);
    if (beachOceanUniforms && GRAPHICS_PRESETS[activeGraphicsPreset].povDetail > 0) {
      beachOceanUniforms.uTime.value = elapsed;
    }
    if (GRAPHICS_PRESETS[activeGraphicsPreset].povDetail > 0) {
    for (let i = 0; i < beachPalmCrowns.length; i += 1) {
      const p = beachPalmCrowns[i];
      p.crown.rotation.z = Math.sin(elapsed * 1.35 + p.phase) * .045;
      p.crown.rotation.x = Math.cos(elapsed * 1.05 + p.phase) * .03;
    }
    for (let i = 0; i < beachWaveBands.length; i += 1) {
      const w = beachWaveBands[i];
      const wave = (elapsed * .35 + w.phase) % 1;
      w.mesh.scale.setScalar(1 + wave * .06);
      w.mat.opacity = Math.sin(wave * Math.PI) * w.baseOpacity;
    }
    for (let i = 0; i < beachSeagulls.length; i += 1) {
      const g = beachSeagulls[i];
      const a = elapsed * .22 + g.angle;
      g.group.position.set(Math.cos(a) * g.radius, g.height + Math.sin(elapsed * 1.4 + i) * .8, Math.sin(a) * g.radius - 8);
      g.group.rotation.y = -a;
      const flap = Math.sin(elapsed * 5.2 + i * 1.3) * .28;
      g.lw.rotation.z = Math.PI * .42 + flap;
      g.rw.rotation.z = -Math.PI * .42 - flap;
    }
    for (let i = 0; i < beachFireEmbers.length; i += 1) {
      const f = beachFireEmbers[i];
      f.mesh.scale.y = .85 + Math.sin(elapsed * 11 + i * 1.7) * .22;
      f.mat.opacity = .78 + Math.sin(elapsed * 14 + i) * .16;
    }
    for (let i = 0; i < beachEmberSparks.length; i += 1) {
      const sp = beachEmberSparks[i];
      const cyc = (elapsed * .55 + sp.phase) % 1;
      sp.mesh.position.set(Math.sin(elapsed * 3.2 + sp.phase) * .24, .35 + cyc * 1.65, Math.cos(elapsed * 2.7 + sp.phase) * .24);
      sp.mat.opacity = Math.sin(cyc * Math.PI) * .9;
      sp.mesh.scale.setScalar(1 - cyc * .65);
    }
    for (let i = 0; i < beachBoats.length; i += 1) {
      const b = beachBoats[i];
      b.group.position.y = b.baseY + Math.sin(elapsed * 1.2 + b.phase) * .14;
      b.group.rotation.z = Math.sin(elapsed * .95 + b.phase) * .065;
      b.group.rotation.x = Math.cos(elapsed * .8 + b.phase) * .04;
    }
    if (beachLighthouseBeacon) {
      beachLighthouseBeacon.rotation.y += delta * .85;
    }
  }
  }
  updateCarryTutorial(elapsed);
  updateWeapon(delta, elapsed);
  updatePlayerCharacter(delta, elapsed);
  updateCoop(delta, elapsed);
  updatePlayerDeathAnimation();
  updateMobileWorldUI(elapsed);
  updateAmmoWarning();
  updateWaveStatusHud();
  adaptQuality(delta);
  updatePerformanceMonitor();

  // Cinematic 5-second intro sweep that smoothly orbits the full operative and glides into first-person eyes.
  if (introActive) {
    const t = THREE.MathUtils.clamp((performance.now() - introStartedAt) / INTRO_DURATION_MS, 0, 1);
    const remain = Math.max(1, Math.ceil((1 - t) * 5));
    statusEl.textContent = `OPERATIVE DEPLOYING // TAB TO SKIP (${remain})`;
    // Smooth cubic ease-in-out
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    _introSavedPos.copy(camera.position);
    _introSavedQuat.copy(camera.quaternion);

    const feetY = Math.max(0, _introSavedPos.y - PLAYER.eyeHeight);
    _introTarget.set(_introSavedPos.x, feetY + 1.18, _introSavedPos.z);

    // Arc starts wide in front-right (showing operative + arena), sweeps across front, then glides right behind into eyes!
    const angle = THREE.MathUtils.lerp(-0.95, Math.PI, ease);
    const dist = Math.sin((1 - ease) * Math.PI * 0.5) * 5.6;
    const heightOff = THREE.MathUtils.lerp(1.55, 0.0, ease);
    camera.position.set(
      _introTarget.x + Math.sin(angle) * dist,
      feetY + PLAYER.eyeHeight + heightOff,
      _introTarget.z - Math.cos(angle) * dist
    );
    camera.lookAt(_introTarget);
    // Keep full character (head, helmet, arms, backpack) visible until the camera actually enters the helmet!
    if (dist < 0.48) {
      playerHead.visible = false;
      playerLeftArm.visible = false;
      playerRightArm.visible = false;
    }
    if (dist < 0.34) {
      playerUpperBody.visible = false;
    }
    if (ease > 0.78) {
      const blend = (ease - 0.78) / 0.22;
      camera.quaternion.slerp(_introSavedQuat, blend * blend);
    }
    renderer.render(scene, camera);
    camera.position.copy(_introSavedPos);
    camera.quaternion.copy(_introSavedQuat);

    if (t >= 1) finishIntroCinematic();
    return;
  }

  // 3-second slow-mo (0.1x) enemy reveal camera flyover: smoothly zooms to new enemy and returns to player.
  if (enemyIntroActive) {
    const t = THREE.MathUtils.clamp((performance.now() - enemyIntroStartedAt) / ENEMY_INTRO_DURATION_MS, 0, 1);
    if (enemyIntroProgressEl) enemyIntroProgressEl.style.transform = `scaleX(${Math.max(0, 1 - t)})`;

    if (!enemyIntroTarget || !enemyIntroTarget.alive) {
      finishEnemyIntro();
    } else {
      _eiSavedPos.copy(camera.position);
      _eiSavedQuat.copy(camera.quaternion);
      enemyIntroTarget.group.getWorldPosition(_eiEnemyPos);
      const scale = enemyIntroTarget.type?.scale || 1;
      const focusY = _eiEnemyPos.y + Math.max(0.65, scale * 0.95);
      _eiLookAt.set(_eiEnemyPos.x, focusY, _eiEnemyPos.z);

      // Approach angle from front-right of the enemy facing toward the player
      _eiEnemyForward.subVectors(_eiSavedPos, _eiEnemyPos);
      _eiEnemyForward.y = 0;
      if (_eiEnemyForward.lengthSq() < 0.001) _eiEnemyForward.set(0, 0, 1);
      _eiEnemyForward.normalize();
      const baseAngle = Math.atan2(_eiEnemyForward.x, _eiEnemyForward.z);
      const camDist = Math.max(2.9, scale * 3.15);
      const orbitOffset = (t - 0.5) * 0.48;
      _eiCamGoal.set(
        _eiEnemyPos.x + Math.sin(baseAngle + orbitOffset) * camDist,
        focusY + Math.max(0.55, scale * 0.45),
        _eiEnemyPos.z + Math.cos(baseAngle + orbitOffset) * camDist
      );

      // Smoothly fly in (0 -> 0.24), hold/slow orbit (0.24 -> 0.78), snap smoothly back (0.78 -> 1.0)
      let blend = 1;
      if (t < 0.24) {
        const u = t / 0.24;
        blend = 1 - Math.pow(1 - u, 3);
      } else if (t > 0.78) {
        const u = (t - 0.78) / 0.22;
        blend = 1 - u * u * u;
      }

      camera.position.lerpVectors(_eiSavedPos, _eiCamGoal, blend);
      camera.lookAt(_eiLookAt);
      const lookQuat = camera.quaternion.clone();
      camera.quaternion.slerpQuaternions(_eiSavedQuat, lookQuat, blend);

      renderer.render(scene, camera);
      camera.position.copy(_eiSavedPos);
      camera.quaternion.copy(_eiSavedQuat);

      if (t >= 1) finishEnemyIntro();
      return;
    }
  }

  if (document.hidden) return;
  // Render from over-the-shoulder 3P offset without altering true player eye position for AI/physics!
  if (thirdPersonMode && gameplayActive() && !deathAnimationActive) {
    _tpCamSavedPos.copy(camera.position);
    camera.getWorldDirection(_tpForward);
    _tpRight.crossVectors(_tpForward, _tpWorldUp).normalize();
    camera.position.addScaledVector(_tpForward, -4.35);
    camera.position.addScaledVector(_tpRight, 0.5);
    camera.position.y = noClipMode ? camera.position.y + 0.85 : Math.max(0.85, camera.position.y + 0.85);
    // Keep camera inside outer arena perimeter only when No Clip is off
    if (!noClipMode) {
      camera.position.x = THREE.MathUtils.clamp(camera.position.x, -23.6, 23.6);
      camera.position.z = THREE.MathUtils.clamp(camera.position.z, -48.6, 23.6);
    }
    renderer.render(scene, camera);
    camera.position.copy(_tpCamSavedPos);
  } else {
    renderer.render(scene, camera);
  }
}

renderer.setAnimationLoop(animate);
// Keep simulation & Co-op sync ticking even when browser throttles requestAnimationFrame in hidden/minimized tabs.
window.setInterval(() => {
  if (document.hidden && (currentWave > 0 || coop?.isActive())) animate();
}, 50);
