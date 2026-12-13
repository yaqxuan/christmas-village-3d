// Sky (stars, milky way, moon, multi-layer aurora, winter constellations), high-contrast snowy ground with
// cobblestone outer plaza & mirror-ice skating rink, fractal ridged-noise Alpine mountain range, snow-flocked
// multi-tier pine forest, multi-scale crystalline snowfall, bokeh.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MOON_DIR, THEMES, mulberry32, smooth, GLSL_COMMON } from './util.js';
import { iceUniforms, ICE_SURFACE, iceSurface, setFireworkFlash as setIceFireworkFlash } from './ice_surface.js';

export { MOON_DIR };
export const MOON_VISIBLE_DIR = new THREE.Vector3(0.43, 0.34, -0.835).normalize();
export const FOG = /* glsl */`
uniform vec3 uFogCol, uFogSkyHor, uFogMoonDir, uFogHazeCol;
uniform float uFogDen, uFogHazeAmt, uFogMoonHalo;
vec3 fogHorizonColor(vec3 viewDir) {
  vec3 skyHor = dot(uFogSkyHor, uFogSkyHor) > 1e-6 ? uFogSkyHor : uFogCol * 2.4;
  vec3 moonD = dot(uFogMoonDir, uFogMoonDir) > 0.1 ? uFogMoonDir : vec3(0.2209, 0.3222, -0.9205);
  float moonAlign = max(dot(viewDir, moonD), 0.0);
  float dawnK = smoothstep(0.55, 0.95, skyHor.r) * smoothstep(0.24, 0.48, skyHor.g);
  float duskK = smoothstep(0.08, 0.28, skyHor.r - skyHor.b) * (1.0 - dawnK);
  vec3 horizonFog = mix(uFogCol, skyHor * mix(0.68, 0.88, dawnK), 0.50 + 0.42 * moonAlign);
  // Painterly Alpine rose-champagne morning mist scatter along the northern horizon in Dawn theme
  float northDawn = smoothstep(-0.25, 0.86, -viewDir.z);
  horizonFog += vec3(0.20, 0.115, 0.082) * (0.35 + 0.65 * northDawn) * dawnK;
  // Keep Twilight Dusk horizon fog rich violet-indigo rather than grey-pink
  horizonFog = mix(horizonFog, vec3(0.115, 0.068, 0.158), duskK * 0.24);
  float nightLift = clamp(1.0 - max(skyHor.r, skyHor.g) * 2.2, 0.0, 1.0);
  horizonFog += uFogHazeCol * (0.17 + 0.24 * moonAlign) * uFogHazeAmt * uFogMoonHalo * nightLift;
  return horizonFog;
}
vec3 applyValleyMist(vec3 col, float dist, vec3 wPos, vec3 horizonFog) {
  float rHoriz = length(wPos.xz);
  float dawnK = smoothstep(0.55, 0.95, uFogSkyHor.r) * smoothstep(0.24, 0.48, uFogSkyHor.g);
  float valleyBand = exp(-max(wPos.y - 0.6, 0.0) * 0.22) * smoothstep(48.0, 95.0, rHoriz) * (1.0 - smoothstep(10.0, 16.5, wPos.y));
  float mistAmt = clamp(uFogHazeAmt * 1.42 + 0.08, 0.08, 0.52) * mix(0.68, 1.08, dawnK) * valleyBand * smoothstep(26.0, 74.0, dist);
  vec3 mistCol = mix(horizonFog, max(uFogHazeCol, horizonFog * 1.12), 0.42);
  mistCol = mix(mistCol, vec3(0.56, 0.35, 0.24), dawnK * 0.38);
  return mix(col, mistCol, clamp(mistAmt, 0.0, 0.68));
}
vec3 applyFog(vec3 col, float dist) {
  vec3 skyHor = dot(uFogSkyHor, uFogSkyHor) > 1e-6 ? uFogSkyHor : uFogCol * 2.4;
  float dawnK = smoothstep(0.55, 0.95, skyHor.r) * smoothstep(0.24, 0.48, skyHor.g);
  vec3 horizonFog = mix(uFogCol, skyHor * mix(0.68, 0.85, dawnK), 0.62);
  float nightLift = clamp(1.0 - max(skyHor.r, skyHor.g) * 2.2, 0.0, 1.0);
  horizonFog += uFogHazeCol * 0.22 * uFogHazeAmt * uFogMoonHalo * nightLift;
  float f = 1.0 - exp(-safePow(dist * uFogDen, 1.48));
  return mix(col, horizonFog, clamp(f, 0.0, 1.0));
}
vec3 applyFog(vec3 col, float dist, vec3 wPos) {
  vec3 viewDir = normalize(wPos - cameraPosition + vec3(0.0, 0.0, 1e-6));
  vec3 horizonFog = fogHorizonColor(viewDir);
  vec3 misted = applyValleyMist(col, dist, wPos, horizonFog);
  float f = 1.0 - exp(-safePow(dist * uFogDen, 1.48));
  return mix(misted, horizonFog, clamp(f, 0.0, 1.0));
}
`;
export const fogUniforms = {
  uFogCol: { value: new THREE.Color(...THEMES[0].fogCol) },
  uFogDen: { value: THEMES[0].fogDen },
  uFogSkyHor: { value: new THREE.Color(...THEMES[0].skyHor) },
  uFogMoonDir: { value: MOON_DIR.clone() },
  uFogHazeCol: { value: new THREE.Color(...THEMES[0].hazeCol) },
  uFogHazeAmt: { value: THEMES[0].hazeAmt },
  uFogMoonHalo: { value: THEMES[0].moonHalo },
};
export const MAX_POOLS = 58;

// Shared by both the main sky dome and the mirror-ice reflected sky dome.
export const GLSL_AURORA_RICH = /* glsl */`
vec3 auroraLight(vec3 d, float t, float gain, float confess, float arcCenter) {
  if (gain <= 0.001 || d.y <= -0.02 || d.z >= 0.65) return vec3(0.0);
  float azGuard = (abs(d.x) + abs(d.z) < 1e-5) ? 1e-5 : 0.0;
  float az = atan(d.x, -d.z + azGuard);
  float northMask = smoothstep(-0.52, 0.24, -d.z) * smoothstep(0.055, 0.185, d.y);
  float cK = clamp(confess, 0.0, 1.0);
  // Strictly 0.0 for Warm Gold Night (gain~0.26) & Confession (cK>0); rises only for Nordic Aurora Crystal theme!
  float nordicRich = smoothstep(0.55, 0.96, gain) * (1.0 - cK);
  float domeArch = exp(-pow((az - arcCenter) * 2.2, 2.0));

  // Layer 1: Elevated primary silk curtain (0.285) with crisp luminous lower hem & tall vertical rays.
  // Normal mode: emerald/aqua/violet. Confession mode: arches high above the three hearts (keeping
  // d.y in [0.18, 0.42] deep midnight-blue for heart contrast) in saturated rose-crimson, warm rose-gold & plum.
  float w1 = 0.056 * sin(2.6 * az + 0.15 * t)
           + 0.026 * sin(6.2 * az - 0.21 * t)
           + 0.011 * sin(12.4 * az + 0.29 * t);
  w1 += 0.135 * cK * domeArch - 0.032 * nordicRich;
  float y1 = d.y - 0.285 - w1;
  float c1 = smoothstep(-0.016, 0.018, y1) * exp(-max(0.0, y1) * mix(mix(3.1, 2.38, nordicRich), 5.4, cK));
  float hem = exp(-abs(y1) * 48.0);
  float r1a = vnoise(vec2(az * 26.0 + 0.18 * sin(t * 0.18 + az * 2.8), t * 0.24));
  float r1b = vnoise(vec2(az * 56.0 - t * 0.20, t * 0.14 + max(0.0, y1) * 1.9));
  float silkFold1 = 0.66 + 0.34 * sin(az * 14.5 + t * 0.32 + r1a * 2.6);
  float rays = safePow(clamp(0.65 * r1a + 0.35 * r1b, 0.0, 1.0), 2.6);
  // Translucent Nordic vertical silk filaments & luminous sheer pleats exclusively for Aurora Crystal theme
  float r1Fine = vnoise(vec2(az * 82.0 + 0.14 * sin(t * 0.22 + az * 4.2), t * 0.28 + max(0.0, y1) * 1.15));
  float nordicPleat = 0.56 + 0.44 * sin(az * 22.0 - t * 0.42 + r1a * 3.1);
  float nordicShaft = safePow(clamp(r1Fine, 0.0, 1.0), 2.1) * nordicPleat * nordicRich;
  float rayColumn = (0.24 + 0.88 * rays + 0.44 * nordicShaft) * silkFold1;
  vec3 normTint1 = mix(vec3(0.06, 0.96, 0.56), vec3(0.14, 0.82, 1.0), smoothstep(0.0, 0.11, y1));
  normTint1 = mix(normTint1, vec3(0.52, 0.24, 0.98), smoothstep(0.10, 0.28, y1));
  normTint1 = mix(normTint1, vec3(0.10, 0.98, 0.72), nordicRich * 0.18 * exp(-max(0.0, y1) * 9.0));
  vec3 confTint1 = mix(vec3(1.0, 0.12, 0.22), vec3(1.0, 0.38, 0.18), smoothstep(0.0, 0.11, y1));
  confTint1 = mix(confTint1, vec3(0.62, 0.10, 0.46), smoothstep(0.11, 0.27, y1));
  vec3 tint1 = mix(normTint1, confTint1, cK);
  vec3 hemCol = mix(vec3(0.08, 0.98, 0.62), vec3(1.0, 0.14, 0.26), cK);

  // Layer 2: Elevated secondary counter-drifting pleated veil (0.375) arching high above the dome & hearts
  float w2 = 0.048 * sin(4.0 * az - 0.11 * t + 1.1)
           + 0.022 * sin(9.2 * az + 0.18 * t)
           + 0.085 * cK * domeArch - 0.022 * nordicRich;
  float y2 = d.y - 0.375 - w2;
  float c2 = smoothstep(-0.022, 0.024, y2) * exp(-max(0.0, y2) * mix(mix(4.2, 3.35, nordicRich), 6.2, cK));
  float hem2 = exp(-abs(y2) * 42.0);
  float threads2 = vnoise(vec2(az * 46.0 + 0.20 * t, t * 0.19 + 2.3 + max(0.0, y2) * 1.6));
  float pleats2 = 0.38 + 0.62 * (0.5 + 0.5 * sin(az * 17.5 - t * 0.40 + threads2 * 3.0));
  float rays2 = safePow(clamp(threads2, 0.0, 1.0), 2.2);
  vec3 normTint2 = mix(vec3(0.16, 0.84, 1.0), vec3(0.50, 0.30, 0.98), smoothstep(0.02, 0.22, y2));
  vec3 confTint2 = mix(vec3(1.0, 0.44, 0.16), vec3(0.58, 0.10, 0.44), smoothstep(0.02, 0.20, y2));
  vec3 tint2 = mix(normTint2, confTint2, cK);

  // Layer 3: High gossamer polar silk crown (0.470) arching high over palace dome & castle
  float w3 = 0.038 * sin(3.1 * az + 0.08 * t + 2.4)
           + 0.018 * cos(7.5 * az - 0.13 * t)
           + 0.055 * cK * domeArch - 0.018 * nordicRich;
  float y3 = d.y - 0.470 - w3;
  float c3 = smoothstep(-0.040, 0.036, y3) * exp(-max(0.0, y3) * mix(mix(5.0, 4.1, nordicRich), 6.6, cK));
  float silk3 = vnoise(vec2(az * 34.0 - 0.10 * t, max(0.0, y3) * 2.6 + t * 0.11));
  vec3 normTint3 = mix(vec3(0.46, 0.26, 0.96), vec3(0.78, 0.34, 0.76), smoothstep(0.04, 0.19, y3));
  vec3 confTint3 = mix(vec3(0.70, 0.12, 0.36), vec3(0.95, 0.34, 0.20), smoothstep(0.04, 0.19, y3));
  vec3 tint3 = mix(normTint3, confTint3, cK);

  vec3 light = tint1 * c1 * rayColumn * (0.52 + 0.14 * nordicRich)
             + hemCol * hem * (0.55 + 0.45 * silkFold1) * (0.17 + 0.06 * nordicRich)
             + tint2 * (c2 * pleats2 * (0.09 + 0.24 * rays2) + hem2 * pleats2 * 0.065) * (1.0 + 0.30 * nordicRich)
             + tint3 * c3 * (0.065 + 0.11 * silk3) * (1.0 + 0.36 * nordicRich);
  vec3 res = light * gain * northMask;
  // Hue-preserving soft compression <= 0.95 (1.08 on Nordic Aurora) prevents AgX highlight desaturation
  float peak = max(res.r, max(res.g, res.b));
  if (peak > 0.65) {
    float softPeak = 0.65 + (peak - 0.65) / (1.0 + (peak - 0.65) * 2.6);
    res *= min(softPeak, mix(0.95, 1.08, nordicRich)) / peak;
  }
  return res;
}
vec3 auroraLight(vec3 d, float t, float gain) {
  return auroraLight(d, t, gain, 0.0, 0.0);
}
`;

