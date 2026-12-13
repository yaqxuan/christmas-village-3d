// Illuminated Versailles Winter Parterre Gardens & Grand Promenade for the Imperial Winter Palace Cour d'Honneur.
// Places 4 museum-grade snow-dusted baroque parterre garden beds in mathematically verified open courtyard pockets
// (100% clear of mirror rink, all avenues, palace walls, curved colonnades, balustrades, landmarks, and tour spline).
// Strict draw-call budget: <= 10 main draw calls (actual: 8) + <= 2 reflection calls (actual: 2), <= 4 ground pools.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLSL_COMMON, I, clamp, mix, mulberry32, smooth } from './util.js';

const TAU = Math.PI * 2;

// 4 verified unobstructed courtyard pockets (every perimeter point clears ALL landmarks, balustrades,
// colonnades, avenues & palace walls with positive margin AND >= 2.8m XZ clearance from tour.js).
export const GARDEN_BEDS = [
  {
    id: 'nw-colonnade',
    name: 'NW Colonnade Parterre',
    x: -27.0,
    z: -15.0,
    hx: 2.75,
    hz: 1.85,
    yaw: -0.48,
    obeliskH: 2.38,
    topiaryScale: 1.0,
    seed: 9101,
  },
  {
    id: 'ne-salon',
    name: 'NE Colonnade & Salon Parterre',
    x: 25.4,
    z: -10.8,
    hx: 2.75,
    hz: 1.85,
    yaw: 0.42,
    obeliskH: 2.38,
    topiaryScale: 1.0,
    seed: 9202,
  },
  {
    id: 'ne-forecourt',
    name: 'NE Imperial Forecourt Parterre',
    x: 14.0,
    z: -26.8,
    hx: 2.95,
    hz: 1.95,
    yaw: 0.0,
    obeliskH: 2.48,
    topiaryScale: 1.06,
    seed: 9303,
  },
  {
    id: 'sw-forecourt',
    name: 'SW Forecourt Parterre',
    x: -16.05,
    z: 12.15,
    hx: 1.82,
    hz: 1.28,
    yaw: 0.68,
    obeliskH: 2.10,
    topiaryScale: 0.84,
    seed: 9404,
  },
];

// ---------------------------------------------------------------- geometry helpers
function makeMatrix(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  return m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
}

