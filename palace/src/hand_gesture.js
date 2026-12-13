// Industrial-grade 21-point hand gesture controller for Imperial Winter Palace Christmas Tree.
// Uses offline-first @mediapipe/tasks-vision (lazy-loaded ONLY on enable / initModelOnly; 0ms cost when disabled).
// Provides champagne-gold frosted HUD (#gestureHud), scale-invariant geometric classifier,
// 280ms hold hysteresis + per-gesture cooldowns, smooth EMA orbit/two-hand zoom,
// and graceful file:// / no-camera fallback with 7-button interactive simulator.

import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

const STYLE_ID = 'handGestureHudStyle';
const HUD_ID = 'gestureHud';

const CDN_WASM_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm';
const CDN_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// Standard 21-point MediaPipe hand skeleton bone connections (used even before HandLandmarker initializes)
const HAND_BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];
const FINGERTIP_INDICES = [4, 8, 12, 16, 20];

// Classifier & state machine tunables
const HOLD_MS = 280;
const NOISE_GRACE_MS = 80;
const PINCH_ENTER_RATIO = 0.34;   // Normalized by palmSize (dist(0,9)); ~0.055 * handScale with natural finger tolerance
const PINCH_EXIT_RATIO = 0.48;    // Hysteresis release band
const PINCH_RELEASE_DEBOUNCE_MS = 220;

const COOLDOWN_MS = {
  openPalm: 900,
  closedFist: 900,
  pinch: 1100,
  victory: 5500,
  pointUp: 2800,
  thumbsUp: 6000,
};

// Smooth orbit & two-hand zoom parameters
const ORBIT_ALPHA = 0.28;
const ORBIT_DEADZONE = 0.008;
const ORBIT_AZIMUTH_GAIN = 4.2;   // Radians per normalized frame width
const ORBIT_POLAR_GAIN = 1.8;     // Radians per normalized frame height
const ORBIT_MAX_AZ = 0.35;
const ORBIT_MAX_POL = 0.18;

const ZOOM_ALPHA = 0.30;
const ZOOM_DEADZONE = 0.006;
const ZOOM_GAIN = 18.0;           // Positive = dolly closer (hands spreading apart)
const ZOOM_MAX_STEP = 1.6;

const DETECT_INTERVAL_MS = 45;    // ~22fps inference throttle so 3D scene holds 60fps
const TRACK_GAP_RESET_MS = 450;

const GESTURE_META = {
  none:        { icon: '🖐', label: '悬停 · 移动旋转视角', short: '等待手势入镜…', accent: 'gold' },
  openPalm:    { icon: '✋', label: '五指张开 · 星海散开', short: '星海散开', accent: 'gold' },
  closedFist:  { icon: '✊', label: '握拳 · 聚拢圣诞树', short: '聚拢圣诞树', accent: 'gold' },
  pinch:       { icon: '🤏', label: '捏合 · 抽取精选照片', short: '抽取照片', accent: 'rose' },
  victory:     { icon: '✌️', label: '比耶 · 玫瑰金告白烟花', short: '告白烟花', accent: 'rose' },
  pointUp:     { icon: '☝️', label: '指天 · 放飞许愿天灯', short: '放飞天灯', accent: 'gold' },
  thumbsUp:    { icon: '👍', label: '👍 召唤圣诞老人雪橇！', short: '召唤圣诞老人', accent: 'gold' },
  twoHandZoom: { icon: '🙌', label: '双手张开 · 推拉缩放镜头', short: '缩放镜头', accent: 'gold' },
};

const SIM_BUTTONS = [
  { id: 'thumbsUp',   icon: '👍', label: '召唤圣诞老人', title: '模拟竖大拇指：召唤圣诞老人空投定制礼盒', wide: true },
  { id: 'openPalm',   icon: '✋', label: '张手散开', title: '模拟张开五指：星海散开' },
  { id: 'closedFist', icon: '✊', label: '握拳聚拢', title: '模拟握拳：聚拢回圣诞树' },
  { id: 'pinch',      icon: '🤏', label: '捏合抽照', title: '模拟拇指食指捏合：抽取照片贺卡' },
  { id: 'victory',    icon: '✌️', label: '比耶烟花', title: '模拟比耶：极光加冕玫瑰金告白烟花' },
  { id: 'pointUp',    icon: '☝️', label: '指天放灯', title: '模拟单指上指：放飞皇家许愿天灯' },
  { id: 'orbitLeft',  icon: '👋', label: '左旋展示', title: '模拟掌心平移：丝滑环绕圣诞树' },
];

