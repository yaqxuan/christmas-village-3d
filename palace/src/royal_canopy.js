// Imperial Courtyard Starlight Catenary Canopy, Crystal Snowflake Chandelier Pendants,
// Gilded-Bronze & Limestone Obelisk Lamp Pylons & Illuminated Palace Entrance Crystal Topiaries.
//
// Brings unmistakable Vienna Schönbrunn / Galeries Lafayette Imperial Christmas grandeur into the
// Hero, Bridge Arrival, Courtyard Promenade, and Aerial vistas while keeping the Grand Christmas
// Tree, Main Palace portico, all 3 enterable portals, and tour.js spline 100% unobstructed:
//   1. 4 Tall Sculpted Gilded-Bronze & Cream-Limestone Imperial Obelisk Lamp Pylons (height ~8.8m)
//      anchoring the open SW & SE outer perimeter terrace at (±27.8, 0, 9.2) and (±24.8, 0, 21.8),
//      with stepped ashlar limestone pedestals, fluted dark-bronze & champagne-gold tapered shafts,
//      festive snow-dusted spruce wreath collars, twin Baroque scrolled lantern arms at y = 5.4m,
//      and radiant 8-Point Gilded Crystal Star Finials at y = 8.4m.
//   2. 16 Sweeping Elevated Golden Starlight Catenary Strands (y = 7.22..11.15m) with ~700 twinkling
//      champagne-gold & icy-pearl starlight bulbs and 12 Suspended Sculpted 3D Crystal Snowflake &
//      Champagne-Gold Star Chandelier Pendants that gently rotate and sway in the winter breeze.
//      Every wire endpoint terminates cleanly onto a real physical masonry bracket, finial mast,
//      colonnade pier collar, or obelisk tie-in ring (ZERO floating wire ends).
//   3. 8 Illuminated Champagne-Gold Crystal Topiary Cone Trees (height ~2.48m) in carved fluted
//      limestone urns flanking the Main Palace Grand Staircase Approaches & Palace Facade piers
//      (±7.5, -28.6) / (±15.8, -33.2) and West Orangerie / East Salon portico flanks (±27.8, -7.35 / +3.35).
//   4. Clickable Easter Egg (`userData.royalCanopy = true` on all 4 Obelisk Pylons): triggers a
//      shimmering 4.8s golden starlight wave racing along all catenaries, snowflake pendants,
//      obelisk finials, and crystal topiaries.
//
// Strict Performance & Hygiene Contract:
//   - 7 main draw calls (<= 10), 1 independent reflection proxy draw call (<= 1), 2 ground pools (<= 2)
//   - 0 MeshPhysicalMaterial, 0 clearcoat, 0 PointLights
//   - castShadow + shadowSide=THREE.BackSide ONLY on solid opaque stone/bronze/foliage meshes
//   - Full FOG integration from ./env.js, zero reserved GLSL identifiers, HDR outputs clamped <= 2.15.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FOG, fogUniforms, MOON_DIR } from './env.js';
import { GLSL_COMMON, I, clamp, damp, mix, mulberry32, smooth } from './util.js';

const TAU = Math.PI * 2;
const WAVE_DURATION = 4.8;

// 4 mathematically verified clear SW/SE outer perimeter Obelisk Lamp Pylon coordinates
// (>= 5.9m clear of tour.js, >= 3.0m edge-clear of South Balustrade piers, >= 3.48m clear of Moat r>=36.5)
export const OBELISK_PYLON_SPOTS = [
  { id: 'sw-wing',    name: 'SW Wing Flank Obelisk Pylon',    side: -1, x: -27.8, z:  9.2, waveCoord: 0.24 },
  { id: 'sw-terrace', name: 'SW Outer Terrace Obelisk Pylon', side: -1, x: -24.8, z: 21.8, waveCoord: 0.02 },
  { id: 'se-wing',    name: 'SE Wing Flank Obelisk Pylon',    side:  1, x:  27.8, z:  9.2, waveCoord: 0.24 },
  { id: 'se-terrace', name: 'SE Outer Terrace Obelisk Pylon', side:  1, x:  24.8, z: 21.8, waveCoord: 0.02 },
];

// 8 mathematically verified clear Illuminated Champagne-Gold Crystal Topiary Cone Tree coordinates
// Main Palace inner pair clears portico cheek walls (±8.70, -30.68) by 2.40m & avenue urns (±5.05, -29.0) by 2.48m;
// Main Palace outer pair clears Sentinel Obelisks (±11.6, -31.8) by 4.43m, North Angels (±19.8, -31.6) by 4.31m,
// and sits centered in front of the solid facade pier between x=±14 window and Corner Pavilion;
// Wing pairs sit >= 2.20m clear of wing walls (x=±30), >= 2.50m clear of porch columns (±27.85, -4.85/+0.85),
// >= 3.25m clear of wing doors (z=-2.0), and >= 4.6m clear of tour.js.
export const TOPIARY_SPOTS = [
  { id: 'main-inner-w', x:  -7.5, z: -28.6, yaw:  0.18, scale: 1.04, waveCoord: 0.94 },
  { id: 'main-inner-e', x:   7.5, z: -28.6, yaw: -0.18, scale: 1.04, waveCoord: 0.94 },
  { id: 'main-outer-w', x: -15.8, z: -33.2, yaw:  0.12, scale: 1.02, waveCoord: 0.98 },
  { id: 'main-outer-e', x:  15.8, z: -33.2, yaw: -0.12, scale: 1.02, waveCoord: 0.98 },
  { id: 'west-wing-n',  x: -27.8, z:  -7.35, yaw:  Math.PI * 0.5, scale: 0.96, waveCoord: 0.56 },
  { id: 'west-wing-s',  x: -27.8, z:   3.35, yaw:  Math.PI * 0.5, scale: 0.96, waveCoord: 0.36 },
  { id: 'east-wing-n',  x:  27.8, z:  -7.35, yaw: -Math.PI * 0.5, scale: 0.96, waveCoord: 0.56 },
  { id: 'east-wing-s',  x:  27.8, z:   3.35, yaw: -Math.PI * 0.5, scale: 0.96, waveCoord: 0.36 },
];

// ---------------------------------------------------------------- geometry & attribute helpers
function makeMatrix(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  return m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
}