// Deterministic terrain & Alpine mountain height samplers shared with grand_horizon.js
function noise2D(px, pz) {
  const ix = Math.floor(px), iz = Math.floor(pz);
  const fx = px - ix, fz = pz - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const a = h(ix, iz), b = h(ix + 1, iz), c = h(ix, iz + 1), d = h(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function fbmRidge2D(x, z) {
  let v = 0, amp = 0.55, freq = 1.0;
  for (let o = 0; o < 5; o++) {
    const n = 1.0 - Math.abs(noise2D(x * freq, z * freq) * 2.0 - 1.0);
    v += n * n * amp; freq *= 2.08; amp *= 0.48;
  }
  return v;
}
function smoothStepJS(lo, hi, x) {
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}
// Expanded mountain ring & curved Alpine stone viaduct constants (shared with grand_horizon.js & sky_magic.js)
// Main near Alpine ridge recedes to innerRadius=108 / NEAR_MAX_H=45 so peaks frame the Palace without crowding its roof,
// while ridgeMeshIn=66 lets the widened Castle promontory spur (cd<38) and Viaduct spurs blend smoothly into the valley floor.
const innerRadius = 108, outerRadius = 188, ridgeMeshIn = 66, sectors = 256, rows = 26, NEAR_MAX_H = 45;
const FAR_INNER_R = 164, FAR_OUTER_R = 286, FAR_MAX_H = 114;
const VIADUCT_CENTER_X = -56.0, VIADUCT_CENTER_Z = -86.0;
export const VIADUCT_DECK_Y = 18.8;
const VIADUCT_SPAN = 12.2;
const VIADUCT_COS = Math.cos(33 * Math.PI / 180), VIADUCT_SIN = Math.sin(33 * Math.PI / 180);

export function viaductPoint(s) {
  const u = s - 0.5;
  const x = VIADUCT_CENTER_X + VIADUCT_SPAN * u * VIADUCT_COS - 3.8 * u * u * VIADUCT_SIN;
  const z = VIADUCT_CENTER_Z - VIADUCT_SPAN * u * VIADUCT_SIN - 3.8 * u * u * VIADUCT_COS;
  return { x, z, r: Math.hypot(x, z), deg: Math.atan2(x, -z) * 180 / Math.PI };
}

function palacePadClear(x, z) {
  // Keep Main Imperial Palace rear corners (±24, -52) dead-flat y <= 0 alongside the r=56 plateau
  const dx = Math.max(0, Math.abs(x) - 26.5);
  const dz = Math.max(0, Math.max(-54.5 - z, z + 34.0));
  return smoothStepJS(0.0, 3.8, Math.hypot(dx, dz));
}

function evalRidgeRing(x, z, rIn, rOut, maxH, seedOff) {
  const r = Math.hypot(x, z);
  const v = (r - rIn) / (rOut - rIn);
  const a = Math.atan2(z, x);
  const crest = 0.43 + 0.085 * Math.sin(5 * a + seedOff) + 0.046 * Math.sin(11 * a - seedOff);
  const isNearRing = rIn === innerRadius;
  const minR = isNearRing ? ridgeMeshIn : rIn;
  if (r < minR - 1e-4 || v > 1 + 1e-7) return { y: -5, onFront: false, crestR: rIn + crest * (rOut - rIn) };
  const ridge = fbmRidge2D(x * 0.018 + seedOff, z * 0.018 - seedOff * 0.7);
  let y = -2.5;
  if (v >= 0) {
    const envelope = v < crest ? (Math.max(0, v) / crest) ** 0.84 : (Math.max(0, 1 - v) / (1 - crest)) ** 1.44;
    const microRidge = fbmRidge2D(x * 0.046 - seedOff * 1.3, z * 0.046 + seedOff * 0.9);
    const crestBand = smoothStepJS(0.20, 0.48, v) * (1 - smoothStepJS(0.54, 0.86, v));
    const spur = Math.abs(Math.sin(4 * a + seedOff + 0.6 * Math.sin(7 * a + v * 3)));
    const backOpen = 1 - 0.57 * Math.exp(-((Math.atan2(Math.cos(a), -Math.sin(a)) * 2.6) ** 2));
    y = -2.5 + (0.16 + ridge * 0.69 + microRidge * 0.14 * crestBand + spur * 0.16) * maxH * envelope * backOpen;
  }
  if (isNearRing) {
    // 1. Two snow spurs anchor both ends of the curved 3-arch viaduct while keeping its central gorge open
    const dx = x - VIADUCT_CENTER_X, dz = z - VIADUCT_CENTER_Z;
    const along = dx * VIADUCT_COS - dz * VIADUCT_SIN;
    const across = dx * VIADUCT_SIN + dz * VIADUCT_COS;
    if (Math.abs(along) < 26 && Math.abs(across) < 22) {
      const shoulder = Math.abs(along);
      const bank = smoothStepJS(3.0, 6.8, shoulder) * (1 - smoothStepJS(10.5, 24.0, shoulder));
      const slope = 1 - smoothStepJS(2.0, across < 0 ? 20 : 14, Math.abs(across + 1.0));
      y += Math.max(0, VIADUCT_DECK_Y + 0.65 + ridge * 3.0 - y) * bank * slope;
      const gorge = (1 - smoothStepJS(2.8, 5.4, shoulder)) * (1 - smoothStepJS(2.5, 11.0, Math.abs(across)));
      const maxGorgeY = VIADUCT_DECK_Y - 7.8;
      if (y > maxGorgeY) y -= (y - maxGorgeY) * gorge * 0.85;
    }
    // 2. Broad sculpted alpine crag promontory solidly grounding Hilltop Castle (36, 17.5, -96) & approach bridge
    const cd = Math.hypot((x - 33.5) / 1.38, z + 94.5);
    if (cd < 38) {
      const lift = 1 - smoothStepJS(11.5, 36.0, cd);
      y += Math.max(0, 17.2 + ridge * 1.4 - y) * lift;
    }
  }
  return { y, onFront: v >= 0 && v < crest - 0.03, crestR: rIn + crest * (rOut - rIn) };
}
export function sampleAlpineHeight(x, z) {
  const r = Math.hypot(x, z);
  let groundY = -0.02;
  if (r > 56.02) {
    const micro = noise2D(x * 0.9, z * 0.9) * 0.015 * smoothStepJS(56.02, 58.0, r);
    groundY += micro + (noise2D(x * 0.055, z * 0.055) * 2.9 + noise2D(x * 0.19, z * 0.19) * 0.55)
      * smoothStepJS(56.02, 74.0, r) * palacePadClear(x, z);
  }
  const near = evalRidgeRing(x, z, innerRadius, outerRadius, NEAR_MAX_H, 1.3);
  const far = evalRidgeRing(x, z, FAR_INNER_R, FAR_OUTER_R, FAR_MAX_H, 7.9);
  return {
    groundY,
    nearY: near.y,
    farY: far.y,
    surfaceY: Math.max(groundY, near.y),
    onNearFront: near.onFront,
    crestR: near.crestR,
  };
}

// Snap valley lights to the same angular columns and radial rows as the rendered near ridge.
export function alpineFoothillVertex(deg, radius) {
  const a = Math.round((deg - 90) * sectors / 360) * (2 * Math.PI / sectors);
  const step = (outerRadius - ridgeMeshIn) / rows;
  const r = ridgeMeshIn + Math.round((radius - ridgeMeshIn) / step) * step;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  const { y, onFront } = evalRidgeRing(x, z, innerRadius, outerRadius, NEAR_MAX_H, 1.3);
  return { x, y, z, onFront };
}

function buildConstellationSky(skyU) {
  const skyDir = (azDeg, elDeg) => {
    const az = azDeg * Math.PI / 180;
    const el = elDeg * Math.PI / 180;
    const c = Math.cos(el);
    return new THREE.Vector3(Math.sin(az) * c, Math.sin(el), -Math.cos(az) * c).normalize();
  };
  // Iconic winter constellations woven cleanly into the upper sky dome
  const defs = [
    // Orion (upper-left above Gothic Cathedral)
    {
      stars: [
        [-23.2, 29.4, 1.0, 1.0],  // 0 Betelgeuse (warm gold)
        [-31.2, 28.6, 0.82, 0.2], // 1 Bellatrix
        [-27.1, 32.3, 0.65, 0.5], // 2 Meissa
        [-25.6, 23.1, 0.85, 0.3], // 3 Alnitak
        [-27.8, 23.7, 0.90, 0.2], // 4 Alnilam
        [-30.0, 24.3, 0.80, 0.25],// 5 Mintaka
        [-23.9, 17.6, 0.72, 0.3], // 6 Saiph
        [-31.8, 18.2, 0.98, 0.15],// 7 Rigel (blue-silver)
        [-35.0, 30.2, 0.52, 0.6], // 8 Bow top
        [-36.4, 26.8, 0.56, 0.5], // 9 Bow mid
        [-35.6, 23.0, 0.50, 0.6], // 10 Bow low
      ],
      edges: [[0,2],[2,1],[0,3],[1,5],[3,4],[4,5],[3,6],[5,7],[6,7],[1,9],[8,9],[9,10]],
    },
    // Cassiopeia W-crown (high north sky gracefully arching above tree topper & moon)
    {
      stars: [
        [3.2, 30.2, 0.85, 0.75],
        [8.0, 27.2, 0.90, 0.92],
        [12.9, 30.0, 0.94, 0.35],
        [17.8, 26.9, 0.82, 0.45],
        [22.4, 30.8, 0.76, 0.55],
      ],
      edges: [[0,1],[1,2],[2,3],[3,4]],
    },
    // Winter Star Crown arc (Corona Borealis tiara above Castle & Ferris wheel)
    {
      stars: [
        [29.2, 24.2, 0.65, 0.7],
        [32.5, 21.6, 0.74, 0.6],
        [36.6, 20.6, 0.95, 0.4], // Alphecca
        [40.8, 21.5, 0.75, 0.65],
        [44.4, 23.8, 0.66, 0.75],
        [47.2, 26.8, 0.58, 0.55],
      ],
      edges: [[0,1],[1,2],[2,3],[3,4],[4,5]],
    },
    // Northern Cross / Cygnus (west sky for 360° orbit discovery)
    {
      stars: [
        [-64.0, 31.8, 0.95, 0.35], // Deneb
        [-64.2, 25.4, 0.82, 0.65], // Sadr
        [-64.6, 17.8, 0.78, 0.90], // Albireo
        [-72.0, 26.4, 0.72, 0.50], // Wing W
        [-56.4, 24.8, 0.74, 0.50], // Wing E
      ],
      edges: [[0,1],[1,2],[3,1],[1,4]],
    },
    // Southern Winter Dipper / Pleiades arc (south-southeast sky on orbit)
    {
      stars: [
        [134.0, 26.5, 0.85, 0.65],
        [140.5, 29.0, 0.78, 0.45],
        [147.2, 28.4, 0.84, 0.70],
        [152.5, 24.5, 0.88, 0.40],
        [159.4, 25.8, 0.74, 0.60],
        [158.0, 20.2, 0.80, 0.80],
        [151.6, 19.6, 0.76, 0.50],
      ],
      edges: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,3]],
    },
  ];

  const R = 460;
  const linePos = [], lineUv = [], lineSeed = [], lineIdx = [];
  const starPos = [], starMeta = [];
  const segDir = new THREE.Vector3(), midDir = new THREE.Vector3(), side = new THREE.Vector3();
  const pA = new THREE.Vector3(), pB = new THREE.Vector3();
  let lVert = 0, edgeCounter = 0;

  for (const con of defs) {
    const dirs = con.stars.map(([az, el]) => skyDir(az, el));
    for (const [iA, iB] of con.edges) {
      const dA = dirs[iA], dB = dirs[iB];
      pA.copy(dA).multiplyScalar(R);
      pB.copy(dB).multiplyScalar(R);
      segDir.subVectors(pB, pA).normalize();
      midDir.addVectors(dA, dB).normalize();
      side.crossVectors(segDir, midDir).normalize().multiplyScalar(1.15);
      const angMoon = Math.acos(Math.min(1, Math.max(-1, midDir.dot(MOON_VISIBLE_DIR))));
      const phase = ((edgeCounter++) * 0.37) % 1.0;
      const corners = [
        [pA.x - side.x, pA.y - side.y, pA.z - side.z, 0, -1],
        [pA.x + side.x, pA.y + side.y, pA.z + side.z, 0,  1],
        [pB.x + side.x, pB.y + side.y, pB.z + side.z, 1,  1],
        [pB.x - side.x, pB.y - side.y, pB.z - side.z, 1, -1],
      ];
      for (const [x, y, z, u, v] of corners) {
        linePos.push(x, y, z);
        lineUv.push(u, v);
        lineSeed.push(phase, angMoon);
      }
      lineIdx.push(lVert, lVert + 1, lVert + 2, lVert, lVert + 2, lVert + 3);
      lVert += 4;
    }
    con.stars.forEach(([, , mag, warm], idx) => {
      const d = dirs[idx];
      const angMoon = Math.acos(Math.min(1, Math.max(-1, d.dot(MOON_VISIBLE_DIR))));
      const phase = (starPos.length / 3 * 0.173 + mag * 0.5) % 1;
      starPos.push(d.x * (R - 1), d.y * (R - 1), d.z * (R - 1));
      starMeta.push(mag, warm, phase, angMoon);
    });
  }

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
  lineGeo.setAttribute('aUv', new THREE.Float32BufferAttribute(lineUv, 2));
  lineGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(lineSeed, 2));
  lineGeo.setIndex(lineIdx);
  const lineMesh = new THREE.Mesh(lineGeo, new THREE.ShaderMaterial({
    uniforms: skyU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec2 aUv; attribute vec2 aSeed;
      uniform float uGal;
      varying vec2 vUv; varying vec2 vSeed; varying float vSkyReveal;
      void main() {
        vUv = aUv; vSeed = aSeed;
        // Subtle during normal Hero view; smoothly brightens when gazing high overhead or in Galaxy mode
        float camPitchUp = -viewMatrix[1][2];
        float overheadK = smoothstep(0.36, 0.72, camPitchUp);
        vSkyReveal = max(overheadK, clamp(uGal, 0.0, 1.0));
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform vec3 uSkyHor;
      uniform float uTime, uAurora, uMoonPulse, uMoonHalo;
      varying vec2 vUv; varying vec2 vSeed; varying float vSkyReveal;
      void main() {
        // Delicate tapered horological filigree line with smooth analytic Gaussian anti-aliasing (<= 0.22 opacity)
        float crossProfile = exp(-vUv.y * vUv.y * 10.5);
        float toStar = min(vUv.x, 1.0 - vUv.x);
        float endTaper = smoothstep(0.04, 0.29 + 0.06 * vSeed.x, toStar);
        float idleBreath = 0.78 + 0.22 * sin(uTime * 0.48 + vSeed.x * 6.28318);
        // Poetic illumination cascade radiating outward from the visible lunar disc when clicked
        float mp = clamp(uMoonPulse, 0.0, 1.5);
        float waveAng = 1.65 * (1.0 - exp(-mp * 2.4)) + 0.35;
        float delta = (vSeed.y - waveAng) * 2.1;
        float moonReveal = mp * (0.38 + 0.62 * exp(-delta * delta));
        float bead = 0.80 + 0.20 * sin(vUv.x * 42.0);
        float flow = (0.84 + 0.16 * sin(vUv.x * 9.0 - uTime * (1.1 + mp * 4.0) + vSeed.x * 12.0)) * bead;
        float auroraMix = smoothstep(0.25, 0.85, uAurora);
        vec3 goldSilver = mix(vec3(1.0, 0.83, 0.60), vec3(0.83, 0.86, 0.88), auroraMix);
        float haloScale = mix(0.55, 1.0, clamp(uMoonHalo, 0.0, 1.0));
        float dawnK = smoothstep(0.55, 0.95, uSkyHor.r) * smoothstep(0.24, 0.48, uSkyHor.g);
        float linePresence = mix(0.18, 0.92, vSkyReveal);
        float silk = 0.062 * idleBreath * haloScale * crossProfile * linePresence;
        float bloom = moonReveal * (0.46 * crossProfile + 0.12 * exp(-4.2 * vUv.y * vUv.y)) * mix(0.55, 1.0, vSkyReveal);
        float intensity = min((silk + bloom) * endTaper * flow * mix(1.0, 0.14, dawnK), 1.0);
        if (intensity < 0.0008) discard;
        gl_FragColor = vec4(clamp(goldSilver * intensity, 0.0, 1.0), 0.22);
      }`,
  }));
  lineMesh.frustumCulled = false;
  lineMesh.renderOrder = -9;

  const group = new THREE.Group();
  group.name = 'Winter Constellation Filigree';
  group.add(lineMesh, createSkyStars(skyU, starPos, starMeta));
  return group;
}

// One point per star, shared with the wish ritual. Match the old angular
// diameter using the current camera pixel footprint.
export function createSkyStars(skyU, starPos = [], starMeta = []) {
  if (!skyU.uWishPulseIdx) skyU.uWishPulseIdx = { value: -1.0 };
  if (!skyU.uWishPulseStart) skyU.uWishPulseStart = { value: -100.0 };
  if (!skyU.uWishPulseDir) skyU.uWishPulseDir = { value: new THREE.Vector3(0, 0, 0) };
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  starGeo.setAttribute('aMeta', new THREE.Float32BufferAttribute(starMeta, 4));
  const starMesh = new THREE.Points(starGeo, new THREE.ShaderMaterial({
    uniforms: skyU, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec4 aMeta;
      uniform float uPixel, uTime, uWishPulseIdx, uWishPulseStart;
      uniform vec3 uWishPulseDir;
      varying vec4 vMeta;
      varying float vWishPulse;
      void main() {
        vMeta = aMeta;
        float wishPulse = 1.0;
        if (aMeta.w < 0.0 && uWishPulseIdx >= 0.0) {
          float age = uTime - uWishPulseStart;
          if (age >= 0.0 && age < 4.5) {
            float dirLen = dot(uWishPulseDir, uWishPulseDir);
            bool byMeta = (aMeta.w < -1.5) && (abs((-aMeta.w - 1.0) - uWishPulseIdx) < 0.5);
            bool byDir = (dirLen > 0.25) && (dot(safeNormalize3(position), uWishPulseDir) > 0.9999);
            if (byMeta || byDir) {
              wishPulse = 1.0 + 1.45 * exp(-1.2 * age) * (0.5 + 0.5 * cos(age * 7.5));
            }
          }
        }
        vWishPulse = wishPulse;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        float pulseScale = mix(1.0, 1.38, clamp((wishPulse - 1.0) / 1.45, 0.0, 1.0));
        float sizePx = (4.8 + 2.9 * aMeta.x) * pulseScale / max(gl_Position.w * uPixel, 1e-4);
        gl_PointSize = clamp(sizePx, aMeta.w < 0.0 ? 13.0 : 2.0, 62.0);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform vec3 uSkyHor;
      uniform float uTime, uAurora, uMoonPulse, uMoonHalo;
      varying vec4 vMeta;
      varying float vWishPulse;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        float core = exp(-r2 * 24.0);
        float flare = exp(-abs(q.x) * 18.0 - abs(q.y) * 3.8) + exp(-abs(q.y) * 18.0 - abs(q.x) * 3.8);
        float halo = exp(-r2 * 5.2) * 0.22;
        float tw = 0.88 + 0.12 * sin(uTime * (1.2 + vMeta.z * 2.0) + vMeta.z * 37.0);
        float mp = clamp(uMoonPulse, 0.0, 1.5);
        float pulseBoost = 1.0 + mp * (0.95 + 0.65 * exp(-max(vMeta.w, 0.0) * 1.4));
        vec3 baseCol = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.87, 0.62), vMeta.y);
        float auroraCrisp = smoothstep(0.45, 0.92, uAurora);
        baseCol = mix(baseCol, vec3(0.76, 0.95, 1.0), auroraCrisp * 0.48);
        float dawnK = smoothstep(0.55, 0.95, uSkyHor.r) * smoothstep(0.24, 0.48, uSkyHor.g);
        float noirStarK = invSmooth(0.48, 0.68, uMoonHalo) * (1.0 - dawnK) * invSmooth(0.02, 0.10, uAurora);
        baseCol = mix(baseCol, vec3(1.0, 0.90, 0.68), noirStarK * 0.28 * vMeta.y);
        float flareBoost = 0.28 + 0.30 * mp + 0.14 * auroraCrisp + 0.10 * noirStarK;
        float alpha = (core * (1.15 + 0.14 * auroraCrisp) + flare * flareBoost + halo) * vMeta.x * tw * pulseBoost;
        alpha *= mix(0.65, 1.0, clamp(uMoonHalo + 0.28 * noirStarK, 0.0, 1.0)) * mix(1.0, 0.24, dawnK);
        // Negative moon distance marks a personal wish. Keep it visible at dawn and pulse cleanly on click.
        if (vMeta.w < 0.0) {
          baseCol = mix(vec3(0.78, 0.91, 1.0), vec3(1.0, 0.74, 0.32), vMeta.y);
          float boostK = clamp((vWishPulse - 1.0) / 1.45, 0.0, 1.0);
          baseCol = mix(baseCol, vec3(1.0, 0.90, 0.68), boostK * 0.42);
          alpha = (core * 2.15 + flare * (0.86 + 0.55 * boostK) + halo * (1.0 + 0.85 * boostK)) * (0.58 + 0.52 * tw) * vWishPulse;
        }
        if (alpha < 0.004) discard;
        vec3 outRgb = baseCol * alpha * 0.72;
        float outPeak = max(outRgb.r, max(outRgb.g, outRgb.b));
        if (outPeak > 2.2) outRgb *= 2.2 / outPeak;
        gl_FragColor = vec4(outRgb, 1.0);
      }`,
  }));
  starMesh.frustumCulled = false;
  starMesh.renderOrder = -9;

  starMesh.name = 'PalaceSkyStars';
  return starMesh;
}

