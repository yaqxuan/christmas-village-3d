// Minecraft-style free-roaming third/first-person walker controller,
// physics (walk/sprint/ice-skate/jump/double-space creative flight),
// dual-track mouse & touch camera, 6 instanced golden rune portal rings (<= 2 draw calls),
// contextual [E] interaction system, and self-contained champagne-gold frosted-glass HUD.
import * as THREE from 'three';
import { clamp, damp, mix } from './util.js';

const TAU = Math.PI * 2;
const VIEW_MODES = ['third-back', 'third-front', 'first'];
const VIEW_LABELS = {
  'third-back': '背视',
  'third-front': '自拍',
  first: '第一人称',
};

const ISOLATED_ROOMS = new Set(['observatory', 'clocktower', 'treasury']);

// Physics & movement tuning (Minecraft feel + Winter Palace scale)
const PLAYER_RADIUS = 0.38;
const WALK_SPEED = 4.4;
const SPRINT_SPEED = 7.4;
const SKATE_SPEED = 5.8;
const FLY_SPEED = 9.5;
const FLY_VERT_SPEED = 6.2;
const JUMP_VELOCITY = 6.2;
const GRAVITY = -18.0;
const COYOTE_TIME = 0.10;
const JUMP_BUFFER_TIME = 0.10;
const DOUBLE_SPACE_MS = 300;
const STEP_WALK_DIST = 1.35;
const STEP_SPRINT_DIST = 1.85;
const STEP_SKATE_DIST = 2.15;

// Camera & view tuning
const OUTDOOR_ARM_DEFAULT = 4.0;
const INDOOR_ARM_DEFAULT = 2.45;
const ARM_MIN = 2.0;
const ARM_MAX = 7.5;
const INDOOR_ARM_MIN = 1.65;
const INDOOR_ARM_MAX = 4.6;
const OUTDOOR_FOV = 56;
const INDOOR_FOV = 56;
const SPRINT_FOV_BOOST = 5.0;
const FLY_FOV_BOOST = 3.5;

const STYLE_ID = 'walkerHudStyle';

const HUD_CSS = /* css */`
#walkerTopHud {
  position: fixed;
  left: 50%;
  top: 18px;
  transform: translate(-50%, -14px);
  box-sizing: border-box;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px 6px 14px;
  border-radius: 999px;
  width: max-content;
  max-width: calc(100vw - 248px);
  background: rgba(13, 19, 33, 0.78);
  backdrop-filter: blur(14px) saturate(1.24);
  -webkit-backdrop-filter: blur(14px) saturate(1.24);
  border: 1px solid rgba(228, 199, 142, 0.28);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(246, 234, 212, 0.14);
  color: #f6ead4;
  font-family: -apple-system, "PingFang SC", "Hiragino Sans GB", sans-serif;
  z-index: 7;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  white-space: nowrap;
  transition: opacity 0.28s ease, transform 0.28s ease, visibility 0.28s ease;
}
#walkerTopHud.show {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transform: translate(-50%, 0);
}
#walkerTopHud .wk-zone {
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.03em;
  color: #fff6e4;
  max-width: 220px;
  min-width: 0;
  flex-shrink: 1;
  overflow: hidden;
  text-overflow: ellipsis;
}
#walkerTopHud .wk-sep {
  width: 1px;
  height: 16px;
  background: rgba(228, 199, 142, 0.24);
  margin: 0 2px;
  flex-shrink: 0;
}
#walkerTopHud button {
  all: unset;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 11.5px;
  line-height: 1.25;
  letter-spacing: 0.02em;
  color: rgba(246, 234, 212, 0.88);
  background: rgba(255, 255, 255, 0.055);
  border: 1px solid rgba(228, 199, 142, 0.16);
  transition: background 0.18s, border-color 0.18s, color 0.18s, transform 0.14s, box-shadow 0.18s;
  flex-shrink: 0;
}
#walkerTopHud button:hover {
  background: rgba(227, 199, 142, 0.20);
  border-color: rgba(227, 199, 142, 0.48);
  color: #fff9ec;
}
#walkerTopHud button:active {
  transform: scale(0.95);
}
#walkerTopHud button.on {
  background: rgba(227, 199, 142, 0.28);
  border-color: rgba(244, 214, 152, 0.72);
  color: #fff8e8;
  font-weight: 600;
  box-shadow: 0 0 14px rgba(227, 199, 142, 0.24);
}
#walkerTopHud button.wk-exit {
  background: linear-gradient(135deg, rgba(180, 44, 72, 0.86), rgba(210, 148, 72, 0.86));
  border-color: rgba(255, 224, 172, 0.56);
  color: #fff8eb;
  font-weight: 600;
  padding: 4px 12px;
}
#walkerTopHud button.wk-exit:hover {
  filter: brightness(1.12);
}

#walkerPrompt {
  all: unset;
  box-sizing: border-box;
  position: fixed;
  left: 50%;
  bottom: 92px;
  transform: translate(-50%, 12px) scale(0.96);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 8px 16px 8px 11px;
  border-radius: 999px;
  max-width: calc(100vw - 36px);
  background: rgba(13, 19, 33, 0.84);
  backdrop-filter: blur(14px) saturate(1.26);
  -webkit-backdrop-filter: blur(14px) saturate(1.26);
  border: 1px solid rgba(235, 204, 142, 0.52);
  box-shadow: 0 12px 34px rgba(0, 0, 0, 0.56), 0 0 22px rgba(227, 199, 142, 0.16), inset 0 1px 0 rgba(255, 244, 218, 0.18);
  color: #fff6e4;
  font-family: -apple-system, "PingFang SC", "Hiragino Sans GB", sans-serif;
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.03em;
  cursor: pointer;
  z-index: 7;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: opacity 0.22s ease, transform 0.22s ease, visibility 0.22s ease, border-color 0.2s, background 0.2s;
}
#walkerPrompt.show {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transform: translate(-50%, 0) scale(1);
}
#walkerPrompt:hover {
  background: rgba(24, 34, 58, 0.90);
  border-color: rgba(248, 220, 160, 0.82);
}
#walkerPrompt.triggered {
  transform: translate(-50%, -2px) scale(1.04);
  border-color: rgba(255, 236, 184, 0.95);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.52), 0 0 30px rgba(244, 206, 128, 0.42);
}
#walkerPrompt .wk-key {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: 7px;
  background: linear-gradient(180deg, rgba(242, 212, 146, 0.34), rgba(204, 158, 82, 0.22));
  border: 1px solid rgba(248, 222, 166, 0.68);
  color: #fff5db;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  font-weight: 700;
  box-shadow: inset 0 1px 0 rgba(255, 250, 236, 0.32);
  flex-shrink: 0;
}

#walkerHelp {
  position: fixed;
  left: 18px;
  bottom: 20px;
  padding: 9px 12px;
  border-radius: 15px;
  background: rgba(13, 19, 33, 0.74);
  backdrop-filter: blur(12px) saturate(1.2);
  -webkit-backdrop-filter: blur(12px) saturate(1.2);
  border: 1px solid rgba(228, 199, 142, 0.22);
  box-shadow: 0 10px 32px rgba(0, 0, 0, 0.44), inset 0 1px 0 rgba(246, 234, 212, 0.10);
  color: rgba(246, 234, 212, 0.84);
  font-family: -apple-system, "PingFang SC", "Hiragino Sans GB", sans-serif;
  font-size: 11px;
  line-height: 1.65;
  letter-spacing: 0.02em;
  z-index: 6;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform: translateY(8px);
  transition: opacity 0.45s ease, transform 0.35s ease, visibility 0.35s ease;
}
#walkerHelp.show {
  opacity: 0.92;
  visibility: visible;
  pointer-events: auto;
  transform: translateY(0);
}
#walkerHelp.show.dimmed {
  opacity: 0.28;
}
#walkerHelp.show.dimmed:hover {
  opacity: 0.96;
}
#walkerHelp .wk-hrow {
  display: flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}
#walkerHelp kbd {
  display: inline-block;
  padding: 0 5px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.09);
  border: 1px solid rgba(228, 199, 142, 0.26);
  color: #e3c78e;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10px;
  line-height: 1.55;
}

#walkerCrosshair {
  position: fixed;
  left: 50%;
  top: 50%;
  width: 6px;
  height: 6px;
  margin: -3px 0 0 -3px;
  border-radius: 50%;
  background: rgba(248, 226, 174, 0.88);
  box-shadow: 0 0 0 1.5px rgba(13, 19, 33, 0.55), 0 0 10px rgba(244, 208, 134, 0.55);
  z-index: 6;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s ease;
}
#walkerCrosshair.show {
  opacity: 1;
}

#walkerPortalVeil {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 8;
  opacity: 0;
  background: radial-gradient(ellipse at 50% 50%, rgba(248, 218, 148, 0.42), rgba(14, 24, 52, 0.86) 56%, rgba(4, 8, 18, 0.96));
}

/* Mobile / coarse-pointer virtual joystick & action buttons */
#walkerTouchLayer {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 7;
  display: none;
}
#walkerTouchLayer.show {
  display: block;
}
#walkerJoy {
  position: fixed;
  left: 22px;
  bottom: 28px;
  width: 112px;
  height: 112px;
  border-radius: 50%;
  background: rgba(13, 19, 33, 0.46);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1.5px solid rgba(228, 199, 142, 0.34);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.38), inset 0 0 18px rgba(228, 199, 142, 0.08);
  pointer-events: auto;
  touch-action: none;
}
#walkerJoyKnob {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 44px;
  height: 44px;
  margin: -22px 0 0 -22px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, rgba(255, 236, 188, 0.90), rgba(212, 168, 92, 0.76));
  border: 1px solid rgba(255, 246, 224, 0.72);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.45);
  will-change: transform;
}
#walkerTouchBtns {
  position: fixed;
  right: 18px;
  bottom: 28px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
  pointer-events: auto;
}
#walkerTouchBtns .wk-trow {
  display: flex;
  align-items: center;
  gap: 10px;
}
#walkerTouchBtns button {
  all: unset;
  cursor: pointer;
  width: 50px;
  height: 50px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(13, 19, 33, 0.68);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid rgba(228, 199, 142, 0.38);
  color: #fff6e4;
  font-family: -apple-system, "PingFang SC", sans-serif;
  font-size: 13px;
  font-weight: 600;
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.44);
  touch-action: none;
  transition: background 0.16s, border-color 0.16s, transform 0.12s;
}
#walkerTouchBtns button:active {
  transform: scale(0.92);
  background: rgba(227, 199, 142, 0.28);
}
#walkerTouchBtns button.ready {
  background: linear-gradient(135deg, rgba(227, 194, 122, 0.44), rgba(196, 134, 62, 0.38));
  border-color: rgba(255, 232, 180, 0.85);
  box-shadow: 0 0 18px rgba(227, 199, 142, 0.34);
}
#walkerTouchBtns button.wk-tjump {
  width: 56px;
  height: 56px;
  font-size: 14px;
}

body.walker-mode #toast {
  top: 70px;
}
body.clean #walkerTopHud,
body.clean #walkerPrompt,
body.clean #walkerHelp,
body.clean #walkerCrosshair,
body.clean #walkerTouchLayer,
body.pure #walkerTopHud,
body.pure #walkerPrompt,
body.pure #walkerHelp,
body.pure #walkerCrosshair,
body.pure #walkerTouchLayer {
  opacity: 0 !important;
  visibility: hidden !important;
  pointer-events: none !important;
}

@media (max-width: 960px) {
  #walkerTopHud {
    max-width: calc(100vw - 120px);
    padding: 5px 8px 5px 11px;
    gap: 4px;
  }
  #walkerTopHud .wk-zone {
    max-width: 142px;
    font-size: 11.5px;
  }
  #walkerTopHud button {
    padding: 4px 8px;
    font-size: 11px;
  }
}
@media (max-width: 760px) {
  #walkerTopHud {
    left: 12px;
    transform: translate(0, -14px);
    max-width: calc(100vw - 24px);
    padding: 5px 7px 5px 10px;
    gap: 4px;
  }
  #walkerTopHud.show {
    transform: translate(0, 0);
  }
  #walkerTopHud .wk-zone {
    max-width: 102px;
    min-width: 0;
    flex-shrink: 1;
    font-size: 11px;
  }
  #walkerTopHud .wk-sep {
    margin: 0 1px;
  }
  #walkerTopHud button {
    padding: 4px 7px;
    font-size: 10.5px;
  }
  #walkerTopHud button.wk-exit {
    padding: 4px 8px;
  }
  #walkerTopHud #wkBtnLock {
    display: none;
  }
  #walkerHelp {
    display: none !important;
  }
  #walkerPrompt {
    bottom: 156px;
  }
}
`;

