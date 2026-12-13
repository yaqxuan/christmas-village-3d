import * as THREE from 'three';
import { GLSL_COMMON, I, clamp, mix, mulberry32, smooth } from './util.js';
import {
  MULTI, PAL, createModelKit, createParticlePool, glowMaterial, makeLantern, ribbonBow, sampleLights, wrappedGift,
} from './architecture.js';

const TAU = Math.PI * 2;
const TR = 7.4;
const LR = 12.6;
const GAUGE = 0.245;
const v3 = (p) => new THREE.Vector3(...p);
const curve = (points, closed = false) => new THREE.CatmullRomCurve3(points.map(v3), closed);

// Staggered (non-mirrored) south plaza props, palace_v8 P0-2.4. Each site is >= 1.8 m clear of the
// rink (r 10.8), snowman, reindeer, kiosks and the tour.js camera spline.
// BRAZIER_SITES must match buildBrazier / brazierProxies / contact ellipses in architecture.js
// and brazierLights in main.js: [x, z, yaw].
const BRAZIER_SITES = [[-6.85, 11.40, -0.05], [6.38, 12.01, 0.12]];
// [x, z, yaw, scale]
const CANDY_CANE_SITES = [
  [-8.10, 10.95, -2.50, 0.80], [7.60, 11.50, -0.54, 0.86],
  [-11.65, 7.05, 2.57, 0.76], [11.85, 5.15, 0.82, 0.82],
];

function track(root, kit, m) {
  const sleeper = new THREE.BoxGeometry(0.120, 0.052, 0.71);
  const bottom = sleeper.groups[3];
  sleeper.setIndex([...sleeper.index.array].filter((_, i) => i < bottom.start || i >= bottom.start + bottom.count));
  sleeper.clearGroups();
  const sleepers = kit.noShadow(new THREE.InstancedMesh(sleeper, m.sleeper, 104));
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
    // Dark weathered iron rail web/sidewall + narrow polished steel top running edge
    kit.noShadow(kit.lathe(root, m.railSide, 0, 0, 0, [[radius + 0.033, 0.056],
      [radius + 0.020, 0.114], [radius - 0.020, 0.114], [radius - 0.033, 0.056]], 100));
    kit.noShadow(kit.lathe(root, m.rail, 0, 0, 0, [[radius + 0.019, 0.112],
      [radius + 0.015, 0.128], [radius - 0.015, 0.128], [radius - 0.019, 0.112]], 100));
  }
}

function buildWheelPrototype(kit, m, radius, driving = false) {
  const g = new THREE.Group();
  const spokes = driving ? 7 : 5;
  const rimSegments = driving ? 12 : 8;
  kit.torus(g, m.iron, 0, 0, 0, radius - 0.019, 0.021, rimSegments, 3);
  kit.mesh(g, new THREE.RingGeometry(radius - 0.048, radius - 0.022, rimSegments), m.gold, 0, 0, 0.019);
  for (let i = 0; i < spokes; i++) {
    const a = i * TAU / spokes;
    const tip = [(radius - 0.032) * Math.cos(a), (radius - 0.032) * Math.sin(a), 0];
    kit.rod(g, m.spokes, [0, 0, 0], tip, driving ? 0.025 : 0.019, 0.012, 3, true);
  }
  kit.cylinder(g, m.brass, 0, 0, 0, 0.049, 0.049, 0.058, 6).rotation.x = Math.PI / 2;
  if (driving) kit.box(g, m.brass, radius * 0.38, 0, 0.037, 0.036, 0.036, 0.023);
  kit.bake(g);
  return g.children[0].geometry;
}

function wheelSpecs(locations, radius, driving = false) {
  const list = [];
  const y = 0.123 + radius;
  for (const x of locations) for (const s of [-1, 1]) {
    list.push({ x, y, z: s * GAUGE, s, radius, driving });
  }
  return list;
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
    const end = x+s*(length*0.5-0.014);
    for (let i=1; i<profile.length; i++) {
      const [z0,h0] = profile[i-1], [z1,h1] = profile[i];
      kit.bar(parent,m.brass,[end,y+h0,-z0],[end,y+h1,-z1],0.019,0.017);
    }
    kit.box(parent, m.gold, x, y - 0.004, s * width / 2, length + 0.025, 0.025, 0.023);
  }
}

