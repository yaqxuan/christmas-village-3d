import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLSL_COMMON, I, clamp, mix, mulberry32, smooth } from './util.js';

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);
const v3 = (point) => new THREE.Vector3(...point);

export const PAL = {
  red: [1, 0.13, 0.08], green: [0.18, 1, 0.42], gold: [1, 0.69, 0.25],
  blue: [0.33, 0.61, 1], warm: [1, 0.74, 0.44], white: [1, 0.94, 0.81], ice: [0.67, 0.87, 1],
};
export const MULTI = [PAL.red, PAL.gold, PAL.green, PAL.blue];

const LED_VERT = /* glsl */`
${GLSL_COMMON}
attribute vec4 aP;
uniform float uTime, uPixel, uWave, uBoost;
varying vec3 vColor;
varying float vIntensity;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float on = smoothstep(aP.z, aP.z + 2.5, uWave);
  float twinkle = 0.79 + 0.21 * sin(uTime * 2.4 + aP.x * 6.283185);
  float chase = 0.30 + 0.92 * safePow(0.5 + 0.5 * sin(uTime * 3.8 - aP.x * 18.849556), 5.0);
  vIntensity = on * mix(twinkle, chase, step(0.5, aP.w)) * (1.0 + uBoost);
  vColor = color;
  gl_PointSize = clamp(aP.y / (max(-mv.z, 0.1) * max(uPixel, 0.00001)), 1.7, 76.0);
  gl_Position = vIntensity < 0.002 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
}`;
const LED_FRAG = /* glsl */`
varying vec3 vColor;
varying float vIntensity;
void main() {
  float r = 2.0 * length(gl_PointCoord - 0.5);
  if (r >= 1.0) discard;
  float core = 1.0 - smoothstep(0.04, 0.32, r);
  float halo = exp(-4.7 * r * r) * (1.0 - smoothstep(0.62, 1.0, r));
  vec3 spectral = mix(vColor, vec3(1.0, 0.97, 0.92), 0.24 * core);
  gl_FragColor = vec4(spectral * (3.7 * core + 0.67 * halo) * vIntensity, 1.0);
}`;

export function createLedSystem() {
  const rnd = mulberry32(38341);
  const ledU = { uTime: { value: 0 }, uPixel: { value: 0.001 }, uWave: { value: -10 }, uBoost: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms: ledU, vertexShader: LED_VERT, fragmentShader: LED_FRAG,
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const world = new THREE.Vector3();

  function leds(list, parent, worldDist) {
    const positions = new Float32Array(list.length * 3);
    const colors = new Float32Array(list.length * 3);
    const parameters = new Float32Array(list.length * 4);
    parent.updateWorldMatrix(true, false);
    list.forEach(({ p, c, ph, size, dist, mode }, i) => {
      positions.set(p, 3 * i);
      colors.set(c ?? PAL.warm, 3 * i);
      world.fromArray(p).applyMatrix4(parent.matrixWorld);
      parameters.set([ph ?? rnd(), size ?? 0.17, worldDist ?? dist ?? Math.hypot(world.x, world.z), mode ?? 0], 4 * i);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aP', new THREE.BufferAttribute(parameters, 4));
    const points = new THREE.Points(geometry, material);
    parent.add(points);
    return points;
  }

  function update(t, S, pixel) {
    ledU.uTime.value = Number.isFinite(t) ? t : 0;
    if (Number.isFinite(pixel) && pixel > 0) ledU.uPixel.value = pixel;
    const intro = Number.isFinite(S?.intro) ? S.intro : I.full + 3;
    ledU.uWave.value = (intro - I.village) * 14;
    ledU.uBoost.value = Number.isFinite(S?.ledBoost) ? clamp(S.ledBoost, 0, 2) : 0;
  }

  return { ledU, leds, update };
}

const PARTICLE_VERT = /* glsl */`
attribute vec4 aLife;
attribute vec3 aVelocity;
uniform float uTime, uPixel, uLoop, uAcceleration, uDrift;
varying float vAlpha, vSeed;
void main() {
  float life = max(aLife.y, 0.01);
  float age = uTime - aLife.x;
  if (uLoop > 0.5) age = mod(age, life);
  float f = clamp(age / life, 0.0, 1.0);
  float s = f * life;
  vec3 p = position + aVelocity * s;
  p.y += 0.5 * uAcceleration * s * s;
  p.xz += uDrift * f * vec2(sin(s * 1.7 + aLife.w * 21.0), cos(s + aLife.w * 17.0));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vSeed = aLife.w;
  vAlpha = step(0.0, age) * mix(0.28, 1.0, smoothstep(0.0, 0.13, f)) * (1.0 - smoothstep(0.29, 1.0, f));
  float size = aLife.z * mix(1.0 + 1.85 * f, 1.0 - 0.4 * f, step(uDrift, 0.12));
  gl_PointSize = clamp(size / (max(-mv.z, 0.1) * max(uPixel, 0.00001)), 1.5, 100.0);
  gl_Position = vAlpha < 0.003 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
}`;
const PARTICLE_FRAG = /* glsl */`
${GLSL_COMMON}
uniform vec3 uTint;
uniform float uOpacity, uSpark;
varying float vAlpha, vSeed;
void main() {
  vec2 p = 2.0 * gl_PointCoord - 1.0;
  float r = length(p);
  if (r >= 1.0) discard;
  float edge = 1.0 - smoothstep(0.38, 1.0, r);
  float cloud = exp(-2.6 * r * r) * mix(0.48, 1.0, vnoise(p * 2.8 + vSeed * 14.0));
  float spark = 0.44 * exp(-5.5 * r * r) + 0.87 * (1.0 - smoothstep(0.08, 0.30, r));
  gl_FragColor = vec4(uTint, mix(cloud, spark, uSpark) * edge * vAlpha * uOpacity);
}`;

// Shared bounded particle pool. Positions are local to the parent at emission.
export function createParticlePool(parent, ledU, {
  count, tint, seed, opacity = 1, acceleration = 0, drift = 0.08, spark = false, loop = false,
}) {
  const random = mulberry32(seed);
  const positions = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const velocities = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const life = new THREE.BufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < count; i++) life.setXYZW(i, -10000, 1, 0, random());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setAttribute('aVelocity', velocities);
  geometry.setAttribute('aLife', life);
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: {
      uTime: ledU.uTime, uPixel: ledU.uPixel, uTint: { value: new THREE.Color(...tint) },
      uLoop: { value: Number(loop) }, uAcceleration: { value: acceleration }, uDrift: { value: drift },
      uOpacity: { value: opacity }, uSpark: { value: Number(spark) },
    },
    vertexShader: PARTICLE_VERT, fragmentShader: PARTICLE_FRAG, transparent: true, depthWrite: false,
    blending: spark ? THREE.AdditiveBlending : THREE.NormalBlending,
  }));
  points.frustumCulled = false;
  parent.add(points);
  let slot = 0;

  function emit(origin, velocity, start, duration, size) {
    positions.setXYZ(slot, ...origin);
    velocities.setXYZ(slot, ...velocity);
    life.setXYZW(slot, start, duration, size, random());
    slot = (slot + 1) % count;
  }

  function flush() {
    positions.needsUpdate = true;
    velocities.needsUpdate = true;
    life.needsUpdate = true;
  }

  return { emit, flush };
}

export function sampleLights(list, path, spacing, colors = [PAL.warm], size = 0.16, mode = 0, frontOffset = 0) {
  const segments = Math.max(1, Math.ceil(path.getLength() / spacing));
  path.getSpacedPoints(segments).forEach((p, i) => {
    list.push({ p: [p.x, p.y, p.z + frontOffset], c: colors[i % colors.length], size, ph: i / segments, mode });
  });
}

function line(a, b) {
  return new THREE.LineCurve3(v3(a), v3(b));
}

function spline(points, closed = false) {
  return new THREE.CatmullRomCurve3(points.map(v3), closed);
}

// Bake static siblings by surface finish. Moving groups and their local pivots stay intact.
export function createModelKit() {
  const finishes = {
    matte: { roughness: 0.86 },
    paint: { roughness: 0.47, metalness: 0.09 },
    metal: { roughness: 0.32, metalness: 0.64, envMapIntensity: 1.2 },
    ice: { roughness: 0.23, metalness: 0.19 },
  };
  const materials = new Map();
  const batchMaterials = new Map();
  const batchFor = new WeakMap();
  const sphereGeometries = new Map();
  const cube = new THREE.BoxGeometry();
  const quad = new THREE.PlaneGeometry();

  function mat(color, finish = 'matte') {
    const key = `${color}/${finish}`;
    if (!materials.has(key)) {
      const material = new THREE.MeshStandardMaterial({ color, ...finishes[finish] });
      if (!batchMaterials.has(finish)) {
        batchMaterials.set(finish, new THREE.MeshStandardMaterial({ ...finishes[finish], vertexColors: true }));
      }
      materials.set(key, material);
      batchFor.set(material, batchMaterials.get(finish));
    }
    return materials.get(key);
  }

  function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(x, y, z);
    parent.add(object);
    return object;
  }

  function group(parent, x = 0, y = 0, z = 0, yaw = 0) {
    const object = new THREE.Group();
    object.position.set(x, y, z);
    object.rotation.y = yaw;
    parent.add(object);
    return object;
  }

  function box(parent, material, x, y, z, w, h, d) {
    const object = mesh(parent, cube, material, x, y, z);
    object.scale.set(w, h, d);
    return object;
  }

  function ball(parent, material, x, y, z, rx, ry = rx, rz = rx, sides = 8, rings = 5) {
    const radius = Math.max(rx, ry, rz);
    if (radius < 0.125) {
      sides = Math.min(sides, 5);
      rings = Math.min(rings, 3);
    } else if (radius < 0.29) {
      sides = Math.min(sides, 8);
      rings = Math.min(rings, 4);
    }
    const key = `${sides}/${rings}`;
    if (!sphereGeometries.has(key)) sphereGeometries.set(key, new THREE.SphereGeometry(1, sides, rings));
    const object = mesh(parent, sphereGeometries.get(key), material, x, y, z);
    object.scale.set(rx, ry, rz);
    return object;
  }

  function cylinder(parent, material, x, y, z, top, bottom, height, sides = 8, open = false) {
    return mesh(parent, new THREE.CylinderGeometry(top, bottom, height, sides, 1, open), material, x, y, z);
  }

  function lathe(parent, material, x, y, z, profile, sides = 12) {
    return mesh(parent, new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), sides), material, x, y, z);
  }

  function plane(parent, material, x, y, z, width, height, crop) {
    let geometry = quad;
    if (crop) {
      geometry = quad.clone();
      const uv = geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, mix(crop[0], crop[2], uv.getX(i)), mix(crop[1], crop[3], uv.getY(i)));
      }
    }
    const object = mesh(parent, geometry, material, x, y, z);
    object.scale.set(width, height, 1);
    return object;
  }

  function bar(parent, material, a, b, width, depth = width) {
    const direction = v3(b).sub(v3(a));
    const mid = v3(a).addScaledVector(direction, 0.5);
    const object = box(parent, material, mid.x, mid.y, mid.z, width, direction.length(), depth);
    object.quaternion.setFromUnitVectors(UP, direction.normalize());
    return object;
  }

  function rod(parent, material, a, b, r, top = r, sides = 6, open = false) {
    const direction = v3(b).sub(v3(a));
    const mid = v3(a).addScaledVector(direction, 0.5);
    const object = cylinder(parent, material, mid.x, mid.y, mid.z, top, r, direction.length(), sides, open);
    object.quaternion.setFromUnitVectors(UP, direction.normalize());
    return object;
  }

  function tube(parent, material, curve, radius, segments, sides = 5) {
    return mesh(parent, new THREE.TubeGeometry(curve, segments, radius, sides, false), material);
  }

  function torus(parent, material, x, y, z, radius, section, segments = 20, radial = 5) {
    return mesh(parent, new THREE.TorusGeometry(radius, section, radial, segments), material, x, y, z);
  }

  function pick(root, key, actor, pickables) {
    root.traverse((object) => {
      if (!object.isMesh) return;
      object.userData[key] = actor;
      pickables.push(object);
    });
  }

  function bake(root) {
    const buckets = new Map();
    root.children.forEach((object) => {
      if (object.isGroup) bake(object);
      if (!object.isMesh || object.isInstancedMesh || object.material.isShaderMaterial) return;
      const material = batchFor.get(object.material) ?? object.material;
      if (!buckets.has(material)) buckets.set(material, []);
      buckets.get(material).push(object);
    });
    for (const [material, parts] of buckets) {
      if (parts.length < 2) continue;
      const geometries = parts.map((part) => {
        part.updateMatrix();
        const geometry = part.geometry.clone().applyMatrix4(part.matrix);
        const count = geometry.attributes.position.count;
        if (!geometry.index) geometry.setIndex(Array.from({ length: count }, (_, i) => i));
        if (batchFor.has(part.material)) {
          const colors = new Float32Array(count * 3);
          const { r, g, b } = part.material.color;
          for (let i = 0; i < colors.length; i += 3) {
            colors[i] = r;
            colors[i + 1] = g;
            colors[i + 2] = b;
          }
          geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        }
        return geometry;
      });
      const merged = mergeGeometries(geometries);
      if (merged) {
        root.remove(...parts);
        mesh(root, merged, material);
      }
    }
  }

  return { mat, mesh, group, box, ball, cylinder, lathe, plane, bar, rod, tube, torus, pick, bake };
}