function normalizeGeo(rawGeo, extraKeep = []) {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (rawGeo !== geo) rawGeo.dispose();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const count = geo.attributes.position.count;
  if (!geo.attributes.uv) {
    const pos = geo.attributes.position;
    const uvs = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.32 + pos.getZ(i) * 0.32;
      uvs[i * 2 + 1] = pos.getY(i) * 0.32;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  const keep = new Set(['position', 'normal', 'uv', ...extraKeep]);
  for (const key of Object.keys(geo.attributes)) {
    if (!keep.has(key)) geo.deleteAttribute(key);
  }
  return geo;
}

function projectWorldBoxUVs(geo, scaleU = 0.28, scaleV = 0.28) {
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

function paintVertexColor(geo, hexOrRgb, jitter = 0, rng = null) {
  const c = Array.isArray(hexOrRgb)
    ? new THREE.Color(hexOrRgb[0], hexOrRgb[1], hexOrRgb[2])
    : new THREE.Color(hexOrRgb);
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const k = jitter > 0 && rng ? 1 - jitter * 0.5 + rng() * jitter : 1;
    arr[i * 3] = clamp(c.r * k, 0, 1);
    arr[i * 3 + 1] = clamp(c.g * k, 0, 1);
    arr[i * 3 + 2] = clamp(c.b * k, 0, 1);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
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

function setAttrVec4(geo, name, x, y, z, w) {
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    arr[i * 4] = x;
    arr[i * 4 + 1] = y;
    arr[i * 4 + 2] = z;
    arr[i * 4 + 3] = w;
  }
  geo.setAttribute(name, new THREE.BufferAttribute(arr, 4));
  return geo;
}

function mergeBucket(geos) {
  if (!geos.length) return null;
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  geos.length = 0;
  return merged;
}

function pushStone(bucket, rawGeo, mat) {
  const geo = normalizeGeo(rawGeo);
  if (mat) geo.applyMatrix4(mat);
  projectWorldBoxUVs(geo, 0.30, 0.30);
  bucket.push(geo);
}

function pushColored(bucket, rawGeo, mat, hex, jitter = 0, rng = null) {
  const geo = normalizeGeo(rawGeo, ['color']);
  if (mat) geo.applyMatrix4(mat);
  paintVertexColor(geo, hex, jitter, rng);
  bucket.push(geo);
}

function pushGlowGeo(bucket, rawGeo, mat, kind, waveCoord, phase, tintHex) {
  const geo = normalizeGeo(rawGeo, ['color', 'aGlow']);
  if (mat) geo.applyMatrix4(mat);
  paintVertexColor(geo, tintHex);
  setAttrVec4(geo, 'aGlow', kind, waveCoord, phase, 1.0);
  bucket.push(geo);
}

function pushRefl(bucket, rawGeo, mat, rgbOrHex) {
  const geo = normalizeGeo(rawGeo, ['color']);
  if (mat) geo.applyMatrix4(mat);
  paintVertexColor(geo, rgbOrHex);
  bucket.push(geo);
}

// ---------------------------------------------------------------- Shared GLSL helpers
const GLSL_CANOPY_FX = /* glsl */`
float canopyWavePulse(float coord, float wAge) {
  if (wAge < 0.0 || wAge > 4.8) return 0.0;
  float prog = wAge / 4.8;
  float lead = exp(-pow((coord - prog * 1.38) * 6.0, 2.0));
  float echo = exp(-pow(((1.0 - coord) - max(0.0, prog - 0.36) * 1.48) * 5.2, 2.0)) * 0.74;
  float env = smoothstep(0.0, 0.16, wAge) * (1.0 - smoothstep(4.05, 4.8, wAge));
  return clamp((lead + echo) * env, 0.0, 1.35);
}

vec3 canopyWindSway(vec3 worldPos, float sagFactor, float phase, float uTime, vec2 uWindDir, float uWindAmt) {
  float gust = sin(uTime * 1.12 + phase) * 0.66 + sin(uTime * 2.05 + phase * 1.63 + worldPos.z * 0.11) * 0.34;
  float amp = sagFactor * uWindAmt * 0.052;
  return vec3(uWindDir.x * gust * amp, -abs(gust) * amp * 0.14, uWindDir.y * gust * amp);
}
`;

// ---------------------------------------------------------------- 1) Architectural Anchor Network
// Computes exact physical anchor coordinates matching src/palace.js geometry (ZERO floating wires!).
function computeCatenaryNetwork() {
  // Exact Curved Colonnade cubic Bezier from src/palace.js (lines 2824-2829)
  const colCurveEast = new THREE.CubicBezierCurve3(
    new THREE.Vector3(23.6, 0, -36.4),
    new THREE.Vector3(34.8, 0, -33.4),
    new THREE.Vector3(38.4, 0, -23.6),
    new THREE.Vector3(36.8, 0, -11.6),
  );
  const colPtsE = colCurveEast.getSpacedPoints(9);

  const spans = [];
  const anchors = [];
  const wallBrackets = [];
  const colonnadeFinials = [];
  const terminalCollars = [];
  const wingCornerMounts = [];

  for (const s of [-1, 1]) {
    const tag = s < 0 ? 'W' : 'E';
    // 1. Main Palace Corner Pavilion South-Outer Pilaster (palace.js line 2005: x = ±23.70, z = -35.34, +1.0m above banner!)
    const pPav = new THREE.Vector3(s * 23.70, 11.15, -35.34);
    wallBrackets.push({ side: s, pos: pPav.clone(), yaw: s * 0.38 });
    anchors.push({ id: `${tag}_pavilion`, pos: pPav.clone(), support: 'Main Palace Corner Pavilion Pilaster' });

    // 2. Curved Colonnade Balustrade Pier Finial Standards (seated cleanly on balustrade top y = 7.10!)
    const pCol3 = new THREE.Vector3(s * colPtsE[3].x, 8.00, colPtsE[3].z);
    const pCol6 = new THREE.Vector3(s * colPtsE[6].x, 8.00, colPtsE[6].z);
    colonnadeFinials.push({ side: s, baseY: 7.08, pos: pCol3.clone() });
    colonnadeFinials.push({ side: s, baseY: 7.08, pos: pCol6.clone() });
    anchors.push({ id: `${tag}_col3`, pos: pCol3.clone(), support: 'Curved Colonnade Pier 3 Finial' });
    anchors.push({ id: `${tag}_col6`, pos: pCol6.clone(), support: 'Curved Colonnade Pier 6 Finial' });

    // 3. Curved Colonnade South Terminal Pier Collar (palace.js line 2869: (±36.75, -12.60), urn lamp collar y = 8.18)
    const pColS = new THREE.Vector3(s * 36.75, 8.18, -12.60);
    terminalCollars.push({ side: s, pos: pColS.clone() });
    anchors.push({ id: `${tag}_colSouth`, pos: pColS.clone(), support: 'Colonnade South Terminal Pier Collar' });

    // 4. Palace Wing Courtyard Corner Mounts:
    //    - West Orangerie (x = -30.24, eave cornice top y = 6.56): slender gilded Palmenhaus corner finial mast -> y = 9.10
    //    - East Salon (x = +29.94, solid rooftop balustrade corner piers rise to y = 9.64): bolted gilded bracket at y = 9.10
    //    Ensures Span E sails >= 0.48m cleanly ABOVE West porch arch (y = 8.02) & East pediment (y = 7.47)!
    const wx = s < 0 ? -30.24 : 29.94;
    const pWingN = new THREE.Vector3(wx, 9.10, -11.75);
    const pWingS = new THREE.Vector3(wx, 9.10, 7.75);
    wingCornerMounts.push({ side: s, pos: pWingN.clone(), isMast: s < 0, baseY: 6.54 });
    wingCornerMounts.push({ side: s, pos: pWingS.clone(), isMast: s < 0, baseY: 6.54 });
    anchors.push({ id: `${tag}_wingN`, pos: pWingN.clone(), support: s < 0 ? 'West Orangerie NE Finial Mast' : 'East Salon NW Balustrade Pier' });
    anchors.push({ id: `${tag}_wingS`, pos: pWingS.clone(), support: s < 0 ? 'West Orangerie SE Finial Mast' : 'East Salon SW Balustrade Pier' });

    // 5. SW & SE Tall Imperial Obelisk Lamp Pylons (tie-in collars at y = 8.12 and lower festoon ring at y = 7.86)
    const pOb1Hi = new THREE.Vector3(s * 27.8, 8.12, 9.2);
    const pOb2Hi = new THREE.Vector3(s * 24.8, 8.12, 21.8);
    const pOb1Lo = new THREE.Vector3(s * 27.8, 7.86, 9.2);
    const pOb2Lo = new THREE.Vector3(s * 24.8, 7.86, 21.8);
    anchors.push({ id: `${tag}_obelisk1`, pos: pOb1Hi.clone(), support: `${tag} Wing Flank Obelisk Pylon` });
    anchors.push({ id: `${tag}_obelisk2`, pos: pOb2Hi.clone(), support: `${tag} Outer Terrace Obelisk Pylon` });

    // 8 symmetrical spans per side = 16 graceful elevated catenary strands, carrying 12 total Crystal Snowflake Pendants
    spans.push(
      {
        id: `${tag}_pav_col3`, a: pPav, b: pCol3, sag: 0.72,
        waveA: 0.98, waveB: 0.86, bulbStep: 0.34, phase: s < 0 ? 0.3 : 1.7,
        pendants: [{ u: 0.50, scale: 1.08, spinDir: s }],
      },
      {
        id: `${tag}_col3_col6`, a: pCol3, b: pCol6, sag: 0.56,
        waveA: 0.86, waveB: 0.76, bulbStep: 0.36, phase: s < 0 ? 1.1 : 2.6,
        pendants: [{ u: 0.50, scale: 0.98, spinDir: -s }],
      },
      {
        id: `${tag}_col6_colS`, a: pCol6, b: pColS, sag: 0.52,
        waveA: 0.76, waveB: 0.68, bulbStep: 0.36, phase: s < 0 ? 2.1 : 3.5,
        pendants: [{ u: 0.50, scale: 0.98, spinDir: s }],
      },
      {
        id: `${tag}_colS_wingN`, a: pColS, b: pWingN, sag: 0.42,
        waveA: 0.68, waveB: 0.60, bulbStep: 0.36, phase: s < 0 ? 2.9 : 4.2,
        pendants: [],
      },
      {
        id: `${tag}_wing_eave`, a: pWingN, b: pWingS, sag: 0.58,
        waveA: 0.60, waveB: 0.32, bulbStep: 0.34, phase: s < 0 ? 3.8 : 5.1,
        // Placed symmetrically at u=0.24 (z=-7.07) and u=0.76 (z=+3.07), framing Wing Portico with ZERO arch overlap!
        pendants: [
          { u: 0.24, scale: 1.04, spinDir: -s },
          { u: 0.76, scale: 1.04, spinDir: s },
        ],
      },
      {
        id: `${tag}_wingS_ob1`, a: pWingS, b: pOb1Hi, sag: 0.22,
        waveA: 0.32, waveB: 0.24, bulbStep: 0.36, phase: s < 0 ? 4.5 : 5.7,
        pendants: [],
      },
      {
        id: `${tag}_ob1_ob2_hi`, a: pOb1Hi, b: pOb2Hi, sag: 0.60,
        waveA: 0.24, waveB: 0.02, bulbStep: 0.32, phase: s < 0 ? 5.2 : 0.9,
        pendants: [{ u: 0.50, scale: 1.12, spinDir: -s }],
      },
      {
        id: `${tag}_ob1_ob2_lo`, a: pOb1Lo, b: pOb2Lo, sag: 0.64,
        waveA: 0.24, waveB: 0.02, bulbStep: 0.42, phase: s < 0 ? 5.9 : 1.4,
        pendants: [],
      },
    );
  }

  return { spans, anchors, wallBrackets, colonnadeFinials, terminalCollars, wingCornerMounts };
}

function evalCatenary(a, b, sag, u, out = new THREE.Vector3()) {
  out.lerpVectors(a, b, u);
  out.y -= 4.0 * sag * u * (1.0 - u);
  return out;
}

// ---------------------------------------------------------------- 2) Sculpted Imperial Obelisk Lamp Pylon (8.8m)
function addObeliskPylon(buckets, bulbList, spot, idx, rng) {
  const { stone, metal, foliage, glow, refl } = buckets;
  // Orient lantern arms tangentially along the outer terrace promenade (approx parallel to SW1->SW2 vector)
  const armYaw = spot.side < 0 ? Math.atan2(3.0, 12.6) : Math.atan2(-3.0, 12.6);
  const rootM = makeMatrix(spot.x, 0, spot.z, armYaw);
  const at = (lx, ly, lz, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
    new THREE.Matrix4().multiplyMatrices(rootM, makeMatrix(lx, ly, lz, ry, rx, rz, sx, sy, sz));

  const DARK_BRONZE = 0x26211d;
  const BURN_BRONZE = 0x45382c;
  const CHAMP_GOLD = 0xdcb45c;
  const BRIGHT_GOLD = 0xf2cf78;
  const DEEP_SPRUCE = 0x103324;
  const MID_SPRUCE = 0x1a4b35;
  const HOLLY_DARK = 0x0d3d23;
  const HOLLY_LEAF = 0x175a35;
  const SNOW_WHITE = 0xdfeafa;
  const CRIMSON_BOW = 0x9e1828;

  // A. Stepped Carved Cream-Limestone Pedestal (y = 0.00..1.76m)
  pushStone(stone, new THREE.BoxGeometry(1.56, 0.26, 1.56), at(0, 0.13, 0));
  pushStone(stone, new THREE.BoxGeometry(1.34, 0.20, 1.34), at(0, 0.36, 0));
  pushStone(stone, new THREE.BoxGeometry(1.06, 0.96, 1.06), at(0, 0.94, 0));
  pushStone(stone, new THREE.BoxGeometry(1.28, 0.18, 1.28), at(0, 1.51, 0));
  pushStone(stone, new THREE.BoxGeometry(1.12, 0.14, 1.12), at(0, 1.67, 0));

  // Corner stone pilasters + gilded bronze recessed plaque frames on all 4 pedestal faces
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      pushStone(stone, new THREE.BoxGeometry(0.18, 0.94, 0.18), at(sx * 0.50, 0.94, sz * 0.50));
    }
  }
  for (let f = 0; f < 4; f++) {
    const fy = f * Math.PI * 0.5;
    const faceM = at(Math.sin(fy) * 0.578, 0.94, Math.cos(fy) * 0.578, fy);
    const onFace = (lx, ly, lz, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
      new THREE.Matrix4().multiplyMatrices(faceM, makeMatrix(lx, ly, lz, ry, rx, rz, sx, sy, sz));

    pushColored(metal, new THREE.BoxGeometry(0.66, 0.62, 0.04), at(Math.sin(fy) * 0.54, 0.94, Math.cos(fy) * 0.54, fy), DARK_BRONZE);
    pushColored(metal, new THREE.TorusGeometry(0.18, 0.026, 5, 12), at(Math.sin(fy) * 0.565, 0.94, Math.cos(fy) * 0.565, fy), CHAMP_GOLD);
    pushColored(metal, new THREE.SphereGeometry(0.06, 6, 4), at(Math.sin(fy) * 0.57, 0.94, Math.cos(fy) * 0.57, fy, 0, 0, 1, 1, 0.5), BRIGHT_GOLD);

    // Sculpted Winter Holly & Gold-Berry Medallion Wreath framing each pedestal plaque (merged, +0 draw calls!)
    pushColored(foliage, new THREE.TorusGeometry(0.228, 0.026, 5, 14), faceM, HOLLY_DARK, 0.10, rng);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Pointed scalloped holly leaf pair tucked tangentially along wreath perimeter
      const leaf = new THREE.ConeGeometry(0.036, 0.102, 4);
      leaf.scale(1.0, 1.0, 0.36);
      leaf.rotateZ(a - 0.52);
      pushColored(foliage, leaf, onFace(ca * 0.236, sa * 0.236, 0.016), k % 2 ? HOLLY_LEAF : HOLLY_DARK, 0.14, rng);
    }
    // 4 gilded champagne-gold holly berry triads at intercardinal compass points around the wreath
    for (let b = 0; b < 4; b++) {
      const ba = (b + 0.5) * Math.PI * 0.5;
      const bx = Math.cos(ba) * 0.232;
      const by = Math.sin(ba) * 0.232;
      pushColored(metal, new THREE.SphereGeometry(0.022, 5, 4), onFace(bx, by, 0.032), BRIGHT_GOLD);
      pushColored(metal, new THREE.SphereGeometry(0.018, 5, 4), onFace(bx + Math.cos(ba + 0.65) * 0.026, by + Math.sin(ba + 0.65) * 0.026, 0.028), CHAMP_GOLD);
      pushColored(metal, new THREE.SphereGeometry(0.018, 5, 4), onFace(bx + Math.cos(ba - 0.65) * 0.026, by + Math.sin(ba - 0.65) * 0.026, 0.028), BRIGHT_GOLD);
    }
    // Dainty crimson velvet ribbon bow + gilded center knot crowning each pedestal wreath
    for (const bs of [-1, 1]) {
      pushColored(foliage, new THREE.SphereGeometry(0.044, 5, 4), onFace(bs * 0.048, 0.236, 0.030, 0, 0, -bs * 0.28, 1.35, 0.68, 0.50), CRIMSON_BOW);
      pushColored(foliage, new THREE.BoxGeometry(0.026, 0.105, 0.014), onFace(bs * 0.030, 0.168, 0.026, 0, 0, bs * 0.22), CRIMSON_BOW);
    }
    pushColored(metal, new THREE.SphereGeometry(0.026, 5, 4), onFace(0, 0.232, 0.036), BRIGHT_GOLD);

    // Draped Pedestal Cornice Holly Garland Swag spanning cleanly proud of the upper cornice lip (y = 1.46..1.64m)
    const swagBase = at(0, 0, 0, fy);
    const swagCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.52, 1.62, 0.672),
      new THREE.Vector3(-0.26, 1.50, 0.688),
      new THREE.Vector3( 0.00, 1.46, 0.692),
      new THREE.Vector3( 0.26, 1.50, 0.688),
      new THREE.Vector3( 0.52, 1.62, 0.672),
    ]);
    pushColored(foliage, new THREE.TubeGeometry(swagCurve, 10, 0.028, 5, false), swagBase, HOLLY_DARK, 0.10, rng);
    for (let si = 0; si < 5; si++) {
      const su = 0.12 + si * 0.19;
      const sp = swagCurve.getPoint(su);
      const sprig = new THREE.ConeGeometry(0.036, 0.095, 4);
      sprig.scale(1.0, 1.0, 0.42);
      sprig.rotateZ((si - 2) * 0.22);
      pushColored(foliage, sprig, new THREE.Matrix4().multiplyMatrices(swagBase, makeMatrix(sp.x, sp.y - 0.02, sp.z + 0.018)), si % 2 ? HOLLY_LEAF : HOLLY_DARK, 0.12, rng);
    }
    // Central triple gold-berry cluster at swag crest & gilded berry accent at cornice corner
    pushColored(metal, new THREE.SphereGeometry(0.025, 5, 4), new THREE.Matrix4().multiplyMatrices(swagBase, makeMatrix(0.0, 1.46, 0.722)), BRIGHT_GOLD);
    pushColored(metal, new THREE.SphereGeometry(0.020, 5, 4), new THREE.Matrix4().multiplyMatrices(swagBase, makeMatrix(-0.028, 1.48, 0.716)), CHAMP_GOLD);
    pushColored(metal, new THREE.SphereGeometry(0.020, 5, 4), new THREE.Matrix4().multiplyMatrices(swagBase, makeMatrix( 0.028, 1.48, 0.716)), BRIGHT_GOLD);
    pushColored(metal, new THREE.SphereGeometry(0.032, 5, 4), new THREE.Matrix4().multiplyMatrices(swagBase, makeMatrix(0.56, 1.63, 0.665)), BRIGHT_GOLD);
  }
  pushColored(metal, new THREE.BoxGeometry(1.18, 0.07, 1.18), at(0, 1.76, 0), CHAMP_GOLD);

  // Subtle alpine snow dusting on pedestal cornice ledges
  pushColored(foliage, new THREE.BoxGeometry(1.30, 0.07, 1.30), at(0, 1.62, 0), SNOW_WHITE);
  pushColored(foliage, new THREE.BoxGeometry(1.58, 0.06, 1.58), at(0, 0.28, 0), SNOW_WHITE);

  // Sculpted Holly & Gold-Berry Collar Ring seated cleanly on the pedestal cap around the obelisk shaft foot (y = 1.82m)
  pushColored(foliage, new THREE.TorusGeometry(0.515, 0.038, 5, 16), at(0, 1.82, 0, 0, Math.PI * 0.5), HOLLY_DARK, 0.10, rng);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI * 0.125;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const leaf = new THREE.ConeGeometry(0.044, 0.12, 4);
    leaf.rotateZ(0.68);
    leaf.rotateY(-a);
    pushColored(foliage, leaf, at(ca * 0.53, 1.835, sa * 0.53), i % 2 ? HOLLY_LEAF : HOLLY_DARK, 0.14, rng);
    pushColored(metal, new THREE.SphereGeometry(0.025, 5, 4), at(ca * 0.555, 1.84, sa * 0.555), i % 2 ? BRIGHT_GOLD : CHAMP_GOLD);
  }

  // B. Fluted Dark-Bronze & Champagne-Gold Tapered Obelisk Shaft (y = 1.76..7.55m)
  const shaftGeo = new THREE.CylinderGeometry(0.24, 0.48, 5.76, 4, 1);
  shaftGeo.rotateY(Math.PI * 0.25);
  pushColored(metal, shaftGeo, at(0, 4.66, 0), DARK_BRONZE);

  // 4 proud sculpted champagne-gold bevelled corner flutes tapering neatly up the shaft
  for (let c = 0; c < 4; c++) {
    const a = c * Math.PI * 0.5 + Math.PI * 0.25;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const ribPts = [
      new THREE.Vector3(ca * 0.49, 1.82, sa * 0.49),
      new THREE.Vector3(ca * 0.36, 4.66, sa * 0.36),
      new THREE.Vector3(ca * 0.25, 7.50, sa * 0.25),
    ];
    pushColored(metal, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribPts), 6, 0.036, 5, false), rootM, CHAMP_GOLD);
  }

  // Ornamental bronze & gilded architectural collar bands along shaft
  for (const [cy, rBand, hBand, colHex] of [
    [1.92, 0.50, 0.14, BURN_BRONZE],
    [2.75, 0.44, 0.08, CHAMP_GOLD],
    [4.28, 0.38, 0.09, CHAMP_GOLD],
    [4.82, 0.36, 0.09, CHAMP_GOLD],
    [5.40, 0.36, 0.24, BURN_BRONZE],
    [5.54, 0.38, 0.07, BRIGHT_GOLD],
    [6.88, 0.30, 0.08, CHAMP_GOLD],
    [7.52, 0.32, 0.14, CHAMP_GOLD],
  ]) {
    const band = new THREE.CylinderGeometry(rBand, rBand * 1.04, hBand, 4);
    band.rotateY(Math.PI * 0.25);
    pushColored(metal, band, at(0, cy, 0), colHex);
  }

  // Stepped pyramidion cap + lower & upper catenary tie-in eyelet collars (y = 7.55..8.16m)
  const capGeo = new THREE.CylinderGeometry(0.10, 0.28, 0.52, 4);
  capGeo.rotateY(Math.PI * 0.25);
  pushColored(metal, capGeo, at(0, 7.82, 0), BURN_BRONZE);
  pushColored(metal, new THREE.TorusGeometry(0.18, 0.032, 5, 12), at(0, 7.86, 0, 0, Math.PI * 0.5), CHAMP_GOLD);
  pushColored(metal, new THREE.TorusGeometry(0.15, 0.036, 5, 12), at(0, 8.12, 0, 0, Math.PI * 0.5), BRIGHT_GOLD);
  pushColored(metal, new THREE.CylinderGeometry(0.055, 0.09, 0.32, 8), at(0, 8.16, 0), CHAMP_GOLD);

  // C. Festive Snow-Dusted Evergreen Wreath Collar wrapped around shaft at y = 4.55m
  pushColored(foliage, new THREE.TorusGeometry(0.39, 0.11, 6, 14), at(0, 4.55, 0, 0, Math.PI * 0.5), DEEP_SPRUCE);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const sprig = new THREE.ConeGeometry(0.095, 0.24, 5);
    sprig.rotateZ(0.42);
    sprig.rotateY(-a);
    pushColored(foliage, sprig, at(ca * 0.42, 4.56 + (i % 2) * 0.04, sa * 0.42), i % 2 ? MID_SPRUCE : DEEP_SPRUCE, 0.14, rng);
    if (i % 2 === 0) {
      pushColored(foliage, new THREE.SphereGeometry(0.075, 5, 4), at(ca * 0.42, 4.66, sa * 0.42, 0, 0, 0, 1.1, 0.55, 1.1), SNOW_WHITE);
    }
    if (i % 3 === 0) {
      pushColored(metal, new THREE.SphereGeometry(0.048, 5, 4), at(ca * 0.48, 4.54, sa * 0.48), BRIGHT_GOLD);
    }
  }
  // Crimson festive velvet ribbon bow facing inward toward the courtyard
  const bowSide = spot.side < 0 ? 1 : -1;
  for (const bs of [-1, 1]) {
    pushColored(foliage, new THREE.SphereGeometry(0.09, 6, 4), at(bowSide * 0.47, 4.58, bs * 0.10, 0, 0, bs * 0.25, 0.5, 0.72, 1.3), CRIMSON_BOW);
    pushColored(foliage, new THREE.BoxGeometry(0.04, 0.28, 0.08), at(bowSide * 0.48, 4.38, bs * 0.07, 0, bs * 0.22, 0), CRIMSON_BOW);
  }
  pushColored(metal, new THREE.SphereGeometry(0.055, 6, 4), at(bowSide * 0.50, 4.55, 0), BRIGHT_GOLD);

  // D. Twin Scrolled Wrought-Bronze & Gold Lantern Arms at y = 5.40m (extending ±0.92m along promenade!)
  for (const sArm of [-1, 1]) {
    // Graceful S-scroll upper arm & supporting Baroque volute strut
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 5.44, sArm * 0.28),
      new THREE.Vector3(0, 5.76, sArm * 0.56),
      new THREE.Vector3(0, 5.84, sArm * 0.86),
      new THREE.Vector3(0, 5.66, sArm * 0.94),
    ]);
    pushColored(metal, new THREE.TubeGeometry(armCurve, 12, 0.036, 5, false), rootM, DARK_BRONZE);
    const strutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 4.94, sArm * 0.30),
      new THREE.Vector3(0, 5.26, sArm * 0.54),
      new THREE.Vector3(0, 5.64, sArm * 0.74),
    ]);
    pushColored(metal, new THREE.TubeGeometry(strutCurve, 8, 0.026, 5, false), rootM, CHAMP_GOLD);
    pushColored(metal, new THREE.TorusGeometry(0.11, 0.020, 4, 10), at(0, 5.44, sArm * 0.54, Math.PI * 0.5), BRIGHT_GOLD);

    // Ornate Hexagonal Viennese Palace Lantern Cage hanging cleanly from arm tip (y = 4.98..5.66m)
    const lz = sArm * 0.94;
    pushColored(metal, new THREE.CylinderGeometry(0.24, 0.16, 0.07, 6), at(0, 5.04, lz), DARK_BRONZE);
    pushColored(metal, new THREE.ConeGeometry(0.06, 0.16, 6), at(0, 4.92, lz, 0, Math.PI, 0), BRIGHT_GOLD);
    pushColored(metal, new THREE.CylinderGeometry(0.28, 0.25, 0.06, 6), at(0, 5.50, lz), CHAMP_GOLD);
    pushColored(metal, new THREE.ConeGeometry(0.29, 0.24, 6), at(0, 5.64, lz), DARK_BRONZE);
    pushColored(foliage, new THREE.ConeGeometry(0.27, 0.14, 6), at(0, 5.69, lz), SNOW_WHITE);
    pushColored(metal, new THREE.SphereGeometry(0.055, 6, 4), at(0, 5.79, lz), BRIGHT_GOLD);
    for (let k = 0; k < 6; k++) {
      const ka = (k / 6) * TAU;
      pushColored(metal, new THREE.CylinderGeometry(0.015, 0.015, 0.44, 4), at(Math.cos(ka) * 0.22, 5.28, lz + Math.sin(ka) * 0.22), DARK_BRONZE);
    }

    // Glowing frosted warm-gold hexagonal lantern core (Draw Call #7, 0 PointLights!)
    pushGlowGeo(
      glow,
      new THREE.CylinderGeometry(0.20, 0.14, 0.42, 6),
      at(0, 5.28, lz),
      0.0, // lantern glass kind
      spot.waveCoord,
      idx * 1.3 + sArm * 0.7,
      0xffd07a,
    );

    // Subtle additive warm starlight glint inside each lantern
    const lWorld = new THREE.Vector3(0, 5.28, lz).applyMatrix4(rootM);
    bulbList.push({
      pos: lWorld,
      col: [1.0, 0.80, 0.42],
      size: 0.56,
      phase: idx * 1.9 + sArm * 0.8,
      waveCoord: spot.waveCoord,
      sagFactor: 0.0,
    });

    // Reflection proxy lantern bead
    pushRefl(refl, new THREE.OctahedronGeometry(0.22, 0), makeMatrix(lWorld.x, lWorld.y, lWorld.z), [1.0, 0.78, 0.36]);
  }

  // E. Radiant Sculpted 8-Point Gilded Crystal Star Finial at y = 8.42m (tip y = 8.88m!)
  const starY = 8.44;
  pushColored(metal, new THREE.TorusGeometry(0.26, 0.032, 5, 14), at(0, starY, 0), BRIGHT_GOLD);
  pushColored(metal, new THREE.TorusGeometry(0.26, 0.032, 5, 14), at(0, starY, 0, Math.PI * 0.5), BRIGHT_GOLD);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    const isMajor = k % 2 === 0;
    const rayLen = isMajor ? 0.46 : 0.30;
    const ray = new THREE.ConeGeometry(isMajor ? 0.068 : 0.048, rayLen, 4);
    ray.translate(0, 0.12 + rayLen * 0.5, 0);
    ray.rotateZ(a);
    pushColored(metal, ray, at(0, starY, 0), isMajor ? BRIGHT_GOLD : CHAMP_GOLD);
    // Perpendicular cross-plane major rays so the star reads full 3D from every angle
    if (isMajor && (k === 2 || k === 6)) {
      const rayZ = new THREE.ConeGeometry(0.062, rayLen * 0.92, 4);
      rayZ.translate(0, 0.12 + rayLen * 0.46, 0);
      rayZ.rotateX(k === 2 ? Math.PI * 0.5 : -Math.PI * 0.5);
      pushColored(metal, rayZ, at(0, starY, 0), BRIGHT_GOLD);
    }
  }
  // Radiant faceted crystal star core at y = 8.44m
  pushGlowGeo(
    glow,
    new THREE.OctahedronGeometry(0.21, 0),
    at(0, starY, 0),
    1.0, // crystal star finial kind
    spot.waveCoord,
    idx * 1.7,
    0xfff0c4,
  );
  bulbList.push({
    pos: new THREE.Vector3(spot.x, starY, spot.z),
    col: [1.0, 0.92, 0.66],
    size: 0.72,
    phase: idx * 2.3,
    waveCoord: spot.waveCoord,
    sagFactor: 0.0,
  });

  // Lightweight independent reflection proxy silhouette for this Obelisk Pylon
  pushRefl(refl, new THREE.CylinderGeometry(0.22, 0.48, 7.6, 5), makeMatrix(spot.x, 3.8, spot.z), 0x1e1917);
  pushRefl(refl, new THREE.OctahedronGeometry(0.28, 0), makeMatrix(spot.x, starY, spot.z), [1.0, 0.88, 0.52]);
}

