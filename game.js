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
import {createCoopClient, preloadPeerJS} from "./coop.js";
import {createWeaponAudio} from "./weapon-audio.js";
import {createWeaponLibrary, buildWeaponModel} from "./weapon-models.js";
import {createWeaponAnimator} from "./weapon-animator.js";
import {createWeaponVfx} from "./weapon-vfx.js";
import {createCharacterLibrary, createOperativeCharacter} from "./player-character.js";
import {batchStaticGroup} from "./mesh-batcher.js";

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

const authGateEl = document.querySelector("#auth-gate");
const GRAPHICS_STORAGE_KEY="neon-outpost-graphics-v1";
const GRAPHICS_ORDER=["very-low","low","medium","high","very-high"];
const GRAPHICS_PRESETS=Object.freeze({
  "very-low":{label:"VERY LOW",pixelRatio:.5,particles:.06,anisotropy:1,cameraFar:42,skyline:.1,modelDetail:1,animationNearStride:1,crowdThreshold:7,crowdAnimationStride:2,animationFarStride:4,animationFarDistance:9,visibilityInterval:.5,sightInterval:.55,navInterval:.55,abilityVisualStride:3,effectDensity:.1,povDetail:.3,povVisualStride:3,tracerStride:4,impactLimit:3,audioDistance:20,enemySoundBudget:1,hitFeedbackMs:120,repairDrones:4,repairSparkStride:5,toneMapping:false,transparentDetail:true},
  low:{label:"LOW",pixelRatio:.65,particles:.2,anisotropy:2,cameraFar:54,skyline:.32,modelDetail:1,animationNearStride:1,crowdThreshold:9,crowdAnimationStride:2,animationFarStride:3,animationFarDistance:12,visibilityInterval:.38,sightInterval:.42,navInterval:.42,abilityVisualStride:2,effectDensity:.25,povDetail:.5,povVisualStride:2,tracerStride:2,impactLimit:6,audioDistance:28,enemySoundBudget:2,hitFeedbackMs:90,repairDrones:4,repairSparkStride:3,toneMapping:false,transparentDetail:true},
  medium:{label:"MEDIUM",pixelRatio:.85,particles:.5,anisotropy:4,cameraFar:68,skyline:.65,modelDetail:1,animationNearStride:1,crowdThreshold:99,crowdAnimationStride:1,animationFarStride:2,animationFarDistance:17,visibilityInterval:.2,sightInterval:.32,navInterval:.32,abilityVisualStride:1,effectDensity:.55,povDetail:.75,povVisualStride:1,tracerStride:1,impactLimit:10,audioDistance:36,enemySoundBudget:3,hitFeedbackMs:65,repairDrones:4,repairSparkStride:2,toneMapping:true,transparentDetail:true},
  high:{label:"HIGH",pixelRatio:1,particles:.82,anisotropy:8,cameraFar:80,skyline:1,modelDetail:1,animationNearStride:1,crowdThreshold:99,crowdAnimationStride:1,animationFarStride:1,animationFarDistance:21,visibilityInterval:.12,sightInterval:.22,navInterval:.24,abilityVisualStride:1,effectDensity:.85,povDetail:.9,povVisualStride:1,tracerStride:1,impactLimit:16,audioDistance:44,enemySoundBudget:4,hitFeedbackMs:45,repairDrones:4,repairSparkStride:1,toneMapping:true,transparentDetail:true},
  "very-high":{label:"VERY HIGH",pixelRatio:1.3,particles:1,anisotropy:16,cameraFar:95,skyline:1,modelDetail:1,animationNearStride:1,crowdThreshold:99,crowdAnimationStride:1,animationFarStride:1,animationFarDistance:26,visibilityInterval:.075,sightInterval:.16,navInterval:.18,abilityVisualStride:1,effectDensity:1,povDetail:1,povVisualStride:1,tracerStride:1,impactLimit:24,audioDistance:50,enemySoundBudget:6,hitFeedbackMs:35,repairDrones:4,repairSparkStride:1,toneMapping:true,transparentDetail:true},
});

