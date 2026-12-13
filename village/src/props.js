import * as THREE from 'three';
import { I, mix, mulberry32, smooth } from './util.js';
import {
  MULTI, PAL, createModelKit, createParticlePool, glowMaterial, makeLantern, ribbonBow, sampleLights, wrappedGift,
} from './architecture.js';

const TAU = Math.PI * 2;
const TR = 7.4;
const LR = 12.6;
const GAUGE = 0.245;
const v3 = (p) => new THREE.Vector3(...p);
const curve = (points, closed = false) => new THREE.CatmullRomCurve3(points.map(v3), closed);

function track(root, kit, m) {
  const sleeper = new THREE.BoxGeometry(0.120, 0.052, 0.71);
  const bottom = sleeper.groups[3];
  sleeper.setIndex([...sleeper.index.array].filter((_, i) => i < bottom.start || i >= bottom.start + bottom.count));
  sleeper.clearGroups();
  const sleepers = new THREE.InstancedMesh(sleeper, m.sleeper, 104);
  sleepers.name = 'Radial oak sleepers';
  const marker = new THREE.Object3D();
  for (let i = 0; i < sleepers.count; i++) {
    const a = TAU * i / sleepers.count;
    marker.position.set(TR * Math.cos(a), 0.032, TR * Math.sin(a));
    marker.rotation.y = -a - Math.PI / 2;
    marker.updateMatrix();
    sleepers.setMatrixAt(i, marker.matrix);
  }
  root.add(sleepers);
  for (const radius of [TR - GAUGE, TR + GAUGE]) {
    kit.lathe(root, m.rail, 0, 0, 0, [[radius + 0.031, 0.058],
      [radius + 0.016, 0.126], [radius - 0.016, 0.126], [radius - 0.031, 0.058]], 100);
  }
}

function wheelSet(kit, parent, m, locations, radius, driving = false) {
  const wheels = [];
  const y = 0.123 + radius;
  for (const x of locations) for (const s of [-1, 1]) {
    const g = kit.group(parent, x, y, s * GAUGE);
    const spokes = driving ? 7 : 5;
    const rimSegments = driving ? 12 : 8;
    kit.torus(g, m.iron, 0, 0, 0, radius - 0.019, 0.021, rimSegments, 3);
    kit.mesh(g, new THREE.RingGeometry(radius - 0.048, radius - 0.022, rimSegments), m.gold, 0, 0, s * 0.019)
      .rotation.y = s < 0 ? Math.PI : 0;
    for (let i = 0; i < spokes; i++) {
      const a = i * TAU / spokes;
      const tip = [(radius - 0.032) * Math.cos(a), (radius - 0.032) * Math.sin(a), 0];
      kit.rod(g, m.red, [0, 0, 0], tip, driving ? 0.025 : 0.019, 0.012, 3, true);
    }
    kit.cylinder(g, m.brass, 0, 0, 0, 0.049, 0.049, 0.058, 6).rotation.x = Math.PI / 2;
    if (driving) kit.box(g, m.brass, radius * 0.38, 0, s * 0.037, 0.036, 0.036, 0.023);
    wheels.push({ g, radius });
  }
  return wheels;
}

function cabRoof(kit, parent, m, x, y, length, width, slope) {
  const profile = [[-width * 0.5, 0], [-width * 0.37, slope * 0.77], [0, slope],
    [width * 0.37, slope * 0.77], [width * 0.5, 0]];
  const shape = new THREE.Shape();
  shape.moveTo(...profile[0]);
  profile.slice(1).forEach((p) => shape.lineTo(...p));
  shape.lineTo(width * 0.5, -0.033);
  shape.lineTo(-width * 0.5, -0.033);
  shape.closePath();
  const roof = kit.mesh(parent, new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false }),
    m.iron, x - length * 0.5, y, 0);
  roof.rotation.y = Math.PI / 2;
  for (const s of [-1, 1]) {
    kit.box(parent, m.gold, x, y - 0.004, s * width / 2, length + 0.025, 0.025, 0.023);
  }
}

function sashWindow(kit, parent, m, x, y, z, width, height, facing) {
  kit.box(parent, m.brass, x, y, z, width + 0.044, height + 0.048, 0.032);
  kit.plane(parent, m.iron, x, y, z + facing * 0.021, width + 0.008, height + 0.012).rotation.y = facing > 0 ? 0 : Math.PI;
  kit.plane(parent, m.coachGlass, x, y, z + facing * 0.028, width, height).rotation.y = facing > 0 ? 0 : Math.PI;
  kit.box(parent, m.brass, x, y, z + facing * 0.036, 0.016, height + 0.014, 0.015);
  kit.box(parent, m.brass, x, y + height * 0.16, z + facing * 0.037, width, 0.012, 0.016);
  kit.box(parent, m.gold, x, y - height * 0.54, z + facing * 0.029, width + 0.063, 0.020, 0.039);
}

