// Grand Frozen Starlight Palace Moat & Monumental Arched Venetian Marble Arrival Bridge.
// Sweeps a wide crescent frozen canal outside the southern courtyard balustrade (r in [36.5, 44.5],
// angle in [-72 deg, +72 deg] around +Z), bridged on the grand ceremonial axis (x in [-4.8, +4.8],
// z in [34.8, 46.2]) by an arched carved-marble bridge with turned balustrades, 4 corner pedestals,
// sculpted gilded-bronze Imperial Winged Lions, and tall wrought-iron 3-globe warm candelabras.
// Strictly clear of Hero camera (3.4, 6.2, 32.0), r <= 28 forecourt, and East/West Palace Wings.
// Budget: 9 main draw calls (<= 10), 2 reflection calls (<= 2), 4 ground light pools (<= 4).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLSL_COMMON, I, MOON_DIR, THEMES, clamp, mix, smooth } from './util.js';
import { FOG, fogUniforms } from './env.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

// Moat & Bridge architectural constants
export const MOAT_WATER_Y = 0.015; // Above the rink terrain at -0.02, shared with the wake.
// Live cross-module signal updated by royal_gateway.js when triggerCanalWave(now) runs (0 extra draw calls)
export const CANAL_WAVE_STATE = {
  age: 99.0,
  amp: 0.0,
  bridgeGlow: 0.0,
};
const MOAT_R_IN = 36.5;
const MOAT_R_OUT = 44.5;
const MOAT_R_MID = 40.5;
const MOAT_MAX_ANG = 72 * DEG;

const BRIDGE_Z0 = 40.5;
const BRIDGE_Z_MIN = 34.8;
const BRIDGE_Z_MAX = 46.2;
const BRIDGE_HALF_L = (BRIDGE_Z_MAX - BRIDGE_Z_MIN) * 0.5; // 5.7
const BRIDGE_HALF_W = 4.8;
const VAULT_HALF_SPAN = 3.85; // open water vault z in [36.65, 44.35]

// Arch deck profile: blends cleanly from y = 0.02 at z = 34.8 / 46.2 up to y = 1.05 at crown z = 40.5
function bridgeDeckY(z) {
  const u = clamp((z - BRIDGE_Z0) / BRIDGE_HALF_L, -1, 1);
  return 0.02 + 1.03 * Math.pow(Math.cos(u * Math.PI * 0.5), 1.45);
}

// Open Venetian barrel vault soffit underside: grounded at y = -0.04 at abutments, peaking at y = 0.72 at z = 40.5
function bridgeVaultY(z) {
  const s = (z - BRIDGE_Z0) / VAULT_HALF_SPAN;
  if (Math.abs(s) >= 1) return -0.06;
  return -0.04 + 0.76 * Math.sqrt(Math.max(0, 1 - s * s));
}

// ---------------------------------------------------------------- geometry helpers
function makeMatrix(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  return m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
}

function normalizeGeo(rawGeo, keepColors = false) {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (rawGeo !== geo) rawGeo.dispose();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const count = geo.attributes.position.count;
  if (!geo.attributes.uv) {
    const pos = geo.attributes.position;
    const uvs = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.25 + pos.getZ(i) * 0.25;
      uvs[i * 2 + 1] = pos.getY(i) * 0.25;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  for (const key of Object.keys(geo.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv' && !(keepColors && key === 'color')) {
      geo.deleteAttribute(key);
    }
  }
  return geo;
}

function projectWorldBoxUVs(geo, scaleU = 0.26, scaleV = 0.26) {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const count = pos.count;
  const uvs = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));
    if (ay >= ax && ay >= az) {
      uvs[i * 2] = x * scaleU;
      uvs[i * 2 + 1] = z * scaleV;
    } else if (ax >= az) {
      uvs[i * 2] = z * scaleU;
      uvs[i * 2 + 1] = y * scaleV;
    } else {
      uvs[i * 2] = x * scaleU;
      uvs[i * 2 + 1] = y * scaleV;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function paintVertexColor(geo, hexColor) {
  const c = new THREE.Color(hexColor);
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function createCollector(stoneU = 0.26, stoneV = 0.26) {
  const buckets = {
    limestone: [],
    marbleTrim: [],
    gildedBronze: [],
    wroughtIron: [],
    snow: [],
    lanternGlobes: [],
  };

  const add = (key, rawGeo, matrix = null, useWorldUV = true) => {
    const geo = normalizeGeo(rawGeo, false);
    if (matrix) geo.applyMatrix4(matrix);
    if (useWorldUV && (key === 'limestone' || key === 'marbleTrim')) {
      const mul = key === 'marbleTrim' ? 1.18 : 1.0;
      projectWorldBoxUVs(geo, stoneU * mul, stoneV * mul);
    }
    buckets[key].push(geo);
  };

  const addBox = (key, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) => {
    add(key, new THREE.BoxGeometry(w, h, d), makeMatrix(x, y, z, ry, rx, rz));
  };

  const addCyl = (key, x, y, z, rt, rb, h, seg = 10, ry = 0, rx = 0, rz = 0) => {
    add(key, new THREE.CylinderGeometry(rt, rb, h, seg), makeMatrix(x, y, z, ry, rx, rz));
  };

  const addSphere = (key, x, y, z, rx, ry = rx, rz = rx, ws = 10, hs = 7, rotY = 0, rotX = 0, rotZ = 0) => {
    add(key, new THREE.SphereGeometry(1, ws, hs), makeMatrix(x, y, z, rotY, rotX, rotZ, rx, ry, rz));
  };

  const addLathe = (key, x, y, z, profile, seg = 12, ry = 0) => {
    const pts = profile.map(([r, py]) => new THREE.Vector2(r, py));
    add(key, new THREE.LatheGeometry(pts, seg), makeMatrix(x, y, z, ry));
  };

  const addTorus = (key, x, y, z, r, tube, rSeg = 6, tSeg = 14, ry = 0, rx = 0, rz = 0, arc = TAU) => {
    add(key, new THREE.TorusGeometry(r, tube, rSeg, tSeg, arc), makeMatrix(x, y, z, ry, rx, rz));
  };

  return { buckets, add, addBox, addCyl, addSphere, addLathe, addTorus };
}

// Sweep a closed 2D cross-section [dr, y] along a circular arc around the +Z south axis
// (x = sin(ang) * (rCenter + dr), z = cos(ang) * (rCenter + dr)).
function buildArcSweepGeo(rCenter, angStart, angEnd, segs, profilePts, capEnds = true) {
  const m = profilePts.length;
  const positions = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const a = mix(angStart, angEnd, i / segs);
    const sa = Math.sin(a);
    const ca = Math.cos(a);
    for (let j = 0; j < m; j++) {
      const r = rCenter + profilePts[j][0];
      const y = profilePts[j][1];
      positions.push(sa * r, y, ca * r);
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
      indices.push(a, b, c, a, c, d);
    }
  }

  if (capEnds && m >= 3) {
    // End caps using centroid fan so sweep ends are watertight
    for (const endIdx of [0, segs]) {
      const base = endIdx * m;
      let cx = 0, cy = 0, cz = 0;
      for (let j = 0; j < m; j++) {
        cx += positions[(base + j) * 3];
        cy += positions[(base + j) * 3 + 1];
        cz += positions[(base + j) * 3 + 2];
      }
      const cIdx = positions.length / 3;
      positions.push(cx / m, cy / m, cz / m);
      for (let j = 0; j < m; j++) {
        const jn = (j + 1) % m;
        if (endIdx === 0) indices.push(cIdx, base + jn, base + j);
        else indices.push(cIdx, base + j, base + jn);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const flat = geo.toNonIndexed();
  geo.dispose();
  flat.computeVertexNormals();
  return flat;
}

// Sweep a rectangular/chamfered beam along z in [z0, z1] following bridgeDeckY(z) + yOffset
function buildArchedBeamGeo(xCenter, z0, z1, segs, halfW, yBotOff, yTopOff) {
  const profile = [
    [-halfW, yBotOff],
    [halfW, yBotOff],
    [halfW, yTopOff],
    [-halfW, yTopOff],
  ];
  const m = profile.length;
  const positions = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const z = mix(z0, z1, i / segs);
    const dy = bridgeDeckY(z);
    for (let j = 0; j < m; j++) {
      positions.push(xCenter + profile[j][0], dy + profile[j][1], z);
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
  // End caps
  indices.push(0, 1, 2, 0, 2, 3);
  const last = segs * m;
  indices.push(last, last + 2, last + 1, last, last + 3, last + 2);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const flat = geo.toNonIndexed();
  geo.dispose();
  flat.computeVertexNormals();
  return flat;
}

// Build solid arched Venetian bridge vault & spandrel body cleanly spanning x in [-halfW, +halfW]
function buildBridgeArchBodyGeo(halfW, segs = 36) {
  // Construct 2D side silhouette in (z - Z0, y) and extrude along X so vault underside is silky smooth & watertight!
  const shape = new THREE.Shape();
  // Start at north abutment base (-HALF_L, -0.08)
  shape.moveTo(-BRIDGE_HALF_L, -0.08);
  // Rise up along north abutment & smooth top arch deck curve to south abutment (+HALF_L)
  for (let i = 0; i <= segs; i++) {
    const z = mix(BRIDGE_Z_MIN, BRIDGE_Z_MAX, i / segs);
    shape.lineTo(z - BRIDGE_Z0, bridgeDeckY(z));
  }
  // Drop down south abutment foot to y = -0.08
  shape.lineTo(BRIDGE_HALF_L, -0.08);
  // Step inward to south vault springing (+VAULT_HALF_SPAN, -0.08)
  shape.lineTo(VAULT_HALF_SPAN, -0.08);
  // Sweep back across open Venetian barrel vault arch from +VAULT_HALF_SPAN to -VAULT_HALF_SPAN
  for (let i = 0; i <= segs; i++) {
    const ang = (i / segs) * Math.PI; // 0 -> PI
    const dz = Math.cos(ang) * VAULT_HALF_SPAN;
    const vy = -0.04 + 0.76 * Math.sin(ang);
    shape.lineTo(dz, vy);
  }
  shape.lineTo(-VAULT_HALF_SPAN, -0.08);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: halfW * 2,
    bevelEnabled: false,
    curveSegments: 1,
  });
  // ExtrudeGeometry builds shape in XY and extrudes along +Z.
  // Map shape X -> world Z, shape Y -> world Y, extrude Z -> world X:
  // rotateY(-PI/2): (x, y, z) -> (-z, y, x). Shift extrude Z by -halfW first so x spans [-halfW, +halfW]!
  extrude.translate(0, 0, -halfW);
  extrude.rotateY(-Math.PI * 0.5);
  extrude.translate(0, 0, BRIDGE_Z0);
  extrude.computeVertexNormals();
  return extrude;
}

// Build projecting carved stone voussoir arch ring hugging both East & West facades of the Venetian arch
function buildVoussoirRingGeo(xSide, thickness = 0.16, radialDepth = 0.19, segs = 28) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= segs; i++) {
    const ang = (i / segs) * Math.PI;
    const dz = Math.cos(ang) * (VAULT_HALF_SPAN + radialDepth);
    const vy = -0.04 + (0.76 + radialDepth) * Math.sin(ang);
    if (i === 0) shape.moveTo(dz, vy);
    else shape.lineTo(dz, vy);
  }
  for (let i = segs; i >= 0; i--) {
    const ang = (i / segs) * Math.PI;
    const dz = Math.cos(ang) * (VAULT_HALF_SPAN - 0.03);
    const vy = -0.04 + 0.74 * Math.sin(ang);
    shape.lineTo(dz, vy);
  }
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 1 });
  extrude.translate(0, 0, -thickness * 0.5);
  extrude.rotateY(-Math.PI * 0.5);
  extrude.translate(xSide, 0, BRIDGE_Z0);
  extrude.computeVertexNormals();
  return extrude;
}