function probeGpuProfile(){
  let rendererName="";
  try{
    const c=document.createElement("canvas");c.width=1;c.height=1;
    const gl=c.getContext("webgl2",{failIfMajorPerformanceCaveat:false})||c.getContext("webgl",{failIfMajorPerformanceCaveat:false});
    if(gl){
      const dbg=gl.getExtension("WEBGL_debug_renderer_info");
      if(dbg)rendererName=String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)||"");
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  }catch{}
  const lower=rendererName.toLowerCase();
  const isSoftware=/swiftshader|llvmpipe|basic render|software/.test(lower);
  const isIntegrated=isSoftware||/intel|uhd|iris|hd graphics|vega|radeon\(tm\) graphics|mali|adreno|powervr/.test(lower);
  return {rendererName,isSoftware,isIntegrated};
}
const gpuProfile=probeGpuProfile();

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
  if(gpuProfile.isSoftware)score=Math.min(score,0);
  else if(gpuProfile.isIntegrated)score=Math.min(score,2);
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
  const wantAntialias = !isMobileDevice && !gpuProfile.isIntegrated && !['very-low', 'low'].includes(activeGraphicsPreset) && (window.devicePixelRatio || 1) <= 1.25 && (navigator.hardwareConcurrency || 8) > 4;
  const attempts = [
    { alpha: false, stencil: false, antialias: wantAntialias, powerPreference: "high-performance" },
    { alpha: false, stencil: false, antialias: false, powerPreference: "default" },
    { alpha: false, stencil: false, antialias: false, failIfMajorPerformanceCaveat: false },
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
let qualityLastStepDownAt=0;
let qualityUpgradeCooldownMs=35000;
let renderFrame=0;
let _lastStatusText="";
let _lastRegenText="";
let _lastRegenActive=null;
let _lastAmmoWarningHidden=null;
let _lastSpeedLinesActive=null;
let _lastCrosshairAiming=null;
let _lastSquadSignature="";
let _lastDisplayedFps=-1;
let _lastEnemyCountText="";
let _lastHealthHudKey="";
function setStatusTextCached(text){
  if(!statusEl||text===_lastStatusText)return;
  _lastStatusText=text;
  statusEl.textContent=text;
}
const keys = new Set();
const obstacles = [];
const shootableSurfaces = [];
const sharedShootableSurfaces = [];
const orbitalShootableSurfaces = [];
const beachShootableSurfaces = [];
function registerShootable(mesh, bucket = "shared") {
  if (!mesh) return mesh;
  mesh.userData.shootable = true;
  if (bucket === "orbital") orbitalShootableSurfaces.push(mesh);
  else if (bucket === "beach") beachShootableSurfaces.push(mesh);
  else sharedShootableSurfaces.push(mesh);
  return mesh;
}
function syncActiveShootableSurfaces() {
  shootableSurfaces.length = 0;
  for (let i = 0; i < sharedShootableSurfaces.length; i += 1) shootableSurfaces.push(sharedShootableSurfaces[i]);
  const mapList = activeMapId === "beach" ? beachShootableSurfaces : orbitalShootableSurfaces;
  for (let i = 0; i < mapList.length; i += 1) shootableSurfaces.push(mapList[i]);
}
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
  weaponAudio.stopReload();
  weaponAnimator?.triggerEquip();
  const weapon = activeWeapon();
  initAudio();
  weaponAudio.playEquip(weapon);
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

function basicMaterial(color) {
  const key=`basic:${color}`;
  if(!staticMaterialCache.has(key))staticMaterialCache.set(key,new THREE.MeshBasicMaterial({color}));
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
  const bucket = targetGroup === orbitalEnvGroup ? "orbital" : targetGroup === beachEnvGroup ? "beach" : "shared";
  registerShootable(mesh, bucket);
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

function createInteractionHighlight(group,color,explicitSources=null){
  const highlightMaterial=new THREE.MeshBasicMaterial({
    color,transparent:true,opacity:.38,depthTest:false,depthWrite:false,
    side:THREE.BackSide,blending:THREE.AdditiveBlending,
  });
  let sourceMeshes;
  if(Array.isArray(explicitSources)&&explicitSources.length){
    sourceMeshes=explicitSources.filter((part)=>part?.isMesh);
  }else{
    sourceMeshes=[];
    group.traverse((part)=>{if(part.isMesh&&!part.userData.interactionHighlight)sourceMeshes.push(part);});
  }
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
ground.renderOrder = -3;
scene.add(ground);
registerShootable(ground, "shared");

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
  const beacon=new THREE.Mesh(new THREE.OctahedronGeometry(.38,0),basicMaterial(color));beacon.position.set(x,1.35,z);orbitalEnvGroup.add(beacon);
  addBox(x,.7,z,.22,1.2,.22,0x233a43,false,orbitalEnvGroup,orbitalObstacles);
  for(let spoke=0;spoke<4;spoke+=1){const angle=spoke*Math.PI/2;addStrip(x+Math.sin(angle)*1.2,z+Math.cos(angle)*1.2,.07,1.1,color,orbitalEnvGroup);}
}

// A playable auxiliary map linked to the main outpost by two ground-level bridges.
const auxiliaryFloor=new THREE.Mesh(new THREE.PlaneGeometry(32,20.5),groundMaterial);
auxiliaryFloor.rotation.x=-Math.PI/2;auxiliaryFloor.position.set(0,.002,-39.25);
auxiliaryFloor.receiveShadow=true;auxiliaryFloor.renderOrder=-3;scene.add(auxiliaryFloor);registerShootable(auxiliaryFloor, "shared");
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
      const lampBulb=new THREE.Mesh(new THREE.OctahedronGeometry(.16,0),basicMaterial(bridgeColor));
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
  const bulb=new THREE.Mesh(new THREE.OctahedronGeometry(.22),basicMaterial(color));bulb.position.set(x,3,z);orbitalEnvGroup.add(bulb);
}

// Lightweight primitives for small 25cm repair drones & trim details (12 tris vs 300-tri RoundedBox!)
const droneSimpleBoxGeo=new THREE.BoxGeometry(1,1,1);
const droneSimpleTorusGeo=new THREE.TorusGeometry(.5,.08,5,12);
const droneSimpleSphereGeo=new THREE.SphereGeometry(.5,7,5);
const _batchProtectedGeos=new Set([
  unitBoxGeometry,unitSphereGeometry,unitCylinderGeometry,unitConeGeometry,unitTorusGeometry,
  unitCapsuleGeometry,unitDiamondGeometry,droneSimpleBoxGeo,droneSimpleTorusGeo,droneSimpleSphereGeo,
]);

const sharedDockedDroneBodyMat=new THREE.MeshStandardMaterial({vertexColors:true,emissive:0x062e18,emissiveIntensity:.35,roughness:.32,metalness:.82});
let _cachedDockedDroneGeos=null;
function _buildDockedDroneTemplate(bodyMat,metalMat,darkMat,glowMat){
  const temp=new THREE.Group();
  const body=new THREE.Mesh(droneSimpleBoxGeo,bodyMat);body.scale.set(.42,.18,.34);temp.add(body);
  const canopy=new THREE.Mesh(droneSimpleBoxGeo,darkMat);canopy.scale.set(.25,.075,.22);canopy.position.set(0,.14,-.015);temp.add(canopy);
  const armor=new THREE.Mesh(droneSimpleBoxGeo,metalMat);armor.scale.set(.3,.035,.25);armor.position.set(0,.205,-.015);temp.add(armor);
  const spine=new THREE.Mesh(droneSimpleBoxGeo,darkMat);spine.scale.set(.1,.055,.4);spine.position.set(0,.06,-.02);temp.add(spine);
  const crossbar=new THREE.Mesh(droneSimpleBoxGeo,metalMat);crossbar.scale.set(.84,.045,.075);crossbar.position.y=.035;temp.add(crossbar);
  for(const side of [-1,1]){
    const nacelle=new THREE.Mesh(droneSimpleBoxGeo,bodyMat);nacelle.scale.set(.17,.12,.25);nacelle.position.set(side*.4,.045,0);temp.add(nacelle);
    const rotor=new THREE.Mesh(droneSimpleTorusGeo,glowMat);rotor.scale.setScalar(.115);rotor.position.set(side*.4,.19,0);rotor.rotation.x=Math.PI/2;temp.add(rotor);
    const bladeA=new THREE.Mesh(droneSimpleBoxGeo,metalMat);bladeA.scale.set(.19,.012,.026);bladeA.position.set(side*.4,.19,0);temp.add(bladeA);
    const bladeB=bladeA.clone();bladeB.rotation.y=Math.PI/2;temp.add(bladeB);
    const rotorHub=new THREE.Mesh(droneSimpleSphereGeo,glowMat);rotorHub.scale.setScalar(.036);rotorHub.position.set(side*.4,.19,0);temp.add(rotorHub);
    const guard=new THREE.Mesh(droneSimpleTorusGeo,darkMat);guard.scale.setScalar(.145);guard.position.set(side*.4,.185,0);guard.rotation.x=Math.PI/2;temp.add(guard);
    const stabilizer=new THREE.Mesh(droneSimpleBoxGeo,metalMat);stabilizer.scale.set(.055,.055,.21);stabilizer.position.set(side*.5,.015,-.13);stabilizer.rotation.y=side*.28;temp.add(stabilizer);
  }
  const visor=new THREE.Mesh(droneSimpleBoxGeo,darkMat);visor.scale.set(.29,.085,.055);visor.position.set(0,.015,.325);temp.add(visor);
  for(const x of [-.085,0,.085]){
    const lens=new THREE.Mesh(droneSimpleSphereGeo,glowMat);lens.scale.set(.035,.035,.018);lens.position.set(x,.02,.36);temp.add(lens);
  }
  for(const side of [-1,1]){
    const prong=new THREE.Mesh(droneSimpleBoxGeo,metalMat);prong.scale.set(.055,.045,.25);prong.position.set(side*.13,-.09,.35);prong.rotation.x=-.18;prong.rotation.y=-side*.12;temp.add(prong);
    const tip=new THREE.Mesh(unitConeGeometry,glowMat);tip.scale.set(.045,.1,.045);tip.position.set(side*.16,-.13,.49);tip.rotation.x=Math.PI/2;temp.add(tip);
  }
  const emitter=new THREE.Mesh(unitCylinderGeometry,glowMat);emitter.scale.set(.075,.035,.075);emitter.position.set(0,-.18,.035);temp.add(emitter);
  const emitterGuard=new THREE.Mesh(droneSimpleTorusGeo,darkMat);emitterGuard.scale.setScalar(.105);emitterGuard.position.set(0,-.185,.035);emitterGuard.rotation.x=Math.PI/2;temp.add(emitterGuard);

  // Bake each non-glow part's material color into vertex colors so all 3 metallic
  // materials collapse into 1 shared geometry + 1 shared glow geometry across all 20 docks!
  const bakedGeos=[];
  const colorMatMap=new Map([[bodyMat,bodyMat.color],[metalMat,metalMat.color],[darkMat,darkMat.color]]);
  for(let i=0;i<temp.children.length;i+=1){
    const ch=temp.children[i];
    const col=colorMatMap.get(ch.material);
    if(!col)continue;
    const g=ch.geometry.clone();
    const count=g.attributes.position.count;
    const arr=new Float32Array(count*3);
    for(let k=0;k<count;k+=1){arr[k*3]=col.r;arr[k*3+1]=col.g;arr[k*3+2]=col.b;}
    g.setAttribute("color",new THREE.BufferAttribute(arr,3));
    ch.geometry=g;
    ch.material=sharedDockedDroneBodyMat;
    bakedGeos.push(g);
  }
  batchStaticGroup(temp,{sharedGeometries:_batchProtectedGeos});
  let bodyGeo=null,glowGeo=null;
  temp.traverse((o)=>{
    if(!o.isMesh)return;
    if(o.material===sharedDockedDroneBodyMat)bodyGeo=o.geometry;
    else if(o.material===glowMat)glowGeo=o.geometry;
  });
  for(const g of bakedGeos)if(g!==bodyGeo&&g!==glowGeo)g.dispose();
  return {bodyGeo,glowGeo};
}

// Five physical squad slots: captured units are processed behind glass, one per machine.
function createRepairDroneModel(bodyMaterial,metalMaterial,darkMaterial,glowMaterial,{staticDocked=false}={}){
  const group=new THREE.Group();
  group.scale.setScalar(.7);
  if(staticDocked){
    if(!_cachedDockedDroneGeos)_cachedDockedDroneGeos=_buildDockedDroneTemplate(bodyMaterial,metalMaterial,darkMaterial,glowMaterial);
    if(_cachedDockedDroneGeos.bodyGeo)group.add(new THREE.Mesh(_cachedDockedDroneGeos.bodyGeo,sharedDockedDroneBodyMat));
    if(_cachedDockedDroneGeos.glowGeo)group.add(new THREE.Mesh(_cachedDockedDroneGeos.glowGeo,glowMaterial));
    return group;
  }

  // Compact armored fuselage with a layered medical-tool silhouette.
  const body=new THREE.Mesh(droneSimpleBoxGeo,bodyMaterial);body.scale.set(.42,.18,.34);group.add(body);
  const canopy=new THREE.Mesh(droneSimpleBoxGeo,darkMaterial);canopy.scale.set(.25,.075,.22);canopy.position.set(0,.14,-.015);group.add(canopy);
  const armor=new THREE.Mesh(droneSimpleBoxGeo,metalMaterial);armor.scale.set(.3,.035,.25);armor.position.set(0,.205,-.015);group.add(armor);
  const spine=new THREE.Mesh(droneSimpleBoxGeo,darkMaterial);spine.scale.set(.1,.055,.4);spine.position.set(0,.06,-.02);group.add(spine);

  const crossbar=new THREE.Mesh(droneSimpleBoxGeo,metalMaterial);crossbar.scale.set(.84,.045,.075);crossbar.position.y=.035;group.add(crossbar);
  const rotors=[];
  for(const side of [-1,1]){
    const nacelle=new THREE.Mesh(droneSimpleBoxGeo,bodyMaterial);nacelle.scale.set(.17,.12,.25);nacelle.position.set(side*.4,.045,0);group.add(nacelle);
    const rotorAssembly=new THREE.Group();rotorAssembly.position.set(side*.4,.19,0);group.add(rotorAssembly);rotors.push(rotorAssembly);
    const rotor=new THREE.Mesh(droneSimpleTorusGeo,glowMaterial);rotor.scale.setScalar(.115);rotor.rotation.x=Math.PI/2;rotorAssembly.add(rotor);
    const bladeA=new THREE.Mesh(droneSimpleBoxGeo,metalMaterial);bladeA.scale.set(.19,.012,.026);rotorAssembly.add(bladeA);
    const bladeB=bladeA.clone();bladeB.rotation.y=Math.PI/2;rotorAssembly.add(bladeB);
    const rotorHub=new THREE.Mesh(droneSimpleSphereGeo,glowMaterial);rotorHub.scale.setScalar(.036);rotorAssembly.add(rotorHub);
    const guard=new THREE.Mesh(droneSimpleTorusGeo,darkMaterial);guard.scale.setScalar(.145);guard.position.set(side*.4,.185,0);guard.rotation.x=Math.PI/2;group.add(guard);
    const stabilizer=new THREE.Mesh(droneSimpleBoxGeo,metalMaterial);stabilizer.scale.set(.055,.055,.21);stabilizer.position.set(side*.5,.015,-.13);stabilizer.rotation.y=side*.28;group.add(stabilizer);
  }

  // Forward sensor face and articulated-looking repair prongs.
  const visor=new THREE.Mesh(droneSimpleBoxGeo,darkMaterial);visor.scale.set(.29,.085,.055);visor.position.set(0,.015,.325);group.add(visor);
  const eyes=[];
  for(const x of [-.085,0,.085]){
    const lens=new THREE.Mesh(droneSimpleSphereGeo,glowMaterial);lens.scale.set(.035,.035,.018);lens.position.set(x,.02,.36);group.add(lens);eyes.push(lens);
  }
  const eye=eyes[1];
  for(const side of [-1,1]){
    const prong=new THREE.Mesh(droneSimpleBoxGeo,metalMaterial);prong.scale.set(.055,.045,.25);prong.position.set(side*.13,-.09,.35);prong.rotation.x=-.18;prong.rotation.y=-side*.12;group.add(prong);
    const tip=new THREE.Mesh(unitConeGeometry,glowMaterial);tip.scale.set(.045,.1,.045);tip.position.set(side*.16,-.13,.49);tip.rotation.x=Math.PI/2;group.add(tip);
  }
  const emitter=new THREE.Mesh(unitCylinderGeometry,glowMaterial);emitter.scale.set(.075,.035,.075);emitter.position.set(0,-.18,.035);group.add(emitter);
  const emitterGuard=new THREE.Mesh(droneSimpleTorusGeo,darkMaterial);emitterGuard.scale.setScalar(.105);emitterGuard.position.set(0,-.185,.035);emitterGuard.rotation.x=Math.PI/2;group.add(emitterGuard);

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
const repairStationBaseGeometry=new RoundedBoxGeometry(3.82,.18,2.48,1,.06);
const repairStationFasciaGeometry=new RoundedBoxGeometry(3.36,.34,.22,1,.045);
const repairStationBeamGeometry=new RoundedBoxGeometry(3.44,.24,.28,1,.04);
const repairStationBraceGeometry=new RoundedBoxGeometry(.18,3.12,.18,1,.035);
const repairStationPodGeometry=new RoundedBoxGeometry(.34,1.36,.46,1,.055);
const repairStationPanelGeometry=new RoundedBoxGeometry(1.72,.72,.1,1,.035);
const repairStationCollarGeometry=new THREE.TorusGeometry(1.31,.075,6,20);
const repairStationCollarMaterial=material(0x294b55,.25,.9);
const sharedDockFrameMaterial=material(0x263d47,.3,.86);
const sharedDockDarkMaterial=material(0x071015,.52,.72);
const sharedDockDroneMaterial=new THREE.MeshStandardMaterial({color:0x165331,emissive:0x0b5e32,emissiveIntensity:.58,roughness:.26,metalness:.82});
const sharedDockGlowMaterial=new THREE.MeshBasicMaterial({color:0x4dff8a});
const sharedRepairMetal=material(0x415b66,.26,.9);
const sharedRepairDark=material(0x101a20,.42,.78);
const sharedRepairCopper=material(0xa96c2d,.25,.88);
const sharedRepairArmor=material(0x284a55,.24,.92);
const sharedCrackMat=new THREE.MeshBasicMaterial({color:0x1a0806,transparent:true,opacity:.55,side:THREE.DoubleSide,depthWrite:false});
const sharedBayBaseMat=material(0x1c3039,.42,.72);
const sharedBayBackMat=material(0x243d47,.38,.68);
const sharedBayPillarMat=material(0x314d58,.34,.7);
const sharedBaySlashMat=new THREE.MeshBasicMaterial({color:0xff6272});
const tamingBayStaticGroup=new THREE.Group();
scene.add(tamingBayStaticGroup);
const machineProtectedGeos=new Set([
  ..._batchProtectedGeos,repairStationBaseGeometry,repairStationFasciaGeometry,
  repairStationBeamGeometry,repairStationBraceGeometry,repairStationPodGeometry,
  repairStationPanelGeometry,repairStationCollarGeometry,
]);

for(let slot=0;slot<5;slot+=1){
  const machine=new THREE.Group();machine.position.set(-10+slot*5,0,-47);scene.add(machine);
  const lowerPlinth=new THREE.Mesh(repairStationBaseGeometry,repairStationDark);lowerPlinth.position.y=.09;lowerPlinth.receiveShadow=true;machine.add(lowerPlinth);
  const base=new THREE.Mesh(new THREE.BoxGeometry(3.5,.35,2.2),sharedBayBaseMat);base.position.y=.18;base.receiveShadow=true;base.userData.bayShootable=true;machine.add(base);
  const frontFascia=new THREE.Mesh(repairStationFasciaGeometry,repairStationArmor);frontFascia.position.set(0,.35,1.12);machine.add(frontFascia);
  for(const x of [-1.22,-.72,.72,1.22]){
    const vent=new THREE.Mesh(droneSimpleBoxGeo,repairStationGlow);vent.scale.set(.26,.045,.018);vent.position.set(x,.35,1.238);machine.add(vent);
  }
  const back=new THREE.Mesh(new THREE.BoxGeometry(3.25,3.25,.35),sharedBayBackMat);back.position.set(0,1.8,-.92);back.userData.bayShootable=true;machine.add(back);
  for(const x of [-1.48,1.48]){
    const pillar=new THREE.Mesh(new THREE.BoxGeometry(.22,3.15,.22),sharedBayPillarMat);pillar.position.set(x,1.72,0);machine.add(pillar);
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
  const slashA=new THREE.Mesh(new THREE.BoxGeometry(.31,.055,.025),sharedBaySlashMat);slashA.position.copy(removeButton.position);slashA.position.z+=.07;slashA.rotation.z=.78;machine.add(slashA);
  const slashB=slashA.clone();slashB.rotation.z=-.78;machine.add(slashB);
  const slotLight=new THREE.Mesh(new THREE.SphereGeometry(.1,8,6),new THREE.MeshBasicMaterial({color:0x43f4d0,transparent:true,opacity:.3}));slotLight.position.set(0,2.5,.3);machine.add(slotLight);
  // The scanners stay in the chamber, while the two articulated tools retract
  // into armored side bays whenever the five-second taming cycle is inactive.
  const repairRig=new THREE.Group();repairRig.visible=true;machine.add(repairRig);
  const repairArmRig=new THREE.Group();repairArmRig.visible=false;repairRig.add(repairArmRig);
  const repairArms=[],repairHatches=[];
  const repairMetal=sharedRepairMetal,repairDark=sharedRepairDark;
  const repairCopper=sharedRepairCopper,repairArmor=sharedRepairArmor;
  const repairGlow=new THREE.MeshBasicMaterial({color:0x72f6ff,transparent:true,opacity:.9});
  for(const side of [-1,1]){
    const bay=new THREE.Group();bay.position.set(side*1.29,2.38,-.48);repairRig.add(bay);
    const recess=new THREE.Mesh(new RoundedBoxGeometry(.62,1.22,.24,1,.055),repairDark);bay.add(recess);
    const bayFrame=new THREE.Mesh(new THREE.TorusGeometry(.39,.045,5,4),repairMetal);bayFrame.scale.y=1.45;bayFrame.rotation.z=Math.PI/4;bayFrame.position.z=.14;bay.add(bayFrame);
    const upperHatch=new THREE.Mesh(new RoundedBoxGeometry(.55,.48,.1,1,.035),repairArmor);upperHatch.position.set(0,.27,.2);bay.add(upperHatch);
    const lowerHatch=new THREE.Mesh(new RoundedBoxGeometry(.55,.48,.1,1,.035),repairArmor);lowerHatch.position.set(0,-.27,.2);bay.add(lowerHatch);
    const hatchSeam=new THREE.Mesh(droneSimpleBoxGeo,repairGlow.clone());hatchSeam.scale.set(.21,.018,.012);hatchSeam.position.set(0,0,.26);bay.add(hatchSeam);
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
  const dockFrameMaterial=sharedDockFrameMaterial;
  const dockDarkMaterial=sharedDockDarkMaterial;
  const dockDroneMaterial=sharedDockDroneMaterial;
  const dockGlowMaterial=sharedDockGlowMaterial;
  for(const side of [-1,1])for(let tier=0;tier<2;tier+=1){
    const dock=new THREE.Group();dock.position.set(side*1.72,.82+tier*1.12,.18);machine.add(dock);
    const backplate=new THREE.Mesh(droneSimpleBoxGeo,dockDarkMaterial);backplate.scale.set(.64,.54,.12);backplate.position.z=-.22;dock.add(backplate);
    for(const y of [-.29,.29]){const rail=new THREE.Mesh(droneSimpleBoxGeo,dockFrameMaterial);rail.scale.set(.72,.07,.58);rail.position.y=y;dock.add(rail);}
    for(const x of [-.36,.36]){const rail=new THREE.Mesh(droneSimpleBoxGeo,dockFrameMaterial);rail.scale.set(.07,.58,.58);rail.position.x=x;dock.add(rail);}
    const droneModel=createRepairDroneModel(dockDroneMaterial,dockFrameMaterial,dockDarkMaterial,dockGlowMaterial,{staticDocked:true});droneModel.position.set(0,0,.08);dock.add(droneModel);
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
  // Build interaction silhouette FIRST while base/back live on machine, then move
  // all static chassis + dock frames + shootable base/back into ONE shared bay group!
  const interactionHighlight=createInteractionHighlight(machine,0x35ff82,[base,back,glass]);
  const machineSkip=new Set([
    glass,ring,removeButton,slotLight,repairArmRig,recoveryRingGreen,recoveryRingYellow,
    label,carryLabel,...droneDocks.map((d)=>d.droneModel),
    ...repairScanners,...repairSparks,
    ...repairHatches.flatMap((h)=>[h.upperHatch,h.lowerHatch,h.hatchSeam]),
  ]);
  machine.updateMatrixWorld(true);
  const staticLeaves=[];
  const collectStatic=(obj)=>{
    if(machineSkip.has(obj))return;
    if(obj.isMesh&&obj.children.length===0){staticLeaves.push(obj);return;}
    for(let i=0;i<obj.children.length;i+=1)collectStatic(obj.children[i]);
  };
  collectStatic(machine);
  for(let i=0;i<staticLeaves.length;i+=1)tamingBayStaticGroup.attach(staticLeaves[i]);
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
  const crackPlate=new THREE.Mesh(new THREE.PlaneGeometry(2.1,2.2),sharedCrackMat);
  crackPlate.position.set(0,1.62,1.12);
  brokenOverlay.add(crackPlate);
  batchStaticGroup(brokenOverlay,{skipRoots:new Set([crackPlate])});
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
// Merge ALL 5 Taming Machines' static chassis, dock frames & shootable bases into ~11 shared draw calls!
batchStaticGroup(tamingBayStaticGroup,{
  sharedGeometries:machineProtectedGeos,
  getBucketTag:(m)=>m.userData.bayShootable?"shootable":"chassis",
  onMerged:(merged,tag)=>{if(tag==="shootable")registerShootable(merged,"shared");},
});

// Demolition chute for carried robots the player does not want to tame.
{
  const group=new THREE.Group();group.position.set(13,0,-39);scene.add(group);
  const armorMat=new THREE.MeshStandardMaterial({color:0x271c22,roughness:.42,metalness:.78});
  const edgeMat=new THREE.MeshStandardMaterial({color:0x53616a,roughness:.3,metalness:.9});
  const darkMat=new THREE.MeshStandardMaterial({color:0x090b0e,roughness:.6,metalness:.72});
  const redMat=new THREE.MeshBasicMaterial({color:0xff3048,transparent:true,opacity:.78});
  const hazardMat=new THREE.MeshBasicMaterial({color:0xff9b35});
  const base=new THREE.Mesh(new RoundedBoxGeometry(4.7,.38,4.15,1,.12),edgeMat);base.position.y=.2;group.add(base);registerShootable(base, "shared");
  const body=new THREE.Mesh(new RoundedBoxGeometry(3.75,3.15,2.7,1,.14),armorMat);body.position.set(0,1.82,-.38);group.add(body);registerShootable(body, "shared");
  const rearPlate=new THREE.Mesh(new THREE.BoxGeometry(3.35,2.7,.16),edgeMat);rearPlate.position.set(0,1.85,-1.78);group.add(rearPlate);

  // Deep intake hopper with armored frame and a recessed black crusher chamber.
  const mouth=new THREE.Mesh(new THREE.PlaneGeometry(2.72,1.65),new THREE.MeshBasicMaterial({color:0x020305,side:THREE.DoubleSide}));mouth.position.set(0,1.62,1.42);group.add(mouth);
  for(const side of [-1,1]){
    const cheek=new THREE.Mesh(new RoundedBoxGeometry(.48,2.55,.88,1,.08),edgeMat);cheek.position.set(side*1.64,1.65,1.08);cheek.rotation.z=side*.08;group.add(cheek);
    const pistonCase=new THREE.Mesh(new THREE.CylinderGeometry(.17,.2,1.65,10),darkMat);pistonCase.position.set(side*2.02,1.75,.15);group.add(pistonCase);
    const pistonRod=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,1.22,8),new THREE.MeshBasicMaterial({color:0xff5669}));pistonRod.position.set(side*2.02,1.8,.5);group.add(pistonRod);
    const sideVent=new THREE.Mesh(new THREE.BoxGeometry(.13,1.15,1.05),darkMat);sideVent.position.set(side*1.94,1.65,-.55);group.add(sideVent);
    for(let vent=0;vent<4;vent+=1){const fin=new THREE.Mesh(new THREE.BoxGeometry(.06,.1,.88),edgeMat);fin.position.set(side*2.02,1.28+vent*.25,-.55);group.add(fin);}
  }
  const topBeam=new THREE.Mesh(new RoundedBoxGeometry(3.45,.5,.92,1,.08),edgeMat);topBeam.position.set(0,2.98,1.04);group.add(topBeam);
  const lowerLip=new THREE.Mesh(new RoundedBoxGeometry(3.42,.42,1.05,1,.07),edgeMat);lowerLip.position.set(0,.48,1.14);lowerLip.rotation.x=-.09;group.add(lowerLip);

  // Counter-rotating dismantling drums remain visible inside the intake (batched per drum: 18 -> 4 draws!).
  const crusherDrums=[];
  for(const y of [1.28,1.9]){
    const drumPivot=new THREE.Group();drumPivot.position.set(0,y,1.52);drumPivot.rotation.z=Math.PI/2;group.add(drumPivot);crusherDrums.push(drumPivot);
    const drumBody=new THREE.Mesh(new THREE.CylinderGeometry(.25,.25,2.45,10),darkMat);drumPivot.add(drumBody);
    for(let tooth=0;tooth<8;tooth+=1){
      const angle=tooth/8*Math.PI*2;
      const ridge=new THREE.Mesh(new THREE.BoxGeometry(.12,2.58,.07),edgeMat);ridge.rotation.z=Math.PI/2;ridge.rotation.y=angle;drumPivot.add(ridge);
    }
    batchStaticGroup(drumPivot);
  }
  const crusherJaws=[];
  for(const [jawY,direction] of [[2.42,-1],[.82,1]]){
    const jaw=new THREE.Group();jaw.position.y=jawY;group.add(jaw);crusherJaws.push({group:jaw,baseY:jawY,direction});
    for(let tooth=0;tooth<7;tooth+=1){
      const fang=new THREE.Mesh(new THREE.ConeGeometry(.13,.38,4),edgeMat);fang.position.set(-1.14+tooth*.38,0,1.58);fang.rotation.z=direction<0?Math.PI:0;jaw.add(fang);
    }
    batchStaticGroup(jaw);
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
  batchStaticGroup(group,{
    skipRoots:new Set([
      base,body,ring,light,screen,core,label,carryLabel,
      ...crusherDrums,...crusherJaws.map((j)=>j.group),...warningLights,
    ]),
    sharedGeometries:_batchProtectedGeos,
  });
  const interactionHighlight=createInteractionHighlight(group,0xff203f,[base,body]);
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
  const base = new THREE.Mesh(new RoundedBoxGeometry(3.4, .36, 2.2, 1, .08), cabinetMat);
  base.position.y = .18;
  group.add(base);
  registerShootable(base, "shared");
  const body = new THREE.Mesh(new RoundedBoxGeometry(2.85, 3.05, 1.65, 1, .12), cabinetMat);
  body.position.set(0, 1.82, -.15);
  group.add(body);
  registerShootable(body, "shared");
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new RoundedBoxGeometry(.16, 3.18, .22, 1, .04), trimMat);
    pillar.position.set(side * 1.46, 1.86, .66);
    group.add(pillar);
  }
  const marquee = new THREE.Mesh(new RoundedBoxGeometry(3.15, .52, .34, 1, .06), trimMat);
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
  const displayHalo = new THREE.Mesh(new THREE.TorusGeometry(.42, .018, 6, 20), displayHaloMat);
  displayHalo.rotation.y = Math.PI / 2;
  displayPivot.add(displayHalo);
  // Batch static cabinet trim, pillars, marquee, chamber shelves & rails (24 -> ~13 draws!)
  batchStaticGroup(group, {
    skipRoots: new Set([base, body, leverArm, leverKnob, beacon, screen, ring, label, promptLabel, displayPivot, glassFront, ...reels.map((r) => r.mesh)]),
    sharedGeometries: _batchProtectedGeos,
  });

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
    built.group.scale.setScalar(1.12);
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
  weaponAudio.stopReload();
  weaponAnimator?.triggerEquip();
  syncWeaponHud();

  initAudio();
  weaponAudio.playEquip(won);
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
    cyberBeacons.push({ mesh: beacon, mat: bMat, phase: i * 1.1 });
  }
}

// Towers, overhead crossbeams and signal lights.
for (const x of [-20, 20]) {
  for (const z of [-20, 20]) {
    addBox(x, 4, z, 1, 8, 1, 0x273b40, true, orbitalEnvGroup, orbitalObstacles);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(.14, 10, 8),
      basicMaterial(0x43f4d0)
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
    const g = new THREE.PlaneGeometry(radius * 2.4, radius * 2.4, 28, 28);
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
  const oceanGeo = new THREE.PlaneGeometry(300, 300, 36, 36);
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

        // Fast multiply-chain caustics & Fresnel (avoids expensive per-pixel pow/exp2/log2!)
        float cBase = max(0.0, 0.5 + 0.32 * w2 + 0.26 * w3 + 0.22 * w4);
        float c2 = cBase * cBase;
        float caustic = c2 * c2;
        waterCol += mix(vec3(0.05, 0.14, 0.20), vec3(0.16, 0.34, 0.30), uDayFactor) * caustic * (1.0 - depthT) * 0.48;

        float f1 = 1.0 - max(dot(viewDir, N), 0.0);
        float f2 = f1 * f1;
        float fresnel = f2 * f2;
        vec3 skyRefl = mix(uSkyReflLow, uSkyReflHigh, smoothstep(0.05, 0.85, -viewDir.z));
        vec3 col = mix(waterCol, skyRefl, clamp(fresnel * 0.58 + 0.05, 0.0, 0.68));

        // Dynamic sun-path golden glitter during day/sunset OR silver moon-path shimmer at night
        vec3 celestialDir = normalize(uSunPos - vWorldPos);
        vec3 H = normalize(celestialDir + viewDir);
        float ndh = max(dot(N, H), 0.0);
        float s2 = ndh * ndh;
        float s4 = s2 * s2;
        float s8 = s4 * s4;
        float s16 = s8 * s8;
        float specMed = s16 * s4;
        float s32 = s16 * s16;
        float s64 = s32 * s32;
        float specTight = s64 * s32 * s16;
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
  const warmGlowTex = makeWarmGlowTex();
  const warmGlowSpriteMat = new THREE.PointsMaterial({
    map: warmGlowTex,
    size: 1.55,
    sizeAttenuation: true,
    transparent: true,
    opacity: .65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const warmGlowCoords = [];
  const addWarmGlowPoint = (x, y, z) => { warmGlowCoords.push(x, y, z); };
  const torchFlameOuterMat = new THREE.MeshBasicMaterial({ color: 0xff7722, transparent: true, opacity: .92 });
  const torchFlameInnerMat = new THREE.MeshBasicMaterial({ color: 0xffea8a });

  // Warm coastal sand-bounce fill light (Beach only! Eliminates harsh black backlit rock/palm shadows!)
  const beachFillLight = new THREE.DirectionalLight(0xffe0b5, 1.38);
  beachFillLight.position.set(-26, 18, 44);
  beachEnvGroup.add(beachFillLight);

  // 1. Vast 3D animated tropical ocean (rendered AFTER opaque ground/pier for Hardware Early-Z!)
  const ocean = new THREE.Mesh(oceanGeo, oceanShaderMat);
  ocean.position.set(0, -.36, -6);
  ocean.renderOrder = 2;
  beachEnvGroup.add(ocean);

  // 2. Seamless organic sloping beach shoreline skirt (exact world-matched sand UVs — ZERO straight edge line!)
  const skirtSandMap = beachSandMaps.map.clone();
  skirtSandMap.needsUpdate = true;
  skirtSandMap.repeat.set(11.52, 13.44);
  const skirtSandBump = beachSandMaps.bump.clone();
  skirtSandBump.needsUpdate = true;
  skirtSandBump.repeat.set(11.52, 13.44);

  const skirtGeo = new THREE.PlaneGeometry(96, 112, 48, 54);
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
  islandSkirt.renderOrder = -2;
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
    registerShootable(main, "beach");
    registerShootable(spire, "beach");
    registerShootable(shoulder, "beach");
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
        registerShootable(bag, "beach");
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
    addWarmGlowPoint(lx, 1.88, lz);
    beachEnvGroup.add(lantern);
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
      torchGroup.add(sconceStick, cup, flameOut, flameIn);
      // Record exact world glow position so all 58 torches/lamps render in 1 single Points draw call!
      const lxOff = side * 1.24;
      const lzOff = inwardSign * (.34 + Math.sin(.22) * .55);
      const wx = edgeZ ? gx + lxOff : gx + lzOff;
      const wz = edgeZ ? gz + lzOff : gz - lxOff;
      addWarmGlowPoint(wx, 1.92 + Math.cos(.22) * .55, wz);
      deco.add(brace, torchGroup);
    }
    beachEnvGroup.add(deco);
    beachGateDecos.push(deco);
  }

  // --- WEATHERED TIMBER PIER & MULTI-TIER THATCHED TIKI CANOPY (5 Taming Machines + Slot Machine) ---
  const pierDeck = new THREE.Mesh(new RoundedBoxGeometry(32.2, .32, 20.6, 1, .04), woodPlankMat);
  pierDeck.position.set(0, -.14, -39.25);
  pierDeck.renderOrder = -2;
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
    addWarmGlowPoint(px, 4.35, pz);
    beachEnvGroup.add(lamp);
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
        addWarmGlowPoint(bulb.position.x, bulb.position.y, bulb.position.z);
        beachEnvGroup.add(bulb);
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

  // Render all 58 torch, corner lantern & string-light warm halos in ONE draw call!
  if (warmGlowCoords.length > 0) {
    const warmGlowGeo = new THREE.BufferGeometry();
    warmGlowGeo.setAttribute("position", new THREE.Float32BufferAttribute(warmGlowCoords, 3));
    const warmGlowPoints = new THREE.Points(warmGlowGeo, warmGlowSpriteMat);
    beachEnvGroup.add(warmGlowPoints);
  }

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

let _startupCompiled = false;
let _navGridInitialized = false;
function applyArenaMap(mapId = "orbital") {
  activeMapId = mapId === "beach" ? "beach" : "orbital";
  const isBeach = activeMapId === "beach";
  orbitalEnvGroup.visible = !isBeach;
  beachEnvGroup.visible = isBeach;

  obstacles.length = 0;
  obstacles.push(...sharedObstacles, ...(isBeach ? beachObstacles : orbitalObstacles));
  syncActiveShootableSurfaces();
  if (_navGridInitialized) {
    buildNavigationGrid();
    rebuildFlowField();
    if (typeof enemies !== "undefined") {
      for (let i = 0; i < enemies.length; i += 1) {
        enemies[i].pathVersion = -1;
        enemies[i].pathRebuildAt = 0;
      }
    }
  }

  ground.material = isBeach ? beachSandMaterial : groundMaterial;
  auxiliaryFloor.material = isBeach ? beachSandMaterial : groundMaterial;

  if (isBeach) {
    if (worldParticles?.material) {
      worldParticles.material.color.setHex(0xffe8b0);
      worldParticles.material.opacity = .16;
    }
    updateBeachDayNightCycle(0);
  } else {
    scene.background.setHex(0x030712);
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
  // Pre-compile active map shaders cleanly on map switch (after startup, on menu) so combat never stalls!
  if (_startupCompiled && typeof renderer !== "undefined" && typeof camera !== "undefined" && !gameplayActive()) {
    try { renderer.compile(scene, camera); } catch {}
  }
}

const spawnGateFrameMats=[
  new THREE.MeshStandardMaterial({color:0x344d53,roughness:.38,metalness:.72}),
  new THREE.MeshStandardMaterial({color:0x2d444c,roughness:.38,metalness:.72}),
];
const spawnGateStripMats=[
  new THREE.MeshBasicMaterial({color:0x43f4d0}),
  new THREE.MeshBasicMaterial({color:0xff8b3d}),
];
const spawnGateStaticGroup=new THREE.Group();
scene.add(spawnGateStaticGroup);

function buildSpawnGate(point,index){
  const [x,z]=point;const edgeZ=Math.abs(z)>20;
  const group=new THREE.Group();group.position.set(x,0,z);if(!edgeZ)group.rotation.y=Math.PI/2;scene.add(group);
  const parity=index%2;
  const frameMaterial=spawnGateFrameMats[parity];
  const gateColor=parity?0xff8b3d:0x43f4d0;
  const stripMaterial=spawnGateStripMats[parity];
  const portalMaterial=new THREE.MeshBasicMaterial({color:gateColor,transparent:true,opacity:.1,depthWrite:false,side:THREE.DoubleSide});
  for(const side of [-1,1]){
    const pillar=new THREE.Mesh(new RoundedBoxGeometry(.24,2.8,.42,1,.04),frameMaterial);pillar.position.set(side*1.15,1.4,0);group.add(pillar);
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
  const header=new THREE.Mesh(new RoundedBoxGeometry(2.55,.3,.5,1,.05),frameMaterial);header.position.set(0,2.72,0);group.add(header);
  const portal=new THREE.Mesh(new THREE.PlaneGeometry(1.95,2.25),portalMaterial);portal.position.set(0,1.25,.04);group.add(portal);
  const padMaterial=new THREE.MeshBasicMaterial({color:gateColor,transparent:true,opacity:.48});
  const pad=new THREE.Mesh(new THREE.RingGeometry(.7,1.08,20),padMaterial);pad.rotation.x=-Math.PI/2;pad.position.set(0,.035,edgeZ?(z>0?-.9:.9):(x>0?-.9:.9));group.add(pad);
  group.updateMatrixWorld(true);
  for(const ch of [...group.children]){
    if(ch!==portal&&ch!==pad)spawnGateStaticGroup.attach(ch);
  }
  spawnGates.push({group,portal,pad,frameMaterial,stripMaterial,portalMaterial,padMaterial,flash:0,index});
}
spawnPoints.forEach(buildSpawnGate);
batchStaticGroup(spawnGateStaticGroup,{sharedGeometries:_batchProtectedGeos});

// Distant skyline silhouettes (Orbital Station only so skyscrapers never float in the Beach ocean!).
const skylineDecorations=[];
for (let i = 0; i < 18; i += 1) {
  const angle = (i / 32) * Math.PI * 2;
  const radius = 37 + Math.random() * 10;
  const height = 4 + Math.random() * 14;
  skylineDecorations.push(addBox(Math.cos(angle) * radius, height / 2 - .5, Math.sin(angle) * radius,
    2 + Math.random() * 5, height, 2 + Math.random() * 5, 0x0d181e, false, orbitalEnvGroup, orbitalObstacles));
}

// =========================================================================
// STATIC ARENA GEOMETRY BATCHING (10x Draw-Call Reduction, ZERO Visual Change)
// =========================================================================
{
  const sharedEnvGeos = new Set([..._batchProtectedGeos, ...boxGeometryCache.values()]);

  // 1. Batch animated Tropical Beach palm crowns (13 fronds -> 1 mesh, 4 coconuts -> 1 mesh) & sailboats
  for (let i = 0; i < beachPalmCrowns.length; i += 1) {
    batchStaticGroup(beachPalmCrowns[i].crown, { sharedGeometries: sharedEnvGeos });
  }
  for (let i = 0; i < beachBoats.length; i += 1) {
    batchStaticGroup(beachBoats[i].group, { sharedGeometries: sharedEnvGeos });
  }

  // 2. Batch all static meshes in Tropical Beach (bucketing shootable rocks/sandbags separately!)
  const beachSkip = new Set([
    ...beachPalmCrowns.map((p) => p.crown),
    ...beachBoats.map((b) => b.group),
    ...beachSeagulls.map((g) => g.group),
    ...beachFireEmbers.map((f) => f.mesh),
    ...beachEmberSparks.map((s) => s.mesh),
    ...(beachLighthouseBeacon ? [beachLighthouseBeacon] : []),
  ]);
  const removedBeachShootables = new Set();
  const addedBeachShootables = [];
  batchStaticGroup(beachEnvGroup, {
    skipRoots: beachSkip,
    getBucketTag: (m) => (m.userData.shootable ? "shootable" : "deco"),
    sharedGeometries: sharedEnvGeos,
    onMerged: (merged, tag, sources) => {
      if (tag === "shootable") {
        merged.userData.shootable = true;
        addedBeachShootables.push(merged);
        for (let i = 0; i < sources.length; i += 1) removedBeachShootables.add(sources[i]);
      }
    },
  });
  if (removedBeachShootables.size > 0) {
    for (let i = beachShootableSurfaces.length - 1; i >= 0; i -= 1) {
      if (removedBeachShootables.has(beachShootableSurfaces[i])) beachShootableSurfaces.splice(i, 1);
    }
    beachShootableSurfaces.push(...addedBeachShootables);
  }

  // 3. Batch all static meshes in Orbital Station (including skyline silhouettes -> 1 draw call!)
  const orbitalSkip = new Set([
    grid, auxiliaryGrid, moonDisc, moonHalo,
    ...(orbitalPlanet ? [orbitalPlanet] : []),
    ...(orbitalRing ? [orbitalRing] : []),
    ...cyberBeacons.map((b) => b.mesh).filter(Boolean),
    ...cyberCones.map((c) => c.mesh).filter(Boolean),
  ]);
  const removedOrbitalShootables = new Set();
  const addedOrbitalShootables = [];
  batchStaticGroup(orbitalEnvGroup, {
    skipRoots: orbitalSkip,
    getBucketTag: (m) => (m.userData.shootable ? "shootable" : "deco"),
    sharedGeometries: sharedEnvGeos,
    onMerged: (merged, tag, sources) => {
      if (tag === "shootable") {
        merged.userData.shootable = true;
        addedOrbitalShootables.push(merged);
        for (let i = 0; i < sources.length; i += 1) removedOrbitalShootables.add(sources[i]);
      }
    },
  });
  if (removedOrbitalShootables.size > 0) {
    for (let i = orbitalShootableSurfaces.length - 1; i >= 0; i -= 1) {
      if (removedOrbitalShootables.has(orbitalShootableSurfaces[i])) orbitalShootableSurfaces.splice(i, 1);
    }
    orbitalShootableSurfaces.push(...addedOrbitalShootables);
  }
}

// Initialize obstacles & shootable surfaces for default Orbital Station map!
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
  if(Math.abs(nextScale-renderScale)<.035)return;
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
  const nextFar=Math.max(preset.cameraFar,165);
  if(Math.abs(camera.far-nextFar)>.1){camera.far=nextFar;camera.updateProjectionMatrix();}
  // Keep ACESFilmicToneMapping constant across all presets! Toggling
  // renderer.toneMapping forces Three.js to synchronously recompile every
  // WebGL shader in the scene (2.5–3s freeze) and double shader programs.
  moonHalo.visible=preset.effectDensity>=.7;
  const showCones=preset.effectDensity>=.5;
  for(let i=0;i<cyberCones.length;i+=1){if(cyberCones[i].mesh)cyberCones[i].mesh.visible=showCones;}
  setEnemyEffectQuality(preset.effectDensity);
  setEnemySkillEffectQuality(preset.effectDensity);
  enemies.forEach((enemy)=>{
    applyEnemyGraphicsDetail(enemy);
    enemy.repairDrones?.forEach((drone)=>applyRepairDroneGraphicsDetail(drone.group));
  });
  abilityEffects.forEach((effect)=>{
    if(effect.mesh.children.length<=1)return;
    const visibleChildren=Math.max(1,Math.ceil(effect.mesh.children.length*preset.effectDensity));
    effect.mesh.children.forEach((child,index)=>{child.visible=index<visibleChildren;});
  });
  if(document.body.dataset.graphics!==activeGraphicsPreset)document.body.dataset.graphics=activeGraphicsPreset;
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
  const startCell=nearestWalkableCell(worldToNavX(start.x),worldToNavZ(start.z));
  const endCell=nearestWalkableCell(worldToNavX(end.x),worldToNavZ(end.z));
  const direct={points:[start.clone(),end.clone()],cumulative:[0,Math.hypot(end.x-start.x,end.z-start.z)]};direct.totalLength=direct.cumulative[1];
  if(!startCell||!endCell)return direct;
  const parents=new Int32Array(NAV_CELLS);parents.fill(-1);
  const queue=new Int32Array(NAV_CELLS);let head=0,tail=0;
  const startIndex=navIndex(startCell.x,startCell.z),endIndex=navIndex(endCell.x,endCell.z);
  queue[tail++]=startIndex;parents[startIndex]=startIndex;
  const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  while(head<tail&&parents[endIndex]===-1){
    const current=queue[head++],cx=current%NAV_COLS,cz=(current-cx)/NAV_COLS;
    for(const [dx,dz] of directions){
      const nx=cx+dx,nz=cz+dz;if(nx<0||nz<0||nx>=NAV_COLS||nz>=NAV_ROWS)continue;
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
    const px=previous%NAV_COLS,pz=(previous-px)/NAV_COLS;
    const cx=cell%NAV_COLS,cz=(cell-cx)/NAV_COLS;
    const dx=cx-px,dz=cz-pz;
    if(previousDx!==null&&(dx!==previousDx||dz!==previousDz)){
      points.push(new THREE.Vector3(navToWorldX(px),0,navToWorldZ(pz)));
    }
    previousDx=dx;previousDz=dz;
  }
  if(cells.length>1){const last=cells[cells.length-1],lx=last%NAV_COLS,lz=(last-lx)/NAV_COLS;points.push(new THREE.Vector3(navToWorldX(lx),0,navToWorldZ(lz)));}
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

// AAA First-Person Weapon Arsenal, PBR Reflection Library & Animation Controller
const weaponLibrary = createWeaponLibrary(renderer);
const characterLibrary = createCharacterLibrary(weaponLibrary.envMap);
const weaponAnimator = createWeaponAnimator({ scene, camera, lib: weaponLibrary });
const weaponVfx = createWeaponVfx({
  scene,
  camera,
  getEnvironment: () => ({
    mapId: activeMapId,
    onSand: activeMapId === "beach" && camera.position.z > -22.5,
  }),
});

// Rear-facing tactical OLED weapon readout mounted cleanly on the Pulse Rifle receiver.
const gunDisplayCanvas = document.createElement("canvas");
gunDisplayCanvas.width = 256;
gunDisplayCanvas.height = 96;
const gunDisplayTexture = new THREE.CanvasTexture(gunDisplayCanvas);
gunDisplayTexture.colorSpace = THREE.SRGBColorSpace;
let gunDisplayState = "";

const gun = new THREE.Group();
gun.position.set(.26, -.24, -.50);
camera.add(gun);

const secondaryGunPivot = new THREE.Group();
secondaryGunPivot.position.copy(gun.position);
secondaryGunPivot.visible = false;
camera.add(secondaryGunPivot);

const secondaryGunModels = new Map();
const secondaryMuzzleOffsets = new Map();
const allWeaponModels = new Map();

// Used by the Slot Machine showcase (without hands attached) so pedestal models match 1:1.
function buildSecondaryWeaponModel(id) {
  return buildWeaponModel(id, weaponLibrary, { withHands: false });
}

// Build Primary Weapon (Pulse Rifle) with sculpted hands & compact OLED ammo display.
const pulseBuilt = buildWeaponModel(PRIMARY_WEAPON.id, weaponLibrary, {
  withHands: true,
  displayTexture: gunDisplayTexture,
});
gun.add(pulseBuilt.group);
allWeaponModels.set(PRIMARY_WEAPON.id, pulseBuilt.group);
const muzzleFlash = pulseBuilt.group.userData.muzzleFlash;
const pulseRefs = pulseBuilt.group.userData.pulseRefs || {};
const gunAmmoCells = pulseRefs.ammoCells || [];
const gunVentMaterials = pulseRefs.ventMaterials || [];
const gunEnergyCoreMaterial = pulseRefs.energyCoreMaterial || null;
const gunReticle = pulseRefs.reticle || null;
const gunReticleMaterial = pulseRefs.reticleMaterial || null;
const opticGlassMaterial = pulseRefs.opticGlassMaterial || null;

// Build all 10 Slot Machine weapons with bespoke finishes, mechanical parts & hands.
for (const w of SLOT_WEAPONS) {
  const built = buildWeaponModel(w.id, weaponLibrary, { withHands: true });
  built.group.visible = false;
  secondaryGunPivot.add(built.group);
  secondaryGunModels.set(w.id, built.group);
  secondaryMuzzleOffsets.set(w.id, built.muzzleOffset);
  allWeaponModels.set(w.id, built.group);
}

function activeWeaponModel() {
  const w = activeWeapon();
  return allWeaponModels.get(w.id) || pulseBuilt.group;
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
  const model = activeWeaponModel();
  return model?.userData?.muzzleFlash || muzzleFlash;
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

// Localhost-only visual QA helper (never exposed on live production host).
let _devQaWeaponOverride = null;
let _devQaCharOverride = null;
if (typeof window !== "undefined" && (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost")) {
  window.__neonDevInspectCharacter = (opts = {}) => {
    if (opts.clear) {
      _devQaCharOverride = null;
      return true;
    }
    _devQaWeaponOverride = null;
    _devQaCharOverride = { ...opts };
    if (opts.mapId && typeof applyArenaMap === "function") {
      applyArenaMap(opts.mapId);
    }
    if (opts.weaponId) {
      const found = SLOT_WEAPONS.find((w) => w.id === opts.weaponId);
      if (opts.weaponId === PRIMARY_WEAPON.id) {
        activeWeaponSlot = 0;
      } else if (found) {
        secondaryWeapon = found;
        activeWeaponSlot = 1;
      }
    }
    menu.classList.add("hidden");
    hud.classList.remove("hidden");
    introActive = false;
    enemyIntroActive = false;
    thirdPersonMode = Boolean(opts.thirdPerson);
    const visorEl = document.querySelector(".helmet-visor");
    if (visorEl) visorEl.style.opacity = opts.hideVisor ? "0" : "";
    if (opts.playerPos) {
      camera.position.set(opts.playerPos[0], opts.playerPos[1], opts.playerPos[2]);
    }
    if (opts.playerYaw != null) {
      camera.rotation.set(opts.playerPitch || 0, opts.playerYaw, 0);
    }
    if (opts.walkPhase != null) playerWalkPhase = opts.walkPhase;
    if (typeof syncWeaponModels === "function") syncWeaponModels();
    return true;
  };
  window.__neonDevInspectWeapon = (weaponId, opts = {}) => {
    _devQaCharOverride = null;
    const found = SLOT_WEAPONS.find((w) => w.id === weaponId);
    if (weaponId === PRIMARY_WEAPON.id) {
      activeWeaponSlot = 0;
      ammo = PRIMARY_WEAPON.mag;
      primaryAmmo = ammo;
    } else if (found) {
      secondaryWeapon = found;
      activeWeaponSlot = 1;
      ammo = found.mag;
      secondaryAmmo = ammo;
    } else {
      return false;
    }
    _devQaWeaponOverride = opts.clear ? null : { ...opts };
    reloading = Boolean(opts.reloadProgress != null);
    if (reloading) {
      const dur = reloadDurationForWeapon(activeWeapon());
      reloadStartedAt = performance.now() - Math.max(0, Math.min(0.99, opts.reloadProgress)) * dur * 1000;
      reloadSoundStage = 4;
    }
    aimingHeld = Boolean(opts.ads);
    adsAmount = opts.ads ? 1 : 0;
    thirdPersonMode = false;
    introActive = false;
    enemyIntroActive = false;
    if (opts.mapId && typeof applyArenaMap === "function") {
      applyArenaMap(opts.mapId);
    }
    menu.classList.add("hidden");
    hud.classList.remove("hidden");
    syncWeaponModels();
    syncWeaponHud();
    if (opts.clearVfx) {
      weaponVfx.clear();
      weaponAnimator.clear();
    }
    if (opts.cameraPos) {
      camera.position.set(...opts.cameraPos);
      camera.rotation.set(...(opts.cameraRot || [0, 0, 0]));
    }
    if (opts.fire) {
      weaponAnimator.triggerShot(activeWeaponModel(), { isLastRound: false, adsAmount, povDetail: 1, enableCasings: true });
    }
    if (opts.fireImpact) {
      const w = activeWeapon();
      const muz = activeMuzzleObject();
      weaponAnimator.triggerShot(activeWeaponModel(), { isLastRound: false, adsAmount, povDetail: 1, enableCasings: true });
      camera.updateMatrixWorld(true);
      muz.getWorldPosition(_tracerStart);
      raycaster.setFromCamera(screenCenter, camera);
      const hit = raycaster.intersectObjects(shootableSurfaces, false)[0];
      const targetPt = hit ? hit.point.clone() : raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 12);
      const pellets = w.pellets || 1;
      for (let p = 0; p < pellets; p += 1) {
        const endPt = p === 0 ? targetPt : targetPt.clone().add(new THREE.Vector3((Math.random() - .5) * .6, (Math.random() - .5) * .6, (Math.random() - .5) * .2));
        createTracer(_tracerStart, endPt, w, p === 0);
        createImpact(endPt, w, hit || null);
      }
    }
    if (opts.inspect) {
      weaponAnimator.triggerInspect(typeof opts.inspect === "number" ? opts.inspect : 0);
    }
    return true;
  };
  window.__neonPerfProbe = {
    getStats: () => {
      let totalMeshes = 0;
      let visibleMeshes = 0;
      const walkVis = (obj, parentVis) => {
        const vis = parentVis && obj.visible;
        if (obj.isMesh || obj.isSprite || obj.isLine || obj.isPoints) {
          totalMeshes += 1;
          if (vis) visibleMeshes += 1;
        }
        for (let i = 0; i < obj.children.length; i += 1) walkVis(obj.children[i], vis);
      };
      walkVis(scene, true);
      const mem = performance.memory ? {
        usedMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(2),
        totalMB: +(performance.memory.totalJSHeapSize / 1048576).toFixed(2),
      } : null;
      return {
        mapId: activeMapId,
        preset: activeGraphicsPreset,
        renderScale: +renderScale.toFixed(3),
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        lines: renderer.info.render.lines,
        points: renderer.info.render.points,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        programs: renderer.info.programs ? renderer.info.programs.length : 0,
        totalMeshes,
        visibleMeshes,
        shootableSurfaces: shootableSurfaces.length,
        enemyHitMeshes: enemyHitMeshes.length,
        enemies: enemies.length,
        obstacles: obstacles.length,
        heap: mem,
      };
    },
    breakdown: () => {
      const countTree = (root) => {
        let meshes = 0, visMeshes = 0, tris = 0;
        const walk = (o, pv) => {
          const v = pv && o.visible;
          if (o.isMesh || o.isSprite || o.isLine || o.isPoints) {
            meshes += 1;
            if (v) {
              visMeshes += 1;
              if (o.isMesh && o.geometry) {
                const idx = o.geometry.index;
                const pos = o.geometry.attributes?.position;
                tris += idx ? idx.count / 3 : (pos ? pos.count / 3 : 0);
              }
            }
          }
          for (let i = 0; i < o.children.length; i += 1) walk(o.children[i], v);
        };
        walk(root, true);
        return { meshes, visMeshes, tris: Math.round(tris) };
      };
      const rows = [];
      for (let i = 0; i < scene.children.length; i += 1) {
        const ch = scene.children[i];
        const label = ch === orbitalEnvGroup ? "orbitalEnvGroup"
          : ch === beachEnvGroup ? "beachEnvGroup"
          : ch === camera ? "camera(weapon)"
          : ch === ground ? "ground"
          : ch === auxiliaryFloor ? "auxiliaryFloor"
          : ch === skyDome ? "skyDome"
          : ch === worldParticles ? "worldParticles"
          : ch === trashStation?.group ? "trashStation"
          : ch === slotMachine?.group ? "slotMachine"
          : tamingMachines.some((m) => m.group === ch) ? "tamingMachine"
          : spawnGates.some((g) => g.group === ch) ? "spawnGate"
          : (ch.name || ch.type);
        const s = countTree(ch);
        if (s.meshes > 0) rows.push({ label, ...s });
      }
      // Group duplicate labels
      const agg = new Map();
      for (const r of rows) {
        const cur = agg.get(r.label) || { label: r.label, count: 0, meshes: 0, visMeshes: 0, tris: 0 };
        cur.count += 1; cur.meshes += r.meshes; cur.visMeshes += r.visMeshes; cur.tris += r.tris;
        agg.set(r.label, cur);
      }
      return [...agg.values()].sort((a, b) => b.visMeshes - a.visMeshes);
    },
    setMap: (mapId) => {
      applyArenaMap(mapId);
    },
    setPreset: (presetName) => {
      graphicsMode = presetName === "auto" ? "auto" : presetName;
      applyGraphicsPreset(presetName === "auto" ? detectGraphicsPreset() : presetName);
    },
    spawnTestWave: (types = [1, 1, 2, 3, 4, 8]) => {
      resetGame();
      menu.classList.add("hidden");
      hud.classList.remove("hidden");
      introActive = false;
      enemyIntroActive = false;
      matchStarted = true;
      currentWave = 1;
      waveActive = true;
      godMode = true;
      noReloadMode = true;
      for (const t of types) {
        introducedEnemyTypes.add(t);
        spawnEnemy(t, false);
      }
      return enemies.length;
    },
    fireBurst: (weaponIds = ["pulse-rifle", "solaris-railgun", "cryo-carbine", "volt-burst", "void-scatter", "scrap-shotgun"], countPerWeapon = 8) => {
      camera.updateMatrixWorld(true);
      for (const wid of weaponIds) {
        window.__neonDevInspectWeapon(wid, { cameraPos: [0, 1.7, 12], cameraRot: [-0.04, 0, 0] });
        const w = activeWeapon();
        const muz = activeMuzzleObject();
        for (let k = 0; k < countPerWeapon; k += 1) {
          weaponAnimator.triggerShot(activeWeaponModel(), { isLastRound: false, adsAmount: 0, povDetail: 1, enableCasings: true });
          camera.updateMatrixWorld(true);
          muz.getWorldPosition(_tracerStart);
          raycaster.setFromCamera(screenCenter, camera);
          const hit = raycaster.intersectObjects(shootableSurfaces, false)[0];
          const targetPt = hit ? hit.point.clone() : raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 14);
          const pellets = w.pellets || 1;
          for (let p = 0; p < pellets; p += 1) {
            createTracer(_tracerStart, targetPt, w, p === 0);
            createImpact(targetPt, w, hit || null);
          }
        }
      }
      return true;
    },
    clearAll: () => {
      resetGame();
      weaponVfx.clear();
      weaponAnimator.clear();
    },
    startWave50BeachPier: () => {
      resetGame();
      applyArenaMap("beach");
      menu.classList.add("hidden");
      hud.classList.remove("hidden");
      introActive = false;
      enemyIntroActive = false;
      matchStarted = true;
      godMode = true;
      noClipMode = true;
      godSpeedMode = true;
      noReloadMode = true;
      for (let id = 1; id <= 20; id += 1) introducedEnemyTypes.add(id);
      beginWave(50);
      // Immediately deploy the first 11 living enemies of Wave 50 like real combat!
      while (spawnQueue.length > 0 && countLivingHostiles() < 11) {
        const next = spawnQueue.shift();
        spawnEnemy(next.typeId, next.elite);
      }
      // Position player on Beach Pier looking down row of Taming Machines & oncoming Wave 50 horde (matching user screenshot!)
      window.__neonDevInspectWeapon("cryo-carbine", { mapId: "beach", cameraPos: [10.5, 1.7, -37.5], cameraRot: [-0.04, 1.48, 0] });
      // Move a few enemies onto the pier / bridges so they are actively fighting & casting abilities in view!
      enemies.forEach((e, idx) => {
        if (idx < 6) {
          e.group.position.set(-10 + idx * 3.5, e.flying ? 1.5 : 0, -37.5 + (idx % 2) * 2.5);
          e.abilityAt = clock.elapsedTime + 0.1 + idx * 0.15;
        }
      });
      return {
        wave: currentWave,
        enemies: enemies.length,
        types: enemies.map((e) => `${e.typeId}:${e.type.name}(${e.hitMeshes?.length || 0}m)`),
      };
    },
    measureOneFrameDetailed: () => {
      const dt = 0.016;
      const elapsed = clock.elapsedTime + dt;
      const t0 = performance.now();
      updateEnemies(dt, elapsed);
      const t1 = performance.now();
      updateProjectiles(dt);
      const t2 = performance.now();
      updateAbilityEffects(dt);
      const t3 = performance.now();
      updateTamingMachines(dt, elapsed);
      updateSlotMachine(dt, elapsed);
      updateSpawnGates(dt, elapsed);
      updateBeachDayNightCycle(dt);
      const t4 = performance.now();
      updateWeapon(dt, elapsed);
      updatePlayerCharacter(dt, elapsed);
      updateAmmoWarning();
      updateWaveStatusHud();
      const t5 = performance.now();
      renderer.render(scene, camera);
      const t6 = performance.now();
      let enemyVisMeshes = 0, enemyTris = 0, trackingVis = 0;
      for (const e of enemies) {
        e.group.traverse((o) => {
          if (o.isMesh && o.visible) {
            if (o.userData.hostileTrackingShell) trackingVis += 1;
            else enemyVisMeshes += 1;
            const g = o.geometry;
            if (g) enemyTris += g.index ? g.index.count / 3 : (g.attributes?.position?.count || 0) / 3;
          }
        });
      }
      return {
        ms: {
          enemies: +(t1 - t0).toFixed(2),
          projectiles: +(t2 - t1).toFixed(2),
          abilities: +(t3 - t2).toFixed(2),
          worldMachines: +(t4 - t3).toFixed(2),
          weaponHud: +(t5 - t4).toFixed(2),
          render: +(t6 - t5).toFixed(2),
          total: +(t6 - t0).toFixed(2),
        },
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        enemies: enemies.length,
        enemyVisMeshes,
        enemyTris: Math.round(enemyTris),
        trackingVis,
        abilityEffects: abilityEffects.length,
        projectiles: enemyProjectiles.length,
        programs: renderer.info.programs?.length || 0,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
      };
    },
    getNavDebug: () => ({
      mapId: activeMapId,
      cols: NAV_COLS,
      rows: NAV_ROWS,
      step: NAV_STEP,
      minX: NAV_MIN_X,
      minZ: NAV_MIN_Z,
      walkableCount: navWalkable.reduce((a, b) => a + b, 0),
      navVersion,
      obstacles: obstacles.filter((b) => !b.playerOnly).map((b) => ({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, h: b.height || 3 })),
      playableAreas: PLAYABLE_AREAS,
    }),
    runNavSim: ({ mapId = "orbital", playerPos = [0, 1.7, 10], spawns = [], steps = 240, dt = 1 / 30, withRemotePos = null, withTamedPos = null }) => {
      applyArenaMap(mapId);
      for (let i = enemies.length - 1; i >= 0; i -= 1) {
        removeEnemyFromHitMeshes(enemies[i]);
        scene.remove(enemies[i].group);
        disposeEnemyResources(enemies[i]);
      }
      enemies.length = 0;
      tamedEnemies.length = 0;
      gameOver = false;
      missionComplete = false;
      matchStarted = true;
      godMode = true;
      camera.position.set(playerPos[0], playerPos[1], playerPos[2]);
      rebuildFlowField();
      let tempRemote = null;
      if (withRemotePos) {
        tempRemote = createRemotePlayerAvatar("qa-teammate", "QA-MATE");
        tempRemote.group.position.set(withRemotePos[0], 0, withRemotePos[2]);
        tempRemote.targetPos.set(withRemotePos[0], 0, withRemotePos[2]);
        window.__qaForceRemoteTarget = true;
      }
      let tempTamed = null;
      if (withTamedPos) {
        tempTamed = spawnEnemy(4, false);
        if (tempTamed) {
          tempTamed.tamed = true;
          tempTamed.group.position.set(withTamedPos[0], 0, withTamedPos[2]);
          tempTamed.abilityAt = 99999;
          tempTamed.nextAttack = 99999;
          tamedEnemies.push(tempTamed);
        }
      }
      const list = [];
      for (const sp of spawns) {
        const e = spawnEnemy(sp.typeId || 2, false);
        if (!e) continue;
        e.group.position.set(sp.x, e.flying ? 1.15 : 0, sp.z);
        e.abilityAt = 99999;
        e.nextAttack = 99999;
        e.pathVersion = -1;
        list.push({ e, typeId: sp.typeId || 2, trail: [[+sp.x.toFixed(2), +sp.z.toFixed(2)]], stuckFrames: 0, wallHits: 0, hiddenFacingAlignSum: 0, hiddenFacingSamples: 0 });
      }
      let simElapsed = clock.elapsedTime + 1;
      for (let s = 0; s < steps; s += 1) {
        simElapsed += dt;
        const prev = list.map((item) => [item.e.group.position.x, item.e.group.position.z]);
        updateEnemies(dt, simElapsed);
        for (let i = 0; i < list.length; i += 1) {
          const item = list[i];
          const px = item.e.group.position.x;
          const pz = item.e.group.position.z;
          if (s % 4 === 0) item.trail.push([+px.toFixed(2), +pz.toFixed(2)]);
          const mx = px - prev[i][0];
          const mz = pz - prev[i][1];
          const moved = Math.hypot(mx, mz);
          if (!item.e.lineOfSight && moved > 0.04) {
            const fx = Math.sin(item.e.group.rotation.y);
            const fz = Math.cos(item.e.group.rotation.y);
            item.hiddenFacingAlignSum += (mx / moved) * fx + (mz / moved) * fz;
            item.hiddenFacingSamples += 1;
          }
          const goalPos = withTamedPos || withRemotePos || playerPos;
          const distToTgt = Math.hypot(px - goalPos[0], pz - goalPos[2]);
          if (distToTgt > item.e.type.range * 1.05 && moved < 0.008) item.stuckFrames += 1;
          if (enemyCollides(px, pz, 0.25)) item.wallHits += 1;
        }
      }
      window.__qaForceRemoteTarget = false;
      if (tempRemote) removeRemotePlayer("qa-teammate");
      return {
        hostiles: list.map((item) => {
          const px = item.e.group.position.x;
          const pz = item.e.group.position.z;
          return {
            typeId: item.typeId,
            name: item.e.type.name,
            end: [+px.toFixed(2), +pz.toFixed(2)],
            distPlayer: +Math.hypot(px - playerPos[0], pz - playerPos[2]).toFixed(2),
            distRemote: withRemotePos ? +Math.hypot(px - withRemotePos[0], pz - withRemotePos[2]).toFixed(2) : null,
            distTamed: withTamedPos && tempTamed ? +Math.hypot(px - tempTamed.group.position.x, pz - tempTamed.group.position.z).toFixed(2) : null,
            range: item.e.type.range,
            stuckFrames: item.stuckFrames,
            wallHits: item.wallHits,
            hiddenFacingDot: item.hiddenFacingSamples > 0 ? +(item.hiddenFacingAlignSum / item.hiddenFacingSamples).toFixed(3) : null,
          };
        }),
        tamedEnd: tempTamed ? [+tempTamed.group.position.x.toFixed(2), +tempTamed.group.position.z.toFixed(2)] : null,
      };
    },
    runCollisionSim: () => {
      applyArenaMap("orbital");
      const clearAllUnits = () => {
        for (let i = enemies.length - 1; i >= 0; i -= 1) {
          removeEnemyFromHitMeshes(enemies[i]);
          scene.remove(enemies[i].group);
          disposeEnemyResources(enemies[i]);
        }
        enemies.length = 0;
        tamedEnemies.length = 0;
      };
      gameOver = false;
      missionComplete = false;
      matchStarted = true;
      godMode = true;
      noClipMode = false;

      // Test 1: 8 enemies piled on nearly the same point + boss mass check
      clearAllUnits();
      camera.position.set(0, PLAYER.eyeHeight, 16);
      rebuildFlowField();
      const swarm = [];
      const boss = spawnEnemy(19, false); // Titan Guardian (heavy)
      boss.group.position.set(0, 0, 8);
      boss.abilityAt = 99999; boss.nextAttack = 99999;
      swarm.push(boss);
      for (let i = 0; i < 7; i += 1) {
        const e = spawnEnemy(i % 2 === 0 ? 3 : 5, false);
        e.group.position.set((i - 3) * 0.08, 0, 8 + (i % 3) * 0.08);
        e.abilityAt = 99999; e.nextAttack = 99999;
        swarm.push(e);
      }
      let simT = clock.elapsedTime + 1;
      for (let s = 0; s < 45; s += 1) { simT += 1 / 60; updateEnemies(1 / 60, simT); }
      let maxUnitOverlap = 0;
      let anyOutOfBounds = false;
      for (let i = 0; i < swarm.length; i += 1) {
        const a = swarm[i];
        const rA = getUnitBodyRadius(a);
        if (enemyCollides(a.group.position.x, a.group.position.z, rA * 0.9)) anyOutOfBounds = true;
        for (let j = i + 1; j < swarm.length; j += 1) {
          const b = swarm[j];
          const rB = getUnitBodyRadius(b);
          const d = Math.hypot(b.group.position.x - a.group.position.x, b.group.position.z - a.group.position.z);
          const ov = (rA + rB) - d;
          if (ov > maxUnitOverlap) maxUnitOverlap = ov;
        }
      }

      // Test 2: Player walking straight into a heavy boss vs jumping over a Glow Rat
      clearAllUnits();
      const wallBoss = spawnEnemy(19, false);
      wallBoss.group.position.set(0, 0, 10);
      wallBoss.abilityAt = 99999; wallBoss.nextAttack = 99999;
      camera.position.set(0, PLAYER.eyeHeight, 12);
      const bossStartZ = wallBoss.group.position.z;
      _playerMoveDirX = 0; _playerMoveDirZ = -1;
      for (let s = 0; s < 40; s += 1) {
        camera.position.z -= 5.6 * (1 / 60);
        resolvePlayerUnitCollisions(1 / 60, simT + s / 60);
      }
      const distPlayerToBoss = Math.hypot(camera.position.x - wallBoss.group.position.x, camera.position.z - wallBoss.group.position.z);
      const bossMinDist = PLAYER.radius + getUnitBodyRadius(wallBoss);
      const bossShift = Math.hypot(wallBoss.group.position.x, wallBoss.group.position.z - bossStartZ);

      // Jump-over Glow Rat test
      clearAllUnits();
      const rat = spawnEnemy(3, false);
      rat.group.position.set(0, 0, 10);
      rat.abilityAt = 99999; rat.nextAttack = 99999;
      camera.position.set(0, PLAYER.eyeHeight + 1.05, 11.2); // jumping high over rat
      for (let s = 0; s < 25; s += 1) {
        camera.position.z -= 5.6 * (1 / 60);
        resolvePlayerUnitCollisions(1 / 60, simT + s / 60);
      }
      const jumpedPastRat = camera.position.z < 9.5;

      // Test 3: Player sprinting straight through 3 Tamed Companions on a narrow bridge (x=-8.25, z=-26)
      clearAllUnits();
      for (let i = 0; i < 3; i += 1) {
        const ally = spawnEnemy(5, false);
        ally.tamed = true;
        ally.group.position.set(-8.25 + (i - 1) * 0.45, 0, -26.0);
        ally.abilityAt = 99999; ally.nextAttack = 99999;
        tamedEnemies.push(ally);
      }
      camera.position.set(-8.25, PLAYER.eyeHeight, -23.2);
      _playerMoveDirX = 0; _playerMoveDirZ = -1;
      for (let s = 0; s < 90; s += 1) {
        const nz = camera.position.z - 8.0 * (1 / 60);
        if (!collides(camera.position.x, nz)) camera.position.z = nz;
        resolvePlayerUnitCollisions(1 / 60, simT + s / 60);
        updateEnemies(1 / 60, simT + s / 60);
      }
      const crossedBridgePastAllies = camera.position.z < -28.0;
      const playerBridgeEndZ = +camera.position.z.toFixed(2);
      const alliesInBounds = tamedEnemies.every((a) => !enemyCollides(a.group.position.x, a.group.position.z, getUnitBodyRadius(a) * 0.85));

      // Test 5: Strict Trap — 6 Rust Guards surrounding player 360°; player sprints hard into ring,
      // must remain trapped until 1 guard dies to open a gap!
      clearAllUnits();
      camera.position.set(0, PLAYER.eyeHeight, 10);
      const ringGuards = [];
      for (let i = 0; i < 6; i += 1) {
        const ang = (i / 6) * Math.PI * 2; // i=0 is at +Z (0, 10.82), i=3 is straight ahead at -Z (0, 9.18)
        const g = spawnEnemy(5, false); // Rust Guard (normal melee bot!)
        g.group.position.set(Math.sin(ang) * 0.80, 0, 10 + Math.cos(ang) * 0.80);
        g.abilityAt = 99999; g.nextAttack = 99999;
        ringGuards.push(g);
      }
      _playerMoveDirX = 0; _playerMoveDirZ = -1;
      for (let s = 0; s < 45; s += 1) {
        const nz = camera.position.z - 9.0 * (1 / 60);
        if (!collides(camera.position.x, nz)) camera.position.z = nz;
        resolvePlayerUnitCollisions(1 / 60, simT + s / 60);
      }
      const trappedOffset = Math.hypot(camera.position.x, camera.position.z - 10);
      const surroundTrapped = trappedOffset < 0.35;
      // Now kill the front guard (i=3 at -Z) -> player must escape cleanly through the gap!
      ringGuards[3].dying = true;
      ringGuards[3].alive = false;
      for (let s = 0; s < 45; s += 1) {
        const nz = camera.position.z - 9.0 * (1 / 60);
        if (!collides(camera.position.x, nz)) camera.position.z = nz;
        resolvePlayerUnitCollisions(1 / 60, simT + (45 + s) / 60);
      }
      const escapedAfterKill = camera.position.z < 7.0;

      // Test 4: Player vs Remote Co-op Teammate soft separation
      clearAllUnits();
      const mate = createRemotePlayerAvatar("qa-col-mate", "MATE");
      mate.group.position.set(0, 0, 10);
      camera.position.set(0.05, PLAYER.eyeHeight, 10.1);
      _playerMoveDirX = 0; _playerMoveDirZ = 0;
      for (let s = 0; s < 30; s += 1) resolvePlayerUnitCollisions(1 / 60, simT + s / 60);
      const mateDist = Math.hypot(camera.position.x - mate.group.position.x, camera.position.z - mate.group.position.z);
      removeRemotePlayer("qa-col-mate");
      _playerMoveDirX = 0; _playerMoveDirZ = 0;

      return {
        maxUnitOverlap: +maxUnitOverlap.toFixed(3),
        anyOutOfBounds,
        distPlayerToBoss: +distPlayerToBoss.toFixed(3),
        bossMinDist: +bossMinDist.toFixed(3),
        bossShift: +bossShift.toFixed(3),
        jumpedPastRat,
        crossedBridgePastAllies,
        playerBridgeEndZ,
        alliesInBounds,
        surroundTrapped,
        trappedOffset: +trappedOffset.toFixed(3),
        escapedAfterKill,
        mateDist: +mateDist.toFixed(3),
      };
    },
    inspectCrawlerPose: ({ typeId = 1, mapId = "beach", camPos = [1.4, 0.95, 1.85], lookAt = [0, 0.28, 0.05], mode = "idle", time = 0.5, scaleOverride = 1.0 }) => {
      applyArenaMap(mapId);
      if (mapId === "beach" && typeof window.__setBeachCyclePhase === "function") window.__setBeachCyclePhase(0.24);
      menu.classList.add("hidden");
      hud.classList.add("hidden");
      introActive = false;
      enemyIntroActive = false;
      matchStarted = false;
      currentWave = 0;
      godMode = true;
      for (let i = enemies.length - 1; i >= 0; i -= 1) {
        removeEnemyFromHitMeshes(enemies[i]);
        scene.remove(enemies[i].group);
        disposeEnemyResources(enemies[i]);
      }
      enemies.length = 0;
      tamedEnemies.length = 0;
      for (const m of Object.values(allWeaponModels)) m.visible = false;
      if (gun) gun.visible = false;
      if (playerOperative?.group) playerOperative.group.visible = false;

      const e = spawnEnemy(typeId, false);
      const studioZ = 15;
      e.group.position.set(0, 0, studioZ);
      e.group.rotation.set(0, 0, 0);
      e.group.scale.setScalar(scaleOverride);
      e.baseScale = e.group.scale.clone();
      e.deathBaseY = 0;
      e.deathBaseRotationY = 0;
      e.skillPoseSnapshots = captureEnemySkillPose(e.group);
      hideHostileTracking(e);

      if (mode === "idle") {
        applyEnemyPose(e, { elapsed: time, movementAmount: 0, walkPhase: 0, attackStrength: 0, stunnedProgress: null });
      } else if (mode === "walk") {
        e.crawlerMovementBlend = 1;
        e.brokenDroneMovementBlend = 1;
        e.glowRatMovementBlend = 1;
        e.patrolBotMovementBlend = 1;
        e.rustGuardMovementBlend = 1;
        applyEnemyPose(e, { elapsed: time, movementAmount: 1, walkPhase: time * 4.5, attackStrength: 0, stunnedProgress: null });
      } else if (mode === "attack") {
        e.crawlerMovementBlend = 0.4;
        e.brokenDroneMovementBlend = 0.3;
        e.glowRatMovementBlend = 0.4;
        e.patrolBotMovementBlend = 0.2;
        e.rustGuardMovementBlend = 0.3;
        applyEnemyPose(e, { elapsed: time, movementAmount: 0.2, walkPhase: time * 3.0, attackStrength: 0.85, stunnedProgress: null });
      } else if (mode === "skill" || mode === "burrow") {
        applyEnemyPose(e, { elapsed: time, movementAmount: 0, walkPhase: 0, attackStrength: 0, stunnedProgress: null });
        const def = getEnemyDefinition(typeId);
        applyEnemySkillPose(e, def, time, def.animations.skillDuration || 2.4, { previewMotion: false });
      } else if (mode === "stun") {
        applyEnemyPose(e, { elapsed: time, movementAmount: 0, walkPhase: 0, attackStrength: 0, stunnedProgress: 0.45 });
        keepEnemyAboveArenaFloor(e);
      } else if (mode === "death") {
        applyEnemyDeathPose(e, time);
      }

      camera.position.set(camPos[0], camPos[1], camPos[2] + studioZ);
      camera.lookAt(lookAt[0], lookAt[1], lookAt[2] + studioZ);
      camera.updateMatrixWorld(true);
      renderer.render(scene, camera);

      let meshCount = 0;
      let triCount = 0;
      e.group.traverse((o) => {
        if (o.isMesh && o.visible && !o.userData.hostileTrackingShell && !o.userData.crawlerDamageFx) {
          meshCount += 1;
          const g = o.geometry;
          if (g) triCount += g.index ? g.index.count / 3 : (g.attributes?.position?.count || 0) / 3;
        }
      });
      return { meshCount, triCount: Math.round(triCount), calls: renderer.info.render.calls };
    },
    tickUpdate: (dt = 0.016) => {
      updateBulletVfx(dt);
      weaponAnimator.update({
        delta: dt,
        elapsed: clock.elapsedTime,
        weaponPivot: gun,
        activeModel: activeWeaponModel(),
        modelsMap: allWeaponModels,
        gameplayActive: true,
        moving: false,
        sprinting: false,
        strafeInput: 0,
        onGround: true,
        reloading: false,
        reloadProgress: 0,
        adsAmount: 0,
        ammo: 32,
        povDetail: 1,
        enableCasings: true,
      });
    },
    getCoopDebug: () => ({
      mode: coop?.state?.mode || "solo",
      code: coop?.state?.code || "",
      connected: Boolean(coop?.state?.connected),
      signalingHealthy: Boolean(coop?.isSignalingHealthy?.()),
      transport: coop?.state?.transport || "relay",
      started: Boolean(coop?.state?.started),
      mapId: activeMapId,
      localSlot: coop?.state?.localSlot ?? 0,
      roster: coop?.getRoster?.() || [],
      remotePlayers: Array.from(remotePlayers.values()).map((a) => ({
        id: a.id,
        name: a.name,
        x: +a.group.position.x.toFixed(2),
        z: +a.group.position.z.toFixed(2),
        yaw: +a.group.rotation.y.toFixed(2),
        pitch: +(a.currentPitch || 0).toFixed(2),
        weaponId: a.weaponId || PRIMARY_WEAPON.id,
        shotsReceived: a.shotsReceived || 0,
        reloading: Boolean(a.reloading),
        alive: a.alive !== false,
      })),
      enemiesCount: enemies.filter((e) => e.alive && !e.tamed).length,
      dyingCount: enemies.filter((e) => e.dying).length,
      remoteEnemiesCount: remoteEnemies.size,
      remoteEnemiesSample: Array.from(remoteEnemies.values()).slice(0, 12).map((e) => ({
        netId: e.netId, typeId: e.typeId, x: +e.group.position.x.toFixed(2), z: +e.group.position.z.toFixed(2), hp: Math.ceil(e.health),
      })),
      hostEnemiesSample: enemies.filter((e) => e.alive && !e.tamed).slice(0, 12).map((e) => ({
        netId: e.netId, typeId: e.typeId, x: +e.group.position.x.toFixed(2), z: +e.group.position.z.toFixed(2), hp: Math.ceil(e.health),
      })),
      projectilesCount: enemyProjectiles.length,
      currentWave,
      waveActive,
      nextWaveMs: nextWaveAt > performance.now() ? Math.round(nextWaveAt - performance.now()) : 0,
      beachDayTime: +beachDayTime.toFixed(1),
      matchStarted,
      hudVisible: !hud.classList.contains("hidden"),
      deployPromptVisible: !coopDeployPromptEl?.classList.contains("hidden"),
      menuVisible: !menu.classList.contains("hidden"),
      playBtnText: playButtonLabelEl?.textContent || "",
      playBtnDisabled: Boolean(playButtonEl?.disabled),
      statusText: statusEl?.textContent || "",
      runPoints,
      runCredits,
      camPos: [+camera.position.x.toFixed(2), +camera.position.y.toFixed(2), +camera.position.z.toFixed(2)],
    }),
    qaCoopStartWave1: () => {
      if (introActive) finishIntroCinematic();
      clearTimeout(nextWaveTimer);
      beginWave(1);
      // Also spawn a Patrol Bot (ranged) so we can verify ranged projectiles + kills!
      const pb = spawnEnemy(4, false, { x: 0, y: 0, z: 4, ry: 0 });
      fireEnemyProjectile(pb, false, Array.from(remotePlayers.values())[0] || null);
      return { wave: currentWave, testNetId: pb.netId, testHp: pb.health };
    },
    qaCoopClientShootEnemy: (netId, dmg = 999) => {
      const e = remoteEnemies.get(netId);
      if (!e) return { ok: false, reason: "enemy-not-found" };
      damageEnemy(e, dmg, "head", true);
      return { ok: true, localHpAfter: e.health };
    },
    qaCoopCompleteWave: () => {
      if (coop?.isHost()) completeWave();
    },
    qaCoopPositionAndShoot: ({ pos, lookAt, weaponId, reloadOnly = false } = {}) => {
      if (introActive) finishIntroCinematic();
      if (Array.isArray(pos)) camera.position.set(pos[0], pos[1], pos[2]);
      if (Array.isArray(lookAt)) {
        const dx = lookAt[0] - camera.position.x;
        const dy = lookAt[1] - camera.position.y;
        const dz = lookAt[2] - camera.position.z;
        const horiz = Math.hypot(dx, dz) || 1e-4;
        camera.rotation.order = "YXZ";
        camera.rotation.y = Math.atan2(-dx, -dz);
        camera.rotation.x = Math.atan2(dy, horiz);
        camera.rotation.z = 0;
        camera.updateMatrixWorld(true);
      }
      if (weaponId && weaponId !== activeWeapon().id) {
        const found = SLOT_WEAPONS.find((w) => w.id === weaponId);
        if (found) {
          secondaryWeapon = found;
          secondaryAmmo = found.mag;
          activeWeaponSlot = 1;
          ammo = found.mag;
          if (typeof syncWeaponModels === "function") syncWeaponModels();
        } else if (weaponId === PRIMARY_WEAPON.id) {
          activeWeaponSlot = 0;
          ammo = primaryAmmo;
          if (typeof syncWeaponModels === "function") syncWeaponModels();
        }
      }
      if (reloadOnly) {
        const w = activeWeapon();
        const dur = reloadDurationForWeapon(w);
        reloading = true;
        reloadStartedAt = performance.now();
        _coopLastPlayerSend = 0;
        if (coop?.isActive()) {
          coop.broadcast({ type: "reload", weaponId: w.id, duration: +dur.toFixed(2) });
        }
        return { ok: true, reloading: true };
      }
      lastShot = 0;
      const prevMobile = mobilePlaying;
      mobilePlaying = true;
      const prevMatch = mobileLandscapeQuery.matches;
      // Temporarily allow shoot() in headless Chrome without pointer lock
      const origGameplay = controls.isLocked;
      try {
        controls.isLocked = true;
        shoot();
      } finally {
        controls.isLocked = origGameplay;
        mobilePlaying = prevMobile;
      }
      _coopLastPlayerSend = 0;
      return { ok: true, weaponId: activeWeapon().id, ammo };
    },
  };
}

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
  weaponAudio.preload();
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
  oscillator.onended = () => {
    try { oscillator.disconnect(); } catch {}
    try { gain.disconnect(); } catch {}
  };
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
  oscillator.connect(gain).connect(musicBus);
  oscillator.onended=()=>{try{oscillator.disconnect();}catch{}try{gain.disconnect();}catch{}};
  oscillator.start(now);oscillator.stop(now+.2);
}

function playMusicHat(volume) {
  if(!audioContext||!musicBus||!musicNoiseBuffer)return;
  const source=audioContext.createBufferSource(),filter=audioContext.createBiquadFilter(),gain=audioContext.createGain();
  source.buffer=musicNoiseBuffer;filter.type="highpass";filter.frequency.value=4200;gain.gain.value=volume;
  source.connect(filter).connect(gain).connect(musicBus);
  source.onended=()=>{try{source.disconnect();}catch{}try{filter.disconnect();}catch{}try{gain.disconnect();}catch{}};
  source.start();
}

function playMusicNote() {
  if (!audioContext || musicMuted || document.hidden || audioContext.state !== "running") return;
  const step=musicStep%16;
  const intensity=THREE.MathUtils.clamp(.2+currentWave/50*.55+countLivingHostiles()/12*.3,.2,1);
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

const weaponAudio = createWeaponAudio({
  getContext: () => audioContext,
  getDestination: () => sfxBus,
  getEnvironment: () => ({
    mapId: activeMapId,
    onSand: activeMapId === "beach" && camera.position.z > -22.5,
  }),
});

function playShotSound(weapon = activeWeapon(), opts = {}) {
  weaponAudio.playShot(weapon, opts);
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
const _audioCamRight=new THREE.Vector3();
let activeEnemyAudioVoices=0;
const MAX_ENEMY_AUDIO_VOICES=14;

function enemySpatialTone(enemy, frequency, duration, volume, wave, endRatio = 1, delay = 0, timbre = {}) {
  if (!audioContext || !sfxBus || activeEnemyAudioVoices >= MAX_ENEMY_AUDIO_VOICES) return;
  activeEnemyAudioVoices += 1;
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
  let lfo = null, lfoGain = null;
  if (timbre.vibratoRate && timbre.vibratoDepth) {
    lfo = audioContext.createOscillator();
    lfoGain = audioContext.createGain();
    lfo.type = timbre.vibratoWave || "sine";
    lfo.frequency.value = timbre.vibratoRate;
    lfoGain.gain.value = timbre.vibratoDepth;
    lfo.connect(lfoGain).connect(oscillator.frequency);
    lfo.start(now);
    lfo.stop(now + duration + .03);
  }
  let panner = null;
  if (audioContext.createStereoPanner) {
    panner = audioContext.createStereoPanner();
    enemy.group.getWorldPosition(enemyAudioWorldPosition);
    const relative = enemyAudioWorldPosition.sub(camera.position).normalize();
    _audioCamRight.set(1,0,0).applyQuaternion(camera.quaternion);
    panner.pan.value = THREE.MathUtils.clamp(relative.dot(_audioCamRight), -1, 1);
    gain.connect(panner).connect(sfxBus);
  } else gain.connect(sfxBus);
  oscillator.onended = () => {
    activeEnemyAudioVoices = Math.max(0, activeEnemyAudioVoices - 1);
    try {
      oscillator.disconnect(); filter.disconnect(); gain.disconnect();
      if (lfo) lfo.disconnect();
      if (lfoGain) lfoGain.disconnect();
      if (panner) panner.disconnect();
    } catch {}
  };
  oscillator.start(now);
  oscillator.stop(now + duration + .03);
}

function enemyNoise(enemy, duration, volume, delay = 0, timbre = {}) {
  if (!audioContext || !sfxBus || activeEnemyAudioVoices >= MAX_ENEMY_AUDIO_VOICES) return;
  activeEnemyAudioVoices += 1;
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
  let filter = null;
  if (timbre.filterType || timbre.filterFrequency) {
    filter = audioContext.createBiquadFilter();
    filter.type = timbre.filterType || "bandpass";
    filter.frequency.value = timbre.filterFrequency ?? 900;
    filter.Q.value = timbre.q ?? 1;
    source.connect(filter);
    output = filter;
  }
  output.connect(gain);
  let panner = null;
  if (audioContext.createStereoPanner) {
    panner = audioContext.createStereoPanner();
    enemy.group.getWorldPosition(enemyAudioWorldPosition);
    const relative = enemyAudioWorldPosition.sub(camera.position).normalize();
    _audioCamRight.set(1,0,0).applyQuaternion(camera.quaternion);
    panner.pan.value = THREE.MathUtils.clamp(relative.dot(_audioCamRight), -1, 1);
    gain.connect(panner).connect(sfxBus);
  } else gain.connect(sfxBus);
  source.onended = () => {
    activeEnemyAudioVoices = Math.max(0, activeEnemyAudioVoices - 1);
    try {
      source.disconnect(); gain.disconnect();
      if (filter) filter.disconnect();
      if (panner) panner.disconnect();
    } catch {}
  };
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

let lastHitConfirmAudioAt = 0;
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

  const nowMs = performance.now();
  if (isHeadshot || nowMs - lastHitConfirmAudioAt >= 36) {
    lastHitConfirmAudioAt = nowMs;
    weaponAudio.playHitConfirm(isHeadshot);
  }
}

function updateBulletVfx(delta) {
  weaponVfx?.update(delta);
}

function createImpact(point, weapon = PRIMARY_WEAPON, hit = null) {
  const preset = GRAPHICS_PRESETS[activeGraphicsPreset];
  weaponVfx?.spawnImpactVfx(point, weapon, hit, preset);
}

function createTracer(start, end, weaponOrColor = 0x3df5e0, isFirstPellet = true, forceShow = false) {
  const preset = GRAPHICS_PRESETS[activeGraphicsPreset];
  tracerSequence += 1;
  const weapon = typeof weaponOrColor === "object" && weaponOrColor ? weaponOrColor : null;
  const id = weapon?.id || "pulse-rifle";
  if (!forceShow && id !== "solaris-railgun" && preset.tracerStride > 1 && tracerSequence % preset.tracerStride !== 0) return;
  weaponVfx?.spawnShotVfx(start, end, weaponOrColor, preset, isFirstPellet);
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
    weaponAudio.playDryFire(weapon);
    setStatusTextCached("Magazine empty - press R");
    return;
  }

  if(!noReloadMode)ammo -= 1;
  else ammo=weapon.mag;
  const isLastRound = !noReloadMode && ammo === 0;
  if (activeWeaponSlot === 0) primaryAmmo = ammo;
  else secondaryAmmo = ammo;
  ammoEl.textContent = String(ammo);
  recoil = 1;
  const povDetail=GRAPHICS_PRESETS[activeGraphicsPreset].povDetail;
  const activeMuzzle = activeMuzzleObject();
  weaponAnimator?.triggerShot(activeWeaponModel(), {
    isLastRound,
    adsAmount,
    povDetail,
    enableCasings: activeGraphicsPreset !== "very-low",
  });
  playerOperative?.triggerShot({ weaponId: weapon.id });
  crosshair.classList.add("firing");
  window.setTimeout(() => {
    crosshair.classList.remove("firing");
  }, 55);
  playShotSound(weapon, { isLastRound });

  activeMuzzle.getWorldPosition(_tracerStart);
  const pellets = weapon.pellets || 1;
  const coopPelletEnds = coop?.isActive() ? [] : null;
  for (let p = 0; p < pellets; p += 1) {
    const effectiveSpread = weapon.spread * (1 - adsAmount * 0.68);
    if (pellets > 1 || effectiveSpread > 0) {
      _aimOffset.set((Math.random() - .5) * effectiveSpread * 2, (Math.random() - .5) * effectiveSpread * 2);
      raycaster.setFromCamera(_aimOffset, camera);
    } else {
      raycaster.setFromCamera(screenCenter, camera);
    }
    // Broadphase: include active-map surfaces, abilities, and ONLY enemies
    // whose bounding sphere the bullet ray actually intersects (10x faster!).
    _shootTargets.length = 0;
    for (let i = 0; i < shootableSurfaces.length; i += 1) _shootTargets.push(shootableSurfaces[i]);
    for (let i = 0; i < abilityHitMeshes.length; i += 1) _shootTargets.push(abilityHitMeshes[i]);
    const ray = raycaster.ray;
    for (let i = 0; i < enemies.length; i += 1) {
      const e = enemies[i];
      if (!e.alive || e.tamed || e.capturable || !e.group.visible || !e.hitMeshes || e.hitMeshesEnabled === false) continue;
      const sc = e.type?.scale || 1;
      _enemyBroadSphere.center.set(e.group.position.x, e.group.position.y + sc * 0.95, e.group.position.z);
      _enemyBroadSphere.radius = Math.max(1.4, sc * 2.15);
      if (ray.intersectsSphere(_enemyBroadSphere)) {
        const list = e.hitMeshes;
        for (let j = 0; j < list.length; j += 1) _shootTargets.push(list[j]);
      }
    }
    const hit = raycaster.intersectObjects(_shootTargets, false)[0];
    if (hit) _tracerEnd.copy(hit.point);
    else _tracerEnd.copy(ray.origin).addScaledVector(ray.direction, raycaster.far);
    createTracer(_tracerStart, _tracerEnd, weapon, p === 0);
    if (coopPelletEnds) {
      coopPelletEnds.push([
        +_tracerEnd.x.toFixed(2),
        +_tracerEnd.y.toFixed(2),
        +_tracerEnd.z.toFixed(2),
        hit ? 1 : 0,
      ]);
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
  if (coopPelletEnds && coopPelletEnds.length > 0) {
    camera.getWorldDirection(_tpForward);
    const shotPitch = Math.asin(THREE.MathUtils.clamp(_tpForward.y, -0.95, 0.95));
    const shotYaw = Math.hypot(_tpForward.x, _tpForward.z) > 1e-4
      ? Math.atan2(-_tpForward.x, -_tpForward.z)
      : 0;
    coop.broadcast({
      type: "shot",
      weaponId: weapon.id,
      yaw: +shotYaw.toFixed(3),
      pitch: +shotPitch.toFixed(3),
      sx: +_tracerStart.x.toFixed(2),
      sy: +_tracerStart.y.toFixed(2),
      sz: +_tracerStart.z.toFixed(2),
      ends: coopPelletEnds,
    });
  }
  if (ammo === 0 && !noReloadMode) statusEl.textContent = "Magazine empty - press R";
}

function updateAmmoWarning(){
  const hidden=noReloadMode||ammo>0||reloading||!gameplayActive()||missionComplete||gameOver;
  if(hidden===_lastAmmoWarningHidden)return;
  _lastAmmoWarningHidden=hidden;
  ammoWarningEl.classList.toggle("hidden",hidden);
}

function playReloadSound(stage, weapon = activeWeapon()) {
  initAudio();
  weaponAudio.playReload(stage, weapon);
}

function reload() {
  const weapon = activeWeapon();
  const maxMag = activeMagCapacity();
  if(noReloadMode){ammo=maxMag;if(activeWeaponSlot===0)primaryAmmo=ammo;else secondaryAmmo=ammo;ammoEl.textContent=String(ammo);statusEl.textContent="No Reload active - magazine locked at full";return;}
  if (reloading || ammo === maxMag || !gameplayActive()) return;
  reloading = true;
  firingHeld=false;
  reloadStartedAt=performance.now();
  reloadSoundStage=1;
  statusEl.textContent = `Reloading ${weapon.name}`;
  playReloadSound(0, weapon);
  if (coop?.isActive()) {
    coop.broadcast({
      type: "reload",
      weaponId: weapon.id,
      duration: +reloadDurationForWeapon(weapon).toFixed(2),
    });
  }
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
const NAV_STEP = 0.85;
const NAV_MIN_X = -24.65;
const NAV_MIN_Z = -50.15;
const NAV_COLS = 59;
const NAV_ROWS = 89;
const NAV_CELLS = NAV_COLS * NAV_ROWS;
const navWalkable = new Uint8Array(NAV_CELLS);
const navClearance = new Uint8Array(NAV_CELLS);
const navDistance = new Int32Array(NAV_CELLS);
let navRefresh = 0;
let navVersion = 0;
let navTargetIndex = -1;

// True circle-vs-AABB collision test (zero allocs, rolls cleanly around corners).
function enemyCollides(x, z, radius = .42) {
  if (!insidePlayableArea(x, z, radius)) return true;
  const rSq = radius * radius;
  for (let i = 0; i < obstacles.length; i += 1) {
    const box = obstacles[i];
    if (box.playerOnly) continue;
    const cx = x < box.minX ? box.minX : x > box.maxX ? box.maxX : x;
    const cz = z < box.minZ ? box.minZ : z > box.maxZ ? box.maxZ : z;
    const dx = x - cx;
    const dz = z - cz;
    if (dx * dx + dz * dz < rSq) return true;
  }
  return false;
}

const _slideTmp = { x: 0, z: 0, nx: 0, nz: 0, hit: false };

function _pushOutObstacles(x, z, radius) {
  let px = x;
  let pz = z;
  let hit = false;
  let hitNx = 0;
  let hitNz = 0;
  const rSq = radius * radius;
  for (let iter = 0; iter < 2; iter += 1) {
    let pushed = false;
    for (let i = 0; i < obstacles.length; i += 1) {
      const box = obstacles[i];
      if (box.playerOnly) continue;
      const cx = px < box.minX ? box.minX : px > box.maxX ? box.maxX : px;
      const cz = pz < box.minZ ? box.minZ : pz > box.maxZ ? box.maxZ : pz;
      const dx = px - cx;
      const dz = pz - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq >= rSq) continue;
      hit = true;
      pushed = true;
      if (dSq > 1e-8) {
        const d = Math.sqrt(dSq);
        const nx = dx / d;
        const nz = dz / d;
        const push = radius - d + 0.002;
        px += nx * push;
        pz += nz * push;
        hitNx = nx;
        hitNz = nz;
      } else {
        const dl = Math.abs(px - box.minX);
        const dr = Math.abs(box.maxX - px);
        const db = Math.abs(pz - box.minZ);
        const df = Math.abs(box.maxZ - pz);
        const m = Math.min(dl, dr, db, df);
        if (m === dl) { px = box.minX - radius - 0.002; hitNx = -1; hitNz = 0; }
        else if (m === dr) { px = box.maxX + radius + 0.002; hitNx = 1; hitNz = 0; }
        else if (m === db) { pz = box.minZ - radius - 0.002; hitNx = 0; hitNz = -1; }
        else { pz = box.maxZ + radius + 0.002; hitNx = 0; hitNz = 1; }
      }
    }
    if (!pushed) break;
  }
  _slideTmp.x = px;
  _slideTmp.z = pz;
  _slideTmp.hit = hit;
  _slideTmp.nx = hitNx;
  _slideTmp.nz = hitNz;
  return _slideTmp;
}

function moveEnemyWithSlide(pos, stepX, stepZ, radius, delta) {
  const tryX = pos.x + stepX * delta;
  const tryZ = pos.z + stepZ * delta;
  const full = _pushOutObstacles(tryX, tryZ, radius);
  if (insidePlayableArea(full.x, full.z, radius)) {
    pos.x = full.x;
    pos.z = full.z;
    return full.hit;
  }
  // Smooth axis-slide along arena perimeter walls & bridge edges.
  let moved = false;
  const slideX = _pushOutObstacles(tryX, pos.z, radius);
  if (insidePlayableArea(slideX.x, slideX.z, radius)) {
    pos.x = slideX.x;
    pos.z = slideX.z;
    moved = true;
  }
  const slideZ = _pushOutObstacles(pos.x, tryZ, radius);
  if (insidePlayableArea(slideZ.x, slideZ.z, radius)) {
    pos.x = slideZ.x;
    pos.z = slideZ.z;
    moved = true;
  }
  return !moved || full.hit;
}

function navIndex(x, z) {
  return z * NAV_COLS + x;
}

function worldToNavX(value) {
  return THREE.MathUtils.clamp(Math.round((value - NAV_MIN_X) / NAV_STEP), 0, NAV_COLS - 1);
}

function worldToNavZ(value) {
  return THREE.MathUtils.clamp(Math.round((value - NAV_MIN_Z) / NAV_STEP), 0, NAV_ROWS - 1);
}

function navToWorldX(cell) {
  return NAV_MIN_X + cell * NAV_STEP;
}

function navToWorldZ(cell) {
  return NAV_MIN_Z + cell * NAV_STEP;
}

function buildNavigationGrid() {
  for (let z = 0; z < NAV_ROWS; z += 1) {
    const wz = navToWorldZ(z);
    for (let x = 0; x < NAV_COLS; x += 1) {
      const wx = navToWorldX(x);
      const idx = navIndex(x, z);
      if (enemyCollides(wx, wz, .44)) {
        navWalkable[idx] = 0;
        navClearance[idx] = 0;
      } else {
        navWalkable[idx] = 1;
        navClearance[idx] = enemyCollides(wx, wz, .72) ? 1 : enemyCollides(wx, wz, 1.05) ? 2 : 3;
      }
    }
  }
  _navGridInitialized = true;
}

function nearestWalkableCell(startX, startZ) {
  if (navWalkable[navIndex(startX, startZ)]) return { x: startX, z: startZ };
  let bestX = -1;
  let bestZ = -1;
  let bestScore = 1e9;
  for (let radius = 1; radius < 8; radius += 1) {
    for (let z = startZ - radius; z <= startZ + radius; z += 1) {
      if (z < 0 || z >= NAV_ROWS) continue;
      for (let x = startX - radius; x <= startX + radius; x += 1) {
        if (x < 0 || x >= NAV_COLS) continue;
        if (Math.abs(x - startX) !== radius && Math.abs(z - startZ) !== radius) continue;
        const idx = navIndex(x, z);
        if (!navWalkable[idx]) continue;
        const score = (x - startX) * (x - startX) + (z - startZ) * (z - startZ) - navClearance[idx] * 0.15;
        if (score < bestScore) {
          bestScore = score;
          bestX = x;
          bestZ = z;
        }
      }
    }
    if (bestX !== -1) return { x: bestX, z: bestZ };
  }
  return null;
}

const _enemyBroadSphere = new THREE.Sphere();
const _tracerEnd = new THREE.Vector3();
const _tamedProjectedPoint = new THREE.Vector3();
const _navStepDirs = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const _dijkHeapCell = new Int32Array(NAV_CELLS * 2);
const _dijkHeapDist = new Int32Array(NAV_CELLS * 2);
const _astarG = new Int32Array(NAV_CELLS);
const _astarParent = new Int32Array(NAV_CELLS);
const _astarStamp = new Uint32Array(NAV_CELLS);
const _astarHeapCell = new Int32Array(NAV_CELLS * 2);
const _astarHeapF = new Int32Array(NAV_CELLS * 2);
let _astarRunId = 1;
const _rawPathX = new Float32Array(256);
const _rawPathZ = new Float32Array(256);
const _revCells = new Int32Array(256);

// Ultra-fast pure-math 3D AABB slab segment occlusion test (~0.002ms, 0 allocs!).
// Replaces expensive Raycaster.intersectObjects(shootableSurfaces) for AI LOS & tracking!
function segmentBlockedByObstacles(ax, ay, az, bx, by, bz) {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const invX = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
  const invY = Math.abs(dy) > 1e-6 ? 1 / dy : 1e9;
  const invZ = Math.abs(dz) > 1e-6 ? 1 / dz : 1e9;
  for (let i = 0; i < obstacles.length; i += 1) {
    const box = obstacles[i];
    if (box.playerOnly) continue;
    const h = box.height || 3.0;
    let tmin = 0.02;
    let tmax = 0.96;
    if (Math.abs(dx) <= 1e-6) {
      if (ax < box.minX || ax > box.maxX) continue;
    } else {
      let t1 = (box.minX - ax) * invX;
      let t2 = (box.maxX - ax) * invX;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }
    if (Math.abs(dz) <= 1e-6) {
      if (az < box.minZ || az > box.maxZ) continue;
    } else {
      let t1 = (box.minZ - az) * invZ;
      let t2 = (box.maxZ - az) * invZ;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }
    if (Math.abs(dy) <= 1e-6) {
      if (ay < 0 || ay > h) continue;
    } else {
      let t1 = (0 - ay) * invY;
      let t2 = (h - ay) * invY;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }
    return true;
  }
  return false;
}

// 2D ground-corridor clearance check (ignores height so low sandbags/crates block walking,
// and verifies playable-area continuity so enemies never shortcut across bridge void gaps).
function groundPathClear(ax, az, bx, bz, radius = 0.38) {
  const dx = bx - ax;
  const dz = bz - az;
  const distSq = dx * dx + dz * dz;
  if (distSq < 1e-4) return true;

  // 1) Playable-area continuity check (fast single-rect check first).
  let sameRect = false;
  for (let i = 0; i < PLAYABLE_AREAS.length; i += 1) {
    const a = PLAYABLE_AREAS[i];
    if (
      ax - radius >= a.minX && ax + radius <= a.maxX &&
      az - radius >= a.minZ && az + radius <= a.maxZ &&
      bx - radius >= a.minX && bx + radius <= a.maxX &&
      bz - radius >= a.minZ && bz + radius <= a.maxZ
    ) {
      sameRect = true;
      break;
    }
  }
  if (!sameRect) {
    const dist = Math.sqrt(distSq);
    const steps = Math.max(2, Math.ceil(dist / 0.65));
    for (let s = 1; s < steps; s += 1) {
      const t = s / steps;
      if (!insidePlayableArea(ax + dx * t, az + dz * t, radius * 0.85)) return false;
    }
  }

  // 2) Swept 2D AABB slab intersection against all solid obstacles (ignoring height).
  const invX = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
  const invZ = Math.abs(dz) > 1e-6 ? 1 / dz : 1e9;
  for (let i = 0; i < obstacles.length; i += 1) {
    const box = obstacles[i];
    if (box.playerOnly) continue;
    // Adapt padding if either endpoint is already hugging this wall (never causes false block
    // on front side, while solid interior [minX..maxX] always blocks through-wall paths).
    let pad = radius;
    const acx = ax < box.minX ? box.minX : ax > box.maxX ? box.maxX : ax;
    const acz = az < box.minZ ? box.minZ : az > box.maxZ ? box.maxZ : az;
    const aDistSq = (ax - acx) * (ax - acx) + (az - acz) * (az - acz);
    if (aDistSq < pad * pad) pad = Math.min(pad, Math.max(0.16, Math.sqrt(aDistSq) - 0.02));
    const bcx = bx < box.minX ? box.minX : bx > box.maxX ? box.maxX : bx;
    const bcz = bz < box.minZ ? box.minZ : bz > box.maxZ ? box.maxZ : bz;
    const bDistSq = (bx - bcx) * (bx - bcx) + (bz - bcz) * (bz - bcz);
    if (bDistSq < pad * pad) pad = Math.min(pad, Math.max(0.16, Math.sqrt(bDistSq) - 0.02));

    const minX = box.minX - pad;
    const maxX = box.maxX + pad;
    const minZ = box.minZ - pad;
    const maxZ = box.maxZ + pad;
    let tmin = 0.01;
    let tmax = 0.99;
    if (Math.abs(dx) <= 1e-6) {
      if (ax < minX || ax > maxX) continue;
    } else {
      let t1 = (minX - ax) * invX;
      let t2 = (maxX - ax) * invX;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }
    if (Math.abs(dz) <= 1e-6) {
      if (az < minZ || az > maxZ) continue;
    } else {
      let t1 = (minZ - az) * invZ;
      let t2 = (maxZ - az) * invZ;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }
    return false;
  }
  return true;
}

// Weighted Dijkstra flow field (10 cardinal / 14 diagonal + subtle wall-buffer penalty)
// using a zero-allocation binary min-heap (~0.18ms per rebuild).
function rebuildFlowField() {
  navDistance.fill(-1);
  const requestedX = worldToNavX(camera.position.x);
  const requestedZ = worldToNavZ(camera.position.z);
  const target = nearestWalkableCell(requestedX, requestedZ);
  if (!target) return;
  const targetIndex = navIndex(target.x, target.z);
  navTargetIndex = navIndex(requestedX, requestedZ);
  navVersion += 1;
  navDistance[targetIndex] = 0;

  let heapSize = 0;
  _dijkHeapCell[0] = targetIndex;
  _dijkHeapDist[0] = 0;
  heapSize = 1;

  while (heapSize > 0) {
    const current = _dijkHeapCell[0];
    const currentDist = _dijkHeapDist[0];
    heapSize -= 1;
    if (heapSize > 0) {
      const lastCell = _dijkHeapCell[heapSize];
      const lastDist = _dijkHeapDist[heapSize];
      let idx = 0;
      while (true) {
        const left = (idx << 1) + 1;
        if (left >= heapSize) break;
        const right = left + 1;
        const smallest = right < heapSize && _dijkHeapDist[right] < _dijkHeapDist[left] ? right : left;
        if (_dijkHeapDist[smallest] >= lastDist) break;
        _dijkHeapCell[idx] = _dijkHeapCell[smallest];
        _dijkHeapDist[idx] = _dijkHeapDist[smallest];
        idx = smallest;
      }
      _dijkHeapCell[idx] = lastCell;
      _dijkHeapDist[idx] = lastDist;
    }
    if (currentDist !== navDistance[current]) continue;

    const cx = current % NAV_COLS;
    const cz = (current - cx) / NAV_COLS;
    for (let d = 0; d < 8; d += 1) {
      const dx = _navStepDirs[d][0];
      const dz = _navStepDirs[d][1];
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= NAV_COLS || nz >= NAV_ROWS) continue;
      const nextIndex = navIndex(nx, nz);
      if (!navWalkable[nextIndex]) continue;
      if (d >= 4 && (!navWalkable[navIndex(cx + dx, cz)] || !navWalkable[navIndex(cx, cz + dz)])) continue;
      const clearance = navClearance[nextIndex];
      const wallPen = clearance === 1 ? 4 : clearance === 2 ? 1 : 0;
      const nextDist = currentDist + (d < 4 ? 10 : 14) + wallPen;
      if (navDistance[nextIndex] === -1 || nextDist < navDistance[nextIndex]) {
        navDistance[nextIndex] = nextDist;
        let idx = heapSize++;
        while (idx > 0) {
          const parent = (idx - 1) >> 1;
          if (_dijkHeapDist[parent] <= nextDist) break;
          _dijkHeapCell[idx] = _dijkHeapCell[parent];
          _dijkHeapDist[idx] = _dijkHeapDist[parent];
          idx = parent;
        }
        _dijkHeapCell[idx] = nextIndex;
        _dijkHeapDist[idx] = nextDist;
      }
    }
  }
}

// Greedy furthest-visible string-pulling smoother: collapses stair-stepped grid cells into
// 1-4 crisp direct corner waypoints so enemies cut cleanly around obstacles.
function _stringPullIntoPath(rawCount, clearance, targetPath) {
  targetPath.length = 0;
  if (rawCount <= 1) return targetPath;
  let anchor = 0;
  let guard = 0;
  while (anchor < rawCount - 1 && guard++ < 64) {
    let best = anchor + 1;
    for (let j = rawCount - 1; j > anchor + 1; j -= 1) {
      if (groundPathClear(_rawPathX[anchor], _rawPathZ[anchor], _rawPathX[j], _rawPathZ[j], clearance)) {
        best = j;
        break;
      }
    }
    targetPath.push({ x: _rawPathX[best], z: _rawPathZ[best] });
    anchor = best;
  }
  return targetPath;
}

function buildSmoothedPathFromFlow(ex, ez, tx, tz, clearance, flankSign, outPath = []) {
  const start = nearestWalkableCell(worldToNavX(ex), worldToNavZ(ez));
  if (!start) {
    outPath.length = 0;
    outPath.push({ x: tx, z: tz });
    return outPath;
  }
  let count = 0;
  _rawPathX[count] = ex;
  _rawPathZ[count] = ez;
  count += 1;

  let cx = start.x;
  let cz = start.z;
  const startIdx = navIndex(cx, cz);
  if (navDistance[startIdx] < 0) {
    outPath.length = 0;
    outPath.push({ x: tx, z: tz });
    return outPath;
  }

  for (let step = 0; step < 220 && count < 252; step += 1) {
    const curDist = navDistance[navIndex(cx, cz)];
    if (curDist <= 0) break;
    let bestX = cx;
    let bestZ = cz;
    let bestScore = curDist * 100;
    for (let d = 0; d < 8; d += 1) {
      const dx = _navStepDirs[d][0];
      const dz = _navStepDirs[d][1];
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= NAV_COLS || nz >= NAV_ROWS) continue;
      if (d >= 4 && (!navWalkable[navIndex(cx + dx, cz)] || !navWalkable[navIndex(cx, cz + dz)])) continue;
      const nd = navDistance[navIndex(nx, nz)];
      if (nd < 0 || nd >= curDist) continue;
      // Subtle flank tie-breaker when left/right routes around wide cover have equal distance.
      const flankBias = flankSign !== 0 ? flankSign * (dx * (tz - ez) - dz * (tx - ex) > 0 ? -3 : 3) : 0;
      const score = nd * 100 + (d >= 4 ? 14 : 10) + flankBias;
      if (score < bestScore) {
        bestScore = score;
        bestX = nx;
        bestZ = nz;
      }
    }
    if (bestX === cx && bestZ === cz) break;
    cx = bestX;
    cz = bestZ;
    _rawPathX[count] = navToWorldX(cx);
    _rawPathZ[count] = navToWorldZ(cz);
    count += 1;
  }
  _rawPathX[count] = tx;
  _rawPathZ[count] = tz;
  count += 1;
  return _stringPullIntoPath(count, clearance, outPath);
}

// Ultra-fast zero-alloc Weighted A* for chasing remote co-op players, tamed companions,
// or navigating tamed companions smoothly around cover (~0.03ms per search).
function buildSmoothedPathAStar(ex, ez, tx, tz, clearance, outPath = []) {
  const start = nearestWalkableCell(worldToNavX(ex), worldToNavZ(ez));
  const goal = nearestWalkableCell(worldToNavX(tx), worldToNavZ(tz));
  if (!start || !goal) {
    outPath.length = 0;
    outPath.push({ x: tx, z: tz });
    return outPath;
  }
  const startIdx = navIndex(start.x, start.z);
  const goalIdx = navIndex(goal.x, goal.z);
  if (startIdx === goalIdx) {
    outPath.length = 0;
    outPath.push({ x: tx, z: tz });
    return outPath;
  }

  _astarRunId = (_astarRunId + 1) >>> 0;
  if (_astarRunId === 0) {
    _astarStamp.fill(0);
    _astarRunId = 1;
  }
  const runId = _astarRunId;
  _astarStamp[startIdx] = runId;
  _astarG[startIdx] = 0;
  _astarParent[startIdx] = -1;

  let heapSize = 1;
  const sdx = Math.abs(start.x - goal.x);
  const sdz = Math.abs(start.z - goal.z);
  _astarHeapCell[0] = startIdx;
  _astarHeapF[0] = 10 * (sdx + sdz) - 6 * (sdx < sdz ? sdx : sdz);

  let found = false;
  let expanded = 0;
  while (heapSize > 0 && expanded < 1600) {
    const current = _astarHeapCell[0];
    heapSize -= 1;
    if (heapSize > 0) {
      const lastCell = _astarHeapCell[heapSize];
      const lastF = _astarHeapF[heapSize];
      let idx = 0;
      while (true) {
        const left = (idx << 1) + 1;
        if (left >= heapSize) break;
        const right = left + 1;
        const smallest = right < heapSize && _astarHeapF[right] < _astarHeapF[left] ? right : left;
        if (_astarHeapF[smallest] >= lastF) break;
        _astarHeapCell[idx] = _astarHeapCell[smallest];
        _astarHeapF[idx] = _astarHeapF[smallest];
        idx = smallest;
      }
      _astarHeapCell[idx] = lastCell;
      _astarHeapF[idx] = lastF;
    }
    if (current === goalIdx) {
      found = true;
      break;
    }
    expanded += 1;
    const curG = _astarG[current];
    const cx = current % NAV_COLS;
    const cz = (current - cx) / NAV_COLS;
    for (let d = 0; d < 8; d += 1) {
      const dx = _navStepDirs[d][0];
      const dz = _navStepDirs[d][1];
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= NAV_COLS || nz >= NAV_ROWS) continue;
      const nextIdx = navIndex(nx, nz);
      if (!navWalkable[nextIdx]) continue;
      if (d >= 4 && (!navWalkable[navIndex(cx + dx, cz)] || !navWalkable[navIndex(cx, cz + dz)])) continue;
      const cl = navClearance[nextIdx];
      const nextG = curG + (d < 4 ? 10 : 14) + (cl === 1 ? 4 : cl === 2 ? 1 : 0);
      if (_astarStamp[nextIdx] !== runId || nextG < _astarG[nextIdx]) {
        _astarStamp[nextIdx] = runId;
        _astarG[nextIdx] = nextG;
        _astarParent[nextIdx] = current;
        const hdx = Math.abs(nx - goal.x);
        const hdz = Math.abs(nz - goal.z);
        const f = nextG + 10 * (hdx + hdz) - 6 * (hdx < hdz ? hdx : hdz);
        let idx = heapSize++;
        while (idx > 0) {
          const parent = (idx - 1) >> 1;
          if (_astarHeapF[parent] <= f) break;
          _astarHeapCell[idx] = _astarHeapCell[parent];
          _astarHeapF[idx] = _astarHeapF[parent];
          idx = parent;
        }
        _astarHeapCell[idx] = nextIdx;
        _astarHeapF[idx] = f;
      }
    }
  }

  if (!found) {
    outPath.length = 0;
    outPath.push({ x: tx, z: tz });
    return outPath;
  }

  let revCount = 0;
  let cur = goalIdx;
  while (cur !== -1 && revCount < 250) {
    _revCells[revCount++] = cur;
    cur = _astarParent[cur];
  }
  let count = 0;
  _rawPathX[count] = ex;
  _rawPathZ[count] = ez;
  count += 1;
  // Skip _revCells[revCount - 1] (start cell) so entity never steps backwards to cell center.
  for (let i = revCount - 2; i >= 0 && count < 253; i -= 1) {
    const cell = _revCells[i];
    const cx = cell % NAV_COLS;
    const cz = (cell - cx) / NAV_COLS;
    _rawPathX[count] = navToWorldX(cx);
    _rawPathZ[count] = navToWorldZ(cz);
    count += 1;
  }
  _rawPathX[count] = tx;
  _rawPathZ[count] = tz;
  count += 1;
  return _stringPullIntoPath(count, clearance, outPath);
}

function getEnemyNavDirection(enemy, targetPos, isLocalPlayer, clearance, elapsed, output) {
  const ex = enemy.group.position.x;
  const ez = enemy.group.position.z;
  const tx = targetPos.x;
  const tz = targetPos.z;
  const moveClearance = Math.min(0.45, Math.max(0.32, clearance));

  // Fast direct-line shortcut whenever ground corridor is 100% unobstructed.
  if (groundPathClear(ex, ez, tx, tz, moveClearance)) {
    const dx = tx - ex;
    const dz = tz - ez;
    const len = Math.hypot(dx, dz);
    return len > 1e-4 ? output.set(dx / len, 0, dz / len) : output.set(0, 0, 0);
  }

  if (!enemy.path) enemy.path = [];
  if (isLocalPlayer) {
    if (enemy.pathVersion !== navVersion || enemy.path.length === 0) {
      const flankSign = enemy.seed > 0.5 ? 1 : -1;
      buildSmoothedPathFromFlow(ex, ez, tx, tz, moveClearance, flankSign, enemy.path);
      enemy.pathIndex = 0;
      enemy.pathVersion = navVersion;
      enemy.pathTargetKey = "local";
    }
  } else {
    const goalShiftSq = enemy.pathGoalX != null
      ? (tx - enemy.pathGoalX) * (tx - enemy.pathGoalX) + (tz - enemy.pathGoalZ) * (tz - enemy.pathGoalZ)
      : 999;
    if (
      enemy.pathVersion === -1 ||
      enemy.pathTargetKey !== "custom" ||
      enemy.path.length === 0 ||
      elapsed >= (enemy.pathRebuildAt || 0) ||
      goalShiftSq > 1.44
    ) {
      buildSmoothedPathAStar(ex, ez, tx, tz, moveClearance, enemy.path);
      enemy.pathIndex = 0;
      enemy.pathVersion = navVersion;
      enemy.pathTargetKey = "custom";
      enemy.pathGoalX = tx;
      enemy.pathGoalZ = tz;
      enemy.pathRebuildAt = elapsed + 0.28 + (enemy.seed || 0) * 0.14;
    }
  }

  // Advance past reached waypoints and cut corners early as soon as next waypoint opens up.
  const path = enemy.path;
  while (enemy.pathIndex < path.length - 1) {
    const wp = path[enemy.pathIndex];
    const dSq = (wp.x - ex) * (wp.x - ex) + (wp.z - ez) * (wp.z - ez);
    if (dSq <= 0.36) {
      enemy.pathIndex += 1;
      continue;
    }
    const nextWp = path[enemy.pathIndex + 1];
    if (groundPathClear(ex, ez, nextWp.x, nextWp.z, moveClearance)) {
      enemy.pathIndex += 1;
      continue;
    }
    break;
  }

  if (enemy.pathIndex < path.length) {
    const wp = path[enemy.pathIndex];
    const dx = wp.x - ex;
    const dz = wp.z - ez;
    const len = Math.hypot(dx, dz);
    if (len > 1e-4) return output.set(dx / len, 0, dz / len);
  }
  const dx = tx - ex;
  const dz = tz - ez;
  const len = Math.hypot(dx, dz);
  return len > 1e-4 ? output.set(dx / len, 0, dz / len) : output.set(0, 0, 0);
}

function getFlowDirection(position, output) {
  const cx = worldToNavX(position.x);
  const cz = worldToNavZ(position.z);
  let bestX = cx;
  let bestZ = cz;
  let bestDistance = navDistance[navIndex(cx, cz)];
  for (let d = 0; d < 8; d += 1) {
    const dx = _navStepDirs[d][0];
    const dz = _navStepDirs[d][1];
    const nx = cx + dx;
    const nz = cz + dz;
    if (nx < 0 || nz < 0 || nx >= NAV_COLS || nz >= NAV_ROWS) continue;
    if (d >= 4 && (!navWalkable[navIndex(cx + dx, cz)] || !navWalkable[navIndex(cx, cz + dz)])) continue;
    const distance = navDistance[navIndex(nx, nz)];
    if (distance >= 0 && (bestDistance < 0 || distance < bestDistance)) {
      bestDistance = distance;
      bestX = nx;
      bestZ = nz;
    }
  }
  output.set(navToWorldX(bestX) - position.x, 0, navToWorldZ(bestZ) - position.z);
  if (output.lengthSq() < .01 || bestDistance < 0) {
    output.set(camera.position.x - position.x, 0, camera.position.z - position.z);
  }
  return output.normalize();
}

function getWaypointDirection(enemy, output) {
  return getEnemyNavDirection(enemy, camera.position, true, .4, clock.elapsedTime, output);
}

buildNavigationGrid();
rebuildFlowField();

// ---------------------------------------------------------------------------
// UNIT COLLISION + SEPARATION STEERING (Zero-Alloc, Wall-Safe, Mass-Weighted)
// ---------------------------------------------------------------------------
const PLAYER_BODY_MASS = 1.6;
const _unitSepVec = { x: 0, z: 0 };
const _activeColliders = new Int32Array(128);
const _activeRadii = new Float32Array(128);
const _activeInvMass = new Float32Array(128);
let _playerMoveDirX = 0;
let _playerMoveDirZ = 0;

function getUnitBodyRadius(unit) {
  return Math.min(.68, Math.max(.28, .34 * (unit?.type?.scale || 1)));
}

function getUnitBodyMass(unit) {
  const s = unit?.type?.scale || 1;
  // Volume-scaled mass (scale^3.2) with extra anchor weight for heavy/boss classes
  // so small critters yield easily while giant bosses feel like solid armored mechs.
  const base = Math.max(.45, Math.pow(s, 3.2));
  return s >= 1.4 ? base * 2.2 : base;
}

function getUnitBodyHeight(unit) {
  if (unit?.flying) return (unit.group?.position?.y || 1.15) + 1.05;
  return Math.max(.58, 1.55 * (unit?.type?.scale || 1));
}

function isUnitPhysicallyActive(unit) {
  return Boolean(unit && unit.alive && !unit.dying && !unit.capturable && !isScrapCrawlerUnderground(unit));
}

function _trySafeUnitShift(unit, dx, dz, radius) {
  if (Math.abs(dx) < 1e-5 && Math.abs(dz) < 1e-5) return false;
  const pos = unit.group.position;
  const tryX = pos.x + dx;
  const tryZ = pos.z + dz;
  const full = _pushOutObstacles(tryX, tryZ, radius);
  if (insidePlayableArea(full.x, full.z, radius)) {
    const moved = Math.abs(full.x - pos.x) + Math.abs(full.z - pos.z) > 1e-5;
    pos.x = full.x;
    pos.z = full.z;
    return moved;
  }
  let moved = false;
  const sx = _pushOutObstacles(tryX, pos.z, radius);
  if (insidePlayableArea(sx.x, sx.z, radius)) {
    if (Math.abs(sx.x - pos.x) + Math.abs(sx.z - pos.z) > 1e-5) moved = true;
    pos.x = sx.x;
    pos.z = sx.z;
  }
  const sz = _pushOutObstacles(pos.x, tryZ, radius);
  if (insidePlayableArea(sz.x, sz.z, radius)) {
    if (Math.abs(sz.x - pos.x) + Math.abs(sz.z - pos.z) > 1e-5) moved = true;
    pos.x = sz.x;
    pos.z = sz.z;
  }
  return moved;
}

function _trySafePlayerShift(dx, dz) {
  if (Math.abs(dx) < 1e-5 && Math.abs(dz) < 1e-5) return false;
  const nx = camera.position.x + dx;
  const nz = camera.position.z + dz;
  if (!collides(nx, nz)) {
    camera.position.x = nx;
    camera.position.z = nz;
    return true;
  }
  let moved = false;
  if (!collides(nx, camera.position.z)) { camera.position.x = nx; moved = true; }
  if (!collides(camera.position.x, nz)) { camera.position.z = nz; moved = true; }
  return moved;
}

// Layer 1: Separation steering (pre-move) for both hostiles and tamed companions.
// Gives units smooth personal space so squads spread out naturally around cover,
// while tamed companions proactively step out of the player's walk corridor.
function computeUnitSeparation(unit, myRadius, isTamed, elapsed, outVec) {
  let sx = 0;
  let sz = 0;
  const ux = unit.group.position.x;
  const uz = unit.group.position.z;

  for (let i = 0; i < enemies.length; i += 1) {
    const other = enemies[i];
    if (other === unit || !isUnitPhysicallyActive(other)) continue;
    const otherRadius = getUnitBodyRadius(other);
    const sameTeam = Boolean(other.tamed) === isTamed;
    const sepDist = (myRadius + otherRadius) * (sameTeam ? 1.55 : 1.12);
    let dx = ux - other.group.position.x;
    let dz = uz - other.group.position.z;
    let dSq = dx * dx + dz * dz;
    if (dSq >= sepDist * sepDist) continue;
    if (dSq < 1e-6) {
      const ang = ((unit.seed || 0.3) - (other.seed || 0.7)) * Math.PI * 2 + i * 1.1;
      dx = Math.cos(ang) * 0.01;
      dz = Math.sin(ang) * 0.01;
      dSq = 1e-4;
    }
    const d = Math.sqrt(dSq);
    const strength = sameTeam ? .72 : .42;
    const w = (1 - d / sepDist) * strength;
    sx += (dx / d) * w;
    sz += (dz / d) * w;
  }

  // Active yielding: tamed companions politely sidestep out of the player's path so
  // they never block bridges or doorways!
  if (isTamed && elapsed >= (unit.tamedStunnedUntil || 0)) {
    const yieldDist = myRadius + PLAYER.radius + .75;
    const pdx = ux - camera.position.x;
    const pdz = uz - camera.position.z;
    const pdSq = pdx * pdx + pdz * pdz;
    if (pdSq < yieldDist * yieldDist) {
      const pd = Math.max(.01, Math.sqrt(pdSq));
      const nx = pdx / pd;
      const nz = pdz / pd;
      const w = (1 - pd / yieldDist) * 1.15;
      sx += nx * w;
      sz += nz * w;
      if (_playerMoveDirX !== 0 || _playerMoveDirZ !== 0) {
        // Side-step perpendicular to player's travel vector so allies part cleanly.
        const cross = _playerMoveDirX * nz - _playerMoveDirZ * nx;
        const sideSign = cross >= 0 ? 1 : -1;
        sx += (-_playerMoveDirZ * sideSign) * w * .95;
        sz += (_playerMoveDirX * sideSign) * w * .95;
      }
    }
    for (const avatar of remotePlayers.values()) {
      if (!avatar?.group) continue;
      const rdx = ux - avatar.group.position.x;
      const rdz = uz - avatar.group.position.z;
      const rdSq = rdx * rdx + rdz * rdz;
      if (rdSq < yieldDist * yieldDist && rdSq > 1e-6) {
        const rd = Math.sqrt(rdSq);
        const w = (1 - rd / yieldDist) * .85;
        sx += (rdx / rd) * w;
        sz += (rdz / rd) * w;
      }
    }
  }

  const mag = Math.hypot(sx, sz);
  if (mag > .95) {
    const inv = .95 / mag;
    sx *= inv;
    sz *= inv;
  }
  outVec.x = sx;
  outVec.z = sz;
  return mag > 1e-4;
}

// Layer 2A: Strict Trap Player vs Hostiles (enemies hold solid ground — 0% shove from player
// walking, so getting surrounded traps you until you shoot an opening or jump over short bots!),
// plus soft active yielding for Tamed Companions and gentle soft slide for Co-op Teammates.
function resolvePlayerUnitCollisions(delta, elapsed) {
  if (noClipMode || gameOver || missionComplete) return;
  const feetY = camera.position.y - PLAYER.eyeHeight;

  // 2 relaxation passes for rigid hostiles so 360° surround rings lock cleanly with zero jitter.
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 0; i < enemies.length; i += 1) {
      const unit = enemies[i];
      if (unit.tamed || !isUnitPhysicallyActive(unit)) continue;
      // Jump clearance: let player vault cleanly over short ground enemies (Glow Rat, Scrap Crawler).
      const unitTopY = getUnitBodyHeight(unit);
      if (feetY >= unitTopY - .14) continue;
      if (unit.flying && feetY + PLAYER.eyeHeight < (unit.group.position.y - .45)) continue;

      const uRadius = getUnitBodyRadius(unit);
      const minDist = PLAYER.radius + uRadius;
      let dx = camera.position.x - unit.group.position.x;
      let dz = camera.position.z - unit.group.position.z;
      let dSq = dx * dx + dz * dz;
      if (dSq >= minDist * minDist) continue;
      if (dSq < 1e-6) {
        const ang = (unit.seed || .35) * Math.PI * 2;
        dx = Math.cos(ang) * .01;
        dz = Math.sin(ang) * .01;
        dSq = 1e-4;
      }
      const d = Math.sqrt(dSq);
      const nx = dx / d;
      const nz = dz / d;
      const overlap = minDist - d;

      // Strict solid block: push player 100% out; never let player shove hostile backward.
      const prevX = camera.position.x;
      const prevZ = camera.position.z;
      _trySafePlayerShift(nx * overlap, nz * overlap);

      // Only push the enemy back on pass 2 if player is pinned against a wall / opposite enemies
      // and still deeply clipped, preventing enemies from walking inside the player's camera!
      if (pass === 1) {
        const remDx = camera.position.x - unit.group.position.x;
        const remDz = camera.position.z - unit.group.position.z;
        const remDist = Math.hypot(remDx, remDz);
        if (remDist < minDist - .015) {
          const remOverlap = minDist - remDist;
          const rnx = remDist > 1e-4 ? remDx / remDist : nx;
          const rnz = remDist > 1e-4 ? remDz / remDist : nz;
          _trySafeUnitShift(unit, -rnx * remOverlap, -rnz * remOverlap, uRadius);
        }
      } else if (Math.abs(camera.position.x - prevX) + Math.abs(camera.position.z - prevZ) < 1e-5) {
        // Player pinned hard against a static map wall on pass 1 -> stop enemy cleanly at chest.
        _trySafeUnitShift(unit, -nx * overlap, -nz * overlap, uRadius);
      }
    }
  }

  // Player vs Tamed Companions: soft active yielding (allies step sideways out of your path).
  for (let i = 0; i < enemies.length; i += 1) {
    const unit = enemies[i];
    if (!unit.tamed || !isUnitPhysicallyActive(unit)) continue;
    if (elapsed < (unit.tamedStunnedUntil || 0)) continue;
    const unitTopY = getUnitBodyHeight(unit);
    if (feetY >= unitTopY - .14) continue;
    if (unit.flying && feetY + PLAYER.eyeHeight < (unit.group.position.y - .45)) continue;

    const uRadius = getUnitBodyRadius(unit);
    const minDist = PLAYER.radius + uRadius;
    let dx = camera.position.x - unit.group.position.x;
    let dz = camera.position.z - unit.group.position.z;
    let dSq = dx * dx + dz * dz;
    if (dSq >= minDist * minDist) continue;
    if (dSq < 1e-6) {
      const ang = (unit.seed || .35) * Math.PI * 2;
      dx = Math.cos(ang) * .01;
      dz = Math.sin(ang) * .01;
      dSq = 1e-4;
    }
    const d = Math.sqrt(dSq);
    const nx = dx / d;
    const nz = dz / d;
    const overlap = minDist - d;

    let yx = -nx;
    let yz = -nz;
    if (_playerMoveDirX !== 0 || _playerMoveDirZ !== 0) {
      const cross = _playerMoveDirX * (-nz) - _playerMoveDirZ * (-nx);
      const sideSign = cross >= 0 ? 1 : -1;
      yx = yx * .55 + (-_playerMoveDirZ * sideSign) * .85;
      yz = yz * .55 + (_playerMoveDirX * sideSign) * .85;
      const yLen = Math.hypot(yx, yz) || 1;
      yx /= yLen;
      yz /= yLen;
    }
    const yielded = _trySafeUnitShift(unit, yx * (overlap + .04), yz * (overlap + .04), uRadius);
    if (!yielded) {
      _trySafePlayerShift(nx * overlap * .35, nz * overlap * .35);
    }
  }

  // Player vs Remote Co-op Teammates: gentle soft slide (prevents merging, never traps on bridges).
  const mateMinDist = PLAYER.radius * 2.0;
  const maxSoftStep = Math.max(.02, Math.min(.14, delta * 3.8));
  for (const avatar of remotePlayers.values()) {
    if (!avatar?.group) continue;
    if (Math.abs((avatar.group.position.y || 0) - feetY) > 1.45) continue;
    let dx = camera.position.x - avatar.group.position.x;
    let dz = camera.position.z - avatar.group.position.z;
    let dSq = dx * dx + dz * dz;
    if (dSq >= mateMinDist * mateMinDist) continue;
    if (dSq < 1e-6) { dx = .01; dz = 0; dSq = 1e-4; }
    const d = Math.sqrt(dSq);
    const push = Math.min((mateMinDist - d) * .55, maxSoftStep);
    _trySafePlayerShift((dx / d) * push, (dz / d) * push);
  }
}

// Layer 2B: Full physical pairwise unit-to-unit collision solver (2 relaxation passes)
// covering Hostile<->Hostile, Tamed<->Tamed, Hostile<->Tamed, and Units<->Players.
function resolveAllUnitCollisions(delta, elapsed) {
  let count = 0;
  for (let i = 0; i < enemies.length && count < _activeColliders.length; i += 1) {
    const u = enemies[i];
    if (!isUnitPhysicallyActive(u)) continue;
    _activeColliders[count] = i;
    _activeRadii[count] = getUnitBodyRadius(u);
    _activeInvMass[count] = 1 / getUnitBodyMass(u);
    count += 1;
  }

  for (let iter = 0; iter < 2; iter += 1) {
    for (let a = 0; a < count; a += 1) {
      const unitA = enemies[_activeColliders[a]];
      const rA = _activeRadii[a];
      const imA = _activeInvMass[a];
      for (let b = a + 1; b < count; b += 1) {
        const unitB = enemies[_activeColliders[b]];
        const rB = _activeRadii[b];
        const minDist = rA + rB;
        let dx = unitB.group.position.x - unitA.group.position.x;
        let dz = unitB.group.position.z - unitA.group.position.z;
        let dSq = dx * dx + dz * dz;
        if (dSq >= minDist * minDist) continue;
        if (dSq < 1e-6) {
          const ang = ((unitA.seed || .2) - (unitB.seed || .8)) * Math.PI * 2 + (a + b);
          dx = Math.cos(ang) * .01;
          dz = Math.sin(ang) * .01;
          dSq = 1e-4;
        }
        const d = Math.sqrt(dSq);
        const nx = dx / d;
        const nz = dz / d;
        const overlap = minDist - d;
        const imB = _activeInvMass[b];
        const totalInv = imA + imB;
        const pushA = overlap * (imA / totalInv);
        const pushB = overlap * (imB / totalInv);
        const movedA = _trySafeUnitShift(unitA, -nx * pushA, -nz * pushA, rA);
        const movedB = _trySafeUnitShift(unitB, nx * pushB, nz * pushB, rB);
        if (!movedA && movedB) _trySafeUnitShift(unitB, nx * pushA, nz * pushA, rB);
        else if (movedA && !movedB) _trySafeUnitShift(unitA, -nx * pushB, -nz * pushB, rA);
      }
    }
  }

  // Resolve hostiles/allies against local player so rushing enemies stop cleanly at player's chest.
  resolvePlayerUnitCollisions(delta, elapsed);

  // Resolve hostiles against remote co-op players (on host) so enemies never walk inside teammates.
  if ((coop?.isHost?.() || window.__qaForceRemoteTarget) && remotePlayers.size > 0) {
    for (const avatar of remotePlayers.values()) {
      if (!avatar?.group) continue;
      const ax = avatar.group.position.x;
      const az = avatar.group.position.z;
      for (let k = 0; k < count; k += 1) {
        const unit = enemies[_activeColliders[k]];
        const rU = _activeRadii[k];
        const minDist = PLAYER.radius + rU;
        let dx = unit.group.position.x - ax;
        let dz = unit.group.position.z - az;
        let dSq = dx * dx + dz * dz;
        if (dSq >= minDist * minDist) continue;
        if (dSq < 1e-6) { dx = .01; dz = 0; dSq = 1e-4; }
        const d = Math.sqrt(dSq);
        const overlap = minDist - d;
        _trySafeUnitShift(unit, (dx / d) * overlap, (dz / d) * overlap, rU);
      }
    }
  }
}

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
  ].filter((part)=>part?.isMesh).slice(0,6);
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

function spawnEnemy(typeId, elite = false, spawnOverride = null) {
  const type = ENEMY_TYPES[typeId];
  const model = buildEnemyModel(typeId, type, elite);
  const { group, bodyMaterial, parts, flying } = model;
  const spawn = spawnOverride ? null : pickSpawnPoint();
  const size = type.scale * (elite ? 1.2 : 1);
  group.scale.setScalar(size);
  if (spawnOverride) {
    group.position.set(spawnOverride.x ?? 0, spawnOverride.y ?? (flying ? 1.15 : 0), spawnOverride.z ?? 0);
    if (typeof spawnOverride.ry === "number") group.rotation.y = spawnOverride.ry;
  } else {
    group.position.set(spawn.x, flying ? 1.15 : 0, spawn.z);
  }
  // Scrap Crawler Burrow pitches around its own local X axis. YXZ keeps that
  // pitch local after gameplay yaw; default XYZ made the side/rear dive first
  // whenever the crawler was facing away from the showroom's zero-yaw angle.
  if(typeId===1)group.rotation.order="YXZ";
  scene.add(group);
  if(spawn && spawnGates[spawn.gateIndex])spawnGates[spawn.gateIndex].flash=1;

  const healthScale = 1 + Math.floor((Math.max(1, currentWave) - 1) / 5) * .1;
  const damageScale = 1 + Math.floor((Math.max(1, currentWave) - 1) / 10) * .08;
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
    deathBaseRotationY: group.rotation.y, deathDuration: (typeId>=1&&typeId<=5)?(getEnemyDefinition(typeId).animations.deathDuration||2.4):1.2,
  };
  applyEnemyGraphicsDetail(enemy);
  const nonRepairSurfaces=new Set([...parts.rings,...parts.glows,...parts.crawlerSmoke,...parts.crawlerSparks]);
  enemy.repairSurfaceMeshes=[];
  group.traverse((child)=>{if(child.isMesh&&!child.userData.crawlerDamageFx&&!child.userData.enemyVisualFx&&!nonRepairSurfaces.has(child))enemy.repairSurfaceMeshes.push(child);});
  if(typeId===1)enemy.skillPoseSnapshots=captureEnemySkillPose(group);
  enemy.hitMeshes = [];
  group.traverse((child) => {
    if (!child.isMesh||child.userData.crawlerDamageFx||child.userData.enemyVisualFx) return;
    child.userData.enemy = enemy;
    enemy.hitMeshes.push(child);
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

function countLivingHostiles() {
  let count = 0;
  for (let i = 0; i < enemies.length; i += 1) {
    const enemy = enemies[i];
    if (enemy.alive && !enemy.tamed) count += 1;
  }
  return count;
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
  if (enemy) enemy.hitMeshesEnabled = false;
  for (let i=enemyHitMeshes.length-1;i>=0;i-=1) {
    if (enemyHitMeshes[i].userData.enemy === enemy) enemyHitMeshes.splice(i,1);
  }
}

function addEnemyToHitMeshes(enemy){
  if(!enemy?.alive||enemy.tamed||enemy.capturable)return;
  enemy.hitMeshesEnabled = true;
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
  const importantParts=new Set([enemy.parts.body,enemy.parts.head,...enemy.parts.legs,...enemy.parts.arms,...enemy.parts.rotors,...enemy.parts.weapons].filter((part)=>part?.isMesh));
  const highlightParts=[...importantParts].slice(0,8);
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
    // Pre-allocate fixed 4-vertex dynamic buffer (ZERO per-frame geometry dispose/new!)
    const positions=new Float32Array(4*3);
    const geometry=new THREE.BufferGeometry();
    const posAttr=new THREE.BufferAttribute(positions,3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position",posAttr);
    const lineDistances=new Float32Array(4);
    const distAttr=new THREE.BufferAttribute(lineDistances,1);
    distAttr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("lineDistance",distAttr);
    geometry.setDrawRange(0,2);
    const material=new THREE.LineDashedMaterial({color,transparent:true,opacity:.84,dashSize:.55,gapSize:.28,depthWrite:false});
    const line=new THREE.Line(geometry,material);line.visible=false;line.renderOrder=18;line.frustumCulled=false;scene.add(line);carryTutorialLines.push(line);
  }
}

function updateCarryTutorialLine(line,target){
  const posAttr=line.geometry.attributes.position;
  const distAttr=line.geometry.attributes.lineDistance;
  let count=0;
  const writePt=(x,y,z)=>{
    posAttr.setXYZ(count,x,y,z);
    if(count===0){distAttr.setX(0,0);}
    else{
      const px=posAttr.getX(count-1),py=posAttr.getY(count-1),pz=posAttr.getZ(count-1);
      distAttr.setX(count,distAttr.getX(count-1)+Math.hypot(x-px,y-py,z-pz));
    }
    count+=1;
  };
  writePt(camera.position.x,.07,camera.position.z);
  if(camera.position.z>-29&&target.z<-29){
    const bridgeX=Math.abs(target.x+8.25)<Math.abs(target.x-8.25)?-8.25:8.25;
    writePt(bridgeX,.07,-21.7);
    writePt(bridgeX,.07,-30.35);
  }
  writePt(target.x,.07,target.z);
  line.geometry.setDrawRange(0,count);
  posAttr.needsUpdate=true;
  distAttr.needsUpdate=true;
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
  let available=null,bestDist=Infinity;
  for(let i=0;i<tamingMachines.length;i+=1){
    const m=tamingMachines[i];
    if(m.broken||m.processingEnemy||m.tamedEnemy)continue;
    const d=playerDistanceTo(m.group.position);
    if(d<bestDist){bestDist=d;available=m;}
  }
  const targets=[available?.group.position,trashStation.demolition?null:trashStation.group.position];
  carryTutorialLines.forEach((line,index)=>{
    const target=targets[index];line.visible=Boolean(target);
    if(!target)return;
    updateCarryTutorialLine(line,target);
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
  let signature = `${rows.length}`;
  for (let i = 0; i < rows.length; i += 1) {
    signature += `|${rows[i].isMe ? 1 : 0}:${rows[i].name}:${rows[i].points}`;
  }
  if (signature === _lastSquadSignature) return;
  _lastSquadSignature = signature;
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
    setStatusTextCached(carriedEnemy?"Carry unit to a highlighted destination":`${isMobileDevice?"Tap USE":"Press E"} to pick up ${nearest.type.name}`);
  } else {
    let brokenNear=null;
    for(let i=0;i<tamingMachines.length;i+=1){
      const m=tamingMachines[i];
      if(m.broken&&playerDistanceTo(m.group.position)<3.3){brokenNear=m;break;}
    }
    if(brokenNear){
      setStatusTextCached(`Taming Machine ${brokenNear.index+1} broken — ${isMobileDevice?"Tap USE":"Press E"} to repair ($${brokenNear.repairCost.toLocaleString()})`);
    } else if(!carriedEnemy && slotMachine && playerDistanceTo(slotMachine.group.position)<4.4){
      setStatusTextCached(slotMachine.rolling
        ? "Slot Machine spinning..."
        : slotMachine.pendingWeapon
          ? `Press F to take ${slotMachine.pendingWeapon.name} (${slotMachine.pendingWeapon.rarityLabel})  ·  Press E to re-roll ($${SLOT_ROLL_COST.toLocaleString()})`
          : `${isMobileDevice?"Tap USE":"Press E"} to roll Weapon Slot Machine ($${SLOT_ROLL_COST.toLocaleString()})`);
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
    machine.repairScanners.forEach((scanner)=>{scanner.visible=false;});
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

let coopHostilesRemaining = null;
function updateEnemyCount() {
  const count = coop?.isClient() && typeof coopHostilesRemaining === "number"
    ? coopHostilesRemaining
    : countLivingHostiles() + spawnQueue.length;
  const nextText = String(Math.max(0, count));
  if (nextText === _lastEnemyCountText) return;
  _lastEnemyCountText = nextText;
  enemyCountEl.textContent = nextText;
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
  if (spawnCooldown <= 0 && countLivingHostiles() < livingLimit) {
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

const projectileMeshPool = [];
function acquireProjectileMesh(color) {
  const mat = projectileMaterial(color);
  if (projectileMeshPool.length > 0) {
    const mesh = projectileMeshPool.pop();
    mesh.material = mat;
    mesh.visible = true;
    return mesh;
  }
  const mesh = new THREE.Mesh(projectileGeometry, mat);
  scene.add(mesh);
  return mesh;
}

function fireEnemyProjectile(enemy, homing = false, targetAvatar = null) {
  const color = enemy.type.style === "toxic" ? 0x76ff52 :
    enemy.type.style === "sniper" ? 0xff334f :
    enemy.type.style === "rocket" ? 0xff8b3d : enemy.type.color;
  const mesh = acquireProjectileMesh(color);
  const startY = enemy.flying ? enemy.group.position.y + .5 : Math.max(1, enemy.type.scale);
  mesh.position.set(enemy.group.position.x, startY, enemy.group.position.z);
  const tgtPos = targetAvatar ? targetAvatar.group.position : camera.position;
  const tgtY = targetAvatar ? tgtPos.y + PLAYER.eyeHeight * .72 : PLAYER.eyeHeight * .75;
  const direction = new THREE.Vector3(
    tgtPos.x - enemy.group.position.x,
    tgtY - startY,
    tgtPos.z - enemy.group.position.z
  ).normalize();
  const speed = enemy.type.style === "sniper" ? 17 : enemy.type.style === "rocket" ? 5 : 8;
  enemyProjectiles.push({ mesh, direction, speed, damage: enemy.damage, homing, life: 5, targetAvatar });
  if (coop?.isHost()) {
    coop.broadcast({
      type: "enemy-projectile",
      x: +mesh.position.x.toFixed(2),
      y: +mesh.position.y.toFixed(2),
      z: +mesh.position.z.toFixed(2),
      dx: +direction.x.toFixed(3),
      dy: +direction.y.toFixed(3),
      dz: +direction.z.toFixed(3),
      speed,
      color,
      homing: Boolean(homing),
      targetId: targetAvatar ? targetAvatar.id : coop.state.localId,
    });
  }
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

let _lastGodModeStatusAt = 0;
let coopRespawnAt = 0;
function anyCoopTeammateAlive() {
  if (!coop?.isActive()) return false;
  for (const avatar of remotePlayers.values()) {
    if (avatar && avatar.alive !== false) return true;
  }
  return false;
}
function damagePlayer(amount, source = "enemy") {
  if (gameOver || missionComplete || coopRespawnAt > performance.now()) return;
  if (godMode) {
    const now = performance.now();
    if (now - _lastGodModeStatusAt >= 250) {
      _lastGodModeStatusAt = now;
      setStatusTextCached(`God Mode blocked ${amount} damage`);
    }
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
    if (coop?.isActive() && anyCoopTeammateAlive()) {
      coopRespawnAt = performance.now() + 6000;
      firingHeld = false;
      aimingHeld = false;
      playPlayerDeathSound();
      damageFlashEl.classList.remove("hit", "shield-hit");
      damageFlashEl.classList.add("fatal-hit");
      setStatusTextCached("SUIT DOWN // REBOOTING IN 6S");
      return;
    }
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
  setStatusTextCached(healthDamage>0
    ? `${source} -${Math.ceil(shieldDamage)} shield / -${Math.ceil(healthDamage)} integrity`
    : `${source} hit Nano Shield -${Math.ceil(shieldDamage)}`);
}

function setRegenHudCached(text, active){
  if(text!==_lastRegenText){_lastRegenText=text;regenStatusEl.textContent=text;}
  if(active!==_lastRegenActive){_lastRegenActive=active;regenStatusEl.classList.toggle("active",active);}
}

function updatePlayerRegeneration(delta,elapsed){
  if(godMode||playerHealth>=PLAYER.maxHealth){
    setRegenHudCached("AUTO-REPAIR STANDBY",false);return;
  }
  const safeTime=elapsed-lastPlayerDamageAt;
  if(safeTime<2){
    setRegenHudCached(`REGEN IN ${Math.max(1,Math.ceil(2-safeTime))}S`,false);return;
  }
  const repair=Math.min(delta*2,PLAYER.maxHealth-playerHealth);
  if(repair<=0)return;
  playerHealth+=repair;updateHealthHud();
  setRegenHudCached(`REPAIRING ${Math.ceil(playerHealth)}/${PLAYER.maxHealth}`,true);
}

function updateHealthHud() {
  const hpCeil = Math.ceil(playerHealth);
  const shCeil = Math.ceil(nanoShield);
  const nextWarningState=nanoShield<=100?"critical":nanoShield<=250?"warning":"stable";
  const key = `${hpCeil}|${shCeil}|${nextWarningState}`;
  if (key === _lastHealthHudKey) return;
  _lastHealthHudKey = key;
  healthValueEl.textContent = String(hpCeil);
  const percent = Math.max(0, playerHealth / PLAYER.maxHealth * 100);
  healthFillEl.style.width = `${percent}%`;
  healthFillEl.classList.toggle("danger", percent <= 30);
  const shieldPercent=Math.max(0,nanoShield/NANO_SHIELD_MAX*100);
  nanoShieldValueEl.textContent=String(shCeil);
  nanoShieldFillEl.style.width=`${shieldPercent}%`;
  nanoShieldEl.classList.toggle("depleted",nanoShield<=0);
  nanoShieldEl.classList.toggle("warning",nextWarningState==="warning");
  nanoShieldEl.classList.toggle("critical",nextWarningState==="critical");
  syncNanoShieldImpactColor();
  nanoShieldAlertEl.textContent=nextWarningState==="critical"?"!!":nextWarningState==="warning"?"!":"";
  nanoShieldEl.setAttribute("aria-label",`Nano Shield ${shCeil} of ${NANO_SHIELD_MAX}${nextWarningState==="stable"?"":` - ${nextWarningState}`}`);
  if(nextWarningState!==nanoWarningState&&nextWarningState!=="stable")playNanoShieldWarningSound(nextWarningState);
  nanoWarningState=nextWarningState;
}

function enemyHasLineOfSight(enemy, distance, elapsed, targetPosition = camera.position, forceRefresh = false, targetIsPlayerBody = false) {
  if (!forceRefresh && elapsed < (enemy.sightRefreshAt || 0)) return enemy.lineOfSight;
  const oy = enemy.group.position.y + (enemy.flying ? .55 : Math.max(.8, enemy.type.scale));
  const ty = targetPosition === camera.position
    ? camera.position.y - .2
    : targetIsPlayerBody
      ? targetPosition.y + PLAYER.eyeHeight - .25
      : Math.max(.65, targetPosition.y + .65);
  enemy.lineOfSight = !segmentBlockedByObstacles(
    enemy.group.position.x, oy, enemy.group.position.z,
    targetPosition.x, ty, targetPosition.z
  );
  enemy.sightRefreshAt = elapsed + GRAPHICS_PRESETS[activeGraphicsPreset].sightInterval + Math.random() * .08;
  return enemy.lineOfSight;
}

function updateEnemyAnimation(enemy, delta, elapsed, movementSpeed) {
  enemy.attackAnimation = THREE.MathUtils.damp(enemy.attackAnimation, 0, 4.5, delta);
  const movementAmount = THREE.MathUtils.clamp(movementSpeed / Math.max(.1, enemy.speed), 0, 1);
  enemy._lastMoveAmt = movementAmount;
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
  if (coop?.isHost() && !options.fromNetwork && position) {
    coop.broadcast({
      type: "ability-fx",
      kind,
      x: +position.x.toFixed(2),
      y: +(position.y || 0).toFixed(2),
      z: +position.z.toFixed(2),
      color: options.color ?? null,
      radius: options.radius ?? 2.2,
      life: options.life ?? 0.65,
    });
  }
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
  if(target.isRemotePlayer){
    if(coop?.isHost?.()){
      coop.broadcast({ type: "player-damage", targetId: target.id, amount: Math.max(1, Math.round(amount)), source: String(source || "Hostile") });
    }
    return;
  }
  if(target.tamed)damageTamedEnemy(target,amount,source);
  else if(target.alive){
    if(attacker?.tamed){target.aggroTarget=attacker;target.aggroUntil=clock.elapsedTime+6;}
    damageEnemy(target,amount,"body");
  }
}

function pushCombatTargetFrom(target, position, strength) {
  if(!target){pushPlayerFrom(position,strength);return;}
  if(target.isRemotePlayer)return;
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
  const targetCellX=worldToNavX(targetPosition.x),targetCellZ=worldToNavZ(targetPosition.z);
  for(let cellRadius=0;cellRadius<16;cellRadius+=1){
    for(let cellZ=targetCellZ-cellRadius;cellZ<=targetCellZ+cellRadius;cellZ+=1){
      for(let cellX=targetCellX-cellRadius;cellX<=targetCellX+cellRadius;cellX+=1){
        if(cellX<0||cellZ<0||cellX>=NAV_COLS||cellZ>=NAV_ROWS||Math.max(Math.abs(cellX-targetCellX),Math.abs(cellZ-targetCellZ))!==cellRadius)continue;
        const x=navToWorldX(cellX),z=navToWorldZ(cellZ),yaw=Math.atan2(targetPosition.x-x,targetPosition.z-z);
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
  _tamedProjectedPoint.copy(tamedVisibilityPoint).project(camera);
  const onScreen=_tamedProjectedPoint.z>-1&&_tamedProjectedPoint.z<1&&Math.abs(_tamedProjectedPoint.x)<.98&&Math.abs(_tamedProjectedPoint.y)<.98;
  enemy.tamedOnScreen=onScreen;
  const unobstructed=onScreen&&!segmentBlockedByObstacles(
    camera.position.x,camera.position.y,camera.position.z,
    tamedVisibilityPoint.x,tamedVisibilityPoint.y,tamedVisibilityPoint.z
  );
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
    const unobstructed=onScreen&&!segmentBlockedByObstacles(
      camera.position.x,camera.position.y,camera.position.z,
      hostileVisibilityPoint.x,hostileVisibilityPoint.y,hostileVisibilityPoint.z
    );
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
  const dxRaw = target.x - enemy.group.position.x;
  const dzRaw = target.z - enemy.group.position.z;
  const directDist = Math.max(.01, Math.hypot(dxRaw, dzRaw));
  const elapsed = clock.elapsedTime;
  const movementLocked = elapsed < (enemy.stunnedUntil || 0) || elapsed < (enemy.rootedUntil || 0);
  const abilitySpeed = movementLocked ? 0 : elapsed < (enemy.chargeUntil || 0) ? 2.5 : elapsed < (enemy.speedBoostUntil || 0) ? 1.45 : 1;
  const radius = getUnitBodyRadius(enemy);
  const isLocal = target === camera.position;
  const desiredSpeed = directDist > stopDistance ? enemy.speed * 1.12 * abilitySpeed : 0;
  const hasSep = !movementLocked && computeUnitSeparation(enemy, radius, true, elapsed, _unitSepVec);
  let steerX = 0;
  let steerZ = 0;
  if (desiredSpeed > 0) {
    getEnemyNavDirection(enemy, target, isLocal, radius, elapsed, navDirection);
    if (hasSep) {
      navDirection.x += _unitSepVec.x;
      navDirection.z += _unitSepVec.z;
      const nLen = Math.hypot(navDirection.x, navDirection.z);
      if (nLen > 1e-4) { navDirection.x /= nLen; navDirection.z /= nLen; }
    }
    steerX = navDirection.x * desiredSpeed;
    steerZ = navDirection.z * desiredSpeed;
  } else if (hasSep) {
    // Even when standing guard, actively yield and step aside for player / squadmates.
    const yieldSpeed = enemy.speed * .85 * abilitySpeed;
    steerX = _unitSepVec.x * yieldSpeed;
    steerZ = _unitSepVec.z * yieldSpeed;
  }
  enemy.steering.x = THREE.MathUtils.damp(enemy.steering.x, steerX, 7.5, delta);
  enemy.steering.z = THREE.MathUtils.damp(enemy.steering.z, steerZ, 7.5, delta);
  const prevX = enemy.group.position.x;
  const prevZ = enemy.group.position.z;
  moveEnemyWithSlide(enemy.group.position, enemy.steering.x, enemy.steering.z, radius, delta);
  const movedX = enemy.group.position.x - prevX;
  const movedZ = enemy.group.position.z - prevZ;
  const movedSpeed = Math.hypot(movedX, movedZ) / Math.max(delta, .001);
  if (desiredSpeed > 0 && movedSpeed < enemy.speed * .15) {
    enemy.stuckTimer = (enemy.stuckTimer || 0) + delta;
    if (enemy.stuckTimer > .35) {
      enemy.stuckTimer = 0;
      enemy.pathVersion = -1;
      enemy.pathRebuildAt = 0;
    }
  } else {
    enemy.stuckTimer = Math.max(0, (enemy.stuckTimer || 0) - delta * 2);
  }
  const faceX = movedSpeed > .35 ? movedX : dxRaw;
  const faceZ = movedSpeed > .35 ? movedZ : dzRaw;
  const yaw = Math.atan2(faceX, faceZ);
  const difference = Math.atan2(Math.sin(yaw - enemy.group.rotation.y), Math.cos(yaw - enemy.group.rotation.y));
  enemy.group.rotation.y += difference * Math.min(1, delta * 10);
  return movedSpeed;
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
        _enemyShotStart.copy(enemy.group.position); _enemyShotStart.y+=Math.max(.6,enemy.type.scale);
        _enemyShotEnd.copy(target.group.position); _enemyShotEnd.y+=Math.max(.6,target.type.scale);
        createTracer(_enemyShotStart,_enemyShotEnd,TAMED_ABILITY_COLOR);
      }
      target.aggroTarget=enemy;target.aggroUntil=elapsed+6;damageEnemy(target,allyDamage,"body");
      enemy.tamedNextAttack=elapsed+Math.max(.55,enemy.type.cooldown);
    }
  }else{
    const slot=enemy.followSlot||0;
    const angle=camera.rotation.y+Math.PI+(slot-2)*.38;
    const followDistance=2.2+Math.floor(slot/2)*.7;
    _followTarget.set(camera.position.x+Math.sin(angle)*followDistance,0,camera.position.z+Math.cos(angle)*followDistance);
    movementSpeed=moveCompanionToward(enemy,_followTarget,delta,1);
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
    const playerCellIndex = navIndex(worldToNavX(camera.position.x), worldToNavZ(camera.position.z));
    if (playerCellIndex !== navTargetIndex) rebuildFlowField();
    navRefresh = Math.min(0.22, GRAPHICS_PRESETS[activeGraphicsPreset].navInterval);
  }
  const deadToRemove = [];
  const canTargetRemotes = Boolean((coop?.isHost?.() || window.__qaForceRemoteTarget) && remotePlayers.size > 0);
  for (let ei = 0; ei < enemies.length; ei += 1) {
    const enemy = enemies[ei];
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
    // Omniscient pursuit: always lock onto the physically closest valid target among
    // local player, tamed companions ("timid"), and remote co-op players.
    let activeTarget = null;
    let bestDistance = playerDistance;
    for(const ally of tamedEnemies){
      if(!ally.alive||elapsed<(ally.tamedStunnedUntil||0)||isScrapCrawlerUnderground(ally))continue;
      const candidateDistance=combatTargetDistance(ally,enemy.group.position);
      if(candidateDistance<bestDistance){activeTarget=ally;bestDistance=candidateDistance;}
    }
    if (canTargetRemotes) {
      for (const avatar of remotePlayers.values()) {
        if (!avatar?.group || avatar.alive === false) continue;
        const candidateDistance = Math.hypot(
          avatar.group.position.x - enemy.group.position.x,
          avatar.group.position.z - enemy.group.position.z
        );
        if (candidateDistance < bestDistance) { activeTarget = avatar; bestDistance = candidateDistance; }
      }
    }
    const isCompanionTarget = Boolean(activeTarget?.tamed);
    const isRemoteTarget = Boolean(activeTarget?.isRemotePlayer);
    const isLocalPlayerTarget = !activeTarget;
    const targetPosition = activeTarget ? activeTarget.group.position : camera.position;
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
        _enemyShotStart.copy(enemy.group.position);_enemyShotStart.y+=Math.max(.6,enemy.type.scale);
        _enemyShotEnd.copy(enemy.abilityTarget.group.position);_enemyShotEnd.y+=Math.max(.6,enemy.abilityTarget.type.scale);
        createTracer(_enemyShotStart,_enemyShotEnd);damageTamedEnemy(enemy.abilityTarget,enemy.damage,enemy.type.name);
      }else fireEnemyProjectile(enemy,false,enemy.abilityTarget?.isRemotePlayer ? enemy.abilityTarget : null);
      enemy.attackAnimation = 1;
      enemy.burstShots -= 1;
      enemy.burstAt = elapsed + (enemy.typeId === 15 ? .14 : .25);
      if (enemy.burstShots === 0 && enemy.crashAfterBurst) {
        // Do not invoke the shared stunned/knockdown pose after E02's Barrage.
        enemy.rootedUntil = Math.max(enemy.rootedUntil || 0, elapsed + .35);
        enemy.crashAfterBurst = false;
      }
    }
    if (elapsed >= enemy.abilityAt) activateSignatureAbility(enemy,elapsed,distance,activeTarget);
    if (enemy.typeId === 1 && enemy.burrowState) {
      updateScrapCrawlerBurrow(enemy, delta, elapsed);
      continue;
    }

    const ranged = enemy.type.range > 5;
    const hasSight = enemyHasLineOfSight(enemy, distance, elapsed, targetPosition, false, isRemoteTarget);
    let moveSign = distance > enemy.type.range * (ranged ? .76 : .92) ? 1 : 0;
    if (ranged && !hasSight) moveSign = 1;

    const radius = getUnitBodyRadius(enemy);
    const movementLocked = elapsed < (enemy.stunnedUntil || 0) || elapsed < (enemy.rootedUntil || 0);
    const abilitySpeed = movementLocked ? 0 : elapsed < (enemy.chargeUntil || 0) ? 2.5 : elapsed < (enemy.speedBoostUntil || 0) ? 1.45 : 1;
    let stepX = 0;
    let stepZ = 0;
    if (moveSign > 0) {
      // Always use true 2D ground-clearance + string-pulled Dijkstra/A* navigation so
      // waist-high cover, Beach rocks/huts, bridges, companions & co-op players never trap AI.
      getEnemyNavDirection(enemy, targetPosition, isLocalPlayerTarget, radius, elapsed, navDirection);

      // Layer 1: Unified unit separation steering so squads fan out into a surround arc.
      if (!movementLocked && computeUnitSeparation(enemy, radius, false, elapsed, _unitSepVec)) {
        navDirection.x += _unitSepVec.x;
        navDirection.z += _unitSepVec.z;
        const nLen = Math.hypot(navDirection.x, navDirection.z);
        if (nLen > 1e-4) { navDirection.x /= nLen; navDirection.z /= nLen; }
      }
      stepX = navDirection.x * enemy.speed * abilitySpeed;
      stepZ = navDirection.z * enemy.speed * abilitySpeed;
    } else {
      navDirection.set(0, 0, 0);
      // Even when holding firing range, gently separate from stacked squadmates.
      if (!movementLocked && computeUnitSeparation(enemy, radius, false, elapsed, _unitSepVec)) {
        const sepSpeed = enemy.speed * .55 * abilitySpeed;
        stepX = _unitSepVec.x * sepSpeed;
        stepZ = _unitSepVec.z * sepSpeed;
      }
    }

    enemy.steering.x = THREE.MathUtils.damp(enemy.steering.x, stepX, 7.5, delta);
    enemy.steering.z = THREE.MathUtils.damp(enemy.steering.z, stepZ, 7.5, delta);

    const previousX = enemy.group.position.x;
    const previousZ = enemy.group.position.z;
    const hitObstacle = moveEnemyWithSlide(enemy.group.position, enemy.steering.x, enemy.steering.z, radius, delta);

    const movedX = enemy.group.position.x - previousX;
    const movedZ = enemy.group.position.z - previousZ;
    const movedDist = Math.hypot(movedX, movedZ);
    const movementSpeed = movedDist / Math.max(delta, .001);

    // Anti-stuck recovery: if obstructed while attempting to move, immediately rebuild path
    // and slide cleanly perpendicular off the blocking surface.
    if (moveSign > 0 && !movementLocked && abilitySpeed > 0 && movedDist < enemy.speed * .14 * delta) {
      enemy.stuckTimer = (enemy.stuckTimer || 0) + delta;
      if (enemy.stuckTimer > .32) {
        enemy.stuckTimer = 0;
        enemy.pathVersion = -1;
        enemy.pathRebuildAt = 0;
        if (hitObstacle && (_slideTmp.nx !== 0 || _slideTmp.nz !== 0)) {
          const sign = enemy.seed > .5 ? 1 : -1;
          const tanX = -_slideTmp.nz * sign;
          const tanZ = _slideTmp.nx * sign;
          enemy.steering.x = (tanX * .8 + _slideTmp.nx * .25) * enemy.speed;
          enemy.steering.z = (tanZ * .8 + _slideTmp.nz * .25) * enemy.speed;
          moveEnemyWithSlide(enemy.group.position, enemy.steering.x, enemy.steering.z, radius, Math.min(delta, .05));
        }
      }
    } else {
      enemy.stuckTimer = Math.max(0, (enemy.stuckTimer || 0) - delta * 2.5);
    }

    // Natural facing: face travel velocity while flanking around cover (no moonwalking through
    // walls!), then smoothly snap aim onto the target as soon as line-of-sight opens or close up.
    const aimAtTarget = (hasSight && (distance <= enemy.type.range * 1.15 || moveSign === 0)) || distance < 3.0;
    const targetYaw = aimAtTarget
      ? Math.atan2(dirX, dirZ)
      : movementSpeed > .35
        ? Math.atan2(movedX, movedZ)
        : (navDirection.x !== 0 || navDirection.z !== 0)
          ? Math.atan2(navDirection.x, navDirection.z)
          : Math.atan2(dirX, dirZ);
    const yawDifference = Math.atan2(Math.sin(targetYaw - enemy.group.rotation.y), Math.cos(targetYaw - enemy.group.rotation.y));
    enemy.group.rotation.y += yawDifference * Math.min(1, delta * (style === "assassin" ? 14 : 10));

    if (distance <= enemy.type.range && hasSight && elapsed >= enemy.nextAttack && !(enemy.burstShots > 0)) {
      enemy.attackAnimation = 1;
      playEnemySound(enemy, "attack");
      if (ranged) {
        if(isCompanionTarget){
          _enemyShotStart.copy(enemy.group.position);_enemyShotStart.y+=Math.max(.6,enemy.type.scale);
          _enemyShotEnd.copy(activeTarget.group.position);_enemyShotEnd.y+=Math.max(.6,activeTarget.type.scale);
          createTracer(_enemyShotStart,_enemyShotEnd); damageTamedEnemy(activeTarget,enemy.damage,enemy.type.name);
        }else fireEnemyProjectile(enemy, style === "homing" || style === "boss", isRemoteTarget ? activeTarget : null);
        if (style === "burst" || style === "heavy") enemy.nextAttack = elapsed + enemy.type.cooldown * .62;
        else enemy.nextAttack = elapsed + enemy.type.cooldown;
      } else {
        if(isCompanionTarget)damageTamedEnemy(activeTarget,enemy.damage,enemy.type.name);
        else if(isRemoteTarget)damageCombatTarget(activeTarget,enemy.damage,enemy.type.name,enemy);
        else damagePlayer(enemy.damage, enemy.type.name);
        if (isLocalPlayerTarget && style === "leaper") {
          slowedUntil = performance.now() + 1600;
          setStatusTextCached("Shock field - movement slowed");
        }
        if (isLocalPlayerTarget && style === "flame") {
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
  // Layer 2: Physical pairwise unit-to-unit & unit-to-player collision solver.
  resolveAllUnitCollisions(delta, elapsed);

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
  const mesh = enemyProjectiles[index].mesh;
  mesh.visible = false;
  if (projectileMeshPool.length < 48) projectileMeshPool.push(mesh);
  else scene.remove(mesh);
  enemyProjectiles.splice(index, 1);
}

const _projDesired = new THREE.Vector3();
const _enemyShotStart = new THREE.Vector3();
const _enemyShotEnd = new THREE.Vector3();
const _followTarget = new THREE.Vector3();
const _eiLookQuat = new THREE.Quaternion();

function updateProjectiles(delta) {
  for (let i = enemyProjectiles.length - 1; i >= 0; i -= 1) {
    const projectile = enemyProjectiles[i];
    projectile.life -= delta;
    const tgtAvatar = projectile.targetAvatar && remotePlayers.has(projectile.targetAvatar.id)
      ? projectile.targetAvatar
      : (projectile.targetId && remotePlayers.has(projectile.targetId) ? remotePlayers.get(projectile.targetId) : null);
    const homeLocal = projectile.homing && (!projectile.targetId || projectile.targetId === coop?.state?.localId);
    if (projectile.homing && (tgtAvatar || homeLocal)) {
      const tx = tgtAvatar ? tgtAvatar.group.position.x : camera.position.x;
      const ty = tgtAvatar ? tgtAvatar.group.position.y + PLAYER.eyeHeight * .72 : PLAYER.eyeHeight * .75;
      const tz = tgtAvatar ? tgtAvatar.group.position.z : camera.position.z;
      _projDesired.set(tx, ty, tz)
        .sub(projectile.mesh.position).normalize();
      projectile.direction.lerp(_projDesired, Math.min(1, delta * 1.2)).normalize();
    }
    projectile.mesh.position.addScaledVector(projectile.direction, projectile.speed * delta);
    const dx = projectile.mesh.position.x - camera.position.x;
    const dy = projectile.mesh.position.y - camera.position.y;
    const dz = projectile.mesh.position.z - camera.position.z;
    let hitRemote = false;
    if (tgtAvatar) {
      const rdx = projectile.mesh.position.x - tgtAvatar.group.position.x;
      const rdy = projectile.mesh.position.y - (tgtAvatar.group.position.y + 1.1);
      const rdz = projectile.mesh.position.z - tgtAvatar.group.position.z;
      if (rdx * rdx + rdy * rdy + rdz * rdz < .65) {
        if (!projectile.isVisualOnly) damageCombatTarget(tgtAvatar, projectile.damage, "Projectile");
        hitRemote = true;
      }
    }
    if (hitRemote) {
      removeProjectile(i);
    } else if (dx * dx + dy * dy + dz * dz < .5) {
      if (!projectile.isVisualOnly) damagePlayer(projectile.damage, "Projectile");
      removeProjectile(i);
    } else if (projectile.life <= 0 || enemyCollides(projectile.mesh.position.x, projectile.mesh.position.z, .08)) {
      removeProjectile(i);
    }
  }
}

function damageEnemy(enemy, amount, hitPart,playerShot=false) {
  if (!enemy?.alive||isScrapCrawlerUnderground(enemy)) return;
  if (coop?.isClient() && playerShot && enemy.netId) {
    // Forward hit reliably to the Host and show responsive local hit feedback.
    const estDmg = hitPart === "head" ? amount * 2 : (enemy.type.style === "shield" ? amount * .35 : amount);
    enemy.health = Math.max(0, enemy.health - estDmg);
    enemy.bodyMaterial.emissiveIntensity = 1.4;
    window.setTimeout(() => { if (enemy.alive) enemy.bodyMaterial.emissiveIntensity = .12; }, 70);
    if (!enemy.hurtSoundAt || performance.now() > enemy.hurtSoundAt) {
      playEnemySound(enemy, "hurt");
      enemy.hurtSoundAt = performance.now() + 120;
    }
    setStatusTextCached(`${enemy.type.name} ${Math.max(0, Math.ceil(enemy.health))}/${enemy.maxHealth}`);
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
  setStatusTextCached(`${enemy.type.name} ${Math.max(0, Math.ceil(enemy.health))}/${enemy.maxHealth}`);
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
    if (child.geometry && !child.userData.hostileTrackingShell && !child.geometry.userData?.sharedEnemyGeo && !sharedGeometries.has(child.geometry)) child.geometry.dispose();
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
      explosive: Boolean(enemy.typeId === 3 || enemy.explodesOnDeath),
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
    if (coop?.isHost()) {
      _coopLastEnemySend = 0;
      coop.broadcast({ type: "wave-clear", wave: currentWave, bonus: waveBonus, restore: true, nextDelayMs: 30000, finalWave: true });
      publishHostRoom();
    }
    clearTimeout(nextWaveTimer);
    nextWaveTimer=window.setTimeout(()=>finishGame(true),30000);
    return;
  }
  const restoreVitals = currentWave % 5 === 0;
  let reward = `Wave cleared (+$${waveBonus.toLocaleString()})`;
  if (restoreVitals) {
    playerHealth = Math.min(PLAYER.maxHealth, playerHealth + 30);
    ammo = MAGAZINE_CAPACITY;
    ammoEl.textContent = String(MAGAZINE_CAPACITY);
    updateHealthHud();
    reward = `Wave cleared (+$${waveBonus.toLocaleString()}) - health and ammo restored`;
  }
  statusEl.textContent = `${reward}. Next wave in 10 seconds`;
  tone(440, .15, .08, "sine");
  tone(660, .22, .06, "sine", sfxBus, .12);
  clearTimeout(nextWaveTimer);
  nextWaveAt=performance.now()+10000;
  if (coop?.isHost()) {
    _coopLastEnemySend = 0;
    coop.broadcast({ type: "wave-clear", wave: currentWave, bonus: waveBonus, restore: restoreVitals, nextDelayMs: 10000, finalWave: false });
    publishHostRoom();
  }
  nextWaveTimer = window.setTimeout(() => beginWave(currentWave + 1), 10000);
}

function finishGame(won) {
  coopRespawnAt = 0;
  if (coop?.isHost()) {
    coop.broadcast({ type: "match-end", won: Boolean(won) });
  }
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
    firingHeld=false;aimingHeld=false;keys.clear();reloading=false;weaponAudio.stopReload();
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
  gun.position.x=THREE.MathUtils.lerp(.26,.64,fall);
  gun.position.y=THREE.MathUtils.lerp(-.24,-1.08,fall);
  gun.position.z=THREE.MathUtils.lerp(-.50,-.38,fall);
  gun.rotation.x=THREE.MathUtils.lerp(0,.55,fall);
  gun.rotation.z=THREE.MathUtils.lerp(0,.72,fall);
  secondaryGunPivot.position.copy(gun.position);
  secondaryGunPivot.rotation.copy(gun.rotation);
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
  const speedActive = (sprinting||godSpeedMode||radiationRushMultiplier>1) && gameplayActive()&&(Math.abs(inputX)+Math.abs(inputZ)>.05);
  if (speedActive !== _lastSpeedLinesActive) {
    _lastSpeedLinesActive = speedActive;
    speedLines.classList.toggle("active", speedActive);
  }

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
  if (moveDirection.lengthSq() > 0) {
    moveDirection.normalize();
    _playerMoveDirX = moveDirection.x;
    _playerMoveDirZ = moveDirection.z;
    moveDirection.multiplyScalar(speed * delta);
  } else {
    _playerMoveDirX = 0;
    _playerMoveDirZ = 0;
  }

  const nextX = camera.position.x + moveDirection.x;
  if (!collides(nextX, camera.position.z)) camera.position.x = nextX;
  const nextZ = camera.position.z + moveDirection.z;
  if (!collides(camera.position.x, nextZ)) camera.position.z = nextZ;

  // Solid collision against hostile enemies, active yielding for tamed allies,
  // and gentle soft slide against co-op teammates.
  resolvePlayerUnitCollisions(delta, clock.elapsedTime);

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
  coopRespawnAt = 0;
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
  weaponAudio.stopReload();
  weaponAnimator?.clear();
  weaponVfx?.clear();
  weaponAnimator?.triggerEquip();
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
    ammo=activeMagCapacity();ammoEl.textContent=String(ammo);reloading=false;weaponAudio.stopReload();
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
  coopRespawnAt = 0;
  deathAnimationActive=false;damageFlashEl.classList.remove("fatal-hit");
  playerHealth = PLAYER.maxHealth;
  nanoShield=NANO_SHIELD_MAX;
  resetPlayerDamageFeedback();
  lastPlayerDamageAt=Number.NEGATIVE_INFINITY;
  ammo = MAGAZINE_CAPACITY;
  ammoEl.textContent = String(MAGAZINE_CAPACITY);
  reloading = false;
  weaponAudio.stopReload();
  weaponAnimator?.clear();
  weaponVfx?.clear();
  weaponAnimator?.triggerEquip();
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

function getCoopSpawnPosition(slot = 0) {
  const offsets = [
    [0, 18],
    [2.6, 18],
    [-2.6, 18],
    [0, 20.4],
  ];
  const [sx, sz] = offsets[Math.abs(Number(slot) || 0) % offsets.length];
  return { x: sx, y: PLAYER.eyeHeight, z: sz };
}

function showGameplayUI() {
  matchStarted = true;
  document.body.classList.add("play-mode");
  menu.classList.add("hidden");
  multiplayerLobbyEl?.classList.add("hidden");
  coopDeployPromptEl?.classList.add("hidden");
  completeScreen.classList.add("hidden");
  hud.classList.remove("hidden");
  squadPanelEl.classList.remove("hidden");
  updateMenuState();
  clock.getDelta();
  if (currentWave === 0 && !waveActive && !introActive && !introCompletedThisRun) {
    clearTimeout(nextWaveTimer);
    if (coop?.isClient()) {
      introCompletedThisRun = true;
      const pos = getCoopSpawnPosition(coop.state.localSlot || 1);
      camera.position.set(pos.x, pos.y, pos.z);
      camera.rotation.set(0, 0, 0);
      statusEl.textContent = "CO-OP CONNECTED — SYNCING WITH HOST";
    } else {
      startIntroCinematic();
    }
  }
}

function updateMenuState(){
  const resumable = isMatchInProgress();
  const inCoop = Boolean(coop?.isActive?.());
  const coopLive = inCoop && Boolean(coop?.state?.started);
  const mapLocked = resumable || inCoop;
  const canReset = resumable && !coop?.isClient?.();
  restartButtonEl.classList.toggle("hidden", !canReset);
  playButtonLabelEl.textContent = coopLive ? "RESUME CO-OP" : resumable ? "RESUME GAME" : "PLAY SOLO";
  const canPlay = resumable || soloMapSelected || coopLive;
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
  if (!isMatchInProgress() && !soloMapSelected && !(coop?.isActive() && coop.state.started)) return;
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
  coopDeployPromptEl?.classList.add("hidden");
  showGameplayUI();
});

controls.addEventListener("unlock", () => {
  coopDeployPromptEl?.classList.add("hidden");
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
    weaponAnimator?.triggerJumpImpulse();
  }
  if (event.code === "KeyR") reload();
  if (event.code === "KeyT" && !event.repeat && gameplayActive() && !reloading && !aimingHeld && !thirdPersonMode) {
    weaponAnimator?.triggerInspect();
  }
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
window.addEventListener("mousemove", (event) => {
  if (controls.isLocked && !thirdPersonMode) {
    weaponAnimator?.addLookDelta(event.movementX || 0, event.movementY || 0);
  }
});
window.addEventListener("mousedown", (event) => {
  if (event.target.closest?.("#squad-panel") || !controls.isLocked) return;
  if (event.button === 0) { weaponAnimator?.cancelInspect(); firingHeld = true; shoot(); }
  else if (event.button === 2) {
    if (!aimingHeld && gameplayActive() && !reloading && !thirdPersonMode) {
      weaponAnimator?.cancelInspect();
      initAudio();
      weaponAudio.playAds(true, activeWeapon());
    }
    aimingHeld = true;
  }
});
window.addEventListener("mouseup", (event) => {
  if (event.button === 0) firingHeld = false;
  else if (event.button === 2) {
    if (aimingHeld && gameplayActive() && !reloading && !thirdPersonMode) {
      weaponAudio.playAds(false, activeWeapon());
    }
    aimingHeld = false;
  }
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

function advanceReloadState() {
  if (!reloading) return 0;
  const weapon = activeWeapon();
  const duration = reloadDurationForWeapon(weapon);
  const progress = THREE.MathUtils.clamp((performance.now() - reloadStartedAt) / (duration * 1000), 0, 1);

  if (weapon.id === "scrap-shotgun") {
    // Authentic shell-by-shell loading port clicks + final pump rack!
    if (reloadSoundStage < 2 && progress >= .24) {
      reloadSoundStage = 2;
      playReloadSound(2, weapon);
      statusEl.textContent = `Reloading ${weapon.name} - feeding shells`;
    }
    if (reloadSoundStage < 2.5 && progress >= .43) {
      reloadSoundStage = 2.5;
      playReloadSound(2, weapon);
    }
    if (reloadSoundStage < 3 && progress >= .62) {
      reloadSoundStage = 3;
      playReloadSound(2, weapon);
      statusEl.textContent = `Reloading ${weapon.name} - tube loaded`;
    }
    if (reloadSoundStage < 4 && progress >= .78) {
      reloadSoundStage = 4;
      playReloadSound(3, weapon);
      statusEl.textContent = `Reloading ${weapon.name} - racking pump`;
    }
  } else {
    if (reloadSoundStage < 2 && progress >= .18) {
      reloadSoundStage = 2;
      playReloadSound(1, weapon);
      statusEl.textContent = `Reloading ${weapon.name}`;
    }
    if (reloadSoundStage < 3 && progress >= .58) {
      reloadSoundStage = 3;
      playReloadSound(2, weapon);
      statusEl.textContent = `Reloading ${weapon.name} - magazine seated`;
    }
    if (reloadSoundStage < 4 && progress >= .76) {
      reloadSoundStage = 4;
      playReloadSound(3, weapon);
      statusEl.textContent = `Reloading ${weapon.name} - cycling action`;
    }
  }
  if (progress >= 1) {
    const maxMag = activeMagCapacity();
    ammo = maxMag;
    if (activeWeaponSlot === 0) primaryAmmo = ammo;
    else secondaryAmmo = ammo;
    ammoEl.textContent = String(ammo);
    reloading = false;
    playReloadSound(4, weapon);
    statusEl.textContent = `${weapon.name} ready`;
    syncWeaponHud();
    return 0;
  }
  return progress;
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
  context.fillStyle="rgba(220,245,245,.55)";context.font="700 12px monospace";context.fillText(`${weapon.mag} RD MAG`,238,60);
  for(let bar=0;bar<8;bar+=1){context.fillStyle=bar<Math.ceil(ammo/(weapon.mag/8))?(lowAmmo?"#ff4057":weapon.hex):"#183139";context.fillRect(112+bar*16,72,11,6);}
  gunDisplayTexture.needsUpdate=true;
}

function updateWeapon(delta, elapsed) {
  recoil = THREE.MathUtils.damp(recoil, 0, 15, delta);
  const inputX = THREE.MathUtils.clamp(Number(keys.has("KeyD")) - Number(keys.has("KeyA")) + mobileMove.x, -1, 1);
  const inputZ = THREE.MathUtils.clamp(Number(keys.has("KeyW")) - Number(keys.has("KeyS")) + mobileMove.z, -1, 1);
  const moving = Math.abs(inputX) + Math.abs(inputZ) > .08;
  const sprinting = (keys.has("ShiftLeft") || keys.has("ShiftRight")) && inputZ > 0 && performance.now() >= sprintDisabledUntil;
  const reloadProgress = _devQaWeaponOverride?.reloadProgress != null ? _devQaWeaponOverride.reloadProgress : advanceReloadState();
  const activeModel = activeWeaponModel();
  const spec = activeModel?.userData?.spec || { adsFov: 56 };

  const targetAds = _devQaWeaponOverride?.ads ? 1 : ((aimingHeld && gameplayActive() && !reloading && !thirdPersonMode) ? 1 : 0);
  if (_devQaWeaponOverride?.ads) adsAmount = 1;
  else adsAmount += (targetAds - adsAmount) * Math.min(1, delta * 14);
  const targetFov = THREE.MathUtils.lerp(72, spec.adsFov || 56, adsAmount);
  if (Math.abs(camera.fov - targetFov) > 0.04) {
    camera.fov = targetFov;
    camera.updateProjectionMatrix();
  }
  controls.pointerSpeed = 0.75 * (1 - adsAmount * 0.42);
  const crosshairAiming = adsAmount > 0.35;
  if (crosshairAiming !== _lastCrosshairAiming) {
    _lastCrosshairAiming = crosshairAiming;
    crosshair?.classList.toggle("aiming", crosshairAiming);
  }

  const graphicsPreset = GRAPHICS_PRESETS[activeGraphicsPreset];
  weaponAnimator.update({
    delta,
    elapsed,
    weaponPivot: gun,
    activeModel,
    modelsMap: allWeaponModels,
    gameplayActive: gameplayActive(),
    moving,
    sprinting,
    strafeInput: inputX,
    onGround: canJump || noClipMode,
    reloading: reloading || _devQaWeaponOverride?.reloadProgress != null,
    reloadProgress,
    adsAmount,
    ammo,
    povDetail: graphicsPreset.povDetail,
    enableCasings: activeGraphicsPreset !== "very-low",
  });
  secondaryGunPivot.position.copy(gun.position);
  secondaryGunPivot.rotation.copy(gun.rotation);

  updateGunDisplay();
  const updatePovMaterials = graphicsPreset.povVisualStride === 1 || renderFrame % graphicsPreset.povVisualStride === 0;
  if (updatePovMaterials) {
    const energyPulse = .82 + Math.sin(elapsed * 7) * .14 + recoil * .3;
    if (gunEnergyCoreMaterial) gunEnergyCoreMaterial.opacity = THREE.MathUtils.clamp(.5 + energyPulse * graphicsPreset.povDetail, .45, 1);
    const maxMag = activeMagCapacity();
    const lowAmmo = ammo <= Math.ceil(maxMag * .25);
    const activeHex = activeWeapon().color;
    gunAmmoCells.forEach((cell, index) => {
      const active = index < Math.ceil(ammo / (maxMag / gunAmmoCells.length));
      cell.visible = active;
      cell.material.color.setHex(lowAmmo ? 0xff4057 : activeHex);
      cell.material.opacity = .55 + graphicsPreset.povDetail * (.17 + Math.sin(elapsed * 5 + index) * .2);
    });
    gunVentMaterials.forEach((ventMaterial, index) => {
      ventMaterial.color.setHex(reloading ? 0xff8b3d : lowAmmo ? 0xff4057 : activeHex);
      ventMaterial.opacity = .55 + graphicsPreset.povDetail * (.15 + Math.sin(elapsed * (reloading ? 11 : 4) + index) * .18 + recoil * .2);
    });
    if (gunReticleMaterial) gunReticleMaterial.opacity = reloading ? .35 : .80 + graphicsPreset.povDetail * (.1 + Math.sin(elapsed * 4) * .08);
    if (opticGlassMaterial) opticGlassMaterial.opacity = .10 + graphicsPreset.povDetail * (.08 + Math.sin(elapsed * 2.5) * .03);
  }
  if (carryRig.visible) {
    const bob = moving && gameplayActive() ? Math.sin(elapsed * 10) : 0;
    carryRig.position.y = -.36 + Math.abs(bob) * .012;
    carryRig.rotation.z = -.04 + bob * .012;
    carryFieldRing.rotation.z += delta * 1.7;
    carryField.material.opacity = .12 + Math.sin(elapsed * 4) * .045;
  }
}

function adaptQuality(delta) {
  if(graphicsMode!=="auto"||!gameplayActive()||document.hidden){
    qualityTime=0;qualityFrames=0;qualityRecoverySamples=0;qualityLowSamples=0;
    return;
  }
  qualityTime += delta;
  qualityFrames += 1;
  if (qualityTime < 2) return;
  const fps = qualityFrames / qualityTime;
  const now = performance.now();
  const presetIndex=GRAPHICS_ORDER.indexOf(activeGraphicsPreset);
  const preset=GRAPHICS_PRESETS[activeGraphicsPreset];
  const minimumMultiplier=Math.max(.5/preset.pixelRatio,.55);
  // Fast down-step on severe FPS drops (<28 FPS), hysteresis on moderate drops (<44 FPS),
  // and escalating anti-oscillation cooldown on upgrades so quality NEVER ping-pongs!
  if(fps<44){
    const severe=fps<28;
    qualityLowSamples+=severe?2:1;qualityRecoverySamples=0;
    if(qualityLowSamples>=2){
      const step=severe?.18:.1;
      if(autoResolutionMultiplier>minimumMultiplier+.04){
        autoResolutionMultiplier=Math.max(minimumMultiplier,autoResolutionMultiplier-step);
        applyRenderScale();
        qualityLastStepDownAt=now;
        qualityUpgradeCooldownMs=Math.min(180000,qualityUpgradeCooldownMs*1.6);
        qualityLowSamples=0;
      }else if(presetIndex>0){
        autoResolutionMultiplier=.94;
        applyGraphicsPreset(GRAPHICS_ORDER[presetIndex-1]);
        qualityLastStepDownAt=now;
        qualityUpgradeCooldownMs=Math.min(180000,qualityUpgradeCooldownMs*1.6);
        qualityLowSamples=0;
      }
    }
  }else if(fps>57){
    qualityLowSamples=0;
    if(now-qualityLastStepDownAt>=qualityUpgradeCooldownMs){
      qualityRecoverySamples+=1;
      if(qualityRecoverySamples>=5){
        if(autoResolutionMultiplier<.96){
          autoResolutionMultiplier=Math.min(1,autoResolutionMultiplier+.08);
          applyRenderScale();
          qualityRecoverySamples=0;
        }else if(presetIndex<GRAPHICS_ORDER.length-1){
          autoResolutionMultiplier=.92;
          applyGraphicsPreset(GRAPHICS_ORDER[presetIndex+1]);
          qualityRecoverySamples=0;
        }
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
    if(roundedFps!==_lastDisplayedFps){
      _lastDisplayedFps=roundedFps;
      const fpsStr=String(roundedFps);
      performanceFpsEl.textContent=fpsStr;
      if(settingsFpsEl)settingsFpsEl.textContent=fpsStr;
      const warn=roundedFps<45&&roundedFps>=30;
      const danger=roundedFps<30;
      performanceFpsEl.classList.toggle("performance-warning",warn);
      performanceFpsEl.classList.toggle("performance-danger",danger);
      settingsFpsEl?.classList.toggle("performance-warning",warn);
      settingsFpsEl?.classList.toggle("performance-danger",danger);
    }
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
  if (coopRespawnAt > 0) {
    const rem = Math.max(1, Math.ceil((coopRespawnAt - performance.now()) / 1000));
    setStatusTextCached(`SUIT DOWN // REBOOTING IN ${rem}S`);
    return;
  }
  if(missionComplete){setStatusTextCached("ALL 50 WAVES CLEARED");return;}
  if(gameOver){setStatusTextCached(`WAVE ${currentWave} FAILED`);return;}
  if(waveActive){
    if(currentWave===50)setStatusTextCached("FINAL WAVE // OUTPOST CORE ACTIVE");
    else if(performance.now()-waveStartedAt<2000)setStatusTextCached(`WAVE ${currentWave} // INCOMING`);
    else setStatusTextCached(`WAVE ${currentWave} // COMBAT ACTIVE`);
    return;
  }
  if(nextWaveAt>0){
    const seconds=Math.max(0,Math.ceil((nextWaveAt-performance.now())/1000));
    setStatusTextCached(currentWave>=MAX_WAVES
      ? `WAVE 50 CLEARED // MISSION COMPLETE IN ${seconds}S`
      : currentWave === 0
        ? `PREPARATION PHASE // WAVE 1 IN ${seconds}S`
        : `WAVE ${currentWave} CLEARED // WAVE ${currentWave+1} IN ${seconds}S`);
    return;
  }
  if(currentWave===0){setStatusTextCached(coop?.isClient() ? "CO-OP CONNECTED // WAITING FOR WAVE 1" : "PREPARE FOR WAVE 1");return;}
  setStatusTextCached(`WAVE ${currentWave} // STANDBY`);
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

// Ultra-realistic Vanguard Tactical Operative character model (legs visible in 1P, complete body in 3P & Intro).
let thirdPersonMode = false;
let playerWalkPhase = 0;
const _tpCamSavedPos = new THREE.Vector3();
const _tpCamSavedQuat = new THREE.Quaternion();
const _tpForward = new THREE.Vector3();
const _tpRight = new THREE.Vector3();
const _tpWorldUp = new THREE.Vector3(0, 1, 0);
const _tpLastPlayerPos = new THREE.Vector3();
let _tpHasLastPos = false;

const playerOperative = createOperativeCharacter(characterLibrary, {
  accentHex: 0x43f4d0,
  weaponLib: weaponLibrary,
  defaultWeaponId: PRIMARY_WEAPON.id,
});
const playerChar = playerOperative.group;
playerChar.name = "player-operative";
scene.add(playerChar);

// Preserve direct segment aliases used by intro cinematic & 1P/3P visibility checks
const playerLowerBody = playerOperative.lowerBody;
const playerUpperBody = playerOperative.upperBody;
const playerHead = playerOperative.head;
const playerLeftArm = playerOperative.leftArm.shoulder;
const playerRightArm = playerOperative.rightArm.shoulder;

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
  const qaFull = Boolean(_devQaCharOverride && _devQaCharOverride.showFull !== false);
  const showFull = introActive || qaFull || (thirdPersonMode && active);
  const visibleAny = introActive || qaFull || active || thirdPersonMode;
  playerUpperBody.visible = visibleAny;
  playerLowerBody.visible = visibleAny;
  // In 1P keep torso/chest + legs visible when looking down; hide head & arms so they never clip the camera.
  playerHead.visible = showFull;
  playerLeftArm.visible = showFull;
  playerRightArm.visible = showFull;
  if (showFull) {
    gun.visible = false;
    secondaryGunPivot.visible = false;
  }

  // Place operative cleanly at player's true foot position (allow going below floor during No Clip)
  const feetY = noClipMode ? camera.position.y - PLAYER.eyeHeight : Math.max(0, camera.position.y - PLAYER.eyeHeight);
  playerChar.position.set(camera.position.x, feetY, camera.position.z);

  // Align character body yaw to camera look yaw (front = -Z)
  if (_devQaCharOverride?.bodyYaw != null) {
    playerChar.rotation.y = _devQaCharOverride.bodyYaw;
  } else {
    camera.getWorldDirection(_tpForward);
    _tpForward.y = 0;
    if (_tpForward.lengthSq() > 1e-5) {
      playerChar.rotation.y = Math.atan2(-_tpForward.x, -_tpForward.z);
    }
  }
  // Slightly push torso/legs back in 1P so looking straight down frames chest, belt, thighs, and boots cleanly
  if (!thirdPersonMode && !introActive && !qaFull) {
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

  const moveAmt = _devQaCharOverride?.moveAmt != null ? _devQaCharOverride.moveAmt : THREE.MathUtils.clamp(speed / 6.5, 0, 1.35);
  const airborne = !canJump && !noClipMode;
  if (moveAmt > 0.05 && !airborne && _devQaCharOverride?.walkPhase == null) {
    playerWalkPhase += delta * (6.5 + moveAmt * 5.2);
  }
  const pitch = _devQaCharOverride?.headPitch != null ? _devQaCharOverride.headPitch : THREE.MathUtils.clamp(camera.rotation.x, -0.55, 0.55);

  const currentReloadProgress = reloading
    ? THREE.MathUtils.clamp((performance.now() - reloadStartedAt) / (reloadDurationForWeapon(activeWeapon()) * 1000), 0, 1)
    : 0;
  playerOperative.updatePose({
    delta,
    elapsed,
    moveAmt,
    walkPhase: playerWalkPhase,
    airborne,
    pitch,
    introActive: introActive || Boolean(_devQaCharOverride?.introStance),
    showFull,
    carriedEnemy: Boolean(carriedEnemy),
    recoil,
    ads: adsAmount,
    reloading,
    reloadProgress: currentReloadProgress,
    weaponColorHex: activeWeapon().color,
    weaponId: activeWeapon().id,
  });
}

// --- Hybrid Co-op Multiplayer Integration (Cloudflare D1 HTTPS Relay + Native WebRTC P2P) ---
let nextEnemyNetId = 1;
const remotePlayers = new Map(); // peerId -> { group, operative, gunAccent, targetPos, targetYaw, targetPitch, walking, airborne, walkPhase, ads, reloading, reloadProgress, shotsReceived, name }
const remoteEnemies = new Map(); // netId -> enemy
const _coopTeamColors = [0x43f4d0, 0x55b8ff, 0xffd76a, 0xc47dff];
const _coopTempStart = new THREE.Vector3();
const _coopTempEnd = new THREE.Vector3();
const _remoteMuzzleLight = new THREE.PointLight(0x43f4d0, 0, 8.5, 1.8);
scene.add(_remoteMuzzleLight);
let _remoteMuzzleLightTimer = 0;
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
const coopJoinCodeInput = document.querySelector("#coop-join-code");
const coopJoinCodeBtn = document.querySelector("#coop-join-code-button");
const coopDeployPromptEl = document.querySelector("#coop-deploy-prompt");
const coopDeployBtn = document.querySelector("#coop-deploy-button");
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
  const operative = createOperativeCharacter(characterLibrary, {
    accentHex,
    weaponLib: weaponLibrary,
    defaultWeaponId: PRIMARY_WEAPON.id,
  });
  const group = operative.group;
  const tag = createNameplateSprite(name, accentStr);
  group.add(tag);
  scene.add(group);
  const avatar = {
    id, name, group, operative, gunAccent: operative.weaponAccentMat, tag,
    isRemotePlayer: true,
    alive: true,
    weaponId: PRIMARY_WEAPON.id,
    targetPos: new THREE.Vector3(0, 0, 14),
    prevPos: new THREE.Vector3(0, 0, 14),
    targetYaw: 0,
    targetPitch: 0,
    currentPitch: 0,
    moveBlend: 0,
    walking: false,
    airborne: false,
    walkPhase: 0,
    ads: 0,
    reloading: false,
    reloadProgress: 0,
    firing: false,
    shotsReceived: 0,
    nextShotAt: 0,
  };
  remotePlayers.set(id, avatar);
  return avatar;
}

function removeRemotePlayer(id) {
  const avatar = remotePlayers.get(id);
  if (!avatar) return;
  scene.remove(avatar.group);
  avatar.operative?.dispose();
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
  coopHostilesRemaining = null;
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

function clearSoloStateForCoop() {
  if (!matchStarted && enemies.length === 0 && currentWave === 0 && !waveActive) return;
  resetGame({ clearMapSelection: false });
}

function enterCoopMatch({ isAutoStart = false } = {}) {
  window.clearInterval(coopLobbyRefreshTimer);
  coopLobbyRefreshTimer = 0;
  if (!matchStarted) {
    clearSoloStateForCoop();
  }
  matchStarted = true;
  multiplayerLobbyEl?.classList.add("hidden");
  menu.classList.add("hidden");
  completeScreen.classList.add("hidden");
  hud.classList.remove("hidden");
  squadPanelEl.classList.remove("hidden");

  if (coop.isClient() && !introCompletedThisRun) {
    introCompletedThisRun = true;
    const pos = getCoopSpawnPosition(coop.state.localSlot || 1);
    camera.position.set(pos.x, pos.y, pos.z);
    camera.rotation.set(0, 0, 0);
    velocity.set(0, 0, 0);
    statusEl.textContent = "CO-OP CONNECTED — SYNCING WITH HOST";
  }
  updateMenuState();
  initAudio();

  if (isMobileDevice) {
    enterMobileGame();
    return;
  }

  // On desktop, browsers block requestPointerLock() if triggered from an async WebRTC message
  // without a direct user click. Always show the one-click Deploy overlay if lock isn't active!
  if (isAutoStart) {
    coopDeployPromptEl?.classList.remove("hidden");
    return;
  }
  try {
    controls.lock();
  } catch { /* fallback below */ }
  window.setTimeout(() => {
    if (!controls.isLocked && matchStarted && coop.isActive() && coop.state.started && !gameOver && !missionComplete && menu.classList.contains("hidden")) {
      coopDeployPromptEl?.classList.remove("hidden");
    }
  }, 160);
}

function playRemoteShotEffect(avatar, msg) {
  const w = msg.weaponId === "pulse-rifle"
    ? PRIMARY_WEAPON
    : SLOT_WEAPONS.find((entry) => entry.id === msg.weaponId) || PRIMARY_WEAPON;

  const ends = Array.isArray(msg.ends) && msg.ends.length > 0
    ? msg.ends
    : [[Number(msg.ex) || 0, Number(msg.ey) || 0, Number(msg.ez) || 0, 0]];

  if (avatar && avatar.alive !== false) {
    avatar.weaponId = w.id;
    avatar.reloading = false;
    avatar.reloadProgress = 0;
    avatar.shotsReceived = (avatar.shotsReceived || 0) + 1;
    avatar.operative?.ensureWeaponMounted(w.id);

    // Align remote astronaut's yaw & pitch cleanly to the exact shot direction!
    if (typeof msg.yaw === "number" && Number.isFinite(msg.yaw)) {
      avatar.targetYaw = msg.yaw;
      avatar.group.rotation.y = _lerpAngle(avatar.group.rotation.y, msg.yaw, 0.85);
    } else if (ends[0]) {
      const dx = ends[0][0] - avatar.group.position.x;
      const dz = ends[0][2] - avatar.group.position.z;
      if (dx * dx + dz * dz > 0.04) {
        const aimY = Math.atan2(-dx, -dz);
        avatar.targetYaw = aimY;
        avatar.group.rotation.y = _lerpAngle(avatar.group.rotation.y, aimY, 0.85);
      }
    }
    if (typeof msg.pitch === "number" && Number.isFinite(msg.pitch)) {
      avatar.targetPitch = msg.pitch;
      avatar.currentPitch = THREE.MathUtils.lerp(avatar.currentPitch || 0, msg.pitch, 0.85);
    }

    // Trigger visible 3rd-person recoil punch, reciprocating bolt/slide, and 3D muzzle flash!
    avatar.operative?.triggerShot({ weaponId: w.id });
    avatar.operative?.updatePose({
      delta: 0.016,
      elapsed: clock.elapsedTime,
      moveAmt: avatar.moveBlend || 0,
      walkPhase: avatar.walkPhase || 0,
      airborne: Boolean(avatar.airborne),
      pitch: avatar.currentPitch || 0,
      introActive: false,
      showFull: true,
      ads: avatar.ads || 0,
      firing: true,
      reloading: false,
      reloadProgress: 0,
      weaponId: w.id,
    });
    avatar.operative.getMuzzleWorldPosition(_coopTempStart);

    // Momentary dynamic muzzle light illuminating the shooting teammate & nearby terrain
    if (GRAPHICS_PRESETS[activeGraphicsPreset].povDetail > 0) {
      _remoteMuzzleLight.color.setHex(w.color || 0x43f4d0);
      _remoteMuzzleLight.position.copy(_coopTempStart);
      _remoteMuzzleLight.intensity = (w.id === "solaris-railgun" || w.id === "scrap-shotgun" || w.id === "void-scatter") ? 5.2 : 3.6;
      _remoteMuzzleLightTimer = 0.12;
    }
  } else {
    _coopTempStart.set(Number(msg.sx) || 0, Number(msg.sy) || 1.4, Number(msg.sz) || 0);
  }

  for (let i = 0; i < ends.length; i += 1) {
    const pt = ends[i];
    if (!Array.isArray(pt) || pt.length < 3) continue;
    _coopTempEnd.set(Number(pt[0]) || 0, Number(pt[1]) || 0, Number(pt[2]) || 0);
    // forceShow=true so remote teammate bullets are ALWAYS visible even on Low/Very Low graphics!
    createTracer(_coopTempStart, _coopTempEnd, w, i === 0, true);
    if (pt[3]) {
      createImpact(_coopTempEnd, w);
    }
  }

  // Distance-attenuated real firearm sound from the teammate's position!
  if (audioContext && audioContext.state === "running") {
    const dist = _coopTempStart.distanceTo(camera.position);
    if (dist < 48) {
      const vol = THREE.MathUtils.clamp(0.62 * (1 - dist / 48), 0.08, 0.58);
      weaponAudio.playShot(w, { volumeScale: vol, isRemote: true });
    }
  }
}

function handleCoopMessage(msg) {
  if (!msg) return;
  if (msg.type === "player-state" && msg.id && msg.id !== coop.state.localId) {
    let avatar = remotePlayers.get(msg.id);
    const isNew = !avatar;
    if (!avatar) avatar = createRemotePlayerAvatar(msg.id, msg.name || "TEAMMATE");
    avatar.targetPos.set(msg.x || 0, msg.y || 0, msg.z || 0);
    if (isNew) {
      avatar.group.position.copy(avatar.targetPos);
      avatar.prevPos.copy(avatar.targetPos);
      avatar.group.rotation.y = msg.yaw || 0;
      avatar.currentPitch = msg.pitch || 0;
    }
    avatar.targetYaw = msg.yaw || 0;
    avatar.targetPitch = msg.pitch || 0;
    avatar.walking = Boolean(msg.walking);
    avatar.airborne = Boolean(msg.airborne);
    avatar.alive = msg.alive !== false;
    avatar.group.visible = avatar.alive;
    avatar.ads = Number(msg.ads) || 0;
    const nowMs = performance.now();
    if (msg.reloading) {
      avatar.reloading = true;
      avatar.reloadProgress = Math.max(avatar.reloadProgress || 0, Number(msg.reloadProgress) || 0);
    } else if (!avatar.reloadEventAt || nowMs - avatar.reloadEventAt > 650) {
      avatar.reloading = false;
      avatar.reloadProgress = 0;
    }
    avatar.firing = Boolean(msg.firing);
    if (typeof msg.points === "number") avatar.points = msg.points;
    if (msg.name) avatar.name = msg.name;
    if (msg.weaponId) avatar.weaponId = msg.weaponId;
    if (msg.weaponColor) avatar.gunAccent.color.setHex(msg.weaponColor);
    return;
  }
  if (msg.type === "reload" && msg.id !== coop.state.localId) {
    const avatar = remotePlayers.get(msg.id);
    if (avatar) {
      if (msg.weaponId) {
        avatar.weaponId = msg.weaponId;
        avatar.operative?.ensureWeaponMounted(msg.weaponId);
      }
      avatar.reloading = true;
      avatar.reloadProgress = 0;
      avatar.reloadDuration = Math.max(0.8, Number(msg.duration) || 1.9);
      avatar.reloadEventAt = performance.now();
    }
    return;
  }
  if (msg.type === "shot" && msg.id !== coop.state.localId) {
    const avatar = remotePlayers.get(msg.id) || null;
    const now = performance.now();
    // Stagger batched full-auto shots arriving in the same CLOUD relay poll so bursts animate rhythmically!
    if (avatar && avatar.nextShotAt > now) {
      const delay = Math.min(180, avatar.nextShotAt - now);
      avatar.nextShotAt = now + delay + 62;
      window.setTimeout(() => {
        if (remotePlayers.get(msg.id) === avatar) playRemoteShotEffect(avatar, msg);
      }, delay);
    } else {
      if (avatar) avatar.nextShotAt = now + 52;
      playRemoteShotEffect(avatar, msg);
    }
    return;
  }
  if (msg.type === "enemy-projectile" && coop.isClient()) {
    const mesh = acquireProjectileMesh(Number(msg.color) || 0x43f4d0);
    mesh.position.set(Number(msg.x) || 0, Number(msg.y) || 1, Number(msg.z) || 0);
    const direction = new THREE.Vector3(Number(msg.dx) || 0, Number(msg.dy) || 0, Number(msg.dz) || 1).normalize();
    enemyProjectiles.push({
      mesh,
      direction,
      speed: Number(msg.speed) || 8,
      damage: 0,
      homing: Boolean(msg.homing),
      life: 5,
      targetAvatar: null,
      targetId: msg.targetId || "",
      isVisualOnly: true,
    });
    return;
  }
  if (msg.type === "ability-fx" && coop.isClient()) {
    _coopTempStart.set(Number(msg.x) || 0, Number(msg.y) || 0, Number(msg.z) || 0);
    createAbilityEffect(String(msg.kind || "pulse-ring"), _coopTempStart, {
      color: msg.color ?? undefined,
      radius: Number(msg.radius) || 2.2,
      life: Number(msg.life) || 0.65,
      damage: 0,
      fromNetwork: true,
    });
    return;
  }
  if (msg.type === "wave-clear" && coop.isClient()) {
    waveActive = false;
    const bonus = Math.max(0, Math.round(Number(msg.bonus) || 0));
    if (bonus) awardCredits(bonus, "WAVE");
    if (msg.restore) {
      playerHealth = Math.min(PLAYER.maxHealth, playerHealth + 30);
      ammo = activeMagCapacity();
      if (activeWeaponSlot === 0) primaryAmmo = ammo;
      else secondaryAmmo = ammo;
      ammoEl.textContent = String(ammo);
      updateHealthHud();
    }
    const delayMs = Math.max(1000, Number(msg.nextDelayMs) || 10000);
    nextWaveAt = performance.now() + delayMs;
    tone(440, .15, .08, "sine");
    tone(660, .22, .06, "sine", sfxBus, .12);
    return;
  }
  if (msg.type === "match-end" && coop.isClient()) {
    finishGame(Boolean(msg.won));
    return;
  }
  if (msg.type === "kicked" || msg.type === "host-disconnected") {
    coopDeployPromptEl?.classList.add("hidden");
    for (const id of Array.from(remotePlayers.keys())) removeRemotePlayer(id);
    clearRemoteEnemies();
    if (matchStarted) {
      if (controls.isLocked) controls.unlock();
      resetGame({ clearMapSelection: false });
    }
    updateCoopUI(msg.type === "kicked" ? "You were kicked by the host." : "Disconnected from Co-op host.", "error", coop.state);
    loadServerList();
    return;
  }
  if (msg.type === "map-sync" && msg.mapId) {
    if (activeMapId !== msg.mapId) applyArenaMap(msg.mapId);
    const roomMapEl = document.querySelector("#coop-room-map");
    if (roomMapEl) roomMapEl.textContent = msg.mapId === "beach" ? "BEACH" : "ORBITAL";
    return;
  }
  if (msg.type === "welcome-ready") {
    if (msg.mapId && activeMapId !== msg.mapId) applyArenaMap(msg.mapId);
    clearSoloStateForCoop();
    updateMenuState();
    return;
  }
  if (msg.type === "match-start") {
    if (msg.mapId && activeMapId !== msg.mapId) applyArenaMap(msg.mapId);
    enterCoopMatch({ isAutoStart: true });
    return;
  }
  if (msg.type === "peer-joined" && coop.isHost()) {
    // Immediately sync the ongoing wave, prep timer & enemies to a late-joining player!
    _coopLastEnemySend = 0;
    _coopLastPlayerSend = 0;
    publishHostRoom();
    return;
  }
  if (msg.type === "enemy-killed" && coop.isClient()) {
    const enemy = remoteEnemies.get(msg.netId);
    if (enemy) {
      remoteEnemies.delete(msg.netId);
      const explosive = Boolean(msg.explosive || enemy.typeId === 3);
      playEnemySound(enemy, explosive ? "explosion" : "death", explosive ? 1.65 : 1);
      removeEnemyFromHitMeshes(enemy);
      hideHostileTracking(enemy);
      enemy.alive = false;
      enemy.dying = true;
      enemy.deathTime = 0;
      enemy.deathBaseY = enemy.group.position.y;
      enemy.deathBaseRotationY = enemy.group.rotation.y;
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
  if (msg.type === "player-damage" && msg.targetId === coop.state.localId) {
    damagePlayer(Math.min(250, Math.max(1, Number(msg.amount) || 8)), String(msg.source || "Hostile"));
    return;
  }
  if (msg.type === "enemy-hit" && coop.isHost()) {
    const enemy = enemies.find((e) => e.netId === msg.netId && e.alive && !e.tamed);
    if (enemy) damageEnemy(enemy, Math.min(5000, Math.max(1, Number(msg.damage) || 25)), msg.hitPart || "body", true);
    return;
  }
  if (msg.type === "enemy-snapshot" && coop.isClient()) {
    if (typeof msg.wave === "number" && msg.wave !== currentWave) {
      currentWave = msg.wave;
      scoreEl.textContent = String(currentWave);
      if (currentWave > 0) waveStartedAt = performance.now();
    }
    waveActive = Boolean(msg.active);
    if (typeof msg.rem === "number") coopHostilesRemaining = msg.rem;
    if (typeof msg.prepMs === "number") {
      if (msg.prepMs > 200) nextWaveAt = performance.now() + msg.prepMs;
      else if (waveActive) nextWaveAt = 0;
    }
    if (activeMapId === "beach" && typeof msg.beachTime === "number" && Number.isFinite(msg.beachTime)) {
      const diff = msg.beachTime - beachDayTime;
      if (Math.abs(diff) > 2.5) {
        beachDayTime = msg.beachTime;
        updateBeachDayNightCycle(0);
      }
    }
    const seen = new Set();
    const list = Array.isArray(msg.enemies) ? msg.enemies : [];
    for (const snap of list) {
      seen.add(snap.netId);
      let enemy = remoteEnemies.get(snap.netId);
      if (!enemy) {
        enemy = spawnEnemy(snap.typeId, Boolean(snap.elite), {
          x: snap.x,
          y: snap.y,
          z: snap.z,
          ry: snap.ry || 0,
        });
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
      enemy._netMove = Number(snap.mv) || 0;
      enemy._netAtk = Number(snap.atk) || 0;
      enemy._netStun = Boolean(snap.stun);
      enemy._netSkill = Boolean(snap.sk);
      enemy._netSkillT = Number(snap.skT) || 0;
    }
    for (const [netId, enemy] of remoteEnemies.entries()) {
      if (!seen.has(netId)) {
        remoteEnemies.delete(netId);
        if (!enemy.dying) {
          const idx = enemies.indexOf(enemy);
          if (idx >= 0) enemies.splice(idx, 1);
          removeEnemyFromHitMeshes(enemy);
          hideHostileTracking(enemy);
          scene.remove(enemy.group);
          disposeEnemyResources(enemy);
        }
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
  // Room registration, player count, wave, started flag, and heartbeat TTL are now
  // managed atomically by coop.js over /api/coop (zero redundant /api/rooms races).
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
  preloadPeerJS(); // Warm PeerJS CDN script before user clicks Host or Join!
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
    if (!coop.state.started) clearSoloStateForCoop();
    coop.startMatch();
    publishHostRoom();
  }
  enterCoopMatch({ isAutoStart: false });
});

async function joinCoopByCode() {
  const raw = coopJoinCodeInput?.value.trim() || "";
  if (!raw) {
    updateCoopUI("Enter a room code (e.g. ABCD) to join.", "error", coop.state);
    return;
  }
  if (coopJoinCodeBtn) coopJoinCodeBtn.disabled = true;
  try {
    await coop.joinRoom(raw, localPlayerDisplayName());
    if (coopJoinCodeInput) coopJoinCodeInput.value = "";
    loadServerList();
  } catch (err) {
    updateCoopUI(err.message || "Could not join room.", "error", coop.state);
  } finally {
    if (coopJoinCodeBtn) coopJoinCodeBtn.disabled = false;
  }
}
coopJoinCodeBtn?.addEventListener("click", joinCoopByCode);
coopJoinCodeInput?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    joinCoopByCode();
  }
});

function deployFromCoopPrompt() {
  initAudio();
  coopDeployPromptEl?.classList.add("hidden");
  startGameInput();
}
coopDeployPromptEl?.addEventListener("click", deployFromCoopPrompt);
coopDeployBtn?.addEventListener("click", (event) => {
  event.stopPropagation();
  deployFromCoopPrompt();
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
    const customName = coopServerNameInput?.value.trim() || `${localPlayerDisplayName()}'s Server`;
    applyArenaMap(selectedMap);
    const roomMapEl = document.querySelector("#coop-room-map");
    if (roomMapEl) roomMapEl.textContent = selectedMap === "beach" ? "BEACH" : "ORBITAL";
    await coop.hostRoom(localPlayerDisplayName(), selectedMap, customName);
    stopRoomHeartbeat();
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
  stopRoomHeartbeat();
  coopDeployPromptEl?.classList.add("hidden");
  for (const id of Array.from(remotePlayers.keys())) removeRemotePlayer(id);
  clearRemoteEnemies();
  const leaveReq = coop.leave("Left server — returned to lobby.");
  if (matchStarted) resetGame({ clearMapSelection: true });
  else updateMenuState();
  await leaveReq;
  loadServerList();
});

window.addEventListener("beforeunload", () => {
  if (coop?.isActive() && coop.state.code && coop.state.localId) {
    navigator.sendBeacon?.(
      "/api/coop",
      new Blob([JSON.stringify({ action: "leave", code: coop.state.code, peerId: coop.state.localId })], { type: "application/json" })
    );
  }
});

function _lerpAngle(current, target, alpha) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

function updateCoop(delta, elapsed) {
  if (_remoteMuzzleLightTimer > 0) {
    _remoteMuzzleLightTimer = Math.max(0, _remoteMuzzleLightTimer - delta);
    if (_remoteMuzzleLightTimer <= 0) _remoteMuzzleLight.intensity = 0;
    else _remoteMuzzleLight.intensity *= Math.max(0, 1 - delta * 18);
  }

  // Smoothly interpolate all remote teammates (position, yaw, pitch, weapon, recoil, reload & walk cycle)
  const smooth = Math.min(1, delta * 14);
  for (const avatar of remotePlayers.values()) {
    avatar.prevPos.copy(avatar.group.position);
    avatar.group.position.lerp(avatar.targetPos, smooth);
    avatar.group.rotation.y = _lerpAngle(avatar.group.rotation.y, avatar.targetYaw, smooth);
    avatar.currentPitch = THREE.MathUtils.lerp(avatar.currentPitch || 0, avatar.targetPitch || 0, smooth);

    // Animate legs whenever sender is walking OR visibly translating (works on mobile touch joysticks too!)
    const horizStep = delta > 0.001
      ? Math.hypot(avatar.group.position.x - avatar.prevPos.x, avatar.group.position.z - avatar.prevPos.z) / delta
      : 0;
    const isMoving = (avatar.walking || horizStep > 0.55) && !avatar.airborne;
    const targetMove = isMoving ? Math.min(1.15, Math.max(0.75, horizStep / 5.5)) : 0;
    avatar.moveBlend = THREE.MathUtils.damp(avatar.moveBlend || 0, targetMove, 10, delta);
    if (avatar.moveBlend > 0.04 && !avatar.airborne) {
      avatar.walkPhase += delta * (7.5 + avatar.moveBlend * 3.2);
    }
    if (avatar.reloading) {
      const rw = avatar.weaponId === PRIMARY_WEAPON.id
        ? PRIMARY_WEAPON
        : SLOT_WEAPONS.find((entry) => entry.id === avatar.weaponId) || PRIMARY_WEAPON;
      const dur = avatar.reloadDuration || reloadDurationForWeapon(rw);
      avatar.reloadProgress = Math.min(1, (avatar.reloadProgress || 0) + delta / dur);
      if (avatar.reloadProgress >= 1) {
        avatar.reloading = false;
        avatar.reloadProgress = 0;
      }
    }

    avatar.operative?.updatePose({
      delta,
      elapsed,
      moveAmt: avatar.moveBlend,
      walkPhase: avatar.walkPhase,
      airborne: avatar.airborne,
      pitch: avatar.currentPitch,
      introActive: false,
      showFull: true,
      ads: avatar.ads || 0,
      firing: Boolean(avatar.firing),
      reloading: Boolean(avatar.reloading),
      reloadProgress: avatar.reloadProgress || 0,
      weaponId: avatar.weaponId || PRIMARY_WEAPON.id,
    });
  }

  // Smoothly interpolate remote enemies for Clients with full walk, attack, stun & skill poses!
  if (coop.isClient()) {
    const farStride = GRAPHICS_PRESETS[activeGraphicsPreset].animationFarStride;
    const farDistSq = GRAPHICS_PRESETS[activeGraphicsPreset].animationFarDistance ** 2;
    let idx = 0;
    for (const enemy of remoteEnemies.values()) {
      const distSq = enemy.group.position.distanceToSquared(enemy.targetPos);
      if (distSq > 64) enemy.group.position.copy(enemy.targetPos);
      else enemy.group.position.lerp(enemy.targetPos, smooth);
      enemy.group.rotation.y = _lerpAngle(enemy.group.rotation.y, enemy.targetRy, smooth);
      const moveAmt = Math.max(enemy._netMove || 0, distSq > 0.0025 ? 0.85 : 0);
      if (moveAmt > 0.04) enemy.walkPhase += delta * enemy.speed * 4.2;
      enemy.attackAnimation = Math.max(THREE.MathUtils.damp(enemy.attackAnimation || 0, 0, 4.5, delta), enemy._netAtk || 0);
      const camDistSq = enemy.group.position.distanceToSquared(camera.position);
      if (farStride <= 1 || camDistSq <= farDistSq || (renderFrame + idx) % farStride === 0) {
        try {
          const def = getEnemyDefinition(enemy.typeId);
          const stunnedDur = def?.animations?.stunnedDuration || 2.2;
          const stunnedProgress = enemy._netStun ? (elapsed % stunnedDur) / stunnedDur : null;
          applyEnemyPose(enemy, {
            elapsed,
            movementAmount: moveAmt,
            walkPhase: enemy.walkPhase,
            attackStrength: enemy.attackAnimation,
            stunnedProgress,
          });
          if (enemy._netStun) keepEnemyAboveArenaFloor(enemy);
          if (enemy._netSkill && def) {
            applyEnemySkillPose(enemy, def, enemy._netSkillT || 0, def.animations?.skillDuration || 2.4);
          }
        } catch { /* ignore if pose helper skips */ }
      }
      idx += 1;
    }
  }

  // Handle Co-op suit reboot/respawn timer when downed while teammates remain alive
  if (coopRespawnAt > 0 && performance.now() >= coopRespawnAt) {
    coopRespawnAt = 0;
    playerHealth = PLAYER.maxHealth;
    nanoShield = NANO_SHIELD_MAX;
    damageFlashEl.classList.remove("fatal-hit", "hit", "shield-hit");
    const pos = getCoopSpawnPosition(coop.state.localSlot || 0);
    camera.position.set(pos.x, pos.y, pos.z);
    velocity.set(0, 0, 0);
    updateHealthHud();
    setStatusTextCached("SUIT RESTORED // BACK IN COMBAT");
  }

  if (!coop.isActive()) return;

  const now = performance.now();
  // Broadcast local player state (~15 Hz)
  if (now - _coopLastPlayerSend >= 66) {
    _coopLastPlayerSend = now;
    const moving = (
      keys.has("KeyW") || keys.has("KeyA") || keys.has("KeyS") || keys.has("KeyD")
      || Math.hypot(mobileMove.x, mobileMove.z) > 0.12
    ) && coopRespawnAt === 0;
    const feetY = noClipMode ? camera.position.y - PLAYER.eyeHeight : Math.max(0, camera.position.y - PLAYER.eyeHeight);
    camera.getWorldDirection(_tpForward);
    const truePitch = Math.asin(THREE.MathUtils.clamp(_tpForward.y, -0.95, 0.95));
    const yaw = Math.hypot(_tpForward.x, _tpForward.z) > 1e-4 ? Math.atan2(-_tpForward.x, -_tpForward.z) : 0;
    const curWeapon = activeWeapon();
    const relProg = reloading
      ? THREE.MathUtils.clamp((now - reloadStartedAt) / (reloadDurationForWeapon(curWeapon) * 1000), 0, 1)
      : 0;
    coop.broadcast({
      type: "player-state",
      id: coop.state.localId,
      name: localPlayerDisplayName(),
      x: +camera.position.x.toFixed(2),
      y: +feetY.toFixed(2),
      z: +camera.position.z.toFixed(2),
      yaw: +yaw.toFixed(3),
      pitch: +truePitch.toFixed(3),
      weaponId: curWeapon.id,
      weaponColor: curWeapon.color,
      points: runPoints,
      alive: coopRespawnAt === 0 && !gameOver,
      walking: moving,
      airborne: !canJump && !noClipMode,
      ads: +(adsAmount || 0).toFixed(2),
      reloading: reloading ? 1 : 0,
      reloadProgress: +relProg.toFixed(2),
      firing: firingHeld && gameplayActive() && !reloading && (ammo > 0 || noReloadMode) ? 1 : 0,
    });
  }

  // Host broadcasts authoritative enemy snapshot + wave prep timer + Beach day/night (~12 Hz)
  if (coop.isHost() && now - _coopLastEnemySend >= 85) {
    _coopLastEnemySend = now;
    const snapshot = [];
    for (const enemy of enemies) {
      if (!enemy.alive || enemy.tamed || !enemy.netId) continue;
      const skillActive = Boolean(enemy.skillAnimation && elapsed < enemy.skillAnimation.endsAt);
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
        mv: +(enemy._lastMoveAmt || 0).toFixed(2),
        atk: +(enemy.attackAnimation || 0).toFixed(2),
        stun: enemy.capturable ? 1 : 0,
        sk: skillActive ? 1 : 0,
        skT: skillActive ? +(elapsed - enemy.skillAnimation.startedAt).toFixed(2) : 0,
      });
    }
    coop.broadcast({
      type: "enemy-snapshot",
      wave: currentWave,
      active: waveActive,
      rem: countLivingHostiles() + spawnQueue.length,
      prepMs: nextWaveAt > now ? Math.round(nextWaveAt - now) : 0,
      beachTime: activeMapId === "beach" ? +beachDayTime.toFixed(1) : null,
      enemies: snapshot,
    });
  }
}

function animate() {
  renderFrame+=1;
  // While the opaque login gate is covering the screen (auth-enemies.js renders its own canvas),
  // skip main-world simulation & WebGL rendering completely to save 100% of main GPU work!
  if (authGateEl && !authGateEl.classList.contains("hidden")) {
    clock.getDelta();
    return;
  }
  const rawDelta = Math.min(clock.getDelta(), 0.05);
  const delta = enemyIntroActive ? rawDelta * 0.1 : rawDelta;
  const elapsed = clock.elapsedTime;
  const worldRunning = (gameplayActive() || currentWave > 0 || (coop?.isActive() && coop.state.started)) && !missionComplete && !gameOver && !introActive;
  const lobbyCovering = Boolean(multiplayerLobbyEl && !multiplayerLobbyEl.classList.contains("hidden"));
  // Throttle background WebGL rendering while idling in menus or the opaque multiplayer lobby
  // so low-end laptops/Wi-Fi WebRTC handshakes never get starved by 3D rendering!
  if ((!worldRunning || lobbyCovering) && !introActive && !enemyIntroActive && renderFrame % 4 !== 0) {
    if (coop?.isActive()) updateCoop(delta, elapsed);
    return;
  }
  if (!enemyIntroActive && !introActive && enemyIntroQueue.length > 0 && gameplayActive() && !missionComplete && !gameOver) {
    while (enemyIntroQueue.length > 0) {
      const next = enemyIntroQueue.shift();
      if (next && next.alive && !next.tamed) {
        startEnemyIntro(next);
        break;
      }
    }
  }
  if (worldRunning) {
    const canAct = gameplayActive() && !enemyIntroActive && coopRespawnAt === 0;
    if (canAct && firingHeld) shoot();
    if (canAct) movePlayer(delta);
    updatePlayerRegeneration(delta,elapsed);
    updateSpawning(delta);
    if (!coop?.isClient()) {
      updateEnemies(delta, elapsed);
      expireCapturableEnemies();
    } else {
      updateOnlyEnemyDeaths(delta);
      resolvePlayerUnitCollisions(delta, elapsed);
    }
    updateProjectiles(delta);
    updateAbilityEffects(delta);
    updateNanoCells(delta,elapsed);
    updateSquadUI(elapsed);
    if (canAct) updateCapturePrompt();
  } else {updateOnlyEnemyDeaths(delta);updateNanoCells(delta,elapsed);}
  updateBulletVfx(delta);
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
      _eiLookQuat.copy(camera.quaternion);
      camera.quaternion.slerpQuaternions(_eiSavedQuat, _eiLookQuat, blend);

      renderer.render(scene, camera);
      camera.position.copy(_eiSavedPos);
      camera.quaternion.copy(_eiSavedQuat);

      if (t >= 1) finishEnemyIntro();
      return;
    }
  }

  if (document.hidden) return;
  // Localhost-only character inspection camera override for multi-angle visual QA
  if (_devQaCharOverride?.camOffset) {
    _tpCamSavedPos.copy(camera.position);
    _tpCamSavedQuat.copy(camera.quaternion);
    const feetY = Math.max(0, _tpCamSavedPos.y - PLAYER.eyeHeight);
    const [ox, oy, oz] = _devQaCharOverride.camOffset;
    const lookY = _devQaCharOverride.lookY ?? 1.05;
    camera.position.set(_tpCamSavedPos.x + ox, feetY + oy, _tpCamSavedPos.z + oz);
    camera.lookAt(_tpCamSavedPos.x, feetY + lookY, _tpCamSavedPos.z);
    if (_devQaCharOverride.fov && Math.abs(camera.fov - _devQaCharOverride.fov) > 0.1) {
      camera.fov = _devQaCharOverride.fov;
      camera.updateProjectionMatrix();
    }
    renderer.render(scene, camera);
    camera.position.copy(_tpCamSavedPos);
    camera.quaternion.copy(_tpCamSavedQuat);
    return;
  }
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

// Pre-compile active scene shaders + tracking/ability shader variants cleanly once at startup
// so first gameplay frames and Wave-50 abilities never stall mid-combat.
try {
  const _pwGroup = new THREE.Group();
  const _pwBack = new THREE.Mesh(droneSimpleBoxGeo, new THREE.MeshBasicMaterial({ color: 0xff203d, transparent: true, opacity: .5, depthTest: false, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending }));
  const _pwAdd = new THREE.Mesh(droneSimpleBoxGeo, new THREE.MeshBasicMaterial({ color: 0x43f4d0, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending }));
  _pwGroup.position.set(0, -500, 0);
  _pwGroup.add(_pwBack, _pwAdd);
  scene.add(_pwGroup);
  renderer.compile(scene, camera);
  scene.remove(_pwGroup);
  _pwBack.material.dispose();
  _pwAdd.material.dispose();
} catch {}
_startupCompiled = true;
renderer.setAnimationLoop(animate);
// Keep simulation & Co-op sync ticking even when browser throttles requestAnimationFrame in hidden/minimized tabs.
window.setInterval(() => {
  if (document.hidden && (currentWave > 0 || coop?.isActive())) animate();
}, 50);
