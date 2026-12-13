// christmas.js — pure-scenic interactive European Christmas village & grand procedural tree.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { H, I, THEMES, clamp, damp, smooth, mix, treeRadius } from './util.js';
import { loadAllTextures } from './textures.js';
import { buildTree } from './tree.js';
import { buildDeco } from './deco.js';
import { buildEnv, MOON_DIR } from './env.js';
import { createLedSystem, buildArchitecture } from './architecture.js';
import { buildProps } from './props.js';
import { buildCards } from './cards.js';
import { buildFx } from './fx.js';
import { buildEasterEggs } from './easter.js';
import { createAudioSystem } from './audio.js';
import { createCustomGiftStore } from './custom_gifts.js';

const params = new URLSearchParams(location.search);
const PURE = params.has('pure');
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('capture') });
const DPR = Math.min(window.devicePixelRatio || 1, Number(params.get('dpr') || 1.5));
renderer.setPixelRatio(DPR);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.05, 1500);
camera.position.set(0, 4.9, 25.4);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 6.0, 0);
controls.enableDamping = true; controls.dampingFactor = 0.06;
controls.minDistance = 4.5; controls.maxDistance = 54;
controls.maxPolarAngle = Math.PI * 0.53; controls.minPolarAngle = 0.12;
controls.enablePan = false; controls.rotateSpeed = 0.6; controls.zoomSpeed = 0.85;
controls.autoRotateSpeed = 0.30;

// ---------------------------------------------------------------- env map for glossy ornaments & brass
{
  const es = new THREE.Scene();
  es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vD; void main(){ vec3 d = normalize(vD); vec3 c = mix(vec3(0.05,0.05,0.07), vec3(0.01,0.015,0.035), smoothstep(-0.2,0.6,d.y)); c += vec3(0.08,0.09,0.13) * smoothstep(0.0,-0.4,d.y); gl_FragColor = vec4(c,1.0); }' })));
  const warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(7.5, 4.0, 1.6) });
  for (let i = 0; i < 72; i++) {
    const r = (n) => { const x = Math.sin(n * 91.7) * 43758.5; return x - Math.floor(x); };
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.3 + r(i + 3) * 0.5, 8, 6), warm);
    const a = r(i) * 6.28, y = (r(i + 7) - 0.4) * 30; s.position.set(Math.cos(a) * 20, y, Math.sin(a) * 20); es.add(s);
  }
  const moon = new THREE.Mesh(new THREE.SphereGeometry(2.5, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3.2, 4) }));
  moon.position.copy(MOON_DIR).multiplyScalar(40); es.add(moon);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(es, 0.02).texture;
}

const moonLight = new THREE.DirectionalLight(0xa5beff, 0.78); moonLight.position.copy(MOON_DIR).multiplyScalar(50); scene.add(moonLight);
scene.add(new THREE.HemisphereLight(0x1f3160, 0x070810, 0.52));
const warmLights = [];
[[0.3, 2.4], [2.3, 4.4], [4.4, 6.4], [1.4, 8.6], [3.5, 1.5], [5.6, 5.0]].forEach(([a, y]) => {
  const R = treeRadius(y) + 0.7; const l = new THREE.PointLight(0xffa860, 0, 6.8, 2); l.position.set(Math.cos(a) * R, y, Math.sin(a) * R); scene.add(l); warmLights.push(l);
});
const giftLight = new THREE.PointLight(0xffb070, 0, 10, 2); giftLight.position.set(0, 1.5, 4.6); scene.add(giftLight);
const giftLight2 = new THREE.PointLight(0xffb070, 0, 10, 2); giftLight2.position.set(0, 1.5, -4.6); scene.add(giftLight2);
const brazierLights = [[-7.4, 2.2, 10.6], [7.4, 2.2, 10.6]].map((p) => {
  const l = new THREE.PointLight(0xff7824, 6.0, 12, 2); l.position.set(...p); scene.add(l); return l;
});
const villageLights = [[-13.5, 5.0, -14.0], [13.8, 4.2, -7.8], [-10.0, 3.8, -1.8], [11.5, 3.2, 3.2], [-10.8, 3.2, 5.2]].map((p) => {
  const l = new THREE.PointLight(0xffa452, 0, 14, 2); l.position.set(...p); scene.add(l); return l;
});

