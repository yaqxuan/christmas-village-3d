// Shared constants, math helpers and GLSL snippets for the interactive Christmas village.
import * as THREE from 'three';
export const MOON_DIR = new THREE.Vector3(0.24, 0.35, -1).normalize();
export const H = 12.0;        // grand tree height
export const RB = 5.3;        // wide lush base radius
export const TURNS = 6.0;
export const GOLDEN = Math.PI * (3 - Math.sqrt(5));
export const ORB_Y = H + 0.85;

export const DYNAMIC_CONTACT_LIMIT = 28;

// Resting gift footprints (x, z, width, height, depth), also used to clear low bulbs.
export const GIFT_SPOTS = [
  [2.3, 2.7, 1.15, 0.88, 1.0],
  [-2.5, 2.0, 0.92, 0.78, 0.92],
  [0.4, 3.6, 0.72, 0.58, 0.72],
  [-1.1, 3.4, 0.65, 1.0, 0.65],
  [3.5, 0.5, 0.82, 0.65, 1.0],
  [-3.6, -0.4, 1.0, 0.70, 0.80],
  [1.6, 4.0, 0.55, 0.48, 0.55],
  [-2.0, 4.0, 0.62, 0.42, 0.82],
  [3.0, -2.2, 0.90, 0.78, 0.72],
  [-2.9, -2.6, 0.72, 0.90, 0.72],
  [0.5, -3.6, 1.0, 0.58, 0.82],
  [3.8, 1.9, 0.60, 0.52, 0.60],
  [-3.7, 1.8, 0.70, 0.55, 0.70],
  [-0.4, 4.3, 0.52, 0.38, 0.65]
];

export function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const damp = (cur, target, lambda, dt) => mix(cur, target, 1 - Math.exp(-lambda * dt));

export function treeRadius(y) {
  const h = clamp(y / H, 0, 1);
  return 0.14 + (RB - 0.14) * Math.pow(1 - h, 1.06);
}

// Intro timeline (seconds after lighting the star — fast & punchy, zero waiting)
export const I = { rise: 0.0, burst: 0.65, climb0: 1.45, climb1: 4.85, ignite: 4.85, full: 6.1, village: 5.35 };
export function leaderU(t) {
  const k = clamp((t - I.climb0) / (I.climb1 - I.climb0));
  return Math.pow(easeInOut(k) * 0.8 + k * 0.2, 1.08);
}
export function spiralPoint(u, out, inset = 1.03) {
  const y = 0.4 + u * (H - 0.4);
  const a = u * TURNS * Math.PI * 2 + 0.6;
  const r = treeRadius(y) * inset + 0.06;
  out[0] = Math.cos(a) * r; out[1] = y; out[2] = Math.sin(a) * r;
  return out;
}
const _inv = [];
for (let i = 0; i <= 2000; i++) { const t = I.climb0 + (I.climb1 - I.climb0) * i / 2000; _inv.push([leaderU(t), t]); }
export function timeAtU(u) {
  u = clamp(u, 0, 1);
  let lo = 0, hi = _inv.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (_inv[m][0] < u) lo = m; else hi = m; }
  const [u0, t0] = _inv[lo], [u1, t1] = _inv[hi];
  return u1 > u0 ? mix(t0, t1, (u - u0) / (u1 - u0)) : t0;
}
export const uAtY = (y) => clamp((y - 0.4) / (H - 0.4));

export const GLSL_COMMON = /* glsl */`
vec2 safeNormalize2(vec2 v) { return v * inversesqrt(max(dot(v,v), 1e-12)); }
vec3 safeNormalize3(vec3 v) { return v * inversesqrt(max(dot(v,v), 1e-12)); }
float invSmooth(float lo, float hi, float x) { return 1.0 - smoothstep(lo, hi, x); }
float hash11(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hash31(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x), mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x), f.y); }
float safePow(float x, float p) { return pow(max(x, 0.00001), p); }
`;

// Shared by the main sky and the mirrored sky. Both curtains use the same world direction and clock.
export const GLSL_AURORA = /* glsl */`
vec3 auroraLight(vec3 d, float t, float gain) {
  if (gain <= 0.001 || d.y <= 0.0 || d.z >= 0.6) return vec3(0.0);
  float az = atan(d.x, -d.z + 1e-6);
  float y = d.y - 0.20 - 0.055*sin(3.0*az + 0.14*t) - 0.026*sin(7.0*az - 0.21*t);
  float curtain = smoothstep(-0.02,0.03,y) * exp(-max(0.0,y)*5.5);
  float rays = 0.56 + 0.44*vnoise(vec2(az*26.0,t*0.32));
  vec3 tint = mix(vec3(0.08,0.95,0.62),vec3(0.52,0.28,1.0),smoothstep(0.0,0.25,y));
  float y2 = d.y - 0.29 - 0.047*sin(5.0*az - 0.095*t) - 0.022*sin(11.0*az + 0.16*t);
  float veil = smoothstep(-0.035,0.025,y2) * exp(-max(0.0,y2)*7.0);
  float threads = vnoise(vec2(az*53.0 + 0.18*t,t*0.19));
  vec3 light = tint * curtain * rays * 0.29
             + vec3(0.24,0.69,1.0) * veil * (0.018 + 0.076*threads*threads);
  return light * gain * smoothstep(-0.6,0.2,-d.z);
}
`;