export function glowMaterial(color, strength = 1, side = THREE.FrontSide) {
  return new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: strength, roughness: 0.62, side,
  });
}

function texturedGlow(texture, tint, strength, roughness = 0.85) {
  return new THREE.MeshStandardMaterial({
    map: texture, emissiveMap: texture, emissive: new THREE.Color(tint), emissiveIntensity: strength, roughness,
  });
}

function shapeOf(points) {
  const shape = new THREE.Shape();
  shape.setFromPoints(points.map(([x, y]) => new THREE.Vector2(x, y)));
  shape.closePath();
  return shape;
}

function extrude(kit, parent, material, shape, x, y, z, depth) {
  return kit.mesh(parent, new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 3 }), material, x, y, z);
}

function surface(kit, parent, material, positions, indices, uv) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv ?? new Float32Array(positions.length * 2 / 3), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return kit.mesh(parent, geometry, material);
}

export function makeLantern(kit, parent, x, y, z, size, metal, glass, snow = null) {
  const g = kit.group(parent, x, y, z);
  g.scale.setScalar(size);
  kit.cylinder(g, metal, 0, -0.18, 0, 0.143, 0.095, 0.085, 6, true);
  kit.cylinder(g, glass, 0, -0.005, 0, 0.168, 0.119, 0.285, 6, true);
  for (let i = 0; i < 6; i++) {
    const a = TAU * i / 6;
    const anchor = (r, h) => [Math.sin(a) * r, h, Math.cos(a) * r];
    kit.rod(g, metal, anchor(0.121, -0.15), anchor(0.176, 0.14), 0.013, 0.012, 3, true);
  }
  kit.cylinder(g, metal, 0, 0.146, 0, 0.212, 0.184, 0.045, 6, true);
  kit.cylinder(g, metal, 0, 0.224, 0, 0.053, 0.212, 0.13, 6, true);
  if (snow) kit.cylinder(g, snow, 0, 0.267, 0, 0.052, 0.167, 0.087, 6, true);
  kit.ball(g, metal, 0, 0.32, 0, 0.046, 0.055, 0.046, 6, 4);
  return g;
}

export function ribbonBow(kit, parent, x, y, z, size, velvet, trim) {
  const p = (a, b, c = 0) => [x + a * size, y + b * size, z + c * size];
  const positions = [];
  const indices = [];
  for (const side of [-1, 1]) {
    const start = positions.length / 3;
    for (const [a, b, c] of [[0, 0, 0.015], [0.36, 0.23, 0.04], [0.54, 0.13, 0],
      [0.50, -0.08, 0], [0.31, -0.12, 0.03], [0.38, 0.06, 0.095],
      [0.04, -0.035, 0], [0.16, -0.06, 0.03], [0.39, -0.40, -0.01],
      [0.26, -0.37, 0.015], [0.21, -0.50, -0.025]]) positions.push(...p(side * a, b, c));
    for (const face of [[0, 5, 1], [1, 5, 2], [2, 5, 3], [3, 5, 4], [4, 5, 0],
      [6, 9, 7], [7, 9, 8], [6, 10, 9]]) {
      indices.push(...(side > 0 ? face : [...face].reverse()).map((i) => start + i));
    }
  }
  surface(kit, parent, velvet, positions, indices);
  kit.ball(parent, velvet, ...p(0, 0, 0.035), size * 0.102, size * 0.085, size * 0.061, 6, 4);
  kit.ball(parent, trim, ...p(0, 0, 0.091), size * 0.034, size * 0.034, size * 0.024, 4, 2);
}

function foliage(kit, parent, m, path, width, count, baubles = true) {
  kit.tube(parent, m.green, path, width * 0.44, count, 3);
  const vertices = [];
  const indices = [];
  const normal = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i <= count; i++) {
    const u = i / count;
    const p = path.getPointAt(u);
    const along = path.getTangentAt(u);
    const out = new THREE.Vector3().crossVectors(normal, along).normalize();
    for (const s of [-1, 1]) {
      const root = p.clone().addScaledVector(along, -0.42 * width);
      const tip = p.clone().addScaledVector(out, s * width * (1.05 + 0.25 * Math.sin(i * 4))).addScaledVector(along, 0.63 * width);
      const mid = root.clone().lerp(tip, 0.48).addScaledVector(normal, 0.36 * width);
      const left = mid.clone().addScaledVector(along, -0.38 * width).addScaledVector(normal, -0.22 * width);
      const right = mid.clone().addScaledVector(along, 0.34 * width).addScaledVector(normal, -0.22 * width);
      const a = vertices.length / 3;
      for (const v of [root, left, tip, right]) vertices.push(v.x, v.y, v.z);
      indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
    }
    if (baubles && i % 4 === 1) {
      const b = p.clone().addScaledVector(normal, width * 0.57).addScaledVector(out, Math.sin(i * 2) * width * 0.36);
      kit.ball(parent, i % 3 ? m.gold : m.red, b.x, b.y, b.z, width * 0.32, width * 0.32, width * 0.28, 5, 3);
    }
  }
  surface(kit, parent, m.pineTip, vertices, indices);
}

function wreath(kit, parent, m, x, y, z, radius, lights) {
  const outline = spline(Array.from({ length: 16 }, (_, i) => {
    const a = i * TAU / 16;
    return [x + radius * Math.cos(a), y + radius * Math.sin(a), z];
  }), true);
  foliage(kit, parent, m, outline, radius * 0.28, 16);
  ribbonBow(kit, parent, x, y - radius * 0.84, z + radius * 0.12, radius * 0.92, m.red, m.gold);
  sampleLights(lights, outline, 0.22, [PAL.warm, PAL.gold], 0.13, 0, radius * 0.19);
}

function icicles(kit, parent, material, a, b, count, seed, maxLength) {
  const rand = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    const f = (i + 0.1 + 0.72 * rand()) / count;
    const length = maxLength * (0.22 + 0.78 * rand() ** 1.5);
    const [x, y, z] = a.map((v, j) => mix(v, b[j], f));
    const crystal = kit.cylinder(parent, material, x, y - length * 0.48, z, length * 0.114, 0, length, 4, true);
    crystal.rotation.z = (rand() - 0.5) * 0.13;
  }
}

function roof(kit, parent, m, { x = 0, y, z = 0, width, depth, rise, seed, slices = 5 }) {
  const half = width / 2;
  const soffit = shapeOf([[-half, -0.045], [0, rise - 0.11], [half, -0.045],
    [half, 0.034], [0, rise + 0.036], [-half, 0.034]]);
  extrude(kit, parent, m.slate, soffit, x, y, z - depth / 2, depth);
  const positions = [];
  const indices = [];
  const rows = [-1.055, -1.035, -0.94, 0, 0.92, 1.035, 1.06];
  const offsets = [-0.065, 0.065, 0.155, 0.12, 0.18, 0.077, -0.043];
  for (let i = 0; i <= slices; i++) {
    const f = i / slices;
    rows.forEach((a, j) => {
      const swell = Math.sin(i * 2.35 + seed + j * 0.74);
      const lip = Math.abs(a) ** 2;
      positions.push(x + a * half + lip * 0.065 * swell,
        y + rise * Math.max(0, 1 - Math.abs(a)) + offsets[j] + 0.038 * swell,
        z + (f - 0.5) * (depth + 0.19) + 0.035 * Math.cos(j * 2 + seed));
      if (i === slices || j === rows.length - 1) return;
      const k = i * rows.length + j;
      indices.push(k, k + rows.length, k + 1, k + 1, k + rows.length, k + rows.length + 1);
    });
  }
  // The folded-under ends give the snow its rounded, overhanging lip.
  for (const end of [0, slices]) {
    const first = positions.length / 3;
    for (let j = 0; j < rows.length; j++) {
      const k = end * rows.length + j;
      const px = positions[k * 3];
      positions.push(px, y + rise * Math.max(0, 1 - Math.abs((px - x) / half)) - 0.037,
        z + (end / slices - 0.5) * depth);
      if (j === rows.length - 1) continue;
      const bottom = first + j;
      if (end) indices.push(bottom, bottom + 1, k, bottom + 1, k + 1, k);
      else indices.push(bottom, k, bottom + 1, bottom + 1, k, k + 1);
    }
  }
  surface(kit, parent, m.snow, positions, indices);
  const front = z + depth / 2 + 0.026;
  for (const side of [-1, 1]) {
    kit.bar(parent, m.fascia, [x, y + rise, front], [x + side * half, y - 0.028, front], 0.13, 0.105);
  }
}

function archOutline(width, height) {
  const half = width * 0.5;
  const shoulder = height * 0.57;
  const arc = [];
  for (let i = 0; i <= 3; i++) {
    const f = i / 3;
    arc.push([-half * (1 - f * f), shoulder + (height - shoulder) * f]);
  }
  return [[-half, 0], ...arc, ...arc.slice(0, -1).reverse().map(([x, y]) => [-x, y]), [half, 0]];
}

function archLining(kit, parent, material, width, height, border, z, depth) {
  const frame = shapeOf(archOutline(width + 2 * border, height + border * 1.55));
  frame.holes.push(shapeOf(archOutline(width, height).map(([x, y]) => [x, y + border * 0.22])));
  const geometry = new THREE.ExtrudeGeometry(frame, { depth, bevelEnabled: false });
  // This molding sits against the wall. Its front and reveals form the visible stonework.
  const rearVertices = geometry.groups[0].count / 2;
  geometry.setIndex(Array.from({ length: geometry.attributes.position.count - rearVertices }, (_, i) => rearVertices + i));
  geometry.clearGroups();
  kit.mesh(parent, geometry, material, 0, -border * 0.22, z);
}

function lancet(kit, parent, m, x, y, z, yaw, width, height) {
  const g = kit.group(parent, x, y, z, yaw);
  const glass = new THREE.ShapeGeometry(shapeOf(archOutline(width, height)));
  const uv = glass.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / width + 0.5, uv.getY(i) / height);
  kit.mesh(g, glass, m.lancet, 0, 0, 0.018);
  archLining(kit, g, m.stoneEdge, width, height, 0.128, 0.008, 0.15);
  kit.box(g, m.stoneEdge, 0, -0.05, 0.12, width + 0.34, 0.115, 0.28);
}

