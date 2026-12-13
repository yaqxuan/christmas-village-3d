// Interactive Fireworks Composer & Choreographer (signature shell selector + staggered volleys)
import * as THREE from 'three';

export const FIREWORK_STYLES = ['auto', 'heart', 'crown', 'chrysanthemum', 'starburst'];

const AUTO_CYCLE = ['chrysanthemum', 'crown', 'heart', 'starburst', 'auto'];
const ROSE_PALETTE = [[1.0, 0.04, 0.14], [1.0, 0.18, 0.22], [1.0, 0.50, 0.12]];
const CROWN_PALETTE = [[1.0, 0.50, 0.12], [0.075, 0.32, 1.0], [1.0, 0.72, 0.28]];
const GOLD_BROCADE_PALETTE = [[1.0, 0.80, 0.38], [1.0, 0.92, 0.78], [1.0, 0.76, 0.36]];
const STARBURST_PALETTE = [[0.38, 0.80, 1.0], [1.0, 0.95, 0.80], [0.76, 0.90, 1.0]];

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function resolveWishTarget(opts) {
  if (!opts || typeof opts !== 'object') return null;
  if (opts.wishStarDir) return opts.wishStarDir;
  const ws = opts.wishStar;
  if (!ws) return null;
  return ws.worldPos || ws.pos || ws.dir || ws;
}

const STYLE_LABELS = {
  auto: '缤纷自动轮播',
  heart: '告白玫瑰金爱心',
  crown: '皇家双环星冠',
  chrysanthemum: '鎏金垂柳菊花',
  starburst: '八芒雪晶星爆',
};

function normalizeStyle(style) {
  if (typeof style !== 'string') return null;
  const key = style.trim().toLowerCase();
  return FIREWORK_STYLES.includes(key) ? key : null;
}

function toVec3(pos, fallback) {
  if (pos instanceof THREE.Vector3) return pos.clone();
  if (Array.isArray(pos)) return new THREE.Vector3(+pos[0] || 0, +pos[1] || 0, +pos[2] || 0);
  if (pos && typeof pos === 'object' && ('x' in pos || 'y' in pos || 'z' in pos)) {
    return new THREE.Vector3(+pos.x || 0, +pos.y || 0, +pos.z || 0);
  }
  return fallback.clone();
}

function paletteFor(style, theme) {
  const themePal = Array.isArray(theme) ? theme : theme?.fireworks;
  if (style === 'heart') return ROSE_PALETTE;
  if (style === 'crown') return CROWN_PALETTE;
  if (style === 'starburst') return STARBURST_PALETTE;
  if (style === 'chrysanthemum') {
    return theme?.spark ? [GOLD_BROCADE_PALETTE[0], GOLD_BROCADE_PALETTE[1], theme.spark] : GOLD_BROCADE_PALETTE;
  }
  return themePal?.length ? themePal : GOLD_BROCADE_PALETTE;
}

