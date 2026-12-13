import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLSL_COMMON, I, clamp, damp, mix, mulberry32, smooth } from './util.js';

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
uniform float uTime, uPixel, uWave, uBoost, uGain;
varying vec3 vColor;
varying float vIntensity;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float on = smoothstep(aP.z, aP.z + 2.5, uWave);
  float twinkle = 0.79 + 0.21 * sin(uTime * 2.4 + aP.x * 6.283185);
  float chase = 0.30 + 0.92 * safePow(0.5 + 0.5 * sin(uTime * 3.8 - aP.x * 18.849556), 5.0);
  vIntensity = on * mix(twinkle, chase, step(0.5, aP.w)) * (1.0 + uBoost) * uGain;
  vColor = color;
  gl_PointSize = clamp(aP.y / (max(-mv.z, 0.1) * max(uPixel, 0.00001)), 1.6, 56.0);
  gl_Position = vIntensity < 0.002 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
}`;
const LED_FRAG = /* glsl */`
varying vec3 vColor;
varying float vIntensity;
void main() {
  float r = 2.0 * length(gl_PointCoord - 0.5);
  if (r >= 1.0) discard;
  float core = 1.0 - smoothstep(0.03, 0.28, r);
  float halo = exp(-5.6 * r * r) * (1.0 - smoothstep(0.58, 1.0, r));
  vec3 spectral = mix(vColor, vec3(1.0, 0.97, 0.90), 0.22 * core);
  gl_FragColor = vec4(clamp(spectral * (2.75 * core + 0.42 * halo) * vIntensity, 0.0, 2.3), 1.0);
}`;

export function createLedSystem() {
  const rnd = mulberry32(38341);
  const ledU = { uTime: { value: 0 }, uPixel: { value: 0.001 }, uWave: { value: -10 }, uBoost: { value: 0 }, uGain: { value: 1.0 } };
  const material = new THREE.ShaderMaterial({
    uniforms: ledU, vertexShader: LED_VERT, fragmentShader: LED_FRAG,
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const world = new THREE.Vector3();

  function leds(list, parent, worldDist, opts = null) {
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
    let mat = material;
    let uGain = ledU.uGain;
    if (opts && typeof opts.gain === 'number') {
      uGain = { value: opts.gain };
      mat = new THREE.ShaderMaterial({
        uniforms: { uTime: ledU.uTime, uPixel: ledU.uPixel, uWave: ledU.uWave, uBoost: ledU.uBoost, uGain },
        vertexShader: LED_VERT, fragmentShader: LED_FRAG,
        vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      });
    }
    const points = new THREE.Points(geometry, mat);
    points.userData.uGain = uGain;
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
  gl_FragColor = vec4(clamp(uTint, 0.0, 2.3), clamp(mix(cloud, spark, uSpark) * edge * vAlpha * uOpacity, 0.0, 1.0));
}`;

// Shared bounded particle pool. Positions are local to the parent at emission.
export function createParticlePool(parent, ledU, {
  count, tint, seed, opacity = 1, acceleration = 0, drift = 0.08, spark = false, loop = false, blending = null,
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
    blending: blending ?? (spark ? THREE.AdditiveBlending : THREE.NormalBlending),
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

  return { emit, flush, uOpacity: points.material.uniforms.uOpacity };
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

  function getBatchMaterial(material) {
    return batchFor.get(material) ?? material;
  }

  function noShadow(obj) {
    if (!obj) return obj;
    if (obj.isMesh) {
      obj.castShadow = false;
      obj.userData.noCastShadow = true;
    } else if (obj.traverse) {
      obj.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = false;
          child.userData.noCastShadow = true;
        }
      });
    }
    return obj;
  }

  function flatten(detail, targetParent = null) {
    const parent = detail.parent;
    const dst = targetParent ?? parent;
    if (!dst) return;
    if (dst === parent) {
      detail.updateMatrix();
      for (const child of [...detail.children]) {
        child.applyMatrix4(detail.matrix);
        dst.add(child);
      }
    } else {
      detail.updateWorldMatrix(true, false);
      dst.updateWorldMatrix(true, false);
      const rel = new THREE.Matrix4().copy(dst.matrixWorld).invert().multiply(detail.matrixWorld);
      for (const child of [...detail.children]) {
        child.applyMatrix4(rel);
        dst.add(child);
      }
    }
    if (parent) parent.remove(detail);
  }

  function flattenStaticMeshes(sourceGroup, targetParent) {
    if (!sourceGroup || !targetParent) return;
    const isDirectParent = sourceGroup.parent === targetParent;
    let rel;
    if (isDirectParent) {
      sourceGroup.updateMatrix();
      rel = sourceGroup.matrix;
    } else {
      sourceGroup.updateWorldMatrix(true, false);
      targetParent.updateWorldMatrix(true, false);
      rel = new THREE.Matrix4().copy(targetParent.matrixWorld).invert().multiply(sourceGroup.matrixWorld);
    }
    for (const child of [...sourceGroup.children]) {
      if (!child.isMesh || child.isInstancedMesh || child.material?.isShaderMaterial || child.material?.visible === false || child.userData?.keepLocal) continue;
      child.applyMatrix4(rel);
      targetParent.add(child);
    }
  }

  function bake(root) {
    const buckets = new Map();
    root.children.forEach((object) => {
      if (object.isGroup) bake(object);
      if (!object.isMesh || object.isInstancedMesh || object.material.isShaderMaterial || object.material.visible === false) return;
      const material = batchFor.get(object.material) ?? object.material;
      if (!buckets.has(material)) buckets.set(material, []);
      buckets.get(material).push(object);
    });
    for (const [material, parts] of buckets) {
      if (parts.length < 2) continue;
      const allNoShadow = parts.every((p) => p.userData?.noCastShadow);
      const geometries = parts.map((part) => {
        part.updateMatrix();
        const geometry = part.geometry.clone().applyMatrix4(part.matrix);
        const count = geometry.attributes.position.count;
        if (!geometry.index) geometry.setIndex(Array.from({ length: count }, (_, i) => i));
        if (!geometry.attributes.normal) geometry.computeVertexNormals();
        if (!geometry.attributes.uv) geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
        for (const attr of Object.keys(geometry.attributes)) {
          if (attr !== 'position' && attr !== 'normal' && attr !== 'uv' && attr !== 'color') {
            geometry.deleteAttribute(attr);
          }
        }
        if (batchFor.has(part.material)) {
          const colors = new Float32Array(count * 3);
          const { r, g, b } = part.material.color;
          for (let i = 0; i < colors.length; i += 3) {
            colors[i] = r;
            colors[i + 1] = g;
            colors[i + 2] = b;
          }
          geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        } else if (geometry.attributes.color) {
          geometry.deleteAttribute('color');
        }
        return geometry;
      });
      const merged = mergeGeometries(geometries);
      for (const g of geometries) g.dispose();
      if (merged) {
        root.remove(...parts);
        const baked = mesh(root, merged, material);
        if (allNoShadow) {
          baked.castShadow = false;
          baked.userData.noCastShadow = true;
        }
      }
    }
  }

  return {
    mat, mesh, group, box, ball, cylinder, lathe, plane, bar, rod, tube, torus, pick, bake,
    getBatchMaterial, noShadow, flatten, flattenStaticMeshes,
  };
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

const LANTERN_CORE_MAT = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.3, 1.68, 0.78) });