// End panels are rigid with the car. Bake them with the same finishes.
function joinPanel(car, panel) {
  panel.updateMatrix();
  for (const part of [...panel.children]) {
    part.applyMatrix4(panel.matrix);
    car.add(part);
  }
  car.remove(panel);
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
  g.name = 'Imperial Winter Orient-Express';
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
  kit.lathe(g, m.brass, 0.527, 0.91, 0, [[0.084, 0], [0.077, 0.07], [0.064, 0.17], [0.095, 0.249],
    [0.126, 0.266], [0.126, 0.296], [0.098, 0.306], [0.09, 0.276], [0.058, 0.235]], 10);
  kit.cylinder(g, m.gold, 0.527, 1.195, 0, 0.129, 0.127, 0.031, 12, true);
  kit.cylinder(g, m.brass, 0.02, 0.95, 0, 0.104, 0.128, 0.09, 12);
  kit.ball(g, m.gold, 0.02, 1.015, 0, 0.110, 0.098, 0.11, 10, 6);
  kit.tube(g, m.brass, curve([[0.27, 0.927, 0], [0.28, 1.112, 0], [0.34, 1.154, 0], [0.371, 1.114, 0]]),
    0.019, 8, 4);
  kit.lathe(g, m.gold, 0.37, 0.973, 0, [[0.077, 0], [0.071, 0.027], [0.045, 0.056], [0.03, 0.116], [0, 0.13]], 9);
  kit.ball(g, m.iron, 0.37, 0.962, 0, 0.027, 0.037, 0.027, 6, 4);

  // The smokebox faces +X. Keep the headlamp lens and the centre boss exposed.
  const wreath = kit.group(g,0.781,0.663,0,Math.PI/2);
  const spruce = kit.mat(0x073e31,'paint');
  kit.torus(wreath,spruce,0,0,0,0.151,0.034,24,5);
  for (let i=0; i<24; i++) {
    const a = TAU*i/24;
    const x = Math.sin(a), y = Math.cos(a);
    for (const d of [-1,1]) {
      kit.ball(wreath,d<0 ? spruce : m.green,x*(0.15+d*0.015),y*(0.15+d*0.015),
        0.022,0.019,0.047,0.016).rotation.z = Math.PI/2-a+d*0.54;
    }
    if (i%3 === 1) kit.ball(wreath,i%2 ? m.red : m.gold,x*0.155,y*0.155,0.041,0.016);
  }
  ribbonBow(kit,wreath,0,-0.14,0.054,0.156,m.red,m.gold);
  joinPanel(g,wreath);

  const headlamp = kit.cylinder(g, m.brass, 0.75, 0.89, 0, 0.102, 0.111, 0.144, 12);
  headlamp.rotation.z = -Math.PI / 2;
  kit.torus(g, m.gold, 0.824, 0.89, 0, 0.097, 0.017, 13, 4).rotation.y = Math.PI / 2;
  kit.mesh(g, new THREE.CircleGeometry(0.089, 16), m.headlamp, 0.831, 0.89, 0).rotation.y = Math.PI / 2;
  led.leds([{ p: [0.853, 0.891, 0], c: PAL.white, size: 0.24 }], g, 0);

  // Soft physical sweeping golden volumetric headlamp beam + gentle railbed light graze
  const beamU = { uTime: { value: 0 }, uGain: { value: 1.0 } };
  const beamLen = 3.85;
  const coneGeo = new THREE.CylinderGeometry(0.092, 0.86, beamLen, 28, 1, true);
  coneGeo.translate(0, -beamLen * 0.5, 0);
  coneGeo.rotateZ(Math.PI / 2);
  const beamConeMat = new THREE.ShaderMaterial({
    uniforms: beamU,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform float uTime, uGain;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        float axial = clamp(1.0 - vUv.y, 0.0, 1.0);
        vec3 N = safeNormalize3(vWorldNormal);
        vec3 V = safeNormalize3(cameraPosition - vWorldPos);
        float edge = smoothstep(0.02, 0.94, abs(dot(N, V)));
        edge *= edge;
        float nearSoft = smoothstep(0.0, 0.08, axial);
        float farFade = (1.0 - smoothstep(0.36, 1.0, axial)) * exp(-axial * 1.55);
        float groundSoft = smoothstep(0.02, 0.24, vWorldPos.y);
        float mist = 0.86 + 0.14 * vnoise(vWorldPos.xz * 2.1 + vec2(uTime * 0.42, -uTime * 0.28));
        float intensity = edge * nearSoft * farFade * groundSoft * mist * 0.105 * uGain;
        vec3 col = mix(vec3(1.0, 0.90, 0.66), vec3(1.0, 0.68, 0.32), smoothstep(0.0, 0.72, axial));
        gl_FragColor = vec4(clamp(col * intensity, 0.0, 2.3), 1.0);
      }
    `,
  });
  const beamCone = new THREE.Mesh(coneGeo, beamConeMat);
  beamCone.position.set(0.835, 0.89, 0);
  beamCone.rotation.y = -0.25; // Gently follows circular track curve (+Z inward)
  beamCone.rotation.z = -0.30; // Aims softly onto railbed & mirror ice ahead
  beamCone.name = 'Locomotive headlamp beam';
  beamCone.raycast = () => {};
  g.add(beamCone);

  // Bend the graze along the same arc as the sleepers in the engine's local frame.
  const groundPoolGeo = new THREE.PlaneGeometry(3.45, 1.40, 16, 1);
  const gp = groundPoolGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    const angle = (gp.getX(i) + 2.70) / TR;
    const radius = TR + gp.getY(i);
    gp.setXYZ(i, radius * Math.sin(angle), 0.062, TR - radius * Math.cos(angle));
  }
  const groundPoolMat = new THREE.ShaderMaterial({
    uniforms: beamU,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform float uGain;
      varying vec2 vUv;
      void main() {
        float x = vUv.x;
        float halfW = mix(0.14, 0.50, smoothstep(0.0, 0.85, x));
        float lat = abs(vUv.y - 0.5) / max(halfW, 0.01);
        float radial = 1.0 - smoothstep(0.0, 1.0, lat);
        float along = smoothstep(0.0, 0.46, x) * (1.0 - smoothstep(0.46, 1.0, x));
        float glow = radial * radial * along * 0.083 * uGain;
        vec3 col = mix(vec3(1.0, 0.86, 0.56), vec3(0.98, 0.66, 0.30), x);
        gl_FragColor = vec4(clamp(col * glow, 0.0, 2.3), 1.0);
      }
    `,
  });
  const beamGround = new THREE.Mesh(groundPoolGeo, groundPoolMat);
  beamGround.name = 'Locomotive headlamp ground graze';
  beamGround.raycast = () => {};
  g.add(beamGround);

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
  joinPanel(g, rearCab);
  cabRoof(kit, g, m, -0.511, 1.006, 0.54, 0.666, 0.066);

  kit.bar(g, m.gold, [0.914, 0.173, -0.405], [0.914, 0.173, 0.405], 0.055);
  kit.bar(g, m.iron, [0.759, 0.410, -0.309], [0.759, 0.410, 0.309], 0.073);
  for (let i = -5; i <= 5; i++) {
    const z = i * 0.077;
    kit.bar(g, i % 2 ? m.wine : m.red, [0.775, 0.401, z * 0.78], [0.922, 0.173, z], 0.047);
  }
  kit.box(g, m.brass, 0.812, 0.438, 0, 0.055, 0.051, 0.279);
  const drivers = wheelSpecs([-0.53, -0.066, 0.395], 0.222, true);
  wheelSpecs([0.684], 0.123, false).forEach((wheel) => drivers.push(wheel));
  // Both left and right connecting rods share identical orbital motion -> single baked group!
  const rodGroup = kit.group(g, 0, 0.345, 0);
  for (const s of [-1, 1]) {
    const zBase = s * 0.307;
    kit.box(rodGroup, m.brass, -0.067, 0, zBase, 1.012, 0.050, 0.032);
    kit.box(rodGroup, m.iron, -0.067, 0.001, zBase + s * 0.017, 0.915, 0.016, 0.016);
    for (const x of [-0.53, -0.066, 0.395]) kit.ball(rodGroup, m.gold, x, 0, zBase + s * 0.023, 0.043, 0.036, 0.020, 6, 4);
  }
  kit.noShadow(rodGroup);
  return { g, wheels: drivers, connectingRods: [rodGroup], funnel: [0.527, 1.235, 0], beamU };
}