function locomotive(root, kit, m, led) {
  const g = kit.group(root);
  g.name = 'Vintage steam locomotive';
  kit.box(g, m.iron, 0, 0.388, 0, 1.455, 0.147, 0.533);
  kit.box(g, m.red, 0.01, 0.444, 0, 1.524, 0.056, 0.581);
  kit.box(g, m.gold, 0.012, 0.447, 0, 1.566, 0.019, 0.590);
  const barrel = (material, x, y, r, width, segments = 14, band = false) => {
    const body = kit.cylinder(g, material, x, y, 0, r, r, width, segments, band);
    body.rotation.z = Math.PI / 2;
    return body;
  };
  barrel(m.red, 0.122, 0.695, 0.238, 0.830);
  for (const x of [-0.213, 0.059, 0.325]) barrel(m.brass, x, 0.695, 0.247, 0.038, 14, true);
  barrel(m.iron, 0.554, 0.695, 0.248, 0.320);
  barrel(m.brass, 0.72, 0.695, 0.247, 0.026, 14, true);
  barrel(m.iron, 0.741, 0.695, 0.218, 0.033, 16);
  barrel(m.gold, 0.771, 0.695, 0.059, 0.031, 10);
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6;
    kit.ball(g, m.brass, 0.761, 0.696 + Math.cos(a) * 0.183, Math.sin(a) * 0.183,
      0.012, 0.019, 0.019, 5, 3);
  }
  kit.cylinder(g, m.brass, 0.529, 0.926, 0, 0.070, 0.111, 0.089, 12);
  kit.lathe(g, m.iron, 0.527, 0.91, 0, [[0.084, 0], [0.077, 0.07], [0.064, 0.17], [0.095, 0.249],
    [0.126, 0.266], [0.126, 0.296], [0.098, 0.306], [0.09, 0.276], [0.058, 0.235]], 10);
  kit.cylinder(g, m.gold, 0.527, 1.195, 0, 0.129, 0.127, 0.031, 12, true);
  kit.cylinder(g, m.brass, 0.02, 0.95, 0, 0.104, 0.128, 0.09, 12);
  kit.ball(g, m.gold, 0.02, 1.015, 0, 0.110, 0.098, 0.11, 10, 6);
  kit.tube(g, m.brass, curve([[0.27, 0.927, 0], [0.28, 1.112, 0], [0.34, 1.154, 0], [0.371, 1.114, 0]]),
    0.019, 8, 4);
  kit.lathe(g, m.gold, 0.37, 0.973, 0, [[0.077, 0], [0.071, 0.027], [0.045, 0.056], [0.03, 0.116], [0, 0.13]], 9);
  kit.ball(g, m.iron, 0.37, 0.962, 0, 0.027, 0.037, 0.027, 6, 4);

  const headlamp = kit.cylinder(g, m.brass, 0.75, 0.89, 0, 0.102, 0.111, 0.144, 12);
  headlamp.rotation.z = -Math.PI / 2;
  kit.torus(g, m.gold, 0.824, 0.89, 0, 0.097, 0.017, 13, 4).rotation.y = Math.PI / 2;
  kit.mesh(g, new THREE.CircleGeometry(0.089, 16), m.headlamp, 0.831, 0.89, 0).rotation.y = Math.PI / 2;
  led.leds([{ p: [0.853, 0.891, 0], c: PAL.white, size: 0.38 }], g, 0);

  kit.box(g, m.red, -0.501, 0.697, 0, 0.439, 0.556, 0.584);
  kit.box(g, m.wine, -0.508, 0.612, 0, 0.413, 0.225, 0.592);
  for (const s of [-1, 1]) {
    sashWindow(kit, g, m, -0.504, 0.82, s * 0.296, 0.267, 0.196, s);
    kit.box(g, m.gold, -0.51, 0.539, s * 0.3, 0.406, 0.017, 0.018);
    kit.box(g, m.brass, -0.726, 0.453, s * 0.293, 0.129, 0.047, 0.15);
    kit.box(g, m.iron, -0.785, 0.37, s * 0.3, 0.107, 0.035, 0.142);
  }
  const rearCab = kit.group(g, -0.733, 0, 0, -Math.PI / 2);
  sashWindow(kit, rearCab, m, 0, 0.82, 0, 0.265, 0.185, 1);
  cabRoof(kit, g, m, -0.511, 1.006, 0.54, 0.666, 0.066);

  kit.bar(g, m.gold, [0.914, 0.173, -0.405], [0.914, 0.173, 0.405], 0.055);
  kit.bar(g, m.iron, [0.759, 0.410, -0.309], [0.759, 0.410, 0.309], 0.073);
  for (let i = -5; i <= 5; i++) {
    const z = i * 0.077;
    kit.bar(g, i % 2 ? m.wine : m.red, [0.775, 0.401, z * 0.78], [0.922, 0.173, z], 0.047);
  }
  kit.box(g, m.brass, 0.812, 0.438, 0, 0.055, 0.051, 0.279);
  const drivers = wheelSet(kit, g, m, [-0.53, -0.066, 0.395], 0.222, true);
  wheelSet(kit, g, m, [0.684], 0.123).forEach((wheel) => drivers.push(wheel));
  const connectingRods = [-1, 1].map((s) => {
    const rod = kit.group(g, 0, 0.345, s * 0.307);
    kit.box(rod, m.brass, -0.067, 0, 0, 1.012, 0.050, 0.032);
    kit.box(rod, m.iron, -0.067, 0.001, s * 0.017, 0.915, 0.016, 0.016);
    for (const x of [-0.53, -0.066, 0.395]) kit.ball(rod, m.gold, x, 0, s * 0.023, 0.043, 0.036, 0.020, 6, 4);
    return rod;
  });
  return { g, wheels: drivers, connectingRods, funnel: [0.527, 1.235, 0] };
}