const HUD_CSS = /* css */`
#${HUD_ID} {
  position: fixed;
  left: 16px;
  bottom: 78px;
  width: 236px;
  box-sizing: border-box;
  z-index: 7;
  border-radius: 18px;
  background: rgba(13, 19, 33, 0.84);
  backdrop-filter: blur(16px) saturate(1.25);
  -webkit-backdrop-filter: blur(16px) saturate(1.25);
  border: 1px solid rgba(227, 199, 142, 0.34);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.58), inset 0 1px 0 rgba(246, 234, 212, 0.16);
  color: var(--text, #f6ead4);
  font-family: -apple-system, "PingFang SC", "Hiragino Sans GB", sans-serif;
  overflow: hidden;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform: translateY(10px) scale(0.97);
  transform-origin: bottom left;
  transition: opacity 0.24s ease, transform 0.24s ease, visibility 0.24s ease;
  user-select: none;
}
#${HUD_ID}.open {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transform: translateY(0) scale(1);
}
body.pure #${HUD_ID} {
  display: none !important;
}
body.clean #${HUD_ID}.open {
  opacity: 0.22;
}
body.clean #${HUD_ID}.open:hover {
  opacity: 0.96;
}
#${HUD_ID} .gh-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 10px 7px;
  border-bottom: 1px solid rgba(228, 199, 142, 0.16);
  background: linear-gradient(180deg, rgba(227, 199, 142, 0.09), rgba(227, 199, 142, 0.0));
}
#${HUD_ID} .gh-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.03em;
  color: #fff4df;
  min-width: 0;
  white-space: nowrap;
}
#${HUD_ID} .gh-led {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
  background: rgba(183, 184, 193, 0.65);
  box-shadow: 0 0 0 2px rgba(227, 199, 142, 0.12);
  transition: background 0.22s, box-shadow 0.22s;
}
#${HUD_ID}[data-mode="loading"] .gh-led {
  background: #e3c78e;
  box-shadow: 0 0 8px rgba(227, 199, 142, 0.72);
  animation: ghPulse 1.1s ease-in-out infinite;
}
#${HUD_ID}[data-mode="camera"] .gh-led {
  background: #6ee7b7;
  box-shadow: 0 0 9px rgba(110, 231, 183, 0.78);
}
#${HUD_ID}[data-mode="camera"][data-accent="rose"] .gh-led {
  background: #f49cb8;
  box-shadow: 0 0 10px rgba(244, 156, 184, 0.9);
}
#${HUD_ID}[data-mode="fallback"] .gh-led {
  background: #f0b868;
  box-shadow: 0 0 8px rgba(240, 184, 104, 0.72);
}
@keyframes ghPulse {
  0%, 100% { opacity: 0.45; transform: scale(0.9); }
  50% { opacity: 1; transform: scale(1.15); }
}
#${HUD_ID} .gh-head-btns {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
#${HUD_ID} .gh-icon-btn {
  all: unset;
  cursor: pointer;
  width: 21px;
  height: 21px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  line-height: 1;
  color: rgba(246, 234, 212, 0.76);
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(228, 199, 142, 0.16);
  transition: background 0.16s, color 0.16s, border-color 0.16s, transform 0.12s;
}
#${HUD_ID} .gh-icon-btn:hover {
  background: rgba(227, 199, 142, 0.22);
  border-color: rgba(227, 199, 142, 0.48);
  color: #fff8eb;
}
#${HUD_ID} .gh-icon-btn:active { transform: scale(0.92); }
#${HUD_ID} .gh-body {
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
#${HUD_ID}.collapsed .gh-body {
  display: none;
}
#${HUD_ID} .gh-stage {
  position: relative;
  width: 220px;
  height: 148px;
  border-radius: 12px;
  overflow: hidden;
  background: radial-gradient(ellipse at 50% 35%, rgba(28, 39, 64, 0.92), rgba(7, 11, 21, 0.98));
  border: 1px solid rgba(227, 199, 142, 0.26);
  box-shadow: inset 0 0 22px rgba(0, 0, 0, 0.65);
}
#${HUD_ID} .gh-stage canvas {
  display: block;
  width: 220px;
  height: 148px;
}
#${HUD_ID} .gh-stage-badge {
  position: absolute;
  top: 6px;
  right: 6px;
  padding: 2px 6px;
  border-radius: 999px;
  font-size: 9.5px;
  letter-spacing: 0.03em;
  color: rgba(246, 234, 212, 0.86);
  background: rgba(10, 15, 28, 0.72);
  border: 1px solid rgba(227, 199, 142, 0.24);
  pointer-events: none;
}
#${HUD_ID} .gh-stage-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 10px;
  text-align: center;
  font-size: 11px;
  color: rgba(246, 234, 212, 0.86);
  background: rgba(9, 14, 26, 0.56);
  pointer-events: none;
  transition: opacity 0.22s ease;
}
#${HUD_ID} .gh-stage-overlay.hidden {
  opacity: 0;
}
#${HUD_ID} .gh-pill {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 8px;
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.045);
  border: 1px solid rgba(227, 199, 142, 0.22);
  transition: border-color 0.2s, background 0.2s, box-shadow 0.2s;
}
#${HUD_ID} .gh-pill.flash {
  background: rgba(227, 199, 142, 0.20);
  border-color: rgba(244, 214, 152, 0.72);
  box-shadow: 0 0 14px rgba(227, 199, 142, 0.28);
}
#${HUD_ID} .gh-pill.flash-rose {
  background: rgba(241, 156, 186, 0.20);
  border-color: rgba(248, 184, 206, 0.76);
  box-shadow: 0 0 14px rgba(241, 156, 186, 0.34);
}
#${HUD_ID} .gh-ring {
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
#${HUD_ID} .gh-ring svg {
  width: 24px;
  height: 24px;
  transform: rotate(-90deg);
}
#${HUD_ID} .gh-ring circle.bg {
  fill: none;
  stroke: rgba(227, 199, 142, 0.16);
  stroke-width: 2.4;
}
#${HUD_ID} .gh-ring circle.fg {
  fill: none;
  stroke: #e3c78e;
  stroke-width: 2.4;
  stroke-linecap: round;
  transition: stroke-dashoffset 0.06s linear, stroke 0.18s;
}
#${HUD_ID} .gh-ring.rose circle.fg {
  stroke: #f49cb8;
}
#${HUD_ID} .gh-ring-ico {
  position: absolute;
  font-size: 11px;
  line-height: 1;
}
#${HUD_ID} .gh-pill-text {
  min-width: 0;
  flex: 1;
  font-size: 11px;
  line-height: 1.25;
  color: #fff3dd;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
#${HUD_ID} .gh-legend {
  font-size: 9.5px;
  line-height: 1.32;
  letter-spacing: 0.01em;
  color: rgba(227, 199, 142, 0.78);
  text-align: center;
  white-space: normal;
  padding: 1px 0 0;
}
#${HUD_ID} .gh-fallback {
  display: none;
  flex-direction: column;
  gap: 7px;
}
#${HUD_ID}[data-mode="fallback"] .gh-camera-wrap {
  display: none;
}
#${HUD_ID}[data-mode="fallback"] .gh-fallback {
  display: flex;
}
#${HUD_ID} .gh-guide-box {
  padding: 8px 9px;
  border-radius: 12px;
  background: linear-gradient(155deg, rgba(227, 199, 142, 0.11), rgba(16, 24, 42, 0.62));
  border: 1px solid rgba(227, 199, 142, 0.24);
  font-size: 10.5px;
  line-height: 1.5;
  color: rgba(246, 234, 212, 0.88);
}
#${HUD_ID} .gh-guide-title {
  font-size: 11px;
  font-weight: 600;
  color: #f3d59c;
  margin-bottom: 3px;
  display: flex;
  align-items: center;
  gap: 4px;
}
#${HUD_ID} .gh-guide-box code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10px;
  padding: 1px 4px;
  border-radius: 4px;
  background: rgba(227, 199, 142, 0.16);
  color: #fff2d4;
}
#${HUD_ID} .gh-sim-label {
  font-size: 10px;
  color: rgba(227, 199, 142, 0.78);
  letter-spacing: 0.04em;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 2px;
}
#${HUD_ID} .gh-retry-btn {
  all: unset;
  cursor: pointer;
  font-size: 10px;
  color: #f3d59c;
  text-decoration: underline;
  text-underline-offset: 2px;
}
#${HUD_ID} .gh-retry-btn:hover { color: #fff7e6; }
#${HUD_ID} .gh-sim-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}
#${HUD_ID} .gh-sim-btn {
  all: unset;
  cursor: pointer;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 30px;
  padding: 0 6px;
  border-radius: 10px;
  font-size: 11px;
  color: rgba(246, 234, 212, 0.90);
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(227, 199, 142, 0.22);
  transition: background 0.16s, border-color 0.16s, color 0.16s, transform 0.12s, box-shadow 0.16s;
  white-space: nowrap;
}
#${HUD_ID} .gh-sim-btn:hover {
  background: rgba(227, 199, 142, 0.20);
  border-color: rgba(227, 199, 142, 0.52);
  color: #fff8eb;
}
#${HUD_ID} .gh-sim-btn:active,
#${HUD_ID} .gh-sim-btn.active {
  transform: scale(0.95);
  background: rgba(227, 199, 142, 0.30);
  border-color: rgba(244, 214, 152, 0.78);
  color: #fffdf5;
  box-shadow: 0 0 12px rgba(227, 199, 142, 0.32);
}
#${HUD_ID} .gh-sim-btn.gh-sim-wide {
  grid-column: 1 / -1;
  background: linear-gradient(135deg, rgba(227, 194, 122, 0.22), rgba(196, 134, 62, 0.16) 55%, rgba(242, 206, 140, 0.24));
  border-color: rgba(244, 214, 152, 0.46);
  color: #fff6e2;
  font-weight: 500;
}
#${HUD_ID} .gh-sim-btn.gh-sim-wide:hover {
  background: linear-gradient(135deg, rgba(238, 206, 136, 0.34), rgba(214, 152, 74, 0.28) 55%, rgba(250, 220, 158, 0.36));
  border-color: rgba(255, 230, 176, 0.78);
  color: #fffdf6;
}
`;