function star(kit, parent, material, x, y, z, radius, depth, rays = 8) {
  const points = Array.from({ length: rays * 2 }, (_, i) => {
    const a = Math.PI / 2 + i * Math.PI / rays;
    const r = radius * (i % 2 ? 0.31 : i % 4 ? 0.75 : 1);
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  const shape = shapeOf(points);
  if (radius < 0.135) return kit.mesh(parent, new THREE.ShapeGeometry(shape), material, x, y, z + depth);
  return extrude(kit, parent, material, shape, x, y, z, depth);
}

function groundPool(pools, group, local, k, col, options = {}) {
  const p = group.localToWorld(v3(local));
  pools.push({ pos: [p.x, 0, p.z], k, col, ...options });
}

function buildCathedral(scene, kit, m, led, pools) {
  const g = kit.group(scene, -16.5, 0, -19.5, 0.52);
  g.name = 'Grand Gothic Cathedral';
  const lights = [];
  const wallX = 3.16;
  const front = 3.64;
  const back = -4.84;
  const eave = 5.6;
  const ridge = 3.53;

  kit.box(g, m.stone, 0, eave * 0.5, (front + back) / 2, wallX * 2, eave, front - back);
  kit.box(g, m.stoneEdge, 0, 0.24, (front + back) / 2, 6.75, 0.42, 8.79);
  kit.box(g, m.stoneEdge, 0, eave - 0.14, (front + back) / 2, 6.54, 0.19, 8.67);
  extrude(kit, g, m.stone, shapeOf([[-wallX, 0], [0, ridge], [wallX, 0]]), 0, eave, front - 0.03, 0.12);
  roof(kit, g, m, { y: eave + 0.09, z: -0.6, width: 7.05, depth: 9.64, rise: ridge + 0.12, seed: 29, slices: 9 });
  for (const s of [-1, 1]) {
    const x = s * wallX;
    for (const z of [-4.18, -1.98, 0.82, 3.32]) {
      kit.box(g, m.stoneEdge, x + s * 0.28, 0.38, z, 0.96, 0.76, 0.69);
      kit.box(g, m.stone, x + s * 0.19, 1.82, z, 0.75, 3.07, 0.55);
      kit.box(g, m.stoneEdge, x + s * 0.13, 3.51, z, 0.54, 0.34, 0.59);
      kit.box(g, m.stone, x + s * 0.065, 4.34, z, 0.42, 1.53, 0.42);
      const cap = kit.cylinder(g, m.snow, x + s * 0.08, 5.13, z, 0.13, 0.38, 0.18, 4);
      cap.rotation.y = Math.PI / 4;
    }
    for (const z of [-3.08, -0.55, 2.12]) lancet(kit, g, m, x, 1.17, z, s * Math.PI / 2, 1.05, 3.62);
    lancet(kit, g, m, s * 2.31, 1.16, front, 0, 0.81, 3.82);
    kit.box(g, m.stoneEdge, s * 2.97, 2.62, front + 0.13, 0.30, 4.72, 0.38);
    kit.box(g, m.stone, s * 2.97, 0.61, front + 0.20, 0.53, 0.82, 0.53);
    const end = [s * 3.48, eave + 0.11, 4.40];
    sampleLights(lights, line(end, [0, eave + ridge + 0.23, 4.40]), 0.26, [PAL.warm, PAL.gold], 0.19);
    icicles(kit, g, m.ice, [s * 3.53, eave + 0.075, -5.31], [s * 3.53, eave + 0.075, 4.24], 18, s + 34, 0.55);
  }
  for (let row = 0; row < 4; row++) {
    for (const s of [-1, 1]) {
      kit.box(g, row % 2 ? m.stoneEdge : m.stone, s * 2.09, 0.34 + row * 0.15, front + 0.027,
        1.2 - 0.14 * (row % 2), 0.025, 0.042);
    }
  }

  const portal = kit.group(g, 0, 0.14, front);
  const width = 1.82;
  const height = 3.23;
  extrude(kit, portal, m.dark, shapeOf(archOutline(width + 0.18, height + 0.13)), 0, 0, 0.006, 0.035);
  extrude(kit, portal, m.oak, shapeOf(archOutline(width, height)), 0, 0, 0.035, 0.079);
  archLining(kit, portal, m.stoneShade, width + 0.03, height + 0.015, 0.19, 0.07, 0.24);
  archLining(kit, portal, m.stoneEdge, width + 0.31, height + 0.225, 0.11, 0.14, 0.21);
  archLining(kit, portal, m.stone, width + 0.53, height + 0.405, 0.15, 0.065, 0.23);
  for (let i = -3; i <= 3; i++) {
    kit.box(portal, m.dark, i * 0.215, 1.0, 0.117, i === 0 ? 0.057 : 0.018, 1.89, 0.017);
  }
  for (const s of [-1, 1]) {
    for (const y of [0.65, 1.29]) {
      kit.box(portal, m.iron, s * 0.56, y, 0.13, 0.52, 0.048, 0.026);
      kit.ball(portal, m.gold, s * 0.36, y, 0.156, 0.037, 0.03, 0.026, 6, 3);
    }
    kit.torus(portal, m.gold, s * 0.20, 1.23, 0.158, 0.072, 0.016, 12, 4);
  }
  for (let i = 0; i < 3; i++) {
    kit.box(g, i === 2 ? m.stoneEdge : m.stone, 0, 0.052 + i * 0.094, front + 0.68 - 0.16 * i,
      3.09 - 0.22 * i, 0.103, 1.04 - 0.09 * i);
  }
  wreath(kit, g, m, 0, 3.02, front + 0.42, 0.47, lights);

  const roseY = 6.03;
  const roseZ = front + 0.15;
  const radius = 1.37;
  kit.mesh(g, new THREE.CircleGeometry(radius, 32), m.rose, 0, roseY, roseZ);
  kit.torus(g, m.stoneShade, 0, roseY, roseZ + 0.045, 1.51, 0.14, 28, 4);
  kit.torus(g, m.stoneEdge, 0, roseY, roseZ + 0.109, 1.59, 0.05, 26, 3);
  kit.torus(g, m.dark, 0, roseY, roseZ + 0.085, 1.385, 0.034, 26, 3);
  for (let i = 0; i < 12; i++) {
    const a = TAU * i / 12;
    const ornament = kit.box(g, m.stoneEdge, Math.sin(a) * 1.52, roseY + Math.cos(a) * 1.52,
      roseZ + 0.18, 0.105, 0.29, 0.105);
    ornament.rotation.z = -a;
  }
  kit.torus(g, m.stoneEdge, 0, 8.09, front + 0.11, 0.22, 0.047, 14, 4);
  star(kit, g, m.warmGlass, 0, 8.09, front + 0.105, 0.154, 0.035);

  const tower = kit.group(g, 4.07, 0, 0.93);
  const shaft = 2.96;
  const edge = shaft / 2;
  kit.box(tower, m.stoneShade, 0, 5.1, 0, shaft - 0.16, 10.2, shaft - 0.16);
  const capY = [0.24, 5.44, 7.59, 10.12, 12.28];
  capY.forEach((y, i) => {
    kit.box(tower, m.stone, 0, y, 0, shaft + 0.2, i ? 0.28 : 0.47, shaft + 0.20);
    kit.box(tower, m.stoneEdge, 0, y + 0.16, 0, shaft + 0.37, 0.115, shaft + 0.37);
  });
  for (const x of [-edge + 0.09, edge - 0.09]) for (const z of [-edge + 0.09, edge - 0.09]) {
    kit.box(tower, m.stone, x, 5.24, z, 0.38, 10.06, 0.38);
    kit.box(tower, m.stoneEdge, x, 11.17, z, 0.40, 2.06, 0.40);
    for (const y of [2.48, 4.05, 6.46, 8.36, 9.45, 11.46]) {
      kit.box(tower, m.stoneEdge, x, y, z, 0.44, 0.135, 0.44);
    }
    kit.box(tower, m.stoneShade, x, 12.69, z, 0.46, 0.69, 0.46);
    const turret = kit.cylinder(tower, m.slate, x, 13.69, z, 0, 0.40, 1.53, 4);
    turret.rotation.y = Math.PI / 4;
    const snowTip = kit.cylinder(tower, m.snow, x, 14.2, z, 0, 0.185, 0.69, 4);
    snowTip.rotation.y = Math.PI / 4;
    kit.ball(tower, m.gold, x, 14.53, z, 0.086, 0.112, 0.086, 6, 4);
  }
  for (const x of [-1.55, 1.55]) {
    sampleLights(lights, line([tower.position.x + x, 1.22, tower.position.z + 1.63],
      [tower.position.x + x, 12.25, tower.position.z + 1.63]), 0.34, [PAL.warm, PAL.gold], 0.17);
  }
  const clockY = 8.85;
  kit.mesh(tower, new THREE.CircleGeometry(0.977, 32), m.clock, 0, clockY, edge + 0.015);
  kit.torus(tower, m.stoneEdge, 0, clockY, edge + 0.015, 1.145, 0.122, 24, 4);
  kit.torus(tower, m.gold, 0, clockY, edge + 0.107, 0.995, 0.075, 28, 4);
  for (const x of [-0.93, 0.93]) for (const y of [7.91, 9.79]) {
    star(kit, tower, m.brass, x, y, edge + 0.04, 0.105, 0.037, 4);
  }
  lancet(kit, tower, m, 0, 5.83, edge, 0, 0.72, 1.48);
  lancet(kit, tower, m, edge, 5.98, 0, Math.PI / 2, 0.82, 1.44);

  for (let side = 0; side < 4; side++) {
    const panel = kit.group(tower, 0, 10.22, 0, side * Math.PI / 2);
    const border = shapeOf([[-edge, 0], [edge, 0], [edge, 2.06], [-edge, 2.06]]);
    border.holes.push(shapeOf(archOutline(1.63, 1.89).map(([x, y]) => [x, y + 0.06])));
    extrude(kit, panel, m.stoneShade, border, 0, 0, edge - 0.22, 0.22);
    archLining(kit, panel, m.stoneEdge, 1.63, 1.89, 0.11, edge - 0.026, 0.135);
    kit.box(panel, m.gold, 0, 0.22, edge + 0.025, 1.66, 0.041, 0.073);
  }
  kit.bar(tower, m.oak, [-1.37, 11.96, 0], [1.37, 11.96, 0], 0.15, 0.17);
  const bell = kit.group(tower, 0, 11.93, 0.15);
  const bellMaterial = glowMaterial(0xc48c38, 0.30);
  bellMaterial.metalness = 0.58;
  bellMaterial.roughness = 0.27;
  kit.lathe(bell, bellMaterial, 0, 0, 0, [
    [0, -0.12], [0.16, -0.12], [0.36, -0.22], [0.44, -0.38], [0.48, -0.69],
    [0.62, -0.84], [0.71, -0.89], [0.72, -0.97], [0.60, -0.96], [0.39, -0.72], [0.28, -0.45],
  ].reverse(), 13);
  kit.cylinder(bell, m.brass, 0, -0.12, 0, 0.096, 0.12, 0.20, 10);
  kit.rod(bell, m.iron, [0, -0.56, 0], [0, -1.00, 0], 0.037);
  kit.ball(bell, m.gold, 0, -1.0, 0, 0.105, 0.108, 0.101, 8, 5);
  const bellLight = new THREE.PointLight(0xffb75a, 5.2, 5, 2);
  bellLight.position.set(0, 11.17, 0.86);
  tower.add(bellLight);
  const porchLight = new THREE.PointLight(0xffb781, 8.5, 10.5, 2);
  porchLight.position.set(0, 2.1, front + 3.25);
  g.add(porchLight);

  const profile = [[0, 12.35], [1.86, 12.35], [1.86, 12.47]];
  for (let i = 1; i <= 12; i++) {
    const f = i / 12;
    const r = 1.78 * (1 - f) ** 1.23;
    profile.push([r + (i === 12 ? 0 : 0.036), 12.47 + 5.03 * f], [r, 12.49 + 5.03 * f]);
  }
  kit.lathe(tower, m.slate, 0, 0, 0, profile, 8);
  kit.lathe(tower, m.snow, 0, 0, 0, [[0.49, 15.80], [0.50, 15.91], [0.41, 16.07],
    [0.29, 16.50], [0.192, 16.91], [0.078, 17.32], [0, 17.56]], 8);
  kit.cylinder(tower, m.snow, 0, 12.41, 0, 1.73, 1.87, 0.15, 8);
  kit.box(tower, m.cross, 0, 17.82, 0, 0.107, 0.76, 0.107);
  kit.box(tower, m.cross, 0, 17.88, 0, 0.56, 0.112, 0.105);
  kit.box(tower, m.cross, 0, 17.88, 0, 0.108, 0.111, 0.56);
  led.leds([{ p: [0, 17.89, 0.16], c: PAL.gold, size: 0.75 }], tower, 25);
  led.leds(lights, g, 23);

  const sparks = createParticlePool(tower, led.ledU, {
    count: 96, tint: [3.9, 2.16, 0.57], seed: 683, acceleration: -1.4, spark: true,
  });
  const random = mulberry32(331);
  const cathedral = {
    g, bell, pulse: -Infinity,
    trigger(t = led.ledU.uTime.value) {
      cathedral.pulse = t;
      for (let i = 0; i < 66; i++) {
        const a = random() * TAU;
        const r = 1.15 + random() * 1.1;
        sparks.emit([Math.cos(a) * 0.96, 11.42, Math.sin(a) * 0.96],
          [Math.cos(a) * r, 0.75 + random() * 1.45, Math.sin(a) * r], t + random() * 0.68,
          1.28 + random(), 0.13 + 0.12 * random());
      }
      sparks.flush();
    },
  };
  groundPool(pools, g, [0, 0, front + 1.8], 0.35, PAL.warm, { dist: 19 });
  return {
    cathedral,
    update(t, running) {
      const age = t - cathedral.pulse;
      const swing = age >= 0 && Number.isFinite(age) ? Math.sin(8.6 * age) * Math.exp(-1.18 * age) : 0;
      const flash = age >= 0 ? Math.exp(-2.35 * age) : 0;
      bell.rotation.z = 0.88 * swing;
      bell.rotation.x = 0.18 * swing;
      bellMaterial.emissiveIntensity = 0.30 + 0.65 * flash;
      bellLight.intensity = 5.2 + 13 * flash;
      porchLight.intensity = 8.5 + 7.8 * running;
    },
  };
}

function chaletTimber(kit, g, m, w, d, h, lights) {
  const front = d / 2;
  kit.box(g, m.stoneShade, 0, 0.2, 0, w + 0.27, 0.38, d + 0.26);
  kit.box(g, m.stoneEdge, 0, 0.435, 0, w + 0.32, 0.12, d + 0.31);
  kit.box(g, m.plaster, 0, h * 0.5, 0, w - 0.05, h, d - 0.05);
  for (const s of [-1, 1]) {
    kit.plane(g, m.chalet, 0, h / 2, s * front, w, h).rotation.y = s > 0 ? 0 : Math.PI;
    kit.plane(g, m.chalet, s * w / 2, h / 2, 0, d, h).rotation.y = s * Math.PI / 2;
    for (const end of [-1, 1]) {
      kit.box(g, m.fascia, s * w / 2, h * 0.57, end * front, 0.21, h * 0.86, 0.21);
    }
    for (const f of [0.197, 0.59]) {
      kit.box(g, m.fascia, 0, h * f, s * front, w + 0.20, 0.14, 0.158);
      kit.box(g, m.fascia, s * w / 2, h * f, 0, 0.17, 0.14, d + 0.20);
    }
    kit.bar(g, m.oak, [s * (w / 2 - 0.18), h * 0.73, front + 0.059],
      [s * (w / 2 - 0.48), h * 0.93, front + 0.062], 0.11, 0.095);
  }
  kit.box(g, m.fascia, 0, h * 0.58, front, 0.145, h * 0.81, 0.146);
  for (const x of [-w * 0.25, w * 0.25]) {
    kit.box(g, m.oak, x, h * 0.65, front + 0.072, w * 0.255, 0.097, 0.23);
  }
  sampleLights(lights, line([-w * 0.52, h - 0.10, front + 0.16], [w * 0.52, h - 0.10, front + 0.16]),
    0.23, [PAL.warm, PAL.white, PAL.gold], 0.169);
}

function balcony(kit, g, m, w, y, z, lights, tall) {
  const deck = w * 0.49;
  kit.box(g, m.fascia, 0, y, z + 0.40, w, 0.20, 0.93);
  kit.box(g, m.oak, 0, y + 0.115, z + 0.40, w + 0.10, 0.078, 0.99);
  kit.box(g, m.oak, 0, y + 0.72, z + 0.82, w + 0.08, 0.115, 0.14);
  for (const s of [-1, 1]) {
    kit.box(g, m.oak, s * deck, y + 0.72, z + 0.43, 0.10, 0.115, 0.8);
    kit.bar(g, m.fascia, [s * deck * 0.79, y - 0.60, z + 0.035], [s * deck * 0.79, y - 0.075, z + 0.69], 0.125);
    kit.box(g, m.fascia, s * deck, y + 0.37, z + 0.82, 0.15, 0.79, 0.15);
    kit.ball(g, m.oak, s * deck, y + 0.79, z + 0.82, 0.094, 0.08, 0.094, 6, 3);
  }
  const count = tall ? 7 : 9;
  for (let i = 1; i < count; i++) {
    const x = mix(-deck, deck, i / count);
    kit.lathe(g, m.oak, x, y + 0.13, z + 0.80, [[0.054, 0], [0.025, 0.17], [0.052, 0.31], [0.041, 0.58]], 3);
  }
  const path = spline([[-deck, y + 0.68, z + 0.92], [-deck * 0.56, y + 0.40, z + 0.94],
    [0, y + 0.60, z + 0.95], [deck * 0.54, y + 0.39, z + 0.94], [deck, y + 0.68, z + 0.92]]);
  foliage(kit, g, m, path, 0.12, tall ? 7 : 9);
  sampleLights(lights, path, 0.16, [PAL.warm, PAL.gold], 0.16, 0, 0.079);
  ribbonBow(kit, g, 0, y + 0.59, z + 1.07, 0.38, m.red, m.gold);
}

function chaletGable(kit, g, m, w, h, depth, rise, tall) {
  const front = depth / 2;
  const z = front + 0.115;
  extrude(kit, g, m.plaster, shapeOf([[-w * 0.5, 0], [0, rise], [w * 0.5, 0]]), 0, h, front - 0.011, 0.127);
  kit.bar(g, m.fascia, [0, h, z], [0, h + rise - 0.08, z], 0.15, 0.10);
  for (const s of [-1, 1]) {
    kit.bar(g, m.oak, [0, h + 0.14, z], [s * w * 0.27, h + rise * 0.39, z], 0.12, 0.12);
    if (tall) {
      for (let i = 0; i < 3; i++) {
        kit.box(g, m.fascia, s * w * (0.40 - 0.109 * i), h + rise * (0.19 + 0.20 * i), z + 0.08,
          w * 0.15, 0.13, 0.22);
      }
    }
  }
}

function dormer(kit, g, m, x, y, front, scale, seed) {
  const z = front;
  kit.box(g, m.fascia, x, y + 0.48 * scale, z - 0.19, 0.92 * scale, 0.96 * scale, 0.62);
  kit.box(g, m.plaster, x, y + 0.47 * scale, z + 0.128, 0.73 * scale, 0.87 * scale, 0.12);
  kit.plane(g, m.chalet, x, y + 0.51 * scale, z + 0.193, 0.57 * scale, 0.68 * scale, [0.197, 0.687, 0.406, 0.915]);
  for (const s of [-1, 1]) kit.box(g, m.oak, x + s * 0.33 * scale, y + 0.50 * scale, z + 0.219, 0.096, 0.85 * scale, 0.105);
  kit.box(g, m.snow, x, y + 0.136 * scale, z + 0.23, 0.72 * scale, 0.08, 0.25);
  extrude(kit, g, m.fascia, shapeOf([[-0.49 * scale, 0], [0, 0.45 * scale], [0.49 * scale, 0]]),
    x, y + 0.96 * scale, z + 0.17, 0.067);
  roof(kit, g, m, { x, y: y + 0.96 * scale, z: z - 0.08, width: 1.28 * scale, depth: 0.92, rise: 0.53 * scale, seed, slices: 2 });
}

function chimney(kit, g, m, x, y, z) {
  const stack = kit.cylinder(g, m.stoneShade, x, y + 0.68, z, 0.251, 0.345, 1.36, 4);
  stack.rotation.y = Math.PI / 4;
  kit.box(g, m.stone, x, y + 1.22, z, 0.48, 0.16, 0.48);
  kit.box(g, m.snow, x, y + 1.34, z, 0.56, 0.118, 0.55);
  kit.box(g, m.dark, x, y + 1.406, z, 0.245, 0.026, 0.235);
  kit.box(g, m.stoneEdge, x - 0.04, y + 0.50, z + 0.228, 0.23, 0.044, 0.048);
  return [x, y + 1.42, z];
}

function chaletA(kit, g, m, w, d, h, seed, lights) {
  const front = d / 2;
  const rise = w * 0.43;
  chaletTimber(kit, g, m, w, d, h, lights);
  chaletGable(kit, g, m, w, h, d, rise, false);
  balcony(kit, g, m, w * 0.88, h * 0.54, front, lights, false);
  roof(kit, g, m, { y: h + 0.015, width: w + 0.88, depth: d + 1.13, rise, seed });
  dormer(kit, g, m, w * 0.13, h + rise * 0.385, front + 0.61, 0.99, seed + 1);
  return chimney(kit, g, m, -w * 0.28, h + rise * 0.51, -d * 0.16);
}

function chaletB(kit, g, m, w, d, h, seed, lights) {
  const front = d / 2;
  const rise = w * 0.63;
  chaletTimber(kit, g, m, w, d, h, lights);
  chaletGable(kit, g, m, w, h, d, rise, true);
  balcony(kit, g, m, w * 0.79, h * 0.57, front, lights, true);
  roof(kit, g, m, { y: h + 0.03, width: w + 0.76, depth: d + 0.95, rise, seed });
  dormer(kit, g, m, -w * 0.14, h + rise * 0.43, front + 0.49, 0.83, seed + 3);
  const bay = kit.group(g, w * -0.09, h * 0.29, front + 0.19);
  const wBay = w * 0.53;
  kit.box(bay, m.fascia, 0, 0.07, 0.08, wBay, 1.28, 0.58);
  kit.plane(bay, m.chalet, 0, 0.13, 0.375, wBay - 0.14, 0.98, [0.18, 0.31, 0.81, 0.56]);
  for (const s of [-1, 1]) {
    kit.box(bay, m.oak, s * (wBay * 0.5 - 0.06), 0.11, 0.385, 0.09, 1.10, 0.13);
    kit.plane(bay, m.chalet, s * wBay * 0.501, 0.13, 0.10, 0.39, 0.90, [0.198, 0.32, 0.409, 0.557]).rotation.y = s * Math.PI / 2;
    kit.bar(bay, m.oak, [s * wBay * 0.4, -0.86, -0.10], [s * wBay * 0.4, -0.52, 0.36], 0.11);
  }
  kit.box(bay, m.snow, 0, 0.697, 0.11, wBay + 0.21, 0.125, 0.68);
  kit.box(bay, m.oak, 0, -0.47, 0.38, wBay + 0.10, 0.107, 0.20);
  return chimney(kit, g, m, w * 0.29, h + rise * 0.49, -d * 0.16);
}

function buildChalets(scene, kit, m, led, pools) {
  const sites = [[-117, 23.6], [-93, 22.9], [-73, 23.8], [-57, 26.8], [-18, 24.0],
    [-2, 26.0], [15, 22.8], [34, 22.9], [65, 24.7], [105, 25.1]];
  const rng = mulberry32(4423);
  const smokeSrc = [];
  for (const [index, [angle, radius]] of sites.entries()) {
    const a = THREE.MathUtils.degToRad(angle);
    const x = radius * Math.sin(a);
    const z = -radius * Math.cos(a);
    const g = kit.group(scene, x, 0, z, -a + (rng() - 0.5) * 0.30);
    const tall = [1, 3, 5, 7, 9].includes(index);
    g.name = tall ? 'Alpine timber townhouse' : 'Alpine balcony chalet';
    const style = { ...m, fascia: m.timber[index % m.timber.length] };
    const w = tall ? 3.12 + rng() * 0.82 : 4.28 + rng() * 0.86;
    const d = 3.38 + rng() * 0.86;
    const h = tall ? 4.78 + rng() * 0.83 : 3.68 + rng() * 0.75;
    const lights = [];
    const top = (tall ? chaletB : chaletA)(kit, g, style, w, d, h, index + 57, lights);
    const roofX = w * 0.5 + (tall ? 0.38 : 0.44);
    const zRoof = d * 0.5 + (tall ? 0.49 : 0.57);
    for (const s of [-1, 1]) {
      const ledColor = index % 3 ? [PAL.warm, PAL.gold] : [PAL.gold, PAL.red, PAL.white];
      const a = [s * roofX, h - 0.037, zRoof + 0.042];
      const b = [0, h + (tall ? 0.63 : 0.43) * w + 0.032, zRoof + 0.042];
      sampleLights(lights, line(a, b), 0.17, ledColor, 0.18, 0, 0.11);
      icicles(kit, g, m.ice, a, [s * roofX, h - 0.037, -zRoof], 8, index * 13 + s, 0.34);
      for (let j = 0; j < 3; j++) {
        const zJoist = mix(-zRoof + 0.25, zRoof - 0.22, j / 2);
        kit.box(g, style.fascia, s * (w / 2 + 0.15), h - 0.125, zJoist, 0.45, 0.15, 0.14);
      }
    }
    led.leds(lights, g, radius * 0.82);
    const world = scene.worldToLocal(g.localToWorld(v3(top)));
    smokeSrc.push(world.toArray());
    groundPool(pools, g, [0, 0, d / 2 + 1.4], 0.23, [1, 0.55, 0.27], { always: true });
  }
  const count = 9;
  const smoke = createParticlePool(scene, led.ledU, {
    count: smokeSrc.length * count, tint: [0.38, 0.44, 0.56], seed: 662, opacity: 0.15, loop: true, drift: 0.52,
  });
  for (const origin of smokeSrc) {
    for (let j = 0; j < count; j++) {
      const duration = 5.7 + rng() * 2.3;
      smoke.emit(origin, [0.28 + rng() * 0.32, 0.47 + rng() * 0.26, -0.11 + rng() * 0.24],
        -j * duration / count, duration, 0.24 + rng() * 0.15);
    }
  }
  smoke.flush();
}

export function wrappedGift(kit, parent, x, y, z, w, h, d, paper, ribbon) {
  kit.box(parent, paper, x, y + h * 0.5, z, w, h, d);
  kit.box(parent, paper, x, y + h - 0.022, z, w + 0.026, 0.048, d + 0.026);
  kit.box(parent, ribbon, x, y + h * 0.5 + 0.007, z, w * 0.17, h + 0.020, d + 0.035);
  kit.box(parent, ribbon, x, y + h * 0.5 + 0.008, z, w + 0.034, h + 0.021, d * 0.17);
  ribbonBow(kit, parent, x, y + h + w * 0.093, z, w * 0.52, ribbon, ribbon);
}

function stallSign(kit, g, m, text, y, z) {
  kit.box(g, m.oak, 0, y, z, 2.29, 0.475, 0.13);
  kit.box(g, m.fascia, 0, y, z + 0.073, 2.19, 0.403, 0.022);
  for (const s of [-1, 1]) kit.ball(g, m.gold, s * 1.085, y, z + 0.102, 0.036, 0.044, 0.022, 6, 3);
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!canvas) return;
  canvas.width = 768;
  canvas.height = 152;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const gradient = ctx.createLinearGradient(0, 0, 0, 152);
  gradient.addColorStop(0, '#502616');
  gradient.addColorStop(0.55, '#3d1712');
  gradient.addColorStop(1, '#260f0b');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 768, 152);
  ctx.strokeStyle = '#d5a85f';
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 10, 744, 132);
  ctx.strokeStyle = '#926031';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(21, 18, 726, 116);
  ctx.font = '600 65px "Songti SC", "Noto Serif CJK SC", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe1a5';
  ctx.fillText(text, 384, 80, 660);
  for (const x of [43, 725]) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 9, 76);
    ctx.lineTo(x, 88);
    ctx.lineTo(x - 9, 76);
    ctx.closePath();
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  kit.plane(g, new THREE.MeshBasicMaterial({ map: texture }), 0, y, z + 0.091, 2.13, 0.398);
}

