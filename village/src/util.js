// Shared constants, math helpers and GLSL snippets for the interactive Christmas village.
export const H = 12.0;        // grand tree height
export const RB = 5.3;        // wide lush base radius
export const TURNS = 6.0;
export const GOLDEN = Math.PI * (3 - Math.sqrt(5));
export const ORB_Y = H + 0.85;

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
float hash11(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hash31(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x), mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x), f.y); }
float safePow(float x, float p) { return pow(max(x, 0.00001), p); }
`;

// High-contrast themes: rich dark sky vs glowing warm gold / crystalline ice / black-gold luxury
export const THEMES = [
  { name: '暖金冬夜',
    bulbA: [1.0, 0.62, 0.24], bulbB: [1.0, 0.85, 0.56], accent: [1.0, 0.22, 0.16],
    baubles: [0x9e0e18, 0xe0a944, 0xf2e8d5, 0x6b0b2e], needle: [0.016, 0.072, 0.036],
    aurora: 0.15, sky: [0.002, 0.005, 0.016], spark: [1.0, 0.80, 0.44],
    fireworks: [[1, 0.78, 0.35], [1, 0.26, 0.18], [1, 0.96, 0.82], [0.28, 1, 0.55]] },
  { name: '极光冰晶',
    bulbA: [0.58, 0.82, 1.0], bulbB: [0.95, 0.98, 1.0], accent: [0.76, 0.52, 1.0],
    baubles: [0x7eb4f0, 0xeef4ff, 0x3b66c4, 0xb896f2], needle: [0.014, 0.056, 0.070],
    aurora: 1.0, sky: [0.002, 0.008, 0.022], spark: [0.75, 0.90, 1.0],
    fireworks: [[0.55, 0.88, 1], [0.85, 0.55, 1], [1, 1, 1], [0.35, 1, 0.85]] },
  { name: '黑金奢华',
    bulbA: [1.0, 0.74, 0.32], bulbB: [1.0, 0.92, 0.68], accent: [1.0, 0.55, 0.20],
    baubles: [0xd9a845, 0x16161a, 0xf7ebd0, 0x996d24], needle: [0.008, 0.020, 0.015],
    aurora: 0.0, sky: [0.001, 0.002, 0.004], spark: [1.0, 0.86, 0.50],
    fireworks: [[1, 0.84, 0.44], [1, 0.96, 0.78], [1, 0.62, 0.24], [1, 1, 1]] },
];