function passengerCoach(root, kit, m, led, color, name) {
  const g = kit.group(root);
  g.name = name;
  kit.box(g, m.iron, 0, 0.38, 0, 1.36, 0.112, 0.46);
  kit.box(g, color, 0, 0.49, 0, 1.28, 0.172, 0.564);
  kit.box(g, color, 0, 0.68, 0, 1.224, 0.446, 0.546);
  kit.box(g, color, 0, 0.754, 0, 1.226, 0.251, 0.562);
  kit.box(g, m.gold, 0, 0.532, 0, 1.24, 0.018, 0.572);
  kit.box(g, m.gold, 0, 0.874, 0, 1.25, 0.025, 0.572);
  cabRoof(kit, g, m, 0, 0.908, 1.383, 0.638, 0.063);
  const lights = [];
  for (const side of [-1, 1]) {
    for (const x of [-0.456, -0.152, 0.152, 0.456]) {
      sashWindow(kit, g, m, x, 0.747, side * 0.288, 0.198, 0.169, side);
      // Shallow relief between the illuminated pane and the sash, one occupied
      // half and one shaded reading lamp. Vary the profiles along the coach.
      const facing = Math.abs(x)>0.3 ? side : -side;
      const seat = x+0.042*facing, lamp = x-0.041*facing;
      const headY = x>0 ? 0.733 : 0.724;
      const ink = m.iron;
      kit.ball(g,ink,seat,0.683,side*0.319,0.034,0.026,0.002);
      kit.box(g,ink,seat,0.703,side*0.319,0.017,0.032,0.004);
      kit.ball(g,ink,seat,headY,side*0.319,0.021,0.024,0.002);
      kit.ball(g,ink,seat-facing*0.019,headY-0.004,side*0.319,0.006,0.005,0.002);
      if (x<0) kit.box(g,ink,seat,headY+0.014,side*0.319,0.057,0.006,0.004);
      else kit.ball(g,ink,seat+facing*0.018,headY+0.013,side*0.319,0.012,0.011,0.002);
      kit.box(g,m.brass,lamp,0.692,side*0.32,0.006,0.048,0.005);
      kit.cylinder(g,m.coachGlass,lamp,0.728,side*0.321,0.014,0.026,0.032,8).scale.z = 0.18;
      lights.push({p:[lamp,0.722,side*0.329],c:[0.58,0.37,0.16],size:0.093});
      for (const d of [-1, 1]) {
        const tie = [x+d*0.088, 0.721, side*0.323];
        kit.rod(g, m.wine, tie, [x+d*0.076,0.828,side*0.323], 0.011,0.026,6);
        kit.rod(g, m.wine, tie, [x+d*0.082,0.666,side*0.323], 0.011,0.018,6);
        kit.ball(g, m.gold, ...tie, 0.017,0.009,0.015);
      }
    }
    kit.box(g, m.brass, 0,0.617,side*0.285,1.235,0.011,0.012);
    kit.ball(g, m.gold, 0,0.565,side*0.292,0.088,0.059,0.017);
    kit.ball(g, m.spokes, 0,0.565,side*0.306,0.064,0.043,0.012);
    for (const d of [-1,0,1]) {
      kit.ball(g, m.gold, d*0.021,0.567,side*0.318,0.009,d ? 0.021 : 0.033,0.007).rotation.z = -d*0.58;
      if (!d) continue;
      kit.tube(g,m.gold,curve([[d*0.065,0.57,side*0.30],[d*0.103,0.558,side*0.30],
        [d*0.166,0.59,side*0.30],[d*0.197,0.579,side*0.30],[d*0.17,0.567,side*0.30]]),0.007,10,4);
    }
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
    joinPanel(g, panel);
  }
  led.leds(lights, g, 0);
  return { g, wheels: wheelSpecs([-0.455, 0.455], 0.143) };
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
  return { g, wheels: wheelSpecs([-0.414, 0.414], 0.143) };
}