// Build recessed backing arch ring + sculpted radial wedge voussoirs + Baroque keystone + spandrel medallions
function addVenetianArchCarving(col, xSide, sideSign) {
  // Inner recessed stone archivolt backing so deep mortar joints between wedge voussoirs read crisply in shadow
  col.add('limestone', buildVoussoirRingGeo(xSide, 0.13, 0.16, 28));

  // Outer carved extrados archivolt trim molding curving cleanly above the wedge voussoirs
  const extradosShape = new THREE.Shape();
  const extSegs = 28;
  for (let i = 0; i <= extSegs; i++) {
    const ang = (i / extSegs) * Math.PI;
    const dz = Math.cos(ang) * (VAULT_HALF_SPAN + 0.31);
    const vy = -0.04 + (0.76 + 0.31) * Math.sin(ang);
    if (i === 0) extradosShape.moveTo(dz, vy);
    else extradosShape.lineTo(dz, vy);
  }
  for (let i = extSegs; i >= 0; i--) {
    const ang = (i / extSegs) * Math.PI;
    const dz = Math.cos(ang) * (VAULT_HALF_SPAN + 0.23);
    const vy = -0.04 + (0.76 + 0.23) * Math.sin(ang);
    extradosShape.lineTo(dz, vy);
  }
  extradosShape.closePath();
  const extGeo = new THREE.ExtrudeGeometry(extradosShape, { depth: 0.16, bevelEnabled: false, curveSegments: 1 });
  extGeo.translate(0, 0, -0.08);
  extGeo.rotateY(-Math.PI * 0.5);
  extGeo.translate(xSide + sideSign * 0.03, 0, BRIDGE_Z0);
  extGeo.computeVertexNormals();
  col.add('marbleTrim', extGeo);

  // 15 Individual Rusticated Radial Wedge Voussoirs (Venetian bugnato alternating projection & recessed shadow joints)
  const vCount = 15;
  const aMin = 0.10;
  const aMax = Math.PI - 0.10;
  const stepA = (aMax - aMin) / vCount;
  const gapA = 0.015;
  for (let k = 0; k < vCount; k++) {
    if (k === 7) continue; // central crown occupied by the grand sculpted Baroque keystone
    const a0 = aMin + k * stepA + gapA;
    const a1 = aMin + (k + 1) * stepA - gapA;
    const proud = k % 2 === 0;
    const rOut = proud ? 0.245 : 0.195;
    const thickX = proud ? 0.26 : 0.20;
    const vShape = new THREE.Shape();
    vShape.moveTo(Math.cos(a0) * (VAULT_HALF_SPAN - 0.025), -0.04 + 0.745 * Math.sin(a0));
    vShape.lineTo(Math.cos(a0) * (VAULT_HALF_SPAN + rOut), -0.04 + (0.76 + rOut) * Math.sin(a0));
    const aMid = (a0 + a1) * 0.5;
    vShape.lineTo(Math.cos(aMid) * (VAULT_HALF_SPAN + rOut + 0.008), -0.04 + (0.76 + rOut + 0.008) * Math.sin(aMid));
    vShape.lineTo(Math.cos(a1) * (VAULT_HALF_SPAN + rOut), -0.04 + (0.76 + rOut) * Math.sin(a1));
    vShape.lineTo(Math.cos(a1) * (VAULT_HALF_SPAN - 0.025), -0.04 + 0.745 * Math.sin(a1));
    vShape.closePath();

    const vg = new THREE.ExtrudeGeometry(vShape, { depth: thickX, bevelEnabled: false, curveSegments: 1 });
    vg.translate(0, 0, -thickX * 0.5);
    vg.rotateY(-Math.PI * 0.5);
    vg.translate(xSide + sideSign * (proud ? 0.055 : 0.028), 0, BRIDGE_Z0);
    vg.computeVertexNormals();
    col.add(proud ? 'marbleTrim' : 'limestone', vg);
  }

  // Grand Sculpted Tapered Venetian Baroque Central Keystone (中央锁石) locking vault crown into cornice
  const ksShape = new THREE.Shape();
  ksShape.moveTo(-0.18, 0.67);
  ksShape.lineTo(-0.29, 1.07);
  ksShape.lineTo(0.29, 1.07);
  ksShape.lineTo(0.18, 0.67);
  ksShape.closePath();
  const ksGeo = new THREE.ExtrudeGeometry(ksShape, { depth: 0.30, bevelEnabled: false, curveSegments: 1 });
  ksGeo.translate(0, 0, -0.15);
  ksGeo.rotateY(-Math.PI * 0.5);
  ksGeo.translate(xSide + sideSign * 0.11, 0, BRIDGE_Z0);
  ksGeo.computeVertexNormals();
  col.add('marbleTrim', ksGeo);

  // Carved keystone scroll console shoulders, stepped crown abacus & gilded St. Mark floral rosette crest
  col.addBox('limestone', xSide + sideSign * 0.07, 0.87, BRIDGE_Z0, 0.22, 0.26, 0.60);
  col.addBox('marbleTrim', xSide + sideSign * 0.17, 1.07, BRIDGE_Z0, 0.28, 0.11, 0.66);
  col.addBox('gildedBronze', xSide + sideSign * 0.19, 1.00, BRIDGE_Z0, 0.24, 0.036, 0.56);
  col.addTorus('gildedBronze', xSide + sideSign * 0.26, 0.87, BRIDGE_Z0, 0.145, 0.032, 6, 14, Math.PI * 0.5, 0, 0);
  col.addTorus('gildedBronze', xSide + sideSign * 0.25, 0.87, BRIDGE_Z0, 0.082, 0.020, 5, 10, Math.PI * 0.5, 0, 0);
  col.addSphere('gildedBronze', xSide + sideSign * 0.27, 0.87, BRIDGE_Z0, 0.064, 0.064, 0.048, 8, 6);

  // Flanking Venetian Spandrel Carved Marble Ring Medallions with Gilded Rosette Bosses
  for (const dz of [-3.15, 3.15]) {
    col.addTorus('marbleTrim', xSide + sideSign * 0.04, 0.55, BRIDGE_Z0 + dz, 0.20, 0.042, 6, 14, Math.PI * 0.5, 0, 0);
    col.addSphere('gildedBronze', xSide + sideSign * 0.06, 0.55, BRIDGE_Z0 + dz, 0.068, 0.068, 0.044, 8, 6);
  }
}

// Sculpted stone transverse barrel-vault soffit ribs curving beneath the open Venetian arch
function addBridgeVaultCofferRibs(col) {
  const ribXs = [-4.45, -2.22, 0.0, 2.22, 4.45];
  const segs = 22;
  const shape = new THREE.Shape();
  for (let i = 0; i <= segs; i++) {
    const ang = (i / segs) * Math.PI;
    const dz = Math.cos(ang) * (VAULT_HALF_SPAN + 0.02);
    const vy = -0.04 + 0.78 * Math.sin(ang);
    if (i === 0) shape.moveTo(dz, vy);
    else shape.lineTo(dz, vy);
  }
  for (let i = segs; i >= 0; i--) {
    const ang = (i / segs) * Math.PI;
    const dz = Math.cos(ang) * (VAULT_HALF_SPAN - 0.04);
    const vy = -0.04 + 0.725 * Math.sin(ang);
    shape.lineTo(dz, vy);
  }
  shape.closePath();

  for (const rx of ribXs) {
    const ribW = Math.abs(rx) > 4.0 ? 0.22 : 0.16;
    const g = new THREE.ExtrudeGeometry(shape, { depth: ribW, bevelEnabled: false, curveSegments: 1 });
    g.translate(0, 0, -ribW * 0.5);
    g.rotateY(-Math.PI * 0.5);
    g.translate(rx, 0, BRIDGE_Z0);
    g.computeVertexNormals();
    col.add('marbleTrim', g);
  }
}

// Inject gentle warm golden water-wave caustic bounce onto the downward-facing Venetian bridge vault soffit
function injectBridgeVaultCaustics(mat, moatU) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = moatU.uTime;
    shader.uniforms.uWindowTint = moatU.uWindowTint;
    shader.uniforms.uWindowGain = moatU.uWindowGain;
    shader.uniforms.uBridgeWaveGlow = moatU.uBridgeWaveGlow;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vVaultW;
