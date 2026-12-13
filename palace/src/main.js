// christmas.js — pure-scenic interactive European Christmas village & grand procedural tree.
import * as THREE from 'three';
import CameraControls from 'camera-controls';
import { createPostPipeline } from './post_pipeline.js';
import {
  QUALITY_PRESETS,
  QUALITY_ORDER,
  QUALITY_STORAGE_KEY,
  normalizeQualityTier,
  getQualityPreset,
  detectInitialQuality,
  createPerfGovernor,
} from './perf_governor.js';
import { H, I, THEMES, clamp, damp, smooth, mix, treeRadius } from './util.js';
import { loadAllTextures } from './textures.js';
import { buildTree } from './tree.js';
import { buildDeco } from './deco.js';
import { buildEnv, fogUniforms, MOON_DIR } from './env.js';
import { buildGrandHorizon } from './grand_horizon.js';
import { createIceReflection } from './ice_reflection.js';
import { createGroundContact } from './ground_contact.js';
import { buildJewelEnv } from './jewel_env.js';
import { createLedSystem, buildArchitecture } from './architecture.js';
import { buildPalace } from './palace.js';
import { buildPalaceMoat } from './palace_moat.js';
import { buildPalaceDecor } from './palace_decor.js';
import { buildPalaceInteriors, PALACE_ROOMS } from './palace_interiors.js';
import { buildChapelInterior } from './chapel_interior.js';
import { buildObservatory } from './observatory.js';
import { buildClocktowerInterior, CLOCKTOWER_ROOM } from './clocktower_interior.js';
import { buildTreasuryInterior, TREASURY_ROOM } from './treasury_interior.js';
import { createFireworksStudio } from './fireworks_studio.js';
import { buildRoyalLife } from './royal_life.js';
import { buildRoyalGateway } from './royal_gateway.js';
import { buildRoyalCanopy } from './royal_canopy.js';
import { buildAlpineWaterfall } from './alpine_waterfall.js';
import { createWishRitual } from './wish_ritual.js';
import { createDirectorStudio } from './director_studio.js';
import { createStorybookAlbum } from './storybook_album.js';
import { exportKeepsakeZip, renderKeepsakePostcard } from './gift_export.js';
import { createShowDirector } from './show_director.js';
import { createPalaceTextures, updateWinterSurface } from './palace_textures.js';
import { buildRoyalGardens } from './royal_gardens.js';
import { createPalaceTour } from './tour.js';
import { createGrandShowcase } from './grand_showcase.js';
import { createHandGestureController } from './hand_gesture.js';
import { createHandMagicVfx } from './hand_magic_vfx.js';
import { createGestureOrchestra } from './gesture_orchestra.js';
import { buildProps } from './props.js';
import { buildWonders } from './wonders.js';
import { buildSkaters } from './skaters.js';
import { buildMarketCraft } from './market_craft.js';
import { buildSkyMagic } from './sky_magic.js';
import { buildPlazaArt } from './plaza_art.js';
import { buildVillageDetail } from './village_detail.js';
import { buildStainedLight } from './stained_light.js';
import { buildCards } from './cards.js';
import { buildFx } from './fx.js';
import { buildEasterEggs } from './easter.js';
import { createAudioSystem } from './audio.js';
import { createCustomGiftStore } from './custom_gifts.js';
import { createAvatarCharacter } from './avatar_character.js';
import { createWorldCollider } from './world_collider.js';
import { createAvatarWalker } from './avatar_walker.js';

CameraControls.install({ THREE });

const params = new URLSearchParams(location.search);
const PURE = params.has('pure');
const IS_CAPTURE = params.has('capture');
const manual = params.has('manual');
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: IS_CAPTURE });
const urlDprRaw = params.has('dpr') ? Number(params.get('dpr')) : NaN;
const urlDprCap = Number.isFinite(urlDprRaw) && urlDprRaw > 0 ? urlDprRaw : Infinity;
let currentQualityTier = detectInitialQuality(renderer, params);
let currentQualityPreset = getQualityPreset(currentQualityTier);
let sceneReadyForRender = false;
let shadowsDirty = true;
let renderFrameIndex = 0;
let shadowRefreshCount = 0;
let lastShadowRoomId = undefined;
let lastTreeCastShadow = null;
let lastPalaceSpotVisible = null;
let introShadowFinalized = false;
let wasMorphingForShadow = false;

function markShadowsDirty() {
  shadowsDirty = true;
  if (!renderer.shadowMap.autoUpdate) {
    renderer.shadowMap.needsUpdate = true;
  }
}

function setLightShadowSize(light, size) {
  if (!light?.shadow) return;
  if (light.shadow.mapSize.x !== size || light.shadow.mapSize.y !== size) {
    light.shadow.mapSize.set(size, size);
    if (light.shadow.map) {
      light.shadow.map.dispose();
      light.shadow.map = null;
    }
    if (light.shadow.mapPass) {
      light.shadow.mapPass.dispose();
      light.shadow.mapPass = null;
    }
    markShadowsDirty();
  }
}

const perfGovernor = createPerfGovernor({
  initialTier: currentQualityTier,
  disabled: manual || IS_CAPTURE,
  onStepDown: (nextTier, reason) => {
    if (!sceneReadyForRender) return;
    applyQualityPreset(nextTier, { persist: false, silent: true, fromGovernor: true });
    if (!PURE && !directorMode && reason) {
      showToast(`⚡ ${reason}`, 3800);
    }
  },
});

function computeActiveDpr(tier = currentQualityTier) {
  const preset = getQualityPreset(tier);
  const nativeDpr = Math.min(window.devicePixelRatio || 1, urlDprCap);
  const widthCapDpr = preset.maxCanvasW / Math.max(innerWidth || 1, 1);
  const govFactor = perfGovernor ? perfGovernor.getDprFactor() : 1.0;
  return Math.max(0.35, Math.min(nativeDpr, preset.maxDpr, widthCapDpr) * govFactor);
}

let activeDpr = computeActiveDpr(currentQualityTier);
renderer.setPixelRatio(activeDpr);
renderer.toneMapping = THREE.NoToneMapping;
renderer.toneMappingExposure = 1.22;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = currentQualityPreset.shadowStride > 0;
renderer.info.autoReset = false;
const scene = new THREE.Scene();
const HERO_POS = new THREE.Vector3(0.0, 2.35, 25.8);
const HERO_TGT = new THREE.Vector3(0.0, 8.65, -11.5);
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.05, 1500);
camera.position.copy(HERO_POS);

let directorMode = false;
let camGlide = null; // smooth single- or multi-stage camera glide (cancels on pointer drag)
let tourActive = false;
let grandShowcase = null;
let gestureCtrl = null;
let avatar = null;
let worldCollider = null;
let walker = null;
let walkerWasActive = false;
let walkerNearDoorCache = null;
const walkerLookTargetTmp = new THREE.Vector3();
const walkerLanternPosTmp = new THREE.Vector3();
const walkerInteractPosTmp = new THREE.Vector3();

const controls = new CameraControls(camera, canvas);
controls.smoothTime = 0.22;
controls.draggingSmoothTime = 0.14;
controls.minDistance = 4.5;
controls.maxDistance = 96;
controls.maxPolarAngle = Math.PI * 0.565;
controls.minPolarAngle = 0.12;
controls.dollySpeed = 0.85;
controls.azimuthRotateSpeed = 0.6;
controls.polarRotateSpeed = 0.6;
controls.mouseButtons.right = CameraControls.ACTION.NONE;
controls.touches.two = CameraControls.ACTION.TOUCH_DOLLY;
controls.touches.three = CameraControls.ACTION.NONE;
controls.setLookAt(HERO_POS.x, HERO_POS.y, HERO_POS.z, HERO_TGT.x, HERO_TGT.y, HERO_TGT.z, false);
controls.update(0);

const compatTarget = HERO_TGT.clone();
Object.defineProperty(controls, 'target', {
  get() {
    if (!directorMode && !tourActive && !camGlide && !grandShowcase?.isActive?.() && !walker?.isActive?.()) {
      controls.getTarget(compatTarget, false);
    }
    return compatTarget;
  },
  configurable: true,
});
function syncControlsFromCamera(targetVec = compatTarget) {
  compatTarget.copy(targetVec);
  controls.setLookAt(
    camera.position.x, camera.position.y, camera.position.z,
    compatTarget.x, compatTarget.y, compatTarget.z,
    false
  );
  controls.update(0);
}

// ---------------------------------------------------------------- luxury jewelry PMREM & tiered lighting
scene.environment = buildJewelEnv(renderer, MOON_DIR);

const moonLight = new THREE.DirectionalLight(0x9fbaff, 0.78);
moonLight.position.copy(MOON_DIR).multiplyScalar(75);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(currentQualityPreset.shadowSize, currentQualityPreset.shadowSize);
moonLight.shadow.radius = 2.6;
moonLight.shadow.bias = -0.0005;
moonLight.shadow.normalBias = 0.035;
moonLight.shadow.camera.left = -48;
moonLight.shadow.camera.right = 48;
moonLight.shadow.camera.top = 48;
moonLight.shadow.camera.bottom = -48;
moonLight.shadow.camera.near = 10;
moonLight.shadow.camera.far = 155;
moonLight.shadow.camera.updateProjectionMatrix();
scene.add(moonLight);
scene.add(new THREE.HemisphereLight(0x1f3364, 0x080a14, 0.52));
const warmLights = [];
[[0.3, 2.4], [2.3, 4.4], [4.4, 6.4], [1.4, 8.6], [3.5, 1.5], [5.6, 5.0]].forEach(([a, y]) => {
  const R = treeRadius(y) + 1.15; const l = new THREE.PointLight(0xffa85c, 0, 7.2, 2); l.position.set(Math.cos(a) * R, y, Math.sin(a) * R); scene.add(l); warmLights.push(l);
});
// Pulled clear of lower silver baubles (was 0.204 units from bauble!) so gift boxes illuminate softly without white blowout
const giftLight = new THREE.PointLight(0xffae6a, 0, 12, 2); giftLight.position.set(0, 1.35, 6.2); scene.add(giftLight);
const giftLight2 = new THREE.PointLight(0xffae6a, 0, 12, 2); giftLight2.position.set(0, 1.35, -6.2); scene.add(giftLight2);
const NIGHT_MOON_COL = new THREE.Color(0x9fbaff);
const DAWN_SUN_COL = new THREE.Color(0xffd2b0);
const WINTER_NIGHT_RIM = new THREE.Color(0.50, 0.62, 0.92);
const WINTER_DAWN_RIM = new THREE.Color(0.98, 0.72, 0.56);
const winterRimTmp = new THREE.Color();
// Warm front-low Palace Accent SpotLight (outdoors only; subtle tree silhouette & portico depth without stone blowout)
const palaceSpot = new THREE.SpotLight(0xffd29a, 0, 92, 0.46, 0.72, 1.15);
palaceSpot.position.set(0, 2.6, 15.5);
palaceSpot.target.position.set(0, 11.5, -36.0);
palaceSpot.castShadow = true;
const initSpotShadowSize = Math.max(512, Math.min(1024, Math.round(currentQualityPreset.shadowSize * 0.5)));
palaceSpot.shadow.mapSize.set(initSpotShadowSize, initSpotShadowSize);
palaceSpot.shadow.bias = -0.0005;
palaceSpot.shadow.normalBias = 0.04;
palaceSpot.shadow.camera.near = 6.0;
palaceSpot.shadow.camera.far = 90.0;
palaceSpot.shadow.radius = 2.4;
scene.add(palaceSpot);
scene.add(palaceSpot.target);
const brazierLights = [[-6.85, 2.05, 11.40], [6.38, 2.05, 12.01]].map((p) => {
  const l = new THREE.PointLight(0xff7220, 4.2, 11.5, 2); l.position.set(...p); scene.add(l); return l;
});
// Repositioned clear of archway pillar snow cap (was 0.40u!) and stall stripe awnings (was 0.35u/0.57u!)
const villageLightSpecs = [
  { pos: [-13.5, 5.0, -14.0], maxI: 4.8 },
  { pos: [13.8, 4.2, -7.8],   maxI: 4.8 },
  { pos: [-8.57, 4.0, -1.04], maxI: 3.2 },
  { pos: [10.55, 4.05, 3.24], maxI: 3.8 },
  { pos: [-10.18, 4.05, 6.59], maxI: 3.8 },
];
const villageLights = villageLightSpecs.map((sp) => {
  const l = new THREE.PointLight(0xffa452, 0, 13.5, 2); l.position.set(...sp.pos); scene.add(l); return l;
});

// ---------------------------------------------------------------- textures & scene builders (Contract init order)
const textures = loadAllTextures();
const palaceTextures = createPalaceTextures();
const S = { intro: -1, gal: 0, heart: 0, galT: 0, heartT: 0, viewRot: 0, time: 0, chase: 0, ledBoost: 0, treeGlow: 0, focusK: 0, bulbA: [1, 0.62, 0.24] };
const shared = { uTime: { value: 0 }, uIntro: { value: -1 }, uGal: { value: 0 }, uHeart: { value: 0 }, uViewRot: { value: 0 },
  uBulbA: { value: new THREE.Color() }, uBulbB: { value: new THREE.Color() }, uNeedle: { value: new THREE.Color() }, uSpark: { value: new THREE.Color() }, uAccent: { value: new THREE.Color() } };

const iceRefl = createIceReflection(renderer, {
  scale: currentQualityPreset.reflScale,
  stride: currentQualityPreset.reflStride,
});
const groundContact = createGroundContact();
function wrapSceneNodes(name, startIdx, filterFn = null) {
  const wrapper = new THREE.Group();
  wrapper.name = name;
  const added = scene.children.slice(startIdx);
  for (const node of added) {
    if (!filterFn || filterFn(node)) wrapper.add(node);
  }
  scene.add(wrapper);
  return wrapper;
}
const envChildStart = scene.children.length;
const env = buildEnv(scene, textures, { reflectionUniforms: iceRefl.uniforms, contactUniforms: groundContact.uniforms });
const envAdded = scene.children.slice(envChildStart);
const envSkyLayer = new THREE.Group();
envSkyLayer.name = 'IndoorCull_EnvSky';
const envTerrainLayer = new THREE.Group();
envTerrainLayer.name = 'IndoorCull_EnvTerrain';
for (const node of envAdded) {
  if (node.renderOrder === -10 || node.name === 'Winter Constellation Filigree') envSkyLayer.add(node);
  else envTerrainLayer.add(node);
}
scene.add(envSkyLayer);
scene.add(envTerrainLayer);
const grandHorizon = buildGrandHorizon(scene, fogUniforms);
const treeChildStart = scene.children.length;
const tree = buildTree(scene, shared, Number(params.get('density') || 1));
const treeLayer = wrapSceneNodes('IndoorCull_Tree', treeChildStart);
const decoChildStart = scene.children.length;
const deco = buildDeco(scene, textures);
const decoLayer = wrapSceneNodes('IndoorCull_Deco', decoChildStart);
const ledSys = createLedSystem();
const archChildStart = scene.children.length;
const arch = buildArchitecture(scene, textures, ledSys);
const archAdded = scene.children.slice(archChildStart);
const archLayer = wrapSceneNodes('IndoorCull_Arch', archChildStart);
const palace = buildPalace(scene, textures, ledSys, palaceTextures);
const palaceMoat = buildPalaceMoat(scene, palaceTextures, { reflectionUniforms: iceRefl.uniforms });
const palaceDecor = buildPalaceDecor(scene, palaceTextures);
const palaceInteriors = buildPalaceInteriors(scene, palaceTextures);
const chapelInterior = buildChapelInterior(scene, arch.cathedralPos, arch.cathedralYaw ?? 0.60, palaceTextures);
const observatory = buildObservatory(scene, palaceTextures);
const clocktowerInterior = buildClocktowerInterior(scene, palaceTextures);
const treasuryInterior = buildTreasuryInterior(scene, palaceTextures);
const ALL_ROOMS = {
  ...PALACE_ROOMS,
  ...(chapelInterior.room ? { [chapelInterior.room.id || 'chapel']: chapelInterior.room } : {}),
  ...(observatory.room ? { [observatory.room.id || 'observatory']: observatory.room } : {}),
  clocktower: CLOCKTOWER_ROOM,
  treasury: TREASURY_ROOM,
};
// Subterranean vault shell (slightly wider than walkBounds) beneath the Ballroom; strictly below y = 0 ground.
const TREASURY_BOX = { minX: -7.2, maxX: 7.2, minY: -6.15, maxY: -1.6, minZ: -46.8, maxZ: -37.2 };
const royalGardens = buildRoyalGardens(scene);
const royalLife = buildRoyalLife(scene);
const royalGateway = buildRoyalGateway(scene, palaceTextures);
const royalCanopy = buildRoyalCanopy(scene, palaceTextures);
const alpineWaterfall = buildAlpineWaterfall(scene);
const propsChildStart = scene.children.length;
const props = buildProps(scene, ledSys);
const propsAdded = scene.children.slice(propsChildStart);
const propsLayer = wrapSceneNodes('IndoorCull_Props', propsChildStart);
const wonders = buildWonders(scene, ledSys);
const skating = buildSkaters(scene);
const marketCraft = buildMarketCraft(scene, {
  chaletSites: arch.chaletSites,
  stalls: arch.stallsMeta,
  chimneyPositions: palace.chimneyPositions,
});
const skyMagic = buildSkyMagic(scene, fogUniforms);
const plazaArt = buildPlazaArt(scene);
const villageDetail = buildVillageDetail(scene, {
  chaletSites: arch.chaletSites,
  cathedralPos: arch.cathedralPos,
  stalls: arch.stallsMeta,
  entrancePos: arch.entrancePos,
});
const stainedLight = buildStainedLight(scene, textures, arch.cathedralPos);
const cardsChildStart = scene.children.length;
const cardsSys = buildCards(scene, textures, PURE || params.has('manual'));
const cardsLayer = wrapSceneNodes('IndoorCull_Cards', cardsChildStart);
const fxChildStart = scene.children.length;
const fx = buildFx(scene, textures);
const santa = fx.santaSleigh;
const fxAdded = scene.children.slice(fxChildStart);
const santaLayer = new THREE.Group();
santaLayer.name = 'IndoorCull_Santa';
const fxLayer = new THREE.Group();
fxLayer.name = 'IndoorCull_Fx';
for (const node of fxAdded) {
  if (node === santa.root || node.name === 'Santa stardust wake ribbon') santaLayer.add(node);
  else fxLayer.add(node);
}
scene.add(fxLayer);
scene.add(santaLayer);
const easter = buildEasterEggs(scene);
const audio = createAudioSystem(PURE || params.has('manual') || params.has('silent'));
const gestureOrchestra = createGestureOrchestra({
  getAudioContext: audio.getContext,
  getOutputBus: audio.getSfxBus,
  isMuted: audio.isMuted,
});
const fireworksStudio = createFireworksStudio({
  fx, audio,
  onToast: (msg) => { if (!PURE && !directorMode) showToast(msg); },
});
let showWishInProgress = false;
let postcardWish = '';
const wishRitual = createWishRitual(scene, {
  // Personal wish stars pulse in the PalaceSkyStars shader (3 soft breaths) whenever they are recalled.
  onPulseStar: (starIdx, now) => env.pulseWishStar?.(starIdx, Number.isFinite(now) ? now : S.time),
  onLaunch: (txt, style, { isUserWish }) => {
    // Capture the personal wish even if exported before the lantern becomes a star.
    if (isUserWish) postcardWish = txt;
    storybook.addWishRecord(txt, style);
    audio.play('golden_bell', 0.42);
    audio.play('shimmer_long', 0.36, 0.03, 0.12);
    if (showWishInProgress) return;
    discover('lanterns');
    if (!PURE && !directorMode) showToast(`🏮 祈愿天灯「${txt}」正携着星光缓缓升空！`, 3200);
  },
});
marketCraft.group?.addEventListener?.('clink', () => audio.play('ding_hi', 0.32, 0.04));

// Enable real dynamic PCF soft shadows on opaque MeshStandardMaterial meshes across courtyard modules
function enableOpaqueShadows(root) {
  if (!root || !root.visible) return;
  if (root.isMesh && !root.isPoints && !root.isLine) {
    const mats = Array.isArray(root.material) ? root.material : [root.material];
    const allOpaqueStandard = mats.length > 0 && mats.every(
      (m) =>
        m &&
        m.isMeshStandardMaterial &&
        !m.transparent &&
        m.opacity >= 0.99 &&
        m.blending !== THREE.AdditiveBlending &&
        m.visible !== false
    );
    if (allOpaqueStandard) {
      if (!root.userData?.noCastShadow) root.castShadow = true;
      root.receiveShadow = true;
    }
  }
  if (root.children && root.children.length) {
    for (let i = 0; i < root.children.length; i++) {
      enableOpaqueShadows(root.children[i]);
    }
  }
}
for (const root of [...archAdded, ...propsAdded, wonders.group, plazaArt.group, skating.group]) {
  enableOpaqueShadows(root);
}

// r187 honors non-default shadow camera layers. Keep layer 0 for viewing and picking.
const MOON_CAST_LAYER = 1;
const SPOT_CAST_LAYER = 2;
const excludedSpotCasters = new Set([
  'Gateway_ParkTrees', 'Moat_limestone', 'Moat_marbleTrim', 'Moat_gildedBronze', 'Moat_wroughtIron', 'Moat_snow',
]);
scene.traverse((obj) => {
  if (!obj.isMesh && !obj.isPoints) return;
  obj.layers.enable(MOON_CAST_LAYER);
  obj.layers.enable(SPOT_CAST_LAYER);
  if (excludedSpotCasters.has(obj.name)) obj.layers.disable(SPOT_CAST_LAYER);
});
tree.needles.layers.disable(MOON_CAST_LAYER);
moonLight.shadow.camera.layers.set(MOON_CAST_LAYER);
palaceSpot.shadow.camera.layers.set(SPOT_CAST_LAYER);

const allPools = [...arch.pools, ...(palace.pools || []), ...(palaceMoat.pools || []), ...(palaceDecor.pools || []), ...(royalGardens.pools || []), ...(royalLife.pools || []), ...(royalGateway.pools || []), ...(royalCanopy.pools || []), ...(alpineWaterfall.pools || []), ...props.pools, ...(wonders.pools || []), ...(skating.pools || []), ...(plazaArt.pools || [])];
const scheduled = []; // deterministic simulation-time callbacks (works both live & headless)

// Subterranean Treasury occlusion audit: any outdoor mesh (foundations, plinths, skirts) whose world bounds dip
// into the vault shell below y = -1.6 is hidden while the camera stands inside the vault. palace.group is
// handled separately; the treasury group itself and planet-scale shells (sky, ground ring) are skipped.
const vaultOccluders = [];
{
  const vb = new THREE.Box3(
    new THREE.Vector3(TREASURY_BOX.minX, TREASURY_BOX.minY, TREASURY_BOX.minZ),
    new THREE.Vector3(TREASURY_BOX.maxX, TREASURY_BOX.maxY, TREASURY_BOX.maxZ)
  );
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  const skipRoots = new Set([treasuryInterior.group, palace.group]);
  scene.updateMatrixWorld(true);
  const visit = (o) => {
    if (skipRoots.has(o)) return;
    if ((o.isMesh || o.isPoints) && o.geometry?.attributes?.position) {
      if (o.isInstancedMesh) { o.computeBoundingBox(); box.copy(o.boundingBox); }
      else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox); }
      box.applyMatrix4(o.matrixWorld);
      box.getSize(size);
      if (box.intersectsBox(vb) && Math.max(size.x, size.y, size.z) < 200) vaultOccluders.push(o);
    }
    for (const c of o.children) visit(c);
  };
  visit(scene);
}
let vaultOccludersShown = true;
function setVaultOccluders(show) {
  if (show === vaultOccludersShown) return;
  vaultOccludersShown = show;
  for (const o of vaultOccluders) {
    if (!show) { o.userData.vaultPrevVisible = o.visible; o.visible = false; }
    else { o.visible = o.userData.vaultPrevVisible ?? true; }
  }
}

// Per-room indoor occlusion culling:
// - Never mutates dynamic child visibility flags (santa.root.visible, crownDustPoints.visible, cards, etc.)
//   because dynamic modules are gated through dedicated identity wrapper groups.
// - Restores 100% of outdoor layers whenever effectiveRoomId === null, while keeping enclosed interiors
//   (clocktowerInterior, treasuryInterior, and door-closed chapelInterior) hidden outdoors and compacting
//   opaque palaceInteriors wings (ballroom/salon) when their doors are shut.
const OCCLUSION_LAYERS = [
  envTerrainLayer,
  grandHorizon.group,
  skyMagic.group,
  treeLayer,
  decoLayer,
  archLayer,
  palace.group,
  palaceMoat.group,
  palaceDecor.group,
  palaceInteriors.group,
  observatory.group,
  royalGardens.group,
  royalLife.group,
  royalGateway.group,
  royalCanopy.group,
  alpineWaterfall.group,
  propsLayer,
  wonders.group,
  skating.group,
  marketCraft.group,
  plazaArt.group,
  villageDetail.group,
  stainedLight.group,
  cardsLayer,
  fxLayer,
  santaLayer,
  easter.root,
  wishRitual.group,
].filter(Boolean);

const INDOOR_KEEP_BY_ROOM = {
  // Completely enclosed rooms: keep only sky dome (envSkyLayer) + own interior group
  clocktower: new Set(),
  treasury: new Set(),
  chapel: new Set(),
  // Ground-floor palace wings: preserve crystal glass forest/mountain vistas & palace shell
  ballroom: new Set([
    envTerrainLayer, grandHorizon.group, skyMagic.group,
    palace.group, palaceInteriors.group, treeLayer, decoLayer, fxLayer, wishRitual.group,
  ]),
  conservatory: new Set([
    envTerrainLayer, grandHorizon.group, skyMagic.group,
    palace.group, palaceInteriors.group, treeLayer, decoLayer, fxLayer, wishRitual.group,
  ]),
  salon: new Set([
    envTerrainLayer, grandHorizon.group, skyMagic.group,
    palace.group, palaceInteriors.group, treeLayer, decoLayer, fxLayer, wishRitual.group,
  ]),
  // 29m panoramic dome observatory: preserve full 360° horizon, tree star, gateway, skyline & palace roof
  observatory: new Set([
    envTerrainLayer, grandHorizon.group, skyMagic.group, alpineWaterfall.group,
    palace.group, treeLayer, decoLayer, observatory.group, fxLayer, wishRitual.group,
    royalGateway.group, archLayer,
  ]),
};

