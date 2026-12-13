// 24-Meter Moonlit Alpine Starlight Glacier Waterfall & Glowing Crystal Basin (阿尔卑斯星光冰瀑)
// Anchored directly into the Alpine Stone Viaduct central gorge sampled via env.js
// (`viaductPoint`, `VIADUCT_DECK_Y`, `sampleAlpineHeight`), cleanly behind the 3 masonry arches
// (zero clipping with bridge piers, deck, lanterns, or Alpine Express) so the luminous glacier
// crest & cascading starlight veil shine both ABOVE and THROUGH the Viaduct arches from Hero view
// and plunge all the way down into the glowing turquoise-silver gorge basin from Aerial & Close-up views.
//
// Strict Performance & Hygiene Contracts:
//   - 4 main draw calls (<= 5):
//       1) Sculpted Glacier Headwall, Translucent Ice-Column Buttresses & Hanging Icicle Curtains
//       2) Animated Flowing Silver-Turquoise Starlight Water Veil (3D multi-ribbon curved sheet)
//       3) Glowing Glacial Plunge Basin & Under-Viaduct Outflow Stream (organic feathered alpha)
//       4) Rising Crystal Mist Plume & Aurora Surge Diamond Spray (THREE.Points, depthWrite: false)
//   - 1 independent lightweight Reflection Proxy (<= 1), 1 cool glacial snow pool (<= 1)
//   - 1 invisible raycastable hitbox (`userData.alpineWaterfall = true`, 0 draw calls)
//   - 0 MeshPhysicalMaterial, 0 clearcoat, 0 PointLights
//   - Full FOG / fogUniforms integration from ./env.js, zero GLSL ES reserved identifiers, HDR <= 2.10.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  FOG,
  fogUniforms,
  MOON_DIR,
  VIADUCT_DECK_Y,
  sampleAlpineHeight,
  viaductPoint,
} from './env.js';
import { GLSL_COMMON, I, THEMES, clamp, damp, mix, mulberry32, smooth } from './util.js';

const TAU = Math.PI * 2;
const SURGE_DURATION = 5.5;

// Exact Viaduct tangent/outward frame matching grand_horizon.js (`out` faces south/valley toward Hero)
function computeViaductFrame(s = 0.5) {
  const p = viaductPoint(s);
  const p0 = viaductPoint(s - 0.004);
  const p1 = viaductPoint(s + 0.004);
  const tx = p1.x - p0.x;
  const tz = p1.z - p0.z;
  const tl = Math.hypot(tx, tz) || 1;
  const tang = new THREE.Vector3(tx / tl, 0, tz / tl);
  const out = new THREE.Vector3(-tang.z, 0, tang.x);
  if (out.x * p.x + out.z * p.z > 0) out.negate();
  return {
    pos: new THREE.Vector3(p.x, VIADUCT_DECK_Y, p.z),
    tang,
    out,
    up: new THREE.Vector3(0, 1, 0),
    deg: p.deg,
    r: p.r,
  };
}

function makeGorgeHelper(frame) {
  const { pos, tang, out } = frame;
  return {
    point(along, y, across, target = new THREE.Vector3()) {
      return target.set(
        pos.x + tang.x * along + out.x * across,
        y,
        pos.z + tang.z * along + out.z * across,
      );
    },
    xz(along, across) {
      return {
        x: pos.x + tang.x * along + out.x * across,
        z: pos.z + tang.z * along + out.z * across,
      };
    },
    basisMatrix(along, y, across, yaw = 0, tiltX = 0, tiltZ = 0, sx = 1, sy = 1, sz = 1) {
      const origin = new THREE.Vector3(
        pos.x + tang.x * along + out.x * across,
        y,
        pos.z + tang.z * along + out.z * across,
      );
      const basis = new THREE.Matrix4().makeBasis(tang, frame.up, out).setPosition(origin);
      const local = new THREE.Matrix4().compose(
        new THREE.Vector3(0, 0, 0),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, yaw, tiltZ, 'YXZ')),
        new THREE.Vector3(sx, sy, sz),
      );
      return basis.multiply(local);
    },
  };
}

// Organic carved glacial spillway crest profile (natural alpine notch, zero flat dam top!)
function spillwayLipY(along, lipBase) {
  const absA = Math.abs(along);
  const u = clamp(absA / 4.6, 0, 1.3);
  // Subtle natural water-carved notch near center, gently rounded glacier cheeks, stepping down at flanks
  const centerNotch = -0.34 * Math.exp(-(along * along) * 0.36);
  const flankDrop = -Math.pow(u, 1.85) * 1.45;
  const rockUndulation = 0.24 * Math.sin(along * 1.38 + 0.42) + 0.13 * Math.cos(along * 2.85 - 0.6);
  return lipBase + centerNotch + flankDrop + rockUndulation;
}

// Deterministic rock/ice surface micro-relief for sculpted headwall & buttresses
function cliffRelief(u, v) {
  return (
    0.38 * Math.sin(u * 4.3 + v * 2.1)
    + 0.22 * Math.cos(u * 9.7 - v * 5.4)
    + 0.12 * Math.sin(u * 17.0 + v * 11.3)
  );
}

// Convert a geometry into non-indexed form with uniform attributes for clean mergeGeometries
function pushMassifPart(parts, rawGeo, matrix, matType, glowBase, phaseVal, glowTip = glowBase) {
  const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (rawGeo !== g) rawGeo.dispose();
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal') g.deleteAttribute(key);
  }
  const posAttr = g.attributes.position;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < posAttr.count; i++) {
    const py = posAttr.getY(i);
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  const spanY = Math.max(1e-4, maxY - minY);
  const aMat = new Float32Array(posAttr.count * 3);
  for (let i = 0; i < posAttr.count; i++) {
    const hNorm = clamp((posAttr.getY(i) - minY) / spanY, 0, 1);
    aMat[i * 3] = matType;
    aMat[i * 3 + 1] = mix(glowBase, glowTip, hNorm);
    aMat[i * 3 + 2] = phaseVal;
  }
  if (matrix) g.applyMatrix4(matrix);
  g.computeVertexNormals();
  g.setAttribute('aMat', new THREE.BufferAttribute(aMat, 3));
  parts.push(g);
}

// Sculpted faceted hexagonal/pentagonal glacial crystal column with chiseled bevel-pyramid tip
function buildCrystalColumnGeo(rBot, rTop, height, sides = 6, tipFrac = 0.24, twist = 0.0) {
  const bodyH = height * (1 - tipFrac);
  const tipH = height * tipFrac;
  const ringPts = (r, y, rot) => {
    const arr = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU + rot;
      const facetScale = 0.89 + 0.19 * Math.sin(i * 2.3 + rot * 3.1);
      arr.push([Math.cos(a) * r * facetScale, y, Math.sin(a) * r * facetScale]);
    }
    return arr;
  };
  const r0 = ringPts(rBot, 0, 0);
  const r1 = ringPts(mix(rBot, rTop, 0.56), bodyH * 0.52, twist * 0.5);
  const r2 = ringPts(rTop, bodyH, twist);
  const apex = [Math.cos(twist) * rTop * 0.08, bodyH + tipH, Math.sin(twist) * rTop * 0.08];

  const verts = [];
  const pushTri = (a, b, c) => {
    verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    pushTri(r0[i], r0[j], r1[j]);
    pushTri(r0[i], r1[j], r1[i]);
    pushTri(r1[i], r1[j], r2[j]);
    pushTri(r1[i], r2[j], r2[i]);
    pushTri(r2[i], r2[j], apex);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  return geo;
}