// Both domes share world-space lighting. Omit subpixel stars in the filtered reflection.
export const SKY_FRAGMENT = /* glsl */`
${GLSL_COMMON}
${GLSL_AURORA_RICH}
uniform vec3 uMoonDir, uSky, uSkyHor, uBurstPos, uBurstColor;
uniform float uTime, uAurora, uAuroraConfess, uAuroraArcCenter, uBurstEnergy, uMoonPulse, uMoonHalo;
varying vec3 vDir;
// Project onto a high wind-sheared layer without an azimuth seam.
// RGB is in-scattered radiance, alpha is the optical coverage.
vec4 cirrus(vec3 d, float twilight) {
  float belt = smoothstep(0.03, 0.145, d.y) * invSmooth(0.28, 0.46, d.y);
  if (belt <= 0.0) return vec4(0.0);
  vec2 p = d.xz / max(0.2, d.y + 0.22) + uTime * vec2(0.007, 0.0016);
  float curl = vnoise(p * 1.85 + vec2(3.1, -2.7)) - 0.5;
  vec2 q = vec2(1.65 * p.x, 7.2 * p.y + 0.86 * p.x + 1.25 * curl);
  float silk = 0.56 * vnoise(q) + 0.29 * vnoise(q * 2.07 + 4.7)
             + 0.15 * vnoise(q * 4.19 - 3.2);
  float veil = belt * smoothstep(0.34, 0.81, silk) * 0.29;
  float facing = max(dot(d, uMoonDir), 0.0);
  float light = facing * facing;
  vec3 silver = uSkyHor + vec3(0.068, 0.089, 0.128) * (0.16 + 0.84 * light) * uMoonHalo;
  float dawnCloud = smoothstep(0.55, 0.95, uSkyHor.r) * smoothstep(0.24, 0.48, uSkyHor.g);
  vec3 duskBlush = mix(uSkyHor, vec3(1.0, 0.51, 0.22), 0.18 + 0.38 * light);
  vec3 dawnGold = mix(vec3(1.0, 0.62, 0.50), vec3(1.0, 0.78, 0.48), 0.36 + 0.48 * light);
  vec3 blush = mix(duskBlush, dawnGold, dawnCloud);
  return vec4(mix(silver, blush, twilight), veil * (1.0 + 0.24 * dawnCloud));
}

void main(){
  vec3 d = safeNormalize3(vDir); float h = d.y;
  // Follow the interpolated horizon through theme changes. Keep the afterglow low.
  float twilight = smoothstep(0.0, 0.30, uSkyHor.r - uSkyHor.b);
  // Strictly 0.0 for themes 0..3 (uSkyHor.r <= 0.48); rises only for warm Champagne-Apricot & Rose-Gold Alpine Dawn.
  float dawnK = smoothstep(0.55, 0.95, uSkyHor.r) * smoothstep(0.24, 0.48, uSkyHor.g);
  float duskK = twilight * (1.0 - dawnK);
  float noirK = invSmooth(0.48, 0.68, uMoonHalo) * (1.0 - dawnK) * (1.0 - twilight) * invSmooth(0.02, 0.10, uAurora);
  vec3 skyZenith = mix(uSky, uSky * vec3(0.84, 0.95, 1.22), dawnK);
  vec3 col = mix(uSkyHor, skyZenith, smoothstep(-0.05, 0.58, h));
  // Painterly rose-lavender morning mid-sky bridging rose-champagne alpenglow to crisp cold Alpine indigo aloft
  vec3 duskMid = mix(vec3(0.073, 0.066, 0.245), vec3(0.54, 0.31, 0.38), clamp(dawnK * 1.15, 0.0, 1.0));
  vec3 dusk = mix(uSkyHor, duskMid, smoothstep(0.02, mix(0.31, 0.25, dawnK), h));
  col = mix(col, mix(dusk, skyZenith, smoothstep(mix(0.21, 0.19, dawnK), mix(0.54, 0.48, dawnK), h)), twilight);
  // Soft cool-silver horizon rim (0°..8° elevation) behind mountain ridges — restrained on night themes,
  // with a subtle velvet obsidian-champagne separation rim for Black-Gold Luxury so distant Alps never crush to black
  if (h > -0.03 && h < 0.22) {
    float horRimBand = smoothstep(-0.02, 0.032, h) * exp(-max(0.0, h - 0.015) * 14.5) * invSmooth(0.11, 0.21, h);
    float horMoonBias = 0.58 + 0.42 * max(dot(d, uMoonDir), 0.0);
    float horNightScale = mix(0.28, 1.0, clamp(uMoonHalo, 0.0, 1.0)) * (1.0 - 0.65 * twilight) * (1.0 - dawnK);
    vec3 horRimCol = mix(vec3(0.016, 0.028, 0.053), vec3(0.038, 0.050, 0.078), horMoonBias * 0.65);
    horRimCol = mix(horRimCol, vec3(0.015, 0.054, 0.072), clamp(uAurora * 0.55, 0.0, 0.65));
    col += horRimCol * horRimBand * horMoonBias * horNightScale;
    col += vec3(0.026, 0.024, 0.033) * horRimBand * (0.72 + 0.28 * horMoonBias) * noirK;
    // Velvet coral-rose sunset afterglow ribbon hugging the horizon in Twilight Dusk
    col += vec3(0.155, 0.052, 0.072) * horRimBand * (0.68 + 0.32 * smoothstep(-0.45, 0.72, -d.x)) * duskK;
  }
  if (dawnK > 0.001) {
    // Luminous oil-painted Alpine Rose-Gold Dawn: rose-champagne horizon scattering belt + silky rose alpenglow + cool indigo sky aloft
    float northBand = smoothstep(-0.32, 0.84, -d.z);
    float lowBand = smoothstep(-0.035, 0.052, h) * exp(-max(0.0, h - 0.020) * 7.6);
    float roseBelt = smoothstep(0.008, 0.115, h) * exp(-max(0.0, h - 0.088) * 5.2);
    float highMist = smoothstep(0.08, 0.22, h) * exp(-max(0.0, h - 0.17) * 5.8);
    vec3 dawnDir = safeNormalize3(vec3(0.18, 0.072, -0.981));
    float sunAlign = max(dot(d, dawnDir), 0.0);
    float sunCore = safePow(sunAlign, 8.0) * smoothstep(-0.02, 0.065, h) * exp(-max(0.0, h - 0.058) * 4.8);
    float sunAura = safePow(sunAlign, 3.0) * smoothstep(0.0, 0.14, h) * exp(-max(0.0, h - 0.09) * 4.4);
    vec3 alpenGlow = vec3(0.44, 0.24, 0.125) * (0.35 + 0.65 * northBand) * lowBand
                   + vec3(0.27, 0.135, 0.135) * (0.45 + 0.55 * northBand) * roseBelt
                   + vec3(0.085, 0.070, 0.145) * highMist
                   + vec3(0.62, 0.37, 0.17) * sunCore
                   + vec3(0.22, 0.125, 0.095) * sunAura;
    col += alpenGlow * dawnK;
  }
  // Poetic diagonal winter Milky Way star-dust arc sweeping behind the Palace Dome & Hilltop Castle
  vec3 mwN = safeNormalize3(vec3(0.396, -0.768, -0.506));
  float dm = dot(d, mwN) * 4.4;
  float bandWide = exp(-(dm * dm) * 0.58);
  float bandCore = exp(-(dm * dm) * 2.45);
  float mwCloud = 0.52 + 0.48 * vnoise(d.xz * 7.5 + d.y * 5.2)
                + 0.22 * (vnoise(d.xy * 17.0 - d.z * 9.0) - 0.5);
  // Delicate Great-Rift interstellar dust lane carving contrast through the center of the arc
  float riftShift = (vnoise(d.xz * 6.0 + vec2(2.3, -1.7)) - 0.5) * 0.34;
  float riftMask = exp(-((dm - riftShift) * 3.8) * ((dm - riftShift) * 3.8))
                 * smoothstep(0.32, 0.78, vnoise(d.xy * 13.5 + d.z * 8.0));
  float mwElev = smoothstep(-0.02, 0.24, h);
  float mwVis = mix(0.46, 1.0, clamp(uMoonHalo, 0.0, 1.0));
  float mwDust = clamp((bandWide * 0.48 + bandCore * 0.92) * mwCloud * (1.0 - 0.56 * riftMask), 0.0, 1.35);
  float coreWarm = smoothstep(0.35, 0.85, vnoise(d.xz * 12.0 - d.y * 7.0)) * bandCore;
  vec3 mwCol = mix(vec3(0.036, 0.056, 0.112), vec3(0.095, 0.088, 0.094), coreWarm * 0.65);
  col += mwCol * mwDust * mwElev * mwVis * mix(1.0, 0.18, dawnK);
  float band = clamp(bandWide * 0.65 + bandCore * 0.55, 0.0, 1.0);
  // Restrained aurora on Warm Gold Night (uAurora~0.15 -> gain~0.26), grand on Aurora Ice (uAurora=1.0 -> 1.0).
  // During confession (uAuroraConfess > 0), deepen the night vault gently & keep aurora gain calibrated (~0.45)
  // so high-arched ruby-rose/champagne curtains crown the sky while hearts shine against deep velvet indigo.
  float baseAurora = uAurora > 0.001
    ? (mix(0.26, 1.0, smoothstep(0.15, 1.0, uAurora)) * smoothstep(0.0, 0.12, uAurora) + max(0.0, uAurora - 1.0) * 0.55)
    : 0.0;
  float confessK = clamp(uAuroraConfess, 0.0, 1.0);
  col *= mix(1.0, 0.76, confessK * (1.0 - dawnK));
  float auroraBoost = max(baseAurora * (1.0 + 0.22 * clamp(uMoonPulse, 0.0, 1.0)) * mix(1.0, 0.52, confessK), confessK * 0.45 * mix(1.0, 0.45, dawnK));
  col += auroraLight(d, uTime, auroraBoost, confessK, uAuroraArcCenter);
  vec4 cloud = cirrus(d, twilight);
  float cloudMix = cloud.a * mix(1.0, 0.52, confessK);
  float trans = 1.0 - cloudMix;
  // Only the disc and its corona move. Clouds and scene lighting still use uMoonDir.
  vec3 moonVisDir = normalize(vec3(0.43, 0.34, -0.835));
  float ang = 2.0*asin(clamp(0.5*length(d-moonVisDir),0.0,1.0));
  float R = 0.0248;
  float disc = invSmooth(R-0.0012,R+0.0012,ang);
  vec3 tang = safeNormalize3(cross(moonVisDir,vec3(0.0,1.0,0.0)));
  vec3 bit = cross(tang,moonVisDir);
  vec2 mp = vec2(dot(d,tang),dot(d,bit))/R;
  float limb = sqrt(max(0.0,1.0-dot(mp,mp)));
  float maria = vnoise(mp*2.3+3.0)*0.44+vnoise(mp*6.3)*0.23
              + 0.32*invSmooth(0.14,0.69,length((mp-vec2(-0.32,0.23))*vec2(1.3,0.86)))
              + 0.29*invSmooth(0.11,0.43,length(mp-vec2(0.34,-0.12)));
  vec3 moon = vec3(1.0,0.968,0.905)*(0.65+0.35*limb)*(1.0-0.41*smoothstep(0.39,0.73,maria));
  float ha = (ang - 0.116)*36.0;
  float mpulse = clamp(uMoonPulse,0.0,1.5);
  float ha2 = (ang-(0.06+mpulse*0.09))*42.0;
  // Crisp delicate silver-ivory lunar corona & frosted winter ice-crystal aureole
  float rimDist = max(0.0, ang - R);
  float coronaRing = exp(-((ang - 0.054) * 56.0) * ((ang - 0.054) * 56.0));
  vec3 halo = vec3(0.24,0.34,0.60)*exp(-ang*6.8)*(0.062+mpulse*0.10)
            + vec3(0.68,0.74,0.88)*exp(-rimDist*32.0)*(0.125+mpulse*0.14)
            + vec3(0.96,0.94,0.88)*exp(-rimDist*96.0)*(0.14+mpulse*0.12)
            + vec3(0.84,0.86,0.94)*coronaRing*(0.042+mpulse*0.05);
  halo += vec3(0.58,0.66,0.86)*exp(-ha*ha)*(0.028+mpulse*0.06);
  halo += vec3(0.95,0.84,0.58)*exp(-ha2*ha2)*mpulse*0.14;
  halo *= 0.68;
  float moonMask = mix(1.0, 0.05, dawnK);
  col = mix(col + halo * uMoonHalo * moonMask, moon * (1.16 + mpulse * 0.22), disc * moonMask);
  col = mix(col, cloud.rgb + halo * (0.45 * uMoonHalo * moonMask), cloudMix);
  // Transient firework illumination scattering across thin cirrus clouds & night haze
  if (uBurstEnergy > 0.001) {
    vec3 burstDir = dot(uBurstPos, uBurstPos) > 4.0
      ? safeNormalize3(uBurstPos - cameraPosition)
      : safeNormalize3(uBurstPos);
    float burstAlign = max(dot(d, burstDir), 0.0);
    float burstCone = safePow(burstAlign, 16.0);
    float burstWide = safePow(burstAlign, 5.0);
    float burstElev = smoothstep(-0.02, 0.12, h);
    float cloudLit = 0.48 + 1.32 * cloud.a;
    col += uBurstColor * uBurstEnergy * (burstCone * 0.22 * cloudLit + burstWide * 0.028 * (0.35 + cloud.a)) * burstElev;
  }
  #ifndef ICE_MIRROR
  // Three-tier astronomical starfield: power-law magnitude pow(rank, 3.6) + gentle breathing twinkle
  // separates quiet distant stardust & bright hero stars from active foreground snow.
  float skyFootprint = length(fwidth(d));
  if (h > -0.02) {
    float dawnStarFade = mix(1.0, 0.24, dawnK);
    float duskStarElev = mix(1.0, smoothstep(0.05, 0.23, h), duskK * 0.65);
    float auroraStarK = smoothstep(0.45, 0.92, uAurora) * (1.0 - confessK);
    float elevStar = smoothstep(-0.02, 0.15, h) * (1.0 - disc) * dawnStarFade * duskStarElev;
    vec3 sd = d * 280.0; vec3 c = floor(sd); float hs = hash31(c);
    float th = 0.9916 - band * 0.0072;
    if (hs > th) {
      vec3 f = fract(sd) - 0.5; float r = length(f.xy + f.z * 0.3);
      float rank = clamp((hs - th) / max(1.0 - th, 1e-4), 0.0, 1.0);
      float mag = safePow(rank, 3.6);
      float starRad = mix(0.14, 0.23, smoothstep(0.55, 1.0, rank));
      float aaRad = max(starRad, skyFootprint * 280.0 * 0.65);
      float seedPhase = fract(hs * 17.31);
      float tw = 0.91 + 0.09 * sin(uTime * (0.7 + seedPhase * 1.5) + hs * 50.0);
      float themeStarGain = 1.0 + 0.20 * auroraStarK + 0.22 * noirK * smoothstep(0.35, 1.0, rank);
      float b = invSmooth(0.0, aaRad, r) * (starRad / aaRad) * (0.08 * rank + 1.32 * mag) * tw * themeStarGain;
      float temp = fract(hs * 97.13);
      vec3 sc = temp < 0.45
        ? mix(vec3(0.72, 0.85, 1.0), vec3(0.92, 0.95, 1.0), temp / 0.45)
        : mix(vec3(0.96, 0.94, 0.90), vec3(1.0, 0.84, 0.58), (temp - 0.45) / 0.55);
      sc = mix(sc, vec3(0.76, 0.95, 1.0), auroraStarK * 0.28);
      sc = mix(sc, vec3(1.0, 0.90, 0.68), noirK * 0.25 * smoothstep(0.45, 0.95, temp));
      col += sc * b * trans * 1.75 * elevStar;
    }
    // Fine embedded Milky Way distant stardust pinpoints (calm & recessed)
    if (band > 0.14) {
      vec3 sd2 = d * 490.0; vec3 c2 = floor(sd2); float hs2 = hash31(c2);
      float th2 = 0.9942 - band * 0.0095;
      if (hs2 > th2) {
        vec3 f2 = fract(sd2) - 0.5; float r2 = length(f2.xy + f2.z * 0.35);
        float rank2 = clamp((hs2 - th2) / max(1.0 - th2, 1e-4), 0.0, 1.0);
        float mag2 = safePow(rank2, 2.4);
        float starRad2 = 0.18;
        float aaRad2 = max(starRad2, skyFootprint * 490.0 * 0.65);
        float tw2 = 0.94 + 0.06 * sin(uTime * (0.5 + fract(hs2 * 23.1) * 1.1) + hs2 * 83.0);
        float b2 = invSmooth(0.0, aaRad2, r2) * (starRad2 / aaRad2) * (0.10 * rank2 + 0.90 * mag2) * tw2 * band;
        vec3 sc2 = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.88, 0.66), fract(hs2 * 61.7));
        col += sc2 * b2 * trans * 0.56 * elevStar * mwVis;
      }
    }
  }
  #endif
  gl_FragColor = vec4(clamp(col, 0.0, 2.2), 1.0);
}`;