export function makeLantern(kit, parent, x, y, z, size, metal, glass, snow = null) {
  const g = kit.group(parent, x, y, z);
  g.scale.setScalar(size);
  kit.cylinder(g, metal, 0, -0.18, 0, 0.143, 0.095, 0.085, 6, true);
  kit.cylinder(g, glass, 0, -0.005, 0, 0.162, 0.116, 0.285, 6, true);
  // Crisp glowing candle wick / bulb core inside the glass chamber + dark metal mullions
  kit.ball(g, LANTERN_CORE_MAT, 0, -0.025, 0, 0.044, 0.072, 0.044, 6, 4);
  for (let i = 0; i < 6; i++) {
    const a = TAU * i / 6;
    const anchor = (r, h) => [Math.sin(a) * r, h, Math.cos(a) * r];
    kit.rod(g, metal, anchor(0.123, -0.15), anchor(0.179, 0.14), 0.015, 0.014, 3, true);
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

// Fold a rigid, single-level detail into its owner's material batches.
function flattenDetail(detail) {
  const parent = detail.parent;
  detail.updateMatrix();
  for (const child of [...detail.children]) {
    child.applyMatrix4(detail.matrix);
    parent.add(child);
  }
  parent.remove(detail);
}

function lancet(kit, parent, m, x, y, z, yaw, width, height) {
  const g = kit.group(parent, x, y, z, yaw);
  const glass = new THREE.ShapeGeometry(shapeOf(archOutline(width, height)));
  const uv = glass.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / width + 0.5, uv.getY(i) / height);
  kit.mesh(g, glass, m.lancet, 0, 0, 0.018);
  archLining(kit, g, m.stoneEdge, width, height, 0.128, 0.008, 0.15);
  kit.box(g, m.stoneEdge, 0, -0.05, 0.12, width + 0.34, 0.115, 0.28);
  // Follow the reveal outside the glazing, including the pointed shoulders.
  const bead = archOutline(width + 0.112, height + 0.074).map(([u,v]) => [u,v,0.17]);
  for (let i = 1; i < bead.length; i++) kit.rod(g,m.gold,bead[i-1],bead[i],0.019,0.019,5);
  if (height > 3) {
    for (const side of [-1,1]) {
      const u = side * (width/2 + 0.08);
      kit.cylinder(g,m.stoneEdge,u,1.03,0.166,0.049,0.056,2.06,6);
      kit.lathe(g,m.gold,u,2.02,0.166,[[0.055,0],[0.084,0.05],[0.085,0.087],[0.048,0.11]],6);
    }
    star(kit,g,m.gold,0,height+0.12,0.17,0.096,0.033,4);
  }
  flattenDetail(g);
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

function halfArchOutline(halfW, height, side) {
  const leafW = halfW - 0.012;
  const leafH = height - 0.02;
  const shoulder = leafH * 0.57;
  const pts = [[0, 0], [0, shoulder]];
  const steps = 4;
  for (let i = 1; i < steps; i++) {
    const f = i / steps;
    const x = Math.min(leafW, halfW * f * f);
    const y = shoulder + (leafH - shoulder) * f;
    pts.push([x, y]);
  }
  pts.push([leafW, leafH], [leafW, 0]);
  return side < 0 ? pts : pts.slice().reverse().map(([x, y]) => [-x, y]);
}

function buildCathedral(scene, kit, m, led, pools) {
  const g = kit.group(scene, -18.5, 0, -21.5, 0.60);
  g.name = 'Royal Palace Gothic Chapel';
  const lights = [];
  const wallX = 3.16;
  const wallT = 0.34;
  const front = 3.64;
  const back = -4.84;
  const midZ = (front + back) * 0.5;
  const naveD = front - back;
  const eave = 5.6;
  const ridge = 3.53;
  const portalY = 0.30;
  const portalW = 2.48;
  const portalH = 3.55;

  // Hollow Gothic masonry nave shell (left, right, rear apse + gable, open pointed-arch front portal wall + gable)
  kit.box(g, m.stone, -(wallX - wallT * 0.5), eave * 0.5, midZ, wallT, eave, naveD);
  kit.box(g, m.stone, +(wallX - wallT * 0.5), eave * 0.5, midZ, wallT, eave, naveD);
  kit.box(g, m.stone, 0, eave * 0.5, back + wallT * 0.5, wallX * 2 - wallT * 2, eave, wallT);
  extrude(kit, g, m.stone, shapeOf([[-wallX, 0], [0, ridge], [wallX, 0]]), 0, eave, back, wallT);

  const frontWallShape = shapeOf([
    [-(wallX - wallT), 0],
    [+(wallX - wallT), 0],
    [+(wallX - wallT), eave],
    [-(wallX - wallT), eave],
  ]);
  frontWallShape.holes.push(shapeOf(archOutline(portalW, portalH).map(([x, y]) => [x, y + portalY])));
  extrude(kit, g, m.stone, frontWallShape, 0, 0, front - wallT, wallT);
  extrude(kit, g, m.stone, shapeOf([[-wallX, 0], [0, ridge], [wallX, 0]]), 0, eave, front - wallT, wallT + 0.09);

  // Hollow exterior base plinth strips (preserving outer silhouette while keeping nave floor & doorway flush and open)
  kit.box(g, m.stoneEdge, -3.19, 0.24, midZ, 0.37, 0.42, 8.79);
  kit.box(g, m.stoneEdge, +3.19, 0.24, midZ, 0.37, 0.42, 8.79);
  kit.box(g, m.stoneEdge, 0, 0.24, -4.83, 6.75, 0.42, 0.33);
  kit.box(g, m.stoneEdge, -2.35, 0.24, 3.64, 2.05, 0.42, 0.31);
  kit.box(g, m.stoneEdge, +2.35, 0.24, 3.64, 2.05, 0.42, 0.31);

  // Hollow exterior eave cornice ring (so interior groin-vault rises cleanly into the pitched roof cavity)
  kit.box(g, m.stoneEdge, -3.12, eave - 0.14, midZ, 0.30, 0.19, 8.67);
  kit.box(g, m.stoneEdge, +3.12, eave - 0.14, midZ, 0.30, 0.19, 8.67);
  kit.box(g, m.stoneEdge, 0, eave - 0.14, -4.78, 6.54, 0.19, 0.31);
  kit.box(g, m.stoneEdge, 0, eave - 0.14, 3.58, 6.54, 0.19, 0.31);

  roof(kit, g, m, { y: eave + 0.09, z: -0.6, width: 7.05, depth: 9.64, rise: ridge + 0.12, seed: 29, slices: 9 });
  // Imperial-harmonized snow-trimmed Gothic nave roof ridge cresting & front/rear gable snow coping
  const ridgeTopY = eave + 0.09 + ridge + 0.12;
  kit.rod(g, m.snow, [0, ridgeTopY + 0.19, -5.42], [0, ridgeTopY + 0.19, 4.24], 0.19, 0.19, 6);
  kit.box(g, m.gold, 0, ridgeTopY + 0.33, -0.59, 0.075, 0.12, 9.48);
  for (let zi = -4.6; zi <= 3.5; zi += 1.35) {
    kit.ball(g, m.gold, 0, ridgeTopY + 0.45, zi, 0.068, 0.11, 0.068, 5, 4);
  }
  for (const gz of [-5.36, 4.24]) {
    for (const side of [-1, 1]) {
      kit.rod(g, m.snow, [0, ridgeTopY + 0.17, gz], [side * 3.58, eave + 0.20, gz], 0.125, 0.11, 5);
    }
    kit.ball(g, m.snow, 0, ridgeTopY + 0.24, gz, 0.20, 0.12, 0.18, 6, 4);
  }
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
    // Graceful Gothic flying-buttress outer pinnacle piers & double curved stone arches
    // (left flank has 3 full nave bays; right flank uses rear 2 bays cleanly clear of the bell tower)
    const flyingBays = s < 0 ? [-4.18, -1.98, 0.82] : [-4.18, -1.98];
    const outerX = s * (wallX + 1.18);
    for (const z of flyingBays) {
      // Stepped outer stone pier & Gothic pinnacle turret
      kit.box(g, m.stoneEdge, outerX, 0.39, z, 0.70, 0.78, 0.70);
      kit.box(g, m.stone, outerX, 2.28, z, 0.50, 3.16, 0.50);
      kit.box(g, m.stoneEdge, outerX, 2.42, z, 0.60, 0.16, 0.60);
      kit.box(g, m.stoneEdge, outerX, 3.94, z, 0.62, 0.24, 0.62);
      kit.box(g, m.stoneShade, outerX, 4.34, z, 0.40, 0.56, 0.40);
      const pinSpire = kit.cylinder(g, m.stoneEdge, outerX, 5.06, z, 0.0, 0.31, 0.92, 4);
      pinSpire.rotation.y = Math.PI / 4;
      const pinSnow = kit.cylinder(g, m.snow, outerX, 5.30, z, 0.0, 0.19, 0.46, 4);
      pinSnow.rotation.y = Math.PI / 4;
      kit.ball(g, m.gold, outerX, 5.56, z, 0.055, 0.072, 0.055, 6, 4);

      // Upper graceful quadrant flying-buttress arch + snow ridge cap
      const upperCurve = spline([
        [outerX - s * 0.18, 3.66, z],
        [s * (wallX + 0.78), 4.46, z],
        [s * (wallX + 0.42), 5.02, z],
        [x + s * 0.04, 5.30, z],
      ]);
      kit.tube(g, m.stoneEdge, upperCurve, 0.135, 10, 4);
      const upperSnowCurve = spline([
        [outerX - s * 0.18, 3.79, z],
        [s * (wallX + 0.78), 4.59, z],
        [s * (wallX + 0.42), 5.14, z],
        [x + s * 0.06, 5.41, z],
      ]);
      kit.tube(g, m.snow, upperSnowCurve, 0.068, 8, 4);
      kit.box(g,m.snow,outerX,4.066,z,0.65,0.074,0.65);
      for (const side of [-1,1]) {
        kit.ball(g,m.snow,outerX+0.09*side,4.044,z+side*0.293,0.205,0.084,0.067);
        const drift = upperSnowCurve.getPointAt(side === 1 ? 0.47 : 0.72);
        kit.ball(g,m.snow,drift.x,drift.y,z,0.097,0.086,0.151);
      }

      // Lower secondary flying arch + slender Gothic tracery colonnettes bridging the spandrel
      const lowerCurve = spline([
        [outerX - s * 0.18, 2.38, z],
        [s * (wallX + 0.76), 3.16, z],
        [s * (wallX + 0.40), 3.68, z],
        [x + s * 0.06, 3.94, z],
      ]);
      kit.tube(g, m.stone, lowerCurve, 0.115, 9, 4);
      for (const f of [0.32, 0.64]) {
        const pLo = lowerCurve.getPointAt(f);
        const pHi = upperCurve.getPointAt(f);
        kit.rod(g, m.stoneEdge, [pLo.x, pLo.y, z], [pHi.x, pHi.y, z], 0.044, 0.040, 5);
      }
    }
    for (const z of [-3.08, -0.55, 2.12]) lancet(kit, g, m, x, 1.17, z, s * Math.PI / 2, 1.05, 3.62);
    lancet(kit, g, m, s * 2.38, 1.16, front, 0, 0.72, 3.82);
    kit.box(g, m.stoneEdge, s * 2.97, 2.62, front + 0.13, 0.30, 4.72, 0.38);
    kit.box(g, m.gold, s * 2.97, 4.94, front + 0.13, 0.36, 0.12, 0.44);
    // Crocketed pinnacles spring from the front pilasters, clear of the clock.
    const px = s*2.97, pz = front+0.32;
    kit.box(g,m.stone,px,5.52,pz,0.34,1.08,0.41);
    kit.box(g,m.stoneEdge,px,6.04,pz,0.49,0.14,0.51);
    kit.box(g,m.snow,px,6.13,pz,0.51,0.065,0.53);
    kit.cylinder(g,m.stoneEdge,px,6.92,pz,0.021,0.302,1.59,8);
    for (const d of [-1,1]) {
      kit.rod(g,m.gold,[px+d*0.128,5.06,pz+0.21],[px+d*0.128,5.72,pz+0.21],0.021);
      kit.rod(g,m.gold,[px+d*0.128,5.72,pz+0.21],[px,5.93,pz+0.21],0.021);
      for (let i=0; i<4; i++) {
        const y = 6.32+i*0.31, r = 0.255-0.055*i;
        kit.rod(g,m.stoneEdge,[px+d*r,y,pz],[px+d*(r+0.074),y+0.139,pz],0.071,0.015);
      }
    }
    kit.ball(g,m.gold,px,7.74,pz,0.072,0.115,0.072);
    lights.push({p:[px,7.77,pz+0.08],c:PAL.gold,size:0.19});
    kit.box(g, m.stone, s * 2.97, 0.61, front + 0.20, 0.53, 0.82, 0.53);
    // Warm gilded brass chapel portal bracket lanterns flanking the openable oak doors
    kit.bar(g, m.brass, [s * 1.72, 2.54, front + 0.06], [s * 1.72, 2.54, front + 0.38], 0.032, 0.032);
    flattenDetail(makeLantern(kit, g, s * 1.72, 2.36, front + 0.38, 0.72, m.gold, m.warmGlass, m.snow));
    lights.push({ p: [s * 1.72, 2.38, front + 0.48], c: PAL.warm, size: 0.26 });
    const end = [s * 3.48, eave + 0.11, 4.40];
    sampleLights(lights, line(end, [0, eave + ridge + 0.23, 4.40]), 0.26, [PAL.warm, PAL.gold], 0.19);
    icicles(kit, g, m.ice, [s * 3.53, eave + 0.075, -5.31], [s * 3.53, eave + 0.075, 4.24], 18, s + 34, 0.55);
  }
  for (let row = 0; row < 4; row++) {
    for (const s of [-1, 1]) {
      kit.box(g, row % 2 ? m.stoneEdge : m.stone, s * 2.32, 0.34 + row * 0.15, front + 0.027,
        0.95 - 0.10 * (row % 2), 0.025, 0.042);
    }
  }

  // Open Gothic pointed portal archway with triple stone moldings + twin animated outward-swinging oak doors
  const portalFrame = kit.group(g, 0, portalY, front);
  archLining(kit, portalFrame, m.stoneShade, portalW + 0.02, portalH + 0.015, 0.15, 0.01, 0.22);
  archLining(kit, portalFrame, m.stoneEdge, portalW + 0.24, portalH + 0.17, 0.10, 0.09, 0.19);
  archLining(kit, portalFrame, m.stone, portalW + 0.42, portalH + 0.31, 0.11, 0.02, 0.20);
  flattenDetail(portalFrame);
  const portal = kit.group(g, 0, portalY, front);

  const halfPortal = portalW * 0.5;
  const leafW = halfPortal - 0.012;
  const makeDoorLeaf = (side) => {
    const hinge = kit.group(portal, side * halfPortal, 0, 0.04);
    const dir = -side; // left leaf (side=-1) extends +X, right leaf (side=+1) extends -X
    extrude(kit, hinge, m.oak, shapeOf(halfArchOutline(halfPortal, portalH, side)), 0, 0, -0.042, 0.084);
    // Carved vertical oak plank grooves, iron hinge straps, brass bosses & gilded pull rings on both faces
    for (let k = 1; k <= 4; k++) {
      const px = dir * (k * leafW / 5);
      const plankH = k <= 2 ? 2.05 : (k === 3 ? 2.48 : 2.92);
      kit.box(hinge, m.dark, px, plankH * 0.5 + 0.04, 0.046, 0.020, plankH, 0.012);
      kit.box(hinge, m.dark, px, plankH * 0.5 + 0.04, -0.046, 0.020, plankH, 0.012);
    }
    kit.box(hinge, m.dark, dir * (leafW - 0.022), (portalH - 0.06) * 0.5, 0, 0.042, portalH - 0.06, 0.092);
    for (const sy of [0.58, 1.38, 2.02]) {
      const strapW = sy > 1.8 ? leafW * 0.68 : leafW * 0.78;
      for (const faceZ of [0.052, -0.052]) {
        kit.box(hinge, m.iron, dir * (strapW * 0.5 + 0.04), sy, faceZ, strapW, 0.052, 0.018);
        kit.ball(hinge, m.gold, dir * (strapW + 0.02), sy, faceZ + Math.sign(faceZ) * 0.014, 0.036, 0.032, 0.022, 6, 3);
        kit.ball(hinge, m.gold, dir * (strapW * 0.45 + 0.04), sy, faceZ + Math.sign(faceZ) * 0.012, 0.024, 0.024, 0.018, 5, 3);
      }
    }
    for (const faceZ of [0.058, -0.058]) {
      kit.ball(hinge, m.iron, dir * (leafW - 0.22), 1.36, faceZ, 0.062, 0.062, 0.018, 8, 4);
      kit.torus(hinge, m.gold, dir * (leafW - 0.22), 1.29, faceZ + Math.sign(faceZ) * 0.014, 0.076, 0.017, 12, 4);
    }
    return hinge;
  };
  const doorLeft = makeDoorLeaf(-1);
  const doorRight = makeDoorLeaf(1);
  kit.noShadow(doorLeft);
  kit.noShadow(doorRight);

  // Subtle click hit box over the oak portal for entering the 4th interior ('chapel')
  const portalHit = new THREE.Mesh(
    new THREE.BoxGeometry(portalW + 0.14, portalH + 0.06, 0.28),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  portalHit.name = 'ChapelPortalHit';
  portalHit.position.set(0, portalY + portalH * 0.5, front + 0.14);
  g.add(portalHit);

  for (let i = 0; i < 3; i++) {
    kit.box(g, i === 2 ? m.stoneEdge : m.stone, 0, 0.052 + i * 0.094, front + 0.68 - 0.16 * i,
      3.32 - 0.22 * i, 0.103, 1.04 - 0.09 * i);
  }
  wreath(kit, g, m, 0, 4.08, front + 0.28, 0.22, lights);

  const roseY = 6.03;
  const roseZ = front + 0.15;
  const radius = 1.37;
  kit.mesh(g, new THREE.CircleGeometry(radius, 32), m.rose, 0, roseY, roseZ);
  kit.torus(g, m.stoneShade, 0, roseY, roseZ + 0.045, 1.51, 0.14, 28, 4);
  kit.torus(g, m.stoneEdge, 0, roseY, roseZ + 0.109, 1.59, 0.05, 26, 3);
  kit.torus(g, m.gold, 0, roseY, roseZ + 0.132, 1.45, 0.034, 28, 4);
  kit.torus(g, m.dark, 0, roseY, roseZ + 0.085, 1.385, 0.034, 26, 3);
  for (let i = 0; i < 12; i++) {
    const a = TAU * i / 12;
    const ornament = kit.box(g, m.stoneEdge, Math.sin(a) * 1.52, roseY + Math.cos(a) * 1.52,
      roseZ + 0.18, 0.105, 0.29, 0.105);
    ornament.rotation.z = -a;
    const u = a+Math.PI/12;
    const petal = (r,offset) => [r*Math.sin(u+offset),roseY+r*Math.cos(u+offset),roseZ+0.194];
    kit.tube(g,m.gold,spline([petal(1.49,-0.213),petal(1.565,-0.108),petal(1.694,0),
      petal(1.565,0.108),petal(1.49,0.213)]),0.022,10,4);
    kit.ball(g,m.gold,...petal(1.554,0),0.048);
    kit.ball(g,m.gold,Math.sin(a)*1.52,roseY+Math.cos(a)*1.52,roseZ+0.24,0.05);
  }
  kit.torus(g, m.stoneEdge, 0, 8.09, front + 0.11, 0.22, 0.047, 14, 4);
  star(kit, g, m.warmGlass, 0, 8.09, front + 0.105, 0.154, 0.035);

  const tower = kit.group(g, 4.07, 0, 0.93);
  const shaft = 2.96;
  const edge = shaft / 2;
  // Keep bell tower strictly clear of the hollowed chapel interior (x_g <= 3.10 below roof line y = 6.2)
  const westClip = -0.97; // 4.07 - 0.97 = 3.10 (strictly outside inner nave wall at x = 2.82)
  const lowerShaftW = (shaft * 0.5 - 0.08) - westClip;
  kit.box(tower, m.stoneShade, (westClip + shaft * 0.5 - 0.08) * 0.5, 3.1, 0, lowerShaftW, 6.2, shaft - 0.16);
  kit.box(tower, m.stoneShade, 0, 8.2, 0, shaft - 0.16, 4.0, shaft - 0.16);
  const capY = [0.24, 5.44, 7.59, 10.12, 12.28];
  capY.forEach((y, i) => {
    if (y < 6.0) {
      const capR = (shaft + 0.2) * 0.5;
      const edgeR = (shaft + 0.37) * 0.5;
      kit.box(tower, m.stone, (westClip + capR) * 0.5, y, 0, capR - westClip, i ? 0.28 : 0.47, shaft + 0.20);
      kit.box(tower, m.stoneEdge, (westClip + edgeR) * 0.5, y + 0.16, 0, edgeR - westClip, 0.115, shaft + 0.37);
      if (i > 0) kit.box(tower, m.snow, (westClip + edgeR) * 0.5, y + 0.245, 0, edgeR - westClip + 0.04, 0.065, shaft + 0.40);
    } else {
      kit.box(tower, m.stone, 0, y, 0, shaft + 0.2, i ? 0.28 : 0.47, shaft + 0.20);
      kit.box(tower, m.stoneEdge, 0, y + 0.16, 0, shaft + 0.37, 0.115, shaft + 0.37);
      kit.box(tower, m.snow, 0, y + 0.245, 0, shaft + 0.41, 0.068, shaft + 0.41);
    }
  });
  for (const x of [-edge + 0.09, edge - 0.09]) for (const z of [-edge + 0.09, edge - 0.09]) {
    if (x < 0) {
      kit.box(tower, m.stone, x, 8.235, z, 0.38, 4.07, 0.38);
    } else {
      kit.box(tower, m.stone, x, 5.24, z, 0.38, 10.06, 0.38);
    }
    kit.box(tower, m.stoneEdge, x, 11.17, z, 0.40, 2.06, 0.40);
    for (const y of [2.48, 4.05, 6.46, 8.36, 9.45, 11.46]) {
      if (x < 0 && y < 6.0) continue;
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
  // Real gently rotating gilded Gothic clock hands (dark iron backing for crisp contrast + sculpted gilded spade tips)
  const hourHand = kit.group(tower, 0, clockY, edge + 0.056);
  extrude(kit, hourHand, m.iron, shapeOf([
    [-0.044, -0.14], [0.044, -0.14], [0.034, 0.30], [0.082, 0.39], [0, 0.54], [-0.082, 0.39], [-0.034, 0.30],
  ]), 0, 0, -0.008, 0.014);
  extrude(kit, hourHand, m.gold, shapeOf([
    [-0.028, -0.12], [0.028, -0.12], [0.022, 0.31], [0.058, 0.39], [0, 0.51], [-0.058, 0.39], [-0.022, 0.31],
  ]), 0, 0, 0.005, 0.014);
  kit.ball(hourHand, m.iron, 0, -0.125, 0.004, 0.052, 0.052, 0.016, 8, 4);

  const minuteHand = kit.group(tower, 0, clockY, edge + 0.080);
  extrude(kit, minuteHand, m.iron, shapeOf([
    [-0.036, -0.18], [0.036, -0.18], [0.024, 0.56], [0.064, 0.64], [0, 0.80], [-0.064, 0.64], [-0.024, 0.56],
  ]), 0, 0, -0.008, 0.014);
  extrude(kit, minuteHand, m.gold, shapeOf([
    [-0.021, -0.16], [0.021, -0.16], [0.015, 0.56], [0.042, 0.64], [0, 0.77], [-0.042, 0.64], [-0.015, 0.56],
  ]), 0, 0, 0.005, 0.014);
  kit.ball(minuteHand, m.gold, 0, -0.155, 0.008, 0.036, 0.036, 0.014, 7, 4);

  // Central gilded rosette boss capping the clock hands pivot
  const clockBoss = kit.cylinder(tower, m.brass, 0, clockY, edge + 0.092, 0.088, 0.102, 0.044, 12);
  clockBoss.rotation.x = Math.PI / 2;
  kit.ball(tower, m.gold, 0, clockY, edge + 0.114, 0.062, 0.062, 0.036, 8, 5);
  lancet(kit, tower, m, 0, 5.83, edge, 0, 0.72, 1.48);
  lancet(kit, tower, m, edge, 5.98, 0, Math.PI / 2, 0.82, 1.44);

  for (let side = 0; side < 4; side++) {
    const panel = kit.group(tower, 0, 10.22, 0, side * Math.PI / 2);
    const border = shapeOf([[-edge, 0], [edge, 0], [edge, 2.06], [-edge, 2.06]]);
    border.holes.push(shapeOf(archOutline(1.63, 1.89).map(([x, y]) => [x, y + 0.06])));
    extrude(kit, panel, m.stoneShade, border, 0, 0, edge - 0.22, 0.22);
    archLining(kit, panel, m.stoneEdge, 1.63, 1.89, 0.11, edge - 0.026, 0.135);
    kit.box(panel, m.gold, 0, 0.22, edge + 0.025, 1.66, 0.041, 0.073);
    flattenDetail(panel);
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
  for (let ri = 0; ri < 8; ri++) {
    const ra = ri * TAU / 8;
    kit.rod(tower, m.snow, [Math.cos(ra) * 1.72, 12.56, Math.sin(ra) * 1.72], [Math.cos(ra) * 0.46, 15.92, Math.sin(ra) * 0.46], 0.052, 0.032, 4, true);
  }
  kit.cylinder(tower, m.snow, 0, 12.41, 0, 1.73, 1.87, 0.15, 8);
  kit.box(tower, m.cross, 0, 17.82, 0, 0.107, 0.76, 0.107);
  kit.box(tower, m.cross, 0, 17.88, 0, 0.56, 0.112, 0.105);
  kit.box(tower, m.cross, 0, 17.88, 0, 0.108, 0.111, 0.56);
  // Flatten all static bell-tower stonework/slate/snow/clock/lancet meshes into main chapel group
  kit.flattenStaticMeshes(tower, g);
  kit.noShadow(hourHand);
  kit.noShadow(minuteHand);
  kit.noShadow(bell);
  for (const item of lights) if (item.dist === undefined) item.dist = 23;
  lights.push({ p: [tower.position.x, 17.89, tower.position.z + 0.16], c: PAL.gold, size: 0.75, dist: 25 });
  led.leds(lights, g);

  const sparks = createParticlePool(tower, led.ledU, {
    count: 96, tint: [3.9, 2.16, 0.57], seed: 683, acceleration: -1.4, spark: true,
  });
  const random = mulberry32(331);
  let lastDoorT = 0;
  let doorHoldUntil = -Infinity;
  let doorForcedOpen = false;
  let doorOpenFrac = 0;
  const applyDoorSwing = (frac) => {
    const angle = clamp(frac, 0, 1) * 1.82; // ~104 deg outward swing clears archway completely
    doorLeft.rotation.y = -angle;
    doorRight.rotation.y = angle;
  };
  const cathedral = {
    g, bell, portalHit, doorLeft, doorRight, pulse: -Infinity,
    get doorOpenFrac() { return doorOpenFrac; },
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
    openDoor(t = lastDoorT) {
      const now = Number.isFinite(t) ? t : lastDoorT;
      doorHoldUntil = Math.max(doorHoldUntil, now + 5.2);
    },
    setDoorOpen(isOpen, instant = false) {
      doorForcedOpen = !!isOpen;
      if (instant) {
        doorOpenFrac = doorForcedOpen ? 1 : 0;
        applyDoorSwing(doorOpenFrac);
      }
    },
  };
  groundPool(pools, g, [0, 0, front + 1.8], 0.23, PAL.warm, { dist: 19 });
  const baseMinAngle = (12 / 60) * TAU; // iconic 10:12 open V-frame separating crisply from XII dial filigree
  const baseHourAngle = ((10 + 12 / 60) / 12) * TAU;
  minuteHand.rotation.z = -baseMinAngle;
  hourHand.rotation.z = -baseHourAngle;
  return {
    cathedral,
    update(t, dt, running) {
      const safeT = Number.isFinite(t) ? t : 0;
      const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
      lastDoorT = safeT;
      const shouldOpen = doorForcedOpen || safeT <= doorHoldUntil;
      doorOpenFrac = damp(doorOpenFrac, shouldOpen ? 1 : 0, shouldOpen ? 4.6 : 2.6, safeDt);
      applyDoorSwing(doorOpenFrac);
      const age = safeT - cathedral.pulse;
      const swing = age >= 0 && Number.isFinite(age) ? Math.sin(8.6 * age) * Math.exp(-1.18 * age) : 0;
      const flash = age >= 0 ? Math.exp(-2.35 * age) : 0;
      bell.rotation.z = 0.88 * swing;
      bell.rotation.x = 0.18 * swing;
      bellMaterial.emissiveIntensity = 0.30 + 0.65 * flash;
      bellLight.intensity = 5.2 + 13 * flash;
      porchLight.intensity = 8.5 + 7.8 * running;
      // Smooth continuous clock hand rotation (gently glides clockwise)
      const minDelta = safeT * 0.036;
      minuteHand.rotation.z = -(baseMinAngle + minDelta);
      hourHand.rotation.z = -(baseHourAngle + minDelta / 12);
    },
  };
}

// The same atlas supplies the façade, bay windows and dormers. Restrict the amber
// lift to the four glazed panes so plaster and timber keep their original colour.
function tintChaletWindows(material) {
  const lit = material.isMeshStandardMaterial;
  const chunk = lit ? '#include <emissivemap_fragment>' : '#include <map_fragment>';
  const light = lit ? 'totalEmissiveRadiance' : 'diffuseColor';
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(chunk, /* glsl */`
      ${chunk}
      vec2 pane = abs(vMapUv - vec2(0.5, 0.61));
      vec2 border = abs(pane - vec2(0.205, 0.20));
      float glass = (1.0 - smoothstep(0.087, 0.113, border.x))
                  * (1.0 - smoothstep(0.087, 0.118, border.y));
      float red = ${light}.r;
      float amber = max(0.46 * red - ${light}.g, 0.0) * glass * smoothstep(0.03, 0.17, red);
      ${light}.gb += amber * vec2(1.0, 0.11);
    `);
  };
  return material;
}

function chaletTimber(kit, g, m, w, d, h, lights, dimPattern = 0) {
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
  // Lived-in darkened upper/side window shutters so not every room blazes identically
  const shutH = h * 0.28;
  const shutW = w * 0.28;
  if (dimPattern === 1 || dimPattern === 3) {
    kit.box(g, m.dark, -w * 0.25, h * 0.77, front + 0.024, shutW, shutH, 0.032);
    kit.box(g, m.fascia, -w * 0.25, h * 0.77, front + 0.044, 0.045, shutH, 0.025);
  }
  if (dimPattern === 2 || dimPattern === 3) {
    kit.box(g, m.dark, w * 0.25, h * 0.77, front + 0.024, shutW, shutH, 0.032);
    kit.box(g, m.fascia, w * 0.25, h * 0.77, front + 0.044, 0.045, shutH, 0.025);
  }
  if (dimPattern === 4) {
    kit.box(g, m.dark, w * 0.25, h * 0.38, front + 0.024, shutW, shutH, 0.032);
    kit.box(g, m.fascia, w * 0.25, h * 0.38, front + 0.044, 0.045, shutH, 0.025);
  }
  // Dim one upper side window on most houses to vary aerial 3/4 view (06)
  if (dimPattern > 0) {
    const sideS = dimPattern % 2 === 0 ? 1 : -1;
    kit.box(g, m.dark, sideS * (w / 2 + 0.022), h * 0.77, 0, 0.032, shutH, d * 0.44);
  }
  kit.box(g, m.fascia, 0, h * 0.58, front, 0.145, h * 0.81, 0.146);
  for (const x of [-w * 0.25, w * 0.25]) {
    kit.box(g, m.oak, x, h * 0.65, front + 0.072, w * 0.255, 0.097, 0.23);
  }
  sampleLights(lights, line([-w * 0.52, h - 0.10, front + 0.16], [w * 0.52, h - 0.10, front + 0.16]),
    0.24, [PAL.warm, PAL.white, PAL.gold], 0.155);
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

function makeMoravianStar(kit, parent, x, y, z, radius, brassMat, coreMat) {
  // Adds directly into parent (no wrapper Group) so kit.bake merges all Moravian stars into 2 shared draw calls!
  const dirs = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
  ];
  for (const d of dirs) {
    kit.rod(parent, brassMat, [x, y, z], [x + d[0] * radius, y + d[1] * radius, z + d[2] * radius], radius * 0.24, 0.004, 4);
  }
  const diag = radius * 0.68 / Math.sqrt(3);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    kit.rod(parent, brassMat, [x, y, z], [x + sx * diag, y + sy * diag, z + sz * diag], radius * 0.16, 0.003, 4);
  }
  kit.ball(parent, coreMat, x, y, z, radius * 0.27, radius * 0.27, radius * 0.27, 6, 4);
}

function buildGuildSign(kit, g, m, x, y, z, kind, lights) {
  const sign = kit.group(g, x, y, z, -0.34);
  // Wall mounting plate & projecting wrought-iron bracket arm with decorative scrollwork
  kit.box(sign, m.iron, 0.0, 0.0, 0.0, 0.06, 0.58, 0.10);
  kit.bar(sign, m.iron, [0.02, 0.18, 0], [0.84, 0.18, 0], 0.038, 0.038);
  kit.ball(sign, m.brass, 0.87, 0.18, 0, 0.044, 0.044, 0.044, 6, 4);
  kit.tube(sign, m.iron, spline([
    [0.02, -0.24, 0], [0.22, -0.14, 0], [0.40, 0.03, 0], [0.60, 0.16, 0],
  ]), 0.024, 9, 4);
  kit.tube(sign, m.iron, spline([
    [0.14, 0.18, 0], [0.24, 0.30, 0], [0.38, 0.32, 0], [0.46, 0.24, 0], [0.38, 0.18, 0],
  ]), 0.018, 8, 3);
  // Twin iron suspension links & circular wrought-iron medallion ring
  for (const rx of [0.36, 0.62]) {
    kit.rod(sign, m.iron, [rx, 0.17, 0], [rx, -0.06, 0], 0.012, 0.012, 4);
  }
  const cx = 0.49;
  const cy = -0.34;
  kit.torus(sign, m.iron, cx, cy, 0, 0.285, 0.024, 18, 4);
  kit.torus(sign, m.brass, cx, cy, 0, 0.250, 0.012, 16, 3);

  // Warm lit golden guild emblem inside the wrought-iron ring
  if (kind === 0) {
    // Golden Pretzel (Bäckerei)
    const pretzel = spline([
      [cx - 0.14, cy - 0.12, 0], [cx - 0.18, cy + 0.04, 0.01], [cx - 0.07, cy + 0.16, 0],
      [cx + 0.07, cy + 0.16, 0], [cx + 0.18, cy + 0.04, -0.01], [cx + 0.14, cy - 0.12, 0],
      [cx - 0.02, cy - 0.03, 0.02], [cx - 0.13, cy + 0.07, 0.02],
    ]);
    kit.tube(sign, m.guildGold, pretzel, 0.032, 16, 5);
    const tail = spline([[cx - 0.14, cy - 0.12, 0], [cx + 0.02, cy - 0.03, -0.02], [cx + 0.13, cy + 0.07, -0.02]]);
    kit.tube(sign, m.guildGold, tail, 0.030, 8, 5);
  } else if (kind === 1) {
    // Golden 8-Point Star (Sternenwerkstatt)
    star(kit, sign, m.guildGold, cx, cy, -0.022, 0.205, 0.044, 8);
  } else if (kind === 2) {
    // Golden Alpine Bell (Glockengießerei)
    kit.lathe(sign, m.guildGold, cx, cy + 0.14, 0, [
      [0, 0], [0.055, -0.02], [0.095, -0.09], [0.135, -0.22], [0.175, -0.27], [0.145, -0.28], [0, -0.24],
    ], 10);
    kit.ball(sign, m.guildGold, cx, cy - 0.15, 0, 0.042, 0.042, 0.042, 6, 4);
  } else if (kind === 3) {
    // Golden Snowflake (Eiskristall)
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI / 3;
      const dx = Math.cos(a) * 0.18;
      const dy = Math.sin(a) * 0.18;
      kit.bar(sign, m.guildGold, [cx - dx, cy - dy, 0], [cx + dx, cy + dy, 0], 0.030, 0.030);
    }
    kit.ball(sign, m.guildGold, cx, cy, 0, 0.052, 0.052, 0.032, 6, 4);
  } else {
    // Golden Spiced-Wine Goblet (Glühwein Tavern)
    kit.lathe(sign, m.guildGold, cx, cy - 0.17, 0, [
      [0, 0], [0.11, 0], [0.09, 0.035], [0.026, 0.06], [0.026, 0.15],
      [0.105, 0.19], [0.145, 0.30], [0.135, 0.34], [0, 0.32],
    ], 10);
  }

  // Transform medallion center to chalet-local coords for a crisp warm pin LED
  sign.updateMatrix();
  const lp = new THREE.Vector3(cx, cy, 0.07).applyMatrix4(sign.matrix);
  lights.push({ p: [lp.x, lp.y, lp.z], c: PAL.gold, size: 0.24 });
}

function chimney(kit, g, m, x, y, z) {
  const stack = kit.cylinder(g, m.stoneShade, x, y + 0.68, z, 0.251, 0.345, 1.36, 4);
  stack.rotation.y = Math.PI / 4;
  kit.box(g, m.stone, x, y + 1.22, z, 0.48, 0.16, 0.48);
  kit.box(g, m.snow, x, y + 1.34, z, 0.56, 0.118, 0.55);
  kit.box(g, m.dark, x, y + 1.404, z, 0.275, 0.026, 0.265);
  // Subtle recessed warm hearth-orange flue glow inside chimney mouth
  kit.box(g, m.hearthFlue, x, y + 1.412, z, 0.185, 0.022, 0.175);
  kit.box(g, m.stoneEdge, x - 0.04, y + 0.50, z + 0.228, 0.23, 0.044, 0.048);
  return [x, y + 1.42, z];
}

function chaletA(kit, g, m, w, d, h, seed, lights, dimPattern) {
  const front = d / 2;
  const rise = w * 0.43;
  chaletTimber(kit, g, m, w, d, h, lights, dimPattern);
  chaletGable(kit, g, m, w, h, d, rise, false);
  balcony(kit, g, m, w * 0.88, h * 0.54, front, lights, false);
  roof(kit, g, m, { y: h + 0.015, width: w + 0.88, depth: d + 1.13, rise, seed });
  dormer(kit, g, m, w * 0.13, h + rise * 0.385, front + 0.61, 0.99, seed + 1);
  return chimney(kit, g, m, -w * 0.28, h + rise * 0.51, -d * 0.16);
}

function chaletB(kit, g, m, w, d, h, seed, lights, dimPattern, hasBayTree = false) {
  const front = d / 2;
  const rise = w * 0.63;
  chaletTimber(kit, g, m, w, d, h, lights, dimPattern);
  chaletGable(kit, g, m, w, h, d, rise, true);
  balcony(kit, g, m, w * 0.79, h * 0.57, front, lights, true);
  roof(kit, g, m, { y: h + 0.03, width: w + 0.76, depth: d + 0.95, rise, seed });
  dormer(kit, g, m, -w * 0.14, h + rise * 0.43, front + 0.49, 0.83, seed + 3);
  const bay = kit.group(g, w * -0.09, h * 0.29, front + 0.19);
  const wBay = w * 0.53;
  if (hasBayTree) {
    // True recessed glowing ground-floor bay vitrine showcasing a miniature Christmas tree inside!
    kit.box(bay, m.fascia, 0, 0.07, -0.17, wBay, 1.28, 0.10); // rear backing
    kit.box(bay, m.fascia, 0, -0.45, 0.08, wBay, 0.24, 0.58); // lower apron
    kit.box(bay, m.fascia, 0, 0.61, 0.08, wBay, 0.20, 0.58);  // upper header
    for (const s of [-1, 1]) {
      kit.box(bay, m.fascia, s * (wBay * 0.5 - 0.07), 0.07, 0.08, 0.14, 1.28, 0.58);
    }
    // Warm honey-lit interior room backdrop behind the bay tree
    kit.plane(bay, m.chalet, 0, 0.10, -0.112, wBay - 0.24, 0.96, [0.18, 0.31, 0.81, 0.56]);
    kit.box(bay, m.oak, 0, -0.325, 0.11, wBay - 0.24, 0.036, 0.48);

    // Sculpted glowing miniature Christmas tree nestled cleanly inside the bay window behind the glass pane
    const treeX = 0.02;
    const treeZ = 0.12;
    kit.cylinder(bay, m.brass, treeX, -0.265, treeZ, 0.075, 0.095, 0.095, 7);
    const miniTiers = [
      { y: -0.08, r: 0.215, ht: 0.30, mat: m.green },
      { y: 0.11, r: 0.168, ht: 0.26, mat: m.pineTip },
      { y: 0.27, r: 0.115, ht: 0.22, mat: m.green },
    ];
    bay.updateMatrix();
    for (let ti = 0; ti < miniTiers.length; ti++) {
      const tr = miniTiers[ti];
      kit.cylinder(bay, tr.mat, treeX, tr.y, treeZ, ti === 2 ? 0.008 : tr.r * 0.22, tr.r, tr.ht, 8);
      for (let oi = 0; oi < 4; oi++) {
        const oa = oi * (Math.PI / 3.4) - Math.PI * 0.44 + ti * 0.22;
        const ox = treeX + Math.sin(oa) * tr.r * 0.85;
        const oy = tr.y - tr.ht * 0.22;
        const oz = treeZ + Math.cos(oa) * tr.r * 0.85;
        kit.ball(bay, (oi + ti) % 2 ? m.gold : m.red, ox, oy, oz, 0.024, 0.024, 0.024, 5, 3);
        if ((oi + ti) % 2 === 0) {
          const lp = new THREE.Vector3(ox, oy, oz + 0.025).applyMatrix4(bay.matrix);
          lights.push({ p: [lp.x, lp.y, lp.z], c: oi % 3 === 0 ? PAL.white : PAL.gold, size: 0.11 });
        }
      }
    }
    star(kit, bay, m.guildGold, treeX, 0.415, treeZ, 0.064, 0.022, 5);
    const starLp = new THREE.Vector3(treeX, 0.42, treeZ + 0.04).applyMatrix4(bay.matrix);
    lights.push({ p: [starLp.x, starLp.y, starLp.z], c: PAL.gold, size: 0.16 });

    // Clear translucent glass pane & crisp dark-oak alpine window mullions
    kit.plane(bay, m.bayGlass, 0, 0.10, 0.366, wBay - 0.22, 0.90);
    kit.box(bay, m.oak, 0, 0.10, 0.376, 0.036, 0.94, 0.036);
    kit.box(bay, m.oak, 0, 0.16, 0.376, wBay - 0.18, 0.034, 0.036);
  } else {
    kit.box(bay, m.fascia, 0, 0.07, 0.08, wBay, 1.28, 0.58);
    kit.plane(bay, m.chalet, 0, 0.13, 0.375, wBay - 0.14, 0.98, [0.18, 0.31, 0.81, 0.56]);
  }
  for (const s of [-1, 1]) {
    kit.box(bay, m.oak, s * (wBay * 0.5 - 0.06), 0.11, 0.385, 0.09, 1.10, 0.13);
    kit.plane(bay, m.chalet, s * wBay * 0.501, 0.13, 0.10, 0.39, 0.90, [0.198, 0.32, 0.409, 0.557]).rotation.y = s * Math.PI / 2;
    kit.bar(bay, m.oak, [s * wBay * 0.4, -0.86, -0.10], [s * wBay * 0.4, -0.52, 0.36], 0.11);
  }
  kit.box(bay, m.snow, 0, 0.697, 0.11, wBay + 0.21, 0.125, 0.68);
  kit.box(bay, m.oak, 0, -0.47, 0.38, wBay + 0.10, 0.107, 0.20);
  return chimney(kit, g, m, w * 0.29, h + rise * 0.49, -d * 0.16);
}

function buildChalets() {
  // Retired rustic timber chalets in favor of the Grand Imperial Winter Palace Complex (src/palace.js).
  return [];
}

const CANOPY_STANDARDS = [];

function buildPlazaCanopy() {
  // Retired crisscross chalet canopy wires so the Imperial Palace Cour d'Honneur vista stays unobstructed.
}

export function wrappedGift(kit, parent, x, y, z, w, h, d, paper, ribbon) {
  kit.box(parent, paper, x, y + h * 0.5, z, w, h, d);
  kit.box(parent, paper, x, y + h - 0.022, z, w + 0.026, 0.048, d + 0.026);
  kit.box(parent, ribbon, x, y + h * 0.5 + 0.007, z, w * 0.17, h + 0.020, d + 0.035);
  kit.box(parent, ribbon, x, y + h * 0.5 + 0.008, z, w + 0.034, h + 0.021, d * 0.17);
  ribbonBow(kit, parent, x, y + h + w * 0.093, z, w * 0.52, ribbon, ribbon);
}

function buildStallSignAtlas(names) {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!canvas || !names.length) return null;
  const rowH = 152;
  canvas.width = 768;
  canvas.height = rowH * names.length;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  names.forEach((text, rowIdx) => {
    const y0 = rowIdx * rowH;
    const gradient = ctx.createLinearGradient(0, y0, 0, y0 + rowH);
    gradient.addColorStop(0, '#4f1524');
    gradient.addColorStop(0.55, '#350d1a');
    gradient.addColorStop(1, '#200710');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, y0, 768, rowH);
    ctx.strokeStyle = '#e4bd6d';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(12, y0 + 10, 744, 132);
    ctx.strokeStyle = '#b48740';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(21, y0 + 18, 726, 116);
    ctx.font = '600 62px "Songti SC", "Noto Serif CJK SC", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffebc0';
    ctx.fillText(text, 384, y0 + 80, 660);
    for (const x of [43, 725]) {
      ctx.beginPath();
      ctx.moveTo(x, y0 + 64);
      ctx.lineTo(x + 9, y0 + 76);
      ctx.lineTo(x, y0 + 88);
      ctx.lineTo(x - 9, y0 + 76);
      ctx.closePath();
      ctx.fill();
    }
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map: texture });
}