function stallAwning(kit, g, m) {
  const width = 3.53;
  const count = 11;
  const profile = [[2.63, -1.09], [3.20, -0.41], [2.98, 0.05], [2.71, 0.62], [2.60, 1.04]];
  for (let i = 0; i < count; i++) {
    const a = width * (i / count - 0.5);
    const b = a + width / count;
    const material = i % 2 ? m.cream : m.red;
    const positions = [];
    const faces = [];
    for (let j = 0; j < profile.length; j++) {
      const [y, z] = profile[j];
      positions.push(a, y, z, b, y, z);
      if (j) faces.push(2 * j - 2, 2 * j, 2 * j - 1, 2 * j - 1, 2 * j, 2 * j + 1);
    }
    surface(kit, g, material, positions, faces);
    const [frontY, frontZ] = profile.at(-1);
    const scallop = [[a, frontY], [a, frontY - 0.091], [mix(a, b, 0.19), frontY - 0.161],
      [mix(a, b, 0.5), frontY - 0.185], [mix(a, b, 0.81), frontY - 0.161],
      [b, frontY - 0.091], [b, frontY]];
    extrude(kit, g, material, shapeOf(scallop), 0, 0, frontZ - 0.008, 0.035);
  }
  const positions = [];
  const faces = [];
  const sections = 13;
  const lip = [[2.755, 0.62], [2.74, 0.83], [2.705, 1.015], [2.633, 1.10], [2.553, 1.073]];
  for (let i = 0; i <= sections; i++) {
    const x = mix(-1.83, 1.83, i / sections);
    const drift = 0.035 * Math.cos(i * 1.57) + 0.023 * Math.sin(i * 2.7);
    for (let j = 0; j < lip.length; j++) {
      const [y, z] = lip[j];
      positions.push(x, y + drift * (0.5 + j * 0.15), z + 0.035 * Math.sin(i * 1.1 + j));
      if (i < sections && j < lip.length - 1) {
        const a = i * lip.length + j;
        faces.push(a, a + 1, a + lip.length, a + 1, a + lip.length + 1, a + lip.length);
      }
    }
  }
  surface(kit, g, m.snow, positions, faces);
  for (let i = 0; i < 4; i++) {
    kit.ball(g, m.snow, -1.3 + i * 0.89, 3.225 + (i % 2) * 0.027, -0.344,
      0.51, 0.116, 0.21, 7, 4).rotation.x = -0.23;
  }
  icicles(kit, g, m.ice, [-1.69, 2.55, 1.061], [1.69, 2.55, 1.061], 15, 445, 0.28);
}