// Sculpted hanging crystal icicle stalactite (origin at top anchor y=0, hanging down to y=-length)
function buildIcicleGeo(rTop, length, sides = 5) {
  const rings = [
    { y: 0.0, r: rTop },
    { y: -length * 0.34, r: rTop * 0.70 },
    { y: -length * 0.72, r: rTop * 0.32 },
  ];
  const pts = rings.map((rg, k) => {
    const arr = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU + k * 0.14;
      const w = 0.88 + 0.22 * Math.cos(i * 2.1 + k * 1.7);
      arr.push([Math.cos(a) * rg.r * w, rg.y, Math.sin(a) * rg.r * w]);
    }
    return arr;
  });
  const tip = [0, -length, 0];
  const verts = [];
  const pushTri = (a, b, c) => {
    verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    pushTri(pts[0][i], pts[1][j], pts[0][j]);
    pushTri(pts[0][i], pts[1][i], pts[1][j]);
    pushTri(pts[1][i], pts[2][j], pts[1][j]);
    pushTri(pts[1][i], pts[2][i], pts[2][j]);
    pushTri(pts[2][i], tip, pts[2][j]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  return geo;
}

// Build Draw Call 1: Recessed Dark Wet Granite Headwall, Terrain-Welded Feeder Apron,
// Translucent Glacial Ice-Column Buttresses & Hanging Icicle Curtains
function buildGlacierMassif(gorge, baseFloorY, lipY, sharedU, rng) {
  const parts = [];

  // 1A. Recessed Concave Dark Wet Alpine Granite Headwall directly behind the water veil
  // Strictly tucked INSIDE the open canyon cavity (|along| <= 4.4m) and curved DOWN below the
  // spillway notch & flanking mountain ridges so ZERO angular rock/snow flap ever sticks into the sky!
  {
    const segU = 18;
    const segV = 16;
    const positions = [];
    const mats = [];
    const indices = [];
    for (let iv = 0; iv <= segV; iv++) {
      const fv = iv / segV; // 0 = crest lip, 1 = gorge floor
      for (let iu = 0; iu <= segU; iu++) {
        const fu = iu / segU;
        const su = fu * 2 - 1; // -1..1
        const absU = Math.abs(su);
        const along = su * 4.35;

        const archBow = -Math.cos(su * Math.PI * 0.5) * 1.10;
        const overhang = fv < 0.16 ? Math.sin((1 - fv / 0.16) * Math.PI * 0.5) * 0.48 : 0;
        const midLedge =
          Math.exp(-Math.pow((fv - 0.38) * 7.5, 2)) * 0.55 * smooth(0.28, 0.62, absU)
          + Math.exp(-Math.pow((fv - 0.68) * 7.0, 2)) * 0.60 * smooth(0.30, 0.64, absU);
        const crag = cliffRelief(su * 2.8, fv * 4.0) * (0.34 + 0.24 * absU);
        const across = -9.25 + archBow + fv * 2.15 + overhang + midLedge + crag;

        const xz = gorge.xz(along, across);
        const realMtnY = sampleAlpineHeight(xz.x, xz.z).surfaceY;
        const botY = Math.min(baseFloorY - 1.1, realMtnY - 0.9);

        // Crest stays strictly BELOW the curved organic waterfall lip and tapers smoothly into the canyon walls
        const notchY = spillwayLipY(along, lipY) - 0.58;
        const outerSink = smooth(0.55, 1.0, absU);
        const topY = mix(notchY, Math.min(notchY - 5.5, realMtnY - 1.4), outerSink);
        const y = mix(topY, botY, Math.pow(fv, 1.05));

        const wp = gorge.point(along, y, across);
        positions.push(wp.x, wp.y, wp.z);

        // Dark wet alpine granite throughout (matTag <= 0.10 — NEVER bright beige/snow flaps!)
        const wetCenter = 1.0 - smooth(0.32, 0.78, absU);
        const matTag = 0.03 + 0.06 * (1.0 - wetCenter);
        const wetGlow = wetCenter * (0.28 + 0.52 * smooth(0.14, 0.86, fv));
        mats.push(matTag, wetGlow, fu * 3.7 + fv * 2.1);
      }
    }
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = (iv + 1) * (segU + 1) + iu;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(mats, 3));
    g.setIndex(indices);
    const nonIdx = g.toNonIndexed();
    g.dispose();
    nonIdx.computeVertexNormals();
    parts.push(nonIdx);
  }

  // 1B. Compact Recessed Upper Glacier Spillway Cap (strictly <= lip height & |along| <= 4.35,
  // sloping gently back into realMtnY so ZERO snow/rock flap ever projects above the waterfall lip or mountain ridge!)
  {
    const segU = 16;
    const segV = 12;
    const positions = [];
    const mats = [];
    const indices = [];
    for (let iv = 0; iv <= segV; iv++) {
      const fv = iv / segV; // 0 = front cliff lip, 1 = rear weld inside real mountain slope
      for (let iu = 0; iu <= segU; iu++) {
        const fu = iu / segU;
        const su = fu * 2 - 1;
        const absU = Math.abs(su);
        const halfW = mix(4.30, 5.10, fv);
        const along = su * halfW;
        const archBow = -Math.cos(su * Math.PI * 0.5) * 1.10 * (1 - fv * 0.75);
        const across = mix(-8.95 + archBow, -33.5, Math.pow(fv, 1.05));
        const xz = gorge.xz(along, across);
        const realMtnY = sampleAlpineHeight(xz.x, xz.z).surfaceY;

        const trough = Math.exp(-Math.pow(su * 2.6, 2)) * (1 - smooth(0.45, 0.90, fv));
        const lipAtU = spillwayLipY(clamp(along, -4.3, 4.3), lipY) - 0.58;
        // Gently slope down from lip into the upper glacial valley & weld smoothly below realMtnY
        const capY = Math.min(lipAtU - 0.05, lipAtU - fv * 1.4 - trough * 0.72);
        const backWeld = smooth(0.32, 0.96, fv);
        const sideWeld = smooth(0.45, 0.92, absU);
        const weld = clamp(Math.max(backWeld, sideWeld), 0, 1);
        const y = mix(capY, realMtnY - 1.45, weld);

        const wp = gorge.point(along, y, across);
        positions.push(wp.x, wp.y, wp.z);

        // Dark alpine wet granite/glacier snow matching env.js mountains (NEVER bright flap!)
        const matTag = mix(0.08, 0.30, (1.0 - sideWeld) * (1.0 - backWeld * 0.6));
        mats.push(matTag, trough * (1.0 - sideWeld) * 0.45, fu * 2.9 + fv * 4.3);
      }
    }
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = (iv + 1) * (segU + 1) + iu;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(mats, 3));
    g.setIndex(indices);
    const nonIdx = g.toNonIndexed();
    g.dispose();
    nonIdx.computeVertexNormals();
    parts.push(nonIdx);
  }

  // Terrain-clearance helper so NO crystal column or basal ice formation ever pokes through the dark
  // foreground canyon hillsides (where |along| >= 4.5 rises abruptly from y=2m to y=18..21m!).
  const addSafeIceColumn = (al, baseY, ac, rBot, rTop, h, tiltX, tiltZ, sides = 6) => {
    const signA = al < 0 ? -1 : 1;
    let safeAl = al;
    let safeAc = ac;
    // Keep outer crystal perimeter cleanly inside the open canyon cavity (|along| + rBot <= 4.35 when low/mid!)
    const maxEdge = baseY >= 14.0 ? 4.65 : 4.25;
    if (Math.abs(safeAl) + rBot > maxEdge) {
      safeAl = signA * Math.max(2.4, maxEdge - rBot);
    }
    const outerCheck = gorge.xz(safeAl + signA * (rBot * 0.7), safeAc + rBot * 0.85);
    const wallY = sampleAlpineHeight(outerCheck.x, outerCheck.z).surfaceY;
    if (wallY > baseY + 2.0 && wallY < baseY + h * 0.92) {
      safeAl = signA * Math.min(Math.abs(safeAl), 3.35);
      safeAc = Math.min(safeAc, -6.4);
    }
    const twist = (rng() - 0.5) * 0.42;
    const yaw = rng() * TAU;
    const colGeo = buildCrystalColumnGeo(rBot, rTop, h, sides, 0.22 + rng() * 0.10, twist);
    const mat = gorge.basisMatrix(safeAl, baseY, safeAc, yaw, tiltX, tiltZ);
    const matType = 0.74 + (rng() - 0.5) * 0.08;
    pushMassifPart(parts, colGeo, mat, matType, 0.24, rng() * TAU, 0.88);
  };

  // 1C. Sculpted Faceted Translucent Glacial Ice-Column Buttresses framing both sides of the cascade
  // Strictly tucked inside the open rocky gorge cavity (|along| + r <= 4.35..4.65, across <= -6.0)
  // so ZERO bright cyan triangular tips poke through the dark foreground mountain flanks!
  const columnSpecs = [
    // Organic asymmetric Cathedral Glacier Crown Spires flanking the carved waterfall lip (above Viaduct in Hero view!)
    [-2.95, 16.2, -8.35, 0.82, 0.18, 8.6, 0.06, -0.05, 6],
    [-3.68, 15.0, -8.10, 0.90, 0.22, 8.9, 0.05, -0.07, 5],
    [-4.10, 14.4, -7.95, 0.76, 0.20, 7.6, 0.04, -0.05, 6],
    [ 2.90, 16.4, -8.35, 0.80, 0.18, 8.8, 0.06,  0.05, 6],
    [ 3.62, 15.1, -8.08, 0.92, 0.22, 9.1, 0.05,  0.07, 5],
    [ 4.05, 14.3, -7.92, 0.76, 0.20, 7.4, 0.04,  0.05, 6],

    // Mid-cliff vertical crystalline organ-pipe buttresses framing left & right of rushing veil (visible through all 3 arches!)
    [-2.85,  6.2, -7.50, 0.76, 0.22, 11.8, 0.06, -0.04, 6],
    [-3.30,  4.4, -7.50, 0.78, 0.24, 12.8, 0.05, -0.05, 5],
    [-3.55,  5.2, -7.65, 0.66, 0.22, 10.6, 0.04, -0.04, 6],
    [ 2.85,  6.0, -7.55, 0.76, 0.22, 12.0, 0.06,  0.04, 6],
    [ 3.30,  4.2, -7.50, 0.78, 0.24, 13.0, 0.05,  0.05, 5],
    [ 3.55,  5.0, -7.65, 0.66, 0.22, 10.4, 0.04,  0.04, 6],

    // Lower gorge pilasters tucked cleanly inside the flat cauldron flanks (across <= -6.2, |along| <= 3.55!)
    [-2.95,  1.2, -6.50, 0.78, 0.20,  7.2, 0.08, -0.05, 6],
    [-3.45,  1.2, -6.25, 0.82, 0.22,  6.4, 0.07, -0.06, 5],
    [ 2.95,  1.2, -6.50, 0.78, 0.20,  7.3, 0.08,  0.05, 6],
    [ 3.45,  1.2, -6.25, 0.82, 0.22,  6.3, 0.07,  0.06, 5],

    // Delicate inner glacial ice shards cradling the cascade margin right behind central arch piers
    [-2.55, 11.8, -7.95, 0.50, 0.14,  7.0, 0.08, -0.04, 5],
    [ 2.55, 11.6, -7.95, 0.50, 0.14,  7.2, 0.08,  0.04, 5],
    [-2.65,  1.2, -6.30, 0.58, 0.15,  5.6, 0.10, -0.04, 6],
    [ 2.65,  1.2, -6.30, 0.58, 0.15,  5.7, 0.10,  0.04, 6],
  ];

  for (let i = 0; i < columnSpecs.length; i++) {
    addSafeIceColumn(...columnSpecs[i]);
  }

  // 1D. Low Sculpted Frozen Cauldron Ice Rim Ledges nestled strictly on the FLAT gorge floor
  // behind the Viaduct (across = -5.4..-4.4, |along| <= 3.25 where surfaceY <= 1.9m — ZERO hillside poke!)
  const cauldronLedges = [
    [-3.20, -5.3, 0.82, 1.8, 0.14, -0.12],
    [-3.05, -4.4, 0.72, 1.4, 0.12, -0.09],
    [ 3.20, -5.3, 0.82, 1.7, 0.14,  0.12],
    [ 3.05, -4.4, 0.72, 1.4, 0.12,  0.09],
  ];
  for (let i = 0; i < cauldronLedges.length; i++) {
    const [al, ac, rad, h, tx, tz] = cauldronLedges[i];
    const xz = gorge.xz(al, ac);
    const ground = sampleAlpineHeight(xz.x, xz.z).surfaceY;
    const shardGeo = buildCrystalColumnGeo(rad, rad * 0.34, h, 6, 0.36, (rng() - 0.5) * 0.3);
    const mat = gorge.basisMatrix(al, ground - 0.35, ac, rng() * TAU, tx, tz, 1.0, 1.0, 0.78);
    pushMassifPart(parts, shardGeo, mat, 0.78, 0.34, rng() * TAU, 0.85);
  }

  // 1E. Hanging Glacial Icicle Curtains draped cleanly along the organic curved spillway notch & mid-cliff ice overhangs
  const addIcicleRow = (alongStart, alongEnd, count, anchorYFn, acrossBase, lenMin, lenMax, radMin, radMax) => {
    for (let i = 0; i < count; i++) {
      const f = count > 1 ? i / (count - 1) : 0.5;
      const al = mix(alongStart, alongEnd, f) + (rng() - 0.5) * 0.22;
      const archBow = -Math.cos(clamp(al / 5.2, -1, 1) * Math.PI * 0.5) * 0.65;
      const ac = acrossBase + archBow + (rng() - 0.5) * 0.25;
      const len = mix(lenMin, lenMax, rng()) * (0.76 + 0.38 * Math.sin(f * Math.PI));
      const rad = mix(radMin, radMax, rng());
      const geo = buildIcicleGeo(rad, len, 5);
      const anchorY = typeof anchorYFn === 'function' ? anchorYFn(al) : anchorYFn;
      const mat = gorge.basisMatrix(al, anchorY + (rng() - 0.5) * 0.18, ac, rng() * TAU, 0.04 + (rng() - 0.5) * 0.05, (rng() - 0.5) * 0.05);
      // Note: icicle vertices go from y=0 (top) to y=-len (tip), so glowBase=tip glow (0.98) and glowTip=root (0.40)
      pushMassifPart(parts, geo, mat, 0.96, 0.98, rng() * TAU, 0.40);
    }
  };

  // Upper carved glacier lip icicle curtains (strictly following organic spillwayLipY & tucked inside |along| <= 4.15!)
  addIcicleRow(-4.10, -2.15, 8, (al) => spillwayLipY(al, lipY) + 0.14, -7.92, 1.8, 4.2, 0.12, 0.24);
  addIcicleRow( 2.15,  4.10, 8, (al) => spillwayLipY(al, lipY) + 0.14, -7.92, 1.8, 4.2, 0.12, 0.24);
  addIcicleRow(-1.85,  1.85, 7, (al) => spillwayLipY(al, lipY) - 0.05, -7.98, 0.85, 1.70, 0.08, 0.14);
  // Mid-cliff left & right ice-ledge hanging icicle curtains (framed cleanly inside Viaduct arches!)
  addIcicleRow(-3.85, -2.45, 7, 16.0, -6.95, 1.5, 3.3, 0.11, 0.20);
  addIcicleRow( 2.45,  3.85, 7, 16.0, -6.95, 1.5, 3.3, 0.11, 0.20);
  // Lower cliff alcove icicle curtains hovering above the mist zone
  addIcicleRow(-3.65, -2.65, 5, 10.2, -6.35, 1.2, 2.5, 0.10, 0.18);
  addIcicleRow( 2.65,  3.65, 5, 10.2, -6.35, 1.2, 2.5, 0.10, 0.18);

  const merged = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());

  const mat = new THREE.ShaderMaterial({
    uniforms: sharedU,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec3 aMat;
      varying vec3 vW;
      varying vec3 vN;
      varying vec3 vMat;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        vN = safeNormalize3(mat3(modelMatrix) * normal);
        vMat = aMat;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform vec3 uMoonDir;
      uniform vec3 uMtnSnow;
      uniform vec3 uMtnRock;
      uniform vec3 uWindowTint;
      uniform vec3 uViaductPos;
      uniform float uTime;
      uniform float uFlowPhase;
      uniform float uSurge;
      uniform float uAurora;
      uniform float uWindowGain;
      uniform float uMoonHalo;
      varying vec3 vW;
      varying vec3 vN;
      varying vec3 vMat;

      void main() {
        vec3 N = safeNormalize3(vN);
        vec3 V = safeNormalize3(cameraPosition - vW);
        float dist = length(cameraPosition - vW);
        float ndl = max(dot(N, uMoonDir), 0.0);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fres = safePow(1.0 - ndv, 2.6);
        float tightFres = safePow(1.0 - ndv, 4.2);

        // Chiseled crystalline & striated alpine surface micro-detail
        float rockStrata = vnoise(vec2(vW.x * 0.28 + vW.z * 0.22, vW.y * 0.62));
        float iceCrack = vnoise(vec2(vW.x * 0.85 - vW.z * 0.65, vW.y * 0.45 + vMat.z));
        float microSpark = vnoise(vec2(vW.x * 2.4 + vW.z * 2.1, vW.y * 1.9));
        float dawnK = smoothstep(0.55, 0.95, uFogSkyHor.r) * smoothstep(0.24, 0.48, uFogSkyHor.g);

        // 1) Dark wet alpine granite cliff backing (deep figure-ground contrast matching env.js mountains!)
        vec3 wetH = safeNormalize3(uMoonDir + V);
        float wetSpec = safePow(max(dot(N, wetH), 0.0), 26.0) * (0.35 + 0.65 * vMat.y);
        vec3 rockCol = uMtnRock * (0.46 + 0.54 * rockStrata + 0.85 * ndl)
                     + vec3(0.025, 0.12, 0.20) * vMat.y * (0.38 + 0.62 * iceCrack)
                     + vec3(0.32, 0.64, 0.82) * wetSpec * 0.44;

        // 2) Alpine glacier feeder snow (matched directly to env.js mountains shading!)
        float dusk = smoothstep(0.0, 0.28, uMtnSnow.r - uMtnSnow.b);
        vec3 shadeSnow = mix(uMtnSnow, vec3(0.114, 0.158, 0.326), dusk);
        vec3 snowCol = (shadeSnow * 0.34 + uMtnSnow * 0.76 * ndl) * (0.82 + 0.18 * rockStrata)
                     + uMtnSnow * fres * 0.55;

        // 3) Translucent Faceted Glacial Ice-Column Buttresses & Hanging Icicle Curtains
        vec3 iceDeep = mix(vec3(0.045, 0.18, 0.33), vec3(0.14, 0.28, 0.38), dawnK * 0.55);
        vec3 iceMid  = mix(vec3(0.16, 0.58, 0.78), vec3(0.46, 0.76, 0.86), dawnK * 0.42);
        vec3 iceGlow = mix(vec3(0.24, 0.86, 1.02), vec3(0.55, 0.94, 1.06), smoothstep(0.75, 1.0, vMat.x));

        float internalGlow = (0.30 + 0.70 * vMat.y) * (0.58 + 0.42 * iceCrack);
        float rimMoon = fres * (0.58 + 0.62 * ndl) * clamp(uMoonHalo, 0.45, 1.18);
        float crystalSpec = safePow(max(dot(N, wetH), 0.0), 42.0) * (0.55 + 0.45 * microSpark);
        vec3 iceCol = mix(iceDeep, iceMid, 0.38 + 0.46 * ndl + 0.24 * iceCrack)
                    + iceGlow * internalGlow * 0.56
                    + mix(vec3(0.72, 0.92, 1.06), uMtnSnow * 1.4 + vec3(0.22), dawnK * 0.48) * (rimMoon * 0.88 + tightFres * 0.46 + crystalSpec * 0.72);

        float ledgeSnow = smoothstep(0.70, 0.94, N.y + (rockStrata - 0.5) * 0.18) * invSmooth(0.88, 0.96, vMat.x);
        iceCol = mix(iceCol, snowCol * 1.06, ledgeSnow * 0.48);

        // Select material band: dark wet granite (0.0..0.14) -> alpine snow (0.32) -> ice columns & icicles (0.64..1.0)
        float snowW = smoothstep(0.16, 0.32, vMat.x) * invSmooth(0.46, 0.64, vMat.x);
        float iceW = smoothstep(0.50, 0.70, vMat.x);
        float wetBehind = vMat.y * invSmooth(0.14, 0.30, vMat.x);
        vec3 col = mix(rockCol, snowCol, snowW);
        col = mix(col, iceCol, iceW);

        // Subtle warm golden bounce from the Stone Viaduct bridge lanterns (strictly on ice & central wet cliff)
        float distViaduct = length(vW - uViaductPos);
        float lanternProx = exp(-distViaduct * 0.095) * smoothstep(-0.1, 0.85, dot(N, safeNormalize3(uViaductPos - vW)));
        col += uWindowTint * vec3(1.0, 0.72, 0.40) * lanternProx * uWindowGain * (0.15 * iceW + 0.08 * wetBehind);

        // Aurora Glacier Surge: restricted strictly to translucent ice columns/icicles & wet inner cliff behind the veil!
        float surgeWave = 0.55 + 0.45 * sin(vW.y * 0.52 + uFlowPhase * 4.2 + vMat.z);
        vec3 auroraTint = mix(vec3(0.12, 0.98, 0.68), vec3(1.0, 0.86, 0.44), 0.38 + 0.45 * tightFres);
        col += auroraTint * (uSurge * (0.62 * iceW + 0.22 * wetBehind) * (0.45 + 0.55 * surgeWave) + uAurora * 0.08 * iceW * fres);

        float hdrCap = mix(1.58, 1.96, uSurge);
        col = clamp(col, 0.0, hdrCap);
        vec3 fogged = applyFog(col, dist * 0.66, vW);
        gl_FragColor = vec4(clamp(fogged, 0.0, 2.08), 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'AlpineWaterfall_GlacierMassif';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

// Build a single sculpted 3D curved parabolic waterfall ribbon sheet with organic carved crest lip & vertical flutes
function createCascadeRibbonGeo(gorge, opts) {
  const {
    segU,
    segV,
    alongCenter, impact,
    widthTop,
    widthBot,
    lipY,
    baseY,
    acrossTop,
    rolloverBack,
    bowDepth,
    fluteAmp,
    fluteFreq,
    ledgeBump,
    ribbonKind,
    phaseOffset,
  } = opts;

  const positions = [];
  const uvs = [];
  const ribbonAttr = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const fv = iv / segV; // 0 = upper glacier spillway, 1 = plunge impact pool
    const descent = clamp((fv - 0.14) / 0.86, 0, 1);
    const halfW = mix(widthTop, widthBot, descent) * 0.5;
    const midEnv = Math.sin(clamp((fv - 0.08) / 0.92, 0, 1) * Math.PI);

    for (let iu = 0; iu <= segU; iu++) {
      const fu = iu / segU;
      const su = fu * 2 - 1; // -1..1
      // Trace a streamline from its own notch. Keep side-to-side braiding
      // independent of the launch height so each column falls monotonically.
      const braid = Math.sin(descent * 7.4 + phaseOffset) * midEnv;
      const along = mix(alongCenter, impact.x, descent) + su * halfW + 0.31 * braid;

      // Organic carved glacial notch lip (shared with headwall & crest icicles — ZERO flat dam top!)
      const localLipY = spillwayLipY(alongCenter + su * widthTop * 0.5, lipY);

      let y;
      let ac;
      if (fv < 0.14) {
        const k = fv / 0.14;
        const roll = Math.sin(k * Math.PI * 0.5);
        ac = mix(acrossTop - rolloverBack, acrossTop, roll);
        y = localLipY + 0.42 * (1 - k * k);
      } else {
        const k = (fv - 0.14) / 0.86;
        ac = mix(acrossTop, impact.y, Math.pow(k, 0.74));
        y = mix(localLipY, baseY, Math.pow(k, 1.16));
        if (ledgeBump > 0) {
          ac += Math.exp(-Math.pow((k - 0.38) * 6.5, 2)) * ledgeBump;
          ac += Math.exp(-Math.pow((k - 0.70) * 6.0, 2)) * ledgeBump * 0.85;
        }
      }

      // Convex horizontal bow + 3D liquid curtain folds
      const bow = Math.cos(su * Math.PI * 0.5) * bowDepth * midEnv;
      const flute = Math.sin(su * Math.PI * fluteFreq + phaseOffset) * fluteAmp * midEnv * (1 - su * su * 0.6);
      const wp = gorge.point(along, y, ac + bow + flute);

      positions.push(wp.x, wp.y, wp.z);
      uvs.push(fu, fv);
      ribbonAttr.push(ribbonKind, phaseOffset, midEnv, Math.max(0, localLipY + 0.42 - y));
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (segU + 1) + iu;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('aRibbon', new THREE.Float32BufferAttribute(ribbonAttr, 4));
  g.setIndex(indices);
  const nonIdx = g.toNonIndexed();
  g.dispose();
  nonIdx.computeVertexNormals();
  return nonIdx;
}

// The pool and the reflected silhouette use the same four landing sites.
const STREAMS = [
  { alongCenter: -3.18, widthTop: 1.12, widthBot: 0.92, impact: new THREE.Vector2(-2.55, -4.72) },
  { alongCenter: -1.15, widthTop: 2.12, widthBot: 1.78, impact: new THREE.Vector2(-0.94, -4.36) },
  { alongCenter:  1.04, widthTop: 1.44, widthBot: 1.26, impact: new THREE.Vector2( 0.86, -3.96) },
  { alongCenter:  2.98, widthTop: 1.22, widthBot: 0.86, impact: new THREE.Vector2( 2.42, -4.58) },
];

function cascadeGeometry(gorge, baseFloorY, lipY, reflection = false) {
  const parts = STREAMS.map((stream, i) => {
    const flank = i === 0 || i === 3;
    return createCascadeRibbonGeo(gorge, {
      ...stream, lipY, baseY: baseFloorY - 0.10,
      segU: reflection ? 3 : (flank ? 8 : 14),
      segV: reflection ? 12 : 44,
      acrossTop: flank ? -7.85 : -8.45,
      rolloverBack: flank ? 1.45 : 2.8,
      bowDepth: flank ? 0.25 : 0.46,
      fluteAmp: reflection ? 0 : 0.095,
      fluteFreq: flank ? 1.6 : 2.5,
      ledgeBump: flank ? 0.32 : 0,
      ribbonKind: flank ? 1 : 0,
      phaseOffset: i * 1.93,
    });
  });
  const merged = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());

  return merged;
}

// Distance in metres from the crest, including the initial rollover.
const FALL_TIME = /* glsl */`
  float arrivalTime(float fallDist) {
    const float g = 9.8;
    const float v0 = 1.6;
    return (sqrt(v0 * v0 + 2.0 * g * fallDist) - v0) / g;
  }
`;

function buildStarlightVeil(gorge, baseFloorY, lipY, sharedU) {
  const merged = cascadeGeometry(gorge, baseFloorY, lipY);
  const mat = new THREE.ShaderMaterial({
    uniforms: sharedU,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      ${FALL_TIME}
      attribute vec4 aRibbon;
      uniform float uTime;
      uniform float uFlowTime;
      uniform float uSurge;
      uniform float uWindAmt;
      uniform vec3 uOutDir;
      uniform vec3 uTangDir;
      varying vec3 vW;
      varying vec3 vN;
      varying vec2 vUv;
      varying vec4 vRibbon;

      void main() {
        vec3 p = position;
        float midK = aRibbon.z;
        float travel = arrivalTime(aRibbon.w) - uFlowTime;
        float swell = sin(travel * 7.2 + uv.x * 5.5 + aRibbon.y) * (0.12 + 0.09 * uSurge);
        float microRipple = cos(travel * 13.8 - uv.x * 9.0) * 0.04;
        float windSway = sin(uTime * 1.15 + uv.y * 3.4 + aRibbon.y) * (0.065 + 0.09 * uWindAmt);
        p += uOutDir * ((swell + microRipple) * midK);
        p += uTangDir * (windSway * midK);

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vW = wp.xyz;
        vN = safeNormalize3(mat3(modelMatrix) * normal);
        vUv = uv;
        vRibbon = aRibbon;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform vec3 uMoonDir;
      uniform vec3 uMtnSnow;
      uniform vec3 uWindowTint;
      uniform vec3 uViaductPos;
      uniform float uTime;
      uniform float uFlowTime;
      uniform float uSurge;
      uniform float uAurora;
      uniform float uWindowGain;
      uniform float uMoonHalo;
      varying vec3 vW;
      varying vec3 vN;
      varying vec2 vUv;
      varying vec4 vRibbon;

      ${FALL_TIME}
      float fbmCascade(vec2 p) {
        float acc = 0.0;
        float amp = 0.52;
        for (int i = 0; i < 3; i++) {
          acc += vnoise(p) * amp;
          p = p * vec2(2.08, 2.16) + vec2(3.7, -5.3);
          amp *= 0.48;
        }
        return acc;
      }

      void main() {
        vec3 N = safeNormalize3(vN);
        vec3 V = safeNormalize3(cameraPosition - vW);
        if (!gl_FrontFacing) N = -N;
        float dist = length(cameraPosition - vW);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fres = safePow(1.0 - ndv, 2.2);

        float isSide = vRibbon.x;
        float tau = arrivalTime(vRibbon.w);
        float freq = 1.62 + 0.16 * sin(vRibbon.y);
        float phase = (tau - uFlowTime) * freq;
        float curl = (vnoise(vec2(vUv.x * 5.2 + vRibbon.y, phase * 0.58)) - 0.5) * 0.17;
        float uWarp = vUv.x + curl * (0.35 + 0.65 * vUv.y);
        float wideRibbons = fbmCascade(vec2(uWarp * mix(4.8, 3.1, isSide) + vRibbon.y, phase));
        float fineSilks = fbmCascade(vec2(uWarp * mix(11.0, 7.0, isSide) - vRibbon.y * 0.7, phase * 1.84));
        float mistThreads = vnoise(vec2(uWarp * 19.0 + sin(phase * 3.2) * 0.4, phase * 2.8));

        float crestD = (vRibbon.w - 0.45 + 0.18 * (fineSilks - 0.5)) * 2.35;
        float crestFoam = exp(-(crestD * crestD)) * (0.58 + 0.42 * fineSilks);
        float plungeFoam = smoothstep(0.70, 0.94, vUv.y) * (0.52 + 0.48 * wideRibbons);
        float streamMask = smoothstep(0.24, 0.82, wideRibbons * 0.62 + fineSilks * 0.44 + mistThreads * 0.20);
        float silkyFoam = clamp(
          smoothstep(0.46, 0.86, wideRibbons * 0.55 + fineSilks * 0.55) * (0.42 + 0.68 * vUv.y)
          + crestFoam * 0.68
          + plungeFoam * 0.72,
          0.0,
          1.25
        );

        // 100% Soft Feathered Organic Alpha (ZERO hard rectangular seam anywhere!)
        float edgeDist = 1.0 - abs(vUv.x * 2.0 - 1.0);
        float edgeNoise = (wideRibbons - 0.45) * 0.34 + (fineSilks - 0.5) * 0.16;
        float horizFeather = smoothstep(0.02, 0.30, edgeDist + edgeNoise * (0.42 + 0.58 * vUv.y));
        float topFeather = smoothstep(0.0, 0.10, vUv.y);
        float botFeather = invSmooth(0.975, 1.0, vUv.y);

        float baseDensity = (0.48 + 0.38 * streamMask + 0.28 * silkyFoam) * (1.0 - 0.12 * isSide);
        float alpha = clamp(baseDensity * horizFeather * topFeather * botFeather, 0.0, 0.94);
        if (alpha < 0.008) discard;

        float dawnK = smoothstep(0.55, 0.95, uFogSkyHor.r) * smoothstep(0.24, 0.48, uFogSkyHor.g);
        vec3 deepAqua = mix(vec3(0.06, 0.36, 0.58), vec3(0.18, 0.44, 0.56), dawnK * 0.52);
        vec3 midTurq  = mix(vec3(0.24, 0.80, 0.98), vec3(0.54, 0.84, 0.94), dawnK * 0.42);
        vec3 starSilk = mix(vec3(0.92, 0.98, 1.08), vec3(1.06, 0.92, 0.82), dawnK * 0.45);

        vec3 waterCol = mix(deepAqua, midTurq, clamp(0.28 + 0.58 * streamMask + 0.18 * vUv.y, 0.0, 1.0));
        waterCol = mix(waterCol, starSilk, clamp(silkyFoam * 0.82 + fres * 0.28, 0.0, 1.0));

        vec3 H = safeNormalize3(uMoonDir + V);
        float moonSpec = safePow(max(dot(N, H), 0.0), 18.0) * clamp(uMoonHalo, 0.40, 1.20);
        float glintCell = vnoise(vec2(uWarp * 46.0, phase * 4.5));
        float starGlint = safePow(clamp(glintCell * (0.65 + 0.45 * fineSilks), 0.0, 1.0), 6.0);
        waterCol += starSilk * (moonSpec * 0.42 + starGlint * (0.95 + 0.55 * uSurge) + fres * 0.26);

        waterCol += vec3(0.12, 0.92, 0.70) * uAurora * (0.14 + 0.20 * silkyFoam) * (0.5 + 0.5 * sin(phase * 1.6));

        float dVia = length(vW - uViaductPos);
        float warmKiss = exp(-dVia * 0.11) * smoothstep(0.12, 0.72, vUv.y);
        waterCol += uWindowTint * vec3(1.0, 0.72, 0.42) * warmKiss * uWindowGain * 0.18;

        // 5.5s Aurora Glacier Surge: cascades shift into luminous aurora-emerald & starlight-gold ribbons!
        float auroraBand = 0.5 + 0.5 * sin(phase * 3.1 + uWarp * 5.0);
        vec3 surgeEmerald = vec3(0.10, 0.98, 0.66);
        vec3 surgeGold = vec3(1.0, 0.86, 0.42);
        vec3 surgeCol = mix(surgeEmerald, surgeGold, clamp(silkyFoam * 0.62 + auroraBand * 0.42, 0.0, 1.0));
        waterCol = mix(waterCol, surgeCol * (1.18 + 0.42 * silkyFoam + 0.35 * starGlint), uSurge * 0.84);

        // Silver aeration at the lip survives both dawn and the aurora surge.
        waterCol = mix(waterCol, starSilk * (1.34 + 0.48 * mistThreads), crestFoam);
        vec3 preFog = clamp(waterCol, 0.0, 2.08);
        vec3 finalCol = applyFog(preFog, dist * 0.62, vW);
        gl_FragColor = vec4(clamp(finalCol, 0.0, 2.10), alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'AlpineWaterfall_StarlightVeil';
  mesh.renderOrder = 3;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

// Build Draw Call 3: Glowing Glacial Plunge Basin & Under-Viaduct Outflow Stream
// Strictly constrained to the flat rocky gorge channel (|along| <= 4.6, slope-masked so ZERO
// bright slivers ever climb onto the steep dark canyon hillsides!)
function buildPlungeBasin(gorge, baseFloorY, sharedU) {
  const segU = 28;
  const segV = 34;
  const positions = [];
  const uvs = [];
  const localCoords = [];
  const slopeHeights = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const fv = iv / segV; // 0 = rear cauldron (-6.4m), 1 = valley outflow delta (+10.8m)
    const across = mix(-6.4, 10.8, fv);
    for (let iu = 0; iu <= segU; iu++) {
      const fu = iu / segU;
      const su = fu * 2 - 1;
      const along = su * 4.6;
      const xz = gorge.xz(along, across);
      const terrainY = sampleAlpineHeight(xz.x, xz.z).surfaceY;
      const elevAboveFloor = Math.max(0, terrainY - baseFloorY);

      const dImpact = Math.hypot(along / 3.8, (across + 4.4) / 3.0);
      const centerLift = Math.max(0, 1 - dImpact * 0.55);
      const edgeTaper = (1 - smooth(0.55, 0.98, Math.abs(su))) * (1 - smooth(0.65, 1.0, fv));
      // Keep vertices cleanly hugged to terrain on flat gorge floor; drop flush on steep sidewalls where alpha=0
      const flatKeep = 1.0 - smooth(0.55, 1.45, elevAboveFloor);
      const y = terrainY + (0.04 + 0.16 * edgeTaper + 0.14 * centerLift) * flatKeep;

      const wp = gorge.point(along, y, across);
      positions.push(wp.x, wp.y, wp.z);
      uvs.push(fu, fv);
      localCoords.push(along, across);
      slopeHeights.push(elevAboveFloor);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (segU + 1) + iu;
      const d = c + 1;
      // Tangent cross outward points down. Face the sky.
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aLocal', new THREE.Float32BufferAttribute(localCoords, 2));
  geo.setAttribute('aSlope', new THREE.Float32BufferAttribute(slopeHeights, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    uniforms: sharedU,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec2 aLocal;
      attribute float aSlope;
      varying vec3 vW;
      varying vec3 vN;
      varying vec2 vUv;
      varying vec2 vLocal;
      varying float vSlope;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        vN = safeNormalize3(mat3(modelMatrix) * normal);
        vUv = uv;
        vLocal = aLocal;
        vSlope = aSlope;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform vec3 uMoonDir;
      uniform vec3 uWindowTint;
      uniform float uTime;
      uniform float uFlowPhase;
      uniform vec2 uImpacts[4];
      uniform float uSurge;
      uniform float uAurora;
      uniform float uWindowGain;
      uniform float uMoonHalo;
      varying vec3 vW;
      varying vec3 vN;
      varying vec2 vUv;
      varying vec2 vLocal;
      varying float vSlope;

      void main() {
        // Hard terrain-slope suppression so zero glowing water can ever climb onto steep canyon hillsides!
        float floorMask = invSmooth(0.55, 1.40, vSlope);
        if (floorMask < 0.006) discard;

        vec3 V = safeNormalize3(cameraPosition - vW);
        vec3 N = safeNormalize3(vN);
        float dist = length(cameraPosition - vW);

        float along = vLocal.x;
        float across = vLocal.y;
        vec2 fromImpact = vec2(along, across + 4.4);
        float rImpact = length(fromImpact);
        float ang = atan(fromImpact.y, fromImpact.x + 1e-5);
        float edgeWave = (vnoise(vec2(along * 0.48 + 1.3, across * 0.38 - 0.8)) - 0.5) * 1.15;

        // Compact gorge cauldron centered at waterfall strike (along=0, across=-4.4)
        float cauldronR = length(vec2(along / 3.85, (across + 4.2) / 2.95)) + edgeWave * 0.13;
        float cauldronMask = invSmooth(0.50, 0.96, cauldronR);

        // Winding glacial outflow stream threading cleanly under central Viaduct arch (between piers & sidewalls)
        float meander = sin((across + 2.0) * 0.24) * 0.48;
        float streamHalfW = mix(2.70, 1.95, smoothstep(-3.0, 2.5, across))
                          + smoothstep(2.5, 8.2, across) * 0.95;
        float streamLat = abs(along - meander) / max(streamHalfW, 0.5) + edgeWave * 0.15;
        float streamLen = smoothstep(-5.6, -3.2, across) * invSmooth(4.6, 9.8, across);
        float streamMask = invSmooth(0.45, 0.95, streamLat) * streamLen;

        // Guaranteed zero-border safety fade strictly inside mesh uv perimeter (ZERO rectangular seam!)
        float uvSafe = smoothstep(0.0, 0.14, vUv.x) * invSmooth(0.86, 1.0, vUv.x)
                     * smoothstep(0.0, 0.10, vUv.y) * invSmooth(0.86, 1.0, vUv.y);
        float basinMask = clamp(max(cauldronMask, streamMask) * uvSafe * floorMask, 0.0, 1.0);
        if (basinMask < 0.006) discard;

        float ripplePhase = rImpact * 2.25 - uFlowPhase * 3.4 + vnoise(vec2(ang * 2.4, rImpact * 0.5)) * 1.4;
        float rings = 0.5 + 0.5 * sin(ripplePhase);
        float rippleMask = exp(-rImpact * 0.25) * (0.45 + 0.55 * rings);

        float boilNoise = vnoise(vec2(along * 1.25, across * 1.15 - uFlowPhase * 1.45)) * 0.62
                        + vnoise(vec2(along * 2.8 - uTime * 0.3, across * 2.4 - uFlowPhase * 2.3)) * 0.38;
        // Four broken, expanding white rims around the actual stream strikes.
        float froth = 0.0;
        for (int i = 0; i < 4; i++) {
          float d = length(vLocal - uImpacts[i]);
          float wave = d * 7.4 - uFlowPhase * 6.3 + float(i) * 1.7 + boilNoise * 2.15;
          float band = smoothstep(0.53, 0.97, cos(wave));
          float churn = invSmooth(0.09, 0.62, d) + band * invSmooth(0.22, 1.65, d);
          froth = max(froth, churn * (0.4 + 0.72 * boilNoise));
        }
        float coreBoil = exp(-safePow(rImpact / 2.8, 1.85)) * (0.58 + 0.52 * boilNoise);
        float causticVeins = safePow(
          clamp(1.0 - abs(vnoise(vec2(along * 0.95, across * 0.72 - uFlowPhase * 0.95)) * 2.0 - 1.0), 0.0, 1.0),
          3.2
        );

        float dawnK = smoothstep(0.55, 0.95, uFogSkyHor.r) * smoothstep(0.24, 0.48, uFogSkyHor.g);
        vec3 poolDeep = mix(vec3(0.03, 0.24, 0.44), vec3(0.12, 0.32, 0.44), dawnK * 0.5);
        vec3 poolGlow = mix(vec3(0.20, 0.80, 1.00), vec3(0.45, 0.84, 0.94), dawnK * 0.4);
        vec3 foamWhite = mix(vec3(0.92, 0.98, 1.08), vec3(1.04, 0.92, 0.84), dawnK * 0.42);

        vec3 col = mix(poolDeep, poolGlow, clamp(0.28 + 0.52 * rippleMask + 0.42 * causticVeins, 0.0, 1.0));
        col = mix(col, foamWhite, clamp(coreBoil * 0.52 + rings * exp(-rImpact * 0.34) * 0.20, 0.0, 1.0));

        col += foamWhite * froth * (0.72 + 0.22 * uSurge);

        float fres = safePow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
        col += vec3(0.55, 0.86, 1.02) * fres * 0.42 * clamp(uMoonHalo, 0.45, 1.2);
        float archD = (across - 0.35) * 0.42;
        float archGold = exp(-(archD * archD)) * invSmooth(1.6, 4.2, abs(along));
        col += uWindowTint * vec3(1.0, 0.72, 0.40) * archGold * uWindowGain * (0.20 + 0.22 * causticVeins);

        float surgePulse = 0.5 + 0.5 * sin(rImpact * 1.45 - uFlowPhase * 4.8);
        vec3 surgeTint = mix(vec3(0.10, 0.98, 0.68), vec3(1.0, 0.86, 0.42), 0.35 + 0.55 * surgePulse);
        col += surgeTint * (uSurge * (0.48 + 0.52 * causticVeins + 0.36 * rings) + uAurora * 0.14 * causticVeins);

        float alpha = clamp(basinMask * (0.72 + 0.24 * coreBoil + 0.12 * rippleMask + 0.18 * froth), 0.0, 0.92);
        vec3 fogged = applyFog(clamp(col, 0.0, 2.02), dist * 0.66, vW);
        gl_FragColor = vec4(clamp(fogged, 0.0, 2.06), alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'AlpineWaterfall_PlungeBasin';
  mesh.renderOrder = 2;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

// Build Draw Call 4: Rising Crystal Mist Plume + Glittering Aurora Surge Diamond Spray (1 Points draw call)
function buildMistAndSpray(gorge, baseFloorY, lipY, sharedU, rng) {
  const MIST_COUNT = 180;
  const CASCADE_SPARK_COUNT = 55;
  const SURGE_SPRAY_COUNT = 65;
  const TOTAL = MIST_COUNT + CASCADE_SPARK_COUNT + SURGE_SPRAY_COUNT;

  const positions = new Float32Array(TOTAL * 3);
  const aSeed = new Float32Array(TOTAL * 4);
  const aMotion = new Float32Array(TOTAL * 4);

  const tmp = new THREE.Vector3();
  let idx = 0;

  // 1) 180 Soft Billowing Glacial Mist Plumes centered in the gorge cauldron & curling beneath central Viaduct arches
  for (let i = 0; i < MIST_COUNT; i++) {
    const along = (rng() - 0.5) * 6.0;
    const across = -5.4 + rng() * 4.6;
    const xz = gorge.xz(along, across);
    const groundY = sampleAlpineHeight(xz.x, xz.z).surfaceY;
    gorge.point(along, groundY + 0.20 + rng() * 1.2, across, tmp);
    positions.set([tmp.x, tmp.y, tmp.z], idx * 3);
    aSeed.set([rng(), 0.14 + rng() * 0.14, 2.9 + rng() * 4.0, 0.0], idx * 4);
    aMotion.set([
      (rng() - 0.5) * 1.8,     // focused lateral billow inside canyon
      4.2 + rng() * 7.4,       // buoyant rise height
      3.2 + rng() * 6.2,       // valley outward drift beneath Viaduct arches
      rng() * TAU,
    ], idx * 4);
    idx++;
  }

  // Free droplets leave the same four notches and fall to the pool.
  for (let i = 0; i < CASCADE_SPARK_COUNT; i++) {
    const stream = STREAMS[i % STREAMS.length];
    const along = stream.alongCenter + (rng() - 0.5) * stream.widthTop;
    const across = -7.8 + rng() * 0.54;
    const y = spillwayLipY(along, lipY);
    gorge.point(along, y, across, tmp);
    positions.set([tmp.x, tmp.y, tmp.z], idx * 3);
    aSeed.set([rng(), 0, 0.42 + rng() * 0.56, 1.0], idx * 4);
    aMotion.set([
      stream.impact.x - stream.alongCenter + (rng() - 0.5) * 0.52,
      y - baseFloorY,
      stream.impact.y - across,
      rng() * TAU,
    ], idx * 4);
    idx++;
  }

  // 3) 65 Plunge Eruption Diamond Spray Droplets (bounce softly at rest; erupt 12..21m UPWARD on Aurora Surge!)
  for (let i = 0; i < SURGE_SPRAY_COUNT; i++) {
    const along = (rng() - 0.5) * 5.4;
    const across = -5.2 + rng() * 3.0;
    gorge.point(along, baseFloorY + 0.45, across, tmp);
    positions.set([tmp.x, tmp.y, tmp.z], idx * 3);
    aSeed.set([rng(), 0.44 + rng() * 0.42, 0.54 + rng() * 0.72, 2.0], idx * 4);
    aMotion.set([
      (rng() - 0.5) * 3.8,
      11.5 + rng() * 10.5,
      2.6 + rng() * 5.4,
      rng() * TAU,
    ], idx * 4);
    idx++;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 4));
  geo.setAttribute('aMotion', new THREE.BufferAttribute(aMotion, 4));

  const mat = new THREE.ShaderMaterial({
    uniforms: sharedU,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      ${FALL_TIME}
      attribute vec4 aSeed;
      attribute vec4 aMotion;
      uniform float uFlowTime;
      uniform float uTime;
      uniform float uFlowPhase;
      uniform float uSurge;
      uniform float uWindAmt;
      uniform float uPixel;
      uniform vec3 uOutDir;
      uniform vec3 uTangDir;
      varying float vLife;
      varying float vKind;
      varying float vPhase;
      varying float vDist;
      varying vec3 vW;

      void main() {
        float kind = aSeed.w;
        // uFlowPhase already integrates the surge. Multiplying elapsed time
        // by the changing gain would rewind spray as the surge subsides.
        float life = fract(uFlowPhase * aSeed.y + aSeed.x);
        vec3 p = position;

        if (kind < 0.5) {
          float arc = smoothstep(0.0, 0.85, life);
          float swirl = sin(uTime * 0.75 + aMotion.w + life * 4.2) * (0.55 + 0.65 * life);
          p.y += aMotion.y * arc * (1.0 + 0.45 * uSurge);
          p += uOutDir * (aMotion.z * life * (0.85 + 0.35 * uSurge));
          p += uTangDir * (aMotion.x * life + swirl + uWindAmt * life * 1.6);
        } else if (kind < 1.5) {
          float duration = arrivalTime(aMotion.y);
          life = fract(uFlowTime / duration + aSeed.x);
          float age = life * duration;
          float sway = sin(uTime * 1.8 + aMotion.w + life * 6.0) * 0.26;
          p.y -= (1.6 + 4.9 * age) * age;
          p += uOutDir * (aMotion.z * life + 0.7 * uSurge * sin(life * 3.14159));
          p += uTangDir * (aMotion.x * life + sway + uWindAmt * life * 0.9);
        } else {
          float heightScale = mix(0.24, 1.0, uSurge);
          float parabola = 4.0 * life * (1.0 - life);
          p.y += aMotion.y * heightScale * parabola;
          p += uOutDir * (aMotion.z * life * mix(0.42, 1.15, uSurge));
          p += uTangDir * (aMotion.x * life * mix(0.50, 1.15, uSurge) + sin(uTime * 2.6 + aMotion.w) * 0.40);
        }

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vec4 mv = viewMatrix * wp;
        gl_Position = projectionMatrix * mv;
        float d = max(-mv.z, 1.0);
        vDist = d;
        vW = wp.xyz;
        vLife = life;
        vKind = kind;
        vPhase = aMotion.w;

        float baseSize = aSeed.z * (kind < 0.5 ? (0.75 + 0.78 * life) : (0.85 + 0.55 * uSurge));
        float pxSize = baseSize / (d * max(uPixel, 1e-5));
        gl_PointSize = kind < 0.5 ? clamp(pxSize, 5.5, 48.0) : clamp(pxSize, 2.2, 18.0);
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform float uTime;
      uniform float uSurge;
      uniform float uAurora;
      uniform float uMoonHalo;
      varying float vLife;
      varying float vKind;
      varying float vPhase;
      varying float vDist;
      varying vec3 vW;

      void main() {
        vec2 q = (gl_PointCoord - 0.5) * 2.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;

        float env = sin(vLife * 3.14159265);
        float fogKeep = exp(-vDist * uFogDen * 0.44);
        float dawnK = smoothstep(0.55, 0.95, uFogSkyHor.r) * smoothstep(0.24, 0.48, uFogSkyHor.g);

        if (vKind < 0.5) {
          // Wispy broken-edge mist plume (never reads as a crisp round circle!)
          float wispA = vnoise(q * 2.8 + vec2(vPhase, -uTime * 0.30));
          float wispB = vnoise(q * 5.6 - vec2(uTime * 0.22, vPhase * 1.7));
          float wisp = 0.42 + 0.58 * (wispA * 0.65 + wispB * 0.35);
          float softBlob = exp(-r2 * 4.4) * (1.0 - smoothstep(0.58, 1.0, sqrt(r2))) * wisp;
          vec3 mistCol = mix(vec3(0.26, 0.66, 0.86), vec3(0.68, 0.78, 0.86), dawnK * 0.48);
          vec3 surgeMist = mix(vec3(0.14, 0.92, 0.68), vec3(0.88, 0.82, 0.48), 0.35 + 0.40 * vLife);
          mistCol = mix(mistCol, surgeMist, uSurge * 0.75);
          mistCol += vec3(0.12, 0.72, 0.64) * uAurora * 0.22;
          float a = softBlob * env * (0.105 + 0.085 * uSurge) * fogKeep * clamp(uMoonHalo, 0.55, 1.15);
          if (a < 0.003) discard;
          gl_FragColor = vec4(clamp(mistCol * a, 0.0, 1.42), 1.0);
        } else {
          float core = exp(-r2 * 15.0);
          float crossRay = exp(-abs(q.x) * 14.0 - r2 * 4.5) + exp(-abs(q.y) * 14.0 - r2 * 4.5);
          float twinkle = 0.62 + 0.38 * sin(uTime * 6.5 + vPhase * 7.0);
          float spark = (core * 1.15 + crossRay * 0.26) * twinkle;

          vec3 baseSpark = mix(vec3(0.68, 0.94, 1.08), vec3(1.0, 0.96, 0.88), core * 0.55);
          vec3 auroraSpark = mix(vec3(0.18, 1.0, 0.72), vec3(1.0, 0.88, 0.44), fract(vPhase * 0.618));
          vec3 col = mix(baseSpark, auroraSpark, uSurge * 0.86);

          float surgeVis = vKind > 1.5 ? mix(0.32, 1.25, uSurge) : mix(0.62, 1.12, uSurge);
          float a = spark * env * surgeVis * fogKeep;
          if (a < 0.004) discard;
          gl_FragColor = vec4(clamp(col * a, 0.0, 1.80), 1.0);
        }
      }
    `,
  });

  const pts = new THREE.Points(geo, mat);
  pts.name = 'AlpineWaterfall_MistSpray';
  pts.renderOrder = 4;
  pts.frustumCulled = false;
  return pts;
}

// Build Independent Reflection Proxy (1 lightweight draw call <= 1, NEVER reparenting main meshes!)
function buildReflectionProxy(gorge, baseFloorY, lipY, sharedU) {
  const geo = cascadeGeometry(gorge, baseFloorY, lipY, true);

  const reflMat = new THREE.ShaderMaterial({
    uniforms: {
      ...fogUniforms,
      uFlowTime: sharedU.uFlowTime,
      uSurge: sharedU.uSurge,
      uAurora: sharedU.uAurora,
      uReflGain: { value: 1.0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 aRibbon;
      varying float vFallDist;
      varying vec3 vW;
      varying vec2 vUv;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        vUv = uv;
        vFallDist = aRibbon.w;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      ${FALL_TIME}
      uniform float uFlowTime;
      uniform float uSurge;
      uniform float uAurora;
      uniform float uReflGain;
      varying float vFallDist;
      varying vec3 vW;
      varying vec2 vUv;

      void main() {
        float edge = 1.0 - abs(vUv.x * 2.0 - 1.0);
        float mask = smoothstep(0.05, 0.38, edge) * smoothstep(0.0, 0.14, vUv.y) * invSmooth(0.84, 1.0, vUv.y);
        if (mask < 0.01) discard;
        float streak = 0.60 + 0.40 * vnoise(vec2(vUv.x * 7.5, (arrivalTime(vFallDist) - uFlowTime) * 1.62));
        vec3 baseCol = mix(vec3(0.22, 0.72, 0.94), vec3(0.86, 0.96, 1.05), streak * 0.65);
        vec3 surgeCol = mix(vec3(0.14, 0.96, 0.68), vec3(1.0, 0.86, 0.46), streak * 0.6);
        vec3 col = mix(baseCol, surgeCol, uSurge * 0.82) * (0.72 + 0.35 * uSurge) * uReflGain;
        col += vec3(0.10, 0.78, 0.62) * uAurora * 0.14;
        float dist = length(vW - cameraPosition);
        vec3 fogged = applyFog(clamp(col, 0.0, 1.65), dist * 0.62, vW);
        gl_FragColor = vec4(clamp(fogged, 0.0, 1.75), mask * 0.78);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, reflMat);
  mesh.name = 'AlpineWaterfall_ReflectionProxy';
  return { mesh, reflMat };
}

export function buildAlpineWaterfall(scene) {
  const rng = mulberry32(20261224);
  const th = THEMES[0];
  const frame = computeViaductFrame(0.5);
  const gorge = makeGorgeHelper(frame);

  // Sample exact rocky gorge floor height at impact center directly from env.js
  const impactXZ = gorge.xz(0.0, -4.5);
  const impactSample = sampleAlpineHeight(impactXZ.x, impactXZ.z);
  const baseFloorY = impactSample.surfaceY; // ~1.70m
  const lipY = VIADUCT_DECK_Y + 5.5; // 24.3m base lip (carved notch undulates ~22.6..24.4m; ice spires crown ~24.8m!)

  const viaductMid = frame.pos.clone();

  const sharedU = {
    ...fogUniforms,
    uTime: { value: 0 },
    uFlowPhase: { value: 0 },
    uFlowTime: { value: 0 },
    uImpacts: { value: STREAMS.map(stream => stream.impact) },
    uSurge: { value: 0 },
    uWindAmt: { value: 0.25 },
    uPixel: { value: 0.0012 },
    uMoonDir: { value: MOON_DIR.clone() },
    uMtnSnow: { value: new THREE.Color(...th.mtnSnow) },
    uMtnRock: { value: new THREE.Color(...th.mtnRock) },
    uWindowTint: { value: new THREE.Color(...th.windowTint) },
    uWindowGain: { value: th.windowGain },
    uAurora: { value: th.aurora },
    uMoonHalo: { value: th.moonHalo },
    uViaductPos: { value: viaductMid },
    uOutDir: { value: frame.out.clone() },
    uTangDir: { value: frame.tang.clone() },
  };

  const group = new THREE.Group();
  group.name = 'Alpine Starlight Glacier Waterfall';

  // 4 Main Draw Calls (strictly <= 5!)
  const massifMesh = buildGlacierMassif(gorge, baseFloorY, lipY, sharedU, rng);
  const veilMesh = buildStarlightVeil(gorge, baseFloorY, lipY, sharedU);
  const basinMesh = buildPlungeBasin(gorge, baseFloorY, sharedU);
  const mistPoints = buildMistAndSpray(gorge, baseFloorY, lipY, sharedU, rng);
  group.add(massifMesh, basinMesh, veilMesh, mistPoints);

  // Interactive 24th Easter Egg invisible raycastable hitbox (0 draw calls, spans full waterfall crest-to-basin!)
  const hitGeo = new THREE.BoxGeometry(10.6, 24.6, 7.6);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.name = 'AlpineWaterfallHitbox';
  const hitCenter = gorge.point(0.0, (baseFloorY + lipY + 1.2) * 0.5, -6.2);
  const hitBasis = new THREE.Matrix4().makeBasis(frame.tang, frame.up, frame.out);
  hitMesh.position.copy(hitCenter);
  hitMesh.quaternion.setFromRotationMatrix(hitBasis);
  hitMesh.userData.alpineWaterfall = true;
  hitMesh.userData.eggId = 'waterfall';
  group.add(hitMesh);
  const hitTargets = [hitMesh];

  // Independent lightweight Reflection Proxy (1 draw call <= 1)
  const { mesh: reflMesh, reflMat } = buildReflectionProxy(gorge, baseFloorY, lipY, sharedU);
  const reflectionProxies = [reflMesh];

  // 1 Cool Glacial Turquoise Ground Bounce Pool directly beneath the central Viaduct arch outflow (<= 1 budget)
  const poolXZ = gorge.xz(0.0, 0.5);
  const poolY = sampleAlpineHeight(poolXZ.x, poolXZ.z).surfaceY + 0.14;
  const pools = [
    {
      pos: [poolXZ.x, poolY, poolXZ.z],
      k: 0.44,
      col: [0.22, 0.84, 1.0],
      always: true,
    },
  ];

  if (scene) scene.add(group);

  // Runtime state & 5.5-second Aurora Glacier Surge Easter Egg
  let lastT = 0;
  let surgeStart = -999;
  let smoothSurge = 0;
  let flowPhase = 0;

  function triggerSurge(now = lastT) {
    const tVal = Number.isFinite(now) ? now : lastT;
    surgeStart = tVal;
  }

  function update(t = 0, dt = 0.016, intro = null, wind = null, themeState = null) {
    const safeT = Number.isFinite(t) ? t : 0;
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    lastT = safeT;

    const introVal = typeof intro === 'number'
      ? intro
      : (Number.isFinite(intro?.intro) ? intro.intro : I.full + 3);
    const introVis = smooth(I.village - 0.5, I.village + 1.5, introVal);

    let windAmt = 0.25;
    let pixelVal = Number.isFinite(themeState?.pixel) && themeState.pixel > 0 ? themeState.pixel : 0.0012;
    if (typeof wind === 'number' && Number.isFinite(wind)) {
      if (wind > 0 && wind < 0.025) pixelVal = wind;
      else windAmt = clamp(Math.abs(wind), 0, 2.2);
    } else if (wind && typeof wind === 'object') {
      if (Number.isFinite(wind.strength)) windAmt = clamp(wind.strength, 0, 2.2);
      else if (Number.isFinite(wind.speed)) windAmt = clamp(wind.speed, 0, 2.2);
    }

    const age = safeT - surgeStart;
    const inSurge = age >= 0 && age <= SURGE_DURATION;
    const targetSurge = inSurge
      ? smooth(0.0, 0.45, age) * (1.0 - smooth(SURGE_DURATION - 1.35, SURGE_DURATION, age))
      : 0.0;
    smoothSurge = damp(smoothSurge, targetSurge, 6.2, safeDt);

    flowPhase += safeDt * (1.0 + 1.45 * smoothSurge);

    sharedU.uTime.value = safeT;
    sharedU.uFlowPhase.value = flowPhase;
    sharedU.uFlowTime.value = safeT;
    sharedU.uSurge.value = smoothSurge;
    sharedU.uWindAmt.value = windAmt;
    sharedU.uPixel.value = pixelVal;

    if (themeState) {
      if (themeState.mtnSnow) sharedU.uMtnSnow.value.fromArray(themeState.mtnSnow);
      if (themeState.mtnRock) sharedU.uMtnRock.value.fromArray(themeState.mtnRock);
      if (themeState.windowTint) sharedU.uWindowTint.value.fromArray(themeState.windowTint);
      if (typeof themeState.windowGain === 'number') sharedU.uWindowGain.value = themeState.windowGain;
      if (typeof themeState.aurora === 'number') sharedU.uAurora.value = themeState.aurora;
      if (typeof themeState.moonHalo === 'number') sharedU.uMoonHalo.value = themeState.moonHalo;
    }

    const breath = 0.93 + 0.07 * Math.sin(safeT * 1.65);
    const gain = mix(0.68, 1.0, introVis);
    pools[0].k = (0.44 * gain + smoothSurge * 0.34) * breath;
    pools[0].col[0] = mix(0.22, 0.24, smoothSurge);
    pools[0].col[1] = mix(0.84, 0.98, smoothSurge);
    pools[0].col[2] = mix(1.00, 0.74, smoothSurge);
  }

  function updateReflection(reflState = null) {
    const waveBoost = reflState?.waveBoost ?? 0;
    reflMat.uniforms.uReflGain.value = clamp(0.85 + 0.35 * smoothSurge + 0.12 * waveBoost, 0.5, 1.45);
  }

  let drawCalls = 0;
  let triangles = 0;
  let clearcoatCount = 0;
  let physicalCount = 0;
  let pointLightCount = 0;
  group.traverse((obj) => {
    if (obj.isPointLight) pointLightCount++;
    const mats = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
    for (const m of mats) {
      if (m.isMeshPhysicalMaterial) physicalCount++;
      if (typeof m.clearcoat === 'number' && m.clearcoat > 0) clearcoatCount++;
    }
    if ((obj.isMesh || obj.isPoints) && obj.visible && obj.material?.visible !== false) {
      drawCalls++;
      if (obj.isMesh && obj.geometry?.attributes?.position) {
        triangles += obj.geometry.index
          ? obj.geometry.index.count / 3
          : obj.geometry.attributes.position.count / 3;
      }
    }
  });

  const crestPos = gorge.point(0.0, spillwayLipY(0, lipY), -8.5);
  const plungePos = gorge.point(0.0, baseFloorY, -4.5);

  const stats = {
    drawCalls,
    reflectionDrawCalls: reflectionProxies.length,
    pools: pools.length,
    triangles: Math.round(triangles),
    clearcoatCount,
    physicalCount,
    pointLightCount,
    viaductCenter: frame.pos.toArray().map((v) => +v.toFixed(2)),
    crestPos: crestPos.toArray().map((v) => +v.toFixed(2)),
    plungePos: plungePos.toArray().map((v) => +v.toFixed(2)),
    heightMeters: +(lipY + 0.8 - baseFloorY).toFixed(2),
    surgeDuration: SURGE_DURATION,
  };

  return {
    group,
    hitTargets,
    pickables: hitTargets,
    pools,
    reflectionProxies,
    triggerSurge,
    update,
    updateReflection,
    stats,
  };
}