const ARCH_OBS_KEEP = new Set([
  arch.cathedral?.g,
  arch.ferris?.g,
  arch.castle?.g,
  arch.carousel?.g,
].filter(Boolean));
const archRootChildren = (archAdded[0]?.children || []).filter((c) => c && c.isObject3D);

let currentCullingRoom = null;
let iceReflActive = true;
let currentHiddenCount = 0;

const DOOR_ROOM_IDS = ['ballroom', 'conservatory', 'salon', 'chapel'];
const roomDoorHoldUntil = {
  ballroom: -Infinity,
  conservatory: -Infinity,
  salon: -Infinity,
  chapel: -Infinity,
};
const openDoorsTmp = new Set();

function getOpenDoorRooms(effectiveId, physicalId) {
  openDoorsTmp.clear();
  const now = S.time;
  if (activeRoom) openDoorsTmp.add(activeRoom);
  if (effectiveId) openDoorsTmp.add(effectiveId);
  if (physicalId) openDoorsTmp.add(physicalId);
  if (tourDoorRoom) openDoorsTmp.add(tourDoorRoom);
  if (tourInsideRoom) openDoorsTmp.add(tourInsideRoom);
  if (walker?.isActive?.() && walkerNearDoorCache) openDoorsTmp.add(walkerNearDoorCache);
  for (let i = 0; i < DOOR_ROOM_IDS.length; i++) {
    const id = DOOR_ROOM_IDS[i];
    if (now <= roomDoorHoldUntil[id]) openDoorsTmp.add(id);
  }
  return openDoorsTmp;
}

function applyIndoorOcclusion(roomId, effectiveId = roomId, physicalId = detectRoomAtPos(camera.position)) {
  const activeCullRoom = roomId && Object.prototype.hasOwnProperty.call(INDOOR_KEEP_BY_ROOM, roomId) ? roomId : null;
  if (activeCullRoom !== lastShadowRoomId) {
    lastShadowRoomId = activeCullRoom;
    markShadowsDirty();
  }
  currentCullingRoom = activeCullRoom;
  envSkyLayer.visible = true;

  const openDoors = getOpenDoorRooms(effectiveId, physicalId);
  const inClocktower = physicalId === 'clocktower' || effectiveId === 'clocktower' || activeCullRoom === 'clocktower';
  const inTreasury = physicalId === 'treasury' || effectiveId === 'treasury' || activeCullRoom === 'treasury';
  const inChapel = physicalId === 'chapel' || effectiveId === 'chapel' || activeCullRoom === 'chapel';
  clocktowerInterior.group.visible = inClocktower;
  treasuryInterior.group.visible = inTreasury;
  // Exterior Gothic rose window & lancets live in architecture.js; hide interior sanctuary outdoors while oak doors are closed.
  chapelInterior.group.visible = inChapel || (!activeCullRoom && openDoors.has('chapel'));

  let hidden = 0;
  if (!activeCullRoom) {
    for (let i = 0; i < OCCLUSION_LAYERS.length; i++) {
      const layer = OCCLUSION_LAYERS[i];
      if (layer === palace.group) {
        const showPalace = !inClocktower && !inTreasury;
        layer.visible = showPalace;
        if (!showPalace) hidden++;
      } else {
        layer.visible = true;
      }
    }
    for (let i = 0; i < archRootChildren.length; i++) archRootChildren[i].visible = true;
    palaceInteriors.setRoomVisibility?.(null, openDoors);
  } else {
    const keepSet = INDOOR_KEEP_BY_ROOM[activeCullRoom];
    for (let i = 0; i < OCCLUSION_LAYERS.length; i++) {
      const layer = OCCLUSION_LAYERS[i];
      const keep = keepSet.has(layer) || (layer === cardsLayer && !!focused);
      layer.visible = keep;
      if (!keep) hidden++;
    }
    const subCullArch = activeCullRoom === 'observatory';
    for (let i = 0; i < archRootChildren.length; i++) {
      const child = archRootChildren[i];
      const keepChild = !subCullArch || ARCH_OBS_KEEP.has(child);
      child.visible = keepChild;
      if (subCullArch && !keepChild) hidden++;
    }
    if (activeCullRoom === 'ballroom' || activeCullRoom === 'conservatory' || activeCullRoom === 'salon') {
      palaceInteriors.setRoomVisibility?.(activeCullRoom);
    } else {
      palaceInteriors.setRoomVisibility?.(null, null);
    }
  }
  currentHiddenCount = hidden;
}

// Register independent reflection proxies & bake static ground contact occlusion map
for (const mod of [grandHorizon, tree, deco, arch, palace, palaceMoat, palaceDecor, royalGardens, royalLife, royalGateway, royalCanopy, alpineWaterfall, props, wonders, skating, marketCraft, skyMagic, plazaArt]) {
  if (mod.reflectionProxies) {
    for (const obj of mod.reflectionProxies) iceRefl.addProxy(obj);
  }
  if (mod.contactStatic?.length) groundContact.addStatic(mod.contactStatic);
}
if (villageDetail.contactStatic?.length) groundContact.addStatic(villageDetail.contactStatic);
groundContact.bake();

// Pre-assembled reusable dynamic contact footprints list (18 deco + 7 props + 2 skaters + 1 walker avatar = 28 <= 28 slots)
const avatarFootprint = {
  type: 'ellipse',
  x: 0,
  z: 15.2,
  rx: 0.42,
  rz: 0.38,
  yaw: 0,
  strength: 0.56,
  softness: 0.30,
  height: 0,
  visible: false,
};
const dynamicFootprints = [
  ...(deco.contactDynamic || []),
  ...(props.contactDynamic || []),
  ...(skating.contactDynamic || []),
  avatarFootprint,
];

let themeIdx = 0;
let treeDressIdx = 0;
const TREE_DRESS_NAMES = ['经典绿金冷杉', '初雪银霜冷杉', '玫瑰金高定冷杉'];
let lastHorizonDawnTheme = 0;
const cur = JSON.parse(JSON.stringify(THEMES[0]));
cur.focusK = 0;
function applyThemeInstant() {
  shared.uBulbA.value.setRGB(...cur.bulbA); shared.uBulbB.value.setRGB(...cur.bulbB);
  shared.uNeedle.value.setRGB(...cur.needle); shared.uSpark.value.setRGB(...cur.spark); shared.uAccent.value.setRGB(...cur.accent);
}
deco.setTheme(THEMES[0], 1); applyThemeInstant();
grandHorizon.setDawnFactor?.(themeIdx === 4 ? 1.0 : 0.0);

// ---------------------------------------------------------------- next-gen post-processing (N8AO + Mipmap Bloom + AgX + SMAA)
const postPipeline = createPostPipeline(renderer, scene, camera, {
  width: innerWidth,
  height: innerHeight,
  dpr: activeDpr,
  n8ao: currentQualityPreset.n8ao,
  smaa: currentQualityPreset.smaa,
});

// ---------------------------------------------------------------- UI & interactions
const $ = (id) => document.getElementById(id);
let focused = null;
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const cursor = { active: false, ndc: [0, 0], aspect: 1, dt: 0.016, lastMove: -10 };
let lastInteract = 0;
let tourStart = 0;
let tourDoorRoom = null;
let tourInsideRoom = null;
let activeRoom = null;
let lastIndoorAcoustic = false;
let snowLevel = env.snowU.uAmt.value;
let auroraBoost = 0;
let studio = null;
const walkKeys = new Set();
const WALK_KEY_SET = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
const tourSys = createPalaceTour(ALL_ROOMS, treeRadius);
const tourPosTmp = new THREE.Vector3();
const tourTgtTmp = new THREE.Vector3();
const walkFwdTmp = new THREE.Vector3();
const walkRightTmp = new THREE.Vector3();
const walkMoveTmp = new THREE.Vector3();
const walkNextTmp = new THREE.Vector3();
const walkPosTmp = new THREE.Vector3();
const walkTgtTmp = new THREE.Vector3();

controls.addEventListener('controlstart', () => { lastInteract = S.time; });
canvas.addEventListener('wheel', () => {
  lastInteract = S.time;
  if (walker?.isActive?.()) return;
  if (S.intro >= 0) cancelIntroReveal();
  if (grandShowcase?.isActive?.()) stopGrandShowcase({ keepRoom: true });
}, { passive: true });

function detectRoomAtPos(p) {
  const tb = TREASURY_BOX;
  if (p.x >= tb.minX && p.x <= tb.maxX && p.y >= tb.minY && p.y <= tb.maxY && p.z >= tb.minZ && p.z <= tb.maxZ) return 'treasury';
  const b = CLOCKTOWER_ROOM.walkBounds;
  if (p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY && p.z >= b.minZ && p.z <= b.maxZ) return 'clocktower';
  if (p.z < -35.5 && p.z > -52.0 && Math.abs(p.x) < 18.5 && p.y < 12.5) return 'ballroom';
  if (p.x < -29.5 && p.x > -45.0 && p.z > -12.0 && p.z < 8.0 && p.y < 9.5) return 'conservatory';
  if (p.x > 29.5 && p.x < 45.0 && p.z > -12.0 && p.z < 8.0 && p.y < 9.0) return 'salon';
  if (chapelInterior?.containsPos?.(p)) return 'chapel';
  const obsC = observatory?.room?.center;
  if (obsC && p.y >= obsC[1] - 0.5 && p.y <= obsC[1] + 8.5 && Math.hypot(p.x - obsC[0], p.z - obsC[2]) <= 5.8) return 'observatory';
  return null;
}

// Subterranean vault portal: fade through black instead of gliding the camera through the y = 0 ground slab.
let portalFade = null;
const PORTAL_HALF = 0.32;
function applyPortalFade(a) {
  const f = document.getElementById('fade');
  if (f) f.style.opacity = String(clamp(a));
}
function cancelPortalFade() {
  if (!portalFade) return;
  portalFade = null;
  applyPortalFade(0);
}
function startPortalFade(onMid) {
  portalFade = { t0: S.time, tMid: S.time + PORTAL_HALF, t1: S.time + PORTAL_HALF * 2 + 0.12, onMid, midDone: false };
}
function updatePortalFade(t) {
  const pf = portalFade;
  if (!pf) return;
  if (!pf.midDone && t >= pf.tMid) {
    pf.midDone = true;
    try { pf.onMid?.(); } catch (err) { console.error(err); }
  }
  if (portalFade !== pf) return;
  applyPortalFade(t < pf.tMid ? smooth(pf.t0, pf.tMid, t) : 1 - smooth(pf.tMid + 0.12, pf.t1, t));
  if (t >= pf.t1) { portalFade = null; applyPortalFade(0); }
}
// Instantly seat the camera at a pose (used at the black midpoint of the vault portal fade).
function placeCameraAt(pos, tgt, roomId) {
  camGlide = null;
  camera.fov = roomId ? 54 : 42;
  camera.updateProjectionMatrix();
  camera.position.copy(pos);
  camera.lookAt(tgt);
  syncControlsFromCamera(tgt);
  syncInstantLighting(roomId);
  postPipeline.setIndoorMix(roomId ? 1.0 : 0.0, 0);
}

function openRoomDoor(roomId, t) {
  if (!roomId) return;
  const now = Number.isFinite(t) ? t : S.time;
  if (roomId === 'chapel') {
    arch.cathedral?.openDoor?.(now);
    roomDoorHoldUntil.chapel = Math.max(roomDoorHoldUntil.chapel, now + 7.5);
    markShadowsDirty();
  } else if (roomId === 'ballroom' || roomId === 'conservatory' || roomId === 'salon') {
    palace.openDoor?.(roomId, now);
    roomDoorHoldUntil[roomId] = Math.max(roomDoorHoldUntil[roomId], now + 7.0);
    markShadowsDirty();
  }
}

function syncActiveRoomDoors(roomId, instant = false) {
  clocktowerInterior.setActiveRoom(roomId);
  treasuryInterior.setActiveRoom?.(roomId);
  const palaceRoom = (roomId === 'ballroom' || roomId === 'conservatory' || roomId === 'salon') ? roomId : null;
  palace.setActiveRoom?.(palaceRoom);
  arch.cathedral?.setDoorOpen?.(roomId === 'chapel', instant);
  if (instant) {
    for (let i = 0; i < DOOR_ROOM_IDS.length; i++) {
      const id = DOOR_ROOM_IDS[i];
      if (id !== roomId) roomDoorHoldUntil[id] = -Infinity;
    }
  }
  markShadowsDirty();
}

function clampRoomPos(roomId, pos) {
  if (roomId === 'chapel' && chapelInterior?.clampPos) {
    const res = chapelInterior.clampPos(pos);
    if (res && res !== pos) pos.copy(res);
    return pos;
  }
  if (roomId === 'observatory' && observatory?.clampPos) {
    const res = observatory.clampPos(pos);
    if (res && res !== pos) pos.copy(res);
    return pos;
  }
  const b = ALL_ROOMS[roomId]?.walkBounds;
  if (b) {
    pos.x = clamp(pos.x, b.minX, b.maxX);
    pos.y = clamp(pos.y, b.minY, b.maxY);
    pos.z = clamp(pos.z, b.minZ, b.maxZ);
  }
  return pos;
}

function applyRoomControls(roomId) {
  if (roomId) {
    controls.minDistance = 0.6;
    controls.maxDistance = 10.5;
    controls.maxPolarAngle = roomId === 'observatory' ? Math.PI * 0.66 : Math.PI * 0.62;
    controls.minPolarAngle = 0.18;
    controls.azimuthRotateSpeed = 0.55;
    controls.polarRotateSpeed = 0.55;
    controls.dollySpeed = 0.75;
  } else {
    controls.minDistance = 4.5;
    controls.maxDistance = 96;
    controls.maxPolarAngle = Math.PI * 0.565;
    controls.minPolarAngle = 0.12;
    controls.azimuthRotateSpeed = 0.6;
    controls.polarRotateSpeed = 0.6;
    controls.dollySpeed = 0.85;
  }
}

function syncRoomUI() {
  document.body.classList.toggle('in-room', !!activeRoom);
  const badge = $('roomBadge');
  if (badge && activeRoom && ALL_ROOMS[activeRoom]) {
    const r = ALL_ROOMS[activeRoom];
    badge.textContent = `${r.icon} ${r.name}`;
  }
  document.querySelectorAll('#roomBar [data-room]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.room === activeRoom);
  });
  syncButtons();
  studio?.sync();
}