function stallSign(kit, g, m, signMat, rowIdx, totalRows, y, z) {
  kit.box(g, m.gold, 0, y, z, 2.34, 0.49, 0.13);
  kit.box(g, m.wine, 0, y, z + 0.072, 2.22, 0.41, 0.024);
  for (const s of [-1, 1]) kit.ball(g, m.gold, s * 1.10, y, z + 0.102, 0.040, 0.046, 0.024, 6, 3);
  if (!signMat) return;
  const vBot = 1 - (rowIdx + 1) / totalRows;
  const vTop = 1 - rowIdx / totalRows;
  kit.noShadow(kit.plane(g, signMat, 0, y, z + 0.091, 2.13, 0.398, [0, vBot, 1, vTop]));
}

function stallAwning(kit, g, m) {
  const width = 3.53;
  const count = 11;
  const profile = [[2.63, -1.09], [3.20, -0.41], [2.98, 0.05], [2.71, 0.62], [2.60, 1.04]];
  for (let i = 0; i < count; i++) {
    const a = width * (i / count - 0.5);
    const b = a + width / count;
    // Royal burgundy & champagne-gold velvet striped pavilion awning
    const material = i % 2 ? m.canopyGold : m.wine;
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
    kit.ball(g, m.gold, mix(a, b, 0.5), frontY - 0.195, frontZ + 0.015, 0.024, 0.024, 0.024, 5, 3);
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

function buildStalls(scene, kit, m, led, pools, plazaStatic, plazaLights) {
  // Royal Winter Garden Kiosks positioned cleanly in the expanded Cour d'Honneur (clear of Cathedral rose carpet & palace portals!)
  const specs = [[-15.0, 5.5, 0.76, '皇家热可可 · Cocoa'], [15.2, 3.5, -1.02, '御膳姜饼亭 · Bakery'], [-7.8, -16.5, 0.34, '冬宫臻礼亭 · Gifts']];
  const signAtlasMat = buildStallSignAtlas(specs.map((s) => s[3]));
  const tmpPt = new THREE.Vector3();
  return specs.map(([x, z, yaw, name], index) => {
    const g = kit.group(scene, x, 0, z, yaw);
    g.name = name;
    const lights = [];
    // Refined cream-limestone plinth, burgundy & gilded-panel counter, and cream marble counter lip
    kit.box(g, m.cream, 0, 0.085, 0, 3.08, 0.17, 1.84);
    kit.box(g, m.gold, 0, 0.165, 0, 3.12, 0.036, 1.88);
    kit.box(g, m.wine, 0, 0.565, 0.18, 2.96, 0.89, 1.43);
    kit.box(g, m.cream, 0, 1.065, 0.15, 3.22, 0.15, 1.72);
    kit.box(g, m.gold, 0, 1.035, 1.015, 3.10, 0.042, 0.042);
    // Palace-harmonized burgundy & cream limestone rear pavilion wall (no rustic dark wood slab!)
    kit.box(g, m.cream, 0, 1.39, -0.795, 3.04, 2.40, 0.16);
    kit.box(g, m.wine, 0, 1.38, -0.825, 2.74, 2.08, 0.14);
    kit.box(g, m.gold, 0, 2.46, -0.82, 2.94, 0.08, 0.16);
    kit.plane(g, m.market, 0, 1.754, -0.706, 2.74, 1.541);
    for (let i = 0; i < 5; i++) {
      const px = (i - 2) * 0.58;
      kit.box(g, m.cream, px, 0.56, 0.910, 0.46, 0.66, 0.045);
      kit.box(g, m.gold, px, 0.56, 0.938, 0.36, 0.54, 0.022);
    }
    for (const s of [-1, 1]) {
      // Fluted cream-marble & gilded corner colonnettes
      kit.cylinder(g, m.cream, s * 1.40, 1.31, 0.80, 0.085, 0.095, 2.62, 10);
      kit.cylinder(g, m.gold, s * 1.40, 2.52, 0.80, 0.115, 0.09, 0.16, 10);
      kit.cylinder(g, m.gold, s * 1.40, 0.22, 0.80, 0.112, 0.122, 0.10, 10);
      kit.box(g, m.cream, s * 1.40, 1.31, -0.72, 0.18, 2.62, 0.18);
      kit.box(g, m.gold, s * 1.40, 2.54, -0.72, 0.22, 0.12, 0.22);
      kit.bar(g, m.gold, [s * 1.37, 1.98, 0.81], [s * 0.92, 2.46, 0.81], 0.085);
      kit.rod(g, m.brass, [s * 1.40, 2.48, 0.99], [s * 1.40, 2.13, 0.99], 0.018);
      flattenDetail(makeLantern(kit, g, s * 1.40, 2.005, 0.99, 0.67, m.gold, m.warmGlass));
      lights.push({ p: [s * 1.40, 2.025, 1.108], c: PAL.white, size: 0.32 });
    }
    // Petite champagne-gold pavilion ridge finials crowning the striped royal kiosk canopy
    for (const fx of [-1.35, 0, 1.35]) {
      kit.cylinder(g, m.gold, fx, 3.30, -0.41, 0.018, 0.045, 0.22, 6);
      kit.ball(g, m.gold, fx, 3.44, -0.41, 0.052, 0.058, 0.052, 6, 4);
    }
    stallAwning(kit, g, m);
    const greenery = spline([[-1.65, 2.48, 1.10], [-0.86, 2.32, 1.103], [0, 2.44, 1.12],
      [0.82, 2.32, 1.108], [1.65, 2.48, 1.10]]);
    foliage(kit, g, m, greenery, 0.125, 12);
    const bulbs = spline([[-1.65, 2.40, 1.18], [-0.8, 2.26, 1.19], [0, 2.40, 1.21], [0.8, 2.26, 1.19], [1.65, 2.40, 1.18]]);
    sampleLights(lights, bulbs, 0.16, [PAL.warm, PAL.gold, PAL.white], 0.16);
    stallSign(kit, g, m, signAtlasMat, index, specs.length, 2.48, 1.21);
    ribbonBow(kit, g, 0, 2.24, 1.26, 0.42, m.red, m.gold);

    // 3 hanging pierced brass Moravian star lanterns suspended under the striped awning
    for (const [si, sx] of [-0.68, 0.0, 0.68].entries()) {
      const sy = si === 1 ? 2.12 : 2.18;
      kit.rod(g, m.brass, [sx, 2.66, 0.58], [sx, sy + 0.08, 0.58], 0.010, 0.010, 4);
      makeMoravianStar(kit, g, sx, sy, 0.58, 0.125, m.brass, m.warmGlass);
      lights.push({ p: [sx, sy, 0.64], c: PAL.gold, size: 0.21, ph: si * 0.33 + index * 0.2 });
    }

    const barrel = kit.group(g, -0.93, 1.32, 0.40);
    barrel.rotation.x = Math.PI / 2;
    kit.lathe(barrel, m.oak, 0, 0, 0, [[0, -0.19], [0.195, -0.19], [0.228, -0.105], [0.24, 0],
      [0.228, 0.105], [0.197, 0.19], [0, 0.19]], 8);
    for (const bt of [-0.114, 0.121]) kit.cylinder(barrel, m.iron, 0, bt, 0, 0.229, 0.229, 0.035, 10, true);
    kit.cylinder(barrel, m.fascia, 0, 0.194, 0, 0.167, 0.167, 0.018, 10);
    flattenDetail(barrel);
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

    // Extra bespoke festive counter storytelling details per market stall
    if (index === 0) {
      // Cocoa stall: whipped-cream topped cocoa mugs tray + brass warming trivet + counter menu board
      kit.cylinder(g, m.brass, kx, 1.155, 0.44, 0.175, 0.185, 0.025, 10);
      kit.box(g, m.oak, 0.43, 1.155, 0.64, 0.50, 0.026, 0.30);
      for (const mx of [0.27, 0.43, 0.59]) {
        kit.ball(g, m.cream, mx, 1.236, 0.64, 0.056, 0.036, 0.056, 6, 4);
        kit.rod(g, m.fascia, [mx + 0.01, 1.24, 0.64], [mx + 0.045, 1.30, 0.65], 0.008, 0.007, 4);
      }
      const menu = kit.box(g, m.dark, -1.25, 1.32, 0.72, 0.28, 0.34, 0.03);
      menu.rotation.y = 0.35;
      menu.rotation.x = -0.14;
      const menuFrame = kit.box(g, m.gold, -1.25, 1.32, 0.71, 0.32, 0.38, 0.02);
      menuFrame.rotation.y = 0.35;
      menuFrame.rotation.x = -0.14;
    } else if (index === 1) {
      // Bakery stall: 2-tier brass pastry stand with gingerbread stars + miniature snow-iced gingerbread house
      kit.cylinder(g, m.brass, 0.44, 1.155, 0.36, 0.16, 0.16, 0.022, 10);
      kit.cylinder(g, m.brass, 0.44, 1.28, 0.36, 0.022, 0.028, 0.24, 6);
      kit.cylinder(g, m.brass, 0.44, 1.36, 0.36, 0.12, 0.12, 0.020, 10);
      for (const [gx, gy, gz] of [[0.38, 1.18, 0.39], [0.50, 1.18, 0.34], [0.44, 1.39, 0.36]]) {
        kit.cylinder(g, m.caramel, gx, gy, gz, 0.042, 0.046, 0.024, 6);
        kit.ball(g, m.cream, gx, gy + 0.018, gz, 0.024, 0.012, 0.024, 5, 3);
      }
      // Miniature gingerbread cottage on counter right
      const gb = kit.group(g, 0.06, 1.14, 0.66, 0.18);
      kit.box(gb, m.caramel, 0, 0.11, 0, 0.24, 0.22, 0.20);
      const gbRoof = kit.cylinder(gb, m.snow, 0, 0.28, 0, 0.02, 0.19, 0.15, 4);
      gbRoof.rotation.y = Math.PI / 4;
      kit.box(gb, m.warmGlass, 0, 0.10, 0.105, 0.065, 0.085, 0.014);
      kit.ball(gb, m.red, -0.07, 0.14, 0.106, 0.016, 0.016, 0.014, 5, 3);
      kit.ball(gb, m.green, 0.07, 0.14, 0.106, 0.016, 0.016, 0.014, 5, 3);
      flattenDetail(gb);
    } else {
      // Gifts stall: glowing crystal snowglobe on turned brass base + velvet keepsake box
      kit.cylinder(g, m.brass, 0.42, 1.18, 0.44, 0.088, 0.112, 0.082, 10);
      kit.ball(g, m.snow, 0.42, 1.24, 0.44, 0.095, 0.036, 0.095, 8, 4);
      kit.cylinder(g, m.green, 0.42, 1.30, 0.44, 0.01, 0.056, 0.11, 7);
      kit.ball(g, m.bayGlass, 0.42, 1.31, 0.44, 0.125, 0.125, 0.125, 10, 6);
      lights.push({ p: [0.42, 1.33, 0.56], c: PAL.ice, size: 0.15 });
      wrappedGift(kit, g, 0.10, 1.14, 0.42, 0.20, 0.16, 0.18, m.wine, m.gold);
    }
    const dist = Math.hypot(x, z) * 0.72;
    g.updateMatrix();
    if (plazaLights) {
      for (const item of lights) {
        tmpPt.fromArray(item.p).applyMatrix4(g.matrix);
        plazaLights.push({ ...item, p: tmpPt.toArray(), dist });
      }
    } else {
      led.leds(lights, g, dist);
    }
    groundPool(pools, g, [0, 0, 1.42], 0.33, [1, 0.62, 0.30], { dist });
    const worldPos = g.localToWorld(new THREE.Vector3(0, 2.23, 1.08));
    if (plazaStatic) {
      kit.flattenStaticMeshes(g, plazaStatic);
      const stallHit = new THREE.Mesh(
        new THREE.BoxGeometry(3.45, 3.55, 2.35),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      stallHit.position.set(0, 1.75, 0.08);
      stallHit.name = `${name} hitBox`;
      g.add(stallHit);
    }
    const counterSparks = createParticlePool(g, led.ledU, {
      count: 32, tint: [3.7, 2.04, 0.54], seed: 242 + index, acceleration: -0.79, spark: true,
    });
    const random = mulberry32(100 + index);
    return {
      g, pos: worldPos, name,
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

function nutcracker(kit, parent, m, x, plazaStatic) {
  const g = kit.group(parent, x, 0, 0.34, x > 0 ? -0.10 : 0.12);
  const stance = kit.group(g);
  kit.cylinder(g, m.stoneShade, 0, 0.065, 0, 0.31, 0.36, 0.13, 8);
  kit.cylinder(g, m.snow, 0, 0.129, 0, 0.32, 0.32, 0.045, 8);
  if (plazaStatic) kit.flattenStaticMeshes(g, plazaStatic);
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
  // Left arm is strictly static; fold it into stance to eliminate 2 draw calls per nutcracker.
  flattenDetail(arms[0]);
  kit.noShadow(arms[1]);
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

function buildEntrance(scene, kit, m, led, pools, plazaStatic, plazaLights) {
  // Replaced rustic timber/stone plaza archway with twin Imperial Marble Lantern Obelisks
  // & Royal Guard Nutcracker Sentinels flanking the Main Palace grand portico steps!
  const g = kit.group(scene, 0, 0, -31.8, 0);
  g.name = 'Imperial Palace Royal Guard Sentinels';
  const lights = [];
  const tmpPt = new THREE.Vector3();
  for (const x of [-11.6, 11.6]) {
    kit.box(g, m.stoneEdge, x, 0.22, 0, 1.18, 0.44, 1.18);
    kit.box(g, m.gold, x, 0.46, 0, 1.02, 0.08, 1.02);
    kit.box(g, m.stone, x, 1.84, 0, 0.74, 2.86, 0.74);
    for (const sx of [-0.36, 0.36]) for (const sz of [-0.36, 0.36]) {
      kit.box(g, m.gold, x + sx, 1.84, sz, 0.045, 2.32, 0.045);
    }
    for (const y of [0.54, 0.76, 3.08, 3.30]) kit.box(g, m.stoneEdge, x, y, 0, 0.90, 0.16, 0.90);
    kit.box(g, m.gold, x, 3.19, 0, 0.82, 0.11, 0.82);
    for (const y of [1.22, 1.84, 2.46]) star(kit, g, m.gold, x, y, 0.39, 0.088, 0.024, 4);
    kit.ball(g, m.snow, x, 3.43, 0, 0.48, 0.15, 0.48, 8, 4);
    flattenDetail(makeLantern(kit, g, x, 3.88, 0, 1.28, m.gold, m.warmGlass, m.snow));
    lights.push({ p: [x, 3.88, 0.22], c: PAL.warm, size: 0.32, dist: 24.0 });
    groundPool(pools, g, [x, 0, 0.90], 0.24, [1, 0.68, 0.34], { dist: 24.0, always: true });
  }
  g.updateMatrix();
  if (plazaLights) {
    for (const item of lights) {
      tmpPt.fromArray(item.p).applyMatrix4(g.matrix);
      plazaLights.push({ ...item, p: tmpPt.toArray() });
    }
  } else {
    led.leds(lights, g, 24.0);
  }
  if (plazaStatic) kit.flattenStaticMeshes(g, plazaStatic);

  const random = mulberry32(3958);
  const soldiers = [-10.15, 10.15].map((x, i) => {
    const nc = nutcracker(kit, g, m, x, plazaStatic);
    nc.g.name = 'Royal Guard Nutcracker';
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
    float nA = vnoise(vec2(p.x * 8.2 + p.z * 3.1, h * 9.5 - time * 4.4));
    float nB = vnoise(vec2(p.z * 9.4 - p.x * 4.2, h * 11.2 - time * 5.6 + 7.3));
    float flick = 0.88 + 0.10 * sin(time * 12.5 + h * 5.0) + 0.06 * cos(time * 19.3);

    // Three independent sculpted flame tongues with genuine dark air gaps between them
    vec2 c1 = vec2(0.02 + 0.15 * h * sin(time * 6.8 + h * 7.2), 0.01 + 0.12 * h * cos(time * 5.9 + h * 6.4));
    vec2 c2 = vec2(-0.15 + 0.12 * h * cos(time * 7.9 + h * 8.1), 0.11 + 0.11 * h * sin(time * 6.4 + h * 7.5));
    vec2 c3 = vec2(0.14 + 0.11 * h * sin(time * 8.4 + h * 9.0 + 2.1), -0.10 + 0.12 * h * cos(time * 7.1 + h * 8.3));

    float r1 = (0.24 + 0.05 * uStoke) * safePow(max(1.0 - h * 0.98, 0.001), 0.88) * flick;
    float r2 = (0.18 + 0.04 * uStoke) * safePow(max(1.0 - h * 1.22, 0.001), 0.95);
    float r3 = (0.17 + 0.04 * uStoke) * safePow(max(1.0 - h * 1.30, 0.001), 0.95);

    float d1 = 1.0 - clamp(length(p.xz - c1) / max(r1, 0.018), 0.0, 1.0);
    float d2 = (1.0 - clamp(length(p.xz - c2) / max(r2, 0.018), 0.0, 1.0)) * (1.0 - smoothstep(0.58, 0.84, h));
    float d3 = (1.0 - clamp(length(p.xz - c3) / max(r3, 0.018), 0.0, 1.0)) * (1.0 - smoothstep(0.52, 0.78, h));

    float l1 = smoothstep(0.32, 0.80, d1 + (nA - 0.45) * 0.52 - h * 0.22);
    float l2 = smoothstep(0.34, 0.82, d2 + (nB - 0.45) * 0.55 - h * 0.18);
    float l3 = smoothstep(0.34, 0.82, d3 + (nA * 0.5 + nB * 0.5 - 0.46) * 0.54 - h * 0.20);
    float tongues = max(l1, max(l2, l3));

    // Low crimson ember bed hugs charcoal logs; upper tips thin out cleanly
    float bed = (1.0 - smoothstep(0.06, 0.24, h)) * (1.0 - smoothstep(0.24, 0.42, length(p.xz)));
    float density = max(tongues * (1.0 - smoothstep(0.68, 0.98, h)), bed * 0.85);
    float core = smoothstep(0.42, 0.88, max(d1, max(d2, d3))) * (1.0 - smoothstep(0.14, 0.52, h));

    vec3 tipCol = vec3(0.88, 0.12, 0.015);
    vec3 midCol = vec3(1.62, 0.38, 0.045);
    vec3 hotCol = vec3(2.32, 1.32, 0.34);
    vec3 flameCol = mix(midCol, tipCol, smoothstep(0.22, 0.82, h));
    vec3 color = mix(flameCol, hotCol, core * 0.88);
    color = mix(color, vec3(1.35, 0.22, 0.03), bed * 0.45 * (1.0 - core));

    float weight = (1.0 - exp(-density * stride * 7.2)) * transmittance;
    glow += color * weight;
    transmittance -= weight;
    if (transmittance < 0.03) break;
  }
  float alpha = clamp(1.0 - transmittance, 0.0, 0.96);
  if (alpha < 0.012) discard;
  // Restrain normal courtyard brazier flame ~15% so foreground never upstages train & skaters; full flare when stoked.
  float idleCalm = mix(0.85, 1.04, clamp(uStoke, 0.0, 1.0));
  gl_FragColor = vec4(clamp((glow / max(alpha, 0.08)) * idleCalm, 0.0, 2.3), clamp(alpha, 0.0, 1.0));
}`;

// Staggered organic foreground brazier & bench sites (breaks mechanical L/R mirror symmetry; synced with props.js & env.js)
const BRAZIER_SITES = [
  { x: -6.85, z: 11.40, yaw: -0.05 },
  { x: 6.38, z: 12.01, yaw: 0.12 },
];
const BENCH_SITES = [
  { x: -10.91, z: 10.72, yaw: 0.80 },
  { x: 9.25, z: 12.06, yaw: -0.40 },
];
// Relocated Ferris Wheel outside NE Colonnade & East Wing shoulder (r=52.4m flat plateau, clear of Palace & Hilltop Castle!)
const FERRIS_SITE = { x: 41.5, y: 11.4 * 0.78, z: -32.0, yaw: -0.68, scale: 0.78 };

function buildBrazier(scene, kit, m, led, pools, site, index, plazaStatic) {
  const g = kit.group(scene, site.x, 0, site.z, site.yaw);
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
  if (plazaStatic) {
    kit.flattenStaticMeshes(g, plazaStatic);
    const hitBox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.62, 1.75, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitBox.position.set(0, 0.88, 0);
    hitBox.name = 'Fire brazier hitBox';
    g.add(hitBox);
  }
  const flameUniforms = { uTime: led.ledU.uTime, uStoke: { value: 0 }, uPhase: { value: index * 5.16 } };
  const flame = kit.mesh(g, new THREE.BoxGeometry(), new THREE.ShaderMaterial({
    uniforms: flameUniforms, vertexShader: FIRE_VERT, fragmentShader: FIRE_FRAG,
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
  }), 0, 1.24, 0);
  flame.scale.set(0.96, 1.00, 0.96);
  const embers = createParticlePool(g, led.ledU, {
    count: 96, tint: [2.05, 1.15, 0.22], seed: index + 446, opacity: 0.85, acceleration: -0.36, spark: true,
  });
  const pool = { pos: [site.x, 0, site.z + 0.6], k: 0.29, col: [1, 0.44, 0.14], always: true, flicker: true };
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
      const flicker = 0.046 * Math.sin(t * 11.3 + 5 * index) + 0.024 * Math.sin(t * 19.7 + 2.3 * index);
      flameUniforms.uStoke.value = boost;
      embers.uOpacity.value = mix(0.85, 1.05, boost);
      flame.scale.y = 1.02 + 0.62 * boost + flicker;
      flame.position.y = 0.748 + flame.scale.y * 0.5;
      if (t - last > 0.12) {
        emit(t, 3, 1 + boost * 0.25);
        last = t;
      }
      pool.k = 0.355 + flicker * 0.60 + 0.095 * boost;
    },
  };
}

function bench(scene, kit, m, x, z, yaw, plazaStatic) {
  const g = kit.group(plazaStatic || scene, x, 0, z, yaw);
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
  if (plazaStatic) kit.flatten(g, plazaStatic);
}

function carouselHorse(kit, parent, m, variant, overrides = null) {
  const horse = kit.group(parent);
  const coat = overrides?.coat ?? m.horseCoats[variant % m.horseCoats.length];
  const mane = overrides?.mane ?? (variant % 2 ? m.gold : m.caramel);
  const saddle = overrides?.saddle ?? m.saddle;
  kit.ball(horse, coat, 0, 0.020, 0, 0.229, 0.247, 0.530, 14, 8);
  kit.ball(horse, coat, 0, 0.276, 0.345, 0.158, 0.37, 0.199, 7, 4).rotation.x = 0.35;
  kit.ball(horse, coat, 0, 0.552, 0.558, 0.125, 0.179, 0.217, 7, 4).rotation.x = -0.59;
  kit.ball(horse, coat, 0, 0.444, 0.687, 0.116, 0.095, 0.121, 6, 4);
  kit.ball(horse, mane, 0, 0.281, 0.242, 0.092, 0.345, 0.143, 6, 3).rotation.x = 0.33;
  kit.tube(horse, mane, spline([[0, 0.09, -0.442], [0, 0.032, -0.64], [0.062, -0.16, -0.70],
    [0.11, -0.415, -0.64], [0.071, -0.50, -0.72]]), 0.063, 7, 3);
  for (let j=0; j<5; j++) {
    kit.ball(horse,mane,0,0.606-j*0.073,0.353-j*0.032,0.079,0.099,0.095).rotation.x = 0.55;
  }
  for (const s of [-1, 1]) {
    // Carved haunch, raised gilded dapples and a fine rein to the saddle pommel.
    kit.ball(horse,coat,s*0.112,0.003,-0.331,0.119,0.209,0.205,8,5);
    for (const [y,z,r] of [[0.103,-0.348,0.031],[0.055,-0.426,0.022],[0.025,-0.313,0.025],[-0.04,-0.39,0.018]]) {
      kit.ball(horse,m.gold,s*(0.228-0.16*Math.abs(y)),y,z,0.012,r,r);
    }
    kit.tube(horse,m.gold,spline([[s*0.092,0.659,0.51],[s*0.138,0.525,0.53],
      [s*0.111,0.415,0.72],[0,0.506,0.759]]),0.014,9,4);
    kit.tube(horse,m.brass,spline([[s*0.115,0.43,0.69],[s*0.21,0.206,0.405],
      [s*0.19,0.192,0.203],[s*0.097,0.297,0.083]]),0.012,9,4);
    kit.ball(horse,m.gold,s*0.137,0.52,0.53,0.027);
    kit.rod(horse, coat, [s * 0.072, 0.65, 0.51], [s * 0.108, 0.797, 0.486], 0.044, 0.007, 5);
    kit.ball(horse, m.iron, s * 0.100, 0.56, 0.649, 0.022, 0.024, 0.023, 5, 3);
    kit.bar(horse, m.gold, [s * 0.115, 0.506, 0.653], [s * 0.123, 0.384, 0.565], 0.034, 0.027);
    kit.box(horse, saddle, s * 0.204, 0.081, -0.096, 0.082, 0.267, 0.34).rotation.z = s * 0.15;
    kit.tube(horse,m.gold,spline([[s*0.23,0.164,-0.26],[s*0.249,-0.026,-0.231],
      [s*0.254,-0.072,-0.094],[s*0.249,-0.026,0.051],[s*0.23,0.164,0.072]]),0.015,10,4);
    kit.ball(horse,m.gold,s*0.25,0.062,-0.09,0.017,0.048,0.04);
    const fore = [[s * 0.131, -0.098, 0.299], [s * 0.122, -0.307, 0.54 + s * 0.055], [s * 0.127, -0.44, 0.68 + s * 0.104]];
    const hind = [[s * 0.136, -0.101, -0.285], [s * 0.142, -0.295, -0.45 + s * 0.05], [s * 0.157, -0.55, -0.53 - s * 0.087]];
    for (const [a, b, c] of [fore, hind]) {
      kit.rod(horse, coat, a, b, 0.089, 0.05, 4, true);
      kit.rod(horse, coat, b, c, 0.049, 0.039, 4, true);
      kit.rod(horse, m.iron, c, [c[0], c[1] - 0.077, c[2] + 0.025], 0.052, 0.046, 5, true);
    }
  }
  kit.ball(horse, saddle, 0, 0.241, -0.066, 0.218, 0.093, 0.248, 7, 4);
  kit.ball(horse, m.gold, 0, 0.69, 0.57, 0.042, 0.064, 0.046, 6, 4);
  return horse;
}

function buildCarousel(scene, kit, m, led, pools) {
  const g = kit.group(scene, 18.5, 0, -16.5);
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
    const trim = kit.group(ride, ...crown(middle, 3.188, 3.83), Math.PI / 2 - middle);
    const hem = [[-0.633,0.016],[-0.544,-0.124],[-0.406,-0.145],[-0.32,-0.099],
      [-0.215,-0.228],[0,-0.292],[0.215,-0.228],[0.32,-0.099],[0.406,-0.145],[0.544,-0.124],[0.633,0.016]];
    extrude(kit,trim,m.wine,shapeOf([[-0.633,0.13],...hem,[0.633,0.13]]),0,0,0,0.056);
    kit.tube(trim,m.gold,spline(hem.map(([x,y])=>[x,y+0.012,0.081])),0.024,22,4);
    for (const s of [-1,1]) {
      kit.tube(trim,m.canopyGold,spline([[0,-0.185,0.08],[s*0.172,-0.128,0.08],
        [s*0.341,0.046,0.08],[s*0.475,0.007,0.08],[s*0.411,-0.061,0.08],
        [s*0.384,-0.009,0.08]]),0.018,13,4);
    }
    star(kit,trim,m.gold,0,-0.037,0.078,0.128,0.026,6);
    kit.ball(trim,m.warmGlass,0,-0.037,0.116,0.039);
    kit.ball(trim,m.gold,0,-0.319,0.068,0.046,0.078,0.046);
    flattenDetail(trim);
    kit.rod(ride,m.gold,crown(a,3.235,3.951),crown(a,1.77,4.565),0.022,0.017);
    kit.rod(ride,m.brass,crown(a,0.48,3.625),crown(a,3.11,3.625),0.028,0.021);
    kit.ball(ride,m.warmGlass,...crown(middle,1.66,3.59),0.083,0.102,0.083);
    lights.push({p:crown(middle,1.66,3.50),c:PAL.warm,size:0.32});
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
  kit.lathe(ride,m.gold,0,5.28,0,[[0.19,0],[0.29,0.044],[0.31,0.14],[0.32,0.175]],16);
  kit.ball(ride,m.wine,0,5.466,0,0.292,0.201,0.292);
  for (let i=0; i<8; i++) {
    const a = i*TAU/8;
    const at = (r,y) => [r*Math.cos(a),y,r*Math.sin(a)];
    kit.tube(ride,m.gold,spline([at(0.282,5.39),at(0.329,5.565),at(0.266,5.659),at(0.035,5.733)]),0.024,8,4);
    kit.ball(ride,i%2 ? m.red : m.warmGlass,...at(0.314,5.389),0.047,0.057,0.047);
  }
  kit.ball(ride,m.gold,0,5.759,0,0.072);
  star(kit,ride,m.cross,0,5.918,0,0.139,0.045,6);
  lights.push({p:[0,5.92,0.048],c:PAL.gold,size:0.39});
  led.leds(lights, ride, 12.1);
  // Build ONE prototype carved horse and render all 8 bobbing horses via 5 shared InstancedMeshes (28 -> 5 calls!)
  const protoCoatMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const protoManeMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const protoSaddleMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const protoRoot = new THREE.Group();
  const protoHorse = carouselHorse(kit, protoRoot, m, 0, {
    coat: protoCoatMat, mane: protoManeMat, saddle: protoSaddleMat,
  });
  kit.bake(protoHorse);
  const horseGeos = { coat: null, mane: null, saddle: null, metal: null };
  const metalBatchMat = kit.getBatchMaterial(m.gold);
  for (const child of protoHorse.children) {
    if (!child.isMesh) continue;
    if (child.material === protoCoatMat) horseGeos.coat = child.geometry;
    else if (child.material === protoManeMat) horseGeos.mane = child.geometry;
    else if (child.material === protoSaddleMat) horseGeos.saddle = child.geometry;
    else if (child.material === metalBatchMat || child.material === m.gold) horseGeos.metal = child.geometry;
  }
  protoCoatMat.dispose();
  protoManeMat.dispose();
  protoSaddleMat.dispose();

  const horseCoatHexes = [0xfff2d9, 0xf3d7a7, 0xffebcf, 0xe9be80];
  const horseCoatSharedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: new THREE.Color(0x684425), emissiveIntensity: 0.47,
    roughness: 0.34, metalness: 0.08, envMapIntensity: 1.35,
  });
  const horseCoatInst = new THREE.InstancedMesh(horseGeos.coat, horseCoatSharedMat, 8);
  const horseSaddleInst = kit.noShadow(new THREE.InstancedMesh(horseGeos.saddle, m.saddle, 8));
  const horseMetalInst = kit.noShadow(new THREE.InstancedMesh(horseGeos.metal, metalBatchMat, 8));
  const horseManeCaramelInst = kit.noShadow(new THREE.InstancedMesh(horseGeos.mane, m.caramel, 4));
  const horseManeGoldInst = kit.noShadow(new THREE.InstancedMesh(horseGeos.mane, m.gold, 4));
  const tmpCoatCol = new THREE.Color();
  for (let i = 0; i < 8; i++) {
    const a = TAU * i / 8;
    const x = 2.13 * Math.cos(a);
    const z = 2.13 * Math.sin(a);
    kit.cylinder(ride, m.brass, x, 2.076, z, 0.035, 0.035, 3.10, 5, true);
    kit.cylinder(ride, m.gold, x, 3.56, z, 0.060, 0.060, 0.135, 8);
    const horse = kit.group(ride, x, 1.52, z, -a);
    carousel.horses.push({ m: horse, ph: a });
    tmpCoatCol.setHex(horseCoatHexes[i % horseCoatHexes.length]);
    horseCoatInst.setColorAt(i, tmpCoatCol);
  }
  if (horseCoatInst.instanceColor) horseCoatInst.instanceColor.needsUpdate = true;
  ride.add(horseCoatInst, horseSaddleInst, horseMetalInst, horseManeCaramelInst, horseManeGoldInst);
  carousel.syncHorses = () => {
    for (let i = 0; i < carousel.horses.length; i++) {
      const hm = carousel.horses[i].m;
      hm.updateMatrix();
      horseCoatInst.setMatrixAt(i, hm.matrix);
      horseSaddleInst.setMatrixAt(i, hm.matrix);
      horseMetalInst.setMatrixAt(i, hm.matrix);
      if (i % 2 === 0) horseManeCaramelInst.setMatrixAt(i >> 1, hm.matrix);
      else horseManeGoldInst.setMatrixAt(i >> 1, hm.matrix);
    }
    horseCoatInst.instanceMatrix.needsUpdate = true;
    horseSaddleInst.instanceMatrix.needsUpdate = true;
    horseMetalInst.instanceMatrix.needsUpdate = true;
    horseManeCaramelInst.instanceMatrix.needsUpdate = true;
    horseManeGoldInst.instanceMatrix.needsUpdate = true;
  };
  carousel.syncHorses();
  for (const inst of [horseCoatInst, horseSaddleInst, horseMetalInst, horseManeCaramelInst, horseManeGoldInst]) {
    inst.computeBoundingSphere();
    if (inst.boundingSphere) inst.boundingSphere.radius += 0.35;
  }
  groundPool(pools, g, [-1.6, 0, 1.39], 0.39, [1, 0.63, 0.31], { dist: 12.1 });
  // Warm under-canopy & lateral bounce fill so carved painted horses & brass poles stand out crisply
  const canopyLight = new THREE.PointLight(0xffdfa8, 7.3, 6.8, 1.85);
  canopyLight.position.set(0, 3.12, 0);
  g.add(canopyLight);
  return carousel;
}

function gondola(kit, mount, m, glass) {
  kit.bar(mount, m.brass, [0, 0.12, 0], [0, -0.255, 0], 0.082);
  kit.cylinder(mount, m.gold, 0, -0.225, 0, 0.085, 0.125, 0.13, 6, true);
  kit.lathe(mount, m.wine, 0, 0, 0, [[0.48, -0.48], [0.48, -0.42], [0.36, -0.33], [0.10, -0.252], [0, -0.25]], 6);
  kit.lathe(mount, m.gold, 0, 0, 0, [[0.465, -0.495], [0.5, -0.461], [0.474, -0.414]], 6);
  kit.cylinder(mount, glass, 0, -0.794, 0, 0.414, 0.352, 0.649, 6, true);
  kit.cylinder(mount,m.wine,0,-0.518,0,0.438,0.429,0.09,6,true);
  kit.cylinder(mount,m.gold,0,-0.573,0,0.427,0.423,0.022,6,true);
  kit.cylinder(mount, m.red, 0, -1.145, 0, 0.403, 0.318, 0.15, 6, true);
  kit.cylinder(mount, m.gold, 0, -1.072, 0, 0.418, 0.407, 0.043, 6, true);
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6;
    const corner = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
    const fold = corner(0.417,-0.876);
    kit.rod(mount,m.wine,corner(0.442,-0.526),fold,0.082,0.039,5);
    kit.rod(mount,m.wine,fold,corner(0.399,-1.07),0.039,0.065,5);
    kit.ball(mount,m.gold,...fold,0.055,0.036,0.055);
    kit.rod(mount, m.brass, corner(0.425, -0.458), corner(0.362, -1.118), 0.029, 0.023, 3, true);
  }
  kit.cylinder(mount, m.brass, 0, -1.249, 0, 0.138, 0.053, 0.124, 5, true);
}

function buildFerrisWheel(scene, kit, m, led, pools) {
  const g = kit.group(scene, FERRIS_SITE.x, FERRIS_SITE.y, FERRIS_SITE.z, FERRIS_SITE.yaw);
  g.scale.setScalar(FERRIS_SITE.scale);
  g.name = 'Lantern Ferris wheel';
  const wheel = kit.group(g);
  const R = 8.4;
  const width = 0.37;
  const lights = [];
  const cabinPalette = [0xffbd71, 0xff9060, 0xffdc93];
  const baseCols = cabinPalette.map((c) => new THREE.Color(c));
  const cabinGlass = Array.from({ length: 16 }, (_, i) => ({
    emissive: baseCols[i % 3].clone(),
    emissiveIntensity: 1.15,
  }));
  for (const z of [-1.13, 1.13]) {
    for (const s of [-1, 1]) {
      kit.bar(g, m.iron, [s * 3.26, -11.27, z], [s * 0.21, 0.11, z], 0.26, 0.29);
      kit.bar(g, m.brass, [s * 3.18, -11.04, z + 0.13], [s * 0.22, -0.27, z + 0.13], 0.042, 0.055);
      kit.noShadow(kit.box(g, m.stoneShade, s * 3.26, -11.20, z, 0.81, 0.40, 0.78));
      kit.noShadow(kit.box(g, m.snow, s * 3.26, -10.99, z, 0.85, 0.09, 0.82));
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
        size: z < 0 ? 0.21 : 0.27, ph: f, mode: 1 });
    }
  }
  // Build ONE prototype gondola and instance all 16 swaying cabins via 3 InstancedMeshes + 1 dynamic 16-LED Points (64 -> 4 calls!)
  const protoGlassMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const protoGondola = new THREE.Group();
  gondola(kit, protoGondola, m, protoGlassMat);
  kit.bake(protoGondola);
  const metalBatchMat = kit.getBatchMaterial(m.gold);
  const paintBatchMat = kit.getBatchMaterial(m.wine);
  let gondolaMetalGeo = null;
  let gondolaPaintGeo = null;
  let gondolaGlassGeo = null;
  for (const child of protoGondola.children) {
    if (!child.isMesh) continue;
    if (child.material === protoGlassMat) {
      child.updateMatrix();
      gondolaGlassGeo = child.geometry.clone().applyMatrix4(child.matrix);
    } else if (child.material === metalBatchMat) {
      gondolaMetalGeo = child.geometry;
    } else if (child.material === paintBatchMat) {
      gondolaPaintGeo = child.geometry;
    }
  }
  protoGlassMat.dispose();

  const cabinGlowArr = new Float32Array(16 * 3);
  const cabinGlowAttr = new THREE.InstancedBufferAttribute(cabinGlowArr, 3);
  gondolaGlassGeo.setAttribute('aCabinGlow', cabinGlowAttr);
  const gondolaGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 1.0,
    roughness: 0.62,
  });
  gondolaGlassMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aCabinGlow;\nvarying vec3 vCabinGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCabinGlow = aCabinGlow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCabinGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vCabinGlow;');
  };
  const gondolaMetalInst = kit.noShadow(new THREE.InstancedMesh(gondolaMetalGeo, metalBatchMat, 16));
  const gondolaPaintInst = new THREE.InstancedMesh(gondolaPaintGeo, paintBatchMat, 16);
  const gondolaGlassInst = kit.noShadow(new THREE.InstancedMesh(gondolaGlassGeo, gondolaGlassMat, 16));
  gondolaMetalInst.frustumCulled = false;
  gondolaPaintInst.frustumCulled = false;
  gondolaGlassInst.frustumCulled = false;
  wheel.add(gondolaMetalInst, gondolaPaintInst, gondolaGlassInst);

  const cabins = [];
  const cabinLedSeed = [];
  const chord = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
  for (let i = 0; i < 16; i++) {
    const a = TAU * i / 16;
    const b = a + TAU / 32;
    for (const z of [-width, width]) {
      kit.rod(wheel, m.iron, chord(a, 0.65, z * 0.6), chord(a, R, z), 0.033, 0.026, 3, true);
      kit.rod(wheel, m.brass, chord(a, R, z), chord(b, 7.89, z), 0.029, 0.023, 3, true);
    }
    // Paired S-scrolls meet a pierced rosette halfway between axles.
    for (const s of [-1,1]) {
      const curl = [[0.188,8.34],[0.138,8.12],[0.085,7.956],[0.042,8.116],
        [0.062,8.308],[0.092,8.267],[0.09,8.142],[0.077,8.133]];
      kit.tube(wheel,m.gold,spline(curl.map(([da,r]) => chord(b+s*da,r,width+0.057))),0.029,16,4);
    }
    kit.torus(wheel,m.gold,...chord(b,8.143,width+0.058),0.203,0.035,12,4);
    star(kit,wheel,m.cross,...chord(b,8.143,width+0.055),0.142,0.037,4).rotation.z = b;
    kit.bar(wheel, m.brass, chord(a, R, -width), chord(a, R, width), 0.09);
    kit.bar(wheel, m.iron, chord(a, R, -width), chord(b, R, width), 0.06);
    for (let j = 1; j < 13; j++) {
      lights.push({ p: chord(a, 0.72 + j * 0.58, width + 0.057), c: [PAL.red, PAL.ice, PAL.gold, PAL.red][i % 4],
        size: 0.17, mode: 1, ph: j / 13 + i / 17 });
    }
    const [cx, cy, cz] = chord(a, R, 0.19);
    const cabin = kit.group(wheel, cx, cy, cz);
    cabin.name = 'Ferris gondola';
    cabins.push(cabin);
    cabinLedSeed.push({ p: [cx, cy - 0.74, cz + 0.44], c: [PAL.gold, PAL.red, PAL.warm][i % 3], size: 0.34 });
    gondolaGlassInst.setColorAt(i, baseCols[i % 3]);
    const gCol = cabinGlass[i].emissive;
    const gInt = cabinGlass[i].emissiveIntensity;
    cabinGlowAttr.setXYZ(i, gCol.r * gInt, gCol.g * gInt, gCol.b * gInt);
  }
  if (gondolaGlassInst.instanceColor) gondolaGlassInst.instanceColor.needsUpdate = true;
  cabinGlowAttr.needsUpdate = true;

  const cabinLedPts = led.leds(cabinLedSeed, wheel, 23);
  const cabinLedPos = cabinLedPts.geometry.attributes.position;
  cabinLedPos.setUsage(THREE.DynamicDrawUsage);
  cabinLedPts.frustumCulled = false;

  kit.torus(wheel, m.gold, 0, 0, 0.49, 0.55, 0.11, 14, 3);
  star(kit, wheel, m.cross, 0, 0, 0.54, 0.49, 0.055);
  lights.push({ p: [0, 0, 0.66], c: PAL.gold, size: 0.78 });
  led.leds(lights, wheel, 23);
  if (pools) groundPool(pools, g, [0, -11.4, 0], 0.22, [1.0, 0.72, 0.36], { dist: 23 });
  const hitDisc = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.8, R + 0.8, 2.8, 20), new THREE.MeshBasicMaterial({ visible: false }));
  hitDisc.rotation.x = Math.PI / 2;
  g.add(hitDisc);
  const ferris = { g, hitDisc, wheel, cabins, cabinGlass, angle: 0, boost: 0, waveT: -10, trigger(t) { this.boost = 0.58; this.waveT = t; } };
  const chaseCols = [new THREE.Color(0xffc966), new THREE.Color(0x7be0ff), new THREE.Color(0xff6b8b), new THREE.Color(0x98ffba)];
  const tmpC = new THREE.Color();
  let wasWaveActive = true;
  const syncCabins = () => {
    for (let i = 0; i < cabins.length; i++) {
      const cab = cabins[i];
      cab.updateMatrix();
      gondolaMetalInst.setMatrixAt(i, cab.matrix);
      gondolaPaintInst.setMatrixAt(i, cab.matrix);
      gondolaGlassInst.setMatrixAt(i, cab.matrix);
      const rz = cab.rotation.z;
      cabinLedPos.setXYZ(i, cab.position.x + 0.74 * Math.sin(rz), cab.position.y - 0.74 * Math.cos(rz), cab.position.z + 0.44);
    }
    gondolaMetalInst.instanceMatrix.needsUpdate = true;
    gondolaPaintInst.instanceMatrix.needsUpdate = true;
    gondolaGlassInst.instanceMatrix.needsUpdate = true;
    cabinLedPos.needsUpdate = true;
  };
  syncCabins();
  const update = (t, dt) => {
    ferris.boost *= Math.exp(-0.55 * dt);
    ferris.angle += dt * (0.089 + ferris.boost);
    wheel.rotation.z = ferris.angle;
    for (let i=0; i<cabins.length; i++) {
      const phase = i*TAU/16;
      const sway = 0.029*Math.sin(t*1.72+phase*3) + 0.018*Math.cos(ferris.angle+phase)
        + ferris.boost*0.09*Math.sin(t*2.6+phase);
      cabins[i].rotation.z = -wheel.rotation.z + sway;
    }
    syncCabins();
    const wk = t - ferris.waveT;
    const active = wk >= 0 && wk < 4.2;
    if (active || wasWaveActive) {
      for (let i = 0; i < 16; i++) {
        const mat = cabinGlass[i];
        if (!active) {
          mat.emissive.copy(baseCols[i % 3]);
          mat.emissiveIntensity = 1.15;
        } else {
          const phase = ((wk * 1.45 - i / 16) % 1 + 1) % 1;
          const pulse = Math.exp(-Math.pow((phase - 0.15) * 6.5, 2)) * (1 - smooth(3.0, 4.2, wk));
          tmpC.copy(baseCols[i % 3]).lerp(chaseCols[i % 4], clamp(pulse * 0.9));
          mat.emissive.copy(tmpC);
          mat.emissiveIntensity = 1.15 + pulse * 1.15;
        }
        cabinGlowAttr.setXYZ(i, mat.emissive.r * mat.emissiveIntensity, mat.emissive.g * mat.emissiveIntensity, mat.emissive.b * mat.emissiveIntensity);
      }
      cabinGlowAttr.needsUpdate = true;
      wasWaveActive = active;
    }
  };
  return { ferris, update };
}

function buildCastle(scene, kit, m, led) {
  const g = kit.group(scene, 36, 17.5, -96, -0.38);
  g.name = 'Hilltop fairytale castle';

  // Moonlit Neuschwanstein winter palace palette (rebalanced so stone & crag read sculpted under moonlight rather than flatly self-lit)
  const castleStone = new THREE.MeshStandardMaterial({
    color: 0x8694b4, emissive: new THREE.Color(0x223254), emissiveIntensity: 0.24, roughness: 0.84, metalness: 0.04,
  });
  const castleTrim = new THREE.MeshStandardMaterial({
    color: 0xb8c6e2, emissive: new THREE.Color(0x324670), emissiveIntensity: 0.30, roughness: 0.78, metalness: 0.06,
  });
  const castleRoof = new THREE.MeshStandardMaterial({
    color: 0x26385e, emissive: new THREE.Color(0x101c3a), emissiveIntensity: 0.18, roughness: 0.56, metalness: 0.14,
  });
  const castleSnow = new THREE.MeshStandardMaterial({
    color: 0xdeecff, emissive: new THREE.Color(0x4d6b9c), emissiveIntensity: 0.30, roughness: 0.86, metalness: 0.02,
  });
  const castleGold = new THREE.MeshStandardMaterial({
    color: 0xf8d47c, emissive: new THREE.Color(0xc98c32), emissiveIntensity: 0.46, roughness: 0.24, metalness: 0.76,
  });
  const castleCrag = new THREE.MeshStandardMaterial({
    color: 0x3e4c6b, emissive: new THREE.Color(0x1a263e), emissiveIntensity: 0.16, roughness: 0.92,
  });
  const castleUplight = m.castleUplight;
  const masts = [];
  const lights = [];

  // 1) Sculpted deep alpine crag massif & sweeping moonlit-silver snow terraces grounding the castle solidly into the mountain peak
  kit.ball(g, castleCrag, 0.2, -3.9, -0.2, 12.8, 4.8, 6.6, 10, 6);
  kit.ball(g, castleCrag, -8.8, -4.0, 2.1, 7.2, 4.2, 4.4, 8, 5);
  kit.cylinder(g, castleCrag, -1.0, -5.0, 0.2, 10.6, 15.0, 7.6, 10);
  kit.ball(g, castleSnow, 0.2, -0.60, -0.05, 11.4, 1.30, 5.6, 10, 5);
  kit.ball(g, castleSnow, -8.2, -0.88, 2.15, 6.2, 1.02, 3.6, 8, 4);

  // 2) Stepped arched approach bridge wing climbing from the left ridge to the gatehouse
  const bridgePiers = [-12.6, -10.7, -8.8, -6.9];
  for (let i = 0; i < bridgePiers.length; i++) {
    const px = bridgePiers[i];
    const deckY = 0.72 + i * 0.42;
    kit.box(g, castleStone, px, deckY * 0.5 - 0.5, 2.65, 0.62, deckY + 1.3, 1.55);
    kit.box(g, castleTrim, px, deckY + 0.16, 2.65, 0.74, 0.18, 1.68);
    kit.box(g, castleSnow, px, deckY + 0.32, 3.38, 0.68, 0.16, 0.28);
    // Warm bridge parapet lantern glow
    lights.push({ p: [px, deckY + 0.62, 3.44], c: PAL.warm, size: 0.32 });
    if (i < bridgePiers.length - 1) {
      const nx = bridgePiers[i + 1];
      const nextY = 0.72 + (i + 1) * 0.42;
      const midX = (px + nx) * 0.5;
      const midY = (deckY + nextY) * 0.5;
      // Arched bridge deck + rose-gold under-arch vault uplight accent
      kit.bar(g, castleStone, [px, deckY - 0.05, 2.65], [nx, nextY - 0.05, 2.65], 0.52, 1.44);
      kit.bar(g, castleSnow, [px, deckY + 0.30, 3.36], [nx, nextY + 0.30, 3.36], 0.14, 0.24);
      kit.bar(g, castleSnow, [px, deckY + 0.30, 1.94], [nx, nextY + 0.30, 1.94], 0.14, 0.24);
      kit.plane(g, castleUplight, midX, midY - 0.34, 3.34, 1.18, 0.56);
    }
  }

  // 3) Arched illuminated castle gatehouse flanking the south-west forecourt
  const gx = -5.1;
  const gz = 2.55;
  kit.box(g, castleStone, gx, 2.55, gz, 3.25, 5.1, 2.25);
  kit.box(g, castleTrim, gx, 0.35, gz, 3.45, 0.72, 2.45);
  kit.box(g, castleTrim, gx, 5.12, gz, 3.48, 0.26, 2.48);
  kit.box(g, castleSnow, gx, 5.34, gz, 3.54, 0.24, 2.52);
  // Warm rose-gold illuminated vaulted archway portal (localized in gateArch so archLining centers at x=0!)
  const gateArch = kit.group(g, gx, 0.65, gz + 1.06);
  extrude(kit, gateArch, castleUplight, shapeOf(archOutline(1.42, 2.25)), 0, 0, 0, 0.14);
  archLining(kit, gateArch, castleTrim, 1.46, 2.28, 0.22, 0.04, 0.24);
  kit.plane(gateArch, m.distantGlass, 0, 1.07, 0.18, 0.92, 1.55);
  flattenDetail(gateArch);
  lights.push({ p: [gx, 1.88, gz + 1.38], c: PAL.gold, size: 0.56 });
  // Stepped gable crest + gilded heraldic star above gatehouse arch
  extrude(kit, g, castleStone, shapeOf([[-1.55, 0], [0, 1.75], [1.55, 0]]), gx, 5.25, gz + 0.96, 0.26);
  roof(kit, g, { slate: castleRoof, snow: castleSnow, fascia: castleTrim }, {
    x: gx, y: 5.22, z: gz, width: 3.45, depth: 2.55, rise: 1.85, seed: 41, slices: 3,
  });
  star(kit, g, castleGold, gx, 4.05, gz + 1.26, 0.34, 0.08, 8);
  // Twin barbican corner bartizan turrets flanking gatehouse
  for (const s of [-1, 1]) {
    const bx = gx + s * 1.68;
    const bz = gz + 0.72;
    kit.cylinder(g, castleStone, bx, 3.1, bz, 0.58, 0.66, 6.2, 7, true);
    kit.cylinder(g, castleUplight, bx, 0.85, bz, 0.69, 0.72, 1.25, 7, true);
    kit.cylinder(g, castleTrim, bx, 6.12, bz, 0.74, 0.70, 0.28, 7, true);
    kit.cylinder(g, castleSnow, bx, 6.30, bz, 0.72, 0.76, 0.16, 7, true);
    kit.lathe(g, castleRoof, bx, 6.32, bz, [[0, 0], [0.80, 0], [0.50, 0.95], [0, 2.25]], 6);
    kit.lathe(g, castleSnow, bx, 7.20, bz, [[0.48, 0], [0.34, 0.45], [0, 1.38]], 6);
    kit.cylinder(g, castleGold, bx, 8.78, bz, 0.05, 0.06, 0.58, 4, true);
    lights.push({ p: [bx, 4.45, bz + 0.68], c: PAL.warm, size: 0.34 });
  }

  // 4) Grand Two-Tier Neuschwanstein Palas (Main Royal Hall) & Upper Knight's Gallery
  kit.box(g, castleStone, 0.1, 2.75, -0.45, 13.4, 5.5, 4.85);
  kit.box(g, castleUplight, 0.1, 0.88, 1.98, 13.5, 1.38, 0.14); // soft warm rose-gold palas lower uplight wash
  kit.box(g, castleTrim, 0.1, 2.38, -0.45, 13.7, 0.24, 5.12);
  kit.box(g, castleTrim, 0.1, 5.38, -0.45, 13.8, 0.30, 5.20);
  roof(kit, g, { slate: castleRoof, snow: castleSnow, fascia: castleTrim }, {
    x: 0.1, y: 5.48, z: -0.48, width: 13.9, depth: 5.35, rise: 2.55, seed: 27, slices: 6,
  });
  // Moonlit-silver snow-capped ramparts & double-row illuminated Palas gallery windows
  for (let i = -8; i <= 8; i++) {
    const x = 0.1 + i * 0.76;
    const hMerl = 0.56 + (i % 3 === 0 ? 0.18 : 0);
    kit.box(g, castleTrim, x, 5.62, 2.02, 0.44, hMerl, 0.44);
    kit.box(g, castleSnow, x, 5.62 + hMerl * 0.5 + 0.08, 2.02, 0.48, 0.16, 0.48);
    if (i % 2 === 0) {
      // Lower hall lancet + upper grand royal gallery lancet
      kit.plane(g, m.distantGlass, x, 2.08, 2.02, 0.26, 0.76);
      kit.plane(g, m.distantGlass, x, 3.92, 2.02, 0.30, 1.12);
      lights.push({ p: [x, 3.96, 2.10], c: PAL.warm, size: 0.40 });
    }
  }
  // Recessed amber arcade along the front court. Snow breaks the parapet skyline.
  kit.box(g,castleStone,2.09,0.93,3.14,9.78,1.77,0.48);
  kit.box(g,castleTrim,2.09,1.83,3.14,9.94,0.18,0.62);
  for (let i=0; i<13; i++) {
    const x = -2.41+0.75*i;
    kit.box(g,castleTrim,x,2.04,3.14,0.39,0.34,0.48);
    kit.box(g,castleSnow,x,2.26,3.14,0.44,0.12,0.55);
    if (i === 12) continue;
    extrude(kit,g,castleUplight,shapeOf(archOutline(0.49,1.13)),x+0.375,0.535,3.37,0.035);
    kit.plane(g,m.distantGlass,x+0.375,1.03,3.419,0.241,0.63);
    lights.push({p:[x+0.375,1.26,3.49],c:PAL.warm,size:0.39});
  }
  // 3 Gothic gabled palace dormers with gilded spire finials along the Palas roof
  for (const dx of [-3.5, 0.3, 3.9]) {
    kit.box(g, castleStone, dx, 6.28, 1.38, 1.24, 1.48, 1.15);
    kit.plane(g, m.distantGlass, dx, 6.32, 1.98, 0.44, 0.88);
    lights.push({ p: [dx, 6.36, 2.06], c: PAL.gold, size: 0.36 });
    kit.lathe(g, castleRoof, dx, 6.98, 1.38, [[0, 0], [0.88, 0], [0.46, 0.75], [0, 1.62]], 4);
    kit.lathe(g, castleSnow, dx, 7.62, 1.38, [[0.52, 0], [0.24, 0.48], [0, 1.02]], 4);
    kit.cylinder(g, castleGold, dx, 8.78, 1.38, 0.04, 0.055, 0.56, 4, true);
  }

  // 5) Soaring Regal Central Keep Spire with Illuminated Octagonal Lantern Gallery & Gilded Star Crown
  const kx = 0.45;
  const kz = -0.35;
  const kr = 1.48;
  const kh = 12.8;
  kit.cylinder(g, castleStone, kx, kh * 0.5, kz, kr * 0.88, kr * 1.04, kh, 8, true);
  kit.cylinder(g, castleUplight, kx, 3.2, kz, kr * 1.02, kr * 1.08, 2.6, 8, true);
  for (const cy of [6.4, 9.4, 11.2]) {
    kit.cylinder(g, castleTrim, kx, cy, kz, kr * 1.02, kr * 0.96, 0.34, 8, true);
  }
  // Illuminated octagonal upper watch-gallery lantern crown
  kit.cylinder(g, m.distantGlass, kx, 12.05, kz, kr * 0.926, kr * 0.926, 1.25, 8, true);
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    const cx = kx + Math.cos(a) * kr * 0.95;
    const cz = kz + Math.sin(a) * kr * 0.95;
    kit.box(g, castleTrim, cx, 12.05, cz, 0.24, 1.38, 0.24);
  }
  kit.cylinder(g, castleTrim, kx, 12.82, kz, kr * 1.16, kr * 1.08, 0.42, 8, true);
  kit.cylinder(g, castleSnow, kx, 13.08, kz, kr * 1.14, kr * 1.19, 0.22, 8, true);
  // Soaring Prussian-blue conical keep spire + sculpted moonlit-silver snow highlight cap
  kit.lathe(g, castleRoof, kx, 13.10, kz, [
    [0, 0], [kr * 1.22, 0], [kr * 1.16, 0.22], [kr * 0.72, 1.55], [kr * 0.36, 3.15], [0, 4.95],
  ], 8);
  kit.lathe(g, castleSnow, kx, 15.10, kz, [
    [kr * 0.62, 0], [kr * 0.56, 0.28], [kr * 0.32, 1.38], [0, 2.98],
  ], 8);
  // Radiant gilded crown mast & 8-point palace star finial
  kit.cylinder(g, castleGold, kx, 18.42, kz, 0.075, 0.11, 1.25, 6, true);
  kit.ball(g, castleGold, kx, 18.25, kz, 0.24, 0.24, 0.24, 7, 5);
  star(kit, g, castleGold, kx, 19.18, kz, 0.46, 0.09, 8);
  lights.push({ p: [kx, 19.18, kz + 0.15], c: PAL.gold, size: 0.85 });
  lights.push({ p: [kx, 12.05, kz + kr * 1.04], c: PAL.gold, size: 0.62 });
  for (const wy of [7.6, 10.2]) {
    kit.plane(g, m.distantGlass, kx, wy, kz + kr * 0.968, 0.34, 0.92);
    lights.push({ p: [kx, wy + 0.04, kz + kr * 1.02], c: PAL.gold, size: 0.44 });
  }

  // 6) Layered Surrounding Fairytale Turrets (moonlit snow collars, rose-gold uplight bases, gilded finials!)
  masts.push([kx,18.92,kz,1.95]);
  const turrets = [
    [-7.95, 0.25, 6.45, 1.20],
    [-4.85, -1.75, 11.12, 0.955],
    [-2.75, 1.85, 7.65, 1.15],
    [2.95, -2.55, 11.74, 0.885],
    [4.75, 1.55, 8.25, 1.28],
    [7.35, -0.35, 8.77, 0.92],
    [9.15, -1.15, 5.25, 0.92],
  ];
  for (const [x, z, h, r] of turrets) {
    kit.cylinder(g, castleStone, x, h * 0.5, z, r * 0.90, r, h, 8, true);
    // Soft warm rose-gold architectural uplight band near turret base
    kit.cylinder(g, castleUplight, x, Math.min(2.1, h * 0.26), z, r * 1.01, r * 1.04, 1.35, 8, true);
    kit.cylinder(g, castleTrim, x, h - 0.14, z, r * 1.10, r * 1.06, 0.36, 8, true);
    kit.cylinder(g, castleSnow, x, h + 0.10, z, r * 1.08, r * 1.14, 0.18, 8, true);
    const needle = h > 8.5;
    const rise = r * (needle ? 5.32 : 3.22);
    const apexY = h + 0.10 + rise;
    kit.lathe(g,castleRoof,x,h+0.10,z,[[0,0],[1.21*r,0],[1.13*r,rise*0.08],
      [0.65*r,rise*0.31],[0.32*r,rise*0.62],[0,rise]],8);
    kit.lathe(g,castleSnow,x,h+0.10,z,[[0.51*r,rise*0.50],[0.386*r,rise*0.61],
      [0.13*r,rise*0.885],[0,rise]],8);
    if (needle) {
      kit.cylinder(g,castleGold,x,h+rise*0.46+0.10,z,0.51*r,0.545*r,0.11,8,true);
      for (let j=0; j<8; j++) {
        const a = j*TAU/8;
        const pane = kit.plane(g,m.distantGlass,x+Math.sin(a)*r*0.939,h-0.965,
          z+Math.cos(a)*r*0.939,0.22,0.79);
        pane.rotation.y = a;
      }
      masts.push([x,apexY+r*0.63,z,1.44]);
    }
    kit.cylinder(g, castleGold, x, apexY + r * 0.32, z, 0.055, 0.075, r * 0.72, 5, true);
    kit.ball(g, castleGold, x, apexY + r * 0.18, z, 0.14, 0.14, 0.14, 6, 4);
    if (h > 6.5) {
      star(kit, g, castleGold, x, apexY + r * 0.72, z, 0.30, 0.07, 4);
      lights.push({ p: [x, apexY + r * 0.72, z + 0.12], c: PAL.gold, size: 0.44 });
    }
    for (const y of [h * 0.50, h * 0.78]) {
      kit.plane(g, m.distantGlass, x, y, z + r * 0.96, 0.28, 0.74);
      lights.push({ p: [x, y + 0.04, z + r * 1.02], c: PAL.gold, size: 0.42 });
    }
  }

  // One indexed ribbon batch. Each hoist stays pinned while the wave runs to the fly.
  const cloth = new THREE.BufferGeometry();
  const verts = new THREE.BufferAttribute(new Float32Array(masts.length*18*3),3)
    .setUsage(THREE.DynamicDrawUsage);
  const faces = [];
  for (let i=0; i<masts.length; i++) for (let j=0; j<8; j++) {
    const k = i*18+2*j;
    faces.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  cloth.setAttribute('position',verts);
  cloth.setIndex(faces);
  const flutter = t => {
    for (let i=0; i<masts.length; i++) {
      const [x,y,z,length] = masts[i];
      for (let j=0; j<=8; j++) {
        const u = j/8, phase = t*3.45-i*1.8-u*6.1;
        const cx = x+u*length, cz = z+u*0.285*Math.cos(phase);
        const cy = y-0.19+u*(0.122*Math.sin(phase)-0.105);
        const half = 0.19*(1-0.97*u);
        const k = i*18+j*2;
        verts.setXYZ(k,cx,cy+half,cz);
        verts.setXYZ(k+1,cx,cy-half,cz);
      }
    }
    verts.needsUpdate = true;
  };
  flutter(0);
  cloth.computeBoundingSphere();
  cloth.boundingSphere.radius += 0.66;
  const silk = new THREE.MeshStandardMaterial({color:0xffcb53,emissive:0xff9e25,
    emissiveIntensity:0.71,roughness:0.5,flatShading:true,side:THREE.DoubleSide});
  kit.mesh(g,cloth,silk).name = 'Keep pennants';
  led.leds(lights, g, 34);
  const hitBox = new THREE.Mesh(new THREE.BoxGeometry(28, 21, 14), new THREE.MeshBasicMaterial({ visible: false }));
  hitBox.position.set(-0.5, 8.5, 0);
  g.add(hitBox);
  // Hilltop castle sits at z = -96 (outside shadow frustums): skip shadow depth submission entirely.
  kit.noShadow(g);
  return { g, hitBox, flutter, worldPos: new THREE.Vector3(36, 31.5, -96) };
}

function buildArchReflectionProxies(textures, chaletSites, cathedral, carousel, ferris, hearths) {
  const proxies = [];
  const darkHull = new THREE.MeshBasicMaterial({ color: 0x060912 });
  const darkRoof = new THREE.MeshBasicMaterial({ color: 0x0b101d });
  const darkRim = new THREE.MeshBasicMaterial({ color: 0x101420 });
  const awningDarkRed = new THREE.MeshBasicMaterial({ color: 0x2e0c14 });
  const awningCream = new THREE.MeshBasicMaterial({ color: 0x3b3532 });

  // Shared discrete bulb point shader for carousel rim & Ferris wheel rim (eliminates solid orange torus arcs!)
  const rimDotU = { uPixel: { value: 0.002 }, uGain: { value: 1.0 }, uTint: { value: new THREE.Color(1, 1, 1) } };
  const rimDotMat = new THREE.ShaderMaterial({
    uniforms: rimDotU,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute float aSize;
      uniform float uPixel;
      varying vec3 vCol;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize / (max(-mv.z, 0.1) * max(uPixel, 0.0001)), 1.5, 16.0);
        vCol = color;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uGain;
      uniform vec3 uTint;
      varying vec3 vCol;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        if (r >= 1.0) discard;
        float core = 1.0 - smoothstep(0.08, 0.44, r);
        float halo = exp(-5.0 * r * r) * 0.42;
        gl_FragColor = vec4(clamp(vCol * uTint * (core * 1.55 + halo) * uGain, 0.0, 2.3), 1.0);
      }
    `,
  });

  // 1) Royal Palace Gothic Chapel reflection proxy (synced with (-18.5, 0, -21.5, yaw=0.60))
  const cathProxy = new THREE.Group();
  cathProxy.position.set(-18.5, 0, -21.5);
  cathProxy.rotation.y = 0.60;
  const nave = new THREE.Mesh(new THREE.BoxGeometry(6.3, 5.8, 8.5), darkHull);
  nave.position.set(0, 2.9, -0.6);
  cathProxy.add(nave);
  const gableRoof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 3.6, 4), darkRoof);
  gableRoof.position.set(0, 7.6, -0.6);
  gableRoof.rotation.y = Math.PI / 4;
  cathProxy.add(gableRoof);
  const towerMesh = new THREE.Mesh(new THREE.BoxGeometry(2.96, 12.4, 2.96), darkHull);
  towerMesh.position.set(4.07, 6.2, 0.93);
  cathProxy.add(towerMesh);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(1.85, 5.2, 6), darkRoof);
  spire.position.set(4.07, 15.0, 0.93);
  cathProxy.add(spire);

  const roseReflMat = new THREE.MeshBasicMaterial({ map: textures.rose, color: new THREE.Color(1.45, 1.34, 1.24) });
  const roseDisc = new THREE.Mesh(new THREE.CircleGeometry(1.42, 24), roseReflMat);
  roseDisc.position.set(0, 6.03, 3.84);
  cathProxy.add(roseDisc);

  const clockReflMat = new THREE.MeshBasicMaterial({ map: textures.clock, color: new THREE.Color(1.30, 1.12, 0.82) });
  const clockDisc = new THREE.Mesh(new THREE.CircleGeometry(1.02, 20), clockReflMat);
  clockDisc.position.set(4.07, 8.85, 2.48);
  cathProxy.add(clockDisc);

  const lancetReflMat = new THREE.MeshBasicMaterial({ map: textures.lancet, color: new THREE.Color(1.32, 1.18, 0.96) });
  for (const s of [-1, 1]) {
    const lw = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 3.7), lancetReflMat);
    lw.position.set(s * 2.31, 3.05, 3.74);
    cathProxy.add(lw);
  }
  const crossReflMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.55, 1.16, 0.50) });
  const crossMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.86, 0.24), crossReflMat);
  crossMesh.position.set(4.07, 17.85, 0.93);
  cathProxy.add(crossMesh);
  // Subtle dark outer flying-buttress pier silhouettes matching the grander nave profile
  for (const bz of [-4.18, -1.98, 0.82]) {
    const bp = new THREE.Mesh(new THREE.BoxGeometry(0.54, 4.8, 0.54), darkHull);
    bp.position.set(-4.34, 2.4, bz);
    cathProxy.add(bp);
  }
  proxies.push(cathProxy);

  // 2) 10 Chalets reflection proxies (dark hulls + synced honey-amber window warmth + darkened room shutters!)
  const chaletBaseCols = [
    new THREE.Color(1.10, 0.92, 0.62),
    new THREE.Color(1.04, 0.78, 0.50),
    new THREE.Color(1.14, 1.02, 0.80),
    new THREE.Color(0.66, 0.54, 0.36),
  ];
  const chaletReflMats = chaletBaseCols.map((c) => tintChaletWindows(
    new THREE.MeshBasicMaterial({ map: textures.chalet, color: c.clone() }),
  ));
  const chaletsGroup = new THREE.Group();
  for (const s of chaletSites) {
    const cg = new THREE.Group();
    cg.position.set(s.x, 0, s.z);
    cg.rotation.y = s.yaw;
    const body = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), darkHull);
    body.position.y = s.h * 0.5;
    cg.add(body);
    const rf = new THREE.Mesh(new THREE.ConeGeometry(Math.max(s.w, s.d) * 0.76, s.w * (s.tall ? 0.62 : 0.44), 4), darkRoof);
    rf.position.y = s.h + s.w * (s.tall ? 0.31 : 0.22);
    rf.rotation.y = Math.PI / 4;
    cg.add(rf);
    const frontWin = new THREE.Mesh(new THREE.PlaneGeometry(s.w * 0.94, s.h * 0.88), chaletReflMats[s.variant]);
    frontWin.position.set(0, s.h * 0.5, s.d * 0.5 + 0.04);
    cg.add(frontWin);
    // Sync darkened shutter blocks into chalet reflection so lit/unlit rooms match main scene!
    const shutH = s.h * 0.30;
    const shutW = s.w * 0.30;
    if (s.dimPattern === 1 || s.dimPattern === 3) {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(shutW, shutH), darkHull);
      sh.position.set(-s.w * 0.25, s.h * 0.77, s.d * 0.5 + 0.06);
      cg.add(sh);
    }
    if (s.dimPattern === 2 || s.dimPattern === 3) {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(shutW, shutH), darkHull);
      sh.position.set(s.w * 0.25, s.h * 0.77, s.d * 0.5 + 0.06);
      cg.add(sh);
    }
    if (s.dimPattern === 4) {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(shutW, shutH), darkHull);
      sh.position.set(s.w * 0.25, s.h * 0.38, s.d * 0.5 + 0.06);
      cg.add(sh);
    }
    for (const side of [-1, 1]) {
      const sideWin = new THREE.Mesh(new THREE.PlaneGeometry(s.d * 0.84, s.h * 0.76), chaletReflMats[s.variant]);
      sideWin.position.set(side * (s.w * 0.5 + 0.04), s.h * 0.5, 0);
      sideWin.rotation.y = side * Math.PI / 2;
      cg.add(sideWin);
      if (s.dimPattern > 0 && ((s.dimPattern % 2 === 0 && side > 0) || (s.dimPattern % 2 === 1 && side < 0))) {
        const ssh = new THREE.Mesh(new THREE.PlaneGeometry(s.d * 0.48, shutH), darkHull);
        ssh.position.set(side * (s.w * 0.5 + 0.06), s.h * 0.77, 0);
        ssh.rotation.y = side * Math.PI / 2;
        cg.add(ssh);
      }
    }
    chaletsGroup.add(cg);
  }
  proxies.push(chaletsGroup);

  // 3) Stalls (textured market backdrop + dark counter, posts & striped awning — NO solid orange block!), Archway & Braziers
  const plazaProxy = new THREE.Group();
  const warmProxyMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.38, 0.92, 0.46) });
  const marketReflMat = new THREE.MeshBasicMaterial({ map: textures.market, color: new THREE.Color(1.08, 0.88, 0.62) });
  const stallSpecs = [[-15.0, 5.5, 0.76], [15.2, 3.5, -1.02], [-7.8, -16.5, 0.34]];
  for (const [x, z, yaw] of stallSpecs) {
    const sg = new THREE.Group();
    sg.position.set(x, 0, z);
    sg.rotation.y = yaw;
    // Dark lower counter & rear wall frame
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.02, 1.08, 1.56), darkHull);
    counter.position.set(0, 0.54, 0.14);
    sg.add(counter);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(2.98, 2.38, 0.16), darkHull);
    backWall.position.set(0, 1.39, -0.79);
    sg.add(backWall);
    // Textured warm market shelf display recessed inside the stall frame
    const interior = new THREE.Mesh(new THREE.PlaneGeometry(2.68, 1.46), marketReflMat);
    interior.position.set(0, 1.76, -0.68);
    sg.add(interior);
    // Front wooden posts + beam + 2 small warm hanging lanterns
    for (const ps of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.6, 0.16), darkHull);
      post.position.set(ps * 1.39, 1.30, 0.80);
      sg.add(post);
      const lan = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), warmProxyMat);
      lan.position.set(ps * 1.39, 2.01, 0.99);
      sg.add(lan);
    }
    // Simplified striped pitched awning roof
    for (let st = 0; st < 6; st++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 2.15), st % 2 ? awningCream : awningDarkRed);
      strip.position.set((st - 2.5) * 0.56, 2.86, 0.14);
      strip.rotation.x = 0.24;
      sg.add(strip);
    }
    plazaProxy.add(sg);
  }
  // Royal Lantern Obelisks flanking Main Palace portico steps proxy
  const archProxy = new THREE.Group();
  archProxy.position.set(0, 0, -31.8);
  for (const sx of [-11.6, 11.6]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.76, 3.4, 0.76), darkHull);
    p.position.set(sx, 1.7, 0);
    archProxy.add(p);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), warmProxyMat);
    l.position.set(sx, 3.86, 0);
    archProxy.add(l);
  }
  plazaProxy.add(archProxy);
  proxies.push(plazaProxy);

  // Brazier multi-lobe staggered flame proxies (replaces single stiff glowing cone!; toned -15% to match restrained foreground)
  const fireHotMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.40, 0.70, 0.20) });
  const fireTipMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.98, 0.22, 0.042) });
  const brazierProxies = BRAZIER_SITES.map((bs) => {
    const bg = new THREE.Group();
    bg.position.set(bs.x, 0, bs.z);
    bg.rotation.y = bs.yaw;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 0.78, 8), darkHull);
    bowl.position.y = 0.39;
    bg.add(bowl);
    const flames = [];
    const specs = [[0.0, 1.12, 0.0, 0.16, 0.66, fireHotMat], [-0.14, 1.02, 0.09, 0.12, 0.48, fireTipMat], [0.13, 1.00, -0.08, 0.11, 0.44, fireTipMat]];
    for (const [fx, fy, fz, fr, fh, fm] of specs) {
      const msh = new THREE.Mesh(new THREE.ConeGeometry(fr, fh, 6), fm);
      msh.position.set(fx, fy, fz);
      bg.add(msh);
      flames.push({ msh, baseY: fy });
    }
    proxies.push(bg);
    return flames;
  });

  // 4) Carousel reflection proxy (synced to (18.5, 0, -16.5))
  const carProxy = new THREE.Group();
  carProxy.position.set(18.5, 0, -16.5);
  const carSpin = new THREE.Group();
  carProxy.add(carSpin);
  const carBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.3, 0.5, 16), darkHull);
  carBase.position.y = 0.25;
  carProxy.add(carBase);
  const carRoof = new THREE.Mesh(new THREE.ConeGeometry(3.3, 1.6, 16), darkRoof);
  carRoof.position.y = 4.6;
  carSpin.add(carRoof);
  const carDarkRim = new THREE.Mesh(new THREE.TorusGeometry(3.22, 0.09, 6, 28), darkRim);
  carDarkRim.rotation.x = Math.PI / 2;
  carDarkRim.position.y = 3.88;
  carSpin.add(carDarkRim);
  const carBulbPos = [], carBulbCol = [], carBulbSz = [];
  for (let i = 0; i < 24; i++) {
    const a = TAU * i / 24;
    carBulbPos.push(Math.cos(a) * 3.26, 3.92, Math.sin(a) * 3.26);
    const col = i % 3 === 1 ? [1.0, 0.92, 0.72] : [1.0, 0.72, 0.34];
    carBulbCol.push(...col);
    carBulbSz.push(0.24);
  }
  const carBulbGeo = new THREE.BufferGeometry();
  carBulbGeo.setAttribute('position', new THREE.Float32BufferAttribute(carBulbPos, 3));
  carBulbGeo.setAttribute('color', new THREE.Float32BufferAttribute(carBulbCol, 3));
  carBulbGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(carBulbSz, 1));
  carSpin.add(new THREE.Points(carBulbGeo, rimDotMat));
  proxies.push(carProxy);

  // 5) Ferris wheel reflection proxy (synced to relocated FERRIS_SITE outside NE Colonnade)
  const ferrisProxy = new THREE.Group();
  ferrisProxy.position.set(FERRIS_SITE.x, FERRIS_SITE.y, FERRIS_SITE.z);
  ferrisProxy.rotation.y = FERRIS_SITE.yaw;
  ferrisProxy.scale.setScalar(FERRIS_SITE.scale);
  const ferrisWheelProxy = new THREE.Group();
  ferrisProxy.add(ferrisWheelProxy);
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(8.4, 0.11, 6, 48), darkRim);
  ferrisWheelProxy.add(wheelRim);
  const fwPos = [], fwCol = [], fwSz = [];
  for (let i = 0; i < 64; i++) {
    const a = TAU * i / 64;
    fwPos.push(Math.cos(a) * 8.4, Math.sin(a) * 8.4, 0.42);
    const col = i % 3 === 0 ? [1.0, 0.94, 0.78] : [1.0, 0.74, 0.34];
    fwCol.push(...col);
    fwSz.push(0.32);
  }
  const fwGeo = new THREE.BufferGeometry();
  fwGeo.setAttribute('position', new THREE.Float32BufferAttribute(fwPos, 3));
  fwGeo.setAttribute('color', new THREE.Float32BufferAttribute(fwCol, 3));
  fwGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(fwSz, 1));
  ferrisWheelProxy.add(new THREE.Points(fwGeo, rimDotMat));

  const cabRoofGeo = new THREE.ConeGeometry(0.46, 0.24, 6);
  const cabGlassGeo = new THREE.CylinderGeometry(0.38, 0.33, 0.58, 6);
  const cabReflMats = ferris.cabinGlass.map((cg) => new THREE.MeshBasicMaterial({ color: cg.emissive.clone().multiplyScalar(0.92) }));
  const cabPivots = [];
  for (let i = 0; i < 16; i++) {
    const a = TAU * i / 16;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * 8.4, Math.sin(a) * 8.4, 0.19);
    const roofM = new THREE.Mesh(cabRoofGeo, darkHull);
    roofM.position.y = -0.36;
    pivot.add(roofM);
    // Exact -0.794 vertical hang offset preserved under counter-rotation!
    const glassM = new THREE.Mesh(cabGlassGeo, cabReflMats[i]);
    glassM.position.y = -0.794;
    pivot.add(glassM);
    ferrisWheelProxy.add(pivot);
    cabPivots.push(pivot);
  }
  proxies.push(ferrisProxy);

  const tmpTint = new THREE.Color(1, 1, 1);
  const baseRose = new THREE.Color(1.45, 1.34, 1.24);
  const baseClock = new THREE.Color(1.30, 1.12, 0.82);
  const baseLancet = new THREE.Color(1.32, 1.18, 0.96);
  const baseWarm = new THREE.Color(1.38, 0.92, 0.46);
  const baseMarket = new THREE.Color(1.08, 0.88, 0.62);

  function sync(state) {
    const intro = state?.S?.intro ?? I.full + 3;
    const running = smooth(I.village, I.village + 1.5, intro);
    const waveBoost = state?.waveBoost ?? 0;
    const winGain = state?.themeState?.windowGain ?? 1.0;
    const wt = state?.themeState?.windowTint;
    if (wt) tmpTint.setRGB(wt[0], wt[1], wt[2]); else tmpTint.setRGB(1, 1, 1);

    const cScale = mix(0.42, 1.0, running) * winGain;
    for (let i = 0; i < chaletReflMats.length; i++) {
      chaletReflMats[i].color.copy(chaletBaseCols[i]).multiply(tmpTint).multiplyScalar(cScale + waveBoost * 0.45);
    }
    roseReflMat.color.copy(baseRose).multiplyScalar(mix(0.65, 1.0, running) + waveBoost * 0.35);
    clockReflMat.color.copy(baseClock).multiply(tmpTint).multiplyScalar(mix(0.55, 1.0, running) * winGain + waveBoost * 0.25);
    lancetReflMat.color.copy(baseLancet).multiplyScalar(mix(0.65, 1.0, running) + waveBoost * 0.28);
    warmProxyMat.color.copy(baseWarm).multiply(tmpTint).multiplyScalar(mix(0.65, 1.0, running) * winGain);
    marketReflMat.color.copy(baseMarket).multiply(tmpTint).multiplyScalar(mix(0.55, 1.0, running) * winGain);

    rimDotU.uPixel.value = state?.reflPixel || 0.002;
    rimDotU.uGain.value = mix(0.50, 1.0, running) * winGain;
    rimDotU.uTint.value.copy(tmpTint);

    carSpin.rotation.y = carousel.spin.rotation.y;
    ferrisWheelProxy.rotation.z = ferris.angle;
    for (let i = 0; i < 16; i++) {
      cabPivots[i].rotation.z = ferris.cabins[i].rotation.z;
      cabReflMats[i].color.copy(ferris.cabinGlass[i].emissive).multiplyScalar(ferris.cabinGlass[i].emissiveIntensity * 0.78 * winGain);
    }
    const t = state?.t ?? 0;
    for (let i = 0; i < brazierProxies.length; i++) {
      const age = t - hearths[i].brazier.stoke;
      const boost = age >= 0 ? Math.exp(-1.68 * age) : 0;
      const group = brazierProxies[i];
      for (let j = 0; j < group.length; j++) {
        const sy = 1 + boost * 0.52 + 0.14 * Math.sin(t * (10.5 + j * 2.3) + i * 3.1 + j * 2.1);
        group[j].msh.scale.set(1 + boost * 0.14, sy, 1 + boost * 0.14);
        group[j].msh.position.y = group[j].baseY + (sy - 1) * 0.16;
      }
    }
  }

  return { proxies, sync };
}

