// 44-second「👑 七境典藏巡礼 (Grand Showcase)」8-scene curated cinema director.
// Uses sim-time soft black cross-dissolves (#fade, 0.45s in/out) to link the outdoor
// 5-peak Winter Palace reveal, 6 signature luxury interiors (including the Fabergé
// 8.2m frost-palace awakening), and the rose-gold triple-heart aurora confession finale
// without ever clipping walls/ground or silently discovering uncollected easter eggs.
import { clamp, mix, smooth } from './util.js';

export const GRAND_SHOWCASE_DURATION = 44.0;
const FADE_DUR = 0.45;
const DEFAULT_FOV = 42;

// Matches DEFAULT_CATHEDRAL_POS in chapel_interior.js ({ x: -18.5, y: 0, z: -21.5, yaw: 0.60 })
const CHAPEL_TX = { x: -18.5, y: 0, z: -21.5, yaw: 0.60 };
function chapelLocalToWorld(lx, ly, lz) {
  const c = Math.cos(CHAPEL_TX.yaw);
  const s = Math.sin(CHAPEL_TX.yaw);
  return [
    +(CHAPEL_TX.x + lx * c + lz * s).toFixed(4),
    +(CHAPEL_TX.y + ly).toFixed(4),
    +(CHAPEL_TX.z - lx * s + lz * c).toFixed(4),
  ];
}

function easeInOut(u) {
  const x = clamp(u, 0, 1);
  return x * x * (3 - 2 * x);
}

function lerpVec3(a, b, u) {
  return [
    mix(a[0], b[0], u),
    mix(a[1], b[1], u),
    mix(a[2], b[2], u),
  ];
}

const CHAPEL_POS_START = chapelLocalToWorld(-0.35, 2.05, 2.35);
const CHAPEL_POS_END = chapelLocalToWorld(0.30, 2.45, 0.95);
const CHAPEL_TGT_START = chapelLocalToWorld(0.0, 2.65, -3.80);
const CHAPEL_TGT_END = chapelLocalToWorld(0.0, 4.15, -4.35);