varying vec3 vVaultN;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vVaultW = (modelMatrix * vec4(transformed, 1.0)).xyz;
vVaultN = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uTime;
uniform vec3 uWindowTint;
uniform float uWindowGain;
uniform float uBridgeWaveGlow;
varying vec3 vVaultW;
varying vec3 vVaultN;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float vDown = smoothstep(-0.08, -0.58, vVaultN.y);
float vSpanX = 1.0 - smoothstep(4.55, 5.15, abs(vVaultW.x));
float vSpanZ = 1.0 - smoothstep(3.55, 4.25, abs(vVaultW.z - 40.5));
float vLowY = 1.0 - smoothstep(0.76, 1.08, vVaultW.y);
float vMask = vDown * vSpanX * vSpanZ * vLowY;
if (vMask > 0.002) {
  float cWave1 = 0.5 + 0.5 * sin(vVaultW.x * 2.8 + vVaultW.z * 2.1 - uTime * 2.1);
  float cWave2 = 0.5 + 0.5 * cos(vVaultW.x * 4.3 - vVaultW.z * 3.4 + uTime * 2.7);
  float cCaustic = 0.48 + 0.52 * (cWave1 * 0.62 + cWave2 * 0.38);
  vec3 vCoolFill = vec3(0.012, 0.028, 0.062) * vMask;
  vec3 vWarmCaustic = uWindowTint * vec3(1.0, 0.78, 0.42) * cCaustic * (0.19 + 0.38 * uBridgeWaveGlow) * uWindowGain * vMask;
  totalEmissiveRadiance = clamp(totalEmissiveRadiance + vCoolFill + vWarmCaustic, 0.0, 2.08);
}`);
  };
  mat.customProgramCacheKey = () => `moat-vault-caustics-${mat.name || 'stone'}-v14`;
}

// Sculpted gilded-bronze Imperial Winged Lion (Venetian St. Mark crest finial seated proudly on pedestal plinth)
function addImperialWingedLion(col, x, yBase, z, yaw = 0, scale = 1.0) {
  const rootM = makeMatrix(x, yBase, z, yaw, 0, 0, scale, scale, scale);
  const put = (key, rawGeo, localM) => {
    const m = rootM.clone().multiply(localM);
    col.add(key, rawGeo, m, false);
  };

  // Stepped bronze heraldic base plinth
  put('gildedBronze', new THREE.BoxGeometry(0.66, 0.09, 0.82), makeMatrix(0, 0.045, 0));
  put('gildedBronze', new THREE.BoxGeometry(0.56, 0.07, 0.72), makeMatrix(0, 0.115, 0));

  // Seated lion haunches & arched muscular torso (facing +Z in local space)
  put('gildedBronze', new THREE.SphereGeometry(0.22, 10, 7), makeMatrix(0, 0.30, -0.14, 0, 0, 0, 0.92, 0.96, 1.15));
  put('gildedBronze', new THREE.SphereGeometry(0.21, 10, 7), makeMatrix(0, 0.48, 0.02, 0, -0.35, 0, 0.96, 1.12, 1.08));
  // Proud chest & sculpted radial mane ruff
  put('gildedBronze', new THREE.SphereGeometry(0.20, 10, 7), makeMatrix(0, 0.64, 0.12, 0, 0, 0, 1.05, 1.05, 0.98));
  put('gildedBronze', new THREE.TorusGeometry(0.16, 0.062, 6, 10), makeMatrix(0, 0.67, 0.15, 0, 0.25, 0));
  // Noble sculpted lion head, brow, muzzle & miniature Imperial crown
  put('gildedBronze', new THREE.SphereGeometry(0.135, 10, 7), makeMatrix(0, 0.76, 0.21, 0, 0, 0, 0.96, 0.98, 1.06));
  put('gildedBronze', new THREE.BoxGeometry(0.12, 0.095, 0.13), makeMatrix(0, 0.73, 0.31, 0, 0.10, 0));
  put('gildedBronze', new THREE.CylinderGeometry(0.088, 0.068, 0.08, 8), makeMatrix(0, 0.89, 0.20));
  put('gildedBronze', new THREE.SphereGeometry(0.032, 7, 5), makeMatrix(0, 0.95, 0.20));

  // Forelegs planted firmly & heraldic imperial shield medallion held between paws
  for (const s of [-1, 1]) {
    put('gildedBronze', new THREE.CylinderGeometry(0.052, 0.044, 0.42, 8), makeMatrix(s * 0.125, 0.36, 0.18, 0, 0.16, s * 0.06));
    put('gildedBronze', new THREE.SphereGeometry(0.056, 7, 5), makeMatrix(s * 0.13, 0.18, 0.27, 0, 0, 0, 1.0, 0.68, 1.35));
    // Rear tucked hind paws
    put('gildedBronze', new THREE.SphereGeometry(0.062, 7, 5), makeMatrix(s * 0.16, 0.19, -0.05, 0, 0, 0, 0.92, 0.68, 1.35));
  }
  // Heraldic crest shield resting between the paws
  put('gildedBronze', new THREE.CylinderGeometry(0.13, 0.11, 0.048, 8), makeMatrix(0, 0.36, 0.30, 0, Math.PI * 0.5 - 0.18, 0));
  put('gildedBronze', new THREE.SphereGeometry(0.055, 7, 5), makeMatrix(0, 0.36, 0.33, 0, 0, 0, 1.0, 1.0, 0.55));

  // Sweeping S-curved sculpted tail curling over the rear haunch
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.24, -0.32),
    new THREE.Vector3(0.09, 0.38, -0.38),
    new THREE.Vector3(0.05, 0.54, -0.30),
    new THREE.Vector3(0, 0.59, -0.21),
  ]);
  put('gildedBronze', new THREE.TubeGeometry(tailCurve, 10, 0.026, 6, false), makeMatrix(0, 0, 0));
  put('gildedBronze', new THREE.SphereGeometry(0.044, 7, 5), makeMatrix(0, 0.59, -0.20));

  // Pair of sweeping sculpted Venetian St. Mark feathered wings arcing dramatically upward & backward!
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.bezierCurveTo(-0.08, 0.22, -0.30, 0.48, -0.52, 0.64);
  wingShape.bezierCurveTo(-0.46, 0.44, -0.40, 0.34, -0.45, 0.28);
  wingShape.bezierCurveTo(-0.36, 0.20, -0.32, 0.14, -0.34, 0.08);
  wingShape.bezierCurveTo(-0.22, 0.04, -0.10, -0.02, 0, 0);
  wingShape.closePath();

  for (const s of [-1, 1]) {
    const wg = new THREE.ExtrudeGeometry(wingShape, { depth: 0.036, bevelEnabled: false, curveSegments: 8 });
    wg.translate(0, 0, -0.018);
    // Orient wing silhouette along -Z / +Y with graceful outward dihedral splay
    wg.rotateY(Math.PI * 0.5);
    const wingM = makeMatrix(s * 0.14, 0.55, 0.01, s * 0.34, -0.08, -s * 0.28);
    put('gildedBronze', wg, wingM);
  }
}

// Tall Parisian / St. Petersburg Wrought-Iron 3-Globe Warm Bridge Candelabrum (yBase = 1.76 -> top ~ 4.34m)
function addBridgeCandelabrum(col, globeCoords, x, yBase, z, yaw = 0, phaseOffset = 0) {
  const rootM = makeMatrix(x, yBase, z, yaw);
  const put = (key, rawGeo, localM) => {
    col.add(key, rawGeo, rootM.clone().multiply(localM), false);
  };
  const worldPt = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyMatrix4(rootM);

  // Slender Parisian cast-iron plinth & acanthus base (0.68x column radius for refined silhouette)
  const R_POST = 0.68;
  const baseProfile = [
    [0.24 * R_POST, 0.0], [0.22 * R_POST, 0.08], [0.16 * R_POST, 0.16], [0.19 * R_POST, 0.24],
    [0.12 * R_POST, 0.36], [0.095 * R_POST, 0.48], [0.082 * R_POST, 0.52],
  ];
  put('wroughtIron', new THREE.LatheGeometry(baseProfile.map(([r, y]) => new THREE.Vector2(r, y)), 12), makeMatrix(0, 0, 0));
  put('gildedBronze', new THREE.TorusGeometry(0.145 * R_POST, 0.015, 6, 12), makeMatrix(0, 0.24, 0, 0, Math.PI * 0.5, 0));
  put('gildedBronze', new THREE.TorusGeometry(0.092 * R_POST, 0.013, 6, 12), makeMatrix(0, 0.50, 0, 0, Math.PI * 0.5, 0));

  // Tall slender tapered fluted wrought-iron column shaft (local y = 0.50 .. 2.02)
  put('wroughtIron', new THREE.CylinderGeometry(0.052 * R_POST, 0.078 * R_POST, 1.54, 10), makeMatrix(0, 1.27, 0));
  put('gildedBronze', new THREE.TorusGeometry(0.076 * R_POST, 0.011, 6, 10), makeMatrix(0, 1.18, 0, 0, Math.PI * 0.5, 0));
  put('gildedBronze', new THREE.TorusGeometry(0.068 * R_POST, 0.012, 6, 10), makeMatrix(0, 1.88, 0, 0, Math.PI * 0.5, 0));

  // Central crowning capital & opal globe cradle (local y = 2.02 .. 2.58 -> world y ~ 4.34)
  put('wroughtIron', new THREE.CylinderGeometry(0.115 * 0.78, 0.062 * R_POST, 0.16, 10), makeMatrix(0, 2.06, 0));
  put('gildedBronze', new THREE.TorusGeometry(0.122 * 0.78, 0.012, 6, 12), makeMatrix(0, 2.13, 0, 0, Math.PI * 0.5, 0));
  put('lanternGlobes', new THREE.SphereGeometry(0.20, 12, 9), makeMatrix(0, 2.31, 0, 0, 0, 0, 1.0, 1.10, 1.0));
  put('wroughtIron', new THREE.CylinderGeometry(0.026, 0.105, 0.085, 10), makeMatrix(0, 2.52, 0));
  put('gildedBronze', new THREE.CylinderGeometry(0.008, 0.026, 0.14, 8), makeMatrix(0, 2.62, 0));
  globeCoords.push({ pos: worldPt(0, 2.31, 0), size: 0.92, phase: phaseOffset });

  // Twin sweeping baroque S-scrolled wrought-iron side arms holding flanking warm opal globes!
  for (const s of [-1, 1]) {
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.036, 1.66, 0),
      new THREE.Vector3(s * 0.23, 1.58, 0),
      new THREE.Vector3(s * 0.43, 1.72, 0),
      new THREE.Vector3(s * 0.52, 1.86, 0),
    ]);
    put('wroughtIron', new THREE.TubeGeometry(armCurve, 12, 0.016, 6, false), makeMatrix(0, 0, 0));

    // Delicate baroque decorative scroll volute brace beneath each arm
    const scrollCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.042, 1.38, 0),
      new THREE.Vector3(s * 0.25, 1.44, 0),
      new THREE.Vector3(s * 0.33, 1.56, 0),
      new THREE.Vector3(s * 0.27, 1.63, 0),
    ]);
    put('gildedBronze', new THREE.TubeGeometry(scrollCurve, 10, 0.010, 5, false), makeMatrix(0, 0, 0));

    // Side globe cup, glowing frosted opal sphere & gilded spire cap
    put('wroughtIron', new THREE.CylinderGeometry(0.095 * 0.80, 0.052 * R_POST, 0.11, 10), makeMatrix(s * 0.52, 1.89, 0));
    put('gildedBronze', new THREE.TorusGeometry(0.10 * 0.80, 0.010, 5, 10), makeMatrix(s * 0.52, 1.94, 0, 0, Math.PI * 0.5, 0));
    put('lanternGlobes', new THREE.SphereGeometry(0.165, 11, 8), makeMatrix(s * 0.52, 2.10, 0, 0, 0, 0, 1.0, 1.08, 1.0));
    put('wroughtIron', new THREE.CylinderGeometry(0.020, 0.080, 0.068, 8), makeMatrix(s * 0.52, 2.27, 0));
    put('gildedBronze', new THREE.CylinderGeometry(0.007, 0.020, 0.11, 6), makeMatrix(s * 0.52, 2.35, 0));
    globeCoords.push({ pos: worldPt(s * 0.52, 2.10, 0), size: 0.74, phase: phaseOffset + (s > 0 ? 1.4 : 2.8) });
  }
}

// ---------------------------------------------------------------- Custom Frozen Starlight Canal Ice Mesh (1 draw call)
function buildFrozenMoatIce(moatU) {
  const segA = 96;
  const segR = 10;
  const rInner = MOAT_R_IN - 0.18;
  const rOuter = MOAT_R_OUT + 0.18;
  const angSpan = MOAT_MAX_ANG + 0.6 * DEG;

  const positions = [];
  const uvs = []; // u = radial 0..1 across canal width, v = angular -1..+1
  const indices = [];

  for (let ir = 0; ir <= segR; ir++) {
    const u = ir / segR;
    const r = mix(rInner, rOuter, u);
    for (let ia = 0; ia <= segA; ia++) {
      const f = ia / segA;
      const ang = mix(-angSpan, angSpan, f);
      const x = Math.sin(ang) * r;
      const z = Math.cos(ang) * r;
      positions.push(x, MOAT_WATER_Y, z);
      uvs.push(u, f * 2.0 - 1.0);
    }
  }
  const stride = segA + 1;
  for (let ir = 0; ir < segR; ir++) {
    for (let ia = 0; ia < segA; ia++) {
      const a = ir * stride + ia;
      const b = a + 1;
      const c = a + stride + 1;
      const d = a + stride;
      // Upward +Y normal winding
      indices.push(a, d, c, a, c, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    uniforms: moatU,
    vertexShader: /* glsl */`
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPos, 1.0);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform vec3 uMoonDir, uIceTint, uIceReflTint, uSky, uSkyHor, uMtnSnow, uWindowTint;
      uniform float uTime, uWindowGain, uMoonHalo;
      uniform sampler2D uReflTex;
      uniform mat4 uReflMat;
      uniform vec2 uReflTexel, uGondolaPos, uGondolaDir;
      uniform float uReflValid, uGondolaSpeed;
      uniform float uCanalWaveAge, uCanalWaveAmp, uBridgeWaveGlow;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      // The rink pass already projects world coordinates. Its reflected camera reverses X.
      // Dual-layer slow scrolling ripple UV perturbation, soft 5-tap blur, distance falloff & 0.82x desaturation
      // keep reflections liquid and atmospheric instead of sharp sticker cutouts.
      vec4 canalMirror(vec2 slope, vec2 p, float dist) {
        if (uReflValid < 0.5) return vec4(0.0);
        vec4 projected = uReflMat * vec4(vWorldPos, 1.0);
        if (projected.w <= 1e-5) return vec4(0.0);
        vec2 uv = projected.xy / projected.w;
        float rWave1 = vnoise(p * 1.15 + vec2(uTime * 0.24, -uTime * 0.18)) * 2.0 - 1.0;
        float rWave2 = vnoise(p * 2.85 + vec2(-uTime * 0.31, uTime * 0.22) + vec2(4.7, -3.1)) * 2.0 - 1.0;
        float rWave3 = vnoise(p * 1.65 + vec2(-uTime * 0.19, -uTime * 0.27) + vec2(-2.9, 5.3)) * 2.0 - 1.0;
        float rippleAmp = 0.0035 * (0.28 + 0.72 * invSmooth(8.0, 52.0, dist));
        vec2 rippleUv = vec2(rWave1 * 0.68 + rWave2 * 0.32, rWave3 * 0.62 + rWave2 * 0.38) * rippleAmp;
        vec3 screenSlope = mat3(viewMatrix) * vec3(slope.x, 0.0, slope.y);
        uv += rippleUv + vec2(-screenSlope.x, screenSlope.z) * vec2(22.0, 38.0) * uReflTexel;
        vec2 margin = min(uv, 1.0 - uv) / uReflTexel;
        float coverage = smoothstep(2.0, 16.0, min(margin.x, margin.y));
        if (coverage <= 0.0) return vec4(0.0);
        // Soft 5-tap anisotropic water blur (vertical ripple stretch + subtle horizontal diffusion)
        float blurGrow = 1.0 + 1.15 * smoothstep(10.0, 48.0, dist);
        vec2 dx = vec2(uReflTexel.x * 1.15 * blurGrow, 0.0);
        vec2 dy = vec2(0.0, uReflTexel.y * 2.15 * blurGrow);
        vec3 radiance = texture2D(uReflTex, uv).rgb * 0.36
          + (texture2D(uReflTex, uv - dy).rgb + texture2D(uReflTex, uv + dy).rgb) * 0.20
          + (texture2D(uReflTex, uv - dx).rgb + texture2D(uReflTex, uv + dx).rgb) * 0.12;
        // Soften reflection saturation (~0.82x) and apply smooth distance attenuation
        float luma = dot(radiance, vec3(0.2126, 0.7152, 0.0722));
        radiance = mix(vec3(luma), radiance, 0.82);
        float distAtten = 0.40 + 0.60 * invSmooth(14.0, 58.0, dist);
        radiance *= distAtten * 0.88;
        return vec4(radiance, coverage * distAtten);
      }

      void main() {
        vec3 V = safeNormalize3(cameraPosition - vWorldPos);
        vec2 p = vWorldPos.xz;
        float dist = length(cameraPosition - vWorldPos);
        float bankEdge = min(vUv.x, 1.0 - vUv.x);
        float endEdge = 1.0 - abs(vUv.y);
        float n1 = vnoise(p * 0.42);
        float n2 = vnoise(p * 1.45);
        float n3 = vnoise(p * 4.2 + vec2(3.7, -2.1));
        float iceNoise = n2 + 0.5 * n3 - 0.75;
        float frozen = smoothstep(2.45, 3.75, abs(length(vWorldPos.xz) - 40.5) + iceNoise * 0.35);
        float liquid = 1.0 - frozen;

        // Two travelling wave gradients in metres. Fade the fine octave at grazing angles.
        vec2 swell = vec2(0.8, 0.6);
        vec2 chop = vec2(-0.28, 0.96);
        float footprint = max(length(dFdx(p)), length(dFdy(p)));
        vec2 slope = swell * (0.020 * cos(dot(p, swell) * 4.2 + n1 * 2.4 - uTime * 1.45))
                   + chop * (0.012 * cos(dot(p, chop) * 8.4 + n2 * 1.7 + uTime * 2.05))
                          * invSmooth(0.08, 0.42, footprint);

        // Boat-local coordinates stay level even as the hull rocks. Positive aft is astern.
        vec2 offsetXZ = p - uGondolaPos;
        vec2 acrossDir = vec2(uGondolaDir.y, -uGondolaDir.x);
        float beam = dot(offsetXZ, acrossDir);
        float aft = -dot(offsetXZ, uGondolaDir);
        float hullAO = invSmooth(0.54, 1.26, length(vec2(beam / 0.73, aft / 2.45)));
        float wakeWidth = 0.47 + 0.35 * max(aft - 1.35, 0.0);
        float wakeSide = abs(beam) - wakeWidth;
        float trail = uGondolaSpeed * smoothstep(-2.3, 0.1, aft)
                    * invSmooth(1.8, 3.0 + 4.0 * uGondolaSpeed, aft)
                    * invSmooth(0.05, 0.64, abs(wakeSide)) * invSmooth(0.08, 0.30, footprint);
        float crest = cos(13.0 * wakeSide + aft * 2.2 - uTime * 3.8);
        slope += (acrossDir * sign(beam) + uGondolaDir * 0.35) * (0.039 * trail * crest);
        vec2 iceSlope = vec2(n2 - 0.5, n3 - 0.5) * 0.052;
        vec2 gradientXZ = mix(slope, iceSlope, frozen);
        vec3 N = safeNormalize3(vec3(gradientXZ.x, 1.0, gradientXZ.y));
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        // True Schlick Fresnel on open liquid water (deep sapphire up close, soft painterly reflection afar)
        float waterFres = 0.04 + 0.96 * safePow(1.0 - ndv, 5.0);
        float iceFres = 0.18 + 0.68 * safePow(1.0 - ndv, 4.2);
        float fres = mix(waterFres, iceFres, frozen);

        // Deep dark glossy glacial midnight-sapphire ice with delicate fine subsurface crystal stress cracks
        float fissures = 0.0;
        if (frozen > 0.0) {
          vec2 parallax = p - V.xz * (0.24 / max(V.y, 0.22));
          float crackA = 1.0 - abs(vnoise(parallax * 0.72 + vec2(n1 * 0.75, -n2 * 0.65)) * 2.0 - 1.0);
          float crackB = 1.0 - abs(vnoise(parallax * 1.95 + vec2(-2.3, 4.1)) * 2.0 - 1.0);
          float crackPatch = smoothstep(0.32, 0.78, vnoise(p * 0.24 + vec2(1.9, -3.4)));
          fissures = (safePow(crackA, 26.0) * 0.34 + safePow(crackB, 34.0) * 0.22) * (0.35 + 0.65 * crackPatch);
        }

        // Crisp narrow snow-drifted hoarfrost rim hugging ONLY the inner/outer limestone canal walls
        float bankNoise = vnoise(p * 1.15) * 0.65 + vnoise(p * 3.1) * 0.35;
        float bankFrost = invSmooth(0.004, 0.072 + 0.044 * bankNoise, bankEdge)
                        + invSmooth(0.004, 0.048 + 0.028 * bankNoise, endEdge) * 0.85;
        float shoreFrost = 0.24 + 0.22 * n1 + 0.13 * n2;
        float frostMask = frozen * clamp(bankFrost * 0.82 + shoreFrost, 0.0, 0.94);

        // Analytic bridge shadow & ambient occlusion directly underneath the Venetian marble span
        float underBridgeX = invSmooth(4.45, 5.45, abs(p.x));
        float underBridgeZ = smoothstep(35.3, 36.8, p.y) * invSmooth(44.2, 45.7, p.y);
        float bridgeShadow = underBridgeX * underBridgeZ;
        // Pier contact shadows right at the water-line springings (z ~ 36.65 & 44.35)
        float pierAO = underBridgeX * (
          invSmooth(0.15, 1.05, abs(p.y - 36.65)) + invSmooth(0.15, 1.05, abs(p.y - 44.35))
        );
        float occ = clamp(bridgeShadow * 0.58 + pierAO * 0.44, 0.0, 0.80);

        // Rich velvety dark midnight-sapphire / glacial indigo base harmonized with the mirror skating rink
        vec3 deepSapphire = uIceTint * 0.82 + vec3(0.002, 0.006, 0.018);
        vec3 glacialMid   = mix(deepSapphire, uIceTint * 1.42 + vec3(0.006, 0.016, 0.044), 0.26 + 0.24 * n1);
        vec3 skyReflCol   = mix(uSkyHor * 0.48 + vec3(0.006, 0.014, 0.034), uSky * 1.15 + vec3(0.004, 0.010, 0.028), smoothstep(0.0, 0.65, ndv));
        vec4 mirrorTex = vec4(0.0);
        if (liquid > 0.0) mirrorTex = canalMirror(slope, p, dist);
        float mirrorWeight = liquid * mirrorTex.a;
        vec3 reflected = mix(skyReflCol, mirrorTex.rgb, mirrorWeight) * uIceReflTint;
        vec3 col = mix(mix(deepSapphire, glacialMid, frozen), reflected, fres * (1.0 - frostMask * 0.72));

        // Subtle fine subsurface glacial stress cracks (dark-glass depth, zero swimming-pool caustics!)
        col += (vec3(0.045, 0.092, 0.185) + uMtnSnow * 0.14) * frozen * fissures * (1.0 - frostMask * 0.55) * (1.0 - occ * 0.55);

        // Crisp moonlit silver-sapphire specular sheen gliding across the dark frozen canal
        vec3 hMoon = safeNormalize3(V + uMoonDir);
        float moonTight = safePow(max(dot(N, hMoon), 0.0), mix(128.0, 26.0, frostMask));
        float moonBroad = safePow(max(dot(N, hMoon), 0.0), 22.0);
        vec3 moonCol = mix(vec3(0.56, 0.72, 0.98), vec3(0.96, 0.90, 0.78), 0.22);
        col += moonCol * (moonTight * 0.56 + moonBroad * 0.075) * clamp(uMoonHalo, 0.35, 1.20) * (1.0 - occ * 0.78);

        // Jewel-like warm golden reflections of the 4 Venetian bridge 3-globe candelabras on dark sapphire ice!
        vec3 lanternRefl = vec3(0.0);
        for (int i = 0; i < 4; i++) {
          float sx = (i == 0 || i == 2) ? -5.0 : 5.0;
          float sz = (i < 2) ? 35.4 : 45.6;
          vec3 lPos = vec3(sx, 3.85, sz);
          vec3 toL = lPos - vWorldPos;
          float dXZ = length(toL.xz);
          vec3 L = safeNormalize3(toL);
          vec3 H = safeNormalize3(V + L);
          float spec = safePow(max(dot(N, H), 0.0), mix(44.0, 12.0, frostMask));
          float shimmer = 0.88 + 0.12 * sin(uTime * 2.2 + float(i) * 1.7 + n2 * 5.0);
          float atten = 1.0 / (1.0 + dXZ * dXZ * 0.056);
          float glowPool = 1.0 / (1.0 + dXZ * dXZ * 0.14);
          lanternRefl += uWindowTint * ((spec * (0.42 + 0.88 * fres) * atten) + glowPool * 0.11) * shimmer;
        }
        // Subtle warm golden light reflecting off the underside of the open Venetian stone vault
        float vaultDist = length(p - vec2(0.0, 40.5));
        float vaultBounce = invSmooth(1.0, 5.6, vaultDist) * (0.12 + 0.28 * fres);
        float vaultRipple = 0.72 + 0.28 * sin(p.x * 2.6 + p.y * 2.4 - uTime * 2.3) * cos(p.x * 4.1 - uTime * 1.7);
        lanternRefl += uWindowTint * vec3(1.0, 0.78, 0.44) * vaultBounce * vaultRipple;

        // Distant soft golden reflection shimmer of the illuminated Imperial Palace & Christmas Tree across the canal
        vec3 palL = safeNormalize3(vec3(clamp(p.x * 0.45, -14.0, 14.0), 8.5, -18.0) - vWorldPos);
        float palSpec = safePow(max(dot(N, safeNormalize3(V + palL)), 0.0), mix(24.0, 10.0, frostMask));
        float palMask = invSmooth(22.0, 46.0, abs(p.x)) * (1.0 - occ * 0.65);
        lanternRefl += uWindowTint * palSpec * (0.08 + 0.24 * fres) * palMask;

        col += lanternRefl * uWindowGain * (1.0 - frostMask * 0.45) * (1.0 - 0.87 * mirrorWeight);
        col += uWindowTint * uWindowGain * liquid * trail * smoothstep(0.20, 1.0, crest) * 0.054;
        col *= 1.0 - 0.26 * hullAO * liquid;

        // Subtle moonlit snow-rim frost ledge along the limestone canal embankments
        float snowLit = 0.36 + 0.64 * max(0.0, dot(N, uMoonDir));
        vec3 frostCol = (vec3(0.016, 0.026, 0.054) + uMtnSnow * 0.36 * snowLit) * (0.86 + 0.16 * n3)
                      + lanternRefl * 0.22 * uWindowGain;
        col = mix(col, frostCol, frostMask * 0.76);

        // Delicate high-frequency ice-crystal micro-glint (no coarse blotches on close-up views!)
        float microCell = hash21(floor(p * 26.0));
        float glint = smoothstep(0.992, 0.9995, microCell) * (0.65 + 0.35 * sin(uTime * 2.4 + microCell * 90.0))
                    * invSmooth(8.0, 62.0, dist);
        col += (vec3(0.64, 0.80, 1.0) + uWindowTint * 0.45) * frozen * glint * 0.38;

        // Apply bridge vault occlusion cleanly, preserving subtle warm arch-vault reflection & canal-wave golden ripples!
        col *= (1.0 - occ * 0.64);
        float archPoolX = invSmooth(4.65, 6.2, abs(p.x));
        float archPoolZ = invSmooth(2.4, 4.3, abs(p.y - 40.5));
        float archZone = archPoolX * archPoolZ * (1.0 - pierAO * 0.75);
        float archShimmer = 0.66 + 0.34 * sin(p.x * 2.9 - uTime * 2.6 + n2 * 4.2) * cos(p.y * 3.1 + uTime * 1.9);
        col += uWindowTint * vec3(1.0, 0.80, 0.44) * archZone * archShimmer * (0.045 + 0.24 * uBridgeWaveGlow) * uWindowGain * (1.0 - frostMask * 0.65);

        // Gondola-to-West-Lotus 5.0s golden starlight canal wave sweeping gently along the crescent water
        if (uCanalWaveAmp > 0.002) {
          float canalAng = atan(p.x, p.y); // East gondola ~+0.62 -> Bridge 0.0 -> West lotuses -0.31..-1.04
          float waveHead = mix(0.68, -1.16, smoothstep(0.18, 4.10, uCanalWaveAge));
          float radialCenter = invSmooth(2.2, 4.0, abs(length(p) - 40.5));
          float leadBand = exp(-pow((canalAng - waveHead) / 0.18, 2.0));
          float wakeTrail = smoothstep(waveHead - 0.14, waveHead + 0.12, canalAng)
                          * (1.0 - smoothstep(waveHead + 0.28, waveHead + 0.96, canalAng)) * 0.46;
          float cRipple = 0.55 + 0.45 * cos((canalAng - waveHead) * 34.0 - uTime * 4.5 + n2 * 3.0);
          float cEnergy = (leadBand + wakeTrail) * radialCenter * cRipple * uCanalWaveAmp * (1.0 - frostMask * 0.55);
          col += uWindowTint * vec3(1.0, 0.84, 0.48) * cEnergy * 0.34 * uWindowGain;
        }

        col = applyFog(col, dist);
        gl_FragColor = vec4(clamp(col, 0.0, 2.1484375), 1.0);
      }`,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Moat_frozenIce';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

// ---------------------------------------------------------------- Delicate Rising Cold Winter River Mist Wisps (1 draw call)
function buildRiverMist(moatU) {
  // Two graceful curved vertical mist ribbons meandering along the frozen moat crescent,
  // smoothly fading to zero at bottom, top, ends, grazing angles, and around the bridge stone walls!
  const buildMistRibbon = (rBase, yMin, yMax, segA, phaseTag) => {
    const positions = [];
    const meta = []; // [uAlong 0..1, vHeight 0..1, phaseTag]
    const indices = [];
    const angMax = MOAT_MAX_ANG - 3.5 * DEG;

    for (let ia = 0; ia <= segA; ia++) {
      const f = ia / segA;
      const ang = mix(-angMax, angMax, f);
      // Organic sinuous meander across the canal width
      const r = rBase + Math.sin(ang * 5.0 + phaseTag * 2.3) * 0.75;
      const x = Math.sin(ang) * r;
      const z = Math.cos(ang) * r;
      for (let iy = 0; iy <= 4; iy++) {
        const vh = iy / 4;
        positions.push(x, mix(yMin, yMax, vh), z);
        meta.push(f, vh, phaseTag);
      }
    }
    const colStride = 5;
    for (let ia = 0; ia < segA; ia++) {
      for (let iy = 0; iy < 4; iy++) {
        const a = ia * colStride + iy;
        const b = (ia + 1) * colStride + iy;
        const c = b + 1;
        const d = a + 1;
        indices.push(a, b, c, a, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('aMeta', new THREE.Float32BufferAttribute(meta, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    const out = g.toNonIndexed();
    g.dispose();
    return out;
  };

  const r1 = buildMistRibbon(38.6, 0.04, 1.38, 64, 0.0);
  const r2 = buildMistRibbon(42.4, 0.04, 1.52, 64, 1.0);
  const merged = mergeGeometries([r1, r2], false);
  r1.dispose();
  r2.dispose();

  const mat = new THREE.ShaderMaterial({
    uniforms: moatU,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec3 aMeta;
      varying vec3 vW, vN, vMeta;
      void main() {
        vW = (modelMatrix * vec4(position, 1.0)).xyz;
        vN = safeNormalize3(mat3(modelMatrix) * normal);
        vMeta = aMeta;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform vec3 uHazeCol, uWindowTint, uMtnSnow;
      uniform float uTime, uWindowGain, uFogDen;
      varying vec3 vW, vN, vMeta;
      void main() {
        vec3 N = safeNormalize3(vN);
        vec3 V = safeNormalize3(cameraPosition - vW);
        float dist = length(cameraPosition - vW);
        // Smooth grazing-angle dissolve kills any ribbon edge artifacts from aerial/oblique angles
        float facing = smoothstep(0.12, 0.56, abs(dot(N, V)));
        float u = vMeta.x;
        float h = vMeta.y;
        float tag = vMeta.z;

        // Soft bell envelope vertically & along canal ends
        float vBell = smoothstep(0.02, 0.28, h) * invSmooth(0.24, 0.98, h);
        float endFade = smoothstep(0.02, 0.14, u) * invSmooth(0.86, 0.98, u);
        // Keep mist lower & wispy where it drifts smoothly beneath the Venetian stone arch (|x| < 5.0)
        float bridgeDuck = mix(1.0, invSmooth(0.32, 0.62, h) * 0.72, invSmooth(4.4, 6.0, abs(vW.x)));

        // Slowly drifting curling winter cold-vapor wisps rising off the frozen canal
        float dir = tag > 0.5 ? -1.0 : 1.0;
        vec2 uv1 = vec2(u * 14.0 + uTime * 0.042 * dir, h * 2.4 - uTime * 0.095);
        vec2 uv2 = vec2(u * 26.0 - uTime * 0.032 * dir + 3.7, h * 4.2 - uTime * 0.13);
        float wisp = vnoise(uv1) * 0.62 + vnoise(uv2) * 0.38;
        wisp = smoothstep(0.30, 0.82, wisp);

        // Cool glacial starlight blue mist kissed with warm golden glow near the Venetian bridge candelabras!
        float nearBridge = invSmooth(3.5, 13.5, abs(vW.x));
        vec3 coolMist = mix(uHazeCol, uMtnSnow * 0.65 + vec3(0.04, 0.08, 0.16), 0.52);
        vec3 warmScatter = uWindowTint * (0.28 * uWindowGain);
        vec3 col = mix(coolMist, coolMist * 0.65 + warmScatter, nearBridge * 0.68);

        float fogK = exp(-dist * uFogDen * 0.35);
        vec3 outCol = col * vBell * endFade * bridgeDuck * wisp * facing * fogK * 0.068;
        if (max(outCol.r, max(outCol.g, outCol.b)) < 0.0004) discard;
        gl_FragColor = vec4(clamp(outCol, 0.0, 1.0), 1.0);
      }`,
  });

  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'Moat_riverMist';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 2;
  return mesh;
}