export function buildArchitecture(scene, textures, ledSys) {
  const kit = createModelKit();
  const root = kit.group(scene);
  root.name = 'Christmas village architecture';
  const chaletBaseTints = [0xffe6b2, 0xffc688, 0xfff3d8, 0xe6be8a].map((hex) => new THREE.Color(hex));
  const chaletBaseGains = [0.92, 0.76, 0.88, 0.46];
  const chaletsMats = chaletBaseTints.map((tint, i) => tintChaletWindows(
    texturedGlow(textures.chalet, tint, chaletBaseGains[i] * 0.45),
  ));
  const archSnowMat = new THREE.MeshStandardMaterial({
    color: 0xe8f0fc, emissive: new THREE.Color(0x283e64), emissiveIntensity: 0.045, roughness: 0.88, metalness: 0.02,
  });
  // Palace-harmonized warm French limestone materials for Royal Palace Chapel, Kiosks & Guard Obelisks
  // (calmed flat emissive so moonlight, lanterns & N8AO carve real architectural relief while stained glass & clock shine!)
  const palaceStoneMat = new THREE.MeshStandardMaterial({
    color: 0xc8baa6, emissive: new THREE.Color(0x3a2a1a), emissiveIntensity: 0.04, roughness: 0.84, metalness: 0.03,
  });
  const palaceStoneEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xe6dac6, emissive: new THREE.Color(0x4a3622), emissiveIntensity: 0.045, roughness: 0.74, metalness: 0.04,
  });
  // Lustrous painted carousel-horse coats with subtle warm bounce lift so horses read crisply against dark base
  const horseCoats = [0xfff2d9, 0xf3d7a7, 0xffebcf, 0xe9be80].map((hex) => new THREE.MeshStandardMaterial({
    color: hex, emissive: new THREE.Color(0x684425), emissiveIntensity: 0.47, roughness: 0.34, metalness: 0.08, envMapIntensity: 1.35,
  }));
  const bayGlassMat = new THREE.MeshStandardMaterial({
    color: 0xdbeeff, transparent: true, opacity: 0.16, roughness: 0.10, metalness: 0.28, depthWrite: false,
  });
  const castleUplightMat = new THREE.MeshStandardMaterial({
    color: 0xf4ae82, emissive: new THREE.Color(0xe68a5e), emissiveIntensity: 0.56, roughness: 0.72, metalness: 0.04,
  });
  const m = {
    snow: archSnowMat, ice: kit.mat(0xb4d2f1, 'ice'), slate: kit.mat(0x1f2d47, 'paint'),
    stone: palaceStoneMat, stoneShade: kit.mat(0x6e645d), stoneEdge: palaceStoneEdgeMat,
    oak: kit.mat(0x744d33), fascia: kit.mat(0x442a20), dark: kit.mat(0x1d151a), plaster: kit.mat(0xe6d6bc),
    green: kit.mat(0x163f28), pineTip: new THREE.MeshStandardMaterial({ color: 0x34613b, roughness: 0.86, side: THREE.DoubleSide }),
    gold: kit.mat(0xe8bf68, 'metal'), brass: kit.mat(0xc89a4c, 'metal'), copper: kit.mat(0xc5753a, 'metal'),
    iron: kit.mat(0x282830, 'metal'), charcoal: kit.mat(0x282329), red: kit.mat(0xb01b2e, 'paint'),
    wine: kit.mat(0x5e1624, 'paint'), cream: kit.mat(0xf5ead8, 'paint'), canopyGold: kit.mat(0xe8c47a, 'paint'),
    skin: kit.mat(0xe6a681, 'paint'), rouge: kit.mat(0x992e38, 'paint'),
    porcelain: kit.mat(0xc8b5a4, 'paint'), caramel: kit.mat(0xb2774b, 'paint'),
    horseCoats, saddle: new THREE.MeshStandardMaterial({ color: 0xb41438, roughness: 0.82, metalness: 0.04,
      emissive: new THREE.Color(0x3a0814), emissiveIntensity: 0.20, envMapIntensity: 0.85 }),
    bayGlass: bayGlassMat,
    castleUplight: castleUplightMat,
    timber: [0x4f2c24, 0x3f3028, 0x2c4036, 0x865b3c, 0x52372f, 0x3c324d].map((color) => kit.mat(color)),
    chalet: chaletsMats[0],
    chalets: chaletsMats,
    clock: texturedGlow(textures.clock, 0xffdda4, 0.82, 0.68),
    rose: texturedGlow(textures.rose, 0xffefe0, 0.92, 0.62),
    lancet: texturedGlow(textures.lancet, 0xffead1, 0.88, 0.66),
    market: texturedGlow(textures.market, 0xffd7a4, 0.88),
    cross: glowMaterial(0xffbf57, 0.92), warmGlass: glowMaterial(0xffbf72, 0.86),
    guildGold: glowMaterial(0xffcf6e, 0.96), hearthFlue: glowMaterial(0xff7224, 0.92),
    distantGlass: glowMaterial(0xffc272, 1.15), kettleGlow: glowMaterial(0xf0873d, 0.78), ember: glowMaterial(0xff6b14, 0.97),
  };
  const pickables = [];
  const pools = [];
  const plazaStatic = kit.group(root);
  plazaStatic.name = 'Plaza static structures';
  const plazaLights = [];
  const church = buildCathedral(root, kit, m, ledSys, pools);
  const stalls = buildStalls(root, kit, m, ledSys, pools, plazaStatic, plazaLights);
  const entrance = buildEntrance(root, kit, m, ledSys, pools, plazaStatic, plazaLights);
  const hearths = BRAZIER_SITES.map((site, index) => buildBrazier(root, kit, m, ledSys, pools, site, index, plazaStatic));
  for (const bs of BENCH_SITES) bench(root, kit, m, bs.x, bs.z, bs.yaw, plazaStatic);
  if (plazaLights.length) ledSys.leds(plazaLights, plazaStatic);
  const carousel = buildCarousel(root, kit, m, ledSys, pools);
  const wheelSys = buildFerrisWheel(root, kit, m, ledSys, pools);
  const chaletSites = buildChalets(root, kit, m, ledSys, pools);
  buildPlazaCanopy(root, kit, m, ledSys, chaletSites);
  const castle = buildCastle(root, kit, m, ledSys);
  kit.bake(root);

  const { cathedral } = church;
  const { ferris } = wheelSys;
  const { soldiers: nutcrackers } = entrance;
  const braziers = hearths.map(({ brazier }) => brazier);

  // Shadow diet: keep castShadow on primary structural silhouettes; exclude emissives, glass, icicles, greenery, tiny trims & distant castle.
  const noShadowMats = new Set([
    m.lancet, m.rose, m.clock, m.market, m.cross, m.warmGlass, m.guildGold,
    m.hearthFlue, m.distantGlass, m.kettleGlow, m.ember, m.bayGlass, m.castleUplight,
    m.pineTip, LANTERN_CORE_MAT, kit.getBatchMaterial(m.ice), m.ice,
  ]);
  const metalBatchMat = kit.getBatchMaterial(m.gold);
  const matteBatchMat = kit.getBatchMaterial(m.oak);
  const noCastShadowMeshes = [];
  root.traverse((obj) => {
    if (!obj.isMesh || obj.material?.visible === false) return;
    let skip = !!obj.userData?.noCastShadow || noShadowMats.has(obj.material) || !obj.material?.isMeshStandardMaterial;
    // Fine metallic window beads/lantern frames on Cathedral & Nutcracker trims need not cast shadows
    if (!skip && obj.parent === cathedral.g && obj.material === metalBatchMat) skip = true;
    if (!skip && obj.parent === carousel.g && obj.material === metalBatchMat) skip = true;
    if (!skip && obj.parent === carousel.spin && (obj.material === matteBatchMat || obj.material === m.snow)) skip = true;
    for (const nc of nutcrackers) {
      if (!skip && obj.parent === nc.stance && (obj.material === metalBatchMat || obj.material === matteBatchMat)) skip = true;
    }
    if (skip) {
      obj.castShadow = false;
      obj.userData.noCastShadow = true;
      noCastShadowMeshes.push(obj);
    }
  });
  let shadowsSynced = false;
  kit.pick(cathedral.g, 'cathedral', cathedral, pickables);
  if (cathedral.portalHit) {
    cathedral.portalHit.userData.enterRoom = 'chapel';
    delete cathedral.portalHit.userData.cathedral;
  }
  kit.pick(carousel.g, 'carousel', carousel, pickables);
  ferris.hitDisc.userData.ferris = ferris; pickables.push(ferris.hitDisc);
  castle.hitBox.userData.castle = castle; pickables.push(castle.hitBox);
  for (const stall of stalls) kit.pick(stall.g, 'stall', stall, pickables);
  for (const nc of nutcrackers) kit.pick(nc.g, 'nutcracker', nc, pickables);
  for (const brazier of braziers) kit.pick(brazier.g, 'brazier', brazier, pickables);

  const cathedralPos = { x: -18.5, y: 0, z: -21.5, yaw: 0.60, g: cathedral.g };
  const entrancePos = { x: 0, y: 0, z: -31.8, yaw: 0, royalSentinels: true };
  const stallsMeta = [
    { x: -15.0, z: 5.5, yaw: 0.76, kind: 'cocoa' },
    { x: 15.2, z: 3.5, yaw: -1.02, kind: 'bakery' },
    { x: -7.8, z: -16.5, yaw: 0.34, kind: 'gifts' },
  ];

  // Static world-space contact shadow footprints (Contract C)
  const contactStatic = [
    // Royal Palace Chapel (Cathedral) nave + bell tower + steps
    { type: 'roundedBox', x: -18.5 - 0.6 * Math.sin(0.60), z: -21.5 - 0.6 * Math.cos(0.60), rx: 3.6, rz: 4.9, yaw: 0.60, strength: 0.68, softness: 0.85, height: 0, visible: true },
    { type: 'roundedBox', x: -18.5 + 4.07 * Math.cos(0.60) + 0.93 * Math.sin(0.60), z: -21.5 - 4.07 * Math.sin(0.60) + 0.93 * Math.cos(0.60), rx: 1.85, rz: 1.85, yaw: 0.60, strength: 0.66, softness: 0.65, height: 0, visible: true },
    // 3 Royal Winter Kiosks
    ...stallsMeta.map((st) => ({
      type: 'roundedBox', x: st.x, z: st.z, rx: 1.65, rz: 1.05, yaw: st.yaw,
      strength: 0.58, softness: 0.45, height: 0, visible: true,
    })),
    // Carousel circular platform
    { type: 'ellipse', x: 18.5, z: -16.5, rx: 3.65, rz: 3.65, yaw: 0, strength: 0.62, softness: 0.72, height: 0, visible: true },
    // Royal Lantern Obelisks & Nutcracker Sentinels flanking Main Palace portico
    ...[[-11.6, 0], [11.6, 0]].map(([lx, lz]) => ({
      type: 'roundedBox',
      x: lx,
      z: -31.8 + lz,
      rx: 0.68, rz: 0.68, yaw: 0, strength: 0.58, softness: 0.38, height: 0, visible: true,
    })),
    // 2 Braziers + 2 Benches (synced with staggered BRAZIER_SITES & BENCH_SITES)
    ...BRAZIER_SITES.map((bs) => ({
      type: 'ellipse', x: bs.x, z: bs.z, rx: 0.76, rz: 0.76, yaw: bs.yaw, strength: 0.56, softness: 0.38, height: 0, visible: true,
    })),
    ...BENCH_SITES.map((bs) => ({
      type: 'roundedBox', x: bs.x, z: bs.z, rx: 1.08, rz: 0.52, yaw: bs.yaw, strength: 0.52, softness: 0.32, height: 0, visible: true,
    })),
    // Ferris wheel base footings (synced with relocated & scaled FERRIS_SITE)
    ...[[-3.26, -1.13], [3.26, -1.13], [-3.26, 1.13], [3.26, 1.13]].map(([lx, lz]) => {
      const sx = lx * FERRIS_SITE.scale;
      const sz = lz * FERRIS_SITE.scale;
      return {
        type: 'roundedBox',
        x: FERRIS_SITE.x + sx * Math.cos(FERRIS_SITE.yaw) + sz * Math.sin(FERRIS_SITE.yaw),
        z: FERRIS_SITE.z - sx * Math.sin(FERRIS_SITE.yaw) + sz * Math.cos(FERRIS_SITE.yaw),
        rx: 0.56, rz: 0.56, yaw: FERRIS_SITE.yaw, strength: 0.58, softness: 0.42, height: 0, visible: true,
      };
    }),
  ];

  const refl = buildArchReflectionProxies(textures, chaletSites, cathedral, carousel, ferris, hearths);

  const baseWarmGlassCol = new THREE.Color(0xffb864);
  const baseMarketCol = new THREE.Color(0xffce91);
  const baseClockCol = new THREE.Color(0xffdda4);
  const tmpWinTint = new THREE.Color(1, 1, 1);

  function update(t, dt, S, pixel, waveBoost = 0, themeState = null) {
    if (!shadowsSynced) {
      for (let i = 0; i < noCastShadowMeshes.length; i++) noCastShadowMeshes[i].castShadow = false;
      shadowsSynced = true;
    }
    ledSys.update(t, S, pixel);
    const intro = S?.intro ?? I.full + 3;
    const running = smooth(I.village, I.village + 1.5, intro);
    const winGain = themeState?.windowGain ?? 1.0;
    const wt = themeState?.windowTint;
    if (wt) tmpWinTint.setRGB(wt[0], wt[1], wt[2]); else tmpWinTint.setRGB(1, 1, 1);

    for (let i = 0; i < chaletsMats.length; i++) {
      chaletsMats[i].emissive.copy(chaletBaseTints[i]).multiply(tmpWinTint);
      chaletsMats[i].emissiveIntensity = mix(0.32, chaletBaseGains[i], running) * winGain + waveBoost * 0.42;
    }
    m.clock.emissive.copy(baseClockCol).multiply(tmpWinTint);
    m.clock.emissiveIntensity = mix(0.52, 0.76, running) * winGain + waveBoost * 0.25;
    m.rose.emissiveIntensity = mix(0.68, 0.94, running) + waveBoost * 0.34;
    m.lancet.emissiveIntensity = mix(0.68, 0.94, running) + waveBoost * 0.28;
    m.market.emissive.copy(baseMarketCol).multiply(tmpWinTint);
    m.market.emissiveIntensity = mix(0.68, 0.92, running) * winGain + waveBoost * 0.22;
    m.warmGlass.emissive.copy(baseWarmGlassCol).multiply(tmpWinTint);
    m.warmGlass.emissiveIntensity = mix(0.58, 0.86, running) * winGain + waveBoost * 0.32;
    m.guildGold.emissiveIntensity = mix(0.60, 0.96, running) * winGain + waveBoost * 0.34;
    m.distantGlass.emissiveIntensity = mix(0.75, 1.15, running) * mix(0.75, 1.0, winGain);
    m.castleUplight.emissiveIntensity = mix(0.36, 0.58, running) * mix(0.72, 1.0, winGain) + waveBoost * 0.16;

    carousel.boost *= Math.exp(-0.71 * dt);
    carousel.spin.rotation.y += dt * (carousel.speed * mix(0.24, 1, running) + carousel.boost);
    for (const { m: horse, ph } of carousel.horses) horse.position.y = 1.53 + 0.215 * Math.sin(t * 2.55 + 2 * ph);
    carousel.syncHorses?.();
    church.update(t, dt, running);
    entrance.update(t);
    for (const fire of hearths) fire.update(t);
    wheelSys.update(t, dt);
    castle.flutter(t);
  }

  return {
    update,
    pickables,
    pools,
    carousel,
    cathedral,
    braziers,
    nutcrackers,
    ferris,
    castle,
    chaletSites,
    cathedralPos,
    cathedralYaw: 0.60,
    entrancePos,
    stallsMeta,
    reflectionProxies: refl.proxies,
    contactStatic,
    contactDynamic: [],
    updateReflection: refl.sync,
  };
}