function passengerCoach(root, kit, m, led, color, name) {
  const g = kit.group(root);
  g.name = name;
  kit.box(g, m.iron, 0, 0.38, 0, 1.36, 0.112, 0.46);
  kit.box(g, m.wine, 0, 0.49, 0, 1.28, 0.172, 0.557);
  kit.box(g, color, 0, 0.68, 0, 1.224, 0.446, 0.546);
  kit.box(g, m.cream, 0, 0.754, 0, 1.226, 0.251, 0.562);
  kit.box(g, m.gold, 0, 0.532, 0, 1.24, 0.018, 0.572);
  kit.box(g, m.gold, 0, 0.874, 0, 1.25, 0.025, 0.572);
  cabRoof(kit, g, m, 0, 0.908, 1.383, 0.638, 0.063);
  const lights = [];
  for (const side of [-1, 1]) {
    for (const x of [-0.456, -0.152, 0.152, 0.456]) sashWindow(kit, g, m, x, 0.747, side * 0.288, 0.198, 0.169, side);
    for (const x of [-0.53, -0.265, 0, 0.265, 0.53]) {
      const accent = kit.box(g, m.brass, x, 0.515, side * 0.282, 0.043, 0.040, 0.018);
      accent.rotation.z = Math.PI / 4;
    }
    for (let i = 0; i < 12; i++) {
      lights.push({ p: [mix(-0.651, 0.651, i / 11), 0.921, side * 0.336],
        c: i % 3 ? PAL.warm : PAL.red, size: 0.11, ph: i / 11 });
    }
  }
  for (const end of [-1, 1]) {
    const panel = kit.group(g, end * 0.629, 0, 0, end * Math.PI / 2);
    kit.box(panel, m.brass, 0, 0.676, 0.025, 0.247, 0.366, 0.044);
    kit.box(panel, color, 0, 0.676, 0.049, 0.213, 0.336, 0.027);
    sashWindow(kit, panel, m, 0, 0.750, 0.065, 0.138, 0.133, 1);
    kit.box(panel, m.iron, 0, 0.415, 0.085, 0.455, 0.057, 0.155);
    for (const side of [-1, 1]) kit.rod(panel, m.gold, [side * 0.165, 0.44, 0.08], [side * 0.165, 0.838, 0.08], 0.018);
  }
  led.leds(lights, g, 0);
  return { g, wheels: wheelSet(kit, g, m, [-0.455, 0.455], 0.143) };
}

function giftCoach(root, kit, m, led) {
  const g = kit.group(root);
  g.name = 'Christmas gift flatbed';
  kit.box(g, m.iron, 0, 0.38, 0, 1.29, 0.109, 0.463);
  kit.box(g, m.green, 0, 0.477, 0, 1.24, 0.165, 0.556);
  kit.box(g, m.gold, 0, 0.539, 0, 1.265, 0.049, 0.571);
  for (const s of [-1, 1]) {
    kit.box(g, m.oak, 0, 0.573, s * 0.252, 1.22, 0.055, 0.049);
    kit.box(g, m.gold, 0, 0.463, s * 0.283, 1.167, 0.018, 0.019);
  }
  wrappedGift(kit, g, -0.414, 0.562, 0.031, 0.307, 0.335, 0.341, m.wine, m.gold);
  wrappedGift(kit, g, -0.061, 0.562, 0.086, 0.323, 0.269, 0.260, m.cream, m.red);
  wrappedGift(kit, g, -0.099, 0.834, 0.036, 0.167, 0.145, 0.186, m.red, m.gold);
  wrappedGift(kit, g, 0.133, 0.561, -0.136, 0.226, 0.178, 0.172, m.blue, m.gold);
  kit.cylinder(g, m.oak, 0.37, 0.652, 0, 0.051, 0.069, 0.193, 8);
  const lights = [];
  for (let i = 0; i < 3; i++) {
    const y = 0.79 + i * 0.14;
    const r = 0.219 - i * 0.040;
    kit.cylinder(g, i % 2 ? m.pine : m.green, 0.37, y, 0, i === 2 ? 0 : r * 0.26, r, 0.25, 9);
    for (let j = 0; j < 6; j++) {
      const a = TAU * j / 6 + 0.58 * i;
      const x = 0.37 + Math.cos(a) * r * 0.82;
      const z = Math.sin(a) * r * 0.82;
      if ((j + i) % 2 === 0) kit.ball(g, j % 2 ? m.red : m.gold, x, y - 0.057, z, 0.027, 0.028, 0.027, 5, 3);
      lights.push({ p: [x, y - 0.051, z * 1.13], c: MULTI[(i + j) % 4], size: 0.09 });
    }
  }
  kit.ball(g, m.gold, 0.37, 1.219, 0, 0.040, 0.047, 0.038, 6, 4);
  lights.push({ p: [0.37, 1.245, 0.018], c: PAL.gold, size: 0.17 });
  led.leds(lights, g, 0);
  return { g, wheels: wheelSet(kit, g, m, [-0.414, 0.414], 0.143) };
}

