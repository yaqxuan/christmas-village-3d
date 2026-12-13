import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, GLSL_COMMON, mix, mulberry32, smooth } from './util.js';

const BOTTOM_Y = -0.68;
const TOP_Y = 0.72;
const TAU = Math.PI * 2;
const BLOOM_SECONDS = 2.2;
const HEART_Y = 0.614;
const DUST_COUNT = 48;
const BILLBOARD_HALF_SIZE = 0.01;

// All shader colors are scene-linear. Ordinary crystal and metal stay below
// the bloom pass even where the gift light falls directly on a concave surface.
const CRYSTAL_LIMIT = '1.24';
const GLASS_MATH = /* glsl */`
  ${GLSL_COMMON}

  vec3 unitVector(vec3 v) {
    return v * inversesqrt(max(dot(v, v), 1e-12));
  }

  vec3 viewEye(vec3 p) {
    return isOrthographic ? vec3(0.0, 0.0, 1.0) : unitVector(-p);
  }

  vec3 limitCrystal(vec3 c) {
    return c * min(1.0, ${CRYSTAL_LIMIT} / max(max(c.r, c.g), max(c.b, 1e-5)));
  }
`;

const SURFACE_VERTEX = /* glsl */`
  varying vec2 vUv;
  varying vec3 vViewPosition;
  varying vec3 vViewNormal;

  void main() {
    vUv = uv;
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = p.xyz;
    vViewNormal = normalMatrix * normal;
    gl_Position = projectionMatrix * p;
  }
`;

function makeGlass(frosted) {
  return new THREE.ShaderMaterial({
    name: frosted ? 'Frosted crystal leaf' : 'Blush champagne crystal',
    defines: frosted ? { FROSTED_LEAF: 1 } : {},
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: true,
    forceSinglePass: true,
    vertexShader: SURFACE_VERTEX,
    fragmentShader: /* glsl */`
      ${GLASS_MATH}
      varying vec2 vUv;
      varying vec3 vViewPosition;
      varying vec3 vViewNormal;

      void main() {
        vec3 eye = viewEye(vViewPosition);
        vec3 n = unitVector(vViewNormal);
        float facing = dot(n, eye);
        n *= facing < 0.0 ? -1.0 : 1.0;
        float fresnel = safePow(1.0 - clamp(abs(facing), 0.0, 1.0), 2.8);
        float side = abs(vUv.x * 2.0 - 1.0);
        float edgeDistance = min(1.0 - side, 1.0 - vUv.y);
        float edge = 1.0 - smoothstep(0.014, 0.065 + fwidth(edgeDistance), edgeDistance);
        float thin = max(smoothstep(0.24, 1.0, vUv.y), 0.88 * safePow(side, 5.0));

        vec3 key = unitVector(vec3(-0.48, 0.57, 0.61) + eye);
        vec3 fill = unitVector(vec3(0.66, -0.13, 0.74) + eye);
        float warm = clamp(dot(n, key), 0.0, 1.0);
        float cool = clamp(dot(n, fill), 0.0, 1.0);
        vec3 reflection = reflect(-eye, n);
        float spectrum = clamp(0.5 + 0.42 * reflection.x - 0.22 * reflection.y, 0.0, 1.0);
        vec3 prism = mix(vec3(0.62, 0.84, 1.16), vec3(1.11, 0.82, 0.89),
          smoothstep(0.09, 0.52, spectrum));
        prism = mix(prism, vec3(1.14, 1.02, 0.78), smoothstep(0.50, 0.95, spectrum));

        #ifdef FROSTED_LEAF
          vec3 base = mix(vec3(0.09, 0.10, 0.15), vec3(0.42, 0.38, 0.44), thin);
          float rib = vUv.y * 7.5 - side * 0.62;
          float ribs = 1.0 - smoothstep(0.045, 0.12 + fwidth(rib), abs(fract(rib) - 0.5));
          base += vec3(0.28, 0.20, 0.16) * ribs * side;
          float grain = vnoise(vUv * vec2(41.0, 77.0));
          base *= 0.88 + 0.22 * grain;
          vec3 edgeTint = vec3(1.12, 0.96, 0.86);
        #else
          // Rich Baccarat rose-quartz / champagne-ruby crystal glass depth (pure linear HDR, zero white-out!)
          vec3 deepCore = vec3(0.18, 0.018, 0.062);
          vec3 midRose = vec3(0.68, 0.13, 0.27);
          vec3 lipPearl = vec3(0.98, 0.66, 0.76);
          vec3 base = mix(deepCore, midRose, smoothstep(0.04, 0.62, vUv.y));
          base = mix(base, lipPearl, smoothstep(0.58, 0.98, thin));
          // Subtle inner crystal warmth near the diamond heart
          float heart = (1.0 - smoothstep(0.0, 0.48, vUv.y)) * (1.0 - side * 0.85);
          base += vec3(0.22, 0.075, 0.095) * heart;
          vec3 edgeTint = vec3(1.20, 0.95, 1.04);
        #endif

        // Strong sculptural light-to-shadow curvature + razor-sharp crystal Fresnel & diamond specular glints
        vec3 c = base * (0.24 + 0.62 * warm + 0.26 * cool);
        c += vec3(1.05, 0.84, 0.74) * (0.22 * safePow(warm, 14.0) + 0.58 * safePow(warm, 72.0));
        c += vec3(0.72, 0.90, 1.18) * (0.14 * safePow(cool, 18.0) + 0.44 * safePow(cool, 84.0));
        c += prism * (0.42 + 0.34 * thin) * fresnel;
        c = mix(c, edgeTint, edge * (0.55 + 0.35 * fresnel));
        float alpha = min(0.96, 0.76 + 0.14 * thin + 0.16 * fresnel + 0.12 * edge);
        gl_FragColor = vec4(limitCrystal(c), alpha);
      }
    `,
  });
}