// ---------------------------------------------------------------- toast & egg discovery tracker
let toastTimer = null;
function showToast(msg, ms = 2700) {
  if (PURE) return;
  const el = $('toast'); if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

const EGGS = [
  { id: 'santa',     icon: '🪂', title: '圣诞老人空投礼盒', hint: '召唤并点击夜空中的圣诞老人雪橇（支持自定义上传 3D 礼物）' },
  { id: 'gifts',     icon: '🎁', title: '树下盲盒惊喜',     hint: '点击圣诞树底部的任意礼物盒，开出 4 种立体小物' },
  { id: 'ice',       icon: '❄️', title: '冰面霜花法阵',     hint: '点击圣诞树周围深蓝镜面溜冰场的任意位置' },
  { id: 'moon',      icon: '🌙', title: '满月双晕流星雨',   hint: '点击夜空中高悬的那轮满月' },
  { id: 'cathedral', icon: '🔔', title: '教堂钟声全镇共鸣', hint: '点击左侧哥特教堂钟楼，看金色声波扫亮木屋窗灯' },
  { id: 'ferris',    icon: '🎡', title: '摩天轮彩虹跑马灯', hint: '点击右后方发光摩天轮，触发 16 轿厢追光加速' },
  { id: 'castle',    icon: '🏰', title: '山顶城堡皇家烟花', hint: '点击右上角远处雪山之巅的童话城堡' },
  { id: 'reindeer',  icon: '🦌', title: '发光驯鹿极光跃动', hint: '点击广场雪地上的 LED 发光驯鹿雕塑' },
  { id: 'village',   icon: '🚂', title: '小镇活体道具互动', hint: '点击小火车、雪人、篝火盆、胡桃夹子、木马、集市摊位或街角高脚桌' },
  { id: 'pyramid',   icon: '🕯️', title: '德式圣诞风车金字塔', hint: '点击广场东侧的三层木雕风车金字塔，加速旋转并洒出烛光星尘' },
  { id: 'skaters',   icon: '⛸️', title: '镜面冰场花样滑冰', hint: '点击任意一位滑冰者，欣赏双人冰上华尔兹' },
  { id: 'plazaArt',  icon: '🦢', title: '雕冰天鹅与复古雪橇', hint: '点击广场西侧晶莹天鹅冰雕亭或东侧复古圣诞马拉雪橇' },
  { id: 'palace',    icon: '🏛', title: '漫步皇家冬宫室内', hint: '点击宫殿/圣殿/穹顶入口、按 1–7 或点「进宫殿」步入七大室内奇观互动' },
  { id: 'cat',       icon: '🐱', title: '书房壁炉呼噜小猫', hint: '步入东翼壁炉书房（按 3），轻点壁炉前绒垫上打盹的冬日橘猫' },
  { id: 'card',      icon: '💌', title: '贺卡翻面与手写祝福', hint: '点开树上或爱心照片墙的卡片，再次点击翻面并改祝福语' },
  { id: 'clock',     icon: '🕰️', title: '皇家天文钟金号手', hint: '点击主宫殿门廊山花上的皇家天文钟，唤醒双金色号手吹响冬夜礼赞' },
  { id: 'organ',     icon: '🎹', title: '宴会厅巴洛克管风琴', hint: '步入冬宫水晶宴会厅（按 1），轻点金色巴洛克管风琴奏响圣夜赞歌' },
  { id: 'choir',     icon: '🎶', title: '哥特圣殿天使圣歌', hint: '步入皇家哥特圣殿（按 4），轻点圣坛旁的合唱谱台聆听天使圣歌' },
  { id: 'orrery',    icon: '🪐', title: '穹顶天文台星盘仪', hint: '步入穹顶星空天文台（按 5），轻点中央黄铜星盘仪触发星辰连珠与流星雨' },
  { id: 'carolers',  icon: '🕯️', title: '维多利亚冬夜报佳音', hint: '点击前院街灯下的维多利亚冬夜报佳音合唱队，欣赏金色音符升腾' },
  { id: 'gateway',   icon: '🏛️', title: '南岸凯旋星门',     hint: '点击南岸护城河桥头的巴洛克凯旋星门，触发金色星瀑与铜盆礼火' },
  { id: 'gondola',   icon: '⛵', title: '护城河星光贡多拉', hint: '点击护城河东岸巡游的威尼斯星光贡多拉，唤醒西岸莲花水灯涟漪与升空河灯' },
  { id: 'canopy',    icon: '✨', title: '皇家星灯天幕',     hint: '点击庭院外侧四座金色方尖灯柱，点亮环宫星灯天幕与雪花吊灯金色浪潮' },
  { id: 'waterfall', icon: '🌊', title: '高架桥星光冰瀑',   hint: '点击西北雪山石桥下的24米星光冰瀑，触发极光冰涌与钻石水雾' },
  { id: 'carillon', icon: '🕰️', title: '钟楼编钟机械礼赞', hint: '步入皇家天文钟楼机械室（按 6），轻点中央齿轮擒纵器与青铜编钟奏响圣夜编钟' },
  { id: 'faberge', icon: '💎', title: '皇家法贝热彩蛋', hint: '步入主宫地下冰雪宝库（按 7），轻点中央巨型法贝热彩蛋唤醒整座冰晶冬宫' },
];
const foundEggs = new Set();
function renderGuide() {
  const countTxt = `${foundEggs.size}/${EGGS.length}`;
  if ($('eggCount')) $('eggCount').textContent = countTxt;
  if ($('guideProgress')) $('guideProgress').textContent = countTxt;
  const grid = $('eggGrid'); if (!grid) return;
  grid.innerHTML = EGGS.map((e) => {
    const ok = foundEggs.has(e.id);
    return `<div class="egg-card${ok ? ' found' : ''}"><div class="egg-title"><span>${ok ? '✦' : '○'}</span><span>${e.icon} ${e.title}</span></div><div class="egg-hint">${e.hint}</div></div>`;
  }).join('');
}
function discover(id, msgFn = null) {
  if (PURE || directorMode || foundEggs.has(id)) return false;
  const item = EGGS.find((e) => e.id === id);
  if (!item) return false;
  foundEggs.add(id);
  renderGuide();
  if (typeof msgFn === 'function') showToast(msgFn(item, foundEggs.size, EGGS.length), 3800);
  else showToast(`✦ 发现彩蛋：${item.icon} ${item.title} (${foundEggs.size}/${EGGS.length})`);
  return true;
}

// ---------------------------------------------------------------- custom Santa 3D gift queue UI
function formatBytes(b) { return b > 1024 * 1024 ? `${(b / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`; }
function renderGiftQueue(state) {
  const badge = $('giftBadge');
  if (badge) {
    badge.textContent = String(state.items.length);
    badge.classList.toggle('has', state.items.length > 0);
  }
  const inc = $('includeRoseToggle');
  if (inc) inc.checked = state.includeDefaultRose;
  const list = $('giftQueueList'); if (!list) return;
  if (!state.items.length) {
    list.innerHTML = `<div class="q-item"><div class="q-meta"><div class="q-name"><span class="tag">默认</span>香槟水晶永生玫瑰（内置精雕 3D）</div><div class="q-sub">上传你的 .glb / .gltf 模型或图片后，每次点圣诞老人都会按顺序空投它们</div></div><div class="q-btns"><button type="button" class="btn-pill" data-preview="__rose__">试投</button></div></div>`;
    return;
  }
  list.innerHTML = state.items.map((it, idx) => `
    <div class="q-item">
      <div class="q-meta">
        <div class="q-name"><span class="tag">#${idx + 1} · ${it.kind === 'glb' ? '3D GLB' : '图片'}</span>${it.name.replace(/[<>&"]/g, '')}</div>
        <div class="q-sub">${formatBytes(it.size)} · 将在丝绒礼盒开盖时自动居中缩放展示</div>
      </div>
      <div class="q-btns">
        <button type="button" class="btn-pill" data-preview="${it.id}">试投</button>
        <button type="button" class="btn-pill ghost" data-del="${it.id}">删除</button>
      </div>
    </div>`).join('');
}
const customGifts = createCustomGiftStore(renderGiftQueue);
renderGuide();
renderGiftQueue(customGifts.getState());

function startCameraGlide(pos, tgt, dur = 1.4, holdSec = 0) {
  if (directorMode) return;
  startWaypointGlide([{ pos: pos.clone(), tgt: tgt.clone(), dur }], holdSec);
}

// Smooth multi-stage camera glide with C1 interior velocity and optional portal-axis alignment
function startWaypointGlide(stages, holdSec = 0, onDone = null) {
  if (!stages || !stages.length) return;
  const pts = [camera.position.clone(), ...stages.map((s) => s.pos.clone())];
  const tgts = [controls.target.clone(), ...stages.map((s) => s.tgt.clone())];
  const dts = stages.map((s) => Math.max(0.05, s.dur));
  const m = pts.length;
  const pVels = Array.from({ length: m }, () => new THREE.Vector3());
  const tVels = Array.from({ length: m }, () => new THREE.Vector3());
  const vPrev = new THREE.Vector3();
  const vNext = new THREE.Vector3();
  for (let i = 1; i < m - 1; i++) {
    const dtPrev = dts[i - 1];
    const dtNext = dts[i];
    const wPrev = dtNext / (dtPrev + dtNext);
    const wNext = dtPrev / (dtPrev + dtNext);
    vPrev.subVectors(pts[i], pts[i - 1]).divideScalar(dtPrev);
    vNext.subVectors(pts[i + 1], pts[i]).divideScalar(dtNext);
    pVels[i].addScaledVector(vPrev, wPrev * 0.80).addScaledVector(vNext, wNext * 0.80);
    // If this waypoint is a palace doorway, align velocity strictly along the portal axis (prev -> next)
    if (stages[i - 1]?.portalAxis) {
      const axis = stages[i - 1].portalAxis;
      const proj = pVels[i].dot(axis);
      pVels[i].copy(axis).multiplyScalar(proj);
    }
    vPrev.subVectors(tgts[i], tgts[i - 1]).divideScalar(dtPrev);
    vNext.subVectors(tgts[i + 1], tgts[i]).divideScalar(dtNext);
    tVels[i].addScaledVector(vPrev, wPrev * 0.78).addScaledVector(vNext, wNext * 0.78);
  }
  const cum = [0];
  let totalDur = 0;
  for (const d of dts) {
    totalDur += d;
    cum.push(totalDur);
  }
  camGlide = {
    pts, tgts, pVels, tVels, dts, cum,
    start: S.time,
    totalDur,
    end: S.time + totalDur + holdSec,
    onDone,
  };
}

// Appends an outdoor courtyard transition from `fromPos` to `toPos`, automatically curving around the Christmas tree
// whenever the straight chord would pass within 13.5m of (0, 0).
function pushTreeSafeOutdoorStages(stages, fromPos, toPos, toTgt, baseDur = 1.0) {
  const dx = toPos.x - fromPos.x;
  const dz = toPos.z - fromPos.z;
  const lenSq = dx * dx + dz * dz;
  let needsDetour = false;
  if (lenSq > 4) {
    const tProj = clamp(-(fromPos.x * dx + fromPos.z * dz) / lenSq, 0, 1);
    const cx = fromPos.x + dx * tProj;
    const cz = fromPos.z + dz * tProj;
    if (Math.hypot(cx, cz) < 13.5 && Math.min(fromPos.y, toPos.y) < 13.5) {
      needsDetour = true;
    }
  }
  if (needsDetour) {
    const a0 = Math.atan2(fromPos.z, fromPos.x);
    const a1 = Math.atan2(toPos.z, toPos.x);
    let diff = a1 - a0;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    // Choose a clean perimeter arc (r = 22.5m); prefer East/South when nearly antipodal
    const aMid = Math.abs(Math.abs(diff) - Math.PI) < 0.25
      ? (Math.abs(fromPos.z) < 8 ? Math.PI * 0.5 : 0.05)
      : a0 + diff * 0.5;
    const midPos = new THREE.Vector3(Math.cos(aMid) * 22.5, Math.max(4.4, (fromPos.y + toPos.y) * 0.5 + 0.8), Math.sin(aMid) * 22.5);
    const midTgt = new THREE.Vector3(0, 5.4, -8.0).lerp(toTgt, 0.35);
    stages.push({ pos: midPos, tgt: midTgt, dur: baseDur * 0.65 });
    stages.push({ pos: toPos.clone(), tgt: toTgt.clone(), dur: baseDur * 0.60 });
  } else {
    stages.push({ pos: toPos.clone(), tgt: toTgt.clone(), dur: Math.max(0.45, baseDur * 0.75) });
  }
}

// Buttons live in the 6-key #bar or in the #moreDock popover; keep both in sync.
function dockButtons(act) { return document.querySelectorAll(`#bar [data-act="${act}"], #moreDock [data-act="${act}"]`); }
function toggleDockAct(act, on) { dockButtons(act).forEach((el) => el.classList.toggle('on', !!on)); }
function syncButtons() {
  toggleDockAct('galaxy', S.galT > 0.5);
  toggleDockAct('heart', S.heartT > 0.5);
  toggleDockAct('palace', !!activeRoom);
  toggleDockAct('walkMode', !!walker?.isActive?.());
  toggleDockAct('tour', tourActive);
  toggleDockAct('grandShowcase', !!grandShowcase?.isActive?.());
  toggleDockAct('gesture', !!gestureCtrl?.isEnabled?.());
  toggleDockAct('music', audio.isMusicOn());
  toggleDockAct('sfx', audio.isSfxOn());
}

// ---------------------------------------------------------------- #moreDock popover + idle dock fade
let moreDockOpen = false;
const DOCK_IDLE_MS = 4500;
const DOCK_IDLE_OFF = params.has('nodockidle');
let lastUiActivity = performance.now();
let dockIdleOn = false;
let dockIdleCheckAt = 0;
function setMoreDock(open) {
  const next = !!open && !PURE;
  moreDockOpen = next;
  const md = $('moreDock');
  md?.classList.toggle('open', next);
  md?.setAttribute('aria-hidden', next ? 'false' : 'true');
  $('btnMoreDock')?.setAttribute('aria-expanded', next ? 'true' : 'false');
  if (next) noteUiActivity();
  return next;
}
function updateDockIdle(now = performance.now(), force = false) {
  if (!force && now < dockIdleCheckAt) return;
  dockIdleCheckAt = now + 200;
  const bar = $('bar'); if (!bar) return;
  let want = false;
  if (!PURE && !walker?.isActive?.()) {
    if (confessUi) want = true; // soft retreat while the confession owns the frame
    else if (!DOCK_IDLE_OFF && now - lastUiActivity > DOCK_IDLE_MS) {
      want = !moreDockOpen && !studio?.isOpen?.() && !document.body.classList.contains('pre') && !document.querySelector('dialog[open]');
    }
  }
  if (want !== dockIdleOn) { dockIdleOn = want; bar.classList.toggle('dock-idle', want); }
}
function noteUiActivity() {
  lastUiActivity = performance.now();
  if (dockIdleOn) updateDockIdle(lastUiActivity, true);
}

// ---------------------------------------------------------------- Cinema dock retreat + Post-light 5-peak reveal
let showcaseDockHidden = false;
let fabergeDockHiddenUntil = -1;
function syncCinemaDock() {
  const bar = $('bar');
  if (!bar) return;
  const hide = !PURE && (showcaseDockHidden || fabergeDockHiddenUntil > S.time);
  bar.classList.toggle('dock-cinema-hidden', hide);
}

const IS_SKIP_START = params.has('skip');
const AUTO_GESTURE = params.has('gesture') && params.get('gesture') !== '0';
let autoGesturePending = AUTO_GESTURE && !PURE;
let gestureCardIdx = -1;
const CINEMA_HERO_POS = new THREE.Vector3(14.8, 5.25, 22.8);
const CINEMA_HERO_TGT = new THREE.Vector3(1.0, 8.3, -12.0);
let introRevealPending = !IS_SKIP_START && !PURE;
let introRevealStarted = false;
let introRevealGlide = null;
function cancelIntroReveal() {
  introRevealPending = false;
  if (introRevealGlide && camGlide === introRevealGlide) {
    camGlide = null;
    syncControlsFromCamera(compatTarget);
  }
  introRevealGlide = null;
}

function stopGrandShowcase(opts = null) {
  if (!grandShowcase?.isActive?.()) return false;
  const keepRoom = !!(opts && opts.keepRoom);
  const silent = !!(opts && opts.silent);
  grandShowcase.stop('stopped');
  showcaseDockHidden = false;
  fabergeDockHiddenUntil = -1;
  syncCinemaDock();
  if (!keepRoom && activeRoom) {
    const prevId = activeRoom;
    activeRoom = null;
    syncActiveRoomDoors(null, true);
    applyRoomControls(null);
    syncRoomUI();
    placeCameraAt(HERO_POS, HERO_TGT, null);
    if (prevId) openRoomDoor(prevId, S.time);
  } else {
    const curRoom = activeRoom || detectRoomAtPos(camera.position);
    if (curRoom !== activeRoom) {
      activeRoom = curRoom;
      syncActiveRoomDoors(activeRoom, true);
      applyRoomControls(activeRoom);
      syncRoomUI();
    }
    syncControlsFromCamera(compatTarget);
  }
  lastInteract = S.time;
  syncButtons();
  studio?.sync?.();
  if (!silent && !PURE && !directorMode) showToast('已退出七境典藏巡礼');
  return true;
}

// ---------------------------------------------------------------- 「极光加冕 · 告白星河」 cinematic takeover
const CONFESS_POS = new THREE.Vector3(0, 5.5, 30);
const CONFESS_TGT = new THREE.Vector3(0, 14.6, -20);
const CONFESS_FOV = 52;
const CONFESS_GLIDE = 1.15;
const CONFESS_HOLD_UNTIL = 7.2; // camera stays framed (glide + hold) until the gentle 7.5–7.8s exit
const WISH_ECHO = (text) => `✦「${text}」— 你许下的愿望，还在这里。`;
let confessFov = null;       // outdoor FOV override while the confession framing is held
let confessUi = null;        // { glide, opts } while the show owns camera + dock
let confessWasActive = false;
function releaseConfession() {
  if (!confessUi) return;
  if (confessUi.opts) confessUi.opts.__released = true;
  confessUi = null;
  confessFov = null;
  noteUiActivity();
  updateDockIdle(performance.now(), true);
}
// Drag / Esc: hand the camera straight back to the user and bring the dock back.
function takeBackConfessionCamera() {
  if (!confessUi) return false;
  if (camGlide && camGlide === confessUi.glide) {
    camGlide = null;
    syncControlsFromCamera(compatTarget);
  }
  releaseConfession();
  return true;
}
function beginConfession(opts) {
  const t0 = S.time;
  const ownsUi = !PURE && !directorMode && !opts.visualOnly && !opts.fromShowcase;
  const keepCamera = !!opts.keepCamera || !!opts.__released || directorMode;
  const wish = opts.visualOnly ? null : (opts.wishStar !== undefined ? opts.wishStar : (wishRitual.getLatestUserWish?.() || null));
  let glide = null;
  if (!keepCamera) {
    const stages = [];
    pushTreeSafeOutdoorStages(stages, camera.position, CONFESS_POS, CONFESS_TGT, CONFESS_GLIDE / 0.75);
    const total = stages.reduce((s, st) => s + st.dur, 0);
    startWaypointGlide(stages, Math.max(0, CONFESS_HOLD_UNTIL - total));
    glide = camGlide;
    confessFov = CONFESS_FOV;
  }
  confessUi = ownsUi && !opts.__released ? { glide, opts } : null;
  updateDockIdle(performance.now(), true);
  palaceDecor.triggerAngelResonance?.(t0);
  return fireworksStudio.launchHeartVolley(cur, {
    wishStar: wish || undefined,
    silent: !!opts.silent,
    now: t0,
    onWishEmber: () => {
      if (!wish) return;
      // fx.launchWishEmber flight is 1.55s: let the star breathe as the ember arrives.
      scheduled.push({
        t: S.time + 1.5,
        fn: () => {
          if (Number.isFinite(wish.starIdx)) env.pulseWishStar?.(wish.starIdx, S.time);
          if (!PURE && !directorMode && wish.text) showToast(WISH_ECHO(wish.text), 3800);
        },
      });
    },
  });
}
function cameraAzimuth() { return Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z); }
const CASTLE_PAL = [[1.0, 0.84, 0.42], [0.80, 0.54, 1.0], [1.0, 0.45, 0.65], [0.68, 0.90, 1.0]];
const FIREWORK_CYCLE = ['classic', 'chrysanthemum', 'crown', 'heart', 'starburst'];
let fireworkCycleIdx = 0;
function exitWalkerForCameraMode() {
  if (walker?.isActive?.()) walker.exit({ silent: true });
}
const actions = {
  light() { if (S.intro < 0) { S.intro = 0; introShadowFinalized = false; markShadowsDirty(); document.body.classList.remove('pre'); audio.cue.light(); syncButtons(); } },
  walkMode(force, opts = null) {
    if (!walker) return false;
    const curOn = walker.isActive();
    const want = force === undefined ? !curOn : !!force;
    if (!want) {
      if (curOn) walker.exit(opts || undefined);
      return false;
    }
    if (curOn) return true;
    if (S.intro < 0) { actions.light(); S.intro = 12; }
    else if (S.intro < I.full) { S.intro = 12; }
    cancelIntroReveal();
    if (grandShowcase?.isActive?.()) stopGrandShowcase({ keepRoom: true, silent: true });
    showDirector.stop();
    releaseConfession();
    studio?.close?.();
    setMoreDock(false);
    directorMode = false;
    if (tourActive) {
      tourActive = false;
      tourDoorRoom = null;
      tourInsideRoom = null;
    }
    camGlide = null;
    cancelPortalFade();
    walkKeys.clear();
    if (focused) actions.unfocus();
    if (S.galT > 0 || S.heartT > 0) { S.galT = 0; S.heartT = 0; }
    fabergeDockHiddenUntil = -1;
    syncCinemaDock();
    controls.enabled = false;
    lastInteract = S.time;

    const startRoom = activeRoom && ALL_ROOMS[activeRoom] ? activeRoom : null;
    const enterOpts = { roomId: startRoom, ...(opts || {}) };
    walker.enter(enterOpts);
    syncActiveRoomDoors(startRoom, true);
    syncRoomUI();
    syncButtons();
    studio?.sync?.();
    return true;
  },
  replay() {
    exitWalkerForCameraMode();
    cancelIntroReveal();
    stopGrandShowcase({ keepRoom: true, silent: true });
    showDirector.stop();
    camGlide = null; S.intro = 0; S.galT = 0; S.heartT = 0; S.gal = 0; S.heart = 0; focused = null;
    introShadowFinalized = false;
    markShadowsDirty();
    document.body.classList.remove('focus', 'pre'); audio.restartMusic(); audio.cue.light(); syncButtons();
  },
  galaxy(force) {
    if (S.intro < I.full) return;
    const next = force === undefined ? (S.galT > 0.5 ? 0 : 1) : (force ? 1 : 0);
    if (force !== undefined && next === (S.galT > 0.5 ? 1 : 0) && S.heartT < 0.5) return;
    const wasMorphed = S.galT > 0.5 || S.heartT > 0.5 || S.gal > 0.08 || S.heart > 0.08;
    S.heartT = 0; S.galT = next;
    if (S.galT) { S.viewRot = -cameraAzimuth(); fx.ring(new THREE.Vector3(0, 6.4, 0), cur.spark); }
    else {
      fx.sparkle(new THREE.Vector3(0, 6.0, 0), cur.spark, 220, 4.5);
      if (wasMorphed) tree.triggerGatherShimmer?.();
    }
    audio.cue.morph(); syncButtons();
  },
  heart() {
    if (S.intro < I.full) return;
    const next = S.heartT > 0.5 ? 0 : 1;
    const wasMorphed = S.heartT > 0.5 || S.galT > 0.5 || S.heart > 0.08 || S.gal > 0.08;
    S.heartT = next;
    if (S.heartT) { S.viewRot = -cameraAzimuth(); S.galT = 0; }
    else if (wasMorphed) { tree.triggerGatherShimmer?.(); }
    audio.cue.morph(); syncButtons();
  },
  firework(x, y, style) {
    if (x === undefined) { x = (Math.random() - 0.5) * 1.6; y = 0.35 + Math.random() * 0.5; }
    ndc.set(x, y); ray.setFromCamera(ndc, camera);
    const d = ray.ray.direction.clone(); if (d.y < 0.12) d.y = 0.12; d.normalize();
    const p = camera.position.clone().addScaledVector(d, 48 + Math.random() * 12); p.y = Math.max(p.y, 15);
    // Cycle naturally across the classic theme shell and the four signature patterns
    // (a style chosen in the Fireworks Studio, or an explicit style, takes priority).
    const picked = style || (fireworksStudio.getStyle() !== 'auto' ? fireworksStudio.getStyle() : null)
      || FIREWORK_CYCLE[fireworkCycleIdx++ % FIREWORK_CYCLE.length];
    if (picked === 'classic') {
      fx.firework(p, cur.fireworks);
      audio.cue.firework();
    } else {
      fireworksStudio.launchAt(p, cur, picked);
    }
  },
  launchHeartFireworks(opts = {}) {
    if (!opts || typeof opts !== 'object') opts = {};
    if (S.intro < 0) { actions.light(); S.intro = 12; }
    if (!opts.fromShowcase) {
      cancelIntroReveal();
      if (grandShowcase?.isActive?.()) stopGrandShowcase({ keepRoom: true, silent: true });
    }
    if (studio?.isOpen?.()) studio.close();
    setMoreDock(false);
    lastInteract = S.time;
    if (focused) actions.unfocus();
    if (S.galT > 0 || S.heartT > 0) { S.galT = 0; S.heartT = 0; syncButtons(); }
    const moveCam = !opts.keepCamera && !directorMode;
    if (moveCam) exitWalkerForCameraMode();
    if (moveCam && tourActive) {
      tourActive = false;
      const insideNow = detectRoomAtPos(camera.position);
      tourDoorRoom = null;
      tourInsideRoom = null;
      if (insideNow) { activeRoom = insideNow; applyRoomControls(insideNow); syncRoomUI(); }
      syncActiveRoomDoors(activeRoom);
      syncControlsFromCamera(compatTarget);
      syncButtons();
    }
    if (moveCam && activeRoom) {
      // Step back out to the forecourt first (doorway / vault portal), then glide into the confession framing.
      actions.exitRoom();
      if (!PURE) confessUi = { glide: null, opts };
      updateDockIdle(performance.now(), true);
      let cancelShow = null;
      const entry = { t: S.time + 1.4, fn: () => { cancelShow = beginConfession(opts); } };
      scheduled.push(entry);
      return () => {
        const i = scheduled.indexOf(entry);
        if (i >= 0) scheduled.splice(i, 1);
        cancelShow?.();
      };
    }
    return beginConfession(opts);
  },
  storybook() {
    studio?.close?.();
    setMoreDock(false);
    storybook.open('cover');
  },
  triggerFaberge(prop = { room: 'treasury', kind: 'faberge' }) {
    treasuryInterior.triggerProp(prop, S.time);
    audio.cue.fabergeMusicBox?.();
    discover('faberge');
    discover('palace');
    if (!PURE && (activeRoom === 'treasury' || detectRoomAtPos(camera.position) === 'treasury')) {
      setMoreDock(false);
      fabergeDockHiddenUntil = S.time + 6.0;
      syncCinemaDock();
    }
    if (!PURE && !directorMode) showToast('💎 法贝热彩蛋绽放：整座冰晶冬宫在宝库中苏醒！', 3600);
  },
  grandShowcase(force) {
    const want = force === undefined ? !grandShowcase?.isActive?.() : !!force;
    if (!want) {
      stopGrandShowcase();
      return false;
    }
    if (S.intro < 0) { actions.light(); S.intro = 12; }
    exitWalkerForCameraMode();
    cancelIntroReveal();
    showDirector.stop();
    releaseConfession();
    studio?.close?.();
    setMoreDock(false);
    directorMode = false;
    tourActive = false;
    tourDoorRoom = null;
    tourInsideRoom = null;
    camGlide = null;
    cancelPortalFade();
    walkKeys.clear();
    focused = null;
    document.body.classList.remove('focus');
    S.galT = 0; S.heartT = 0;
    fabergeDockHiddenUntil = -1;
    grandShowcase?.start(S.time);
    syncButtons();
    studio?.sync?.();
    return true;
  },
  gesture(force) {
    if (PURE) return false;
    if (S.intro < 0) { actions.light(); S.intro = 12; }
    cancelIntroReveal();
    setMoreDock(false);
    const res = force === undefined
      ? gestureCtrl?.toggle()
      : (force ? gestureCtrl?.enable() : gestureCtrl?.disable());
    syncButtons();
    studio?.sync?.();
    return res;
  },
  volley() { for (let i = 0; i < 5; i++) scheduled.push({ t: S.time + i * 0.24, fn: () => actions.firework() }); },
  celebrate() {
    if (S.intro < 0) { actions.light(); S.intro = 12; }
    showDirector.start(S.time);
    if (!PURE && !directorMode) showToast('🎆 《今夜，为你点亮冬宫》36秒六幕交响盛典启幕：钟声、冰上华尔兹、星光冰瀑、祈愿天灯与皇家烟花渐次绽放！', 4600);
  },
  triggerWaltz() {
    skating.triggerWaltz?.(S.time);
    audio.cue.waltzTheme?.();
  },
  tour() {
    if (S.intro < 0) { actions.light(); S.intro = 12; }
    exitWalkerForCameraMode();
    cancelIntroReveal();
    if (grandShowcase?.isActive?.()) stopGrandShowcase({ keepRoom: true, silent: true });
    fabergeDockHiddenUntil = -1;
    syncCinemaDock();
    releaseConfession();
    setMoreDock(false);
    directorMode = false;
    tourActive = !tourActive;
    camGlide = null;
    cancelPortalFade();
    walkKeys.clear();
    if (tourActive) {
      if (activeRoom) {
        activeRoom = null;
        applyRoomControls(null);
        syncRoomUI();
      }
      tourDoorRoom = null;
      tourInsideRoom = null;
      syncActiveRoomDoors(null);
      tourStart = S.time;
      if (!PURE && !directorMode) showToast(`🎬 已开启 ${Math.round(tourSys.duration)} 秒 IMAX 皇家冬宫岛电影巡游（凯旋星门·贡多拉玉桥·星灯天幕·水晶宴会厅·天文台雪山全景，拖动随时接管）`);
    } else {
      if (tourDoorRoom || tourInsideRoom) {
        tourDoorRoom = null;
        tourInsideRoom = null;
        syncActiveRoomDoors(activeRoom);
      }
      syncControlsFromCamera(compatTarget);
      if (!PURE && !directorMode) showToast('已退出自动巡游');
    }
    syncButtons();
  },
  palace() {
    if (activeRoom) actions.exitRoom();
    else actions.enterRoom('ballroom');
  },
  petCat(prop = { room: 'salon', kind: 'cat' }) {
    palaceInteriors.triggerProp(prop, S.time);
    if (audio.cue.catPurr) {
      audio.cue.catPurr();
    } else {
      audio.play('golden_bell', 0.36, 0.04);
      audio.play('shimmer_med', 0.30, 0.03, 0.08);
      audio.play('ding_hi', 0.26, 0.05, 0.18);
    }
    discover('cat');
    discover('palace');
    if (!PURE && !directorMode) showToast('🐱 壁炉边的冬日橘猫伸了个懒腰，呼噜呼噜撒出暖金星光！');
  },
  clockChime() {
    hooks.clockChime(S.time);
    discover('clock');
    if (!PURE && !directorMode) showToast('🕰️ 皇家天文钟响起，金色号手现身吹响冬夜礼赞！');
  },
  triggerCarillon(prop = { room: 'clocktower', kind: 'carillon' }) {
    clocktowerInterior.triggerProp(prop, S.time);
    audio.cue.carillonChime?.();
    discover('carillon');
    discover('palace');
    if (!PURE && !directorMode) showToast('🕰️ 皇家天文钟楼巨型黄铜齿轮鸣响，六口青铜编钟奏出威斯敏斯特圣夜礼赞！');
  },
  playOrgan(prop = { room: 'ballroom', kind: 'organ' }) {
    palaceInteriors.triggerProp(prop, S.time);
    if (audio.cue.organChorale) audio.cue.organChorale();
    else audio.cue.cathedral();
    discover('organ');
    discover('palace');
    if (!PURE && !directorMode) showToast('🎹 巴洛克金管风琴奏响圣夜赞歌，金色声浪回荡水晶大厅！');
  },
  playChoir(prop = { room: 'chapel', kind: 'choir' }) {
    chapelInterior.triggerProp?.(prop, S.time);
    if (audio.cue.angelChoir) audio.cue.angelChoir();
    else audio.cue.cathedral();
    discover('choir');
    discover('palace');
    if (!PURE && !directorMode) showToast('🎶 哥特圣殿响起天使圣歌，琉璃圣光与金色微尘漫满穹顶！');
  },
  alignOrrery(prop = { room: 'observatory', kind: 'orrery' }) {
    observatory.triggerProp?.(prop, S.time);
    skyMagic.triggerShower?.(S.time);
    if (audio.cue.orreryAlign) audio.cue.orreryAlign();
    else audio.cue.orb();
    discover('orrery');
    discover('palace');
    if (!PURE && !directorMode) showToast('🪐 穹顶黄铜星盘仪触发星辰连珠，流星雨划破冬宫夜空！');
  },
  singCarolers() {
    hooks.carolers(S.time);
    discover('carolers');
    if (!PURE && !directorMode) showToast('🕯️ 维多利亚冬夜报佳音队唱响圣夜颂歌，金色音符随雪飘升！');
  },
  triggerGateway() {
    hooks.archCascade(S.time);
    discover('gateway');
    if (!PURE && !directorMode) showToast('🏛️ 南岸凯旋星门礼号齐鸣，金色星瀑与双盆礼火腾耀冬夜！');
  },
  triggerGondola() {
    hooks.gondolaSerenade(S.time);
    discover('gondola');
    if (!PURE && !directorMode) showToast('⛵ 威尼斯星光贡多拉奏响水上小夜曲，金色涟漪点亮西岸十四盏莲花水灯与十二盏升空河灯！', 3400);
  },
  triggerCanopy() {
    hooks.canopyWave(S.time);
    discover('canopy');
    if (!PURE && !directorMode) showToast('✨ 皇家星灯天幕金色浪潮奔涌，十二座水晶雪花吊灯齐绽星辉！');
  },
  triggerWaterfall() {
    hooks.waterfallSurge(S.time);
    discover('waterfall');
    if (!PURE && !directorMode) showToast('🌊 高架桥24米星光冰瀑涌起极光冰浪，钻石水雾照亮雪山峡谷！', 3200);
  },
  setSnowLevel(v, silentCue = false) {
    const next = clamp(Number(v), 0.1, 2.6);
    if (!Number.isFinite(next)) return snowLevel;
    snowLevel = next;
    env.snowU.uAmt.value = next;
    env.snowU.uWind.value = next > 1.55 ? 0.56 : (next >= 0.75 ? 0.28 : 0.20);
    toggleDockAct('snow', next > 0.8);
    studio?.sync();
    if (!silentCue) audio.cue.lanterns();
    return snowLevel;
  },
  auroraBurst() {
    if (S.intro < 0) { actions.light(); S.intro = 12; }
    auroraBoost = 1.45;
    skyMagic.triggerShower?.(S.time);
    S.ledBoost = Math.max(S.ledBoost, 0.85);
    if (audio.cue.canopyChime) audio.cue.canopyChime();
    else audio.cue.moonMeteor();
    if (!PURE && !directorMode) showToast('🌌 极光爆发！翡翠与紫罗兰极光幕布席卷冬宫夜空');
  },
  toggleMusicBox() {
    const on = audio.setMusicBox ? audio.setMusicBox(!audio.isMusicBoxOn?.()) : false;
    studio?.sync();
    if (!PURE && !directorMode) showToast(on ? '🎼 宫廷钢片琴音乐盒已奏响' : '🎼 宫廷音乐盒已轻声收起');
    return on;
  },
  flyPreset(id = 'hero', opts = null) {
    if (S.intro < 0) { actions.light(); S.intro = 12; }
    exitWalkerForCameraMode();
    cancelIntroReveal();
    if (grandShowcase?.isActive?.()) stopGrandShowcase({ keepRoom: true, silent: true });
    fabergeDockHiddenUntil = -1;
    syncCinemaDock();
    releaseConfession();
    lastInteract = S.time;
    directorMode = false;
    tourActive = false;
    tourDoorRoom = null;
    tourInsideRoom = null;
    walkKeys.clear();
    focused = null;
    document.body.classList.remove('focus');

    let dstPos, dstTgt, toastMsg;
    if (id === 'cinemaHero') {
      dstPos = new THREE.Vector3(14.8, 5.25, 22.8);
      dstTgt = new THREE.Vector3(1.0, 8.3, -12.0);
      toastMsg = '🎬 明信片机位：皇家冬宫电影揭幕斜构图';
    } else if (id === 'bridge') {
      dstPos = new THREE.Vector3(4.2, 5.2, 60.5);
      dstTgt = new THREE.Vector3(0.0, 5.6, 18.0);
      toastMsg = '🌉 明信片机位：南岸凯旋星门与威尼斯玉桥全景';
    } else if (id === 'gondola') {
      const pose = royalGateway.getGondolaPose?.();
      const gp = royalGateway.pools?.[3]?.pos || [20.9, 0, 35.1];
      const usePose = pose && Number.isFinite(pose.x) && Number.isFinite(pose.z) && Math.hypot(pose.x, pose.z) > 10;
      const gx = usePose ? pose.x : (Number.isFinite(gp[0]) ? gp[0] : 20.9);
      const gz = usePose ? pose.z : (Number.isFinite(gp[2]) ? gp[2] : 35.1);
      const theta = Math.atan2(gx, gz);
      const camTheta = Math.min(theta + 0.27, 1.22);
      dstPos = new THREE.Vector3(Math.sin(camTheta) * 43.2, 3.55, Math.cos(camTheta) * 43.2);
      dstTgt = new THREE.Vector3(gx * 0.34 + 1.4 * 0.66, 1.42, gz * 0.34 + 39.4 * 0.66);
      toastMsg = '⛵ 明信片机位：威尼斯拱桥侧视、翼狮与星光贡多拉';
    } else if (id === 'aerial') {
      dstPos = new THREE.Vector3(27.5, 19.8, 34.5);
      dstTgt = new THREE.Vector3(0.0, 4.8, -14.0);
      toastMsg = '🏔️ 明信片机位：皇家冬宫雪域全景俯瞰';
    } else if (id === 'waterfall') {
      dstPos = new THREE.Vector3(-28.5, 14.0, -56.5);
      dstTgt = new THREE.Vector3(-57.2, 12.6, -87.8);
      toastMsg = '🌊 明信片机位：西北雪山石桥与24米星光冰瀑';
    } else {
      dstPos = HERO_POS.clone();
      dstTgt = HERO_TGT.clone();
      toastMsg = '🏛️ 明信片机位：皇家冬宫与圣诞树正景';
    }

    const isInstant = !!(opts && opts.instant);
    const stages = [];
    let fromPos = camera.position.clone();
    let portalFrom = null;
    cancelPortalFade();
    if (activeRoom && ALL_ROOMS[activeRoom]) {
      const prevId = activeRoom;
      const room = ALL_ROOMS[prevId];
      activeRoom = null;
      if (!isInstant) openRoomDoor(prevId, S.time);
      syncActiveRoomDoors(null, isInstant);
      applyRoomControls(null);
      syncRoomUI();
      if (!isInstant && prevId === 'treasury') {
        portalFrom = new THREE.Vector3(...room.outsidePos);
        fromPos = portalFrom;
      } else if (!isInstant) {
        const doorPos = new THREE.Vector3(...room.doorPos);
        const outPos = new THREE.Vector3(...room.outsidePos);
        const exitAxis = outPos.clone().sub(new THREE.Vector3(...room.insidePos)).normalize();
        stages.push({ pos: doorPos, tgt: new THREE.Vector3(0, 5.4, 0), dur: 0.48, portalAxis: exitAxis });
        stages.push({ pos: outPos, tgt: dstTgt.clone().lerp(new THREE.Vector3(0, 5.4, 0), 0.45), dur: 0.55 });
        fromPos = outPos;
      }
    }

    if (isInstant) {
      camGlide = null;
      camera.fov = 42;
      camera.updateProjectionMatrix();
      camera.position.copy(dstPos);
      camera.lookAt(dstTgt);
      syncControlsFromCamera(dstTgt);
      syncInstantLighting(null);
      postPipeline.setIndoorMix(0.0, 0);
    } else {
      if (id === 'waterfall' && fromPos.z > -32) {
        const arcPos = new THREE.Vector3(-34.0, 21.0, -24.0);
        const arcTgt = new THREE.Vector3(-42.0, 12.5, -62.0);
        pushTreeSafeOutdoorStages(stages, fromPos, arcPos, arcTgt, 0.95);
        stages.push({ pos: dstPos, tgt: dstTgt, dur: 0.95 });
      } else {
        pushTreeSafeOutdoorStages(stages, fromPos, dstPos, dstTgt, 1.35);
      }
      if (portalFrom) {
        startPortalFade(() => {
          placeCameraAt(portalFrom, new THREE.Vector3(0, 5.4, 0), null);
          startWaypointGlide(stages);
        });
      } else {
        startWaypointGlide(stages);
      }
    }
    audio.play('whoosh', 0.24, 0.04);
    syncButtons();
    studio?.sync();
    if (!PURE && !directorMode && !isInstant) showToast(toastMsg);
  },
  aerialView() {
    actions.flyPreset('aerial');
  },
  enterRoom(roomId = 'ballroom', opts = null) {
    const room = ALL_ROOMS[roomId];
    if (!room) return;
    if (S.intro < 0) { actions.light(); S.intro = 12; }
    exitWalkerForCameraMode();
    if (!opts?.fromShowcase) {
      cancelIntroReveal();
      if (grandShowcase?.isActive?.()) stopGrandShowcase({ keepRoom: true, silent: true });
    }
    if (roomId !== 'treasury') {
      fabergeDockHiddenUntil = -1;
      syncCinemaDock();
    }
    releaseConfession();
    directorMode = false;
    tourActive = false;
    tourDoorRoom = null;
    tourInsideRoom = null;
    walkKeys.clear();
    focused = null;
    document.body.classList.remove('focus');
    S.galT = 0; S.heartT = 0;
    const prevRoomId = activeRoom;
    const outPos = new THREE.Vector3(...room.outsidePos);
    const doorPos = new THREE.Vector3(...room.doorPos);
    const inPos = new THREE.Vector3(...room.insidePos);
    const inTgt = new THREE.Vector3(...room.insideTarget);
    const enterAxis = inPos.clone().sub(outPos).normalize();
    const isInstant = !!(opts && opts.instant);
    cancelPortalFade();

    openRoomDoor(roomId, S.time);
    syncActiveRoomDoors(roomId, isInstant);
    activeRoom = roomId;
    applyRoomControls(roomId);
    syncRoomUI();

    if (isInstant) {
      camGlide = null;
      camera.fov = 54;
      camera.updateProjectionMatrix();
      camera.position.copy(inPos);
      camera.lookAt(inTgt);
      syncControlsFromCamera(inTgt);
      syncInstantLighting(roomId);
      postPipeline.setIndoorMix(1.0, 0);
    } else if (prevRoomId === roomId) {
      startWaypointGlide([{ pos: inPos, tgt: inTgt, dur: 0.85 }]);
    } else if (prevRoomId === 'treasury') {
      // Rise out of the subterranean vault through a black portal fade, then glide to the next room.
      const prev = ALL_ROOMS.treasury;
      const prevOut = new THREE.Vector3(...prev.outsidePos);
      const courtTgt = new THREE.Vector3(0, 5.2, 0);
      startPortalFade(() => {
        placeCameraAt(prevOut, courtTgt, null);
        const stages = [];
        pushTreeSafeOutdoorStages(stages, prevOut, outPos, doorPos.clone().lerp(inTgt, 0.5), 0.95);
        stages.push({ pos: doorPos, tgt: inTgt.clone(), dur: 0.55, portalAxis: enterAxis });
        stages.push({ pos: inPos, tgt: inTgt.clone(), dur: 0.65 });
        startWaypointGlide(stages);
      });
    } else {
      const stages = [];
      if (prevRoomId && ALL_ROOMS[prevRoomId]) {
        const prev = ALL_ROOMS[prevRoomId];
        openRoomDoor(prevRoomId, S.time);
        const prevDoor = new THREE.Vector3(...prev.doorPos);
        const prevOut = new THREE.Vector3(...prev.outsidePos);
        const exitAxis = prevOut.clone().sub(new THREE.Vector3(...prev.insidePos)).normalize();
        stages.push({ pos: prevDoor, tgt: prevOut.clone(), dur: 0.50, portalAxis: exitAxis });
        stages.push({ pos: prevOut, tgt: new THREE.Vector3(0, 5.2, 0), dur: 0.45 });
        pushTreeSafeOutdoorStages(stages, prevOut, outPos, doorPos.clone().lerp(inTgt, 0.5), 0.95);
      } else if (camera.position.distanceTo(outPos) > 1.8) {
        pushTreeSafeOutdoorStages(stages, camera.position, outPos, doorPos.clone().lerp(inTgt, 0.5), 1.05);
      }
      if (roomId === 'treasury') {
        // Glide to the portico above the vault, then descend through a black portal fade (never through the ground).
        const descend = () => startPortalFade(() => placeCameraAt(inPos, inTgt, 'treasury'));
        if (stages.length) startWaypointGlide(stages, 0, descend);
        else descend();
      } else {
        stages.push({ pos: doorPos, tgt: inTgt.clone(), dur: 0.55, portalAxis: enterAxis });
        stages.push({ pos: inPos, tgt: inTgt.clone(), dur: 0.65 });
        startWaypointGlide(stages);
      }
    }
    if (!opts?.silent) {
      audio.play('shimmer_med', 0.30, 0.03);
      if (roomId === 'clocktower') audio.cue.clockTick?.();
    }
    if (!opts?.skipDiscovery) discover('palace');
    if (!PURE && !opts?.silent) showToast(`${room.icon} 步入${room.name}（WASD 漫步 · 拖动环视 · 点击室内陈设互动）`, 3200);
  },
  exitRoom(opts = null) {
    exitWalkerForCameraMode();
    if (!opts?.fromShowcase) {
      cancelIntroReveal();
      if (grandShowcase?.isActive?.()) stopGrandShowcase({ keepRoom: true, silent: true });
    }
    fabergeDockHiddenUntil = -1;
    syncCinemaDock();
    if (!activeRoom) return;
    const prevId = activeRoom;
    const room = ALL_ROOMS[prevId];
    const isInstant = !!(opts && opts.instant);
    directorMode = false;
    tourActive = false;
    tourDoorRoom = null;
    tourInsideRoom = null;
    walkKeys.clear();
    activeRoom = null;
    cancelPortalFade();
    if (!isInstant) openRoomDoor(prevId, S.time);
    syncActiveRoomDoors(null, isInstant);
    applyRoomControls(null);
    syncRoomUI();
    if (isInstant) {
      camGlide = null;
      camera.fov = 42;
      camera.updateProjectionMatrix();
      if (!opts?.fromShowcase && room) {
        const outPos = new THREE.Vector3(...room.outsidePos);
        const courtTgt = new THREE.Vector3(0, 5.6, 0);
        camera.position.copy(outPos);
        camera.lookAt(courtTgt);
        syncControlsFromCamera(courtTgt);
      }
      syncInstantLighting(null);
      postPipeline.setIndoorMix(0.0, 0);
    } else if (room && prevId === 'treasury') {
      const outPos = new THREE.Vector3(...room.outsidePos);
      const courtTgt = new THREE.Vector3(0, 5.6, 0);
      startPortalFade(() => {
        placeCameraAt(outPos, courtTgt, null);
        startWaypointGlide([{ pos: new THREE.Vector3(0, 3.4, -25.5), tgt: courtTgt, dur: 0.9 }]);
      });
    } else if (room) {
      const doorPos = new THREE.Vector3(...room.doorPos);
      const outPos = new THREE.Vector3(...room.outsidePos);
      const exitAxis = outPos.clone().sub(new THREE.Vector3(...room.insidePos)).normalize();
      const courtTgt = new THREE.Vector3(0, 5.6, 0);
      startWaypointGlide([
        { pos: doorPos, tgt: courtTgt, dur: 0.55, portalAxis: exitAxis },
        { pos: outPos, tgt: courtTgt, dur: 0.75 },
      ]);
    }
    if (!opts?.silent) {
      audio.play('whoosh', 0.24, 0.04);
      if (!PURE) showToast('已返回皇家圣诞前院（按 0 可复位正门全景）');
    }
  },
  pyramid() {
    wonders.triggerPyramid?.(S.time);
    audio.cue.toy();
    discover('pyramid');
    if (!PURE && !directorMode) showToast('🕯️ 德式圣诞风车金字塔加速旋转，暖烛星尘升腾！');
  },
  lanterns(n = 16) {
    fx.launchLanterns(n);
    audio.cue.lanterns();
    // Demo lantern: never overwrite the user's own personal wish star.
    wishRitual.launchWish('岁岁平安 · 万事胜意', 'crimson', { isUserWish: false });
  },
  launchWish(text = '岁岁平安 · 万事胜意', style = 'crimson', opts = undefined) {
    if (S.intro < 0) { actions.light(); S.intro = 12; }
    return wishRitual.launchWish(text, style, opts);
  },
  openWishComposer() {
    if (S.intro < 0) { actions.light(); S.intro = 12; }
    if (studio?.isOpen?.()) studio.close();
    return wishRitual.openComposer();
  },
  santa(dur = 9.0) {
    // If Santa is already flying when user clicks 🛷 again interactively, immediately drop a gift too!
    if (!directorMode && santa.root.visible) return actions.santaDrop();
    santa.launch(S.time, dur);
    santa.triggerWave?.(S.time);
    S.ledBoost = 0.8; audio.cue.santa();
    if (!PURE && !directorMode) showToast('🛷 圣诞老人来了！点击雪橇（或再点一次 🛷）即可空投礼盒');
  },
  santaDrop(specificId = null, autoFocus = false) {
    const preview = !santa.root.visible;
    if (preview && directorMode) return null;
    if (preview) santa.launch(S.time, 9.5);
    // triggerDrop includes the wave and samples the moving sack at release.
    const origin = santa.triggerDrop(S.time);
    const dropDur = preview ? 2.45 : 3.15;
    const spec = directorMode ? null : customGifts.pickNext(specificId);
    const contentPromise = spec ? customGifts.instantiate(spec) : null;
    fx.sparkle(origin, cur.spark, 180, 3.8);
    audio.cue.santaDrop();
    discover('santa');
    const drop = easter.dropFromSanta(origin, santa.dir, S.time, (landPos) => {
      fx.ring(landPos, cur.spark);
      fx.sparkle(landPos, [1, 0.9, 0.7], 210, 4.2);
      audio.cue.santaLand();
      if (!PURE && !directorMode && spec) showToast(`🎁 礼盒开启：${spec.name.replace(/\.(glb|gltf|png|jpe?g|webp)$/i, '')}`);
    }, contentPromise, dropDur);
    if (autoFocus && !directorMode && drop) {
      if (S.intro < 0) { actions.light(); S.intro = 12; }
      S.galT = 0; S.heartT = 0; syncButtons();
      scheduled.push({
        t: S.time + Math.max(0.4, dropDur - 0.55),
        fn: () => {
          const lp = drop.landPos;
          startCameraGlide(new THREE.Vector3(lp.x + 0.75, 2.35, lp.z + 4.2), new THREE.Vector3(lp.x, 1.32, lp.z), 1.35, 3.2);
        },
      });
    }
    return drop;
  },
  gift() { $('giftDialog')?.showModal(); },
  guide() { renderGuide(); $('guideDialog')?.showModal(); },
  resetCam() {
    lastInteract = S.time;
    if (walker?.isActive?.()) {
      walker.teleportToRoom(activeRoom || null, { silent: false });
      return;
    }
    cancelIntroReveal();
    if (grandShowcase?.isActive?.()) stopGrandShowcase({ keepRoom: true, silent: true });
    releaseConfession();
    directorMode = false;
    tourActive = false;
    tourDoorRoom = null;
    tourInsideRoom = null;
    if (activeRoom && ALL_ROOMS[activeRoom]) {
      const r = ALL_ROOMS[activeRoom];
      startCameraGlide(new THREE.Vector3(...r.insidePos), new THREE.Vector3(...r.insideTarget), 1.0);
    } else {
      startCameraGlide(HERO_POS, HERO_TGT, 1.15);
    }
    syncButtons();
  },
  exportKeepsakeZip() {
    const postcardDataUrl = actions.snap({ postcard: true, download: false });
    if (!postcardDataUrl) return;
    try {
      const bytes = exportKeepsakeZip({
        postcardDataUrl, wishes: storybook.getWishRecords(), blessings: cardsSys.cards, themeName: THEMES[themeIdx].name,
        dedication: storybook.getDedication(),
      });
      audio.cue.cardFocus();
      if (!PURE && !directorMode) showToast('🎁 已导出皇家冬宫圣诞纪念礼盒');
      return bytes;
    } catch (error) {
      console.error('礼盒导出失败', error);
      showToast('礼盒导出失败，请重试');
    }
  },
  snap(opts = null) {
    const isPostcard = !!(opts && opts.postcard);
    const w = Math.max(1, innerWidth);
    const h = Math.max(1, innerHeight);
    const baseDpr = activeDpr;
    const maxScaleW = 3840 / w;
    const maxScaleH = 2160 / h;
    const targetDpr = clamp(Math.min(isPostcard ? 2 : Math.max(baseDpr * 1.5, 2), maxScaleW, maxScaleH), baseDpr, 2.5);
    const upscaled = targetDpr > baseDpr + 0.01;
    let url = '';
    let outW = 0;
    let outH = 0;
    try {
      if (upscaled) {
        renderer.setPixelRatio(targetDpr);
        renderer.setSize(w, h, false);
        postPipeline.setSize(w, h, targetDpr);
        renderer.getDrawingBufferSize(drawBufSize);
        iceRefl.resize(drawBufSize.x, drawBufSize.y);
        iceRefl.markDirty?.();
      }
      const snapPixel = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / (h * (upscaled ? targetDpr : baseDpr));
      renderPasses(snapPixel, lastWaveBoost);
      renderer.getContext?.()?.flush?.();

      if (isPostcard) {
        const card = renderKeepsakePostcard(canvas, {
          theme: opts.theme ?? studio.getPostcardTheme(),
          dedication: storybook.getDedication(),
          wish: postcardWish,
        });
        outW = card.width;
        outH = card.height;
        url = card.toDataURL('image/png');
      } else {
        outW = canvas.width || Math.round(w * (upscaled ? targetDpr : baseDpr));
        outH = canvas.height || Math.round(h * (upscaled ? targetDpr : baseDpr));
        const out = document.createElement('canvas');
        out.width = outW;
        out.height = outH;
        const ctx = out.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(canvas, 0, 0, outW, outH);
        }
        url = (ctx ? out : canvas).toDataURL('image/png');
      }

      if (window.__XMAS__) {
        window.__XMAS__.lastSnapshot = { url, width: outW, height: outH, postcard: isPostcard, ts: Date.now() };
      }
      if (opts?.download === false) return url;
      const a = document.createElement('a');
      a.href = url;
      a.download = isPostcard ? `christmas-palace-postcard-${Date.now()}.png` : `christmas-village-${Date.now()}.png`;
      a.click();
      audio.cue.cardFocus();
      if (!PURE && !directorMode) {
        showToast(isPostcard ? `📸 已导出 ${outW}×${outH} 高清明信片` : `📸 已保存 ${outW}×${outH} 高清 PNG 壁纸`);
      }
    } catch {
      showToast('截图失败，请重试');
    } finally {
      if (upscaled) {
        resize();
        iceRefl.markDirty?.();
        renderPasses(lastPixel, lastWaveBoost);
      }
    }
    return url;
  },
  openGift(gift, kindOverride) {
    if (!gift) return;
    gift.open = S.time;
    const p = gift.g.position.clone(); p.y += gift.h + 0.35;
    const kind = easter.spawnGiftSurprise(p, kindOverride !== undefined ? kindOverride : gift.id, S.time, 1.35, 4.0);
    fx.sparkle(p, cur.spark, 180, 3.4);
    fx.sparkle(p, cur.accent, 80, 2.4);
    audio.cue.gift(kind);
    discover('gifts');
  },
  iceFrost(x, z, scale = 1.0) {
    easter.spawnIceFrost(x, z, S.time, scale);
    fx.sparkle(new THREE.Vector3(x, 0.25, z), [0.65, 0.88, 1.0], 110, 2.6);
    audio.cue.iceFrost();
    discover('ice');
  },
  moonMeteor() {
    // easter.js keeps only the moon halo pulse; sky_magic.js owns the single unified-radiant meteor shower.
    easter.triggerMoonMeteor(S.time);
    skyMagic.triggerShower?.(S.time);
    S.ledBoost = Math.max(S.ledBoost, 0.75);
    audio.cue.moonMeteor();
    const first = discover('moon', (item, n, total) => `🌙 你轻轻碰了碰今夜的满月，一场流星雨正为你划过冬宫 ✦ 发现彩蛋：${item.title} (${n}/${total})`);
    if (!first && !PURE && !directorMode) showToast('🌠 满月又为你落下一场流星雨，许个愿吧', 2600);
  },
  cathedralBell(opts = null) {
    const time = opts?.time ?? S.time;
    arch.cathedral.trigger(time);
    arch.cathedral.bell.getWorldPosition(worldTmp);
    fx.sparkle(worldTmp, [1.0, 0.82, 0.44], 230, 4.2);
    easter.triggerCathedralWave(arch.cathedral.g.position, time);
    S.ledBoost = 0.95;
    audio.cue.cathedral();
    if (!opts?.silentDiscover) discover('cathedral');
  },
  ferrisChase(opts = null) {
    arch.ferris.trigger(opts?.time ?? S.time);
    fx.sparkle(arch.ferris.g.position, cur.spark, 190, 4.2);
    S.ledBoost = Math.max(S.ledBoost, 0.7);
    audio.cue.ferris();
    if (!opts?.silentDiscover) discover('ferris');
  },
  castleFirework(opts = null) {
    const offsets = [[-6.5, 11.5, 2], [0.5, 15.5, 0], [7.2, 12.0, -2], [-2.0, 17.5, 1]];
    offsets.forEach(([ox, oy, oz], idx) => {
      scheduled.push({
        t: S.time + idx * 0.34,
        fn: () => {
          const p = arch.castle.worldPos.clone().add(new THREE.Vector3(ox, oy - 2, oz));
          fx.fireworkAt(p, CASTLE_PAL, 1.65);
          if (idx % 2 === 0) audio.cue.castle();
        },
      });
    });
    if (!opts?.silentDiscover) discover('castle');
  },
  reindeerLeap(rd) {
    const list = rd ? [rd] : props.reindeer;
    list.forEach((r) => {
      r.trigger(S.time);
      const base = r.g.position.clone();
      for (let i = 0; i < 65; i++) {
        const u = i / 65;
        const a = u * Math.PI * 4.0;
        const rad = 0.25 + u * 0.95;
        const col = i % 2 ? [0.22, 1.85, 1.35] : [1.15, 0.65, 2.0];
        fx.emit(base.x + Math.cos(a) * rad, base.y + 1.4 + u * 2.2, base.z + Math.sin(a) * rad, Math.cos(a) * 0.8, 1.6 + u * 2.8, Math.sin(a) * 0.8, col, 1.35 + (i % 5) * 0.14, 0.16, 2);
      }
    });
    audio.cue.reindeer();
    discover('reindeer');
  },
  music() { audio.toggleMusic(); syncButtons(); studio?.sync(); },
  sfx() { audio.toggleSfx(); syncButtons(); },
  snow(val) {
    let target;
    if (val !== undefined) {
      target = val;
    } else if (snowLevel < 0.75) {
      target = 1.0;
    } else if (snowLevel < 1.55) {
      target = 2.2;
    } else {
      target = 0.45;
    }
    actions.setSnowLevel(target);
    if (val === undefined && !PURE && !directorMode) {
      showToast(target > 1.55 ? '🌨️ 阿尔卑斯暴雪模式' : (target >= 0.75 ? '❄ 冬夜中雪飘落' : '❄ 轻柔微雪模式'));
    }
  },
  setTheme(idx, opts = null) {
    lastInteract = S.time;
    themeIdx = ((idx % THEMES.length) + THEMES.length) % THEMES.length;
    lastHorizonDawnTheme = themeIdx;
    grandHorizon.setDawnFactor?.(themeIdx === 4 ? 1.0 : 0.0);
    const tn = $('themeName');
    if (tn) tn.textContent = THEMES[themeIdx].name;
    if (opts?.instant) {
      const th = THEMES[themeIdx];
      for (const key of Object.keys(th)) {
        if (key === 'name' || key === 'fireworks' || key === 'baubles') continue;
        const val = th[key];
        if (Array.isArray(val) && typeof val[0] === 'number') cur[key] = [...val];
        else if (typeof val === 'number') cur[key] = val;
      }
      cur.fireworks = th.fireworks;
      cur.baubles = th.baubles;
      applyThemeInstant();
      deco.setTheme(th, 1);
      env.skyU.uSky.value.setRGB(...cur.sky);
      env.skyU.uAurora.value = clamp((cur.aurora ?? 0) + auroraBoost, 0, 2.2);
    }
    fx.ring(new THREE.Vector3(0, 6.4, 0), THEMES[themeIdx].spark);
    tree.triggerPulse();
    S.ledBoost = 1.2;
    markShadowsDirty();
    iceRefl.markDirty?.();
    audio.cue.theme();
    studio?.sync();
  },
  setTreeDress(idx, opts = null) {
    const raw = Number(idx);
    if (!Number.isFinite(raw)) return treeDressIdx;
    const next = clamp(Math.round(raw), 0, 2);
    lastInteract = S.time;
    treeDressIdx = next;
    tree.setTreeDress?.(next, opts || undefined);
    deco.setTreeDress?.(next, opts || undefined);
    markShadowsDirty();
    if (!opts?.silent) {
      audio.play('shimmer_med', 0.30, 0.03);
      audio.play('bell_tree', 0.22, 0.03, 0.08);
    }
    studio?.sync?.();
    if (!PURE && !directorMode && !opts?.silent) {
      showToast(`✨ 圣诞树外观切换：${TREE_DRESS_NAMES[next] || TREE_DRESS_NAMES[0]}`, 2600);
    }
    return treeDressIdx;
  },
  setQuality(tier, opts = null) {
    return applyQualityPreset(tier, opts);
  },
  cycleQuality() {
    const idx = QUALITY_ORDER.indexOf(currentQualityTier);
    const nextTier = QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length];
    return applyQualityPreset(nextTier, { persist: true, silent: false });
  },
  theme() { actions.setTheme(themeIdx + 1); },
  upload() { $('file').click(); },
  toggleUi() { document.body.classList.toggle('clean'); },
  focusCard(i) { exitWalkerForCameraMode(); const idx = ((i % cardsSys.cards.length) + cardsSys.cards.length) % cardsSys.cards.length; const c = cardsSys.cards[idx]; if (!c) return; focused = c; c.flipped = false; document.body.classList.add('focus'); fx.sparkle(c.g.position, cur.spark, 130, 2.8); audio.cue.cardFocus(); },
  cyclePhotoCard(dir = 1) {
    const total = cardsSys.cards.length;
    if (!total) return null;
    const step = Number(dir) < 0 ? -1 : 1;
    const nextIdx = focused
      ? ((focused.i + step) % total + total) % total
      : (step < 0 ? total - 1 : 0);
    actions.focusCard(nextIdx);
    syncCardDialogFields();
    return focused ? {
      i: focused.i,
      index: focused.i,
      total,
      blessing: focused.blessing || '',
      signature: focused.signature ?? '',
      photoCaption: focused.photoCaption || '',
    } : null;
  },
  stepCard(delta) { if (!focused) return; actions.cyclePhotoCard(delta); },
  openCardEditor() {
    if (!focused) return;
    const dlg = $('cardDialog'); if (!dlg) return;
    syncCardDialogFields();
    dlg.showModal();
  },
  flip() { if (focused) { focused.flipped = !focused.flipped; audio.cue.cardFlip(); discover('card'); } },
  unfocus() { focused = null; document.body.classList.remove('focus'); },
  orbPulse() { tree.triggerPulse(); fx.sparkle(deco.orbGroup.position, cur.spark, 240, 4.5); fx.sparkle(deco.orbGroup.position, cur.accent, 140, 3.8); S.ledBoost = 1.0; audio.cue.orb(); },
};

