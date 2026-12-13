// Southern Baroque Triumphal Arrival Arch (南岸凯旋星门), Cruising Illuminated Venetian Royal Gondola
// (皇家星光贡多拉), 14 Floating Frosted-Crystal & Gold-Leaf Lotus Water-Lanterns, and Outer Southern Royal Park.
// Frames the Venetian Arrival Bridge (z in [34.8, 46.2], x in [-4.8, +4.8]) and brings the Frozen Starlight Moat
// (r in [36.5, 44.5], theta in [-72 deg, +72 deg] around +Z) to life.
//
// Strict Budgets & Contracts:
// - 13 main draw calls, 3 independent reflectionProxies, 4 ground pools (<= 4)
// - 0 MeshPhysicalMaterial, 0 clearcoat, 0 PointLights
// - castShadow = true & shadowSide = THREE.BackSide strictly on opaque stonework/metalwork/snow/trees/hull
// - Arch open carriageway x in [-5.20, +5.20], soffit crown y = 7.52m (>= 7.4m), soffit at |x| = 4.2 is 6.59m (>= 6.4m)
// - Gondola cruises East Crescent Moat r = 40.5, theta in [+19.5 deg, +57.5 deg] (entire hull strictly x > 10.5m)
// - 14 Lotus Water-Lanterns float on West Crescent Moat r in [38.2, 42.8], theta in [-60 deg, -17 deg] (x < -10.5m)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLSL_COMMON, I, MOON_DIR, THEMES, clamp, damp, mix, mulberry32, smooth } from './util.js';
import { FOG, fogUniforms } from './env.js';
import { MOAT_WATER_Y, CANAL_WAVE_STATE } from './palace_moat.js';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

// Architectural & spatial constants
const ARCH_Z = 48.2;
const ARCH_HALF_SPAN = 5.20;   // Carriageway x in [-5.20, +5.20] (wider than bridge +-4.80)
const ARCH_SPRING_Y = 5.25;    // Impost springing height
const ARCH_RISE_Y = 2.27;      // Crown y = 5.25 + 2.27 = 7.52m; at |x|=4.2 -> y = 6.588m (>= 6.4m)
const ARCH_DEPTH = 2.24;       // Main vault depth z in [47.08, 49.32] (clear of bridge south plinth z <= 46.82)

const BRAZIER_X = 5.45;
const BRAZIER_Z = 50.6;
const CHANDELIER_Y = 6.88;     // Bottom finial y = 6.60m, center 6.88m (> 1.6m above 5.2m tour pass)

const MOAT_R_MID = 40.5;
const GONDOLA_THETA_MIN = 19.5 * DEG;
const GONDOLA_THETA_MAX = 57.5 * DEG;
const GONDOLA_SURFACE_Y = MOAT_WATER_Y + 0.015;

const ARCH_FX_DUR = 4.5;
const GONDOLA_FX_DUR = 5.5;
const CANAL_WAVE_DUR = 5.0;

export function archSoffitY(x) {
  const u = clamp(Math.abs(x) / ARCH_HALF_SPAN, 0, 1);
  return ARCH_SPRING_Y + ARCH_RISE_Y * Math.sqrt(Math.max(0, 1 - u * u));
}

// ---------------------------------------------------------------- Geometry & UV helpers
function makeMatrix(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  return m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
}

function normalizeGeo(rawGeo, keepColors = false, extraAttrs = []) {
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
  const keep = new Set(['position', 'normal', 'uv', ...(keepColors ? ['color'] : []), ...extraAttrs]);
  for (const key of Object.keys(geo.attributes)) {
    if (!keep.has(key)) geo.deleteAttribute(key);
  }
  return geo;
}

function projectWorldBoxUVs(geo, scaleU = 0.25, scaleV = 0.25) {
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

function paintVertexColor(geo, hexColor, jitter = 0, rnd = null) {
  const c = new THREE.Color(hexColor);
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const k = jitter > 0 && rnd ? (1 - jitter * 0.5 + rnd() * jitter) : 1;
    arr[i * 3] = clamp(c.r * k, 0, 1);
    arr[i * 3 + 1] = clamp(c.g * k, 0, 1);
    arr[i * 3 + 2] = clamp(c.b * k, 0, 1);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function setAttrVec2(geo, name, x, y) {
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    arr[i * 2] = x;
    arr[i * 2 + 1] = y;
  }
  geo.setAttribute(name, new THREE.BufferAttribute(arr, 2));
  return geo;
}

function setAttrVec3(geo, name, x, y, z) {
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = x;
    arr[i * 3 + 1] = y;
    arr[i * 3 + 2] = z;
  }
  geo.setAttribute(name, new THREE.BufferAttribute(arr, 3));
  return geo;
}

function mergeBucket(geos) {
  if (!geos.length) return null;
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged;
}

// Fluted Corinthian column shaft (real 16-flute carved ridges with classical subtle entasis)
function createFlutedColumnGeo(rBottom, rTop, height, flutes = 16, stacks = 6) {
  const radSegs = flutes * 2;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= stacks; iy++) {
    const v = iy / stacks;
    const y = (v - 0.5) * height;
    const entasis = 1.0 + 0.032 * Math.sin(v * Math.PI);
    const baseR = mix(rBottom, rTop, v) * entasis;
    const fluteDepth = smooth(0.04, 0.14, v) * (1.0 - smooth(0.86, 0.96, v)) * 0.085;
    for (let ix = 0; ix <= radSegs; ix++) {
      const u = ix / radSegs;
      const a = u * TAU;
      const fluteWave = Math.cos(a * flutes);
      const r = baseR * (1.0 - fluteDepth * (0.5 - 0.5 * fluteWave));
      positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
      uvs.push(u * 2.0, v * height * 0.35);
    }
  }
  const stride = radSegs + 1;
  for (let iy = 0; iy < stacks; iy++) {
    for (let ix = 0; ix < radSegs; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = (iy + 1) * stride + ix + 1;
      const d = (iy + 1) * stride + ix;
      indices.push(a, d, c, a, c, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const flat = geo.toNonIndexed();
  geo.dispose();
  flat.computeVertexNormals();
  return flat;
}

// ---------------------------------------------------------------- Collector for static architectural buckets
function createArchCollector(stoneU, stoneV) {
  const buckets = {
    limestone: [],
    marbleTrim: [],
    gildedBronze: [],
    wroughtIron: [],
    snowFestive: [],
    lanternGlobes: [],
  };

  const add = (key, rawGeo, matrix = null, opts = {}) => {
    const isColored = key === 'snowFestive';
    const geo = normalizeGeo(rawGeo, isColored);
    if (matrix) geo.applyMatrix4(matrix);
    if (isColored && !geo.attributes.color) {
      paintVertexColor(geo, opts.color ?? 0xe6f0fc, opts.jitter ?? 0, opts.rnd ?? null);
    }
    if (opts.worldUV !== false && (key === 'limestone' || key === 'marbleTrim')) {
      const mul = key === 'marbleTrim' ? 1.16 : 1.0;
      projectWorldBoxUVs(geo, stoneU * mul, stoneV * mul);
    }
    buckets[key].push(geo);
  };

  const addBox = (key, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0, opts = {}) => {
    add(key, new THREE.BoxGeometry(w, h, d), makeMatrix(x, y, z, ry, rx, rz), opts);
  };

  const addCyl = (key, x, y, z, rt, rb, h, seg = 10, ry = 0, rx = 0, rz = 0, opts = {}) => {
    add(key, new THREE.CylinderGeometry(rt, rb, h, seg), makeMatrix(x, y, z, ry, rx, rz), opts);
  };

  const addSphere = (key, x, y, z, rx, ry = rx, rz = rx, ws = 10, hs = 7, rotY = 0, rotX = 0, rotZ = 0, opts = {}) => {
    add(key, new THREE.SphereGeometry(1, ws, hs), makeMatrix(x, y, z, rotY, rotX, rotZ, rx, ry, rz), opts);
  };

  const addTorus = (key, x, y, z, r, tube, rSeg = 6, tSeg = 14, ry = 0, rx = 0, rz = 0, arc = TAU, opts = {}) => {
    add(key, new THREE.TorusGeometry(r, tube, rSeg, tSeg, arc), makeMatrix(x, y, z, ry, rx, rz), opts);
  };

  const addLathe = (key, x, y, z, profile, seg = 12, ry = 0, opts = {}) => {
    const pts = profile.map(([r, py]) => new THREE.Vector2(r, py));
    add(key, new THREE.LatheGeometry(pts, seg), makeMatrix(x, y, z, ry), opts);
  };

  return { buckets, add, addBox, addCyl, addSphere, addTorus, addLathe };
}

// ---------------------------------------------------------------- Part 1: Monumental Baroque Triumphal Arrival Arch
function buildArchSpandrelGeo(depth, soffitRaise = 0.06, segs = 36) {
  const shape = new THREE.Shape();
  // Spandrel wall spans x in [-7.62, +7.62], top y = 7.98m, bottom at piers y = 5.18m, open barrel arch x in [-5.20, +5.20]
  shape.moveTo(-7.62, 5.18);
  shape.lineTo(-7.62, 7.98);
  shape.lineTo(7.62, 7.98);
  shape.lineTo(7.62, 5.18);
  shape.lineTo(ARCH_HALF_SPAN, 5.18);
  for (let i = 0; i <= segs; i++) {
    const ang = (i / segs) * Math.PI; // 0 (+X) -> PI (-X)
    const x = Math.cos(ang) * ARCH_HALF_SPAN;
    const y = ARCH_SPRING_Y + soffitRaise + ARCH_RISE_Y * Math.sin(ang);
    shape.lineTo(x, y);
  }
  shape.lineTo(-ARCH_HALF_SPAN, 5.18);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
  geo.translate(0, 0, -depth * 0.5);
  geo.translate(0, 0, ARCH_Z);
  geo.computeVertexNormals();
  return geo;
}

function buildArchVoussoirGeo(zFace, thickness = 0.24, radialDepth = 0.36, segs = 32) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= segs; i++) {
    const ang = (i / segs) * Math.PI;
    const x = Math.cos(ang) * (ARCH_HALF_SPAN + radialDepth);
    const y = ARCH_SPRING_Y + (ARCH_RISE_Y + radialDepth) * Math.sin(ang);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segs; i >= 0; i--) {
    const ang = (i / segs) * Math.PI;
    const x = Math.cos(ang) * ARCH_HALF_SPAN;
    const y = ARCH_SPRING_Y + ARCH_RISE_Y * Math.sin(ang);
    shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 1 });
  geo.translate(0, 0, zFace - thickness * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function buildBaroquePedimentWingGeo(side, depth = 1.65) {
  // Sculpted Baroque swan-neck scrolled pediment wing rising from outer cornice (x=4.75, y=8.50) to volute (x=1.22, y=9.56)
  const shape = new THREE.Shape();
  const s = side;
  shape.moveTo(s * 4.78, 8.48);
  shape.bezierCurveTo(s * 3.75, 8.62, s * 2.80, 9.58, s * 1.48, 9.58);
  shape.bezierCurveTo(s * 1.12, 9.58, s * 1.04, 9.18, s * 1.32, 9.04);
  shape.bezierCurveTo(s * 1.56, 8.94, s * 1.72, 9.22, s * 1.50, 9.30);
  shape.lineTo(s * 1.32, 8.48);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 12 });
  geo.translate(0, 0, ARCH_Z - depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function addCorinthianColumn(col, x, z, yBase = 1.28, yTop = 7.82) {
  // Molded Attic marble base
  col.addBox('marbleTrim', x, yBase + 0.08, z, 0.78, 0.16, 0.78);
  col.addLathe('marbleTrim', x, yBase + 0.16, z, [
    [0.37, 0.00], [0.38, 0.05], [0.33, 0.11], [0.35, 0.16], [0.30, 0.22], [0.32, 0.26],
  ], 14);

  // Entasis-tapered 16-flute limestone shaft
  const shaftBot = yBase + 0.42;
  const shaftTop = yTop - 0.66;
  const shaftH = shaftTop - shaftBot;
  col.add('limestone', createFlutedColumnGeo(0.295, 0.258, shaftH, 16, 5), makeMatrix(x, (shaftBot + shaftTop) * 0.5, z));

  // Gilded astragal necking ring
  col.addTorus('gildedBronze', x, shaftTop + 0.02, z, 0.275, 0.028, 6, 14, 0, Math.PI * 0.5, 0);

  // Sculpted Corinthian bell capital + double acanthus tiers + corner volutes + molded abacus
  const capY = shaftTop + 0.04;
  col.addLathe('marbleTrim', x, capY, z, [
    [0.26, 0.00], [0.29, 0.16], [0.33, 0.34], [0.39, 0.48], [0.43, 0.54],
  ], 12);
  // Gilded acanthus collar petals & corner volute bosses
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    const isCorner = k % 2 === 1;
    col.addSphere(
      'gildedBronze',
      x + Math.cos(a) * (isCorner ? 0.36 : 0.30),
      capY + (isCorner ? 0.43 : 0.21),
      z + Math.sin(a) * (isCorner ? 0.36 : 0.30),
      isCorner ? 0.075 : 0.062,
      isCorner ? 0.072 : 0.11,
      isCorner ? 0.075 : 0.062,
      7, 5,
    );
  }
  col.addBox('marbleTrim', x, yTop - 0.06, z, 0.84, 0.12, 0.84);
}

function addEightPointImperialStarCrest(col, cx, cy, cz) {
  // Sculpted central marble & gilded pedestal between Baroque pediment scrolls
  col.addBox('marbleTrim', cx, 8.86, cz, 2.38, 0.68, 1.38);
  col.addBox('limestone', cx, 8.86, cz, 2.18, 0.52, 1.46);
  col.addBox('gildedBronze', cx, 8.86, cz, 1.66, 0.30, 1.50);
  col.addBox('marbleTrim', cx, 9.24, cz, 2.58, 0.12, 1.52);
  col.addBox('snowFestive', cx, 9.33, cz, 2.46, 0.07, 1.42, 0, 0, 0, { color: 0xe6f0fc });

  // Crisp faceted gilded 8-Point Imperial Star (alternating long/short rays, beveled rim, ridged facets)
  // Centered at starY = cy + 0.30 (10.18m) so all 8 rays stand proud above the plinth (9.38..10.98m).
  const starY = cy + 0.30;
  col.add('gildedBronze', buildFacetedImperialStarGeo(0.80, 0.50, 0.20, 0.19, 0.042), makeMatrix(cx, starY, cz), { worldUV: false });
  // Small faceted jewel boss on both front & back star apexes (crisp moonlight catchlight from either side)
  for (const f of [-1, 1]) {
    col.add('gildedBronze', new THREE.OctahedronGeometry(0.082, 0), makeMatrix(cx, starY, cz + f * 0.18, Math.PI * 0.25, 0, 0, 1, 1, 0.68), { worldUV: false });
  }

  // Open sculpted gilded laurel branches: two curved stems rising symmetrically around the star, wide open at top
  const knotY = 9.42;
  for (const s of [-1, 1]) {
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx + s * 0.10, knotY, cz),
      new THREE.Vector3(cx + s * 0.60, knotY + 0.10, cz),
      new THREE.Vector3(cx + s * 1.00, starY - 0.32, cz),
      new THREE.Vector3(cx + s * 1.12, starY + 0.12, cz),
      new THREE.Vector3(cx + s * 0.96, starY + 0.50, cz),
      new THREE.Vector3(cx + s * 0.66, starY + 0.74, cz),
    ]);
    col.add('gildedBronze', buildTaperedTubeGeo(stemCurve, 22, 6, 0.035, 0.013), null, { worldUV: false });

    // Faceted laurel leaf pairs (diamond-cut octahedral leaves) splaying cleanly along each curved stem
    const pairs = 9;
    for (let k = 0; k < pairs; k++) {
      const u = 0.10 + (k / (pairs - 1)) * 0.82;
      const p = stemCurve.getPointAt(u);
      const tan = stemCurve.getTangentAt(u);
      const tAng = Math.atan2(tan.y, tan.x);
      const leafLen = mix(0.20, 0.11, u);
      const leafW = mix(0.074, 0.046, u);
      for (const sideLeaf of [-1, 1]) {
        const la = tAng + sideLeaf * 0.60;
        const lx = p.x + Math.cos(la) * leafLen * 0.5;
        const ly = p.y + Math.sin(la) * leafLen * 0.5;
        col.add(
          'gildedBronze',
          new THREE.OctahedronGeometry(0.5, 0),
          makeMatrix(lx, ly, p.z + sideLeaf * 0.018, 0, sideLeaf * 0.22, la, leafLen, leafW, 0.032),
          { worldUV: false },
        );
      }
    }
    // Terminal leaf at each open stem tip
    const tipP = stemCurve.getPointAt(1);
    const tipT = stemCurve.getTangentAt(1);
    const tipA = Math.atan2(tipT.y, tipT.x);
    col.add(
      'gildedBronze',
      new THREE.OctahedronGeometry(0.5, 0),
      makeMatrix(tipP.x + Math.cos(tipA) * 0.06, tipP.y + Math.sin(tipA) * 0.06, tipP.z, 0, 0, tipA, 0.13, 0.05, 0.03),
      { worldUV: false },
    );
    // Paired gilded laurel berries along the inner curve (visible from both North & South arch faces)
    for (const u of [0.30, 0.56, 0.78]) {
      const p = stemCurve.getPointAt(u);
      for (const bz of [-0.032, 0.032]) {
        col.addSphere('gildedBronze', p.x - s * 0.048, p.y + 0.01, p.z + bz, 0.025, 0.025, 0.025, 6, 4);
      }
    }
  }
  // Heraldic ribbon knot binding both laurel stems on top of the plinth right below the star's lower ray
  col.addSphere('gildedBronze', cx, knotY, cz, 0.095, 0.075, 0.088, 8, 6);
  for (const s of [-1, 1]) {
    col.addBox('gildedBronze', cx + s * 0.18, knotY - 0.02, cz, 0.24, 0.048, 0.055, 0, 0, -s * 0.22);
  }
}