function makeGold() {
  const material = new THREE.MeshPhysicalMaterial({
    name: '18K pale champagne rose gold',
    color: 0xe6bfb0,
    metalness: 0.95,
    roughness: 0.14,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    envMapIntensity: 2.2,
    emissive: 0x3b221c,
    emissiveIntensity: 0.28,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
      float peak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
      outgoingLight *= min(1.0, ${CRYSTAL_LIMIT} / max(peak, 1e-5));
      #include <opaque_fragment>
    `);
  };
  return material;
}

function makeDiamond(champagne) {
  return new THREE.ShaderMaterial({
    name: champagne ? 'Champagne brilliant-cut heart' : 'Ice-white brilliant-cut dewdrop',
    defines: champagne ? { CHAMPAGNE_HEART: 1 } : {},
    vertexShader: /* glsl */`
      varying vec3 vFacet;
      varying vec3 vViewNormal;
      varying vec3 vViewPosition;

      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vFacet = normal;
        vViewNormal = normalMatrix * normal;
        vViewPosition = p.xyz;
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLASS_MATH}
      varying vec3 vFacet;
      varying vec3 vViewNormal;
      varying vec3 vViewPosition;

      void main() {
        vec3 n = unitVector(vViewNormal);
        vec3 eye = viewEye(vViewPosition);
        float angle = clamp(dot(n, eye), 0.0, 1.0);
        vec3 reflected = reflect(-eye, n);
        float window = smoothstep(0.56, 0.93, dot(reflected, vec3(-0.51, 0.50, 0.70)));
        float spectral = 0.5 + 0.5 * sin(reflected.x * 7.0 + reflected.y * 5.0);
        float cut = 0.5 + 0.5 * cos(dot(vFacet, vec3(8.0, 12.7, 5.2)));

        #ifdef CHAMPAGNE_HEART
          vec3 body = mix(vec3(0.53, 0.39, 0.39), vec3(1.06, 0.93, 0.78), angle);
          vec3 warm = vec3(1.02, 0.94, 0.79);
        #else
          vec3 body = mix(vec3(0.40, 0.51, 0.67), vec3(0.91, 1.02, 1.12), angle);
          vec3 warm = vec3(1.02, 0.93, 0.86);
        #endif
        vec3 fire = mix(vec3(0.78, 0.94, 1.04), warm, spectral);
        float flash = 1.32 * safePow(max(0.0, dot(reflected, vec3(0.39, 0.58, 0.715))), 16.0);
        flash += 0.94 * safePow(max(0.0, dot(reflected, vec3(-0.60, -0.15, 0.785))), 23.0);
        vec3 c = body * (0.58 + 0.29 * cut + 0.19 * window) + fire * flash;
        gl_FragColor = vec4(min(c, vec3(2.20)), 1.0);
      }
    `,
  });
}

function gridGeometry(rows, columns, positionAt) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let row = 0; row <= rows; row++) {
    const t = row / rows;
    for (let col = 0; col <= columns; col++) {
      const u = col / columns;
      positions.push(...positionAt(2 * u - 1, t));
      uvs.push(u, t);
      if (row === rows || col === columns) continue;
      const a = row * (columns + 1) + col;
      const next = a + columns + 1;
      indices.push(a, a + 1, next, a + 1, next + 1, next);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function petalPoint(profile, seed, u, t) {
  const { height, width, sweep, lip, cup } = profile;
  const round = Math.sin(Math.PI * t) ** 0.8;
  const upper = t ** 5;
  const edge = u * u;
  const wave = Math.sin(7.5 * u + seed) * upper;
  const lobe = Math.exp(-23 * u * u);
  const flare = mix(0.10, 0.68, t) + 0.55 * round;
  return [
    u * width * flare + width * 0.14 * t * t * Math.sin(seed),
    height * (t - upper * (0.145 * edge + 0.028 * lobe)) + width * 0.044 * wave,
    sweep * t * t + lip * t ** 7 - cup * edge * Math.sin(t * 2.44)
      + width * upper * (0.075 * wave + 0.085 * u * Math.cos(seed)),
  ];
}

const WHORLS = [
  { count: 4,  y: 0.251, radius: 0.034, height: 0.475, width: 0.077, sweep: 0.021, lip: 0.015, cup: 0.048, open: 0.058 },
  { count: 5,  y: 0.205, radius: 0.047, height: 0.435, width: 0.104, sweep: 0.046, lip: 0.024, cup: 0.054, open: 0.244 },
  { count: 6,  y: 0.176, radius: 0.062, height: 0.414, width: 0.124, sweep: 0.069, lip: 0.034, cup: 0.066, open: 0.268 },
  { count: 7,  y: 0.157, radius: 0.081, height: 0.380, width: 0.142, sweep: 0.093, lip: 0.042, cup: 0.070, open: 0.308 },
  { count: 8,  y: 0.149, radius: 0.099, height: 0.350, width: 0.148, sweep: 0.101, lip: 0.049, cup: 0.074, open: 0.340 },
];
const DEW_PETALS = new Map([[26, -0.34], [29, 0.28], [23, -0.26], [21, 0.38]]);

function makePetals() {
  const random = mulberry32(121803);
  let index = 0;
  return WHORLS.flatMap((whorl, ring) => Array.from({ length: whorl.count }, (_, i) => {
    const seed = random() * TAU;
    const angle = TAU * i / whorl.count + ring * 0.51 + (random() - 0.5) * 0.14;
    const raised = ring === 4 ? 0.032 * Math.exp(-((i - 2) ** 2) / 0.32) : 0;
    const profile = {
      ...whorl,
      height: whorl.height * mix(0.92, 1.045, random()) + raised,
      width: whorl.width * mix(0.94, 1.07, random()),
    };
    const point = (u, t) => petalPoint(profile, seed, u, t);
    const dewU = DEW_PETALS.get(index++);
    const dew = dewU === undefined ? null : new THREE.Vector3(...point(dewU, 0.975)).add(
      new THREE.Vector3(0, 0.011, 0.005),
    );
    return {
      geometry: gridGeometry(10, 10, point),
      origin: new THREE.Vector3(Math.sin(angle) * whorl.radius, whorl.y, Math.cos(angle) * whorl.radius),
      angle,
      pitch: -0.11 + 0.035 * ring - 0.66 * raised + (random() - 0.5) * 0.09,
      open: whorl.open,
      delay: (4 - ring) * 0.075,
      seed,
      dew,
    };
  }));
}

function tube(points, startRadius, endRadius, segments, sides) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geometry = new THREE.TubeGeometry(curve, segments, startRadius, sides, false);
  const positions = geometry.attributes.position;
  const normals = geometry.attributes.normal;
  const center = new THREE.Vector3();
  const indices = Array.from(geometry.index.array);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, center);
    const radius = mix(startRadius, endRadius, t);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      positions.setXYZ(k, center.x + normals.getX(k) * radius,
        center.y + normals.getY(k) * radius, center.z + normals.getZ(k) * radius);
    }
  }
  const end = segments * (sides + 1);
  for (let j = 1; j < sides - 1; j++) {
    indices.push(0, j + 1, j, end, end + j, end + j + 1);
  }
  geometry.setIndex(indices);
  return { geometry, curve };
}

const vec = (x, y, z) => new THREE.Vector3(x, y, z);

function makeLeaflet(root, tip, width, lift, roll, metal, leaves) {
  const axis = tip.clone().sub(root);
  const side = vec(axis.y, -axis.x, 0).normalize().applyAxisAngle(axis.clone().normalize(), roll);
  const normal = side.clone().cross(axis).normalize();
  const center = (t) => root.clone().addScaledVector(axis, t).addScaledVector(normal, lift * Math.sin(Math.PI * t));
  leaves.push(gridGeometry(18, 4, (u, t) => {
    const envelope = Math.sin(Math.PI * t) ** 0.79 * (1.20 - 0.47 * t);
    const interval = (t * 9) % 1;
    const notch = 1 - 0.18 * (1 - Math.abs(2 * interval - 1));
    const blade = center(t).addScaledVector(side, u * width * (0.012 + envelope * notch));
    blade.addScaledVector(normal, -lift * u * u * envelope * 0.65);
    return blade.toArray();
  }));
  const vein = [0, 0.31, 0.63, 0.97].map((t) => center(t).addScaledVector(normal, 0.0013));
  metal.push(tube(vein, 0.0034, 0.0007, 6, 4).geometry);
  return center(0.72).addScaledVector(normal, 0.014);
}

function makeSprig(root, tip, flip, scale, metal, leaves) {
  const axis = tip.clone().sub(root);
  const side = vec(-axis.y, axis.x, 0).normalize();
  const branch = tube([root, root.clone().lerp(tip, 0.49).addScaledVector(side, 0.026 * flip), tip],
    0.010, 0.0027, 12, 6);
  metal.push(branch.geometry);
  for (const [t, sign, length] of [[0.32, 1, 0.142], [0.39, -1, 0.154], [0.60, 1, 0.116], [0.67, -1, 0.104]]) {
    const from = branch.curve.getPointAt(t);
    const to = from.clone().addScaledVector(axis, 0.21).addScaledVector(side, sign * flip * length * scale);
    to.z += sign * 0.035 * scale;
    makeLeaflet(from, to, 0.039 * scale, 0.022 * scale, 0.22 * sign, metal, leaves);
  }
  return makeLeaflet(tip, tip.clone().addScaledVector(axis, 0.47),
    0.048 * scale, 0.026 * scale, -0.20 * flip, metal, leaves);
}

function makeSetting() {
  const stem = tube([
    vec(-0.084, BOTTOM_Y, 0.026), vec(-0.084, -0.60, 0.026), vec(-0.036, -0.45, 0.008),
    vec(0.046, -0.255, -0.026), vec(0.038, -0.076, -0.024), vec(0, 0.167, 0),
  ], 0.015, 0.022, 32, 8);
  const metal = [stem.geometry];
  const leaves = [];
  const leafDew = [
    makeSprig(stem.curve.getPointAt(0.36), vec(-0.303, -0.220, 0.077), 1, 0.94, metal, leaves),
    makeSprig(stem.curve.getPointAt(0.60), vec(0.259, -0.012, 0.043), -1, 0.81, metal, leaves),
  ];

  const receptacle = new THREE.LatheGeometry([
    [0, 0.117], [0.022, 0.118], [0.033, 0.126], [0.054, 0.151],
    [0.072, 0.171], [0.068, 0.178], [0.044, 0.159], [0, 0.154],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 16);
  metal.push(receptacle);

  for (let i = 0; i < 5; i++) {
    const angle = i * TAU / 5 + 0.34;
    const sepal = gridGeometry(8, 4, (u, t) => {
      const width = 0.024 * (0.10 + Math.sin(Math.PI * t) * (1 - 0.50 * t)) * (1 - 0.96 * t);
      return [u * width, 0.130 + 0.133 * t - 0.025 * u * u * Math.sin(Math.PI * t),
        0.032 + 0.094 * t + 0.027 * Math.sin(Math.PI * t) - 0.010 * u * u];
    });
    sepal.rotateY(angle);
    metal.push(sepal);
  }

  for (const [t, sign, size] of [[0.22, 1, 0.052], [0.47, -1, 0.065], [0.73, 1, 0.045]]) {
    const root = stem.curve.getPointAt(t);
    metal.push(tube([root, root.clone().add(vec(sign * size * 0.65, 0.018, 0.008)),
      root.clone().add(vec(sign * size, 0.037, 0.013))], 0.012, 0.0007, 7, 5).geometry);
  }

  const mergedMetal = mergeGeometries(metal);
  const metalMaterial = makeGold();
  // The sculpted sepal backs are visible when seen from above the blossom.
  metalMaterial.side = THREE.DoubleSide;
  return { metal: mergedMetal, leaves: mergeGeometries(leaves), metalMaterial, leafDew };
}

function brilliantGeometry() {
  const ring = (count, radius, y, offset = 0) => Array.from({ length: count }, (_, i) => {
    const a = TAU * (i + offset) / count;
    return vec(radius * Math.sin(a), y, radius * Math.cos(a));
  });
  const table = ring(8, 0.46, 0.44);
  const stars = ring(8, 0.68, 0.33, 0.5);
  const crown = ring(16, 1, 0.045);
  const girdle = ring(16, 1, -0.025);
  const pavilion = ring(8, 0.46, -0.53);
  const culet = vec(0, -0.97, 0);
  const positions = [];
  const face = (a, b, c) => {
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    if (normal.dot(a.clone().add(b).add(c)) < 0) [b, c] = [c, b];
    positions.push(...a.toArray(), ...b.toArray(), ...c.toArray());
  };
  for (let i = 1; i < 7; i++) face(table[0], table[i], table[i + 1]);
  for (let i = 0; i < 8; i++) {
    const next = (i + 1) % 8;
    const [a, b, c] = [i * 2, i * 2 + 1, next * 2];
    face(table[i], table[next], stars[i]);
    face(table[i], stars[i], crown[a]);
    face(table[next], crown[c], stars[i]);
    face(stars[i], crown[a], crown[b]);
    face(stars[i], crown[b], crown[c]);
    face(crown[a], girdle[a], crown[b]);
    face(crown[b], girdle[a], girdle[b]);
    face(crown[b], girdle[b], crown[c]);
    face(crown[c], girdle[b], girdle[c]);
    face(girdle[a], pavilion[i], girdle[b]);
    face(girdle[b], pavilion[next], girdle[c]);
    face(girdle[b], pavilion[i], pavilion[next]);
    face(pavilion[i], culet, pavilion[next]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function makeBillboards(count, seed) {
  const plane = new THREE.PlaneGeometry(BILLBOARD_HALF_SIZE * 2, BILLBOARD_HALF_SIZE * 2);
  const random = mulberry32(seed);
  plane.setAttribute('aSeed', new THREE.InstancedBufferAttribute(
    Float32Array.from({ length: count * 4 }, () => random()), 4,
  ));
  return plane;
}

function makeParticles(glint) {
  // A separate uniform wrapper is cloned for each rose. All instances share
  // the compiled program and static billboard attributes.
  return new THREE.ShaderMaterial({
    name: glint ? 'Four-point diamond glints' : 'Spiraling crystal dust',
    defines: glint ? { DIAMOND_GLINT: 1 } : {},
    uniforms: { uAge: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      uniform float uAge;
      attribute vec4 aSeed;
      varying vec2 vDisc;
      varying float vTint;
      varying float vFade;

      void main() {
        vec2 quad = position.xy / ${BILLBOARD_HALF_SIZE};
        vDisc = quad;
        vTint = aSeed.w;
        float phase = aSeed.x * 6.2831853;
        float twinkle = safePow(0.5 + 0.5 * sin(phase + uAge * mix(1.35, 2.7, aSeed.y)), 4.0);
        float scale = length(modelViewMatrix[0].xyz);
        #ifdef DIAMOND_GLINT
          vec4 p = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          p.z += 0.023 * scale;
          float size = mix(0.016, 0.034, twinkle) * mix(0.86, 1.15, aSeed.z);
          float spin = (aSeed.w - 0.5) * 0.36 + 0.08 * sin(phase + uAge);
          float c = cos(spin), s = sin(spin);
          vDisc = mat2(c, s, -s, c) * vDisc;
          vFade = mix(0.32, 1.0, twinkle);
        #else
          float life = fract(aSeed.z + uAge * mix(0.11, 0.21, aSeed.y));
          float a = phase + uAge * mix(0.62, 1.12, aSeed.y) + life * 1.65;
          float r = mix(0.24, 0.57, aSeed.y) + 0.035 * sin(phase + uAge * 0.9);
          vec3 center = vec3(r * cos(a), mix(-0.038, 0.704, life), r * sin(a));
          vec4 p = modelViewMatrix * vec4(center, 1.0);
          float size = mix(0.004, 0.010, aSeed.w) * mix(0.77, 1.16, twinkle);
          vFade = smoothstep(0.0, 0.16, life) * (1.0 - smoothstep(0.78, 1.0, life));
          vFade *= mix(0.31, 0.81, twinkle);
        #endif
        p.xy += quad * (size * scale);
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      varying vec2 vDisc;
      varying float vTint;
      varying float vFade;

      void main() {
        vec2 d = abs(vDisc);
        #ifdef DIAMOND_GLINT
          float along = max(d.x, d.y);
          float across = min(d.x, d.y);
          float width = mix(0.096, 0.004, min(along, 1.0));
          float ray = (1.0 - smoothstep(width * 0.36, width + fwidth(across) * 0.65, across))
            * (1.0 - smoothstep(0.04, 0.92, along));
          float core = 1.0 - smoothstep(0.02, 0.25, length(d));
          float alpha = vFade * clamp(max(core, ray * 0.85), 0.0, 0.99);
          vec3 tint = mix(vec3(1.92, 2.06, 2.19), vec3(2.11, 2.09, 2.15), vTint);
        #else
          float radius = d.x + 0.89 * d.y;
          float alpha = vFade * safePow(clamp(1.0 - radius, 0.0, 1.0), 1.42);
          vec3 tint = mix(vec3(1.01, 0.75, 0.82), vec3(0.94, 1.09, 1.22), vTint);
        #endif
        gl_FragColor = vec4(tint, alpha);
      }
    `,
  });
}

