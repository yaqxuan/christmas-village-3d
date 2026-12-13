// Procedural grand fir (whorled branches -> twigs -> snowy needles) + warm fairy lights + crystal starburst glints +
// magical orbiting stardust ribbons. Morphs smoothly into a 3-arm star-sea galaxy or a glowing 3D heart.
import * as THREE from 'three';
import { H, RB, GOLDEN, I, mulberry32, treeRadius, spiralPoint, timeAtU, uAtY, clamp, smooth, GLSL_COMMON } from './util.js';

export function genBulbs() {
  const rnd = mulberry32(2026);
  const bulbs = [];
  const pts = []; const p = [0, 0, 0]; let len = 0, prev = null;
  for (let i = 0; i <= 4000; i++) {
    const u = i / 4000; spiralPoint(u, p, 0.97);
    if (prev) len += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
    pts.push([u, len, p[0], p[1], p[2]]); prev = [...p];
  }
  const NS = 360; let j = 0;
  for (let k = 0; k < NS; k++) {
    const target = (k + 0.5) / NS * len;
    while (j < pts.length - 1 && pts[j][1] < target) j++;
    const [u, , x, y, z] = pts[j];
    const sag = Math.sin(k * 1.45) * 0.11 + (rnd() - 0.5) * 0.08;
    const jit = 0.96 + rnd() * 0.08;
    bulbs.push({ x: x * jit, y: y - sag, z: z * jit, u, strand: 1, seed: rnd(), warm: rnd(), s2: rnd(), s3: rnd() });
  }
  // Branch-tip and interior glowing bulbs
  for (let k = 0; k < 320; k++) {
    const y = 0.7 + Math.pow(rnd(), 1.18) * (H - 1.3);
    const a = rnd() * Math.PI * 2;
    const r = treeRadius(y) * (0.58 + 0.44 * Math.sqrt(rnd()));
    bulbs.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, u: uAtY(y), strand: 0, seed: rnd(), warm: rnd(), s2: rnd(), s3: rnd() });
  }
  for (const b of bulbs) {
    b.onT = b.strand ? timeAtU(b.u) : 1e9;
    b.fullT = I.ignite + 0.12 + (1 - b.y / H) * 1.1 + b.seed * 0.12;
    b.touch = 0;
  }
  return bulbs;
}