// Share the effects with manual actions, keeping discoveries and interaction toasts out of the score.
// Return audio release callbacks to the director so a restart can fade the previous phrase.
const hooks = {
  courtyardBreath(time) {
    S.ledBoost = Math.max(S.ledBoost, 0.65);
    wonders.triggerGrandShow?.(time);
  },
  cathedralBell: (time) => actions.cathedralBell({ time, silentDiscover: true }),
  showFanfare: () => audio.cue.showFanfare?.(),
  clockChime(time) {
    palaceDecor.triggerClockChime?.(time);
    clocktowerInterior.triggerProp?.({ room: 'clocktower', kind: 'carillon' }, time);
    return (audio.cue.clockChime ?? audio.cue.cathedral)();
  },
  palaceSymphony(time) {
    palace.triggerSymphony?.(time);
    royalGardens.triggerSymphony?.(time);
    palaceInteriors.triggerProp?.({ room: 'conservatory', kind: 'fountain' }, time);
    chapelInterior.triggerProp?.({ room: 'chapel', kind: 'choir' }, time);
    observatory.triggerProp?.({ room: 'observatory', kind: 'orrery' }, time);
    treasuryInterior.triggerProp?.({ room: 'treasury', kind: 'faberge' }, time);
  },
  waltz: (time) => skating.triggerWaltz?.(time),
  waltzTheme: () => audio.cue.waltzTheme?.(),
  carriageBells(time) {
    plazaArt.triggerCarriage?.(time);
  },
  carolers(time) {
    royalLife.triggerCarolers?.(time);
    return (audio.cue.carolers ?? audio.cue.toy)();
  },
  waterfallSurge(time) {
    alpineWaterfall.triggerSurge?.(time);
    audio.cue.iceFrost?.();
    audio.play('shimmer_long', 0.45, 0.03, 0.06);
  },
  gondolaSerenade(time) {
    royalGateway.triggerGondola?.(time);
    royalGateway.triggerCanalWave?.(time);
    return (audio.cue.gondolaSerenade ?? audio.cue.lanterns)();
  },
  archCascade(time) {
    royalGateway.triggerArch?.(time);
    return (audio.cue.archFanfare ?? audio.cue.cathedral)();
  },
  canopyWave(time) {
    royalCanopy.triggerWave?.(time);
    return (audio.cue.canopyChime ?? audio.cue.orb)();
  },
  wishLantern() {
    fx.launchLanterns(14);
    // Only this synchronous onLaunch is automatic. User wishes still count during the show.
    showWishInProgress = true;
    try {
      wishRitual.launchWish('今夜，为你点亮冬宫', 'crimson', { isUserWish: false });
    } finally {
      showWishInProgress = false;
    }
  },
  shootingStars(time) {
    skyMagic.triggerShower?.(time);
    audio.cue.moonMeteor();
  },
  treeStar(time) {
    actions.orbPulse();
    // Grand Finale: the six winged angels' crystal stars sweep a golden harmonic wave across the courtyard.
    palaceDecor.triggerAngelResonance?.(time);
  },
  ferrisChase(time) {
    actions.ferrisChase({ time, silentDiscover: true });
    // Grand Finale: Versailles rooftop brocade barrage behind the palace roofline, between the plaza salvos.
    const entry = { t: time + 2.45, fn: () => fireworksStudio.launchRooftopBarrage(cur, { silent: true }) };
    scheduled.push(entry);
    return () => {
      const i = scheduled.indexOf(entry);
      if (i >= 0) scheduled.splice(i, 1);
    };
  },
  firework(time, x, y, z, style) {
    fx.fireworkAt(new THREE.Vector3(x, y, z), cur.fireworks, 1, style);
    audio.cue.firework();
  },
  castleFirework(time, dx, dy, dz) {
    const pos = new THREE.Vector3(dx, dy, dz).add(arch.castle.worldPos);
    fx.fireworkAt(pos, CASTLE_PAL, 1.65);
    audio.cue.castle();
  },
};
const showDirector = createShowDirector(hooks);