function buildStalls(scene, kit, m, led, pools) {
  const specs = [[-11.4, 5.2, 0.72, '热红酒 · Cocoa'], [12.2, 2.4, -1.10, '姜饼屋 · Bakery'], [-10.8, -9.2, 0.55, '圣诞礼物 · Gifts']];
  return specs.map(([x, z, yaw, name], index) => {
    const g = kit.group(scene, x, 0, z, yaw);
    g.name = name;
    const lights = [];
    kit.box(g, m.stoneShade, 0, 0.085, 0, 2.98, 0.17, 1.75);
    kit.box(g, m.fascia, 0, 0.565, 0.18, 2.96, 0.89, 1.43);
    kit.box(g, m.oak, 0, 1.065, 0.15, 3.19, 0.15, 1.69);
    kit.box(g, m.brass, 0, 1.029, 1.004, 3.03, 0.028, 0.035);
    kit.box(g, m.fascia, 0, 1.39, -0.795, 2.96, 2.37, 0.14);
    kit.plane(g, m.market, 0, 1.754, -0.711, 2.74, 1.541);
    for (let i = 0; i < 9; i++) {
      kit.box(g, i % 3 ? m.oak : m.timber[3], (i - 4) * 0.309, 0.55, 0.912, 0.287, 0.74, 0.049);
    }
    for (const s of [-1, 1]) {
      kit.box(g, m.oak, s * 1.39, 1.31, 0.80, 0.15, 2.62, 0.15);
      kit.box(g, m.fascia, s * 1.39, 1.31, -0.72, 0.15, 2.62, 0.15);
      kit.bar(g, m.fascia, [s * 1.37, 1.96, 0.81], [s * 0.88, 2.45, 0.81], 0.13);
      kit.bar(g, m.fascia, [s * 1.36, 0.29, 0.953], [s * 0.17, 0.88, 0.953], 0.096);
      kit.rod(g, m.brass, [s * 1.39, 2.48, 0.99], [s * 1.39, 2.13, 0.99], 0.018);
      makeLantern(kit, g, s * 1.39, 2.005, 0.99, 0.67, m.brass, m.warmGlass);
      lights.push({ p: [s * 1.39, 2.025, 1.108], c: PAL.white, size: 0.32 });
    }
    stallAwning(kit, g, m);
    const greenery = spline([[-1.65, 2.48, 1.10], [-0.86, 2.32, 1.103], [0, 2.44, 1.12],
      [0.82, 2.32, 1.108], [1.65, 2.48, 1.10]]);
    foliage(kit, g, m, greenery, 0.125, 12);
    const bulbs = spline([[-1.65, 2.40, 1.18], [-0.8, 2.26, 1.19], [0, 2.40, 1.21], [0.8, 2.26, 1.19], [1.65, 2.40, 1.18]]);
    sampleLights(lights, bulbs, 0.16, [PAL.warm, PAL.gold, PAL.white], 0.16);
    stallSign(kit, g, m, name, 2.48, 1.21);
    ribbonBow(kit, g, 0, 2.24, 1.26, 0.42, m.red, m.gold);

    const barrel = kit.group(g, -0.93, 1.32, 0.40);
    barrel.rotation.x = Math.PI / 2;
    kit.lathe(barrel, m.oak, 0, 0, 0, [[0, -0.19], [0.195, -0.19], [0.228, -0.105], [0.24, 0],
      [0.228, 0.105], [0.197, 0.19], [0, 0.19]], 8);
    for (const bt of [-0.114, 0.121]) kit.cylinder(barrel, m.iron, 0, bt, 0, 0.229, 0.229, 0.035, 10, true);
    kit.cylinder(barrel, m.fascia, 0, 0.194, 0, 0.167, 0.167, 0.018, 10);
    kit.rod(g, m.brass, [-0.94, 1.27, 0.60], [-0.94, 1.26, 0.695], 0.025);
    kit.ball(g, m.brass, -0.94, 1.296, 0.665, 0.036, 0.025, 0.025, 6, 4);
    kit.box(g, m.fascia, -0.93, 1.15, 0.41, 0.46, 0.075, 0.38);

    const kx = index === 1 ? -0.30 : -0.15;
    kit.ball(g, m.copper, kx, 1.35, 0.43, 0.202, 0.20, 0.174, 8, 4);
    kit.cylinder(g, m.kettleGlow, kx, 1.23, 0.44, 0.151, 0.142, 0.057, 8);
    kit.cylinder(g, m.brass, kx, 1.519, 0.43, 0.097, 0.141, 0.048, 10);
    kit.ball(g, m.brass, kx, 1.561, 0.43, 0.033, 0.032, 0.032, 6, 4);
    kit.tube(g, m.iron, spline([[kx - 0.12, 1.48, 0.43], [kx - 0.077, 1.66, 0.43],
      [kx + 0.075, 1.66, 0.43], [kx + 0.12, 1.48, 0.43]]), 0.018, 8, 4);
    kit.rod(g, m.copper, [kx + 0.155, 1.35, 0.42], [kx + 0.31, 1.49, 0.45], 0.055, 0.029);
    for (let j = 0; j < 3; j++) {
      const tx = 0.27 + j * 0.16;
      const tz = 0.69 - 0.097 * (j % 2);
      kit.cylinder(g, j % 2 ? m.red : m.cream, tx, 1.169, tz, 0.066, 0.049, 0.113, 7, true);
      kit.mesh(g, new THREE.CircleGeometry(0.053, 7), m.oak, tx, 1.213, tz).rotation.x = -Math.PI / 2;
      kit.torus(g, m.brass, tx + 0.064, 1.165, tz, 0.041, 0.014, 7, 3);
    }
    wrappedGift(kit, g, 1.04, 1.14, 0.47, 0.31, 0.26, 0.28, index === 2 ? m.red : m.green, m.gold);
    wrappedGift(kit, g, 0.80, 1.14, 0.67, 0.18, 0.19, 0.18, m.cream, m.red);
    const dist = Math.hypot(x, z) * 0.72;
    led.leds(lights, g, dist);
    groundPool(pools, g, [0, 0, 1.42], 0.33, [1, 0.62, 0.30], { dist });
    const counterSparks = createParticlePool(g, led.ledU, {
      count: 32, tint: [3.7, 2.04, 0.54], seed: 242 + index, acceleration: -0.79, spark: true,
    });
    const random = mulberry32(100 + index);
    return {
      g, pos: g.localToWorld(new THREE.Vector3(0, 2.23, 1.08)), name,
      trigger(t = led.ledU.uTime.value) {
        for (let i = 0; i < 25; i++) {
          const x = (random() - 0.5) * 1.65;
          counterSparks.emit([x, 1.42 + random() * 0.21, 0.88],
            [x * 0.39, 0.75 + random() * 0.54, 0.41 * random()],
            t + 0.17 * random(), 0.64 + random() * 0.41, 0.08 + 0.06 * random());
        }
        counterSparks.flush();
      },
    };
  });
}

function nutcracker(kit, parent, m, x) {
  const g = kit.group(parent, x, 0, 0.34, x > 0 ? -0.10 : 0.12);
  const stance = kit.group(g);
  kit.cylinder(g, m.stoneShade, 0, 0.065, 0, 0.31, 0.36, 0.13, 8);
  kit.cylinder(g, m.snow, 0, 0.129, 0, 0.32, 0.32, 0.045, 8);
  for (const s of [-1, 1]) {
    kit.box(stance, m.iron, s * 0.119, 0.277, 0.043, 0.202, 0.238, 0.30);
    kit.ball(stance, m.iron, s * 0.119, 0.22, 0.13, 0.112, 0.071, 0.134, 7, 5);
    kit.cylinder(stance, m.charcoal, s * 0.119, 0.465, 0, 0.105, 0.102, 0.29, 6, true);
    kit.cylinder(stance, m.gold, s * 0.119, 0.56, 0, 0.106, 0.104, 0.034, 6, true);
    kit.cylinder(stance, m.cream, s * 0.119, 0.691, 0, 0.096, 0.092, 0.27, 6, true);
  }
  kit.cylinder(stance, m.red, 0, 1.087, 0, 0.265, 0.215, 0.66, 8, true);
  kit.cylinder(stance, m.wine, 0, 0.819, 0, 0.222, 0.252, 0.18, 7, true);
  kit.cylinder(stance, m.iron, 0, 0.97, 0, 0.231, 0.231, 0.084, 8, true);
  kit.box(stance, m.gold, 0, 0.973, 0.224, 0.148, 0.101, 0.035);
  kit.box(stance, m.wine, 0, 0.973, 0.247, 0.087, 0.058, 0.019);
  kit.bar(stance, m.gold, [-0.19, 1.04, 0.195], [0.19, 1.37, 0.202], 0.081, 0.039);
  for (const sy of [1.04, 1.16, 1.27]) for (const sx of [-0.103, 0.103]) {
    kit.ball(stance, m.gold, sx, sy, 0.237, 0.027, 0.027, 0.018, 5, 3);
  }
  const arms = [-1, 1].map((s) => {
    const arm = kit.group(stance, s * 0.278, 1.324, 0.016);
    kit.cylinder(arm, m.red, s * 0.042, -0.223, 0, 0.099, 0.074, 0.47, 7);
    kit.ball(arm, m.gold, s * 0.032, -0.028, 0, 0.128, 0.054, 0.114, 7, 4);
    kit.cylinder(arm, m.gold, s * 0.042, -0.432, 0, 0.082, 0.078, 0.065, 6, true);
    kit.ball(arm, m.skin, s * 0.042, -0.523, 0.018, 0.073, 0.088, 0.064, 7, 5);
    return arm;
  });
  kit.ball(stance, m.skin, 0, 1.656, 0.013, 0.216, 0.242, 0.196, 10, 6);
  kit.ball(stance, m.cream, 0, 1.464, 0.132, 0.164, 0.087, 0.113, 9, 5);
  kit.box(stance, m.dark, 0, 1.526, 0.205, 0.19, 0.078, 0.048);
  kit.box(stance, m.cream, 0, 1.537, 0.231, 0.151, 0.032, 0.014);
  for (const s of [-1, 1]) {
    kit.ball(stance, m.cream, s * 0.081, 1.585, 0.212, 0.091, 0.040, 0.043, 7, 4).rotation.z = s * 0.27;
    kit.ball(stance, m.rouge, s * 0.141, 1.629, 0.160, 0.048, 0.037, 0.025, 7, 4);
    kit.ball(stance, m.cream, s * 0.078, 1.724, 0.184, 0.046, 0.035, 0.021, 7, 4);
    kit.ball(stance, m.iron, s * 0.071, 1.727, 0.202, 0.019, 0.023, 0.012, 6, 4);
    kit.bar(stance, m.wine, [s * 0.041, 1.775, 0.185], [s * 0.112, 1.785, 0.174], 0.028);
  }
  kit.ball(stance, m.skin, 0, 1.656, 0.218, 0.050, 0.062, 0.048, 7, 5);
  kit.cylinder(stance, m.iron, 0, 2.014, 0.004, 0.247, 0.204, 0.403, 10);
  kit.cylinder(stance, m.gold, 0, 2.196, 0.004, 0.251, 0.252, 0.051, 9, true);
  kit.cylinder(stance, m.red, 0, 1.865, 0.004, 0.219, 0.214, 0.064, 9, true);
  kit.ball(stance, m.brass, 0, 1.848, 0.12, 0.215, 0.040, 0.21, 10, 4);
  star(kit, stance, m.gold, 0, 2.018, 0.253, 0.103, 0.027, 4);
  kit.ball(stance, m.red, 0.063, 2.274, -0.015, 0.063, 0.128, 0.053, 8, 5).rotation.z = -0.38;
  return { g, stance, salute: arms[1], hop: -Infinity };
}