// Faceted 3D star: 16-point outline (8 tips alternating long/short + 8 valleys), front & back apex pyramids
// meeting a thin beveled side band. Non-indexed with flat normals so every facet reads crisp.
function buildFacetedImperialStarGeo(rLong, rShort, rValley, apexDepth, rimHalf) {
  const outline = [];
  for (let k = 0; k < 16; k++) {
    const a = Math.PI * 0.5 + (k / 16) * TAU;
    const r = k % 2 === 1 ? rValley : (k % 4 === 0 ? rLong : rShort);
    outline.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const pos = [];
  const tri = (a, b, c) => pos.push(...a, ...b, ...c);
  const F = [0, 0, apexDepth];
  const B = [0, 0, -apexDepth];
  for (let k = 0; k < 16; k++) {
    const [x0, y0] = outline[k];
    const [x1, y1] = outline[(k + 1) % 16];
    const p0f = [x0, y0, rimHalf], p1f = [x1, y1, rimHalf];
    const p0b = [x0, y0, -rimHalf], p1b = [x1, y1, -rimHalf];
    tri(F, p0f, p1f);          // front ridged facet
    tri(B, p1b, p0b);          // back ridged facet
    tri(p0f, p0b, p1b);        // beveled rim band
    tri(p0f, p1b, p1f);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

// TubeGeometry whose radius tapers linearly from r0 (start) to r1 (end) - organic limbs, twigs & stems
function buildTaperedTubeGeo(curve, tubular, radial, r0, r1) {
  const geo = new THREE.TubeGeometry(curve, tubular, 1, radial, false);
  const pos = geo.attributes.position;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= tubular; i++) {
    const u = i / tubular;
    curve.getPointAt(u, c);
    const r = mix(r0, r1, u);
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, idx).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// Drooping snow-laden bough pad: flattened ellipsoid running along local +X from 0..len,
// arching up slightly then bending down toward the tip (weeping willow / birch bough tier).
function buildDroopingBoughGeo(len, width, thick, droop, ws = 10, hs = 6) {
  const geo = new THREE.SphereGeometry(1, ws, hs);
  geo.scale(len * 0.5, thick, width * 0.5);
  geo.translate(len * 0.5, 0, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const u = clamp(x / len, 0, 1);
    // Tip thins & narrows; quadratic droop gives the graceful weeping arc
    const taper = mix(1.0, 0.55, u * u);
    pos.setY(i, pos.getY(i) * taper - droop * u * u);
    pos.setZ(i, pos.getZ(i) * mix(1.0, 0.8, u));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function addFestiveGarlandSwag(col, p0, p1, sag, zOffset, rnd, fairyPoints) {
  const steps = 12;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = mix(p0.x, p1.x, u);
    const y = mix(p0.y, p1.y, u) - sag * Math.sin(u * Math.PI);
    const z = mix(p0.z, p1.z, u) + zOffset;
    pts.push(new THREE.Vector3(x, y, z));
  }
  for (let i = 0; i < steps; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const len = a.distanceTo(b);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const rz = Math.atan2(dy, dx);
    // Lush winter evergreen pine bough cluster
    col.addSphere('snowFestive', mid.x, mid.y, mid.z, len * 0.68, 0.17, 0.16, 7, 5, 0, 0, rz, {
      color: i % 2 === 0 ? 0x2f6b43 : 0x3a7d50,
      jitter: 0.14,
      rnd,
    });
    // Flocked white winter snow frosting perched cleanly atop the pine swag (visible above bough crown!)
    col.addSphere('snowFestive', mid.x, mid.y + 0.15, mid.z + (zOffset >= 0 ? 0.05 : -0.05), len * 0.56, 0.07, 0.13, 6, 4, 0, 0, rz, {
      color: 0xeaf2fc,
    });
    // Tiny gilded bauble accent & warm fairy light sparkle every 2nd node
    if (i % 2 === 1) {
      col.addSphere('gildedBronze', mid.x, mid.y - 0.06, mid.z + (zOffset >= 0 ? 0.12 : -0.12), 0.055, 0.055, 0.055, 6, 5);
      fairyPoints.push({
        x: mid.x,
        y: mid.y - 0.02,
        z: mid.z + (zOffset >= 0 ? 0.15 : -0.15),
        size: 0.56,
        phase: rnd() * TAU,
        kind: 1.0, // arch garland fairy light
      });
    }
  }
}

function addCrimsonChristmasBow(col, x, y, z, facingSign = 1, scale = 1.0) {
  const zOut = z + facingSign * 0.06 * scale;
  // Center velvet knot
  col.addSphere('snowFestive', x, y, zOut, 0.12 * scale, 0.11 * scale, 0.09 * scale, 8, 6, 0, 0, 0, { color: 0xb61528 });
  // Twin plump crimson ribbon bow loops + twin notched hanging tails
  for (const s of [-1, 1]) {
    col.addSphere('snowFestive', x + s * 0.24 * scale, y + 0.04 * scale, zOut, 0.22 * scale, 0.13 * scale, 0.085 * scale, 8, 6, 0, 0, s * 0.22, { color: 0xc81c32 });
    col.addBox('snowFestive', x + s * 0.14 * scale, y - 0.26 * scale, zOut - facingSign * 0.02 * scale, 0.11 * scale, 0.42 * scale, 0.045 * scale, 0, 0, -s * 0.24, { color: 0xa41224 });
  }
  // Tiny gilded brooch pin in bow center
  col.addSphere('gildedBronze', x, y, zOut + facingSign * 0.08 * scale, 0.045 * scale, 0.045 * scale, 0.03 * scale, 6, 5);
}

function addWroughtIronOpenGate(col, side, fairyPoints, rnd) {
  // Hinged cleanly inside pier reveal at (side * 5.80, 0, 47.34), swung hospitably open +-72 deg toward +Z
  // Leaf length = 1.86m -> tip sits at x = side * (5.80 - 1.86 * cos(72 deg)) = side * 5.225m (>= 5.20m carriageway!)
  // Tip z = 47.34 + 1.86 * sin(72 deg) = 49.11m (1.49m clear of brazier at z=50.6, 2.29m clear of bridge at z<=46.82!)
  const hx = side * 5.80;
  const hz = 47.34;
  const leafLen = 1.86;
  const leafH = 3.85;
  const openRad = 72 * DEG;
  // Direction along gate leaf from hinge toward free tip
  const dirX = -side * Math.cos(openRad);
  const dirZ = Math.sin(openRad);
  const yaw = Math.atan2(-dirZ, dirX);
  const rootM = makeMatrix(hx, 0, hz, yaw);

  const put = (key, rawGeo, localM, opts = {}) => {
    col.add(key, rawGeo, rootM.clone().multiply(localM), opts);
  };

  // Vertical hinge stile & outer lock stile
  put('wroughtIron', new THREE.BoxGeometry(0.085, leafH, 0.085), makeMatrix(0.04, leafH * 0.5, 0));
  put('wroughtIron', new THREE.BoxGeometry(0.085, leafH + 0.18, 0.085), makeMatrix(leafLen - 0.04, (leafH + 0.18) * 0.5, 0));
  put('gildedBronze', new THREE.SphereGeometry(0.075, 8, 6), makeMatrix(0.04, leafH + 0.08, 0));
  put('gildedBronze', new THREE.SphereGeometry(0.09, 8, 6), makeMatrix(leafLen - 0.04, leafH + 0.28, 0));

  // Horizontal wrought-iron rails (bottom plinth, lower kick rail, lock rail, upper frieze rail)
  for (const ry of [0.16, 0.88, 1.85, 3.22, 3.74]) {
    put('wroughtIron', new THREE.BoxGeometry(leafLen, 0.075, 0.075), makeMatrix(leafLen * 0.5, ry, 0));
  }
  // Lower opaque wrought-iron paneled dado with gilded medallion
  put('wroughtIron', new THREE.BoxGeometry(leafLen - 0.14, 0.68, 0.04), makeMatrix(leafLen * 0.5, 0.52, 0));
  put('gildedBronze', new THREE.TorusGeometry(0.22, 0.025, 6, 12), makeMatrix(leafLen * 0.5, 0.52, 0));

  // 7 vertical iron pickets with gilded Baroque spear-finials rising cleanly in an ascending arch
  const pickets = 7;
  for (let i = 1; i <= pickets; i++) {
    const u = i / (pickets + 1);
    const px = u * leafLen;
    const topY = leafH + 0.24 * u;
    put('wroughtIron', new THREE.CylinderGeometry(0.022, 0.024, topY - 0.88, 6), makeMatrix(px, (topY + 0.88) * 0.5, 0));
    put('gildedBronze', new THREE.ConeGeometry(0.046, 0.22, 5), makeMatrix(px, topY + 0.11, 0));
    put('gildedBronze', new THREE.TorusGeometry(0.042, 0.014, 5, 8), makeMatrix(px, 3.48, 0));
  }

  // Champagne-gold Baroque center scrollwork crest & frieze rings
  put('gildedBronze', new THREE.TorusGeometry(0.32, 0.026, 6, 14), makeMatrix(leafLen * 0.5, 2.52, 0));
  put('gildedBronze', new THREE.SphereGeometry(0.09, 8, 6), makeMatrix(leafLen * 0.5, 2.52, 0));
  for (const sx of [-0.42, 0.42]) {
    put('gildedBronze', new THREE.TorusGeometry(0.16, 0.022, 6, 12), makeMatrix(leafLen * 0.5 + sx, 2.52, 0));
  }

  // Subtle garland touch & 3 warm fairy sparkles along gate rail
  for (let k = 0; k < 3; k++) {
    const u = 0.22 + k * 0.28;
    const wp = new THREE.Vector3(u * leafLen, 3.56, 0.08).applyMatrix4(rootM);
    fairyPoints.push({ x: wp.x, y: wp.y, z: wp.z, size: 0.44, phase: rnd() * TAU, kind: 1.0 });
  }
}

function addSuspendedArchChandelier(col, fairyPoints) {
  const cx = 0;
  const cy = CHANDELIER_Y; // 6.88m (soffit crown at 7.52m, bottom finial at 6.60m)
  const cz = ARCH_Z;

  // Ornate gilded suspension rose at barrel soffit crown & vertical link rod
  col.addCyl('gildedBronze', cx, 7.49, cz, 0.22, 0.15, 0.08, 10);
  col.addCyl('gildedBronze', cx, 7.32, cz, 0.026, 0.026, 0.34, 8);
  col.addTorus('gildedBronze', cx, 7.16, cz, 0.08, 0.022, 6, 10);

  // Hexagonal Baroque domed lantern crown & sculpted bottom drop finial (y = 6.60 .. 7.15)
  col.addLathe('gildedBronze', cx, cy + 0.15, cz, [
    [0.36, 0.00], [0.32, 0.06], [0.22, 0.12], [0.09, 0.18], [0.03, 0.24],
  ], 6);
  col.addTorus('gildedBronze', cx, cy + 0.15, cz, 0.36, 0.028, 6, 12, 0, Math.PI * 0.5, 0);
  col.addTorus('gildedBronze', cx, cy - 0.13, cz, 0.28, 0.024, 6, 12, 0, Math.PI * 0.5, 0);
  // 6 gilded cage ribs framing the glowing hexagonal opal lantern core
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const r = 0.31;
    col.addCyl('gildedBronze', cx + Math.cos(a) * r, cy + 0.01, cz + Math.sin(a) * r, 0.018, 0.016, 0.30, 6);
  }
  // Bottom Baroque pine-cone drop finial (lowest tip y = 6.60m)
  col.addLathe('gildedBronze', cx, cy - 0.28, cz, [
    [0.01, 0.00], [0.06, 0.06], [0.09, 0.10], [0.26, 0.15],
  ], 8);

  // Warm glowing frosted-amber glass core inside the gilded lantern cage
  col.addCyl('lanternGlobes', cx, cy + 0.01, cz, 0.27, 0.22, 0.26, 6);

  // Soft golden bloom halo point
  fairyPoints.push({ x: cx, y: cy, z: cz, size: 1.65, phase: 0.4, kind: 0.0 });
}

function addBronzeTripodBrazier(col, x, z, fairyPoints, phase) {
  // Stepped octagonal Carrara-marble plinth rooted cleanly below ground
  col.addCyl('marbleTrim', x, 0.10, z, 0.54, 0.60, 0.28, 8);
  col.addCyl('limestone', x, 0.28, z, 0.48, 0.52, 0.12, 8);
  col.addCyl('marbleTrim', x, 0.36, z, 0.50, 0.49, 0.06, 8);

  // 3 sculpted bronze tripod lion-paw legs with ornate curved knee volutes
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + Math.PI / 6;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const legCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x + ca * 0.39, 0.40, z + sa * 0.39),
      new THREE.Vector3(x + ca * 0.30, 0.78, z + sa * 0.30),
      new THREE.Vector3(x + ca * 0.36, 1.12, z + sa * 0.36),
      new THREE.Vector3(x + ca * 0.46, 1.38, z + sa * 0.46),
    ]);
    col.add('gildedBronze', new THREE.TubeGeometry(legCurve, 10, 0.044, 6, false), null, { worldUV: false });
    // Sculpted bronze lion-paw foot & upper volute boss
    col.addSphere('gildedBronze', x + ca * 0.41, 0.42, z + sa * 0.41, 0.075, 0.055, 0.075, 7, 5);
    col.addSphere('gildedBronze', x + ca * 0.48, 1.34, z + sa * 0.48, 0.068, 0.068, 0.068, 7, 5);
  }
  // Ornate wrought-iron inner ring stretcher & central bronze urn stem
  col.addTorus('wroughtIron', x, 0.84, z, 0.31, 0.025, 6, 14, 0, Math.PI * 0.5, 0);
  col.addLathe('gildedBronze', x, 0.38, z, [
    [0.14, 0.00], [0.09, 0.14], [0.12, 0.34], [0.07, 0.58], [0.16, 0.84], [0.24, 0.94],
  ], 10);

  // Wide gadrooned fluted Baroque bronze fire-bowl (y = 1.26 .. 1.66, outer rim radius 0.52m)
  col.addLathe('gildedBronze', x, 1.26, z, [
    [0.18, 0.00], [0.36, 0.08], [0.49, 0.22], [0.54, 0.35], [0.50, 0.40], [0.43, 0.38], [0.38, 0.26],
  ], 16);
  // Twin decorative bronze ring handles
  for (const s of [-1, 1]) {
    col.addTorus('gildedBronze', x + s * 0.53, 1.46, z, 0.095, 0.020, 6, 10, Math.PI * 0.5, 0, 0);
  }
  // Dark iron fire-grate & glowing warm amber ember bed mound
  col.addCyl('wroughtIron', x, 1.54, z, 0.42, 0.36, 0.08, 12);
  col.addSphere('lanternGlobes', x, 1.56, z, 0.37, 0.14, 0.37, 10, 6);

  fairyPoints.push({ x, y: 1.98, z, size: 1.75, phase, kind: 0.0 });
}

function addParkLanternBollard(col, x, z, fairyPoints, phase, contactStatic, pushRefl) {
  // Octagonal limestone foot plinth
  col.addCyl('limestone', x, 0.16, z, 0.38, 0.44, 0.40, 8);
  col.addCyl('marbleTrim', x, 0.40, z, 0.36, 0.38, 0.09, 8);
  // Turned Carrara-marble classical baluster column shaft (y = 0.44 .. 1.66)
  col.addLathe('marbleTrim', x, 0.44, z, [
    [0.24, 0.00], [0.22, 0.12], [0.16, 0.26], [0.21, 0.54], [0.19, 0.82], [0.14, 1.04], [0.20, 1.16], [0.24, 1.24],
  ], 12);
  col.addTorus('gildedBronze', x, 0.72, z, 0.19, 0.024, 6, 12, 0, Math.PI * 0.5, 0);
  col.addTorus('gildedBronze', x, 1.54, z, 0.18, 0.024, 6, 12, 0, Math.PI * 0.5, 0);
  col.addBox('snowFestive', x, 1.71, z, 0.44, 0.06, 0.44, Math.PI * 0.25, 0, 0, { color: 0xe6f0fc });

  // Wrought-iron collar & hexagonal brass Baroque lantern crown (y = 1.72 .. 2.66)
  col.addCyl('wroughtIron', x, 1.76, z, 0.18, 0.21, 0.12, 6);
  col.addCyl('lanternGlobes', x, 2.04, z, 0.21, 0.16, 0.44, 6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    col.addCyl('gildedBronze', x + Math.cos(a) * 0.20, 2.04, z + Math.sin(a) * 0.20, 0.015, 0.013, 0.46, 5);
  }
  col.addLathe('gildedBronze', x, 2.26, z, [
    [0.27, 0.00], [0.24, 0.07], [0.14, 0.16], [0.05, 0.26], [0.015, 0.40],
  ], 6);
  col.addSphere('snowFestive', x, 2.38, z, 0.19, 0.06, 0.19, 7, 4, 0, 0, 0, { color: 0xe6f0fc });

  fairyPoints.push({ x, y: 2.08, z, size: 1.28, phase, kind: 0.0 });
  contactStatic.push({
    type: 'ellipse',
    x, z,
    rx: 0.50, rz: 0.50,
    yaw: 0,
    strength: 0.54, softness: 0.32, height: 0, visible: true,
  });
  pushRefl(new THREE.CylinderGeometry(0.18, 0.34, 2.40, 6), 0x5c5450, makeMatrix(x, 1.20, z));
}