// ---------------------------------------------------------------- textures & scene builders
const textures = loadAllTextures();
const S = { intro: -1, gal: 0, heart: 0, galT: 0, heartT: 0, viewRot: 0, time: 0, chase: 0, ledBoost: 0, treeGlow: 0, focusK: 0, bulbA: [1, 0.62, 0.24] };
const shared = { uTime: { value: 0 }, uIntro: { value: -1 }, uGal: { value: 0 }, uHeart: { value: 0 }, uViewRot: { value: 0 },
  uBulbA: { value: new THREE.Color() }, uBulbB: { value: new THREE.Color() }, uNeedle: { value: new THREE.Color() }, uSpark: { value: new THREE.Color() }, uAccent: { value: new THREE.Color() } };

const env = buildEnv(scene, textures);
const tree = buildTree(scene, shared, Number(params.get('density') || 1));
const deco = buildDeco(scene, textures);
const ledSys = createLedSystem();
const arch = buildArchitecture(scene, textures, ledSys);
const props = buildProps(scene, ledSys);
const cardsSys = buildCards(scene, textures, PURE || params.has('manual'));
const fx = buildFx(scene, textures);
const easter = buildEasterEggs(scene);
const audio = createAudioSystem(PURE || params.has('manual'));
const allPools = [...arch.pools, ...props.pools];
const scheduled = []; // deterministic simulation-time callbacks (works both live & headless)

let themeIdx = 0;
const cur = JSON.parse(JSON.stringify(THEMES[0]));
function applyThemeInstant() {
  shared.uBulbA.value.setRGB(...cur.bulbA); shared.uBulbB.value.setRGB(...cur.bulbB);
  shared.uNeedle.value.setRGB(...cur.needle); shared.uSpark.value.setRGB(...cur.spark); shared.uAccent.value.setRGB(...cur.accent);
}
deco.setTheme(THEMES[0], 1); applyThemeInstant();