function buildTrain(root, kit, m, led) {
  const engine = locomotive(root, kit, m, led);
  const models = [engine, giftCoach(root, kit, m, led),
    passengerCoach(root, kit, m, led, m.green, 'Evergreen passenger coach'),
    passengerCoach(root, kit, m, led, m.wine, 'Crimson passenger coach')];
  const cars = models.map(({ g }) => g);
  const couplers = models.slice(1).map(() => {
    const g = kit.group(root);
    kit.box(g, m.iron, 0, 0.393, 0, 0.102, 0.084, 1);
    return g;
  });
  const puffs = createParticlePool(root, led.ledU, {
    count: 112, tint: [0.73, 0.78, 0.86], seed: 71923, opacity: 0.43, drift: 0.25,
  });
  const rnd = mulberry32(914);
  const origin = new THREE.Vector3();
  const hitchA = new THREE.Vector3();
  const hitchB = new THREE.Vector3();
  const train = { cars, angle: 0.92, speed: 0.224, boost: 0, trigger() { train.boost = 1.32; extraSteam = 6; } };
  let lastPuff = -Infinity;
  let extraSteam = 0;
  let traveled = 0;

  function positionCars() {
    models.forEach(({ g, wheels }, i) => {
      const a = train.angle - i * 0.198;
      g.position.set(TR * Math.cos(a), 0, TR * Math.sin(a));
      g.rotation.y = -a - Math.PI / 2;
      for (const wheel of wheels) wheel.g.rotation.z = -traveled / wheel.radius;
    });
    const phase = -traveled / 0.222;
    for (const rod of engine.connectingRods) {
      rod.position.x = 0.084 * Math.cos(phase);
      rod.position.y = 0.345 + 0.084 * Math.sin(phase);
    }
    couplers.forEach((coupler, i) => {
      cars[i].updateMatrix();
      cars[i + 1].updateMatrix();
      hitchA.set(i === 0 ? -0.775 : -0.676, 0.393, 0).applyMatrix4(cars[i].matrix);
      hitchB.set(0.69, 0.393, 0).applyMatrix4(cars[i + 1].matrix);
      const dx = hitchB.x - hitchA.x;
      const dz = hitchB.z - hitchA.z;
      coupler.position.set((hitchA.x + hitchB.x) * 0.5, 0, (hitchA.z + hitchB.z) * 0.5);
      coupler.rotation.y = Math.atan2(dx, dz);
      coupler.scale.z = Math.max(0.075, Math.hypot(dx, dz) + 0.06);
    });
  }

  positionCars();
  return {
    train,
    update(t, dt, running) {
      train.boost *= Math.exp(-0.89 * dt);
      const step = (train.speed * running + train.boost) * dt;
      train.angle = (train.angle + step) % TAU;
      traveled += step * TR;
      positionCars();
      if (extraSteam || ((running > 0.23 || train.boost > 0.025) && t - lastPuff > 0.22 / (1 + 2.3 * train.boost))) {
        const count = extraSteam ? 9 + extraSteam : 2 + Math.floor(4 * train.boost);
        origin.fromArray(engine.funnel).applyMatrix4(engine.g.matrix);
        for (let i = 0; i < count; i++) {
          const seed = rnd();
          const x = origin.x + (rnd() - 0.5) * 0.12;
          const z = origin.z + (rnd() - 0.5) * 0.12;
          puffs.emit([x, origin.y + rnd() * 0.04, z], [0.25 + 0.27 * rnd(), 0.72 + 0.53 * seed, (rnd() - 0.5) * 0.42],
            t + (extraSteam ? 0.31 * i / count : 0.027 * i), 1.04 + 0.70 * rnd(), 0.16 + 0.17 * seed);
        }
        puffs.flush();
        lastPuff = t;
        extraSteam = 0;
      }
    },
  };
}