export function genNeedles(bulbs, density = 1) {
  const rnd = mulberry32(1225);
  const P = [], D = [], M = [], S = [];
  const v = new THREE.Vector3(), tg = new THREE.Vector3(), nA = new THREE.Vector3(), nB = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function needlesAlong(a, b, count, lenScale, snowy) {
    tg.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (tg.lengthSq() < 1e-6) return;
    tg.normalize();
    nA.crossVectors(tg, up); if (nA.lengthSq() < 1e-4) nA.set(1, 0, 0); nA.normalize();
    nB.crossVectors(tg, nA).normalize();
    for (let i = 0; i < count; i++) {
      const s = rnd();
      const x = a[0] + (b[0] - a[0]) * s, y = a[1] + (b[1] - a[1]) * s, z = a[2] + (b[2] - a[2]) * s;
      const phi = rnd() * Math.PI * 2;
      v.copy(tg).multiplyScalar(0.55 + 0.25 * rnd()).addScaledVector(nA, Math.cos(phi) * 0.85).addScaledVector(nB, Math.sin(phi) * 0.85);
      v.y += 0.18; v.normalize();
      const len = (0.10 + 0.08 * rnd()) * lenScale;
      P.push(x, y, z); D.push(v.x, v.y, v.z);
      const outer = clamp(Math.hypot(x, z) / Math.max(treeRadius(y), 0.2));
      const snow = snowy && v.y > 0.24 && rnd() < 0.62 ? 1 : 0;
      const tA = timeAtU(uAtY(y)) - 0.18 + rnd() * 0.48;
      M.push(len, tA, rnd(), snow);
      S.push(outer, 0.35 + 0.65 * Math.pow(outer, 1.35) * (0.75 + 0.25 * rnd()), rnd(), rnd());
    }
  }
  const branchPts = (az, y0, L, upBias, curl, s, out) => {
    const r = 0.12 + s * L;
    const a = az + curl * Math.sin(s * Math.PI) * 0.18;
    const lowDamp = 0.45 + 0.55 * clamp((y0 - 0.7) / 2.8);
    const droop = (-0.30 * L * Math.pow(s, 1.5) + 0.23 * L * Math.pow(s, 3.2)) * lowDamp + upBias * s * L + Math.sin(az * 3.0 + y0 * 2.1) * 0.06 * L * s;
    out[0] = Math.cos(a) * r; out[1] = Math.max(0.28 + s * 0.1, y0 + droop); out[2] = Math.sin(a) * r;
    return out;
  };
  let level = 0;
  const dens = 98 * density;
  for (let y0 = 0.85; y0 < H - 0.55; y0 += 0.37 + rnd() * 0.07, level++) {
    const h = y0 / H;
    const nb = Math.round(9 - 4.5 * h);
    const phase = level * GOLDEN * 2.3;
    for (let bi = 0; bi < nb; bi++) {
      const az = phase + bi * Math.PI * 2 / nb + (rnd() - 0.5) * 0.5;
      const L = (treeRadius(y0 + 0.15) - 0.05) * (0.86 + 0.2 * rnd());
      const upBias = 0.05 + 0.22 * h;
      const curl = rnd() < 0.5 ? -1 : 1;
      const snowyBranch = rnd() < 0.34;
      const N = 8; const a = [0, 0, 0], b = [0, 0, 0];
      for (let k = 0; k < N; k++) {
        branchPts(az, y0, L, upBias, curl, k / N, a); branchPts(az, y0, L, upBias, curl, (k + 1) / N, b);
        const seg = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        needlesAlong(a, b, Math.round(seg * dens * 0.8), 1.0, snowyBranch && k > 2);
      }
      for (let s = 0.14; s < 0.96; s += 0.24 / Math.max(L, 0.5)) {
        const base = branchPts(az, y0, L, upBias, curl, s, [0, 0, 0]);
        const ahead = branchPts(az, y0, L, upBias, curl, Math.min(1, s + 0.02), [0, 0, 0]);
        tg.set(ahead[0] - base[0], ahead[1] - base[1], ahead[2] - base[2]);
        if (tg.lengthSq() < 1e-6) continue;
        tg.normalize();
        for (const side of [-1, 1]) {
          const ang = side * (0.75 + 0.3 * rnd());
          const c = Math.cos(ang), sn = Math.sin(ang);
          const dx = tg.x * c - tg.z * sn, dz = tg.x * sn + tg.z * c;
          const tl = (0.24 + 0.55 * (1 - s)) * Math.min(1, L / 2.4 + 0.35) * (0.8 + 0.4 * rnd());
          const end = [base[0] + dx * tl, base[1] + tl * (0.05 + 0.25 * rnd()) - 0.04, base[2] + dz * tl];
          needlesAlong(base, end, Math.round(tl * dens), 0.9, snowyBranch && rnd() < 0.8);
        }
      }
    }
  }
  needlesAlong([0, H - 1.3, 0], [0, H + 0.1, 0], 280, 0.85, false);

  const n = P.length / 3;
  const cell = 1.0, grid = new Map();
  const key = (i, j, k) => `${i},${j},${k}`;
  bulbs.forEach((b, idx) => {
    const k = key(Math.floor(b.x / cell), Math.floor(b.y / cell), Math.floor(b.z / cell));
    if (!grid.has(k)) grid.set(k, []); grid.get(k).push(idx);
  });
  const L4 = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const ci = Math.floor(x / cell), cj = Math.floor(y / cell), ck = Math.floor(z / cell);
    let i0 = 0, d0 = 99, i1 = 0, d1 = 99;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const list = grid.get(key(ci + a, cj + b, ck + c)); if (!list) continue;
      for (const idx of list) {
        const B = bulbs[idx]; const d = Math.hypot(B.x - x, B.y - y, B.z - z);
        if (d < d0) { i1 = i0; d1 = d0; i0 = idx; d0 = d; } else if (d < d1) { i1 = idx; d1 = d; }
      }
    }
    L4[i * 4] = i0; L4[i * 4 + 1] = d0; L4[i * 4 + 2] = i1; L4[i * 4 + 3] = d1;
  }
  return { n, P: new Float32Array(P), D: new Float32Array(D), M: new Float32Array(M), S: new Float32Array(S), L: L4, levels: level };
}