function buildEntrance(scene, kit, m, led, pools) {
  const g = kit.group(scene, -10.2, 0, -2.2, 0.95);
  g.name = 'Victorian plaza entrance';
  const width = 1.70;
  const height = 3.12;
  const lights = [];
  for (const x of [-width, width]) {
    kit.box(g, m.stoneShade, x, 0.17, 0, 0.92, 0.34, 0.88);
    kit.box(g, m.stone, x, 1.66, 0, 0.57, 2.96, 0.61);
    for (const y of [0.43, 0.67, 2.83, 3.04]) kit.box(g, m.stoneEdge, x, y, 0, 0.70, 0.15, 0.74);
    kit.box(g, m.stoneShade, x, 1.66, 0.324, 0.33, 1.89, 0.066);
    kit.box(g, m.stoneEdge, x, 1.66, 0.365, 0.225, 1.70, 0.049);
    for (const y of [1.09, 1.66, 2.23]) star(kit, g, m.brass, x, y, 0.398, 0.077, 0.022, 4);
    kit.ball(g, m.snow, x, 3.143, 0, 0.43, 0.137, 0.45, 8, 4);
    makeLantern(kit, g, x, 3.54, 0, 1.18, m.brass, m.warmGlass, m.snow);
    lights.push({ p: [x, 3.53, 0.205], c: PAL.white, size: 0.49 });
    groundPool(pools, g, [x, 0, 0.60], 0.28, [1, 0.64, 0.32], { dist: 8.5 });
  }
  const arc = spline(Array.from({ length: 11 }, (_, i) => {
    const a = Math.PI * i / 10;
    return [-width * Math.cos(a), height + 1.28 * Math.sin(a), 0];
  }));
  kit.tube(g, m.iron, arc, 0.058, 20, 4);
  const lower = spline(Array.from({ length: 11 }, (_, i) => {
    const a = Math.PI * i / 10;
    return [-(width - 0.07) * Math.cos(a), height - 0.025 + 1.08 * Math.sin(a), 0.068];
  }));
  kit.tube(g, m.iron, lower, 0.037, 18, 4);
  for (let i = 1; i <= 9; i++) {
    const a = upperSpiral(arc, lower, i / 10);
    kit.tube(g, m.brass, a, 0.020, 6, 3);
  }
  const garland = spline(arc.getPoints(14).map((p, i) => [p.x, p.y + Math.sin(i * 2) * 0.047, 0.17]));
  foliage(kit, g, m, garland, 0.174, 22);
  const festoon = spline(arc.getPoints(12).map((p) => [p.x, p.y - 0.018, 0.275]));
  sampleLights(lights, festoon, 0.127, [PAL.warm, PAL.gold, PAL.white], 0.21);
  for (const j of [0.16, 0.50, 0.84]) {
    const p = garland.getPointAt(j);
    ribbonBow(kit, g, p.x, p.y - 0.047, p.z + 0.085, j === 0.5 ? 0.7 : 0.56, m.red, m.gold);
  }
  kit.rod(g, m.brass, [0, 4.4, 0.12], [0, 4.02, 0.12], 0.025);
  star(kit, g, m.cross, 0, 3.842, 0.145, 0.30, 0.05);
  star(kit, g, m.gold, 0, 3.842, 0.143, 0.36, 0.025);
  lights.push({ p: [0, 3.842, 0.205], c: PAL.gold, size: 0.56 });
  led.leds(lights, g, 8.5);

  const random = mulberry32(3958);
  const soldiers = [-2.57, 2.57].map((x, i) => {
    const nc = nutcracker(kit, g, m, x);
    nc.g.name = 'Nutcracker soldier';
    const spark = createParticlePool(nc.g, led.ledU, { count: 40, tint: [3.1, 1.96, 0.49], seed: 233 + i, acceleration: -1.6, spark: true });
    nc.trigger = (t = led.ledU.uTime.value) => {
      nc.hop = t;
      for (let j = 0; j < 28; j++) {
        const a = random() * TAU;
        spark.emit([0.28, 1.72, 0.30], [Math.cos(a) * (0.35 + random()) + 0.15,
          0.65 + random() * 1.16, Math.sin(a) * (0.30 + random())], t + 0.14 + random() * 0.3,
        0.48 + random(), 0.085 + random() * 0.075);
      }
      spark.flush();
    };
    return nc;
  });
  return {
    soldiers,
    update(t) {
      for (const nc of soldiers) {
        const age = t - nc.hop;
        const hop = age >= 0 && age < 0.87 ? Math.sin(Math.PI * age / 0.87) : 0;
        nc.stance.position.y = 0.43 * hop;
        nc.stance.rotation.z = 0.065 * hop;
        nc.salute.rotation.z = 1.78 * hop;
        nc.salute.rotation.x = -0.42 * hop;
      }
    },
  };
}

function upperSpiral(upper, lower, f) {
  const a = lower.getPoint(f);
  const b = upper.getPoint(f);
  const r = a.distanceTo(b) * 0.48;
  const p = a.clone().lerp(b, 0.5);
  const points = [a.toArray()];
  for (let i = 0; i <= 6; i++) {
    const phase = 4.8 * i / 6 + 1.1;
    const scale = r * (1 - i / 8);
    points.push([p.x + Math.cos(phase) * scale, p.y + Math.sin(phase) * scale, 0.098]);
  }
  points.push(b.toArray());
  return spline(points);
}

const FIRE_VERT = /* glsl */`
varying vec3 vLocal, vEye;
void main() {
  vLocal = position;
  vEye = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FIRE_FRAG = /* glsl */`
