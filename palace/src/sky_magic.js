// The lift lives in one local frame: +X uphill, +Z towards the village.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as env from './env.js';

const LIFT_X0 = -85, LIFT_Z0 = -62, LIFT_DX = 12, LIFT_DZ = -22;
const RUN = Math.hypot(LIFT_DX, LIFT_DZ), YAW = Math.atan2(-LIFT_DZ, LIFT_DX), LANE = 0.77;
const IRON = 0x202235, STEEL = 0x515873, WOOD = 0x502724, STONE = 0x494458;
const SNOW = 0x94aed7, RED = 0xd41b2e, GOLD = 0xffac38, GLASS = 0xffbd65;

// Bake the small parts of each repeating model once. The fourth component
// separates lantern/window emission from the moonlit paint and masonry.
function model(build) {
  const parts = [];
  function part(geo, tint, x, y, z, roll = 0, glow = 0) {
    geo.rotateX(roll).translate(x, y, z);
    const c = new THREE.Color(tint);
    const data = new Float32Array(geo.attributes.position.count * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = c.r; data[i + 1] = c.g; data[i + 2] = c.b; data[i + 3] = glow;
    }
    geo.setAttribute('paint', new THREE.BufferAttribute(data, 4));
    parts.push(geo);
  }
  const box = (tint, x, y, z, w, h, d, roll, glow) =>
    part(new THREE.BoxGeometry(w, h, d), tint, x, y, z, roll, glow);
  build(box, part);
  return mergeGeometries(parts, false);
}

function chalet(box, part) {
  // Origin at the bullwheel. The deep stone plinth cuts into the downhill
  // face even at the steep summit. Both gable ends are open for the cars.
  box(STONE, 0, -5.49, 0, 3.05, 5.70, 2.95);
  box(WOOD, 0, -2.60, 0, 3.28, 0.16, 3.23);
  box(SNOW, 0, -2.50, 0, 3.33, 0.07, 3.28);
  part(new THREE.CylinderGeometry(LANE, LANE, 0.12, 24), GOLD, 0, 0, 0);
  box(IRON, 0, 0.69, 0, 0.18, 1.38, 0.18);
  for (const s of [-1, 1]) {
    box(WOOD, 0, -0.89, s * 1.4, 3.03, 3.22, 0.15);
    box(GLASS, 0, -0.78, s * 1.53, 2.78, 0.89, 0.14, 0, 1.32);
    for (const x of [-1.43, -0.72, 0, 0.72, 1.43]) {
      box(WOOD, x, -0.89, s * 1.57, 0.105, 3.22, 0.23);
    }
    for (const x of [-1.05, 0, 1.05]) {
      box(GLASS, x, -3.2, s * 1.53, 0.36, 0.43, 0.16, 0, 0.68);
      box(GOLD, x, 0.24, s * 1.77, 0.12, 0.18, 0.12, 0, 1.45);
    }
    // Snow on the balcony handrail and projecting stone corner piers.
    box(WOOD, 0, -1.76, s * 1.67, 3.32, 0.15, 0.65);
    for (let j = -5; j <= 5; ++j) {
      box(WOOD, j * 0.29, -1.48, s * 1.91, 0.10, 0.46, 0.09);
    }
    box(SNOW, 0, -1.24, s * 1.91, 3.13, 0.08, 0.17);
    box(WOOD, 0, 0.4, s * 1.71, 3.48, 0.18, 0.22);
    for (const x of [-1.43, 1.43]) {
      box(STEEL, x, -5.45, s * 1.46, 0.24, 5.77, 0.28);
    }
    box(WOOD, 0, 0.98, s * 0.86, 3.72, 0.19, 2.01, s * 0.48);
    box(SNOW, 0, 1.13, s * 0.92, 3.81, 0.19, 2.14, s * 0.48);
    box(WOOD, s * 1.49, 0.99, 0, 0.14, 0.29, 1.81);
    box(GLASS, s * 1.57, 1, 0, 0.045, 0.21, 0.42, 0, 1.7);
  }
  box(STONE, -0.89, 1.4, -0.63, 0.37, 0.96, 0.37);
  box(SNOW, -0.89, 1.91, -0.63, 0.49, 0.11, 0.49);
}