export const GLSL_MORPH = /* glsl */`
uniform float uTime, uIntro, uGal, uHeart, uViewRot;
vec3 galaxyPos(float s1, float s2, float s3) {
  float arm = floor(s1 * 3.0);
  float r = 2.6 + safePow(s2, 0.7) * 15.0;
  float a = arm * 2.0944 + r * 0.30 + (s3 - 0.5) * (0.9 + 6.0 / r) + uTime * (0.50 / (0.4 + r * 0.12));
  vec3 p = vec3(cos(a) * r, (s3 - 0.5) * (1.8 - r * 0.05) + sin(a * 2.0 + s1 * 9.0) * 0.35, sin(a) * r);
  float c = cos(0.55), s = sin(0.55);
  p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
  p = rotY(p, uViewRot);
  return p + vec3(0.0, 6.4, 0.0);
}
vec3 heartPos(float s1, float s2, float s3) {
  float t = s1 * 6.28318;
  float fill = s2 < 0.62 ? 1.0 : 0.25 + 0.75 * sqrt(max(0.0, (s2 - 0.62) / 0.38));
  float st = sin(t);
  float x = 16.0 * st * st * st;
  float y = 13.0 * cos(t) - 5.0 * cos(2.0 * t) - 2.0 * cos(3.0 * t) - cos(4.0 * t);
  float sc = 0.40 * fill;
  vec3 p = vec3(x * sc, y * sc, (s3 - 0.5) * (fill < 1.0 ? 1.8 : 0.55));
  p *= 1.0 + 0.035 * sin(uTime * 4.5) * step(0.5, uHeart);
  return rotY(p, uViewRot) + vec3(0.0, 6.8, 0.0);
}
vec3 morph(vec3 treeP, float tA, float s1, float s2, float s3, out float chaos) {
  float ki = clamp((uIntro - tA) / 0.95, 0.0, 1.0);
  float ci = 1.0 - ki * ki * (3.0 - 2.0 * ki);
  chaos = max(ci, uGal);
  vec3 g = galaxyPos(s1, s2, s3);
  vec3 p = mix(treeP, g, chaos);
  p = rotY(p - vec3(0.0, 6.0, 0.0), chaos * (1.0 - chaos) * 2.4) + vec3(0.0, 6.0, 0.0);
  vec3 hp = heartPos(fract(s1 * 3.7 + s2), s2, s3);
  float hk = clamp(uHeart * 1.25 - s3 * 0.25, 0.0, 1.0);
  hk = hk * hk * (3.0 - 2.0 * hk);
  p = mix(p, hp, hk);
  chaos = max(chaos, hk);
  return p;
}
`;