// ---------------------------------------------------------------------------
// Math & Coordinate Helpers
// ---------------------------------------------------------------------------

function wrapAngle(a) {
  let r = a;
  while (r > Math.PI) r -= TAU;
  while (r < -Math.PI) r += TAU;
  return r;
}

function dampAngle(cur, target, lambda, dt) {
  const diff = wrapAngle(target - cur);
  return wrapAngle(cur + diff * (1 - Math.exp(-lambda * dt)));
}

function readPosXYZ(v, fallbackY = 0) {
  if (Array.isArray(v)) {
    return [
      Number.isFinite(v[0]) ? v[0] : 0,
      Number.isFinite(v[1]) ? v[1] : fallbackY,
      Number.isFinite(v[2]) ? v[2] : 0,
    ];
  }
  if (v && typeof v === 'object') {
    return [
      Number.isFinite(v.x) ? v.x : 0,
      Number.isFinite(v.y) ? v.y : fallbackY,
      Number.isFinite(v.z) ? v.z : 0,
    ];
  }
  return [0, fallbackY, 0];
}

function isEditableElement(el) {
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName ? el.tagName.toUpperCase() : '';
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function formatPortalPrompt(pad) {
  if (!pad) return '';
  const raw = typeof pad.label === 'string' ? pad.label : '';
  if (pad.kind === 'enter') {
    const cleaned = raw.replace(/\s*前往\s*/, ' ').trim();
    return cleaned ? `传送至 ${cleaned}` : `传送至 ${pad.icon || '✨'} ${pad.shortLabel || ''}`.trim();
  }
  const cleanedExit = raw.replace(/\s*返回\s*/, ' 返回').trim();
  return cleanedExit || '❄️ 返回皇家前院';
}

function formatInteractPrompt(item) {
  if (!item) return '';
  const label = typeof item.label === 'string' ? item.label.trim() : '互动';
  const icon = typeof item.icon === 'string' ? item.icon.trim() : '';
  if (icon && !label.startsWith(icon)) return `${icon} ${label}`;
  return label;
}

// ---------------------------------------------------------------------------
// Batched Golden Rune Teleport Portal Rings (<= 2 draw calls, 0 when hidden)
// ---------------------------------------------------------------------------

function createPortalRingsVisual(scene, pads) {
  const group = new THREE.Group();
  group.name = 'WalkerPortalRings';
  group.visible = false;
  group.frustumCulled = false;

  const count = Math.max(1, pads.length);
  const uniforms = {
    uTime: { value: 0 },
  };

  // Draw Call 1: Rotating inscribed golden compass/rune ground discs
  const discGeo = new THREE.PlaneGeometry(2.55, 2.55, 1, 1);
  discGeo.rotateX(-Math.PI * 0.5);

  const discMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vColor;
      void main() {
        vUv = uv * 2.0 - 1.0;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(1.0, 0.84, 0.48);
        #endif
        vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vColor;
      void main() {
        float r = length(vUv);
        if (r > 1.0) discard;
        float ang = atan(vUv.y, vUv.x);

        // Dual counter-rotating engraved golden rings
        float outerRing = exp(-pow((r - 0.84) * 18.0, 2.0));
        float midRing = exp(-pow((r - 0.62) * 22.0, 2.0));
        float innerRing = exp(-pow((r - 0.36) * 20.0, 2.0));

        // 12 imperial star rune ticks on outer band, 8 compass notches on inner band
        float ticksOuter = smoothstep(0.65, 0.96, cos(ang * 12.0 - uTime * 0.75))
          * smoothstep(0.64, 0.72, r) * (1.0 - smoothstep(0.79, 0.84, r));
        float ticksInner = smoothstep(0.72, 0.97, cos(ang * 8.0 + uTime * 1.15))
          * smoothstep(0.38, 0.45, r) * (1.0 - smoothstep(0.56, 0.61, r));

        // Subtle 4-point star rosette core
        float starCore = (exp(-abs(vUv.x) * 14.0) * exp(-r * 3.8) + exp(-abs(vUv.y) * 14.0) * exp(-r * 3.8)) * 0.65;
        float pulse = 0.82 + 0.18 * sin(uTime * 2.6 - r * 5.0);
        float softFill = exp(-r * r * 2.8) * 0.34;

        float lum = (outerRing * 1.15 + midRing * 0.80 + innerRing * 0.65 + ticksOuter * 0.75 + ticksInner * 0.58 + starCore + softFill) * pulse;
        float edgeFade = 1.0 - smoothstep(0.88, 1.0, r);
        float alpha = clamp(lum * edgeFade, 0.0, 1.0);
        if (alpha < 0.01) discard;

        vec3 gold = vec3(1.0, 0.84, 0.48);
        vec3 col = mix(gold, vColor, 0.45 + 0.35 * innerRing) * (0.95 + 0.55 * outerRing);
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
  });

  const discMesh = new THREE.InstancedMesh(discGeo, discMat, count);
  discMesh.name = 'WalkerPortalDiscs';
  discMesh.frustumCulled = false;
  discMesh.renderOrder = 3;
  group.add(discMesh);

  // Draw Call 2: Silky ascending golden-starlight aura curtain cylinder
  const cylGeo = new THREE.CylinderGeometry(1.02, 1.08, 1.50, 24, 1, true);
  cylGeo.translate(0, 0.75, 0);

  const cylMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vColor;
      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(1.0, 0.84, 0.48);
        #endif
        vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vColor;
      void main() {
        float h = vUv.y;
        float vFade = smoothstep(0.0, 0.12, h) * pow(max(0.0, 1.0 - h), 1.75);
        float ang = vUv.x * 6.2831853;
        float ribbons = 0.55 + 0.45 * sin(ang * 6.0 - uTime * 1.4 + h * 7.5);
        float sparkles = pow(max(0.0, sin(ang * 14.0 + uTime * 2.1 - h * 15.0)), 6.0) * 0.72;
        float baseRim = exp(-h * 9.5) * 0.65;
        float alpha = clamp((vFade * (0.28 * ribbons + sparkles) + baseRim * 0.45), 0.0, 0.92);
        if (alpha < 0.008) discard;
        vec3 col = mix(vec3(1.0, 0.86, 0.54), vColor, 0.55);
        gl_FragColor = vec4(col * alpha * 0.78, alpha);
      }
    `,
  });

  const cylMesh = new THREE.InstancedMesh(cylGeo, cylMat, count);
  cylMesh.name = 'WalkerPortalVeils';
  cylMesh.frustumCulled = false;
  cylMesh.renderOrder = 3;
  group.add(cylMesh);

  const tmpColor = new THREE.Color();
  const tmpMatrix = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < pads.length; i++) {
    const pad = pads[i];
    tmpColor.setHex(Number.isFinite(pad.color) ? pad.color : 0xffd27d);
    discMesh.setColorAt(i, tmpColor);
    cylMesh.setColorAt(i, tmpColor);
    tmpPos.set(pad.pos[0], pad.pos[1] + 0.04, pad.pos[2]);
    tmpQuat.identity();
    tmpScale.setScalar(1);
    tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
    discMesh.setMatrixAt(i, tmpMatrix);
    cylMesh.setMatrixAt(i, tmpMatrix);
  }
  if (discMesh.instanceColor) discMesh.instanceColor.needsUpdate = true;
  if (cylMesh.instanceColor) cylMesh.instanceColor.needsUpdate = true;
  discMesh.instanceMatrix.needsUpdate = true;
  cylMesh.instanceMatrix.needsUpdate = true;

  if (scene) scene.add(group);

  function setVisible(v) {
    group.visible = !!v && pads.length > 0;
  }

  function update(t, currentRoom, playerPos) {
    if (!group.visible) return;
    uniforms.uTime.value = t;
    const activeFrom = ISOLATED_ROOMS.has(currentRoom) ? currentRoom : null;

    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      const match = pad.fromRoom === activeFrom;
      if (!match) {
        tmpPos.set(0, -500, 0);
        tmpQuat.identity();
        tmpScale.setScalar(0);
        tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
        discMesh.setMatrixAt(i, tmpMatrix);
        cylMesh.setMatrixAt(i, tmpMatrix);
        continue;
      }

      const px = pad.pos[0];
      const py = pad.pos[1];
      const pz = pad.pos[2];
      const d = playerPos ? Math.hypot(playerPos.x - px, playerPos.z - pz) : 99;
      const prox = clamp(1 - (d - 1.1) / 3.2, 0, 1);
      const radiusScale = ((pad.radius || 1.05) / 1.05) * (1.0 + prox * 0.08 + Math.sin(t * 2.2 + i) * 0.018);

      tmpPos.set(px, py + 0.042, pz);
      tmpQuat.setFromAxisAngle(yAxis, t * 0.35 + i * 1.1);
      tmpScale.set(radiusScale, 1, radiusScale);
      tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      discMesh.setMatrixAt(i, tmpMatrix);

      tmpPos.set(px, py + 0.03, pz);
      tmpQuat.setFromAxisAngle(yAxis, -t * 0.28 + i * 0.8);
      tmpScale.set(radiusScale, 0.92 + prox * 0.26, radiusScale);
      tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
      cylMesh.setMatrixAt(i, tmpMatrix);
    }
    discMesh.instanceMatrix.needsUpdate = true;
    cylMesh.instanceMatrix.needsUpdate = true;
  }

  function dispose() {
    setVisible(false);
    discGeo.dispose();
    discMat.dispose();
    cylGeo.dispose();
    cylMat.dispose();
    if (group.parent) group.parent.remove(group);
  }

  return { group, setVisible, update, dispose, drawCallCount: pads.length > 0 ? 2 : 0 };
}

// ---------------------------------------------------------------------------
// Main Walker Controller Factory
// ---------------------------------------------------------------------------

export function createAvatarWalker(ctx = {}) {
  const {
    scene = null,
    camera = null,
    domElement = (typeof document !== 'undefined' ? document.body : null),
    avatar = null,
    collider = null,
    audio = null,
    getInteractables = null,
    onRoomChange = null,
    onNearDoor = null,
    onInteract = null,
    onStateChange = null,
    showToast = null,
    isPure = false,
  } = ctx;

  const isPureNow = () => {
    if (typeof isPure === 'function') return !!isPure();
    if (isPure) return true;
    return typeof document !== 'undefined' && document.body?.classList?.contains('pure');
  };

  // Runtime locomotion & camera state
  let active = false;
  let currentRoom = null;
  let viewMode = 'third-back';
  let surface = 'snow';
  let zoneLabel = '❄️ 皇家前院 · 圣诞树广场';
  let groundY = 0;
  let onGround = true;
  let onBridge = false;
  let onIce = false;
  let isSprinting = false;
  let isFlying = false;
  let isSkating = false;
  let nearDoorRoom = null;
  let lastDoorRefreshAt = -Infinity;

  const pos = new THREE.Vector3(0, 0, 15.2);
  const vel = new THREE.Vector3(0, 0, 0);
  let horizSpeed = 0;
  let camYaw = 0;       // 0 = facing -Z (North, matching avatar forwardAxis='-Z')
  let bodyYaw = 0;
  let camPitch = 0.10;  // +pitch = looking UP
  let outdoorArmDist = OUTDOOR_ARM_DEFAULT;
  let indoorArmDist = INDOOR_ARM_DEFAULT;
  let currentArmDist = OUTDOOR_ARM_DEFAULT;
  let smoothCamDist = OUTDOOR_ARM_DEFAULT;

  let coyoteTimer = 0;
  let jumpBufferTimer = 0;
  let lastSpaceDownMs = -Infinity;
  let stepAccum = 0;
  let fpBobPhase = 0;
  let fpBobWeight = 0;
  let portalVeilAlpha = 0;
  let lastSimTime = 0;

  // Input state
  const heldKeys = new Set();
  let inputOverride = null;
  let pointerLocked = false;
  let lastUnlockMs = -Infinity;
  let dragState = null; // { pointerId, startX, startY, lastX, lastY, moved }
  let touchLookState = null; // { pointerId, lastX, lastY }
  let joyState = { pointerId: null, fwd: 0, strafe: 0 };
  let touchJumpHeld = false;
  let touchMode = false;

  // Active context prompt ({ kind: 'portal'|'interactable', id, label, distance, pad?, item? })
  let activePrompt = null;
  let helpFadeTimer = null;
  let promptPulseTimer = null;

  // Scratch vectors (0 GC per frame)
  const _pivot = new THREE.Vector3();
  const _desiredCam = new THREE.Vector3();
  const _clampedCam = new THREE.Vector3();
  const _lookTarget = new THREE.Vector3();
  const _lookDir = new THREE.Vector3();
  const _avatarState = {
    x: 0, y: 0, z: 0,
    yaw: 0, pitch: 0,
    speed: 0, maxSpeed: WALK_SPEED,
    vx: 0, vy: 0, vz: 0,
    onGround: true,
    surface: 'snow',
    isSprinting: false,
    isFlying: false,
    isSkating: false,
    landedImpulse: 0,
    isIndoor: false,
    viewMode: 'third-back',
  };

  // Batched 6-pad golden rune portal rings (<= 2 draw calls, 0 when walker off)
  const portalPads = collider?.getPortalPads?.() || [];
  const portalVisual = createPortalRingsVisual(scene, portalPads);

  // -------------------------------------------------------------------------
  // Self-Contained Champagne-Gold Frosted-Glass HUD (DOM-safe)
  // -------------------------------------------------------------------------
  const hasDOM = typeof document !== 'undefined' && !!document.body;
  let topHudEl = null;
  let zoneLabelEl = null;
  let btnViewEl = null;
  let btnFlyEl = null;
  let btnLockEl = null;
  let btnExitEl = null;
  let promptEl = null;
  let promptTextEl = null;
  let helpEl = null;
  let crosshairEl = null;
  let portalVeilEl = null;
  let touchLayerEl = null;
  let joyEl = null;
  let joyKnobEl = null;
  let touchJumpBtn = null;
  let touchF5Btn = null;
  let touchEBtn = null;

  // Cached HUD state so DOM is never touched unless text/flag actually changes
  const hudCache = {
    zone: '',
    view: '',
    flying: null,
    locked: null,
    promptVisible: false,
    promptText: '',
    crosshair: false,
  };

  function detectTouchMode() {
    if (typeof window === 'undefined') return false;
    const coarse = !!window.matchMedia?.('(pointer: coarse)')?.matches;
    const narrow = (window.innerWidth || 1280) < 760;
    const hasTouch = 'ontouchstart' in window && (navigator?.maxTouchPoints || 0) > 0;
    return coarse || narrow || (hasTouch && narrow);
  }

  function mountHud() {
    if (!hasDOM) return;
    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = HUD_CSS;
      document.head.appendChild(style);
    }

    // 1) Top-center status bar
    topHudEl = document.createElement('div');
    topHudEl.id = 'walkerTopHud';
    topHudEl.setAttribute('role', 'region');
    topHudEl.setAttribute('aria-label', '小人自由漫步状态栏');
    topHudEl.innerHTML = `
      <span class="wk-zone" id="walkerZoneLabel">❄️ 皇家前院 · 圣诞树广场</span>
      <span class="wk-sep"></span>
      <button type="button" id="wkBtnView" title="切换三视角 (F5)">🎥 背视 · F5</button>
      <button type="button" id="wkBtnFly" title="双击空格切换创造飞行">🪽 飞行</button>
      <button type="button" id="wkBtnLock" title="锁定鼠标 360° 自由环视">🔒 锁定视角</button>
      <button type="button" id="wkBtnExit" class="wk-exit" title="退出小人漫步 (Esc)">退出漫步 (Esc)</button>
    `;
    document.body.appendChild(topHudEl);
    zoneLabelEl = topHudEl.querySelector('#walkerZoneLabel');
    btnViewEl = topHudEl.querySelector('#wkBtnView');
    btnFlyEl = topHudEl.querySelector('#wkBtnFly');
    btnLockEl = topHudEl.querySelector('#wkBtnLock');
    btnExitEl = topHudEl.querySelector('#wkBtnExit');

    btnViewEl?.addEventListener('click', (e) => { e.stopPropagation(); cycleViewMode(); });
    btnFlyEl?.addEventListener('click', (e) => { e.stopPropagation(); toggleFly(); });
    btnLockEl?.addEventListener('click', (e) => { e.stopPropagation(); togglePointerLock(); });
    btnExitEl?.addEventListener('click', (e) => { e.stopPropagation(); exit(); });

    // 2) Bottom-center [E] interaction prompt capsule
    promptEl = document.createElement('button');
    promptEl.type = 'button';
    promptEl.id = 'walkerPrompt';
    promptEl.innerHTML = `<span class="wk-key">E</span><span id="walkerPromptText"></span>`;
    document.body.appendChild(promptEl);
    promptTextEl = promptEl.querySelector('#walkerPromptText');
    promptEl.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerInteract();
    });

    // 3) Bottom-left soft keybinding help card
    helpEl = document.createElement('div');
    helpEl.id = 'walkerHelp';
    helpEl.innerHTML = `
      <div class="wk-hrow"><kbd>WASD</kbd> 移动 · <kbd>Shift</kbd> 疾跑/下降</div>
      <div class="wk-hrow"><kbd>Space</kbd> 跳跃 · <kbd>双击</kbd> 飞行 · <kbd>F5</kbd> 视角</div>
      <div class="wk-hrow"><kbd>左键拖动</kbd> 环视 · <kbd>滚轮</kbd> 缩放 · <kbd>E</kbd> 互动</div>
      <div class="wk-hrow"><kbd>1</kbd>–<kbd>7</kbd> 漫步七大宫殿 · <kbd>Esc</kbd> 退出</div>
    `;
    document.body.appendChild(helpEl);

    // 4) Minimal pale-gold center crosshair dot
    crosshairEl = document.createElement('div');
    crosshairEl.id = 'walkerCrosshair';
    document.body.appendChild(crosshairEl);

    // 5) Starlight teleport veil
    portalVeilEl = document.createElement('div');
    portalVeilEl.id = 'walkerPortalVeil';
    document.body.appendChild(portalVeilEl);

    // 6) Mobile / touch virtual joystick & action buttons
    touchLayerEl = document.createElement('div');
    touchLayerEl.id = 'walkerTouchLayer';
    touchLayerEl.innerHTML = `
      <div id="walkerJoy"><div id="walkerJoyKnob"></div></div>
      <div id="walkerTouchBtns">
        <div class="wk-trow">
          <button type="button" id="wkTouchF5" aria-label="切换视角">F5</button>
          <button type="button" id="wkTouchE" aria-label="互动">E</button>
        </div>
        <button type="button" id="wkTouchJump" class="wk-tjump" aria-label="跳跃或双击飞行">跳</button>
      </div>
    `;
    document.body.appendChild(touchLayerEl);
    joyEl = touchLayerEl.querySelector('#walkerJoy');
    joyKnobEl = touchLayerEl.querySelector('#walkerJoyKnob');
    touchF5Btn = touchLayerEl.querySelector('#wkTouchF5');
    touchEBtn = touchLayerEl.querySelector('#wkTouchE');
    touchJumpBtn = touchLayerEl.querySelector('#wkTouchJump');

    bindTouchControls();
  }

  function updateJoyVisual(nx, ny) {
    if (!joyKnobEl) return;
    const maxPx = 34;
    joyKnobEl.style.transform = `translate3d(${(nx * maxPx).toFixed(1)}px, ${(ny * maxPx).toFixed(1)}px, 0)`;
  }

  function bindTouchControls() {
    if (!joyEl || !touchJumpBtn || !touchF5Btn || !touchEBtn) return;

    const updateJoyFromEvent = (e) => {
      const rect = joyEl.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = Math.max(24, rect.width * 0.40);
      let dx = (e.clientX - cx) / maxR;
      let dy = (e.clientY - cy) / maxR;
      const len = Math.hypot(dx, dy);
      if (len > 1) { dx /= len; dy /= len; }
      joyState.strafe = Math.abs(dx) < 0.08 ? 0 : dx;
      joyState.fwd = Math.abs(dy) < 0.08 ? 0 : -dy;
      updateJoyVisual(dx, dy);
    };

    joyEl.addEventListener('pointerdown', (e) => {
      if (!active) return;
      e.stopPropagation();
      e.preventDefault();
      joyState.pointerId = e.pointerId;
      try { joyEl.setPointerCapture?.(e.pointerId); } catch {}
      updateJoyFromEvent(e);
    });
    joyEl.addEventListener('pointermove', (e) => {
      if (!active || joyState.pointerId !== e.pointerId) return;
      e.stopPropagation();
      e.preventDefault();
      updateJoyFromEvent(e);
    });
    const resetJoy = (e) => {
      if (joyState.pointerId !== e.pointerId) return;
      joyState.pointerId = null;
      joyState.fwd = 0;
      joyState.strafe = 0;
      updateJoyVisual(0, 0);
    };
    joyEl.addEventListener('pointerup', resetJoy);
    joyEl.addEventListener('pointercancel', resetJoy);

    let lastTouchJumpMs = -Infinity;
    touchJumpBtn.addEventListener('pointerdown', (e) => {
      if (!active) return;
      e.stopPropagation();
      e.preventDefault();
      touchJumpHeld = true;
      const now = performance.now();
      if (now - lastTouchJumpMs <= DOUBLE_SPACE_MS) {
        lastTouchJumpMs = -Infinity;
        toggleFly();
      } else {
        lastTouchJumpMs = now;
        if (!isFlying) jumpBufferTimer = JUMP_BUFFER_TIME;
      }
    });
    const endTouchJump = () => { touchJumpHeld = false; };
    touchJumpBtn.addEventListener('pointerup', endTouchJump);
    touchJumpBtn.addEventListener('pointercancel', endTouchJump);

    touchF5Btn.addEventListener('click', (e) => { e.stopPropagation(); cycleViewMode(); });
    touchEBtn.addEventListener('click', (e) => { e.stopPropagation(); triggerInteract(); });
  }

  function syncHud(force = false) {
    if (!hasDOM) return;
    const pure = isPureNow();
    const show = active && !pure;

    topHudEl?.classList.toggle('show', show);
    helpEl?.classList.toggle('show', show);
    touchMode = detectTouchMode();
    touchLayerEl?.classList.toggle('show', show && touchMode);

    if (force || hudCache.zone !== zoneLabel) {
      hudCache.zone = zoneLabel;
      if (zoneLabelEl) zoneLabelEl.textContent = zoneLabel;
    }

    const viewText = `🎥 ${VIEW_LABELS[viewMode] || '背视'} · F5`;
    if (force || hudCache.view !== viewText) {
      hudCache.view = viewText;
      if (btnViewEl) btnViewEl.textContent = viewText;
    }

    if (force || hudCache.flying !== isFlying) {
      hudCache.flying = isFlying;
      if (btnFlyEl) {
        btnFlyEl.classList.toggle('on', isFlying);
        btnFlyEl.textContent = isFlying ? '🪽 降落' : '🪽 飞行';
      }
      if (touchJumpBtn) {
        touchJumpBtn.textContent = isFlying ? '升' : '跳';
      }
    }

    if (force || hudCache.locked !== pointerLocked) {
      hudCache.locked = pointerLocked;
      if (btnLockEl) {
        btnLockEl.classList.toggle('on', pointerLocked);
        btnLockEl.textContent = pointerLocked ? '🔓 已锁定' : '🔒 锁定视角';
      }
    }

    const wantCrosshair = show && (viewMode === 'first' || pointerLocked);
    if (force || hudCache.crosshair !== wantCrosshair) {
      hudCache.crosshair = wantCrosshair;
      crosshairEl?.classList.toggle('show', wantCrosshair);
    }

    const wantPrompt = show && !!activePrompt;
    const pText = activePrompt ? activePrompt.label : '';
    if (force || hudCache.promptVisible !== wantPrompt || hudCache.promptText !== pText) {
      hudCache.promptVisible = wantPrompt;
      hudCache.promptText = pText;
      if (promptTextEl && pText) promptTextEl.textContent = pText;
      promptEl?.classList.toggle('show', wantPrompt);
      touchEBtn?.classList.toggle('ready', wantPrompt);
    }
  }

  function armHelpFade() {
    if (!helpEl) return;
    helpEl.classList.remove('dimmed');
    clearTimeout(helpFadeTimer);
    helpFadeTimer = setTimeout(() => {
      if (active && helpEl) helpEl.classList.add('dimmed');
    }, 6000);
  }

  function triggerPortalVeil(peak = 0.72) {
    portalVeilAlpha = Math.max(portalVeilAlpha, peak);
    if (portalVeilEl) portalVeilEl.style.opacity = String(clamp(portalVeilAlpha, 0, 1));
  }

  function updatePortalVeil(dt) {
    if (portalVeilAlpha <= 0.001) {
      if (portalVeilEl && portalVeilEl.style.opacity !== '0') portalVeilEl.style.opacity = '0';
      return;
    }
    portalVeilAlpha = Math.max(0, portalVeilAlpha - dt * 1.85);
    if (portalVeilEl) portalVeilEl.style.opacity = portalVeilAlpha.toFixed(3);
  }

  // -------------------------------------------------------------------------
  // Pointer Lock & Event Listeners
  // -------------------------------------------------------------------------

  function requestLock() {
    if (!active || !domElement || typeof domElement.requestPointerLock !== 'function') return false;
    try {
      const res = domElement.requestPointerLock();
      if (res && typeof res.catch === 'function') res.catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  function releaseLock() {
    if (!hasDOM) return;
    if (document.pointerLockElement === domElement) {
      try { document.exitPointerLock?.(); } catch {}
    }
  }

  function togglePointerLock() {
    if (pointerLocked) releaseLock();
    else requestLock();
  }

  function normalizeKey(e) {
    const code = e.code || '';
    if (code === 'KeyW') return 'w';
    if (code === 'KeyA') return 'a';
    if (code === 'KeyS') return 's';
    if (code === 'KeyD') return 'd';
    if (code === 'KeyE') return 'e';
    if (code === 'Space') return 'space';
    if (code === 'ShiftLeft' || code === 'ShiftRight') return 'shift';
    if (code === 'ArrowUp') return 'arrowup';
    if (code === 'ArrowDown') return 'arrowdown';
    if (code === 'ArrowLeft') return 'arrowleft';
    if (code === 'ArrowRight') return 'arrowright';
    if (code === 'F5') return 'f5';
    if (code === 'Escape') return 'escape';

    const k = (e.key || '').toLowerCase();
    if (k === ' ') return 'space';
    return k;
  }

  function onKeyDown(e) {
    if (!active) return;
    if (hasDOM && document.querySelector('dialog[open]')) return;
    if (isEditableElement(document?.activeElement) || isEditableElement(e.target)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const k = normalizeKey(e);
    if (
      k === 'w' || k === 'a' || k === 's' || k === 'd'
      || k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright'
    ) {
      heldKeys.add(k);
      e.preventDefault();
      return;
    }

    if (k === 'shift') {
      heldKeys.add('shift');
      return;
    }

    if (k === 'space') {
      e.preventDefault();
      heldKeys.add('space');
      if (!e.repeat) {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now - lastSpaceDownMs <= DOUBLE_SPACE_MS) {
          lastSpaceDownMs = -Infinity;
          toggleFly();
        } else {
          lastSpaceDownMs = now;
          if (!isFlying) jumpBufferTimer = JUMP_BUFFER_TIME;
        }
      }
      return;
    }

    if (k === 'f5') {
      e.preventDefault();
      if (!e.repeat) cycleViewMode();
      return;
    }

    if (k === 'e') {
      e.preventDefault();
      if (!e.repeat) triggerInteract();
      return;
    }

    if (k === 'escape') {
      e.preventDefault();
      e.stopPropagation();
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (pointerLocked) {
        releaseLock();
        return;
      }
      if (now - lastUnlockMs < 260) return;
      exit();
    }
  }

  function onKeyUp(e) {
    if (!heldKeys.size) return;
    const k = normalizeKey(e);
    heldKeys.delete(k);
  }

  function onWindowBlur() {
    heldKeys.clear();
    dragState = null;
    touchLookState = null;
    touchJumpHeld = false;
    joyState.pointerId = null;
    joyState.fwd = 0;
    joyState.strafe = 0;
    updateJoyVisual(0, 0);
  }

  function onPointerLockChange() {
    const locked = hasDOM && document.pointerLockElement === domElement;
    if (pointerLocked && !locked) {
      lastUnlockMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    }
    pointerLocked = !!locked;
    if (active) {
      syncHud();
      notifyStateChange();
    }
  }

  function applyLookDelta(dx, dy, sensYaw, sensPitch) {
    const cx = clamp(dx, -140, 140);
    const cy = clamp(dy, -140, 140);
    camYaw = wrapAngle(camYaw - cx * sensYaw);
    const maxPitch = viewMode === 'first' ? 1.38 : 1.16;
    const minPitch = viewMode === 'first' ? -1.38 : -1.12;
    camPitch = clamp(camPitch - cy * sensPitch, minPitch, maxPitch);
  }

  function onMouseMove(e) {
    if (!active || !pointerLocked) return;
    applyLookDelta(e.movementX || 0, e.movementY || 0, 0.0024, 0.0022);
  }

  function onCanvasPointerDown(e) {
    if (!active) return;
    if (hasDOM && document.querySelector('dialog[open]')) return;
    if (e.target !== domElement) return;

    if (e.pointerType === 'touch') {
      if (touchLookState === null && e.pointerId !== joyState.pointerId) {
        touchLookState = { pointerId: e.pointerId, lastX: e.clientX, lastY: e.clientY };
        e.stopPropagation();
      }
      return;
    }

    if (e.button !== 0) return;
    e.stopPropagation();
    if (pointerLocked) return;
    dragState = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
    };
    try { domElement?.setPointerCapture?.(e.pointerId); } catch {}
  }

  function onCanvasPointerMove(e) {
    if (!active) return;
    if (touchLookState && e.pointerId === touchLookState.pointerId) {
      const dx = e.clientX - touchLookState.lastX;
      const dy = e.clientY - touchLookState.lastY;
      touchLookState.lastX = e.clientX;
      touchLookState.lastY = e.clientY;
      applyLookDelta(dx, dy, 0.0058, 0.0048);
      e.stopPropagation();
      return;
    }
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const dx = e.clientX - dragState.lastX;
    const dy = e.clientY - dragState.lastY;
    dragState.lastX = e.clientX;
    dragState.lastY = e.clientY;
    if (!dragState.moved && Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY) > 4) {
      dragState.moved = true;
    }
    if (dragState.moved) {
      applyLookDelta(dx, dy, 0.0052, 0.0046);
    }
    e.stopPropagation();
  }

  function onCanvasPointerUp(e) {
    if (!active) return;
    if (touchLookState && e.pointerId === touchLookState.pointerId) {
      touchLookState = null;
      e.stopPropagation();
      return;
    }
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const wasDrag = dragState.moved;
    dragState = null;
    e.stopPropagation();
    // Clean non-drag click on canvas enters native Pointer Lock (desktop only)
    if (!wasDrag && !pointerLocked && e.pointerType === 'mouse' && !isPureNow()) {
      requestLock();
    }
  }

  function onCanvasWheel(e) {
    if (!active) return;
    if (viewMode === 'first') {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const delta = Math.sign(e.deltaY || 0) * 0.42;
    if (currentRoom) {
      indoorArmDist = clamp(indoorArmDist + delta * 0.72, INDOOR_ARM_MIN, INDOOR_ARM_MAX);
    } else {
      outdoorArmDist = clamp(outdoorArmDist + delta, ARM_MIN, ARM_MAX);
    }
    e.preventDefault();
    e.stopPropagation();
  }

  function onResize() {
    if (!active) return;
    syncHud();
  }

  function attachListeners() {
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('resize', onResize);
    if (typeof document !== 'undefined') {
      document.addEventListener('pointerlockchange', onPointerLockChange);
      document.addEventListener('mousemove', onMouseMove);
    }
    if (domElement) {
      domElement.addEventListener('pointerdown', onCanvasPointerDown, true);
      domElement.addEventListener('pointermove', onCanvasPointerMove, true);
      domElement.addEventListener('pointerup', onCanvasPointerUp, true);
      domElement.addEventListener('pointercancel', onCanvasPointerUp, true);
      domElement.addEventListener('wheel', onCanvasWheel, { passive: false, capture: true });
    }
  }

  function detachListeners() {
    if (typeof window === 'undefined') return;
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
    window.removeEventListener('blur', onWindowBlur);
    window.removeEventListener('resize', onResize);
    if (typeof document !== 'undefined') {
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('mousemove', onMouseMove);
    }
    if (domElement) {
      domElement.removeEventListener('pointerdown', onCanvasPointerDown, true);
      domElement.removeEventListener('pointermove', onCanvasPointerMove, true);
      domElement.removeEventListener('pointerup', onCanvasPointerUp, true);
      domElement.removeEventListener('pointercancel', onCanvasPointerUp, true);
      domElement.removeEventListener('wheel', onCanvasWheel, { capture: true });
    }
  }

  mountHud();
  attachListeners();

  // -------------------------------------------------------------------------
  // Context Detection, Prompts & Portal Teleportation
  // -------------------------------------------------------------------------

  function notifyStateChange() {
    onStateChange?.(getState());
  }

  function refreshContextAndPrompt(t = lastSimTime, allowRoomCallback = true) {
    if (collider?.detectWalkContext) {
      const ctxInfo = collider.detectWalkContext(pos, currentRoom);
      surface = ctxInfo.surface || surface;
      groundY = Number.isFinite(ctxInfo.groundY) ? ctxInfo.groundY : groundY;
      zoneLabel = ctxInfo.zoneLabel || zoneLabel;
      onBridge = !!ctxInfo.onBridge;
      onIce = !!ctxInfo.onIce;

      // Auto-open & pre-reveal doors as avatar approaches within 5m
      const prevDoor = nearDoorRoom;
      nearDoorRoom = ctxInfo.nearDoorRoom || null;
      if (nearDoorRoom && (nearDoorRoom !== prevDoor || t - lastDoorRefreshAt >= 0.45)) {
        lastDoorRefreshAt = t;
        onNearDoor?.(nearDoorRoom, ctxInfo.nearDoorDist);
      }

      // Seamless doorway room transition (no teleport, zero velocity interruption)
      if (allowRoomCallback && ctxInfo.physicalRoomId !== currentRoom) {
        const prevRoom = currentRoom;
        currentRoom = ctxInfo.physicalRoomId;
        onRoomChange?.(currentRoom, prevRoom, { seamless: true });
        notifyStateChange();
      }
    }

    // Scan portal pads & contextual interactables
    const nearestPad = collider?.findNearestPortal?.(pos, currentRoom, 2.35) || null;
    let nearestItem = null;
    let nearestItemDist = Infinity;

    const list = typeof getInteractables === 'function' ? getInteractables() : null;
    if (Array.isArray(list)) {
      const curR = currentRoom || null;
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (!item || !item.pos) continue;
        if (item.roomId !== undefined && (item.roomId || null) !== curR) continue;
        const [ix, iy, iz] = readPosXYZ(item.pos, pos.y);
        if (Math.abs(iy - pos.y) > 3.6) continue;
        const maxD = Number.isFinite(item.radius) ? item.radius : (Number.isFinite(item.maxDist) ? item.maxDist : 3.8);
        const dist = Math.hypot(ix - pos.x, iz - pos.z);
        if (dist <= maxD && dist < nearestItemDist) {
          nearestItemDist = dist;
          nearestItem = item;
        }
      }
    }

    if (nearestPad && (!nearestItem || nearestPad.distance <= nearestItemDist + 0.35)) {
      activePrompt = {
        kind: 'portal',
        id: nearestPad.id,
        label: formatPortalPrompt(nearestPad),
        distance: nearestPad.distance,
        pad: nearestPad,
      };
    } else if (nearestItem) {
      activePrompt = {
        kind: 'interactable',
        id: nearestItem.id || 'interactable',
        label: formatInteractPrompt(nearestItem),
        distance: nearestItemDist,
        item: nearestItem,
      };
    } else {
      activePrompt = null;
    }
  }

  function teleportViaPortal(pad, opts = null) {
    if (!pad || !Array.isArray(pad.spawnPos)) return false;
    const prevRoom = currentRoom;
    const nextRoom = pad.targetRoom || null;

    isFlying = false;
    isSprinting = false;
    isSkating = false;
    vel.set(0, 0, 0);
    horizSpeed = 0;
    onGround = true;
    coyoteTimer = COYOTE_TIME;
    jumpBufferTimer = 0;

    pos.set(pad.spawnPos[0], pad.spawnPos[1], pad.spawnPos[2]);
    if (Number.isFinite(pad.spawnYaw)) {
      camYaw = wrapAngle(pad.spawnYaw);
      bodyYaw = camYaw;
    }
    camPitch = nextRoom ? 0.02 : 0.10;
    currentRoom = nextRoom;
    currentArmDist = nextRoom ? indoorArmDist : outdoorArmDist;
    smoothCamDist = currentArmDist;

    if (!opts?.silent) {
      audio?.playStep?.('portal', { indoor: !!nextRoom });
    }
    if (!opts?.instant && !isPureNow()) {
      triggerPortalVeil(0.72);
    }

    onRoomChange?.(currentRoom, prevRoom, { seamless: false, portal: true, pad });
    refreshContextAndPrompt(lastSimTime, false);
    pushAvatarState(lastSimTime, 0, 0);
    updateCamera(0, true);
    syncHud(true);
    notifyStateChange();

    if (!opts?.silent && !isPureNow() && typeof showToast === 'function') {
      showToast(nextRoom ? `✨ 已传送至 ${zoneLabel}` : '❄️ 已通过星光传送阵返回皇家前院', 2500);
    }
    return true;
  }

  // -------------------------------------------------------------------------
  // Avatar Sync & Camera Placement (3 Minecraft Views + Anti-Clip Clamping)
  // -------------------------------------------------------------------------

  function pushAvatarState(t, dt, landedImpulse = 0) {
    if (!avatar?.update) return;
    _avatarState.x = pos.x;
    _avatarState.y = pos.y;
    _avatarState.z = pos.z;
    _avatarState.yaw = bodyYaw;
    _avatarState.pitch = camPitch;
    _avatarState.speed = horizSpeed;
    _avatarState.maxSpeed = isFlying ? FLY_SPEED : (isSprinting ? SPRINT_SPEED : (isSkating ? SKATE_SPEED : WALK_SPEED));
    _avatarState.vx = vel.x;
    _avatarState.vy = vel.y;
    _avatarState.vz = vel.z;
    _avatarState.onGround = onGround;
    _avatarState.surface = surface;
    _avatarState.isSprinting = isSprinting;
    _avatarState.isFlying = isFlying;
    _avatarState.isSkating = isSkating;
    _avatarState.landedImpulse = landedImpulse;
    _avatarState.isIndoor = currentRoom !== null;
    _avatarState.viewMode = viewMode;
    avatar.update(t, dt, _avatarState);
  }

  function updateCamera(dt, instant = false) {
    if (!camera) return;

    const eyeOffset = avatar?.getEyeOffset?.() ?? 1.52;
    const cosP = Math.cos(camPitch);
    const sinP = Math.sin(camPitch);
    const sinY = Math.sin(camYaw);
    const cosY = Math.cos(camYaw);

    // Forward look direction: yaw=0 -> -Z, +pitch -> UP
    _lookDir.set(-sinY * cosP, sinP, -cosY * cosP).normalize();

    // Smooth dynamic FOV (base + sprint widen + slight flight boost)
    const baseFov = currentRoom ? INDOOR_FOV : OUTDOOR_FOV;
    const targetFov = baseFov
      + (isSprinting && horizSpeed > 2.2 ? SPRINT_FOV_BOOST : 0)
      + (isFlying && horizSpeed > 1.5 ? FLY_FOV_BOOST : 0);
    if (instant) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    } else if (Math.abs(camera.fov - targetFov) > 0.015) {
      camera.fov = damp(camera.fov, targetFov, 7.5, dt);
      camera.updateProjectionMatrix();
    }

    if (viewMode === 'first') {
      // Subtle natural first-person head bob while walking on ground
      const wantBob = (!isFlying && onGround && !isSkating && horizSpeed > 0.25)
        ? clamp(horizSpeed / WALK_SPEED, 0, 1.3)
        : 0;
      fpBobWeight = instant ? 0 : damp(fpBobWeight, wantBob, 10, dt);
      if (fpBobWeight > 0.005) {
        fpBobPhase = (fpBobPhase + dt * (5.2 + clamp(horizSpeed, 0, 8) * 1.15)) % TAU;
      }
      const bobY = Math.abs(Math.sin(fpBobPhase)) * 0.032 * fpBobWeight;
      const bobSide = Math.cos(fpBobPhase) * 0.014 * fpBobWeight;
      const rightX = cosY;
      const rightZ = -sinY;

      camera.position.set(
        pos.x + rightX * bobSide,
        pos.y + eyeOffset + bobY,
        pos.z + rightZ * bobSide,
      );
      _lookTarget.copy(camera.position).addScaledVector(_lookDir, 12.0);
      camera.lookAt(_lookTarget);
      return;
    }

    // Third-person back / front camera with instant inward wall clamp & smooth outward recovery
    const targetArmBase = currentRoom ? indoorArmDist : outdoorArmDist;
    const targetArm = viewMode === 'third-front'
      ? clamp(targetArmBase * 0.78, 2.0, 4.4)
      : targetArmBase;
    currentArmDist = instant ? targetArm : damp(currentArmDist, targetArm, 6.5, dt);

    const pivotY = viewMode === 'third-front' ? pos.y + 1.24 : pos.y + 1.50;
    _pivot.set(pos.x, pivotY, pos.z);

    if (viewMode === 'third-back') {
      _desiredCam.copy(_pivot).addScaledVector(_lookDir, -currentArmDist);
    } else {
      // 'third-front': camera in front of avatar looking back at cute face & scarf
      _desiredCam.copy(_pivot).addScaledVector(_lookDir, currentArmDist);
    }

    let finalCamX = _desiredCam.x;
    let finalCamY = _desiredCam.y;
    let finalCamZ = _desiredCam.z;
    let hitFloor = false;

    if (collider?.clampThirdPersonCamera) {
      const clamped = collider.clampThirdPersonCamera(_pivot, _desiredCam, currentRoom);
      if (clamped) {
        finalCamX = clamped.x;
        finalCamY = clamped.y;
        finalCamZ = clamped.z;
        hitFloor = !!clamped.hitFloor;
      }
    }

    const clampedDist = Math.hypot(finalCamX - _pivot.x, finalCamY - _pivot.y, finalCamZ - _pivot.z);
    if (instant || clampedDist <= smoothCamDist) {
      // Snap inward immediately: 0 frames of wall or floor clipping
      smoothCamDist = clampedDist;
    } else {
      smoothCamDist = damp(smoothCamDist, clampedDist, 7.5, dt);
    }

    if (clampedDist > 1e-4 && smoothCamDist < clampedDist - 1e-3) {
      const ratio = smoothCamDist / clampedDist;
      _clampedCam.set(
        mix(_pivot.x, finalCamX, ratio),
        mix(_pivot.y, finalCamY, ratio),
        mix(_pivot.z, finalCamZ, ratio),
      );
    } else {
      _clampedCam.set(finalCamX, finalCamY, finalCamZ);
    }

    camera.position.copy(_clampedCam);
    if (viewMode === 'third-back') {
      const upLookLift = hitFloor && camPitch > 0.16 ? (camPitch - 0.16) * 2.2 : 0;
      _lookTarget.set(_pivot.x, _pivot.y + upLookLift, _pivot.z);
    } else {
      _lookTarget.set(_pivot.x, _pivot.y - 0.08, _pivot.z);
    }
    camera.lookAt(_lookTarget);
  }

  // -------------------------------------------------------------------------
  // Main Frame Simulation
  // -------------------------------------------------------------------------

  function update(t = 0, dt = 0.016) {
    if (!active) return false;

    const safeT = Number.isFinite(t) ? t : lastSimTime;
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0.0005, 0.05) : 0.016;
    lastSimTime = safeT;

    // 1) Collect movement input (keyboard + touch joystick + QA inputOverride)
    let fwd = (heldKeys.has('w') || heldKeys.has('arrowup') ? 1 : 0)
      - (heldKeys.has('s') || heldKeys.has('arrowdown') ? 1 : 0);
    let strafe = (heldKeys.has('d') || heldKeys.has('arrowright') ? 1 : 0)
      - (heldKeys.has('a') || heldKeys.has('arrowleft') ? 1 : 0);
    let shiftDown = heldKeys.has('shift');
    let ascendHeld = heldKeys.has('space') || touchJumpHeld;

    if (joyState.pointerId !== null) {
      fwd += joyState.fwd;
      strafe += joyState.strafe;
    }

    if (inputOverride) {
      if (Number.isFinite(inputOverride.fwd)) fwd = inputOverride.fwd;
      if (Number.isFinite(inputOverride.strafe)) strafe = inputOverride.strafe;
      if (inputOverride.sprint !== undefined) shiftDown = !!inputOverride.sprint;
      if (inputOverride.descend !== undefined && inputOverride.descend) shiftDown = true;
      if (inputOverride.ascend !== undefined) ascendHeld = !!inputOverride.ascend;
      if (inputOverride.jump) {
        if (isFlying) ascendHeld = true;
        else jumpBufferTimer = JUMP_BUFFER_TIME;
      }
      if (Number.isFinite(inputOverride.lookDx) || Number.isFinite(inputOverride.lookDy)) {
        applyLookDelta(inputOverride.lookDx || 0, inputOverride.lookDy || 0, 0.0024, 0.0022);
      }
    }

    const inputLen = Math.hypot(fwd, strafe);
    if (inputLen > 1) {
      fwd /= inputLen;
      strafe /= inputLen;
    }

    // 2) Compute desired world-space horizontal velocity relative to camera yaw
    const fwdX = -Math.sin(camYaw);
    const fwdZ = -Math.cos(camYaw);
    const rightX = Math.cos(camYaw);
    const rightZ = -Math.sin(camYaw);

    const moveX = fwdX * fwd + rightX * strafe;
    const moveZ = fwdZ * fwd + rightZ * strafe;
    const hasMove = inputLen > 0.04;

    const curSurface = collider?.getSurfaceType?.(pos.x, pos.z, currentRoom) || surface;
    const onIceNow = !isFlying && onGround && curSurface === 'ice';
    isSprinting = !isFlying && shiftDown && hasMove;

    const targetMaxSpeed = isFlying
      ? FLY_SPEED
      : (isSprinting ? SPRINT_SPEED : (onIceNow ? SKATE_SPEED : WALK_SPEED));

    const targetVx = hasMove ? moveX * targetMaxSpeed : 0;
    const targetVz = hasMove ? moveZ * targetMaxSpeed : 0;

    // Responsive Minecraft ground damping vs silky sapphire ice glide inertia vs buoyant flight
    let horizLambda;
    if (isFlying) {
      horizLambda = hasMove ? 7.5 : 5.5;
    } else if (onIceNow) {
      horizLambda = hasMove ? 3.4 : 1.85;
    } else if (onGround) {
      horizLambda = hasMove ? 18.0 : 16.0;
    } else {
      horizLambda = hasMove ? 5.2 : 1.6;
    }

    vel.x = damp(vel.x, targetVx, horizLambda, safeDt);
    vel.z = damp(vel.z, targetVz, horizLambda, safeDt);
    if (!hasMove && !onIceNow && Math.hypot(vel.x, vel.z) < 0.03) {
      vel.x = 0;
      vel.z = 0;
    }

    // 3) Vertical velocity (creative flight vs jump + gravity + coyote/buffer)
    coyoteTimer = Math.max(0, coyoteTimer - safeDt);
    jumpBufferTimer = Math.max(0, jumpBufferTimer - safeDt);

    if (isFlying) {
      const vertDir = (ascendHeld ? 1 : 0) - (shiftDown ? 1 : 0);
      const targetVy = vertDir * FLY_VERT_SPEED;
      vel.y = damp(vel.y, targetVy, 10.5, safeDt);
    } else {
      if (jumpBufferTimer > 0 && (onGround || coyoteTimer > 0)) {
        vel.y = JUMP_VELOCITY;
        onGround = false;
        coyoteTimer = 0;
        jumpBufferTimer = 0;
        audio?.playStep?.('jump', { indoor: currentRoom !== null });
      }
      if (!onGround) {
        vel.y += GRAVITY * safeDt;
      }
    }

    // 4) Collision resolution against full-island world collider
    const prevX = pos.x;
    const prevZ = pos.z;
    const candX = pos.x + vel.x * safeDt;
    const candZ = pos.z + vel.z * safeDt;
    const candY = pos.y + vel.y * safeDt;

    let res = null;
    if (collider?.resolvePlayerMove) {
      res = collider.resolvePlayerMove(
        pos,
        { x: candX, y: candY, z: candZ },
        { radius: PLAYER_RADIUS, currentRoom, isFlying },
      );
      pos.x = res.x;
      pos.z = res.z;
      groundY = Number.isFinite(res.groundY) ? res.groundY : groundY;
    } else {
      pos.x = candX;
      pos.z = candZ;
    }

    // Trim velocity into solid obstacles so ice/sprint sliding along walls never stores stuck momentum
    const actualDx = pos.x - prevX;
    const actualDz = pos.z - prevZ;
    const actualDist = Math.hypot(actualDx, actualDz);
    if (res?.collided && safeDt > 1e-4) {
      vel.x = mix(vel.x, actualDx / safeDt, 0.72);
      vel.z = mix(vel.z, actualDz / safeDt, 0.72);
    }
    horizSpeed = safeDt > 1e-4 ? actualDist / safeDt : 0;

    // 5) Vertical settlement, slope/bridge hugging, landing puff & flight touchdown exit
    let landedImpact = 0;
    if (isFlying) {
      const descending = shiftDown && !ascendHeld;
      if (descending && candY <= groundY + 0.37) {
        // Touching down while descending exits creative flight cleanly
        isFlying = false;
        pos.y = groundY;
        vel.y = 0;
        onGround = true;
        coyoteTimer = COYOTE_TIME;
        landedImpact = 3.2;
        audio?.playStep?.('land', { surface: curSurface, impact: 0.75, indoor: currentRoom !== null });
        syncHud();
        notifyStateChange();
      } else {
        pos.y = res ? res.y : Math.max(groundY + 0.35, candY);
        onGround = false;
      }
    } else {
      const ceilingY = collider?.getRoomCeilingY?.(res?.roomId ?? currentRoom) ?? 42.0;
      const headCeiling = ceilingY - 1.72;
      let nextY = candY;
      if (nextY > headCeiling) {
        nextY = headCeiling;
        if (vel.y > 0) vel.y = 0;
      }

      if (onGround && vel.y <= 0) {
        if (groundY >= pos.y - 0.35) {
          // Smoothly hug arched bridge deck, palace porch ramp & chapel stairs
          pos.y = groundY;
          vel.y = 0;
          onGround = true;
          coyoteTimer = COYOTE_TIME;
        } else {
          // Stepped off a drop > 0.35m -> fall naturally with coyote grace
          onGround = false;
          coyoteTimer = COYOTE_TIME;
          pos.y = Math.max(groundY, nextY);
        }
      } else if (nextY <= groundY) {
        const impact = Math.abs(vel.y);
        pos.y = groundY;
        vel.y = 0;
        onGround = true;
        coyoteTimer = COYOTE_TIME;
        if (impact > 1.6) {
          landedImpact = impact;
          audio?.playStep?.('land', {
            surface: curSurface,
            impact: clamp(impact / 6.2, 0.55, 1.45),
            indoor: currentRoom !== null,
          });
        }
      } else {
        pos.y = nextY;
        onGround = false;
      }
    }

    // 6) Seamless doorway pre-reveal, room transition, surface & [E] prompt scan
    refreshContextAndPrompt(safeT, true);

    isSkating = surface === 'ice' && onGround && !isFlying && horizSpeed > 0.22;

    // 7) Character facing yaw sync
    if (viewMode === 'first') {
      bodyYaw = camYaw;
    } else if (viewMode === 'third-front') {
      bodyYaw = dampAngle(bodyYaw, camYaw, 14, safeDt);
    } else if (hasMove && actualDist > 0.002) {
      const moveHeading = Math.atan2(-moveX, -moveZ);
      bodyYaw = dampAngle(bodyYaw, moveHeading, 14, safeDt);
    }

    // 8) Distance-based smart footstep / ice-skate audio cadence
    if (!isFlying && onGround && actualDist > 1e-4) {
      stepAccum += actualDist;
      const stride = isSkating
        ? STEP_SKATE_DIST
        : (isSprinting ? STEP_SPRINT_DIST : STEP_WALK_DIST);
      if (stepAccum >= stride) {
        stepAccum -= stride;
        audio?.playStep?.(surface, {
          sprint: isSprinting,
          indoor: currentRoom !== null,
        });
      }
    } else if (!onGround || isFlying) {
      stepAccum = 0;
    }

    // 9) Update 3D avatar pose, trigger landing particle burst, animate portal rings & place camera
    pushAvatarState(safeT, safeDt, 0);
    if (landedImpact > 1.6) {
      avatar?.triggerLandPuff?.(surface, clamp(landedImpact / 4.5, 0.55, 1.45));
    }

    portalVisual.update(safeT, currentRoom, pos);
    updateCamera(safeDt, false);
    updatePortalVeil(safeDt);
    syncHud(false);

    return true;
  }

  // -------------------------------------------------------------------------
  // Public Control & QA Automation API
  // -------------------------------------------------------------------------

  function enter(opts = {}) {
    const o = opts || {};
    const targetRoom = o.roomId !== undefined ? (o.roomId || null) : null;
    const sp = collider?.getRoomSpawn?.(targetRoom) || {
      roomId: targetRoom,
      pos: [0, 0, 15.2],
      yaw: 0,
    };

    const startX = Number.isFinite(o.x) ? o.x : sp.pos[0];
    const startZ = Number.isFinite(o.z) ? o.z : sp.pos[2];
    const startRoom = o.roomId !== undefined ? (o.roomId || null) : sp.roomId;
    const startGroundY = collider?.getGroundY?.(startX, startZ, startRoom) ?? sp.pos[1] ?? 0;
    const startY = Number.isFinite(o.y) ? o.y : startGroundY;
    const startYaw = Number.isFinite(o.yaw) ? wrapAngle(o.yaw) : (Number.isFinite(sp.yaw) ? wrapAngle(sp.yaw) : 0);
    const startPitch = Number.isFinite(o.pitch) ? clamp(o.pitch, -1.12, 1.16) : (startRoom ? 0.02 : 0.10);

    active = true;
    currentRoom = startRoom;
    viewMode = VIEW_MODES.includes(o.viewMode) ? o.viewMode : 'third-back';
    isFlying = false;
    isSprinting = false;
    isSkating = false;
    onGround = startY <= startGroundY + 0.08;
    groundY = startGroundY;
    coyoteTimer = onGround ? COYOTE_TIME : 0;
    jumpBufferTimer = 0;
    stepAccum = 0;
    nearDoorRoom = null;
    lastDoorRefreshAt = -Infinity;
    heldKeys.clear();
    inputOverride = null;
    dragState = null;
    touchLookState = null;
    vel.set(0, 0, 0);
    horizSpeed = 0;

    pos.set(startX, startY, startZ);
    camYaw = startYaw;
    bodyYaw = startYaw;
    camPitch = startPitch;
    currentArmDist = currentRoom ? indoorArmDist : outdoorArmDist;
    smoothCamDist = currentArmDist;

    if (hasDOM) document.body.classList.add('walker-mode');
    avatar?.setViewMode?.(viewMode);
    avatar?.setVisible?.(true);
    portalVisual.setVisible(true);

    refreshContextAndPrompt(lastSimTime, false);
    portalVisual.update(lastSimTime, currentRoom, pos);
    pushAvatarState(lastSimTime, 0, 0);
    updateCamera(0, true);
    syncHud(true);
    armHelpFade();
    notifyStateChange();

    if (!o.silent && !isPureNow() && typeof showToast === 'function') {
      showToast('🚶 已开启小人自由漫步 · WASD 逛全岛 · 双击空格飞行 · F5 切换三视角', 3400);
    }
    return getState();
  }

  function exit(opts = {}) {
    if (!active) return false;
    const o = opts || {};

    releaseLock();
    pointerLocked = false;
    active = false;
    isFlying = false;
    isSprinting = false;
    isSkating = false;
    activePrompt = null;
    nearDoorRoom = null;
    heldKeys.clear();
    inputOverride = null;
    dragState = null;
    touchLookState = null;
    touchJumpHeld = false;
    joyState.pointerId = null;
    joyState.fwd = 0;
    joyState.strafe = 0;
    updateJoyVisual(0, 0);
    vel.set(0, 0, 0);
    horizSpeed = 0;
    portalVeilAlpha = 0;
    if (portalVeilEl) portalVeilEl.style.opacity = '0';

    clearTimeout(helpFadeTimer);
    if (hasDOM) document.body.classList.remove('walker-mode');
    avatar?.setVisible?.(false);
    portalVisual.setVisible(false);
    syncHud(true);
    notifyStateChange();

    if (!o.silent && !isPureNow() && typeof showToast === 'function') {
      showToast('已退出小人漫步，回到皇家冬宫全景视角', 2400);
    }
    return true;
  }

  function isActive() {
    return active;
  }

  function teleportToRoom(roomId = null, opts = {}) {
    const o = opts || {};
    const sp = collider?.getRoomSpawn?.(roomId) || {
      roomId: roomId || null,
      pos: [0, 0, 15.2],
      yaw: 0,
    };
    const prevRoom = currentRoom;
    const nextRoom = sp.roomId || null;

    if (!active) {
      enter({
        x: sp.pos[0],
        y: sp.pos[1],
        z: sp.pos[2],
        yaw: sp.yaw,
        roomId: nextRoom,
        silent: o.silent,
      });
      onRoomChange?.(nextRoom, prevRoom, { seamless: false, portal: true });
      return getState();
    }

    isFlying = false;
    isSprinting = false;
    isSkating = false;
    vel.set(0, 0, 0);
    horizSpeed = 0;
    onGround = true;
    coyoteTimer = COYOTE_TIME;
    jumpBufferTimer = 0;

    pos.set(sp.pos[0], sp.pos[1], sp.pos[2]);
    camYaw = wrapAngle(sp.yaw || 0);
    bodyYaw = camYaw;
    camPitch = nextRoom ? 0.02 : 0.10;
    currentRoom = nextRoom;
    currentArmDist = nextRoom ? indoorArmDist : outdoorArmDist;
    smoothCamDist = currentArmDist;

    if (!o.silent) audio?.playStep?.('portal', { indoor: !!nextRoom });
    if (!o.instant && !isPureNow()) triggerPortalVeil(0.55);

    onRoomChange?.(currentRoom, prevRoom, { seamless: false, portal: true });
    refreshContextAndPrompt(lastSimTime, false);
    portalVisual.update(lastSimTime, currentRoom, pos);
    pushAvatarState(lastSimTime, 0, 0);
    updateCamera(0, true);
    syncHud(true);
    notifyStateChange();

    if (!o.silent && !isPureNow() && typeof showToast === 'function') {
      showToast(nextRoom ? `🚶 已步入 ${zoneLabel}` : '❄️ 已回到皇家圣诞前院', 2500);
    }
    return getState();
  }

  function setPosition(x, y, z, yaw, pitch, opts = {}) {
    const o = opts || {};
    const nx = Number.isFinite(x) ? x : pos.x;
    const nz = Number.isFinite(z) ? z : pos.z;
    const roomHint = o.roomId !== undefined ? (o.roomId || null) : currentRoom;
    const gy = collider?.getGroundY?.(nx, nz, roomHint) ?? 0;
    const ny = Number.isFinite(y) ? y : gy;

    pos.set(nx, ny, nz);
    vel.set(0, 0, 0);
    horizSpeed = 0;

    if (Number.isFinite(yaw)) {
      camYaw = wrapAngle(yaw);
      bodyYaw = camYaw;
    }
    if (Number.isFinite(pitch)) {
      camPitch = clamp(pitch, -1.38, 1.38);
    }

    if (o.roomId !== undefined) {
      const prevRoom = currentRoom;
      currentRoom = o.roomId || null;
      if (currentRoom !== prevRoom && !o.silentRoom) {
        onRoomChange?.(currentRoom, prevRoom, { seamless: true, fromSetPosition: true });
      }
    }

    refreshContextAndPrompt(lastSimTime, !o.silentRoom);
    onGround = !isFlying && pos.y <= groundY + 0.08;
    if (onGround) coyoteTimer = COYOTE_TIME;

    if (active) {
      portalVisual.update(lastSimTime, currentRoom, pos);
      pushAvatarState(lastSimTime, 0, 0);
      updateCamera(0, true);
      syncHud(true);
      notifyStateChange();
    }
    return getState();
  }

  function setInputOverride(override = null) {
    if (!override || typeof override !== 'object') {
      inputOverride = null;
      return null;
    }
    inputOverride = { ...override };
    if (inputOverride.flyToggle) {
      inputOverride.flyToggle = false;
      toggleFly();
    } else if (inputOverride.fly !== undefined) {
      toggleFly(!!inputOverride.fly);
    }
    if (inputOverride.jump && !isFlying) {
      jumpBufferTimer = JUMP_BUFFER_TIME;
    }
    return inputOverride;
  }

  function cycleViewMode(mode) {
    let next;
    if (typeof mode === 'string' && VIEW_MODES.includes(mode)) {
      next = mode;
    } else {
      const idx = VIEW_MODES.indexOf(viewMode);
      next = VIEW_MODES[(idx + 1) % VIEW_MODES.length];
    }
    viewMode = next;
    if (viewMode === 'first' || viewMode === 'third-front') {
      bodyYaw = camYaw;
    }
    avatar?.setViewMode?.(viewMode);
    if (active) {
      pushAvatarState(lastSimTime, 0, 0);
      updateCamera(0, true);
      syncHud(true);
      notifyStateChange();
    }
    return viewMode;
  }

  function toggleFly(force) {
    const next = force === undefined ? !isFlying : !!force;
    if (next === isFlying) return isFlying;
    isFlying = next;
    if (isFlying) {
      onGround = false;
      vel.y = Math.max(vel.y, 1.8);
      if (pos.y < groundY + 0.40) pos.y = groundY + 0.40;
    }
    audio?.playStep?.('fly', { active: isFlying, indoor: currentRoom !== null });
    if (active) {
      syncHud(true);
      notifyStateChange();
      if (!isPureNow() && typeof showToast === 'function') {
        showToast(isFlying ? '🪽 创造飞行已开启 · Space 上升 · Shift 下降 · 双击空格降落' : '🪽 已关闭飞行，平稳落回地面', 2400);
      }
    }
    return isFlying;
  }

  function triggerInteract() {
    if (!active) return null;
    refreshContextAndPrompt(lastSimTime, false);
    if (!activePrompt) return null;

    if (promptEl) {
      promptEl.classList.add('triggered');
      clearTimeout(promptPulseTimer);
      promptPulseTimer = setTimeout(() => promptEl?.classList.remove('triggered'), 220);
    }

    if (activePrompt.kind === 'portal' && activePrompt.pad) {
      const pad = activePrompt.pad;
      teleportViaPortal(pad);
      return { kind: 'portal', id: pad.id, targetRoom: pad.targetRoom, pad };
    }

    if (activePrompt.kind === 'interactable' && activePrompt.item) {
      const item = activePrompt.item;
      if (typeof onInteract === 'function') {
        onInteract(item);
      } else if (typeof item.onInteract === 'function') {
        item.onInteract(item);
      }
      return { kind: 'interactable', id: item.id, item };
    }
    return null;
  }

  function getState() {
    return {
      active,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      vx: vel.x,
      vy: vel.y,
      vz: vel.z,
      speed: horizSpeed,
      yaw: camYaw,
      bodyYaw,
      pitch: camPitch,
      roomId: currentRoom,
      activeRoom: currentRoom,
      zoneLabel,
      surface,
      groundY,
      onGround,
      onBridge,
      onIce,
      isIndoor: currentRoom !== null,
      isSprinting,
      isFlying,
      isSkating,
      viewMode,
      armDist: currentArmDist,
      lookTarget: [_lookTarget.x, _lookTarget.y, _lookTarget.z],
      pointerLocked,
      nearDoorRoom,
      prompt: activePrompt
        ? { kind: activePrompt.kind, id: activePrompt.id, label: activePrompt.label, distance: activePrompt.distance }
        : null,
      portalMetrics: {
        drawCalls: active ? portalVisual.drawCallCount : 0,
        count: portalPads.length,
      },
    };
  }

  function dispose() {
    exit({ silent: true });
    detachListeners();
    clearTimeout(helpFadeTimer);
    clearTimeout(promptPulseTimer);
    portalVisual.dispose();
    topHudEl?.remove();
    promptEl?.remove();
    helpEl?.remove();
    crosshairEl?.remove();
    portalVeilEl?.remove();
    touchLayerEl?.remove();
    if (hasDOM) document.getElementById(STYLE_ID)?.remove();
  }

  return {
    enter,
    exit,
    isActive,
    teleportToRoom,
    setPosition,
    setInputOverride,
    cycleViewMode,
    toggleFly,
    triggerInteract,
    getState,
    update,
    dispose,
  };
}