function populateTriumphalArchAndParkStonework(col, fairyPoints, contactStatic, pushRefl, rnd) {
  // 1. Main Barrel-Arch Vault & Spandrel Wall (soffit raised +0.06m so carved ribs sit strictly at archSoffitY(x)!)
  col.add('limestone', buildArchSpandrelGeo(ARCH_DEPTH, 0.06, 36));
  pushRefl(new THREE.BoxGeometry(15.2, 2.7, 2.2), 0x4b423c, makeMatrix(0, 7.4, ARCH_Z));

  // Richly Coffered Barrel-Arch Soffit: 4 transverse stone ribs + 27 recessed coffer pockets with gilded rosettes!
  const archBays = 9;
  for (let i = 0; i <= archBays; i++) {
    const ang = mix(0.08 * Math.PI, 0.92 * Math.PI, i / archBays);
    const rx = Math.cos(ang) * ARCH_HALF_SPAN;
    const ry = ARCH_SPRING_Y + ARCH_RISE_Y * Math.sin(ang);
    // Tangent along elliptical arch curve
    const tx = -Math.sin(ang) * ARCH_HALF_SPAN;
    const ty = Math.cos(ang) * ARCH_RISE_Y;
    const rotZ = Math.atan2(ty, tx);
    // Carved limestone arch coffer divider rib (centered +0.035m ABOVE soffit so bottom face sits cleanly at archSoffitY)
    col.addBox('marbleTrim', rx, ry + 0.035, ARCH_Z, 0.12, 0.07, ARCH_DEPTH - 0.14, 0, 0, rotZ);

    if (i < archBays) {
      const angMid = mix(0.08 * Math.PI, 0.92 * Math.PI, (i + 0.5) / archBays);
      const mx = Math.cos(angMid) * ARCH_HALF_SPAN;
      const my = ARCH_SPRING_Y + ARCH_RISE_Y * Math.sin(angMid);
      const mtx = -Math.sin(angMid) * ARCH_HALF_SPAN;
      const mty = Math.cos(angMid) * ARCH_RISE_Y;
      const mRotZ = Math.atan2(mty, mtx);
      // Normal pointing radially into the arch ceiling (+upward)
      const nx = Math.cos(angMid) / ARCH_HALF_SPAN;
      const ny = Math.sin(angMid) / ARCH_RISE_Y;
      const nLen = Math.hypot(nx, ny);
      const ux = nx / nLen;
      const uy = ny / nLen;

      // 3 longitudinal coffer rows across the barrel vault depth (z = ARCH_Z - 0.68, ARCH_Z, ARCH_Z + 0.68)
      for (const dz of [-0.68, 0.0, 0.68]) {
        const cx = mx + ux * 0.045;
        const cy = my + uy * 0.045;
        col.addSphere('gildedBronze', cx, cy, ARCH_Z + dz, 0.13, 0.045, 0.13, 7, 5, 0, 0, mRotZ);
      }
    }
  }
  // Longitudinal coffer border strips along the arch underside
  for (const dz of [-1.02, -0.34, 0.34, 1.02]) {
    for (let i = 0; i < 16; i++) {
      const a0 = mix(0.06 * Math.PI, 0.94 * Math.PI, i / 16);
      const a1 = mix(0.06 * Math.PI, 0.94 * Math.PI, (i + 1) / 16);
      const am = (a0 + a1) * 0.5;
      const x0 = Math.cos(a0) * ARCH_HALF_SPAN;
      const y0 = ARCH_SPRING_Y + ARCH_RISE_Y * Math.sin(a0);
      const x1 = Math.cos(a1) * ARCH_HALF_SPAN;
      const y1 = ARCH_SPRING_Y + ARCH_RISE_Y * Math.sin(a1);
      const segLen = Math.hypot(x1 - x0, y1 - y0);
      const rz = Math.atan2(y1 - y0, x1 - x0);
      col.addBox('marbleTrim', (x0 + x1) * 0.5, (y0 + y1) * 0.5 + 0.035, ARCH_Z + dz, segLen + 0.04, 0.065, 0.085, 0, 0, rz);
    }
  }

  // Projecting Carrara-Marble Voussoir Arch Rings, Baroque Keystones & Spandrel Medallions on North & South Facades
  for (const fSign of [-1, 1]) {
    const zFace = ARCH_Z + fSign * (ARCH_DEPTH * 0.5 + 0.04);
    col.add('marbleTrim', buildArchVoussoirGeo(zFace, 0.24, 0.36, 32));

    // Grand Baroque Keystone at arch crown (x = 0, y = 7.66)
    col.addBox('marbleTrim', 0, 7.68, zFace + fSign * 0.10, 0.64, 0.66, 0.34);
    col.addBox('marbleTrim', 0, 7.98, zFace + fSign * 0.14, 0.78, 0.14, 0.42);
    col.addTorus('gildedBronze', 0, 7.68, zFace + fSign * 0.28, 0.18, 0.032, 6, 12);
    col.addSphere('gildedBronze', 0, 7.68, zFace + fSign * 0.28, 0.08, 0.08, 0.05, 8, 6);

    // Flanking gilded Baroque spandrel wreath medallions + pine Christmas garland swags
    for (const s of [-1, 1]) {
      col.addTorus('gildedBronze', s * 4.35, 7.12, zFace + fSign * 0.08, 0.44, 0.046, 7, 16);
      col.addSphere('gildedBronze', s * 4.35, 7.12, zFace + fSign * 0.08, 0.17, 0.17, 0.06, 8, 6);

      // Snow-dusted pine Christmas garland draped lushly across the stone spandrel strictly above the voussoir arch!
      addFestiveGarlandSwag(
        col,
        new THREE.Vector3(s * 0.55, 7.98, zFace),
        new THREE.Vector3(s * 5.35, 7.62, zFace),
        0.24,
        fSign * 0.14,
        rnd,
        fairyPoints,
      );
      // Pier entablature swag between twin Corinthian columns
      addFestiveGarlandSwag(
        col,
        new THREE.Vector3(s * 5.78, 7.46, zFace + fSign * 0.18),
        new THREE.Vector3(s * 7.08, 7.46, zFace + fSign * 0.18),
        0.30,
        fSign * 0.22,
        rnd,
        fairyPoints,
      );
      // Crimson velvet Christmas bow pinned at the outer spandrel swag tie-point
      addCrimsonChristmasBow(col, s * 5.35, 7.62, zFace + fSign * 0.18, fSign, 0.92);
    }
    // Grand focal crimson Christmas bow right on the grand keystone
    addCrimsonChristmasBow(col, 0, 7.72, zFace + fSign * 0.28, fSign, 1.15);
  }

  // 2. Twin Monumental Fluted Corinthian Double-Column Piers (x = +-6.42, z = 48.2, carriageway strictly |x| <= 5.20!)
  for (const s of [-1, 1]) {
    const px = s * 6.42;
    // Broad molded foundation plinths (inner edge strictly at x = s * 5.20!)
    col.addBox('limestone', px + s * 0.09, 0.22, ARCH_Z, 2.58, 0.56, 2.66);
    col.addBox('marbleTrim', px + s * 0.09, 0.54, ARCH_Z, 2.64, 0.12, 2.72);
    // Pedestal dado core (recessed gate pocket on inner wall y = 0..4.35, z in [47.25, 49.15] -> core x in [5.86, 7.62])
    col.addBox('limestone', s * 6.74, 2.86, ARCH_Z, 1.76, 4.72, 2.34);
    // Front & rear pier cheek pilasters defining the carriageway inner plane strictly at |x| = 5.22!
    col.addBox('limestone', s * 5.56, 2.86, ARCH_Z - 1.04, 0.68, 4.72, 0.32);
    col.addBox('limestone', s * 5.56, 2.86, ARCH_Z + 1.04, 0.68, 4.72, 0.32);
    // Solid upper pier body above gate pocket (y = 4.35 .. 5.25)
    col.addBox('limestone', px, 4.82, ARCH_Z, 2.40, 0.92, 2.34);

    // Molded pedestal cap & gilded dado panels
    col.addBox('marbleTrim', px + s * 0.04, 1.24, ARCH_Z, 2.54, 0.14, 2.84);
    col.addBox('gildedBronze', px, 0.88, ARCH_Z + 1.20, 1.88, 0.24, 0.06);
    col.addBox('gildedBronze', px, 0.88, ARCH_Z - 1.20, 1.88, 0.24, 0.06);
    // Carved marble impost cornice wrapping pier at arch springing height y = 5.25m (inner projection stops at |x|=5.20)
    col.addBox('marbleTrim', px + s * 0.06, 5.18, ARCH_Z, 2.52, 0.26, 2.58);
    // Sculpted snow cushion on outer pier ledge
    col.addBox('snowFestive', s * 7.66, 5.34, ARCH_Z, 0.28, 0.08, 2.44, 0, 0, 0, { color: 0xe6f0fc });

    // Sculpted classical gilded imperial urn resting inside a shallow arched niche on outer pier flank
    col.addBox('marbleTrim', s * 7.66, 2.52, ARCH_Z, 0.16, 0.16, 1.08);
    col.addLathe('gildedBronze', s * 7.72, 2.60, ARCH_Z, [
      [0.14, 0.00], [0.09, 0.10], [0.22, 0.32], [0.24, 0.50], [0.13, 0.66], [0.18, 0.78], [0.08, 0.92],
    ], 10);

    // 4 Freestanding 16-Flute Corinthian Columns per pier (2 South z=49.50, 2 North z=46.90 -> 8 grand columns total!)
    for (const zCol of [ARCH_Z - 1.30, ARCH_Z + 1.30]) {
      addCorinthianColumn(col, s * 5.78, zCol, 1.28, 7.82);
      addCorinthianColumn(col, s * 7.08, zCol, 1.28, 7.82);
      // Forward plinth spur supporting the projecting double columns
      col.addBox('limestone', px, 0.66, zCol, 2.30, 1.26, 0.82);
      col.addBox('marbleTrim', px, 1.26, zCol, 2.42, 0.12, 0.92);
    }

    // Twin hospitably open wrought-iron & champagne-gold ornamental gates (+-72 deg)
    addWroughtIronOpenGate(col, s, fairyPoints, rnd);

    // Twin sculpted bronze tripod fire-braziers flanking the southern arrival at (+-5.45, 0, 50.6)
    addBronzeTripodBrazier(col, s * BRAZIER_X, BRAZIER_Z, fairyPoints, s > 0 ? 1.4 : 3.9);

    // Reflection proxy & ground contact AO footprints
    pushRefl(new THREE.BoxGeometry(2.55, 8.6, 2.75), 0x4e443d, makeMatrix(px, 4.30, ARCH_Z));
    pushRefl(new THREE.CylinderGeometry(0.45, 0.42, 1.65, 7), 0x8b6830, makeMatrix(s * BRAZIER_X, 0.82, BRAZIER_Z));
    contactStatic.push({
      type: 'roundedBox', x: px, z: ARCH_Z, rx: 1.48, rz: 1.56, yaw: 0,
      strength: 0.68, softness: 0.46, height: 0, visible: true,
    });
    contactStatic.push({
      type: 'ellipse', x: s * BRAZIER_X, z: BRAZIER_Z, rx: 0.64, rz: 0.64, yaw: 0,
      strength: 0.56, softness: 0.34, height: 0, visible: true,
    });
  }

  // 3. Full-Span Carved Entablature (y = 7.82 .. 8.54m), Snow-Dusted Scrolled Baroque Pediment (y = 8.54 .. 9.60m),
  //    & Radiant Gilded-Bronze 8-Point Imperial Winter Star & Laurel Crest (y = 9.15 .. 10.66m)
  col.addBox('marbleTrim', 0, 7.92, ARCH_Z, 15.80, 0.20, 2.52); // Architrave
  col.addBox('limestone', 0, 8.15, ARCH_Z, 15.54, 0.28, 2.40);  // Frieze
  col.addBox('gildedBronze', 0, 8.15, ARCH_Z + 1.22, 14.80, 0.14, 0.05); // South gilded frieze inlay
  col.addBox('gildedBronze', 0, 8.15, ARCH_Z - 1.22, 14.80, 0.14, 0.05); // North gilded frieze inlay
  col.addBox('marbleTrim', 0, 8.40, ARCH_Z, 16.40, 0.24, 2.86); // Overhanging grand cornice
  col.addBox('snowFestive', 0, 8.56, ARCH_Z, 16.10, 0.10, 2.66, 0, 0, 0, { color: 0xe6f0fc });

  // Resault entablature projections & crowning Baroque urn finials directly above the twin double-column piers!
  for (const s of [-1, 1]) {
    const px = s * 6.42;
    col.addBox('marbleTrim', px, 8.40, ARCH_Z, 2.74, 0.28, 3.36);
    col.addBox('limestone', px, 8.12, ARCH_Z, 2.50, 0.34, 3.12);
    // Attic balustrade die & carved gilded imperial finial urn atop each pier (y = 8.54 .. 9.85m)
    col.addBox('limestone', px, 8.86, ARCH_Z, 2.16, 0.64, 2.16);
    col.addBox('marbleTrim', px, 9.22, ARCH_Z, 2.34, 0.12, 2.34);
    col.addBox('snowFestive', px, 9.31, ARCH_Z, 2.22, 0.08, 2.22, 0, 0, 0, { color: 0xe6f0fc });
    col.addLathe('gildedBronze', px, 9.28, ARCH_Z, [
      [0.24, 0.00], [0.16, 0.10], [0.34, 0.32], [0.32, 0.50], [0.18, 0.64], [0.24, 0.72], [0.06, 0.94],
    ], 10);

    // Snow-dusted Baroque scrolled swan-neck pediment wings
    col.add('marbleTrim', buildBaroquePedimentWingGeo(s, 1.62));
    // Sculpted gilded volute rosette at each swan-neck scroll eye
    for (const fSign of [-1, 1]) {
      col.addTorus('gildedBronze', s * 1.46, 9.30, ARCH_Z + fSign * 0.84, 0.16, 0.032, 6, 12);
    }
    // Thick snow drift pillows hugging the sloping Baroque pediment curves
    for (let k = 0; k < 5; k++) {
      const u = (k + 0.5) / 5;
      const sx = s * mix(1.55, 4.55, u);
      const sy = mix(9.58, 8.66, Math.pow(u, 1.35));
      col.addSphere('snowFestive', sx, sy + 0.06, ARCH_Z, 0.44, 0.11, 0.80, 7, 5, 0, 0, -s * 0.24, { color: 0xe8f2ff });
    }
  }

  // Radiant Gilded-Bronze 8-Point Imperial Winter Star & Open Laurel Crest at (0, 10.18, 48.2)
  addEightPointImperialStarCrest(col, 0, 9.88, ARCH_Z);
  pushRefl(new THREE.OctahedronGeometry(0.90, 0), 0xdcb256, makeMatrix(0, 10.18, ARCH_Z));

  // Suspended Gilded Archway Chandelier Lantern at (0, 6.88, 48.2)
  addSuspendedArchChandelier(col, fairyPoints);

  // 4. Four Carved Marble & Brass Park Lantern Bollards at (+-7.4, 0, 52.8) and (+-12.2, 0, 49.4)
  const bollardCoords = [
    [-7.4, 52.8, 0.6],
    [7.4, 52.8, 2.1],
    [-12.2, 49.4, 3.5],
    [12.2, 49.4, 5.0],
  ];
  for (const [bx, bz, ph] of bollardCoords) {
    addParkLanternBollard(col, bx, bz, fairyPoints, ph, contactStatic, pushRefl);
  }
}

// ---------------------------------------------------------------- Part 2: Cruising Venetian Royal Gondola
function buildGondolaHullGeo() {
  // Sleek curved Venetian gondola hull: length 5.16m (z in [-2.58, +2.58]), max half-width 0.54m, double-ended rocker
  const stations = [
    // [z, halfW, keelY, gunwaleY]
    [-2.58, 0.02, 0.44, 0.62],
    [-2.20, 0.18, 0.16, 0.48],
    [-1.60, 0.39, 0.04, 0.42],
    [-0.85, 0.52, 0.00, 0.40],
    [0.00,  0.54, 0.00, 0.39],
    [0.85,  0.51, 0.00, 0.40],
    [1.60,  0.37, 0.05, 0.45],
    [2.18,  0.17, 0.18, 0.54],
    [2.58,  0.02, 0.46, 0.68],
  ];
  // Cross-section profile points around the hull shell (outer bottom -> outer gunwale -> inner lip -> floor)
  const ringCount = 9;
  const positions = [];
  const indices = [];

  for (let i = 0; i < stations.length; i++) {
    const [z, hw, ky, gy] = stations[i];
    const midY = mix(ky, gy, 0.42);
    const floorY = ky + 0.09;
    const pts = [
      [0.0, ky - 0.075],
      [hw * 0.68, ky - 0.038],
      [hw, midY],
      [hw * 0.96, gy],
      [hw * 0.85, gy],
      [hw * 0.66, floorY],
      [-hw * 0.66, floorY],
      [-hw * 0.85, gy],
      [-hw * 0.96, gy],
      [-hw, midY],
      [-hw * 0.68, ky - 0.038],
    ];
    for (const [x, y] of pts) {
      positions.push(x, y, z);
    }
  }
  const m = 11;
  for (let i = 0; i < ringCount - 1; i++) {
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
  geo.setIndex(indices);
  const flat = geo.toNonIndexed();
  geo.dispose();
  flat.computeVertexNormals();
  return flat;
}

function buildVenetianFerroGeo() {
  // Authentic Venetian ferro di prua (curved prow blade with 6 forward comb teeth, rear tooth & sweeping halberd crest)
  const s = new THREE.Shape();
  s.moveTo(0.0, 0.0);
  s.lineTo(0.06, 0.0);
  // Front S-neck rising to the 6 sestieri comb teeth
  s.bezierCurveTo(0.05, 0.24, 0.14, 0.34, 0.14, 0.42);
  // 6 crisp forward comb teeth
  for (let i = 0; i < 6; i++) {
    const y0 = 0.42 + i * 0.062;
    s.lineTo(0.28, y0 + 0.008);
    s.lineTo(0.28, y0 + 0.036);
    s.lineTo(0.14, y0 + 0.044);
  }
  // Sweeping upper Doge-cap halberd blade crest
  s.bezierCurveTo(0.16, 0.88, 0.34, 0.94, 0.30, 1.04);
  s.bezierCurveTo(0.20, 1.12, -0.02, 1.06, -0.08, 0.90);
  // Rearward neck with single rear Giudecca tooth
  s.bezierCurveTo(-0.04, 0.80, 0.04, 0.72, 0.04, 0.62);
  s.lineTo(-0.08, 0.60);
  s.lineTo(-0.08, 0.56);
  s.lineTo(0.04, 0.54);
  s.bezierCurveTo(0.04, 0.36, -0.04, 0.20, 0.0, 0.0);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.036, bevelEnabled: false, curveSegments: 8 });
  geo.translate(0, 0, -0.018);
  // Rotate so shape X points along +Z (bow forward) and thickness lies along X
  geo.rotateY(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function gunwaleCurve(s) {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(s * 0.24, 0.48, -2.05),
    new THREE.Vector3(s * 0.44, 0.43, -1.25),
    new THREE.Vector3(s * 0.53, 0.42, 0.0),
    new THREE.Vector3(s * 0.42, 0.45, 1.25),
    new THREE.Vector3(s * 0.22, 0.54, 2.02),
  ]);
}

// One unlit, vertex-coloured draw, with linear HDR lantern cores in the same geometry.
function buildGondolaReflection() {
  const parts = [];
  function add(raw, color, matrix, gain = 1) {
    const part = normalizeGeo(raw);
    if (matrix) part.applyMatrix4(matrix);
    paintVertexColor(part, color);
    const rgb = part.attributes.color.array;
    if (gain !== 1) for (let i = 0; i < rgb.length; i++) rgb[i] *= gain;
    parts.push(part);
  }
  add(buildGondolaHullGeo(), 0x422536);
  add(new THREE.BoxGeometry(0.06, 0.90, 0.15), 0xeab86a, makeMatrix(0, 0.96, 2.48));
  add(new THREE.CylinderGeometry(0.15, 0.21, 1.32, 6), 0x23233a, makeMatrix(-0.06, 1.08, -1.78));
  add(new THREE.SphereGeometry(0.16, 6, 4), 0x553135, makeMatrix(-0.06, 1.78, -1.78));
  add(new THREE.CylinderGeometry(0.53, 0.53, 1.68, 8, 1, false, 0, Math.PI),
    0xba1832, makeMatrix(0, 1.32, 0.03, Math.PI / 2, 0, Math.PI / 2, 0.50, 1, 1));
  // The mirror sees the lining from below the half-cylinder.
  add(new THREE.BoxGeometry(0.98, 0.035, 1.68), 0x82152b, makeMatrix(0, 1.34, 0.03));
  for (const side of [-1, 1]) {
    add(new THREE.TubeGeometry(gunwaleCurve(side), 8, 0.026, 4), 0xd6954c);
    add(new THREE.BoxGeometry(0.05, 0.08, 1.72), 0xffad4c, makeMatrix(side * 0.50, 1.31, 0.03));
    for (const z of [-0.68, 0.74]) {
      add(new THREE.CylinderGeometry(0.07, 0.10, 0.87, 5), 0xa21c2d, makeMatrix(side * 0.45, 0.88, z));
    }
    for (let k = 0; k < 7; k++) {
      add(new THREE.OctahedronGeometry(0.061), 0xffcd77, makeMatrix(side * 0.54, 1.27, -0.78 + k * 0.27), 1.64);
    }
  }
  add(new THREE.SphereGeometry(0.14, 7, 5), 0xffc468, makeMatrix(0, 0.86, 2.16), 2.10);
  add(new THREE.SphereGeometry(0.12, 6, 4), 0xff9c47, makeMatrix(0, 0.54, 0.12), 1.70);
  const proxy = new THREE.Mesh(mergeBucket(parts), new THREE.MeshBasicMaterial({ vertexColors: true }));
  proxy.name = 'Gateway_GondolaReflection';
  return proxy;
}