export const GRAND_SHOWCASE_SCENES = Object.freeze([
  {
    idx: 0,
    start: 0.0,
    end: 6.0,
    room: null,
    name: '五峰皇家冬宫揭幕',
    toast: '👑 ① 五峰皇家冬宫揭幕 · 圣诞树与双翼鎏金灯亭全景',
    fov: 42,
    sample(u) {
      const e = easeInOut(u);
      return {
        pos: lerpVec3([16.2, 5.6, 24.5], [13.8, 4.9, 21.8], e),
        tgt: [1.0, 8.3, -12.0],
        fov: 42,
      };
    },
  },
  {
    idx: 1,
    start: 6.0,
    end: 11.0,
    room: 'ballroom',
    name: '主宴会厅 · 三层水晶吊灯',
    toast: '👑 ② 主宴会厅 · 三层水滴水晶吊灯与双弧楼梯',
    fov: 54,
    sample(u) {
      const e = easeInOut(u);
      return {
        pos: lerpVec3([-3.2, 2.95, -38.1], [2.6, 3.45, -39.4], e),
        tgt: lerpVec3([-0.2, 4.2, -46.8], [0.0, 7.65, -44.6], e),
        fov: 54,
      };
    },
  },
  {
    idx: 2,
    start: 11.0,
    end: 16.0,
    room: 'conservatory',
    name: '西翼水晶花房 · 冬日玫瑰',
    toast: '❄️ ③ 西翼水晶花房 · 264 簇白玫瑰一品红与抛物线水帘',
    fov: 54,
    sample(u) {
      const e = easeInOut(u);
      // Gentle orbital sweep on the clear east aisle around fountain (-37.5, -2.0)
      const angle = mix(-0.48, 0.58, e);
      const radius = 4.05;
      return {
        pos: [
          -37.5 + Math.cos(angle) * radius,
          mix(2.35, 2.85, e),
          -2.0 + Math.sin(angle) * radius,
        ],
        tgt: lerpVec3([-37.8, 2.05, -2.0], [-37.5, 2.55, -2.0], e),
        fov: 54,
      };
    },
  },
  {
    idx: 3,
    start: 16.0,
    end: 21.0,
    room: 'chapel',
    name: '哥特圣殿 · 无遮玫瑰花窗',
    toast: '⛪ ④ 哥特圣殿 · 彩色玫瑰花窗与尖拱祭坛',
    fov: 56,
    sample(u) {
      const e = easeInOut(u);
      return {
        pos: lerpVec3(CHAPEL_POS_START, CHAPEL_POS_END, e),
        tgt: lerpVec3(CHAPEL_TGT_START, CHAPEL_TGT_END, e),
        fov: 56,
      };
    },
  },
  {
    idx: 4,
    start: 21.0,
    end: 26.0,
    room: 'observatory',
    name: '29米穹顶天文台 · 青金石浑天仪',
    toast: '🔭 ⑤ 29米穹顶天文台 · 青金石底座与亮金浑天仪',
    fov: 54,
    sample(u) {
      const e = easeInOut(u);
      // Gentle circular orbit inside WALK_MAX_R (4.35m) around dome center (0, -43.6)
      const angle = mix(2.75, 3.72, e);
      const radius = 3.45;
      return {
        pos: [
          Math.sin(angle) * radius,
          mix(19.25, 19.75, e),
          -43.6 + Math.cos(angle) * radius,
        ],
        tgt: lerpVec3([0.0, 18.45, -43.6], [0.0, 18.95, -43.6], e),
        fov: 54,
      };
    },
  },
  {
    idx: 5,
    start: 26.0,
    end: 31.0,
    room: 'clocktower',
    name: '皇家天文钟楼 · 齿轮与编钟',
    toast: '🕰️ ⑥ 皇家天文钟楼 · 三层咬合齿轮与温莎编钟',
    fov: 54,
    sample(u) {
      const e = easeInOut(u);
      return {
        pos: lerpVec3([-1.55, 14.22, -44.25], [1.45, 14.65, -43.15], e),
        tgt: lerpVec3([0.0, 14.35, -39.0], [0.0, 14.65, -37.6], e),
        fov: 54,
      };
    },
  },
  {
    idx: 6,
    start: 31.0,
    end: 38.0,
    room: 'treasury',
    name: '💎 地下法贝热宝库 · 冰晶冬宫觉醒',
    toast: '💎 ⑦ 地下法贝热宝库 · 冰晶冬宫苏醒',
    fov: 56,
    sample(u) {
      const e = easeInOut(u);
      return {
        pos: lerpVec3([-1.05, -4.32, -38.35], [0.95, -3.92, -38.55], e),
        tgt: lerpVec3([0.0, -4.30, -43.2], [0.0, -3.72, -45.4], e),
        fov: 56,
      };
    },
  },
  {
    idx: 7,
    start: 38.0,
    end: 44.0,
    room: null,
    name: '🌹 极光加冕 · 告白星河终章',
    toast: '🌹 ⑧ 极光加冕 · 告白星河终章',
    fov: 52,
    sample(u) {
      const e = easeInOut(u);
      return {
        pos: lerpVec3([0.0, 5.9, 32.2], [0.0, 5.5, 30.0], e),
        tgt: lerpVec3([0.0, 13.8, -20.0], [0.0, 14.6, -20.0], e),
        fov: 52,
      };
    },
  },
]);

function findSceneIndex(elapsed) {
  const t = clamp(elapsed, 0, GRAND_SHOWCASE_DURATION - 1e-6);
  for (let i = 0; i < GRAND_SHOWCASE_SCENES.length; i++) {
    const sc = GRAND_SHOWCASE_SCENES[i];
    if (t >= sc.start && t < sc.end) return i;
  }
  return GRAND_SHOWCASE_SCENES.length - 1;
}

