// Procedural grand fir (whorled branches -> twigs -> snowy needles) + warm fairy lights + crystal starburst glints +
// magical orbiting stardust ribbons. Morphs smoothly into a 3-arm star-sea galaxy or a glowing 3D heart.
import * as THREE from 'three';
import { MOON_DIR, H, RB, GOLDEN, I, GIFT_SPOTS, mulberry32, treeRadius, spiralPoint, timeAtU, uAtY, clamp, smooth, GLSL_COMMON } from './util.js';

// Sample in metres so neighbouring whorls share a contour without locking all tiers together.
function whorlScale(az, h) {
  return 1.0 + 0.08 * Math.sin(az * 3 + h * 0.71) + 0.045 * Math.sin(az * 7 - h * 1.27);
}

export function boughRadius(y, az) {
  return treeRadius(y) * whorlScale(az, y);
}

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
  const extraClear = [[-2.08, 3.68, 0.62, 0.42, 0.82], [-0.34, 4.08, 0.52, 0.38, 0.65]];
  for (const b of bulbs) {
    const shapeK = whorlScale(Math.atan2(b.z, b.x), b.y);
    b.x *= shapeK;
    b.z *= shapeK;
    // Preserve the strand order and light indices. Allow for rotated lids and bows.
    if (b.y < 0.95) {
      for (const [x,z,w,h,d] of GIFT_SPOTS) {
        if (Math.hypot(b.x-x,b.z-z) < 0.535*Math.hypot(w,d)+0.08)
          b.y = Math.max(b.y, h + 0.28*Math.min(w,d) + 0.15);
      }
      for (const [x,z,w,h,d] of extraClear) {
        if (Math.hypot(b.x-x,b.z-z) < 0.535*Math.hypot(w,d)+0.08)
          b.y = Math.max(b.y, h + 0.28*Math.min(w,d) + 0.15);
      }
      if (!b.strand) b.u = uAtY(b.y);
    }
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
  // Deform after sampling. Changing L or the segment lengths would change both
  // the instance count and the seeded galaxy/heart coordinates.
  let shapeK = 1, pocket = 0;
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
      const outer = clamp(Math.hypot(x, z) / Math.max(treeRadius(y), 0.2));
      const recess = pocket * (1 - smooth(0.52, 0.89, outer));
      const radiusK = shapeK * (1 - 0.08 * recess);
      P.push(x * radiusK, y, z * radiusK); D.push(v.x, v.y, v.z);
      const cap = smooth(0.68, 0.99, outer);
      const snow = snowy && v.y > 0.24 && rnd() < 0.62 + 0.32 * cap ? 1 : 0;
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
      shapeK = whorlScale(az, y0);
      pocket = smooth(0.025, 0.095, 1 - shapeK);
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
  shapeK = 1; pocket = 0;
  needlesAlong([0, H - 1.3, 0], [0, H + 0.1, 0], 280, 0.85, false);

  const n = P.length / 3;
  // Bake overhead needle density into aShade.y, using three bands above each twig.
  // The grid includes a margin beyond the longest branches and the leader.
  const pitch = 0.32, stride = 48, slice = stride*stride;
  const cover = new Uint16Array(slice*48);
  const voxel = (i) => Math.floor(P[3*i]/pitch+24) + stride*Math.floor(P[3*i+2]/pitch+24)
    + slice*Math.floor(P[3*i+1]/pitch+2);
  for (let i=0; i<n; i++) cover[voxel(i)]++;
  for (let i=0; i<n; i++) {
    const top = voxel(i) + slice;
    const overhead = cover[top] + 0.65*cover[top+slice] + 0.32*cover[top+2*slice];
    S[4*i+1] *= 0.42 + 0.58/(1 + overhead/(72*Math.max(0.1,density)));
  }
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
  // Deterministically shuffle needle instance order after AO & nearest-bulb baking so any prefix
  // [0, Math.round(n * ratio)) samples the full fir crown uniformly from skirt to leader tip.
  const shufRnd = mulberry32(20261225);
  const order = new Int32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(shufRnd() * (i + 1));
    const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
  }
  const sP = new Float32Array(n * 3), sD = new Float32Array(n * 3);
  const sM = new Float32Array(n * 4), sS = new Float32Array(n * 4), sL = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const k = order[i];
    const i3 = i * 3, k3 = k * 3;
    sP[i3] = P[k3]; sP[i3 + 1] = P[k3 + 1]; sP[i3 + 2] = P[k3 + 2];
    sD[i3] = D[k3]; sD[i3 + 1] = D[k3 + 1]; sD[i3 + 2] = D[k3 + 2];
    const i4 = i * 4, k4 = k * 4;
    sM[i4] = M[k4]; sM[i4 + 1] = M[k4 + 1]; sM[i4 + 2] = M[k4 + 2]; sM[i4 + 3] = M[k4 + 3];
    sS[i4] = S[k4]; sS[i4 + 1] = S[k4 + 1]; sS[i4 + 2] = S[k4 + 2]; sS[i4 + 3] = S[k4 + 3];
    sL[i4] = L4[k4]; sL[i4 + 1] = L4[k4 + 1]; sL[i4 + 2] = L4[k4 + 2]; sL[i4 + 3] = L4[k4 + 3];
  }
  return { n, P: sP, D: sD, M: sM, S: sS, L: sL, levels: level };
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
  float hFrac = clamp(treeP.y / 12.6, 0.0, 1.0);
  float stagger = hFrac * 0.24 + s3 * 0.10;
  float gLag = clamp(uGal * 1.36 - stagger, 0.0, 1.0);
  float gK = gLag * gLag * (3.0 - 2.0 * gLag);
  chaos = max(ci, gK);
  vec3 g = galaxyPos(s1, s2, s3);
  float swirl = chaos * (1.0 - chaos) * (3.6 + 1.4 * hFrac);
  float lift = chaos * (1.0 - chaos) * (1.15 + 0.65 * s2);
  vec3 p = mix(treeP, g, chaos);
  p = rotY(p - vec3(0.0, 6.0, 0.0), swirl) + vec3(0.0, 6.0 + lift, 0.0);
  vec3 hp = heartPos(fract(s1 * 3.7 + s2), s2, s3);
  float hLag = clamp(uHeart * 1.36 - (1.0 - hFrac) * 0.22 - s3 * 0.12, 0.0, 1.0);
  float hk = hLag * hLag * (3.0 - 2.0 * hLag);
  float hSwirl = hk * (1.0 - hk) * 2.8;
  p = mix(p, hp, hk);
  p = rotY(p - vec3(0.0, 6.4, 0.0), hSwirl) + vec3(0.0, 6.4, 0.0);
  chaos = max(chaos, hk);
  return p;
}
`;

// Haute-couture tree dress uniforms & branchless 3-style palette helper
// 0 = Classic Emerald & Gold Fir, 1 = Alpine Frosted Silver Fir, 2 = Rose-Gold Couture Fir
const GLSL_DRESS = /* glsl */`
uniform float uDressPrev, uDressCurr, uDressScanY, uDressScanActive;
uniform float uGatherWaveY, uGatherWaveStrength;
vec3 dressWeights(float d) {
  float w1 = smoothstep(0.5, 1.0, d) * (1.0 - smoothstep(1.0, 1.5, d));
  float w2 = smoothstep(1.5, 2.0, d);
  float w0 = max(0.0, 1.0 - w1 - w2);
  return vec3(w0, w1, w2);
}
vec3 dressBlendAt(float worldY) {
  float k = smoothstep(uDressScanY - 0.38, uDressScanY + 0.38, worldY);
  return mix(dressWeights(uDressPrev), dressWeights(uDressCurr), k);
}
vec3 dressBulbA(vec3 dw, vec3 baseA) {
  return dw.x * baseA + dw.y * vec3(0.76, 0.90, 1.00) + dw.z * vec3(1.00, 0.60, 0.56);
}
vec3 dressBulbB(vec3 dw, vec3 baseB) {
  return dw.x * baseB + dw.y * vec3(1.00, 0.96, 0.86) + dw.z * vec3(1.00, 0.86, 0.72);
}
vec3 dressAccent(vec3 dw, vec3 baseAcc) {
  return dw.x * baseAcc + dw.y * vec3(0.62, 0.84, 1.00) + dw.z * vec3(1.00, 0.42, 0.54);
}
vec3 dressSpark(vec3 dw, vec3 baseSpk) {
  return dw.x * baseSpk + dw.y * vec3(0.86, 0.95, 1.00) + dw.z * vec3(1.00, 0.78, 0.72);
}
`;

const GLSL_HDR_CAP = /* glsl */`
vec3 capHDR(vec3 c) {
  vec3 pos = max(c, vec3(0.0));
  float mx = max(pos.r, max(pos.g, pos.b));
  return mx > 2.15 ? pos * (2.15 / mx) : pos;
}
`;

const NEEDLE_VERT = /* glsl */`
${GLSL_COMMON}
${GLSL_MORPH}
${GLSL_DRESS}
attribute vec3 aPos; attribute vec3 aDir; attribute vec4 aMisc; attribute vec4 aShade; attribute vec4 aL;
uniform float uPixel, uLightN, uGlow, uFlow, uMagic, uBurst, uPulse, uNeedleWidthBoost;
uniform float uHandRippleY, uHandRippleStrength, uHandRipplePhase;
uniform sampler2D uLightTex;
uniform vec3 uMoonDir, uBulbA, uNeedle, uSpark, uAccent;
uniform vec3 uRayO, uRayD; uniform float uRayK;
varying vec3 vCol; varying float vAcross;
float lightI(float idx) { return texture2D(uLightTex, vec2((idx + 0.5) / uLightN, 0.5)).r; }
void main() {
  float appear = smoothstep(${I.burst.toFixed(2)} + aMisc.z * 0.4, ${I.burst.toFixed(2)} + 0.22 + aMisc.z * 0.4, uIntro);
  float chaos;
  vec3 p = morph(aPos, aMisc.y, aMisc.z, aShade.z, aShade.w, chaos);
  float lenK = mix(1.0, 0.22, chaos) * appear;
  vec3 axis = aDir * aMisc.x * lenK;
  vec3 a = p + axis * position.x;
  float dist = max(length(cameraPosition - a), 0.1);
  float width = max(0.0085, dist * uPixel * 0.90) * (1.0 - 0.52 * position.x) * mix(1.0, 1.48, chaos) * uNeedleWidthBoost;
  vec3 cr = cross(axis + vec3(1e-4, 2e-4, 3e-4), cameraPosition - a);
  float cr2 = dot(cr, cr);
  vec3 side = (cr2 > 1e-10 ? cr * inversesqrt(cr2) : vec3(1.0, 0.0, 0.0)) * width * position.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(a + side, 1.0);
  if (appear <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vAcross = position.y;

  vec3 dw = dressBlendAt(aPos.y);
  vec3 bulbA = dressBulbA(dw, uBulbA);
  vec3 sparkC = dressSpark(dw, uSpark);
  vec3 accentC = dressAccent(dw, uAccent);
  vec3 firBase0 = uNeedle;
  vec3 firBase1 = mix(uNeedle * vec3(0.86, 1.08, 1.42), vec3(0.030, 0.068, 0.096), 0.46);
  vec3 firBase2 = uNeedle * vec3(1.08, 0.94, 0.86) + vec3(0.004, 0.001, 0.002);
  vec3 needleTone = dw.x * firBase0 + dw.y * firBase1 + dw.z * firBase2;

  float outer = aShade.x;
  vec3 rad = vec3(aPos.x, 0.0, aPos.z);
  vec3 radN = safeNormalize3(rad);
  vec3 n = safeNormalize3(radN * 0.78 + aDir * 0.52 + vec3(0.0, 0.28, 0.0));
  vec3 V = safeNormalize3(cameraPosition - a);
  float height = clamp(aPos.y / 12.0, 0.0, 1.0);
  float upward = smoothstep(-0.45, 0.80, aDir.y);
  float boughAO = smoothstep(0.14, 0.88, aShade.y);
  float exposure = aShade.y * mix(0.44, 1.0, upward) * mix(0.72, 1.0, height);
  float edge = smoothstep(0.52, 1.0, outer);
  float visibility = 0.14 + 0.86 * exposure * (0.56 + 0.44 * edge);
  float tip = edge * edge * position.x;
  float ndl = max(0.0, dot(n, uMoonDir));
  float rim = safePow(1.0 - abs(clamp(dot(n, V), -1.0, 1.0)), 2.5);

  // Sculpted Alpine fir bough foliage: velvet emerald pockets under whorls -> lush blue-green outer tips
  vec3 base = needleTone * mix(0.74, 1.24, aMisc.z);
  vec3 blueFirShift = mix(vec3(0.78, 1.03, 0.88), vec3(0.74, 1.12, 1.32), smoothstep(0.32, 0.96, outer) * (0.45 + 0.55 * upward));
  base *= mix(vec3(1.0), blueFirShift, 0.48 + 0.42 * aShade.z);
  base *= mix(0.76, 1.0, boughAO) * (1.0 + 0.30 * tip);

  vec3 moonTint = dw.x * vec3(0.46, 0.64, 0.86) + dw.y * vec3(0.62, 0.78, 0.96) + dw.z * vec3(0.56, 0.56, 0.74);
  vec3 ambTint = dw.x * vec3(0.24, 0.41, 0.46) + dw.y * vec3(0.34, 0.48, 0.62) + dw.z * vec3(0.28, 0.36, 0.40);
  vec3 col = base * (ambTint + moonTint * ndl) * visibility;
  vec3 rimTint = dw.x * vec3(0.082, 0.128, 0.195) + dw.y * vec3(0.155, 0.215, 0.295) + dw.z * vec3(0.145, 0.105, 0.125);
  col += rimTint * rim * tip * (0.20 + 0.80 * ndl);

  // Direct fairy-bulb illumination + soft warm subsurface core transmittance through spruce needles
  float I0 = lightI(aL.x), I1 = lightI(aL.z);
  float w = I0 * exp(-aL.y * aL.y / 0.14) + I1 * exp(-aL.w * aL.w / 0.14);
  float local = 3.65 * w;
  local /= 1.0 + 0.26 * local;
  col += (base + vec3(0.004, 0.002, 0.001)) * bulbA * local * (0.26 + visibility);
  col += base * bulbA * 0.30 * uGlow * exposure;

  // Subsurface warm amber-emerald transmission around bulbs + deep royal hearth-core glow
  float wSSS = I0 * exp(-aL.y * aL.y / 0.60) + I1 * exp(-aL.w * aL.w / 0.60);
  float sssLocal = (1.72 * wSSS) / (1.0 + 0.46 * wSSS);
  float coreBand = smoothstep(0.96, 0.22, outer) * smoothstep(0.05, 0.44, outer);
  vec3 sssFilter = dw.x * vec3(1.18, 1.38, 0.68) + dw.y * vec3(0.94, 1.18, 1.24) + dw.z * vec3(1.26, 1.02, 0.86);
  vec3 sssEmiss = (dw.x * vec3(0.015, 0.012, 0.004) + dw.y * vec3(0.012, 0.016, 0.020) + dw.z * vec3(0.018, 0.010, 0.010)) * bulbA;
  col += (base * sssFilter * bulbA + sssEmiss) * sssLocal * (0.46 + 0.36 * position.x + 0.32 * coreBand);

  float hearthCore = (1.0 - smoothstep(0.24, 0.90, outer)) * (0.48 + 0.52 * (1.0 - height)) * uGlow;
  col += (base * sssFilter * 0.82 + sssEmiss * 0.85) * bulbA * hearthCore * 0.36;

  // Rich velvety emerald pockets under whorls (sculptural tier separation, no muddy flatness)
  float interior = 0.54 * (1.0 - 0.78 * edge) * (1.0 - visibility) / (1.0 + local);
  vec3 velvetTint = dw.x * vec3(0.50, 0.86, 0.60) + dw.y * vec3(0.56, 0.82, 0.96) + dw.z * vec3(0.64, 0.78, 0.62);
  col += needleTone * velvetTint * interior * uGlow * (0.92 + 0.32 * aShade.z);
  col += base * vec3(0.76, 1.12, 0.74) * bulbA * 0.088 * uGlow * interior;

  // Gentle shadow toe lift keeping deep spruce velvet intact
  float shadow = invSmooth(0.020, 0.090, dot(col, vec3(0.2126, 0.7152, 0.0722)));
  float scatter = 0.54 * shadow * (1.0 - 0.62 * edge) * uGlow * (0.86 + 0.28 * aShade.w);
  col += needleTone * (vec3(0.14, 0.22, 0.25) + 0.045 * bulbA) * scatter;

  vec3 prism = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + aMisc.z * 18.0 + uTime * 0.7);
  col += mix(bulbA, prism, 0.20) * tip * 0.018 * uGlow;

  // Gentle breathing spiral wave around the crown
  float phase = aPos.y * 1.16 - uTime * 0.81;
  float spiral = dot(radN.xz, vec2(cos(phase), -sin(phase)));
  float breath = 0.07 * spiral * (1.0 - uMagic) * (1.0 - 0.88 * edge);
  col *= 1.0 + vec3(1.0, 0.78, 0.36) * breath;

  // Flowing golden light waves climbing the boughs
  float r = length(aPos.xz);
  float flow = safePow(0.5 + 0.5 * sin(r * 2.1 - uTime * 2.4 + aPos.y * 0.5), 12.0);
  col += sparkC * flow * uFlow * 0.048 * visibility * (0.35 + outer);

  // Orb-click pulse wave racing up the tree
  float pw = exp(-((aPos.y - uPulse) * (aPos.y - uPulse)) * 1.2) * step(0.0, uPulse) * step(uPulse, 15.0);
  col += mix(sparkC, prism, 0.35) * pw * 1.1 * (0.4 + outer);

  // Upward outer needle-tip alpine frost + micro diamond ice-crystal glints (dress-aware)
  float frostMask = smoothstep(0.28, 0.85, aDir.y) * smoothstep(0.62, 0.98, outer) * smoothstep(0.18, 0.92, position.x);
  float boughAz = atan(aPos.z, abs(aPos.x) < 1e-5 ? 1e-5 : aPos.x);
  float boughPatch = 0.5 + 0.5 * sin(aPos.y * 3.1 + boughAz * 4.0 + aShade.z * 1.8);
  float cap = smoothstep(0.66, 0.99, outer) * upward;

  float frostCover0 = clamp(frostMask * (0.44 + 0.18 * boughPatch) + aMisc.w * mix(0.18 * cap, 0.64 + 0.14 * cap, position.x) * (0.58 + 0.42 * upward), 0.0, 0.80);
  float frostCover1 = clamp(frostMask * 1.12 + smoothstep(0.45, 0.95, outer) * smoothstep(-0.06, 0.66, aDir.y) * (0.34 + 0.44 * position.x) + aMisc.w * mix(0.32, 0.88, position.x), 0.0, 0.94);
  float frostCover2 = clamp(frostMask * (0.68 + 0.16 * boughPatch) + smoothstep(0.55, 0.96, outer) * smoothstep(0.10, 0.78, aDir.y) * 0.22 * position.x + aMisc.w * mix(0.16 * cap, 0.56 + 0.12 * cap, position.x), 0.0, 0.82);
  float frostCover = dw.x * frostCover0 + dw.y * frostCover1 + dw.z * frostCover2;

  vec3 frostCol0 = vec3(0.26, 0.31, 0.42) * (0.36 + 0.64 * ndl) + bulbA * local * 0.082 + vec3(0.024, 0.034, 0.054) + cap * (vec3(0.14, 0.18, 0.25) + bulbA * local * 0.065);
  vec3 frostCol1 = vec3(0.38, 0.46, 0.60) * (0.44 + 0.56 * ndl) + bulbA * local * 0.095 + vec3(0.058, 0.084, 0.128) + cap * (vec3(0.18, 0.24, 0.34) + bulbA * local * 0.080);
  vec3 frostCol2 = vec3(0.37, 0.25, 0.26) * (0.40 + 0.60 * ndl) + bulbA * local * 0.115 + vec3(0.056, 0.032, 0.038) + cap * (vec3(0.18, 0.12, 0.13) + bulbA * local * 0.090);
  vec3 frostCol = dw.x * frostCol0 + dw.y * frostCol1 + dw.z * frostCol2;

  col = mix(col, frostCol * (0.28 + 0.78 * visibility), frostCover);

  // Subtle diamond ice-crystal micro-glints on frosted needle tips
  vec3 halfV = safeNormalize3(uMoonDir + V);
  float iceSpec = safePow(max(0.0, dot(n, halfV)), 26.0);
  float crystalTw = safePow(0.5 + 0.5 * sin(uTime * (2.1 + aShade.w * 3.4) + aMisc.z * 57.0 + dot(V, aDir) * 14.0), 10.0);
  float glintBoost = dw.x * 1.0 + dw.y * 1.65 + dw.z * 1.30;
  float diamondGlint = frostMask * (0.26 * iceSpec + 0.44 * crystalTw * smoothstep(0.56, 0.98, aShade.w)) * glintBoost;
  vec3 glintTint = dw.x * vec3(0.90, 0.95, 1.0) + dw.y * vec3(0.86, 0.96, 1.0) + dw.z * vec3(1.0, 0.86, 0.80);
  col += glintTint * diamondGlint * (0.34 + 0.66 * visibility) * (0.45 + 0.55 * uGlow);

  // Interactive cursor light brush
  vec3 rp = a - uRayO; float along = dot(rp, uRayD); float rd = length(rp - uRayD * along);
  col += sparkC * exp(-rd * rd * 0.8) * uRayK * 0.65 * (0.3 + outer);

  // Star-sea / heart magic glow (kept crisp so individual stars sparkle)
  float tw = 0.55 + 0.45 * sin(uTime * (2.0 + aMisc.z * 4.5) + aShade.z * 30.0);
  vec3 gcol = mix(sparkC, vec3(1.0), step(0.74, aShade.w)) * (0.16 + 0.55 * aMisc.z) * tw;
  gcol = mix(gcol, accentC * 1.25, step(0.88, aShade.z) * 0.75);
  vec3 hcol = mix(accentC * 1.2, sparkC * 1.1, aMisc.z) * (0.22 + 0.58 * tw);
  vec3 glowCol = mix(gcol, hcol, clamp(uHeart, 0.0, 1.0));
  col = mix(col, glowCol, chaos);
  col += sparkC * uBurst * 0.45;

  // Magic couture dress scan ring (sweeps top y=13.5 -> base y=-0.5 with golden stardust halo)
  if (uDressScanActive > 0.001) {
    float scDy = (a.y - uDressScanY) * 1.45;
    float scBand = exp(-(scDy * scDy)) * uDressScanActive;
    float scAz = atan(a.z, abs(a.x) < 1e-5 ? 1e-5 : a.x);
    float scSpark = 0.58 + 0.42 * sin(scAz * 9.0 - uTime * 7.5 + aMisc.z * 32.0);
    float scGlint = safePow(0.5 + 0.5 * sin(scAz * 19.0 + uTime * 11.0 + aShade.z * 41.0), 6.0);
    vec3 scCol = mix(vec3(1.0, 0.80, 0.40), vec3(1.0, 0.96, 0.86), 0.30 + 0.55 * scGlint);
    col += scCol * scBand * (scSpark * 0.65 + scGlint * 0.95) * (0.45 + 0.75 * outer) * (1.0 - 0.5 * chaos);
  }

  // Post-gather champagne-gold breathing wave cascading from crown to base
  if (uGatherWaveStrength > 0.001) {
    float gwDy = (a.y - uGatherWaveY) * 0.72;
    float gwBand = exp(-(gwDy * gwDy)) * uGatherWaveStrength;
    float gwAz = atan(a.z, abs(a.x) < 1e-5 ? 1e-5 : a.x);
    float gwShimmer = 0.66 + 0.34 * sin(gwAz * 5.0 + uTime * 5.2 + aMisc.z * 24.0);
    vec3 gwGold = mix(vec3(1.0, 0.80, 0.42), vec3(1.0, 0.95, 0.78), 0.35 + 0.45 * outer);
    col += gwGold * gwBand * gwShimmer * (0.44 + 0.68 * outer) * (1.0 - 0.5 * chaos);
  }

  // Interactive hand-gesture magic touch ripple (zero-cost when idle)
  if (uHandRippleStrength > 0.001) {
    float hrDy = (a.y - uHandRippleY) * 0.95;
    float hrBand = exp(-(hrDy * hrDy)) * uHandRippleStrength;
    float hrAz = atan(a.z, abs(a.x) < 1e-5 ? 1e-5 : a.x);
    float hrWave = 0.55 + 0.45 * sin(hrAz * 6.0 - uHandRipplePhase * 4.2 + a.y * 2.4);
    float hrSparkle = 0.65 + 0.35 * sin(uHandRipplePhase * 7.5 + aMisc.z * 28.0 + aShade.z * 19.0);
    vec3 hrChamp = vec3(1.0, 0.84, 0.48);
    vec3 hrEmerald = vec3(0.28, 0.96, 0.68);
    vec3 hrCol = mix(hrEmerald, hrChamp, clamp(0.32 + 0.52 * hrWave + 0.25 * outer, 0.0, 1.0));
    col += hrCol * hrBand * hrSparkle * (0.50 + 0.72 * outer) * (1.0 - 0.35 * chaos);
  }
  vCol = col;
}`;
const NEEDLE_FRAG = /* glsl */`
${GLSL_HDR_CAP}
varying vec3 vCol; varying float vAcross;
void main() {
  float rib = 1.0 - 0.16 * vAcross * vAcross;
  gl_FragColor = vec4(capHDR(vCol * rib), 1.0);
}`;

// Shadow-pass needles: identical morph transform, but light-facing ribbons with a fixed world width so the
// canopy reads as a soft, dense silhouette in a 1024² spot shadow map. Only perspective (spot) shadow cameras
// draw it — the low moon behind the palace would otherwise smear a 35 m tree shadow across the hero plaza.
// r187 PCF shadows capture native depth, so the fragment output is irrelevant.
const NEEDLE_DEPTH_VERT = /* glsl */`
${GLSL_COMMON}
${GLSL_MORPH}
attribute vec3 aPos; attribute vec3 aDir; attribute vec4 aMisc; attribute vec4 aShade;
uniform float uNeedleWidthBoost;
void main() {
  float persp = 1.0 - projectionMatrix[3][3];
  float appear = smoothstep(${I.burst.toFixed(2)} + aMisc.z * 0.4, ${I.burst.toFixed(2)} + 0.22 + aMisc.z * 0.4, uIntro);
  float tree = step(uGal, 0.05) * step(uHeart, 0.05);
  float keep = step(aShade.w, 0.62) * step(0.5, persp) * tree * step(0.001, appear);
  float chaos;
  vec3 p = morph(aPos, aMisc.y, aMisc.z, aShade.z, aShade.w, chaos);
  vec3 axis = aDir * aMisc.x * 1.18 * appear;
  vec3 a = p + axis * position.x;
  vec3 cr = cross(axis + vec3(1e-4, 2e-4, 3e-4), cameraPosition - a);
  float cr2 = dot(cr, cr);
  float width = 0.030 * (1.0 - 0.45 * position.x) * uNeedleWidthBoost;
  vec3 side = (cr2 > 1e-10 ? cr * inversesqrt(cr2) : vec3(1.0, 0.0, 0.0)) * width * position.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(a + side, 1.0);
  if (keep < 0.5 || chaos > 0.05) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const NEEDLE_DEPTH_FRAG = `void main() { gl_FragColor = vec4(1.0); }`;

const BULB_VERT = /* glsl */`
${GLSL_COMMON}
${GLSL_MORPH}
${GLSL_DRESS}
attribute vec4 aB; attribute vec4 aB2;
uniform float uPixel, uLightN, uMagic; uniform sampler2D uLightTex;
uniform float uHandRippleY, uHandRippleStrength, uHandRipplePhase;
uniform vec3 uBulbA, uBulbB, uAccent;
varying vec3 vCol; varying float vI; varying float vWarm;
void main() {
  float I = texture2D(uLightTex, vec2((aB.z + 0.5) / uLightN, 0.5)).r;
  float chaos;
  vec3 p = morph(position, aB2.x, aB.x, aB2.y, aB2.z, chaos);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(mix(0.172, 0.255, uMagic) / (max(-mv.z, 0.1) * uPixel), 3.6, 76.0) * (0.56 + 0.44 * min(I, 1.4)) * mix(1.0, 1.42, chaos);
  vec3 dw = dressBlendAt(position.y);
  vec3 bulbA = dressBulbA(dw, uBulbA);
  vec3 bulbB = dressBulbB(dw, uBulbB);
  vec3 accentC = dressAccent(dw, uAccent);
  vec3 c = mix(bulbA, bulbB, aB.y);
  if (aB.y > 0.88) c = accentC;
  float treeShown = step(${I.burst.toFixed(2)}, uIntro);
  vCol = c; vI = max(I, chaos * 0.75) * treeShown;
  vWarm = dw.x * 1.0 + dw.y * 0.25 + dw.z * 0.78;
  float phase = position.y * 1.16 - uTime * 0.81;
  float spiral = dot(safeNormalize2(position.xz), vec2(cos(phase), -sin(phase)));
  vI *= 1.0 + 0.07 * spiral * (1.0 - uMagic) * (1.0 - step(0.88, aB.y));
  if (uDressScanActive > 0.001 && treeShown > 0.5) {
    float scDy = (p.y - uDressScanY) * 1.35;
    float scBand = exp(-(scDy * scDy)) * uDressScanActive;
    vCol = mix(vCol, vec3(1.0, 0.90, 0.62), clamp(scBand * 0.68, 0.0, 0.8));
    vI += scBand * 0.85;
    gl_PointSize = min(gl_PointSize * (1.0 + 0.30 * scBand), 78.0);
  }
  if (uGatherWaveStrength > 0.001 && treeShown > 0.5) {
    float gwDy = (p.y - uGatherWaveY) * 0.72;
    float gwBand = exp(-(gwDy * gwDy)) * uGatherWaveStrength;
    vCol = mix(vCol, vec3(1.0, 0.88, 0.56), clamp(gwBand * 0.58, 0.0, 0.75));
    vI += gwBand * 0.72;
    gl_PointSize = min(gl_PointSize * (1.0 + 0.22 * gwBand), 78.0);
  }
  if (uHandRippleStrength > 0.001 && treeShown > 0.5) {
    float hrDy = (p.y - uHandRippleY) * 0.95;
    float hrBand = exp(-(hrDy * hrDy)) * uHandRippleStrength;
    float hrAz = atan(p.z, abs(p.x) < 1e-5 ? 1e-5 : p.x);
    float hrWave = 0.5 + 0.5 * sin(hrAz * 5.0 - uHandRipplePhase * 4.6 + aB.x * 12.0);
    vec3 hrTint = mix(vec3(0.38, 0.98, 0.72), vec3(1.0, 0.88, 0.56), 0.38 + 0.62 * hrWave);
    vCol = mix(vCol, hrTint, clamp(hrBand * 0.72, 0.0, 0.85));
    vI += hrBand * (0.65 + 0.45 * hrWave);
    gl_PointSize = min(gl_PointSize * (1.0 + 0.36 * hrBand), 78.0);
  }
  if (vI <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const BULB_FRAG = /* glsl */`
${GLSL_HDR_CAP}
uniform float uMagic;
varying vec3 vCol; varying float vI; varying float vWarm;
void main() {
  vec2 p = (gl_PointCoord - 0.5) * 2.0;
  float r = length(p);
  if (r >= 1.0) discard;
  float edgeFade = 1.0 - smoothstep(0.68, 1.0, r);
  // Tight incandescent tungsten filament pinprick + warm glass bulb envelope
  float filament = exp(-r * r * 36.0);
  float glassCore = 1.0 - smoothstep(0.08, 0.38, r);
  float halo = exp(-r * r * 6.8) * edgeFade * mix(0.16, 0.36, uMagic);
  // Delicate 4-way optical diffraction spikes (cinema prime lens micro-starburst)
  float rayX = exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 3.6);
  float rayY = exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 3.6);
  float diffrac = (rayX + rayY) * edgeFade * mix(0.24, 0.42, uMagic);
  float totalW = filament * 2.65 + glassCore * 1.65 + halo * 1.18 + diffrac * 1.05;
  if (totalW * vI < 0.005) discard;
  // Hue-preserving color layering: hot ivory-gold filament core inside saturated outer flame
  vec3 hotTip = mix(vec3(0.95, 0.98, 1.0), vec3(1.0, 0.94, 0.80), vWarm);
  vec3 coreCol = mix(vCol, hotTip, 0.56);
  vec3 satFlame = mix(vCol, vCol * vCol * 1.24, 0.22);
  vec3 radiance = (coreCol * (filament * 2.65) + vCol * (glassCore * 1.65) + satFlame * (halo * 1.18 + diffrac * 1.05)) * vI;
  gl_FragColor = vec4(capHDR(radiance), 1.0);
}`;

// 8-ray crystal starburst glints on outer branch tips
const GLINT_VERT = /* glsl */`
${GLSL_COMMON}
${GLSL_MORPH}
${GLSL_DRESS}
attribute vec4 aG; // seed, size, s2, s3
uniform float uPixel, uGlow, uMagic; uniform vec3 uSpark, uAccent;
uniform float uHandRippleY, uHandRippleStrength, uHandRipplePhase;
varying vec3 vC; varying float vA; varying float vRot;
void main() {
  float chaos;
  vec3 p = morph(position, ${I.ignite.toFixed(2)} + aG.x * 0.6, aG.x, aG.z, aG.w, chaos);
  vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
  float tw = safePow(0.5 + 0.5 * sin(uTime * (1.8 + aG.x * 2.5) + aG.z * 50.0), 6.0);
  gl_PointSize = clamp(aG.y * (0.5 + 0.9 * tw) / (max(-mv.z, 0.1) * uPixel), 4.0, 72.0);
  float glintShown = step(${I.ignite.toFixed(2)}, uIntro);
  vec3 dw = dressBlendAt(position.y);
  vec3 sparkC = dressSpark(dw, uSpark);
  float dressGain = dw.x * 1.0 + dw.y * 1.25 + dw.z * 1.15;
  vA = tw * max(uGlow, chaos) * mix(0.34, 1.0, uMagic) * glintShown * dressGain;
  vec3 prism = 0.6 + 0.4 * cos(vec3(0.0, 2.1, 4.2) + aG.x * 20.0);
  vC = mix(sparkC, mix(vec3(1.0), prism, 0.42), 0.50);
  if (uDressScanActive > 0.001 && glintShown > 0.5) {
    float scDy = (p.y - uDressScanY) * 1.35;
    float scBand = exp(-(scDy * scDy)) * uDressScanActive;
    vA = min(1.85, vA + scBand * 1.05);
    vC = mix(vC, vec3(1.0, 0.92, 0.68), clamp(scBand * 0.72, 0.0, 0.85));
    gl_PointSize = min(gl_PointSize * (1.0 + 0.35 * scBand), 76.0);
  }
  if (uGatherWaveStrength > 0.001 && glintShown > 0.5) {
    float gwDy = (p.y - uGatherWaveY) * 0.72;
    float gwBand = exp(-(gwDy * gwDy)) * uGatherWaveStrength;
    vA = min(1.85, vA + gwBand * 0.85);
    vC = mix(vC, vec3(1.0, 0.90, 0.60), clamp(gwBand * 0.60, 0.0, 0.78));
    gl_PointSize = min(gl_PointSize * (1.0 + 0.25 * gwBand), 76.0);
  }
  if (uHandRippleStrength > 0.001 && glintShown > 0.5) {
    float hrDy = (p.y - uHandRippleY) * 0.95;
    float hrBand = exp(-(hrDy * hrDy)) * uHandRippleStrength;
    float hrWave = 0.5 + 0.5 * sin(uHandRipplePhase * 4.4 + aG.x * 18.0);
    vA = min(1.85, vA + hrBand * 0.92);
    vC = mix(vC, mix(vec3(0.36, 0.98, 0.72), vec3(1.0, 0.88, 0.56), 0.45 + 0.55 * hrWave), clamp(hrBand * 0.72, 0.0, 0.8));
    gl_PointSize = min(gl_PointSize * (1.0 + 0.35 * hrBand), 76.0);
  }
  vRot = aG.x * 3.14159 + uTime * 0.12;
  if (vA < 0.05) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const GLINT_FRAG = /* glsl */`
${GLSL_HDR_CAP}
varying vec3 vC; varying float vA; varying float vRot;
void main() {
  vec2 q = (gl_PointCoord - 0.5) * 2.0;
  float r = length(q);
  if (r >= 1.0) discard;
  float c = cos(vRot), s = sin(vRot);
  vec2 p = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  float edgeFade = 1.0 - smoothstep(0.72, 1.0, r);
  float cross1 = (exp(-abs(p.x) * 28.0) * exp(-abs(p.y) * 3.0) + exp(-abs(p.y) * 28.0) * exp(-abs(p.x) * 3.0)) * edgeFade;
  vec2 d = vec2(p.x + p.y, p.x - p.y) * 0.70710678;
  float cross2 = (exp(-abs(d.x) * 34.0) * exp(-abs(d.y) * 5.2) + exp(-abs(d.y) * 34.0) * exp(-abs(d.x) * 5.2)) * 0.42 * edgeFade;
  float core = exp(-r * r * 38.0) * 1.55;
  float halo = exp(-r * r * 11.0) * 0.24 * edgeFade;
  float energy = (cross1 * 1.05 + cross2 + core + halo) * vA;
  if (energy < 0.01) discard;
  vec3 coreCol = mix(vC, vec3(1.0, 0.97, 0.90), 0.50);
  vec3 radiance = (coreCol * core + vC * (cross1 * 1.05 + cross2 + halo)) * vA * 2.15;
  gl_FragColor = vec4(capHDR(radiance), 1.0);
}`;

// Gossamer golden stardust ribbons orbiting the tree
const RIBBON_VERT = /* glsl */`
${GLSL_COMMON}
attribute vec4 aR; // u(0..1), lane(0/1), spread, phase
${GLSL_MORPH}
${GLSL_DRESS}
uniform float uPixel, uFlow, uMagic;
uniform vec3 uSpark, uAccent;
varying vec3 vC; varying float vA;
void main() {
  float u = fract(aR.x + uTime * (0.042 + aR.y * 0.012));
  float y = 0.5 + u * ${(H + 0.1).toFixed(2)};
  float R = (0.16 + ${(RB - 0.14).toFixed(2)} * safePow(1.0 - clamp(y / ${H.toFixed(2)}, 0.0, 1.0), 1.06)) * (1.09 + 0.06 * aR.y) + 0.18;
  float a = u * 18.8495 + aR.y * 3.14159 - uTime * 0.45;
  vec3 p = vec3(cos(a) * R, y, sin(a) * R);
  p += vec3(cos(a) * (aR.z - 0.5) * 0.4, (aR.w - 0.5) * 0.35, sin(a) * (aR.z - 0.5) * 0.4);
  float chaos;
  p = morph(p,0.0,aR.z,aR.x,aR.w,chaos);
  vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
  float fade = smoothstep(0.0, 0.12, u) * invSmooth(0.85, 1.0, u);
  float tw = 0.55 + 0.45 * sin(uTime * 3.5 + aR.w * 40.0);
  // A stable subset travels with the spiral. Thin the projected folds at grazing angles.
  vec3 view = safeNormalize3(cameraPosition - p);
  float facing = abs(dot(view.xz, vec2(cos(a), sin(a))));
  float spacing = mix(0.76, 0.53, smoothstep(0.05, 0.57, facing));
  float idleKeep = smoothstep(spacing - 0.06, spacing + 0.06, hash11(aR.x * 917.3 + aR.w * 211.7));
  float keep = mix(idleKeep, 1.0, smoothstep(0.0, 0.45, uMagic));
  float baseSz = mix(0.028 + 0.044 * aR.z, 0.06 + 0.09 * aR.z, uMagic);
  gl_PointSize = clamp(baseSz / (max(-mv.z, 0.1) * uPixel), 1.4, mix(6.25, 15.5, uMagic));
  vA = fade * tw * uFlow * mix(0.19, 1.0, uMagic) * 0.72 * keep;
  vec3 dw = dressBlendAt(y);
  vec3 sparkC = dressSpark(dw, uSpark);
  vec3 idleTint = dw.x * vec3(1.0, 0.69, 0.29) + dw.y * vec3(0.76, 0.90, 1.0) + dw.z * vec3(1.0, 0.64, 0.60);
  vec3 idleChampagne = mix(sparkC, idleTint, 0.54 + 0.32 * aR.z);
  vec3 magicCol = mix(sparkC, vec3(1.0, 0.96, 0.86), aR.z);
  vC = mix(idleChampagne, magicCol, uMagic);
  if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const RIBBON_FRAG = /* glsl */`
${GLSL_COMMON}
${GLSL_HDR_CAP}
uniform float uMagic;
varying vec3 vC; varying float vA;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = safePow(1.0 - smoothstep(0.0, 1.0, r), 1.35) * vA;
  if (a < 0.005) discard;
  gl_FragColor = vec4(capHDR(vC * a * mix(1.65, 2.25, uMagic)), 1.0);
}`;

// Enchanted floating golden-champagne winter fireflies / wish-sparks drifting inside & around the grand boughs
const FIREFLY_VERT = /* glsl */`
${GLSL_COMMON}
${GLSL_MORPH}
${GLSL_DRESS}
attribute vec4 aF;  // h0(0..1), ang0, radialBias(0..1), seed
attribute vec4 aF2; // driftSpeed, phase, s2, s3
uniform float uPixel, uFlow, uPulse, uCascade, uCascadePhase, uMagic;
uniform vec3 uSpark, uBulbB, uAccent;
varying vec3 vCol; varying float vA; varying float vBoost;
void main() {
  float h = fract(aF.x + uTime * (0.010 + 0.009 * aF2.x) + uCascadePhase * (0.65 + 0.55 * aF.w));
  float y = 1.05 + h * ${(H - 1.65).toFixed(2)};
  float coneR = 0.14 + ${(RB - 0.14).toFixed(2)} * safePow(1.0 - clamp(y / ${H.toFixed(2)}, 0.0, 1.0), 1.06);
  float ang = aF.y + uTime * (0.13 + 0.12 * aF2.x) * (aF.w > 0.5 ? 1.0 : -1.0)
            + uCascadePhase * 4.2 + sin(uTime * 0.65 + aF2.y * 6.28318) * 0.28;
  float swayR = sin(uTime * (0.72 + 0.45 * aF.w) + aF2.y * 12.566) * 0.24;
  float swayY = cos(uTime * (0.58 + 0.35 * aF2.x) + aF.w * 18.0) * 0.18;
  float r = coneR * (0.74 + 0.38 * aF.z) + 0.12 + swayR + uCascade * (0.28 + 0.24 * aF.z);
  vec3 treeP = vec3(cos(ang) * r, y + swayY, sin(ang) * r);
  float chaos;
  vec3 p = morph(treeP, ${I.ignite.toFixed(2)} + aF.w * 0.7, aF.w, aF2.z, aF2.w, chaos);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float env = smoothstep(0.0, 0.11, h) * invSmooth(0.86, 1.0, h);
  float breath = safePow(0.5 + 0.5 * sin(uTime * (0.95 + aF.w * 1.45) + aF2.y * 6.28318), 2.1);
  float pHit = exp(-((y - uPulse) * 0.52) * ((y - uPulse) * 0.52)) * step(0.0, uPulse) * step(uPulse, 15.0);
  float boost = clamp(uCascade * (0.55 + 0.45 * breath) + pHit * 1.25, 0.0, 1.8);
  float sz = (0.095 + 0.065 * aF.w + 0.055 * boost) * (0.68 + 0.42 * breath);
  float activeK = max(uMagic, uCascade);
  float maxSize = mix(15.5, 24.0, clamp(boost * 0.65, 0.0, 1.0));
  gl_PointSize = clamp(sz / (max(-mv.z, 0.1) * uPixel), 2.4, mix(6.5, maxSize, activeK));
  float vis = mix(env, 1.0, chaos) * max(uFlow, chaos * 0.75) * step(${I.ignite.toFixed(2)}, uIntro);
  vA = vis * mix(0.22 + 0.78 * breath, 0.92 + 0.48 * boost, clamp(boost * 0.7, 0.0, 1.0));
  vA *= mix(0.46, 1.0, activeK);
  vBoost = boost;
  vec3 dw = dressBlendAt(y);
  vec3 sparkC = dressSpark(dw, uSpark);
  vec3 bulbB = dressBulbB(dw, uBulbB);
  vec3 accentC = dressAccent(dw, uAccent);
  vec3 champLo = dw.x * vec3(1.0, 0.74, 0.34) + dw.y * vec3(0.76, 0.91, 1.0) + dw.z * vec3(1.0, 0.64, 0.60);
  vec3 champHi = dw.x * vec3(1.0, 0.90, 0.62) + dw.y * vec3(0.96, 0.98, 1.0) + dw.z * vec3(1.0, 0.88, 0.78);
  vec3 champ = mix(champLo, champHi, 0.45 + 0.45 * aF.w);
  vCol = mix(mix(sparkC, champ, 0.55), mix(bulbB, accentC, 0.25 * aF2.z), clamp(boost * 0.42 + chaos * 0.35, 0.0, 1.0));
  vCol = mix(champLo, vCol, activeK);
  if (vA < 0.015) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FIREFLY_FRAG = /* glsl */`
${GLSL_COMMON}
${GLSL_HDR_CAP}
varying vec3 vCol; varying float vA; varying float vBoost;
void main() {
  vec2 p = (gl_PointCoord - 0.5) * 2.0;
  float r = length(p);
  if (r >= 1.0) discard;
  float core = 1.0 - smoothstep(0.04, 0.34, r);
  float halo = exp(-r * r * 5.2) * (1.0 - smoothstep(0.55, 1.0, r));
  float star = (exp(-abs(p.x) * 16.0) * exp(-abs(p.y) * 4.2) + exp(-abs(p.y) * 16.0) * exp(-abs(p.x) * 4.2)) * 0.28 * clamp(vBoost, 0.0, 1.2);
  vec3 tint = mix(vCol, vec3(1.0, 0.96, 0.84), 0.38 * core);
  float energy = (core * 2.35 + halo * 0.58 + star) * (1.0 + 0.42 * vBoost) * vA;
  if (energy < 0.008) discard;
  gl_FragColor = vec4(capHDR(tint * energy), 1.0);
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
    uPixel: { value: 0.001 }, uLightN: { value: 1024 }, uGlow: { value: 0 }, uFlow: { value: 0 }, uMagic: { value: 0 }, uBurst: { value: 0 }, uPulse: { value: -5 },
    uNeedleWidthBoost: { value: 1.0 },
    uCascade: { value: 0 }, uCascadePhase: { value: 0 },
    uHandRippleY: { value: -99.0 }, uHandRippleStrength: { value: 0.0 }, uHandRipplePhase: { value: 0.0 },
    uDressPrev: { value: 0.0 }, uDressCurr: { value: 0.0 }, uDressScanY: { value: -5.0 }, uDressScanActive: { value: 0.0 },
    uGatherWaveY: { value: -99.0 }, uGatherWaveStrength: { value: 0.0 },
    uLightTex: { value: lightTex }, uMoonDir: { value: MOON_DIR },
    uRayO: { value: new THREE.Vector3() }, uRayD: { value: new THREE.Vector3(0, 0, -1) }, uRayK: { value: 0 },
  });
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: NEEDLE_VERT, fragmentShader: NEEDLE_FRAG, uniforms, side: THREE.DoubleSide }));
  mesh.name = 'GrandFirNeedles';
  mesh.frustumCulled = false; scene.add(mesh);
  // Cinematic tree shadow for the front courtyard SpotLight (shares uniforms -> same morph state every frame).
  mesh.customDepthMaterial = new THREE.ShaderMaterial({
    vertexShader: NEEDLE_DEPTH_VERT, fragmentShader: NEEDLE_DEPTH_FRAG, uniforms, side: THREE.DoubleSide,
  });
  mesh.castShadow = false;
  mesh.receiveShadow = false;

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
    const a = i * GOLDEN * 1.9 + rndG() * 0.5; const r = boughRadius(y, a) * (0.94 + rndG() * 0.10);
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

  // floating golden-champagne winter fireflies / wish-sparks (84 particles spiraling softly through the outer boughs)
  const rndF = mulberry32(4729);
  const NF = 84;
  const fp = new Float32Array(NF * 3), fa = new Float32Array(NF * 4), fa2 = new Float32Array(NF * 4);
  for (let i = 0; i < NF; i++) {
    const h0 = (i + rndF()) / NF;
    const ang0 = i * GOLDEN * 2.7 + rndF() * 0.6;
    fa.set([h0, ang0, rndF(), rndF()], i * 4);
    fa2.set([rndF(), rndF(), rndF(), rndF()], i * 4);
  }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
  fg.setAttribute('aF', new THREE.BufferAttribute(fa, 4));
  fg.setAttribute('aF2', new THREE.BufferAttribute(fa2, 4));
  const fireflies = new THREE.Points(fg, new THREE.ShaderMaterial({ vertexShader: FIREFLY_VERT, fragmentShader: FIREFLY_FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  fireflies.frustumCulled = false; scene.add(fireflies);

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.36, 3.8, 16); trunkGeo.translate(0, 1.9, 0);
  const trunk = new THREE.Mesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.9 }));
  trunk.position.y = -0.2; trunk.castShadow = true; scene.add(trunk);

  const proj = new THREE.Vector3();
  let pulse = -5, cascade = 0, cascadePhase = 0;
  let handRippleY = -99.0, handRippleTargetY = -99.0, handRippleStrength = 0.0, handRipplePhase = 0.0;
  let dressPrev = 0, dressCurr = 0, dressScanT = 1.35, dressScanDur = 1.35;
  let gatherActive = false, gatherProgress = 0.0, gatherCooldown = 0.0, wasMorphing = false;
  const GATHER_DUR = 1.45;

  function triggerPulse() { pulse = 0; cascade = 1.0; }
  function getTreeDress() { return dressCurr; }
  function setTreeDress(styleIdx, opts = {}) {
    const raw = Number(styleIdx);
    if (!Number.isFinite(raw)) return dressCurr;
    const idx = clamp(Math.round(raw), 0, 2);
    const instant = Boolean(opts?.instant) || opts?.duration === 0;
    const dur = instant ? 0 : Math.max(0.05, Number(opts?.duration) || 1.35);
    if (instant) {
      dressPrev = idx;
      dressCurr = idx;
      dressScanDur = 1.35;
      dressScanT = dressScanDur;
      uniforms.uDressPrev.value = idx;
      uniforms.uDressCurr.value = idx;
      uniforms.uDressScanY.value = -5.0;
      uniforms.uDressScanActive.value = 0.0;
      return dressCurr;
    }
    if (idx === dressCurr && dressScanT >= dressScanDur && !opts?.force) {
      return dressCurr;
    }
    dressPrev = dressCurr;
    dressCurr = idx;
    dressScanDur = dur;
    dressScanT = 0.0;
    uniforms.uDressPrev.value = dressPrev;
    uniforms.uDressCurr.value = dressCurr;
    uniforms.uDressScanY.value = 13.5;
    uniforms.uDressScanActive.value = 0.25;
    return dressCurr;
  }
  function triggerGatherShimmer() {
    gatherActive = true;
    gatherProgress = 0.0;
    gatherCooldown = 2.5;
    uniforms.uGatherWaveY.value = H + 1.5;
    uniforms.uGatherWaveStrength.value = 0.35;
  }
  function setHandRipple(worldY, strength = 0.85) {
    const y = Number(worldY);
    const s = Number(strength);
    if (!Number.isFinite(y) || !Number.isFinite(s)) return;
    const clampedS = clamp(s, 0, 1);
    if (clampedS <= 0.001) {
      handRippleStrength = Math.min(handRippleStrength, clampedS);
      if (handRippleStrength <= 0.001) {
        handRippleStrength = 0.0;
        handRippleY = -99.0;
        handRippleTargetY = -99.0;
        uniforms.uHandRippleStrength.value = 0.0;
        uniforms.uHandRippleY.value = -99.0;
      }
      return;
    }
    const clampedY = clamp(y, 0.2, H + 1.4);
    if (handRippleStrength <= 0.01 || handRippleY < -50.0) {
      handRippleY = clampedY;
    }
    handRippleTargetY = clampedY;
    handRippleStrength = Math.max(handRippleStrength, clampedS);
    uniforms.uHandRippleY.value = handRippleY;
    uniforms.uHandRippleStrength.value = handRippleStrength;
  }
  function update(t, intro, state, camera, pixel, cursor) {
    uniforms.uPixel.value = pixel;
    const dt = Math.min(Math.max(Number(cursor?.dt) || 0, 0), 0.1);
    const galVal = Number(state?.gal) || 0;
    const heartVal = Number(state?.heart) || 0;
    if (pulse >= 0) { pulse += dt * 11.5; if (pulse > 16) pulse = -5; }
    if (cascade > 0) {
      cascadePhase += dt * cascade * 0.14;
      cascade = Math.max(0, cascade - dt * 0.32);
    }
    if (dressScanT < dressScanDur) {
      dressScanT = Math.min(dressScanDur, dressScanT + dt);
      const p = dressScanT / dressScanDur;
      const ease = p * p * (3 - 2 * p);
      uniforms.uDressScanY.value = 13.5 - 14.0 * ease;
      uniforms.uDressScanActive.value = smooth(0, 0.08, p) * (1 - smooth(0.84, 1.0, p));
      if (dressScanT >= dressScanDur) {
        dressPrev = dressCurr;
        uniforms.uDressPrev.value = dressCurr;
        uniforms.uDressScanY.value = -5.0;
        uniforms.uDressScanActive.value = 0.0;
      }
    }
    const morphPeak = Math.max(galVal, heartVal);
    if (morphPeak > 0.25) wasMorphing = true;
    if (gatherCooldown > 0) gatherCooldown = Math.max(0, gatherCooldown - dt);
    if (wasMorphing && morphPeak <= 0.035 && intro > I.full) {
      wasMorphing = false;
      if (!gatherActive && gatherCooldown <= 0) triggerGatherShimmer();
    }
    if (gatherActive) {
      gatherProgress = Math.min(1.0, gatherProgress + dt / GATHER_DUR);
      const ease = gatherProgress * gatherProgress * (3 - 2 * gatherProgress);
      uniforms.uGatherWaveY.value = (H + 1.5) - (H + 2.0) * ease;
      uniforms.uGatherWaveStrength.value = smooth(0, 0.10, gatherProgress) * (1 - smooth(0.76, 1.0, gatherProgress));
      if (gatherProgress >= 1.0) {
        gatherActive = false;
        gatherProgress = 0.0;
        uniforms.uGatherWaveY.value = -99.0;
        uniforms.uGatherWaveStrength.value = 0.0;
      }
    }
    if (handRippleStrength > 0.0) {
      handRippleY += (handRippleTargetY - handRippleY) * (1 - Math.exp(-14.0 * dt));
      handRipplePhase += dt * (1.35 + 0.65 * handRippleStrength);
      handRippleStrength *= Math.exp(-dt * 2.15);
      if (handRippleStrength < 0.002) {
        handRippleStrength = 0.0;
        handRippleY = -99.0;
        handRippleTargetY = -99.0;
      }
      uniforms.uHandRippleY.value = handRippleY;
      uniforms.uHandRippleStrength.value = handRippleStrength;
      uniforms.uHandRipplePhase.value = handRipplePhase;
    }
    uniforms.uPulse.value = pulse;
    uniforms.uCascade.value = cascade * cascade * (3 - 2 * cascade);
    uniforms.uCascadePhase.value = cascadePhase;
    let touch = 0;
    for (let i = 0; i < bulbs.length; i++) {
      const b = bulbs[i];
      let I0 = 0;
      if (intro > b.onT) I0 = 0.55 * smooth(b.onT, b.onT + 0.16, intro);
      if (intro > b.fullT) I0 = Math.max(I0, smooth(b.fullT, b.fullT + 0.24, intro) + (1 - smooth(b.fullT, b.fullT + 0.5, intro)) * 0.8 * smooth(b.fullT, b.fullT + 0.06, intro));
      const tw = 0.80 + 0.20 * Math.sin(t * (1.3 + 2.6 * b.seed) + b.seed * 40);
      const chase = b.strand ? Math.pow(Math.max(0, Math.sin(b.u * 34 - t * 2.4)), 10) * 0.55 * (Number(state?.chase) || 0) : 0;
      const pw = pulse >= 0 ? Math.exp(-((b.y - pulse) ** 2) * 1.1) * 1.1 : 0;
      if (cursor?.active && I0 > 0 && camera) {
        proj.set(b.x, b.y, b.z).project(camera);
        const dx = (proj.x - cursor.ndc[0]) * cursor.aspect, dy = proj.y - cursor.ndc[1];
        const d2 = dx * dx + dy * dy;
        if (d2 < 0.025 && proj.z < 1) b.touch = Math.max(b.touch, 1 - d2 / 0.025);
      }
      b.touch *= Math.exp(-dt * 1.2);
      touch = Math.max(touch, b.touch);
      lightData[i] = I0 * (tw + chase + pw) + b.touch * 1.7 * Math.min(1, I0 + 0.3);
    }
    lightTex.needsUpdate = true;
    uniforms.uGlow.value = smooth(I.ignite, I.full, intro) * (0.92 + 0.08 * Math.sin(t * 1.7));
    uniforms.uFlow.value = smooth(I.full, I.full + 1.5, intro);
    uniforms.uMagic.value = clamp(Math.max(1 - smooth(I.full + 1.5, I.full + 3, intro),
      pulse >= 0 ? 1 : 0, uniforms.uRayK.value, touch, galVal + heartVal));
    const ly = intro > I.climb0 ? 0.4 + Math.min(1, (intro - I.climb0) / (I.climb1 - I.climb0)) * (H - 0.4) : 0;
    const chaos = Math.min(1, galVal + heartVal);
    trunk.scale.y = Math.max(0.001, clamp((ly - 1.0) / 3.8) * (1 - chaos));
    trunk.visible = ly > 1.05 && chaos < 0.98;
    // Skip the shadow-pass vertex work entirely while the fir is morphing into the star-sea or heart.
    mesh.castShadow = intro > I.burst && galVal < 0.05 && heartVal < 0.05;
    trunk.castShadow = mesh.castShadow;
  }
  const totalNeedles = nd.n;
  let detailScale = 1.0;
  function setDetailScale(ratio) {
    const raw = Number(ratio);
    if (!Number.isFinite(raw)) return detailScale;
    detailScale = clamp(raw, 0.40, 1.0);
    g.instanceCount = Math.round(totalNeedles * detailScale);
    uniforms.uNeedleWidthBoost.value = detailScale >= 0.999 ? 1.0 : Math.min(1.38, 1.0 / Math.sqrt(Math.max(0.35, detailScale)));
    return detailScale;
  }
  function getDetailScale() { return detailScale; }

  const reflection = treeReflection(bulbs, uniforms);
  return { update, triggerPulse, setHandRipple, setTreeDress, getTreeDress, triggerGatherShimmer,
    setDetailScale, getDetailScale, totalNeedles,
    uniforms, bulbs, count: nd.n, levels: nd.levels, fireflies: NF, needles: mesh,
    ...reflection, contactStatic: [], contactDynamic: [] };
}

// The reflected silhouette needs depth, but no individual needles or second light simulation.
function treeReflection(bulbs, shared) {
  const layers = 14;
  const canopy = new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,18),
    new THREE.MeshBasicMaterial({ color: 0x071c15, transparent: true, depthWrite: true, toneMapped: false }), layers);
  canopy.renderOrder = 1;
  const m = new THREE.Matrix4();
  for (let i=0; i<layers; i++) {
    const y = 0.48 + (H-1.2)*i/(layers-1);
    const radius = treeRadius(y)*0.85;
    const height = Math.min(H-y,1.58+radius*0.39);
    m.makeScale(radius,height,radius).setPosition(0,y+height*0.5,0);
    canopy.setMatrixAt(i,m);
  }
  canopy.computeBoundingSphere(); // Keep the full crown bounds while the intro changes count.
  const count = 256;
  const positions = new Float32Array(count*3), lights = new Float32Array(count*2);
  for (let i=0; i<count; i++) {
    const id = Math.floor((i+0.5)*bulbs.length/count), b = bulbs[id];
    positions.set([b.x,b.y,b.z],3*i);
    lights.set([id,b.warm],2*i);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geometry.setAttribute('aLamp',new THREE.BufferAttribute(lights,2));
  const { uLightTex, uLightN, uBulbA, uBulbB, uAccent, uDressPrev, uDressCurr, uDressScanY, uDressScanActive, uGatherWaveY, uGatherWaveStrength } = shared;
  const uniforms = { uLightTex, uLightN, uBulbA, uBulbB, uAccent, uDressPrev, uDressCurr, uDressScanY, uDressScanActive, uGatherWaveY, uGatherWaveStrength,
    uReflPixel: { value: 0.002 }, uFade: { value: 0 } };
  const lamps = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `${GLSL_DRESS}
      attribute vec2 aLamp;
      uniform sampler2D uLightTex;
      uniform float uLightN, uReflPixel, uFade;
      uniform vec3 uBulbA, uBulbB, uAccent;
      varying vec3 vColor;
      void main(){
        vec4 mv = modelViewMatrix*vec4(position,1.0);
        gl_Position = projectionMatrix*mv;
        gl_PointSize = clamp(0.225/(max(0.1,-mv.z)*uReflPixel),2.8,32.0);
        float gain = texture2D(uLightTex,vec2((aLamp.x+0.5)/uLightN,0.5)).r;
        vec3 dw = dressBlendAt(position.y);
        vec3 bA = dressBulbA(dw, uBulbA);
        vec3 bB = dressBulbB(dw, uBulbB);
        vec3 acc = dressAccent(dw, uAccent);
        vec3 tint = aLamp.y > 0.88 ? acc : mix(bA, bB, aLamp.y);
        vColor = tint * gain * uFade;
      }`,
    fragmentShader: `${GLSL_HDR_CAP}
      varying vec3 vColor;
      void main(){
        vec2 p = gl_PointCoord-0.5;
        gl_FragColor = vec4(capHDR(vColor*(4.4*exp(-dot(p,p)*24.0))), 1.0);
      }`,
  }));
  lamps.renderOrder = 2;
  canopy.visible = lamps.visible = false;
  const _reflTintFrost = new THREE.Color(0x1e3545);
  const _reflTintRose = new THREE.Color(0x1c1416);
  function updateReflection(state = {}) {
    const S = state.S ?? state;
    const intro = S.intro ?? shared.uIntro.value;
    const gal = S.gal ?? shared.uGal.value;
    const heart = S.heart ?? shared.uHeart.value;
    // Direct switches use different damping rates. The summed occupancy dips to ~0.965.
    const occupancy = clamp(gal + heart);
    const fade = 1 - smooth(0, 0.95, occupancy);
    uniforms.uFade.value = fade;
    uniforms.uReflPixel.value = Math.max(1e-6,state.reflPixel ?? shared.uPixel.value*2);
    canopy.material.color.copy(shared.uNeedle.value).multiplyScalar(0.30);
    const dIdx = Math.round(shared.uDressCurr?.value ?? 0);
    if (dIdx === 1) canopy.material.color.lerp(_reflTintFrost, 0.45);
    else if (dIdx === 2) canopy.material.color.lerp(_reflTintRose, 0.28);
    canopy.material.opacity = fade*smooth(I.climb0,I.climb0+0.85,intro);
    canopy.count = Math.min(layers,Math.ceil(layers*smooth(I.climb0,I.ignite+0.3,intro)));
    canopy.visible = canopy.material.opacity > 0.001 && canopy.count > 0;
    lamps.visible = fade > 0.001 && intro > I.climb0;
  }
  return { reflectionProxies: [canopy,lamps], updateReflection };
}