function buildVenetianGondolaSystem(parentGroup, gondolaU, fairyPoints, hitTargets, rnd) {
  const gondolaRoot = new THREE.Group();
  gondolaRoot.name = 'Gateway_GondolaRoot';
  parentGroup.add(gondolaRoot);

  const parts = [];
  const pushPart = (rawGeo, hexColor, matrix = null, wood = 0, velvet = 0, emission = 0) => {
    const g = normalizeGeo(rawGeo, false);
    if (matrix) g.applyMatrix4(matrix);
    paintVertexColor(g, hexColor);
    setAttrVec3(g, 'aPartMask', wood, velvet, emission);
    parts.push(g);
  };

  // 1. Ebony-lacquered sleek Venetian hull + warm mahogany floorboards & decked fore/aft platforms
  pushPart(buildGondolaHullGeo(), 0x412932, null, 1);
  pushPart(new THREE.BoxGeometry(0.68, 0.05, 2.35), 0x6e3924, makeMatrix(0, 0.13, 0.0), 1);
  pushPart(new THREE.BoxGeometry(0.46, 0.06, 0.92), 0x60321f, makeMatrix(0, 0.36, -1.74), 1); // Stern poppa deck
  pushPart(new THREE.BoxGeometry(0.42, 0.06, 0.82), 0x60321f, makeMatrix(0, 0.42, 1.72), 1);  // Bow deck

  // 2. Iconic curved silver-gold Venetian ferro prow blade & carved stern finial
  pushPart(buildVenetianFerroGeo(), 0xefe0b6, makeMatrix(0, 0.46, 2.38), 0, 0, 0.15);
  pushPart(new THREE.CylinderGeometry(0.03, 0.055, 0.36, 7), 0xe6be62, makeMatrix(0, 0.68, -2.42, 0, -0.28, 0));

  // 3. Carved gilded gunwale scrollwork rails & twin brass seahorse-scroll accents + starboard forcola oarlock
  for (const s of [-1, 1]) {
    pushPart(new THREE.TubeGeometry(gunwaleCurve(s), 20, 0.024, 6, false), 0xf4c16a, null, 0, 0, 0.064);
    // Decorative Baroque gilded seahorse/scroll bosses flanking the cabin
    pushPart(new THREE.TorusGeometry(0.11, 0.024, 6, 10), 0xf0c664, makeMatrix(s * 0.52, 0.51, 0.94, Math.PI * 0.5, 0, 0));
    pushPart(new THREE.TorusGeometry(0.11, 0.024, 6, 10), 0xf0c664, makeMatrix(s * 0.52, 0.51, -0.94, Math.PI * 0.5, 0, 0));
  }
  // Carved gilded forcola oarlock on starboard stern rail (pivot point = (0.48, 0.56, -1.30))
  pushPart(new THREE.CylinderGeometry(0.038, 0.048, 0.24, 7), 0xd8a84e, makeMatrix(0.46, 0.50, -1.30));
  pushPart(new THREE.TorusGeometry(0.065, 0.022, 6, 10, Math.PI), 0xeec462, makeMatrix(0.48, 0.60, -1.30, 0, 0, Math.PI));

  // 4. Crimson-velvet passenger seats & arched felze canopy with champagne-gold fringe & warm interior glow
  pushPart(new THREE.BoxGeometry(0.76, 0.16, 0.58), 0xaa1730, makeMatrix(0, 0.28, -0.28), 0, 1); // Plush velvet seat cushion
  pushPart(new THREE.BoxGeometry(0.76, 0.42, 0.14), 0x951429, makeMatrix(0, 0.52, -0.58, 0, -0.18, 0), 0, 1); // Seat backrest
  pushPart(new THREE.BoxGeometry(0.72, 0.08, 0.26), 0xaa1730, makeMatrix(0, 0.26, 0.44), 0, 1); // Footstool cushion

  for (const x of [-0.18, 0.18]) {
    pushPart(new THREE.SphereGeometry(1, 10, 6), 0xbc1f3a, makeMatrix(x, 0.36, -0.27, 0, 0, 0, 0.19, 0.065, 0.25), 0, 1);
    pushPart(new THREE.SphereGeometry(1, 10, 6), 0xb51932, makeMatrix(x, 0.55, -0.51, 0, -0.18, 0, 0.19, 0.18, 0.055), 0, 1);
    pushPart(new THREE.SphereGeometry(0.016, 6, 4), 0xe5aa50, makeMatrix(x, 0.55, -0.455));
  }

  // 4 slender gilded corner colonnettes supporting arched crimson-velvet canopy (z in [-0.78, +0.86], y = 0.42 .. 1.48)
  for (const sx of [-0.46, 0.46]) {
    for (const sz of [-0.74, 0.80]) {
      pushPart(new THREE.CylinderGeometry(0.022, 0.026, 0.92, 6), 0xedc05e, makeMatrix(sx, 0.88, sz));
    }
  }
  // Solid arched crimson-velvet vaulted canopy shell (watertight outward normals on both top & underside)
  const canopyShape = new THREE.Shape();
  const cSegs = 14;
  for (let i = 0; i <= cSegs; i++) {
    const a = mix(0.06 * Math.PI, 0.94 * Math.PI, i / cSegs);
    const px = Math.cos(a) * 0.53;
    const py = Math.sin(a) * 0.27;
    if (i === 0) canopyShape.moveTo(px, py);
    else canopyShape.lineTo(px, py);
  }
  for (let i = cSegs; i >= 0; i--) {
    const a = mix(0.06 * Math.PI, 0.94 * Math.PI, i / cSegs);
    const px = Math.cos(a) * 0.47;
    const py = Math.sin(a) * 0.22;
    canopyShape.lineTo(px, py);
  }
  canopyShape.closePath();
  const canopyVault = new THREE.ExtrudeGeometry(canopyShape, { depth: 1.68, bevelEnabled: false, curveSegments: 1 });
  canopyVault.translate(0, 0, -0.84);
  canopyVault.computeVertexNormals();
  pushPart(canopyVault, 0x921226, makeMatrix(0, 1.32, 0.03));
  for (const s of [-1, 1]) {
    pushPart(new THREE.BoxGeometry(0.05, 0.11, 1.72), 0xf0c45e, makeMatrix(s * 0.50, 1.31, 0.03));
    // Tied-back crimson velvet side curtains framing the cozy interior
    pushPart(new THREE.CylinderGeometry(0.06, 0.11, 0.82, 7), 0x8e1226, makeMatrix(s * 0.45, 0.88, -0.68, 0, 0, -s * 0.12));
    pushPart(new THREE.CylinderGeometry(0.06, 0.10, 0.82, 7), 0x8e1226, makeMatrix(s * 0.45, 0.88, 0.74, 0, 0, -s * 0.10));
  }
  for (const sz of [-0.82, 0.88]) {
    pushPart(new THREE.TorusGeometry(0.50, 0.032, 6, 14, Math.PI), 0xf2c866, makeMatrix(0, 1.33, sz, 0, 0, 0, 1.0, 0.48, 1.0));
  }
  // Golden canopy finial crest & warm glowing cabin table lantern
  pushPart(new THREE.SphereGeometry(0.075, 8, 6), 0xf2c866, makeMatrix(0, 1.62, 0.03));
  pushPart(new THREE.SphereGeometry(0.085, 8, 6), 0xffcf74, makeMatrix(0, 0.54, 0.12), 0, 0, 0.92);

  // 5. Warm Glowing Bow Lantern on curved gilded shepherd's-crook bracket (zLocal = +2.02)
  const hookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.45, 1.88),
    new THREE.Vector3(0.0, 0.86, 1.94),
    new THREE.Vector3(0.0, 1.08, 2.08),
    new THREE.Vector3(0.0, 0.98, 2.16),
  ]);
  pushPart(new THREE.TubeGeometry(hookCurve, 10, 0.022, 6, false), 0xedc05e);
  pushPart(new THREE.CylinderGeometry(0.09, 0.07, 0.20, 6), 0xffd27c, makeMatrix(0, 0.86, 2.16), 0, 0, 1.0);
  pushPart(new THREE.ConeGeometry(0.11, 0.09, 6), 0xedc05e, makeMatrix(0, 1.00, 2.16));
  pushPart(new THREE.ConeGeometry(0.08, 0.07, 6), 0xedc05e, makeMatrix(0, 0.72, 2.16, 0, 0, Math.PI));

  // A small solid bead holds its shape when the point halo reaches its pixel cap.
  function canopyPearl(x, y, z) {
    pushPart(new THREE.OctahedronGeometry(0.027), 0xffdfa4, makeMatrix(x, y, z), 0, 0, 0.88);
    fairyPoints.push({ x, y, z, size: 0.31, phase: rnd() * TAU, kind: 2.0 });
  }
  for (const s of [-1, 1]) {
    for (let k = 0; k < 7; k++) {
      const u = k / 6;
      const lz = mix(-0.78, 0.84, u);
      const sag = Math.sin(u * Math.PI * 2) * 0.04;
      canopyPearl(s * 0.54, 1.30 - Math.abs(sag), lz);
    }
  }
  // Arch front/back fairy strand crowns + bright warm bow lantern & interior cabin glow halos
  for (const sz of [-0.82, 0.88]) {
    for (let k = 1; k <= 3; k++) {
      const a = (k / 4) * Math.PI;
      canopyPearl(Math.cos(a) * 0.51, 1.33 + Math.sin(a) * 0.26, sz + Math.sign(sz) * 0.034);
    }
  }
  fairyPoints.push({ x: 0, y: 0.86, z: 2.16, size: 1.35, phase: 1.1, kind: 2.0 }); // Warm bow lantern halo
  fairyPoints.push({ x: 0, y: 0.62, z: 0.12, size: 0.95, phase: 2.7, kind: 2.0 }); // Warm cabin lantern halo

  // 6. Silhouetted Winter Gondolier standing proudly on the stern deck (zLocal = -1.78, yBase = 0.39)
  const gx = -0.06;
  const gz = -1.78;
  // Lower legs & boots planted firmly on stern poppa deck
  pushPart(new THREE.CylinderGeometry(0.055, 0.05, 0.62, 7), 0x131722, makeMatrix(gx - 0.10, 0.70, gz + 0.04, 0, 0.06, 0.04));
  pushPart(new THREE.CylinderGeometry(0.055, 0.05, 0.62, 7), 0x131722, makeMatrix(gx + 0.10, 0.70, gz - 0.06, 0, -0.08, -0.04));
  // Animate only the final vertex ranges in the merged draw. The depth pass sees
  // the same normals and positions as the colour pass, including both hand grips.
  const ranges = [];
  function beginJoint() {
    const start = parts.reduce((count, g) => count + g.attributes.position.count, 0);
    const transform = new THREE.Matrix4();
    ranges.push({ start, transform });
    return transform;
  }
  const torso = beginJoint();
  pushPart(new THREE.CylinderGeometry(0.16, 0.22, 0.72, 9), 0x162036, makeMatrix(gx, 1.24, gz));
  pushPart(new THREE.CylinderGeometry(0.185, 0.19, 0.10, 9), 0xa8162a, makeMatrix(gx, 1.12, gz)); // Crimson sash
  pushPart(new THREE.ConeGeometry(0.28, 0.34, 10), 0x1a2640, makeMatrix(gx, 1.48, gz)); // Shoulder cape
  pushPart(new THREE.CylinderGeometry(0.08, 0.10, 0.09, 8), 0xede6d8, makeMatrix(gx, 1.62, gz)); // Ivory scarf
  // Sculpted head & iconic broad-brimmed Venetian gondolier hat with crimson-gold ribbon
  pushPart(new THREE.SphereGeometry(0.115, 9, 7), 0xdcb498, makeMatrix(gx, 1.74, gz + 0.02));
  pushPart(new THREE.CylinderGeometry(0.25, 0.26, 0.026, 12), 0x201a20, makeMatrix(gx, 1.82, gz + 0.02, 0, -0.08, 0.04));
  pushPart(new THREE.CylinderGeometry(0.125, 0.135, 0.09, 10), 0x201a20, makeMatrix(gx, 1.87, gz + 0.02, 0, -0.08, 0.04));
  pushPart(new THREE.CylinderGeometry(0.132, 0.136, 0.028, 10), 0xb81a2e, makeMatrix(gx, 1.84, gz + 0.02, 0, -0.08, 0.04));
  // Build the shaft and both gloves in one coordinate frame, +Y toward the handle.
  const oar = beginJoint();
  pushPart(new THREE.CylinderGeometry(0.022, 0.026, 2.38, 8), 0xc4955c, makeMatrix(0, -0.04, 0));
  pushPart(new THREE.BoxGeometry(0.15, 0.56, 0.034), 0xc89a60, makeMatrix(0, -0.95, 0));
  pushPart(new THREE.CylinderGeometry(0.029, 0.029, 0.09, 7), 0xb81a2e, makeMatrix(0, -0.62, 0));
  const grips = [1.035, 0.78];
  for (const grip of grips) {
    pushPart(new THREE.SphereGeometry(0.061, 8, 6), 0x60342a, makeMatrix(0, grip, 0, 0, 0, 0, 0.90, 1.18, 1));
    pushPart(new THREE.SphereGeometry(0.029, 6, 4), 0x86503b, makeMatrix(0.033, grip + 0.012, 0.035));
  }
  const armLength = 0.32;
  const arms = grips.map((grip, i) => {
    const upper = beginJoint();
    pushPart(new THREE.CylinderGeometry(0.055, 0.068, armLength, 8), 0x20304b);
    pushPart(new THREE.SphereGeometry(0.056, 7, 5), 0x20304b, makeMatrix(0, armLength / 2, 0));
    const fore = beginJoint();
    pushPart(new THREE.CylinderGeometry(0.042, 0.056, armLength, 8), 0x192641);
    pushPart(new THREE.CylinderGeometry(0.048, 0.049, 0.034, 8), 0xd29849, makeMatrix(0, 0.105, 0));
    return { upper, fore, grip, side: i ? 1 : -1 };
  });

  const mergedGeo = mergeBucket(parts);
  const { position, normal } = mergedGeo.attributes;
  for (const attr of [position, normal]) attr.setUsage(THREE.DynamicDrawUsage);
  const movingStart = ranges[0].start * 3;
  const restPosition = position.array.slice(movingStart);
  const restNormal = normal.array.slice(movingStart);
  ranges.forEach((range, i) => {
    const end = ranges[i + 1]?.start ?? position.count;
    range.pos = new THREE.BufferAttribute(position.array.subarray(range.start * 3, end * 3), 3);
    range.norm = new THREE.BufferAttribute(normal.array.subarray(range.start * 3, end * 3), 3);
  });
  const up = new THREE.Vector3(0, 1, 0);
  const handle = new THREE.Vector3(), pivot = new THREE.Vector3(0.48, 0.56, -1.30);
  const shoulder = new THREE.Vector3(), hand = new THREE.Vector3(), elbow = new THREE.Vector3();
  const axis = new THREE.Vector3(), bend = new THREE.Vector3(), rotation = new THREE.Quaternion();
  const hipOrigin = new THREE.Matrix4().makeTranslation(-gx, -1, -gz);
  function sleeve(matrix, a, b) {
    axis.subVectors(b, a).normalize();
    matrix.makeRotationFromQuaternion(rotation.setFromUnitVectors(up, axis));
    matrix.setPosition(axis.lerpVectors(a, b, 0.5));
  }
  function row(phase) {
    const sweep = Math.sin(phase);
    torso.makeRotationX(0.11 * sweep).setPosition(gx, 1, gz).multiply(hipOrigin);
    // Feather the blade through the waterline on the recovery stroke.
    const lift = Math.cos(phase);
    handle.set(-0.60 - 0.12 * lift, 0.78 - 0.10 * lift, -0.19 + 0.18 * sweep).normalize();
    oar.makeRotationFromQuaternion(rotation.setFromUnitVectors(up, handle)).setPosition(pivot);
    for (const { upper, fore, grip, side } of arms) {
      shoulder.set(gx + side * 0.15, 1.48, gz).applyMatrix4(torso);
      hand.copy(pivot).addScaledVector(handle, grip);
      // Equal-length two-link IK. Project the elbow pole off the shoulder-to-hand axis.
      const reach = axis.subVectors(hand, shoulder).length();
      axis.normalize();
      bend.set(side * 0.65, -1, -0.28);
      bend.addScaledVector(axis, -bend.dot(axis)).normalize();
      elbow.lerpVectors(shoulder, hand, 0.5)
        .addScaledVector(bend, Math.sqrt(Math.max(0, armLength ** 2 - reach ** 2 / 4)));
      sleeve(upper, shoulder, elbow);
      sleeve(fore, elbow, hand);
    }
    position.array.set(restPosition, movingStart);
    normal.array.set(restNormal, movingStart);
    for (const range of ranges) {
      range.pos.applyMatrix4(range.transform);
      range.norm.transformDirection(range.transform);
    }
    for (const attr of [position, normal]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(movingStart, restPosition.length);
      attr.needsUpdate = true;
    }
  }
  const gondolaMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.20,
    envMapIntensity: 1.18,
  });
  gondolaMat.onBeforeCompile = (shader) => {
    shader.uniforms.uLanternBoost = gondolaU.uLanternBoost;
    shader.uniforms.uBowWaveBoost = gondolaU.uBowWaveBoost;
    shader.uniforms.uWarmTint = gondolaU.uWarmTint;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aPartMask;
        varying vec3 vFinish, vLocal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFinish = aPartMask;
        vLocal = position;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uLanternBoost;
        uniform float uBowWaveBoost;
        uniform vec3 uWarmTint;
        varying vec3 vFinish, vLocal;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float grainCoord = 175.0 * (vLocal.y + 0.32 * abs(vLocal.x)) + 1.8 * sin(vLocal.z * 3.8);
        float grain = sin(grainCoord + 0.48 * sin(2.3 * grainCoord)) * (1.0 - smoothstep(1.0, 3.1, fwidth(grainCoord)));
        diffuseColor.rgb *= 1.0 + 0.10 * grain * vFinish.x;
        roughnessFactor += 0.044 * grain * vFinish.x + 0.39 * vFinish.y;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float bowLight = exp(-2.2 * abs(vLocal.z - 2.16));
        float bowSpot = smoothstep(1.55, 2.08, vLocal.z);
        totalEmissiveRadiance += vFinish.x * (vec3(0.015, 0.008, 0.009)
          + vec3(0.039, 0.016, 0.005) * bowLight * (1.0 + 0.35 * uLanternBoost + 0.92 * uBowWaveBoost));
        totalEmissiveRadiance += vec3(0.045, 0.003, 0.007) * vFinish.y;
        totalEmissiveRadiance += uWarmTint * vFinish.z * (1.15 + 0.55 * uLanternBoost + 0.85 * uBowWaveBoost * (0.24 + 0.76 * bowSpot));`)
      .replace('#include <opaque_fragment>', `outgoingLight = clamp(outgoingLight, 0.0, 2.1484375);
        #include <opaque_fragment>`);
  };
  gondolaMat.shadowSide = THREE.BackSide;

  const gondolaMesh = new THREE.Mesh(mergedGeo, gondolaMat);
  gondolaMesh.name = 'Gateway_Gondola';
  gondolaMesh.castShadow = true;
  gondolaMesh.receiveShadow = true;
  gondolaRoot.add(gondolaMesh);

  // Keep the quad exactly horizontal. Speed changes the envelope, never the waterline.
  const wakeGeo = new THREE.PlaneGeometry(5.4, 10.8);
  wakeGeo.rotateX(-Math.PI * 0.5);
  wakeGeo.translate(0, 0, -2.65);
  const vertices = wakeGeo.attributes.position;
  for (let i = 0; i < vertices.count; i++) vertices.setY(i, 0);
  const wakeMat = new THREE.ShaderMaterial({
    uniforms: {
      ...fogUniforms,
      uTime: gondolaU.uTime,
      uWakeSpeed: gondolaU.uWakeSpeed,
      uLanternBoost: gondolaU.uLanternBoost,
      uWarmTint: gondolaU.uWarmTint,
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      varying vec2 vBoat;
      varying vec3 vWorld;
      void main() {
        vBoat = position.xz;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform float uTime, uWakeSpeed, uLanternBoost;
      uniform vec3 uWarmTint;
      varying vec2 vBoat;
      varying vec3 vWorld;
      void main() {
        float aft = -vBoat.y;
        float beam = abs(vBoat.x);
        float reach = 3.0 + 4.0 * uWakeSpeed;
        float radial = abs(length(vWorld.xz) - 40.5);
        float envelope = smoothstep(-2.1, 0.1, aft) * invSmooth(1.8, reach, aft)
                       * invSmooth(2.05, 2.65, beam) * invSmooth(2.32, 3.05, radial);
        // Kelvin half-angle ~19.47 degrees, measured from the stern in metres.
        float tail = max(0.0, aft - 1.35);
        float arm = beam - 0.47 - 0.35 * tail;
        float inner = beam - 0.25 - 0.21 * tail;
        float crests = exp(-82.0 * arm * arm) + 0.44 * exp(-116.0 * inner * inner);
        float pulse = 0.52 + 0.48 * cos(13.0 * arm + 2.2 * aft - uTime * 3.8);
        float foam = vnoise(vec2(vBoat.x * 6.0, aft * 4.2 - uTime * 1.8));
        float wash = exp(-4.8 * beam * beam) * smoothstep(1.42, 2.52, aft);
        float alpha = uWakeSpeed * envelope * (crests * pulse * 0.22 + wash * 0.085) * (0.4 + 0.6 * foam);
        if (alpha < 0.001) discard;
        vec3 col = mix(vec3(0.36, 0.64, 0.93), uWarmTint, 0.50 + uLanternBoost * 0.20);

        // Additive-safe exponential fog transmittance (NEVER mix toward non-zero fog color on AdditiveBlending!)
        float dist = length(vWorld - cameraPosition);
        float fogTrans = exp(-safePow(dist * uFogDen, 1.48));
        vec3 lit = col * alpha * fogTrans;
        gl_FragColor = vec4(clamp(lit, 0.0, 1.65), 1.0);
      }`,
  });
  const wakeMesh = new THREE.Mesh(wakeGeo, wakeMat);
  wakeMesh.name = 'Gateway_GondolaWake';
  wakeMesh.castShadow = false;
  wakeMesh.receiveShadow = false;
  wakeMesh.renderOrder = 2;
  parentGroup.add(wakeMesh);

  // Moving clickable hitbox attached to gondolaRoot (0 draw calls!)
  const gondolaHit = new THREE.Mesh(
    new THREE.BoxGeometry(1.78, 2.18, 5.85),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  gondolaHit.name = 'Gateway_GondolaHit';
  gondolaHit.position.set(0, 1.05, 0);
  gondolaHit.castShadow = false;
  gondolaHit.receiveShadow = false;
  gondolaHit.userData.royalGondola = true;
  gondolaHit.userData.gatewayKind = 'gondola';
  gondolaRoot.add(gondolaHit);
  hitTargets.push(gondolaHit);

  return { gondolaRoot, gondolaMesh, wakeMesh, row };
}

// ---------------------------------------------------------------- Part 3: 14 Floating Lotus Water-Lanterns (West Moat)
function buildSingleLotusPetalGeo(len, width, cupDepth) {
  // Sculpted 3D cupped diamond lotus petal extending along +Z and curving upward along +Y
  const positions = [
    // Base to mid-left / mid-right / mid-center
    0, 0, 0,   -width * 0.48, cupDepth * 0.55, len * 0.46,   0, cupDepth * 0.16, len * 0.52,
    0, 0, 0,   0, cupDepth * 0.16, len * 0.52,   width * 0.48, cupDepth * 0.55, len * 0.46,
    // Mid to graceful pointed tip
    -width * 0.48, cupDepth * 0.55, len * 0.46,   0, cupDepth * 1.15, len,   0, cupDepth * 0.16, len * 0.52,
    0, cupDepth * 0.16, len * 0.52,   0, cupDepth * 1.15, len,   width * 0.48, cupDepth * 0.55, len * 0.46,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildFloatingLotusLanterns(parentGroup, lotusU, reflLightCoords, rnd) {
  // 14 graceful drifted spots across West Crescent Moat (r in [38.2, 42.8], theta in [-60 deg, -17.5 deg])
  const lotusSpots = [
    [-18.0, 39.2], [-21.8, 41.9], [-25.5, 38.6], [-29.0, 41.2], [-32.4, 42.5],
    [-35.8, 39.0], [-39.2, 41.6], [-42.6, 38.4], [-45.8, 42.4], [-49.0, 39.8],
    [-52.2, 41.8], [-55.0, 38.5], [-57.6, 42.2], [-59.4, 40.2],
  ];

  const geos = [];
  for (let i = 0; i < lotusSpots.length; i++) {
    const [deg, r] = lotusSpots[i];
    const ang = deg * DEG;
    const cx = Math.sin(ang) * r;
    const cz = Math.cos(ang) * r;
    const scale = 0.88 + rnd() * 0.26;
    const ph = rnd() * TAU;
    const driftSpeed = 0.72 + rnd() * 0.46;

    const pushLotusPart = (rawGeo, hexColor, localM, kindVal) => {
      const g = normalizeGeo(rawGeo, false);
      g.applyMatrix4(localM);
      paintVertexColor(g, hexColor);
      setAttrVec3(g, 'aLotusCenter', cx, GONDOLA_SURFACE_Y, cz);
      setAttrVec3(g, 'aLotusMeta', ph, driftSpeed, kindVal); // kind: 0=pad, 1=frosted petal, 2=gold petal, 3=amber core
      geos.push(g);
    };

    // Floating dark emerald-jade lily pad disc with delicate golden rim
    pushLotusPart(new THREE.CylinderGeometry(0.41 * scale, 0.43 * scale, 0.025, 10), 0x16382b, makeMatrix(0, 0.01, 0), 0.0);
    pushLotusPart(new THREE.TorusGeometry(0.39 * scale, 0.016 * scale, 5, 12), 0xe6be5c, makeMatrix(0, 0.024, 0, 0, Math.PI * 0.5, 0), 2.0);

    // 8 Outer Frosted-Crystal Lotus Petals
    for (let p = 0; p < 8; p++) {
      const a = (p / 8) * TAU + ph;
      const m = makeMatrix(Math.sin(a) * 0.06 * scale, 0.03, Math.cos(a) * 0.06 * scale, a, -0.32, 0, scale, scale, scale);
      pushLotusPart(buildSingleLotusPetalGeo(0.34, 0.20, 0.14), 0xd8ecff, m, 1.0);
    }

    // 6 Inner Gold-Leaf Cupped Petals
    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * TAU + ph + 0.32;
      const m = makeMatrix(Math.sin(a) * 0.04 * scale, 0.05, Math.cos(a) * 0.04 * scale, a, -0.82, 0, scale, scale, scale);
      pushLotusPart(buildSingleLotusPetalGeo(0.24, 0.16, 0.15), 0xf3c760, m, 2.0);
    }

    // Glowing Warm Amber Lotus Candle Core
    pushLotusPart(new THREE.SphereGeometry(0.095 * scale, 8, 6), 0xffcf72, makeMatrix(0, 0.13 * scale, 0, 0, 0, 0, 1.0, 1.18, 1.0), 3.0);

    reflLightCoords.push({ x: cx, y: 0.18, z: cz, size: 0.78 * scale, phase: ph });
  }

  const merged = mergeBucket(geos);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...fogUniforms,
      uTime: lotusU.uTime,
      uWind: lotusU.uWind,
      uGain: lotusU.uGain,
      uCanalWaveAge: lotusU.uCanalWaveAge,
      uCanalWaveAmp: lotusU.uCanalWaveAmp,
      uWarmTint: lotusU.uWarmTint,
      uMoonDir: { value: MOON_DIR },
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec3 color;
      attribute vec3 aLotusCenter;
      attribute vec3 aLotusMeta;
      uniform float uTime, uWind, uCanalWaveAge, uCanalWaveAmp;
      varying vec3 vColor, vNormal, vWorld;
      varying float vKind, vFlicker, vLocalR, vWaveBloom;
      void main() {
        float ph = aLotusMeta.x;
        float spd = aLotusMeta.y;
        vKind = aLotusMeta.z;

        // Sequential West-Bank Canal Wave awakening (ordered by arc angle from -18 deg near bridge to -59.4 deg)
        float lotusAng = atan(aLotusCenter.x, aLotusCenter.z);
        float lotusOrder = clamp((-lotusAng - 0.30) / 0.76, 0.0, 1.0);
        float wakeT = 1.05 + lotusOrder * 2.55;
        float lAge = uCanalWaveAge - wakeT;
        float lRise = smoothstep(0.0, 0.34, lAge);
        float lCrest = exp(-pow((lAge - 0.28) / 0.38, 2.0));
        float lFade = 1.0 - smoothstep(4.10, 5.00, uCanalWaveAge);
        vWaveBloom = uCanalWaveAmp * lRise * lFade * (0.78 + 0.56 * lCrest);

        // Gentle bobbing, wave rocking, and curved crescent azimuthal drift (+ tender ripple lift as wave arrives)
        float driftAng = sin(uTime * 0.16 * spd + ph) * (0.011 + 0.005 * uWind);
        float cD = cos(driftAng), sD = sin(driftAng);
        vec3 baseCenter = vec3(
          aLotusCenter.x * cD + aLotusCenter.z * sD,
          aLotusCenter.y + sin(uTime * 1.45 * spd + ph) * 0.020 + 0.024 * lCrest * lRise * uCanalWaveAmp * lFade,
          -aLotusCenter.x * sD + aLotusCenter.z * cD
        );

        float rockX = sin(uTime * 1.18 * spd + ph * 1.3) * 0.065;
        float rockZ = cos(uTime * 0.96 * spd + ph * 2.1) * 0.065;
        float cx = cos(rockX), sx = sin(rockX);
        float cz = cos(rockZ), sz = sin(rockZ);

        vec3 p = position;
        p = vec3(p.x, p.y * cx - p.z * sx, p.y * sx + p.z * cx);
        p = vec3(p.x * cz - p.y * sz, p.x * sz + p.y * cz, p.z);

        vec3 n = normal;
        n = vec3(n.x, n.y * cx - n.z * sx, n.y * sx + n.z * cx);
        n = vec3(n.x * cz - n.y * sz, n.x * sz + n.y * cz, n.z);

        vLocalR = length(position.xz);
        vColor = color;
        vFlicker = 0.88 + 0.12 * sin(uTime * 3.8 * spd + ph * 4.0) * cos(uTime * 2.1 + ph);

        vec4 wp = modelMatrix * vec4(baseCenter + p, 1.0);
        vWorld = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * n);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform float uGain;
      uniform vec3 uWarmTint, uMoonDir;
      varying vec3 vColor, vNormal, vWorld;
      varying float vKind, vFlicker, vLocalR, vWaveBloom;
      void main() {
        vec3 N = safeNormalize3(gl_FrontFacing ? vNormal : -vNormal);
        vec3 V = safeNormalize3(cameraPosition - vWorld);
        float ndl = max(dot(N, uMoonDir), 0.0);
        float fres = safePow(clamp(1.0 - max(dot(N, V), 0.0), 0.0, 1.0), 3.0);
        float wb = clamp(vWaveBloom, 0.0, 1.4);

        vec3 col = vColor * (0.28 + 0.55 * ndl);
        // Inner warm candle subsurface glow radiating outward through frosted crystal & gold petals
        float coreFalloff = exp(-vLocalR * 5.2);
        if (vKind > 2.5) {
          col = mix(uWarmTint, vec3(1.0, 0.97, 0.86), clamp(0.45 + 0.34 * wb, 0.0, 0.88)) * ((1.55 + 0.72 * wb) * vFlicker * uGain);
        } else if (vKind > 1.5) {
          // Gold-leaf inner petals catching candle firelight + moonlit glint + sequential canal wave bloom
          col += uWarmTint * (0.62 + 0.68 * coreFalloff) * (1.0 + 0.92 * wb) * vFlicker * uGain
               + vec3(1.0, 0.90, 0.58) * (fres * 0.38 + 0.30 * wb);
        } else if (vKind > 0.5) {
          // Frosted-crystal outer petals with translucent warm amber heart & icy rim
          col += uWarmTint * (0.26 + 0.72 * coreFalloff) * (1.0 + 1.15 * wb) * vFlicker * uGain
               + vec3(1.0, 0.88, 0.56) * (0.24 * wb)
               + vec3(0.68, 0.86, 1.0) * fres * 0.48;
        } else {
          // Lily pad base catching reflected amber lotus light & water-wave shimmer
          col += uWarmTint * (coreFalloff * 0.28 + 0.30 * wb) * uGain;
        }

        float dist = length(vWorld - cameraPosition);
        col = applyFog(col, dist);
        gl_FragColor = vec4(clamp(col, 0.0, 2.12), 1.0);
      }`,
  });

  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'Gateway_LotusLanterns';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  parentGroup.add(mesh);
  return mesh;
}

// ---------------------------------------------------------------- Part 4: 6 Sculpted Outer Royal Park Trees
function buildOuterRoyalParkTrees(parentGroup, treeU, fairyPoints, contactStatic, pushRefl, rnd) {
  // 6 sculpted trees along outer moat embankment: r in [47.6, 52.8], theta = -24/+29 deg, +-41 deg, +-57 deg
  // (theta measured from +Z toward +X: x = sin(theta) * r, z = cos(theta) * r)
  // East inner willow nudged to theta = +29 deg, r = 50.2 -> (24.34, 43.91) so its trunk & canopy stay clear of
  // the left edge of the Gondola postcard view (flyPreset('gondola')) at the default gondola station.
  const treeSpecs = [
    { deg: -24, r: 49.4, style: 'willow',  h: 7.7, seed: 101 },
    { deg: +29, r: 50.2, style: 'willow',  h: 7.9, seed: 102 },
    { deg: -41, r: 48.4, style: 'cypress', h: 8.6, seed: 103 },
    { deg: +41, r: 48.4, style: 'cypress', h: 8.4, seed: 104 },
    { deg: -57, r: 51.4, style: 'willow',  h: 8.0, seed: 105 },
    { deg: +57, r: 51.4, style: 'willow',  h: 8.2, seed: 106 },
  ];

  const geos = [];
  const pushTreePart = (rawGeo, hexColor, matrix, swayFactor, treePhase, jitter = 0.08) => {
    const g = normalizeGeo(rawGeo, false);
    if (matrix) g.applyMatrix4(matrix);
    paintVertexColor(g, hexColor, jitter, rnd);
    setAttrVec2(g, 'aSway', swayFactor, treePhase);
    geos.push(g);
  };

  for (let ti = 0; ti < treeSpecs.length; ti++) {
    const sp = treeSpecs[ti];
    const ang = sp.deg * DEG;
    const tx = Math.sin(ang) * sp.r;
    const tz = Math.cos(ang) * sp.r;
    const tPhase = ti * 1.15 + 0.4;
    const s = sp.h / 7.8;

    if (sp.style === 'willow') {
      // Snow-Draped Winter Birch-Willow: tapered organic trunk -> 3-5 forking limbs (+ secondary branch forks)
      // -> limb-anchored layered drooping bough tiers, each topped with a matching snow cap (no dome, no icicles).
      const leanX = (rnd() - 0.5) * 0.42;
      const leanZ = (rnd() - 0.5) * 0.42;
      const forkY = 2.75 * s;
      const fx = tx + leanX * 0.80;
      const fz = tz + leanZ * 0.80;
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(tx, -0.08, tz),
        new THREE.Vector3(tx + leanX * 0.28, 1.05 * s, tz + leanZ * 0.28),
        new THREE.Vector3(tx + leanX * 0.58, 1.98 * s, tz + leanZ * 0.58),
        new THREE.Vector3(fx, forkY, fz),
      ]);
      pushTreePart(buildTaperedTubeGeo(trunkCurve, 8, 8, 0.30 * s, 0.19 * s), 0x5d4f47, null, 0.04, tPhase, 0.12);
      // Root flare buttress
      pushTreePart(new THREE.CylinderGeometry(0.28 * s, 0.50 * s, 0.62 * s, 8), 0x50423b, makeMatrix(tx, 0.24 * s, tz), 0.0, tPhase);

      const fp = new THREE.Vector3();
      const addSnowBough = (anchor, ba, len, w, th, droop, tilt, sway, toneIdx) => {
        const m = makeMatrix(anchor.x, anchor.y, anchor.z, -ba, 0, tilt);
        const ph = tPhase + ba;
        // Frosted sage-willow weeping bough pad
        pushTreePart(buildDroopingBoughGeo(len, w, th, droop, 9, 5), toneIdx % 2 === 0 ? 0x4b7061 : 0x416457, m, sway, ph, 0.10);
        // Draped snow cap hugging the upper surface of the drooping bough
        const snowGeo = buildDroopingBoughGeo(len * 0.92, w * 0.84, th * 0.56, droop * 0.89, 9, 5);
        snowGeo.translate(len * 0.03, th * 0.54, 0);
        pushTreePart(snowGeo, 0xeaf4ff, m, sway, ph, 0.04);

        // Warm champagne-gold fairy lights tucked cleanly under drooping bough tip & mid-arch
        fp.set(len * 0.96, -droop * 0.92 - 0.08 * s, 0).applyMatrix4(m);
        fairyPoints.push({ x: fp.x, y: fp.y, z: fp.z, size: 0.50, phase: rnd() * TAU, kind: 1.0 });
        fp.set(len * 0.58, -droop * 0.34 - th * 0.92, 0).applyMatrix4(m);
        fairyPoints.push({ x: fp.x, y: fp.y, z: fp.z, size: 0.56, phase: rnd() * TAU, kind: 1.0 });
      };

      // 3-5 forking primary limbs rising from the crotch, each carrying stepped lower/mid/upper drooping boughs
      const limbCount = 3 + ((sp.seed + ti) % 3); // 4, 3, 5, 4 across the four park willows
      const limbBase = rnd() * TAU;
      for (let l = 0; l < limbCount; l++) {
        const la = limbBase + (l / limbCount) * TAU + (rnd() - 0.5) * 0.38;
        const cl = Math.cos(la);
        const sl = Math.sin(la);
        const reach = (1.35 + rnd() * 0.42) * s;
        const topY = (5.75 + rnd() * 0.72) * s;
        const limbCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(fx, forkY - 0.22 * s, fz),
          new THREE.Vector3(fx + cl * reach * 0.36, forkY + 0.92 * s, fz + sl * reach * 0.36),
          new THREE.Vector3(fx + cl * reach * 0.76, forkY + 2.02 * s, fz + sl * reach * 0.76),
          new THREE.Vector3(fx + cl * reach, topY, fz + sl * reach),
        ]);
        pushTreePart(buildTaperedTubeGeo(limbCurve, 8, 6, 0.145 * s, 0.036 * s), 0x62534b, null, 0.18, tPhase + la, 0.10);

        // Two forked secondary branches per primary limb -> carry the lower & mid weeping snow-draped bough tiers
        const pMid = limbCurve.getPointAt(0.45);
        for (let fIdx = 0; fIdx < 2; fIdx++) {
          const fsgn = fIdx === 0 ? -1 : 1;
          const fa = la + fsgn * (0.50 + rnd() * 0.26);
          const twR = (1.55 + rnd() * 0.32) * s;
          const twigEnd = new THREE.Vector3(
            fx + Math.cos(fa) * twR,
            pMid.y + (0.48 + fIdx * 0.32 + (rnd() - 0.5) * 0.18) * s,
            fz + Math.sin(fa) * twR,
          );
          const twigCurve = new THREE.CatmullRomCurve3([
            pMid.clone(),
            new THREE.Vector3(
              mix(pMid.x, twigEnd.x, 0.55),
              pMid.y + (0.68 + fIdx * 0.18) * s,
              mix(pMid.z, twigEnd.z, 0.55),
            ),
            twigEnd,
          ]);
          pushTreePart(buildTaperedTubeGeo(twigCurve, 6, 5, 0.068 * s, 0.019 * s), 0x695950, null, 0.30, tPhase + fa, 0.10);

          // Lower tier weeping snow-draped bough anchored on outer half of secondary fork
          const lowAnchor = twigCurve.getPointAt(0.52);
          const lowLen = (1.42 + rnd() * 0.28) * s;
          addSnowBough(
            lowAnchor,
            fa + (rnd() - 0.5) * 0.28,
            lowLen,
            0.88 * s,
            0.22 * s,
            lowLen * 0.62,
            0.18,
            0.56,
            l + fIdx,
          );
        }

        // Mid-upper tier layered boughs fanning from upper-limb shoulder (u = 0.78)
        const pUpper = limbCurve.getPointAt(0.78);
        for (const sideSgn of [-1, 1]) {
          const ma = la + sideSgn * (0.34 + rnd() * 0.22);
          const midLen = (1.28 + rnd() * 0.24) * s;
          addSnowBough(
            pUpper,
            ma,
            midLen,
            0.78 * s,
            0.20 * s,
            midLen * 0.50,
            0.24,
            0.66,
            l + (sideSgn > 0 ? 1 : 0),
          );
        }

        // Upper crown tier bough crowning each primary limb tip (organic multi-tuft winter silhouette)
        const pTip = limbCurve.getPointAt(1.0);
        const topLen = (1.02 + rnd() * 0.24) * s;
        addSnowBough(
          pTip,
          la + (rnd() - 0.5) * 0.36,
          topLen,
          0.70 * s,
          0.19 * s,
          topLen * 0.36,
          0.30,
          0.76,
          l,
        );
      }

      // Slender central ascending leader limb splitting into 2 graceful asymmetrical crown boughs (no dome sphere!)
      const crownX = fx + leanX * 0.18;
      const crownZ = fz + leanZ * 0.18;
      const leaderCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(fx, forkY - 0.10 * s, fz),
        new THREE.Vector3(crownX + leanX * 0.14, 4.95 * s, crownZ + leanZ * 0.14),
        new THREE.Vector3(crownX + leanX * 0.24, 6.85 * s, crownZ + leanZ * 0.24),
      ]);
      pushTreePart(buildTaperedTubeGeo(leaderCurve, 7, 5, 0.095 * s, 0.024 * s), 0x62534b, null, 0.40, tPhase, 0.10);
      const leaderTop = leaderCurve.getPointAt(0.95);
      for (let c = 0; c < 3; c++) {
        const ca = limbBase + 0.55 + (c / 3) * TAU + (rnd() - 0.5) * 0.35;
        const cLen = (0.88 + rnd() * 0.22) * s;
        addSnowBough(
          new THREE.Vector3(leaderTop.x, leaderTop.y - (c === 0 ? 0.0 : 0.22 * s), leaderTop.z),
          ca,
          cLen,
          0.62 * s,
          0.18 * s,
          cLen * 0.34,
          0.28,
          0.82,
          c,
        );
      }

      contactStatic.push({
        type: 'ellipse', x: tx, z: tz, rx: 2.85 * s, rz: 2.85 * s, yaw: 0,
        strength: 0.52, softness: 0.70, height: 0, visible: true,
      });
      pushRefl(new THREE.SphereGeometry(2.65 * s, 8, 6), 0x2b3e45, makeMatrix(tx, 4.9 * s, tz, 0, 0, 0, 1.0, 1.1, 1.0));
    } else {
      // Frosted Royal Cypress: stately sculpted tiered evergreen spire richly flocked with alpine snow & fairy spirals!
      pushTreePart(new THREE.CylinderGeometry(0.14 * s, 0.28 * s, 2.2 * s, 7), 0x4c3a32, makeMatrix(tx, 1.0 * s, tz), 0.0, tPhase);

      const tiers = 7;
      for (let k = 0; k < tiers; k++) {
        const u = k / (tiers - 1);
        const ty = (1.65 + u * 5.85) * s;
        const rad = mix(1.42, 0.32, Math.pow(u, 0.92)) * s;
        const th = mix(1.65, 1.05, u) * s;
        // Rich winter evergreen cypress foliage crown
        pushTreePart(
          new THREE.ConeGeometry(rad, th, 9),
          k % 2 === 0 ? 0x2a6446 : 0x337356,
          makeMatrix(tx, ty, tz, k * 0.55),
          0.18 + u * 0.55,
          tPhase,
          0.10,
        );
        // Sculpted snow-flocked upper snow hood sitting proudly outside & above every cypress tier!
        pushTreePart(
          new THREE.ConeGeometry(rad * 0.62, th * 0.60, 9),
          0xe8f3ff,
          makeMatrix(tx, ty + th * 0.20 + 0.04 * s, tz, k * 0.55),
          0.22 + u * 0.55,
          tPhase,
          0.04,
        );
      }

      // Spiraling warm champagne-gold fairy-light curtain draped gracefully down the royal cypress spire!
      const spiralPts = 42;
      for (let k = 0; k < spiralPts; k++) {
        const u = k / (spiralPts - 1);
        const fy = mix(1.45, 7.65, u) * s;
        const fr = mix(1.46, 0.26, Math.pow(u, 0.92)) * s + 0.06;
        const fa = u * TAU * 4.5 + tPhase;
        fairyPoints.push({
          x: tx + Math.cos(fa) * fr,
          y: fy,
          z: tz + Math.sin(fa) * fr,
          size: mix(0.60, 0.46, u),
          phase: rnd() * TAU,
          kind: 1.0,
        });
      }

      contactStatic.push({
        type: 'ellipse', x: tx, z: tz, rx: 1.55 * s, rz: 1.55 * s, yaw: 0,
        strength: 0.56, softness: 0.54, height: 0, visible: true,
      });
      pushRefl(new THREE.ConeGeometry(1.45 * s, 7.4 * s, 7), 0x203835, makeMatrix(tx, 4.4 * s, tz));
    }
  }

  const merged = mergeBucket(geos);
  const treeMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: new THREE.Color(0x1a2430),
    emissiveIntensity: 0.35,
    roughness: 0.84,
    metalness: 0.03,
    envMapIntensity: 0.85,
  });
  treeMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = treeU.uTime;
    shader.uniforms.uWind = treeU.uWind;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aSway;
        uniform float uTime, uWind;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float swayAmp = aSway.x * (0.045 + 0.065 * uWind);
        transformed.x += sin(uTime * 1.15 + aSway.y + position.y * 0.45) * swayAmp;
        transformed.z += cos(uTime * 0.92 + aSway.y * 1.3 + position.y * 0.35) * swayAmp * 0.75;`,
      );
  };
  treeMat.shadowSide = THREE.BackSide;

  const mesh = new THREE.Mesh(merged, treeMat);
  mesh.name = 'Gateway_ParkTrees';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parentGroup.add(mesh);
  return mesh;
}

// ---------------------------------------------------------------- Part 5: Animated Brazier Flame Plumes (HDR <= 2.1!)
function buildBrazierFlames(parentGroup, fxU) {
  // 3 intersecting curved volumetric flame ribbons + 1 inner glowing core cone per brazier (merged into 1 draw call!)
  const geos = [];
  for (const s of [-1, 1]) {
    const bx = s * BRAZIER_X;
    const bz = BRAZIER_Z;
    const phase = s > 0 ? 0.4 : 2.9;

    // 3 crossed vertical flame planes with radial curve
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI + s * 0.25;
      const plane = new THREE.PlaneGeometry(0.76, 1.35, 3, 10);
      plane.translate(0, 0.62, 0);
      const g = normalizeGeo(plane, false);
      g.applyMatrix4(makeMatrix(bx, 1.56, bz, a));
      setAttrVec2(g, 'aFlameMeta', phase + k * 1.1, 0.0);
      geos.push(g);
    }
    // Inner warm core flame teardrop cone
    const core = new THREE.ConeGeometry(0.24, 0.88, 8, 6, true);
    core.translate(0, 0.42, 0);
    const cg = normalizeGeo(core, false);
    cg.applyMatrix4(makeMatrix(bx, 1.54, bz));
    setAttrVec2(cg, 'aFlameMeta', phase + 4.2, 1.0);
    geos.push(cg);
  }

  const merged = mergeBucket(geos);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...fogUniforms,
      uTime: fxU.uTime,
      uWind: fxU.uWind,
      uArchBoost: fxU.uArchBoost,
      uGain: fxU.uGain,
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec2 aFlameMeta;
      uniform float uTime, uWind, uArchBoost;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying float vPhase, vCore;
      void main() {
        vUv = uv;
        vPhase = aFlameMeta.x;
        vCore = aFlameMeta.y;

        float h = clamp(uv.y, 0.0, 1.0);
        float flareScale = 1.0 + uArchBoost * 0.52;
        vec3 p = position;
        float relY = max(0.0, p.y - 1.54);
        p.y = 1.54 + relY * flareScale;

        // Gentle turbulent upward flame dance reacting to winter breeze
        float sway = (0.075 + 0.085 * uWind) * safePow(clamp(h, 0.0, 1.0), 1.35);
        p.x += sin(uTime * 5.2 + vPhase + h * 5.5) * sway + uWind * 0.06 * h * h;
        p.z += cos(uTime * 4.4 + vPhase * 1.4 + h * 4.8) * sway;

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform float uTime, uArchBoost, uGain;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying float vPhase, vCore;
      void main() {
        float h = clamp(vUv.y, 0.0, 1.0);
        float radial = vCore > 0.5 ? (0.35 * h) : abs(vUv.x - 0.5) * 2.0;

        float nA = vnoise(vec2(vUv.x * 4.2 + vPhase, h * 4.8 - uTime * 3.6));
        float nB = vnoise(vec2(vUv.x * 8.5 - vPhase * 0.7, h * 9.0 - uTime * 5.8));
        float turb = nA * 0.65 + nB * 0.35;

        // Sculpted tapered teardrop tongue silhouette
        float widthMask = mix(0.88, 0.14, safePow(h, 0.78)) + (turb - 0.5) * 0.28 * h;
        float edge = 1.0 - smoothstep(widthMask * 0.35, max(widthMask, 0.08), radial);
        float baseFade = smoothstep(0.0, 0.14, h);
        float tipFade = 1.0 - smoothstep(0.62, 0.99, h + (0.45 - turb) * 0.22);
        float plume = edge * baseFade * tipFade;
        if (plume < 0.008) discard;

        // Rich incandescent amber-gold core transitioning to deep ruby-orange flame tips
        vec3 deepOrange = vec3(1.00, 0.26, 0.04);
        vec3 warmAmber  = vec3(1.00, 0.64, 0.14);
        vec3 whiteGold  = vec3(1.00, 0.94, 0.68);
        vec3 col = mix(deepOrange, warmAmber, smoothstep(0.05, 0.62, plume * (1.0 - h * 0.55)));
        col = mix(col, whiteGold, smoothstep(0.55, 0.95, plume * (1.0 - h * 0.68) + vCore * 0.28));

        float intensity = plume * (0.95 + 0.58 * uArchBoost) * mix(0.75, 1.08, uGain);
        float dist = length(vWorld - cameraPosition);
        vec3 outCol = applyFog(col * intensity, dist);
        // Strictly clamped <= 2.05 (< 2.1 HDR budget, zero FP16 overflow!)
        gl_FragColor = vec4(clamp(outCol, 0.0, 2.05), 1.0);
      }`,
  });

  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'Gateway_BrazierFlames';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 3;
  parentGroup.add(mesh);
  return mesh;
}