function computeFadeAlpha(elapsed, sceneIdx) {
  const sc = GRAND_SHOWCASE_SCENES[sceneIdx];
  if (!sc) return 0;
  // Soft 0.45s fade-in at the opening of each scene
  const fadeIn = 1 - smooth(sc.start, sc.start + FADE_DUR, elapsed);
  // Soft 0.45s fade-out before cutting to the next scene (finale holds open through 44s)
  const fadeOut = sceneIdx < GRAND_SHOWCASE_SCENES.length - 1
    ? smooth(sc.end - FADE_DUR, sc.end, elapsed)
    : 0;
  return clamp(Math.max(fadeIn, fadeOut), 0, 1);
}

function finiteVec3(v, fallback) {
  if (!Array.isArray(v) || v.length < 3) return fallback;
  const x = Number.isFinite(v[0]) ? v[0] : fallback[0];
  const y = Number.isFinite(v[1]) ? v[1] : fallback[1];
  const z = Number.isFinite(v[2]) ? v[2] : fallback[2];
  return [x, y, z];
}

export function createGrandShowcase(deps = {}) {
  const {
    camera,
    controls,
    fadeEl,
    enterRoom,
    exitRoom,
    setCam,
    triggerFabergeVisual,
    launchHeartFireworks,
    playCarillon,
    onToast,
    onDockHidden,
    onFinish,
    defaultFov = DEFAULT_FOV,
  } = deps;

  let active = false;
  let startTime = null;
  let elapsed = 0;
  let sceneIdx = -1;
  let lastRoom = undefined;
  let currentFade = 0;
  let carillonFired = false;
  let fabergeFired = false;
  let confessionFired = false;

  function resolveFadeEl() {
    if (fadeEl) return fadeEl;
    return typeof document !== 'undefined' ? document.getElementById('fade') : null;
  }

  function applyFade(alpha) {
    const a = Number.isFinite(alpha) ? clamp(alpha, 0, 1) : 0;
    currentFade = a;
    const el = resolveFadeEl();
    if (el && el.style) el.style.opacity = a <= 1e-4 ? '0' : String(+a.toFixed(4));
  }

  function applyPose(pose) {
    const pos = finiteVec3(pose?.pos, [16.2, 5.6, 24.5]);
    const tgt = finiteVec3(pose?.tgt, [1.0, 8.3, -12.0]);
    const fov = Number.isFinite(pose?.fov) ? pose.fov : defaultFov;

    if (typeof setCam === 'function') {
      setCam(pos, tgt, fov);
      return;
    }
    if (camera) {
      if (camera.position?.set) camera.position.set(pos[0], pos[1], pos[2]);
      if (Math.abs((camera.fov ?? fov) - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix?.();
      }
      camera.lookAt?.(tgt[0], tgt[1], tgt[2]);
    }
    if (controls) {
      if (controls.target?.set) controls.target.set(tgt[0], tgt[1], tgt[2]);
      controls.update?.();
    }
  }

  function restoreFovAndControls() {
    if (camera && Number.isFinite(defaultFov)) {
      if (Math.abs((camera.fov ?? defaultFov) - defaultFov) > 0.01) {
        camera.fov = defaultFov;
        camera.updateProjectionMatrix?.();
      }
    }
    if (controls) {
      if ('enabled' in controls) controls.enabled = true;
      controls.update?.();
    }
  }

  function enterScene(idx) {
    const sc = GRAND_SHOWCASE_SCENES[idx];
    if (!sc) return;
    sceneIdx = idx;

    // Instant room transition occurs at the black peak of #fade — zero wall/ground clipping.
    if (sc.room) {
      if (lastRoom !== sc.room) {
        enterRoom?.(sc.room, { instant: true, silent: true, skipDiscovery: true, fromShowcase: true });
        lastRoom = sc.room;
      }
    } else if (lastRoom !== null) {
      exitRoom?.({ instant: true, silent: true, skipDiscovery: true, fromShowcase: true });
      lastRoom = null;
    }

    if (sc.toast) onToast?.(sc.toast, 3400);
  }

  function triggerSceneCues(idx, tElapsed) {
    // Scene 5 (26.0–31.0s): chime Windsor carillon once after cross-fade opens
    if (idx === 5 && !carillonFired && tElapsed >= 26.55) {
      carillonFired = true;
      playCarillon?.();
    }
    // Scene 6 (31.0–38.0s): awaken the 8.2m frost Winter Palace at 31.6s (visual-only, zero discovery)
    if (idx === 6 && !fabergeFired && tElapsed >= 31.6) {
      fabergeFired = true;
      triggerFabergeVisual?.({ visualOnly: true, skipDiscovery: true, fromShowcase: true });
    }
    // Scene 7 (38.0–44.0s): rose-gold triple-heart star crown & aurora finale (visual-only, zero discovery)
    if (idx === 7 && !confessionFired && tElapsed >= 38.25) {
      confessionFired = true;
      launchHeartFireworks?.({ keepCamera: true, visualOnly: true, skipDiscovery: true, fromShowcase: true });
    }
  }

  function start(now) {
    active = true;
    startTime = Number.isFinite(now) ? now : null;
    elapsed = 0;
    sceneIdx = -1;
    lastRoom = undefined;
    carillonFired = false;
    fabergeFired = false;
    confessionFired = false;

    onDockHidden?.(true);
    enterScene(0);
    applyPose(GRAND_SHOWCASE_SCENES[0].sample(0));
    applyFade(computeFadeAlpha(0, 0));
    return getState();
  }

  function stop(reason = 'stopped') {
    const wasActive = active;
    active = false;
    startTime = null;
    elapsed = 0;
    sceneIdx = -1;
    lastRoom = undefined;
    carillonFired = false;
    fabergeFired = false;
    confessionFired = false;

    applyFade(0);
    onDockHidden?.(false);
    restoreFovAndControls();

    if (wasActive && reason === 'finished') {
      onFinish?.({ completed: true, totalDuration: GRAND_SHOWCASE_DURATION });
    }
    return wasActive;
  }

  function update(t, dt = 0) {
    if (!active) return false;
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;

    if (Number.isFinite(t)) {
      if (startTime === null) {
        startTime = t - safeDt;
      }
      elapsed = Math.max(elapsed, t - startTime);
    } else if (safeDt > 0) {
      elapsed += safeDt;
    }

    if (!Number.isFinite(elapsed)) elapsed = 0;

    if (elapsed >= GRAND_SHOWCASE_DURATION) {
      stop('finished');
      return false;
    }

    const nextIdx = findSceneIndex(elapsed);
    if (nextIdx !== sceneIdx) {
      enterScene(nextIdx);
    }

    const sc = GRAND_SHOWCASE_SCENES[sceneIdx];
    const span = Math.max(1e-4, sc.end - sc.start);
    const u = clamp((elapsed - sc.start) / span, 0, 1);

    applyPose(sc.sample(u));
    triggerSceneCues(sceneIdx, elapsed);
    applyFade(computeFadeAlpha(elapsed, sceneIdx));
    return true;
  }

  function isActive() {
    return active;
  }

  function getState() {
    const sc = active && sceneIdx >= 0 ? GRAND_SHOWCASE_SCENES[sceneIdx] : null;
    return {
      active,
      elapsed: active ? +clamp(elapsed, 0, GRAND_SHOWCASE_DURATION).toFixed(4) : 0,
      sceneIdx: active ? sceneIdx : -1,
      sceneName: sc ? sc.name : '',
      totalDuration: GRAND_SHOWCASE_DURATION,
    };
  }

  return {
    start,
    stop,
    isActive,
    getState,
    update,
  };
}