function holly(kit, g, m, x, y, z, size) {
  const vertices = [];
  const indices = [];
  for (const s of [-1, 1]) {
    const start = vertices.length / 3;
    const p = (a, b, c) => [x + size * a * s, y + size * b, z + size * c];
    const outline = [[0, 0, 0], [0.42, -0.03, 0.055], [0.38, 0.19, 0.012], [0.68, 0.23, 0],
      [0.53, 0.32, 0.015], [0.67, 0.54, -0.036], [0.36, 0.47, 0.02], [0.25, 0.53, 0],
      [0.14, 0.28, 0.036], [0.33, 0.26, 0.043]];
    for (const point of outline) vertices.push(...p(...point));
    for (let j = 0; j < 9; j++) {
      const face = [start + j, start + (j + 1) % 9, start + 9];
      indices.push(...(s > 0 ? face : face.reverse()));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(vertices.length * 2 / 3), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  kit.mesh(g, geometry, m.holly);
  for (const [dx, dy] of [[0, 0], [-0.12, 0.093], [0.117, 0.086]]) {
    kit.ball(g, m.red, x + dx * size, y + dy * size, z + 0.070 * size, size * 0.103, size * 0.094, size * 0.09, 6, 4);
  }
}

function lampScroll(kit, g, m, s) {
  const points = [[0, 3.765, 0.016], [s * 0.19, 3.77, 0.023], [s * 0.318, 3.638, 0.022],
    [s * 0.288, 3.49, 0.02], [s * 0.162, 3.468, 0.018], [s * 0.116, 3.56, 0.014],
    [s * 0.194, 3.597, 0.011]];
  kit.tube(g, m.iron, curve(points), 0.026, 8, 3);
  kit.ball(g, m.brass, s * 0.203, 3.588, 0.023, 0.046, 0.047, 0.041, 6, 4);
}

function buildLamps(root, kit, m, led, pools) {
  const posts = [];
  const lights = [];
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    if (i === 2) continue;
    const x = LR * Math.cos(a);
    const z = LR * Math.sin(a);
    const g = kit.group(root, x, 0, z, Math.atan2(-x, -z));
    g.name = 'Victorian lamp post';
    kit.lathe(g, m.iron, 0, 0, 0, [[0.277, 0], [0.284, 0.071], [0.196, 0.153], [0.164, 0.431],
      [0.106, 0.50], [0.079, 0.778], [0.074, 2.77], [0.109, 2.90],
      [0.065, 3.13], [0.057, 3.66], [0.101, 3.78]], 6);
    kit.cylinder(g, m.brass, 0, 0.488, 0, 0.106, 0.118, 0.045, 7, true);
    kit.cylinder(g, m.brass, 0, 2.905, 0, 0.111, 0.111, 0.046, 7, true);
    for (let j = 0; j < 6; j++) {
      const a = TAU * j / 6;
      const foot = (r, y) => [r * Math.cos(a), y, r * Math.sin(a)];
      kit.rod(g, m.gunmetal, foot(0.074, 0.791), foot(0.070, 2.741), 0.014, 0.011, 3, true);
    }
    for (const s of [-1, 1]) lampScroll(kit, g, m, s);
    makeLantern(kit, g, 0, 4.038, 0, 1.4, m.iron, m.lampGlass, m.snow);
    holly(kit, g, m, 0.025, 3.413, 0.078, 0.49);
    ribbonBow(kit, g, 0, 3.395, 0.156, 0.34, m.red, m.gold);
    const bulb = g.localToWorld(new THREE.Vector3(0, 4.048, 0.238));
    root.worldToLocal(bulb);
    lights.push({ p: bulb.toArray(), c: PAL.white, size: 0.51 });
    posts.push([i, x, z]);
    pools.push({ pos: [x, 0, z], k: 0.32, col: [1, 0.64, 0.33], dist: LR });
  }
  const wires = [];
  posts.forEach(([i, x, z], j) => {
    const [next, nx, nz] = posts[(j + 1) % posts.length];
    if ((next - i + 8) % 8 !== 1) return;
    const points = Array.from({ length: 13 }, (_, k) => {
      const f = k / 12;
      return [mix(x, nx, f), 3.71 - 0.82 * Math.sin(Math.PI * f), mix(z, nz, f)];
    });
    const swag = curve(points);
    const wire = swag.getPoints(20);
    for (let k = 1; k < wire.length; k++) wires.push(...wire[k - 1].toArray(), ...wire[k].toArray());
    const n = 38;
    for (let k = 1; k < n; k++) {
      const bulb = swag.getPointAt(k / n);
      bulb.y -= 0.037;
      lights.push({ p: bulb.toArray(), c: MULTI[(k + i) % MULTI.length], size: 0.155, ph: k / n + i * 0.33 });
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  root.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0x252131 })));
  led.leds(lights, root);
  const rim = [];
  for (let i = 0; i < 188; i++) {
    const f = i / 188;
    const a = TAU * f;
    rim.push({ p: [11.2 * Math.cos(a), 0.055, 11.2 * Math.sin(a)],
      c: i % 9 === 0 ? PAL.white : PAL.warm, size: 0.11 + (i % 9 === 0 ? 0.055 : 0), ph: f, mode: 1 });
  }
  led.leds(rim, root, 11.2);
}

function reindeer(root, kit, led, x, z, yaw, scale, stag, colors) {
  const g = kit.group(root, x, 0, z, yaw);
  g.name = stag ? 'Stag light sculpture' : 'Doe light sculpture';
  g.scale.setScalar(scale);
  const lights = [];
  const wires = [];
  const tubePath = (points, closed = false, spacing = 0.055, size = 0.108) => {
    const path = curve(points, closed);
    sampleLights(lights, path, spacing, colors, size);
    const polyline = path.getSpacedPoints(Math.max(3, Math.ceil(path.getLength() * 9)));
    for (let i = 1; i < polyline.length; i++) wires.push(...polyline[i - 1].toArray(), ...polyline[i].toArray());
  };
  const trunk = [[-0.44, 1.20, 0.20, 0.22], [-0.16, 1.21, 0.30, 0.268],
    [0.19, 1.222, 0.252, 0.235], [0.48, 1.247, 0.215, 0.193], [0.63, 1.264, 0.141, 0.138]];
  const cross = ([px, y, sy, sz], a) => [px, y + Math.cos(a) * sy, Math.sin(a) * sz];
  for (const rib of trunk.slice(0, -1)) {
    tubePath(Array.from({ length: 12 }, (_, i) => cross(rib, i * TAU / 12)), true, 0.065, 0.095);
  }
  for (let j = 0; j < 7; j++) {
    const a = j * TAU / 7;
    tubePath([[-0.555, 1.185 + 0.148 * Math.cos(a), Math.sin(a) * 0.151], ...trunk.map((r) => cross(r, a))]);
  }
  tubePath([[0.46, 1.37, 0], [0.625, 1.48, 0], [0.748, 1.545, 0.006], [0.86, 1.585, 0.017]], false, 0.036);
  for (const s of [-1, 1]) {
    const z = s * 0.177;
    tubePath([[-0.49, 1.15, z], [-0.54 + s * 0.027, 0.81, z * 1.09], [-0.491 - s * 0.049, 0.50, z * 1.12],
      [-0.56 - s * 0.038, 0.13, z * 1.19], [-0.646 - s * 0.039, 0.045, z * 1.19]], false, 0.047);
    tubePath([[0.49, 1.224, z * 1.16], [0.49 + s * 0.033, 0.978, z * 1.15], [0.54 + s * 0.048, 0.704, z],
      [0.48 + s * 0.069, 0.423, z], [0.51 + s * 0.085, 0.12, z], [0.43 + s * 0.07, 0.04, z]], false, 0.047);
    tubePath([[-0.29, 1.39, z], [-0.53, 1.51, z * 0.87], [-0.65, 1.725, z * 0.69],
      [-0.73, 1.95, z * 0.68], [-0.90, 1.986, z * 0.64], [-1.078, 1.906, z * 0.41],
      [-1.074, 1.801, z * 0.36], [-0.869, 1.781, z * 0.66], [-0.72, 1.795, z * 0.70],
      [-0.62, 1.51, z * 0.82], [-0.55, 1.21, z * 1.00]], false, 0.045, 0.125);
    tubePath([[-0.759, 1.921, z * 0.64], [-0.672, 2.057, z * 1.13], [-0.547, 2.107, z * 1.53],
      [-0.584, 1.977, z * 1.44], [-0.739, 1.917, z * 0.71]], false, 0.039);
    lights.push({ p: [-0.862, 1.924, z * 0.77], c: PAL.white, size: 0.155, mode: 1, ph: 0.5 + 0.1 * s });
    if (!stag) continue;
    const branch = (points) => tubePath(points.map(([p, y, a]) => [p, y, s * a]), false, 0.051, 0.112);
    branch([[-0.769, 1.991, 0.093], [-0.68, 2.181, 0.154], [-0.62, 2.364, 0.251],
      [-0.499, 2.539, 0.34], [-0.342, 2.745, 0.295], [-0.329, 2.902, 0.218]]);
    branch([[-0.66, 2.25, 0.19], [-0.805, 2.315, 0.257], [-0.929, 2.429, 0.278]]);
    branch([[-0.57, 2.431, 0.29], [-0.771, 2.493, 0.398], [-0.847, 2.652, 0.389]]);
    branch([[-0.455, 2.597, 0.34], [-0.472, 2.708, 0.45], [-0.536, 2.826, 0.483]]);
    branch([[-0.349, 2.738, 0.302], [-0.192, 2.766, 0.425], [-0.105, 2.869, 0.403]]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  g.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: stag && x > 0 ? 0x3f5268 : 0x624326 })));
  led.leds(lights, g, Math.hypot(x, z) * 0.84);
  const hitBox = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.9, 1.3), new THREE.MeshBasicMaterial({ visible: false }));
  hitBox.position.set(-0.2, 1.45, 0);
  g.add(hitBox);
  const actor = { g, hitBox, jumpT: -10, trigger(t) { this.jumpT = t; } };
  hitBox.userData.reindeer = actor;
  return actor;
}