grandShowcase = createGrandShowcase({
  camera,
  controls,
  fadeEl: $('fade'),
  defaultFov: 42,
  enterRoom: (id, opts) => actions.enterRoom(id, opts),
  exitRoom: (opts) => actions.exitRoom(opts),
  setCam: (pos, tgt, fov = 42) => {
    camera.position.set(pos[0], pos[1], pos[2]);
    compatTarget.set(tgt[0], tgt[1], tgt[2]);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(compatTarget);
  },
  triggerFabergeVisual: () => {
    treasuryInterior.triggerProp({ room: 'treasury', kind: 'faberge' }, S.time);
    audio.cue.fabergeMusicBox?.();
  },
  launchHeartFireworks: (opts = {}) => actions.launchHeartFireworks({
    keepCamera: true,
    visualOnly: true,
    skipDiscovery: true,
    fromShowcase: true,
    ...opts,
  }),
  playCarillon: () => {
    clocktowerInterior.triggerProp?.({ room: 'clocktower', kind: 'carillon' }, S.time);
    audio.cue.carillonChime?.();
  },
  onDockHidden: (hidden) => {
    showcaseDockHidden = !!hidden;
    if (hidden) setMoreDock(false);
    syncCinemaDock();
  },
  onToast: (msg, ms) => {
    if (!PURE && !directorMode) showToast(msg, ms);
  },
  onFinish: () => {
    showcaseDockHidden = false;
    fabergeDockHiddenUntil = -1;
    syncCinemaDock();
    syncControlsFromCamera(compatTarget);
    syncButtons();
    studio?.sync?.();
    if (!PURE && !directorMode) showToast('👑 七境典藏巡礼终章落幕 · 拖动自由环游冬宫', 3600);
  },
});

function ensureLitForGesture() {
  if (S.intro < 0) { actions.light(); S.intro = 12; }
  else if (S.intro < I.full) { S.intro = 12; }
  exitWalkerForCameraMode();
  cancelIntroReveal();
  if (grandShowcase?.isActive?.()) stopGrandShowcase({ keepRoom: true, silent: true });
  if (tourActive) {
    tourActive = false;
    tourDoorRoom = null;
    tourInsideRoom = null;
    syncActiveRoomDoors(activeRoom);
    syncControlsFromCamera(compatTarget);
    syncButtons();
  }
}

const handMagicVfx = createHandMagicVfx(scene);
const handCursor = new THREE.Vector2();
let lastOrbitTime = -Infinity;

function burstHand(kind) {
  handMagicVfx.burstGesture(kind, handCursor.x, handCursor.y);
}

gestureCtrl = createHandGestureController({
  onCursorMove(x, y, opts) {
    handCursor.set(x, y);
    handMagicVfx.setCursor(x, y, opts);
    if (opts && opts.handCount > 0) {
      const ny = Number.isFinite(opts.ndcY) ? opts.ndcY : y;
      const worldY = THREE.MathUtils.clamp(6.8 + ny * 5.6, 1.2, 12.8);
      tree.setHandRipple?.(worldY, opts.pinching ? 1.0 : 0.72);
    } else {
      lastOrbitTime = -Infinity;
    }
  },
  onOpenPalm() {
    ensureLitForGesture();
    burstHand('openPalm');
    gestureOrchestra.playOpenPalm();
    if (focused) actions.unfocus();
    if (activeRoom) actions.exitRoom({ instant: true, silent: true });
    actions.galaxy(true);
    if (!PURE && !directorMode) showToast('✋ 五指张开 · 圣诞树化作流光星海散开！', 2400);
  },
  onClosedFist() {
    ensureLitForGesture();
    burstHand('closedFist');
    gestureOrchestra.playClosedFist();
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    if (focused) actions.unfocus();
    if (activeRoom) actions.exitRoom({ instant: true, silent: true });
    let changed = false;
    if (S.galT > 0.5) { S.galT = 0; changed = true; }
    if (S.heartT > 0.5) { S.heartT = 0; changed = true; }
    if (changed) {
      fx.sparkle(new THREE.Vector3(0, 6.0, 0), cur.spark, 220, 4.5);
      tree.triggerGatherShimmer?.();
      audio.cue.morph();
      syncButtons();
    }
    actions.resetCam();
    if (!PURE && !directorMode) showToast('✊ 握拳聚拢 · 繁星重聚为皇家圣诞树', 2400);
  },
  onPinchPhoto() {
    ensureLitForGesture();
    burstHand('pinch');
    gestureOrchestra.playPinchPhoto();
    if (activeRoom) actions.exitRoom({ instant: true, silent: true });
    const total = cardsSys.cards.length || 1;
    gestureCardIdx = ((focused ? focused.i + 1 : gestureCardIdx + 1) % total + total) % total;
    actions.focusCard(gestureCardIdx);
    if (!PURE && !directorMode) showToast(`🤏 隔空抽取第 ${gestureCardIdx + 1}/${total} 张圣诞照片贺卡（握拳收起）`, 2600);
  },
  onPinchRelease() {
    // Keep photo gently open until user makes a fist or taps close.
  },
  onVictoryConfess() {
    ensureLitForGesture();
    burstHand('victory');
    gestureOrchestra.playVictoryConfess();
    if (focused) actions.unfocus();
    actions.launchHeartFireworks();
    if (!PURE && !directorMode) showToast('✌️ 比耶成功 · 极光加冕玫瑰金告白烟花绽放！', 3200);
  },
  onPointWish() {
    ensureLitForGesture();
    burstHand('pointUp');
    gestureOrchestra.playPointWish();
    if (focused) actions.unfocus();
    actions.lanterns(10);
    if (!PURE && !directorMode) showToast('☝️ 指天祈愿 · 皇家许愿天灯携星光升空！', 2600);
  },
  onThumbsUpSanta() {
    ensureLitForGesture();
    burstHand('victory');
    audio.cue.gestureThumbsUp?.();
    if (focused) actions.unfocus();
    if (activeRoom) actions.exitRoom({ instant: true, silent: true });
    actions.santa();
    if (!PURE && !directorMode) showToast('👍 隔空召唤：圣诞老人驯鹿雪橇正飞向圣诞树！', 3000);
  },
  onOrbitDelta(dAzimuth, dPolar) {
    // One palm pulse per sweep, while the orchestra meters the continuous notes.
    if (S.time - lastOrbitTime > .45) burstHand('openPalm');
    lastOrbitTime = S.time;
    gestureOrchestra.playOrbitShimmer(clamp(Math.hypot(dAzimuth, dPolar) / .12));
    if (directorMode || focused || grandShowcase?.isActive?.() || tourActive) return;
    if (S.intro < 0) return;
    cancelIntroReveal();
    if (confessUi) releaseConfession();
    if (camGlide) { camGlide = null; syncControlsFromCamera(compatTarget); }
    lastInteract = S.time;
    const minPol = controls.minPolarAngle;
    const maxPol = controls.maxPolarAngle;
    const nextAz = controls.azimuthAngle + (Number.isFinite(dAzimuth) ? dAzimuth : 0);
    const nextPol = clamp(controls.polarAngle + (Number.isFinite(dPolar) ? dPolar : 0), minPol, maxPol);
    controls.rotateTo(nextAz, nextPol, false);
    controls.update(0);
    if (!activeRoom && camera.position.y < 1.15) {
      camera.position.y = 1.15;
      syncControlsFromCamera(compatTarget);
    }
    controls.getTarget(compatTarget, false);
  },
  onZoomDelta(dollyDelta) {
    burstHand('twoHandZoom');
    gestureOrchestra.playZoomGlide(dollyDelta);
    if (directorMode || focused || grandShowcase?.isActive?.() || tourActive) return;
    if (S.intro < 0) return;
    cancelIntroReveal();
    if (confessUi) releaseConfession();
    if (camGlide) { camGlide = null; syncControlsFromCamera(compatTarget); }
    lastInteract = S.time;
    const minD = activeRoom ? 1.2 : 9.0;
    const maxD = activeRoom ? 9.5 : 58.0;
    const delta = Number.isFinite(dollyDelta) ? dollyDelta : 0;
    const nextDist = clamp(controls.distance - delta, minD, maxD);
    controls.dollyTo(nextDist, false);
    controls.update(0);
    if (!activeRoom && camera.position.y < 1.15) {
      camera.position.y = 1.15;
      syncControlsFromCamera(compatTarget);
    }
    controls.getTarget(compatTarget, false);
  },
  onToast: (msg, ms) => {
    if (!PURE && !directorMode) showToast(msg, ms || 2600);
  },
  onStateChange: ({ enabled }) => {
    handMagicVfx.setActive(enabled);
    syncButtons();
    studio?.sync?.();
  },
});

const storybook = createStorybookAlbum({
  onCelebrate: () => { storybook.close(); actions.celebrate(); },
  onChapter: (ch) => {
    storybook.close();
    switch (ch) {
      case 'bridge':
      case 'waterfall': actions.flyPreset(ch); break;
      case 'ballroom':
      case 'clocktower':
      case 'treasury': actions.enterRoom(ch); break;
      case 'waltz': actions.flyPreset('hero'); actions.triggerWaltz(); break;
      case 'dawn': actions.setTheme(4); actions.flyPreset('hero'); break;
    }
  },
  onOpenWish: () => { storybook.close(); actions.openWishComposer(); },
  onReLaunchWish: (text, style) => { storybook.close(); wishRitual.launchWish(text, style); },
  onPostcard: () => actions.snap({ postcard: true }),
  onExportZip: () => actions.exportKeepsakeZip(),
});

studio = createDirectorStudio({
  themes: THEMES,
  getThemeIdx: () => themeIdx,
  onSelectTheme: (idx) => actions.setTheme(idx),
  getTreeDress: () => tree.getTreeDress?.() ?? treeDressIdx,
  onTreeDress: (idx) => actions.setTreeDress(idx),
  onFlyPreset: (id) => actions.flyPreset(id),
  onEnterRoom: (roomId) => (walker?.isActive?.() ? walker.teleportToRoom(roomId) : actions.enterRoom(roomId)),
  getActiveRoom: () => activeRoom,
  onSnowLevel: (lvl) => actions.setSnowLevel(lvl),
  getSnowLevel: () => snowLevel,
  onAuroraBurst: () => actions.auroraBurst(),
  onCelebrate: () => actions.celebrate(),
  onToggleMusicBox: () => actions.toggleMusicBox(),
  isMusicBoxOn: () => !!audio.isMusicBoxOn?.(),
  onOpenWish: () => actions.openWishComposer(),
  onOpenStorybook: () => storybook.open('cover'),
  onSnapshot: () => actions.snap({ postcard: true }),
  onExportKeepsake: () => actions.exportKeepsakeZip(),
  onHeartFirework: () => actions.launchHeartFireworks(),
  onTour: () => actions.tour(),
  onGrandShowcase: () => actions.grandShowcase(),
  onToggleWalker: () => actions.walkMode(),
  isWalkerActive: () => !!walker?.isActive?.(),
  onToggleGesture: () => actions.gesture(),
  isGestureOn: () => !!gestureCtrl?.isEnabled?.(),
  initialQuality: currentQualityTier,
  getQuality: () => currentQualityTier,
  onQuality: (tier) => applyQualityPreset(tier, { persist: true, silent: false }),
  handleHotkeys: false,
});

// ---------------------------------------------------------------- Minecraft-style free-roaming walker system (v21)
avatar = createAvatarCharacter(scene);
worldCollider = createWorldCollider({
  ALL_ROOMS,
  cathedralPos: arch.cathedralPos,
  cathedralYaw: arch.cathedralYaw ?? 0.60,
  treeRadius,
});