function buildTrain(root, kit, m, led) {
  const engine = locomotive(root, kit, m, led);
  const models = [engine, giftCoach(root, kit, m, led),
    passengerCoach(root, kit, m, led, m.sapphire, 'Midnight sapphire salon'),
    passengerCoach(root, kit, m, led, m.burgundy, 'Burgundy dining car')];
  const cars = models.map(({ g }) => g);
  // Instance all 6 driving wheels, 14 bogie wheels & 3 articulated couplers (23 -> 3 draw calls!)
  const metalBatchMat = kit.getBatchMaterial(m.iron);
  const drivingWheels = [];
  const bogieWheels = [];
  models.forEach((mod, carIdx) => {
    for (const w of mod.wheels) {
      if (w.driving) drivingWheels.push({ ...w, carIdx });
      else bogieWheels.push({ ...w, carIdx });
    }
  });
  const drivingWheelInst = kit.noShadow(new THREE.InstancedMesh(
    buildWheelPrototype(kit, m, 0.222, true), metalBatchMat, drivingWheels.length,
  ));
  drivingWheelInst.frustumCulled = false;
  engine.g.add(drivingWheelInst);
  const bogieWheelInst = kit.noShadow(new THREE.InstancedMesh(
    buildWheelPrototype(kit, m, 0.143, false), metalBatchMat, bogieWheels.length,
  ));
  bogieWheelInst.frustumCulled = false;
  root.add(bogieWheelInst);
  const couplerGeo = new THREE.BoxGeometry(0.102, 0.084, 1);
  couplerGeo.translate(0, 0.393, 0);
  const couplersInst = kit.noShadow(new THREE.InstancedMesh(couplerGeo, m.iron, models.length - 1));
  couplersInst.frustumCulled = false;
  root.add(couplersInst);

  const puffs = createParticlePool(root, led.ledU, {
    count: 112, tint: [0.75, 0.79, 0.88], seed: 71923, opacity: 0.34, drift: 0.155, acceleration: 0.18,
  });
  const rnd = mulberry32(914);
  const origin = new THREE.Vector3();
  const hitchA = new THREE.Vector3();
  const hitchB = new THREE.Vector3();
  const wheelMat = new THREE.Matrix4();
  const wheelWorldMat = new THREE.Matrix4();
  const wheelPos = new THREE.Vector3();
  const wheelEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const wheelQuat = new THREE.Quaternion();
  const wheelScale = new THREE.Vector3();
  const couplerMat = new THREE.Matrix4();
  const couplerPos = new THREE.Vector3();
  const couplerQuat = new THREE.Quaternion();
  const couplerScale = new THREE.Vector3(1, 1, 1);
  const upAxis = new THREE.Vector3(0, 1, 0);
  const train = { cars, angle: 0.92, speed: 0.224, boost: 0, trigger() { train.boost = 1.32; extraSteam = 6; } };
  let lastPuff = -Infinity;
  let extraSteam = 0;
  let traveled = 0;

  function positionCars() {
    models.forEach(({ g }, i) => {
      const a = train.angle - i * 0.198;
      g.position.set(TR * Math.cos(a), 0, TR * Math.sin(a));
      g.rotation.y = -a - Math.PI / 2;
      g.updateMatrix();
    });
    for (let i = 0; i < drivingWheels.length; i++) {
      const w = drivingWheels[i];
      const spin = -traveled / w.radius;
      wheelPos.set(w.x, w.y, w.z);
      wheelEuler.set(0, w.s < 0 ? Math.PI : 0, w.s < 0 ? Math.PI - spin : spin, 'YXZ');
      wheelQuat.setFromEuler(wheelEuler);
      wheelScale.set(1, 1, 1);
      wheelMat.compose(wheelPos, wheelQuat, wheelScale);
      drivingWheelInst.setMatrixAt(i, wheelMat);
    }
    drivingWheelInst.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < bogieWheels.length; i++) {
      const w = bogieWheels[i];
      const spin = -traveled / w.radius;
      const sc = w.radius / 0.143;
      wheelPos.set(w.x, w.y, w.z);
      wheelEuler.set(0, w.s < 0 ? Math.PI : 0, w.s < 0 ? Math.PI - spin : spin, 'YXZ');
      wheelQuat.setFromEuler(wheelEuler);
      wheelScale.set(sc, sc, 1);
      wheelMat.compose(wheelPos, wheelQuat, wheelScale);
      wheelWorldMat.multiplyMatrices(cars[w.carIdx].matrix, wheelMat);
      bogieWheelInst.setMatrixAt(i, wheelWorldMat);
    }
    bogieWheelInst.instanceMatrix.needsUpdate = true;
    const phase = -traveled / 0.222;
    for (const rod of engine.connectingRods) {
      rod.position.x = 0.084 * Math.cos(phase);
      rod.position.y = 0.345 + 0.084 * Math.sin(phase);
    }
    for (let i = 0; i < models.length - 1; i++) {
      hitchA.set(i === 0 ? -0.775 : -0.676, 0.393, 0).applyMatrix4(cars[i].matrix);
      hitchB.set(0.69, 0.393, 0).applyMatrix4(cars[i + 1].matrix);
      const dx = hitchB.x - hitchA.x;
      const dz = hitchB.z - hitchA.z;
      couplerPos.set((hitchA.x + hitchB.x) * 0.5, 0, (hitchA.z + hitchB.z) * 0.5);
      couplerQuat.setFromAxisAngle(upAxis, Math.atan2(dx, dz));
      couplerScale.set(1, 1, Math.max(0.075, Math.hypot(dx, dz) + 0.06));
      couplerMat.compose(couplerPos, couplerQuat, couplerScale);
      couplersInst.setMatrixAt(i, couplerMat);
    }
    couplersInst.instanceMatrix.needsUpdate = true;
  }

  positionCars();
  return {
    train,
    extraPickables: [bogieWheelInst],
    update(t, dt, running) {
      train.boost *= Math.exp(-0.89 * dt);
      const step = (train.speed * running + train.boost) * dt;
      train.angle = (train.angle + step) % TAU;
      traveled += step * TR;
      positionCars();
      engine.beamU.uTime.value = t;
      engine.beamU.uGain.value = mix(0.42, 1.0, running) * (1.0 + 0.38 * train.boost);
      // Emit in track space. Each soft radial puff keeps only part of the stack's
      // momentum, so the wake peels away from the train even during a boost.
      if (t < lastPuff) lastPuff = -Infinity;
      if (extraSteam || ((running > 0.23 || train.boost > 0.025) && t - lastPuff > 0.135 / (1 + 2.3 * train.boost))) {
        const count = extraSteam ? 9 + extraSteam : 3;
        const carry = Math.min(1.45, (train.speed * running + train.boost) * TR * 0.28);
        origin.fromArray(engine.funnel).applyMatrix4(engine.g.matrix);
        for (let i = 0; i < count; i++) {
          const seed = rnd(), curl = t * 4.6 + i * 0.37;
          const vx = 0.19 - carry * Math.sin(train.angle) + 0.15 * Math.sin(curl);
          const vz = carry * Math.cos(train.angle) + 0.15 * Math.cos(curl);
          puffs.emit([origin.x, origin.y, origin.z], [vx, 0.79 + 0.32 * seed, vz],
            t + (extraSteam ? 0.18 * i / count : 0.016 * i), 1.19 + 0.49 * rnd(), 0.20 + 0.135 * seed);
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
    kit.flatten(makeLantern(kit, g, 0, 4.038, 0, 1.4, m.iron, m.lampGlass, m.snow), g);
    holly(kit, g, m, 0.025, 3.413, 0.078, 0.49);
    ribbonBow(kit, g, 0, 3.395, 0.156, 0.34, m.red, m.gold);
    const bulb = g.localToWorld(new THREE.Vector3(0, 4.048, 0.238));
    root.worldToLocal(bulb);
    lights.push({ p: bulb.toArray(), c: PAL.warm, size: 0.26 });
    kit.flatten(g, root);
    posts.push([i, x, z]);
    pools.push({ pos: [x, 0, z], k: 0.26, col: [1, 0.62, 0.31], dist: LR });
  }
  // Keep the inner lamp posts free-standing. The high perimeter swags live in buildPlazaCanopy.
  for (let i = 0; i < 188; i++) {
    const f = i / 188;
    const a = TAU * f;
    lights.push({ p: [11.2 * Math.cos(a), 0.055, 11.2 * Math.sin(a)],
      c: i % 9 === 0 ? PAL.white : PAL.warm, size: 0.095 + (i % 9 === 0 ? 0.04 : 0), ph: f, mode: 1, dist: 11.2 });
  }
  led.leds(lights, root);
  return { posts };
}

const REINDEER_IDLE_GAIN = 0.78;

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
  const ledPts = led.leds(lights, g, Math.hypot(x, z) * 0.84, { gain: REINDEER_IDLE_GAIN });
  // Sparse real-contour points & wire subset for crisp reflection proxy (no blocky boxes!)
  const stepPt = Math.max(1, Math.floor(lights.length / 115));
  const reflPts = [];
  const reflCols = [];
  for (let i = 0; i < lights.length; i += stepPt) {
    reflPts.push(...lights[i].p);
    reflCols.push(...(lights[i].c || PAL.warm));
  }
  const reflWires = [];
  for (let i = 0; i < wires.length; i += 12) {
    if (i + 5 < wires.length) reflWires.push(wires[i], wires[i + 1], wires[i + 2], wires[i + 3], wires[i + 4], wires[i + 5]);
  }
  const hitBox = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.9, 1.3), new THREE.MeshBasicMaterial({ visible: false }));
  hitBox.position.set(-0.2, 1.45, 0);
  g.add(hitBox);
  const actor = {
    g, hitBox, jumpT: -10, ledGain: ledPts.userData.uGain, currentGain: REINDEER_IDLE_GAIN,
    reflPts, reflCols, reflWires, isIce: stag && x > 0, trigger(t) { this.jumpT = t; },
  };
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
  const thread = t => {
    const d = Math.abs(t - 0.5);
    if (d < 0.026 || Math.abs(d - 0.18) < 0.017) return [241, 185, 84];
    return d < 0.14 ? [88, 13, 38] : [191, 25, 44];
  };
  const swatch = patternedTexture(128, 64, (u, v) => {
    const warp = thread(u), weft = thread(v);
    const weight = (Math.floor(u*128)+Math.floor(v*64))%4 < 2 ? 0.78 : 0.22;
    const color = warp.map((channel,i) => mix(channel, weft[i], weight));
    const loops = Math.cos(u * TAU * 18 + Math.sin(v * TAU * 8) * 0.95);
    const shade = 0.89 + 0.105 * loops + 0.039 * Math.cos(v * TAU * 16);
    return color.map((c) => Math.round(c * shade));
  });
  const fiber = new THREE.MeshStandardMaterial({ map: swatch, roughness: 0.92, side: THREE.DoubleSide });
  const collar = kit.torus(g, fiber, 0, 1.762, 0, 0.335, 0.081, 26, 8);
  collar.rotation.x = Math.PI / 2 + 0.055;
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
    if (i === drape.length - 1) return;
    for (let j = 0; j < 2; j++) {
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

const SNOWMAN_SCALE = 0.72;

function buildSnowman(root, kit, m, led, pools) {
  const g = kit.group(root, 6.4, 0, 8.2, -0.45);
  g.scale.setScalar(SNOWMAN_SCALE);
  g.name = 'Lantern snowman';
  // Packed-snow ground collar + subtle pressed snow rings at sphere seams for organic silhouette
  kit.ball(g, m.snowmanSnow, 0, 0.03, 0, 0.72, 0.11, 0.69, 14, 5);
  kit.torus(g, kit.mat(0xbac8df), 0, 1.03, 0, 0.39, 0.055, 14, 5).rotation.x = Math.PI / 2;
  for (const [r, y, depth] of [[0.625, 0.568, 0.60], [0.454, 1.367, 0.447], [0.330, 2.015, 0.32]]) {
    kit.ball(g, m.snowmanSnow, 0, y, 0, r, r * 0.935, depth, 18, 11);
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
  // Subtle underside brim occlusion rim so top hat seats convincingly on snow head
  kit.cylinder(hat, m.coal, 0, 0.004, 0, 0.365, 0.375, 0.016, 17);
  kit.cylinder(hat, m.iron, 0, 0.037, 0, 0.381, 0.398, 0.061, 17);
  kit.cylinder(hat, m.coal, 0, 0.255, 0, 0.259, 0.226, 0.411, 14);
  kit.cylinder(hat, m.wine, 0, 0.126, 0, 0.238, 0.234, 0.072, 14, true);
  kit.cylinder(hat, m.brass, 0, 0.164, 0, 0.245, 0.244, 0.018, 14, true);
  kit.ball(hat, kit.mat(0xe4ecf8), -0.10, 0.47, -0.043, 0.144, 0.035, 0.132, 8, 4);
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
  const lamp = makeLantern(kit, carrier, 0, -0.295, 0, 0.69, m.brass, m.lampGlass, m.snow);
  for (const [y,r] of [[-0.14,0.125],[0.14,0.183]]) {
    kit.torus(lamp,m.gold,0,y,0,r,0.012,6,4).rotation.x = Math.PI/2;
  }
  kit.ball(lamp,m.gold,0,-0.232,0,0.042,0.065,0.042);
  kit.flatten(lamp, carrier);
  kit.noShadow(carrier);
  led.leds([{ p: [0, -0.29, 0.121], c: PAL.warm, size: 0.18 }], carrier, 8);
  g.updateMatrixWorld(true);
  const pos = g.localToWorld(new THREE.Vector3(-1.107, 0, 0.30));
  pools.push({ pos: [pos.x, 0, pos.z], k: 0.18, col: [1, 0.60, 0.29], dist: 7.2 });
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

// Match the two bowls in buildBrazier. The existing three flame lobes, flying
// embers and stoke interaction remain visible through the pierced metalwork.
function brazierScrolls(root, kit, m) {
  const embers = glowMaterial(0xff5316, 0.72);
  for (const [x, z, yaw] of BRAZIER_SITES) {
    // A broken ring of blackened coals around the crossed logs, below the lip.
    for (let i=0; i<19; i++) {
      const a = TAU*i/19, r = 0.394+0.033*Math.sin(i*2.37);
      const cx = x+r*Math.cos(a), cz = z+r*Math.sin(a), y = 0.78+0.024*Math.cos(3*a);
      kit.ball(root,m.coal,cx,y,cz,0.079,0.068,0.076);
      kit.ball(root,embers,cx,y+0.048,cz,0.062,0.032,0.049).rotation.y = -a;
    }
    for (const [y,r,section,metal] of [[0.56,0.336,0.022,m.iron],[0.815,0.596,0.019,m.gold]]) {
      kit.torus(root,metal,x,y,z,r,section,24,4).rotation.x = Math.PI/2;
    }
    for (let i = 0; i < 8; i++) {
      const angle = i*TAU/8 + yaw;
      const p = (r,y,a) => [x+r*Math.sin(angle+a),y,z+r*Math.cos(angle+a)];
      kit.tube(root,m.iron,curve([p(0.33,0.55,0),p(0.497,0.628,0),
        p(0.59,0.716,0),p(0.613,0.816,0)]),0.022,5,4);
      for (const d of [-1,1]) {
        const tip = p(0.59,0.707,0.19*d);
        kit.tube(root,m.gold,curve([p(0.41,0.59,0),p(0.516,0.638,0.19*d),
          p(0.599,0.717,0.28*d),p(0.62,0.759,0.17*d),p(0.596,0.721,0.116*d),tip]),0.013,10,4);
        kit.ball(root,m.gold,...tip,0.021);
      }
    }
  }
  return embers;
}

function buildCandyCanes(root, kit, m) {
  const material = new THREE.MeshStandardMaterial({
    map: patternedTexture(128, 4, (u) => {
      if (u < 0.098 || u > 0.70) return [245, 237, 218];
      if (u < 0.136 || (u > 0.58 && u < 0.622)) return [211, 68, 64];
      return [161, 16, 29];
    }), roughness: 0.18, metalness: 0.08, envMapIntensity: 1.55,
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
  for (const [x, z, yaw, scale] of CANDY_CANE_SITES) {
    const g = kit.group(root, x, 0, z, yaw);
    g.name = 'Striped candy cane';
    g.scale.setScalar(scale);
    kit.noShadow(kit.mesh(g, geo, material));
    kit.noShadow(kit.mesh(g, tips, m.cream, 2 * r, y - 0.109, 0));
    kit.noShadow(kit.ball(g, m.snow, 0, 0.037, 0, 0.22, 0.088, 0.18, 7, 4));
    kit.flatten(g, root);
  }
  return material;
}

function snowGrainTexture() {
  const bytes = new Uint8Array(128 * 128 * 4);
  const rnd = mulberry32(5051);
  for (let i = 0; i < 128 * 128; i++) {
    const base = 185 + Math.floor((rnd() - 0.5) * 62);
    const sparkle = rnd() > 0.965 ? 255 : base;
    bytes.set([sparkle, sparkle, sparkle, 255], i * 4);
  }
  const tex = new THREE.DataTexture(bytes, 128, 128, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function buildPropsReflectionProxies(kit, railway, lampPosts, reindeerActors) {
  const proxies = [];
  const darkHull = new THREE.MeshBasicMaterial({ color: 0x070a14 });
  const darkBox = new THREE.MeshBasicMaterial({ color: 0x160a10 });
  const winGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.42, 0.94, 0.46) });
  const headGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.05, 1.62, 0.95) });
  const ribbonGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, 0.84, 0.36) });
  const treeGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.14, 0.46, 0.22) });
  const lampGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.65, 1.06, 0.46) });

  // Shared crisp point shader for dotted train roofline bulbs & real-contour reindeer LED reflections
  const dotU = { uPixel: { value: 0.002 }, uGain: { value: 1.0 } };
  const dotMat = new THREE.ShaderMaterial({
    uniforms: dotU,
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
        gl_PointSize = clamp(aSize / (max(-mv.z, 0.1) * max(uPixel, 0.0001)), 1.4, 16.0);
        vCol = color;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uGain;
      varying vec3 vCol;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        if (r >= 1.0) discard;
        float core = 1.0 - smoothstep(0.08, 0.48, r);
        float halo = exp(-4.8 * r * r) * 0.45;
        gl_FragColor = vec4(clamp(vCol * (core * 1.45 + halo) * uGain, 0.0, 2.3), 1.0);
      }
    `,
  });

  // 1) Dynamic 4-car train reflection proxies (4 discrete sash windows per coach side + dotted roofline bulbs!)
  const winPaneGeo = new THREE.PlaneGeometry(0.185, 0.155);
  const trainProxyCars = railway.train.cars.map((car, i) => {
    const pg = new THREE.Group();
    const isEngine = i === 0;
    const isFlatbed = i === 1;
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(isEngine ? 1.42 : 1.24, isFlatbed ? 0.34 : 0.64, 0.56),
      darkHull,
    );
    hull.position.y = isFlatbed ? 0.46 : 0.66;
    pg.add(hull);
    if (isEngine) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.45, 6), darkHull);
      stack.position.set(0.52, 1.02, 0);
      pg.add(stack);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), headGlow);
      head.position.set(0.84, 0.89, 0);
      pg.add(head);
      // The compact brass lamp reflects in the ice. Airborne mist has no solid outline.
      for (const s of [-1, 1]) {
        const cabW = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.18), winGlow);
        cabW.position.set(-0.50, 0.82, s * 0.295);
        cabW.rotation.y = s > 0 ? 0 : Math.PI;
        pg.add(cabW);
      }
    } else if (isFlatbed) {
      const miniTree = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.60, 7), treeGlow);
      miniTree.position.set(0.37, 0.94, 0);
      pg.add(miniTree);
      // Dark gift boxes with narrow golden ribbon strips (no bright solid block!)
      for (const [gx, gy, gz, w, h, d] of [[-0.41, 0.72, 0.03, 0.30, 0.32, 0.32], [-0.06, 0.69, 0.08, 0.30, 0.26, 0.25], [0.13, 0.65, -0.13, 0.22, 0.17, 0.17]]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), darkBox);
        b.position.set(gx, gy, gz);
        pg.add(b);
        const r = new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, h * 0.22, d * 1.04), ribbonGlow);
        r.position.set(gx, gy + h * 0.15, gz);
        pg.add(r);
      }
    } else {
      // 4 discrete sash windows per side matching exact real coach window coordinates [-0.456, -0.152, 0.152, 0.456]
      for (const s of [-1, 1]) {
        for (const wx of [-0.456, -0.152, 0.152, 0.456]) {
          const wp = new THREE.Mesh(winPaneGeo, winGlow);
          wp.position.set(wx, 0.747, s * 0.292);
          wp.rotation.y = s > 0 ? 0 : Math.PI;
          pg.add(wp);
        }
      }
      // Segmented discrete roofline bulbs (replaces continuous yellow bar!)
      const bPos = [];
      const bCol = [];
      const bSz = [];
      for (const s of [-1, 1]) {
        for (let k = 0; k < 8; k++) {
          bPos.push(mix(-0.62, 0.62, k / 7), 0.925, s * 0.32);
          const col = k % 3 === 0 ? [1.0, 0.28, 0.18] : [1.0, 0.78, 0.42];
          bCol.push(...col);
          bSz.push(0.11);
        }
      }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
      bg.setAttribute('color', new THREE.Float32BufferAttribute(bCol, 3));
      bg.setAttribute('aSize', new THREE.Float32BufferAttribute(bSz, 1));
      pg.add(new THREE.Points(bg, dotMat));
    }
    kit.bake(pg);
    pg.position.copy(car.position);
    pg.rotation.copy(car.rotation);
    proxies.push(pg);
    return pg;
  });

  // 2) Static Victorian lamps & snowman lantern proxy group
  const staticGroup = new THREE.Group();
  const postGeo = new THREE.CylinderGeometry(0.08, 0.16, 3.8, 6);
  const orbGeo = new THREE.SphereGeometry(0.16, 8, 6);
  for (const [, x, z] of lampPosts) {
    const post = new THREE.Mesh(postGeo, darkHull);
    post.position.set(x, 1.9, z);
    staticGroup.add(post);
    const lantern = new THREE.Mesh(orbGeo, lampGlow);
    lantern.position.set(x, 4.04, z);
    staticGroup.add(lantern);
  }
  const snowBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36 * SNOWMAN_SCALE, 0.58 * SNOWMAN_SCALE, 2.2 * SNOWMAN_SCALE, 8),
    darkHull
  );
  snowBody.position.set(6.4, 1.1 * SNOWMAN_SCALE, 8.2);
  staticGroup.add(snowBody);
  const snowLantern = new THREE.Mesh(new THREE.SphereGeometry(0.13 * SNOWMAN_SCALE, 8, 6), lampGlow);
  snowLantern.position.set(6.4 - 0.98 * SNOWMAN_SCALE, 1.52 * SNOWMAN_SCALE, 8.2 + 0.65 * SNOWMAN_SCALE);
  staticGroup.add(snowLantern);
  kit.bake(staticGroup);
  proxies.push(staticGroup);

  // 3) True-contour wireframe + LED-point reindeer reflection proxies (NO boxy blocks!; synced to restrained idle/active LED gain)
  const deerDotU = { uPixel: dotU.uPixel, uGain: { value: REINDEER_IDLE_GAIN } };
  const deerDotMat = dotMat.clone();
  deerDotMat.uniforms = deerDotU;
  const deerProxies = reindeerActors.map((rd) => {
    const dg = new THREE.Group();
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.Float32BufferAttribute(rd.reflWires, 3));
    dg.add(new THREE.LineSegments(wGeo, new THREE.LineBasicMaterial({ color: rd.isIce ? 0x2a3b52 : 0x3b2a19 })));

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.Float32BufferAttribute(rd.reflPts, 3));
    pGeo.setAttribute('color', new THREE.Float32BufferAttribute(rd.reflCols, 3));
    const sizes = new Float32Array(rd.reflPts.length / 3).fill(0.135);
    pGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
    dg.add(new THREE.Points(pGeo, deerDotMat));

    dg.position.copy(rd.g.position);
    dg.rotation.copy(rd.g.rotation);
    dg.scale.copy(rd.g.scale);
    proxies.push(dg);
    return { dg, rd };
  });

  const baseWinCol = new THREE.Color(1.42, 0.94, 0.46);
  const baseLampCol = new THREE.Color(1.65, 1.06, 0.46);
  const tmpTint = new THREE.Color(1, 1, 1);

  function sync(state) {
    const intro = state?.S?.intro ?? I.full + 3;
    const running = smooth(I.village, I.village + 1.5, intro);
    const gain = (state?.themeState?.windowGain ?? 1.0) * mix(0.45, 1.0, running);
    const wt = state?.themeState?.windowTint;
    if (wt) tmpTint.setRGB(wt[0], wt[1], wt[2]); else tmpTint.setRGB(1, 1, 1);
    winGlow.color.copy(baseWinCol).multiply(tmpTint).multiplyScalar(gain);
    lampGlow.color.copy(baseLampCol).multiply(tmpTint).multiplyScalar(mix(0.65, 1.0, running));
    dotU.uPixel.value = state?.reflPixel || 0.002;
    const baseRun = mix(0.45, 1.0, running);
    dotU.uGain.value = baseRun;
    let peakDeerGain = REINDEER_IDLE_GAIN;
    for (const { rd } of deerProxies) peakDeerGain = Math.max(peakDeerGain, rd.currentGain ?? REINDEER_IDLE_GAIN);
    deerDotU.uGain.value = baseRun * peakDeerGain;
    for (let i = 0; i < trainProxyCars.length; i++) {
      trainProxyCars[i].position.copy(railway.train.cars[i].position);
      trainProxyCars[i].rotation.copy(railway.train.cars[i].rotation);
    }
    for (const { dg, rd } of deerProxies) {
      dg.position.y = rd.g.position.y;
      dg.rotation.z = rd.g.rotation.z;
    }
  }

  return { proxies, sync };
}

export function buildProps(scene, ledSys) {
  const kit = createModelKit();
  const root = kit.group(scene);
  root.name = 'Christmas village props';
  const snowGrain = snowGrainTexture();
  const m = {
    snow: new THREE.MeshStandardMaterial({
      color: 0xe4ecf8, roughness: 0.88, metalness: 0.01,
      bumpMap: snowGrain, bumpScale: 0.026, roughnessMap: snowGrain,
    }),
    // Dedicated snowman snow: soft cool moonlight subsurface fill so lower spheres stay luminous (68..76) next to coal buttons
    snowmanSnow: new THREE.MeshStandardMaterial({
      color: 0xecf3ff, emissive: new THREE.Color(0x1b2b4a), emissiveIntensity: 0.28,
      roughness: 0.84, metalness: 0.01, bumpMap: snowGrain, bumpScale: 0.030, roughnessMap: snowGrain,
    }),
    snowShade: new THREE.MeshStandardMaterial({ color: 0xbac8df, roughness: 0.92, metalness: 0.01 }),
    iron: kit.mat(0x222229, 'metal'), coal: kit.mat(0x16141a), gunmetal: kit.mat(0x464245, 'metal'),
    brass: kit.mat(0xb78d4b, 'metal'), gold: kit.mat(0xe9bc68, 'metal'),
    railSide: new THREE.MeshStandardMaterial({ color: 0x2a303a, roughness: 0.56, metalness: 0.45 }),
    rail: new THREE.MeshStandardMaterial({ color: 0xc8d4e2, roughness: 0.16, metalness: 0.92, envMapIntensity: 1.6 }),
    spokes: kit.mat(0xa92c32, 'metal'),
    sapphire: new THREE.MeshStandardMaterial({ color: 0x103971, roughness: 0.21, metalness: 0.25, envMapIntensity: 1.55 }),
    burgundy: new THREE.MeshStandardMaterial({ color: 0x791635, roughness: 0.21, metalness: 0.25, envMapIntensity: 1.55 }),
    red: kit.mat(0xaa1b2c, 'paint'), wine: kit.mat(0x6e192c, 'paint'), green: kit.mat(0x185140, 'paint'),
    pine: kit.mat(0x2d633e), cream: kit.mat(0xf3e6c9, 'paint'), blue: kit.mat(0x25476c, 'paint'),
    oak: kit.mat(0x523225), sleeper: kit.mat(0x432c25), blush: kit.mat(0xbb625e, 'paint'),
    carrot: kit.mat(0xe9873d, 'paint'), carrotShade: kit.mat(0xae5124, 'paint'),
    holly: new THREE.MeshStandardMaterial({ color: 0x2b653a, roughness: 0.57, side: THREE.DoubleSide }),
    coachGlass: glowMaterial(0xffb45a, 0.96), lampGlass: glowMaterial(0xffb862, 0.92), headlamp: glowMaterial(0xffdf9b, 1.18),
  };
  const pools = [];
  const pickables = [];
  track(root, kit, m);
  const railway = buildTrain(root, kit, m, ledSys);
  const lampInfo = buildLamps(root, kit, m, ledSys, pools);
  const warm = [[1, 0.78, 0.41], PAL.white, PAL.gold];
  const reindeerActors = [
    reindeer(root, kit, ledSys, -7.4, 5.4, 0.37, 1.16, true, warm),
    reindeer(root, kit, ledSys, -9.0, 3.8, 0.68, 0.89, false, warm),
    reindeer(root, kit, ledSys, 9.2, -4.8, -2.44, 1.22, true, [PAL.ice, [0.86, 0.94, 1], PAL.ice]),
  ];
  const figure = buildSnowman(root, kit, m, ledSys, pools);
  const embers = brazierScrolls(root, kit, m);
  const candyCaneMat = buildCandyCanes(root, kit, m);
  kit.bake(root);
  for (const car of railway.train.cars) kit.pick(car, 'train', railway.train, pickables);
  for (const extra of railway.extraPickables || []) {
    extra.userData.train = railway.train;
    pickables.push(extra);
  }
  kit.pick(figure.snowman.g, 'snowman', figure.snowman, pickables);
  for (const rd of reindeerActors) pickables.push(rd.hitBox);

  // Shadow diet: keep castShadow ONLY on main lamp-post shafts, train car bodies, snowman body & top hat!
  const metalBatchMat = kit.getBatchMaterial(m.iron);
  const paintBatchMat = kit.getBatchMaterial(m.red);
  const matteBatchMat = kit.getBatchMaterial(m.coal);
  const trainCarSet = new Set(railway.train.cars);
  const noShadowMats = new Set([
    m.snow, m.holly, m.coachGlass, m.lampGlass, m.headlamp, embers,
    m.rail, m.railSide, m.sleeper, candyCaneMat,
  ]);
  const noCastShadowMeshes = [];
  root.traverse((obj) => {
    if (!obj.isMesh || obj.material?.visible === false) return;
    let keep = false;
    if (!obj.userData?.noCastShadow && !noShadowMats.has(obj.material) && obj.material?.isMeshStandardMaterial) {
      if (obj.parent === root && obj.material === metalBatchMat) keep = true; // 7 Victorian lamp shafts + brazier scrolls (1 shadow call)
      else if (trainCarSet.has(obj.parent) && (
        obj.material === metalBatchMat ||
        obj.material === m.sapphire ||
        obj.material === m.burgundy ||
        ((obj.parent === railway.train.cars[0] || obj.parent === railway.train.cars[1]) && obj.material === paintBatchMat)
      )) keep = true;
      else if (obj.parent === figure.snowman.g && obj.material === m.snowmanSnow) keep = true;
      else if (obj.parent === figure.snowman.hat && obj.material === matteBatchMat) keep = true;
    }
    if (!keep) {
      obj.castShadow = false;
      obj.userData.noCastShadow = true;
      noCastShadowMeshes.push(obj);
    }
  });
  let shadowsSynced = false;

  // Static ground contact footprints (reindeer moved to dynamic so jump shadows fade/follow!)
  const contactStatic = [
    { type: 'ellipse', x: 6.4, z: 8.2, rx: 0.82 * SNOWMAN_SCALE, rz: 0.78 * SNOWMAN_SCALE, yaw: -0.45, strength: 0.62, softness: 0.42, height: 0, visible: true },
    ...lampInfo.posts.map(([, x, z]) => ({ type: 'ellipse', x, z, rx: 0.42, rz: 0.42, yaw: 0, strength: 0.55, softness: 0.32, height: 0, visible: true })),
    ...CANDY_CANE_SITES.map(([x, z, , scale]) => (
      { type: 'ellipse', x, z, rx: 0.28 * scale, rz: 0.28 * scale, yaw: 0, strength: 0.44, softness: 0.24, height: 0, visible: true }
    )),
  ];

  // 7 pre-allocated reusable dynamic footprints: 4 train capsules + 3 jumping reindeer ellipses (total 18+7=25 <= 28)
  const trainDyn = railway.train.cars.map((car, i) => ({
    type: 'capsule',
    x: car.position.x,
    z: car.position.z,
    rx: i === 0 ? 0.84 : 0.74,
    rz: 0.34,
    yaw: car.rotation.y,
    strength: 0.62,
    softness: 0.28,
    height: 0,
    visible: true,
  }));
  const deerDynSpecs = [
    { x: -7.4, z: 5.4, rx: 0.95, rz: 0.52, yaw: 0.37, strength: 0.40, softness: 0.38 },
    { x: -9.0, z: 3.8, rx: 0.75, rz: 0.42, yaw: 0.68, strength: 0.38, softness: 0.34 },
    { x: 9.2, z: -4.8, rx: 0.98, rz: 0.52, yaw: -2.44, strength: 0.40, softness: 0.38 },
  ];
  const deerDyn = deerDynSpecs.map((d) => ({ type: 'ellipse', ...d, height: 0, visible: true }));
  const contactDynamic = [...trainDyn, ...deerDyn];

  const refl = buildPropsReflectionProxies(kit, railway, lampInfo.posts, reindeerActors);

  let galaGlow = 0;
  let prevUpdateT = -Infinity;

  function update(t, dt, S, pixel) {
    if (!shadowsSynced) {
      for (let i = 0; i < noCastShadowMeshes.length; i++) noCastShadowMeshes[i].castShadow = false;
      shadowsSynced = true;
    }
    ledSys.update(t, S, pixel);
    if (t < prevUpdateT - 0.5) galaGlow = 0;
    prevUpdateT = t;
    const running = smooth(I.village, I.village + 1.5, S?.intro ?? I.full + 3);
    const galaCue = (S?.ledBoost ?? 0) > 0.12 || (S?.gal ?? 0) > 0.08 || (S?.heart ?? 0) > 0.08;
    if (galaCue) galaGlow = 1.0;
    else galaGlow = Math.max(0, galaGlow - Math.max(0, dt || 0) * 0.14);
    m.coachGlass.emissiveIntensity = mix(0.52, 0.79, running);
    embers.emissiveIntensity = 0.73 + 0.128 * Math.sin(t * 4.2) + 0.072 * Math.sin(t * 8.7);
    m.lampGlass.emissiveIntensity = mix(0.65, 0.92, running);
    railway.update(t, dt, running);
    for (let i = 0; i < trainDyn.length; i++) {
      const car = railway.train.cars[i];
      trainDyn[i].x = car.position.x;
      trainDyn[i].z = car.position.z;
      trainDyn[i].yaw = car.rotation.y;
    }
    figure.update(t);
    for (let i = 0; i < reindeerActors.length; i++) {
      const rd = reindeerActors[i];
      const age = t - rd.jumpT;
      const k = age / 1.35;
      if (k >= 0 && k <= 1) {
        rd.g.position.y = Math.sin(k * Math.PI) * 1.18;
        rd.g.rotation.z = Math.sin(k * Math.PI * 2) * 0.16;
      } else {
        rd.g.position.y = 0;
        rd.g.rotation.z = 0;
      }
      const clickGlow = age >= 0 ? (1 - smooth(1.6, 3.6, age)) : 0;
      const activeGlow = Math.max(clickGlow, galaGlow, clamp((S?.ledBoost ?? 0) * 1.4, 0, 1));
      const gain = mix(REINDEER_IDLE_GAIN, 1.02, activeGlow);
      rd.currentGain = gain;
      if (rd.ledGain) rd.ledGain.value = gain;
      deerDyn[i].height = Math.max(0, rd.g.position.y);
    }
  }

  return {
    update,
    pickables,
    pools,
    train: railway.train,
    snowman: figure.snowman,
    reindeer: reindeerActors,
    reflectionProxies: refl.proxies,
    contactStatic,
    contactDynamic,
    updateReflection: refl.sync,
  };
}