let assets;

function makeAssets() {
  const glintGeometry = makeBillboards(6, 9835);
  const dustPlane = makeBillboards(DUST_COUNT, 17250);
  const dustGeometry = new THREE.InstancedBufferGeometry();
  dustGeometry.setIndex(dustPlane.index);
  for (const [key, attribute] of Object.entries(dustPlane.attributes)) dustGeometry.setAttribute(key, attribute);
  dustGeometry.instanceCount = DUST_COUNT;
  // Include shader-displaced centers when Three sorts and culls the mesh.
  dustGeometry.boundingBox = new THREE.Box3(vec(-0.62, -0.05, -0.62), vec(0.62, TOP_Y, 0.62));
  dustGeometry.boundingSphere = new THREE.Sphere(vec(0, 0.33, 0), 0.74);
  return {
    setting: makeSetting(),
    petals: makePetals(),
    petalMaterial: makeGlass(false),
    leafMaterial: makeGlass(true),
    detached: gridGeometry(8, 8, (u, t) => petalPoint(
      { height: 0.083, width: 0.033, sweep: 0.009, lip: 0.019, cup: 0.018 }, 1.2, u, t,
    )),
    brilliant: brilliantGeometry(),
    heartMaterial: makeDiamond(true),
    dewMaterial: makeDiamond(false),
    glintGeometry,
    glintMaterial: makeParticles(true),
    dustGeometry,
    dustMaterial: makeParticles(false),
  };
}