// ---------------------------------------------------------------- 3) Architectural Anchor Hardware
// Physically anchors every single catenary endpoint onto solid Palace masonry (ZERO floating wires!).
function addArchitecturalAnchors(buckets, net) {
  const { metal } = buckets;
  const DARK_BRONZE = 0x26211d;
  const CHAMP_GOLD = 0xdcb45c;
  const BRIGHT_GOLD = 0xf2cf78;

  // A. Main Palace Corner Pavilion gilded scrolled wall brackets
  for (const wb of net.wallBrackets) {
    const m = makeMatrix(wb.pos.x, wb.pos.y, wb.pos.z, wb.yaw);
    pushColored(metal, new THREE.BoxGeometry(0.26, 0.56, 0.12), new THREE.Matrix4().multiplyMatrices(m, makeMatrix(0, 0, -0.06)), DARK_BRONZE);
    pushColored(metal, new THREE.CylinderGeometry(0.036, 0.044, 0.48, 6), new THREE.Matrix4().multiplyMatrices(m, makeMatrix(0, 0.04, 0.18, 0, Math.PI * 0.5)), CHAMP_GOLD);
    pushColored(metal, new THREE.TorusGeometry(0.11, 0.024, 5, 10), new THREE.Matrix4().multiplyMatrices(m, makeMatrix(0, 0, 0.04, Math.PI * 0.5)), BRIGHT_GOLD);
    pushColored(metal, new THREE.SphereGeometry(0.08, 6, 5), m, BRIGHT_GOLD);
  }

  // B. Curved Colonnade Balustrade Pier Finial Standards (seated cleanly into balustrade top y = 7.08 -> 8.08m)
  for (const cf of net.colonnadeFinials) {
    const h = cf.pos.y - cf.baseY;
    const midY = cf.baseY + h * 0.5;
    pushColored(metal, new THREE.CylinderGeometry(0.15, 0.22, 0.14, 8), makeMatrix(cf.pos.x, cf.baseY + 0.07, cf.pos.z), DARK_BRONZE);
    pushColored(metal, new THREE.CylinderGeometry(0.055, 0.082, h, 8), makeMatrix(cf.pos.x, midY, cf.pos.z), DARK_BRONZE);
    pushColored(metal, new THREE.TorusGeometry(0.11, 0.026, 5, 12), makeMatrix(cf.pos.x, cf.pos.y, cf.pos.z, 0, Math.PI * 0.5), BRIGHT_GOLD);
    pushColored(metal, new THREE.SphereGeometry(0.09, 6, 5), makeMatrix(cf.pos.x, cf.pos.y + 0.12, cf.pos.z), BRIGHT_GOLD);
    pushColored(metal, new THREE.ConeGeometry(0.05, 0.22, 6), makeMatrix(cf.pos.x, cf.pos.y + 0.26, cf.pos.z), CHAMP_GOLD);
  }

  // C. Colonnade South Terminal Pier Gilded Tie-In Collars
  for (const tc of net.terminalCollars) {
    pushColored(metal, new THREE.TorusGeometry(0.45, 0.036, 5, 14), makeMatrix(tc.pos.x, tc.pos.y, tc.pos.z, 0, Math.PI * 0.5), BRIGHT_GOLD);
    pushColored(metal, new THREE.SphereGeometry(0.085, 6, 5), makeMatrix(tc.pos.x, tc.pos.y, tc.pos.z), CHAMP_GOLD);
  }

  // D. Palace Wing Courtyard Corner Finial Masts (West Orangerie) & Balustrade Pier Brackets (East Salon)
  for (const wm of net.wingCornerMounts) {
    if (wm.isMast) {
      // Sleek gilded Victorian Palmenhaus finial mast rising cleanly from solid corner cornice (y = 6.54 -> 9.26m)
      const h = wm.pos.y - wm.baseY;
      pushColored(metal, new THREE.BoxGeometry(0.36, 0.18, 0.36), makeMatrix(wm.pos.x, wm.baseY + 0.09, wm.pos.z), DARK_BRONZE);
      pushColored(metal, new THREE.CylinderGeometry(0.058, 0.105, h, 8), makeMatrix(wm.pos.x, wm.baseY + h * 0.5, wm.pos.z), DARK_BRONZE);
      for (const ry of [wm.baseY + 0.72, wm.baseY + 1.65]) {
        pushColored(metal, new THREE.TorusGeometry(0.115, 0.024, 5, 10), makeMatrix(wm.pos.x, ry, wm.pos.z, 0, Math.PI * 0.5), CHAMP_GOLD);
      }
      pushColored(metal, new THREE.TorusGeometry(0.12, 0.028, 5, 12), makeMatrix(wm.pos.x, wm.pos.y, wm.pos.z, 0, Math.PI * 0.5), BRIGHT_GOLD);
      pushColored(metal, new THREE.SphereGeometry(0.10, 6, 5), makeMatrix(wm.pos.x, wm.pos.y + 0.14, wm.pos.z), BRIGHT_GOLD);
      pushColored(metal, new THREE.ConeGeometry(0.05, 0.24, 6), makeMatrix(wm.pos.x, wm.pos.y + 0.30, wm.pos.z), CHAMP_GOLD);
    } else {
      // Bolted ornate gilded iron collar bracket around existing East Salon rooftop balustrade corner pier (y = 9.10m)
      pushColored(metal, new THREE.BoxGeometry(0.42, 0.16, 0.42), makeMatrix(wm.pos.x, wm.pos.y, wm.pos.z), CHAMP_GOLD);
      pushColored(metal, new THREE.TorusGeometry(0.14, 0.028, 5, 12), makeMatrix(wm.pos.x - 0.14, wm.pos.y, wm.pos.z, 0, Math.PI * 0.5), BRIGHT_GOLD);
    }
  }
}