function patternedTexture(width, height, pixel) {
  const bytes = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    bytes.set([...pixel(x / width, y / height), 255], (y * width + x) * 4);
  }
  const texture = new THREE.DataTexture(bytes, width, height, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function scarfFabric(kit, g, m) {
  const swatch = patternedTexture(128, 64, (u, v) => {
    const gold = (u > 0.17 && u < 0.237) || (u > 0.267 && u < 0.317) || (u > 0.665 && u < 0.73);
    const color = gold ? [220, 156, 65] : [157, 21, 39];
    const loops = Math.cos(u * TAU * 18 + Math.sin(v * TAU * 8) * 0.95);
    const shade = 0.89 + 0.105 * loops + 0.039 * Math.cos(v * TAU * 16);
    return color.map((c) => Math.round(c * shade));
  });
  const fiber = new THREE.MeshStandardMaterial({ map: swatch, roughness: 0.92, side: THREE.DoubleSide });
  const collar = kit.torus(g, fiber, 0, 1.793, 0, 0.335, 0.085, 18, 5);
  collar.rotation.x = Math.PI / 2 - 0.14;
  collar.rotation.z = -0.37;
  const uv = collar.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, 3 * uv.getX(i));
  kit.ball(g, m.red, 0.22, 1.756, 0.316, 0.143, 0.112, 0.078, 8, 5);
  const fabric = new THREE.BufferGeometry();
  const verts = [];
  const texCoords = [];
  const faces = [];
  const drape = [[0.212, 1.78, 0.343], [0.293, 1.63, 0.406], [0.353, 1.40, 0.412], [0.399, 1.18, 0.382], [0.442, 1.05, 0.441]];
  drape.forEach(([x, y, z], i) => {
    const half = 0.083 + i * 0.007;
    verts.push(x - half, y - 0.026, z, x, y, z + 0.026, x + half, y + 0.026, z - 0.009);
    texCoords.push(i * 0.47, 0, i * 0.47, 0.5, i * 0.47, 1);
    for (let j = 0; i < drape.length - 1 && j < 2; j++) {
      const a = i * 3 + j;
      faces.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
    }
  });
  fabric.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  fabric.setAttribute('uv', new THREE.Float32BufferAttribute(texCoords, 2));
  fabric.setIndex(faces);
  fabric.computeVertexNormals();
  kit.mesh(g, fabric, fiber);
  for (let i = 0; i < 7; i++) {
    const x = 0.352 + 0.03 * i;
    const y = 1.025 + i * 0.008;
    kit.rod(g, i % 3 ? m.red : m.gold, [x, y, 0.439], [x + 0.016, y - 0.075 - (i % 2) * 0.022, 0.458], 0.012, 0.006, 4);
  }
}