// ---------------------------------------------------------------- post
const rt = new THREE.WebGLRenderTarget(innerWidth * DPR, innerHeight * DPR, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.38, 0.36, 1.35);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(innerWidth, innerHeight) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec3 c = clamp(texture2D(tDiffuse, vUv).rgb, 0.0, 2.0);
      vec3 s = c * c * (3.0 - 2.0 * c); c = mix(c, s, 0.40);
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.24);
      c += vec3(0.018, 0.007, -0.010) * smoothstep(0.36, 0.92, l) - vec3(0.006, 0.002, -0.008) * (1.0 - smoothstep(0.0, 0.30, l));
      vec2 q = vUv - 0.5; q.x *= uRes.x / uRes.y; c *= mix(0.56, 1.0, smoothstep(1.20, 0.34, length(q)));
      c += (h(vUv * uRes + fract(uTime * 7.13) * 100.0) - 0.5) * 0.017;
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`,
});
composer.addPass(grade);

// ---------------------------------------------------------------- UI & interactions
const $ = (id) => document.getElementById(id);
let focused = null;
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const cursor = { active: false, ndc: [0, 0], aspect: 1, dt: 0.016, lastMove: -10 };
let lastInteract = 0;
let directorMode = false;
let camGlide = null; // optional smooth camera focus glide (cancels on pointer drag)

// ---------------------------------------------------------------- toast & 10-egg discovery tracker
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
  { id: 'village',   icon: '🚂', title: '小镇活体道具互动', hint: '点击小火车、雪人、篝火盆、胡桃夹子、木马或集市摊位' },
  { id: 'card',      icon: '💌', title: '贺卡翻面与手写祝福', hint: '点开树上或爱心照片墙的卡片，再次点击翻面并改祝福语' },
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
function discover(id) {
  if (PURE || directorMode || foundEggs.has(id)) return;
  const item = EGGS.find((e) => e.id === id);
  if (!item) return;
  foundEggs.add(id);
  renderGuide();
  showToast(`✦ 发现彩蛋：${item.icon} ${item.title} (${foundEggs.size}/${EGGS.length})`);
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
  camGlide = {
    p0: camera.position.clone(),
    t0: controls.target.clone(),
    p1: pos.clone(),
    t1: tgt.clone(),
    start: S.time,
    dur,
    end: S.time + dur + holdSec,
  };
}

function syncButtons() {
  const b = $('bar'); if (!b) return;
  b.querySelector('[data-act=galaxy]')?.classList.toggle('on', S.galT > 0.5);
  b.querySelector('[data-act=heart]')?.classList.toggle('on', S.heartT > 0.5);
  b.querySelector('[data-act=music]')?.classList.toggle('on', audio.isMusicOn());
  b.querySelector('[data-act=sfx]')?.classList.toggle('on', audio.isSfxOn());
}
function cameraAzimuth() { return Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z); }
const CASTLE_PAL = [[1.0, 0.84, 0.42], [0.80, 0.54, 1.0], [1.0, 0.45, 0.65], [0.68, 0.90, 1.0]];
const actions = {
  light() { if (S.intro < 0) { S.intro = 0; document.body.classList.remove('pre'); audio.cue.light(); syncButtons(); } },
  replay() { camGlide = null; S.intro = 0; S.galT = 0; S.heartT = 0; S.gal = 0; S.heart = 0; focused = null; document.body.classList.remove('focus', 'pre'); audio.restartMusic(); audio.cue.light(); syncButtons(); },
  galaxy() { if (S.intro < I.full) return; S.heartT = 0; S.galT = S.galT > 0.5 ? 0 : 1; if (S.galT) { S.viewRot = -cameraAzimuth(); fx.ring(new THREE.Vector3(0, 6.4, 0), cur.spark); } else fx.sparkle(new THREE.Vector3(0, 6.0, 0), cur.spark, 220, 4.5); audio.cue.morph(); syncButtons(); },
  heart() { if (S.intro < I.full) return; S.heartT = S.heartT > 0.5 ? 0 : 1; if (S.heartT) { S.viewRot = -cameraAzimuth(); S.galT = 0; } audio.cue.morph(); syncButtons(); },
  firework(x, y) {
    if (x === undefined) { x = (Math.random() - 0.5) * 1.6; y = 0.35 + Math.random() * 0.5; }
    ndc.set(x, y); ray.setFromCamera(ndc, camera);
    const d = ray.ray.direction.clone(); if (d.y < 0.12) d.y = 0.12; d.normalize();
    const p = camera.position.clone().addScaledVector(d, 48 + Math.random() * 12); p.y = Math.max(p.y, 15);
    fx.firework(p, cur.fireworks);
    audio.cue.firework();
  },
  volley() { for (let i = 0; i < 5; i++) scheduled.push({ t: S.time + i * 0.24, fn: () => actions.firework() }); },
  lanterns(n = 16) { fx.launchLanterns(n); audio.cue.lanterns(); },
  santa(dur = 9.0) {
    // If Santa is already flying when user clicks 🛷 again interactively, immediately drop a gift too!
    if (!directorMode && fx.santaSleigh.root.visible) { actions.santaDrop(); return; }
    fx.santa(S.time, dur); S.ledBoost = 0.8; audio.cue.santa();
    if (!PURE && !directorMode) showToast('🛷 圣诞老人来了！点击雪橇（或再点一次 🛷）即可空投礼盒');
  },
  santaDrop(specificId = null, autoFocus = false) {
    let origin, dir;
    let dropDur = 3.15;
    if (fx.santaSleigh.root.visible) {
      origin = fx.santaSleigh.triggerDrop(S.time);
      dir = fx.santaSleigh.dir;
    } else if (!directorMode) {
      // Allow instant preview drop straight from above the tree even when Santa isn't mid-flight!
      fx.santa(S.time, 9.5);
      origin = new THREE.Vector3(4.5, 13.8, -2.5);
      dir = new THREE.Vector3(-0.7, -0.1, 0.7).normalize();
      dropDur = 2.45;
    } else {
      return null;
    }
    const spec = directorMode ? null : customGifts.pickNext(specificId);
    const contentPromise = spec ? customGifts.instantiate(spec) : null;
    fx.sparkle(origin, cur.spark, 180, 3.8);
    audio.cue.santaDrop();
    discover('santa');
    const drop = easter.dropFromSanta(origin, dir, S.time, (landPos) => {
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
  resetCam() { startCameraGlide(new THREE.Vector3(0, 4.9, 25.4), new THREE.Vector3(0, 6.0, 0), 1.15); },
  snap() {
    composer.render();
    try {
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url; a.download = `christmas-village-${Date.now()}.png`; a.click();
      audio.cue.cardFocus();
      showToast('📸 已保存当前高清画面为 PNG 壁纸');
    } catch { showToast('截图失败，请重试'); }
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
    easter.triggerMoonMeteor(S.time);
    S.ledBoost = Math.max(S.ledBoost, 0.75);
    audio.cue.moonMeteor();
    discover('moon');
  },
  cathedralBell() {
    arch.cathedral.trigger(S.time);
    arch.cathedral.bell.getWorldPosition(worldTmp);
    fx.sparkle(worldTmp, [1.0, 0.82, 0.44], 230, 4.2);
    easter.triggerCathedralWave(arch.cathedral.g.position, S.time);
    S.ledBoost = 0.95;
    audio.cue.cathedral();
    discover('cathedral');
  },
  ferrisChase() {
    arch.ferris.trigger(S.time);
    fx.sparkle(arch.ferris.g.position, cur.spark, 190, 4.2);
    S.ledBoost = Math.max(S.ledBoost, 0.7);
    audio.cue.ferris();
    discover('ferris');
  },
  castleFirework() {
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
    discover('castle');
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
  music() { audio.toggleMusic(); syncButtons(); },
  sfx() { audio.toggleSfx(); syncButtons(); },
  snow(val) { const u = env.snowU.uAmt; u.value = val !== undefined ? val : (u.value > 0.8 ? 0.58 : 1.0); $('bar')?.querySelector('[data-act=snow]')?.classList.toggle('on', u.value > 0.8); audio.cue.lanterns(); },
  setTheme(idx) { themeIdx = ((idx % THEMES.length) + THEMES.length) % THEMES.length; const tn = $('themeName'); if (tn) tn.textContent = THEMES[themeIdx].name; fx.ring(new THREE.Vector3(0, 6.4, 0), THEMES[themeIdx].spark); tree.triggerPulse(); S.ledBoost = 1.2; audio.cue.theme(); },
  theme() { actions.setTheme(themeIdx + 1); },
  upload() { $('file').click(); },
  toggleUi() { document.body.classList.toggle('clean'); },
  focusCard(i) { const idx = ((i % cardsSys.cards.length) + cardsSys.cards.length) % cardsSys.cards.length; const c = cardsSys.cards[idx]; if (!c) return; focused = c; c.flipped = false; document.body.classList.add('focus'); fx.sparkle(c.g.position, cur.spark, 130, 2.8); audio.cue.cardFocus(); },
  stepCard(delta) { if (!focused) return; actions.focusCard(focused.i + delta); },
  openCardEditor() {
    if (!focused) return;
    const dlg = $('cardDialog'); if (!dlg) return;
    if ($('cardDlgTitle')) $('cardDlgTitle').textContent = `💌 编辑第 ${focused.i + 1} 张卡片`;
    if ($('cardBlessInput')) $('cardBlessInput').value = focused.blessing || '';
    if ($('cardSigInput')) $('cardSigInput').value = focused.signature ?? '';
    if ($('cardPhotoCaption')) $('cardPhotoCaption').value = focused.photoCaption || '';
    if ($('applyAllSig')) $('applyAllSig').checked = false;
    dlg.showModal();
  },
  flip() { if (focused) { focused.flipped = !focused.flipped; audio.cue.cardFlip(); discover('card'); } },
  unfocus() { focused = null; document.body.classList.remove('focus'); },
  orbPulse() { tree.triggerPulse(); fx.sparkle(deco.orbGroup.position, cur.spark, 240, 4.5); fx.sparkle(deco.orbGroup.position, cur.accent, 140, 3.8); S.ledBoost = 1.0; audio.cue.orb(); },
};
$('go')?.addEventListener('click', () => actions.light());
$('toggleUi')?.addEventListener('click', () => actions.toggleUi());
$('guideBtn')?.addEventListener('click', () => actions.guide());
$('flipBtn')?.addEventListener('click', () => actions.flip());
$('prevCardBtn')?.addEventListener('click', () => actions.stepCard(-1));
$('nextCardBtn')?.addEventListener('click', () => actions.stepCard(1));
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
$('bar')?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const a = b.dataset.act; if (a === 'firework') actions.volley(); else if (actions[a]) actions[a](); lastInteract = S.time; });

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

window.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); S.intro < 0 ? actions.light() : actions.galaxy(); }
  else if (k === 'h') actions.heart(); else if (k === 'f') actions.volley(); else if (k === 'l') actions.lanterns();
  else if (k === 's') actions.santa(); else if (k === 'g') actions.gift(); else if (k === 't') actions.theme(); else if (k === 'b') actions.snow();
  else if (k === 'u') actions.upload(); else if (k === 'p') actions.snap(); else if (k === 'r') actions.replay(); else if (k === 'v') actions.toggleUi();
  else if (k === 'm') actions.music(); else if (k === 'n') actions.sfx(); else if (k === '0') actions.resetCam();
  else if (k === '?' || (e.key === '/' && e.shiftKey)) actions.guide();
  else if (k === 'arrowleft' && focused) actions.stepCard(-1);
  else if (k === 'arrowright' && focused) actions.stepCard(1);
  else if (k === 'escape') actions.unfocus(); else if (k === 'enter' && S.intro < 0) actions.light();
  lastInteract = S.time;
});

function pick(clientX, clientY) {
  ndc.set(clientX / innerWidth * 2 - 1, -(clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const objs = [
    ...cardsSys.pickables.filter((m) => m.parent.visible),
    ...(fx.santaSleigh.root.visible ? fx.santaSleigh.pickables : []),
    ...deco.pickables,
    ...arch.pickables,
    ...props.pickables,
  ];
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
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; lastInteract = S.time; camGlide = null; });
canvas.addEventListener('pointermove', (e) => {
  cursor.ndc = [e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1]; cursor.lastMove = S.time; cursor.active = true;
  if (!PURE) dustAt(e.clientX, e.clientY);
  const h = S.intro >= I.full ? pick(e.clientX, e.clientY) : null;
  cardsSys.cards.forEach((c) => (c.hovered = h && h.object.userData.card === c));
  document.body.classList.toggle('hover-pick', !!h);
});
canvas.addEventListener('pointerleave', () => { cursor.active = false; });
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { down = null; return; }
  down = null; lastInteract = S.time;
  if (S.intro < 0) { actions.light(); return; }
  if (S.intro < I.full) return;
  const h = pick(e.clientX, e.clientY);
  if (focused) { if (h && h.object.userData.card === focused) actions.flip(); else actions.unfocus(); return; }
  if (h) {
    const ud = h.object.userData;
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
    if (ud.snowman) { ud.snowman.trigger(S.time); ud.snowman.g.getWorldPosition(worldTmp); worldTmp.y += 2.7; fx.sparkle(worldTmp, [0.8, 0.9, 1], 110, 2.2); audio.cue.toy(); discover('village'); return; }
  }
  if (S.gal > 0.5 || S.heart > 0.5) { if (S.heart > 0.5) actions.heart(); else actions.galaxy(); return; }
  if (hitsTree()) { actions.galaxy(); return; }
  if (ray.ray.direction.dot(MOON_DIR) > 0.992) { actions.moonMeteor(); return; }
  if (ray.ray.direction.y > 0.03) { actions.firework(ndc.x, ndc.y); return; }
  const tGround = -ray.ray.origin.y / ray.ray.direction.y;
  if (tGround > 0 && tGround < 100) {
    const gp = ray.ray.origin.clone().addScaledVector(ray.ray.direction, tGround);
    const gr = Math.hypot(gp.x, gp.z);
    if (gr > 4.2 && gr < 12.2) actions.iceFrost(gp.x, gp.z);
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
    const R = m.r * DPR * (1 + 2 * a);
    const gr = dg.createRadialGradient(m.x * DPR, m.y * DPR, 0, m.x * DPR, m.y * DPR, R * 3);
    gr.addColorStop(0, `rgba(255,250,235,${a})`); gr.addColorStop(0.3, `rgba(${r},${g},${b},${a * 0.6})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    dg.fillStyle = gr; dg.beginPath(); dg.arc(m.x * DPR, m.y * DPR, R * 3, 0, 6.283); dg.fill();
  }
}