function buildWalkerInteractables() {
  scene.updateMatrixWorld(true);
  const items = [];
  const seenKeys = new Set();
  const posOf = (obj, overrideY = null) => {
    if (!obj?.getWorldPosition) return null;
    obj.getWorldPosition(walkerInteractPosTmp);
    const x = walkerInteractPosTmp.x;
    const y = overrideY !== null ? overrideY : walkerInteractPosTmp.y;
    const z = walkerInteractPosTmp.z;
    if (!Number.isFinite(x + y + z)) return null;
    return [x, y, z];
  };

  // 1) Palace 3 ground-floor interiors (ballroom, conservatory, salon)
  for (const m of (palaceInteriors.pickables || [])) {
    const prop = m?.userData?.indoorProp;
    if (!prop) continue;
    const key = `${prop.room}:${prop.kind}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    if (key === 'ballroom:organ') {
      const p = posOf(m, 1.0);
      if (p) items.push({ id: 'ballroom_organ', roomId: 'ballroom', icon: '🎹', label: '奏响巴洛克管风琴', pos: p, radius: 4.8, onInteract: () => actions.playOrgan(prop) });
    } else if (key === 'ballroom:piano') {
      const p = posOf(m, 0.9);
      if (p) items.push({
        id: 'ballroom_piano', roomId: 'ballroom', icon: '🎹', label: '弹奏音乐会三角钢琴', pos: p, radius: 3.8,
        onInteract: () => {
          palaceInteriors.triggerProp(prop, S.time);
          if (audio.cue.pianoRecital) audio.cue.pianoRecital();
          else { audio.play('glockenspiel', 0.42, 0.03); audio.play('bell_tree', 0.30, 0.02, 0.14); }
          discover('palace');
          if (!PURE && !directorMode) showToast('🎹 音乐会三角钢琴奏响冬夜清音，音符微光升腾');
        },
      });
    } else if (key === 'ballroom:chandelier') {
      const p = posOf(m, 0.9);
      if (p) items.push({
        id: 'ballroom_chandelier', roomId: 'ballroom', icon: '✨', label: '点亮水晶吊灯星尘', pos: p, radius: 4.4,
        onInteract: () => {
          palaceInteriors.triggerProp(prop, S.time);
          audio.cue.orb();
          discover('palace');
          if (!PURE && !directorMode) showToast('✨ 皇家水晶吊灯星尘绽放，金色微光洒满宴会厅');
        },
      });
    } else if (key === 'ballroom:hearth') {
      const p = posOf(m, 1.0);
      if (p) items.push({
        id: 'ballroom_hearth', roomId: 'ballroom', icon: '🔥', label: '拨旺宴会厅壁炉', pos: p, radius: 3.8,
        onInteract: () => {
          palaceInteriors.triggerProp(prop, S.time);
          audio.cue.brazier();
          discover('palace');
          if (!PURE && !directorMode) showToast('🔥 皇家壁炉暖火跃动，金色火星映亮大厅');
        },
      });
    } else if (key === 'conservatory:fountain') {
      const p = posOf(m, 1.0);
      if (p) items.push({
        id: 'conservatory_fountain', roomId: 'conservatory', icon: '💧', label: '唤醒星光水晶喷泉', pos: p, radius: 4.8,
        onInteract: () => {
          palaceInteriors.triggerProp(prop, S.time);
          if (audio.cue.fountainBallet) audio.cue.fountainBallet();
          else { audio.cue.iceFrost(); audio.play('shimmer_med', 0.30, 0.03, 0.08); }
          discover('palace');
          if (!PURE && !directorMode) showToast('💧 星光水晶喷泉流光涌动，折射出冰蓝星雾');
        },
      });
    } else if (key === 'salon:cat') {
      const p = posOf(m, 0.5);
      if (p) items.push({ id: 'salon_cat', roomId: 'salon', icon: '🐱', label: '轻抚壁炉橘猫', pos: p, radius: 4.2, onInteract: () => actions.petCat(prop) });
    } else if (key === 'salon:cocoa') {
      const p = posOf(m, 0.9);
      if (p) items.push({
        id: 'salon_cocoa', roomId: 'salon', icon: '☕', label: '品尝皇家热可可', pos: p, radius: 2.3,
        onInteract: () => {
          palaceInteriors.triggerProp(prop, S.time);
          audio.play('ding_hi', 0.34, 0.04);
          audio.play('shimmer_med', 0.28, 0.03, 0.08);
          discover('palace');
          if (!PURE && !directorMode) showToast('☕ 皇家银器热可可氤氲飘香，暖心特调已备好');
        },
      });
    } else if (key === 'salon:hearth') {
      const p = posOf(m, 1.0);
      if (p) {
        p[2] -= 1.35; // Offset south of the cat cushion so approaching the hearth rug always prioritizes the cat
        items.push({
          id: 'salon_hearth', roomId: 'salon', icon: '🔥', label: '拨旺书房壁炉', pos: p, radius: 2.4,
          onInteract: () => {
            palaceInteriors.triggerProp(prop, S.time);
            audio.cue.brazier();
            discover('palace');
            if (!PURE && !directorMode) showToast('🔥 书房壁炉暖火跃动，松木幽香弥漫室内');
          },
        });
      }
    }
  }

  // 2) Chapel, Observatory, Clocktower, Treasury signature interactables
  for (const m of (chapelInterior.pickables || [])) {
    if (m?.userData?.indoorProp?.kind === 'choir') {
      const p = posOf(m, 1.0);
      if (p) items.push({ id: 'chapel_choir', roomId: 'chapel', icon: '🎶', label: '聆听哥特圣殿天使圣歌', pos: p, radius: 4.5, onInteract: () => actions.playChoir(m.userData.indoorProp) });
      break;
    }
  }
  for (const m of (observatory.pickables || [])) {
    if (m?.userData?.indoorProp?.kind === 'orrery') {
      const p = posOf(m, 18.2);
      if (p) items.push({ id: 'observatory_orrery', roomId: 'observatory', icon: '🪐', label: '启动黄铜星盘仪连珠', pos: p, radius: 4.8, onInteract: () => actions.alignOrrery(m.userData.indoorProp) });
      break;
    }
  }
  for (const m of (clocktowerInterior.pickables || [])) {
    const prop = m?.userData?.palaceProp || m?.userData?.indoorProp;
    if (prop?.room === 'clocktower' && prop.kind === 'carillon') {
      const p = posOf(m, 13.6);
      if (p) items.push({ id: 'clocktower_carillon', roomId: 'clocktower', icon: '🕰️', label: '鸣响钟楼青铜编钟', pos: p, radius: 4.8, onInteract: () => actions.triggerCarillon(prop) });
      break;
    }
  }
  for (const m of (treasuryInterior.pickables || treasuryInterior.hitTargets || [])) {
    const prop = m?.userData?.palaceProp || m?.userData?.indoorProp;
    if (prop?.room === 'treasury' && prop.kind === 'faberge') {
      const p = posOf(m, -5.0);
      if (p) items.push({ id: 'treasury_faberge', roomId: 'treasury', icon: '💎', label: '唤醒皇家法贝热彩蛋', pos: p, radius: 5.0, onInteract: () => actions.triggerFaberge(prop) });
      break;
    }
  }

  // 3) Outdoor courtyard & south bank interactables (20+ targets)
  const seenGifts = new Set();
  for (const m of (deco.pickables || [])) {
    const gift = m?.userData?.gift;
    if (!gift || seenGifts.has(gift)) continue;
    seenGifts.add(gift);
    const p = posOf(gift.g, 0.6);
    if (p) {
      items.push({
        id: `outdoor_gift_${gift.id}`,
        roomId: null,
        icon: '🎁',
        label: '打开圣诞树下盲盒礼物',
        pos: p,
        radius: 4.6,
        onInteract: () => actions.openGift(gift),
      });
    }
  }

  if (props.snowman?.g) {
    const p = posOf(props.snowman.g, 0.9);
    if (p) {
      items.push({
        id: 'outdoor_snowman', roomId: null, icon: '⛄', label: '和提灯雪人打招呼', pos: p, radius: 3.6,
        onInteract: () => {
          props.snowman.trigger(S.time);
          props.snowman.g.getWorldPosition(worldTmp);
          worldTmp.y += 2.0;
          fx.sparkle(worldTmp, [0.8, 0.9, 1], 110, 2.2);
          audio.cue.toy();
          discover('village');
          if (!PURE && !directorMode) showToast('⛄ 提灯雪人脱帽行礼，扬起一捧晶莹雪花！');
        },
      });
    }
  }

  (props.reindeer || []).forEach((rd, idx) => {
    const p = posOf(rd?.g, 0.9);
    if (p) {
      items.push({
        id: `outdoor_reindeer_${idx}`, roomId: null, icon: '🦌', label: '唤醒极光发光驯鹿', pos: p, radius: 3.8,
        onInteract: () => actions.reindeerLeap(rd),
      });
    }
  });

  if (arch.carousel?.g) {
    const p = posOf(arch.carousel.g, 1.0);
    if (p) {
      items.push({
        id: 'outdoor_carousel', roomId: null, icon: '🎠', label: '加速旋转木马', pos: p, radius: 6.2,
        onInteract: () => {
          arch.carousel.trigger();
          arch.carousel.g.getWorldPosition(worldTmp);
          worldTmp.y += 4.5;
          fx.sparkle(worldTmp, cur.spark, 200, 3.5);
          audio.cue.toy();
          discover('village');
          if (!PURE && !directorMode) showToast('🎠 皇家旋转木马欢快提速，星灯乐章洒满雪夜！');
        },
      });
    }
  }

  if (arch.ferris?.g) {
    const p = posOf(arch.ferris.g, 1.0);
    if (p) {
      items.push({
        id: 'outdoor_ferris', roomId: null, icon: '🎡', label: '点亮摩天轮彩虹跑马灯', pos: p, radius: 7.5,
        onInteract: () => actions.ferrisChase(),
      });
    }
  }

  // Cathedral bell chime plaza point (west side of cathedral portico, clear of chapel door & clocktower portal)
  if (arch.cathedralPos) {
    const cYaw = arch.cathedralYaw ?? 0.60;
    const cosY = Math.cos(cYaw);
    const sinY = Math.sin(cYaw);
    const bx = arch.cathedralPos.x + (-4.5 * cosY + 5.2 * sinY);
    const bz = arch.cathedralPos.z + (4.5 * sinY + 5.2 * cosY);
    items.push({
      id: 'outdoor_cathedral_bell', roomId: null, icon: '🔔', label: '敲响哥特教堂钟声', pos: [bx, 1.0, bz], radius: 4.2,
      onInteract: () => actions.cathedralBell(),
    });
  }

  const seenBraziers = new Set();
  const seenNutcrackers = new Set();
  const seenStalls = new Set();
  for (const m of (arch.pickables || [])) {
    const ud = m?.userData;
    if (!ud) continue;
    if (ud.brazier && !seenBraziers.has(ud.brazier)) {
      seenBraziers.add(ud.brazier);
      const bz = ud.brazier;
      const p = posOf(bz.g, 0.9);
      if (p) {
        items.push({
          id: `outdoor_brazier_${seenBraziers.size}`, roomId: null, icon: '🔥', label: '拨旺广场篝火盆', pos: p, radius: 3.6,
          onInteract: () => {
            bz.trigger(S.time);
            bz.g.getWorldPosition(worldTmp);
            worldTmp.y += 1.4;
            fx.sparkle(worldTmp, [1.0, 0.55, 0.16], 180, 3.4);
            audio.cue.brazier();
            discover('village');
            if (!PURE && !directorMode) showToast('🔥 广场篝火熊熊燃起，暖红星火融化冬夜寒意！');
          },
        });
      }
    } else if (ud.nutcracker && !seenNutcrackers.has(ud.nutcracker)) {
      seenNutcrackers.add(ud.nutcracker);
      const nc = ud.nutcracker;
      const p = posOf(nc.g, 1.0);
      if (p) {
        items.push({
          id: `outdoor_nutcracker_${seenNutcrackers.size}`, roomId: null, icon: '💂', label: '向胡桃夹子卫兵敬礼', pos: p, radius: 3.6,
          onInteract: () => {
            nc.trigger(S.time);
            nc.g.getWorldPosition(worldTmp);
            worldTmp.y += 2.2;
            fx.sparkle(worldTmp, cur.spark, 150, 2.8);
            audio.cue.toy();
            discover('village');
            if (!PURE && !directorMode) showToast('💂 胡桃夹子卫兵抬手敬礼，奏起节日鼓点！');
          },
        });
      }
    } else if (ud.stall && !seenStalls.has(ud.stall)) {
      seenStalls.add(ud.stall);
      const st = ud.stall;
      const sp = st.pos ? [st.pos.x, 1.0, st.pos.z] : posOf(m, 1.0);
      if (sp) {
        items.push({
          id: `outdoor_stall_${seenStalls.size}`, roomId: null, icon: '🥨', label: '逛逛圣诞集市木摊', pos: sp, radius: 4.4,
          onInteract: () => {
            st.trigger(S.time);
            if (st.pos) fx.sparkle(st.pos, cur.spark, 160, 2.8);
            audio.cue.toy();
            discover('village');
            if (!PURE && !directorMode) showToast('🥨 圣诞集市香气四溢，热红酒与姜饼饼干闪闪发光！');
          },
        });
      }
    }
  }

  for (const m of (wonders.pickables || [])) {
    if (m?.userData?.pyramid) {
      const p = posOf(m, 1.0);
      if (p) items.push({ id: 'outdoor_pyramid', roomId: null, icon: '🕯️', label: '转动圣诞风车金字塔', pos: p, radius: 4.8, onInteract: () => actions.pyramid() });
      break;
    }
  }

  let iceArtAdded = false;
  let carriageAdded = false;
  for (const m of (plazaArt.pickables || [])) {
    if (!iceArtAdded && m?.userData?.iceArt) {
      iceArtAdded = true;
      const p = posOf(m, 1.0);
      if (p) {
        items.push({
          id: 'outdoor_ice_art', roomId: null, icon: '🦢', label: '轻触雕冰天鹅亭', pos: p, radius: 4.6,
          onInteract: () => {
            plazaArt.triggerIceArt?.(S.time);
            audio.cue.iceFrost();
            discover('plazaArt');
            if (!PURE && !directorMode) showToast('🦢 晶莹雕冰天鹅绽出冰蓝流光与霜花星尘！');
          },
        });
      }
    } else if (!carriageAdded && m?.userData?.carriage) {
      carriageAdded = true;
      const p = posOf(m, 1.0);
      if (p) {
        items.push({
          id: 'outdoor_carriage', roomId: null, icon: '🛷', label: '摇响复古马拉雪橇铜铃', pos: p, radius: 4.8,
          onInteract: () => {
            hooks.carriageBells(S.time);
            discover('plazaArt');
            if (!PURE && !directorMode) showToast('🛷 复古圣诞雪橇铜铃叮咚作响，骏马昂首致意！');
          },
        });
      }
    }
  }

  for (const m of (royalLife.pickables || [])) {
    if (m?.userData?.carolers) {
      const p = posOf(m, 1.0);
      if (p) items.push({ id: 'outdoor_carolers', roomId: null, icon: '🕯️', label: '聆听冬夜报佳音合唱', pos: p, radius: 4.4, onInteract: () => actions.singCarolers() });
      break;
    }
  }

  for (const m of (royalGateway.hitTargets || [])) {
    if (m?.userData?.royalArch) {
      const p = posOf(m, 1.0);
      if (p) items.push({ id: 'outdoor_gateway', roomId: null, icon: '🏛️', label: '点亮南岸凯旋星门', pos: p, radius: 7.0, onInteract: () => actions.triggerGateway() });
      break;
    }
  }

  (royalCanopy.hitTargets || []).forEach((m, idx) => {
    if (m?.userData?.royalCanopy) {
      const p = posOf(m, 1.0);
      if (p) items.push({ id: `outdoor_canopy_${idx}`, roomId: null, icon: '✨', label: '点亮皇家星灯天幕', pos: p, radius: 4.5, onInteract: () => actions.triggerCanopy() });
    }
  });

  // Grand north promenade spot beneath the Palace Astronomical Clock (clear of doors & portals)
  items.push({
    id: 'outdoor_palace_clock', roomId: null, icon: '🕰️', label: '敲响皇家天文钟', pos: [0, 1.0, -28.8], radius: 3.6,
    onInteract: () => actions.clockChime(),
  });

  // South courtyard wishing-lantern terrace
  items.push({
    id: 'outdoor_wish_stand', roomId: null, icon: '🏮', label: '放飞广场祈愿天灯', pos: [0, 0.8, 19.6], radius: 3.4,
    onInteract: () => {
      actions.lanterns(8);
      if (!PURE && !directorMode) showToast('🏮 祈愿天灯自前院升空，携星辉飘向冬宫夜幕！');
    },
  });

  // Dynamic moving targets (positions updated in-place in getInteractables with 0 per-frame allocation)
  const trainItem = props.train?.cars?.[0] ? {
    id: 'outdoor_train', roomId: null, icon: '🚂', label: '拉响圣诞小火车汽笛', pos: [0, 0.8, 12.2], radius: 4.4,
    onInteract: () => {
      props.train.trigger();
      props.train.cars[0].getWorldPosition(worldTmp);
      worldTmp.y += 1.0;
      fx.sparkle(worldTmp, [1, 1, 1], 140, 2.3);
      audio.cue.toy();
      discover('village');
      if (!PURE && !directorMode) showToast('🚂 蒸汽小火车鸣笛提速，白雾与火星划过广场！');
    },
  } : null;
  if (trainItem) items.push(trainItem);

  const gondolaItem = {
    id: 'outdoor_gondola', roomId: null, icon: '⛵', label: '聆听护城河贡多拉小夜曲', pos: [20.9, 0.8, 35.1], radius: 9.0,
    onInteract: () => actions.triggerGondola(),
  };
  items.push(gondolaItem);

  return { items, trainItem, gondolaItem };
}

const walkerInteractPack = buildWalkerInteractables();
function getWalkerInteractables() {
  if (walkerInteractPack.trainItem && props.train?.cars?.[0]) {
    props.train.cars[0].getWorldPosition(walkerInteractPosTmp);
    walkerInteractPack.trainItem.pos[0] = walkerInteractPosTmp.x;
    walkerInteractPack.trainItem.pos[1] = 0.8;
    walkerInteractPack.trainItem.pos[2] = walkerInteractPosTmp.z;
  }
  const gp = royalGateway.getGondolaPose?.();
  if (gp && Number.isFinite(gp.x) && Number.isFinite(gp.z)) {
    walkerInteractPack.gondolaItem.pos[0] = gp.x;
    walkerInteractPack.gondolaItem.pos[1] = 0.8;
    walkerInteractPack.gondolaItem.pos[2] = gp.z;
  }
  return walkerInteractPack.items;
}

walker = createAvatarWalker({
  scene,
  camera,
  domElement: canvas,
  avatar,
  collider: worldCollider,
  audio,
  getInteractables: getWalkerInteractables,
  onNearDoor: (roomId) => {
    walkerNearDoorCache = roomId || null;
    if (roomId) openRoomDoor(roomId, S.time);
  },
  onRoomChange: (nextRoomId, prevRoomId, meta) => {
    const next = nextRoomId && ALL_ROOMS[nextRoomId] ? nextRoomId : null;
    const prev = prevRoomId && ALL_ROOMS[prevRoomId] ? prevRoomId : null;
    activeRoom = next;
    if (meta?.seamless) {
      if (next) openRoomDoor(next, S.time);
      if (prev) openRoomDoor(prev, S.time);
    }
    syncActiveRoomDoors(next, !meta?.seamless);
    if (next) {
      discover('palace');
      if (next === 'clocktower' && meta?.portal) audio.cue.clockTick?.();
    }
    const inRoom = !!next;
    if (inRoom !== lastIndoorAcoustic) {
      lastIndoorAcoustic = inRoom;
      audio.setIndoorAcoustic?.(inRoom);
    }
    if (meta?.portal) {
      syncInstantLighting(next);
      postPipeline.setIndoorMix(inRoom ? 1.0 : 0.0, 0);
    } else {
      markShadowsDirty();
    }
    syncRoomUI();
  },
  onInteract: (item) => {
    if (typeof item?.onInteract === 'function') item.onInteract(item);
  },
  onStateChange: (st) => {
    const isNow = !!st?.active;
    walkerNearDoorCache = isNow ? (st.nearDoorRoom || null) : null;
    if (walkerWasActive && !isNow) {
      avatarFootprint.visible = false;
      const lastPoolIdx = env.pools.length - 1;
      if (lastPoolIdx >= 0 && allPools.length + 1 < env.pools.length) {
        env.pools[lastPoolIdx].set(0, -100, 0, 0);
      }
      controls.enabled = !focused;
      applyRoomControls(activeRoom);
      if (Array.isArray(st?.lookTarget) && st.lookTarget.length === 3) {
        walkerLookTargetTmp.set(st.lookTarget[0], st.lookTarget[1], st.lookTarget[2]);
        syncControlsFromCamera(walkerLookTargetTmp);
      } else {
        syncControlsFromCamera(compatTarget);
      }
      lastInteract = S.time;
      markShadowsDirty();
      syncRoomUI();
      updateDockIdle(performance.now(), true);
    } else if (!walkerWasActive && isNow) {
      controls.enabled = false;
      updateDockIdle(performance.now(), true);
    }
    walkerWasActive = isNow;
    syncButtons();
    studio?.sync?.();
  },
  showToast: (msg, ms) => {
    if (!PURE && !directorMode) showToast(msg, ms);
  },
  isPure: () => PURE,
});
$('go')?.addEventListener('click', () => actions.light());
$('intro')?.addEventListener('click', () => { if (S.intro < 0) actions.light(); });
$('toggleUi')?.addEventListener('click', () => actions.toggleUi());
$('guideBtn')?.addEventListener('click', () => actions.guide());
$('flipBtn')?.addEventListener('click', () => actions.flip());
function syncCardDialogFields() {
  if (!focused) return;
  const total = cardsSys.cards.length || 1;
  if ($('cardDlgTitle')) $('cardDlgTitle').textContent = `💌 编辑第 ${focused.i + 1} 张卡片`;
  if ($('cardBlessInput')) $('cardBlessInput').value = focused.blessing || '';
  if ($('cardSigInput')) $('cardSigInput').value = focused.signature ?? '';
  if ($('cardPhotoCaption')) $('cardPhotoCaption').value = focused.photoCaption || '';
  if ($('applyAllSig')) $('applyAllSig').checked = false;
  const hint = document.querySelector('#cardDialog .card-photo-nav-hint');
  if (hint) hint.textContent = `第 ${focused.i + 1} / ${total} 张圣诞树照片`;
}
$('prevCardBtn')?.addEventListener('click', () => actions.stepCard(-1));
$('nextCardBtn')?.addEventListener('click', () => actions.stepCard(1));
$('btnPhotoPrev')?.addEventListener('click', () => actions.cyclePhotoCard(-1));
$('btnPhotoNext')?.addEventListener('click', () => actions.cyclePhotoCard(1));
$('closeFocusBtn')?.addEventListener('click', () => actions.unfocus());
$('editBless')?.addEventListener('click', () => actions.openCardEditor());
$('replaceCardPhotoBtn')?.addEventListener('click', () => $('singleCardFile')?.click());
$('singleCardFile')?.addEventListener('change', (e) => {
  const f = e.target.files?.[0]; e.target.value = '';
  if (!f || !focused) return;
  const im = new Image();
  im.onload = () => {
    const cap = $('cardPhotoCaption')?.value || '';
    cardsSys.setCardPhoto(focused, im, cap, true);
    focused.flipped = false;
    showToast(`📷 已更新第 ${focused.i + 1} 张卡片正面照片（已本地保存）`);
  };
  im.src = URL.createObjectURL(f);
});
$('saveCardBtn')?.addEventListener('click', () => {
  if (!focused) return;
  const txt = ($('cardBlessInput')?.value || '').trim();
  const sig = $('cardSigInput')?.value ?? '';
  const cap = $('cardPhotoCaption')?.value ?? '';
  if (txt) cardsSys.setBlessing(focused, txt, sig, true);
  if ($('applyAllSig')?.checked) cardsSys.setAllSignatures(sig);
  if (focused.photoDataUrl && cap !== focused.photoCaption) {
    const im = new Image();
    im.onload = () => cardsSys.setCardPhoto(focused, im, cap, true);
    im.src = focused.photoDataUrl;
  }
  focused.flipped = true;
  discover('card');
  $('cardDialog')?.close();
  showToast(`✦ 第 ${focused.i + 1} 张卡片已保存（刷新不丢失）`);
});
$('resetCardBtn')?.addEventListener('click', () => {
  if (!focused) return;
  cardsSys.resetCard(focused);
  if ($('cardBlessInput')) $('cardBlessInput').value = focused.blessing || '';
  if ($('cardSigInput')) $('cardSigInput').value = focused.signature || '';
  if ($('cardPhotoCaption')) $('cardPhotoCaption').value = '';
  showToast(`已恢复第 ${focused.i + 1} 张卡片默认图文`);
});
function runDockAct(a) {
  if (a === 'firework') actions.volley();
  else if (a && typeof actions[a] === 'function') actions[a]();
  lastInteract = S.time;
}
$('bar')?.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'btnMoreDock') { setMoreDock(!moreDockOpen); lastInteract = S.time; return; }
  setMoreDock(false);
  runDockAct(b.dataset.act);
});
// Repeatable toggles keep the popover open; scene actions close it so the view is unobstructed.
const MORE_DOCK_KEEP_OPEN = new Set(['music', 'sfx', 'theme', 'snow', 'cycleQuality']);
$('moreDock')?.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (!MORE_DOCK_KEEP_OPEN.has(a)) setMoreDock(false);
  runDockAct(a);
});
document.addEventListener('pointerdown', (e) => {
  if (!moreDockOpen) return;
  if (e.target?.closest?.('#moreDock, #btnMoreDock')) return;
  setMoreDock(false);
}, true);
for (const ev of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']) {
  window.addEventListener(ev, noteUiActivity, { passive: true, capture: true });
}
window.addEventListener('pointermove', (e) => {
  if (fabergeDockHiddenUntil > S.time && e.clientY >= innerHeight - 96) {
    fabergeDockHiddenUntil = -1;
    syncCinemaDock();
  }
}, { passive: true });
$('roomBar')?.addEventListener('click', (e) => {
  const roomBtn = e.target.closest('[data-room]');
  if (roomBtn) { actions.enterRoom(roomBtn.dataset.room); lastInteract = S.time; return; }
  if (e.target.closest('#exitRoomBtn')) { actions.exitRoom(); lastInteract = S.time; }
});

// Gift Studio dialog bindings
$('giftUploadZone')?.addEventListener('click', () => $('giftFile')?.click());
$('giftUploadZone')?.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('giftFile')?.click(); } });
$('includeRoseToggle')?.addEventListener('change', (e) => customGifts.setIncludeDefaultRose(e.target.checked));
$('pickMusicBtn')?.addEventListener('click', () => $('musicFile')?.click());
$('testDropBtn')?.addEventListener('click', () => { $('giftDialog')?.close(); actions.santaDrop(null, true); });
$('giftQueueList')?.addEventListener('click', (e) => {
  const prev = e.target.closest('[data-preview]');
  if (prev) { $('giftDialog')?.close(); actions.santaDrop(prev.dataset.preview, true); return; }
  const del = e.target.closest('[data-del]');
  if (del) { customGifts.remove(del.dataset.del); showToast('已从空投队列移除该礼物'); }
});
document.querySelectorAll('.copy-prompt').forEach((btn) => {
  btn.addEventListener('click', () => {
    const pre = btn.closest('.prompt-card')?.querySelector('pre');
    if (!pre) return;
    navigator.clipboard?.writeText(pre.textContent).then(() => showToast('已复制 AI 3D 建模提示词，可粘贴到 Tripo3D / Meshy / 混元 3D'));
  });
});

// Mandatory Safari fallback for <dialog closedby="any"> light-dismiss
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (e, d) => { const r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  document.querySelectorAll('dialog[closedby="any"]').forEach((d) => {
    let pressedOutside = false;
    d.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, d); });
    d.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e, d)) d.close(); });
  });
}

async function handleImageFiles(fileList) {
  const files = [...fileList].filter((f) => f.type.startsWith('image/'));
  if (!files.length) return;
  const imgs = await Promise.all(files.map((f) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = URL.createObjectURL(f); })));
  cardsSys.addPhotos(imgs);
  if (S.intro < 0) { actions.light(); S.intro = 12; }
  if (S.intro >= I.full && S.heartT < 0.5) actions.heart();
  showToast(`📷 已将 ${imgs.length} 张照片挂上圣诞树与爱心照片墙`);
}
async function handleGiftFiles(fileList) {
  try {
    const added = await customGifts.addFiles(fileList);
    if (added.length) showToast(`🎁 已加入 ${added.length} 件圣诞老人空投礼物（每次点圣诞老人依次掉落）`);
  } catch (err) {
    showToast(`⚠️ 模型读取失败：请确认导出为标准 .glb / .gltf 格式`);
    console.error(err);
  }
}
function handleMusicFile(file) {
  if (!file) return;
  const name = audio.setCustomMusic(file);
  syncButtons();
  if (name) showToast(`🎵 已切换背景配乐：${name}`);
}
async function handleSmartDrop(fileList) {
  const files = [...fileList];
  const glbs = files.filter((f) => /\.(glb|gltf)$/i.test(f.name));
  const audios = files.filter((f) => f.type.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|flac)$/i.test(f.name));
  const imgs = files.filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(f.name));
  if (glbs.length) await handleGiftFiles(glbs);
  if (audios.length) handleMusicFile(audios[0]);
  if (imgs.length) {
    if ($('giftDialog')?.open) await handleGiftFiles(imgs);
    else await handleImageFiles(imgs);
  }
}
$('file')?.addEventListener('change', (e) => { handleImageFiles(e.target.files); e.target.value = ''; });
$('giftFile')?.addEventListener('change', (e) => { handleGiftFiles(e.target.files); e.target.value = ''; });
$('musicFile')?.addEventListener('change', (e) => { handleMusicFile(e.target.files?.[0]); e.target.value = ''; });
window.addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('dragging'); });
window.addEventListener('dragleave', (e) => { if (e.relatedTarget === null) document.body.classList.remove('dragging'); });
window.addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('dragging'); if (e.dataTransfer?.files?.length) handleSmartDrop(e.dataTransfer.files); });

// The album stops bubbling key events, so its toggle also listens during capture.
window.addEventListener('keydown', (e) => {
  if (PURE || e.isComposing || e.defaultPrevented) return;
  if (e.key === 'Escape' && storybook.isOpen()) {
    e.preventDefault();
    e.stopPropagation();
    storybook.close();
    return;
  }
  if (e.key.toLowerCase() !== 'j' || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
  if (document.activeElement?.matches('input, textarea, select, [contenteditable]') ||
      e.target?.matches?.('input, textarea, select, [contenteditable]') ||
      document.querySelector('dialog[open]:not(#storybookDialog)')) return;
  e.preventDefault();
  studio?.close();
  storybook.toggle();
}, true);

window.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || document.querySelector('dialog[open]')) return;
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
  const k = e.key.toLowerCase();
  if (S.intro >= 0) cancelIntroReveal();
  const inWalker = !!walker?.isActive?.();
  if (k === 'x' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    actions.walkMode();
    lastInteract = S.time;
    return;
  }
  if (!inWalker && activeRoom && !focused && WALK_KEY_SET.has(k)) {
    if (grandShowcase?.isActive?.()) stopGrandShowcase({ keepRoom: true });
    walkKeys.add(k);
    if (k.startsWith('arrow')) e.preventDefault();
    lastInteract = S.time;
    return;
  }
  const goRoom = (roomId) => (inWalker ? walker.teleportToRoom(roomId) : actions.enterRoom(roomId));
  if (k === ' ') { e.preventDefault(); S.intro < 0 ? actions.light() : actions.galaxy(); }
  else if (k === '1') goRoom('ballroom');
  else if (k === '2') goRoom('conservatory');
  else if (k === '3') goRoom('salon');
  else if (k === '4') goRoom('chapel');
  else if (k === '5') goRoom('observatory');
  else if (k === '6') goRoom('clocktower');
  else if (k === '7') goRoom('treasury');
  else if (k === '8') actions.aerialView();
  else if (k === 'h') actions.gesture(); else if (k === 'f') actions.volley(); else if (k === 'l') actions.lanterns();
  else if (k === 'w' && !activeRoom && !focused && !PURE && !document.body.classList.contains('pre')) { e.preventDefault(); actions.openWishComposer(); }
  else if (k === 's') actions.santa(); else if (k === 'g') actions.grandShowcase(); else if (k === 't') actions.theme(); else if (k === 'b') actions.snow();
  else if (k === 'c') actions.celebrate(); else if (k === 'o') actions.tour();
  else if (k === 'u') actions.upload(); else if (k === 'p') actions.snap(); else if (k === 'r') actions.replay(); else if (k === 'v') actions.toggleUi();
  else if (k === 'm') actions.music(); else if (k === 'n') actions.sfx(); else if (k === '0') actions.resetCam();
  else if (k === 'k') { if (!PURE && !document.body.classList.contains('pre')) { setMoreDock(false); studio?.toggle(); } }
  else if (k === '?' || (e.key === '/' && e.shiftKey)) actions.guide();
  else if (k === 'arrowleft' && focused) actions.stepCard(-1);
  else if (k === 'arrowright' && focused) actions.stepCard(1);
  else if (k === 'escape') {
    if (grandShowcase?.isActive?.()) stopGrandShowcase();
    else if (moreDockOpen) setMoreDock(false);
    else if (takeBackConfessionCamera()) { /* camera handed back */ }
    else if (focused) actions.unfocus();
    else if (studio?.isOpen()) studio.close();
    else if (activeRoom) actions.exitRoom();
  }
  else if (k === 'enter' && S.intro < 0) actions.light();
  lastInteract = S.time;
});
window.addEventListener('keyup', (e) => { walkKeys.delete(e.key.toLowerCase()); });
window.addEventListener('blur', () => { walkKeys.clear(); });

function pick(clientX, clientY) {
  ndc.set(clientX / innerWidth * 2 - 1, -(clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  let objs;
  if (activeRoom === 'chapel') {
    objs = [...(chapelInterior.pickables || [])];
  } else if (activeRoom === 'observatory') {
    objs = [...(observatory.pickables || [])];
  } else if (activeRoom === 'clocktower') {
    objs = clocktowerInterior.pickables;
  } else if (activeRoom === 'treasury') {
    objs = treasuryInterior.pickables || treasuryInterior.hitTargets || [];
  } else if (activeRoom) {
    objs = [
      ...(palaceInteriors.pickables || []),
      ...cardsSys.pickables.filter((m) => m.parent.visible),
    ];
  } else {
    objs = [
      ...cardsSys.pickables.filter((m) => m.parent.visible),
      ...(santa.root.visible ? santa.pickables : []),
      ...(palaceDecor.pickables || []),
      ...(palace.pickables || []),
      ...(royalLife.pickables || []),
      ...(royalGateway.hitTargets || []),
      ...(royalCanopy.hitTargets || []),
      ...(alpineWaterfall.hitTargets || []),
      ...deco.pickables,
      ...arch.pickables,
      ...props.pickables,
      ...(wonders.pickables || []),
      ...(skating.pickables || []),
      ...(marketCraft.pickables || []),
      ...(plazaArt.pickables || []),
    ];
  }
  return ray.intersectObjects(objs, false)[0] || null;
}
function hitsTree() {
  const o = ray.ray.origin, d = ray.ray.direction;
  for (let s = 0; s < 65; s += 0.25) {
    const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s;
    if (y < 0 || y > H + 1.5) continue;
    if (Math.hypot(x, z) < treeRadius(y) * 0.95 + 0.18) return true;
  }
  return false;
}
let down = null;
const worldTmp = new THREE.Vector3();
const MOON_VISIBLE_FALLBACK = new THREE.Vector3(0.43, 0.34, -0.835).normalize();
canvas.addEventListener('pointerdown', (e) => {
  if (walker?.isActive?.()) { down = null; lastInteract = S.time; return; }
  down = { x: e.clientX, y: e.clientY };
  lastInteract = S.time;
  if (S.intro >= 0) cancelIntroReveal();
  if (grandShowcase?.isActive?.()) stopGrandShowcase({ keepRoom: true });
  const wasGliding = !!camGlide;
  camGlide = null;
  if (tourActive) {
    tourActive = false;
    const insideNow = detectRoomAtPos(camera.position);
    tourDoorRoom = null;
    tourInsideRoom = null;
    if (insideNow) {
      activeRoom = insideNow;
      syncActiveRoomDoors(insideNow);
      applyRoomControls(insideNow);
      syncRoomUI();
    } else {
      syncActiveRoomDoors(activeRoom);
      syncButtons();
    }
    syncControlsFromCamera(compatTarget);
  } else if (wasGliding) {
    syncControlsFromCamera(compatTarget);
  }
  if (confessUi) releaseConfession(); // user takes the camera: restore dock + default FOV
}, { capture: true });
canvas.addEventListener('pointermove', (e) => {
  if (walker?.isActive?.()) { document.body.classList.remove('hover-pick'); return; }
  cursor.ndc = [e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1]; cursor.lastMove = S.time; cursor.active = true;
  if (!PURE) dustAt(e.clientX, e.clientY);
  const h = S.intro >= I.full ? pick(e.clientX, e.clientY) : null;
  cardsSys.cards.forEach((c) => (c.hovered = h && h.object.userData.card === c));
  document.body.classList.toggle('hover-pick', !!h);
});
canvas.addEventListener('pointerleave', () => { cursor.active = false; });
canvas.addEventListener('pointerup', (e) => {
  if (walker?.isActive?.()) { down = null; return; }
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { down = null; return; }
  down = null; lastInteract = S.time;
  if (S.intro < 0) { actions.light(); return; }
  if (S.intro < I.full) return;
  const h = pick(e.clientX, e.clientY);
  if (focused) { if (h && h.object.userData.card === focused) actions.flip(); else actions.unfocus(); return; }
  if (h) {
    const ud = h.object.userData;
    const prop = ud.palaceProp ?? ud.indoorProp;
    if (prop?.room === 'clocktower' && prop.kind === 'carillon') {
      actions.triggerCarillon(prop);
      return;
    }
    if (prop?.room === 'treasury') {
      if (prop.kind === 'faberge') actions.triggerFaberge(prop);
      return;
    }
    if (ud.indoorProp) {
      const kind = ud.indoorProp.kind;
      const room = ud.indoorProp.room;
      if (kind === 'cat') { actions.petCat(ud.indoorProp); return; }
      if (kind === 'organ') { actions.playOrgan(ud.indoorProp); return; }
      if (kind === 'choir') { actions.playChoir(ud.indoorProp); return; }
      if (kind === 'orrery') { actions.alignOrrery(ud.indoorProp); return; }
      if (room === 'chapel') {
        chapelInterior.triggerProp?.(ud.indoorProp, S.time);
        audio.cue.cathedral();
        discover('palace');
        return;
      }
      if (room === 'observatory') {
        observatory.triggerProp?.(ud.indoorProp, S.time);
        audio.cue.orb();
        discover('palace');
        return;
      }
      palaceInteriors.triggerProp(ud.indoorProp, S.time);
      if (kind === 'chandelier') { audio.cue.orb(); showToast('✨ 皇家水晶吊灯星尘绽放，金色微光洒满宴会厅'); }
      else if (kind === 'piano') {
        if (audio.cue.pianoRecital) audio.cue.pianoRecital();
        else { audio.play('glockenspiel', 0.42, 0.03); audio.play('bell_tree', 0.30, 0.02, 0.14); }
        showToast('🎹 音乐会三角钢琴奏响冬夜清音，音符微光升腾');
      }
      else if (kind === 'hearth') { audio.cue.brazier(); showToast('🔥 皇家壁炉暖火跃动，金色火星映亮大厅'); }
      else if (kind === 'fountain') {
        if (audio.cue.fountainBallet) audio.cue.fountainBallet();
        else { audio.cue.iceFrost(); audio.play('shimmer_med', 0.30, 0.03, 0.08); }
        showToast('💧 星光水晶喷泉流光涌动，折射出冰蓝星雾');
      }
      else if (kind === 'cocoa') { audio.play('ding_hi', 0.34, 0.04); audio.play('shimmer_med', 0.28, 0.03, 0.08); showToast('☕ 皇家银器热可可氤氲飘香，暖心特调已备好'); }
      else { audio.cue.toy(); }
      discover('palace');
      return;
    }
    if (ud.palaceClock) { actions.clockChime(); return; }
    if (ud.carolers) { actions.singCarolers(); return; }
    if (ud.royalArch) { actions.triggerGateway(); return; }
    if (ud.royalGondola) { actions.triggerGondola(); return; }
    if (ud.royalCanopy) { actions.triggerCanopy(); return; }
    if (ud.alpineWaterfall) { actions.triggerWaterfall(); return; }
    if (ud.enterRoom) {
      if (ud.enterRoom !== activeRoom) actions.enterRoom(ud.enterRoom);
      return;
    }
    if (ud.card) { actions.focusCard(ud.card.i); return; }
    if (ud.santa) { actions.santaDrop(); return; }
    if (ud.orb) { actions.orbPulse(); return; }
    if (ud.gift) { actions.openGift(ud.gift); return; }
    if (ud.cathedral) { actions.cathedralBell(); return; }
    if (ud.ferris) { actions.ferrisChase(); return; }
    if (ud.castle) { actions.castleFirework(); return; }
    if (ud.reindeer) { actions.reindeerLeap(ud.reindeer); return; }
    if (ud.brazier) { ud.brazier.trigger(S.time); ud.brazier.g.getWorldPosition(worldTmp); worldTmp.y += 1.4; fx.sparkle(worldTmp, [1.0, 0.55, 0.16], 180, 3.4); audio.cue.brazier(); discover('village'); return; }
    if (ud.nutcracker) { ud.nutcracker.trigger(S.time); ud.nutcracker.g.getWorldPosition(worldTmp); worldTmp.y += 2.2; fx.sparkle(worldTmp, cur.spark, 150, 2.8); audio.cue.toy(); discover('village'); return; }
    if (ud.train) { ud.train.trigger(); ud.train.cars[0].getWorldPosition(worldTmp); worldTmp.y += 1.0; fx.sparkle(worldTmp, [1, 1, 1], 140, 2.3); audio.cue.toy(); discover('village'); return; }
    if (ud.carousel) { ud.carousel.trigger(); ud.carousel.g.getWorldPosition(worldTmp); worldTmp.y += 4.5; fx.sparkle(worldTmp, cur.spark, 200, 3.5); audio.cue.toy(); discover('village'); return; }
    if (ud.stall) { ud.stall.trigger(S.time); fx.sparkle(ud.stall.pos, cur.spark, 160, 2.8); audio.cue.toy(); discover('village'); return; }
    if (ud.pyramid) { actions.pyramid(); return; }
    if (ud.skater) { actions.triggerWaltz(); discover('skaters'); return; }
    if (ud.bistro) { marketCraft.triggerBistro?.(ud.bistro, S.time); discover('village'); return; }
    if (ud.iceArt) { plazaArt.triggerIceArt?.(S.time); audio.cue.iceFrost(); discover('plazaArt'); return; }
    if (ud.carriage) { hooks.carriageBells(S.time); discover('plazaArt'); return; }
    if (ud.snowman) { ud.snowman.trigger(S.time); ud.snowman.g.getWorldPosition(worldTmp); worldTmp.y += 2.0; fx.sparkle(worldTmp, [0.8, 0.9, 1], 110, 2.2); audio.cue.toy(); discover('village'); return; }
  }
  if (activeRoom) return; // inside a palace room, ignore outdoor sky/ground click fallbacks
  if (S.gal > 0.5 || S.heart > 0.5) { if (S.heart > 0.5) actions.heart(); else actions.galaxy(); return; }
  if (hitsTree()) { actions.galaxy(); return; }
  // Personal wish stars first: their pick tolerance (<= 0.055 NDC) is far tighter than the ~7° moon zone,
  // and new wish stars can settle inside the moon halo.
  const wishHit = wishRitual.pickWishStar?.(ndc.x, ndc.y, camera, S.time);
  if (wishHit) {
    // pickWishStar already pulsed the star via onPulseStar -> env.pulseWishStar
    audio.play('shimmer_med', 0.30, 0.03);
    if (wishHit.text) showToast(WISH_ECHO(wishHit.text), 3800);
    return;
  }
  // Single hit zone on the one visible moon disc (the old 13°-off MOON_DIR ghost zone is gone).
  if (ray.ray.direction.dot(env.MOON_VISIBLE_DIR || MOON_VISIBLE_FALLBACK) > 0.992) { actions.moonMeteor(); return; }
  if (ray.ray.direction.y > 0.03) { actions.firework(ndc.x, ndc.y, e.shiftKey ? 'heart' : undefined); return; }
  const tGround = (-0.02 - ray.ray.origin.y) / ray.ray.direction.y;
  if (tGround > 0 && tGround < 100) {
    const gp = ray.ray.origin.clone().addScaledVector(ray.ray.direction, tGround);
    const gr = Math.hypot(gp.x, gp.z);
    if ((gr >= 4.55 && gr <= 7.05) || (gr >= 7.75 && gr <= 11.75)) actions.iceFrost(gp.x, gp.z);
    else { fx.sparkle(gp, [0.8, 0.85, 1.0], 80, 2); audio.cue.toy(); }
  }
});

// 2D cursor gold dust trail (disabled in pure cinema mode)
const dust = $('dust'); const dg = dust.getContext('2d'); const motes = [];
function dustAt(x, y) { for (let i = 0; i < 3; i++) motes.push({ x: x + (Math.random() - 0.5) * 6, y: y + (Math.random() - 0.5) * 6, vx: (Math.random() - 0.5) * 30, vy: 10 + Math.random() * 40, life: 0, max: 0.6 + Math.random() * 0.7, r: 0.6 + Math.random() * 1.8 }); if (motes.length > 600) motes.splice(0, motes.length - 600); }
function drawDust(dt) {
  if (PURE) return;
  dg.clearRect(0, 0, dust.width, dust.height); dg.globalCompositeOperation = 'lighter';
  const [r, g, b] = cur.spark.map((c) => Math.round(Math.min(1, c) * 255));
  for (let i = motes.length - 1; i >= 0; i--) {
    const m = motes[i]; m.life += dt; if (m.life > m.max) { motes.splice(i, 1); continue; }
    m.x += m.vx * dt; m.y += m.vy * dt; const a = 1 - m.life / m.max;
    const R = m.r * activeDpr * (1 + 2 * a);
    const gr = dg.createRadialGradient(m.x * activeDpr, m.y * activeDpr, 0, m.x * activeDpr, m.y * activeDpr, R * 3);
    gr.addColorStop(0, `rgba(255,250,235,${a})`); gr.addColorStop(0.3, `rgba(${r},${g},${b},${a * 0.6})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    dg.fillStyle = gr; dg.beginPath(); dg.arc(m.x * activeDpr, m.y * activeDpr, R * 3, 0, 6.283); dg.fill();
  }
}