function buildSnowman(root, kit, m, led, pools) {
  const g = kit.group(root, 6.4, 0, 8.2, -0.45);
  g.name = 'Lantern snowman';
  for (const [r, y, depth] of [[0.625, 0.568, 0.60], [0.454, 1.367, 0.447], [0.330, 2.015, 0.32]]) {
    kit.ball(g, m.snow, 0, y, 0, r, r * 0.935, depth, 14, 8);
  }
  for (const s of [-1, 1]) {
    kit.ball(g, m.coal, s * 0.102, 2.093, 0.293, 0.038, 0.044, 0.029, 7, 4);
    kit.ball(g, m.cream, s * 0.102 - 0.009, 2.113, 0.32, 0.009, 0.010, 0.007, 5, 3);
    kit.ball(g, m.blush, s * 0.171, 1.998, 0.264, 0.054, 0.033, 0.013, 7, 4).rotation.y = s * 0.58;
  }
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.053;
    const y = 1.881 + 0.039 * (i / 2) ** 2;
    const z = 0.32 * Math.sqrt(Math.max(0, 1 - (x / 0.33) ** 2 - ((y - 2.015) / 0.309) ** 2));
    kit.ball(g, m.coal, x, y, z, 0.021, 0.021, 0.018, 6, 4);
  }
  const noseStart = [0.002, 2.017, 0.296];
  const noseEnd = [0.056, 1.981, 0.611];
  kit.rod(g, m.carrot, noseStart, noseEnd, 0.060, 0.005, 10);
  for (const t of [0.24, 0.58]) {
    const [x, y, z] = noseStart.map((a, i) => mix(a, noseEnd[i], t));
    kit.torus(g, m.carrotShade, x, y, z, mix(0.06, 0.005, t), 0.0035, 8, 3).rotation.y = 0.16;
  }
  for (const [x, y, z] of [[-0.027, 0.586, 0.597], [0.029, 1.241, 0.429], [-0.019, 1.438, 0.439], [-0.015, 1.61, 0.366]]) {
    kit.ball(g, m.coal, x, y, z, 0.043, 0.042, 0.027, 7, 4);
  }
  scarfFabric(kit, g, m);

  const hat = kit.group(g, -0.026, 2.286, -0.015);
  hat.rotation.z = -0.19;
  hat.rotation.x = -0.10;
  kit.cylinder(hat, m.iron, 0, 0.037, 0, 0.381, 0.398, 0.061, 17);
  kit.cylinder(hat, m.coal, 0, 0.255, 0, 0.259, 0.226, 0.411, 14);
  kit.cylinder(hat, m.wine, 0, 0.126, 0, 0.238, 0.234, 0.072, 14, true);
  kit.cylinder(hat, m.brass, 0, 0.164, 0, 0.245, 0.244, 0.018, 14, true);
  kit.ball(hat, m.snow, -0.10, 0.47, -0.043, 0.144, 0.035, 0.132, 8, 4);
  holly(kit, hat, m, -0.126, 0.149, 0.241, 0.28);

  const arms = [
    [[-0.36, 1.409, 0.036], [-0.656, 1.553, 0.031], [-0.973, 1.764, 0.076], [-1.142, 1.826, 0.136]],
    [[0.376, 1.418, -0.021], [0.654, 1.561, 0.052], [0.845, 1.748, 0.063], [1.045, 1.846, 0.126]],
  ];
  for (const [i, points] of arms.entries()) {
    const s = i === 0 ? -1 : 1;
    for (let j = 1; j < points.length; j++) kit.rod(g, m.oak, points[j - 1], points[j], 0.039 - j * 0.006, 0.03 - j * 0.006, 6);
    const tip = points.at(-1);
    kit.rod(g, m.oak, points[2], [tip[0] - 0.058 * s, tip[1] + 0.186, tip[2] - 0.05], 0.021, 0.009, 5);
    kit.rod(g, m.oak, points[2], [tip[0] + 0.059 * s, tip[1] + 0.076, tip[2] + 0.032], 0.018, 0.008, 5);
  }
  const carrier = kit.group(g, -1.107, 1.808, 0.133);
  kit.torus(carrier, m.iron, 0, -0.071, 0, 0.065, 0.014, 9, 3);
  makeLantern(kit, carrier, 0, -0.295, 0, 0.69, m.iron, m.lampGlass, m.snow);
  led.leds([{ p: [0, -0.29, 0.121], c: PAL.warm, size: 0.38 }], carrier, 8);
  const pos = g.localToWorld(new THREE.Vector3(-1.107, 0, 0.30));
  pools.push({ pos: [pos.x, 0, pos.z], k: 0.26, col: [1, 0.60, 0.29], dist: 8 });
  const snowman = { g, hat, tip: -Infinity, trigger(t = led.ledU.uTime.value) { snowman.tip = t; } };
  return {
    snowman,
    update(t) {
      const age = t - snowman.tip;
      const tip = age >= 0 && age < 1.45 ? Math.sin(Math.PI * age / 1.45) : 0;
      hat.position.y = 2.286 + 0.329 * tip;
      hat.position.x = -0.026 - 0.21 * tip;
      hat.rotation.z = -0.19 - 0.52 * tip;
      hat.rotation.x = -0.10 + 0.30 * tip;
      const swing = tip > 0 ? 0.095 * tip * Math.sin(8.3 * age) : 0;
      carrier.rotation.z = 0.035 * Math.sin(t * 1.83) + swing;
    },
  };
}