export function buildEnv(scene, textures, extra = {}) {
  const out = {};
  const th = THEMES[0];
  const color = (rgb) => ({ value: new THREE.Color(...rgb) });
  const alpineU = {
    ...fogUniforms, uMoonDir: { value: MOON_DIR },
    uMtnSnow: color(th.mtnSnow), uMtnRock: color(th.mtnRock),
    uHazeCol: fogUniforms.uFogHazeCol, uHazeAmt: fogUniforms.uFogHazeAmt,
  };
  // ---------------------------------------------------------------- sky
  const skyU = {
    uMoonDir: alpineU.uMoonDir, uTime: { value: 0 }, uPixel: { value: 0.001 }, uAurora: { value: th.aurora },
    uAuroraConfess: { value: 0 }, uAuroraArcCenter: { value: 0 },
    uBurstPos: { value: new THREE.Vector3(0, 32, -30) },
    uBurstColor: { value: new THREE.Color(1, 0.45, 0.48) },
    uBurstEnergy: { value: 0 },
    uWishPulseIdx: { value: -1.0 }, uWishPulseStart: { value: -100.0 },
    uWishPulseDir: { value: new THREE.Vector3(0, 0, 0) },
    uMoonPulse: { value: 0 }, uMoonHalo: fogUniforms.uFogMoonHalo,
    uSky: color(th.sky), uSkyHor: fogUniforms.uFogSkyHor,
    uGal: { value: 0 },
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(520, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: skyU,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: SKY_FRAGMENT,
  }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  const constellationGroup = buildConstellationSky(skyU);
  const palaceStarsMesh = constellationGroup.getObjectByName('PalaceSkyStars');
  scene.add(constellationGroup);
  out.skyU = skyU;
  out.MOON_VISIBLE_DIR = MOON_VISIBLE_DIR;
  out.iceSurface = iceSurface;
  out.setAuroraConfess = (amount, arcCenter) => {
    skyU.uAuroraConfess.value = Number.isFinite(amount) ? Math.max(0, Math.min(1, amount)) : 0;
    if (Number.isFinite(arcCenter)) skyU.uAuroraArcCenter.value = arcCenter;
  };
  out.setFireworkFlash = (pos, colVal, energy = 0) => {
    if (pos) {
      if (Array.isArray(pos)) skyU.uBurstPos.value.fromArray(pos);
      else if (typeof pos.x === 'number') skyU.uBurstPos.value.set(pos.x, pos.y, pos.z);
    }
    if (colVal) {
      if (colVal.isColor) skyU.uBurstColor.value.copy(colVal);
      else if (Array.isArray(colVal)) skyU.uBurstColor.value.fromArray(colVal);
      else if (typeof colVal.r === 'number') skyU.uBurstColor.value.setRGB(colVal.r, colVal.g, colVal.b);
    }
    skyU.uBurstEnergy.value = Number.isFinite(energy) ? Math.max(0, Math.min(2.0, energy)) : 0;
    setIceFireworkFlash(pos, colVal, energy);
  };
  out.pulseWishStar = (starIdx, now = skyU.uTime.value) => {
    const idx = Number(starIdx);
    if (!Number.isFinite(idx) || idx < 0) {
      skyU.uWishPulseIdx.value = -1.0;
      skyU.uWishPulseDir.value.set(0, 0, 0);
      return false;
    }
    skyU.uWishPulseIdx.value = idx;
    skyU.uWishPulseStart.value = Number.isFinite(now) ? now : skyU.uTime.value;
    const starsObj = palaceStarsMesh || scene.getObjectByName?.('PalaceSkyStars');
    const posAttr = starsObj?.geometry?.attributes?.position;
    if (posAttr && idx < posAttr.count) {
      skyU.uWishPulseDir.value.fromBufferAttribute(posAttr, idx).normalize();
    } else {
      skyU.uWishPulseDir.value.set(0, 0, 0);
    }
    return true;
  };

  // ---------------------------------------------------------------- ground: mirror-ice rink + cobblestone plaza + snow hills
  const pools = []; for (let i = 0; i < MAX_POOLS; i++) pools.push(new THREE.Vector4(0, -100, 0, 0));
  const poolCols = []; for (let i = 0; i < MAX_POOLS; i++) poolCols.push(new THREE.Vector3(1, 0.6, 0.3));
  const groundU = {
    ...fogUniforms, ...iceUniforms(extra),
    uMoonDir: alpineU.uMoonDir, uSkyHor: skyU.uSkyHor,
    uPools: { value: pools },
    uPoolCols: { value: poolCols },
    uTime: { value: 0 },
    uTreeGlow: { value: 0 },
    uBulbA: { value: new THREE.Color(1, 0.62, 0.24) },
    uCobble: { value: textures.cobble },
  };
  // Adaptive radial rings: sparse across dead-flat r<=56.01 estate plateau, 1.0m guard rings across
  // r=56.01..64.01 around Main Palace rear corners, and smooth 2.7m..5.6m rings across outer snow hills.
  const groundSegA = 144;
  const groundRadii = [0, 11.5, 24.0, 36.5, 48.5, 56.01];
  for (let k = 1; k <= 8; k++) groundRadii.push(56.01 + k * 1.0);
  for (let k = 1; k <= 23; k++) groundRadii.push(64.01 + k * 2.7);
  const rMidEnd = groundRadii[groundRadii.length - 1];
  for (let k = 1; k <= 24; k++) groundRadii.push(rMidEnd + (260 - rMidEnd) * (k / 24));
  const groundSegR = groundRadii.length - 1;
  const gGeo = new THREE.RingGeometry(0, 260, groundSegA, groundSegR);
  const gp = gGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    const row = Math.floor(i / (groundSegA + 1));
    const radius = groundRadii[row];
    const angle = (i % (groundSegA + 1)) * Math.PI * 2 / groundSegA;
    gp.setXYZ(i, Math.cos(angle) * radius, 0, -Math.sin(angle) * radius);
  }
  gGeo.computeBoundingSphere();
  gGeo.deleteAttribute('uv');
  gGeo.deleteAttribute('normal');
  const ground = new THREE.Mesh(gGeo, new THREE.ShaderMaterial({
    uniforms: groundU,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      varying vec3 vW; varying vec3 vN;
      float hgt(vec2 p) {
        float r = length(p);
        // The 56.01 m guard ring covers the whole plateau, including triangle chords.
        if (r <= 56.02) return 0.0;
        float micro = vnoise(p * 0.9) * 0.015 * smoothstep(56.02, 58.0, r);
        vec2 pd = max(vec2(abs(p.x) - 26.5, max(-54.5 - p.y, p.y + 34.0)), vec2(0.0));
        float padClear = smoothstep(0.0, 3.8, length(pd));
        return micro + (vnoise(p * 0.055) * 2.9 + vnoise(p * 0.19) * 0.55) * smoothstep(56.02, 74.0, r) * padClear;
      }
      void main(){
        vec3 p = position; p.y = hgt(p.xz) - 0.02;
        float e = 0.15;
        vN = safeNormalize3(vec3(hgt(p.xz - vec2(e,0)) - hgt(p.xz + vec2(e,0)), 2.0 * e, hgt(p.xz - vec2(0,e)) - hgt(p.xz + vec2(0,e))));
        vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform vec3 uMoonDir, uSkyHor; uniform vec4 uPools[${MAX_POOLS}]; uniform vec3 uPoolCols[${MAX_POOLS}];
      uniform sampler2D uCobble;
      uniform float uTreeGlow; uniform vec3 uBulbA;
      ${ICE_SURFACE}
      varying vec3 vW; varying vec3 vN;
      float brassLine(float dist, float halfW, float fp) {
        float w = max(halfW, fp * 0.92);
        return invSmooth(w * 0.35, w * 1.45, abs(dist)) * clamp(halfW / w, 0.24, 1.0);
      }
      void main(){
        vec3 V = safeNormalize3(cameraPosition - vW);
        float ndl = max(dot(vN, uMoonDir), 0.0);
        float dawnK = smoothstep(0.55, 0.95, uSkyHor.r) * smoothstep(0.24, 0.48, uSkyHor.g);
        // Deep velvet midnight snow base (warming softly into rose-champagne morning bounce in Dawn theme)
        vec3 snowCol = vec3(0.011, 0.017, 0.038) + vec3(0.058, 0.080, 0.145) * ndl;
        snowCol = mix(snowCol, vec3(0.068, 0.056, 0.064) + vec3(0.165, 0.118, 0.092) * ndl, dawnK * 0.72);
        vec2 p = vW.xz;
        float r = length(p);
        // Subtle low-frequency snowfield tonal undulation (~+-5%) eliminating flat-board feel
        float snowWave = (vnoise(p * 0.075 + vec2(1.7, -2.3)) * 0.65 + vnoise(p * 0.19 - vec2(4.1, 2.9)) * 0.35 - 0.5) * 2.0;
        float snowZone = clamp(invSmooth(4.2, 4.7, r) + smoothstep(11.3, 12.6, r), 0.0, 1.0);
        snowCol *= 1.0 + snowWave * 0.055 * snowZone;
        snowCol += mix(vec3(-0.002, -0.001, 0.003), vec3(0.005, 0.007, 0.012), smoothstep(-0.35, 0.55, snowWave))
                 * snowZone * smoothstep(14.0, 26.0, r) * (1.0 - dawnK * 0.65);
        float footprint = max(length(dFdx(p)), length(dFdy(p)));

        // Evaluate live warm light pools early so fire braziers & kiosks physically melt snow into glossy wet stone
        vec3 pl = vec3(0.0);
        for (int i = 0; i < ${MAX_POOLS}; i++) {
          vec4 P = uPools[i]; if (P.w <= 0.0) continue;
          vec3 dv = vW - P.xyz; float d2 = dot(dv, dv);
          pl += uPoolCols[i] * P.w / (1.0 + d2 * 0.54);
        }
        float brazierZone = max(
          invSmooth(1.8, 4.8, length(p - vec2(-6.85, 11.40))),
          invSmooth(1.8, 4.8, length(p - vec2(6.38, 12.01)))
        );
        float kioskZone = max(
          invSmooth(1.6, 4.4, length(p - vec2(-15.0, 5.5))),
          max(
            invSmooth(1.6, 4.4, length(p - vec2(15.2, 3.5))),
            invSmooth(1.6, 4.4, length(p - vec2(-7.8, -16.5)))
          )
        );
        float poolWarmth = smoothstep(0.14, 0.72, max(pl.r - pl.b * 0.35, 0.0));
        float fireMelt = clamp(max(max(brazierZone, kioskZone * 0.85), poolWarmth * 0.88), 0.0, 1.0);

        // Grand European Imperial Palace Cour d'Honneur paving (r = 11.8..55.5), keeping r <= 11.6 mirror ice untouched
        float outerEstate = smoothstep(11.35, 11.95, r) * invSmooth(54.2, 55.8, r);
        float stoneMask = 0.0;
        float paleMask = 0.0;
        float brassMask = 0.0;
        float mortarVal = 0.0;
        float wetPatch = 0.0;
        float slabTone = 0.5;
        vec2 stoneSlope = vec2(0.0);
        vec3 stoneTex = vec3(0.65);

        if (outerEstate > 0.001) {
          float ax = abs(p.x);
          float aa = invSmooth(0.035, 0.28, footprint);
          float az = atan(p.y, p.x + (r < 1e-4 ? 1e-4 : 0.0));

          // 1. Formal radial Royal Forecourt (r = 11.8..27.6)
          float forecourt = outerEstate * invSmooth(26.7, 28.1, r);

          // 2. Three ceremonial avenues straight to Main Palace (0,-36) & West/East Wing portals (±30,-2) + South Arrival
          float northAve   = invSmooth(3.35, 3.85, ax) * smoothstep(-37.2, -36.1, p.y) * invSmooth(-11.8, -11.2, p.y);
          float northApron = invSmooth(24.3, 25.5, ax) * smoothstep(-37.2, -36.1, p.y) * invSmooth(-30.3, -29.1, p.y);
          float sideAve    = invSmooth(2.50, 3.00, abs(p.y + 2.0)) * smoothstep(11.3, 12.0, ax) * invSmooth(30.3, 31.3, ax);
          float sideApron  = smoothstep(25.6, 26.8, ax) * invSmooth(30.5, 31.5, ax) * smoothstep(-12.4, -11.4, p.y) * invSmooth(7.4, 8.4, p.y);
          float southWidth = mix(3.75, 4.30, smoothstep(33.0, 35.5, p.y));
          float southAve   = invSmooth(southWidth, southWidth + 0.60, ax) * smoothstep(11.3, 12.0, p.y) * invSmooth(52.8, 54.5, p.y);
          float southLandR = length(vec2(p.x, p.y - 49.8));
          float southLand  = invSmooth(5.35, 6.25, southLandR) * smoothstep(45.2, 46.2, p.y);
          southAve = max(southAve, southLand);

          // 3. Curved Colonnade Promenade sweeping (±24,-36) -> (±35,-24) -> (±34,-12)
          float colDist = abs(length(vec2(ax - 18.0, p.y + 23.0)) - 17.0);
          float colonnadeWalk = invSmooth(2.9, 4.5, colDist)
                              * smoothstep(-37.0, -35.0, p.y) * invSmooth(-11.2, -9.4, p.y)
                              * smoothstep(17.5, 20.5, ax);

          // 4. Crisp formal snow-rimmed garden parterre border walkway beyond forecourt (r ~ 35.4)
          float gardenWalk = invSmooth(0.85, 1.45, abs(r - 35.4)) * smoothstep(-35.5, -31.0, p.y) * invSmooth(34.0, 36.5, p.y);

          float avenueArea = clamp(max(max(northAve, southAve), sideAve), 0.0, 1.0);
          float terraceArea = clamp(max(max(northApron, sideApron), colonnadeWalk), 0.0, 1.0);
          float rawPave = clamp(max(max(forecourt, max(avenueArea, terraceArea)), gardenWalk * 0.88), 0.0, 1.0) * outerEstate;

          // Deep midnight granite symmetry + warm pale-cream Viennese limestone ceremonial walkways & curbs
          float a8 = mod(az + 3.14159265 + 0.39269908, 0.78539816) - 0.39269908;
          float a16 = mod(az + 3.14159265 + 0.19634954, 0.39269908) - 0.19634954;
          float t8 = abs(a8) * r;
          float t16 = abs(a16) * r;
          float ringCurb = clamp(
              invSmooth(0.28, 0.50, abs(r - 12.15))
            + invSmooth(0.24, 0.42, abs(r - 13.80)) * 0.92
            + invSmooth(0.18, 0.34, abs(r - 19.45)) * 0.72
            + invSmooth(0.24, 0.44, abs(r - 22.50)) * 0.92
            + invSmooth(0.28, 0.50, abs(r - 26.85))
            + invSmooth(0.22, 0.40, abs(r - 35.4)) * 0.65 * gardenWalk,
            0.0, 1.0
          );
          float radialSpokes = (
              invSmooth(0.18, 0.36, t8) * 0.92
            + invSmooth(0.08, 0.18, t16) * 0.34 * smoothstep(19.4, 20.0, r)
          ) * smoothstep(12.2, 12.7, r) * invSmooth(26.3, 26.9, r);

          // Ceremonial pale-cream limestone carpets framed by recessed dark granite borders on all 4 axes
          float northCarpet = (invSmooth(2.15, 2.42, ax) + invSmooth(0.16, 0.30, abs(ax - 3.12)) * 0.90)
                            * smoothstep(-37.0, -36.0, p.y) * invSmooth(-12.2, -11.6, p.y);
          float southCurbX  = mix(3.44, 3.92, smoothstep(34.0, 46.0, p.y));
          float southCarpet = (invSmooth(2.40, 2.72, ax) + invSmooth(0.16, 0.32, abs(ax - southCurbX)) * 0.90)
                            * smoothstep(11.6, 12.2, p.y) * invSmooth(52.4, 53.9, p.y);
          float southLandRing = (invSmooth(0.24, 0.44, abs(southLandR - 4.85)) + invSmooth(2.55, 2.95, southLandR) * 0.78)
                              * smoothstep(45.5, 46.3, p.y);
          southCarpet = clamp(max(southCarpet, southLandRing), 0.0, 1.0);
          float sideCarpet  = (invSmooth(1.58, 1.86, abs(p.y + 2.0)) + invSmooth(0.14, 0.28, abs(abs(p.y + 2.0) - 2.38)) * 0.90)
                            * smoothstep(11.6, 12.2, ax) * invSmooth(30.2, 31.0, ax);
          float apronStone  = clamp(northApron * 0.78 + sideApron * 0.72 + colonnadeWalk * 0.60, 0.0, 0.90);
          paleMask = clamp(max(max(ringCurb, radialSpokes), max(max(northCarpet, southCarpet), max(sideCarpet, apronStone))), 0.0, 1.0);

          // Inlaid antique-brass compass ring medallions (r ~ 13.8 & r ~ 22.5) + radial compass rays + avenue inlay rails
          float foreBrassGate = smoothstep(11.8, 12.3, r) * invSmooth(27.0, 27.6, r);
          float ring138 = brassLine(r - 13.60, 0.048, footprint) + brassLine(r - 14.00, 0.048, footprint);
          float ring225 = brassLine(r - 22.28, 0.052, footprint) + brassLine(r - 22.72, 0.052, footprint);
          float tick32 = brassLine(abs(mod(az + 3.14159265 + 0.09817477, 0.19634954) - 0.09817477) * r, 0.032, footprint)
                       * (invSmooth(0.18, 0.26, abs(r - 13.80)) + invSmooth(0.20, 0.28, abs(r - 22.50)));
          // 8 compass-rose diamond star medallions seated on r = 13.8 & r = 22.5 along the 8 primary axes
          float med138d = abs(r - 13.80) + t8 * 1.15;
          float med225d = abs(r - 22.50) + t8 * 0.95;
          float med138 = invSmooth(0.32, 0.44, med138d) * (0.45 + 0.55 * brassLine(med138d - 0.30, 0.055, footprint))
                       + invSmooth(0.10, 0.17, length(vec2(r - 13.80, t8)));
          float med225 = invSmooth(0.42, 0.56, med225d) * (0.45 + 0.55 * brassLine(med225d - 0.38, 0.062, footprint))
                       + invSmooth(0.12, 0.20, length(vec2(r - 22.50, t8)));
          float subDiamond = invSmooth(0.18, 0.28, abs(r - 22.50) + t16 * 1.1) * smoothstep(0.45, 0.75, t8);
          // Delicate radial compass rays & twin ceremonial avenue brass border strips
          float radialBrass = (brassLine(t8, 0.040, footprint) + brassLine(t16, 0.026, footprint) * smoothstep(19.3, 19.8, r) * 0.65)
                            * foreBrassGate;
          float southBrassNorth = brassLine(ax - 2.58, 0.042, footprint) * smoothstep(12.2, 12.8, p.y) * invSmooth(34.4, 35.0, p.y);
          float southBrassOuter = (brassLine(ax - 2.58, 0.042, footprint) * smoothstep(46.0, 46.6, p.y) * invSmooth(52.2, 53.2, p.y)
                                + brassLine(southLandR - 4.25, 0.046, footprint) * smoothstep(45.8, 46.5, p.y));
          float aveBrass = clamp(
              brassLine(ax - 2.34, 0.042, footprint) * smoothstep(-35.8, -34.8, p.y) * invSmooth(-12.6, -12.0, p.y)
            + southBrassNorth + southBrassOuter
            + brassLine(abs(p.y + 2.0) - 1.76, 0.038, footprint) * smoothstep(12.2, 12.8, ax) * invSmooth(29.6, 30.4, ax),
            0.0, 1.0
          );
          brassMask = clamp((ring138 + ring225 + tick32 * 0.55 + (med138 + med225) * 0.92 + subDiamond * 0.72 + radialBrass * 0.85) * foreBrassGate + aveBrass * 0.88, 0.0, 1.0);

          // Anti-aliased dressed ashlar granite & limestone flagstone masonry courses
          float radRow = floor(r * 0.62);
          float radJoint = invSmooth(0.02, 0.062, abs(fract(r * 0.62 + 0.5) - 0.5));
          float angSeg = max(24.0, floor(r * 2.15));
          float angJoint = invSmooth(0.015, 0.056, abs(fract(az * (angSeg / 6.2831853) + 0.5 * mod(radRow, 2.0)) - 0.5));
          float radialMortar = clamp(max(radJoint, angJoint * 0.85), 0.0, 1.0);

          vec2 slabUV = p * 0.52;
          float sx = invSmooth(0.018, 0.056, abs(fract(slabUV.x + 0.5 * mod(floor(slabUV.y), 2.0)) - 0.5));
          float sy = invSmooth(0.018, 0.056, abs(fract(slabUV.y) - 0.5));
          float orthoMortar = clamp(max(sx, sy), 0.0, 1.0);
          float mortar = mix(radialMortar, orthoMortar, clamp(avenueArea + terraceArea, 0.0, 1.0)) * aa;
          mortarVal = mortar;

          // Rich natural stone grain variation using cobble texture + per-flagstone tonal variation + micro slope
          vec3 rawCob = texture2D(uCobble, p * 0.24).rgb;
          float microG = vnoise(p * 3.4);
          float slabSeed = hash21(floor(mix(vec2(radRow, floor(az * 18.0)), slabUV, clamp(avenueArea + terraceArea, 0.0, 1.0))));
          slabTone = slabSeed;
          float stoneVar = (0.80 + 0.30 * dot(rawCob, vec3(0.333))) * (0.86 + 0.28 * slabSeed) * (1.0 - 0.40 * mortar);
          stoneTex = vec3(stoneVar);
          stoneSlope = ((rawCob.rg - 0.5) * 0.72 + vec2(microG - 0.5, vnoise(p * 3.4 + vec2(5.3, -3.1)) - 0.5) * 0.45) * aa;

          // Organic frost-kissed damp stone wetness variation + warm fire-melted glossy stone around braziers & kiosks
          wetPatch = smoothstep(0.20, 0.80, vnoise(p * 0.13) * 0.58 + vnoise(p * 0.36 + vec2(3.7, -2.1)) * 0.42);
          wetPatch = mix(wetPatch, 1.0, fireMelt * 0.88);

          // Organic winter snow-dusted margins outside cleanly swept ceremonial avenues & ring paths
          float ringWalk = clamp(
              invSmooth(0.65, 1.25, abs(r - 13.0)) * 0.92
            + invSmooth(0.55, 1.15, abs(r - 22.5)) * 0.78
            + radialSpokes * 0.55,
            0.0, 1.0
          );
          float cleared = clamp(max(avenueArea, terraceArea), 0.0, 1.0);
          float swept = clamp(max(cleared, ringWalk), 0.0, 1.0);
          float driftMacro = vnoise(p * 0.11 + vec2(2.3, -1.7)) * 0.62 + vnoise(p * 0.27 - vec2(4.1, 3.2)) * 0.38;
          float driftFine = vnoise(p * 0.78 + vec2(-1.4, 5.1));
          float drift = driftMacro * 0.76 + driftFine * 0.24;
          float edgeMargin = smoothstep(23.2, 27.6, r) * (1.0 - cleared * 0.90);
          float outerSnowFade = smoothstep(34.5, 43.5, r) * (1.0 - cleared * 0.88);
          float baySnow = smoothstep(0.32, 0.68, drift + edgeMargin * 0.24) * mix(0.88, 0.04, swept);
          float mortarFrost = mortar * mix(0.29, 0.06, swept) * smoothstep(0.28, 0.72, driftFine);
          float dusting = (baySnow + mortarFrost) * (1.0 - fireMelt * 0.97);
          stoneMask = clamp(rawPave * (1.0 - clamp(dusting, 0.0, 0.94)) * (1.0 - 0.66 * outerSnowFade * (1.0 - fireMelt * 0.7)), 0.0, 1.0);
          // Keep the limestone borders and brass visible against darker swept paving.
          paleMask *= 1.0 - 0.32 * avenueArea * (1.0 - ringCurb);
          snowCol *= 1.0 + 0.26 * outerEstate * (1.0 - swept) * (1.0 - fireMelt);
          brassMask *= stoneMask;
        }

        // Deep midnight-blue-gray dressed granite flagstones vs warm pale-cream ceremonial Viennese limestone
        vec3 graniteTint = mix(vec3(0.84, 0.92, 1.09), vec3(1.09, 1.02, 0.94), slabTone * 0.46);
        vec3 graniteCol = stoneTex * graniteTint * (vec3(0.014, 0.020, 0.040) + vec3(0.048, 0.062, 0.102) * ndl);
        vec3 limestoneCol = stoneTex * (vec3(0.072, 0.068, 0.069) + vec3(0.172, 0.158, 0.148) * ndl);
        // Subtle aged inlaid bronze strips (~38% vs old glowing HUD rings)
        vec3 brassAlbedo = vec3(0.145, 0.102, 0.042) * (0.42 + 0.68 * ndl);
        vec3 paveCol = mix(graniteCol, limestoneCol, paleMask);
        paveCol = mix(paveCol, brassAlbedo, brassMask * 0.52);
        // Fire-melted wet flagstones darken realistically like water-soaked granite/limestone
        paveCol *= mix(1.0, 0.52, fireMelt * stoneMask);
        vec3 groundCol = mix(snowCol, paveCol, stoneMask * 0.94);

        float stoneSpec = mix(1.0, 0.80 + 0.52 * stoneTex.r + 0.28 * paleMask + 0.18 * brassMask, stoneMask);
        vec3 pools = pl / (1.0 + pl * 0.92) * (0.54 + 0.30 * ndl) * stoneSpec;
        vec3 col = groundSurface(vW, V, groundCol, pools, r, footprint);

        // Frosted wet-stone Fresnel specular shimmer & antique-brass compass gleams (strictly r > 11.7 so ice rink is untouched!)
        float courtGate = smoothstep(11.68, 12.18, r) * stoneMask;
        if (courtGate > 0.001) {
          float aoStone = contactAO(p);
          vec3 stoneN = safeNormalize3(vec3(vN.x + stoneSlope.x * 0.082, vN.y, vN.z + stoneSlope.y * 0.082));
          float ndv = clamp(dot(stoneN, V), 0.0, 1.0);
          float fres = 0.036 + 0.964 * safePow(1.0 - ndv, 4.0);
          float wetGlaze = courtGate * (0.40 + 0.60 * wetPatch) * (1.0 - 0.72 * mortarVal) * mix(1.0, 0.78, paleMask);

          // 1) Crisp moonlit silver-champagne grazing specular on frosted damp flagstones
          vec3 hMoon = safeNormalize3(V + uMoonDir);
          float moonSpec = safePow(max(dot(stoneN, hMoon), 0.0), mix(26.0, 74.0, wetPatch));
          vec3 shimmer = mix(vec3(0.58, 0.72, 0.96), vec3(0.92, 0.84, 0.72), 0.24 * fres) * moonSpec * (0.16 + 0.38 * fres) * wetGlaze;
          vec3 skySheen = vec3(0.034, 0.052, 0.096) + 0.26 * max(uSkyHor - uSkyHor.b, vec3(0.0));
          shimmer += skySheen * fres * wetGlaze;

          // 2) Warm champagne-gold Christmas Tree reflection radiating across the damp forecourt
          vec3 lTree = safeNormalize3(vec3(0.0, 5.6, 0.0) - vW);
          vec3 hTree = safeNormalize3(V + lTree);
          float treeFall = invSmooth(11.6, 39.5, r) * uTreeGlow;
          float treeSpec = safePow(max(dot(stoneN, hTree), 0.0), mix(14.0, 40.0, wetPatch));
          shimmer += uBulbA * treeSpec * treeFall * (0.21 + 0.48 * fres) * wetGlaze;

          // 3) Warm Main Palace portico & West/East wing uplight grazing reflections across ceremonial walkways
          vec3 palAnchor = vec3(clamp(p.x, -16.0, 16.0), 5.0, -35.2);
          vec3 lPal = safeNormalize3(palAnchor - vW);
          float palDist = length(vW.xz - palAnchor.xz);
          float palFall = invSmooth(1.5, 28.0, palDist) * smoothstep(-37.0, -33.0, p.y);
          float palSpec = safePow(max(dot(stoneN, safeNormalize3(V + lPal)), 0.0), mix(16.0, 44.0, wetPatch));
          shimmer += vec3(1.0, 0.78, 0.44) * palSpec * palFall * (0.24 + 0.52 * fres) * wetGlaze;

          float wingSide = p.x < 0.0 ? -30.0 : 30.0;
          vec3 wingAnchor = vec3(wingSide, 3.8, clamp(p.y, -10.0, 6.0));
          float wingDist = length(vW.xz - wingAnchor.xz);
          float wingFall = invSmooth(1.0, 18.0, wingDist);
          float wingSpec = safePow(max(dot(stoneN, safeNormalize3(V + safeNormalize3(wingAnchor - vW))), 0.0), 22.0);
          vec3 wingCol = p.x < 0.0 ? vec3(0.76, 0.89, 1.0) : vec3(1.0, 0.75, 0.40);
          shimmer += wingCol * wingSpec * wingFall * (0.17 + 0.38 * fres) * wetGlaze;

          // 4) Local lamp, garden obelisk & fire-melted brazier/kiosk wet-stone grazing sheen
          shimmer += pools * (fres * wetGlaze * 0.84 + (0.28 + 0.92 * fres) * fireMelt * 0.62);

          // 5) Subtle inlaid antique-bronze compass gleam (~38% restrained metallic highlight, zero HUD glow)
          if (brassMask > 0.001) {
            float brassFres = 0.45 + 0.55 * fres;
            float bTree = safePow(max(dot(stoneN, hTree), 0.0), 22.0) * treeFall;
            float bMoon = safePow(max(dot(stoneN, hMoon), 0.0), 38.0);
            float bPal = safePow(max(dot(stoneN, safeNormalize3(V + lPal)), 0.0), 24.0) * palFall;
            vec3 brassGleam = vec3(0.95, 0.78, 0.42) * (0.035 + bTree * 0.68 + bPal * 0.60 + bMoon * 0.40) * brassFres
                            + pools * vec3(0.96, 0.80, 0.46) * 0.52;
            shimmer += brassGleam * brassMask * 0.38;
          }

          // 6) Transient wet-stone firework grazing sheen (zero extra lights)
          if (uBurstEnergy > 0.001) {
            vec3 bVec = uBurstPos - vW;
            float bDist = max(length(bVec), 1.0);
            vec3 bL = bVec / bDist;
            float bSpec = safePow(max(dot(stoneN, safeNormalize3(V + bL)), 0.0), mix(18.0, 48.0, wetPatch));
            float bAtten = 1.0 / (1.0 + bDist * bDist * 0.00018);
            shimmer += uBurstColor * uBurstEnergy * bAtten * (bSpec * (0.20 + 0.44 * fres) + 0.036 * fres) * wetGlaze;
          }

          col += min(shimmer, vec3(0.88)) * (1.0 - aoStone);
        }

        float dist = length(cameraPosition - vW);
        float glint = crystalDust(p, V, footprint) * invSmooth(5.0, 52.0, dist);
        col += (vec3(0.68, 0.78, 1.0) * 0.64 + pools * 1.8) * glint * mix(1.0, 0.55, stoneMask * 0.75);

        // View-dependent diamond snow crystal micro-glints across snow surfaces (shifts smoothly with V, zero time strobe)
        float snowSurface = clamp(invSmooth(4.65, 4.95, r) + smoothstep(10.9, 11.7, r) * (1.0 - stoneMask), 0.0, 1.0);
        if (snowSurface > 0.02 && dist < 44.0) {
          vec2 sc = floor(p * 34.0);
          float sh = hash21(sc);
          if (sh > 0.978) {
            vec2 sf = fract(p * 34.0) - (0.25 + 0.5 * vec2(hash21(sc + 19.3), hash21(sc - 11.7)));
            float dotShape = invSmooth(0.0, clamp(0.18 + footprint * 6.5, 0.18, 0.45), length(sf));
            vec3 facetN = safeNormalize3(vN + vec3(hash21(sc + 3.1) - 0.5, 0.0, hash21(sc + 7.7) - 0.5) * 0.65);
            vec3 reflV = reflect(-V, facetN);
            float mGlint = safePow(max(dot(reflV, uMoonDir), 0.0), 36.0);
            vec3 toTree = safeNormalize3(vec3(0.0, 4.8, 0.0) - vW);
            float tGlint = safePow(max(dot(reflV, toTree), 0.0), 28.0) * invSmooth(4.0, 38.0, r) * uTreeGlow;
            float sparkFade = invSmooth(6.0, 42.0, dist) * invSmooth(0.04, 0.18, footprint) * snowSurface;
            vec3 sparkCol = vec3(0.76, 0.88, 1.0) * mGlint * 1.15 + (uBulbA * tGlint * 0.95 + pools * 0.65 * mGlint);
            col += sparkCol * dotShape * sparkFade * 0.95;
          }
        }

        col = applyFog(col, dist, vW);
        gl_FragColor = vec4(clamp(col, 0.0, 2.2), 1.0);
      }`,
  }));
  scene.add(ground); out.groundU = groundU; out.pools = pools; out.poolCols = poolCols;

  // ---------------------------------------------------------------- soft sculpted drifted snow banks along outer colonnade & park perimeter (1 draw call)
  {
    const bankParts = [];
    const bankRnd = mulberry32(4509);
    const insideAnyRoom = (x, z) =>
      (Math.abs(x) < 25.4 && z < -34.8 && z > -53.2) ||
      (Math.abs(x) > 29.0 && Math.abs(x) < 46.2 && z > -13.2 && z < 9.2);

    const addBankPillow = (cx, cz, rx, ry, rz, yaw) => {
      if (insideAnyRoom(cx, cz)) return;
      const g = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.50);
      const p = g.attributes.position;
      const edges = new Float32Array(p.count);
      const c = Math.cos(yaw), s = Math.sin(yaw);
      for (let i = 0; i < p.count; i++) {
        const lx = p.getX(i), lz = p.getZ(i);
        const rad2 = Math.min(1.0, Math.hypot(lx, lz));
        // Raised-cosine bell profile: zero slope at the outer skirt so drifts melt seamlessly into y = -0.02 snow!
        const bell = 0.5 * (1.0 + Math.cos(rad2 * Math.PI));
        const hProf = bell * bell;
        const und = 1.0 + 0.14 * Math.sin(lx * 3.1 + cx * 0.4) * Math.cos(lz * 2.8 - cz * 0.3);
        const sx = lx * rx;
        const sz = lz * rz;
        const wx = cx + c * sx + s * sz;
        const wz = cz - s * sx + c * sz;
        const wy = hProf * ry * und - 0.022;
        p.setXYZ(i, wx, wy, wz);
        edges[i] = bell;
      }
      g.setAttribute('aEdge', new THREE.BufferAttribute(edges, 1));
      g.computeVertexNormals();
      g.deleteAttribute('uv');
      bankParts.push(g);
    };

    // Softly pillowed winter drifts nestled right outside the West & East curved colonnade perimeters (r ~ 39.5..45.2)
    for (const side of [-1, 1]) {
      const curve = new THREE.CubicBezierCurve3(
        new THREE.Vector3(side * 23.6, 0, -36.4),
        new THREE.Vector3(side * 34.8, 0, -33.4),
        new THREE.Vector3(side * 38.4, 0, -23.6),
        new THREE.Vector3(side * 36.8, 0, -11.6),
      );
      for (let i = 1; i <= 8; i++) {
        const u = 0.12 + (i / 9) * 0.72;
        const pt = curve.getPoint(u);
        const tang = curve.getTangent(u);
        const outLen = Math.hypot(pt.x, pt.z) || 1;
        const ox = pt.x / outLen;
        const oz = pt.z / outLen;
        const off = 1.80 + (i % 2) * 0.65;
        const bx = pt.x + ox * off;
        const bz = pt.z + oz * off;
        const yaw = Math.atan2(tang.x, tang.z);
        addBankPillow(bx, bz, 2.45 + bankRnd() * 0.65, 0.34 + bankRnd() * 0.15, 3.25 + bankRnd() * 0.75, yaw);
      }
      // Subtle low wind-swept snow drifts blended gently across the outer SW/SE park embankment (r ~ 47.6..50.6)
      for (let k = 0; k < 5; k++) {
        const deg = 22 + k * 12.2;
        const rad = THREE.MathUtils.degToRad(deg) * side;
        const rB = 47.8 + (k % 2) * 1.8 + bankRnd() * 0.7;
        const bx = Math.sin(rad) * rB;
        const bz = Math.cos(rad) * rB;
        if (Math.abs(bx) < 8.4) continue;
        addBankPillow(bx, bz, 3.45 + bankRnd() * 0.75, 0.19 + bankRnd() * 0.09, 2.45 + bankRnd() * 0.55, rad);
      }
    }

    if (bankParts.length) {
      const bankGeo = mergeGeometries(bankParts, false);
      bankParts.forEach((g) => g.dispose());
      const bankMesh = new THREE.Mesh(bankGeo, new THREE.ShaderMaterial({
        uniforms: alpineU,
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */`
          ${GLSL_COMMON}
          attribute float aEdge;
          varying vec3 vW, vN;
          varying float vEdge;
          void main() {
            vW = position;
            vN = normal;
            vEdge = aEdge;
            gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
          }`,
        fragmentShader: /* glsl */`
          ${GLSL_COMMON}
          ${FOG}
          uniform vec3 uMoonDir, uMtnSnow;
          varying vec3 vW, vN;
          varying float vEdge;
          void main() {
            float edgeAlpha = smoothstep(0.04, 0.44, vEdge);
            if (edgeAlpha < 0.005) discard;
            vec3 N = safeNormalize3(vN);
            vec3 V = safeNormalize3(cameraPosition - vW);
            float lit = max(0.0, dot(N, uMoonDir));
            float dawnK = smoothstep(0.55, 0.95, uFogSkyHor.r) * smoothstep(0.24, 0.48, uFogSkyHor.g);
            float grain = 0.92 + 0.08 * vnoise(vW.xz * 1.15 + vW.y * 2.0);
            float crestK = smoothstep(0.02, 0.24, vW.y + 0.02);
            // Match exact velvet moonlit outer ground snow luminance (zero detached bright pancake contrast!)
            vec3 baseSnow = vec3(0.011, 0.017, 0.038) + vec3(0.058, 0.080, 0.145) * lit;
            baseSnow = mix(baseSnow, vec3(0.068, 0.056, 0.064) + vec3(0.165, 0.118, 0.092) * lit, dawnK * 0.72);
            // Subtle wind-sculpted moonlit drift crest lift + delicate grazing sheen strictly near drift crown
            vec3 crestLift = mix(vec3(0.014, 0.022, 0.042), vec3(0.048, 0.038, 0.036), dawnK) * (0.28 + 0.72 * lit) * crestK;
            float rim = safePow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.2) * (0.25 + 0.75 * lit) * smoothstep(0.25, 0.72, vEdge);
            vec3 col = (baseSnow + crestLift) * grain + uMtnSnow * rim * 0.11;
            // Gentle warm colonnade grazing bounce strictly on inward colonnade drifts (NOT outer moat park!)
            vec2 inward = -safeNormalize2(vW.xz);
            float colonnadeMask = smoothstep(-38.0, -12.0, vW.z) * (1.0 - smoothstep(41.5, 45.8, length(vW.xz)));
            float inFace = max(0.0, dot(N.xz, inward)) * colonnadeMask;
            col += vec3(0.065, 0.046, 0.024) * inFace * smoothstep(0.03, 0.28, vW.y);
            // Subtle view-dependent diamond snow crystal micro-glints
            float dist = length(cameraPosition - vW);
            vec2 sc = floor(vW.xz * 26.0);
            float sh = hash21(sc);
            if (sh > 0.985 && dist < 52.0) {
              vec3 reflV = reflect(-V, safeNormalize3(N + vec3(hash21(sc + 4.1) - 0.5, 0.0, hash21(sc - 6.3) - 0.5) * 0.55));
              float mGlint = safePow(max(dot(reflV, uMoonDir), 0.0), 34.0);
              col += vec3(0.74, 0.86, 1.0) * mGlint * invSmooth(10.0, 50.0, dist) * 0.42 * edgeAlpha;
            }
            gl_FragColor = vec4(clamp(applyFog(col, dist, vW), 0.0, 2.05), edgeAlpha);
          }`,
      }));
      bankMesh.name = 'Colonnade Perimeter Snow Banks';
      scene.add(bankMesh);
    }
  }

  // ---------------------------------------------------------------- sculpted fractal ridged-noise Alpine mountain range
  let nearRidge;
  {
    const buildRidgeRing = (rMeshStart, rIn, rOut, maxH, segA, segR, seedOff) => {
      const geo = new THREE.PlaneGeometry(1, 1, segA, segR);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i) + 0.5; // 0..1 around angle
        const v = pos.getY(i) + 0.5; // 0..1 radial
        const a = u * Math.PI * 2;
        const r = rMeshStart + (rOut - rMeshStart) * v;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const { y } = evalRidgeRing(x, z, rIn, rOut, maxH, seedOff);
        pos.setXYZ(i, x, y, z);
      }
      geo.computeVertexNormals();
      return geo;
    };
    nearRidge = buildRidgeRing(ridgeMeshIn, innerRadius, outerRadius, NEAR_MAX_H, sectors, rows, 1.3);
    const mGeo = mergeGeometries([
      nearRidge,
      buildRidgeRing(FAR_INNER_R, FAR_INNER_R, FAR_OUTER_R, FAR_MAX_H, 104, 12, 7.9),
    ]);
    const mountains = new THREE.Mesh(mGeo, new THREE.ShaderMaterial({
      uniforms: alpineU,
      vertexShader: `varying vec3 vW, vN; void main(){
        vW = position; vN = normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0);
      }`,
      fragmentShader: /* glsl */`${GLSL_COMMON}${FOG}
        uniform vec3 uMoonDir, uMtnSnow, uMtnRock, uHazeCol;
        uniform float uHazeAmt;
        varying vec3 vW, vN;
        void main(){
          vec3 N = safeNormalize3(vN);
          vec3 V = safeNormalize3(cameraPosition-vW);
          float dist = length(cameraPosition-vW);
          float lit = max(0.0,dot(N,uMoonDir));
          float detail = vnoise(vW.xz*0.28+vW.y*0.12);
          vec2 downhill = safeNormalize2(N.xz);
          float fold = dot(vW.xz,downhill)*0.045+vW.y*0.63;
          float strata = vnoise(vec2(fold+detail,vW.x*0.08+vW.z*0.05));
          float line = 8.0 + 0.073*length(vW.xz) + (vnoise(vW.xz*0.064)-0.5)*10.0;
          float cover = smoothstep(0.45,0.76,N.y+(vW.y-line)*0.026+(detail-0.5)*0.46+(strata-0.5)*0.24);
          vec3 rock = uMtnRock*(0.54+0.69*strata+lit*1.2);
          // Only sun-facing crests pick up the full alpenglow. Keep shaded snow cool.
          float dusk = smoothstep(0.0,0.28,uMtnSnow.r-uMtnSnow.b);
          vec3 shade = mix(uMtnSnow, vec3(0.114,0.158,0.326), dusk);
          vec3 snow = (shade*0.34 + uMtnSnow*0.76*lit)*(0.8+0.2*detail);
          float rim = safePow(1.0-clamp(dot(N,V),0.0,1.0),3.0)*smoothstep(0.02,0.64,lit);
          vec3 col = mix(rock,snow,cover)+uMtnSnow*rim*0.94;
          float silver = invSmooth(0.085,0.30,uHazeAmt);
          float ridge = smoothstep(0.40,0.94,1.0-abs(dot(N,V))) * smoothstep(5.0,19.0,vW.y);
          col += vec3(0.021,0.023,0.027)*silver*ridge;
          float dawnK = smoothstep(0.55, 0.95, uFogSkyHor.r) * smoothstep(0.24, 0.48, uFogSkyHor.g);
          float duskK = smoothstep(0.08, 0.28, uFogSkyHor.r - uFogSkyHor.b) * (1.0 - dawnK);
          float auroraFogK = smoothstep(0.024, 0.038, uFogSkyHor.g - uFogSkyHor.r) * (1.0 - dawnK);
          float noirK = invSmooth(0.11, 0.22, uHazeAmt) * invSmooth(0.48, 0.68, uFogMoonHalo) * (1.0 - dawnK);
          // Theme-authentic oil-painting peak lighting:
          // - Alpine Dawn: warm rose-gold alpenglow on high snow crests contrasting cool alpine-blue shadows
          // - Aurora Crystal: subtle emerald-cyan polar sky sheen on high snow slopes
          // - Black-Gold Luxury: sculpted silver-champagne ridge contours so silhouettes never crush to dead black
          vec3 dawnShadeLift = mix(vec3(0.0), vec3(0.025, 0.045, 0.095) * (1.0 - lit) * cover, dawnK);
          vec3 dawnCrestKiss = vec3(0.32, 0.165, 0.115) * smoothstep(14.0, 52.0, vW.y) * smoothstep(0.05, 0.68, lit) * cover * dawnK;
          vec3 auroraCrestKiss = vec3(0.024, 0.086, 0.096) * smoothstep(10.0, 48.0, vW.y) * (0.45 + 0.55 * lit) * cover * auroraFogK;
          vec3 noirRidgeContour = vec3(0.034, 0.031, 0.038) * ridge * (0.55 + 0.45 * cover) * noirK;
          col += dawnShadeLift + dawnCrestKiss + auroraCrestKiss + noirRidgeContour;
          float mist = exp(-max(0.0, vW.y - 2.2) * 0.11) * uHazeAmt * mix(0.72, 1.08, dawnK);
          col = mix(col, uHazeCol, mist);
          // True luminous aerial perspective + low-altitude valley mist separating Palace Island, Near Alps & Far Alps
          vec3 viewDir = safeNormalize3(vW - cameraPosition);
          vec3 horizonFog = fogHorizonColor(viewDir);
          col = applyValleyMist(col, dist, vW, horizonFog);
          float rWorld = length(vW.xz);
          float farLayer = smoothstep(150.0, 245.0, rWorld);
          float nightScale = (1.0 - dawnK) * mix(0.35, 1.0, clamp(uFogMoonHalo, 0.0, 1.0));
          vec3 aerialBlue = mix(horizonFog, horizonFog * 1.18 + vec3(0.008, 0.016, 0.036) * nightScale, 0.62);
          // Calibrate far-ridge aerial tone per theme so every theme has painterly depth without turning muddy grey or dead black
          aerialBlue = mix(aerialBlue, vec3(0.48, 0.31, 0.27), dawnK * 0.42);
          aerialBlue = mix(aerialBlue, vec3(0.062, 0.052, 0.148), duskK * 0.38);
          aerialBlue = mix(aerialBlue, vec3(0.018, 0.062, 0.088), auroraFogK * 0.28);
          aerialBlue += vec3(0.014, 0.014, 0.021) * noirK;
          float valleyCushion = exp(-max(vW.y - 1.2, 0.0) * 0.16) * smoothstep(58.0, 128.0, dist) * clamp(uHazeAmt * 0.72 + 0.08, 0.08, 0.36);
          col = mix(col, mix(uHazeCol, aerialBlue, 0.55), valleyCushion);
          float interRidgeMist = exp(-max(vW.y - 1.5, 0.0) * 0.13) * smoothstep(145.0, 188.0, rWorld) * clamp(uHazeAmt * 1.15 + 0.10, 0.10, 0.48) * mix(0.68, 1.08, dawnK);
          col = mix(col, max(uHazeCol, aerialBlue * 1.08), interRidgeMist);
          float ridgeAerial = clamp(farLayer * mix(0.34, 0.42, dawnK) + smoothstep(115.0, 290.0, dist) * 0.18 + farLayer * 0.12 * noirK, 0.0, 0.52);
          col = mix(col, aerialBlue, ridgeAerial);
          float attenuation = 1.0 - exp(-dist * uFogDen * 0.52);
          gl_FragColor = vec4(clamp(mix(col, horizonFog, attenuation), 0.0, 2.2), 1.0);
        }`,
    }));
    scene.add(mountains);
  }

  // Narrow fir, snow-laden spruce and a crooked, open-crowned pine.
  const rnd = mulberry32(77);
  function forestGeometry(kind, far) {
    const layers = far ? 3 : [5, 5, 4][kind];
    const parts = [];
    const branchRand = mulberry32(812 + kind);
    for (let i = 0; i < layers; i++) {
      const f = i / (layers - 1);
      const base = (kind === 2 ? 0.29 : 0.105) + f * (kind === 2 ? 0.52 : 0.66);
      const radius = [0.19, 0.33, 0.31][kind] * (1 - 0.69 * f);
      const height = Math.min(1 - base, (far ? 0.50 : 0.36) - f * 0.06);
      const lean = kind === 2 ? 0.095 * f * f : 0;
      if (far) {
        const cone = new THREE.ConeGeometry(radius, height, 5, 1, true);
        const p = cone.attributes.position;
        for (let k = 0; k < p.count; k++) {
          const az = Math.atan2(p.getZ(k), p.getX(k));
          const skirt = Math.max(0, 0.5 - p.getY(k) / height);
          const wave = Math.sin(az * 5 + i * 2.1);
          const spread = 1 + skirt * (0.16 * wave + (kind === 2 ? 0.32 * Math.cos(az + i * 2.2) : 0));
          const drop = skirt * skirt * (0.6 + 0.4 * wave) * [0.034, 0.10, 0.048][kind];
          p.setXYZ(k, p.getX(k) * spread + lean, base + height * (1 - skirt) - drop, p.getZ(k) * spread);
        }
        cone.computeVertexNormals();
        parts.push(cone);
        continue;
      }

      // Each fork has a rounded snow shoulder, a hanging tip and a recessed
      // cleft on either side. Shared ring indices keep the normals continuous.
      const forks = Math.round([5.5, 6.2, 5.0][kind] - 2.0 * f);
      const count = forks * 2;
      const phase = i * 2.39996 + branchRand() * 0.55;
      const vertices = [lean, base + height, 0], indices = [];
      for (let j = 0; j < count; j++) {
        const tip = j % 2 === 0;
        const az = phase + (j + (branchRand() - 0.5) * 0.42) * Math.PI / forks;
        const wave = Math.sin(az * 3 + i * 1.7);
        const reach = radius * (1 + 0.11 * wave + 0.16 * (branchRand() - 0.5)
          + (kind === 2 ? 0.22 * Math.cos(az + i * 2.2) : 0));
        const load = [0.052, 0.095, 0.065][kind] * (0.7 + 0.4 * branchRand()) * (1 - 0.60 * f);
        const shoulder = reach * (tip ? 0.59 : 0.44);
        const end = reach * (tip ? 1.0 : 0.67);
        const level = base + 0.09 * height * wave;
        vertices.push(lean + shoulder * Math.cos(az), level + height * (tip ? 0.43 : 0.36),
          shoulder * Math.sin(az));
        vertices.push(lean + end * Math.cos(az), level + (tip ? -load : 0.08 * height),
          end * Math.sin(az));
        const a = 1 + 2 * j, b = 1 + 2 * ((j + 1) % count);
        indices.push(0, b, a, a, b, a + 1, b, b + 1, a + 1);
      }
      const tier = new THREE.BufferGeometry();
      tier.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      tier.setIndex(indices);
      tier.computeVertexNormals();
      parts.push(tier);
    }
    const bole = new THREE.CylinderGeometry(0.014,0.029,0.54,4,1,true);
    if (!far) bole.deleteAttribute('uv');
    parts.push(bole.translate(0,0.22,0));
    return mergeGeometries(parts);
  }
  const forestMaterial = new THREE.ShaderMaterial({
    uniforms: alpineU,
    vertexShader: `varying vec3 vN, vW; varying float vSnow;
      void main(){
        mat4 transform = modelMatrix*instanceMatrix;
        mat3 m = mat3(transform);
        vec3 scaleSq = vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
        vN = m*(normal/max(scaleSq,vec3(1e-8)));
        vW = (transform*vec4(position,1.0)).xyz;
        vSnow = instanceColor.r;
        gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.0);
      }`,
    fragmentShader: `${GLSL_COMMON}${FOG}
      uniform vec3 uMoonDir, uMtnSnow; uniform float uHazeAmt; varying vec3 vN,vW; varying float vSnow;
      void main(){
        vec3 N = safeNormalize3(vN);
        float lit = max(dot(N,uMoonDir),0.0);
        vec3 col = vec3(0.003,0.011,0.012)+vec3(0.012,0.036,0.044)*lit;
        float snow = smoothstep(0.24,0.76,N.y+vSnow+0.32*(vnoise(vW.xz*1.5+vW.y)-0.5));
        // Broad backscatter across soft snow, with cool shade and warmer sunlit edges.
        float wrap = clamp((dot(N, uMoonDir) + 0.42) / 1.42, 0.0, 1.0);
        float dawn = smoothstep(0.50, 0.94, uFogSkyHor.r);
        vec3 scatterTint = mix(vec3(0.74, 0.87, 1.12), vec3(1.13, 1.01, 0.86),
                               wrap * (0.55 + 0.45 * dawn));
        vec3 snowLight = uMtnSnow * scatterTint * (0.21 + 0.32 * lit + 0.31 * wrap);
        col = mix(col, snowLight, snow * 0.83);
        float rim = safePow(1.0-abs(dot(N,safeNormalize3(cameraPosition-vW))),2.0);
        col += vec3(0.012,0.014,0.017)*invSmooth(0.085,0.30,uHazeAmt)*rim*(0.4+snow);
        gl_FragColor = vec4(clamp(applyFog(col, length(cameraPosition - vW), vW), 0.0, 2.2), 1.0);
      }`,
  });
  // Sample the actual mountain mesh along this azimuth. PlaneGeometry rows run outside in.
  function farFirPlacement(x, z, range, height) {
    const angle = (Math.atan2(z, x) / (2 * Math.PI) + 1) % 1 * sectors;
    const col = Math.floor(angle), f = angle - col;
    const pos = nearRidge.attributes.position;
    const step = (outerRadius - ridgeMeshIn) / rows;
    let ground = 0, skyline = 0;
    for (let row = 0; row <= rows; row++) {
      const index = row * (sectors + 1) + col;
      const y = (1 - f) * pos.getY(index) + f * pos.getY(index + 1);
      const r = outerRadius - row * step;
      ground += y * Math.max(0, 1 - Math.abs(r - range) / step);
      if (r >= range) skyline = Math.max(skyline, y * range / r);
    }
    if (ground < -0.5) return null;
    const h = Math.min(height, 0.88 * skyline - ground, 11.5);
    return h < 2.8 ? null : { y: ground - 0.55, h };
  }
  // Pre-sample viaduct & gondola corridors so pines never clip masonry arches or cableway cabins
  const viaductSamples = Array.from({ length: 25 }, (_, i) => viaductPoint(-0.04 + 1.08 * (i / 24)));
  const nearViaductCorridor = (x, z) => {
    if (z > -62) return false;
    for (let i = 0; i < viaductSamples.length; i++) {
      const dx = x - viaductSamples[i].x, dz = z - viaductSamples[i].z;
      if (dx * dx + dz * dz < 46.0) return true;
    }
    return false;
  };
  const nearGondolaCorridor = (x, z) => {
    if (x > -60 || z > -50) return false;
    for (let i = 0; i <= 10; i++) {
      const gx = -85 + 12 * (i / 10), gz = -62 - 22 * (i / 10);
      if ((x - gx) ** 2 + (z - gz) ** 2 < 68.0) return true;
    }
    return false;
  };
  const stands = Array.from({ length: 6 }, () => []);
  const marker = new THREE.Object3D();
  for (let cluster = 0; cluster < 115; cluster++) {
    const a = rnd() * Math.PI * 2, r = 62 + 86 * rnd();
    const species = Math.floor(rnd() * 3);
    for (let j = 0; j < 9; j++) {
      const x = Math.cos(a) * r + (rnd() - 0.5) * 16, z = Math.sin(a) * r + (rnd() - 0.5) * 16;
      const range = Math.hypot(x, z);
      // Keep entire r<=56 palace estate, rear palace buffer, and Castle peak 100% clear of pines
      if (range < 59.5) continue;
      if (Math.abs(x) < 28.5 && z < -30 && z > -60) continue;
      if (Math.hypot(x - 36, z + 96) < 18.5) continue;
      // Open scenic corridors: Main Palace north backdrop, Hilltop Castle axis, South Hero arrival
      if (z < -56 && Math.abs(x) < 20 && range < 78) continue;
      if (z > 40 && Math.abs(x) < 15 && range < 72) continue;
      if (nearViaductCorridor(x, z) || nearGondolaCorridor(x, z)) continue;
      const kind = rnd() < 0.78 ? species : Math.floor(rnd() * 3);
      let height = (5.4 + rnd() * 7.8) * (0.76 + range / 175);
      const rotY = rnd() * Math.PI * 2;
      const sx = 0.82 + rnd() * 0.32, sz = 0.82 + rnd() * 0.32;
      // Keep foreground pines below the viaduct arches & Castle crag so both landmarks crown the treetops
      if (z < -42 && range < 102) {
        const degN = Math.atan2(x, -z) * (180 / Math.PI);
        if (degN > -41 && degN < -24) height = Math.min(height, 6.2 + 0.03 * range);
        if (degN > 13 && degN < 28 && range < 96) height = Math.min(height, 6.6 + 0.03 * range);
      }
      let baseY, h;
      if (range > innerRadius + 2) {
        const fit = farFirPlacement(x, z, range, height);
        if (!fit) continue;
        baseY = fit.y; h = fit.h;
      } else {
        baseY = sampleAlpineHeight(x, z).surfaceY - 0.18;
        h = height;
      }
      marker.position.set(x, baseY, z);
      marker.rotation.y = rotY;
      marker.scale.set(h * sx, h, h * sz);
      marker.updateMatrix();
      stands[kind + (range > innerRadius + 2 ? 3 : 0)].push(marker.matrix.clone());
    }
  }
  stands.forEach((matrices,index)=>{
    const kind = index%3;
    const forest = new THREE.InstancedMesh(forestGeometry(kind,index>=3),forestMaterial,matrices.length);
    forest.name = index >= 3 ? 'AlpinePinesFar' : 'AlpinePinesNearMid';
    const snow = new THREE.Color();
    matrices.forEach((matrix,i)=>{
      forest.setMatrixAt(i,matrix);
      forest.setColorAt(i,snow.setScalar([0.04,0.21,0.015][kind]+0.08*rnd()));
    });
    scene.add(forest);
  });

  // ---------------------------------------------------------------- snowfall + foreground bokeh
  const NS = 14000; const sp = new Float32Array(NS * 3), sa = new Float32Array(NS * 4);
  for (let i = 0; i < NS; i++) { sp.set([(rnd() - 0.5) * 116, rnd() * 38, (rnd() - 0.5) * 116], i * 3); sa.set([0.5 + rnd() * 0.8, rnd() * 6.28, rnd(), 0.5 + rnd()], i * 4); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('aS', new THREE.BufferAttribute(sa, 4));
  const snowU = { uTime: { value: 0 }, uPixel: { value: 0.001 }, uAmt: { value: 0.58 }, uWind: { value: 0.25 }, uFall: { value: 0 }, uFocus: { value: 0 } };
  const snow = new THREE.Points(sg, new THREE.ShaderMaterial({
    uniforms: snowU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec4 aS;
      uniform float uTime, uPixel, uAmt, uWind, uFall;
      varying float vA, vSpin, vCrystal, vGlint;
      void main(){
        float tier = fract(aS.y * 13.37 + aS.w * 5.71);
        float scaleTier = tier < 0.64 ? 0.66 : (tier < 0.90 ? 1.0 : 1.48);
        float speedTier = tier < 0.64 ? 0.85 : (tier < 0.90 ? 1.0 : 0.78);
        vec3 p = position;
        // Seamless world-space wrap centered on cameraPosition.xz (and tracking elevated Aerial cameras in y)
        float yBase = max(-1.0, cameraPosition.y - 24.0);
        p.y = yBase + mod(p.y - uFall * aS.x * 0.9 * speedTier - yBase, 42.0);
        p.x += sin(uTime * 0.5 * aS.w + aS.y) * (0.55 + 0.22 * scaleTier) + uFall * uWind * (0.85 + 0.3 * tier);
        p.z += cos(uTime * 0.4 * aS.w + aS.y) * (0.45 + 0.18 * scaleTier) + uFall * uWind * 0.16;
        p.x = cameraPosition.x + mod(p.x - cameraPosition.x + 58.0, 116.0) - 58.0;
        p.z = cameraPosition.z + mod(p.z - cameraPosition.z + 58.0, 116.0) - 58.0;
        // Never snow inside any of the 5 enterable Imperial Palace / Chapel / Observatory interiors
        bool inMainPalace = abs(p.x) < 23.6 && p.z < -36.2 && p.z > -51.8 && p.y < 14.5;
        bool inWestWing   = p.x < -30.2 && p.x > -44.8 && p.z > -11.8 && p.z < 7.8 && p.y < 10.2;
        bool inEastWing   = p.x > 30.2 && p.x < 44.8 && p.z > -11.8 && p.z < 7.8 && p.y < 9.5;
        bool inChapel     = length(p.xz - vec2(-18.5, -21.5)) < 5.4 && p.y < 12.2;
        bool inObsDome    = length(p.xz - vec2(0.0, -43.6)) < 5.6 && p.y > 16.5 && p.y < 29.0;
        if (inMainPalace || inWestWing || inEastWing || inChapel || inObsDome) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vA = 0.0; vSpin = 0.0; vCrystal = 0.0; vGlint = 0.0;
          return;
        }
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = max(-mv.z, 0.1);
        float ptSize = clamp(0.072 * aS.w * scaleTier / (d * max(uPixel, 1e-5)), 1.0, 15.5);
        gl_PointSize = ptSize;
        vSpin = aS.y + uTime * (0.45 + 0.85 * tier) * (tier > 0.5 ? 1.0 : -1.0);
        vCrystal = smoothstep(4.2, 8.8, ptSize) * smoothstep(0.62, 0.92, tier);
        vGlint = 0.76 + 0.24 * sin(uTime * (2.6 + tier * 3.4) + aS.y * 9.0);
        float depthFade = invSmooth(12.0, 96.0, d) * smoothstep(0.6, 2.2, d);
        vA = depthFade * (0.48 + 0.52 * aS.z) * step(aS.z, uAmt);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      varying float vA, vSpin, vCrystal, vGlint;
      void main(){
        vec2 q = (gl_PointCoord - 0.5) * 2.0;
        float r = length(q);
        if (r > 1.0) discard;
        float softDot = invSmooth(0.18, 1.0, r);
        float shape = softDot;
        if (vCrystal > 0.01) {
          float ang = atan(q.y, q.x + (r < 1e-4 ? 1e-4 : 0.0)) + vSpin;
          float hex6 = 0.5 + 0.5 * cos(6.0 * ang);
          float spokes = safePow(hex6, 2.4) * invSmooth(0.22, 0.98, r);
          float rimHex = invSmooth(0.0, 0.24, abs(r - (0.58 + 0.14 * hex6))) * 0.42;
          float core = invSmooth(0.0, 0.44, r);
          float crystal = clamp(core * 0.88 + spokes * 0.64 + rimHex, 0.0, 1.15);
          shape = mix(softDot, crystal, vCrystal);
        }
        float a = shape * vA * vGlint;
        if (a < 0.004) discard;
        vec3 col = mix(vec3(0.66, 0.75, 0.92), vec3(0.84, 0.91, 1.0), vCrystal * 0.65);
        gl_FragColor = vec4(clamp(col * a, 0.0, 2.2), 1.0);
      }`,
  }));
  snow.frustumCulled = false; scene.add(snow); out.snowU = snowU;
  let snowDensity = 1.0;
  out.setSnowDensity = (scale) => {
    const v = Number(scale);
    if (!Number.isFinite(v)) return snowDensity;
    snowDensity = Math.max(0.45, Math.min(1.0, v));
    sg.setDrawRange(0, Math.round(NS * snowDensity));
    return snowDensity;
  };
  out.getSnowDensity = () => snowDensity;
  out.totalSnowParticles = NS;

  const NB = 56; const bkp = new Float32Array(NB * 3), bka = new Float32Array(NB * 4);
  for (let i = 0; i < NB; i++) { bkp.set([(rnd() - 0.5) * 7, rnd() * 2.4, -1.8 - rnd() * 5], i * 3); bka.set([0.15 + rnd() * 0.28, rnd() * 6.28, rnd(), 0], i * 4); }
  const bkg = new THREE.BufferGeometry(); bkg.setAttribute('position', new THREE.BufferAttribute(bkp, 3)); bkg.setAttribute('aS', new THREE.BufferAttribute(bka, 4));
  const bokeh = new THREE.Points(bkg, new THREE.ShaderMaterial({
    uniforms: snowU, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aS; uniform float uFall, uTime, uPixel, uAmt, uFocus; varying float vA;
      void main(){
        bool camInMain = abs(cameraPosition.x) < 23.6 && cameraPosition.z < -36.0 && cameraPosition.z > -52.0 && cameraPosition.y < 14.5;
        bool camInWing = abs(cameraPosition.x) > 30.0 && abs(cameraPosition.x) < 45.0 && cameraPosition.z > -12.0 && cameraPosition.z < 8.0 && cameraPosition.y < 10.0;
        bool camInChapel = length(cameraPosition.xz - vec2(-18.5, -21.5)) < 5.6 && cameraPosition.y < 12.2;
        bool camInObs = length(cameraPosition.xz - vec2(0.0, -43.6)) < 5.6 && cameraPosition.y > 16.5 && cameraPosition.y < 29.0;
        float outdoor = (camInMain || camInWing || camInChapel || camInObs) ? 0.0 : 1.0;
        // Restrict foreground bokeh strictly to lower foreground (below horizon, lower <= 40% of screen — spotless sky & dome!)
        vec3 p = position;
        p.y = mod(p.y - uFall * aS.x * 0.65, 2.2) - 2.75;
        p.x += sin(uTime * 0.6 + aS.y) * 0.25;
        p.x *= -p.z * 0.45; p.y *= -p.z * 0.26;
        vec4 clipP = projectionMatrix * vec4(p, 1.0);
        float ndcY = clipP.y / max(clipP.w, 1e-4);
        float lowerMask = 1.0 - smoothstep(-0.56, -0.22, ndcY);
        if (outdoor < 0.5 || lowerMask < 0.002) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vA = 0.0;
          return;
        }
        gl_Position = clipP;
        gl_PointSize = clamp(0.046 / (max(-p.z, 0.2) * max(uPixel, 1e-5)), 4.0, 52.0);
        vA = outdoor * lowerMask * 0.52 * (0.045 + 0.065 * aS.z) * min(1.0, uAmt * 1.5) * (1.0 - smoothstep(0.0, 1.0, uFocus));
      }`,
    fragmentShader: `varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = ((1.0-smoothstep(0.75, 1.0, r)) * 0.7 + 0.3 * (1.0-smoothstep(0.0, 1.0, r))) * vA; if (a < 0.003) discard; gl_FragColor = vec4(clamp(vec3(0.92, 0.84, 0.74) * a, 0.0, 2.2), 1.0); }`,
  }));
  bokeh.frustumCulled = false; bokeh.renderOrder = 10; scene.add(bokeh);

  const themeColors = {
    sky: skyU.uSky, skyHor: skyU.uSkyHor, fogCol: fogUniforms.uFogCol,
    mtnSnow: alpineU.uMtnSnow, mtnRock: alpineU.uMtnRock, hazeCol: alpineU.uHazeCol,
    iceTint: groundU.uIceTint, iceReflTint: groundU.uIceReflTint,
  };
  const themeKeys = Object.keys(themeColors);
  out.update = (t, dt, pixel, glow, bulbA, themeState) => {
    if (themeState) {
      for (const key of themeKeys) {
        const rgb = themeState[key];
        if (rgb) themeColors[key].value.fromArray(rgb);
      }
      // Match the sky's dawn blend and scale the incoming values only once, even during transitions.
      const horizon = skyU.uSkyHor.value;
      const dawnK = smooth(0.55, 0.95, horizon.r) * smooth(0.24, 0.48, horizon.g);
      const fogScale = 1 - 0.28 * dawnK;
      if (themeState.fogDen != null) fogUniforms.uFogDen.value = themeState.fogDen * fogScale;
      if (themeState.hazeAmt != null) alpineU.uHazeAmt.value = themeState.hazeAmt * fogScale;
      skyU.uMoonHalo.value = themeState.moonHalo ?? skyU.uMoonHalo.value;
      skyU.uAurora.value = themeState.aurora ?? skyU.uAurora.value;
      if (typeof themeState.gal === 'number') skyU.uGal.value = themeState.gal;
    }
    snowU.uFocus.value = themeState?.focusK ?? 0;
    skyU.uTime.value = t; skyU.uPixel.value = pixel; groundU.uTime.value = t; snowU.uTime.value = t; snowU.uPixel.value = pixel;
    groundU.uTreeGlow.value = glow; groundU.uBulbA.value.setRGB(...bulbA);
    snowU.uFall.value += dt * (0.8 + snowU.uAmt.value * 0.8);
  };
  return out;
}