function pylon(box, part) {
  // Tapered trestle with deep foundation legs so both towers anchor firmly into the mountain slope.
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) {
      box(IRON, s * 0.23, -3.95, k * 0.29, 0.094, 7.80, 0.094, k * -0.042);
    }
    for (let i = 0; i < 8; ++i) {
      const w = 0.34 + i * 0.078;
      const dir = i % 2 ? 1 : -1;
      const brace = new THREE.BoxGeometry(0.055, Math.hypot(0.88, 0.46), 0.054);
      part(brace.rotateZ(dir * 0.482), STEEL, 0, -0.53 - i * 0.88, s * w * 0.5);
      box(IRON, s * 0.23, -0.53 - i * 0.88, 0, 0.05, Math.hypot(0.88, w), 0.05,
        dir * Math.atan2(w, 0.88));
    }
    box(STEEL, 0, -0.055, s * LANE, 0.65, 0.105, 0.17);
  }
  box(IRON, 0, -0.12, 0, 0.16, 0.16, 2.04);
  box(IRON, 0, 0.13, 0, 0.07, 0.39, 0.07);
  box(GOLD, 0, 0.35, 0, 0.12, 0.14, 0.12, 0, 2);
}

function cabin(box, part) {
  // Flared octagonal coach, suspended vertically from a short cable grip.
  function shell(tint, y, top, base, height, glow = 0) {
    const geo = new THREE.CylinderGeometry(top, base, height, 8, 1, false, Math.PI / 8);
    part(geo.scale(1.18, 1, 0.93), tint, 0, y, 0, 0, glow);
  }
  box(IRON, 0, 0, 0, 0.33, 0.085, 0.095);
  box(STEEL, 0, -0.24, 0, 0.062, 0.49, 0.074);
  shell(RED, -0.53, 0.38, 0.5, 0.18);
  shell(GOLD, -0.64, 0.5, 0.5, 0.05);
  // Amber transom above a warm reading light and a darker window sill.
  shell(0xffad50, -0.713, 0.44, 0.447, 0.105, 1.42);
  shell(0xffb659, -0.919, 0.447, 0.467, 0.308, 2.04);
  shell(0xff9238, -1.095, 0.467, 0.47, 0.046, 1.12);
  for (const s of [-1, 1]) {
    box(IRON, 0, -0.89, s * 0.39, 0.061, 0.48, 0.04);
    box(IRON, s * 0.495, -0.89, 0, 0.04, 0.48, 0.055);
  }
  shell(RED, -1.29, 0.49, 0.4, 0.36);
  shell(GOLD, -1.165, 0.49, 0.49, 0.048);
  shell(IRON, -1.48, 0.39, 0.33, 0.06);
  shell(GLASS, -1.56, 0.09, 0.06, 0.105, 2.16);
}

function liftMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      attribute vec4 paint;
      uniform float uGain, uFogDen;
      uniform vec3 uFogCol;
      varying vec3 vColor;
      void main() {
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = m * instanceMatrix;
        #endif
        vec4 p = m * vec4(position, 1.);
        vec3 n = mat3(m) * normal;
        float light = .22 + .46 * max(0., dot(n, vec3(.22, .76, -.61))) + .12 * max(n.z, 0.);
        vec3 lit = paint.rgb * (light + paint.a * uGain);
        float trans = exp(-length(cameraPosition - p.xyz) * uFogDen * .59);
        vColor = mix(uFogCol, lit, trans);
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `varying vec3 vColor; void main(){ gl_FragColor = vec4(clamp(vColor, 0., 2.2), 1.); }`,
  });
}

// Solve y = a cosh((x-b)/a) + c at both supports. Inverse arc length
// keeps the car speed constant on the slopes as well as around the wheels.
function makeLoop(heights) {
  const a = 24, width = RUN / 3, turn = Math.PI * LANE;
  const spans = [];
  let length = 0;
  for (let i = 0; i < 3; ++i) {
    const dy = heights[i + 1] - heights[i];
    const u = Math.asinh(dy / (2 * a * Math.sinh(width / (2 * a)))) - width / (2 * a);
    const offset = a * Math.sinh(u), base = heights[i] - a * Math.cosh(u);
    const start = length;
    length += a * Math.sinh(u + width / a) - offset;
    spans.push({ start, end: length, offset, base, u, x: i * width });
  }
  const half = length + turn;
  function sample(distance, p) {
    const up = distance < half, s = up ? distance : distance - half;
    const sign = up ? 1 : -1;
    if (s >= length) {
      const angle = (s - length) / LANE;
      p.set((up ? RUN : 0) + sign * LANE * Math.sin(angle),
        up ? heights[3] : heights[0], sign * LANE * Math.cos(angle));
      return (up ? 0 : Math.PI) + angle;
    }
    const d = up ? s : length - s;
    const span = spans.find(seg => d <= seg.end);
    const l = span.offset + d - span.start;
    p.set(span.x + a * (Math.asinh(l / a) - span.u), span.base + Math.hypot(a, l), sign * LANE);
    return up ? 0 : Math.PI;
  }
  return { sample, total: half * 2, spans };
}