// ---------------------------------------------------------------- Main Export
export function buildPalaceMoat(scene, palaceTextures = null, opts = {}) {
  const th = THEMES[0];
  const ptex = palaceTextures || {};
  const lmRepX = ptex.limestoneMap?.repeat?.x || 1;
  const lmRepY = ptex.limestoneMap?.repeat?.y || 1;

  const group = new THREE.Group();
  group.name = 'ImperialPalaceMoatAndBridge';

  // Keep the live uniform wrappers so invalidation and camera changes propagate in the same frame.
  const refl = opts?.reflectionUniforms;
  const hasMirror = refl?.uReflTex && refl.uReflMat && refl.uReflTexel && refl.uReflValid;
  const moatU = {
    uReflTex: hasMirror ? refl.uReflTex : { value: null },
    uReflMat: hasMirror ? refl.uReflMat : { value: new THREE.Matrix4() },
    uReflTexel: hasMirror ? refl.uReflTexel : { value: new THREE.Vector2(1 / 640, 1 / 360) },
    uReflValid: hasMirror ? refl.uReflValid : { value: 0 },
    uGondolaPos: { value: new THREE.Vector2() }, // Origin is far outside the canal.
    uGondolaDir: { value: new THREE.Vector2(0, 1) },
    uGondolaSpeed: { value: 0 },
    uCanalWaveAge: { value: 99.0 },
    uCanalWaveAmp: { value: 0.0 },
    uBridgeWaveGlow: { value: 0.0 },
    ...fogUniforms,
    uTime: { value: 0 },
    uPixel: { value: 0.001 },
    uMoonDir: { value: MOON_DIR },
    uIceTint: { value: new THREE.Color(...th.iceTint) },
    uIceReflTint: { value: new THREE.Color(...th.iceReflTint) },
    uSky: { value: new THREE.Color(...th.sky) },
    uSkyHor: { value: new THREE.Color(...th.skyHor) },
    uMtnSnow: { value: new THREE.Color(...th.mtnSnow) },
    uHazeCol: { value: new THREE.Color(...th.hazeCol) },
    uWindowTint: { value: new THREE.Color(...th.windowTint) },
    uWindowGain: { value: th.windowGain },
    uMoonHalo: { value: th.moonHalo },
  };

  // Calibrated PBR material palette matched to Imperial Palace quarry (graceful null-texture fallback!)
  const mats = {
    limestone: new THREE.MeshStandardMaterial({
      color: ptex.limestoneMap ? 0xfff8ef : 0xebdcca,
      map: ptex.limestoneMap || null,
      bumpMap: ptex.limestoneBump || null,
      bumpScale: 0.044,
      roughnessMap: ptex.limestoneRough || null,
      emissive: new THREE.Color(0x4c3620),
      emissiveIntensity: 0.30,
      roughness: ptex.limestoneRough ? 1.0 : 0.78,
      metalness: 0.04,
      envMapIntensity: 0.96,
    }),
    marbleTrim: new THREE.MeshStandardMaterial({
      color: ptex.limestoneMap ? 0xfffef9 : 0xf6efe3,
      map: ptex.limestoneMap || null,
      bumpMap: ptex.limestoneBump || null,
      bumpScale: 0.022,
      roughnessMap: ptex.limestoneRough || null,
      emissive: new THREE.Color(0x5d4730),
      emissiveIntensity: 0.36,
      roughness: ptex.limestoneRough ? 0.84 : 0.60,
      metalness: 0.06,
      envMapIntensity: 1.12,
    }),
    gildedBronze: new THREE.MeshStandardMaterial({
      color: 0xe8be64,
      emissive: new THREE.Color(0x744d16),
      emissiveIntensity: 0.38,
      roughness: 0.28,
      metalness: 0.80,
      envMapIntensity: 1.42,
    }),
    wroughtIron: new THREE.MeshStandardMaterial({
      color: 0x262123,
      emissive: new THREE.Color(0x0f0c10),
      emissiveIntensity: 0.18,
      roughness: 0.42,
      metalness: 0.72,
      envMapIntensity: 1.08,
    }),
    snow: new THREE.MeshStandardMaterial({
      color: 0xe6f0fc,
      emissive: new THREE.Color(0x364d76),
      emissiveIntensity: 0.40,
      roughness: 0.86,
      metalness: 0.02,
    }),
    lanternGlobes: new THREE.MeshStandardMaterial({
      color: 0xffe0a8,
      emissive: new THREE.Color(0xffbe64),
      emissiveIntensity: 1.06,
      roughness: 0.30,
      metalness: 0.02,
    }),
  };

  mats.limestone.name = 'MoatLimestone';
  mats.marbleTrim.name = 'MoatMarbleTrim';
  injectBridgeVaultCaustics(mats.limestone, moatU);
  injectBridgeVaultCaustics(mats.marbleTrim, moatU);

  const col = createCollector(0.26 / lmRepX, 0.26 / lmRepY);
  const globeCoords = [];
  const contactStatic = [];
  const reflParts = [];
  const pushRefl = (rawGeo, hex, matrix = null) => {
    const g = normalizeGeo(rawGeo, false);
    if (matrix) g.applyMatrix4(matrix);
    paintVertexColor(g, hex);
    reflParts.push(g);
  };

  // ============================================================================================
  // 1. FROZEN STARLIGHT CANAL EMBANKMENT COPING WALLS & BASIN HEADWALLS (inner r=36.5, outer r=44.5)
  // ============================================================================================
  {
    // Exact angular gap where the Venetian bridge joins the inner & outer canal arcs cleanly
    const gapInAng = Math.asin(4.78 / MOAT_R_IN);
    const gapOutAng = Math.asin(4.78 / MOAT_R_OUT);

    // Dressed limestone embankment wall cross-section (y = -0.06..0.32)
    const wallProf = [
      [-0.32, -0.06],
      [0.30, -0.06],
      [0.26, 0.31],
      [-0.30, 0.31],
    ];
    // Overhanging beveled marble coping ledge (y = 0.30..0.39)
    const copingProf = [
      [-0.36, 0.30],
      [0.35, 0.30],
      [0.32, 0.39],
      [-0.33, 0.39],
    ];
    // Soft drifted snow ledge hugging the outer rim of the canal coping (y = 0.38..0.48)
    const snowProfIn = [
      [-0.32, 0.38],
      [0.14, 0.38],
      [0.06, 0.47],
      [-0.26, 0.45],
    ];
    const snowProfOut = [
      [-0.14, 0.38],
      [0.32, 0.38],
      [0.26, 0.46],
      [-0.06, 0.47],
    ];

    for (const s of [-1, 1]) {
      const inA0 = s > 0 ? gapInAng : -MOAT_MAX_ANG;
      const inA1 = s > 0 ? MOAT_MAX_ANG : -gapInAng;
      const outA0 = s > 0 ? gapOutAng : -MOAT_MAX_ANG;
      const outA1 = s > 0 ? MOAT_MAX_ANG : -gapOutAng;

      // Inner canal quay embankment (r ~ 36.22, right beside the frozen water at 36.5)
      col.add('limestone', buildArcSweepGeo(MOAT_R_IN - 0.28, inA0, inA1, 34, wallProf, true));
      col.add('marbleTrim', buildArcSweepGeo(MOAT_R_IN - 0.28, inA0, inA1, 34, copingProf, true));
      col.add('snow', buildArcSweepGeo(MOAT_R_IN - 0.28, inA0, inA1, 28, snowProfIn, true), null, false);

      // Outer canal quay embankment (r ~ 44.78, right beside the frozen water at 44.5)
      col.add('limestone', buildArcSweepGeo(MOAT_R_OUT + 0.28, outA0, outA1, 38, wallProf, true));
      col.add('marbleTrim', buildArcSweepGeo(MOAT_R_OUT + 0.28, outA0, outA1, 38, copingProf, true));
      col.add('snow', buildArcSweepGeo(MOAT_R_OUT + 0.28, outA0, outA1, 30, snowProfOut, true), null, false);

      // Formal carved stone basin end-wall closing the crescent canal cleanly at +-72 deg
      const endAng = s * MOAT_MAX_ANG;
      const midX = Math.sin(endAng) * MOAT_R_MID;
      const midZ = Math.cos(endAng) * MOAT_R_MID;
      const endSpan = (MOAT_R_OUT - MOAT_R_IN) + 1.15;
      col.addBox('limestone', midX, 0.14, midZ, 0.68, 0.40, endSpan, endAng);
      col.addBox('marbleTrim', midX, 0.36, midZ, 0.78, 0.10, endSpan + 0.12, endAng);
      col.addBox('snow', midX, 0.44, midZ, 0.64, 0.09, endSpan - 0.2, endAng);

      // Sculpted low stone canal bollard piers along both banks & at the +-72 deg basin terminals
      const bollardSpecs = [
        { r: MOAT_R_IN - 0.28, deg: 26, h: 0.74 },
        { r: MOAT_R_IN - 0.28, deg: 49, h: 0.74 },
        { r: MOAT_R_IN - 0.28, deg: 72, h: 1.02 },
        { r: MOAT_R_OUT + 0.28, deg: 26, h: 0.74 },
        { r: MOAT_R_OUT + 0.28, deg: 49, h: 0.74 },
        { r: MOAT_R_OUT + 0.28, deg: 72, h: 1.02 },
      ];
      for (const b of bollardSpecs) {
        const a = s * b.deg * DEG;
        const bx = Math.sin(a) * b.r;
        const bz = Math.cos(a) * b.r;
        const bw = b.h > 0.9 ? 0.84 : 0.64;
        col.addBox('limestone', bx, b.h * 0.5 - 0.04, bz, bw, b.h, bw, a);
        col.addBox('marbleTrim', bx, b.h + 0.02, bz, bw + 0.14, 0.11, bw + 0.14, a);
        col.addSphere('gildedBronze', bx, b.h + 0.20, bz, b.h > 0.9 ? 0.14 : 0.10, b.h > 0.9 ? 0.16 : 0.11, b.h > 0.9 ? 0.14 : 0.10, 8, 6);
        col.addBox('snow', bx, b.h + 0.09, bz, bw + 0.10, 0.06, bw + 0.10, a);
        contactStatic.push({
          type: 'roundedBox', x: bx, z: bz, rx: bw * 0.65, rz: bw * 0.65, yaw: a,
          strength: 0.46, softness: 0.34, height: 0, visible: true,
        });
      }

      // Static ground contact AO strip footprints under inner & outer curved embankments
      for (const d of [18, 34, 50, 65]) {
        const a = s * d * DEG;
        for (const rBank of [MOAT_R_IN - 0.28, MOAT_R_OUT + 0.28]) {
          contactStatic.push({
            type: 'roundedBox',
            x: Math.sin(a) * rBank,
            z: Math.cos(a) * rBank,
            rx: 4.2,
            rz: 0.56,
            yaw: a,
            strength: 0.44,
            softness: 0.42,
            height: 0,
            visible: true,
          });
        }
      }
    }
  }

  // ============================================================================================
  // 2. MONUMENTAL ARCHED VENETIAN / ST. PETERSBURG CARVED-MARBLE ARRIVAL BRIDGE
  //    x in [-4.8, +4.8], z in [34.8, 46.2], arch crown deck y = 1.05, open vault soffit y = 0.72
  // ============================================================================================
  {
    // Solid curved masonry barrel vault & spandrel body (watertight across x in [-4.72, +4.72])
    col.add('limestone', buildBridgeArchBodyGeo(4.72, 36));
    addBridgeVaultCofferRibs(col);
    pushRefl(buildBridgeArchBodyGeo(4.72, 16), 0x3b3332);

    // Bright Carrara-ivory arched marble roadway pavement & stepped side curb strips
    col.add('marbleTrim', buildArchedBeamGeo(0, BRIDGE_Z_MIN, BRIDGE_Z_MAX, 34, 4.18, -0.04, 0.025));
    for (const s of [-1, 1]) {
      // Raised marble promenade walkway curbs flanking the roadway
      col.add('marbleTrim', buildArchedBeamGeo(s * 4.34, BRIDGE_Z_MIN + 0.15, BRIDGE_Z_MAX - 0.15, 32, 0.26, -0.03, 0.095));
      // Projecting carved cornice stringcourse along East & West bridge outer facades
      col.add('marbleTrim', buildArchedBeamGeo(s * 4.80, BRIDGE_Z_MIN + 0.55, BRIDGE_Z_MAX - 0.55, 32, 0.16, -0.14, 0.04));
      // Deeply carved Venetian rusticated radial wedge voussoirs, Baroque central keystone & spandrel medallions!
      addVenetianArchCarving(col, s * 4.74, s);

      // Subtle warm golden recessed under-arch crown sconce accent (adds romantic golden sparkle to the ice!)
      col.addBox('wroughtIron', s * 4.15, 0.67, BRIDGE_Z0, 0.16, 0.08, 0.22);
      col.addSphere('lanternGlobes', s * 4.15, 0.61, BRIDGE_Z0, 0.095, 0.065, 0.095, 8, 6);
      globeCoords.push({ pos: new THREE.Vector3(s * 4.15, 0.61, BRIDGE_Z0), size: 0.44, phase: s > 0 ? 0.9 : 2.3 });
    }

    // Smooth marble approach transition threshold aprons at north (z=34.8) & south (z=46.2) bridgeheads
    for (const zEnd of [BRIDGE_Z_MIN, BRIDGE_Z_MAX]) {
      const sign = zEnd > BRIDGE_Z0 ? 1 : -1;
      col.addBox('marbleTrim', 0, 0.012, zEnd + sign * 0.32, 8.70, 0.04, 0.72);
      col.addBox('limestone', 0, 0.006, zEnd + sign * 0.68, 9.20, 0.03, 0.42);
      contactStatic.push({
        type: 'roundedBox', x: 0, z: zEnd, rx: 4.8, rz: 0.95, yaw: 0,
        strength: 0.52, softness: 0.48, height: 0, visible: true,
      });
    }

    // ==========================================================================================
    // 3. SCULPTED CARVED STONE BALUSTRADES ALONG x = +-4.6 (following exact arch deck curvature)
    // ==========================================================================================
    const balProfile = [
      [0.105, 0.0], [0.105, 0.06], [0.062, 0.14], [0.098, 0.28],
      [0.108, 0.38], [0.072, 0.52], [0.056, 0.62], [0.095, 0.70], [0.102, 0.76],
    ];
    for (const s of [-1, 1]) {
      const bx = s * 4.60;
      // Continuous curved bottom stone plinth rail & sculpted top marble handrail coping
      col.add('limestone', buildArchedBeamGeo(bx, 36.12, 44.88, 30, 0.21, 0.00, 0.21));
      col.add('marbleTrim', buildArchedBeamGeo(bx, 36.12, 44.88, 30, 0.23, 0.91, 1.06));
      // Soft drifted winter snow crest perched on outer edge of balustrade handrail
      col.add('snow', buildArchedBeamGeo(bx + s * 0.04, 36.20, 44.80, 26, 0.17, 1.05, 1.13), null, false);
      pushRefl(buildArchedBeamGeo(bx, 36.12, 44.88, 12, 0.22, 0.0, 1.06), 0x4b4240);

      // Central crown parapet pier at z = 40.5 with gilded imperial heraldic plaque
      const crownY = bridgeDeckY(BRIDGE_Z0);
      col.addBox('limestone', bx, crownY + 0.56, BRIDGE_Z0, 0.62, 1.12, 0.72);
      col.addBox('marbleTrim', bx, crownY + 1.16, BRIDGE_Z0, 0.74, 0.14, 0.84);
      col.addBox('snow', bx, crownY + 1.26, BRIDGE_Z0, 0.66, 0.08, 0.76);
      col.addTorus('gildedBronze', bx + s * 0.32, crownY + 0.62, BRIDGE_Z0, 0.17, 0.028, 6, 12, Math.PI * 0.5, 0, 0);
      col.addTorus('gildedBronze', bx - s * 0.32, crownY + 0.62, BRIDGE_Z0, 0.17, 0.028, 6, 12, Math.PI * 0.5, 0, 0);

      // 14 classical turned marble vase-balusters per side (7 north of crown pier, 7 south)
      for (const halfSign of [-1, 1]) {
        for (let k = 0; k < 7; k++) {
          const zBal = BRIDGE_Z0 + halfSign * (0.78 + k * 0.53);
          const yBal = bridgeDeckY(zBal) + 0.18;
          col.addLathe('marbleTrim', bx, yBal, zBal, balProfile, 10);
        }
      }
    }

    // ==========================================================================================
    // 4. FOUR MONUMENTAL CORNER MARBLE PEDESTALS (+-5.0, z=35.4 & z=45.6)
    //    Crowned with sculpted Gilded-Bronze Imperial Winged Lions & 3-Globe Warm Candelabras!
    // ==========================================================================================
    const cornerSpecs = [
      { sx: -1, sz: -1, x: -5.0, z: 35.4, phase: 0.2 },
      { sx: 1,  sz: -1, x: 5.0,  z: 35.4, phase: 1.7 },
      { sx: -1, sz: 1,  x: -5.0, z: 45.6, phase: 3.1 },
      { sx: 1,  sz: 1,  x: 5.0,  z: 45.6, phase: 4.6 },
    ];

    for (const c of cornerSpecs) {
      // Main tall candelabrum pier centered at (c.x, c.z - c.sz * 0.16), rooted firmly at y = -0.08
      const zLamp = c.z - c.sz * 0.16;
      const zLion = c.z + c.sz * 0.54; // cleanly inside [34.8, 46.2] & 0.70m clear of lamp shaft!

      // Shared broad molded foundation plinth tying pier & lion plinth into one monumental pedestal block
      col.addBox('limestone', c.x, 0.16, c.z + c.sz * 0.18, 1.56, 0.48, 2.08);
      col.addBox('marbleTrim', c.x, 0.44, c.z + c.sz * 0.18, 1.44, 0.12, 1.96);

      // Tall rear pedestal dado supporting the 3-globe wrought-iron candelabrum (top y = 1.76m)
      col.addBox('limestone', c.x, 1.06, zLamp, 1.16, 1.18, 1.12);
      // Recessed gilded decorative framing bands & medallions on pedestal sides
      col.addBox('gildedBronze', c.x, 0.56, zLamp, 1.22, 0.08, 1.18);
      col.addBox('gildedBronze', c.x, 1.56, zLamp, 1.22, 0.08, 1.18);
      col.addTorus('gildedBronze', c.x + c.sx * 0.59, 1.08, zLamp, 0.22, 0.032, 6, 12, Math.PI * 0.5, 0, 0);
      col.addTorus('gildedBronze', c.x - c.sx * 0.59, 1.08, zLamp, 0.22, 0.032, 6, 12, Math.PI * 0.5, 0, 0);
      // Projecting marble pedestal cornice & subtle snow cap
      col.addBox('marbleTrim', c.x, 1.69, zLamp, 1.38, 0.16, 1.34);
      col.addBox('snow', c.x, 1.79, zLamp, 1.30, 0.06, 1.26);

      // Front stepped marble heraldic plinth supporting the Gilded-Bronze Imperial Winged Lion (top y = 1.34m)
      col.addBox('limestone', c.x, 0.86, zLion, 1.04, 0.78, 0.94);
      col.addBox('marbleTrim', c.x, 1.29, zLion, 1.18, 0.12, 1.08);
      col.addBox('gildedBronze', c.x, 1.21, zLion, 1.08, 0.055, 0.98);

      // Sculpted Gilded-Bronze Imperial Winged Lion turned subtly outward toward arriving guests!
      const lionYaw = (c.sz > 0 ? 0 : Math.PI) + c.sx * c.sz * 0.24;
      addImperialWingedLion(col, c.x, 1.35, zLion, lionYaw, 1.04);

      // Tall Wrought-Iron 3-Globe Warm Bridge Candelabrum angled slightly diagonally for sculptural 360° silhouette
      const lampYaw = c.sx * 0.22;
      addBridgeCandelabrum(col, globeCoords, c.x, 1.76, zLamp, lampYaw, c.phase);

      // Simplified reflection silhouette proxy for the corner pedestal + candelabrum mast
      pushRefl(new THREE.BoxGeometry(1.36, 1.80, 1.96), 0x453d3b, makeMatrix(c.x, 0.90, c.z + c.sz * 0.18));
      pushRefl(new THREE.CylinderGeometry(0.054, 0.082, 2.35, 6), 0x1c181b, makeMatrix(c.x, 2.94, zLamp));
      pushRefl(new THREE.SphereGeometry(0.42, 7, 5), 0xc59840, makeMatrix(c.x, 1.92, zLion));

      // Ground contact AO footprint grounding the entire monumental corner pedestal
      contactStatic.push({
        type: 'roundedBox',
        x: c.x,
        z: c.z + c.sz * 0.18,
        rx: 0.96,
        rz: 1.22,
        yaw: 0,
        strength: 0.62,
        softness: 0.44,
        height: 0,
        visible: true,
      });
    }
  }

  // ============================================================================================
  // 5. MERGE ALL STATIC ARCHITECTURAL BUCKETS (exact 6 PBR draw calls + 1 Ice + 1 Halos + 1 Mist = 9!)
  // ============================================================================================
  // Draw Call 1: Custom Frosted-Sapphire Frozen Starlight Moat Ice
  group.add(buildFrozenMoatIce(moatU));

  // Draw Calls 2..7: Merged Opaque Architectural & Candelabra Meshes
  const shadowCasting = new Set(['limestone', 'marbleTrim', 'gildedBronze', 'wroughtIron', 'snow']);
  for (const key of ['limestone', 'marbleTrim', 'gildedBronze', 'wroughtIron', 'snow', 'lanternGlobes']) {
    const list = col.buckets[key];
    if (!list.length) continue;
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mats[key]);
    mesh.name = `Moat_${key}`;
    if (shadowCasting.has(key)) {
      mesh.material.shadowSide = THREE.BackSide;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    } else {
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    }
    group.add(mesh);
  }

  // Draw Call 8: Soft Warm Golden Candelabra Glow Halos (1 Points draw call, transparent, never casts shadows)
  const haloPos = new Float32Array(globeCoords.length * 3);
  const haloMeta = new Float32Array(globeCoords.length * 2);
  globeCoords.forEach((g, i) => {
    haloPos.set([g.pos.x, g.pos.y, g.pos.z], i * 3);
    haloMeta.set([g.size, g.phase], i * 2);
  });
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.BufferAttribute(haloPos, 3));
  haloGeo.setAttribute('aMeta', new THREE.BufferAttribute(haloMeta, 2));
  const haloPts = new THREE.Points(haloGeo, new THREE.ShaderMaterial({
    uniforms: moatU,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec2 aMeta;
      uniform float uPixel;
      varying float vDist, vPhase;
      void main() {
        vec4 mv = viewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = max(-mv.z, 0.5);
        vDist = d;
        vPhase = aMeta.y;
        gl_PointSize = clamp((1.55 * aMeta.x) / (d * max(uPixel, 1e-5)), 4.0, 52.0);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform vec3 uWindowTint;
      uniform float uTime, uWindowGain, uFogDen;
      varying float vDist, vPhase;
      void main() {
        vec2 q = (gl_PointCoord - 0.5) * 2.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float core = exp(-r2 * 10.5) * 0.42;
        float halo = exp(-r2 * 2.9) * 0.34;
        float shimmer = 0.92 + 0.08 * sin(uTime * 2.4 + vPhase * 3.0);
        float fogK = exp(-vDist * uFogDen * 0.38);
        vec3 col = mix(uWindowTint, vec3(1.0, 0.94, 0.78), core);
        float a = (core + halo) * shimmer * uWindowGain * fogK;
        if (a < 0.004) discard;
        gl_FragColor = vec4(clamp(col * a, 0.0, 1.9), 1.0);
      }`,
  }));
  haloPts.name = 'Moat_lanternHalos';
  haloPts.castShadow = false;
  haloPts.receiveShadow = false;
  haloPts.renderOrder = 3;
  group.add(haloPts);

  // Draw Call 9: Delicate Rising Cold Winter River Mist Wisps
  group.add(buildRiverMist(moatU));

  if (scene) scene.add(group);

  // ============================================================================================
  // 6. INDEPENDENT LIGHTWEIGHT ICE REFLECTION PROXIES (strictly 2 draw calls <= 2!)
  // ============================================================================================
  const reflGroup = new THREE.Group();
  reflGroup.name = 'Moat_reflectionProxy';

  const reflSolidGeo = mergeGeometries(reflParts, false);
  for (const g of reflParts) g.dispose();
  const reflSolidMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const reflSolidMesh = new THREE.Mesh(reflSolidGeo, reflSolidMat);
  reflSolidMesh.name = 'Moat_reflSolid';
  reflGroup.add(reflSolidMesh);

  const reflLightU = {
    uPixel: { value: 0.002 },
    uGain: { value: 1.0 },
    uTint: { value: new THREE.Color(...th.windowTint) },
  };
  const reflLightGeo = new THREE.BufferGeometry();
  reflLightGeo.setAttribute('position', new THREE.Float32BufferAttribute(haloPos.slice(), 3));
  reflLightGeo.setAttribute('aMeta', new THREE.Float32BufferAttribute(haloMeta.slice(), 2));
  const reflLightPts = new THREE.Points(reflLightGeo, new THREE.ShaderMaterial({
    uniforms: reflLightU,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec2 aMeta;
      uniform float uPixel;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((1.15 * aMeta.x) / (max(-mv.z, 0.4) * max(uPixel, 1e-5)), 2.0, 22.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uGain;
      uniform vec3 uTint;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float glow = exp(-10.0 * r2) * 1.10 + exp(-3.4 * r2) * 0.36;
        gl_FragColor = vec4(clamp(uTint * glow * uGain, 0.0, 1.8), 1.0);
      }`,
  }));
  reflLightPts.name = 'Moat_reflLights';
  reflGroup.add(reflLightPts);
  const reflectionProxies = [reflGroup];

  // ============================================================================================
  // 7. 4 SOFT GOLDEN GROUND LIGHT POOLS CAST BY THE 4 BRIDGE CANDELABRAS (<= 4 pools!)
  // ============================================================================================
  const pools = [
    { pos: [-5.0, 0, 34.8], k: 0.34, col: [1.0, 0.72, 0.36], always: true },
    { pos: [5.0,  0, 34.8], k: 0.34, col: [1.0, 0.72, 0.36], always: true },
    { pos: [-5.0, 0, 46.2], k: 0.36, col: [1.0, 0.72, 0.36], always: true },
    { pos: [5.0,  0, 46.2], k: 0.36, col: [1.0, 0.72, 0.36], always: true },
  ];

  const themeMap = {
    iceTint: moatU.uIceTint,
    iceReflTint: moatU.uIceReflTint,
    sky: moatU.uSky,
    skyHor: moatU.uSkyHor,
    mtnSnow: moatU.uMtnSnow,
    hazeCol: moatU.uHazeCol,
    windowTint: moatU.uWindowTint,
  };
  const themeKeys = Object.keys(themeMap);
  let lastGain = 1.0;

  function syncCanalWave() {
    moatU.uCanalWaveAge.value = Number.isFinite(CANAL_WAVE_STATE.age) ? CANAL_WAVE_STATE.age : 99.0;
    moatU.uCanalWaveAmp.value = Number.isFinite(CANAL_WAVE_STATE.amp) ? clamp(CANAL_WAVE_STATE.amp, 0, 1.5) : 0.0;
    moatU.uBridgeWaveGlow.value = Number.isFinite(CANAL_WAVE_STATE.bridgeGlow) ? clamp(CANAL_WAVE_STATE.bridgeGlow, 0, 1.5) : 0.0;
  }

  function update(t = 0, dt = 0.016, S = null, pixel = 0.001, cur = null) {
    moatU.uTime.value = t;
    if (Number.isFinite(pixel) && pixel > 0) moatU.uPixel.value = pixel;
    syncCanalWave();

    const intro = S?.intro ?? I.full + 3;
    const night = mix(0.62, 1.0, smooth(I.village - 0.3, I.village + 1.5, intro));
    const winGain = typeof cur?.windowGain === 'number' ? cur.windowGain : 1.0;
    const gain = night * mix(0.76, 1.08, clamp(winGain, 0, 1.3));
    lastGain = gain;

    if (cur) {
      for (const key of themeKeys) {
        const rgb = cur[key];
        if (rgb) themeMap[key].value.fromArray(rgb);
      }
      if (typeof cur.moonHalo === 'number') moatU.uMoonHalo.value = cur.moonHalo;
      if (cur.windowTint) {
        reflLightU.uTint.value.fromArray(cur.windowTint);
        mats.lanternGlobes.emissive.setRGB(cur.windowTint[0], cur.windowTint[1] * 0.92, cur.windowTint[2] * 0.78);
      }
    }
    moatU.uWindowGain.value = gain;
    mats.lanternGlobes.emissiveIntensity = 0.92 * gain + 0.12;

    for (let i = 0; i < pools.length; i++) {
      const baseK = i < 2 ? 0.34 : 0.36;
      const breath = 0.94 + 0.06 * Math.sin(t * 1.55 + i * 1.7);
      pools[i].k = baseK * gain * breath;
    }
  }

  // Speed is normalized to the cruise, with zero at either turnaround.
  function setGondolaState(x, z, yaw, speed = 0) {
    syncCanalWave();
    if (x && typeof x === 'object') ({ x, z, yaw, speed } = x);
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(yaw)) {
      moatU.uGondolaPos.value.set(0, 0);
      moatU.uGondolaSpeed.value = 0;
      return;
    }
    moatU.uGondolaPos.value.set(x, z);
    moatU.uGondolaDir.value.set(Math.sin(yaw), Math.cos(yaw));
    moatU.uGondolaSpeed.value = Number.isFinite(speed) ? clamp(speed, 0, 1) : 0;
  }

  function updateReflection(reflState = null) {
    if (reflState && Number.isFinite(reflState.reflPixel) && reflState.reflPixel > 0) {
      reflLightU.uPixel.value = reflState.reflPixel;
    }
    const g = clamp(lastGain, 0.45, 1.25);
    reflLightU.uGain.value = g;
    reflSolidMat.color.setScalar(0.62 + 0.38 * g);
  }

  return {
    group,
    pools,
    contactStatic,
    reflectionProxies,
    setGondolaState,
    update,
    updateReflection,
  };
}