function normalizeGeo(rawGeo, keepColors = false, keepMeta = false) {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (rawGeo !== geo) rawGeo.dispose();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const count = geo.attributes.position.count;
  if (!geo.attributes.uv) {
    const pos = geo.attributes.position;
    const uvs = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.4 + pos.getZ(i) * 0.4;
      uvs[i * 2 + 1] = pos.getY(i) * 0.4;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  for (const key of Object.keys(geo.attributes)) {
    if (
      key !== 'position' &&
      key !== 'normal' &&
      key !== 'uv' &&
      !(keepColors && key === 'color') &&
      !(keepMeta && key === 'aMeta')
    ) {
      geo.deleteAttribute(key);
    }
  }
  return geo;
}

function paintVertexColor(geo, hexOrColor, jitter = 0, rnd = null) {
  const base = hexOrColor?.isColor ? hexOrColor : new THREE.Color(hexOrColor);
  const pos = geo.attributes.position;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const k = jitter > 0 && rnd ? (1 - jitter * 0.5 + rnd() * jitter) : 1;
    colors[i * 3] = clamp(base.r * k, 0, 1);
    colors[i * 3 + 1] = clamp(base.g * k, 0, 1);
    colors[i * 3 + 2] = clamp(base.b * k, 0, 1);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// Vertical & normal-aware boxwood shading: deep velvety emerald shadow on hedge walls,
// richer sunlit evergreen shoulder beneath the crisp white winter snow crest.
function paintBoxwoodGradient(geo, sideHex, crownHex, jitter = 0.14, rnd = null) {
  if (!geo.attributes.normal) geo.computeVertexNormals();
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const yMin = bb ? bb.min.y : 0;
  const ySpan = Math.max(0.08, bb ? (bb.max.y - bb.min.y) : 0.4);
  const cSide = new THREE.Color(sideHex);
  const cCrown = new THREE.Color(crownHex);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const ny = norm ? norm.getY(i) : 0;
    const hNorm = clamp((pos.getY(i) - yMin) / ySpan, 0, 1);
    const upMix = clamp(smooth(0.15, 0.85, ny) * 0.62 + smooth(0.32, 0.94, hNorm) * 0.38, 0, 1);
    const k = jitter > 0 && rnd ? (1 - jitter * 0.5 + rnd() * jitter) : 1;
    // Deepen base contact shadow near the snow bed for sharper aerial Versailles contrast
    const baseShade = mix(0.74, 1.0, smooth(0.0, 0.45, hNorm));
    colors[i * 3] = clamp(mix(cSide.r, cCrown.r, upMix) * k * baseShade, 0, 1);
    colors[i * 3 + 1] = clamp(mix(cSide.g, cCrown.g, upMix) * k * baseShade, 0, 1);
    colors[i * 3 + 2] = clamp(mix(cSide.b, cCrown.b, upMix) * k * baseShade, 0, 1);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// Baroque Versailles scroll-edged parterre perimeter curve (quatrefoil-notched superellipse inscribed within hx x hz)
function parterrePerimeterPoint(angle, hx, hz, inset = 0) {
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const ax = Math.abs(ca);
  const az = Math.abs(sa);
  // Crisp superellipse base with subtle classical inward corner scallops and gentle axial bow
  const sup = 1 / Math.pow(Math.pow(ax, 2.75) + Math.pow(az, 2.75), 1 / 2.75);
  const diag = Math.pow(Math.sin(2 * angle), 2);
  const baroqueMod = 1.0 - 0.075 * diag + 0.025 * Math.cos(4 * angle);
  const rx = Math.max(0.2, hx - inset);
  const rz = Math.max(0.2, hz - inset);
  return [ca * sup * baroqueMod * rx, sa * sup * baroqueMod * rz];
}

// Sweeps a closed ring profile around the baroque parterre perimeter (for carved curb, moldings, hedges & snow rims)
function buildParterreRingStrip(hx, hz, profilePts, segs = 64) {
  // profilePts: array of [insetFromOuter, y] ordered around the cross-section
  const m = profilePts.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const a = u * TAU;
    for (let j = 0; j < m; j++) {
      const [inset, py] = profilePts[j];
      const [px, pz] = parterrePerimeterPoint(a, hx, hz, inset);
      positions.push(px, py, pz);
      uvs.push(u * 8, j / Math.max(1, m - 1));
    }
  }
  for (let i = 0; i < segs; i++) {
    const r0 = i * m;
    const r1 = (i + 1) * m;
    for (let j = 0; j < m; j++) {
      const jn = (j + 1) % m;
      const a = r0 + j;
      const b = r1 + j;
      const c = r1 + jn;
      const d = r0 + jn;
      indices.push(a, c, b, a, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Undulating drifted moonlit snow bed filling the entire baroque parterre interior
function buildSnowBedFill(hx, hz, yBase, seed) {
  const segs = 56;
  const rings = 5;
  const positions = [];
  const uvs = [];
  const indices = [];

  // Center vertex
  positions.push(0, yBase + 0.085, 0);
  uvs.push(0.5, 0.5);

  for (let r = 1; r <= rings; r++) {
    const f = r / rings;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * TAU;
      const [ox, oz] = parterrePerimeterPoint(a, hx, hz, 0.22);
      const px = ox * f;
      const pz = oz * f;
      // Gentle natural wind-drifted winter snow pillows rising slightly inside the stone curb
      const dome = Math.cos(f * Math.PI * 0.5) * 0.085;
      const ripple = 0.022 * Math.sin(px * 1.9 + seed) * Math.cos(pz * 2.1 - seed * 0.7)
                   + 0.014 * Math.sin((px - pz) * 2.8 + seed * 1.3);
      const edgeTuck = smooth(0.84, 1.0, f) * 0.055;
      const py = yBase + dome + ripple * (1 - 0.5 * f) - edgeTuck;
      positions.push(px, py, pz);
      uvs.push(0.5 + (px / (hx * 2)), 0.5 + (pz / (hz * 2)));
    }
  }

  for (let i = 0; i < segs; i++) {
    const inext = (i + 1) % segs;
    indices.push(0, 1 + inext, 1 + i);
  }
  for (let r = 0; r < rings - 1; r++) {
    const row0 = 1 + r * segs;
    const row1 = 1 + (r + 1) * segs;
    for (let i = 0; i < segs; i++) {
      const inext = (i + 1) % segs;
      const a = row0 + i;
      const b = row0 + inext;
      const c = row1 + inext;
      const d = row1 + i;
      indices.push(a, b, c, a, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Sculpted faceted frosted-crystal obelisk shaft (with local height & radial attributes for the custom glow shader)
function buildCrystalObeliskGeo(yBase, yShoulder, yApex, rBase, rShoulder) {
  const sides = 8;
  const pos = [];
  const norm = [];
  const meta = []; // [heightNorm, isApexFacet, edgeDist]

  const pushTri = (p0, p1, p2, h0, h1, h2, isApex) => {
    const e1 = new THREE.Vector3().subVectors(p1, p0);
    const e2 = new THREE.Vector3().subVectors(p2, p0);
    const n = new THREE.Vector3().crossVectors(e1, e2).normalize();
    pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    norm.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);
    meta.push(h0, isApex, 0, h1, isApex, 1, h2, isApex, 0.5);
  };

  const ringBase = [];
  const ringMid = [];
  const ringTop = [];
  const yMid = mix(yBase, yShoulder, 0.52);
  const rMid = mix(rBase, rShoulder, 0.48) * 1.03; // subtle classical entasis
  for (let i = 0; i < sides; i++) {
    const a = (i + 0.5) * (TAU / sides);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    ringBase.push(new THREE.Vector3(ca * rBase, yBase, sa * rBase));
    ringMid.push(new THREE.Vector3(ca * rMid, yMid, sa * rMid));
    ringTop.push(new THREE.Vector3(ca * rShoulder, yShoulder, sa * rShoulder));
  }
  const apex = new THREE.Vector3(0, yApex, 0);

  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    // Lower shaft facet (outward CCW winding)
    pushTri(ringBase[i], ringMid[j], ringBase[j], 0.0, 0.48, 0.0, 0.0);
    pushTri(ringBase[i], ringMid[i], ringMid[j], 0.0, 0.48, 0.48, 0.0);
    // Upper shaft facet
    pushTri(ringMid[i], ringTop[j], ringMid[j], 0.48, 0.84, 0.48, 0.0);
    pushTri(ringMid[i], ringTop[i], ringTop[j], 0.48, 0.84, 0.84, 0.0);
    // Pyramidion crystal crown
    pushTri(ringTop[i], apex, ringTop[j], 0.84, 1.0, 0.84, 1.0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('aMeta', new THREE.Float32BufferAttribute(meta, 3));
  return geo;
}

// Delicate faceted translucent ice-crystal winter finial (8-sided jewel spire + 4 crystalline star-petals)
function buildCrystalFinialGeo(ySeat, scale = 1.0) {
  const sides = 8;
  const pos = [];
  const norm = [];
  const meta = [];

  const pushTri = (p0, p1, p2, h0, h1, h2, isApex) => {
    const e1 = new THREE.Vector3().subVectors(p1, p0);
    const e2 = new THREE.Vector3().subVectors(p2, p0);
    const n = new THREE.Vector3().crossVectors(e1, e2).normalize();
    pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    norm.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);
    meta.push(h0, isApex, 0, h1, isApex, 1, h2, isApex, 0.5);
  };

  const yBot = ySeat;
  const yWaist = ySeat + 0.14 * scale;
  const yCrown = ySeat + 0.30 * scale;
  const yTip = ySeat + 0.42 * scale;
  const rWaist = 0.112 * scale;
  const rCrown = 0.044 * scale;

  const nadir = new THREE.Vector3(0, yBot, 0);
  const apex = new THREE.Vector3(0, yTip, 0);
  const ringWaist = [];
  const ringCrown = [];
  for (let i = 0; i < sides; i++) {
    const a = (i + 0.5) * (TAU / sides);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    ringWaist.push(new THREE.Vector3(ca * rWaist, yWaist, sa * rWaist));
    ringCrown.push(new THREE.Vector3(ca * rCrown, yCrown, sa * rCrown));
  }

  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    // Lower faceted pavilion (outward CCW)
    pushTri(ringWaist[i], ringWaist[j], nadir, 0.66, 0.66, 0.50, 1.0);
    // Upper faceted crystal bezel
    pushTri(ringWaist[i], ringCrown[j], ringWaist[j], 0.66, 0.88, 0.66, 1.0);
    pushTri(ringWaist[i], ringCrown[i], ringCrown[j], 0.66, 0.88, 0.88, 1.0);
    // Spire pyramidion tip
    pushTri(ringCrown[i], apex, ringCrown[j], 0.88, 1.0, 0.88, 1.0);
  }

  // 4 slender faceted ice-crystal winter star-petals radiating cleanly from the jewel waist
  for (let pi = 0; pi < 4; pi++) {
    const a = pi * (Math.PI * 0.5);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const tx = -sa;
    const tz = ca;
    const inner = new THREE.Vector3(ca * 0.045 * scale, yWaist, sa * 0.045 * scale);
    const tip = new THREE.Vector3(ca * 0.215 * scale, yWaist + 0.025 * scale, sa * 0.215 * scale);
    const rMid = 0.115 * scale;
    const up = new THREE.Vector3(ca * rMid, yWaist + 0.056 * scale, sa * rMid);
    const dn = new THREE.Vector3(ca * rMid, yWaist - 0.048 * scale, sa * rMid);
    const lf = new THREE.Vector3(ca * rMid + tx * 0.026 * scale, yWaist + 0.004 * scale, sa * rMid + tz * 0.026 * scale);
    const rt = new THREE.Vector3(ca * rMid - tx * 0.026 * scale, yWaist + 0.004 * scale, sa * rMid - tz * 0.026 * scale);
    // 4 front facets meeting tip (strictly outward CCW winding verified by cross product)
    pushTri(tip, up, lf, 0.98, 0.86, 0.82, 1.0);
    pushTri(tip, lf, dn, 0.98, 0.82, 0.78, 1.0);
    pushTri(tip, dn, rt, 0.98, 0.78, 0.82, 1.0);
    pushTri(tip, rt, up, 0.98, 0.82, 0.86, 1.0);
    // 4 rear facets meeting inner waist
    pushTri(inner, lf, up, 0.64, 0.82, 0.86, 1.0);
    pushTri(inner, dn, lf, 0.64, 0.78, 0.82, 1.0);
    pushTri(inner, rt, dn, 0.64, 0.82, 0.78, 1.0);
    pushTri(inner, up, rt, 0.64, 0.86, 0.82, 1.0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('aMeta', new THREE.Float32BufferAttribute(meta, 3));
  return geo;
}

// ---------------------------------------------------------------- custom shaders & materials
function injectGardenLanternBounce(mat, lanternCentersUniform, gainUniform, tintUniform) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLanterns = lanternCentersUniform;
    shader.uniforms.uGardenGain = gainUniform;
    shader.uniforms.uGardenTint = tintUniform;
    shader.vertexShader = 'varying vec3 vGardenW;\n' + shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\n vGardenW = (modelMatrix * vec4(transformed, 1.0)).xyz;'
    );
    shader.fragmentShader = /* glsl */`
      varying vec3 vGardenW;
      uniform vec4 uLanterns[4];
      uniform float uGardenGain;
      uniform vec3 uGardenTint;
    ` + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      /* glsl */`
      #include <emissivemap_fragment>
      float gWarm = 0.0;
      for (int gi = 0; gi < 4; gi++) {
        vec3 dl = vGardenW - uLanterns[gi].xyz;
        float d2 = dot(dl, dl);
        gWarm += uLanterns[gi].w / (0.65 + d2 * 0.48);
      }
      gWarm = clamp(gWarm * 0.42, 0.0, 0.68);
      totalEmissiveRadiance = clamp(totalEmissiveRadiance +
        diffuseColor.rgb * uGardenTint * vec3(1.0, 0.80, 0.50) * gWarm * uGardenGain, 0.0, 2.2);
      `
    );
  };
}

function createCrystalObeliskMaterial(crystalU) {
  return new THREE.ShaderMaterial({
    uniforms: crystalU,
    transparent: true,
    depthWrite: true,
    side: THREE.FrontSide,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec3 aMeta;
      varying vec3 vW, vN, vMeta;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        vN = safeNormalize3(mat3(modelMatrix) * normal);
        vMeta = aMeta;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform float uTime, uGain, uSurge;
      uniform vec3 uTint;
      varying vec3 vW, vN, vMeta;
      void main() {
        vec3 N = safeNormalize3(vN);
        vec3 V = safeNormalize3(cameraPosition - vW);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fres = safePow(1.0 - ndv, 2.35);
        float h = clamp(vMeta.x, 0.0, 1.0);
        float isApex = vMeta.y;

        // Subtle frosted-crystal bevel grain & warm living candle core rising inside the obelisk
        float frost = 0.84 + 0.16 * vnoise(vW.xz * 7.5 + vW.y * 5.2);
        float breath = 0.94 + 0.06 * sin(uTime * 2.1 + vW.x * 0.31 + vW.z * 0.27);
        float coreBand = exp(-((h - 0.38) * 2.35) * ((h - 0.38) * 2.35));
        float lowerWarm = 1.0 - smoothstep(0.15, 0.95, h);
        float surgeLift = 1.0 + 0.26 * uSurge;

        vec3 honeyCore = mix(vec3(1.0, 0.72, 0.34), vec3(1.0, 0.92, 0.72), coreBand * 0.72);
        vec3 frostRim = mix(vec3(0.58, 0.78, 1.0), vec3(0.92, 0.96, 1.0), 0.35 + 0.45 * isApex);

        vec3 col = honeyCore * uTint * (0.42 + 0.76 * coreBand + 0.28 * lowerWarm) * frost * breath * uGain * surgeLift;
        col += frostRim * (0.14 + 0.64 * fres + 0.24 * isApex) * (0.65 + 0.35 * uGain + 0.22 * uSurge);

        // Soft champagne-ivory specular facet glint from moonlight & courtyard reflection
        vec3 Hdir = safeNormalize3(V + safeNormalize3(vec3(0.24, 0.45, -0.86)));
        float spec = safePow(max(dot(N, Hdir), 0.0), 28.0);
        col += vec3(0.95, 0.92, 0.85) * spec * (0.42 + 0.18 * uSurge);

        // Filmic highlight shoulder keeps frosted crystal jewel-like without white neon blowout
        float peak = max(col.r, max(col.g, col.b));
        float over = max(0.0, peak - 0.96);
        col *= (0.96 + 0.68 * over / (0.68 + over)) / max(0.96, peak);
        float alpha = clamp(0.76 + 0.18 * fres + 0.08 * coreBand, 0.0, 0.95);
        gl_FragColor = vec4(clamp(col, 0.0, 1.82), alpha);
      }`,
  });
}

function createFairyLightsMaterial(fairyU) {
  return new THREE.ShaderMaterial({
    uniforms: fairyU,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 aSpec; // [size, phase, warmth, isHalo]
      uniform float uTime, uPixel, uGain;
      varying float vWarm, vHalo, vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = max(-mv.z, 0.25);
        float isHalo = aSpec.w;
        float phase = aSpec.y * 6.2831853;
        float tw = isHalo > 0.5
          ? (0.92 + 0.08 * sin(uTime * 2.0 + phase))
          : (0.68 + 0.32 * sin(uTime * (2.4 + aSpec.z * 2.2) + phase));
        vWarm = aSpec.z;
        vHalo = isHalo;
        float distFade = 1.0 - smoothstep(46.0, 92.0, d);
        vAlpha = tw * uGain * distFade * (isHalo > 0.5 ? 0.52 : 0.95);
        float sz = aSpec.x / (d * max(uPixel, 1e-5));
        gl_PointSize = isHalo > 0.5 ? clamp(sz, 10.0, 84.0) : clamp(sz, 1.8, 12.5);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTint;
      varying float vWarm, vHalo, vAlpha;
      void main() {
        if (vAlpha < 0.003) discard;
        vec2 q = (gl_PointCoord - 0.5) * 2.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        if (vHalo > 0.5) {
          float g = exp(-4.8 * r2) * (1.0 - smoothstep(0.45, 1.0, r2));
          vec3 col = mix(vec3(1.0, 0.72, 0.34), vec3(1.0, 0.90, 0.68), exp(-r2 * 10.0)) * uTint;
          gl_FragColor = vec4(clamp(col * g * vAlpha, 0.0, 1.35), 1.0);
        } else {
          float core = exp(-r2 * 18.0);
          float halo = exp(-r2 * 4.4) * 0.44;
          vec2 aq = abs(q);
          float star = exp(-14.0 * (aq.x * aq.y * 5.0 + 0.18 * r2)) * 0.42;
          vec3 baseCol = mix(vec3(1.0, 0.76, 0.36), vec3(1.0, 0.94, 0.76), vWarm);
          vec3 col = mix(baseCol, baseCol * uTint, 0.45);
          float intensity = (core * 1.45 + halo + star) * vAlpha;
          if (intensity < 0.005) discard;
          gl_FragColor = vec4(clamp(col * intensity, 0.0, 1.85), 1.0);
        }
      }`,
  });
}

function createFrostFirefliesMaterial(fireflyU) {
  return new THREE.ShaderMaterial({
    uniforms: fireflyU,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec4 aDrift; // [ampXZ, ampY, speed, phase]
      attribute vec4 aStyle; // [size, pearlMix, bedOrder, twFreq]
      uniform float uTime, uPixel, uGain, uSurge;
      varying float vAlpha, vPearl, vSurge;
      void main() {
        float phase = aDrift.w * 6.2831853;
        float spd = aDrift.z * (1.0 + 0.24 * uSurge);
        float ang = uTime * spd + phase;
        vec3 p = position;
        // Organic figure-8 / languid lantern drift hovering 0.50m..2.20m above the Versailles parterre scrolls
        p.x += cos(ang) * aDrift.x + sin(ang * 0.63 + phase) * (aDrift.x * 0.42);
        p.z += sin(ang * 0.86 + phase * 0.5) * aDrift.x;
        p.y = clamp(p.y + sin(uTime * (spd * 0.72) + phase * 1.3) * aDrift.y + uSurge * 0.18, 0.50, 2.20);

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = max(-mv.z, 0.25);

        // Organic firefly luminescence pulse + courtyard illumination / symphony golden surge
        float twWave = 0.5 + 0.5 * sin(uTime * aStyle.w + phase + 0.65 * sin(uTime * 0.58 + phase * 1.7));
        float tw = mix(0.28, 1.0, safePow(twWave, 1.45));
        float bedWave = 0.85 + 0.15 * sin(uTime * 3.4 - aStyle.z * 4.5 + phase * 0.4);
        float surgeLift = 1.0 + uSurge * 0.88 * bedWave;
        float distFade = 1.0 - smoothstep(42.0, 88.0, dist);

        vPearl = aStyle.y;
        vSurge = uSurge;
        vAlpha = tw * uGain * surgeLift * distFade;
        float sz = aStyle.x * mix(0.84, 1.18, tw) * (1.0 + 0.26 * uSurge) / (dist * max(uPixel, 1e-5));
        gl_PointSize = clamp(sz, 2.2, 24.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTint;
      varying float vAlpha, vPearl, vSurge;
      void main() {
        if (vAlpha < 0.004) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float core = exp(-r2 * 16.0);
        float halo = exp(-r2 * 3.9) * 0.46;
        vec2 aq = abs(q);
        float crossRay = (exp(-aq.x * 9.2) * exp(-aq.y * 2.6) + exp(-aq.y * 9.2) * exp(-aq.x * 2.6)) * 0.34;
        vec3 goldCol = mix(vec3(1.0, 0.80, 0.38), vec3(1.0, 0.94, 0.72), core);
        vec3 pearlCol = mix(vec3(0.74, 0.90, 1.0), vec3(0.96, 0.99, 1.0), core);
        vec3 baseCol = mix(goldCol, pearlCol, vPearl * (1.0 - 0.32 * vSurge));
        vec3 col = mix(baseCol, baseCol * uTint, 0.36);
        float lum = (core * 1.42 + halo + crossRay) * vAlpha;
        if (lum < 0.004) discard;
        gl_FragColor = vec4(clamp(col * lum, 0.0, 1.98), 1.0);
      }`,
  });
}

// ---------------------------------------------------------------- parterre architectural builder
function buildSingleParterre(bed, bedIdx, buckets, fairyPos, fairySpec, fireflyPos, fireflyDrift, fireflyStyle, reflStatic, reflPts, reflCols, reflSizes) {
  const rnd = mulberry32(bed.seed);
  const bedMat = makeMatrix(bed.x, 0, bed.z, bed.yaw);
  const { hx, hz, obeliskH, topiaryScale } = bed;

  const push = (bucket, rawGeo, localMat = null, keepColor = false, keepMeta = false) => {
    const geo = normalizeGeo(rawGeo, keepColor, keepMeta);
    const m = localMat ? bedMat.clone().multiply(localMat) : bedMat;
    geo.applyMatrix4(m);
    buckets[bucket].push(geo);
  };

  const pushRefl = (rawGeo, hexColor, localMat = null) => {
    const geo = normalizeGeo(rawGeo, true);
    paintVertexColor(geo, hexColor);
    const m = localMat ? bedMat.clone().multiply(localMat) : bedMat;
    geo.applyMatrix4(m);
    reflStatic.push(geo);
  };

  const tmpW = new THREE.Vector3();
  const pushFairy = (lx, ly, lz, size, warm, isHalo = 0) => {
    tmpW.set(lx, ly, lz).applyMatrix4(bedMat);
    fairyPos.push(tmpW.x, tmpW.y, tmpW.z);
    fairySpec.push(size, rnd(), warm, isHalo);
  };
  const pushReflPt = (lx, ly, lz, r, g, b, sz) => {
    tmpW.set(lx, ly, lz).applyMatrix4(bedMat);
    reflPts.push(tmpW.x, tmpW.y, tmpW.z);
    reflCols.push(r, g, b);
    reflSizes.push(sz);
  };

  // 1) Carved Cream-Limestone Baroque Scroll-Edged Raised Curb (height 0.34m) + Gilded Brass Trim Band
  const curbProfile = [
    [-0.06, -0.02],  // outer foot tucked below ground
    [-0.05, 0.09],   // stepped lower plinth
    [0.01, 0.11],    // plinth setback
    [0.01, 0.28],    // main dressed curb wall
    [-0.04, 0.30],   // projecting cornice lip
    [-0.04, 0.35],   // cornice top edge
    [0.14, 0.35],    // wide walkable carved coping top
    [0.18, 0.31],    // inner coping bevel
    [0.18, 0.08],    // inner wall down into snow bed
  ];
  push('limestone', buildParterreRingStrip(hx, hz, curbProfile, 64));

  // Unified Versailles champagne-gold stone border inlay on ALL 4 parterre curbs:
  // stepped lower plinth brass fillet, crisp cornice frieze trim, and inner snow-tray gold frame
  const brassBaseProfile = [
    [-0.052, 0.088],
    [-0.068, 0.102],
    [-0.068, 0.128],
    [-0.044, 0.128],
  ];
  push('gold', buildParterreRingStrip(hx, hz, brassBaseProfile, 64));

  const brassBandProfile = [
    [-0.008, 0.248],
    [-0.036, 0.264],
    [-0.036, 0.300],
    [-0.006, 0.300],
  ];
  push('gold', buildParterreRingStrip(hx, hz, brassBandProfile, 64));

  const brassCopingInlay = [
    [0.120, 0.348],
    [0.162, 0.348],
    [0.162, 0.366],
    [0.120, 0.366],
  ];
  push('gold', buildParterreRingStrip(hx, hz, brassCopingInlay, 64));

  // Soft outer perimeter snow drift skirt hugging the limestone plinth foot (grounds curb into granite courtyard)
  const outerSnowProfile = [
    [-0.24, -0.02],
    [-0.18, 0.035],
    [-0.10, 0.075],
    [-0.04, 0.095],
    [-0.03, -0.02],
  ];
  push('snow', buildParterreRingStrip(hx, hz, outerSnowProfile, 48));

  // Undulating moonlit snow pillow filling the baroque parterre interior
  push('snow', buildSnowBedFill(hx, hz, 0.25, bed.seed * 0.017));

  // 2) Sculpted Manicured Evergreen Boxwood Scroll Hedges + High-Contrast Snow Crown + Unified Versailles Crest
  // Outer continuous sculpted baroque boxwood frame (deep velvety emerald walls + crisp white snow cap)
  const hedgeH = 0.69;
  const hedgeOuterProfile = [
    [0.34, 0.26],
    [0.31, 0.45],
    [0.34, 0.63],
    [0.42, hedgeH],
    [0.52, hedgeH],
    [0.60, 0.63],
    [0.63, 0.45],
    [0.60, 0.26],
  ];
  const outerHedgeGeo = buildParterreRingStrip(hx, hz, hedgeOuterProfile, 60);
  paintBoxwoodGradient(outerHedgeGeo, 0x062315, 0x154b2f, 0.16, rnd);
  push('foliage', outerHedgeGeo, null, true);

  // Crisp sculpted pure-white winter snow crown perched on top of the outer boxwood hedge
  const hedgeSnowProfile = [
    [0.34, 0.640],
    [0.40, 0.722],
    [0.54, 0.722],
    [0.60, 0.640],
    [0.52, 0.620],
    [0.42, 0.620],
  ];
  push('snow', buildParterreRingStrip(hx, hz, hedgeSnowProfile, 52));

  // Champagne-gold micro-fairy lights tracing the manicured outer boxwood rim
  const outerFairyCount = Math.round((hx + hz) * 10);
  for (let i = 0; i < outerFairyCount; i++) {
    const a = (i / outerFairyCount) * TAU;
    const [fx, fz] = parterrePerimeterPoint(a, hx, hz, 0.46 + (i % 2 === 0 ? -0.08 : 0.06));
    const fy = 0.63 + 0.055 * Math.sin(i * 1.9);
    pushFairy(fx, fy, fz, 0.145 + (i % 3 === 0 ? 0.045 : 0), i % 3 === 0 ? 0.85 : 0.35, 0);
    if (i % 6 === 0) pushReflPt(fx, fy, fz, 1.0, 0.80, 0.44, 0.14);
  }

  // Unified Versailles 8-Point Heraldic Crest Inlay & Axial Quatrefoil Boxwood Motifs (shared across all 4 beds!)
  // Octagonal stone & champagne-gold medallion ring anchoring the central obelisk into the snow parterre
  push('limestone', new THREE.CylinderGeometry(0.84, 0.88, 0.065, 8), makeMatrix(0, 0.305, 0, Math.PI / 8));
  const crestRing = new THREE.TorusGeometry(0.82, 0.028, 5, 8);
  crestRing.rotateX(Math.PI * 0.5);
  crestRing.rotateY(Math.PI / 8);
  push('gold', crestRing, makeMatrix(0, 0.344, 0));

  // 4 diagonal champagne-gold & dressed-stone Versailles heraldic compass rays locking pedestal to corner urns
  for (let ci = 0; ci < 4; ci++) {
    const da = ci * (Math.PI * 0.5) + Math.PI * 0.25;
    const [ex, ez] = parterrePerimeterPoint(da, hx, hz, 0.66);
    const rayEndR = Math.hypot(ex, ez);
    const rayStartR = 0.68;
    const rayLen = rayEndR - rayStartR;
    if (rayLen > 0.14) {
      const midR = (rayStartR + rayEndR) * 0.5;
      const rayAng = Math.atan2(ex, ez);
      const mx = Math.sin(rayAng) * midR;
      const mz = Math.cos(rayAng) * midR;
      push('limestone', new THREE.BoxGeometry(0.16, 0.055, rayLen), makeMatrix(mx, 0.315, mz, rayAng));
      push('gold', new THREE.BoxGeometry(0.068, 0.036, rayLen + 0.02), makeMatrix(mx, 0.348, mz, rayAng));
    }
  }

  // Axial cardinal Versailles heraldic diamond boxwood bosses + crisp snow crowns + gold stone borders
  const addAxialDiamondCrest = (cx, cz, rx, rz) => {
    const diamond = new THREE.CylinderGeometry(0.55, 1.0, 0.26, 4);
    diamond.scale(rx, 1.0, rz);
    paintBoxwoodGradient(diamond, 0x062416, 0x185234, 0.14, rnd);
    push('foliage', diamond, makeMatrix(cx, 0.42, cz), true);

    const cap = new THREE.CylinderGeometry(0.18, 0.66, 0.085, 4);
    cap.scale(rx, 1.0, rz);
    push('snow', cap, makeMatrix(cx, 0.575, cz));

    const rim = new THREE.CylinderGeometry(1.14, 1.18, 0.048, 4);
    rim.scale(rx, 1.0, rz);
    push('gold', rim, makeMatrix(cx, 0.338, cz));
  };
  const xSpan = (hx - 0.66) * 1.02 - 0.80;
  if (xSpan > 0.24) {
    const dxCenter = 0.82 + xSpan * 0.46;
    const drx = clamp(xSpan * 0.34, 0.14, 0.40);
    const drz = clamp(hz * 0.19, 0.14, 0.32);
    for (const s of [-1, 1]) addAxialDiamondCrest(s * dxCenter, 0, drx, drz);
  }
  const zSpan = (hz - 0.66) * 1.02 - 0.80;
  if (zSpan > 0.24) {
    const dzCenter = 0.82 + zSpan * 0.46;
    const drz = clamp(zSpan * 0.34, 0.14, 0.32);
    const drx = clamp(hx * 0.16, 0.16, 0.34);
    for (const s of [-1, 1]) addAxialDiamondCrest(0, s * dzCenter, drx, drz);
  }

  // 4-Quadrant Versailles French Broderie Boxwood Scroll Volutes radiating gracefully around the central pedestal
  const innerRx = Math.max(0.55, hx - 0.92);
  const innerRz = Math.max(0.42, hz - 0.84);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const scrollPts = [
        new THREE.Vector3(sx * 0.42, 0.44, sz * 0.16),
        new THREE.Vector3(sx * (innerRx * 0.56), 0.47, sz * (innerRz * 0.24)),
        new THREE.Vector3(sx * (innerRx * 0.90), 0.46, sz * (innerRz * 0.58)),
        new THREE.Vector3(sx * (innerRx * 0.76), 0.45, sz * (innerRz * 0.88)),
        new THREE.Vector3(sx * (innerRx * 0.44), 0.44, sz * (innerRz * 0.78)),
        new THREE.Vector3(sx * (innerRx * 0.52), 0.44, sz * (innerRz * 0.54)),
      ];
      const curve = new THREE.CatmullRomCurve3(scrollPts);
      const tube = new THREE.TubeGeometry(curve, 18, 0.132, 6, false);
      // Flatten scroll slightly into a tailored boxwood hedge ribbon
      const tp = tube.attributes.position;
      for (let k = 0; k < tp.count; k++) {
        tp.setY(k, 0.30 + (tp.getY(k) - 0.30) * 1.18);
      }
      tube.computeVertexNormals();
      paintBoxwoodGradient(tube, 0x072818, 0x195637, 0.16, rnd);
      push('foliage', tube, null, true);

      // Crisp pure-white snow crown perched atop each French broderie scroll
      const snowPts = scrollPts.map((p) => new THREE.Vector3(p.x, p.y + 0.125, p.z));
      const snowCurve = new THREE.CatmullRomCurve3(snowPts);
      const snowRibbon = new THREE.TubeGeometry(snowCurve, 14, 0.076, 5, false);
      const sp = snowRibbon.attributes.position;
      for (let k = 0; k < sp.count; k++) {
        sp.setY(k, 0.575 + (sp.getY(k) - 0.575) * 0.56);
      }
      snowRibbon.computeVertexNormals();
      push('snow', snowRibbon);

      // Micro-fairy light accents sparkling along each broderie volute
      for (let f = 1; f <= 6; f++) {
        const pt = curve.getPoint(f / 6.5);
        pushFairy(pt.x, pt.y + 0.14, pt.z, 0.135, f % 2 === 0 ? 0.90 : 0.40, 0);
      }
    }
  }

  // 3) 4 Classical Corner Limestone Urns + Sculpted Conical Snow-Flocked Cypress Topiaries
  const urnProfile = [
    [0.0, 0.0],
    [0.21, 0.0],
    [0.21, 0.06],
    [0.14, 0.10],
    [0.11, 0.18],
    [0.18, 0.25],
    [0.28, 0.38],
    [0.30, 0.49],
    [0.24, 0.54],
    [0.31, 0.59],
    [0.28, 0.62],
    [0.20, 0.56],
    [0.0, 0.54],
  ].map(([r, y]) => new THREE.Vector2(r * topiaryScale, y * topiaryScale));

  const cornerAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  for (let ci = 0; ci < 4; ci++) {
    const a = cornerAngles[ci];
    const [ux, uz] = parterrePerimeterPoint(a, hx, hz, 0.16);
    const urnBaseY = 0.42;
    const pedW = 0.54 * topiaryScale;

    // Carved corner square pedestal pier rising cleanly out of the baroque curb notch (with unified champagne-gold trim)
    push('limestone', new THREE.BoxGeometry(pedW + 0.08, 0.12, pedW + 0.08), makeMatrix(ux, 0.05, uz, a));
    push('gold', new THREE.BoxGeometry(pedW + 0.09, 0.030, pedW + 0.09), makeMatrix(ux, 0.118, uz, a));
    push('limestone', new THREE.BoxGeometry(pedW, 0.34, pedW), makeMatrix(ux, 0.24, uz, a));
    push('limestone', new THREE.BoxGeometry(pedW + 0.10, 0.08, pedW + 0.10), makeMatrix(ux, urnBaseY, uz, a));
    push('gold', new THREE.BoxGeometry(pedW + 0.06, 0.036, pedW + 0.06), makeMatrix(ux, urnBaseY - 0.05, uz, a));

    // Classical fluted Medici stone urn + gilded collar ring
    push('limestone', new THREE.LatheGeometry(urnProfile, 12), makeMatrix(ux, urnBaseY + 0.03, uz, 0));
    const urnRimY = urnBaseY + 0.03 + 0.58 * topiaryScale;
    const goldRing = new THREE.TorusGeometry(0.275 * topiaryScale, 0.018 * topiaryScale, 5, 14);
    goldRing.rotateX(Math.PI * 0.5);
    push('gold', goldRing, makeMatrix(ux, urnRimY - 0.05 * topiaryScale, uz));

    // Soft snow cushion inside urn rim
    const snowSoil = new THREE.SphereGeometry(0.25 * topiaryScale, 10, 6);
    push('snow', snowSoil, makeMatrix(ux, urnRimY + 0.01, uz, 0, 0, 0, 1.0, 0.34, 1.0));

    // Sculpted Conical Snow-Flocked Cypress Topiary (5 lush overlapping tufted evergreen tiers)
    const cypressBaseY = urnRimY + 0.02;
    const tiers = 5;
    const totalCH = 1.24 * topiaryScale;
    for (let ti = 0; ti < tiers; ti++) {
      const f = ti / (tiers - 1);
      const rBot = (0.31 - f * 0.22) * topiaryScale;
      const rTop = ti === tiers - 1 ? 0.015 * topiaryScale : rBot * 0.42;
      const th = (0.36 - f * 0.04) * topiaryScale;
      const ty = cypressBaseY + f * (totalCH - 0.22 * topiaryScale) + th * 0.42;
      const cone = new THREE.ConeGeometry(rBot, th, 10, 1);
      // Slight organic evergreen bough undulation around circumference
      const cp = cone.attributes.position;
      for (let k = 0; k < cp.count; k++) {
        const vx = cp.getX(k);
        const vz = cp.getZ(k);
        const vr = Math.hypot(vx, vz);
        if (vr > 0.02) {
          const ang = Math.atan2(vz, vx);
          const wave = 1.0 + 0.11 * Math.sin(ang * 5 + ti * 1.7 + ci);
          cp.setX(k, vx * wave);
          cp.setZ(k, vz * wave);
        }
      }
      cone.computeVertexNormals();
      paintVertexColor(cone, ti % 2 === 0 ? 0x154d33 : 0x1c5c3d, 0.18, rnd);
      push('foliage', cone, makeMatrix(ux, ty, uz, ti * 0.62), true);

      // Delicate snow-flocked frost cap resting on each cypress shoulder
      const frost = new THREE.ConeGeometry(rBot * 0.90, th * 0.42, 9, 1);
      push('snow', frost, makeMatrix(ux, ty + th * 0.18, uz, ti * 0.62 + 0.25));

      // Miniature ruby-crimson & champagne-gold holiday baubles tucked around lower 3 tiers
      if (ti < 3) {
        const bCount = 4 - ti;
        for (let bi = 0; bi < bCount; bi++) {
          const ba = (bi / bCount) * TAU + ti * 0.95 + ci * 0.5;
          const bx = ux + Math.cos(ba) * (rBot * 0.88);
          const bz = uz + Math.sin(ba) * (rBot * 0.88);
          const by = ty - th * 0.16;
          if ((bi + ti) % 2 === 0) {
            push('ornaments', new THREE.SphereGeometry(0.036 * topiaryScale, 6, 5), makeMatrix(bx, by, bz));
          } else {
            push('gold', new THREE.SphereGeometry(0.032 * topiaryScale, 6, 5), makeMatrix(bx, by, bz));
          }
        }
      }
    }

    // Gilded miniature star-finial crowning the conical cypress topiary
    const topY = cypressBaseY + totalCH + 0.08 * topiaryScale;
    push('gold', new THREE.OctahedronGeometry(0.068 * topiaryScale, 0), makeMatrix(ux, topY, uz, 0, 0, 0, 0.72, 1.35, 0.72));

    // Spiraling micro-fairy lights ascending each conical cypress topiary
    for (let fi = 0; fi < 11; fi++) {
      const u = fi / 10;
      const sa = u * TAU * 2.2 + ci * 1.4;
      const sr = (0.30 * (1 - u * 0.82)) * topiaryScale + 0.03;
      const sy = cypressBaseY + 0.06 + u * (totalCH - 0.06);
      pushFairy(ux + Math.cos(sa) * sr, sy, uz + Math.sin(sa) * sr, 0.13 + (fi % 3 === 0 ? 0.04 : 0), fi % 2 ? 0.9 : 0.45, 0);
    }

    // Low-poly reflection proxy for each corner cypress topiary + stone urn
    pushRefl(new THREE.CylinderGeometry(0.24 * topiaryScale, 0.28 * topiaryScale, 0.95 * topiaryScale, 6), 0x4b4238, makeMatrix(ux, 0.48 * topiaryScale, uz));
    pushRefl(new THREE.ConeGeometry(0.32 * topiaryScale, totalCH, 6), 0x0e3422, makeMatrix(ux, cypressBaseY + totalCH * 0.5, uz));
  }

  // 4) Central Stepped Octagonal Pedestal + Tall Illuminated Faceted Frosted-Crystal Obelisk Garden Lantern
  // Pedestal base (y = 0.0 .. 0.58)
  push('limestone', new THREE.CylinderGeometry(0.68, 0.78, 0.24, 8), makeMatrix(0, 0.12, 0, Math.PI / 8));
  push('limestone', new THREE.CylinderGeometry(0.54, 0.62, 0.24, 8), makeMatrix(0, 0.36, 0, Math.PI / 8));
  push('limestone', new THREE.CylinderGeometry(0.60, 0.54, 0.09, 8), makeMatrix(0, 0.52, 0, Math.PI / 8));
  push('gold', new THREE.CylinderGeometry(0.57, 0.57, 0.035, 8), makeMatrix(0, 0.46, 0, Math.PI / 8));
  push('gold', new THREE.CylinderGeometry(0.38, 0.46, 0.09, 8), makeMatrix(0, 0.60, 0, Math.PI / 8));

  // Festive Evergreen-Berry Garland Collar draped cleanly around the stepped octagonal pedestal crown (y ~ 0.56..0.63)
  const collarPts = [];
  for (let gi = 0; gi < 24; gi++) {
    const a = (gi / 24) * TAU;
    const swagDip = Math.cos(a * 8) * 0.022;
    const rad = 0.545 + Math.cos(a * 8) * 0.018;
    collarPts.push(new THREE.Vector3(Math.cos(a) * rad, 0.568 + swagDip, Math.sin(a) * rad));
  }
  const collarCurve = new THREE.CatmullRomCurve3(collarPts, true);
  const collarTube = new THREE.TubeGeometry(collarCurve, 32, 0.064, 6, true);
  paintVertexColor(collarTube, 0x164e32, 0.22, rnd);
  push('foliage', collarTube, null, true);

  for (let gi = 0; gi < 8; gi++) {
    const a = (gi / 8) * TAU;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const tx = -sa;
    const tz = ca;
    const gx = ca * 0.565;
    const gz = sa * 0.565;
    // Soft winter snow-frosted wisp resting atop each garland crest
    push('snow', new THREE.SphereGeometry(0.056, 7, 5), makeMatrix(gx, 0.625, gz, a, 0, 0, 1.35, 0.46, 0.82));
    // Ruby-crimson winter holly-berry triad nestled at each octagonal clasp
    push('ornaments', new THREE.SphereGeometry(0.026, 6, 5), makeMatrix(gx + ca * 0.036, 0.606, gz + sa * 0.036));
    push('ornaments', new THREE.SphereGeometry(0.022, 6, 5), makeMatrix(gx + ca * 0.030 + tx * 0.034, 0.584, gz + sa * 0.030 + tz * 0.034));
    push('ornaments', new THREE.SphereGeometry(0.022, 6, 5), makeMatrix(gx + ca * 0.030 - tx * 0.034, 0.584, gz + sa * 0.030 - tz * 0.034));
    // Gilded antique-brass ribbon clasp & collar pinpoint fairy sparkle
    push('gold', new THREE.OctahedronGeometry(0.024, 0), makeMatrix(gx + ca * 0.044, 0.562, gz + sa * 0.044, a, 0, 0, 0.7, 1.15, 0.7));
    if (gi % 2 === 0) {
      pushFairy(gx + ca * 0.055, 0.635, gz + sa * 0.055, 0.135, 0.88, 0);
    }
  }

  // Frosted-crystal faceted obelisk shaft (y = 0.62 .. obeliskH)
  const yShaftBase = 0.62;
  const yShoulder = obeliskH - 0.34;
  const yApex = obeliskH;
  const rBase = 0.30;
  const rShoulder = 0.155;
  push('crystal', buildCrystalObeliskGeo(yShaftBase, yShoulder, yApex, rBase, rShoulder), null, false, true);

  // Ornate burnished-gold architectural cage framing the frosted-crystal obelisk
  const midRingY = mix(yShaftBase, yShoulder, 0.52);
  const midRingR = mix(rBase, rShoulder, 0.48) * 1.045;
  const midTorus = new THREE.TorusGeometry(midRingR, 0.022, 6, 8);
  midTorus.rotateX(Math.PI * 0.5);
  midTorus.rotateY(Math.PI / 8);
  push('gold', midTorus, makeMatrix(0, midRingY, 0));

  const crownTorus = new THREE.TorusGeometry(rShoulder * 1.06, 0.020, 6, 8);
  crownTorus.rotateX(Math.PI * 0.5);
  crownTorus.rotateY(Math.PI / 8);
  push('gold', crownTorus, makeMatrix(0, yShoulder, 0));

  // 4 slender vertical bronze-gold ribs ascending the obelisk corners
  const ribLen = Math.hypot(yShoulder - yShaftBase, rBase - rShoulder);
  const ribTilt = Math.atan2(rBase - rShoulder, yShoulder - yShaftBase);
  for (let ri = 0; ri < 4; ri++) {
    const ra = ri * (Math.PI * 0.5) + Math.PI * 0.25;
    const rx = Math.cos(ra) * ((rBase + rShoulder) * 0.52);
    const rz = Math.sin(ra) * ((rBase + rShoulder) * 0.52);
    const ry = (yShaftBase + yShoulder) * 0.5;
    const rib = new THREE.CylinderGeometry(0.015, 0.020, ribLen, 5);
    const m = new THREE.Matrix4()
      .makeTranslation(rx, ry, rz)
      .multiply(new THREE.Matrix4().makeRotationY(-ra))
      .multiply(new THREE.Matrix4().makeRotationZ(ribTilt));
    push('gold', rib, m);
  }

  // Crowning gilded royal chalice + delicate faceted translucent ice-crystal winter finial perched atop pyramidion
  push('gold', new THREE.CylinderGeometry(0.052, 0.038, 0.095, 8), makeMatrix(0, yApex + 0.04, 0));
  const finialRing = new THREE.TorusGeometry(0.068, 0.013, 5, 8);
  finialRing.rotateX(Math.PI * 0.5);
  push('gold', finialRing, makeMatrix(0, yApex + 0.088, 0));
  for (let pi = 0; pi < 4; pi++) {
    const pa = pi * (Math.PI * 0.5) + Math.PI * 0.25;
    const prong = new THREE.ConeGeometry(0.014, 0.085, 4);
    prong.rotateZ(-0.28);
    prong.rotateY(-pa);
    push('gold', prong, makeMatrix(Math.cos(pa) * 0.062, yApex + 0.125, Math.sin(pa) * 0.062));
  }
  const finialScale = clamp(obeliskH / 2.38, 0.86, 1.08);
  push('crystal', buildCrystalFinialGeo(yApex + 0.075, finialScale), null, false, true);

  // Soft warm volumetric lantern halo & crisp star glint at obelisk heart & crystal winter finial
  const lanternMidY = mix(yShaftBase, yShoulder, 0.44);
  pushFairy(0, lanternMidY, 0, 2.45, 0.72, 1.0);
  pushFairy(0, yApex + 0.24 * finialScale, 0, 0.36, 0.95, 0.0);

  // 24 Luminous Frost Fireflies drifting 0.55..2.05m above this Versailles boxwood parterre scroll (96 total across 4 beds)
  const ffRnd = mulberry32(bed.seed + 771);
  const bedOrder = bedIdx / Math.max(1, GARDEN_BEDS.length - 1);
  for (let fi = 0; fi < 24; fi++) {
    const ang = (fi / 24) * TAU + (ffRnd() - 0.5) * 0.35;
    const [px, pz] = parterrePerimeterPoint(ang, hx, hz, 0.20);
    const radial = 0.24 + 0.72 * Math.sqrt(ffRnd());
    const lx = px * radial;
    const lz = pz * radial;
    const ly = 0.68 + ffRnd() * 1.24;
    tmpW.set(lx, ly, lz).applyMatrix4(bedMat);
    fireflyPos.push(tmpW.x, tmpW.y, tmpW.z);
    fireflyDrift.push(
      0.16 + ffRnd() * 0.24,   // ampXZ
      0.12 + ffRnd() * 0.14,   // ampY
      0.42 + ffRnd() * 0.44,   // drift speed
      ffRnd(),                 // phase [0..1]
    );
    const pearlMix = fi % 5 < 2 ? (0.72 + ffRnd() * 0.28) : (ffRnd() * 0.22); // ~60% champagne-gold, ~40% icy-pearl
    fireflyStyle.push(
      0.165 + ffRnd() * 0.105, // size
      pearlMix,                // color mix
      bedOrder,                // courtyard bed order
      1.65 + ffRnd() * 1.95,   // organic twinkle freq
    );
  }

  // Reflection proxy for the stone curb base, glowing crystal obelisk & warm lantern core
  pushRefl(new THREE.CylinderGeometry(hx * 0.78, hx * 0.84, 0.34, 8), 0x3b3530, makeMatrix(0, 0.17, 0, 0, 0, 0, 1, 1, hz / hx));
  pushRefl(new THREE.CylinderGeometry(rShoulder, rBase, yShoulder - yShaftBase, 6), 0xdcb06c, makeMatrix(0, (yShaftBase + yShoulder) * 0.5, 0));
  pushReflPt(0, lanternMidY, 0, 1.15, 0.82, 0.42, 0.62);
}

// ---------------------------------------------------------------- public builder
export function buildRoyalGardens(scene) {
  const group = new THREE.Group();
  group.name = 'Versailles Winter Parterre Gardens';

  const buckets = {
    limestone: [],
    gold: [],
    snow: [],
    foliage: [],
    ornaments: [],
    crystal: [],
  };
  const fairyPos = [];
  const fairySpec = [];
  const fireflyPos = [];
  const fireflyDrift = [];
  const fireflyStyle = [];
  const reflStatic = [];
  const reflPts = [];
  const reflCols = [];
  const reflSizes = [];

  for (let bi = 0; bi < GARDEN_BEDS.length; bi++) {
    buildSingleParterre(
      GARDEN_BEDS[bi], bi, buckets, fairyPos, fairySpec,
      fireflyPos, fireflyDrift, fireflyStyle,
      reflStatic, reflPts, reflCols, reflSizes,
    );
  }

  // Shared uniform data for local central-lantern bounce on curbs, snow & sculpted boxwood/cypress
  const lanternCenters = GARDEN_BEDS.map((b) => new THREE.Vector4(b.x, b.obeliskH * 0.56, b.z, 1.0));
  const gardenLanternsU = { value: lanternCenters };
  const gardenGainU = { value: 1.0 };
  const gardenTintU = { value: new THREE.Color(1.0, 0.78, 0.44) };

  const mats = {
    limestone: new THREE.MeshStandardMaterial({
      color: 0xdccab0,
      roughness: 0.78,
      metalness: 0.04,
      emissive: new THREE.Color(0x1b1510),
      emissiveIntensity: 0.24,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: 0xeac878,
      roughness: 0.28,
      metalness: 0.80,
      emissive: new THREE.Color(0x5c3e14),
      emissiveIntensity: 0.36,
    }),
    snow: new THREE.MeshStandardMaterial({
      color: 0xeff6ff,
      roughness: 0.84,
      metalness: 0.02,
      emissive: new THREE.Color(0x182a4a),
      emissiveIntensity: 0.34,
    }),
    foliage: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
      emissive: new THREE.Color(0x030e08),
      emissiveIntensity: 0.14,
    }),
    ornaments: new THREE.MeshStandardMaterial({
      color: 0xb5182b,
      roughness: 0.32,
      metalness: 0.24,
      emissive: new THREE.Color(0x3a070e),
      emissiveIntensity: 0.28,
    }),
  };

  injectGardenLanternBounce(mats.limestone, gardenLanternsU, gardenGainU, gardenTintU);
  injectGardenLanternBounce(mats.snow, gardenLanternsU, gardenGainU, gardenTintU);
  injectGardenLanternBounce(mats.foliage, gardenLanternsU, gardenGainU, gardenTintU);

  // Merge the 5 PBR architectural/botanical material buckets -> 5 draw calls
  for (const key of ['limestone', 'gold', 'snow', 'foliage', 'ornaments']) {
    const list = buckets[key];
    if (!list.length) continue;
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mats[key]);
    mesh.name = `RoyalGardens_${key}`;
    mesh.material.shadowSide = THREE.BackSide;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Draw Call 6: Merged Faceted Frosted-Crystal Obelisk Lanterns & Winter Finials (custom GLSL shader)
  const crystalU = {
    uTime: { value: 0 },
    uGain: { value: 1.0 },
    uSurge: { value: 0.0 },
    uTint: { value: new THREE.Color(1.0, 0.82, 0.50) },
  };
  const crystalGeo = mergeGeometries(buckets.crystal, false);
  for (const g of buckets.crystal) g.dispose();
  const crystalMat = createCrystalObeliskMaterial(crystalU);
  const crystalMesh = new THREE.Mesh(crystalGeo, crystalMat);
  crystalMesh.name = 'RoyalGardens_crystalObelisks';
  group.add(crystalMesh);

  // Draw Call 7: Warm Champagne-Gold Micro-Fairy Lights & Crystal Obelisk Halos
  const fairyU = {
    uTime: { value: 0 },
    uPixel: { value: 0.001 },
    uGain: { value: 1.0 },
    uTint: { value: new THREE.Color(1.0, 0.80, 0.46) },
  };
  const fairyGeo = new THREE.BufferGeometry();
  fairyGeo.setAttribute('position', new THREE.Float32BufferAttribute(fairyPos, 3));
  fairyGeo.setAttribute('aSpec', new THREE.Float32BufferAttribute(fairySpec, 4));
  const fairyPts = new THREE.Points(fairyGeo, createFairyLightsMaterial(fairyU));
  fairyPts.name = 'RoyalGardens_fairyLights';
  fairyPts.renderOrder = 3;
  group.add(fairyPts);

  // Draw Call 8: Shared Additive Versailles Parterre Frost Fireflies (96 champagne-gold & icy-pearl drifting motes)
  const fireflyU = {
    uTime: { value: 0 },
    uPixel: { value: 0.001 },
    uGain: { value: 1.0 },
    uSurge: { value: 0.0 },
    uTint: { value: new THREE.Color(1.0, 0.84, 0.52) },
  };
  const fireflyGeo = new THREE.BufferGeometry();
  fireflyGeo.setAttribute('position', new THREE.Float32BufferAttribute(fireflyPos, 3));
  fireflyGeo.setAttribute('aDrift', new THREE.Float32BufferAttribute(fireflyDrift, 4));
  fireflyGeo.setAttribute('aStyle', new THREE.Float32BufferAttribute(fireflyStyle, 4));
  const fireflyPts = new THREE.Points(fireflyGeo, createFrostFirefliesMaterial(fireflyU));
  fireflyPts.name = 'GardenFrostFireflies';
  fireflyPts.renderOrder = 4;
  fireflyPts.frustumCulled = false;
  group.add(fireflyPts);

  if (scene) scene.add(group);

  // Independent Mirror-Ice Reflection Proxies (strictly 2 draw calls total!)
  const reflGroup = new THREE.Group();
  reflGroup.name = 'RoyalGardens_reflectionProxy';

  const reflBodyGeo = mergeGeometries(reflStatic, false);
  for (const g of reflStatic) g.dispose();
  const reflBodyMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const reflBodyMesh = new THREE.Mesh(reflBodyGeo, reflBodyMat);
  reflBodyMesh.name = 'RoyalGardens_reflSilhouettes';
  reflGroup.add(reflBodyMesh);

  const reflDotU = { uPixel: { value: 0.002 }, uGain: { value: 1.0 } };
  const reflDotGeo = new THREE.BufferGeometry();
  reflDotGeo.setAttribute('position', new THREE.Float32BufferAttribute(reflPts, 3));
  reflDotGeo.setAttribute('color', new THREE.Float32BufferAttribute(reflCols, 3));
  reflDotGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(reflSizes, 1));
  const reflDotMesh = new THREE.Points(reflDotGeo, new THREE.ShaderMaterial({
    uniforms: reflDotU,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute float aSize;
      uniform float uPixel;
      varying vec3 vCol;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize / (max(-mv.z, 0.2) * max(uPixel, 1e-5)), 1.6, 18.0);
        vCol = color;
      }`,
    fragmentShader: /* glsl */`
      uniform float uGain;
      varying vec3 vCol;
      void main() {
        float r2 = dot(gl_PointCoord * 2.0 - 1.0, gl_PointCoord * 2.0 - 1.0);
        if (r2 > 1.0) discard;
        float glow = exp(-12.0 * r2) * 1.25 + exp(-3.8 * r2) * 0.42;
        gl_FragColor = vec4(clamp(vCol * glow * uGain, 0.0, 1.8), 1.0);
      }`,
  }));
  reflDotMesh.name = 'RoyalGardens_reflLights';
  reflGroup.add(reflDotMesh);
  const reflectionProxies = [reflGroup];

  // 4 Gentle Warm Ground Light Pools (1 per crystal obelisk lantern -> pools.length === 4 <= 4)
  const pools = GARDEN_BEDS.map((bed) => ({
    pos: [bed.x, 0, bed.z],
    k: 0.30,
    col: [1.0, 0.74, 0.38],
    always: true,
  }));

  // 4 Static Ground Contact Shadow Footprints grounding the baroque stone curbs onto the courtyard paving
  const contactStatic = GARDEN_BEDS.map((bed) => ({
    type: 'roundedBox',
    x: bed.x,
    z: bed.z,
    rx: bed.hx + 0.08,
    rz: bed.hz + 0.08,
    yaw: bed.yaw,
    strength: 0.58,
    softness: 0.42,
    height: 0,
    visible: true,
  }));

  let lastGain = 1.0;
  let lastT = 0;
  let symphonyStart = -99;
  const SYMPHONY_DURATION = 9.0;

  function triggerSymphony(t = lastT) {
    symphonyStart = Number.isFinite(t) ? t : lastT;
  }

  function update(t = 0, dt = 0.016, S = null, pixel = 0.001, cur = null) {
    const safeT = Number.isFinite(t) ? t : 0;
    lastT = safeT;
    const intro = S?.intro ?? I.full + 3;
    const night = mix(0.58, 1.0, smooth(I.village - 0.3, I.village + 1.5, intro));
    const winGain = typeof cur?.windowGain === 'number' ? cur.windowGain : 1.0;
    const gain = night * mix(0.76, 1.08, clamp(winGain, 0, 1.3));
    lastGain = gain;

    // Firefly & crystal finial surge when courtyard illuminates (intro) or during Symphony / ledBoost
    const symAge = safeT - symphonyStart;
    const symEnv = (symAge >= 0 && symAge <= SYMPHONY_DURATION)
      ? smooth(0.0, 0.65, symAge) * (1 - smooth(6.2, SYMPHONY_DURATION, symAge))
      : 0;
    const introBloom = smooth(I.ignite - 0.25, I.village + 0.45, intro)
      * (1 - smooth(I.full + 0.6, I.full + 4.2, intro));
    const ledBoost = clamp(Number.isFinite(S?.ledBoost) ? S.ledBoost : 0, 0, 1) * 0.55;
    const surge = clamp(Math.max(symEnv, introBloom, ledBoost), 0, 1);

    const wt = cur?.windowTint;
    if (wt && wt.length >= 3) {
      crystalU.uTint.value.setRGB(wt[0], wt[1], wt[2]);
      fairyU.uTint.value.setRGB(wt[0], wt[1], wt[2]);
      fireflyU.uTint.value.setRGB(wt[0], wt[1], wt[2]);
      gardenTintU.value.setRGB(wt[0], wt[1], wt[2]);
    }

    crystalU.uTime.value = safeT;
    crystalU.uGain.value = gain;
    crystalU.uSurge.value = surge;

    fairyU.uTime.value = safeT;
    fairyU.uGain.value = gain * (1.0 + 0.16 * surge);
    if (Number.isFinite(pixel) && pixel > 0) {
      fairyU.uPixel.value = pixel;
      fireflyU.uPixel.value = pixel;
    }

    fireflyU.uTime.value = safeT;
    fireflyU.uGain.value = gain;
    fireflyU.uSurge.value = surge;

    gardenGainU.value = gain * (1.0 + 0.18 * surge);

    for (let i = 0; i < pools.length; i++) {
      const breath = 0.94 + 0.06 * Math.sin(safeT * 1.45 + i * 1.6);
      pools[i].k = 0.30 * gain * breath * (1.0 + 0.22 * surge);
    }
  }

  function updateReflection(reflState = null) {
    if (reflState && Number.isFinite(reflState.reflPixel) && reflState.reflPixel > 0) {
      reflDotU.uPixel.value = reflState.reflPixel;
    }
    const g = clamp(lastGain, 0.45, 1.25);
    reflDotU.uGain.value = g;
    reflBodyMat.color.setScalar(0.62 + 0.38 * g);
  }

  return {
    group,
    beds: GARDEN_BEDS,
    pools,
    contactStatic,
    reflectionProxies,
    fireflies: fireflyPts,
    triggerSymphony,
    update,
    updateReflection,
  };
}