// ---------------------------------------------------------------- resize + loop
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h); bloom.setSize(w * DPR, h * DPR);
  grade.uniforms.uRes.value.set(w * DPR, h * DPR);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  dust.width = w * DPR; dust.height = h * DPR;
}
window.addEventListener('resize', resize); resize();

const clock = new THREE.Clock();
const manual = params.has('manual');
const lerpArr = (a, b, k) => a.forEach((v, i) => (a[i] = v + (b[i] - v) * k));
function frame(dt) {
  dt = Math.min(dt, 0.05);
  S.time += dt;
  const t = S.time;
  if (S.intro >= 0) S.intro += dt;
  S.gal = damp(S.gal, S.galT, 2.2, dt); S.heart = damp(S.heart, S.heartT, 2.0, dt);
  S.focusK = damp(S.focusK, focused ? 1 : 0, 7, dt);
  S.chase = clamp((S.intro - I.full - 1) / 2);
  S.ledBoost = damp(S.ledBoost, 0, 1.5, dt);
  S.treeGlow = clamp((S.intro - I.ignite) / (I.full - I.ignite)) * (1 - 0.6 * Math.max(S.gal, S.heart));
  const th = THEMES[themeIdx]; const k = 1 - Math.exp(-3 * dt);
  ['bulbA', 'bulbB', 'accent', 'needle', 'sky', 'spark'].forEach((key) => lerpArr(cur[key], th[key], k));
  cur.aurora += (th.aurora - cur.aurora) * k; cur.fireworks = th.fireworks; cur.baubles = th.baubles;
  applyThemeInstant(); deco.setTheme(th, k);
  env.skyU.uSky.value.setRGB(...cur.sky); env.skyU.uAurora.value = cur.aurora;
  S.bulbA = cur.bulbA;
  if (!directorMode) {
    if (camGlide) {
      const gk = clamp((t - camGlide.start) / Math.max(0.01, camGlide.dur));
      const e = gk < 0.5 ? 4 * gk * gk * gk : 1 - Math.pow(-2 * gk + 2, 3) / 2;
      camera.position.lerpVectors(camGlide.p0, camGlide.p1, e);
      controls.target.lerpVectors(camGlide.t0, camGlide.t1, e);
      camera.lookAt(controls.target);
      if (t >= camGlide.end) camGlide = null;
    } else {
      controls.autoRotate = !focused && S.intro > I.full + 1 && t - lastInteract > 6;
      controls.enabled = !focused;
      controls.update();
    }
  }
  const pixel = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / (innerHeight * DPR);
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
  const waveBoost = easter.getCathedralResonance(t);
  arch.update(t, dt, S, pixel, waveBoost);
  props.update(t, dt, S, pixel);
  const wGlow = mix(0.45, 1.0, smooth(I.village - 0.5, I.village + 1.5, S.intro));
  const wave = ledSys.ledU.uWave.value;
  env.pools[0].set(0, 0, 0, S.treeGlow * 0.78); env.poolCols[0].set(...S.bulbA);
  for (let i = 0; i < allPools.length && i + 1 < env.pools.length; i++) {
    const p = allPools[i];
    const on = p.always ? wGlow : smooth((p.dist ?? 0) - 2, (p.dist ?? 0) + 2, wave);
    env.pools[i + 1].set(p.pos[0], p.pos[1], p.pos[2], p.k * on);
    env.poolCols[i + 1].set(p.col[0], p.col[1], p.col[2]);
  }
  cardsSys.update(t, dt, S, camera, focused);
  fx.update(t, dt, S, camera, pixel, cur);
  easter.update(t, dt, fx.emit, env.skyU, cur);
  env.update(t, dt, pixel, S.treeGlow, cur.bulbA);
  const g = S.treeGlow;
  warmLights.forEach((l, i) => { l.intensity = g * 7.8 * (0.85 + 0.15 * Math.sin(t * 1.3 + i)); l.color.setRGB(...cur.bulbA); });
  giftLight.intensity = g * 7.5; giftLight2.intensity = g * 7.0; giftLight.color.setRGB(...cur.bulbA); giftLight2.color.setRGB(...cur.bulbA);
  const lampOn = clamp((S.intro - I.village - 0.5) / 1.0);
  villageLights.forEach((l) => (l.intensity = mix(1.4, 7.5, lampOn)));
  brazierLights.forEach((l, i) => (l.intensity = 6.2 + Math.sin(t * 9.5 + i * 2.1) * 1.1 + Math.sin(t * 17.3 + i) * 0.5));
  bloom.strength = 0.38 + 0.40 * tree.uniforms.uBurst.value + 0.34 * Math.exp(-Math.max(0, S.intro - I.ignite) * 2.5) * (S.intro > I.ignite ? 1 : 0);
  grade.uniforms.uTime.value = t;
  composer.render();
  drawDust(dt);
}
function loop() { if (!manual) frame(clock.getDelta()); requestAnimationFrame(loop); }
loop();

const setDirectorCam = (px, py, pz, tx, ty, tz, fov = 42) => {
  directorMode = true;
  camera.position.set(px, py, pz);
  controls.target.set(tx, ty, tz);
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  camera.lookAt(tx, ty, tz);
};
const setFade = (a) => { const f = $('fade'); if (f) f.style.opacity = String(clamp(a)); };

window.__XMAS__ = { ready: false, S, actions, camera, controls, scene, deco, arch, props, cardsSys, fx, easter, audio, customGifts, santa: fx.santaSleigh, cards: cardsSys.cards, setDirectorCam, setFade, advance: (dt) => frame(dt), stats: { needles: tree.count, bulbs: tree.bulbs.length, ...deco.counts } };
textures.ready.then(() => { window.__XMAS__.ready = true; console.log('christmas.js ready', JSON.stringify(window.__XMAS__.stats)); });
if (params.has('theme')) actions.setTheme(Number(params.get('theme')) || 0);
if (params.get('snow') === '1') actions.snow(1.0);
if (params.has('autostart')) actions.light();
if (params.has('skip')) { actions.light(); S.intro = 12; }