const NEEDLE_VERT = /* glsl */`
${GLSL_COMMON}
${GLSL_MORPH}
attribute vec3 aPos; attribute vec3 aDir; attribute vec4 aMisc; attribute vec4 aShade; attribute vec4 aL;
uniform float uPixel, uLightN, uGlow, uFlow, uBurst, uPulse;
uniform sampler2D uLightTex;
uniform vec3 uMoonDir, uBulbA, uNeedle, uSpark, uAccent;
uniform vec3 uRayO, uRayD; uniform float uRayK;
varying vec3 vCol;
float lightI(float idx) { return texture2D(uLightTex, vec2((idx + 0.5) / uLightN, 0.5)).r; }
void main() {
  float appear = smoothstep(${I.burst.toFixed(2)} + aMisc.z * 0.4, ${I.burst.toFixed(2)} + 0.22 + aMisc.z * 0.4, uIntro);
  float chaos;
  vec3 p = morph(aPos, aMisc.y, aMisc.z, aShade.z, aShade.w, chaos);
  float lenK = mix(1.0, 0.22, chaos) * appear;
  vec3 axis = aDir * aMisc.x * lenK;
  vec3 a = p + axis * position.x;
  float dist = max(length(cameraPosition - a), 0.1);
  float width = max(0.007, dist * uPixel * 0.82) * (1.0 - 0.62 * position.x) * mix(1.0, 1.5, chaos);
  vec3 cr = cross(axis + vec3(1e-4, 2e-4, 3e-4), cameraPosition - a);
  float cr2 = dot(cr, cr);
  vec3 side = (cr2 > 1e-10 ? cr * inversesqrt(cr2) : vec3(1.0, 0.0, 0.0)) * width * position.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(a + side, 1.0);
  if (appear <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);

  float outer = aShade.x;
  vec3 rad = vec3(aPos.x, 0.0, aPos.z);
  vec3 radN = dot(rad, rad) > 1e-8 ? normalize(rad) : vec3(1.0, 0.0, 0.0);
  vec3 n = normalize(radN * 0.8 + aDir * 0.5 + vec3(0.0, 0.25, 0.0));
  vec3 base = uNeedle * mix(0.45, 1.35, aMisc.z);
  base = mix(base, uNeedle * vec3(0.7, 1.05, 1.5), step(0.82, fract(aMisc.z * 7.31)));
  base = mix(base, uNeedle * vec3(2.1, 1.8, 1.1), outer * outer * 0.6 * position.x);
  vec3 V = normalize(cameraPosition - a);
  float ndl = max(dot(n, uMoonDir), 0.0);
  float rim = safePow(1.0 - clamp(dot(n, V), 0.0, 1.0), 3.0) * outer;
  vec3 col = base * (vec3(0.10, 0.14, 0.24) + vec3(0.28, 0.36, 0.62) * ndl);
  col += vec3(0.08, 0.13, 0.26) * rim * 0.55 * position.x;
  float I0 = lightI(aL.x), I1 = lightI(aL.z);
  float w = I0 * exp(-aL.y * aL.y / 0.14) + I1 * exp(-aL.w * aL.w / 0.14);
  col += base * uBulbA * 4.8 * w * 1.75 + uBulbA * w * w * 0.025;
  col += base * uBulbA * 1.6 * uGlow * (1.0 - outer) * 0.55;
  // bright branch-tip silhouette catchlight + subtle iridescence
  float tip = safePow(outer, 5.0) * position.x;
  vec3 prism = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + aMisc.z * 18.0 + uTime * 0.7);
  col += mix(uBulbA, prism, 0.28) * tip * 0.08 * uGlow;
  // flowing golden light waves climbing the boughs
  float r = length(aPos.xz);
  float flow = safePow(0.5 + 0.5 * sin(r * 2.1 - uTime * 2.4 + aPos.y * 0.5), 12.0);
  col += uSpark * flow * uFlow * 0.26 * (0.35 + outer);
  // orb-click pulse wave racing up the tree
  float pw = exp(-((aPos.y - uPulse) * (aPos.y - uPulse)) * 1.2) * step(0.0, uPulse) * step(uPulse, 15.0);
  col += mix(uSpark, prism, 0.35) * pw * 1.1 * (0.4 + outer);
  // crisp snow on upper branch tips
  vec3 snowCol = vec3(0.24, 0.28, 0.40) * (0.35 + 0.65 * ndl) + uBulbA * w * 0.52 + vec3(0.02, 0.03, 0.05);
  col = mix(col, snowCol * mix(0.45, 1.0, outer), aMisc.w * smoothstep(0.32, 1.0, position.x) * 0.88);
  // interactive cursor light brush
  vec3 rp = a - uRayO; float along = dot(rp, uRayD); float rd = length(rp - uRayD * along);
  col += uSpark * exp(-rd * rd * 0.8) * uRayK * 0.65 * (0.3 + outer);
  // star-sea / heart magic glow (kept crisp so individual stars sparkle)
  float tw = 0.55 + 0.45 * sin(uTime * (2.0 + aMisc.z * 4.5) + aShade.z * 30.0);
  vec3 gcol = mix(uSpark, vec3(1.0), step(0.74, aShade.w)) * (0.16 + 0.55 * aMisc.z) * tw;
  gcol = mix(gcol, uAccent * 1.25, step(0.88, aShade.z) * 0.75);
  vec3 hcol = mix(uAccent * 1.2, uSpark * 1.1, aMisc.z) * (0.22 + 0.58 * tw);
  vec3 glowCol = mix(gcol, hcol, clamp(uHeart, 0.0, 1.0));
  col = mix(col, glowCol, chaos);
  col += uSpark * uBurst * 0.45;
  vCol = col;
}`;
const NEEDLE_FRAG = `varying vec3 vCol; void main() { gl_FragColor = vec4(vCol, 1.0); }`;