function addMesh(parent, name, geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}

/** Create the rose in gift-local coordinates. age and dt are in seconds. */
export function createCrystalRose() {
  assets ??= makeAssets();
  const g = new THREE.Group();
  g.name = 'Champagne-pink crystal eternal rose';

  const setting = assets.setting;
  addMesh(g, 'Rose-gold stem, calyx, veins and thorns', setting.metal, setting.metalMaterial);
  addMesh(g, 'Two compound crystal leaves', setting.leaves, assets.leafMaterial);

  const dewdrops = [];
  function addDewdrop(position, petal) {
    const drop = addMesh(petal ?? g, 'Brilliant-cut diamond dewdrop', assets.brilliant, assets.dewMaterial);
    const scale = 0.0145 + 0.004 * (dewdrops.length % 3) / 2;
    drop.position.copy(position);
    drop.rotation.set(0.14 - 0.09 * dewdrops.length, 0.37 * dewdrops.length, 0.25);
    drop.scale.set(scale, scale * 0.76, scale);
    dewdrops.push({ drop, petal });
  }

  const petals = assets.petals.map((shape, index) => {
    const petal = addMesh(g, `Crystal petal ${index + 1}`, shape.geometry, assets.petalMaterial);
    petal.position.copy(shape.origin);
    petal.rotation.order = 'YXZ';
    petal.rotation.y = shape.angle;
    if (shape.dew) addDewdrop(shape.dew, petal);
    return petal;
  });
  for (const point of setting.leafDew) addDewdrop(point, null);

  const heart = addMesh(g, 'Brilliant-cut diamond heart', assets.brilliant, assets.heartMaterial);
  heart.position.set(0, HEART_Y, 0);
  heart.scale.setScalar(0.074);
  heart.rotation.set(0.14, 0.31, 0.12);
  const light = new THREE.PointLight(0xffd6e0, 1.8, 4.5, 2);
  light.name = 'Champagne-pink velvet fill';
  light.position.set(0.016, 0.681, 0.025);
  g.add(light);

  const detached = Array.from({ length: 3 }, (_, i) =>
    addMesh(g, `Drifting crystal petal ${i + 1}`, assets.detached, assets.petalMaterial));
  const dust = addMesh(g, '48 spiraling crystal dust motes', assets.dustGeometry, assets.dustMaterial.clone());
  const glints = new THREE.InstancedMesh(assets.glintGeometry, assets.glintMaterial.clone(), dewdrops.length);
  glints.name = 'Six four-point diamond glints';
  glints.renderOrder = 1;
  glints.boundingSphere = new THREE.Sphere(vec(0, 0.2, 0), 0.62);
  glints.boundingBox = new THREE.Box3();
  glints.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  g.add(glints);

  let time = 0;
  const center = new THREE.Vector3();
  const matrix = new THREE.Matrix4();

  function update(age, dt) {
    const step = Number.isFinite(dt) ? Math.max(dt, 0) : 0;
    time = clamp(Number.isFinite(age) ? age : time + step, 0, 86400);
    for (let i = 0; i < petals.length; i++) {
      const shape = assets.petals[i];
      const growth = clamp((time - shape.delay) / (BLOOM_SECONDS - shape.delay));
      const bloom = 1 - (1 - growth) ** 3;
      const breath = 0.014 * smooth(1.65, 2.7, time) * Math.sin(time * 1.64 + shape.seed);
      petals[i].rotation.x = shape.pitch + shape.open * bloom + breath;
      petals[i].rotation.z = 0.044 * Math.sin(shape.seed) + breath * 0.27;
    }

    glints.boundingBox.makeEmpty();
    for (let i = 0; i < dewdrops.length; i++) {
      const { drop, petal } = dewdrops[i];
      center.copy(drop.position);
      if (petal) center.applyQuaternion(petal.quaternion).add(petal.position);
      glints.setMatrixAt(i, matrix.makeTranslation(center.x, center.y, center.z));
      glints.boundingBox.expandByPoint(center);
    }
    glints.boundingBox.expandByScalar(0.064);
    glints.instanceMatrix.needsUpdate = true;
    glints.material.uniforms.uAge.value = time;
    dust.material.uniforms.uAge.value = time;

    for (let i = 0; i < detached.length; i++) {
      const life = (0.16 + i * 0.31 + time * 0.13) % 1;
      const a = i * TAU / 3 + 0.41 * time + 0.87 * life;
      const radius = mix(0.38, 0.52, life);
      const fade = smooth(0, 0.13, life) * (1 - smooth(0.78, 1, life));
      detached[i].position.set(Math.cos(a) * radius, 0.23 + 0.40 * life, Math.sin(a) * radius);
      detached[i].rotation.set(0.37 + time * 0.66, a + 0.5, 0.42 * Math.cos(a));
      detached[i].scale.setScalar(0.72 * fade);
      detached[i].visible = fade > 0.003;
    }
  }

  update(0, 0);
  return { g, update, bottomY: BOTTOM_Y, topY: TOP_Y };
}