function buildCandyCanes(root, kit, m) {
  const material = new THREE.MeshPhysicalMaterial({
    map: patternedTexture(128, 4, (u) => {
      if (u < 0.098 || u > 0.70) return [245, 237, 218];
      if (u < 0.136 || (u > 0.58 && u < 0.622)) return [211, 68, 64];
      return [161, 16, 29];
    }), roughness: 0.25, clearcoat: 0.72, clearcoatRoughness: 0.16,
  });
  const path = new THREE.CurvePath();
  const y = 1.49;
  const r = 0.326;
  const k = 0.552285 * r;
  path.add(new THREE.LineCurve3(v3([0, 0.03, 0]), v3([0, y, 0])));
  path.add(new THREE.CubicBezierCurve3(v3([0, y, 0]), v3([0, y + k, 0]), v3([r - k, y + r, 0]), v3([r, y + r, 0])));
  path.add(new THREE.CubicBezierCurve3(v3([r, y + r, 0]), v3([r + k, y + r, 0]), v3([2 * r, y + k, 0]), v3([2 * r, y, 0])));
  path.add(new THREE.LineCurve3(v3([2 * r, y, 0]), v3([2 * r, y - 0.109, 0])));
  const geo = new THREE.TubeGeometry(path, 21, 0.087, 6, false);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 8 - uv.getY(i));
  const tips = new THREE.SphereGeometry(0.087, 6, 3, 0, TAU, Math.PI / 2, Math.PI / 2);
  for (const [x, z, yaw, scale] of [[-5.9, 11.7, 2.74, 1.2], [5.9, 11.7, 0.27, 1.2],
    [-7.28, 10.06, -2.74, 0.95], [7.32, 10.1, -0.38, 0.95], [-12.53, 6.29, 2.83, 1.04], [11.20, 3.93, 0.63, 1.06]]) {
    const g = kit.group(root, x, 0, z, yaw);
    g.name = 'Striped candy cane';
    g.scale.setScalar(scale);
    kit.mesh(g, geo, material);
    kit.mesh(g, tips, m.cream, 2 * r, y - 0.109, 0);
    kit.ball(g, m.snow, 0, 0.037, 0, 0.22, 0.088, 0.18, 7, 4);
  }
}

export function buildProps(scene, ledSys) {
  const kit = createModelKit();
  const root = kit.group(scene);
  root.name = 'Christmas village props';
  const m = {
    snow: new THREE.MeshStandardMaterial({ color: 0xe6edf7, roughness: 0.76, metalness: 0.02 }),
    iron: kit.mat(0x222229, 'metal'), coal: kit.mat(0x1e1b22), gunmetal: kit.mat(0x464245, 'metal'),
    brass: kit.mat(0xb78d4b, 'metal'), gold: kit.mat(0xe9bc68, 'metal'), rail: kit.mat(0x98a3b0, 'metal'),
    red: kit.mat(0xaa1b2c, 'paint'), wine: kit.mat(0x6e192c, 'paint'), green: kit.mat(0x185140, 'paint'),
    pine: kit.mat(0x2d633e), cream: kit.mat(0xf3e6c9, 'paint'), blue: kit.mat(0x25476c, 'paint'),
    oak: kit.mat(0x523225), sleeper: kit.mat(0x432c25), blush: kit.mat(0xbb625e, 'paint'),
    carrot: kit.mat(0xe9873d, 'paint'), carrotShade: kit.mat(0xae5124, 'paint'),
    holly: new THREE.MeshStandardMaterial({ color: 0x2b653a, roughness: 0.57, side: THREE.DoubleSide }),
    coachGlass: glowMaterial(0xffb45a, 1.04), lampGlass: glowMaterial(0xffbc67, 1.12), headlamp: glowMaterial(0xffdf9b, 1.33),
  };
  const pools = [];
  const pickables = [];
  track(root, kit, m);
  const railway = buildTrain(root, kit, m, ledSys);
  buildLamps(root, kit, m, ledSys, pools);
  const warm = [[1, 0.78, 0.41], PAL.white, PAL.gold];
  const reindeerActors = [
    reindeer(root, kit, ledSys, -7.4, 5.4, 0.37, 1.16, true, warm),
    reindeer(root, kit, ledSys, -9.0, 3.8, 0.68, 0.89, false, warm),
    reindeer(root, kit, ledSys, 9.2, -4.8, -2.44, 1.22, true, [PAL.ice, [0.86, 0.94, 1], PAL.ice]),
  ];
  const figure = buildSnowman(root, kit, m, ledSys, pools);
  buildCandyCanes(root, kit, m);
  kit.bake(root);
  for (const car of railway.train.cars) kit.pick(car, 'train', railway.train, pickables);
  kit.pick(figure.snowman.g, 'snowman', figure.snowman, pickables);
  for (const rd of reindeerActors) pickables.push(rd.hitBox);

  function update(t, dt, S, pixel) {
    ledSys.update(t, S, pixel);
    const running = smooth(I.village, I.village + 1.5, S?.intro ?? I.full + 3);
    m.coachGlass.emissiveIntensity = mix(0.70, 1.04, running);
    m.lampGlass.emissiveIntensity = mix(0.76, 1.14, running);
    railway.update(t, dt, running);
    figure.update(t);
    for (const rd of reindeerActors) {
      const k = (t - rd.jumpT) / 1.35;
      if (k >= 0 && k <= 1) {
        rd.g.position.y = Math.sin(k * Math.PI) * 1.18;
        rd.g.rotation.z = Math.sin(k * Math.PI * 2) * 0.16;
      } else {
        rd.g.position.y = 0;
        rd.g.rotation.z = 0;
      }
    }
  }

  return { update, pickables, pools, train: railway.train, snowman: figure.snowman, reindeer: reindeerActors };
}