const BULB_VERT = /* glsl */`
${GLSL_COMMON}
${GLSL_MORPH}
attribute vec4 aB; attribute vec4 aB2;
uniform float uPixel, uLightN; uniform sampler2D uLightTex;
uniform vec3 uBulbA, uBulbB, uAccent;
varying vec3 vCol; varying float vI;
void main() {
  float I = texture2D(uLightTex, vec2((aB.z + 0.5) / uLightN, 0.5)).r;
  float chaos;
  vec3 p = morph(position, aB2.x, aB.x, aB2.y, aB2.z, chaos);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(0.25 / (max(-mv.z, 0.1) * uPixel), 2.5, 76.0) * (0.55 + 0.45 * min(I, 1.4)) * mix(1.0, 1.45, chaos);
  vec3 c = mix(uBulbA, uBulbB, aB.y);
  if (aB.y > 0.88) c = uAccent;
  vCol = c; vI = max(I, chaos * 0.75) * step(${I.burst.toFixed(2)}, uIntro);
  if (vI <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const BULB_FRAG = /* glsl */`
varying vec3 vCol; varying float vI;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float core = smoothstep(0.34, 0.0, r);
  float halo = exp(-r * r * 6.0) * 0.35;
  float a = core + halo; if (a < 0.003) discard;
  gl_FragColor = vec4(vCol * (core * 5.4 + halo * 1.1) * vI, 1.0);
}`;

// 8-ray crystal starburst glints on outer branch tips
const GLINT_VERT = /* glsl */`
${GLSL_COMMON}
${GLSL_MORPH}
attribute vec4 aG; // seed, size, s2, s3
uniform float uPixel, uGlow; uniform vec3 uSpark, uAccent;
varying vec3 vC; varying float vA; varying float vRot;
void main() {
  float chaos;
  vec3 p = morph(position, ${I.ignite.toFixed(2)} + aG.x * 0.6, aG.x, aG.z, aG.w, chaos);
  vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
  float tw = safePow(0.5 + 0.5 * sin(uTime * (1.8 + aG.x * 2.5) + aG.z * 50.0), 6.0);
  gl_PointSize = clamp(aG.y * (0.5 + 0.9 * tw) / (max(-mv.z, 0.1) * uPixel), 4.0, 72.0);
  vA = tw * uGlow * (1.0 - chaos * 0.4) * step(${I.ignite.toFixed(2)}, uIntro);
  vec3 prism = 0.6 + 0.4 * cos(vec3(0.0, 2.1, 4.2) + aG.x * 20.0);
  vC = mix(uSpark, mix(vec3(1.0), prism, 0.45), 0.55);
  vRot = aG.x * 3.14159 + uTime * 0.12;
  if (vA < 0.05) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const GLINT_FRAG = /* glsl */`
varying vec3 vC; varying float vA; varying float vRot;
void main() {
  vec2 q = (gl_PointCoord - 0.5) * 2.0;
  float c = cos(vRot), s = sin(vRot); vec2 p = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  float r = length(p);
  float cross1 = exp(-abs(p.x) * 24.0) * exp(-abs(p.y) * 3.2) + exp(-abs(p.y) * 24.0) * exp(-abs(p.x) * 3.2);
  vec2 d = vec2(p.x + p.y, p.x - p.y) * 0.7071;
  float cross2 = (exp(-abs(d.x) * 30.0) * exp(-abs(d.y) * 5.0) + exp(-abs(d.y) * 30.0) * exp(-abs(d.x) * 5.0)) * 0.45;
  float core = exp(-r * r * 32.0) * 1.4;
  float a = (cross1 + cross2 + core) * vA;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vC * a * 2.4, 1.0);
}`;

// Gossamer golden stardust ribbons orbiting the tree
const RIBBON_VERT = /* glsl */`
${GLSL_COMMON}
attribute vec4 aR; // u(0..1), lane(0/1), spread, phase
uniform float uTime, uPixel, uFlow, uGal, uHeart;
uniform vec3 uSpark, uAccent;
varying vec3 vC; varying float vA;
void main() {
  float u = fract(aR.x + uTime * (0.042 + aR.y * 0.012));
  float y = 0.5 + u * ${(H + 0.1).toFixed(2)};
  float R = (0.16 + ${(RB - 0.14).toFixed(2)} * safePow(1.0 - clamp(y / ${H.toFixed(2)}, 0.0, 1.0), 1.06)) * (1.09 + 0.06 * aR.y) + 0.18;
  float a = u * 18.8495 + aR.y * 3.14159 - uTime * 0.45;
  vec3 p = vec3(cos(a) * R, y, sin(a) * R);
  p += vec3(cos(a) * (aR.z - 0.5) * 0.4, (aR.w - 0.5) * 0.35, sin(a) * (aR.z - 0.5) * 0.4);
  vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
  float fade = smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.85, u);
  float tw = 0.55 + 0.45 * sin(uTime * 3.5 + aR.w * 40.0);
  gl_PointSize = clamp((0.06 + 0.09 * aR.z) / (max(-mv.z, 0.1) * uPixel), 1.5, 16.0);
  vA = fade * tw * uFlow * (1.0 - max(uGal, uHeart)) * 0.72;
  vC = mix(uSpark, vec3(1.0, 0.96, 0.86), aR.z);
  if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const RIBBON_FRAG = /* glsl */`
varying vec3 vC; varying float vA;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.0, r) * vA;
  if (a < 0.005) discard;
  gl_FragColor = vec4(vC * a * 2.2, 1.0);
}`;

export function buildTree(scene, uniformsShared, density = 1) {
  const bulbs = genBulbs();
  const nd = genNeedles(bulbs, density);
  const lightData = new Float32Array(1024);
  const lightTex = new THREE.DataTexture(lightData, 1024, 1, THREE.RedFormat, THREE.FloatType);
  lightTex.needsUpdate = true;

  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aPos', new THREE.InstancedBufferAttribute(nd.P, 3));
  g.setAttribute('aDir', new THREE.InstancedBufferAttribute(nd.D, 3));
  g.setAttribute('aMisc', new THREE.InstancedBufferAttribute(nd.M, 4));
  g.setAttribute('aShade', new THREE.InstancedBufferAttribute(nd.S, 4));
  g.setAttribute('aL', new THREE.InstancedBufferAttribute(nd.L, 4));
  g.instanceCount = nd.n;

  const uniforms = Object.assign(uniformsShared, {
    uPixel: { value: 0.001 }, uLightN: { value: 1024 }, uGlow: { value: 0 }, uFlow: { value: 0 }, uBurst: { value: 0 }, uPulse: { value: -5 },
    uLightTex: { value: lightTex }, uMoonDir: { value: new THREE.Vector3(0.40, 0.30, -1).normalize() },
    uRayO: { value: new THREE.Vector3() }, uRayD: { value: new THREE.Vector3(0, 0, -1) }, uRayK: { value: 0 },
  });
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: NEEDLE_VERT, fragmentShader: NEEDLE_FRAG, uniforms, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; scene.add(mesh);

  const bg = new THREE.BufferGeometry();
  const bp = new Float32Array(bulbs.length * 3), ba = new Float32Array(bulbs.length * 4), ba2 = new Float32Array(bulbs.length * 4);
  bulbs.forEach((b, i) => { bp.set([b.x, b.y, b.z], i * 3); ba.set([b.seed, b.warm, i, b.strand], i * 4); ba2.set([b.strand ? b.onT : timeAtU(b.u), b.s2, b.s3, 0], i * 4); });
  bg.setAttribute('position', new THREE.BufferAttribute(bp, 3));
  bg.setAttribute('aB', new THREE.BufferAttribute(ba, 4));
  bg.setAttribute('aB2', new THREE.BufferAttribute(ba2, 4));
  const bpts = new THREE.Points(bg, new THREE.ShaderMaterial({ vertexShader: BULB_VERT, fragmentShader: BULB_FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  bpts.frustumCulled = false; scene.add(bpts);

  // starburst glints on outer tips
  const rndG = mulberry32(909); const NG = 180;
  const gp = new Float32Array(NG * 3), ga = new Float32Array(NG * 4);
  for (let i = 0; i < NG; i++) {
    const h = 0.08 + Math.pow(rndG(), 1.15) * 0.88; const y = h * H;
    const a = i * GOLDEN * 1.9 + rndG() * 0.5; const r = treeRadius(y) * (0.94 + rndG() * 0.10);
    gp.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
    ga.set([rndG(), 0.35 + rndG() * 0.5, rndG(), rndG()], i * 4);
  }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gp, 3)); gg.setAttribute('aG', new THREE.BufferAttribute(ga, 4));
  const glints = new THREE.Points(gg, new THREE.ShaderMaterial({ vertexShader: GLINT_VERT, fragmentShader: GLINT_FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glints.frustumCulled = false; scene.add(glints);

  // magic ascending stardust ribbons
  const NR = 2400; const rp = new Float32Array(NR * 3), ra = new Float32Array(NR * 4);
  for (let i = 0; i < NR; i++) ra.set([rndG(), i % 2, rndG(), rndG()], i * 4);
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('aR', new THREE.BufferAttribute(ra, 4));
  const ribbons = new THREE.Points(rg, new THREE.ShaderMaterial({ vertexShader: RIBBON_VERT, fragmentShader: RIBBON_FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  ribbons.frustumCulled = false; scene.add(ribbons);

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.36, 3.8, 16); trunkGeo.translate(0, 1.9, 0);
  const trunk = new THREE.Mesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.9 }));
  trunk.position.y = -0.2; scene.add(trunk);

  const proj = new THREE.Vector3();
  let pulse = -5;
  function triggerPulse() { pulse = 0; }
  function update(t, intro, state, camera, pixel, cursor) {
    uniforms.uPixel.value = pixel;
    if (pulse >= 0) { pulse += cursor.dt * 11.5; if (pulse > 16) pulse = -5; }
    uniforms.uPulse.value = pulse;
    for (let i = 0; i < bulbs.length; i++) {
      const b = bulbs[i];
      let I0 = 0;
      if (intro > b.onT) I0 = 0.55 * smooth(b.onT, b.onT + 0.16, intro);
      if (intro > b.fullT) I0 = Math.max(I0, smooth(b.fullT, b.fullT + 0.24, intro) + (1 - smooth(b.fullT, b.fullT + 0.5, intro)) * 0.8 * smooth(b.fullT, b.fullT + 0.06, intro));
      const tw = 0.80 + 0.20 * Math.sin(t * (1.3 + 2.6 * b.seed) + b.seed * 40);
      const chase = b.strand ? Math.pow(Math.max(0, Math.sin(b.u * 34 - t * 2.4)), 10) * 0.55 * state.chase : 0;
      const pw = pulse >= 0 ? Math.exp(-((b.y - pulse) ** 2) * 1.1) * 1.1 : 0;
      if (cursor.active && I0 > 0) {
        proj.set(b.x, b.y, b.z).project(camera);
        const dx = (proj.x - cursor.ndc[0]) * cursor.aspect, dy = proj.y - cursor.ndc[1];
        const d2 = dx * dx + dy * dy;
        if (d2 < 0.025 && proj.z < 1) b.touch = Math.max(b.touch, 1 - d2 / 0.025);
      }
      b.touch *= Math.exp(-cursor.dt * 1.2);
      lightData[i] = I0 * (tw + chase + pw) + b.touch * 1.7 * Math.min(1, I0 + 0.3);
    }
    lightTex.needsUpdate = true;
    uniforms.uGlow.value = smooth(I.ignite, I.full, intro) * (0.92 + 0.08 * Math.sin(t * 1.7));
    uniforms.uFlow.value = smooth(I.full, I.full + 1.5, intro);
    const ly = intro > I.climb0 ? 0.4 + Math.min(1, (intro - I.climb0) / (I.climb1 - I.climb0)) * (H - 0.4) : 0;
    const chaos = Math.max(state.gal, state.heart);
    trunk.scale.y = Math.max(0.001, clamp((ly - 1.0) / 3.8) * (1 - chaos));
    trunk.visible = ly > 1.05 && chaos < 0.98;
  }
  return { update, triggerPulse, uniforms, bulbs, count: nd.n, levels: nd.levels };
}