// ---------------------------------------------------------------- resize + loop + perf telemetry
const drawBufSize = new THREE.Vector2();
const perfInfo = { main: { calls: 0, triangles: 0 }, reflection: { width: 0, height: 0, calls: 0, triangles: 0, valid: false }, totalCalls: 0, totalTriangles: 0, gpuMs: null };
const reflState = { t: 0, dt: 0, S, themeState: cur, skyU: env.skyU, waveBoost: 0, pixel: 0.001, reflPixel: 0.002 };

function resize() {
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
  activeDpr = computeActiveDpr(currentQualityTier);
  renderer.setPixelRatio(activeDpr);
  renderer.setSize(w, h, false);
  postPipeline.setSize(w, h, activeDpr);
  renderer.getDrawingBufferSize(drawBufSize);
  iceRefl.resize(drawBufSize.x, drawBufSize.y);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  dust.width = Math.round(w * activeDpr); dust.height = Math.round(h * activeDpr);
}
window.addEventListener('resize', resize);

function applyQualityPreset(tier, opts = null) {
  const {
    persist = true,
    silent = false,
    fromGovernor = false,
    force = false,
  } = opts || {};
  const nextTier = normalizeQualityTier(tier, currentQualityTier);
  const preset = getQualityPreset(nextTier);
  const prevTier = currentQualityTier;
  currentQualityTier = nextTier;
  currentQualityPreset = preset;

  if (!fromGovernor) {
    perfGovernor.setTier(nextTier);
  }

  // 1. Adaptive DPR & canvas / post / reflection / dust sizing
  const nextDpr = computeActiveDpr(nextTier);
  const dprChanged = Math.abs(nextDpr - activeDpr) > 1e-4;
  activeDpr = nextDpr;
  if (dprChanged || force) {
    resize();
  } else {
    renderer.setPixelRatio(activeDpr);
  }

  // 2. Post-processing quality (N8AO + SMAA hot-swap, zero black frame)
  postPipeline.setQuality({ n8ao: preset.n8ao, smaa: preset.smaa });

  // 3. Tree needle LOD & snow density
  tree.setDetailScale?.(preset.treeDetail);
  env.setSnowDensity?.(preset.snowScale);

  // 4. Planar ice reflection scale & stride
  iceRefl.setScale?.(preset.reflScale);
  iceRefl.setStride?.(preset.reflStride);
  iceRefl.markDirty?.();

  // 5. Shadow map resolution & static-cache vs continuous autoUpdate
  const moonSize = preset.shadowSize;
  const spotSize = Math.max(512, Math.min(1024, Math.round(preset.shadowSize * 0.5)));
  setLightShadowSize(moonLight, moonSize);
  setLightShadowSize(palaceSpot, spotSize);
  renderer.shadowMap.autoUpdate = preset.shadowStride > 0;
  markShadowsDirty();

  // 6. Sync Director Studio & #moreDock quality button
  studio?.setQuality?.(nextTier);
  const qBtn = $('btnQuality');
  if (qBtn) qBtn.dataset.quality = nextTier;
  const qName = $('qualityName');
  if (qName) qName.textContent = preset.label;

  // 7. Persist explicit user preference
  if (persist) {
    try {
      localStorage.setItem(QUALITY_STORAGE_KEY, nextTier);
    } catch {
      // Ignore private/restricted storage errors
    }
  }

  // 8. Immediate synchronous redraw after hot-swap so manual mode / resize never flashes black
  if (sceneReadyForRender) {
    lastPixel = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / (Math.max(1, innerHeight) * activeDpr);
    renderPasses(lastPixel, lastWaveBoost);
  }

  if (!silent && !PURE && !directorMode && !fromGovernor && (nextTier !== prevTier || force)) {
    const icon = nextTier === 'fast' ? '⚡' : (nextTier === 'ultra' ? '🎬' : '✨');
    showToast(`${icon} 已切换至「${preset.label}」画质模式`, 2400);
  }
  return preset;
}

function updateShadowCachePolicy() {
  renderFrameIndex += 1;
  if (renderer.shadowMap.autoUpdate) {
    lastTreeCastShadow = !!tree.needles.castShadow;
    lastPalaceSpotVisible = !!palaceSpot.visible;
    return;
  }
  // Initial settle bakes on frame 1 & frame 3
  if (renderFrameIndex === 1 || renderFrameIndex === 3) {
    markShadowsDirty();
  }
  const treeCasts = !!tree.needles.castShadow;
  if (treeCasts !== lastTreeCastShadow) {
    lastTreeCastShadow = treeCasts;
    markShadowsDirty();
  }
  const spotVis = !!palaceSpot.visible;
  if (spotVis !== lastPalaceSpotVisible) {
    lastPalaceSpotVisible = spotVis;
    markShadowsDirty();
  }
  // Intro lighting reveal: throttle to every 4 frames + final crisp bake on settle
  if (S.intro >= 0 && S.intro <= I.full + 0.5) {
    introShadowFinalized = false;
    if (renderFrameIndex % 4 === 0) markShadowsDirty();
  } else if (S.intro > I.full + 0.5 && !introShadowFinalized) {
    introShadowFinalized = true;
    markShadowsDirty();
  }
  // Galaxy / Heart morph transition: throttle to every 4 frames + final bake on settle
  const isMorphing = Math.abs(S.gal - S.galT) > 0.004 || Math.abs(S.heart - S.heartT) > 0.004;
  if (isMorphing) {
    if (renderFrameIndex % 4 === 0) markShadowsDirty();
  } else if (wasMorphingForShadow) {
    markShadowsDirty();
  }
  wasMorphingForShadow = isMorphing;
}

let lastFrameMs = performance.now();
let lastFpsUiMs = 0;
let liveFps = 60;
const lerpArr = (a, b, k) => { if (!a || !b) return; for (let i = 0; i < b.length; i++) a[i] = a[i] + (b[i] - a[i]) * k; };

function renderPasses(pixel, waveBoost) {
  camera.updateMatrixWorld();
  scene.updateMatrixWorld();
  groundContact.updateDynamic(dynamicFootprints);

  // Preserve pending static-shadow bake so iceRefl's reflection scene pass cannot consume shadowMap.needsUpdate
  const pendingManualShadow = !renderer.shadowMap.autoUpdate && (shadowsDirty || renderer.shadowMap.needsUpdate);
  if (!renderer.shadowMap.autoUpdate) {
    renderer.shadowMap.needsUpdate = false;
  }

  const rs = iceRefl.getStats();
  let reflStats;
  if (currentCullingRoom !== null) {
    iceReflActive = false;
    if (iceRefl.uniforms?.uReflValid) iceRefl.uniforms.uReflValid.value = 0;
    reflStats = { width: rs.width, height: rs.height, calls: 0, triangles: 0, valid: 0 };
  } else {
    iceReflActive = true;
    const rtH = Math.max(1, rs.height || Math.round((drawBufSize.y || innerHeight * activeDpr) * currentQualityPreset.reflScale));
    reflState.t = S.time;
    reflState.dt = cursor.dt;
    reflState.waveBoost = waveBoost;
    reflState.pixel = pixel;
    reflState.reflPixel = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / rtH;

    tree.updateReflection?.(reflState);
    deco.updateReflection?.(reflState);
    arch.updateReflection?.(reflState);
    palace.updateReflection?.(reflState);
    palaceMoat.updateReflection?.(reflState);
    palaceDecor.updateReflection?.(reflState);
    royalGardens.updateReflection?.(reflState);
    royalLife.updateReflection?.(reflState);
    royalGateway.updateReflection?.(reflState);
    royalCanopy.updateReflection?.(reflState);
    alpineWaterfall.updateReflection?.(reflState);
    props.updateReflection?.(reflState);
    wonders.updateReflection?.(reflState);
    skating.updateReflection?.(reflState);
    plazaArt.updateReflection?.(reflState);

    renderer.info.reset();
    iceRefl.update(camera, reflState);
    reflStats = iceRefl.getStats();
  }

  if (!renderer.shadowMap.autoUpdate && pendingManualShadow) {
    renderer.shadowMap.needsUpdate = true;
    shadowsDirty = false;
    shadowRefreshCount += 1;
  }

  renderer.info.reset();
  postPipeline.render(cursor.dt);
  perfInfo.main.calls = renderer.info.render.calls;
  perfInfo.main.triangles = renderer.info.render.triangles;
  perfInfo.reflection = { ...reflStats };
  perfInfo.totalCalls = perfInfo.main.calls + (reflStats.calls || 0);
  perfInfo.totalTriangles = perfInfo.main.triangles + (reflStats.triangles || 0);
}