// A feathered subpixel edge survives the long shots without jagged wires.
function cables(loop, uniforms) {
  const positions = [], sides = [], indices = [], p = new THREE.Vector3();
  for (const side of [-1, 1]) {
    for (const { start, end } of loop.spans) {
      for (let i = 0; i <= 16; ++i) {
        loop.sample(start + (end - start) * i / 16, p);
        const k = positions.length / 3;
        positions.push(p.x, p.y, side * LANE, p.x, p.y, side * LANE);
        sides.push(-1, 1);
        if (i) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('edge', new THREE.Float32BufferAttribute(sides, 1));
  geo.setIndex(indices);
  return new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: `
      attribute float edge;
      uniform float uPixel;
      varying float vEdge, vSteel;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        p.y += edge * max(.027, -p.z * uPixel * 1.05);
        vEdge = edge;
        vSteel = .68 + .32 * cos(position.x * 1.45 + position.z * 2.);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying float vEdge, vSteel;
      void main() {
        float a = 1. - smoothstep(.04, 1., abs(vEdge));
        float ridge = (vEdge - .28) / max(.23, .42 * fwidth(vEdge));
        vec3 steel = vec3(.040, .058, .088) + vec3(.17,.23,.32) * exp(-ridge*ridge) * vSteel;
        gl_FragColor = vec4(clamp(steel, 0., 2.2), .82 * a);
      }`,
  }));
}