${GLSL_COMMON}
uniform float uTime, uStoke, uPhase;
varying vec3 vLocal, vEye;
void main() {
  vec3 ray = vLocal - vEye;
  ray *= inversesqrt(max(dot(ray, ray), 0.00001));
  vec3 exitFace = mix(vec3(-0.5), vec3(0.5), step(vec3(0.0), ray));
  vec3 inverseRay = mix(vec3(-1.0), vec3(1.0), step(vec3(0.0), ray)) / max(abs(ray), vec3(0.0001));
  vec3 exitDist = (exitFace - vLocal) * inverseRay;
  float stride = max(0.0, min(exitDist.x, min(exitDist.y, exitDist.z))) / 12.0;
  vec3 glow = vec3(0.0);
  float transmittance = 1.0;
  float time = uTime + uPhase;
  for (int i = 0; i < 12; i++) {
    vec3 p = vLocal + ray * (float(i) + 0.51) * stride;
    float h = clamp(p.y + 0.5, 0.0, 1.0);
    float turbulence = vnoise(vec2(p.x * 7.0 + p.z * 2.0, h * 7.7 - time * 3.2));
    float flicker = 0.87 + 0.11 * sin(time * 12.1) + 0.07 * cos(time * 19.7);
    vec2 sway = h * vec2(0.20 * sin(time * 7.3 + h * 6.5), 0.14 * cos(time * 6.1 + h * 8.2));
    float radius = (0.41 + 0.075 * uStoke) * safePow(1.0 - h, 0.77) * flicker;
    float center = 1.0 - clamp(length(p.xz - sway) / max(radius, 0.024), 0.0, 1.0);
    float tongues = smoothstep(0.22, 0.78, center + turbulence * 0.56 - h * 0.21);
    float density = tongues * safePow(center, 0.48) * (1.0 - smoothstep(0.64, 1.0, h));
    float core = smoothstep(0.18, 0.81, center) * (1.0 - smoothstep(0.28, 0.81, h));
    vec3 amber = mix(vec3(3.7, 0.56, 0.065), vec3(1.55, 0.18, 0.021), h);
    vec3 color = mix(amber, vec3(5.0, 3.1, 0.86), core);
    float weight = (1.0 - exp(-density * stride * 8.5)) * transmittance;
    glow += color * weight;
    transmittance -= weight;
  }
  if (max(glow.r, max(glow.g, glow.b)) < 0.01) discard;
  gl_FragColor = vec4(glow, 1.0);
}`;

function buildBrazier(scene, kit, m, led, pools, x, index) {
  const g = kit.group(scene, x, 0, 10.6, index ? -0.17 : 0.17);
  g.name = 'Fire brazier';
  kit.lathe(g, m.stoneShade, 0, 0, 0, [[0, 0], [0.52, 0], [0.57, 0.041], [0.54, 0.10],
    [0.42, 0.126], [0.33, 0.15], [0, 0.15]], 10);
  for (let i = 0; i < 3; i++) {
    const a = 0.55 + i * TAU / 3;
    const foot = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
    kit.tube(g, m.brass, spline([foot(0.46, 0.147), foot(0.31, 0.24), foot(0.21, 0.42), foot(0.32, 0.62)]), 0.059, 7, 3);
    kit.ball(g, m.brass, ...foot(0.43, 0.163), 0.093, 0.052, 0.088, 7, 4);
  }
  kit.lathe(g, m.brass, 0, 0, 0, [[0, 0.52], [0.24, 0.525], [0.32, 0.551], [0.48, 0.625],
    [0.59, 0.739], [0.605, 0.809], [0.566, 0.843], [0.532, 0.816], [0.49, 0.701], [0.29, 0.595]], 12);
  kit.lathe(g, m.iron, 0, 0, 0, [[0, 0.704], [0.42, 0.704], [0.49, 0.744]], 12);
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12;
    kit.ball(g, m.gold, Math.cos(a) * 0.568, 0.758, Math.sin(a) * 0.568, 0.036, 0.052, 0.036, 5, 3);
  }
  const random = mulberry32(index + 9343);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.97;
    const y = 0.74 + (i % 3) * 0.043;
    const axis = [Math.cos(a), Math.sin(a)];
    const p = [-axis[0] * 0.28, y, -axis[1] * 0.28];
    const q = [axis[0] * 0.31, y + 0.067, axis[1] * 0.31];
    kit.rod(g, m.charcoal, p, q, 0.078, 0.063, 7);
    kit.bar(g, m.ember, [p[0] * 0.7, y + 0.057, p[2] * 0.7], [q[0] * 0.58, y + 0.11, q[2] * 0.58], 0.019, 0.026);
    kit.ball(g, m.ember, q[0], q[1], q[2], 0.056, 0.061, 0.055, 6, 4);
  }
  const flameUniforms = { uTime: led.ledU.uTime, uStoke: { value: 0 }, uPhase: { value: index * 5.16 } };
  const flame = kit.mesh(g, new THREE.BoxGeometry(), new THREE.ShaderMaterial({
    uniforms: flameUniforms, vertexShader: FIRE_VERT, fragmentShader: FIRE_FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }), 0, 1.26, 0);
  flame.scale.set(1.08, 1.02, 1.08);
  const embers = createParticlePool(g, led.ledU, {
    count: 96, tint: [4.3, 1.75, 0.33], seed: index + 446, acceleration: -0.36, spark: true,
  });
  const pool = { pos: [x, 0, 11.2], k: 0.43, col: [1, 0.46, 0.15], always: true, flicker: true };
  pools.push(pool);
  let last = -Infinity;
  function emit(t, count, strength) {
    for (let i = 0; i < count; i++) {
      const a = random() * TAU;
      const r = random() * 0.29;
      const drift = (0.16 + random() * 0.43) * strength;
      embers.emit([Math.sin(a) * r, 0.93 + random() * 0.25, Math.cos(a) * r],
        [Math.sin(a) * drift, (0.65 + random() * 0.87) * strength, Math.cos(a) * drift],
        t + random() * 0.20, 0.78 + random() * 1.14, 0.062 + random() * 0.078);
    }
    embers.flush();
  }
  const brazier = {
    g, stoke: -Infinity,
    trigger(t = led.ledU.uTime.value) {
      brazier.stoke = t;
      emit(t, 46, 1.46);
    },
  };
  return {
    brazier,
    update(t) {
      const age = t - brazier.stoke;
      const boost = age >= 0 ? Math.exp(-1.68 * age) : 0;
      const flicker = 0.044 * Math.sin(t * 11.3 + 5 * index);
      flameUniforms.uStoke.value = boost;
      flame.scale.y = 1.02 + 0.62 * boost + flicker;
      flame.position.y = 0.748 + flame.scale.y * 0.5;
      if (t - last > 0.12) {
        emit(t, 3, 1 + boost * 0.25);
        last = t;
      }
      pool.k = 0.418 + flicker * 0.70 + 0.030 * boost;
    },
  };
}

function bench(scene, kit, m, x, yaw) {
  const g = kit.group(scene, x, 0, 11.2, yaw);
  g.name = 'Snow-dusted wrought-iron bench';
  for (let i = 0; i < 4; i++) {
    kit.box(g, i % 2 ? m.oak : m.timber[3], 0, 0.64, -0.25 + i * 0.172, 1.99, 0.091, 0.151);
    const slat = kit.box(g, i % 2 ? m.timber[3] : m.oak, 0, 0.88 + i * 0.151, -0.34 - i * 0.038, 1.99, 0.127, 0.075);
    slat.rotation.x = -0.24;
  }
  for (const s of [-1, 1]) {
    const x = s * 0.89;
    const path = (points) => spline(points.map(([y, z]) => [x, y, z]));
    kit.tube(g, m.iron, path([[0.05, 0.36], [0.25, 0.23], [0.52, 0.25], [0.62, 0.36],
      [0.766, 0.38], [0.849, 0.28], [0.898, -0.02], [0.972, -0.34], [1.35, -0.51]]), 0.040, 12, 3);
    kit.tube(g, m.iron, path([[0.058, -0.46], [0.231, -0.33], [0.523, -0.29], [0.684, -0.335],
      [0.962, -0.44], [1.337, -0.51]]), 0.045, 8, 3);
    kit.tube(g, m.iron, path([[0.59, 0.28], [0.74, 0.25], [0.80, 0.11], [0.750, -0.055],
      [0.652, -0.095], [0.632, -0.018], [0.698, 0.014]]), 0.028, 8, 3);
    kit.ball(g, m.brass, x, 0.849, 0.271, 0.052, 0.052, 0.050, 7, 4);
  }
  for (let i = 0; i < 4; i++) {
    const x = -0.72 + i * 0.48;
    kit.ball(g, m.snow, x, 0.699 + 0.016 * Math.sin(i), -0.10 + 0.069 * (i % 2), 0.34, 0.068, 0.205, 6, 3);
    kit.ball(g, m.snow, x, 1.408 - 0.011 * (i % 2), -0.431, 0.32, 0.058, 0.089, 6, 3);
  }
}

function carouselHorse(kit, parent, m, variant) {
  const horse = kit.group(parent);
  const coat = [m.cream, m.caramel, m.porcelain, m.oak][variant % 4];
  const mane = variant % 2 ? m.dark : m.caramel;
  const saddle = variant % 3 ? m.wine : m.green;
  kit.ball(horse, coat, 0, 0.020, 0, 0.229, 0.247, 0.530, 8, 4);
  kit.ball(horse, coat, 0, 0.276, 0.345, 0.158, 0.37, 0.199, 7, 4).rotation.x = 0.35;
  kit.ball(horse, coat, 0, 0.552, 0.558, 0.125, 0.179, 0.217, 7, 4).rotation.x = -0.59;
  kit.ball(horse, coat, 0, 0.444, 0.687, 0.116, 0.095, 0.121, 6, 4);
  kit.ball(horse, mane, 0, 0.281, 0.242, 0.092, 0.345, 0.143, 6, 3).rotation.x = 0.33;
  kit.tube(horse, mane, spline([[0, 0.09, -0.442], [0, 0.032, -0.64], [0.062, -0.16, -0.70],
    [0.11, -0.415, -0.64], [0.071, -0.50, -0.72]]), 0.063, 7, 3);
  for (const s of [-1, 1]) {
    kit.rod(horse, coat, [s * 0.072, 0.65, 0.51], [s * 0.108, 0.797, 0.486], 0.044, 0.007, 5);
    kit.ball(horse, m.iron, s * 0.100, 0.56, 0.649, 0.022, 0.024, 0.023, 5, 3);
    kit.bar(horse, m.gold, [s * 0.115, 0.506, 0.653], [s * 0.123, 0.384, 0.565], 0.034, 0.027);
    kit.box(horse, saddle, s * 0.204, 0.081, -0.096, 0.082, 0.267, 0.34).rotation.z = s * 0.15;
    kit.box(horse, m.gold, s * 0.25, 0.004, -0.087, 0.023, 0.038, 0.31);
    const fore = [[s * 0.131, -0.098, 0.299], [s * 0.122, -0.307, 0.54 + s * 0.055], [s * 0.127, -0.44, 0.68 + s * 0.104]];
    const hind = [[s * 0.136, -0.101, -0.285], [s * 0.142, -0.295, -0.45 + s * 0.05], [s * 0.157, -0.55, -0.53 - s * 0.087]];
    for (const [a, b, c] of [fore, hind]) {
      kit.rod(horse, coat, a, b, 0.089, 0.05, 4, true);
      kit.rod(horse, coat, b, c, 0.049, 0.039, 4, true);
      kit.rod(horse, m.iron, c, [c[0], c[1] - 0.077, c[2] + 0.025], 0.052, 0.046, 5, true);
    }
  }
  kit.ball(horse, saddle, 0, 0.241, -0.066, 0.218, 0.093, 0.248, 7, 4);
  return horse;
}

function buildCarousel(scene, kit, m, led, pools) {
  const g = kit.group(scene, 14.2, 0, -7.8);
  g.name = 'Vintage Christmas carousel';
  const ride = kit.group(g);
  const carousel = { g, spin: ride, horses: [], speed: 0.51, boost: 0, trigger() { carousel.boost = 1.63; } };
  for (const [y, top, bottom, h, material] of [[0.124, 3.25, 3.42, 0.248, m.wine], [0.28, 3.28, 3.29, 0.062, m.gold],
    [0.389, 3.07, 3.23, 0.16, m.red], [0.485, 3.11, 3.11, 0.045, m.brass]]) {
    kit.cylinder(g, material, 0, y, 0, top, bottom, h, 28, y < 0.481);
  }
  kit.cylinder(ride, m.oak, 0, 0.528, 0, 3.05, 3.10, 0.058, 26);
  kit.lathe(ride, m.brass, 0, 0, 0, [[0, 0.52], [0.69, 0.52], [0.71, 0.69], [0.49, 0.92],
    [0.395, 1.07], [0.38, 3.36], [0.55, 3.58], [0.73, 3.73], [0, 3.83]], 14);
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12;
    kit.cylinder(ride, i % 2 ? m.gold : m.copper, 0.382 * Math.cos(a), 2.22, 0.382 * Math.sin(a), 0.04, 0.046, 2.38, 5);
  }
  kit.cylinder(ride, m.wine, 0, 3.696, 0, 3.22, 3.22, 0.108, 32);
  for (const [y, r] of [[3.68, 3.24], [3.93, 3.22]]) {
    kit.cylinder(ride, m.gold, 0, y, 0, r - 0.025, r, 0.075, 36, true);
  }
  const lights = [];
  const panels = 16;
  for (let i = 0; i < panels; i++) {
    const a = i * TAU / panels;
    const b = (i + 1) * TAU / panels;
    const crown = (angle, r, y) => [r * Math.cos(angle), y, r * Math.sin(angle)];
    const contour = [[3.24, 3.93], [2.80, 4.15], [1.77, 4.54], [0.69, 5.03], [0.15, 5.21]];
    const vertices = [];
    const faces = [];
    for (const [j, [r, y]] of contour.entries()) {
      vertices.push(...crown(a, r, y), ...crown(b, r, y));
      if (j) faces.push(2 * j - 2, 2 * j, 2 * j - 1, 2 * j - 1, 2 * j, 2 * j + 1);
    }
    surface(kit, ride, i % 2 ? m.canopyGold : m.red, vertices, faces);
    const middle = (a + b) * 0.5;
    const trim = kit.group(ride, ...crown(middle, 3.23, 3.83), Math.PI / 2 - middle);
    extrude(kit, trim, i % 2 ? m.red : m.wine, shapeOf([[-0.48, 0.13], [-0.48, -0.109], [-0.25, -0.204],
      [0, -0.229], [0.25, -0.204], [0.48, -0.109], [0.48, 0.13]]), 0, 0, 0, 0.05);
    const swags = spline([[-0.44, 0.018, 0.064], [-0.24, -0.129, 0.066], [0, -0.169, 0.067], [0.24, -0.129, 0.066], [0.44, 0.018, 0.064]]);
    kit.tube(trim, m.gold, swags, 0.023, 5, 3);
    star(kit, trim, i % 2 ? m.gold : m.cross, 0, -0.024, 0.066, 0.097, 0.021, 4);
    for (let j = 0; j < 3; j++) {
      const f = (i + j / 3) / panels;
      lights.push({ p: crown(f * TAU, 3.288, 3.979), c: j === 1 ? PAL.white : PAL.gold, size: 0.225, ph: f, mode: 1 });
    }
    if (i % 2 === 0) {
      lights.push({ p: crown(a, 2.88, 3.591), c: PAL.warm, size: 0.28 });
      kit.ball(ride, m.warmGlass, ...crown(a, 2.88, 3.62), 0.065, 0.075, 0.065, 6, 4);
    }
  }
  kit.lathe(ride, m.snow, 0, 0, 0, [[0.79, 4.99], [0.77, 5.069], [0.53, 5.18], [0.24, 5.28], [0.12, 5.30], [0, 5.30]], 18);
  kit.lathe(ride, m.gold, 0, 0, 0, [[0.17, 5.24], [0.17, 5.35], [0.115, 5.40], [0.105, 5.57], [0.035, 5.68], [0, 5.74]], 10);
  led.leds(lights, ride, 12.1);
  for (let i = 0; i < 8; i++) {
    const a = TAU * i / 8;
    const x = 2.13 * Math.cos(a);
    const z = 2.13 * Math.sin(a);
    kit.cylinder(ride, m.brass, x, 2.076, z, 0.035, 0.035, 3.10, 5, true);
    kit.cylinder(ride, m.gold, x, 3.56, z, 0.060, 0.060, 0.135, 8);
    const horse = carouselHorse(kit, ride, m, i);
    horse.position.set(x, 1.52, z);
    horse.rotation.y = -a;
    carousel.horses.push({ m: horse, ph: a });
  }
  groundPool(pools, g, [-1.6, 0, 1.39], 0.39, [1, 0.63, 0.31], { dist: 12.1 });
  return carousel;
}

function gondola(kit, mount, m, glass) {
  kit.bar(mount, m.brass, [0, 0.12, 0], [0, -0.255, 0], 0.082);
  kit.cylinder(mount, m.gold, 0, -0.225, 0, 0.085, 0.125, 0.13, 6, true);
  kit.lathe(mount, m.wine, 0, 0, 0, [[0.48, -0.48], [0.48, -0.42], [0.36, -0.33], [0.10, -0.252], [0, -0.25]], 6);
  kit.lathe(mount, m.gold, 0, 0, 0, [[0.465, -0.495], [0.5, -0.461], [0.474, -0.414]], 6);
  kit.cylinder(mount, glass, 0, -0.794, 0, 0.414, 0.352, 0.649, 6, true);
  kit.cylinder(mount, m.red, 0, -1.145, 0, 0.403, 0.318, 0.15, 6, true);
  kit.cylinder(mount, m.gold, 0, -1.072, 0, 0.418, 0.407, 0.043, 6, true);
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6;
    const corner = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
    kit.rod(mount, m.brass, corner(0.425, -0.458), corner(0.362, -1.118), 0.029, 0.023, 3, true);
  }
  kit.cylinder(mount, m.brass, 0, -1.249, 0, 0.138, 0.053, 0.124, 5, true);
}

function buildFerrisWheel(scene, kit, m, led) {
  const g = kit.group(scene, 20.5, 11.4, -23.5, -0.52);
  g.name = 'Lantern Ferris wheel';
  const wheel = kit.group(g);
  const R = 8.4;
  const width = 0.37;
  const lights = [];
  const cabinPalette = [0xffad55, 0xfa552a, 0xffd878];
  const cabinGlass = Array.from({ length: 16 }, (_, i) => glowMaterial(cabinPalette[i % 3], 1.15));
  for (const z of [-1.13, 1.13]) {
    for (const s of [-1, 1]) {
      kit.bar(g, m.iron, [s * 3.26, -11.27, z], [s * 0.21, 0.11, z], 0.26, 0.29);
      kit.bar(g, m.brass, [s * 3.18, -11.04, z + 0.13], [s * 0.22, -0.27, z + 0.13], 0.042, 0.055);
      kit.box(g, m.stoneShade, s * 3.26, -11.20, z, 0.81, 0.40, 0.78);
      kit.box(g, m.snow, s * 3.26, -10.99, z, 0.85, 0.09, 0.82);
    }
    for (const y of [-8.32, -4.39, -1.99]) {
      const x = 3.26 + (y + 11.27) * (0.21 - 3.26) / 11.38;
      kit.bar(g, m.iron, [-x, y, z], [x, y, z], 0.142, 0.16);
    }
  }
  kit.rod(g, m.brass, [0, 0, -1.42], [0, 0, 1.42], 0.28, 0.28, 12);
  for (const z of [-width, width]) {
    kit.torus(wheel, m.iron, 0, 0, z, R, 0.072, 64, 3);
    if (z > 0) kit.torus(wheel, m.brass, 0, 0, z, 7.89, 0.043, 56, 3);
    for (let i = 0; i < 128; i++) {
      const f = i / 128;
      const a = f * TAU;
      lights.push({ p: [R * Math.cos(a), R * Math.sin(a), z + 0.074], c: i % 3 ? PAL.gold : PAL.white,
        size: z < 0 ? 0.25 : 0.32, ph: f, mode: 1 });
    }
  }
  const cabins = [];
  const chord = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
  for (let i = 0; i < 16; i++) {
    const a = TAU * i / 16;
    const b = a + TAU / 32;
    for (const z of [-width, width]) {
      kit.rod(wheel, m.iron, chord(a, 0.65, z * 0.6), chord(a, R, z), 0.033, 0.026, 3, true);
      kit.rod(wheel, m.brass, chord(a, R, z), chord(b, 7.89, z), 0.029, 0.023, 3, true);
    }
    kit.bar(wheel, m.brass, chord(a, R, -width), chord(a, R, width), 0.09);
    kit.bar(wheel, m.iron, chord(a, R, -width), chord(b, R, width), 0.06);
    for (let j = 1; j < 13; j++) {
      lights.push({ p: chord(a, 0.72 + j * 0.58, width + 0.057), c: [PAL.red, PAL.ice, PAL.gold, PAL.red][i % 4],
        size: 0.20, mode: 1, ph: j / 13 + i / 17 });
    }
    const cabin = kit.group(wheel, ...chord(a, R, 0.19));
    cabin.name = 'Ferris gondola';
    gondola(kit, cabin, m, cabinGlass[i]);
    led.leds([{ p: [0, -0.74, 0.44], c: [PAL.gold, PAL.red, PAL.warm][i % 3], size: 0.40 }], cabin, 23);
    cabins.push(cabin);
  }
  kit.torus(wheel, m.gold, 0, 0, 0.49, 0.55, 0.11, 14, 3);
  star(kit, wheel, m.cross, 0, 0, 0.54, 0.49, 0.055);
  lights.push({ p: [0, 0, 0.66], c: PAL.gold, size: 0.93 });
  led.leds(lights, wheel, 23);
  const hitDisc = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.8, R + 0.8, 2.8, 20), new THREE.MeshBasicMaterial({ visible: false }));
  hitDisc.rotation.x = Math.PI / 2;
  g.add(hitDisc);
  const ferris = { g, hitDisc, angle: 0, boost: 0, waveT: -10, trigger(t) { this.boost = 0.58; this.waveT = t; } };
  const chaseCols = [new THREE.Color(0xffc966), new THREE.Color(0x7be0ff), new THREE.Color(0xff6b8b), new THREE.Color(0x98ffba)];
  const baseCols = cabinPalette.map((c) => new THREE.Color(c));
  const tmpC = new THREE.Color();
  const update = (t, dt) => {
    ferris.boost *= Math.exp(-0.55 * dt);
    ferris.angle += dt * (0.089 + ferris.boost);
    wheel.rotation.z = ferris.angle;
    for (const cabin of cabins) cabin.rotation.z = -wheel.rotation.z;
    const wk = t - ferris.waveT;
    const active = wk >= 0 && wk < 4.2;
    for (let i = 0; i < 16; i++) {
      const mat = cabinGlass[i];
      if (!active) { mat.emissive.copy(baseCols[i % 3]); mat.emissiveIntensity = 1.15; continue; }
      const phase = ((wk * 1.45 - i / 16) % 1 + 1) % 1;
      const pulse = Math.exp(-Math.pow((phase - 0.15) * 6.5, 2)) * (1 - smooth(3.0, 4.2, wk));
      tmpC.copy(baseCols[i % 3]).lerp(chaseCols[i % 4], clamp(pulse * 0.9));
      mat.emissive.copy(tmpC);
      mat.emissiveIntensity = 1.15 + pulse * 1.15;
    }
  };
  return { ferris, update };
}

function buildCastle(scene, kit, m, led) {
  const g = kit.group(scene, 28, 12.5, -78, -0.35);
  g.name = 'Hilltop fairytale castle';
  const castleStone = kit.mat(0x2a2c47);
  const battlements = kit.mat(0x41455e);
  const roofs = kit.mat(0x23243c);
  const lights = [];
  kit.ball(g, kit.mat(0x272d49), 0, -1.05, 0, 10.1, 2.0, 5.1, 9, 4);
  kit.ball(g, kit.mat(0x8a9dbd), 0, -0.47, -0.13, 9.3, 1.03, 4.67, 9, 4);
  kit.box(g, castleStone, -0.1, 2.28, -0.49, 12.6, 4.54, 4.58);
  roof(kit, g, { slate: roofs, snow: kit.mat(0x7182a4), fascia: battlements }, {
    y: 4.48, z: -0.54, width: 12.9, depth: 4.89, rise: 2.08, seed: 27, slices: 5,
  });
  for (let i = -8; i <= 8; i++) {
    const x = i * 0.71;
    kit.box(g, battlements, x, 4.2, 1.82, 0.41, 0.51 + (i % 3 === 0 ? 0.15 : 0), 0.41);
    if (i % 2 === 0) {
      kit.plane(g, m.distantGlass, x, 2.73, 1.813, 0.22, 0.64);
      lights.push({ p: [x, 2.76, 1.86], c: PAL.warm, size: 0.34 });
    }
  }
  const turrets = [[-7.68, 0.40, 5.31, 1.17], [-5.10, 1.59, 6.82, 1.30], [-2.90, -1.96, 8.17, 1.10],
    [0.33, 0.39, 9.96, 1.28], [2.71, -2.51, 7.71, 0.97], [4.58, 1.35, 6.98, 1.29],
    [7.15, -0.49, 5.83, 1.16], [8.63, -1.08, 4.53, 0.88]];
  for (const [x, z, h, r] of turrets) {
    kit.cylinder(g, castleStone, x, h / 2, z, r * 0.91, r, h, 7, true);
    kit.cylinder(g, battlements, x, h - 0.13, z, r * 1.07, r * 1.07, 0.33, 7, true);
    kit.lathe(g, roofs, x, h, z, [[0, 0], [r * 1.18, 0], [r * 1.16, 0.11], [0.71 * r, r * 0.76],
      [0.43 * r, r * 1.62], [0, r * 2.66]], 6);
    kit.cylinder(g, battlements, x, h + r * 2.58, z, 0.065, 0.071, r * 0.65, 4, true);
    if (h > 7) star(kit, g, m.brass, x, h + r * 2.95, z, 0.23, 0.05, 4);
    for (const y of [h * 0.49, h * 0.76]) {
      kit.plane(g, m.distantGlass, x, y, z + r * 0.97, 0.23, 0.61);
      lights.push({ p: [x, y + 0.03, z + r * 0.98], c: PAL.gold, size: 0.37 });
    }
  }
  led.leds(lights, g, 34);
  const hitBox = new THREE.Mesh(new THREE.BoxGeometry(22, 16, 12), new THREE.MeshBasicMaterial({ visible: false }));
  hitBox.position.set(0, 6.0, 0);
  g.add(hitBox);
  return { g, hitBox, worldPos: new THREE.Vector3(28, 25, -78) };
}

export function buildArchitecture(scene, textures, ledSys) {
  const kit = createModelKit();
  const root = kit.group(scene);
  root.name = 'Christmas village architecture';
  const m = {
    snow: kit.mat(0xe0e9f6), ice: kit.mat(0xb4d2f1, 'ice'), slate: kit.mat(0x222834, 'paint'),
    stone: kit.mat(0x665e65), stoneShade: kit.mat(0x413c43), stoneEdge: kit.mat(0x8c7c77),
    oak: kit.mat(0x64412a), fascia: kit.mat(0x392219), dark: kit.mat(0x1e151a), plaster: kit.mat(0xb69d77),
    green: kit.mat(0x133723), pineTip: new THREE.MeshStandardMaterial({ color: 0x315b38, roughness: 0.86, side: THREE.DoubleSide }),
    gold: kit.mat(0xe5b759, 'metal'), brass: kit.mat(0xb88a46, 'metal'), copper: kit.mat(0xc5753a, 'metal'),
    iron: kit.mat(0x25252b, 'metal'), charcoal: kit.mat(0x282329), red: kit.mat(0xa51629, 'paint'),
    wine: kit.mat(0x571421, 'paint'), cream: kit.mat(0xf2ddba, 'paint'), canopyGold: kit.mat(0xe3bd73, 'paint'),
    skin: kit.mat(0xe6a681, 'paint'), rouge: kit.mat(0x992e38, 'paint'),
    porcelain: kit.mat(0xc5b2a1, 'paint'), caramel: kit.mat(0xa96f44, 'paint'),
    timber: [0x42231c, 0x332620, 0x24352c, 0x785033, 0x442d26, 0x322940].map((color) => kit.mat(color)),
    chalet: texturedGlow(textures.chalet, 0xffb454, 0.35),
    clock: texturedGlow(textures.clock, 0xffdda4, 0.88, 0.68),
    rose: texturedGlow(textures.rose, 0xffefe0, 0.92, 0.62),
    lancet: texturedGlow(textures.lancet, 0xffead1, 0.89, 0.66),
    market: texturedGlow(textures.market, 0xffce91, 0.90),
    cross: glowMaterial(0xffbf57, 1.35), warmGlass: glowMaterial(0xffbd6c, 1.04),
    distantGlass: glowMaterial(0xffba64, 1.32), kettleGlow: glowMaterial(0xf0873d, 0.80), ember: glowMaterial(0xff791b, 1.35),
  };
  const pickables = [];
  const pools = [];
  const church = buildCathedral(root, kit, m, ledSys, pools);
  const stalls = buildStalls(root, kit, m, ledSys, pools);
  const entrance = buildEntrance(root, kit, m, ledSys, pools);
  const hearths = [-7.4, 7.4].map((x, index) => buildBrazier(root, kit, m, ledSys, pools, x, index));
  bench(root, kit, m, -9.6, 0.58);
  bench(root, kit, m, 9.6, -0.58);
  const carousel = buildCarousel(root, kit, m, ledSys, pools);
  const wheelSys = buildFerrisWheel(root, kit, m, ledSys);
  buildChalets(root, kit, m, ledSys, pools);
  const castle = buildCastle(root, kit, m, ledSys);
  kit.bake(root);

  const { cathedral } = church;
  const { ferris } = wheelSys;
  const { soldiers: nutcrackers } = entrance;
  const braziers = hearths.map(({ brazier }) => brazier);
  kit.pick(cathedral.g, 'cathedral', cathedral, pickables);
  kit.pick(carousel.g, 'carousel', carousel, pickables);
  ferris.hitDisc.userData.ferris = ferris; pickables.push(ferris.hitDisc);
  castle.hitBox.userData.castle = castle; pickables.push(castle.hitBox);
  for (const stall of stalls) kit.pick(stall.g, 'stall', stall, pickables);
  for (const nc of nutcrackers) kit.pick(nc.g, 'nutcracker', nc, pickables);
  for (const brazier of braziers) kit.pick(brazier.g, 'brazier', brazier, pickables);

  function update(t, dt, S, pixel, waveBoost = 0) {
    ledSys.update(t, S, pixel);
    const intro = S?.intro ?? I.full + 3;
    const running = smooth(I.village, I.village + 1.5, intro);
    m.chalet.emissiveIntensity = mix(0.35, 0.84, running) + waveBoost * 0.42;
    m.clock.emissiveIntensity = mix(0.55, 0.78, running) + waveBoost * 0.25;
    m.rose.emissiveIntensity = mix(0.70, 0.96, running) + waveBoost * 0.30;
    m.lancet.emissiveIntensity = mix(0.72, 0.98, running) + waveBoost * 0.26;
    m.market.emissiveIntensity = mix(0.75, 1.02, running) + waveBoost * 0.22;
    m.warmGlass.emissiveIntensity = mix(0.68, 0.96, running) + waveBoost * 0.35;
    carousel.boost *= Math.exp(-0.71 * dt);
    carousel.spin.rotation.y += dt * (carousel.speed * mix(0.24, 1, running) + carousel.boost);
    for (const { m: horse, ph } of carousel.horses) horse.position.y = 1.53 + 0.215 * Math.sin(t * 2.55 + 2 * ph);
    church.update(t, running);
    entrance.update(t);
    for (const fire of hearths) fire.update(t);
    wheelSys.update(t, dt);
  }

  return { update, pickables, pools, carousel, cathedral, braziers, nutcrackers, ferris, castle };
}