// ---------------------------------------------------------------- Part 6: Unified Fairy-Light Curtains & Lantern Halos
function buildUnifiedFairyLights(parentGroup, fairyPoints, fxU) {
  const n = fairyPoints.length;
  const posArr = new Float32Array(n * 3);
  const metaArr = new Float32Array(n * 3); // [size, phase, kind (0=static halo, 1=sway fairy, 2=gondola-attached)]

  for (let i = 0; i < n; i++) {
    const p = fairyPoints[i];
    posArr[i * 3] = p.x;
    posArr[i * 3 + 1] = p.y;
    posArr[i * 3 + 2] = p.z;
    metaArr[i * 3] = p.size;
    metaArr[i * 3 + 1] = p.phase;
    metaArr[i * 3 + 2] = p.kind;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('aMeta', new THREE.BufferAttribute(metaArr, 3));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...fogUniforms,
      uTime: fxU.uTime,
      uWind: fxU.uWind,
      uPixel: fxU.uPixel,
      uGain: fxU.uGain,
      uArchBoost: fxU.uArchBoost,
      uGondolaBoost: fxU.uGondolaBoost,
      uBowWaveBoost: fxU.uBowWaveBoost,
      uWarmTint: fxU.uWarmTint,
      uGondolaMat: fxU.uGondolaMat,
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec3 aMeta;
      uniform float uTime, uWind, uPixel, uArchBoost, uGondolaBoost, uBowWaveBoost;
      uniform mat4 uGondolaMat;
      varying float vDist, vPhase, vKind, vBowBoost;
      void main() {
        float sz = aMeta.x;
        vPhase = aMeta.y;
        vKind = aMeta.z;
        vBowBoost = (vKind > 1.5 && position.z > 1.5) ? uBowWaveBoost : 0.0;

        vec3 wp = position;
        if (vKind > 1.5) {
          // Rigidly ride on the cruising Venetian Royal Gondola with zero CPU buffer re-uploads!
          wp = (uGondolaMat * vec4(position, 1.0)).xyz;
        } else if (vKind > 0.5) {
          float sway = (0.045 + 0.065 * uWind);
          wp.x += sin(uTime * 1.25 + vPhase + position.y * 0.5) * sway;
          wp.z += cos(uTime * 1.02 + vPhase * 1.2 + position.y * 0.4) * sway * 0.7;
        }

        vec4 mv = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = max(-mv.z, 0.5);
        vDist = d;
        float boost = (vKind > 1.5) ? (1.0 + 0.35 * uGondolaBoost + 0.52 * vBowBoost) : (1.0 + 0.28 * uArchBoost);
        float maxSize = (vKind > 1.5 && sz < 0.5) ? 15.0 : 40.0;
        gl_PointSize = clamp((1.55 * sz * boost) / (d * max(uPixel, 1e-5)), 2.0, maxSize);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform float uTime, uGain, uArchBoost, uGondolaBoost;
      uniform vec3 uWarmTint;
      varying float vDist, vPhase, vKind, vBowBoost;
      void main() {
        vec2 q = (gl_PointCoord - 0.5) * 2.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;

        float core = exp(-r2 * 11.0) * 0.62;
        float halo = exp(-r2 * 2.9) * 0.34;
        float twinkle = 0.78 + 0.22 * sin(uTime * 2.9 + vPhase * 5.0);
        float boost = (vKind > 1.5) ? (1.0 + 0.52 * uGondolaBoost + 0.68 * vBowBoost) : (1.0 + 0.42 * uArchBoost);

        vec3 warmGold = mix(uWarmTint, vec3(1.0, 0.94, 0.76), clamp(core * 1.35 + 0.25 * vBowBoost, 0.0, 1.0));
        float energy = (core + halo) * twinkle * uGain * boost;
        if (energy < 0.005) discard;

        // Fog attenuates additive glow gracefully with distance
        float fogFade = exp(-vDist * uFogDen * 0.42);
        vec3 col = warmGold * energy * fogFade;
        gl_FragColor = vec4(clamp(col, 0.0, 1.75), 1.0);
      }`,
  });

  const pts = new THREE.Points(geo, mat);
  pts.name = 'Gateway_FairyLights';
  pts.castShadow = false;
  pts.receiveShadow = false;
  pts.frustumCulled = false; // gondola points move across East Crescent Moat
  pts.renderOrder = 3;
  parentGroup.add(pts);
  return pts;
}

// ---------------------------------------------------------------- Part 7: Interactive Celebrations (Arch Cascade + Gondola Serenade & 12 River-Lanterns!)
function buildInteractiveMagicFX(parentGroup, fxU, rnd) {
  // Single Points draw call housing:
  //   Group 0 (160 pts): Arch 4.5s Golden Starlight Cascade from Imperial Star Crest (0, 9.88, 48.2)
  //   Group 1 (108 pts): Gondola 5.5s Venetian Serenade warm golden musical stardust swirl
  //   Group 2 (12 pts):  Gondola 5.5s 12 Rising Glowing Mini River-Lanterns drifting up from the boat!
  //   Group 3 (56 pts):  Canal Wave 5.0s golden starlight water-skimming glints sweeping East Gondola -> Bridge Arch -> West 14 Lotuses!
  const nArch = 160;
  const nSwirl = 108;
  const nLanterns = 12;
  const nCanalWave = 56;
  const total = nArch + nSwirl + nLanterns + nCanalWave;

  const posArr = new Float32Array(total * 3);
  const seedArr = new Float32Array(total * 4); // [delay/u, angle, radial/speed, groupId (0/1/2)]

  let idx = 0;
  // Group 0: Arch starlight cascade sparks
  for (let i = 0; i < nArch; i++, idx++) {
    const spreadX = (rnd() - 0.5) * 14.2;
    const isCrestBurst = i < 52;
    posArr[idx * 3] = isCrestBurst ? (rnd() - 0.5) * 1.6 : spreadX;
    posArr[idx * 3 + 1] = isCrestBurst ? 9.88 + (rnd() - 0.5) * 0.9 : 8.55 + (rnd() - 0.5) * 0.5;
    posArr[idx * 3 + 2] = ARCH_Z + (rnd() - 0.5) * 2.2;
    seedArr[idx * 4] = rnd() * 0.85;       // staggered launch delay
    seedArr[idx * 4 + 1] = rnd() * TAU;    // phase / radial angle
    seedArr[idx * 4 + 2] = 0.75 + rnd() * 0.85; // speed / size variation
    seedArr[idx * 4 + 3] = 0.0;
  }

  // Group 1: Gondola Serenade warm golden musical stardust swirl
  for (let i = 0; i < nSwirl; i++, idx++) {
    const u = i / nSwirl;
    posArr[idx * 3] = (rnd() - 0.5) * 0.8;
    posArr[idx * 3 + 1] = 0.65 + rnd() * 0.85;
    posArr[idx * 3 + 2] = (rnd() - 0.5) * 3.6;
    seedArr[idx * 4] = u * 1.15;
    seedArr[idx * 4 + 1] = u * TAU * 3.0 + rnd() * 0.5;
    seedArr[idx * 4 + 2] = 0.85 + rnd() * 0.85;
    seedArr[idx * 4 + 3] = 1.0;
  }

  // Group 2: Exact 12 rising glowing mini river-lanterns drifting gently upward from the Venetian gondola!
  for (let i = 0; i < nLanterns; i++, idx++) {
    const a = (i / nLanterns) * TAU;
    posArr[idx * 3] = Math.cos(a) * (0.45 + rnd() * 0.65);
    posArr[idx * 3 + 1] = 0.78 + (i % 3) * 0.16;
    posArr[idx * 3 + 2] = Math.sin(a) * (1.25 + rnd() * 0.95);
    seedArr[idx * 4] = (i / nLanterns) * 1.05; // graceful staggered takeoff
    seedArr[idx * 4 + 1] = a + rnd() * 0.8;
    seedArr[idx * 4 + 2] = 0.90 + rnd() * 0.35; // rise velocity
    seedArr[idx * 4 + 3] = 2.0;
  }

  // Group 3: 56 golden starlight canal-wave glints sweeping along the curved canal arc from East (+38 deg)
  // through the Venetian bridge arch (0 deg) across all 14 West-bank floating lotus lanterns (-18..-60 deg)
  for (let i = 0; i < nCanalWave; i++, idx++) {
    const u = i / Math.max(1, nCanalWave - 1);
    const deg = mix(38.0, -60.5, u) + (rnd() - 0.5) * 2.2;
    const rad = MOAT_R_MID + (rnd() - 0.5) * 4.4;
    const a = deg * DEG;
    posArr[idx * 3] = Math.sin(a) * rad;
    posArr[idx * 3 + 1] = MOAT_WATER_Y + 0.14 + rnd() * 0.18;
    posArr[idx * 3 + 2] = Math.cos(a) * rad;
    seedArr[idx * 4] = 0.22 + u * 3.42;        // sequential arc launch delay
    seedArr[idx * 4 + 1] = rnd() * TAU;        // shimmer phase
    seedArr[idx * 4 + 2] = 0.78 + rnd() * 0.62; // scale / float lift
    seedArr[idx * 4 + 3] = 3.0;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('aFxSeed', new THREE.BufferAttribute(seedArr, 4));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...fogUniforms,
      uTime: fxU.uTime,
      uWind: fxU.uWind,
      uPixel: fxU.uPixel,
      uArchAge: fxU.uArchAge,
      uGondolaAge: fxU.uGondolaAge,
      uCanalWaveAge: fxU.uCanalWaveAge,
      uCanalWaveAmp: fxU.uCanalWaveAmp,
      uGondolaFxPos: fxU.uGondolaFxPos,
      uGondolaLaunchPos: fxU.uGondolaLaunchPos,
      uWarmTint: fxU.uWarmTint,
      uSparkTint: fxU.uSparkTint,
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec4 aFxSeed;
      uniform float uTime, uWind, uPixel, uArchAge, uGondolaAge, uCanalWaveAge, uCanalWaveAmp;
      uniform vec3 uGondolaFxPos, uGondolaLaunchPos;
      varying float vAlpha, vKind, vPhase, vDist;
      void main() {
        float delay = aFxSeed.x;
        float ang = aFxSeed.y;
        float spd = aFxSeed.z;
        vKind = aFxSeed.w;
        vPhase = ang;

        vec3 wp = position;
        float a = 0.0;
        float ptSize = 0.0;

        if (vKind < 0.5) {
          // Arch 4.5s Golden Starlight Cascade
          float tLoc = uArchAge - delay;
          float dur = 3.55;
          if (tLoc > 0.0 && tLoc < dur) {
            float u = clamp(tLoc / dur, 0.0, 1.0);
            float env = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.66, 1.0, u));
            float radialOut = (1.0 - exp(-tLoc * 1.4)) * (0.85 + 1.45 * spd);
            wp.x += cos(ang) * radialOut + sin(uTime * 2.2 + ang) * 0.35 * u;
            wp.z += sin(ang) * radialOut * 0.65;
            wp.y += 1.45 * tLoc * exp(-tLoc * 1.3) - 1.15 * tLoc * tLoc * (0.45 + 0.35 * spd);
            wp.y = max(0.25, wp.y);
            a = env;
            ptSize = mix(1.05, 0.45, u) * spd;
          }
        } else if (vKind < 1.5) {
          // Gondola 5.5s Venetian Serenade musical golden stardust double-helix swirl
          float tLoc = uGondolaAge - delay;
          float dur = 4.25;
          if (tLoc > 0.0 && tLoc < dur) {
            float u = clamp(tLoc / dur, 0.0, 1.0);
            float env = smoothstep(0.0, 0.14, u) * (1.0 - smoothstep(0.68, 1.0, u));
            float swirlR = mix(0.75, 2.95, safePow(u, 0.72)) * (0.7 + 0.4 * spd);
            float swirlA = ang + tLoc * (1.45 + 0.45 * spd);
            wp = uGondolaFxPos + vec3(
              cos(swirlA) * swirlR,
              position.y + tLoc * (1.05 + 0.35 * spd) + sin(tLoc * 3.0 + ang) * 0.25,
              sin(swirlA) * swirlR
            );
            a = env;
            ptSize = mix(0.88, 0.42, u) * spd;
          }
        } else if (vKind < 2.5) {
          // Gondola 5.5s 12 Rising Glowing Mini River-Lanterns drifting free from boat launch site!
          float tLoc = uGondolaAge - delay;
          float dur = 4.40;
          if (tLoc > 0.0 && tLoc < dur) {
            float u = clamp(tLoc / dur, 0.0, 1.0);
            float env = smoothstep(0.0, 0.15, u) * (1.0 - smoothstep(0.74, 1.0, u));
            float drift = (0.35 + 0.35 * uWind) * tLoc;
            wp = uGondolaLaunchPos + position + vec3(
              sin(tLoc * 0.95 + ang) * 0.75 + drift * cos(ang * 0.5),
              tLoc * (1.35 * spd) + 0.25 * u * u,
              cos(tLoc * 0.85 + ang) * 0.75 + drift * sin(ang * 0.5)
            );
            a = env;
            ptSize = 1.65 * spd;
          }
        } else {
          // Canal Wave 5.0s golden starlight glints skimming over canal arc into bridge arch & West 14 lotuses
          float tLoc = uCanalWaveAge - delay;
          float dur = 1.55;
          if (uCanalWaveAmp > 0.002 && tLoc > 0.0 && tLoc < dur) {
            float u = clamp(tLoc / dur, 0.0, 1.0);
            float env = smoothstep(0.0, 0.18, u) * (1.0 - smoothstep(0.55, 1.0, u)) * uCanalWaveAmp;
            wp.x += sin(uTime * 1.9 + ang) * 0.22 * u;
            wp.z += cos(uTime * 1.6 + ang) * 0.22 * u;
            wp.y += 0.36 * sin(u * 3.14159265) * spd;
            // Keep glints gently tucked beneath bridge soffit when gliding through |x| < 5.0
            float underBr = 1.0 - smoothstep(4.2, 5.4, abs(wp.x));
            wp.y = mix(wp.y, min(wp.y, 0.52), underBr);
            a = env * 0.92;
            ptSize = mix(1.08, 0.56, u) * spd;
          }
        }

        vAlpha = a;
        vec4 mv = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = max(-mv.z, 0.5);
        vDist = d;
        gl_PointSize = a > 0.002 ? clamp((1.35 * ptSize) / (d * max(uPixel, 1e-5)), 2.0, 26.0) : 0.0;
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform float uTime;
      uniform vec3 uWarmTint, uSparkTint;
      varying float vAlpha, vKind, vPhase, vDist;
      void main() {
        if (vAlpha < 0.004) discard;
        vec2 q = (gl_PointCoord - 0.5) * 2.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;

        vec3 col = vec3(0.0);
        float energy = 0.0;

        if (vKind > 1.5 && vKind < 2.5) {
          // Crisp glowing domed mini sky/river-lantern silhouette with bright warm amber flame heart!
          vec2 lp = vec2(q.x * 1.45, q.y * 1.15);
          float body = 1.0 - smoothstep(0.46, 0.62, max(abs(lp.x), abs(lp.y)));
          float flame = exp(-dot(q - vec2(0.0, 0.16), q - vec2(0.0, 0.16)) * 12.0);
          float halo = exp(-r2 * 3.0) * 0.24;
          float flicker = 0.90 + 0.10 * sin(uTime * 5.2 + vPhase * 6.0);
          col = mix(vec3(1.0, 0.56, 0.16), vec3(1.0, 0.94, 0.72), clamp(flame * 1.0 + body * 0.30, 0.0, 1.0));
          energy = (body * 0.72 + flame * 0.78 + halo) * flicker * vAlpha;
        } else {
          // Delicate golden 4-point starlight & musical stardust glint (no blown-out additive white discs!)
          float core = exp(-r2 * 13.0) * 0.85;
          float rays = exp(-abs(q.x) * 14.0) * exp(-abs(q.y) * 3.2) + exp(-abs(q.y) * 14.0) * exp(-abs(q.x) * 3.2);
          float halo = exp(-r2 * 3.4) * 0.10;
          float sparkle = 0.72 + 0.28 * sin(uTime * 7.5 + vPhase * 9.0);
          vec3 baseTone = (vKind < 0.5) ? mix(uSparkTint, vec3(1.0, 0.92, 0.65), 0.5) : mix(uWarmTint, vec3(1.0, 0.80, 0.52), 0.45);
          col = mix(baseTone, vec3(1.0, 0.95, 0.80), clamp(core, 0.0, 1.0) * 0.55);
          energy = (core + rays * 0.36 + halo) * sparkle * vAlpha;
        }

        if (energy < 0.005) discard;
        float fogFade = exp(-vDist * uFogDen * 0.36);
        gl_FragColor = vec4(clamp(col * energy * fogFade, 0.0, 1.35), 1.0);
      }`,
  });

  const pts = new THREE.Points(geo, mat);
  pts.name = 'Gateway_MagicFX';
  pts.castShadow = false;
  pts.receiveShadow = false;
  pts.frustumCulled = false;
  pts.renderOrder = 4;
  parentGroup.add(pts);
  return pts;
}