function lights(uniforms, lift, heights) {
  // First six belong to the moving lanterns. The rest stay on the terrain.
  const xyz = new Array(18).fill(0), meta = [];
  for (let i = 0; i < 6; ++i) meta.push(0.86, 1.65, i * 2.4);
  for (const i of [1, 2]) {
    const p = new THREE.Vector3(i * RUN / 3, heights[i] + 0.43, 0).applyMatrix4(lift.matrix);
    xyz.push(p.x, p.y, p.z);
    meta.push(1.14, 1.8, i * 4.1);
  }
  // Use actual angular columns of the expanded near ridge (r=92..172), strictly valley-facing above hamlets.
  const refuges = [
    [-118, 120], [-92, 118], [-74, 115], [-56, 122], [-44, 118], [-22, 115],
    [-16, 112], [34, 120], [46, 118], [62, 114], [116, 118], [168, 124],
  ];
  for (const [az, r] of refuges) {
    const { x, y, z } = env.alpineFoothillVertex(az, r);
    xyz.push(x, y + 0.21, z);
    meta.push(0.91, 0.44, az);
  }
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.Float32BufferAttribute(xyz, 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pos);
  geo.setAttribute('lamp', new THREE.Float32BufferAttribute(meta, 3));
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 lamp;
      uniform float uPixel, uTime, uGain, uFogDen;
      varying float vPower;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        gl_PointSize = clamp(lamp.x / max(.001, -p.z * uPixel), 3.5, 24.);
        float twinkle = .83 + .11 * sin(2.7 * uTime + lamp.z) + .06 * sin(4.9 * uTime + lamp.z * 3.);
        vPower = lamp.y * twinkle * uGain * exp(-length(p.xyz) * uFogDen * .43);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying float vPower;
      void main() {
        vec2 q = gl_PointCoord * 2. - 1.;
        float r = dot(q,q);
        float glow = exp(-37. * r) + .18 * exp(-5.8 * r);
        gl_FragColor = vec4(clamp(vec3(1., .57, .19) * glow * vPower, 0., 2.2), 1.);
      }`,
  }));
  points.name = 'Gondola lanterns, tower markers and alpine refuges';
  points.frustumCulled = false;
  return points;
}

// Unified high-altitude upper-left cosmic radiant (well away from tree topper).
// Every meteor streaks diagonally from upper-left to lower-right across the palace & moon sky.
const RADIANT_X = -1.45;
const RADIANT_Y = 0.88;
const MAX_METEORS = 12;

function buildRadiantTrack(sx, sy, len, delay, duration, tint, power) {
  const dx = sx - RADIANT_X;
  const dy = sy - RADIANT_Y;
  const inv = 1 / Math.hypot(dx, dy);
  return [sx, sy, sx + dx * inv * len, sy + dy * inv * len, delay, duration, tint, power];
}

// Shower template: 1 long warm-gold hero meteor passing just beneath the visible moon (+0.515, +0.407)
// + 6 staggered ice-blue/silver secondaries with 0.55x-1.55x length range and logarithmic luminance,
// max 3-4 simultaneously visible over ~4.8s total duration.
const SHOWER_TEMPLATE = [
  { sx: -0.56, sy: 0.56, len: 0.39, delay: 0.00, dur: 0.96, tint: 0.12, hero: false, rank: 0.54 },
  { sx: -0.36, sy: 0.59, len: 0.62, delay: 0.48, dur: 1.14, tint: 0.24, hero: false, rank: 0.78 },
  { sx: -0.22, sy: 0.55, len: 0.78, delay: 0.96, dur: 1.50, tint: 0.94, hero: true,  rank: 1.00 },
  { sx:  0.05, sy: 0.56, len: 0.33, delay: 1.58, dur: 0.94, tint: 0.08, hero: false, rank: 0.46 },
  { sx: -0.50, sy: 0.49, len: 0.54, delay: 2.32, dur: 1.10, tint: 0.18, hero: false, rank: 0.66 },
  { sx: -0.10, sy: 0.57, len: 0.65, delay: 3.06, dur: 1.16, tint: 0.34, hero: false, rank: 0.84 },
  { sx: -0.38, sy: 0.51, len: 0.32, delay: 3.44, dur: 0.95, tint: 0.10, hero: false, rank: 0.50 },
];

// Ambient periodic solo meteors sharing the exact same upper-left cosmic radiant.
const SOLO = [
  buildRadiantTrack(-0.46, 0.55, 0.54,  0, 1.48, 0.22, 0.68),
  buildRadiantTrack(-0.18, 0.56, 0.68, 12, 1.62, 0.82, 0.95),
  buildRadiantTrack(-0.54, 0.50, 0.38, 25, 1.24, 0.12, 0.52),
  buildRadiantTrack(-0.08, 0.57, 0.58, 37, 1.50, 0.30, 0.74),
];

function shootingStars(uniforms) {
  // A single instanced strip. X measures flight time behind the head,
  // negative at the small rounded cap in front of it.
  const geo = new THREE.InstancedBufferGeometry();
  const strip = [], indices = [];
  for (let i = 0; i <= 44; ++i) {
    const x = (i - 4) * 0.013;
    strip.push(x, -1, 0, x, 1, 0);
    const k = i * 2;
    if (i) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
  }
  const path = new THREE.InstancedBufferAttribute(new Float32Array(MAX_METEORS * 4), 4);
  const phase = new THREE.InstancedBufferAttribute(new Float32Array(MAX_METEORS * 3), 3);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(strip, 3));
  geo.setAttribute('path', path);
  geo.setAttribute('phase', phase.setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 path;
      attribute vec3 phase;
      varying vec4 vTrail;
      varying vec2 vHead;
      varying float vPower;
      void main() {
        float u = phase.x - position.x;
        vec2 d = path.zw - path.xy;
        vec2 center = path.xy + d * u + vec2(0., .032 * u * (1. - u));
        vec2 tangent = d + vec2(0., .032 * (1. - 2. * u));
        vec2 across = vec2(-tangent.y, tangent.x) * inversesqrt(max(1e-7, dot(tangent,tangent)));
        vec3 ray = vec3(center + .0125 * position.y * across, -1.);
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * (ray * 400.), 1.);
        vTrail = vec4(position.xy, u, phase.y);
        vHead = vec2(position.x * length(tangent) / .0125, position.y);
        vPower = phase.z;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime;
      varying vec4 vTrail;
      varying vec2 vHead;
      varying float vPower;
      void main() {
        float age = vTrail.x, u = vTrail.z;
        float envelope = smoothstep(0., .09, u) * (1. - smoothstep(.80, 1., u));
        float taper = 1. - smoothstep(0., .44, max(0., age));
        float width = .007 + .068 * taper * taper;
        float aa = max(.001, .49 * fwidth(vTrail.y));
        // Convolve the narrowing filament with the pixel footprint so
        // the last silver thread fades continuously at oblique angles.
        float w = sqrt(max(1e-8, width*width + aa*aa));
        float q = vTrail.y / w;
        float mantle = vTrail.y / (.11 + .30*taper);
        float silk = exp(-q*q) * width/w + .11 * exp(-mantle*mantle);
        silk *= taper * smoothstep(-.002, .014, age);
        float r2 = dot(vHead, vHead);
        float pulse = .94 + .06 * sin(uTime * 8.5 + vTrail.w * 27.);
        float star = 1.72 * exp(-72. * r2) + .46 * exp(-5.6 * r2)
          + .24 * exp(-21. * min(abs(vHead.x), abs(vHead.y)) - 4.5 * r2);
        vec3 iceBlue = vec3(.58, .80, 1.);
        vec3 warmGold = vec3(1., .74, .38);
        vec3 tint = mix(iceBlue, warmGold, .14 + .82 * vTrail.w);
        vec3 light = mix(iceBlue, tint, taper * taper) * silk * 1.18
                   + mix(tint, vec3(1.), .42) * star * pulse;
        // Delicate pale-blue ionized atmospheric afterglow wake lingering behind the meteor head
        float wake = exp(-abs(vTrail.y) * 5.2) * exp(-max(age, 0.) * 6.8) * smoothstep(.025, .14, age);
        light += vec3(.18, .32, .52) * wake * .20;
        gl_FragColor = vec4(clamp(light * envelope * vPower, 0., 2.2), 1.);
      }`,
  }));
  mesh.name = 'Ice and gold meteors';
  mesh.frustumCulled = false;
  mesh.renderOrder = -8;
  let epoch = -Infinity, count = 0, showerSeq = 0;
  let confessionQuiet = false;
  let showerTracks = [];

  function generateShower(opts = null) {
    showerSeq += 1;
    let seed = ((opts?.seed ?? showerSeq) * 2654435761) >>> 0;
    const rand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
    const countLimit = opts?.count ? Math.max(3, Math.min(8, Math.round(opts.count))) : SHOWER_TEMPLATE.length;
    const tracks = [];
    for (let i = 0; i < countLimit; i++) {
      const tpl = SHOWER_TEMPLATE[i % SHOWER_TEMPLATE.length];
      // Deterministic organic jitter keeping every trajectory anchored to the single upper-left radiant
      const jx = tpl.hero ? (rand() - 0.5) * 0.05 : (rand() - 0.5) * 0.12;
      const jy = tpl.hero ? (rand() - 0.5) * 0.03 : (rand() - 0.5) * 0.06;
      const lenMul = tpl.hero
        ? (1.35 + rand() * 0.20)
        : (0.55 + rand() * 0.90);
      const baseLen = 0.50;
      const len = THREE.MathUtils.clamp(baseLen * lenMul, 0.28, 0.80);
      // Logarithmic luminance distribution: 1 luminous warm-gold hero + softly graded ice-blue secondaries
      const logBright = tpl.hero
        ? 1.24
        : 0.34 + 0.62 * Math.pow(THREE.MathUtils.clamp(tpl.rank * (0.82 + 0.32 * rand()), 0.1, 1.0), 2.1);
      const delayJitter = tpl.hero ? 0 : (rand() - 0.5) * 0.10;
      const delay = Math.max(0, tpl.delay + delayJitter);
      const dur = tpl.dur * (0.94 + 0.12 * rand());
      tracks.push(buildRadiantTrack(tpl.sx + jx, tpl.sy + jy, len, delay, dur, tpl.tint, logBright));
    }
    return tracks;
  }

  function emit([x, y, x1, y1, delay, duration, tint, power], t) {
    if (count >= MAX_METEORS) return;
    const progress = (t - delay) / duration;
    if (progress < 0 || progress >= 1.52) return;
    path.setXYZW(count, x, y, x1, y1);
    phase.setXYZ(count, progress, tint, power);
    ++count;
  }
  function update(t) {
    count = 0;
    if (!confessionQuiet) {
      const cycle = THREE.MathUtils.euclideanModulo(t - 3, 46);
      for (const star of SOLO) emit(star, cycle);
    }
    if (showerTracks.length > 0 && t - epoch < 5.8) {
      for (const star of showerTracks) emit(star, t - epoch);
    }
    geo.instanceCount = count;
    mesh.visible = count > 0;
    if (count) path.needsUpdate = phase.needsUpdate = true;
  }
  function triggerMeteorShower(t, opts = null) {
    epoch = Number.isFinite(t) ? t : 0;
    showerTracks = generateShower(opts);
  }
  function setConfessionQuiet(paused) {
    confessionQuiet = Boolean(paused);
  }
  return { mesh, update, triggerShower: triggerMeteorShower, triggerMeteorShower, setConfessionQuiet };
}