function dist2D(a, b) {
  const dx = (a.x || 0) - (b.x || 0);
  const dy = (a.y || 0) - (b.y || 0);
  return Math.hypot(dx, dy);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function nowTime(customNow) {
  if (typeof customNow === 'number' && Number.isFinite(customNow)) return customNow;
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now();
  return Date.now();
}

function normalizeHandsInput(input) {
  if (!input) return [];
  const raw = Array.isArray(input) ? input : (Array.isArray(input.landmarks) ? input.landmarks : []);
  const valid = [];
  for (let i = 0; i < raw.length; i++) {
    const hand = raw[i];
    if (Array.isArray(hand) && hand.length >= 21) valid.push(hand);
  }
  return valid;
}

// Mirror X like the HUD, and convert image Y (down) to camera Y (up).
function cursorNdc(hand, gesture) {
  const tip = gesture === 'thumbsUp' ? hand[4] : hand[8];
  const a = gesture === 'closedFist' ? hand[0] : tip;
  const b = gesture === 'closedFist' ? hand[9] : gesture === 'pinch' ? hand[4] : tip;
  return [clamp(1 - a.x - b.x, -1, 1), clamp(1 - a.y - b.y, -1, 1)];
}

/**
 * Pure scale-invariant geometric 21-point hand classifier.
 * Normalizes all distances by palmSize = dist2D(wrist[0], middleMCP[9]),
 * making it invariant to hand distance, camera aspect, left/right handedness, and mirroring.
 */
export function classifySingleHand(lm, wasPinching = false) {
  if (!Array.isArray(lm) || lm.length < 21) {
    return { gesture: 'none', palmSize: 0, pinchRatio: Infinity, extendedCount: 0 };
  }

  const wrist = lm[0];
  const middleMcp = lm[9];
  const palmSize = Math.max(dist2D(wrist, middleMcp), 1e-4);

  const isFingerExtended = (mcpIdx, pipIdx, tipIdx, minTipOverMcp = 1.32) => {
    const mcp = lm[mcpIdx];
    const pip = lm[pipIdx];
    const tip = lm[tipIdx];
    const mcpDist = dist2D(wrist, mcp);
    const pipDist = dist2D(wrist, pip);
    const tipDist = dist2D(wrist, tip);

    // Vector alignment at PIP joint (extended finger points roughly away from MCP)
    const v1x = pip.x - mcp.x;
    const v1y = pip.y - mcp.y;
    const v2x = tip.x - pip.x;
    const v2y = tip.y - pip.y;
    const len1 = Math.hypot(v1x, v1y) || 1e-4;
    const len2 = Math.hypot(v2x, v2y) || 1e-4;
    const alignDot = (v1x * v2x + v1y * v2y) / (len1 * len2);

    return tipDist > pipDist * 1.08 && tipDist > mcpDist * minTipOverMcp && alignDot > -0.15;
  };

  const indexExt  = isFingerExtended(5, 6, 8, 1.32);
  const middleExt = isFingerExtended(9, 10, 12, 1.32);
  const ringExt   = isFingerExtended(13, 14, 16, 1.30);
  const pinkyExt  = isFingerExtended(17, 18, 20, 1.24);

  // Thumb extension (handedness-agnostic via distance to pinky MCP & wrist)
  const thumbTip = lm[4];
  const thumbIp  = lm[3];
  const thumbMcp = lm[2];
  const indexMcp = lm[5];
  const pinkyMcp = lm[17];
  const thumbExt = (
    dist2D(thumbTip, pinkyMcp) > dist2D(thumbMcp, pinkyMcp) * 1.12 &&
    dist2D(thumbTip, wrist) > dist2D(thumbIp, wrist) * 1.04 &&
    dist2D(thumbTip, indexMcp) > 0.34 * palmSize
  );

  const fourCount = (indexExt ? 1 : 0) + (middleExt ? 1 : 0) + (ringExt ? 1 : 0) + (pinkyExt ? 1 : 0);
  const extendedCount = fourCount + (thumbExt ? 1 : 0);

  // Pinch distance normalized by palmSize (equivalently handScale = palmSize / 0.20 -> dist(4,8) < 0.055 * handScale)
  const pinchRatio = dist2D(lm[4], lm[8]) / palmSize;
  const pinchLimit = wasPinching ? PINCH_EXIT_RATIO : PINCH_ENTER_RATIO;

  // Distinguish intentional pinch from a tightly curled closed fist:
  // In a pinch, either at least one other finger is open (OK-style) OR index tip reaches outward beyond MCP knuckle.
  const indexTipDist = dist2D(lm[8], wrist);
  const indexMcpDist = dist2D(lm[5], wrist);
  const indexReachingOut = indexTipDist > indexMcpDist * 1.15;
  const isPinch = pinchRatio < pinchLimit && (middleExt || ringExt || pinkyExt || indexReachingOut);

  if (isPinch) {
    return {
      gesture: 'pinch',
      palmSize,
      pinchRatio,
      extendedCount,
      fingers: { thumbExt, indexExt, middleExt, ringExt, pinkyExt },
    };
  }

  // Thumbs up vs Closed fist: both have all 4 main fingers curled into palm.
  // Scale-invariant (normalized by palmSize) and left/right mirror-invariant (Y + Euclidean dist + |dx|).
  if (!indexExt && !middleExt && !ringExt && !pinkyExt) {
    const thumbUpChain = thumbTip.y < thumbIp.y && thumbIp.y < thumbMcp.y;
    const thumbRise = (thumbMcp.y - thumbTip.y) / palmSize;
    const thumbDx = Math.abs(thumbTip.x - thumbMcp.x) / palmSize;
    const tv1x = thumbIp.x - thumbMcp.x;
    const tv1y = thumbIp.y - thumbMcp.y;
    const tv2x = thumbTip.x - thumbIp.x;
    const tv2y = thumbTip.y - thumbIp.y;
    const tLen1 = Math.hypot(tv1x, tv1y) || 1e-4;
    const tLen2 = Math.hypot(tv2x, tv2y) || 1e-4;
    const thumbAlignDot = (tv1x * tv2x + tv1y * tv2y) / (tLen1 * tLen2);
    const minCurledTipY = Math.min(lm[8].y, lm[12].y, lm[16].y, lm[20].y);
    const thumbTipAboveFist = (
      thumbTip.y < indexMcp.y - 0.08 * palmSize &&
      thumbTip.y < middleMcp.y + 0.02 * palmSize &&
      thumbTip.y < minCurledTipY - 0.15 * palmSize
    );
    const thumbClearOfIndex = (
      dist2D(thumbTip, indexMcp) > 0.24 * palmSize &&
      dist2D(thumbTip, lm[8]) > 0.36 * palmSize
    );
    const thumbOutFromWrist = dist2D(thumbTip, wrist) > dist2D(thumbIp, wrist) * 1.06;

    const isThumbsUp = (
      thumbUpChain &&
      thumbRise > 0.42 &&
      thumbRise > thumbDx * 0.85 &&
      thumbAlignDot > 0.25 &&
      thumbOutFromWrist &&
      thumbTipAboveFist &&
      thumbClearOfIndex
    );

    if (isThumbsUp) {
      return {
        gesture: 'thumbsUp',
        palmSize,
        pinchRatio,
        extendedCount: 1,
        fingers: { thumbExt: true, indexExt, middleExt, ringExt, pinkyExt },
      };
    }

    return {
      gesture: 'closedFist',
      palmSize,
      pinchRatio,
      extendedCount,
      fingers: { thumbExt, indexExt, middleExt, ringExt, pinkyExt },
    };
  }

  // Open palm: all 4 main fingers extended and thumb spread (not pinching)
  if (indexExt && middleExt && ringExt && pinkyExt && pinchRatio > 0.40 && (thumbExt || dist2D(thumbTip, indexMcp) > 0.30 * palmSize)) {
    return {
      gesture: 'openPalm',
      palmSize,
      pinchRatio,
      extendedCount,
      fingers: { thumbExt, indexExt, middleExt, ringExt, pinkyExt },
    };
  }

  // Victory / Peace sign: index + middle extended, ring + pinky curled, tips separated into V
  if (indexExt && middleExt && !ringExt && !pinkyExt) {
    const vSpread = dist2D(lm[8], lm[12]) / palmSize;
    if (vSpread > 0.14) {
      return {
        gesture: 'victory',
        palmSize,
        pinchRatio,
        extendedCount,
        fingers: { thumbExt, indexExt, middleExt, ringExt, pinkyExt },
      };
    }
  }

  // Point up: only index finger extended and pointing upward (in image coords, smaller y is higher)
  if (indexExt && !middleExt && !ringExt && !pinkyExt) {
    const pointingUp = (lm[5].y - lm[8].y) > 0.15 * palmSize;
    if (pointingUp) {
      return {
        gesture: 'pointUp',
        palmSize,
        pinchRatio,
        extendedCount,
        fingers: { thumbExt, indexExt, middleExt, ringExt, pinkyExt },
      };
    }
  }

  return {
    gesture: 'none',
    palmSize,
    pinchRatio,
    extendedCount,
    fingers: { thumbExt, indexExt, middleExt, ringExt, pinkyExt },
  };
}

function isOpenLikeForZoom(info) {
  if (!info || !info.fingers) return false;
  const f = info.fingers;
  const mainOpen = (f.indexExt ? 1 : 0) + (f.middleExt ? 1 : 0) + (f.ringExt ? 1 : 0) + (f.pinkyExt ? 1 : 0);
  return info.gesture === 'openPalm' || mainOpen >= 3;
}

function resolveLocalAssets() {
  if (typeof window !== 'undefined' && window.location && /^https?:/i.test(window.location.protocol)) {
    const wasmBase = new URL('./vendor/mediapipe/wasm', window.location.href).href.replace(/\/+$/, '');
    const modelPath = new URL('./vendor/mediapipe/hand_landmarker.task', window.location.href).href;
    return { wasmBase, modelPath };
  }
  return {
    wasmBase: './vendor/mediapipe/wasm',
    modelPath: './vendor/mediapipe/hand_landmarker.task',
  };
}

/**
 * Create the decoupled Christmas Tree hand gesture controller.
 *
 * Callback units & contracts:
 * - onOpenPalm(): fired once per hold (280ms hold, 0.9s cooldown) when 5 fingers open
 * - onClosedFist(): fired once per hold (280ms hold, 0.9s cooldown) when fist closed
 * - onPinchPhoto(): fired on thumb-index pinch (280ms hold, 1.1s cooldown)
 * - onPinchRelease(): fired after pinch opens continuously for 220ms
 * - onVictoryConfess(): fired on V-sign (280ms hold, 5.5s cooldown)
 * - onPointWish(): fired on single index pointing up (280ms hold, 2.8s cooldown)
 * - onThumbsUpSanta(): fired on thumbs-up (280ms hold, 6.0s cooldown)
 * - onOrbitDelta(dAzimuthRad, dPolarRad): continuous smoothed radians delta on single-hand hover/open movement
 * - onZoomDelta(dollyDelta): continuous smoothed zoom delta (+zoom in / -zoom out) on two open hands
 * - onCursorMove(x, y, { ndcX, ndcY, gesture, pinching, handCount, secondaryNdc }): mirrored NDC, handCount 0 clears the tip
 * - onToast(message): user-friendly status notification
 * - onStateChange(stateSnapshot): fired whenever enabled/mode/activeGesture changes
 */
export function createHandGestureController(deps = {}) {
  const callbacks = {
    onOpenPalm: deps.onOpenPalm,
    onClosedFist: deps.onClosedFist,
    onPinchPhoto: deps.onPinchPhoto,
    onPinchRelease: deps.onPinchRelease,
    onVictoryConfess: deps.onVictoryConfess,
    onPointWish: deps.onPointWish,
    onThumbsUpSanta: deps.onThumbsUpSanta,
    onOrbitDelta: deps.onOrbitDelta,
    onZoomDelta: deps.onZoomDelta,
    onCursorMove: deps.onCursorMove,
    onToast: deps.onToast,
    onStateChange: deps.onStateChange,
  };

  // Runtime state
  let enabled = false;
  let mode = 'idle'; // 'idle' | 'loading' | 'camera' | 'fallback'
  let fallbackReason = null;
  let collapsed = false;
  let destroyed = false;

  // MediaPipe model state (lazy initialized)
  let handLandmarker = null;
  let initPromise = null;
  let modelReady = false;
  let modelSource = null; // 'local' | 'cdn'
  let delegateUsed = null; // 'GPU' | 'CPU'
  let modelLoadMs = null;

  // Camera & loop state
  let mediaStream = null;
  let videoEl = null;
  let rafId = null;
  let lastDetectMs = -Infinity;
  let lastVideoTime = -1;
  let latestHands = [];

  // Gesture state machine (hold hysteresis + edge re-arm + independent cooldowns)
  let holdGesture = 'none';
  let holdStartMs = null;
  let holdProgress = 0;
  let holdFiredForCurrentPose = false;
  let noneNoiseStartMs = null;
  let rawGesture = 'none';
  let activeGesture = 'none';
  let handCount = 0;

  let isPinching = false;
  let pinchReleaseStartMs = null;

  const lastTriggerAt = {
    openPalm: -Infinity,
    closedFist: -Infinity,
    pinch: -Infinity,
    victory: -Infinity,
    pointUp: -Infinity,
    thumbsUp: -Infinity,
  };

  const triggerCounts = {
    openPalm: 0,
    closedFist: 0,
    pinch: 0,
    pinchRelease: 0,
    victory: 0,
    pointUp: 0,
    thumbsUp: 0,
    orbit: 0,
    zoom: 0,
  };
  let lastTriggered = null;

  // Continuous orbit EMA state
  let orbitSmoothX = null;
  let orbitSmoothY = null;
  let orbitAnchorX = null;
  let orbitAnchorY = null;
  let orbitLastMs = -Infinity;

  // Continuous two-hand zoom EMA state
  let zoomSmoothDist = null;
  let zoomAnchorDist = null;
  let zoomLastMs = -Infinity;

  // DOM handles (lazily created on first enable in browser)
  let hudEl = null;
  let canvasEl = null;
  let ctx2d = null;
  let stageBadgeEl = null;
  let stageOverlayEl = null;
  let pillEl = null;
  let ringWrapEl = null;
  let ringFgEl = null;
  let ringIcoEl = null;
  let pillTextEl = null;
  let guideBoxEl = null;
  let retryBtnEl = null;
  let collapseBtnEl = null;
  let flashTimer = null;
  let simOrbitRafId = null;

  const RING_CIRCUMFERENCE = 2 * Math.PI * 9.5; // r=9.5 -> ~59.69

  function getState() {
    return {
      enabled,
      mode,
      fallbackReason,
      modelReady,
      modelSource,
      delegate: delegateUsed,
      modelLoadMs,
      handCount,
      rawGesture,
      activeGesture,
      holdProgress,
      isPinching,
      lastTriggered: lastTriggered ? { ...lastTriggered } : null,
      triggerCounts: { ...triggerCounts },
      collapsed,
      hudVisible: Boolean(hudEl && hudEl.classList.contains('open')),
    };
  }

  function emitState() {
    if (typeof callbacks.onStateChange === 'function') {
      callbacks.onStateChange(getState());
    }
  }

  function clearCursor() {
    callbacks.onCursorMove?.(0, 0, { ndcX: 0, ndcY: 0, gesture: 'none', pinching: false, handCount: 0, secondaryNdc: null });
  }

  function trackCursor(hands, secondaryGesture) {
    if (!callbacks.onCursorMove) return;
    const [x, y] = cursorNdc(hands[0], rawGesture);
    callbacks.onCursorMove(x, y, {
      ndcX: x, ndcY: y,
      gesture: rawGesture, pinching: rawGesture === 'pinch' || isPinching, handCount,
      secondaryNdc: hands[1] ? cursorNdc(hands[1], secondaryGesture) : null,
    });
  }

  function resetTrackingState() {
    holdGesture = 'none';
    holdStartMs = null;
    holdProgress = 0;
    holdFiredForCurrentPose = false;
    noneNoiseStartMs = null;
    rawGesture = 'none';
    handCount = 0;
    isPinching = false;
    pinchReleaseStartMs = null;
    orbitSmoothX = null;
    orbitSmoothY = null;
    orbitAnchorX = null;
    orbitAnchorY = null;
    orbitLastMs = -Infinity;
    zoomSmoothDist = null;
    zoomAnchorDist = null;
    zoomLastMs = -Infinity;
    latestHands = [];
    clearCursor();
  }

  function resetOrbitTracker() {
    orbitSmoothX = null;
    orbitSmoothY = null;
    orbitAnchorX = null;
    orbitAnchorY = null;
    orbitLastMs = -Infinity;
  }

  function resetZoomTracker() {
    zoomSmoothDist = null;
    zoomAnchorDist = null;
    zoomLastMs = -Infinity;
  }

  function ensureStylesAndHud() {
    if (typeof document === 'undefined' || !document.head || !document.body) return false;

    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = HUD_CSS;
      document.head.appendChild(style);
    }

    if (hudEl && document.body.contains(hudEl)) return true;

    const existing = document.getElementById(HUD_ID);
    if (existing) existing.remove();

    hudEl = document.createElement('aside');
    hudEl.id = HUD_ID;
    hudEl.setAttribute('role', 'region');
    hudEl.setAttribute('aria-label', '圣诞树手势控制浮窗');
    hudEl.dataset.mode = mode;

    const simButtonsHtml = SIM_BUTTONS.map((btn) =>
      `<button type="button" class="gh-sim-btn${btn.wide ? ' gh-sim-wide' : ''}" data-sim="${btn.id}" title="${btn.title}"><span>${btn.icon}</span><span>${btn.label}</span></button>`
    ).join('');

    hudEl.innerHTML = `
      <div class="gh-head">
        <div class="gh-title">
          <span class="gh-led" aria-hidden="true"></span>
          <span>✋ 圣诞树手势控制</span>
        </div>
        <div class="gh-head-btns">
          <button type="button" class="gh-icon-btn" data-gh-act="collapse" title="收起/展开面板" aria-label="收起或展开面板">–</button>
          <button type="button" class="gh-icon-btn" data-gh-act="close" title="关闭手势控制 (H)" aria-label="关闭手势控制">×</button>
        </div>
      </div>
      <div class="gh-body">
        <div class="gh-camera-wrap">
          <div class="gh-stage">
            <canvas width="220" height="148"></canvas>
            <span class="gh-stage-badge">离线视觉</span>
            <div class="gh-stage-overlay">正在唤醒离线手势引擎…</div>
          </div>
          <div class="gh-pill" style="margin-top:7px;">
            <div class="gh-ring">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle class="bg" cx="12" cy="12" r="9.5"></circle>
                <circle class="fg" cx="12" cy="12" r="9.5" stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="${RING_CIRCUMFERENCE.toFixed(2)}"></circle>
              </svg>
              <span class="gh-ring-ico">🖐</span>
            </div>
            <div class="gh-pill-text">等待手势入镜…</div>
          </div>
          <div class="gh-legend" style="margin-top:5px;">✋散开 ✊聚拢 🤏抽照 ✌️烟花<br>☝️天灯 👍雪橇 🙌缩放</div>
        </div>
        <div class="gh-fallback">
          <div class="gh-guide-box"></div>
          <div class="gh-sim-label">
            <span>✨ 7 键手势模拟试玩</span>
            <button type="button" class="gh-retry-btn" data-gh-act="retry" style="display:none;">重试摄像头</button>
          </div>
          <div class="gh-sim-grid">${simButtonsHtml}</div>
        </div>
      </div>
    `;

    document.body.appendChild(hudEl);

    canvasEl = hudEl.querySelector('canvas');
    ctx2d = canvasEl ? canvasEl.getContext('2d') : null;
    stageBadgeEl = hudEl.querySelector('.gh-stage-badge');
    stageOverlayEl = hudEl.querySelector('.gh-stage-overlay');
    pillEl = hudEl.querySelector('.gh-pill');
    ringWrapEl = hudEl.querySelector('.gh-ring');
    ringFgEl = hudEl.querySelector('.gh-ring circle.fg');
    ringIcoEl = hudEl.querySelector('.gh-ring-ico');
    pillTextEl = hudEl.querySelector('.gh-pill-text');
    guideBoxEl = hudEl.querySelector('.gh-guide-box');
    retryBtnEl = hudEl.querySelector('[data-gh-act="retry"]');
    collapseBtnEl = hudEl.querySelector('[data-gh-act="collapse"]');

    // Hi-DPI crisp canvas backing store
    if (canvasEl && ctx2d && typeof window !== 'undefined') {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvasEl.width = Math.round(220 * dpr);
      canvasEl.height = Math.round(148 * dpr);
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    hudEl.addEventListener('click', (ev) => {
      const actBtn = ev.target.closest('[data-gh-act]');
      if (actBtn) {
        const act = actBtn.dataset.ghAct;
        if (act === 'close') {
          disable();
        } else if (act === 'collapse') {
          collapsed = !collapsed;
          hudEl.classList.toggle('collapsed', collapsed);
          if (collapseBtnEl) collapseBtnEl.textContent = collapsed ? '+' : '–';
          emitState();
        } else if (act === 'retry') {
          enable();
        }
        return;
      }

      const simBtn = ev.target.closest('[data-sim]');
      if (simBtn) {
        const simId = simBtn.dataset.sim;
        simBtn.classList.add('active');
        setTimeout(() => simBtn.classList.remove('active'), 260);
        triggerSimGesture(simId);
      }
    });

    return true;
  }

  function updateHudModeUI() {
    if (!hudEl) return;
    hudEl.dataset.mode = mode;

    if (mode === 'loading') {
      if (stageOverlayEl) {
        stageOverlayEl.textContent = '正在加载离线 21 点手势模型…';
        stageOverlayEl.classList.remove('hidden');
      }
      if (stageBadgeEl) stageBadgeEl.textContent = '加载中';
    } else if (mode === 'camera') {
      if (stageOverlayEl) stageOverlayEl.classList.add('hidden');
      if (stageBadgeEl) {
        const srcTag = modelSource === 'cdn' ? '云端' : '本地离线';
        const delTag = delegateUsed || 'CPU';
        stageBadgeEl.textContent = `${srcTag} ${delTag}`;
      }
    } else if (mode === 'fallback') {
      if (guideBoxEl) {
        if (fallbackReason === 'insecure_context') {
          guideBoxEl.innerHTML = `
            <div class="gh-guide-title">📷 开启真摄像头隔空手势</div>
            双击同目录 <code>启动冬宫手势版.command</code>，或发布到 GitHub Pages（<code>https://</code>）即可启用真摄像头手势；当前可先用下方模拟按键体验。
          `;
        } else if (fallbackReason === 'camera_denied') {
          guideBoxEl.innerHTML = `
            <div class="gh-guide-title">📷 未获得摄像头权限</div>
            请在浏览器地址栏允许访问摄像头后点击「重试摄像头」，或直接点击下方 7 枚手势模拟按钮体验。
          `;
        } else {
          guideBoxEl.innerHTML = `
            <div class="gh-guide-title">📷 未检测到可用摄像头</div>
            请确认摄像头已连接且未被其他应用占用；或双击同目录 <code>启动冬宫手势版.command</code> 重试，当前可先体验下方 7 键模拟。
          `;
        }
      }
      if (retryBtnEl) {
        retryBtnEl.style.display = fallbackReason === 'insecure_context' ? 'none' : 'inline';
      }
    }
  }

  function updateHudPill(gestureKey, progress, flashAccent = null) {
    if (!hudEl || !pillTextEl || !ringFgEl || !ringIcoEl) return;
    const meta = GESTURE_META[gestureKey] || GESTURE_META.none;
    const clampedP = clamp(progress || 0, 0, 1);
    const offset = RING_CIRCUMFERENCE * (1 - clampedP);
    ringFgEl.style.strokeDashoffset = offset.toFixed(2);
    ringIcoEl.textContent = meta.icon;
    pillTextEl.textContent = handCount > 0 || flashAccent ? meta.label : '等待手势入镜…';

    const isRose = meta.accent === 'rose' || flashAccent === 'rose';
    if (ringWrapEl) ringWrapEl.classList.toggle('rose', isRose);
    hudEl.dataset.accent = isRose ? 'rose' : 'gold';

    if (flashAccent && pillEl) {
      pillEl.classList.remove('flash', 'flash-rose');
      pillEl.classList.add(flashAccent === 'rose' ? 'flash-rose' : 'flash');
      if (flashTimer) clearTimeout(flashTimer);
      flashTimer = setTimeout(() => {
        if (pillEl) pillEl.classList.remove('flash', 'flash-rose');
      }, 420);
    }
  }

  function drawStarGlint(ctx, x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? r : r * 0.34;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function renderHudCanvas(hands, pinchActiveVisual = false) {
    if (!ctx2d || !canvasEl || collapsed) return;
    const W = 220;
    const H = 148;

    ctx2d.save();
    ctx2d.clearRect(0, 0, W, H);

    // 1. Dark royal backdrop + mirrored low-key webcam feed
    const bgGrad = ctx2d.createRadialGradient(W * 0.5, H * 0.35, 10, W * 0.5, H * 0.5, W * 0.72);
    bgGrad.addColorStop(0, '#18243d');
    bgGrad.addColorStop(1, '#070b15');
    ctx2d.fillStyle = bgGrad;
    ctx2d.fillRect(0, 0, W, H);

    if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
      ctx2d.save();
      ctx2d.translate(W, 0);
      ctx2d.scale(-1, 1);
      ctx2d.globalAlpha = 0.68;
      // Cover-fit video into 220x148
      const vw = videoEl.videoWidth;
      const vh = videoEl.videoHeight;
      const scale = Math.max(W / vw, H / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      ctx2d.drawImage(videoEl, (W - dw) * 0.5, (H - dh) * 0.5, dw, dh);
      ctx2d.restore();

      // Subtle luxury dark-gold vignette so skeleton pops
      const vig = ctx2d.createRadialGradient(W * 0.5, H * 0.5, H * 0.28, W * 0.5, H * 0.5, W * 0.68);
      vig.addColorStop(0, 'rgba(10, 14, 26, 0.14)');
      vig.addColorStop(1, 'rgba(6, 9, 18, 0.62)');
      ctx2d.fillStyle = vig;
      ctx2d.fillRect(0, 0, W, H);
    }

    // Corner viewfinder filigree brackets
    ctx2d.strokeStyle = 'rgba(227, 199, 142, 0.34)';
    ctx2d.lineWidth = 1.1;
    const bLen = 10;
    const pad = 7;
    const corners = [
      [pad, pad, 1, 1],
      [W - pad, pad, -1, 1],
      [pad, H - pad, 1, -1],
      [W - pad, H - pad, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      ctx2d.beginPath();
      ctx2d.moveTo(cx, cy + sy * bLen);
      ctx2d.lineTo(cx, cy);
      ctx2d.lineTo(cx + sx * bLen, cy);
      ctx2d.stroke();
    }

    // 2. Two-hand champagne-gold zoom tether
    if (hands.length >= 2) {
      const w0x = (1 - hands[0][0].x) * W;
      const w0y = hands[0][0].y * H;
      const w1x = (1 - hands[1][0].x) * W;
      const w1y = hands[1][0].y * H;
      ctx2d.save();
      ctx2d.setLineDash([4, 4]);
      ctx2d.strokeStyle = 'rgba(244, 214, 152, 0.78)';
      ctx2d.lineWidth = 1.5;
      ctx2d.shadowColor = 'rgba(227, 199, 142, 0.85)';
      ctx2d.shadowBlur = 8;
      ctx2d.beginPath();
      ctx2d.moveTo(w0x, w0y);
      ctx2d.lineTo(w1x, w1y);
      ctx2d.stroke();
      ctx2d.restore();
    }

    // 3. Draw 21-point champagne-gold & rose-gold glowing skeleton(s)
    for (let h = 0; h < hands.length; h++) {
      const lm = hands[h];
      const px = (i) => (1 - lm[i].x) * W;
      const py = (i) => lm[i].y * H;

      // Bones
      ctx2d.save();
      ctx2d.lineCap = 'round';
      ctx2d.lineJoin = 'round';
      ctx2d.strokeStyle = h === 0 ? 'rgba(232, 202, 138, 0.86)' : 'rgba(241, 182, 200, 0.84)';
      ctx2d.lineWidth = 1.75;
      ctx2d.shadowColor = h === 0 ? 'rgba(227, 199, 142, 0.75)' : 'rgba(241, 182, 200, 0.75)';
      ctx2d.shadowBlur = 7;
      ctx2d.beginPath();
      for (let b = 0; b < HAND_BONES.length; b++) {
        const [a, c] = HAND_BONES[b];
        ctx2d.moveTo(px(a), py(a));
        ctx2d.lineTo(px(c), py(c));
      }
      ctx2d.stroke();
      ctx2d.restore();

      // Joint pearls
      for (let i = 0; i < 21; i++) {
        const isTip = FINGERTIP_INDICES.includes(i);
        const x = px(i);
        const y = py(i);
        if (isTip) {
          ctx2d.save();
          ctx2d.shadowColor = pinchActiveVisual && (i === 4 || i === 8)
            ? 'rgba(244, 156, 184, 0.98)'
            : 'rgba(255, 224, 158, 0.92)';
          ctx2d.shadowBlur = 10;
          drawStarGlint(
            ctx2d,
            x,
            y,
            pinchActiveVisual && (i === 4 || i === 8) ? 5.6 : 4.4,
            pinchActiveVisual && (i === 4 || i === 8) ? '#ffd6e6' : '#fff5dd'
          );
          ctx2d.restore();
        } else {
          ctx2d.fillStyle = i === 0 ? '#f4c8d8' : '#f2d9a2';
          ctx2d.beginPath();
          ctx2d.arc(x, y, i === 0 ? 2.6 : 1.7, 0, Math.PI * 2);
          ctx2d.fill();
        }
      }

      // Rose-gold pinch halo ring between thumb tip (4) and index tip (8)
      const palm = Math.max(dist2D(lm[0], lm[9]), 1e-4);
      const pRatio = dist2D(lm[4], lm[8]) / palm;
      if (pRatio < PINCH_EXIT_RATIO) {
        const x4 = px(4), y4 = py(4);
        const x8 = px(8), y8 = py(8);
        const mx = (x4 + x8) * 0.5;
        const my = (y4 + y8) * 0.5;
        const ringR = Math.max(7, Math.hypot(x4 - x8, y4 - y8) * 0.55 + 4);
        ctx2d.save();
        ctx2d.strokeStyle = '#f8a8c4';
        ctx2d.lineWidth = 2.0;
        ctx2d.shadowColor = 'rgba(244, 146, 180, 0.95)';
        ctx2d.shadowBlur = 12;
        ctx2d.beginPath();
        ctx2d.moveTo(x4, y4);
        ctx2d.lineTo(x8, y8);
        ctx2d.stroke();
        ctx2d.beginPath();
        ctx2d.arc(mx, my, ringR, 0, Math.PI * 2);
        ctx2d.stroke();
        ctx2d.restore();
      }
    }

    ctx2d.restore();
  }

  /**
   * Lazy-load MediaPipe HandLandmarker ONLY (offline local vendor first, GPU -> CPU fallback, then CDN fallback).
   * Safe to call directly for headless/local HTTP verification without camera access.
   */
  async function initModelOnly(options = {}) {
    if (handLandmarker && modelReady) {
      return {
        ok: true,
        ready: true,
        source: modelSource,
        delegate: delegateUsed,
        loadMs: modelLoadMs,
      };
    }
    if (initPromise) return initPromise;

    initPromise = (async () => {
      const t0 = nowTime();
      const local = resolveLocalAssets();
      const attempts = [
        { source: 'local', wasmBase: local.wasmBase, modelPath: local.modelPath, delegate: 'GPU' },
        { source: 'local', wasmBase: local.wasmBase, modelPath: local.modelPath, delegate: 'CPU' },
      ];
      if (!options.offlineOnly) {
        attempts.push(
          { source: 'cdn', wasmBase: CDN_WASM_BASE, modelPath: CDN_MODEL_URL, delegate: 'GPU' },
          { source: 'cdn', wasmBase: CDN_WASM_BASE, modelPath: CDN_MODEL_URL, delegate: 'CPU' },
        );
      }

      let lastErr = null;
      for (const cfg of attempts) {
        try {
          const vision = await FilesetResolver.forVisionTasks(cfg.wasmBase);
          const landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: cfg.modelPath,
              delegate: cfg.delegate,
            },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.55,
            minHandPresenceConfidence: 0.55,
            minTrackingConfidence: 0.5,
          });
          handLandmarker = landmarker;
          modelReady = true;
          modelSource = cfg.source;
          delegateUsed = cfg.delegate;
          modelLoadMs = Math.round(nowTime() - t0);
          return {
            ok: true,
            ready: true,
            source: modelSource,
            delegate: delegateUsed,
            wasmPath: cfg.wasmBase,
            modelPath: cfg.modelPath,
            loadMs: modelLoadMs,
          };
        } catch (err) {
          lastErr = err;
        }
      }

      initPromise = null;
      throw lastErr || new Error('MediaPipe HandLandmarker initialization failed');
    })();

    return initPromise;
  }

  function fireStaticGesture(gestureKey, ts) {
    lastTriggerAt[gestureKey] = ts;
    triggerCounts[gestureKey] = (triggerCounts[gestureKey] || 0) + 1;
    activeGesture = gestureKey;
    lastTriggered = { gesture: gestureKey, at: ts };

    const meta = GESTURE_META[gestureKey] || GESTURE_META.none;
    updateHudPill(gestureKey, 1, meta.accent);

    if (gestureKey === 'openPalm') {
      if (typeof callbacks.onOpenPalm === 'function') callbacks.onOpenPalm();
    } else if (gestureKey === 'closedFist') {
      if (typeof callbacks.onClosedFist === 'function') callbacks.onClosedFist();
    } else if (gestureKey === 'pinch') {
      isPinching = true;
      pinchReleaseStartMs = null;
      if (typeof callbacks.onPinchPhoto === 'function') callbacks.onPinchPhoto();
    } else if (gestureKey === 'victory') {
      if (typeof callbacks.onVictoryConfess === 'function') callbacks.onVictoryConfess();
    } else if (gestureKey === 'pointUp') {
      if (typeof callbacks.onPointWish === 'function') callbacks.onPointWish();
    } else if (gestureKey === 'thumbsUp') {
      if (typeof callbacks.onThumbsUpSanta === 'function') callbacks.onThumbsUpSanta();
    }

    emitState();
  }

  /**
   * Core pipeline: accepts 0, 1, or 2 normalized 21-point hand arrays and a timestamp in ms.
   * Used identically by the live webcam RAF loop AND automated QA / unit tests.
   */
  function feedLandmarks(handsInput, nowMs) {
    const ts = nowTime(nowMs);
    const hands = normalizeHandsInput(handsInput);
    latestHands = hands;
    handCount = hands.length;

    let triggered = null;
    let pinchReleased = false;
    let orbitDelta = null;
    let zoomDelta = 0;

    // Helper for pinch release debounce whenever current pose is not pinch
    const checkPinchRelease = () => {
      if (!isPinching) return;
      if (pinchReleaseStartMs === null) {
        pinchReleaseStartMs = ts;
      } else if (ts - pinchReleaseStartMs >= PINCH_RELEASE_DEBOUNCE_MS) {
        isPinching = false;
        pinchReleaseStartMs = null;
        pinchReleased = true;
        triggerCounts.pinchRelease += 1;
        if (typeof callbacks.onPinchRelease === 'function') callbacks.onPinchRelease();
        emitState();
      }
    };

    // Case 0: No hands in frame
    if (hands.length === 0) {
      rawGesture = 'none';
      holdGesture = 'none';
      holdStartMs = null;
      holdProgress = 0;
      holdFiredForCurrentPose = false;
      noneNoiseStartMs = null;
      resetOrbitTracker();
      resetZoomTracker();
      checkPinchRelease();
      clearCursor();
      renderHudCanvas(hands, false);
      updateHudPill('none', 0);
      return { handCount: 0, rawGesture, holdProgress, triggered, orbitDelta, zoomDelta, pinchReleased };
    }

    // Case 1: Two hands detected -> check two-hand open zoom
    let secondaryGesture;
    if (hands.length >= 2) {
      const c0 = classifySingleHand(hands[0], false);
      const c1 = classifySingleHand(hands[1], false);
      secondaryGesture = c1.gesture;
      if (isOpenLikeForZoom(c0) && isOpenLikeForZoom(c1)) {
        rawGesture = 'twoHandZoom';
        holdGesture = 'twoHandZoom';
        holdStartMs = null;
        holdProgress = 1;
        holdFiredForCurrentPose = false;
        noneNoiseStartMs = null;
        resetOrbitTracker();
        checkPinchRelease();
        trackCursor(hands, secondaryGesture);

        const wristDist = dist2D(hands[0][0], hands[1][0]);
        if (zoomSmoothDist === null || (ts - zoomLastMs) > TRACK_GAP_RESET_MS) {
          zoomSmoothDist = wristDist;
          zoomAnchorDist = wristDist;
        } else {
          zoomSmoothDist = zoomSmoothDist + ZOOM_ALPHA * (wristDist - zoomSmoothDist);
          const diff = zoomSmoothDist - zoomAnchorDist;
          if (Math.abs(diff) > ZOOM_DEADZONE) {
            const eff = diff - Math.sign(diff) * ZOOM_DEADZONE;
            zoomDelta = clamp(eff * ZOOM_GAIN, -ZOOM_MAX_STEP, ZOOM_MAX_STEP);
            zoomAnchorDist = zoomSmoothDist;
            activeGesture = 'twoHandZoom';
            triggerCounts.zoom += 1;
            if (typeof callbacks.onZoomDelta === 'function') callbacks.onZoomDelta(zoomDelta);
          }
        }
        zoomLastMs = ts;

        renderHudCanvas(hands, false);
        updateHudPill('twoHandZoom', 1);
        return { handCount: hands.length, rawGesture, holdProgress, triggered, orbitDelta, zoomDelta, pinchReleased };
      }
    }

    // Single-hand path (or primary hand when 2nd hand isn't open-zooming)
    resetZoomTracker();
    const primary = hands[0];
    const classified = classifySingleHand(primary, isPinching);
    rawGesture = classified.gesture;

    // Manage pinch release debounce
    if (rawGesture === 'pinch') {
      pinchReleaseStartMs = null;
    } else {
      checkPinchRelease();
    }

    // Deliver the current tip before any burst or camera callback for this frame.
    trackCursor(hands, secondaryGesture);

    // Hold hysteresis state machine for static discrete gestures
    if (rawGesture === 'none') {
      if (holdGesture !== 'none' && holdGesture !== 'twoHandZoom') {
        if (noneNoiseStartMs === null) {
          noneNoiseStartMs = ts;
        } else if (ts - noneNoiseStartMs >= NOISE_GRACE_MS) {
          holdGesture = 'none';
          holdStartMs = null;
          holdProgress = 0;
          holdFiredForCurrentPose = false;
          noneNoiseStartMs = null;
        }
      } else {
        holdGesture = 'none';
        holdStartMs = null;
        holdProgress = 0;
        holdFiredForCurrentPose = false;
      }
    } else {
      noneNoiseStartMs = null;
      if (rawGesture !== holdGesture) {
        holdGesture = rawGesture;
        holdStartMs = ts;
        holdProgress = 0;
        holdFiredForCurrentPose = false;
      } else {
        if (holdStartMs === null) holdStartMs = ts;
        const heldMs = Math.max(0, ts - holdStartMs);
        holdProgress = clamp(heldMs / HOLD_MS, 0, 1);

        if (!holdFiredForCurrentPose && heldMs >= HOLD_MS) {
          const cd = COOLDOWN_MS[holdGesture] ?? 900;
          if (ts - (lastTriggerAt[holdGesture] ?? -Infinity) >= cd) {
            holdFiredForCurrentPose = true;
            triggered = holdGesture;
            fireStaticGesture(holdGesture, ts);
          }
        }
      }
    }

    // Continuous smooth single-hand orbit (active on openPalm or hovering neutral hand; paused on fist/pinch)
    if (rawGesture === 'openPalm' || rawGesture === 'none') {
      const anchorX = (primary[0].x + primary[9].x) * 0.5;
      const anchorY = (primary[0].y + primary[9].y) * 0.5;
      if (orbitSmoothX === null || (ts - orbitLastMs) > TRACK_GAP_RESET_MS) {
        orbitSmoothX = anchorX;
        orbitSmoothY = anchorY;
        orbitAnchorX = anchorX;
        orbitAnchorY = anchorY;
      } else {
        orbitSmoothX = orbitSmoothX + ORBIT_ALPHA * (anchorX - orbitSmoothX);
        orbitSmoothY = orbitSmoothY + ORBIT_ALPHA * (anchorY - orbitSmoothY);
        const rx = orbitSmoothX - orbitAnchorX;
        const ry = orbitSmoothY - orbitAnchorY;

        let effX = 0;
        let effY = 0;
        if (Math.abs(rx) > ORBIT_DEADZONE) {
          effX = rx - Math.sign(rx) * ORBIT_DEADZONE;
          orbitAnchorX = orbitSmoothX;
        }
        if (Math.abs(ry) > ORBIT_DEADZONE) {
          effY = ry - Math.sign(ry) * ORBIT_DEADZONE;
          orbitAnchorY = orbitSmoothY;
        }

        if (effX !== 0 || effY !== 0) {
          const dAzimuth = clamp(-effX * ORBIT_AZIMUTH_GAIN, -ORBIT_MAX_AZ, ORBIT_MAX_AZ);
          const dPolar = clamp(effY * ORBIT_POLAR_GAIN, -ORBIT_MAX_POL, ORBIT_MAX_POL);
          orbitDelta = { dAzimuth, dPolar };
          triggerCounts.orbit += 1;
          if (typeof callbacks.onOrbitDelta === 'function') callbacks.onOrbitDelta(dAzimuth, dPolar);
        }
      }
      orbitLastMs = ts;
    } else {
      resetOrbitTracker();
    }

    renderHudCanvas(hands, rawGesture === 'pinch' || isPinching);
    if (!triggered) {
      updateHudPill(rawGesture, holdProgress);
    }

    return { handCount: hands.length, rawGesture, holdProgress, triggered, orbitDelta, zoomDelta, pinchReleased };
  }

  function stopCameraLoop() {
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
    rafId = null;
    if (mediaStream) {
      try {
        for (const track of mediaStream.getTracks()) track.stop();
      } catch (_) { /* ignore */ }
      mediaStream = null;
    }
    if (videoEl) {
      try {
        videoEl.pause();
        videoEl.srcObject = null;
      } catch (_) { /* ignore */ }
    }
    lastVideoTime = -1;
    lastDetectMs = -Infinity;
  }

  function startCameraLoop() {
    if (typeof requestAnimationFrame !== 'function') return;
    const tick = (frameNow) => {
      if (!enabled || mode !== 'camera' || destroyed) {
        rafId = null;
        return;
      }
      rafId = requestAnimationFrame(tick);

      if (!videoEl || !handLandmarker || videoEl.readyState < 2) return;
      const now = nowTime(frameNow);
      if (now - lastDetectMs < DETECT_INTERVAL_MS) return;

      const vTime = videoEl.currentTime;
      if (vTime === lastVideoTime) return;
      lastVideoTime = vTime;
      lastDetectMs = now;

      try {
        const res = handLandmarker.detectForVideo(videoEl, now);
        feedLandmarks(res && res.landmarks ? res.landmarks : [], now);
      } catch (_) {
        // Keep 3D render completely uninterrupted if a single video frame decode glitches
      }
    };
    rafId = requestAnimationFrame(tick);
  }

  function enterFallbackMode(reason, toastMsg) {
    stopCameraLoop();
    mode = 'fallback';
    fallbackReason = reason;
    updateHudModeUI();
    emitState();
    if (toastMsg && typeof callbacks.onToast === 'function') {
      callbacks.onToast(toastMsg);
    }
    return { ok: true, mode: 'fallback', reason };
  }

  async function enable() {
    if (destroyed) return { ok: false, reason: 'destroyed' };
    enabled = true;
    collapsed = false;
    resetTrackingState();

    if (ensureStylesAndHud() && hudEl) {
      hudEl.classList.remove('collapsed');
      hudEl.classList.add('open');
      if (collapseBtnEl) collapseBtnEl.textContent = '–';
    }

    // Check browser secure context & camera API (graceful fallback on file:// without ugly errors)
    const hasWindow = typeof window !== 'undefined';
    const hasNav = typeof navigator !== 'undefined';
    const isFileProtocol = hasWindow && window.location && window.location.protocol === 'file:';
    const isSecure = hasWindow && window.isSecureContext === true;
    const hasCameraApi = hasNav && Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');

    if (isFileProtocol || !isSecure || !hasCameraApi) {
      return enterFallbackMode(
        'insecure_context',
        '当前为本地文件预览，已切换至 7 键手势模拟面板 · 双击 启动冬宫手势版.command 可启用摄像头'
      );
    }

    mode = 'loading';
    fallbackReason = null;
    updateHudModeUI();
    renderHudCanvas([], false);
    emitState();

    // Request camera stream and lazy-load MediaPipe model in parallel
    let stream = null;
    try {
      const [streamRes] = await Promise.all([
        navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' },
          audio: false,
        }),
        initModelOnly(),
      ]);
      stream = streamRes;
    } catch (err) {
      if (!enabled || destroyed) return { ok: false, mode: 'idle', reason: 'cancelled' };
      const errName = err && err.name ? String(err.name) : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        return enterFallbackMode('camera_denied', '未授予摄像头权限，已切换至 7 键手势模拟体验');
      }
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError' || errName === 'NotReadableError') {
        return enterFallbackMode('camera_unavailable', '未检测到可用摄像头，已切换至 7 键手势模拟体验');
      }
      return enterFallbackMode('camera_unavailable', '摄像头或手势引擎暂不可用，已切换至 7 键手势模拟体验');
    }

    if (!enabled || destroyed) {
      try { for (const t of stream.getTracks()) t.stop(); } catch (_) { /* ignore */ }
      return { ok: false, mode: 'idle', reason: 'cancelled' };
    }

    mediaStream = stream;
    if (typeof document !== 'undefined') {
      if (!videoEl) {
        videoEl = document.createElement('video');
        videoEl.muted = true;
        videoEl.playsInline = true;
        videoEl.setAttribute('playsinline', '');
      }
      videoEl.srcObject = stream;
      try {
        await videoEl.play();
      } catch (_) { /* autoplay policy fallback ignored since muted+playsInline */ }
    }

    mode = 'camera';
    fallbackReason = null;
    updateHudModeUI();
    updateHudPill('none', 0);
    startCameraLoop();
    emitState();

    if (typeof callbacks.onToast === 'function') {
      callbacks.onToast(`✋ 圣诞树手势控制已开启（${modelSource === 'cdn' ? '云端' : '离线'} ${delegateUsed || 'CPU'}）`);
    }

    return {
      ok: true,
      mode: 'camera',
      source: modelSource,
      delegate: delegateUsed,
      loadMs: modelLoadMs,
    };
  }

  function disable() {
    enabled = false;
    mode = 'idle';
    if (simOrbitRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(simOrbitRafId);
      simOrbitRafId = null;
    }
    stopCameraLoop();
    resetTrackingState();
    if (hudEl) {
      hudEl.classList.remove('open');
      hudEl.dataset.mode = 'idle';
    }
    emitState();
    return false;
  }

  function toggle() {
    if (enabled) {
      disable();
      return Promise.resolve({ ok: true, enabled: false, mode: 'idle' });
    }
    return enable();
  }

  function triggerSimGesture(gestureName) {
    const ts = nowTime();
    if (Object.hasOwn(COOLDOWN_MS, gestureName)) {
      const cy = gestureName === 'pointUp' || gestureName === 'thumbsUp' ? .22 : .04;
      callbacks.onCursorMove?.(0, cy, {
        ndcX: 0, ndcY: cy,
        gesture: gestureName, pinching: gestureName === 'pinch', handCount: 1, secondaryNdc: null,
      });
      isPinching = false;
      fireStaticGesture(gestureName, ts);
      // Simulated click is a one-shot tap, not a held finger pinch.
      isPinching = false;
      pinchReleaseStartMs = null;
      return { ok: true, gesture: gestureName };
    }
    if (gestureName === 'orbitLeft' || gestureName === 'orbitRight') {
      const sign = gestureName === 'orbitRight' ? -1 : 1;
      const move = progress => {
        const cx = sign * .38 * Math.cos(Math.PI * progress);
        const cy = .04 + .14 * Math.sin(Math.PI * progress);
        callbacks.onCursorMove?.(cx, cy, {
          ndcX: cx, ndcY: cy, gesture: gestureName, pinching: false, handCount: 1, secondaryNdc: null,
        });
      };
      activeGesture = 'none';
      lastTriggered = { gesture: gestureName, at: ts };
      if (typeof requestAnimationFrame === 'function') {
        if (simOrbitRafId !== null) cancelAnimationFrame(simOrbitRafId);
        let steps = 18;
        const stepFn = () => {
          if (destroyed || steps <= 0) {
            simOrbitRafId = null;
            return;
          }
          move((18 - steps) / 17);
          steps -= 1;
          triggerCounts.orbit += 1;
          if (typeof callbacks.onOrbitDelta === 'function') {
            callbacks.onOrbitDelta(sign * 0.055, 0);
          }
          simOrbitRafId = requestAnimationFrame(stepFn);
        };
        stepFn();
      } else {
        move(0);
        triggerCounts.orbit += 1;
        if (typeof callbacks.onOrbitDelta === 'function') {
          callbacks.onOrbitDelta(sign * 0.55, 0);
        }
      }
      emitState();
      return { ok: true, gesture: gestureName };
    }
    if (gestureName === 'zoomIn' || gestureName === 'zoomOut' || gestureName === 'twoHandZoom') {
      const delta = gestureName === 'zoomOut' ? -1.1 : 1.1;
      const span = delta > 0 ? .38 : .18;
      callbacks.onCursorMove?.(-span, .04, {
        gesture: 'twoHandZoom', pinching: false, handCount: 2, secondaryNdc: [span, .04],
      });
      activeGesture = 'twoHandZoom';
      lastTriggered = { gesture: gestureName, at: ts };
      triggerCounts.zoom += 1;
      if (typeof callbacks.onZoomDelta === 'function') callbacks.onZoomDelta(delta);
      emitState();
      return { ok: true, gesture: gestureName };
    }
    return { ok: false, reason: 'unknown_gesture' };
  }

  function destroy() {
    destroyed = true;
    disable();
    if (flashTimer) {
      clearTimeout(flashTimer);
      flashTimer = null;
    }
    if (handLandmarker) {
      try { handLandmarker.close(); } catch (_) { /* ignore */ }
      handLandmarker = null;
    }
    modelReady = false;
    initPromise = null;
    if (hudEl && hudEl.parentNode) {
      hudEl.parentNode.removeChild(hudEl);
    }
    hudEl = null;
    canvasEl = null;
    ctx2d = null;
    videoEl = null;
  }

  return {
    enable,
    disable,
    toggle,
    isEnabled: () => enabled,
    getState,
    feedLandmarks,
    triggerSimGesture,
    initModelOnly,
    destroy,
  };
}