// ---------------------------------------------------------------- Main Export
export function buildRoyalGateway(scene, palaceTextures = null) {
  const th = THEMES[0];
  const ptex = palaceTextures || {};
  const rnd = mulberry32(20261225);

  const limestoneMap = ptex.limestoneMap || ptex.limestone || null;
  const limestoneBump = ptex.limestoneBump || null;
  const limestoneRough = ptex.limestoneRough || null;
  const marbleMap = ptex.marbleTrim || limestoneMap || ptex.marbleFloorMap || null;
  const marbleBump = limestoneBump || ptex.marbleFloorBump || null;
  const gildedMap = ptex.gildedFriezeMap || ptex.gildedFrieze || null;
  const gildedBump = ptex.gildedFriezeBump || null;

  const lmRepX = limestoneMap?.repeat?.x || 1;
  const lmRepY = limestoneMap?.repeat?.y || 1;

  const group = new THREE.Group();
  group.name = 'SouthernRoyalGateway';

  // Shared uniforms
  const fxU = {
    uTime: { value: 0 },
    uWind: { value: 0.55 },
    uPixel: { value: 0.0014 },
    uGain: { value: 1.0 },
    uArchBoost: { value: 0 },
    uGondolaBoost: { value: 0 },
    uBowWaveBoost: { value: 0 },
    uCanalWaveAge: { value: 99.0 },
    uCanalWaveAmp: { value: 0 },
    uArchAge: { value: 99.0 },
    uGondolaAge: { value: 99.0 },
    uGondolaFxPos: { value: new THREE.Vector3(21.0, 0.1, 34.5) },
    uGondolaLaunchPos: { value: new THREE.Vector3(21.0, 0.1, 34.5) },
    uWarmTint: { value: new THREE.Color(...th.windowTint) },
    uSparkTint: { value: new THREE.Color(...th.spark) },
    uGondolaMat: { value: new THREE.Matrix4() },
  };
  const gondolaU = {
    uTime: fxU.uTime,
    uWakeSpeed: { value: 0.8 },
    uLanternBoost: fxU.uGondolaBoost,
    uBowWaveBoost: fxU.uBowWaveBoost,
    uWarmTint: fxU.uWarmTint,
  };

  // Calibrated PBR material palette (0 MeshPhysicalMaterial, 0 clearcoat!)
  const mats = {
    limestone: new THREE.MeshStandardMaterial({
      color: limestoneMap ? 0xfff8ef : 0xebdcca,
      map: limestoneMap,
      bumpMap: limestoneBump,
      bumpScale: 0.042,
      roughnessMap: limestoneRough,
      emissive: new THREE.Color(0x4c3620),
      emissiveIntensity: 0.28,
      roughness: limestoneRough ? 1.0 : 0.78,
      metalness: 0.04,
      envMapIntensity: 0.96,
    }),
    marbleTrim: new THREE.MeshStandardMaterial({
      color: marbleMap ? 0xfffef8 : 0xf6efe3,
      map: marbleMap,
      bumpMap: marbleBump,
      bumpScale: 0.024,
      emissive: new THREE.Color(0x5a442d),
      emissiveIntensity: 0.32,
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0.90,
    }),
    gildedBronze: new THREE.MeshStandardMaterial({
      color: 0xecc46a,
      map: gildedMap,
      bumpMap: gildedBump,
      bumpScale: 0.025,
      emissive: new THREE.Color(0x7c5318),
      emissiveIntensity: 0.42,
      roughness: 0.26,
      metalness: 0.82,
      envMapIntensity: 1.45,
    }),
    wroughtIron: new THREE.MeshStandardMaterial({
      color: 0x221e24,
      emissive: new THREE.Color(0x100d12),
      emissiveIntensity: 0.16,
      roughness: 0.40,
      metalness: 0.76,
      envMapIntensity: 1.10,
    }),
    snowFestive: new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: new THREE.Color(0x2e2c28),
      emissiveIntensity: 0.22,
      roughness: 0.80,
      metalness: 0.04,
      envMapIntensity: 0.82,
    }),
    lanternGlobes: new THREE.MeshStandardMaterial({
      color: 0xffe4b2,
      emissive: new THREE.Color(0xffbe62),
      emissiveIntensity: 1.12,
      roughness: 0.28,
      metalness: 0.02,
    }),
  };

  // Clamp exterior stone roughness >= 0.62 so MOON_DIR grazing reflection never creates a specular glare hotspot
  const applyStoneRoughFloor = (mat) => {
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = max(roughnessFactor, 0.62);',
      );
    };
  };
  applyStoneRoughFloor(mats.limestone);
  applyStoneRoughFloor(mats.marbleTrim);

  const col = createArchCollector(0.25 / lmRepX, 0.25 / lmRepY);
  const fairyPoints = [];
  const reflLightCoords = [];
  const contactStatic = [];
  const hitTargets = [];
  const reflParts = [];

  const pushRefl = (rawGeo, hexColor, matrix = null) => {
    const g = normalizeGeo(rawGeo, false);
    if (matrix) g.applyMatrix4(matrix);
    paintVertexColor(g, hexColor);
    reflParts.push(g);
  };

  // Build Landmark 1 (Triumphal Arch, Gates, Garlands, Chandelier, Braziers) & Park Bollards
  populateTriumphalArchAndParkStonework(col, fairyPoints, contactStatic, pushRefl, rnd);

  // Merge static architectural buckets -> Draw Calls 1..6
  const shadowCasting = new Set(['limestone', 'marbleTrim', 'gildedBronze', 'wroughtIron', 'snowFestive']);
  const bucketNames = {
    limestone: 'Gateway_Limestone',
    marbleTrim: 'Gateway_MarbleTrim',
    gildedBronze: 'Gateway_GildedBronze',
    wroughtIron: 'Gateway_WroughtIron',
    snowFestive: 'Gateway_SnowAndFestive',
    lanternGlobes: 'Gateway_LanternGlobes',
  };
  for (const key of ['limestone', 'marbleTrim', 'gildedBronze', 'wroughtIron', 'snowFestive', 'lanternGlobes']) {
    const merged = mergeBucket(col.buckets[key]);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mats[key]);
    mesh.name = bucketNames[key];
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

  // Clickable Inverted-U Hitbox on the Triumphal Arch & 8-Point Imperial Star Crest (keeps carriageway open, 0 draw calls!)
  const archHitParts = [
    normalizeGeo(new THREE.BoxGeometry(15.6, 4.6, 3.2), false).translate(0, 8.65, ARCH_Z),
    normalizeGeo(new THREE.BoxGeometry(2.8, 6.4, 3.0), false).translate(-6.45, 3.2, ARCH_Z),
    normalizeGeo(new THREE.BoxGeometry(2.8, 6.4, 3.0), false).translate(6.45, 3.2, ARCH_Z),
  ];
  const archHit = new THREE.Mesh(mergeBucket(archHitParts), new THREE.MeshBasicMaterial({ visible: false }));
  archHit.name = 'Gateway_ArchHit';
  archHit.castShadow = false;
  archHit.receiveShadow = false;
  archHit.userData.royalArch = true;
  archHit.userData.gatewayKind = 'arch';
  group.add(archHit);
  hitTargets.push(archHit);

  // Build Landmark 2: Cruising Illuminated Venetian Royal Gondola & Water-Wake -> Draw Calls 7 & 8
  const gondolaSys = buildVenetianGondolaSystem(group, gondolaU, fairyPoints, hitTargets, rnd);

  // Build Landmark 3: 14 Floating Frosted-Crystal & Gold-Leaf Lotus Water-Lanterns -> Draw Call 9
  buildFloatingLotusLanterns(group, fxU, reflLightCoords, rnd);

  // Build Landmark 4: 6 Sculpted Outer Royal Park Trees (Snow-Draped Tiered Birch-Willows & Frosted Cypresses) -> Draw Call 10
  buildOuterRoyalParkTrees(group, fxU, fairyPoints, contactStatic, pushRefl, rnd);

  // Build Twin Tripod Brazier Animated Shader Flames -> Draw Call 11
  buildBrazierFlames(group, fxU);

  // Build Unified Fairy-Light Curtains, Garland Lights, Gondola Strands & Lantern Halos -> Draw Call 12
  buildUnifiedFairyLights(group, fairyPoints, fxU);

  // Build Interactive Celebration FX (Arch Starlight Cascade + Gondola Serenade & 12 River-Lanterns) -> Draw Call 13
  buildInteractiveMagicFX(group, fxU, rnd);

  if (scene) scene.add(group);

  // ============================================================================================
  // INDEPENDENT LIGHTWEIGHT REFLECTION PROXIES (two static batches and one moving boat)
  // ============================================================================================
  const reflSolidGeo = mergeBucket(reflParts);
  const reflSolidMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const reflSolidProxy = new THREE.Mesh(reflSolidGeo, reflSolidMat);
  reflSolidProxy.name = 'Gateway_ReflSolid';

  // Add key warm focal lights (chandelier, braziers, bollards, lotuses) to independent reflection glow points
  reflLightCoords.push(
    { x: 0, y: CHANDELIER_Y, z: ARCH_Z, size: 1.5, phase: 0.4 },
    { x: -BRAZIER_X, y: 2.0, z: BRAZIER_Z, size: 1.6, phase: 1.8 },
    { x: BRAZIER_X, y: 2.0, z: BRAZIER_Z, size: 1.6, phase: 3.3 },
    { x: -7.4, y: 2.1, z: 52.8, size: 1.1, phase: 0.9 },
    { x: 7.4, y: 2.1, z: 52.8, size: 1.1, phase: 2.4 },
    { x: -12.2, y: 2.1, z: 49.4, size: 1.1, phase: 3.8 },
    { x: 12.2, y: 2.1, z: 49.4, size: 1.1, phase: 5.1 },
  );
  const rPos = new Float32Array(reflLightCoords.length * 3);
  const rMeta = new Float32Array(reflLightCoords.length * 2);
  for (let i = 0; i < reflLightCoords.length; i++) {
    const c = reflLightCoords[i];
    rPos[i * 3] = c.x;
    rPos[i * 3 + 1] = c.y;
    rPos[i * 3 + 2] = c.z;
    rMeta[i * 2] = c.size;
    rMeta[i * 2 + 1] = c.phase;
  }
  const reflLightGeo = new THREE.BufferGeometry();
  reflLightGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
  reflLightGeo.setAttribute('aMeta', new THREE.BufferAttribute(rMeta, 2));
  const reflLightU = {
    ...fogUniforms,
    uPixel: { value: 0.002 },
    uGain: { value: 1.0 },
    uCanalWaveAge: fxU.uCanalWaveAge,
    uCanalWaveAmp: fxU.uCanalWaveAmp,
    uTint: { value: new THREE.Color(...th.windowTint) },
  };
  const reflLightProxy = new THREE.Points(reflLightGeo, new THREE.ShaderMaterial({
    uniforms: reflLightU,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec2 aMeta;
      uniform float uPixel, uCanalWaveAge, uCanalWaveAmp;
      varying float vDist, vReflBoost;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        vDist = max(-mv.z, 0.5);
        float isWestLotus = step(position.x, -8.0) * step(position.y, 0.6);
        float lOrder = clamp((-atan(position.x, position.z) - 0.30) / 0.76, 0.0, 1.0);
        float lAge = uCanalWaveAge - (1.05 + lOrder * 2.55);
        float lBloom = smoothstep(0.0, 0.34, lAge) * (1.0 - smoothstep(4.10, 5.00, uCanalWaveAge)) * uCanalWaveAmp;
        vReflBoost = 1.0 + isWestLotus * lBloom * 0.95;
        gl_PointSize = clamp((1.18 * aMeta.x * (1.0 + isWestLotus * lBloom * 0.45)) / (vDist * max(uPixel, 1e-5)), 2.0, 26.0);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform float uGain;
      uniform vec3 uTint;
      varying float vDist, vReflBoost;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float glow = exp(-9.5 * r2) * 1.05 + exp(-3.2 * r2) * 0.34;
        float fogFade = exp(-vDist * uFogDen * 0.42);
        gl_FragColor = vec4(clamp(uTint * glow * uGain * vReflBoost * fogFade, 0.0, 1.95), 1.0);
      }`,
  }));
  reflLightProxy.name = 'Gateway_ReflLights';

  const gondolaProxy = buildGondolaReflection();
  const reflectionProxies = [reflSolidProxy, reflLightProxy, gondolaProxy];

  // ============================================================================================
  // 4 WARM GROUND LIGHT POOLS (<= 4 pools, 0 PointLights!)
  // ============================================================================================
  const pools = [
    { pos: [-BRAZIER_X, 0, BRAZIER_Z], k: 0.42, col: [1.0, 0.58, 0.22], always: true },
    { pos: [BRAZIER_X,  0, BRAZIER_Z], k: 0.42, col: [1.0, 0.58, 0.22], always: true },
    { pos: [0.0,        0, ARCH_Z],    k: 0.36, col: [1.0, 0.76, 0.40], always: true },
    { pos: [20.5,       0, 34.9],      k: 0.26, col: [1.0, 0.72, 0.36], always: true }, // Dynamically tracks gondola!
  ];

  // ============================================================================================
  // INTERACTIVE STATE & ANIMATION LOOP
  // ============================================================================================
  let lastT = 0;
  let lastGain = 1.0;
  let archTriggerT = -99.0;
  let gondolaTriggerT = -99.0;
  let canalWaveTriggerT = -99.0;
  let smoothArchBoost = 0;
  let smoothGondolaBoost = 0;
  let smoothCanalWaveAmp = 0;
  let smoothBowWaveBoost = 0;
  let smoothBridgeWaveGlow = 0;
  let rowPhase = 0;
  const pose = { x: 0, z: 0, yaw: 0, speed: 0 };
  function getGondolaPose() {
    return { ...pose };
  }

  function triggerArch(now = lastT) {
    archTriggerT = Number.isFinite(now) ? now : lastT;
  }

  function triggerCanalWave(now = lastT) {
    canalWaveTriggerT = Number.isFinite(now) ? now : lastT;
  }

  function triggerGondola(now = lastT) {
    const stamp = Number.isFinite(now) ? now : lastT;
    gondolaTriggerT = stamp;
    canalWaveTriggerT = stamp;
    fxU.uGondolaLaunchPos.value.copy(gondolaSys.gondolaRoot.position);
  }

  function getCanalWaveState() {
    const age = lastT - canalWaveTriggerT;
    const inWave = age >= 0 && age <= CANAL_WAVE_DUR + 0.15;
    const litLotuses = inWave ? clamp(Math.floor(((age - 1.05) / 2.55) * 14) + 1, 0, 14) : 0;
    return {
      active: inWave || smoothCanalWaveAmp > 0.02,
      age: inWave ? Number(age.toFixed(3)) : -1,
      progress: inWave ? Number(clamp(age / CANAL_WAVE_DUR, 0, 1).toFixed(3)) : 0,
      bowBoost: Number(smoothBowWaveBoost.toFixed(3)),
      bridgeGlow: Number(smoothBridgeWaveGlow.toFixed(3)),
      litLotuses,
    };
  }

  function updateGondolaPose(safeT, safeDt) {
    // Graceful continuous Venetian canal cruise along East Crescent Moat r = 40.5, theta in [+19.5 deg, +57.5 deg]
    const thetaMid = (GONDOLA_THETA_MIN + GONDOLA_THETA_MAX) * 0.5; // 38.5 deg
    const thetaAmp = (GONDOLA_THETA_MAX - GONDOLA_THETA_MIN) * 0.5; // 19.0 deg
    const omega = TAU / 48.0; // serene 48-second royal round-trip
    const u = safeT * omega - 0.42; // starts around theta ~ 30.8 deg in clear sight on load!

    const sinU = Math.sin(u);
    const cosU = Math.cos(u);
    const theta = thetaMid + thetaAmp * sinU;
    // Gentle figure-eight lane separation inside the 8m wide moat (r in [39.95, 41.05], > 3.4m from both banks!)
    const r = MOAT_R_MID + 0.52 * cosU;

    const gx = Math.sin(theta) * r;
    const gz = Math.cos(theta) * r;
    const gy = GONDOLA_SURFACE_Y + Math.sin(safeT * 1.38) * 0.014;

    // Smooth tangent heading along increasing/decreasing theta with graceful 180-deg turn near endpoints
    const fwdYaw = Math.PI * 0.5 + theta;
    const turnBlend = smooth(-0.22, 0.22, cosU); // 1 = heading +theta, 0 = heading -theta
    const yaw = fwdYaw + (sinU >= 0 ? 1.0 - turnBlend : turnBlend - 1.0) * Math.PI;

    const pitch = Math.sin(safeT * 1.12 + 0.7) * 0.014;
    const roll = Math.cos(safeT * 1.54) * 0.022;

    gondolaSys.gondolaRoot.position.set(gx, gy, gz);
    gondolaSys.gondolaRoot.rotation.order = 'YXZ';
    gondolaSys.gondolaRoot.rotation.set(pitch, yaw, roll);
    gondolaSys.gondolaRoot.updateWorldMatrix(true, true);
    gondolaSys.gondolaRoot.matrixWorld.decompose(gondolaProxy.position, gondolaProxy.quaternion, gondolaProxy.scale);
    gondolaProxy.updateMatrixWorld(true);

    const wake = gondolaSys.wakeMesh;
    wake.position.set(gx, MOAT_WATER_Y + 0.005, gz);
    wake.rotation.set(0, yaw, 0);
    // Project analytical velocity onto the bow, normalized by peak cruise velocity.
    const speedNorm = Math.abs(cosU);
    const forward = (r * thetaAmp * cosU * Math.sin(yaw - theta)
      - 0.52 * sinU * Math.cos(yaw - theta)) / ((MOAT_R_MID + 0.52) * thetaAmp);
    const speed = clamp(forward, 0, 1) * smooth(0.22, 0.48, speedNorm);
    wake.visible = speed > 0;
    gondolaU.uWakeSpeed.value = speed;
    pose.x = gx;
    pose.z = gz;
    pose.yaw = yaw;
    pose.speed = speed;

    // Sync world matrix uniform so gondola fairy lights & bow halo follow rigidly in GPU shader
    fxU.uGondolaMat.value.copy(gondolaSys.gondolaRoot.matrixWorld);
    fxU.uGondolaFxPos.value.set(gx, gy, gz);

    // Sync dynamic 4th ground pool position to gently warm the adjacent canal embankment as gondola passes
    pools[3].pos[0] = gx;
    pools[3].pos[2] = gz;

    // Rhythmic Venetian rowing cadence (slightly livelier during Venetian Serenade!)
    rowPhase += safeDt * (1.75 + speedNorm * 0.75 + smoothGondolaBoost * 0.65);
    gondolaSys.row(rowPhase);
  }

  function update(t = 0, dt = 0.016, intro = I.full + 3, wind = 0.55, themeState = null) {
    const safeT = Number.isFinite(t) ? t : 0;
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    lastT = safeT;

    // Support both (t, dt, introNumber, wind, themeState) AND (t, dt, S_object, pixel, cur) seamlessly!
    const introVal = typeof intro === 'object' && intro !== null
      ? (typeof intro.intro === 'number' ? intro.intro : I.full + 3)
      : (typeof intro === 'number' ? intro : I.full + 3);

    let windVal = 0.55;
    if (typeof wind === 'number' && Number.isFinite(wind)) {
      if (wind > 0 && wind < 0.025) {
        fxU.uPixel.value = wind;
        windVal = 0.55;
      } else {
        windVal = clamp(wind, 0, 2.5);
      }
    } else if (typeof wind === 'object' && wind !== null) {
      if (typeof wind.strength === 'number') windVal = clamp(wind.strength, 0, 2.5);
      else if (typeof wind.speed === 'number') windVal = clamp(wind.speed, 0, 2.5);
      if (typeof wind.pixel === 'number' && wind.pixel > 0) fxU.uPixel.value = wind.pixel;
    }
    if (themeState && typeof themeState.pixel === 'number' && themeState.pixel > 0) {
      fxU.uPixel.value = themeState.pixel;
    }

    const night = mix(0.62, 1.0, smooth(I.village - 0.3, I.village + 1.5, introVal));
    const winGain = typeof themeState?.windowGain === 'number' ? themeState.windowGain : 1.0;
    const gain = night * mix(0.76, 1.08, clamp(winGain, 0, 1.35));
    lastGain = gain;

    if (themeState?.windowTint) {
      fxU.uWarmTint.value.fromArray(themeState.windowTint);
      reflLightU.uTint.value.fromArray(themeState.windowTint);
      mats.lanternGlobes.emissive.setRGB(
        themeState.windowTint[0],
        themeState.windowTint[1] * 0.92,
        themeState.windowTint[2] * 0.78,
      );
    }
    if (themeState?.spark) {
      fxU.uSparkTint.value.fromArray(themeState.spark);
    }

    // 1. Triumphal Arch 4.5s Golden Starlight Cascade & Brazier Flare envelope
    const archAge = safeT - archTriggerT;
    const inArchFx = archAge >= 0 && archAge <= ARCH_FX_DUR + 0.15;
    const targetArch = inArchFx
      ? smooth(0.0, 0.32, archAge) * (1.0 - smooth(ARCH_FX_DUR - 0.90, ARCH_FX_DUR + 0.10, archAge))
      : 0;
    smoothArchBoost = damp(smoothArchBoost, targetArch, 7.2, safeDt);

    // 2. Gondola 5.5s Venetian Serenade Stardust Swirl & 12 Rising River-Lanterns envelope
    const gondAge = safeT - gondolaTriggerT;
    const inGondFx = gondAge >= 0 && gondAge <= GONDOLA_FX_DUR + 0.15;
    const targetGond = inGondFx
      ? smooth(0.0, 0.36, gondAge) * (1.0 - smooth(GONDOLA_FX_DUR - 0.95, GONDOLA_FX_DUR + 0.10, gondAge))
      : 0;
    smoothGondolaBoost = safeDt <= 1e-4 ? targetGond : damp(smoothGondolaBoost, targetGond, 6.8, safeDt);

    // 3. Gondola-to-West-Bank 5.0s Starlight Canal Wave (Bow Lantern -> Bridge Arch Ripple -> 14 Lotus Lanterns)
    const canalAge = safeT - canalWaveTriggerT;
    const inCanalWave = canalAge >= 0 && canalAge <= CANAL_WAVE_DUR + 0.15;
    const targetCanalAmp = inCanalWave
      ? smooth(0.0, 0.22, canalAge) * (1.0 - smooth(CANAL_WAVE_DUR - 0.85, CANAL_WAVE_DUR + 0.08, canalAge))
      : 0;
    const targetBowBoost = inCanalWave
      ? smooth(0.0, 0.24, canalAge) * (1.0 - smooth(1.65, 3.60, canalAge))
      : 0;
    const targetBridgeGlow = inCanalWave
      ? smooth(0.55, 1.25, canalAge) * (1.0 - smooth(3.60, CANAL_WAVE_DUR, canalAge))
      : 0;
    smoothCanalWaveAmp = safeDt <= 1e-4 ? targetCanalAmp : damp(smoothCanalWaveAmp, targetCanalAmp, 8.5, safeDt);
    smoothBowWaveBoost = safeDt <= 1e-4 ? targetBowBoost : damp(smoothBowWaveBoost, targetBowBoost, 9.0, safeDt);
    smoothBridgeWaveGlow = safeDt <= 1e-4 ? targetBridgeGlow : damp(smoothBridgeWaveGlow, targetBridgeGlow, 6.5, safeDt);

    fxU.uTime.value = safeT;
    fxU.uWind.value = windVal;
    fxU.uGain.value = gain;
    fxU.uArchBoost.value = smoothArchBoost;
    fxU.uGondolaBoost.value = smoothGondolaBoost;
    fxU.uBowWaveBoost.value = smoothBowWaveBoost;
    fxU.uCanalWaveAge.value = inCanalWave ? canalAge : 99.0;
    fxU.uCanalWaveAmp.value = smoothCanalWaveAmp;
    fxU.uArchAge.value = inArchFx ? archAge : 99.0;
    fxU.uGondolaAge.value = inGondFx ? gondAge : 99.0;

    CANAL_WAVE_STATE.age = fxU.uCanalWaveAge.value;
    CANAL_WAVE_STATE.amp = smoothCanalWaveAmp;
    CANAL_WAVE_STATE.bridgeGlow = smoothBridgeWaveGlow;

    // Update material emissive accents cleanly
    mats.gildedBronze.emissiveIntensity = 0.42 * gain + smoothArchBoost * 0.58;
    mats.lanternGlobes.emissiveIntensity = 1.05 * gain + smoothArchBoost * 0.48 + 0.08;

    // Update cruising gondola & oar stroke
    updateGondolaPose(safeT, safeDt);

    // Update 4 warm ground light pools
    const flameFlicker0 = 0.92 + 0.08 * Math.sin(safeT * 5.6 + 0.3) * Math.cos(safeT * 3.1);
    const flameFlicker1 = 0.92 + 0.08 * Math.sin(safeT * 5.2 + 2.4) * Math.cos(safeT * 3.5 + 1.0);
    pools[0].k = clamp((0.42 + smoothArchBoost * 0.28) * gain * flameFlicker0, 0.18, 0.78);
    pools[1].k = clamp((0.42 + smoothArchBoost * 0.28) * gain * flameFlicker1, 0.18, 0.78);
    pools[2].k = clamp((0.36 + smoothArchBoost * 0.22) * gain * (0.95 + 0.05 * Math.sin(safeT * 1.9)), 0.16, 0.65);
    pools[3].k = clamp((0.26 + smoothGondolaBoost * 0.22) * gain * (0.94 + 0.06 * Math.sin(safeT * 2.4)), 0.12, 0.54);
  }

  function updateReflection(reflState = null) {
    if (reflState && Number.isFinite(reflState.reflPixel) && reflState.reflPixel > 0) {
      reflLightU.uPixel.value = reflState.reflPixel;
    }
    const g = clamp(lastGain + smoothArchBoost * 0.25, 0.45, 1.35);
    reflLightU.uGain.value = g;
    reflSolidMat.color.setScalar(0.62 + 0.38 * clamp(lastGain, 0.45, 1.25));
  }

  // Initialize deterministic first-frame poses immediately at t = 0
  update(0, 0.016, I.full + 3, 0.55, th);

  // Compute exact runtime budget stats
  let drawCalls = 0;
  let clearcoatCount = 0;
  let physicalMaterialCount = 0;
  let pointLightCount = 0;
  group.traverse((obj) => {
    if (obj.isPointLight) pointLightCount++;
    if (obj.isMesh || obj.isPoints || obj.isLine) {
      const mList = Array.isArray(obj.material) ? obj.material : [obj.material];
      const rendered = obj.visible && mList.some((m) => m && m.visible !== false);
      if (rendered) drawCalls++;
      for (const m of mList) {
        if (!m) continue;
        if (m.isMeshPhysicalMaterial) physicalMaterialCount++;
        if (typeof m.clearcoat === 'number' && m.clearcoat > 0) clearcoatCount++;
      }
    }
  });

  const stats = {
    drawCalls,
    reflectionDrawCalls: reflectionProxies.length,
    pools: pools.length,
    hitTargets: hitTargets.length,
    lotusCount: 14,
    parkTreeCount: 6,
    bollardCount: 4,
    archClearanceCrownY: Number(archSoffitY(0).toFixed(3)),
    archClearanceAt42Y: Number(archSoffitY(4.2).toFixed(3)),
    gondolaMinCenterX: Number((Math.sin(GONDOLA_THETA_MIN) * (MOAT_R_MID - 0.52)).toFixed(2)),
    gondolaMinHullX: Number((Math.sin(GONDOLA_THETA_MIN) * (MOAT_R_MID - 0.52) - 2.65 * Math.cos(GONDOLA_THETA_MIN)).toFixed(2)),
    clearcoatCount,
    physicalMaterialCount,
    pointLightCount,
  };

  return {
    group,
    hitTargets,
    pickables: hitTargets,
    pools,
    reflectionProxies,
    contactStatic,
    triggerArch,
    triggerGondola,
    triggerCanalWave,
    getCanalWaveState,
    getGondolaPose,
    update,
    updateReflection,
    stats,
  };
}