let lastWaveBoost = 0;
let lastPixel = 0.001;
function frame(dt) {
  dt = Math.min(dt, 0.05);
  S.time += dt;
  const t = S.time;
  if (S.intro >= 0) S.intro += dt;
  S.gal = damp(S.gal, S.galT, 2.2, dt); S.heart = damp(S.heart, S.heartT, 2.0, dt);
  S.focusK = damp(S.focusK, focused ? 1 : 0, 7, dt);
  S.chase = clamp((S.intro - I.full - 1) / 2);
  S.ledBoost = damp(S.ledBoost, 0, 1.5, dt);
  showDirector.update(S.time);
  if (auroraBoost > 0) {
    auroraBoost = damp(auroraBoost, 0, 0.30, dt);
    if (auroraBoost < 0.005) auroraBoost = 0;
  }
  S.treeGlow = clamp((S.intro - I.ignite) / (I.full - I.ignite)) * (1 - 0.6 * Math.max(S.gal, S.heart));
  const th = THEMES[themeIdx]; const k = 1 - Math.exp(-3 * dt);
  for (const key of Object.keys(th)) {
    if (key === 'name' || key === 'fireworks' || key === 'baubles') continue;
    const val = th[key];
    if (Array.isArray(val) && typeof val[0] === 'number') {
      if (!Array.isArray(cur[key]) || cur[key].length !== val.length) cur[key] = [...val];
      lerpArr(cur[key], val, k);
    } else if (typeof val === 'number') {
      if (typeof cur[key] !== 'number') cur[key] = val;
      cur[key] += (val - cur[key]) * k;
    }
  }
  cur.fireworks = th.fireworks; cur.baubles = th.baubles; cur.focusK = S.focusK; cur.gal = S.gal;
  applyThemeInstant(); deco.setTheme(th, k);
  env.skyU.uSky.value.setRGB(...cur.sky); env.skyU.uAurora.value = clamp((cur.aurora ?? 0) + auroraBoost, 0, 2.2);
  env.skyU.uGal.value = S.gal;
  S.bulbA = cur.bulbA;
  if (fabergeDockHiddenUntil >= 0 && (t >= fabergeDockHiddenUntil || (activeRoom !== 'treasury' && detectRoomAtPos(camera.position) !== 'treasury'))) {
    fabergeDockHiddenUntil = -1;
    syncCinemaDock();
  }
  if (
    introRevealPending && !introRevealStarted && S.intro >= 6.4
    && !directorMode && !walker?.isActive?.() && !grandShowcase?.isActive?.() && !tourActive && !activeRoom && !camGlide && !focused && !confessUi
  ) {
    introRevealPending = false;
    introRevealStarted = true;
    startWaypointGlide([{ pos: CINEMA_HERO_POS, tgt: CINEMA_HERO_TGT, dur: 4.2 }]);
    introRevealGlide = camGlide;
  }
  if (autoGesturePending && S.intro >= I.full) {
    autoGesturePending = false;
    gestureCtrl?.enable();
  }
  if (!directorMode) {
    const walkerRunning = !!walker?.isActive?.();
    const showcaseRunning = !walkerRunning && !!(grandShowcase?.isActive?.() && grandShowcase.update(t, dt));
    if (walkerRunning) {
      controls.enabled = false;
      walker.update(t, dt);
      const wst = walker.getState();
      walkerNearDoorCache = wst.nearDoorRoom || null;
      if (Array.isArray(wst.lookTarget) && wst.lookTarget.length === 3) {
        compatTarget.set(wst.lookTarget[0], wst.lookTarget[1], wst.lookTarget[2]);
      }
    } else if (showcaseRunning) {
      controls.enabled = false;
    } else if (tourActive && !focused) {
      const u = (((t - tourStart) % tourSys.duration) + tourSys.duration) % tourSys.duration / tourSys.duration;
      tourSys.sampleTourPoint(u, tourPosTmp, tourTgtTmp);
      camera.position.copy(tourPosTmp);
      compatTarget.copy(tourTgtTmp);
      camera.lookAt(compatTarget);
      const ds = tourSys.getDoorState(tourPosTmp);
      if (ds.doorRoom !== tourDoorRoom) {
        tourDoorRoom = ds.doorRoom;
        if (tourDoorRoom) openRoomDoor(tourDoorRoom, t);
        syncActiveRoomDoors(tourDoorRoom);
      }
      tourInsideRoom = ds.insideRoom || null;
    } else if (camGlide) {
      const elapsed = clamp(t - camGlide.start, 0, camGlide.totalDur);
      let si = camGlide.dts.length - 1;
      for (let i = 0; i < camGlide.dts.length; i++) {
        if (elapsed <= camGlide.cum[i + 1]) { si = i; break; }
      }
      const h = camGlide.dts[si];
      const s = clamp((elapsed - camGlide.cum[si]) / h, 0, 1);
      const s2 = s * s, s3 = s2 * s;
      const h00 = 2 * s3 - 3 * s2 + 1;
      const h10 = (s3 - 2 * s2 + s) * h;
      const h01 = -2 * s3 + 3 * s2;
      const h11 = (s3 - s2) * h;
      const p0 = camGlide.pts[si], p1 = camGlide.pts[si + 1];
      const pv0 = camGlide.pVels[si], pv1 = camGlide.pVels[si + 1];
      const t0 = camGlide.tgts[si], t1 = camGlide.tgts[si + 1];
      const tv0 = camGlide.tVels[si], tv1 = camGlide.tVels[si + 1];
      camera.position.set(
        p0.x * h00 + pv0.x * h10 + p1.x * h01 + pv1.x * h11,
        p0.y * h00 + pv0.y * h10 + p1.y * h01 + pv1.y * h11,
        p0.z * h00 + pv0.z * h10 + p1.z * h01 + pv1.z * h11
      );
      compatTarget.set(
        t0.x * h00 + tv0.x * h10 + t1.x * h01 + tv1.x * h11,
        t0.y * h00 + tv0.y * h10 + t1.y * h01 + tv1.y * h11,
        t0.z * h00 + tv0.z * h10 + t1.z * h01 + tv1.z * h11
      );
      camera.lookAt(compatTarget);
      if (t >= camGlide.end) {
        const done = camGlide.onDone;
        if (camGlide === introRevealGlide) introRevealGlide = null;
        camGlide = null;
        lastInteract = t;
        syncControlsFromCamera(compatTarget);
        if (done) done();
      }
    } else {
      const idleAutoRotate = !focused && !activeRoom && S.intro > I.full + 1 && t - lastInteract > 6;
      if (idleAutoRotate) {
        if (camera.position.y < 5.5) {
          // Low eye-level: replace 360° orbit with unobstructed ±0.13 rad (±7.5°) pendulum sway on south avenue
          const baseAz = Math.round(controls.azimuthAngle / (Math.PI * 2)) * (Math.PI * 2);
          const relAz = controls.azimuthAngle - baseAz;
          if (Math.abs(relAz) <= 0.30) {
            const swayAge = t - (lastInteract + 6);
            const targetAz = baseAz + clamp(Math.sin(swayAge * 0.28) * 0.13, -0.13, 0.13);
            controls.azimuthAngle = damp(controls.azimuthAngle, targetAz, 1.4, dt);
          }
        } else {
          controls.azimuthAngle += 0.08 * dt;
        }
      }
      controls.enabled = !focused;
      controls.update(dt);
      // Hold the camera in place while a vault portal fade is still darkening (no visible teleport-clamp).
      const portalHold = !!(portalFade && !portalFade.midDone);
      if (activeRoom && ALL_ROOMS[activeRoom] && !focused && !portalHold) {
        const fwd = (walkKeys.has('w') || walkKeys.has('arrowup') ? 1 : 0) - (walkKeys.has('s') || walkKeys.has('arrowdown') ? 1 : 0);
        const strafe = (walkKeys.has('d') || walkKeys.has('arrowright') ? 1 : 0) - (walkKeys.has('a') || walkKeys.has('arrowleft') ? 1 : 0);
        if (fwd !== 0 || strafe !== 0) {
          camera.getWorldDirection(walkFwdTmp);
          walkFwdTmp.y = 0;
          if (walkFwdTmp.lengthSq() < 1e-6) walkFwdTmp.set(0, 0, -1);
          walkFwdTmp.normalize();
          walkRightTmp.crossVectors(walkFwdTmp, camera.up).normalize();
          walkMoveTmp.set(0, 0, 0).addScaledVector(walkFwdTmp, fwd).addScaledVector(walkRightTmp, strafe);
          if (walkMoveTmp.lengthSq() > 1e-6) {
            walkMoveTmp.normalize().multiplyScalar(4.4 * dt);
            controls.getPosition(walkPosTmp, false);
            controls.getTarget(walkTgtTmp, false);
            walkNextTmp.copy(walkPosTmp).add(walkMoveTmp);
            clampRoomPos(activeRoom, walkNextTmp);
            walkMoveTmp.subVectors(walkNextTmp, walkPosTmp);
            controls.setLookAt(
              walkNextTmp.x, walkNextTmp.y, walkNextTmp.z,
              walkTgtTmp.x + walkMoveTmp.x, walkTgtTmp.y + walkMoveTmp.y, walkTgtTmp.z + walkMoveTmp.z,
              false
            );
            controls.update(0);
          }
        }
        controls.getPosition(walkPosTmp, false);
        walkNextTmp.copy(walkPosTmp);
        clampRoomPos(activeRoom, walkNextTmp);
        if (walkNextTmp.distanceToSquared(walkPosTmp) > 1e-8) {
          controls.getTarget(walkTgtTmp, false);
          const dx = walkNextTmp.x - walkPosTmp.x, dy = walkNextTmp.y - walkPosTmp.y, dz = walkNextTmp.z - walkPosTmp.z;
          controls.setLookAt(walkNextTmp.x, walkNextTmp.y, walkNextTmp.z, walkTgtTmp.x + dx, walkTgtTmp.y + dy, walkTgtTmp.z + dz, false);
          controls.update(0);
        }
      }
      controls.getTarget(compatTarget, false);
    }
    if (!grandShowcase?.isActive?.() && !walker?.isActive?.()) {
      const targetFov = (activeRoom || tourInsideRoom) ? 54 : (confessFov ?? 42);
      if (Math.abs(camera.fov - targetFov) > 0.02) {
        camera.fov = damp(camera.fov, targetFov, 3.5, dt);
        camera.updateProjectionMatrix();
      }
    }
  }
  camera.updateMatrixWorld();
  const pixel = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / (Math.max(1, innerHeight) * activeDpr);
  lastPixel = pixel;
  shared.uTime.value = t; shared.uIntro.value = S.intro < 0 ? -1 : S.intro; shared.uGal.value = S.gal; shared.uHeart.value = S.heart; shared.uViewRot.value = S.viewRot;
  cursor.dt = dt; cursor.aspect = camera.aspect;
  const moving = cursor.active && t - cursor.lastMove < 0.25;
  tree.uniforms.uRayK.value = damp(tree.uniforms.uRayK.value, moving && S.intro > I.full ? 1 : 0, 6, dt);
  if (cursor.active) { ndc.set(cursor.ndc[0], cursor.ndc[1]); ray.setFromCamera(ndc, camera); tree.uniforms.uRayO.value.copy(ray.ray.origin); tree.uniforms.uRayD.value.copy(ray.ray.direction); }
  tree.update(t, S.intro < 0 ? -1 : S.intro, S, camera, pixel, cursor);
  tree.uniforms.uBurst.value = Math.exp(-Math.max(0, S.intro - I.burst) * 5) * (S.intro > I.burst ? 1 : 0);
  deco.update(t, S, pixel);
  for (let i = scheduled.length - 1; i >= 0; i--) {
    if (t >= scheduled[i].t) { const cb = scheduled[i].fn; scheduled.splice(i, 1); cb(); }
  }
  fireworksStudio.update(t);
  // 「极光加冕 · 告白星河」: rose-gold aurora arch, 72-window centre-out wave, quiet sky during the show.
  const cst = fireworksStudio.getConfessionState?.(t);
  if (cst) {
    env.setAuroraConfess?.(cst.auroraBlend || 0);
    palace.setConfessionWave?.(cst.active && cst.windowWave > 0.001 ? cst.windowWave : -1);
    skyMagic.setConfessionQuiet?.(!!cst.active);
    if (confessWasActive && !cst.active) releaseConfession();
    confessWasActive = !!cst.active;
  }
  updatePortalFade(t);
  const waveBoost = easter.getCathedralResonance(t);
  lastWaveBoost = waveBoost;
  arch.update(t, dt, S, pixel, waveBoost, cur);
  palace.update(t, dt, S, pixel, cur);
  palaceMoat.update?.(t, dt, S, pixel, cur);
  palaceDecor.update?.(t, dt, S, pixel, cur);
  royalGardens.update?.(t, dt, S, pixel, cur);
  royalLife.update?.(t, dt, S, pixel, cur);
  cur.pixel = pixel;
  const wind = env.snowU.uWind.value;
  royalGateway.update(t, dt, S.intro, wind, cur);
  const gondolaPose = royalGateway.getGondolaPose();
  palaceMoat.setGondolaState?.(gondolaPose);
  royalCanopy.update(t, dt, S.intro, wind, cur);
  alpineWaterfall.update(t, dt, S.intro, wind, cur);
  wishRitual.update(t, dt, wind);
  const walkerActive = !!walker?.isActive?.();
  const walkerState = walkerActive ? walker.getState() : null;
  const walkerRoomId = walkerActive ? (walkerState.roomId || null) : null;
  const walkerNearDoor = walkerActive ? (walkerState.nearDoorRoom || null) : null;
  walkerNearDoorCache = walkerNearDoor;
  const physicalRoomId = detectRoomAtPos(camera.position);
  const effectiveRoomId = directorMode ? physicalRoomId
    : (walkerActive ? walkerRoomId : (activeRoom || tourInsideRoom || physicalRoomId));
  const occlusionRoomId = (camGlide || portalFade)
    ? physicalRoomId
    : (directorMode ? physicalRoomId : (walkerActive ? walkerRoomId : (physicalRoomId || tourInsideRoom || activeRoom)));
  const interiorLightRoomId = effectiveRoomId || (walkerActive ? walkerNearDoor : null);
  const isIndoorAcousticNow = Boolean(effectiveRoomId);
  if (isIndoorAcousticNow !== lastIndoorAcoustic) {
    lastIndoorAcoustic = isIndoorAcousticNow;
    audio.setIndoorAcoustic?.(isIndoorAcousticNow);
  }
  const inClocktowerBox = physicalRoomId === 'clocktower' || (walkerActive && effectiveRoomId === 'clocktower');
  const inTreasuryBox = physicalRoomId === 'treasury' || (walkerActive && effectiveRoomId === 'treasury');
  clocktowerInterior.update(t, dt, S.intro, effectiveRoomId);
  treasuryInterior.update(t, dt, S.intro, effectiveRoomId || null);
  setVaultOccluders(!inTreasuryBox);
  palaceInteriors.update(t, dt, interiorLightRoomId, cur, pixel);
  chapelInterior.update?.(t, dt, interiorLightRoomId, cur, pixel);
  observatory.update?.(t, dt, effectiveRoomId, cur, pixel);
  if (walkerActive && !effectiveRoomId && walkerState) {
    avatarFootprint.visible = true;
    avatarFootprint.x = walkerState.x;
    avatarFootprint.z = walkerState.z;
    avatarFootprint.yaw = walkerState.bodyYaw || 0;
    avatarFootprint.height = Math.max(0, walkerState.y - walkerState.groundY);
  } else {
    avatarFootprint.visible = false;
  }
  props.update(t, dt, S, pixel);
  wonders.update(t, dt, S, pixel, cur);
  skating.update(t, dt, S, pixel, cur);
  marketCraft.update(t, dt, S, pixel, cur);
  skyMagic.update(t, dt, cur, pixel);
  plazaArt.update(t, dt, S, pixel, cur);
  audio.updateListener(camera);
  audio.updateAmbience(gondolaPose, plazaArt.carriage);
  if (themeIdx !== lastHorizonDawnTheme) {
    lastHorizonDawnTheme = themeIdx;
    grandHorizon.setDawnFactor?.(themeIdx === 4 ? 1.0 : 0.0);
  }
  grandHorizon.update(t, dt, cur, pixel);
  stainedLight.update(t, waveBoost, cur);
  const wGlow = mix(0.45, 1.0, smooth(I.village - 0.5, I.village + 1.5, S.intro));
  const wave = ledSys.ledU.uWave.value;
  env.pools[0].set(0, 0, 0, S.treeGlow * 0.52); env.poolCols[0].set(...S.bulbA);
  const poolLimit = walkerActive ? env.pools.length - 1 : env.pools.length;
  for (let i = 0; i < allPools.length && i + 1 < poolLimit; i++) {
    const p = allPools[i];
    const on = p.always ? wGlow : smooth((p.dist ?? 0) - 2, (p.dist ?? 0) + 2, wave);
    env.pools[i + 1].set(p.pos[0], p.pos[1], p.pos[2], p.k * on);
    env.poolCols[i + 1].set(p.col[0], p.col[1], p.col[2]);
  }
  const lastPoolIdx = env.pools.length - 1;
  if (walkerActive && !effectiveRoomId && lastPoolIdx >= 0 && avatar?.getLanternWorldPos) {
    avatar.getLanternWorldPos(walkerLanternPosTmp);
    env.pools[lastPoolIdx].set(walkerLanternPosTmp.x, walkerLanternPosTmp.y, walkerLanternPosTmp.z, 0.44);
    env.poolCols[lastPoolIdx].set(1.0, 0.78, 0.44);
  } else if (lastPoolIdx >= 0 && allPools.length + 1 < env.pools.length) {
    env.pools[lastPoolIdx].set(0, -100, 0, 0);
  }
  cardsSys.update(t, dt, S, camera, focused);
  handMagicVfx.update(t, dt, camera);
  fx.setCameraPos?.(camera.position); // 'crown' freezes its basis facing the current viewpoint
  fx.update(t, dt, S, camera, pixel, cur);
  // Zero-light firework flash: each burst briefly tints the thin clouds and the foreground ice/snow.
  const bf = fx.getBurstFlash?.(t);
  if (bf) env.setFireworkFlash?.(bf.pos, bf.color, bf.energy);
  easter.update(t, dt, fx.emit, env.skyU, cur);
  env.update(t, dt, pixel, S.treeGlow, cur.bulbA, cur);
  env.skyU.uAurora.value = clamp((cur.aurora ?? 0) + auroraBoost, 0, 2.2);
  const g = S.treeGlow;
  warmLights.forEach((l, i) => { l.intensity = g * 4.8 * (0.85 + 0.15 * Math.sin(t * 1.3 + i)); l.color.setRGB(...cur.bulbA); });
  giftLight.intensity = g * 3.8; giftLight2.intensity = g * 3.4; giftLight.color.setRGB(...cur.bulbA); giftLight2.color.setRGB(...cur.bulbA);
  const lampOn = clamp((S.intro - I.village - 0.5) / 1.0);
  const wg = cur.windowGain ?? 1.0;
  villageLights.forEach((l, i) => (l.intensity = mix(0.95, villageLightSpecs[i].maxI, lampOn) * wg));
  brazierLights.forEach((l, i) => {
    l.intensity = 4.2 * (1.0 + 0.14 * Math.sin(t * 11.3 + i * 0.9) + 0.09 * Math.sin(t * 17.9 + i * 2.1));
  });
  const inInterior = !!effectiveRoomId;
  palaceSpot.visible = !inInterior;
  const spotOn = smooth(I.village - 0.6, I.village + 1.6, S.intro);
  palaceSpot.intensity = inInterior ? 0 : mix(5.0, 16.0, spotOn) * wg;
  const dawnK = smooth(0.50, 0.85, cur.skyHor?.[0] ?? 0) * smooth(0.04, 0.12, cur.sky?.[1] ?? 0);
  moonLight.color.copy(NIGHT_MOON_COL).lerp(DAWN_SUN_COL, dawnK);
  moonLight.intensity = mix(0.78, 0.96, dawnK);
  winterRimTmp.copy(WINTER_NIGHT_RIM).lerp(WINTER_DAWN_RIM, dawnK);
  updateWinterSurface({ moonCol: winterRimTmp });
  const introBurstBloom = inInterior ? 0 : (0.36 * tree.uniforms.uBurst.value + 0.30 * Math.exp(-Math.max(0, S.intro - I.ignite) * 2.5) * (S.intro > I.ignite ? 1 : 0));
  postPipeline.setMode(inInterior, introBurstBloom, dt);
  applyIndoorOcclusion(occlusionRoomId, effectiveRoomId, physicalRoomId);
  updateShadowCachePolicy();
  renderPasses(pixel, waveBoost);
  drawDust(dt);
}
applyIndoorOcclusion(null, null, null);
applyQualityPreset(currentQualityTier, { persist: false, silent: true, force: true });
sceneReadyForRender = true;
function loop(nowMs = performance.now()) {
  const rawDtMs = nowMs - lastFrameMs;
  lastFrameMs = nowMs;
  if (!manual) {
    const interactive = !document.hidden && !PURE && !directorMode && S.intro >= I.full;
    if (rawDtMs > 0 && rawDtMs <= 250) {
      const govRes = perfGovernor.sample(rawDtMs, interactive);
      liveFps = govRes.fps;
    } else {
      perfGovernor.sample(rawDtMs, false);
    }
    const sampleCount = perfGovernor.getDebugInfo().sampleCount;
    if (sampleCount >= 8 && (lastFpsUiMs === 0 || nowMs - lastFpsUiMs >= 500)) {
      lastFpsUiMs = nowMs;
      studio?.setFps?.(liveFps);
    }
    frame(Math.max(0, rawDtMs) * 0.001);
  }
  updateDockIdle(nowMs);
  requestAnimationFrame(loop);
}
loop();

function syncInstantLighting(roomId) {
  const physicalRoomId = detectRoomAtPos(camera.position);
  const inTreasuryBox = roomId === 'treasury' || physicalRoomId === 'treasury';
  clocktowerInterior.setActiveRoom?.(roomId);
  treasuryInterior.setActiveRoom?.(roomId);
  setVaultOccluders(!inTreasuryBox);
  palaceInteriors.update(S.time, 0, roomId, cur, lastPixel);
  chapelInterior.update?.(S.time, 0, roomId, cur, lastPixel);
  observatory.update?.(S.time, 0, roomId, cur, lastPixel);
  applyIndoorOcclusion(roomId, roomId, physicalRoomId);
  iceReflActive = (currentCullingRoom === null);
  const inRoom = !!roomId;
  if (inRoom !== lastIndoorAcoustic) {
    lastIndoorAcoustic = inRoom;
    audio.setIndoorAcoustic?.(inRoom);
  }
  palaceSpot.visible = !inRoom;
  if (inRoom) {
    palaceSpot.intensity = 0;
  } else {
    const spotOn = smooth(I.village - 0.6, I.village + 1.6, S.intro);
    palaceSpot.intensity = mix(5.0, 16.0, spotOn) * (cur.windowGain ?? 1.0);
  }
}

const setDirectorCam = (px, py, pz, tx, ty, tz, fov = 42) => {
  exitWalkerForCameraMode();
  directorMode = true;
  cancelIntroReveal();
  if (grandShowcase?.isActive?.()) {
    grandShowcase.stop('stopped');
    showcaseDockHidden = false;
    fabergeDockHiddenUntil = -1;
    syncCinemaDock();
  }
  tourActive = false;
  camGlide = null;
  camera.position.set(px, py, pz);
  compatTarget.set(tx, ty, tz);
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  camera.lookAt(tx, ty, tz);
  const dirRoomId = detectRoomAtPos(camera.position);
  syncInstantLighting(dirRoomId);
  postPipeline.setIndoorMix(dirRoomId ? 1.0 : 0.0, 0);
  // Zero-lag director redraw without advancing simulation time (preserves frozen render_cinema.mjs)
  const pixel = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / (Math.max(1, innerHeight) * activeDpr);
  lastPixel = pixel;
  renderPasses(pixel, lastWaveBoost);
};
const setFade = (a) => { const f = $('fade'); if (f) f.style.opacity = String(clamp(a)); };

function getPerfStats() {
  const postStats = postPipeline.getStats();
  const reflStats = iceRefl.getStats();
  const gov = perfGovernor.getDebugInfo();
  renderer.getDrawingBufferSize(drawBufSize);
  return {
    tier: currentQualityTier,
    preset: currentQualityPreset,
    label: currentQualityPreset.label,
    dpr: Number(activeDpr.toFixed(3)),
    devicePixelRatio: window.devicePixelRatio || 1,
    viewport: { width: innerWidth, height: innerHeight },
    canvasPx: { width: drawBufSize.x || canvas.width, height: drawBufSize.y || canvas.height },
    fps: gov.fps,
    emaFrameMs: gov.emaFrameMs,
    governor: gov,
    calls: perfInfo.totalCalls,
    triangles: perfInfo.totalTriangles,
    main: { ...perfInfo.main },
    reflection: { ...perfInfo.reflection, ...reflStats },
    reflValid: reflStats.valid,
    shadowAutoUpdate: !!renderer.shadowMap.autoUpdate,
    shadowMapSize: {
      moon: moonLight.shadow.mapSize.x,
      spot: palaceSpot.shadow.mapSize.x,
    },
    shadowRefreshCount,
    n8aoEnabled: !!postStats.n8aoEnabled,
    smaaEnabled: !!postStats.smaaEnabled,
    smaaMode: postStats.smaa,
    treeDetail: tree.getDetailScale?.() ?? 1,
    treeNeedlesActive: tree.needles?.geometry?.instanceCount ?? tree.count,
    treeNeedlesTotal: tree.totalNeedles ?? tree.count,
    snowDensity: env.getSnowDensity?.() ?? 1,
    culling: { room: currentCullingRoom, iceReflActive, hiddenCount: currentHiddenCount },
  };
}

window.__XMAS__ = {
  ready: false, S, actions, camera, controls, scene, renderer, moonLight, palaceSpot, postPipeline,
  bloom: postPipeline.bloomEffect, n8ao: postPipeline.n8aoPass,
  deco, tree, arch, palace, palaceMoat, palaceDecor, palaceInteriors, chapelInterior, observatory, palaceTextures, PALACE_ROOMS: ALL_ROOMS, ALL_ROOMS, royalGardens, royalLife, royalGateway, royalCanopy, alpineWaterfall, wishRitual, studio, tourSys,
  getActiveRoom: () => activeRoom,
  flyPreset: (id, opts) => actions.flyPreset(id, opts),
  showDirector, grandShowcase, gesture: gestureCtrl, clocktowerInterior, treasuryInterior, fireworksStudio, storybook,
  avatar, worldCollider, walker,
  toggleWalkMode: (force, opts) => actions.walkMode(force, opts),
  getWalkState: () => walker?.getState?.() || null,
  handMagicVfx, gestureOrchestra,
  setHandRipple: (y, s) => tree.setHandRipple?.(y, s),
  getHandRippleState: () => ({
    y: tree.uniforms?.uHandRippleY?.value ?? -99,
    strength: tree.uniforms?.uHandRippleStrength?.value ?? 0,
    phase: tree.uniforms?.uHandRipplePhase?.value ?? 0,
  }),
  setIndoorAcoustic: (v) => audio.setIndoorAcoustic?.(v),
  getAlpineLightsCount: () => grandHorizon.alpineLightsCount ?? 0,
  cyclePhotoCard: (dir) => actions.cyclePhotoCard(dir),
  getFocusedCardIndex: () => (focused ? focused.i : -1),
  setPostcardTheme: studio.setPostcardTheme,
  getPostcardTheme: studio.getPostcardTheme,
  renderPostcardPreview: theme => actions.snap({ postcard: true, download: false, theme }),
  startGrandShowcase: () => actions.grandShowcase(true),
  stopGrandShowcase: () => stopGrandShowcase(),
  getGrandShowcaseState: () => grandShowcase.getState(),
  setTheme: (idx, opts) => actions.setTheme(idx, opts),
  getThemeIdx: () => themeIdx,
  setTreeDress: (idx, opts) => actions.setTreeDress(idx, opts),
  getTreeDress: () => tree.getTreeDress?.() ?? treeDressIdx,
  triggerGatherShimmer: () => tree.triggerGatherShimmer?.(),
  vaultOccluders: vaultOccluders.map((o) => o.name || o.type),
  triggerCarillon: () => actions.triggerCarillon(),
  triggerFaberge: () => actions.triggerFaberge(),
  getTreasuryFrostState: () => treasuryInterior.getFrostState?.() || null,
  triggerCanalWave: (t = S.time) => royalGateway.triggerCanalWave?.(t),
  getCanalWaveState: () => royalGateway.getCanalWaveState?.() || null,
  launchHeartFireworks: (opts) => actions.launchHeartFireworks(opts),
  env,
  setAuroraConfess: (v, arc) => env.setAuroraConfess?.(v, arc),
  setConfessionWave: (v) => palace.setConfessionWave?.(v),
  getConfessionState: () => fireworksStudio.getConfessionState?.(S.time),
  getBurstFlash: () => fx.getBurstFlash?.(S.time),
  pickWishStar: (x, y) => wishRitual.pickWishStar?.(x, y, camera, S.time),
  pulseWishStar: (idx) => env.pulseWishStar?.(idx, S.time),
  studioSetTab: (tab) => studio?.setTab?.(tab),
  setMoreDock: (open) => setMoreDock(open),
  wakeDock: () => { noteUiActivity(); updateDockIdle(performance.now(), true); },
  getDockState: () => ({
    idle: dockIdleOn,
    moreDockOpen,
    confessionTakeover: !!confessUi,
    confessFov,
    cinemaHidden: !!$('bar')?.classList.contains('dock-cinema-hidden'),
  }),
  triggerWaltz: () => actions.triggerWaltz(),
  setSnowLevel: (v, silentCue) => actions.setSnowLevel(v, silentCue),
  getSnowLevel: () => snowLevel,
  auroraBurst: () => actions.auroraBurst(),
  triggerGateway: () => actions.triggerGateway(),
  triggerGondola: () => actions.triggerGondola(),
  triggerCanopy: () => actions.triggerCanopy(),
  triggerWaterfall: () => actions.triggerWaterfall(),
  launchWish: (text, style) => actions.launchWish(text, style),
  openWishComposer: () => actions.openWishComposer(),
  lastSnapshot: null,
  exportKeepsakeZip: () => actions.exportKeepsakeZip(),
  themeCount: THEMES.length,
  eggCount: EGGS.length,
  roomCount: Object.keys(ALL_ROOMS).length,
  allPools,
  props, wonders, skating, marketCraft, skyMagic, plazaArt, grandHorizon, cardsSys, fx, easter, audio, customGifts,
  santa, cards: cardsSys.cards, iceRefl, groundContact, villageDetail, stainedLight,
  setDirectorCam, setFade, advance: (dt) => frame(dt), renderOnly: () => renderPasses(lastPixel, lastWaveBoost),
  getIndoorCullingState: () => ({ room: currentCullingRoom, iceReflActive, hiddenCount: currentHiddenCount }),
  getPerfInfo: () => ({ main: { ...perfInfo.main }, reflection: { ...perfInfo.reflection }, totalCalls: perfInfo.totalCalls, totalTriangles: perfInfo.totalTriangles, gpuMs: perfInfo.gpuMs }),
  QUALITY_PRESETS,
  perfGovernor,
  setQuality: (tier, opts) => applyQualityPreset(tier, opts),
  getQuality: () => currentQualityTier,
  cycleQuality: () => actions.cycleQuality(),
  getPerfStats,
  markShadowsDirty,
  stats: { needles: tree.count, bulbs: tree.bulbs.length, ...deco.counts },
};
window.__village = window.__XMAS__;
textures.ready.then(() => { window.__XMAS__.ready = true; console.log('christmas.js ready', JSON.stringify(window.__XMAS__.stats)); });
if (params.has('theme')) actions.setTheme(Number(params.get('theme')) || 0);
if (params.get('snow') === '1') actions.snow(1.0);
if (params.has('autostart')) actions.light();
if (params.has('skip')) { actions.light(); S.intro = 12; markShadowsDirty(); }
if (params.has('walk') && params.get('walk') !== '0') {
  actions.walkMode(true, { silent: PURE });
}
if (autoGesturePending && S.intro >= I.full) {
  autoGesturePending = false;
  gestureCtrl?.enable();
}