// ---------------------------------------------------------------- 4) Sweeping Catenary Wires & Starlight Bulbs
function buildCatenaryStrands(net, bulbList, reflBucket, rng) {
  const wireGeos = [];
  const pendantSpecs = [];
  const pTmp = new THREE.Vector3();

  for (let si = 0; si < net.spans.length; si++) {
    const sp = net.spans[si];
    const segs = 22;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      pts.push(evalCatenary(sp.a, sp.b, sp.sag, i / segs));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, segs, 0.022, 5, false);
    const geo = normalizeGeo(tube, ['aWire']);

    // Encode exact parameter u, sagFactor = 4u(1-u), waveCoord, and span phase per vertex for synchronized sway & wave
    const pos = geo.attributes.position;
    const aWire = new Float32Array(pos.count * 4);
    const ab = new THREE.Vector3().subVectors(sp.b, sp.a);
    const abLenSq = Math.max(ab.lengthSq(), 1e-4);
    for (let i = 0; i < pos.count; i++) {
      pTmp.fromBufferAttribute(pos, i).sub(sp.a);
      const u = clamp(pTmp.dot(ab) / abLenSq, 0, 1);
      const sagF = 4.0 * u * (1.0 - u);
      const wc = mix(sp.waveA, sp.waveB, u);
      aWire[i * 4] = sagF;
      aWire[i * 4 + 1] = wc;
      aWire[i * 4 + 2] = sp.phase;
      aWire[i * 4 + 3] = 0.0; // main catenary wire
    }
    geo.setAttribute('aWire', new THREE.BufferAttribute(aWire, 4));
    wireGeos.push(geo);

    // Populate twinkling champagne-gold & icy-pearl starlight bulbs along the catenary
    const approxLen = sp.a.distanceTo(sp.b) + sp.sag * 0.55;
    const count = Math.max(7, Math.round(approxLen / sp.bulbStep));
    for (let i = 1; i < count; i++) {
      const u = i / count;
      const bp = evalCatenary(sp.a, sp.b, sp.sag, u);
      const sagF = 4.0 * u * (1.0 - u);
      const isPearl = i % 3 === 0;
      const isAccent = i % 7 === 0;
      const col = isPearl
        ? [1.0, 0.95, 0.84]
        : isAccent
          ? [0.84, 0.93, 1.0]
          : [1.0, 0.77, 0.36];
      bulbList.push({
        pos: bp,
        col,
        size: isAccent ? 0.34 : isPearl ? 0.27 : 0.25,
        phase: sp.phase,
        waveCoord: mix(sp.waveA, sp.waveB, u),
        sagFactor: sagF,
      });

      // Sparse discrete golden pearl glint in the mirror-ice reflection proxy (NO solid ribbons!)
      if (i % 5 === 0) {
        pushRefl(reflBucket, new THREE.OctahedronGeometry(0.11, 0), makeMatrix(bp.x, bp.y, bp.z), [1.0, 0.84, 0.46]);
      }
    }

    // Collect Suspended Crystal Snowflake Chandelier Pendant anchor specs
    for (const pd of sp.pendants) {
      const pivot = evalCatenary(sp.a, sp.b, sp.sag, pd.u);
      const sagF = 4.0 * pd.u * (1.0 - pd.u);
      const wc = mix(sp.waveA, sp.waveB, pd.u);
      pendantSpecs.push({
        pivot,
        sagFactor: sagF,
        waveCoord: wc,
        phase: sp.phase + pd.u * 4.2,
        spanPhase: sp.phase,
        scale: pd.scale ?? 1.0,
        spinDir: pd.spinDir ?? 1,
      });
      // Reflection proxy crystal star diamond glint for each hanging pendant
      pushRefl(reflBucket, new THREE.OctahedronGeometry(0.24 * (pd.scale ?? 1.0), 0), makeMatrix(pivot.x, pivot.y - 0.56, pivot.z), [0.98, 0.95, 0.84]);
    }
  }

  return { wireGeo: mergeBucket(wireGeos), pendantSpecs };
}