export function createFireworksStudio({ fx, audio, onToast } = {}) {
  let currentStyle = 'auto';
  let autoIndex = 0;
  let nowTime = 0;
  let hasClock = false;
  let lastToastAt = -10;
  let nextVolleyId = 1;
  const scheduled = [];

  // 8-second deterministic 「极光加冕 · 告白星河」 confession sequence telemetry
  const CONFESSION_DURATION = 7.8;
  let confessionStart = null;
  let confessionPending = false;
  let confessionSeqId = 0;

  function playFireworkCue() {
    audio?.cue?.firework?.();
  }

  function toast(msg, minGap = 1.4) {
    if (typeof onToast !== 'function' || !msg) return;
    if (hasClock && nowTime - lastToastAt < minGap) return;
    lastToastAt = nowTime;
    onToast(msg);
  }

  function cancelGroup(group) {
    for (let i = scheduled.length - 1; i >= 0; i--) {
      if (scheduled[i].group === group) scheduled.splice(i, 1);
    }
    if (group === 'heartVolley') {
      confessionStart = null;
      confessionPending = false;
    }
  }

  function cancelAll() {
    scheduled.length = 0;
    confessionStart = null;
    confessionPending = false;
  }

  function getConfessionState(now) {
    const t = Number.isFinite(now) ? now : nowTime;
    if (confessionPending && Number.isFinite(t)) {
      confessionPending = false;
      confessionStart = t;
    }
    if (confessionStart === null || !Number.isFinite(t)) {
      return { active: false, elapsed: 0, auroraBlend: 0, windowWave: 0 };
    }
    const elapsed = t - confessionStart;
    if (elapsed < 0 || elapsed >= CONFESSION_DURATION) {
      if (elapsed >= CONFESSION_DURATION) confessionStart = null;
      return { active: false, elapsed: 0, auroraBlend: 0, windowWave: 0 };
    }
    // auroraBlend: 0.2s–1.2s smoothly up to 1.0, hold to 5.5s, 5.5s–7.8s smoothly down to 0
    let auroraBlend = 0;
    if (elapsed >= 0.2 && elapsed < 1.2) auroraBlend = smoothstep(0.2, 1.2, elapsed);
    else if (elapsed >= 1.2 && elapsed <= 5.5) auroraBlend = 1.0;
    else if (elapsed > 5.5) auroraBlend = 1.0 - smoothstep(5.5, 7.8, elapsed);

    // windowWave: 0.5s–3.2s sweeps 0.0 -> 1.4, holds to 5.8s, 5.8s–7.5s gently exits to 0
    let windowWave = 0;
    if (elapsed >= 0.5 && elapsed < 3.2) windowWave = 1.4 * smoothstep(0.5, 3.2, elapsed);
    else if (elapsed >= 3.2 && elapsed <= 5.8) windowWave = 1.4;
    else if (elapsed > 5.8 && elapsed < 7.5) windowWave = 1.4 * (1.0 - smoothstep(5.8, 7.5, elapsed));

    return { active: true, elapsed, auroraBlend, windowWave };
  }

  function enqueue(group, delaySec, fn) {
    const id = nextVolleyId++;
    const delay = Math.max(0, Number(delaySec) || 0);
    scheduled.push({
      id,
      group,
      delay,
      at: hasClock ? nowTime + delay : null,
      fn,
    });
    // Hard safety cap so rapid programmatic bursts can never grow unbounded
    if (scheduled.length > 24) {
      scheduled.splice(0, scheduled.length - 24);
    }
    return () => {
      const idx = scheduled.findIndex((item) => item.id === id);
      if (idx >= 0) scheduled.splice(idx, 1);
    };
  }

  function getStyle() {
    return currentStyle;
  }

  function setStyle(s) {
    const next = normalizeStyle(s);
    if (!next) return currentStyle;
    currentStyle = next;
    return currentStyle;
  }

  function launchAt(pos, theme, styleOverride = null) {
    const forced = normalizeStyle(styleOverride);
    let chosen = forced || currentStyle;
    if (chosen === 'auto') {
      chosen = AUTO_CYCLE[autoIndex % AUTO_CYCLE.length];
      autoIndex++;
    }
    const target = toVec3(pos, new THREE.Vector3((Math.random() - 0.5) * 18, 21 + Math.random() * 6, -26));
    const pal = paletteFor(chosen, theme);
    const fxStyle = chosen === 'auto' ? -1 : chosen;
    fx?.firework?.(target, pal, fxStyle);
    playFireworkCue();
    return { style: chosen, label: STYLE_LABELS[chosen] || STYLE_LABELS.auto, pos: target };
  }

  function launchHeartVolley(theme, opts = {}) {
    cancelGroup('heartVolley');
    const rosePal = paletteFor('heart', theme);
    const crownPal = paletteFor('crown', theme);
    const cancels = [];
    const seqId = ++confessionSeqId;

    if (Number.isFinite(opts?.now)) {
      confessionStart = opts.now;
      confessionPending = false;
    } else if (hasClock) {
      confessionStart = nowTime;
      confessionPending = false;
    } else {
      confessionStart = null;
      confessionPending = true;
    }

    if (!opts?.silent) {
      toast('❤️ 极光加冕 · 告白星河：三心玫瑰金烟花与皇家星冠于穹顶之上绽放');
    }

    // 0.00s: Twin rising golden trails -> left heart bursts at 0.95s, right heart bursts at 1.18s
    fx?.firework?.(
      new THREE.Vector3(-13.5, 24.8, -26),
      rosePal,
      'heart',
      0.88,
      new THREE.Vector3(-10.5, 0.8, -16),
      0.95,
    );
    fx?.firework?.(
      new THREE.Vector3(13.5, 24.8, -26),
      rosePal,
      'heart',
      0.88,
      new THREE.Vector3(10.5, 0.8, -16),
      1.18,
    );
    playFireworkCue();

    // 0.60s launch (flight 1.05s) -> bursts at exactly 1.65s: central rose-gold main heart above tree topper
    cancels.push(enqueue('heartVolley', 0.60, () => {
      fx?.firework?.(
        new THREE.Vector3(0, 32.8, -30),
        rosePal,
        'heart',
        1.04,
        new THREE.Vector3(0, 1.0, -22),
        1.05,
      );
      playFireworkCue();
    }));

    // 1.10s launch (flight 1.10s) -> bursts at exactly 2.20s (+0.55s after main heart): floating blue-gold crown
    cancels.push(enqueue('heartVolley', 1.10, () => {
      fx?.firework?.(
        new THREE.Vector3(0, 37.8, -30),
        crownPal,
        'crown',
        0.86,
        new THREE.Vector3(0, 2.0, -24),
        1.10,
      );
      playFireworkCue();
    }));

    // 4.80s: Epilogue wish-star ember (or gentle rose-gold stardust sigh)
    const wishTarget = resolveWishTarget(opts);
    cancels.push(enqueue('heartVolley', 4.80, () => {
      if (wishTarget && !opts?.skipWishEmber) {
        fx?.launchWishEmber?.(new THREE.Vector3(0, 34.5, -30), wishTarget);
      } else if (!wishTarget) {
        fx?.sparkle?.(new THREE.Vector3(0, 33.5, -30), [1.0, 0.34, 0.32], 32, 1.6);
      }
      opts?.onWishEmber?.(opts?.wishStar || wishTarget || null);
    }));

    // 7.50s: Gentle epilogue completion callback hook
    cancels.push(enqueue('heartVolley', 7.50, () => {
      opts?.onComplete?.();
    }));

    return () => {
      for (const c of cancels) c();
      if (confessionSeqId === seqId) {
        confessionStart = null;
        confessionPending = false;
      }
    };
  }

  function launchRooftopBarrage(theme, opts = {}) {
    cancelGroup('rooftopBarrage');
    const goldPal = paletteFor('chrysanthemum', theme);
    const crownPal = paletteFor('crown', theme);
    const cancels = [];

    if (!opts?.silent) {
      toast('👑 凡尔赛宫顶鎏金礼花齐射');
    }

    // Wave 1 (immediate): outer mansard wings x = -22, +22 behind palace roofline (z = -46)
    for (const x of [-22, 22]) {
      fx?.firework?.(
        new THREE.Vector3(x, 24.5, -46),
        goldPal,
        'chrysanthemum',
        0.96,
        new THREE.Vector3(x, 13.8, -46),
      );
    }
    playFireworkCue();

    // Wave 2 (+0.40s): inner palace pavilions x = -11, +11
    cancels.push(enqueue('rooftopBarrage', 0.40, () => {
      for (const x of [-11, 11]) {
        fx?.firework?.(
          new THREE.Vector3(x, 27.5, -46),
          goldPal,
          'chrysanthemum',
          1.02,
          new THREE.Vector3(x, 14.8, -46),
        );
      }
      playFireworkCue();
    }));

    // Wave 3 (+0.82s, +0.42s after wave 2): central pinnacle x = 0 crowning the Palace Dome
    cancels.push(enqueue('rooftopBarrage', 0.82, () => {
      const origin = new THREE.Vector3(0, 15.8, -46);
      const apex = new THREE.Vector3(0, 31.2, -46);
      fx?.firework?.(apex, goldPal, 'chrysanthemum', 1.14, origin);
      fx?.firework?.(apex, crownPal, 'crown', 1.02, origin);
      playFireworkCue();
    }));

    return () => { for (const c of cancels) c(); };
  }

  function update(t) {
    if (!Number.isFinite(t)) return;
    nowTime = t;
    hasClock = true;
    if (confessionPending) {
      confessionPending = false;
      confessionStart = t;
    }
    if (confessionStart !== null && t - confessionStart >= CONFESSION_DURATION) {
      confessionStart = null;
    }
    for (let i = scheduled.length - 1; i >= 0; i--) {
      const item = scheduled[i];
      if (item.at === null) item.at = t + item.delay;
      if (t >= item.at) {
        scheduled.splice(i, 1);
        item.fn();
      }
    }
  }

  return {
    styles: FIREWORK_STYLES,
    getStyle,
    setStyle,
    launchAt,
    launchHeartVolley,
    launchRooftopBarrage,
    getConfessionState,
    cancel: cancelAll,
    update,
  };
}