export function buildSkyMagic(scene, fogUniforms) {
  const group = new THREE.Group(), lift = new THREE.Group();
  group.name = 'Alpine cableway and winter meteors';
  lift.position.set(LIFT_X0, 0, LIFT_Z0);
  lift.rotation.y = YAW;
  lift.updateMatrix();
  const uniforms = {
    ...(fogUniforms ?? env.fogUniforms),
    uTime: { value: 0 }, uGain: { value: 1 }, uPixel: { value: 0.001 },
  };
  function ground(x, z) {
    if (typeof env.sampleAlpineHeight === 'function') return env.sampleAlpineHeight(x, z).surfaceY;
    return env.alpineFoothillVertex(Math.atan2(x, -z) * 180 / Math.PI, Math.hypot(x, z)).y;
  }
  const g0 = ground(LIFT_X0, LIFT_Z0);
  const g1 = ground(LIFT_X0 + LIFT_DX / 3, LIFT_Z0 + LIFT_DZ / 3);
  const g2 = ground(LIFT_X0 + 2 * LIFT_DX / 3, LIFT_Z0 + 2 * LIFT_DZ / 3);
  const g3 = ground(LIFT_X0 + LIFT_DX, LIFT_Z0 + LIFT_DZ);
  const low = g0 + 3.8, high = g3 + 4.1;
  const h1 = THREE.MathUtils.clamp(THREE.MathUtils.lerp(low, high, 1 / 3) + 0.57, g1 + 3.5, g1 + 6.4);
  const h2 = THREE.MathUtils.clamp(THREE.MathUtils.lerp(low, high, 2 / 3) + 0.57, g2 + 3.5, g2 + 6.4);
  const heights = [low, h1, h2, high];
  const loop = makeLoop(heights);
  const material = liftMaterial(uniforms);
  const matrix = new THREE.Matrix4(), p = new THREE.Vector3();
  function repeated(name, build, sites) {
    const mesh = new THREE.InstancedMesh(model(build), material, sites.length);
    mesh.name = name;
    sites.forEach((i, j) => mesh.setMatrixAt(j, matrix.makeTranslation(i * RUN / 3, heights[i], 0)));
    lift.add(mesh);
  }
  repeated('Valley and summit chalets', chalet, [0, 3]);
  repeated('Lattice towers', pylon, [1, 2]);
  // Offset the meets so all three pairs don't eclipse each other at once.
  // Opposite cars remain half a circuit apart (three cars per direction).
  const phases = [0.043, 0.196, 0.347, 0.543, 0.696, 0.847];
  const cars = new THREE.InstancedMesh(model(cabin), material, phases.length);
  cars.name = 'Crimson gondolas';
  cars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cars.frustumCulled = false;
  const roll = new THREE.Matrix4();
  const wires = cables(loop, uniforms);
  wires.name = 'Twin steel catenaries';
  lift.add(cars, wires);
  const lamps = lights(uniforms, lift, heights);
  const stars = shootingStars(uniforms);
  group.add(lift, lamps, stars.mesh);
  scene.add(group);

  function update(t, dt, cur, pixel) {
    uniforms.uTime.value = t;
    uniforms.uGain.value = cur?.windowGain ?? 1;
    if (pixel > 0) uniforms.uPixel.value = pixel;
    const pos = lamps.geometry.attributes.position;
    const travel = THREE.MathUtils.euclideanModulo(t / 54, 1);
    for (let i = 0; i < cars.count; ++i) {
      const angle = loop.sample(((travel + phases[i]) % 1) * loop.total, p);
      // Pivot at the grip, damping the swing on approach to either station.
      const wind = .036 * Math.sin(1.36*t + 1.8*i) + .013 * Math.sin(.73*t + .6*p.x);
      const sway = wind * THREE.MathUtils.smoothstep(Math.min(p.x, RUN-p.x), 0, 3);
      matrix.makeRotationY(angle).multiply(roll.makeRotationX(sway)).setPosition(p);
      cars.setMatrixAt(i, matrix);
      p.set(0, -1.56, 0).applyMatrix4(matrix).applyMatrix4(lift.matrix);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    cars.instanceMatrix.needsUpdate = pos.needsUpdate = true;
    stars.update(t);
  }
  update(0);
  return {
    group,
    reflectionProxies: [],
    triggerShower: stars.triggerShower,
    triggerMeteorShower: stars.triggerMeteorShower,
    setConfessionQuiet: stars.setConfessionQuiet,
    update,
  };
}