// ---------------------------------------------------------------- 5) 12 Suspended Sculpted Crystal Snowflake Pendants
// Single-draw-call vertex-shader animated 3D Baroque Snowflake & Gold Star Chandeliers!
function buildSnowflakePendantsMesh(pendantSpecs, uniforms) {
  const parts = [];

  const pushPart = (rawGeo, localMat, pivot, sagF, spanPhase, wc, phase, matKind, spinDir) => {
    const geo = normalizeGeo(rawGeo, ['aPivot', 'aPendA', 'aPendB']);
    if (localMat) geo.applyMatrix4(localMat);
    setAttrVec3(geo, 'aPivot', pivot.x, pivot.y, pivot.z);
    setAttrVec4(geo, 'aPendA', phase, wc, matKind, spinDir);
    setAttrVec4(geo, 'aPendB', sagF, spanPhase, 0, 0);
    parts.push(geo);
  };

  for (const pd of pendantSpecs) {
    const sc = pd.scale;
    const p = pd.pivot;
    const addP = (raw, mat, kind) => pushPart(raw, mat, p, pd.sagFactor, pd.spanPhase, pd.waveCoord, pd.phase, kind, pd.spinDir);

    // Suspension hook ring & slim beaded drop stem from wire hook (y = 0) down to chandelier center (y = -0.58 * sc)
    const cy = -0.58 * sc;
    addP(new THREE.TorusGeometry(0.055 * sc, 0.014 * sc, 4, 10), makeMatrix(0, -0.02 * sc, 0), 1.0);
    addP(new THREE.CylinderGeometry(0.012 * sc, 0.012 * sc, 0.24 * sc, 5), makeMatrix(0, -0.14 * sc, 0), 1.0);
    addP(new THREE.OctahedronGeometry(0.065 * sc, 0), makeMatrix(0, -0.26 * sc, 0), 0.0);

    // Sculpted 3D Crystal Core Diamond + Gilded Equatorial Collar
    addP(new THREE.OctahedronGeometry(0.145 * sc, 0), makeMatrix(0, cy, 0), 2.0);
    addP(new THREE.TorusGeometry(0.24 * sc, 0.018 * sc, 5, 16), makeMatrix(0, cy, 0), 1.0);
    addP(new THREE.TorusGeometry(0.24 * sc, 0.018 * sc, 5, 16), makeMatrix(0, cy, 0, Math.PI * 0.5), 1.0);

    // 6 Primary Sculpted 3D Faceted Crystal Snowflake Arms (in 2 crossed vertical planes so full 3D from EVERY angle!)
    for (const planeRot of [0, Math.PI * 0.5]) {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU;
        const armLen = 0.44 * sc;
        const arm = new THREE.ConeGeometry(0.036 * sc, armLen, 4);
        arm.translate(0, armLen * 0.5, 0);
        arm.rotateZ(a);
        addP(arm, makeMatrix(0, cy, 0, planeRot), 0.0);

        // Twin 45° chevron crystal branches sprouting off each primary arm (classic imperial snowflake geometry!)
        for (const bs of [-1, 1]) {
          const brLen = 0.17 * sc;
          const br = new THREE.ConeGeometry(0.020 * sc, brLen, 4);
          br.translate(0, brLen * 0.5, 0);
          br.rotateZ(bs * 0.72);
          br.translate(0, 0.23 * sc, 0);
          br.rotateZ(a);
          addP(br, makeMatrix(0, cy, 0, planeRot), 0.0);
        }

        // Interlaced champagne-gold filigree starburst spikes at 30° offset
        if (planeRot === 0) {
          const ga = a + Math.PI / 6;
          const gLen = 0.30 * sc;
          const gRay = new THREE.ConeGeometry(0.022 * sc, gLen, 4);
          gRay.translate(0, gLen * 0.5, 0);
          gRay.rotateZ(ga);
          addP(gRay, makeMatrix(0, cy, 0, 0), 1.0);
        }
      }
    }

    // Faceted outer crystal diamond tips & teardrop finial hanging below chandelier (y = cy - 0.50 * sc)
    const drop = new THREE.OctahedronGeometry(0.078 * sc, 0);
    drop.scale(0.75, 1.55, 0.75);
    addP(drop, makeMatrix(0, cy - 0.52 * sc, 0), 2.0);
  }

  const mergedGeo = mergeBucket(parts);
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      ${GLSL_CANOPY_FX}
      attribute vec3 aPivot;
      attribute vec4 aPendA;
      attribute vec4 aPendB;
      uniform float uTime, uWaveAge, uWindAmt;
      uniform vec2 uWindDir;
      varying vec3 vNormW;
      varying vec3 vWorldPos;
      varying vec4 vMeta;
      varying float vFogDist;
      varying float vWave;

      void main() {
        float phase = aPendA.x;
        float wCoord = aPendA.y;
        float spinDir = aPendA.w;
        float sagF = aPendB.x;
        float spanPhase = aPendB.y;

        float wPulse = canopyWavePulse(wCoord, uWaveAge);
        vWave = wPulse;
        vMeta = aPendA;

        // Graceful winter-breeze rotation around local Y + gentle surge during golden wave
        float spinAngle = uTime * 0.42 * spinDir + phase + wPulse * 1.15 * spinDir;
        vec3 lp = rotY(position, spinAngle);
        vec3 ln = rotY(normal, spinAngle);

        // Gentle pendulum sway pivoted at hook (y = 0 -> ZERO detachment from wire!)
        float swayPhase = uTime * 1.32 + phase * 1.7;
        float tiltAmt = (0.042 + 0.058 * uWindAmt) * (1.0 + wPulse * 0.35);
        float tiltX = sin(swayPhase) * tiltAmt * uWindDir.x;
        float tiltZ = cos(swayPhase * 0.87) * tiltAmt * uWindDir.y;
        float dropDepth = max(0.0, -lp.y);
        lp.x += dropDepth * tiltX;
        lp.z += dropDepth * tiltZ;

        // Synchronized catenary hook translation so top ring stays locked to swaying wire
        vec3 hookOffset = canopyWindSway(aPivot, sagF, spanPhase, uTime, uWindDir, uWindAmt);
        vec3 wp = aPivot + hookOffset + lp;
        vWorldPos = wp;
        vNormW = safeNormalize3(ln);

        vec4 mv = modelViewMatrix * vec4(wp, 1.0);
        vFogDist = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform float uTime, uGain;
      uniform vec3 uTint, uMoonDir;
      varying vec3 vNormW;
      varying vec3 vWorldPos;
      varying vec4 vMeta;
      varying float vFogDist;
      varying float vWave;

      void main() {
        vec3 n = safeNormalize3(vNormW);
        if (!gl_FrontFacing) n = -n;
        vec3 vDir = safeNormalize3(cameraPosition - vWorldPos);
        float ndv = clamp(abs(dot(n, vDir)), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 2.1);

        // Specular crystal glints from moonlight + warm courtyard bounce
        vec3 hMoon = safeNormalize3(uMoonDir + vDir);
        float specM = pow(max(dot(n, hMoon), 0.0), 22.0);
        vec3 warmDir = safeNormalize3(vec3(-vWorldPos.x * 0.25, -0.45, -vWorldPos.z * 0.25));
        vec3 hWarm = safeNormalize3(warmDir + vDir);
        float specW = pow(max(dot(n, hWarm), 0.0), 14.0);

        float twinkle = 0.84 + 0.16 * sin(uTime * 3.1 + vMeta.x * 3.7 + vWorldPos.y * 4.5);
        float kind = vMeta.z;

        // kind 0 = frosted crystal snowflake facets, 1 = champagne gold filigree, 2 = radiant warm diamond core
        vec3 crystalCol = mix(vec3(0.58, 0.78, 1.00), vec3(1.00, 0.94, 0.82), 0.36 + 0.34 * fres);
        vec3 goldCol = mix(vec3(0.86, 0.62, 0.24), vec3(1.00, 0.88, 0.56), 0.45 + 0.42 * specW);
        vec3 coreCol = vec3(1.00, 0.88, 0.58) * 1.28;

        vec3 baseCol = kind < 0.5 ? crystalCol : (kind < 1.5 ? goldCol : coreCol);
        vec3 lit = baseCol * (0.56 + 0.44 * fres + 0.58 * specM + 0.52 * specW) * twinkle * uGain;
        lit *= mix(vec3(1.0), uTint, kind < 0.5 ? 0.34 : 0.68);
        lit += mix(vec3(1.0, 0.82, 0.38), vec3(0.95, 0.98, 1.0), 0.35 * fres) * vWave * 0.96;

        vec3 finalCol = applyFog(clamp(lit, 0.0, 2.06), vFogDist);
        gl_FragColor = vec4(clamp(finalCol, 0.0, 2.08), 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(mergedGeo, mat);
  mesh.name = 'RoyalCanopy_snowflakePendants';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

// ---------------------------------------------------------------- 6) 8 Illuminated Champagne-Gold Crystal Topiary Cone Trees
function addCrystalTopiary(buckets, bulbList, spot, idx, rng) {
  const { stone, metal, foliage, glow, refl } = buckets;
  const sc = spot.scale ?? 1.0;
  const rootM = makeMatrix(spot.x, 0, spot.z, spot.yaw, 0, 0, sc, sc, sc);
  const at = (lx, ly, lz, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
    new THREE.Matrix4().multiplyMatrices(rootM, makeMatrix(lx, ly, lz, ry, rx, rz, sx, sy, sz));

  const CHAMP_GOLD = 0xdcb45c;
  const BRIGHT_GOLD = 0xf2cf78;
  const DARK_BRONZE = 0x2c241e;
  const DEEP_SPRUCE = 0x0e3122;
  const MID_SPRUCE = 0x174832;
  const SNOW_WHITE = 0xe1ecfb;

  // A. Carved Classical Fluted Cream-Limestone Urn (y = 0.00..0.72m)
  pushStone(stone, new THREE.BoxGeometry(0.76, 0.13, 0.76), at(0, 0.065, 0));
  pushStone(stone, new THREE.BoxGeometry(0.60, 0.11, 0.60), at(0, 0.185, 0));
  const urnProfile = [
    [0.24, 0.00], [0.22, 0.05], [0.14, 0.11], [0.20, 0.18],
    [0.34, 0.32], [0.39, 0.43], [0.36, 0.47], [0.42, 0.50], [0.35, 0.50],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  pushStone(stone, new THREE.LatheGeometry(urnProfile, 12), at(0, 0.24, 0));

  // Gilded urn waist collar & rim trim
  pushColored(metal, new THREE.TorusGeometry(0.165, 0.022, 5, 12), at(0, 0.35, 0, 0, Math.PI * 0.5), CHAMP_GOLD);
  pushColored(metal, new THREE.TorusGeometry(0.405, 0.022, 5, 14), at(0, 0.72, 0, 0, Math.PI * 0.5), BRIGHT_GOLD);
  pushColored(metal, new THREE.CylinderGeometry(0.055, 0.068, 0.28, 6), at(0, 0.80, 0), DARK_BRONZE);

  // B. 5-Tier Sculpted Snow-Dusted Deep Spruce Cone Topiary (y = 0.72..2.32m)
  const tiers = [
    { y: 0.96, h: 0.48, rBot: 0.52, rTop: 0.26, col: DEEP_SPRUCE },
    { y: 1.24, h: 0.46, rBot: 0.44, rTop: 0.21, col: MID_SPRUCE },
    { y: 1.52, h: 0.44, rBot: 0.36, rTop: 0.16, col: DEEP_SPRUCE },
    { y: 1.79, h: 0.42, rBot: 0.27, rTop: 0.10, col: MID_SPRUCE },
    { y: 2.08, h: 0.46, rBot: 0.19, rTop: 0.015, col: DEEP_SPRUCE },
  ];
  for (let ti = 0; ti < tiers.length; ti++) {
    const tr = tiers[ti];
    pushColored(foliage, new THREE.CylinderGeometry(tr.rTop, tr.rBot, tr.h, 10), at(0, tr.y, 0, ti * 0.31), tr.col, 0.10, rng);
    // Crisp snow-frosted bough rim torus hugging each tier skirt
    pushColored(foliage, new THREE.TorusGeometry(tr.rBot * 0.88, 0.036 - ti * 0.004, 5, 12), at(0, tr.y - tr.h * 0.36, 0, 0, Math.PI * 0.5), SNOW_WHITE);
  }

  // Helical Champagne-Gold Fairy-Light Ribbon Beads spiralling up the cone (28 beads per topiary)
  const turns = 4.2;
  const beadCount = 28;
  for (let b = 0; b < beadCount; b++) {
    const f = b / (beadCount - 1);
    const yL = mix(0.80, 2.24, f);
    const rL = mix(0.53, 0.075, Math.pow(f, 0.95));
    const ang = f * turns * TAU + idx * 0.85;
    const wPos = new THREE.Vector3(Math.cos(ang) * rL, yL, Math.sin(ang) * rL).applyMatrix4(rootM);
    const isPearl = b % 4 === 0;
    bulbList.push({
      pos: wPos,
      col: isPearl ? [1.0, 0.95, 0.84] : [1.0, 0.78, 0.36],
      size: isPearl ? 0.185 : 0.165,
      phase: idx * 1.1 + b * 0.39,
      waveCoord: clamp(spot.waveCoord - (1.0 - f) * 0.06, 0, 1),
      sagFactor: 0.0,
    });
    // Tiny sculpted gold bauble bead tucked onto every 4th spiral step
    if (b % 4 === 2) {
      pushColored(metal, new THREE.SphereGeometry(0.034, 5, 4), at(Math.cos(ang) * (rL - 0.015), yL, Math.sin(ang) * (rL - 0.015)), BRIGHT_GOLD);
    }
  }

  // C. Glowing Sculpted Star Topper (y = 2.40m -> total height ~2.48m * scale!)
  const topY = 2.40;
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU;
    const ray = new THREE.ConeGeometry(0.028, 0.14, 4);
    ray.translate(0, 0.06, 0);
    ray.rotateZ(a);
    pushColored(metal, ray, at(0, topY, 0), BRIGHT_GOLD);
  }
  pushGlowGeo(
    glow,
    new THREE.OctahedronGeometry(0.085, 0),
    at(0, topY, 0),
    2.0, // topiary star topper kind
    spot.waveCoord,
    idx * 1.4,
    0xffe9a8,
  );
  const starW = new THREE.Vector3(0, topY, 0).applyMatrix4(rootM);
  bulbList.push({
    pos: starW,
    col: [1.0, 0.90, 0.56],
    size: 0.38,
    phase: idx * 1.9,
    waveCoord: spot.waveCoord,
    sagFactor: 0.0,
  });

  // Reflection proxy silhouette (cone + warm star dot)
  pushRefl(refl, new THREE.ConeGeometry(0.46 * sc, 1.65 * sc, 7), makeMatrix(spot.x, 1.52 * sc, spot.z), 0x0e2a1e);
  pushRefl(refl, new THREE.OctahedronGeometry(0.14 * sc, 0), makeMatrix(starW.x, starW.y, starW.z), [1.0, 0.86, 0.48]);
}

// ---------------------------------------------------------------- Main Export
export function buildRoyalCanopy(scene, palaceTextures = null) {
  const group = new THREE.Group();
  group.name = 'ImperialRoyalCanopy';
  if (scene) scene.add(group);

  const rng = mulberry32(77091);
  const buckets = {
    stone: [],
    metal: [],
    foliage: [],
    glow: [],
    refl: [],
  };
  const bulbList = [];
  const hitTargets = [];
  const contactStatic = [];

  // 1) Compute 100% physically anchored perimeter catenary network
  const net = computeCatenaryNetwork();

  // 2) Build 4 Sculpted Gilded-Bronze & Limestone Obelisk Lamp Pylons + Clickable Hit Cylinders
  OBELISK_PYLON_SPOTS.forEach((spot, idx) => {
    addObeliskPylon(buckets, bulbList, spot, idx, rng);

    const hitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.88, 1.05, 8.95, 10),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitMesh.position.set(spot.x, 4.48, spot.z);
    hitMesh.name = `RoyalCanopyHit_${spot.id}`;
    hitMesh.userData.royalCanopy = true;
    hitMesh.userData.pylonId = spot.id;
    group.add(hitMesh);
    hitTargets.push(hitMesh);

    contactStatic.push({
      type: 'roundedBox',
      x: spot.x,
      z: spot.z,
      rx: 0.94,
      rz: 0.94,
      yaw: spot.side < 0 ? Math.atan2(3.0, 12.6) : Math.atan2(-3.0, 12.6),
      strength: 0.58,
      softness: 0.40,
      height: 0,
      visible: true,
    });
  });

  // 3) Build physical wall brackets, colonnade finials & wing corner masts for ZERO floating wire ends
  addArchitecturalAnchors(buckets, net);

  // 4) Build 8 Illuminated Champagne-Gold Crystal Topiary Cone Trees in Carved Limestone Urns
  TOPIARY_SPOTS.forEach((spot, idx) => {
    addCrystalTopiary(buckets, bulbList, spot, idx, rng);
    contactStatic.push({
      type: 'ellipse',
      x: spot.x,
      z: spot.z,
      rx: 0.56 * (spot.scale ?? 1.0),
      rz: 0.56 * (spot.scale ?? 1.0),
      yaw: 0,
      strength: 0.50,
      softness: 0.34,
      height: 0,
      visible: true,
    });
  });

  // 5) Build 16 Sweeping Elevated Golden Starlight Catenary Strands + collect 12 Snowflake Pendant pivots
  const { wireGeo, pendantSpecs } = buildCatenaryStrands(net, bulbList, buckets.refl, rng);

  // ---------------- Shared Uniforms for Custom Shaders (all connected to fogUniforms!)
  const sharedU = {
    uTime: { value: 0 },
    uGain: { value: 1.0 },
    uWaveAge: { value: -10.0 },
    uWindAmt: { value: 0.35 },
    uWindDir: { value: new THREE.Vector2(0.82, 0.57) },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uPixel: { value: 0.0014 },
    uMoonDir: { value: MOON_DIR.clone() },
    uFogCol: fogUniforms.uFogCol,
    uFogDen: fogUniforms.uFogDen,
  };

  // ---------------- Draw Call #1: Carved Cream-Limestone Pedestals & Urns (Opaque, Casts Shadow)
  const stoneMat = new THREE.MeshStandardMaterial({
    color: palaceTextures?.limestoneMap ? 0xfff8ee : 0xe3d6c1,
    map: palaceTextures?.limestoneMap ?? null,
    bumpMap: palaceTextures?.limestoneBump ?? null,
    bumpScale: 0.028,
    roughnessMap: palaceTextures?.limestoneRough ?? null,
    roughness: 0.78,
    metalness: 0.05,
    emissive: new THREE.Color(0x523c26),
    emissiveIntensity: 0.28,
    shadowSide: THREE.BackSide,
  });
  const stoneMesh = new THREE.Mesh(mergeBucket(buckets.stone), stoneMat);
  stoneMesh.name = 'RoyalCanopy_limestone';
  stoneMesh.castShadow = true;
  stoneMesh.receiveShadow = true;
  group.add(stoneMesh);

  // ---------------- Draw Call #2: Fluted Dark-Bronze & Champagne-Gold Metalwork (Opaque, Casts Shadow)
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.30,
    metalness: 0.78,
    emissive: new THREE.Color(0x5e4116),
    emissiveIntensity: 0.30,
    envMapIntensity: 1.38,
    shadowSide: THREE.BackSide,
  });
  const metalMesh = new THREE.Mesh(mergeBucket(buckets.metal), metalMat);
  metalMesh.name = 'RoyalCanopy_bronzeGold';
  metalMesh.castShadow = true;
  metalMesh.receiveShadow = true;
  group.add(metalMesh);

  // ---------------- Draw Call #3: Snow-Dusted Spruce Wreaths, Snow Caps & Topiary Cones (Opaque, Casts Shadow)
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.04,
    emissive: new THREE.Color(0x1f2836),
    emissiveIntensity: 0.22,
    shadowSide: THREE.BackSide,
  });
  const foliageMesh = new THREE.Mesh(mergeBucket(buckets.foliage), foliageMat);
  foliageMesh.name = 'RoyalCanopy_foliageSnow';
  foliageMesh.castShadow = true;
  foliageMesh.receiveShadow = true;
  group.add(foliageMesh);

  // ---------------- Draw Call #4: Draped Golden-Wire Catenary Strands (Custom Fogged Shader, NO shadow)
  const wireMat = new THREE.ShaderMaterial({
    uniforms: sharedU,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      ${GLSL_CANOPY_FX}
      attribute vec4 aWire;
      uniform float uTime, uWaveAge, uWindAmt;
      uniform vec2 uWindDir;
      varying float vFogDist;
      varying float vWave;
      varying vec3 vNormW;
      varying vec3 vWorldPos;

      void main() {
        float sagF = aWire.x;
        float wCoord = aWire.y;
        float phase = aWire.z;
        vec3 offset = canopyWindSway(position, sagF, phase, uTime, uWindDir, uWindAmt);
        vec3 wp = position + offset;
        vWorldPos = wp;
        vNormW = safeNormalize3(normal);
        vWave = canopyWavePulse(wCoord, uWaveAge);
        vec4 mv = modelViewMatrix * vec4(wp, 1.0);
        vFogDist = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform float uGain;
      uniform vec3 uTint, uMoonDir;
      varying float vFogDist;
      varying float vWave;
      varying vec3 vNormW;
      varying vec3 vWorldPos;

      void main() {
        vec3 n = safeNormalize3(vNormW);
        vec3 vDir = safeNormalize3(cameraPosition - vWorldPos);
        float rim = pow(1.0 - clamp(abs(dot(n, vDir)), 0.0, 1.0), 1.6);
        float ndl = 0.5 + 0.5 * dot(n, uMoonDir);
        vec3 bronzeGold = mix(vec3(0.28, 0.21, 0.12), vec3(0.86, 0.68, 0.34), 0.35 + 0.50 * rim + 0.15 * ndl);
        vec3 lit = bronzeGold * mix(0.55, 1.0, uGain) * mix(vec3(1.0), uTint, 0.55);
        lit += vec3(1.0, 0.82, 0.36) * vWave * 0.95;
        vec3 finalCol = applyFog(clamp(lit, 0.0, 2.05), vFogDist);
        gl_FragColor = vec4(clamp(finalCol, 0.0, 2.10), 1.0);
      }
    `,
  });
  const wireMesh = new THREE.Mesh(wireGeo, wireMat);
  wireMesh.name = 'RoyalCanopy_catenaryWires';
  wireMesh.castShadow = false;
  wireMesh.receiveShadow = false;
  group.add(wireMesh);

  // ---------------- Draw Call #5: ~700 Twinkling Starlight Bulbs (Points ShaderMaterial, NO shadow)
  const bCount = bulbList.length;
  const bPos = new Float32Array(bCount * 3);
  const bCol = new Float32Array(bCount * 3);
  const bData = new Float32Array(bCount * 4);
  for (let i = 0; i < bCount; i++) {
    const b = bulbList[i];
    bPos[i * 3] = b.pos.x;
    bPos[i * 3 + 1] = b.pos.y;
    bPos[i * 3 + 2] = b.pos.z;
    bCol[i * 3] = b.col[0];
    bCol[i * 3 + 1] = b.col[1];
    bCol[i * 3 + 2] = b.col[2];
    bData[i * 4] = b.size;
    bData[i * 4 + 1] = b.phase;
    bData[i * 4 + 2] = b.waveCoord;
    bData[i * 4 + 3] = b.sagFactor;
  }
  const bulbGeo = new THREE.BufferGeometry();
  bulbGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  bulbGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
  bulbGeo.setAttribute('aBulb', new THREE.BufferAttribute(bData, 4));
  const bulbMat = new THREE.ShaderMaterial({
    uniforms: sharedU,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      ${GLSL_CANOPY_FX}
      attribute vec4 aBulb;
      uniform float uTime, uGain, uWaveAge, uWindAmt, uPixel;
      uniform vec2 uWindDir;
      varying vec3 vBulbCol;
      varying float vBright;
      varying float vFogDist;
      varying float vWave;

      void main() {
        float bSize = aBulb.x;
        float phase = aBulb.y;
        float wCoord = aBulb.z;
        float sagF = aBulb.w;

        vec3 offset = canopyWindSway(position, sagF, phase, uTime, uWindDir, uWindAmt);
        vec3 wp = position + offset;
        vec4 mv = modelViewMatrix * vec4(wp, 1.0);
        vFogDist = length(mv.xyz);

        float twinkleSeed = hash31(position * 1.73) * 6.283185 + phase;
        float twinkle = 0.72 + 0.28 * sin(uTime * 2.55 + twinkleSeed * 2.3) * cos(uTime * 1.15 + twinkleSeed);
        float wPulse = canopyWavePulse(wCoord, uWaveAge);
        vWave = wPulse;
        vBright = uGain * (twinkle + wPulse * 0.85);
        vBulbCol = color;

        float sz = bSize * (1.0 + wPulse * 0.36);
        gl_PointSize = clamp(sz / (max(-mv.z, 0.2) * max(uPixel, 0.00008)), 1.8, 34.0);
        gl_Position = vBright < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform vec3 uTint;
      varying vec3 vBulbCol;
      varying float vBright;
      varying float vFogDist;
      varying float vWave;

      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 >= 1.0) discard;
        float r = sqrt(r2);
        float core = 1.0 - smoothstep(0.04, 0.30, r);
        float halo = exp(-5.4 * r2) * (1.0 - smoothstep(0.56, 1.0, r));
        // Subtle 4-point crystalline diffraction star glint
        float spike = exp(-18.0 * abs(q.x)) * exp(-5.0 * abs(q.y))
                    + exp(-18.0 * abs(q.y)) * exp(-5.0 * abs(q.x));
        float energy = (2.15 * core + 0.44 * halo + 0.26 * spike * (1.0 - r)) * vBright;
        vec3 col = mix(vBulbCol, vec3(1.0, 0.97, 0.88), 0.24 * core + 0.22 * vWave);
        col *= mix(vec3(1.0), uTint, 0.55);
        // Fog attenuation for additive points (fade energy cleanly into distance without adding fog glow)
        float fogFade = exp(-safePow(vFogDist * uFogDen, 1.48));
        gl_FragColor = vec4(clamp(col * energy * fogFade, 0.0, 2.08), 1.0);
      }
    `,
  });
  const bulbPoints = new THREE.Points(bulbGeo, bulbMat);
  bulbPoints.name = 'RoyalCanopy_starlightBulbs';
  bulbPoints.castShadow = false;
  bulbPoints.receiveShadow = false;
  group.add(bulbPoints);

  // ---------------- Draw Call #6: 12 Suspended Animated Crystal Snowflake Pendants (NO shadow)
  const pendantsMesh = buildSnowflakePendantsMesh(pendantSpecs, sharedU);
  group.add(pendantsMesh);

  // ---------------- Draw Call #7: Luminous Frosted Lantern Cores, Star Finials & Topiary Toppers (NO shadow)
  const glowMat = new THREE.ShaderMaterial({
    uniforms: sharedU,
    vertexColors: true,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      ${GLSL_CANOPY_FX}
      attribute vec4 aGlow;
      uniform float uWaveAge;
      varying vec3 vCol;
      varying vec3 vNormW;
      varying vec3 vWorldPos;
      varying float vKind;
      varying float vPhase;
      varying float vWave;
      varying float vFogDist;

      void main() {
        vCol = color;
        vNormW = safeNormalize3(normal);
        vWorldPos = position;
        vKind = aGlow.x;
        vPhase = aGlow.z;
        vWave = canopyWavePulse(aGlow.y, uWaveAge);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vFogDist = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform float uTime, uGain;
      uniform vec3 uTint;
      varying vec3 vCol;
      varying vec3 vNormW;
      varying vec3 vWorldPos;
      varying float vKind;
      varying float vPhase;
      varying float vWave;
      varying float vFogDist;

      void main() {
        vec3 n = safeNormalize3(vNormW);
        vec3 vDir = safeNormalize3(cameraPosition - vWorldPos);
        float ndv = clamp(abs(dot(n, vDir)), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 1.8);
        float breath = 0.90 + 0.10 * sin(uTime * 2.2 + vPhase * 2.4);
        // Core warmer in center, crisp sparkling edge on crystal finials
        vec3 base = mix(vCol * 1.18, vec3(1.0, 0.96, 0.86) * 1.32, (vKind > 0.5 ? 0.34 : 0.18) + 0.28 * fres);
        vec3 lit = base * mix(vec3(1.0), uTint, 0.58) * (0.48 + 0.62 * uGain) * breath;
        lit += vec3(1.0, 0.88, 0.52) * vWave * 0.78;
        vec3 finalCol = applyFog(clamp(lit, 0.0, 2.06), vFogDist);
        gl_FragColor = vec4(clamp(finalCol, 0.0, 2.08), 1.0);
      }
    `,
  });
  const glowMesh = new THREE.Mesh(mergeBucket(buckets.glow), glowMat);
  glowMesh.name = 'RoyalCanopy_luminousGlass';
  glowMesh.castShadow = false;
  glowMesh.receiveShadow = false;
  group.add(glowMesh);

  // ---------------- Independent Lightweight Reflection Proxy (1 single draw call, NEVER reparents!)
  const reflGroup = new THREE.Group();
  reflGroup.name = 'RoyalCanopyReflectionProxy';
  const reflMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
  });
  const reflMerged = mergeBucket(buckets.refl);
  if (reflMerged) {
    const reflMesh = new THREE.Mesh(reflMerged, reflMat);
    reflMesh.name = 'RoyalCanopyRefl_merged';
    reflGroup.add(reflMesh);
  }
  const reflectionProxies = reflMerged ? [reflGroup] : [];

  // ---------------- 2 Subtle Warm Ground Light Pools (<= 2 budget)
  const pools = [
    { pos: [-26.2, 0, 15.4], k: 0.30, col: [1.0, 0.76, 0.38], always: true },
    { pos: [ 26.2, 0, 15.4], k: 0.30, col: [1.0, 0.76, 0.38], always: true },
  ];

  // ---------------- Runtime State, Wave Easter Egg & Per-Frame Update
  let lastT = 0;
  let waveStart = -99;
  let smoothWave = 0;
  let lastGain = 1.0;

  const baseStoneEm = new THREE.Color(0x523c26);
  const baseMetalEm = new THREE.Color(0x5e4116);
  const tmpTint = new THREE.Color(1, 1, 1);

  function triggerWave(now = lastT) {
    const tVal = Number.isFinite(now) ? now : lastT;
    waveStart = tVal;
  }

  function update(t = 0, dt = 0.016, intro = null, wind = null, themeState = null) {
    const safeT = Number.isFinite(t) ? t : 0;
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    lastT = safeT;

    // Support both brief signature update(t, dt, intro, wind, themeState) AND main.js update(t, dt, S, pixel, cur)
    const introVal = typeof intro === 'number'
      ? intro
      : (Number.isFinite(intro?.intro) ? intro.intro : I.full + 3);
    const running = smooth(I.village - 0.3, I.village + 1.5, introVal);

    let windAmt = 0.35;
    let windX = 0.82;
    let windZ = 0.57;
    let pixelVal = Number.isFinite(themeState?.pixel) && themeState.pixel > 0 ? themeState.pixel : 0.0014;
    if (typeof wind === 'number' && Number.isFinite(wind)) {
      if (wind > 0 && wind < 0.025) {
        // Pixel size passed in slot 4
        pixelVal = wind;
        windAmt = 0.35;
      } else {
        windAmt = clamp(Math.abs(wind), 0, 2.2);
      }
    } else if (wind && typeof wind === 'object') {
      if (Number.isFinite(wind.strength)) windAmt = clamp(wind.strength, 0, 2.2);
      else if (Number.isFinite(wind.speed)) windAmt = clamp(wind.speed, 0, 2.2);
      if (Number.isFinite(wind.x) && Number.isFinite(wind.z)) {
        const l = Math.hypot(wind.x, wind.z);
        if (l > 1e-4) { windX = wind.x / l; windZ = wind.z / l; }
      }
    }

    const winGain = typeof themeState?.windowGain === 'number' ? themeState.windowGain : 1.0;
    const wt = themeState?.windowTint;
    if (wt && wt.length >= 3) tmpTint.setRGB(wt[0], wt[1], wt[2]);
    else tmpTint.setRGB(1, 1, 1);

    const age = safeT - waveStart;
    const inWave = age >= 0 && age <= WAVE_DURATION;
    const targetWave = inWave ? smooth(0.0, 0.25, age) * (1.0 - smooth(WAVE_DURATION - 0.8, WAVE_DURATION, age)) : 0.0;
    smoothWave = damp(smoothWave, targetWave, 7.5, safeDt);

    const gain = mix(0.56, 1.0, running) * mix(0.78, 1.08, clamp(winGain, 0, 1.3));
    lastGain = gain;

    sharedU.uTime.value = safeT;
    sharedU.uGain.value = gain;
    sharedU.uWaveAge.value = inWave ? age : -10.0;
    sharedU.uWindAmt.value = windAmt;
    sharedU.uWindDir.value.set(windX, windZ);
    sharedU.uTint.value.copy(tmpTint);
    sharedU.uPixel.value = pixelVal;

    stoneMat.emissive.copy(baseStoneEm).multiply(tmpTint);
    stoneMat.emissiveIntensity = mix(0.18, 0.30, running) * mix(0.84, 1.06, winGain);
    metalMat.emissive.copy(baseMetalEm).multiply(tmpTint);
    metalMat.emissiveIntensity = mix(0.22, 0.36, running) * mix(0.84, 1.08, winGain) + smoothWave * 0.22;
    foliageMat.emissiveIntensity = mix(0.16, 0.26, running) * mix(0.86, 1.06, winGain);

    for (let i = 0; i < pools.length; i++) {
      const breath = 0.94 + 0.06 * Math.sin(safeT * 1.4 + i * 1.9);
      pools[i].k = (0.30 * gain + smoothWave * 0.14) * breath;
    }
  }

  function updateReflection(reflState = null) {
    const g = clamp(lastGain, 0.45, 1.25);
    const boost = smoothWave * 0.22 + (reflState?.waveBoost ?? 0) * 0.12;
    reflMat.color.setScalar(clamp(0.62 + 0.38 * g + boost, 0.45, 1.45));
  }

  // Compute exact geometry statistics for verification
  let mainDrawCalls = 0;
  let totalTriangles = 0;
  group.traverse((obj) => {
    if ((obj.isMesh || obj.isPoints) && obj.visible && obj.material?.visible !== false) {
      mainDrawCalls++;
      if (obj.isMesh && obj.geometry?.attributes?.position) {
        totalTriangles += obj.geometry.index
          ? obj.geometry.index.count / 3
          : obj.geometry.attributes.position.count / 3;
      }
    }
  });

  const stats = {
    drawCalls: mainDrawCalls,
    reflectionDrawCalls: reflectionProxies.length,
    pools: pools.length,
    pylons: OBELISK_PYLON_SPOTS.length,
    obeliskPedestalWreaths: OBELISK_PYLON_SPOTS.length * 4,
    topiaries: TOPIARY_SPOTS.length,
    catenarySpans: net.spans.length,
    snowflakePendants: pendantSpecs.length,
    starlightBulbs: bCount,
    triangles: Math.round(totalTriangles),
    anchors: net.anchors.map((a) => ({ id: a.id, pos: a.pos.toArray().map((v) => +v.toFixed(2)), support: a.support })),
  };

  return {
    group,
    hitTargets,
    pools,
    reflectionProxies,
    contactStatic,
    triggerWave,
    update,
    updateReflection,
    stats,
  };
}