// High-contrast themes: rich dark sky vs glowing warm gold / crystalline ice / black-gold luxury
export const THEMES = [
  { name: '暖金冬夜',
    fogCol: [0.005, 0.010, 0.024], fogDen: 0.0086, skyHor: [0.018, 0.032, 0.066],
    mtnSnow: [0.125, 0.172, 0.268], mtnRock: [0.010, 0.017, 0.035],
    iceTint: [0.007, 0.018, 0.041], iceReflTint: [1.06, 0.98, 0.90],
    windowTint: [1.0, 0.73, 0.40], windowGain: 1.0, moonHalo: 1.0,
    hazeCol: [0.044, 0.067, 0.115], hazeAmt: 0.32,
    bulbA: [1.0, 0.62, 0.24], bulbB: [1.0, 0.85, 0.56], accent: [1.0, 0.22, 0.16],
    baubles: [0x9e0e18, 0xe0a944, 0xf2e8d5, 0x6b0b2e], needle: [0.016, 0.072, 0.036],
    aurora: 0.15, sky: [0.002, 0.005, 0.016], spark: [1.0, 0.80, 0.44],
    fireworks: [[1, 0.78, 0.35], [1, 0.26, 0.18], [1, 0.96, 0.82], [0.28, 1, 0.55]] },
  { name: '极光冰晶',
    fogCol: [0.004, 0.017, 0.031], fogDen: 0.0092, skyHor: [0.012, 0.055, 0.086],
    mtnSnow: [0.124, 0.211, 0.268], mtnRock: [0.009, 0.022, 0.037],
    iceTint: [0.005, 0.021, 0.048], iceReflTint: [0.88, 1.04, 1.08],
    windowTint: [1.0, 0.77, 0.48], windowGain: 0.78, moonHalo: 0.86,
    hazeCol: [0.029, 0.091, 0.124], hazeAmt: 0.37,
    bulbA: [0.58, 0.82, 1.0], bulbB: [0.95, 0.98, 1.0], accent: [0.76, 0.52, 1.0],
    baubles: [0x7eb4f0, 0xeef4ff, 0x3b66c4, 0xb896f2], needle: [0.010, 0.062, 0.064],
    aurora: 1.0, sky: [0.002, 0.008, 0.022], spark: [0.75, 0.90, 1.0],
    fireworks: [[0.55, 0.88, 1], [0.85, 0.55, 1], [1, 1, 1], [0.35, 1, 0.85]] },
  { name: '黑金奢华',
    fogCol: [0.002, 0.003, 0.007], fogDen: 0.0068, skyHor: [0.009, 0.012, 0.021],
    mtnSnow: [0.087, 0.094, 0.113], mtnRock: [0.005, 0.006, 0.010],
    iceTint: [0.0025, 0.006, 0.015], iceReflTint: [0.94, 0.846, 0.702],
    windowTint: [1.0, 0.82, 0.54], windowGain: 0.68, moonHalo: 0.44,
    hazeCol: [0.065, 0.061, 0.057], hazeAmt: 0.085,
    bulbA: [1.0, 0.74, 0.32], bulbB: [1.0, 0.92, 0.68], accent: [1.0, 0.55, 0.20],
    baubles: [0xd9a845, 0x16161a, 0xf7ebd0, 0x996d24], needle: [0.008, 0.020, 0.015],
    aurora: 0.0, sky: [0.001, 0.002, 0.004], spark: [1.0, 0.86, 0.50],
    fireworks: [[1, 0.84, 0.44], [1, 0.96, 0.78], [1, 0.62, 0.24], [1, 1, 1]] },
  { name: '暮蓝黄昏',
    fogCol: [0.026, 0.032, 0.088], fogDen: 0.0074, skyHor: [0.48, 0.158, 0.174],
    mtnSnow: [0.54, 0.292, 0.248], mtnRock: [0.016, 0.028, 0.076],
    iceTint: [0.011, 0.025, 0.083], iceReflTint: [1.12, 0.89, 1.06],
    windowTint: [1.0, 0.64, 0.265], windowGain: 1.19, moonHalo: 0.72,
    hazeCol: [0.117, 0.091, 0.198], hazeAmt: 0.29,
    bulbA: [1.0, 0.58, 0.25], bulbB: [1.0, 0.84, 0.64], accent: [1.0, 0.265, 0.36],
    baubles: [0xb83b57, 0xf2bb7b, 0xffe6cf, 0x254a99], needle: [0.013, 0.070, 0.056],
    aurora: 0.0, sky: [0.008, 0.021, 0.106], spark: [1.0, 0.72, 0.49],
    fireworks: [[1, 0.39, 0.34], [1, 0.76, 0.45], [0.16, 0.39, 1], [1, 0.85, 0.73]] },
  { name: '晨曦雪霁',
    fogCol: [0.115, 0.082, 0.074], fogDen: 0.0054, skyHor: [0.96, 0.56, 0.32],
    mtnSnow: [0.92, 0.66, 0.46], mtnRock: [0.068, 0.068, 0.112],
    iceTint: [0.032, 0.052, 0.095], iceReflTint: [1.14, 0.98, 0.88],
    windowTint: [1.0, 0.78, 0.48], windowGain: 0.62, moonHalo: 0.08,
    hazeCol: [0.46, 0.29, 0.20], hazeAmt: 0.28,
    bulbA: [1.0, 0.74, 0.44], bulbB: [1.0, 0.93, 0.78], accent: [1.0, 0.52, 0.56],
    baubles: [0xe6a2b4, 0xf2c87a, 0xfff3e4, 0x8cb8e8], needle: [0.018, 0.088, 0.054],
    aurora: 0.0, sky: [0.072, 0.155, 0.320], spark: [1.0, 0.86, 0.62],
    fireworks: [[1, 0.74, 0.62], [1, 0.88, 0.54], [0.76, 0.88, 1], [1, 0.96, 0.90]] },
];
