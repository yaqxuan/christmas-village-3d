// 5th Enterable Wonder: Royal Celestial Observatory & Brass Orrery Rotunda
// Built strictly inside the hollow Main Palace Central Baroque Dome drum at (0, 17.24..25.40, -43.6).
// Features:
//  - Inlaid sapphire-and-gold Celestial Zodiac Astrolabe Marble Floor (512x512 procedural CanvasTexture)
//  - Star-painted deep lapis inner cupola ceiling vault with golden meridian ribs & zenith skylight
//  - Curved cream-marble & openwork gilded-brass perimeter gallery leaving the 3.84m South arch 100% open
//  - Centerpiece Animated Antique-Brass Royal Celestial Orrery (glowing champagne-gold Sun, 6 counter-
//    orbiting brass rings, 6 faceted jewel-tone planets + 2 pearl moons + tilted ringed Saturn) with
//    interactive 5-second Celestial Alignment & spiraling silver-gold zodiac stardust streams
//  - Monumental Victorian Brass Refractor Telescope aimed out the south dome window toward the Tree Star
//  - Curved Walnut-and-Brass Scholar's Astronomer Desk with illuminated Star Atlas, sextant & green glass lamp
// Strict perf budget: <= 16 draw calls (16 total), 1 PointLight + 2 SpotLights (all visible=false outside).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLSL_COMMON, clamp, damp, mix, mulberry32, smooth } from './util.js';

const TAU = Math.PI * 2;
const DOME_X = 0.0;
const DOME_Z = -43.6;
const Y_FLOOR = 17.24;
const WALK_MAX_R = 4.35;
const ORRERY_KEEP_R = 1.24;
const ORRERY_SUN_Y = Y_FLOOR + 1.38; // 18.62m

export const OBSERVATORY_ROOM = {
  id: 'observatory',
  name: '穹顶星空天文台',
  icon: '🔭',
  outsidePos: [0.0, Y_FLOOR + 2.20, -31.50],
  doorPos: [0.65, Y_FLOOR + 1.80, -38.60],
  insidePos: [1.30, Y_FLOOR + 2.16, -46.85],
  insideTarget: [-0.18, Y_FLOOR + 1.18, -40.40],
  center: [DOME_X, Y_FLOOR, DOME_Z],
  radius: WALK_MAX_R,
  walkBounds: {
    minX: DOME_X - WALK_MAX_R,
    maxX: DOME_X + WALK_MAX_R,
    minZ: DOME_Z - WALK_MAX_R,
    maxZ: DOME_Z + WALK_MAX_R,
    minY: Y_FLOOR + 1.25,
    maxY: Y_FLOOR + 3.35,
  },
};

// ---------------------------------------------------------------- geometry & batching helpers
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
      uvs[i * 2] = pos.getX(i) * 0.35 + pos.getZ(i) * 0.35;
      uvs[i * 2 + 1] = pos.getY(i) * 0.35;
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

function setVertexColor(geo, hexColor) {
  const count = geo.attributes.position.count;
  const c = new THREE.Color(hexColor);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function mergeBucket(list) {
  if (!list || !list.length) return null;
  const merged = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  return merged;
}

function createCollector() {
  const buckets = new Map();
  const colorBuckets = new Set(['furnishings']);

  const add = (key, rawGeo, matrix = null) => {
    const geo = normalizeGeo(rawGeo, colorBuckets.has(key));
    if (matrix) geo.applyMatrix4(matrix);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(geo);
  };

  const addColored = (key, rawGeo, hexColor, matrix = null) => {
    const geo = normalizeGeo(rawGeo, true);
    setVertexColor(geo, hexColor);
    if (matrix) geo.applyMatrix4(matrix);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(geo);
  };

  const addBox = (key, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) => {
    add(key, new THREE.BoxGeometry(w, h, d), makeMatrix(x, y, z, ry, rx, rz));
  };

  const addCyl = (key, x, y, z, rt, rb, h, seg = 12, open = false, ry = 0, rx = 0, rz = 0) => {
    add(key, new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), makeMatrix(x, y, z, ry, rx, rz));
  };

  const addTorus = (key, x, y, z, r, tube, rSeg = 6, tSeg = 18, ry = 0, rx = 0, rz = 0, arc = TAU) => {
    add(key, new THREE.TorusGeometry(r, tube, rSeg, tSeg, arc), makeMatrix(x, y, z, ry, rx, rz));
  };

  const addSphere = (key, x, y, z, rx, ry = rx, rz = rx, ws = 10, hs = 6) => {
    add(key, new THREE.SphereGeometry(1, ws, hs), makeMatrix(x, y, z, 0, 0, 0, rx, ry, rz));
  };

  return { buckets, add, addColored, addBox, addCyl, addTorus, addSphere };
}

// ---------------------------------------------------------------- procedural CanvasTextures (DOM-safe)
function makeFallbackTexture(rgba, wrap = THREE.ClampToEdgeWrapping) {
  const dt = new THREE.DataTexture(new Uint8Array(rgba), 1, 1, THREE.RGBAFormat);
  dt.colorSpace = THREE.SRGBColorSpace;
  dt.wrapS = dt.wrapT = wrap;
  dt.needsUpdate = true;
  return dt;
}

function finalizeCanvasTex(canvas, wrap = THREE.ClampToEdgeWrapping) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = wrap;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// 512x512 Inlaid Sapphire-and-Gold Celestial Zodiac Astrolabe Marble Floor Texture
function createZodiacFloorTexture() {
  if (typeof document === 'undefined') return makeFallbackTexture([18, 36, 82, 255]);
  const S = 512;
  const C = S * 0.5;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackTexture([18, 36, 82, 255]);

  const rng = mulberry32(4361);

  // Outer warm cream Carrara marble perimeter gallery
  const baseGrad = ctx.createRadialGradient(C, C, 20, C, C, 256);
  baseGrad.addColorStop(0.00, '#f0e4ce');
  baseGrad.addColorStop(0.32, '#e4d4b6');
  baseGrad.addColorStop(0.84, '#e6dac4');
  baseGrad.addColorStop(1.00, '#cbbba0');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, S, S);

  // Subtle cream marble veining in outer ring
  ctx.strokeStyle = 'rgba(138, 120, 96, 0.16)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 24; i++) {
    const a = rng() * TAU;
    ctx.beginPath();
    ctx.moveTo(C + Math.cos(a) * 195, C + Math.sin(a) * 195);
    ctx.quadraticCurveTo(
      C + Math.cos(a + 0.25) * 232,
      C + Math.sin(a + 0.25) * 232,
      C + Math.cos(a + 0.52) * 255,
      C + Math.sin(a + 0.52) * 255,
    );
    ctx.stroke();
  }

  // Deep royal lapis-sapphire marble celestial disc (r = 214)
  const lapis = ctx.createRadialGradient(C, C, 28, C, C, 214);
  lapis.addColorStop(0.00, '#16316b');
  lapis.addColorStop(0.46, '#102454');
  lapis.addColorStop(0.78, '#0b1a40');
  lapis.addColorStop(1.00, '#091432');
  ctx.fillStyle = lapis;
  ctx.beginPath();
  ctx.arc(C, C, 214, 0, TAU);
  ctx.fill();

  // Golden-mineral lapis veins
  for (let i = 0; i < 36; i++) {
    const a0 = rng() * TAU;
    const r0 = 76 + rng() * 128;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(225, 190, 108, 0.14)' : 'rgba(92, 138, 214, 0.14)';
    ctx.lineWidth = 1 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(C + Math.cos(a0) * r0, C + Math.sin(a0) * r0);
    ctx.quadraticCurveTo(
      C + Math.cos(a0 + 0.18) * (r0 + 14),
      C + Math.sin(a0 + 0.18) * (r0 + 14),
      C + Math.cos(a0 + 0.34) * (r0 - 8),
      C + Math.sin(a0 + 0.34) * (r0 - 8),
    );
    ctx.stroke();
  }

  // Inner ivory marble compass dais (r = 76)
  const dais = ctx.createRadialGradient(C, C, 6, C, C, 76);
  dais.addColorStop(0, '#f7eedc');
  dais.addColorStop(0.7, '#e5d4b2');
  dais.addColorStop(1, '#c9b389');
  ctx.fillStyle = dais;
  ctx.beginPath();
  ctx.arc(C, C, 76, 0, TAU);
  ctx.fill();

  // Concentric inlaid brass astrolabe rings
  const ringSpecs = [
    [244, 3.0, '#c89d46'],
    [216, 4.2, '#e4be66'],
    [210, 1.4, '#f4d98d'],
    [164, 3.2, '#dfba62'],
    [158, 1.2, '#b98f3a'],
    [118, 2.2, '#d5ae58'],
    [82, 2.8, '#e8c46c'],
    [76, 3.6, '#b88b34'],
    [42, 1.8, '#cfa44c'],
  ];
  for (const [r, lw, col] of ringSpecs) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(C, C, r, 0, TAU);
    ctx.stroke();
  }

  // Eccentric gilded astrolabe ecliptic & tropic circles
  ctx.strokeStyle = 'rgba(232, 196, 108, 0.56)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(C, C - 18, 128, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(210, 174, 96, 0.36)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(C + 12, C + 10, 102, 0, TAU);
  ctx.stroke();

  // Fine 72-step brass degree tick marks around zodiac ring
  ctx.strokeStyle = 'rgba(240, 206, 122, 0.72)';
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU;
    const major = i % 6 === 0;
    const r0 = major ? 164 : 202;
    const r1 = 213;
    ctx.lineWidth = major ? 2.4 : 1.1;
    ctx.beginPath();
    ctx.moveTo(C + Math.cos(a) * r0, C + Math.sin(a) * r0);
    ctx.lineTo(C + Math.cos(a) * r1, C + Math.sin(a) * r1);
    ctx.stroke();
  }

  // 12 gilded zodiac sector spokes, Roman numerals & bespoke geometric constellation asterisms
  const romans = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU - Math.PI * 0.5;
    // Radial brass meridian divider
    ctx.strokeStyle = 'rgba(224, 186, 98, 0.44)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(C + Math.cos(a) * 82, C + Math.sin(a) * 82);
    ctx.lineTo(C + Math.cos(a) * 214, C + Math.sin(a) * 214);
    ctx.stroke();

    // Roman numeral centered in outer zodiac sector
    const midA = a + TAU / 24;
    ctx.save();
    ctx.translate(C + Math.cos(midA) * 188, C + Math.sin(midA) * 188);
    ctx.rotate(midA + Math.PI * 0.5);
    ctx.fillStyle = '#f2d488';
    ctx.font = '600 17px Georgia, "Times New Roman", serif';
    ctx.fillText(romans[i], 0, 0);
    ctx.restore();

    // Mini geometric constellation asterism in middle celestial ring
    ctx.save();
    ctx.translate(C + Math.cos(midA) * 136, C + Math.sin(midA) * 136);
    ctx.rotate(midA + Math.PI * 0.5);
    const pts = [
      [-14, -5 + (i % 3) * 3],
      [-5, 6 - (i % 2) * 5],
      [4, -4 + ((i + 1) % 3) * 2],
      [14, 5 - (i % 3) * 3],
    ];
    ctx.strokeStyle = 'rgba(235, 204, 128, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
    ctx.stroke();
    ctx.fillStyle = '#fff0be';
    for (const [px, py] of pts) {
      ctx.beginPath();
      ctx.arc(px, py, 2.0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // Inlaid 16-point brass Compass Rose at center of cream dais
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const longRay = i % 2 === 0;
    const rTip = longRay ? 72 : 52;
    const rSide = 14;
    ctx.fillStyle = longRay ? '#d4a648' : '#1b356e';
    ctx.beginPath();
    ctx.moveTo(C, C);
    ctx.lineTo(C + Math.cos(a - 0.14) * rSide, C + Math.sin(a - 0.14) * rSide);
    ctx.lineTo(C + Math.cos(a) * rTip, C + Math.sin(a) * rTip);
    ctx.lineTo(C + Math.cos(a + 0.14) * rSide, C + Math.sin(a + 0.14) * rSide);
    ctx.closePath();
    ctx.fill();
  }

  // Scattered inlaid golden micro-stars across sapphire rings
  for (let i = 0; i < 95; i++) {
    const a = rng() * TAU;
    const r = 86 + rng() * 120;
    const sz = 0.9 + rng() * 1.5;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 245, 212, 0.92)' : 'rgba(236, 198, 114, 0.78)';
    ctx.beginPath();
    ctx.arc(C + Math.cos(a) * r, C + Math.sin(a) * r, sz, 0, TAU);
    ctx.fill();
  }

  return finalizeCanvasTex(canvas, THREE.ClampToEdgeWrapping);
}

// 1024x512 Star-Painted Deep Lapis Inner Cupola Ceiling Vault Texture
// Analytically aspect-compensated along the dome meridian so every star is a razor-sharp 1:1 world-space circle!
const INNER_CUPOLA_PROFILE = [
  [1.10, 4.74], // y = 25.32 (zenith oculus edge)
  [1.36, 4.54], // y = 25.12
  [2.08, 4.08], // y = 24.66
  [3.16, 3.36], // y = 23.94
  [4.20, 2.46], // y = 23.04
  [4.90, 1.48], // y = 22.06 (cleanly inside exterior lucarnes!)
  [5.26, 0.56], // y = 21.14
  [5.36, 0.00], // y = 20.58
];

function createStarCupolaTexture() {
  if (typeof document === 'undefined') return makeFallbackTexture([12, 24, 58, 255], THREE.RepeatWrapping);
  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackTexture([12, 24, 58, 255], THREE.RepeatWrapping);

  const rng = mulberry32(8821);

  // Precompute meridian arc length & exact local dome radius r(canvasY) for 1:1 star aspect ratio!
  // Reversed Lathe profile maps index 0 (oculus, r=1.10) -> v=0 (canvas y=H) and index N-1 (cornice, r=5.36) -> v=1 (canvas y=0).
  const nProf = INNER_CUPOLA_PROFILE.length;
  let meridianArc = 0;
  for (let i = 1; i < nProf; i++) {
    const dr = INNER_CUPOLA_PROFILE[i][0] - INNER_CUPOLA_PROFILE[i - 1][0];
    const dy = INNER_CUPOLA_PROFILE[i][1] - INNER_CUPOLA_PROFILE[i - 1][1];
    meridianArc += Math.hypot(dr, dy);
  }
  const radiusAtCanvasY = (cy) => {
    const v = clamp(1 - cy / H, 0, 1); // 0 at zenith (y=H), 1 at cornice (y=0)
    const f = v * (nProf - 1);
    const i0 = Math.min(nProf - 2, Math.floor(f));
    return mix(INNER_CUPOLA_PROFILE[i0][0], INNER_CUPOLA_PROFILE[i0 + 1][0], f - i0);
  };
  const starScaleX = (cy) => {
    const r = Math.max(1.05, radiusAtCanvasY(cy));
    // world-m per px vertically = meridianArc / H; horizontally = (TAU * r) / W
    return clamp((meridianArc * W) / (H * TAU * r), 0.28, 1.45);
  };

  // Deep velvety midnight-lapis celestial dome gradient (cornice -> warm luminous zenith oculus)
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0.00, '#0a1638'); // lower cornice (canvas y=0 -> v=1)
  sky.addColorStop(0.42, '#081230');
  sky.addColorStop(0.78, '#0f214f');
  sky.addColorStop(1.00, '#1f3469'); // near zenith oculus (canvas y=H -> v=0)
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Subtle gilded baroque nebula veil bands
  for (let i = 0; i < 24; i++) {
    const x = rng() * W;
    const y = 36 + rng() * (H - 72);
    const ry = 24 + rng() * 44;
    const rx = ry * starScaleX(y) * 1.4;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx / ry, 1);
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, ry);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(110, 148, 224, 0.10)' : 'rgba(218, 178, 98, 0.08)');
    g.addColorStop(1, 'rgba(10, 22, 56, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, ry, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // Crisp delicate painted gilded celestial latitude circles
  for (const fy of [0.06, 0.34, 0.62, 0.88]) {
    ctx.strokeStyle = 'rgba(224, 184, 98, 0.38)';
    ctx.lineWidth = fy === 0.06 || fy === 0.88 ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(0, H * fy);
    ctx.lineTo(W, H * fy);
    ctx.stroke();
  }

  // Delicate golden sinusoidal ecliptic zodiac arc
  ctx.strokeStyle = 'rgba(236, 198, 110, 0.50)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 4) {
    const y = H * (0.46 + 0.14 * Math.sin((x / W) * TAU));
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // 16 fine painted meridian hairlines
  for (let i = 0; i < 16; i++) {
    const x = (i / 16) * W;
    ctx.strokeStyle = 'rgba(216, 178, 96, 0.22)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  // Helper: draw a razor-sharp aspect-compensated pinpoint star (optional subtle 4-point sparkle cross)
  const drawPinpointStar = (x, y, ry, warm, sparkle = false) => {
    const sx = starScaleX(y);
    const rx = Math.max(0.55, ry * sx);
    // Soft tiny halo strictly proportional to star core (zero blurry pancakes!)
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx / Math.max(ry, 0.5), 1);
    const haloR = ry * 2.1;
    const g = ctx.createRadialGradient(0, 0, 0.1, 0, 0, haloR);
    g.addColorStop(0.0, warm ? 'rgba(255, 246, 214, 0.98)' : 'rgba(238, 246, 255, 0.95)');
    g.addColorStop(0.42, warm ? 'rgba(244, 204, 116, 0.52)' : 'rgba(182, 216, 255, 0.45)');
    g.addColorStop(1.0, 'rgba(244, 204, 116, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, haloR, 0, TAU);
    ctx.fill();
    // Crisp star core
    ctx.fillStyle = warm ? '#fff4d2' : '#eef6ff';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0.65, ry * 0.72), 0, TAU);
    ctx.fill();
    if (sparkle) {
      ctx.strokeStyle = warm ? 'rgba(255, 236, 176, 0.72)' : 'rgba(218, 236, 255, 0.68)';
      ctx.lineWidth = 0.7;
      const arm = ry * 2.6;
      ctx.beginPath();
      ctx.moveTo(-arm, 0); ctx.lineTo(arm, 0);
      ctx.moveTo(0, -arm); ctx.lineTo(0, arm);
      ctx.stroke();
    }
    ctx.restore();
  };

  // 16 crisp golden constellations evenly framing every cupola bay with aspect-compensated coordinates
  for (let c = 0; c < 16; c++) {
    const cx = ((c + 0.5) / 16) * W;
    const cy = H * (0.20 + (c % 3) * 0.24);
    const sx = starScaleX(cy);
    const pts = [];
    for (let k = 0; k < 5; k++) {
      const dx = ((k - 2) * 14 + (rng() - 0.5) * 9) * sx;
      const dy = (rng() - 0.5) * 34;
      pts.push([cx + dx, clamp(cy + dy, 20, H - 20)]);
    }
    ctx.strokeStyle = 'rgba(238, 202, 118, 0.42)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
    ctx.stroke();
    for (let k = 0; k < pts.length; k++) {
      drawPinpointStar(pts[k][0], pts[k][1], k === 2 ? 2.2 : 1.55, true, k === 2);
    }
  }

  // ~520 razor-sharp warm-gold & silver-blue pinpoint micro-stars studded across the deep lapis vault
  for (let i = 0; i < 520; i++) {
    const x = rng() * W;
    const y = 10 + rng() * (H - 20);
    const ry = 0.85 + Math.pow(rng(), 2.6) * 1.65;
    drawPinpointStar(x, y, ry, i % 3 !== 0, ry > 2.1);
  }

  const tex = finalizeCanvasTex(canvas, THREE.RepeatWrapping);
  tex.anisotropy = 8;
  return tex;
}

// 256x128 Open Illuminated Double-Page Celestial Star Atlas Texture
function createStarAtlasTexture() {
  if (typeof document === 'undefined') return makeFallbackTexture([236, 222, 190, 255]);
  const W = 256;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackTexture([236, 222, 190, 255]);

  // Aged ivory vellum pages with central spine shadow
  ctx.fillStyle = '#f2e3c2';
  ctx.fillRect(0, 0, W, H);
  const gutter = ctx.createLinearGradient(112, 0, 144, 0);
  gutter.addColorStop(0.0, 'rgba(72, 46, 24, 0)');
  gutter.addColorStop(0.5, 'rgba(64, 38, 18, 0.42)');
  gutter.addColorStop(1.0, 'rgba(72, 46, 24, 0)');
  ctx.fillStyle = gutter;
  ctx.fillRect(112, 0, 32, H);

  // Ornate burgundy & gold borders on both pages
  for (const x0 of [8, 136]) {
    ctx.strokeStyle = '#9c6e28';
    ctx.lineWidth = 2;
    ctx.strokeRect(x0, 8, 112, 112);
    ctx.strokeStyle = '#7e2428';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 + 4, 12, 104, 104);

    // Twin lapis celestial hemisphere charts
    const cx = x0 + 56;
    const cy = 58;
    const rad = 36;
    const hg = ctx.createRadialGradient(cx, cy, 3, cx, cy, rad);
    hg.addColorStop(0, '#1c3e7e');
    hg.addColorStop(1, '#0d204a');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = '#e5be66';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232, 196, 110, 0.55)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 0.55, 0, TAU);
    ctx.moveTo(cx - rad, cy);
    ctx.lineTo(cx + rad, cy);
    ctx.moveTo(cx, cy - rad);
    ctx.lineTo(cx, cy + rad);
    ctx.stroke();

    // Mini stars on chart
    ctx.fillStyle = '#fff0b8';
    for (let k = 0; k < 14; k++) {
      const a = k * 2.3999 + x0;
      const rr = (0.18 + ((k * 7) % 10) * 0.072) * rad;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 1.3, 0, TAU);
      ctx.fill();
    }

    // Calligraphy caption lines beneath chart
    ctx.fillStyle = '#5c3c20';
    ctx.fillRect(x0 + 18, 102, 76, 2);
    ctx.fillRect(x0 + 28, 108, 56, 1.5);
  }

  return finalizeCanvasTex(canvas, THREE.ClampToEdgeWrapping);
}

// 256x256 Royal Polished Lapis-Lazuli & Black-Gold Veined Marble Texture (Orrery Pedestal — ZERO brick courses!)
function createLapisMarbleTexture() {
  if (typeof document === 'undefined') return makeFallbackTexture([16, 36, 84, 255], THREE.RepeatWrapping);
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackTexture([16, 36, 84, 255], THREE.RepeatWrapping);

  const rng = mulberry32(8821);
  // Deep royal lapis-lazuli & obsidian-indigo stone base
  const g = ctx.createLinearGradient(0, 0, S, S);
  g.addColorStop(0.0, '#0a183b');
  g.addColorStop(0.38, '#122b63');
  g.addColorStop(0.70, '#0d1f4d');
  g.addColorStop(1.0, '#08122b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // Mineral ultramarine & midnight calcite clouding
  for (let i = 0; i < 42; i++) {
    const cx = rng() * S;
    const cy = rng() * S;
    const rad = 22 + rng() * 58;
    const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
    if (i % 3 === 0) {
      cg.addColorStop(0, 'rgba(32, 72, 152, 0.24)');
      cg.addColorStop(1, 'rgba(10, 22, 54, 0)');
    } else {
      cg.addColorStop(0, 'rgba(5, 10, 26, 0.28)');
      cg.addColorStop(1, 'rgba(5, 10, 26, 0)');
    }
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, TAU);
    ctx.fill();
  }

  // Flowing diagonal pyrite-gold & pale-calcite marble mineral veins (natural stone, never horizontal bricks!)
  for (let v = 0; v < 18; v++) {
    const isGold = v % 3 !== 0;
    ctx.strokeStyle = isGold ? 'rgba(228, 188, 96, 0.34)' : 'rgba(176, 198, 232, 0.18)';
    ctx.lineWidth = isGold ? (0.7 + rng() * 1.4) : (0.6 + rng() * 1.1);
    let vx = rng() * S;
    let vy = rng() * S;
    ctx.beginPath();
    ctx.moveTo(vx, vy);
    for (let s = 0; s < 5; s++) {
      vx += 24 + rng() * 34;
      vy += 18 + rng() * 32;
      ctx.quadraticCurveTo(vx - 12 + (rng() - 0.5) * 26, vy - 10 + (rng() - 0.5) * 26, vx, vy);
    }
    ctx.stroke();
  }

  // Fine natural pyrite gold flecks dusted across lapis stone
  ctx.fillStyle = 'rgba(240, 206, 118, 0.42)';
  for (let f = 0; f < 95; f++) {
    ctx.fillRect(rng() * S, rng() * S, 1.3, 1.3);
  }

  const tex = finalizeCanvasTex(canvas, THREE.RepeatWrapping);
  tex.repeat.set(2, 1);
  return tex;
}

// 256x256 Moonlit Arched-Window Pane Gobo Cookie for SpotLight.map (zero shadow maps!)
function createMoonArchCookieTex() {
  const S = 256;
  if (typeof document === 'undefined') {
    const px = [];
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const lit = x >= 1 && x <= 2 && y >= 1 && y <= 2;
        px.push(lit ? 200 : 0, lit ? 225 : 0, lit ? 255 : 0, 255);
      }
    }
    const dt = new THREE.DataTexture(new Uint8Array(px), 4, 4, THREE.RGBAFormat);
    dt.colorSpace = THREE.SRGBColorSpace;
    dt.needsUpdate = true;
    return dt;
  }
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return makeFallbackTexture([180, 210, 255, 255]);

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, S, S);

  // Twin tall Baroque arched observatory windows separated by a dark stone pier
  const drawArchPane = (cx, w, yBot, yTop) => {
    const r = w * 0.5;
    const springY = yTop + r;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - r, yBot);
    ctx.lineTo(cx - r, springY);
    ctx.arc(cx, springY, r, Math.PI, 0, false);
    ctx.lineTo(cx + r, yBot);
    ctx.closePath();
    const grad = ctx.createLinearGradient(cx, yTop, cx, yBot);
    grad.addColorStop(0.0, '#d8ebff');
    grad.addColorStop(0.45, '#b8d8ff');
    grad.addColorStop(1.0, '#78a8ea');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.clip();

    // Crisp muntin grid + semicircular fanlight spokes
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(cx, springY);
    ctx.lineTo(cx, yBot);
    ctx.stroke();
    for (const my of [springY, springY + 46, springY + 92, springY + 136]) {
      ctx.beginPath();
      ctx.moveTo(cx - r - 4, my);
      ctx.lineTo(cx + r + 4, my);
      ctx.stroke();
    }
    // Fanlight radial spokes & inner semi-ring
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, springY, r * 0.50, Math.PI, 0, false);
    ctx.stroke();
    for (const ang of [-Math.PI * 0.75, -Math.PI * 0.5, -Math.PI * 0.25]) {
      ctx.beginPath();
      ctx.moveTo(cx, springY);
      ctx.lineTo(cx + Math.cos(ang) * r, springY + Math.sin(ang) * r);
      ctx.stroke();
    }
    ctx.restore();
  };

  drawArchPane(76, 80, 236, 36);
  drawArchPane(180, 80, 236, 36);

  // Subtle optical softness + strict black outer border so spotlight cone clips cleanly
  const soft = document.createElement('canvas');
  soft.width = S;
  soft.height = S;
  const sctx = soft.getContext('2d');
  let outC = c;
  if (sctx && 'filter' in sctx) {
    sctx.fillStyle = '#000';
    sctx.fillRect(0, 0, S, S);
    sctx.filter = 'blur(1.0px)';
    sctx.drawImage(c, 0, 0);
    sctx.filter = 'none';
    outC = soft;
  }
  const octx = outC.getContext('2d');
  octx.strokeStyle = '#000';
  octx.lineWidth = 10;
  octx.strokeRect(0, 0, S, S);
  const tex = finalizeCanvasTex(outC, THREE.ClampToEdgeWrapping);
  tex.anisotropy = 1;
  return tex;
}

// 512x64 Carved Dark-Walnut & Gilded-Bronze Astronomical Degree Cornice Band (eliminates flat beige strip!)
function createDegreeCorniceTexture() {
  const W = 512;
  const H = 64;
  if (typeof document === 'undefined') return makeFallbackTexture([58, 34, 20, 255], THREE.RepeatWrapping);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return makeFallbackTexture([58, 34, 20, 255], THREE.RepeatWrapping);

  // Rich sculpted dark-walnut cove gradient (deep recessed shadows top/bottom, warm satin walnut center)
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0.00, '#180d07');
  bg.addColorStop(0.14, '#2d180d');
  bg.addColorStop(0.32, '#422515');
  bg.addColorStop(0.55, '#351d10');
  bg.addColorStop(0.84, '#26140a');
  bg.addColorStop(1.00, '#140a05');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle dark-walnut horizontal wood-grain striations
  const rng = mulberry32(4419);
  for (let i = 0; i < 42; i++) {
    const y = rng() * H;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(90, 52, 26, 0.18)' : 'rgba(12, 6, 3, 0.24)';
    ctx.lineWidth = 0.8 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y + (rng() - 0.5) * 2.5);
    ctx.stroke();
  }

  // Carved gilded-bronze upper & lower beaded fillet rails
  ctx.fillStyle = '#a87d34';
  ctx.fillRect(0, 4, W, 3);
  ctx.fillRect(0, H - 7, W, 3);
  ctx.fillStyle = '#cfa758';
  ctx.fillRect(0, 5, W, 1.2);
  ctx.fillRect(0, H - 6, W, 1.2);

  // Engraved bronze astronomical azimuth degree scale (60 ticks per repeat tile)
  const ticks = 60;
  for (let i = 0; i < ticks; i++) {
    const x = (i / ticks) * W;
    const major = i % 15 === 0;
    const med = !major && i % 5 === 0;
    ctx.strokeStyle = major ? '#d8b262' : (med ? '#b98e40' : '#8b6629');
    ctx.lineWidth = major ? 2.2 : (med ? 1.5 : 1.0);
    const len = major ? 15 : (med ? 10 : 6);
    ctx.beginPath();
    ctx.moveTo(x, H - 9);
    ctx.lineTo(x, H - 9 - len);
    ctx.stroke();

    // Small engraved bead along upper frieze on every 5th tick
    if (major || med) {
      ctx.fillStyle = major ? '#d8b262' : '#9c7532';
      ctx.beginPath();
      ctx.arc(x, 14, major ? 3.2 : 1.8, 0, TAU);
      ctx.fill();
    }
  }

  // Engraved Roman celestial markings & delicate bronze cartouche dividers (controlled brightness -> 0% glare)
  ctx.fillStyle = '#caa04e';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const labels = ['0°', 'XV°', 'XXX°', 'XLV°'];
  for (let k = 0; k < 4; k++) {
    const cx = (k + 0.5) * (W / 4);
    ctx.fillText(labels[k], cx, 29);
    // Flanking engraved brass diamond dots
    ctx.fillStyle = '#9e7732';
    ctx.fillRect(cx - 32, 28, 3, 3);
    ctx.fillRect(cx + 29, 28, 3, 3);
    ctx.fillStyle = '#caa04e';
  }

  const tex = finalizeCanvasTex(c, THREE.RepeatWrapping);
  // Negative U repeat corrects horizontal mirroring on inward-facing BackSide cylinder
  tex.repeat.set(-6, 1);
  return tex;
}

// ---------------------------------------------------------------- spiraling stardust shader (1 draw call!)
const STARDUST_VERT = /* glsl */`
attribute float aSize;
attribute float aPhase;
attribute float aMode; // 0 = ambient gentle rotunda motes, 1 = alignment rising spiral helix
uniform float uTime;
uniform float uAlignAge;
uniform float uPixel;
varying vec3 vCol;
varying float vAlpha;
${GLSL_COMMON}
void main() {
  vCol = color;
  vec3 pos = position;
  float alpha = 0.0;
  float sz = aSize;

  if (aMode < 0.5) {
    // Soft ambient observatory golden dust drifting gently inside the rotunda
    float ang = aPhase * 6.283185 + uTime * 0.14;
    pos.x += cos(ang) * 0.22;
    pos.z += sin(ang) * 0.22;
    pos.y += sin(uTime * 0.55 + aPhase * 12.0) * 0.18;
    alpha = 0.34 + 0.18 * sin(uTime * 2.2 + aPhase * 19.0);
  } else {
    // 5.2s Celestial Alignment rising silver-gold zodiac stardust helices!
    if (uAlignAge >= 0.0 && uAlignAge < 5.4) {
      float delay = aPhase * 1.15;
      float local = clamp((uAlignAge - delay) / 3.85, 0.0, 1.0);
      float liveMask = step(delay, uAlignAge) * (1.0 - smoothstep(4.2, 5.4, uAlignAge));
      float h = local * 6.35;
      float helixR = mix(0.24, 1.65, smoothstep(0.0, 0.65, local)) * (1.0 - 0.58 * smoothstep(0.68, 1.0, local));
      float twist = aPhase * 18.84955 + local * 10.5 + uTime * 1.4;
      pos = vec3(
        position.x + cos(twist) * helixR,
        position.y + h,
        position.z + sin(twist) * helixR
      );
      float env = smoothstep(0.0, 0.14, local) * (1.0 - smoothstep(0.72, 1.0, local)) * liveMask;
      float tw = 0.68 + 0.32 * sin(uTime * 11.0 + aPhase * 43.0);
      alpha = env * tw * 0.96;
      sz = aSize * (0.75 + 0.65 * sin(local * 3.14159));
    }
  }

  vAlpha = alpha;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  if (alpha < 0.01) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(sz / max(-mv.z * uPixel, 0.001), 1.5, 34.0);
}`;

const STARDUST_FRAG = /* glsl */`
varying vec3 vCol;
varying float vAlpha;
void main() {
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float d2 = dot(uv, uv);
  if (d2 > 1.0) discard;
  float core = exp(-5.2 * d2);
  float crossStar = exp(-14.0 * abs(uv.x) - 3.5 * abs(uv.y)) + exp(-14.0 * abs(uv.y) - 3.5 * abs(uv.x));
  float glow = clamp(core + 0.36 * crossStar, 0.0, 1.35);
  gl_FragColor = vec4(clamp(vCol * glow, 0.0, 2.2), vAlpha * clamp(glow, 0.0, 1.0));
}`;

// ---------------------------------------------------------------- main builder
export function buildObservatory(scene, palaceTextures = null) {
  const group = new THREE.Group();
  group.name = 'Royal Celestial Observatory Rotunda';
  scene.add(group);

  const zodiacFloorTex = createZodiacFloorTexture();
  const starCupolaTex = createStarCupolaTexture();
  const starAtlasTex = createStarAtlasTexture();
  const degreeCorniceTex = createDegreeCorniceTexture();
  const lapisMarbleTex = createLapisMarbleTexture();

  // Strict MeshStandardMaterial-only palette
  const mats = {
    zodiacFloor: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: zodiacFloorTex,
      emissiveMap: zodiacFloorTex,
      emissive: new THREE.Color(0x2a3c64),
      emissiveIntensity: 0.08,
      roughness: 0.34,
      metalness: 0.10,
      envMapIntensity: 0.52,
    }),
    lapisMarble: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: lapisMarbleTex,
      emissive: new THREE.Color(0x0c1a3d),
      emissiveIntensity: 0.14,
      roughness: 0.18,
      metalness: 0.14,
      envMapIntensity: 1.24,
    }),
    agedBronze: new THREE.MeshStandardMaterial({
      color: 0x8b5e30,
      emissive: new THREE.Color(0x261608),
      emissiveIntensity: 0.16,
      roughness: 0.40,
      metalness: 0.78,
      envMapIntensity: 0.84,
    }),
    lapisCupola: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: starCupolaTex,
      emissiveMap: starCupolaTex,
      emissive: new THREE.Color(0xffe5b4),
      emissiveIntensity: 0.72,
      roughness: 0.64,
      metalness: 0.06,
      side: THREE.FrontSide,
    }),
    creamMarble: new THREE.MeshStandardMaterial({
      color: palaceTextures?.limestoneMap ? 0xdfd2bc : 0xd6c7ae,
      map: palaceTextures?.limestoneMap || null,
      bumpMap: palaceTextures?.limestoneBump || null,
      bumpScale: 0.020,
      emissive: new THREE.Color(0x281e13),
      emissiveIntensity: 0.08,
      roughness: 0.62,
      metalness: 0.04,
      envMapIntensity: 0.54,
    }),
    degreeCornice: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: degreeCorniceTex,
      bumpMap: degreeCorniceTex,
      bumpScale: 0.014,
      emissive: new THREE.Color(0x24160a),
      emissiveIntensity: 0.08,
      roughness: 0.48,
      metalness: 0.30,
      envMapIntensity: 0.62,
      side: THREE.BackSide,
    }),
    antiqueBrass: new THREE.MeshStandardMaterial({
      color: 0xdcb35a,
      emissive: new THREE.Color(0x52350e),
      emissiveIntensity: 0.18,
      roughness: 0.32,
      metalness: 0.80,
      envMapIntensity: 0.96,
    }),
    furnishings: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      emissive: new THREE.Color(0x1e130b),
      emissiveIntensity: 0.10,
      roughness: 0.50,
      metalness: 0.08,
      envMapIntensity: 0.68,
    }),
    starAtlas: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: starAtlasTex,
      emissiveMap: starAtlasTex,
      emissive: new THREE.Color(0xffe0a0),
      emissiveIntensity: 0.34,
      roughness: 0.74,
      metalness: 0.02,
    }),
    warmGlow: new THREE.MeshStandardMaterial({
      color: 0xffd89c,
      emissive: new THREE.Color(0xe6a648),
      emissiveIntensity: 0.62,
      roughness: 0.38,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
    emeraldLamp: new THREE.MeshStandardMaterial({
      color: 0x22ad5b,
      emissive: new THREE.Color(0x18b45a),
      emissiveIntensity: 0.84,
      roughness: 0.24,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
    orrerySun: new THREE.MeshStandardMaterial({
      color: 0xffe092,
      emissive: new THREE.Color(0xf2b548),
      emissiveIntensity: 1.04,
      roughness: 0.24,
      metalness: 0.28,
      envMapIntensity: 1.05,
    }),
    orreryBrass: new THREE.MeshStandardMaterial({
      color: 0xf2cb6e,
      emissive: new THREE.Color(0x744e16),
      emissiveIntensity: 0.32,
      roughness: 0.22,
      metalness: 0.86,
      envMapIntensity: 1.24,
    }),
    orreryPlanets: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0x3a2d1a),
      emissiveIntensity: 0.38,
      roughness: 0.22,
      metalness: 0.34,
      envMapIntensity: 1.32,
    }),
  };

  // ============================================================================================
  // 1. INLAID CELESTIAL ZODIAC ASTROLABE MARBLE FLOOR (Draw Call #1)
  // ============================================================================================
  const floorGeo = new THREE.CircleGeometry(5.46, 48);
  floorGeo.rotateX(-Math.PI * 0.5);
  const floorMesh = new THREE.Mesh(floorGeo, mats.zodiacFloor);
  floorMesh.name = 'Observatory_zodiacFloor';
  floorMesh.position.set(DOME_X, Y_FLOOR, DOME_Z);
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // ============================================================================================
  // 2. STAR-PAINTED DEEP LAPIS INNER CUPOLA CEILING VAULT (Draw Call #2)
  //    Reversed profile top->bottom gives inward-facing FrontSide normals strictly inside outer dome!
  // ============================================================================================
  const innerCupolaProfile = INNER_CUPOLA_PROFILE;
  const cupolaPts = innerCupolaProfile.map(([r, py]) => new THREE.Vector2(r, py));
  const cupolaGeo = new THREE.LatheGeometry(cupolaPts, 32);
  const cupolaMesh = new THREE.Mesh(cupolaGeo, mats.lapisCupola);
  cupolaMesh.name = 'Observatory_lapisCupola';
  cupolaMesh.position.set(DOME_X, 20.58, DOME_Z);
  group.add(cupolaMesh);

  // ============================================================================================
  // 3. STATIC ARCHITECTURAL & SCHOLAR FURNISHINGS COLLECTOR (Draw Calls #3..#8)
  // ============================================================================================
  const col = createCollector();

  // --- A) Curved Cream-Marble Perimeter Gallery, Carved Walnut/Bronze Degree Cornice & Arched Window Embrasures ---
  // Continuous inward-facing carved dark-walnut & gilded-bronze astronomical degree cornice band (Draw Call #16, zero glare!)
  const corniceCyl = new THREE.CylinderGeometry(5.26, 5.26, 0.44, 48, 1, true);
  const corniceMesh = new THREE.Mesh(corniceCyl, mats.degreeCornice);
  corniceMesh.name = 'Observatory_degreeCornice';
  corniceMesh.position.set(DOME_X, 20.38, DOME_Z);
  group.add(corniceMesh);
  // Continuous upper & lower sculpted gilded-bronze cornice molding rings + recessed walnut architrave lip
  col.addTorus('antiqueBrass', DOME_X, 20.59, DOME_Z, 5.21, 0.044, 3, 48, 0, Math.PI * 0.5);
  col.addTorus('antiqueBrass', DOME_X, 20.16, DOME_Z, 5.19, 0.040, 3, 48, 0, Math.PI * 0.5);
  col.addTorus('antiqueBrass', DOME_X, 20.52, DOME_Z, 5.24, 0.020, 3, 48, 0, Math.PI * 0.5);

  for (let i = 0; i < 16; i++) {
    const segA = (i + 0.5) / 16 * TAU;
    const ssa = Math.sin(segA);
    const sca = Math.cos(segA);
    // Low cream-marble perimeter floor curb (y = 17.24..17.44, strictly inside r = 5.58 drum glass!)
    col.addBox('creamMarble', DOME_X + ssa * 5.32, Y_FLOOR + 0.10, DOME_Z + sca * 5.32, 2.08, 0.20, 0.22, segA);
    // Recessed dark-walnut soffit lip bridging cornice to dome drum (strictly hollow inside r = 5.18!)
    col.addColored('furnishings', new THREE.BoxGeometry(2.08, 0.07, 0.16), 0x2c170c, makeMatrix(DOME_X + ssa * 5.28, 20.14, DOME_Z + sca * 5.28, segA));
    // Carved dark-walnut & bronze dentil corbel consoles rhythmically punctuating each pier & mid-bay
    const pierA = (i / 16) * TAU;
    const psa = Math.sin(pierA);
    const pca = Math.cos(pierA);
    col.addColored('furnishings', new THREE.BoxGeometry(0.24, 0.30, 0.14), 0x351c0e, makeMatrix(DOME_X + psa * 5.20, 20.38, DOME_Z + pca * 5.20, pierA));
    col.addBox('antiqueBrass', DOME_X + psa * 5.14, 20.38, DOME_Z + pca * 5.14, 0.14, 0.16, 0.06, pierA);
  }

  // Openwork gilded-brass perimeter balustrade rail across the 14 side/rear bays (leaves Grand South arch 100% open!)
  const balSpanStart = TAU / 16; // +22.5°
  const balSpanLen = TAU * (14 / 16); // 315° around E, N, W -> gap at [-22.5°, +22.5°] = dead South!
  const railGeo = new THREE.TorusGeometry(5.16, 0.028, 4, 42, balSpanLen);
  railGeo.rotateX(-Math.PI * 0.5);
  railGeo.rotateY(balSpanStart - Math.PI * 0.5);
  col.add('antiqueBrass', railGeo, makeMatrix(DOME_X, Y_FLOOR + 0.72, DOME_Z));
  const subRailGeo = new THREE.TorusGeometry(5.16, 0.018, 4, 42, balSpanLen);
  subRailGeo.rotateX(-Math.PI * 0.5);
  subRailGeo.rotateY(balSpanStart - Math.PI * 0.5);
  col.add('antiqueBrass', subRailGeo, makeMatrix(DOME_X, Y_FLOOR + 0.24, DOME_Z));

  // Slender turned gilded balusters along the 315° perimeter balustrade
  for (let b = 0; b <= 42; b++) {
    const a = balSpanStart + (b / 42) * balSpanLen;
    const bx = DOME_X + Math.sin(a) * 5.16;
    const bz = DOME_Z + Math.cos(a) * 5.16;
    const isEndNewel = b === 0 || b === 42;
    // Ordinary posts terminate inside both rails, so only the end newels need caps.
    col.addCyl('antiqueBrass', bx, Y_FLOOR + 0.48, bz, isEndNewel ? 0.036 : 0.015,
      isEndNewel ? 0.044 : 0.016, isEndNewel ? 0.52 : 0.48, isEndNewel ? 6 : 4, !isEndNewel);
    if (isEndNewel) {
      col.addSphere('antiqueBrass', bx, Y_FLOOR + 0.78, bz, 0.058, 0.068, 0.058, 6, 4);
    }
  }
  // Low sleek marble panoramic viewing sill along the South arch (y = 17.24..17.46 -> ZERO obstruction of Tree!)
  for (const sA of [-TAU / 32, TAU / 32]) {
    col.addBox('antiqueBrass', DOME_X + Math.sin(sA) * 5.24, Y_FLOOR + 0.21, DOME_Z + Math.cos(sA) * 5.24, 2.02, 0.035, 0.06, sA);
  }

  // 15 Interior Fluted Cream-Marble Pilasters, Gilded Capitals, Arched Window Embrasures & Warm Pier Sconces
  for (let i = 1; i < 16; i++) {
    const a = (i / 16) * TAU;
    const sa = Math.sin(a);
    const ca = Math.cos(a);
    // Inner cream-marble pilaster & plinth hugging each drum pier
    col.addBox('creamMarble', DOME_X + sa * 5.34, Y_FLOOR + 1.54, DOME_Z + ca * 5.34, 0.34, 2.74, 0.20, a);
    col.addBox('creamMarble', DOME_X + sa * 5.30, Y_FLOOR + 0.30, DOME_Z + ca * 5.30, 0.44, 0.26, 0.28, a);
    col.addBox('antiqueBrass', DOME_X + sa * 5.31, 20.04, DOME_Z + ca * 5.31, 0.44, 0.22, 0.26, a);
    col.addBox('antiqueBrass', DOME_X + sa * 5.30, Y_FLOOR + 0.45, DOME_Z + ca * 5.30, 0.42, 0.05, 0.26, a);

    // Warm interior brass sconce lamps on alternating piers (includes ±22.5° framing the South panorama!)
    if (i % 2 === 1) {
      const sx = DOME_X + sa * 5.14;
      const sz = DOME_Z + ca * 5.14;
      col.addBox('antiqueBrass', sx, 19.22, sz, 0.07, 0.26, 0.16, a);
      col.addCyl('antiqueBrass', DOME_X + sa * 5.05, 19.25, DOME_Z + ca * 5.05, 0.045, 0.028, 0.08, 6);
      col.addSphere('warmGlow', DOME_X + sa * 5.05, 19.37, DOME_Z + ca * 5.05, 0.085, 0.11, 0.085, 6, 4);
    }

    // Gilded interior arch moldings crowning the 14 side/rear windows
    if (i < 15) {
      const winA = a + TAU / 32;
      col.addTorus('antiqueBrass', DOME_X + Math.sin(winA) * 5.42, 19.30, DOME_Z + Math.cos(winA) * 5.42, 0.84, 0.042, 3, 8, winA, 0, 0, Math.PI);
    }
  }

  // 16 Interior Gilded Dome Cupola Ribs converging to the Radiant Golden Zenith Oculus Skylight (y = 25.32)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const sa = Math.sin(a);
    const ca = Math.cos(a);
    const pts = innerCupolaProfile.map(([r, py]) =>
      new THREE.Vector3(DOME_X + sa * (r - 0.03), 20.58 + py, DOME_Z + ca * (r - 0.03)),
    );
    col.add('antiqueBrass', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 7, 0.038, 3, false));
  }
  col.addTorus('antiqueBrass', DOME_X, 25.30, DOME_Z, 1.12, 0.075, 4, 20, 0, Math.PI * 0.5);
  col.addTorus('antiqueBrass', DOME_X, 25.28, DOME_Z, 0.52, 0.032, 3, 12, 0, Math.PI * 0.5);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    col.addBox('antiqueBrass', DOME_X, 25.29, DOME_Z, 0.04, 0.04, 2.18, a);
  }
  // Glowing golden zenith oculus skylight disc facing downward into the rotunda
  const oculusDisc = new THREE.CircleGeometry(1.12, 24);
  oculusDisc.rotateX(Math.PI * 0.5);
  col.add('warmGlow', oculusDisc, makeMatrix(DOME_X, 25.33, DOME_Z));

  // --- B) Royal Polished Lapis-Lazuli Marble & Gilded-Brass Orrery Pedestal at (0, Y_FLOOR, -43.6) ---
  // Rotate octagonal plinth/shaft/capital by PI/8 so the 4 cardinal flat faces align cleanly to N/S/E/W!
  const octYaw = Math.PI / 8;
  col.addCyl('lapisMarble', DOME_X, Y_FLOOR + 0.07, DOME_Z, 0.62, 0.68, 0.14, 8, false, octYaw);
  col.addCyl('antiqueBrass', DOME_X, Y_FLOOR + 0.16, DOME_Z, 0.58, 0.61, 0.04, 8, false, octYaw);
  col.addCyl('lapisMarble', DOME_X, Y_FLOOR + 0.45, DOME_Z, 0.44, 0.48, 0.54, 8, false, octYaw);
  col.addCyl('lapisMarble', DOME_X, Y_FLOOR + 0.77, DOME_Z, 0.60, 0.50, 0.11, 8, false, octYaw);
  col.addCyl('antiqueBrass', DOME_X, Y_FLOOR + 0.84, DOME_Z, 0.62, 0.62, 0.04, 16);
  // 8 vertical sculpted brass corner edge guards hugging the octagonal lapis shaft vertices
  for (let k = 0; k < 8; k++) {
    const a = (k + 0.5) * TAU / 8;
    const gx = DOME_X + Math.sin(a) * 0.462;
    const gz = DOME_Z + Math.cos(a) * 0.462;
    col.addBox('antiqueBrass', gx, Y_FLOOR + 0.45, gz, 0.032, 0.54, 0.032, a);
    col.addSphere('antiqueBrass', DOME_X + Math.sin(a) * 0.58, Y_FLOOR + 0.165, DOME_Z + Math.cos(a) * 0.58, 0.022, 0.022, 0.022, 6, 4);
  }
  // 4 gilded astronomical degree-dial plaques & inspection plates mounted flush on the 4 cardinal lapis faces
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU;
    const pm = makeMatrix(DOME_X + Math.sin(a) * 0.432, Y_FLOOR + 0.45, DOME_Z + Math.cos(a) * 0.432, a);
    col.add('antiqueBrass', new THREE.BoxGeometry(0.27, 0.34, 0.022), pm);
    col.addColored('furnishings', new THREE.BoxGeometry(0.22, 0.28, 0.028), 0x261b12, pm);
    // Engraved brass azimuth degree scale strip & corner rivets inside each plaque
    const strip = new THREE.BoxGeometry(0.18, 0.026, 0.034);
    strip.translate(0, 0.055, 0);
    col.add('antiqueBrass', strip, pm);
    const dialRing = new THREE.TorusGeometry(0.052, 0.008, 4, 12);
    dialRing.translate(0, -0.048, 0.015);
    col.add('antiqueBrass', dialRing, pm);
    for (const rx of [-0.095, 0.095]) {
      for (const ry of [-0.125, 0.125]) {
        const riv = new THREE.SphereGeometry(0.009, 5, 4);
        riv.translate(rx, ry, 0.014);
        col.add('antiqueBrass', riv, pm);
      }
    }
  }
  // Patinated antique-bronze clockwork drum, toothed gear collar & 4 Baroque scrolled support cradles beneath the Orrery
  col.addColored('furnishings', new THREE.CylinderGeometry(0.24, 0.30, 0.20, 16), 0x6b4724, makeMatrix(DOME_X, Y_FLOOR + 0.96, DOME_Z));
  col.addTorus('antiqueBrass', DOME_X, Y_FLOOR + 0.90, DOME_Z, 0.29, 0.016, 4, 18, 0, Math.PI * 0.5);
  col.addTorus('antiqueBrass', DOME_X, Y_FLOOR + 1.05, DOME_Z, 0.235, 0.015, 4, 18, 0, Math.PI * 0.5);
  col.addColored('furnishings', new THREE.CylinderGeometry(0.045, 0.065, 0.36, 10), 0x5c3c1e, makeMatrix(DOME_X, Y_FLOOR + 1.18, DOME_Z));
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + Math.PI * 0.25;
    const sa = Math.sin(a);
    const ca = Math.cos(a);
    const scrollPts = [
      new THREE.Vector3(DOME_X + sa * 0.46, Y_FLOOR + 0.86, DOME_Z + ca * 0.46),
      new THREE.Vector3(DOME_X + sa * 0.36, Y_FLOOR + 1.06, DOME_Z + ca * 0.36),
      new THREE.Vector3(DOME_X + sa * 0.18, Y_FLOOR + 1.18, DOME_Z + ca * 0.18),
    ];
    col.addColored('furnishings', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(scrollPts), 5, 0.023, 5, false), 0x6e4a26);
  }

  // The four antique-bronze scrolls seat into a stepped brass bearing below the rotating carriers.
  col.addCyl('antiqueBrass', DOME_X, Y_FLOOR + 1.175, DOME_Z, 0.195, 0.22, 0.052, 16);
  col.addTorus('antiqueBrass', DOME_X, Y_FLOOR + 1.20, DOME_Z, 0.184, 0.016, 4, 16, 0, Math.PI / 2);

  // --- C) Monumental Victorian Brass Refractor Telescope at (-3.10, Y_FLOOR, -41.65) ---
  //        Cleanly framed in the right third & aimed south-upward out the arched dome window toward the Tree Star & Sky!
  {
    const tx = -3.10;
    const tz = -41.65;
    const mountY = Y_FLOOR + 1.24; // 18.48m

    // 3 splayed mahogany tripod legs + brass feet + triangular brass spreader tray
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + 0.38;
      const topP = new THREE.Vector3(tx + Math.sin(a) * 0.12, mountY - 0.12, tz + Math.cos(a) * 0.12);
      const botP = new THREE.Vector3(tx + Math.sin(a) * 0.62, Y_FLOOR + 0.02, tz + Math.cos(a) * 0.62);
      const legDir = botP.clone().sub(topP);
      const legLen = legDir.length();
      const legMid = topP.clone().add(botP).multiplyScalar(0.5);
      const qLeg = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), legDir.normalize());
      const mLeg = new THREE.Matrix4().compose(legMid, qLeg, new THREE.Vector3(1, 1, 1));
      col.addColored('furnishings', new THREE.CylinderGeometry(0.036, 0.026, legLen, 6), 0x4b2412, mLeg);
      col.addCyl('antiqueBrass', botP.x, Y_FLOOR + 0.06, botP.z, 0.030, 0.036, 0.12, 6);
      // Horizontal brace to center brass column
      const brP = new THREE.Vector3(tx + Math.sin(a) * 0.36, Y_FLOOR + 0.54, tz + Math.cos(a) * 0.36);
      col.addBox('antiqueBrass', (tx + brP.x) * 0.5, Y_FLOOR + 0.54, (tz + brP.z) * 0.5, 0.024, 0.020, 0.36, a);
    }
    col.addCyl('antiqueBrass', tx, Y_FLOOR + 0.72, tz, 0.052, 0.060, 0.88, 10);
    col.addCyl('antiqueBrass', tx, Y_FLOOR + 0.54, tz, 0.18, 0.18, 0.032, 12);
    // Sculpted brass equatorial mount yoke, setting circles & polar counterweight
    col.addCyl('antiqueBrass', tx, mountY - 0.04, tz, 0.13, 0.14, 0.16, 12);
    col.addTorus('antiqueBrass', tx, mountY + 0.06, tz, 0.15, 0.022, 3, 12, 0.28, 0.32);

    // Optical tube assembly aimed +Z (South) rotated gently East (+0.16 rad) & elevated +13° (-0.23 rad around X)
    const scopeMat = makeMatrix(tx, mountY + 0.16, tz, 0.16, -0.23, 0);
    const addScope = (key, raw, hex = null) => {
      if (hex !== null) col.addColored(key, raw, hex, scopeMat);
      else col.add(key, raw, scopeMat);
    };
    // Main tapered gleaming brass optical tube (extends along local +Z toward objective, -Z toward eyepiece)
    const mainTube = new THREE.CylinderGeometry(0.105, 0.072, 1.82, 12);
    mainTube.rotateX(Math.PI * 0.5);
    mainTube.translate(0, 0, 0.16);
    addScope('antiqueBrass', mainTube);
    // Flared brass objective dew-shield & recessed sapphire optical lens at +Z front
    const dewShield = new THREE.CylinderGeometry(0.128, 0.110, 0.34, 12);
    dewShield.rotateX(Math.PI * 0.5);
    dewShield.translate(0, 0, 1.18);
    addScope('antiqueBrass', dewShield);
    const dewRim = new THREE.TorusGeometry(0.128, 0.015, 4, 12);
    dewRim.translate(0, 0, 1.35);
    addScope('antiqueBrass', dewRim);
    const lensGeo = new THREE.CircleGeometry(0.112, 16);
    lensGeo.translate(0, 0, 1.24);
    addScope('furnishings', lensGeo, 0x265ca8);
    // Reinforcing brass saddle rings & cradle bar
    for (const rz of [-0.36, 0.0, 0.42, 0.96]) {
      const ring = new THREE.TorusGeometry(0.098 + rz * 0.016, 0.014, 3, 10);
      ring.translate(0, 0, rz);
      addScope('antiqueBrass', ring);
    }
    // Parallel miniature brass finder scope atop twin V-brackets
    const finder = new THREE.CylinderGeometry(0.026, 0.022, 0.68, 6);
    finder.rotateX(Math.PI * 0.5);
    finder.translate(0.075, 0.145, 0.12);
    addScope('antiqueBrass', finder);
    for (const fz of [-0.08, 0.32]) {
      const br = new THREE.CylinderGeometry(0.009, 0.009, 0.09, 5);
      br.rotateZ(-0.45);
      br.translate(0.045, 0.11, fz);
      addScope('antiqueBrass', br);
    }
    // Stepped brass focuser drawtube, eyepiece cup & knurled focus wheels at -Z back
    const focuser = new THREE.CylinderGeometry(0.048, 0.036, 0.34, 8);
    focuser.rotateX(Math.PI * 0.5);
    focuser.translate(0, 0, -0.88);
    addScope('antiqueBrass', focuser);
    const eyeCup = new THREE.CylinderGeometry(0.030, 0.024, 0.10, 6);
    eyeCup.rotateX(Math.PI * 0.5);
    eyeCup.translate(0, 0, -1.08);
    addScope('furnishings', eyeCup, 0x1b1614);
    const wheelAxle = new THREE.CylinderGeometry(0.010, 0.010, 0.18, 6);
    wheelAxle.rotateZ(Math.PI * 0.5);
    wheelAxle.translate(0, -0.04, -0.84);
    addScope('antiqueBrass', wheelAxle);
    for (const sx of [-0.095, 0.095]) {
      const knob = new THREE.CylinderGeometry(0.030, 0.030, 0.018, 6);
      knob.rotateZ(Math.PI * 0.5);
      knob.translate(sx, -0.04, -0.84);
      addScope('antiqueBrass', knob);
    }
    // Equatorial counterweight shaft & brass cylindrical weights hanging opposite optical tube
    const cwRod = new THREE.CylinderGeometry(0.016, 0.016, 0.52, 6);
    cwRod.translate(0, -0.32, -0.04);
    addScope('antiqueBrass', cwRod);
    const cwWeight = new THREE.CylinderGeometry(0.072, 0.072, 0.14, 8);
    cwWeight.translate(0, -0.50, -0.04);
    addScope('antiqueBrass', cwWeight);
  }

  // --- D) Curved Walnut-and-Brass Scholar's Astronomer Desk, Star Atlas, Sextant & Green Glass Lamp ---
  //        Placed at (2.70, Y_FLOOR, -42.05) facing inward-northwest toward the Orrery & camera!
  const deskLampPos = new THREE.Vector3();
  const deskLampTarget = new THREE.Vector3();
  {
    const dx = 2.70;
    const dz = -42.05;
    const deskYaw = Math.atan2(-dx, DOME_Z - dz) - 0.18; // faces cleanly toward Orrery & camera!
    const deskMat = makeMatrix(dx, Y_FLOOR, dz, deskYaw);
    deskLampPos.set(-0.52, 1.18, -0.06).applyMatrix4(deskMat);
    deskLampTarget.set(-0.18, 0.80, 0.04).applyMatrix4(deskMat);
    const addDesk = (key, raw, hex = null) => {
      if (hex !== null) col.addColored(key, raw, hex, deskMat);
      else col.add(key, raw, deskMat);
    };

    const walnut = 0x582c16;
    const darkWalnut = 0x3b1c0d;
    const warmTrim = 0x743e21;

    // Carved desk tabletop (y = 0.76..0.82) + inlaid leather blotter pad
    const topGeo = new THREE.BoxGeometry(1.66, 0.065, 0.78);
    topGeo.translate(0, 0.79, 0);
    addDesk('furnishings', topGeo, walnut);
    const topRim = new THREE.BoxGeometry(1.70, 0.022, 0.82);
    topRim.translate(0, 0.76, 0);
    addDesk('antiqueBrass', topRim);
    const blotter = new THREE.BoxGeometry(0.92, 0.010, 0.52);
    blotter.translate(-0.04, 0.826, 0.02);
    addDesk('furnishings', blotter, 0x163828);

    // Twin carved walnut drawer pedestals & brass pulls + front modesty panel
    for (const s of [-1, 1]) {
      const ped = new THREE.BoxGeometry(0.42, 0.74, 0.68);
      ped.translate(s * 0.56, 0.38, 0);
      addDesk('furnishings', ped, walnut);
      const baseM = new THREE.BoxGeometry(0.46, 0.07, 0.72);
      baseM.translate(s * 0.56, 0.035, 0);
      addDesk('furnishings', baseM, darkWalnut);
      for (const dy of [0.18, 0.39, 0.60]) {
        const face = new THREE.BoxGeometry(0.36, 0.15, 0.02);
        face.translate(s * 0.56, dy, 0.345);
        addDesk('furnishings', face, warmTrim);
        const pull = new THREE.TorusGeometry(0.026, 0.007, 3, 6);
        pull.translate(s * 0.56, dy, 0.362);
        addDesk('antiqueBrass', pull);
      }
    }
    const apron = new THREE.BoxGeometry(0.76, 0.14, 0.64);
    apron.translate(0, 0.68, -0.02);
    addDesk('furnishings', apron, walnut);
    const backPanel = new THREE.BoxGeometry(0.76, 0.54, 0.05);
    backPanel.translate(0, 0.36, -0.30);
    addDesk('furnishings', backPanel, darkWalnut);

    // Turned walnut astronomer's stool with plush sapphire-velvet cushion tucked beside desk
    const stoolX = 0.05;
    const stoolZ = 0.62;
    const seatBase = new THREE.CylinderGeometry(0.24, 0.22, 0.05, 10);
    seatBase.translate(stoolX, 0.46, stoolZ);
    addDesk('furnishings', seatBase, darkWalnut);
    const cushion = new THREE.CylinderGeometry(0.23, 0.24, 0.075, 10);
    cushion.translate(stoolX, 0.52, stoolZ);
    addDesk('furnishings', cushion, 0x1a3874);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + Math.PI * 0.25;
      const leg = new THREE.CylinderGeometry(0.022, 0.016, 0.46, 6, 1, true);
      leg.translate(stoolX + Math.cos(a) * 0.16, 0.23, stoolZ + Math.sin(a) * 0.16);
      addDesk('furnishings', leg, walnut);
    }

    // Antique Brass Sextant resting on the right corner of desk
    const sextX = 0.52;
    const sextZ = 0.08;
    const sArc = new THREE.TorusGeometry(0.14, 0.011, 3, 6, Math.PI * 0.48);
    sArc.rotateX(Math.PI * 0.5);
    sArc.rotateY(-0.4);
    sArc.translate(sextX, 0.84, sextZ);
    addDesk('antiqueBrass', sArc);
    for (const ang of [-0.4, 0.35, 1.05]) {
      const arm = new THREE.BoxGeometry(0.14, 0.012, 0.016);
      arm.translate(0.07, 0, 0);
      arm.rotateY(ang);
      arm.translate(sextX, 0.84, sextZ);
      addDesk('antiqueBrass', arm);
    }

    // Stacked leather-bound astronomy tomes & rolled parchment star scrolls on desk right
    const books = [
      { x: 0.54, y: 0.845, z: -0.20, w: 0.26, h: 0.045, d: 0.19, ry: 0.18, hex: 0x7b1a2a },
      { x: 0.53, y: 0.888, z: -0.21, w: 0.23, h: 0.040, d: 0.17, ry: -0.14, hex: 0x1a345c },
    ];
    for (const bk of books) {
      const g = new THREE.BoxGeometry(bk.w, bk.h, bk.d);
      g.rotateY(bk.ry);
      g.translate(bk.x, bk.y, bk.z);
      addDesk('furnishings', g, bk.hex);
    }
    // Twin turned walnut-and-brass roller rods & brass paperweight anchoring the unrolled vintage star-chart scroll on desk right
    const scrX = 0.42;
    const scrZ = 0.20;
    const scrYaw = -0.22;
    const scrMat = makeMatrix(scrX, 0.832, scrZ, scrYaw).premultiply(deskMat);
    for (const sx of [-0.185, 0.185]) {
      const rodGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.28, 8);
      rodGeo.rotateX(Math.PI * 0.5);
      rodGeo.translate(sx, 0.012, 0);
      col.addColored('furnishings', rodGeo, darkWalnut, scrMat);
      for (const sz of [-0.15, 0.15]) {
        const cap = new THREE.SphereGeometry(0.017, 6, 4);
        cap.translate(sx, 0.012, sz);
        col.add('antiqueBrass', cap, scrMat);
      }
    }
    // Precision antique-brass astronomer's dividers (分规) resting open atop the chart edge & green blotter (0 extra calls!)
    const divMat = makeMatrix(0.24, 0.835, 0.25, 0.62).premultiply(deskMat);
    const hinge = new THREE.CylinderGeometry(0.018, 0.018, 0.014, 10);
    hinge.translate(0, 0.008, -0.09);
    col.add('antiqueBrass', hinge, divMat);
    for (const s of [-1, 1]) {
      const leg = new THREE.CylinderGeometry(0.003, 0.008, 0.22, 6);
      leg.rotateX(Math.PI * 0.5);
      leg.rotateY(s * 0.24);
      leg.translate(s * 0.028, 0.007, 0.015);
      col.add('antiqueBrass', leg, divMat);
    }
    const wingArc = new THREE.TorusGeometry(0.11, 0.0045, 4, 10, 0.56);
    wingArc.rotateX(Math.PI * 0.5);
    wingArc.rotateY(-0.28 + Math.PI * 0.5);
    wingArc.translate(0, 0.009, -0.09);
    col.add('antiqueBrass', wingArc, divMat);
    // Miniature brass inkwell & ivory goose-quill pen on front-left of desk
    const inkGeo = new THREE.CylinderGeometry(0.024, 0.032, 0.042, 8);
    inkGeo.translate(-0.46, 0.846, 0.18);
    addDesk('antiqueBrass', inkGeo);
    const quill = new THREE.ConeGeometry(0.012, 0.22, 5);
    quill.rotateX(Math.PI * 0.5);
    quill.rotateY(0.54);
    quill.translate(-0.34, 0.836, 0.24);
    addDesk('furnishings', quill, 0xf2e6cc);

    // Warm Glowing Emerald-Green Glass Victorian Banker's Observatory Lamp on desk left (-0.54, 0.82, -0.14)
    const lx = -0.54;
    const lz = -0.14;
    const lampBase = new THREE.CylinderGeometry(0.09, 0.115, 0.045, 12);
    lampBase.translate(lx, 0.842, lz);
    addDesk('antiqueBrass', lampBase);
    const lampStem = new THREE.CylinderGeometry(0.016, 0.022, 0.38, 8);
    lampStem.translate(lx, 1.04, lz);
    addDesk('antiqueBrass', lampStem);
    const lampArm = new THREE.TorusGeometry(0.08, 0.012, 3, 6, Math.PI);
    lampArm.rotateY(Math.PI * 0.5);
    lampArm.translate(lx, 1.22, lz + 0.04);
    addDesk('antiqueBrass', lampArm);
    // Iconic horizontal arched emerald-green glass banker's shade!
    const shadeGeo = new THREE.CylinderGeometry(0.085, 0.115, 0.28, 12, 1, true, -Math.PI * 0.12, Math.PI * 1.24);
    shadeGeo.rotateZ(Math.PI * 0.5);
    shadeGeo.rotateY(0.28);
    shadeGeo.translate(lx + 0.02, 1.23, lz + 0.08);
    col.add('emeraldLamp', shadeGeo, deskMat);
    const bulb = new THREE.SphereGeometry(0.036, 6, 4);
    bulb.translate(lx + 0.02, 1.19, lz + 0.08);
    addDesk('warmGlow', bulb);

    // Open Leather Book Cover under the Illuminated Star Atlas
    const cover = new THREE.BoxGeometry(0.56, 0.022, 0.34);
    cover.rotateX(0.08);
    cover.translate(-0.04, 0.842, 0.02);
    addDesk('furnishings', cover, 0x5c1822);

    // Open Illuminated Double-Page Star Atlas + Unrolled Vintage Celestial Star-Chart Scroll (merged into 1 Draw Call #6!)
    const atlasGeo = new THREE.PlaneGeometry(0.52, 0.30, 8, 1);
    const ap = atlasGeo.attributes.position;
    for (let i = 0; i < ap.count; i++) {
      const u = ap.getX(i) / 0.26; // -1..+1
      // Gentle arched open-book page curve!
      const arch = Math.sin(Math.abs(u) * Math.PI) * 0.024;
      ap.setZ(i, arch);
    }
    atlasGeo.computeVertexNormals();
    atlasGeo.rotateX(-Math.PI * 0.5 + 0.08);
    atlasGeo.translate(-0.04, 0.858, 0.02);
    atlasGeo.applyMatrix4(deskMat);

    // Unrolled vintage parchment celestial star-chart scroll with softly curled ends resting on desk right!
    const scrollChartGeo = new THREE.PlaneGeometry(0.36, 0.24, 10, 1);
    const sp = scrollChartGeo.attributes.position;
    const suv = scrollChartGeo.attributes.uv;
    for (let i = 0; i < sp.count; i++) {
      const u = sp.getX(i) / 0.18; // -1..+1
      const curl = Math.pow(Math.max(0, Math.abs(u) - 0.62) / 0.38, 2) * 0.022;
      sp.setZ(i, curl + 0.004 * Math.cos(u * Math.PI));
      // Map cleanly to the richly illustrated right star-hemisphere page of starAtlasTex
      suv.setXY(i, 0.52 + suv.getX(i) * 0.46, 0.05 + suv.getY(i) * 0.90);
    }
    scrollChartGeo.computeVertexNormals();
    scrollChartGeo.rotateX(-Math.PI * 0.5);
    scrollChartGeo.applyMatrix4(scrMat);

    const atlasMerged = mergeBucket([normalizeGeo(atlasGeo), normalizeGeo(scrollChartGeo)]);
    const atlasMesh = new THREE.Mesh(atlasMerged, mats.starAtlas);
    atlasMesh.name = 'Observatory_starAtlas';
    group.add(atlasMesh);
  }

  // --- E) Twin North-Flank Curved Astronomy Folio Map Chests (gives lush 360° richness!) ---
  for (const s of [-1, 1]) {
    const ca = Math.PI + s * 0.58; // NW & NE back piers
    const cx = DOME_X + Math.sin(ca) * 4.58;
    const cz = DOME_Z + Math.cos(ca) * 4.58;
    const cyaw = ca + Math.PI;
    const cm = makeMatrix(cx, Y_FLOOR, cz, cyaw);
    const chest = new THREE.BoxGeometry(1.26, 0.86, 0.48);
    chest.translate(0, 0.43, 0);
    col.addColored('furnishings', chest, 0x4f2614, cm);
    const cTop = new THREE.BoxGeometry(1.34, 0.06, 0.54);
    cTop.translate(0, 0.88, 0);
    col.add('creamMarble', cTop, cm);
    const trim = new THREE.BoxGeometry(1.28, 0.03, 0.50);
    trim.translate(0, 0.84, 0);
    col.add('antiqueBrass', trim, cm);
    // Brass celestial globe ornament & leather astronomy folios on chest top
    const glbStand = new THREE.CylinderGeometry(0.07, 0.09, 0.08, 10);
    glbStand.translate(-0.32 * s, 0.95, 0);
    col.add('antiqueBrass', glbStand, cm);
    const glb = new THREE.SphereGeometry(0.14, 8, 5);
    glb.translate(-0.32 * s, 1.12, 0);
    col.addColored('furnishings', glb, 0x1a3e78, cm);
    const glbRing = new THREE.TorusGeometry(0.165, 0.012, 3, 10);
    glbRing.translate(-0.32 * s, 1.12, 0);
    col.add('antiqueBrass', glbRing, cm);
    const folio = new THREE.BoxGeometry(0.32, 0.06, 0.24);
    folio.rotateY(0.22 * s);
    folio.translate(0.24 * s, 0.94, 0.02);
    col.addColored('furnishings', folio, s > 0 ? 0x7c1d2b : 0x1a4b38, cm);
  }

  // Merge static buckets (creamMarble, lapisMarble, antiqueBrass, furnishings, warmGlow, emeraldLamp + starAtlas above)
  for (const key of ['creamMarble', 'lapisMarble', 'antiqueBrass', 'furnishings', 'warmGlow', 'emeraldLamp']) {
    const merged = mergeBucket(col.buckets.get(key));
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mats[key]);
    mesh.name = `Observatory_${key}`;
    group.add(mesh);
  }

  // ============================================================================================
  // 4. CENTERPIECE: ANIMATED ANTIQUE-BRASS ROYAL CELESTIAL ORRERY (Draw Calls #9..#14)
  // ============================================================================================
  const orreryRoot = new THREE.Group();
  orreryRoot.name = 'Observatory_orreryRoot';
  orreryRoot.position.set(DOME_X, ORRERY_SUN_Y, DOME_Z);
  group.add(orreryRoot);

  // 4a) Glowing Champagne-Gold Sun Sphere + Sculpted Solar Corona Collar (Draw Call #9)
  {
    const sunGeos = [];
    sunGeos.push(normalizeGeo(new THREE.SphereGeometry(0.155, 12, 8)));
    const eq = new THREE.TorusGeometry(0.185, 0.012, 4, 16);
    eq.rotateX(Math.PI * 0.5);
    sunGeos.push(normalizeGeo(eq));
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      const ray = new THREE.ConeGeometry(0.018, 0.068, 4);
      ray.translate(0, 0.19, 0);
      ray.rotateZ(a);
      sunGeos.push(normalizeGeo(ray));
    }
    const sunMesh = new THREE.Mesh(mergeBucket(sunGeos), mats.orrerySun);
    sunMesh.name = 'Observatory_orrerySun';
    orreryRoot.add(sunMesh);
  }

  // 4b) Outer Precessing Inclined Gilded Brass Armillary Sphere & Zodiac Band (Draw Call #10)
  const orreryOuterRings = (() => {
    const geos = [];
    // Great brass meridian circle (r = 1.03m)
    geos.push(normalizeGeo(new THREE.TorusGeometry(1.03, 0.020, 4, 32)));
    // Orthogonal colure meridian ring (r = 0.99m)
    const colure = new THREE.TorusGeometry(0.99, 0.015, 4, 28);
    colure.rotateY(Math.PI * 0.5);
    geos.push(normalizeGeo(colure));
    // Inclined wide engraved ecliptic zodiac band (tilted 23.4°) + 12 gilded degree bosses
    const eclipticMat = makeMatrix(0, 0, 0, 0, Math.PI * 0.5 - 0.408, 0);
    const ecliptic = new THREE.TorusGeometry(1.01, 0.026, 4, 36);
    ecliptic.scale(1, 1, 0.45);
    ecliptic.applyMatrix4(eclipticMat);
    geos.push(normalizeGeo(ecliptic));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const boss = new THREE.IcosahedronGeometry(0.024, 0);
      boss.translate(Math.cos(a) * 1.02, Math.sin(a) * 1.02, 0);
      boss.applyMatrix4(eclipticMat);
      geos.push(normalizeGeo(boss));
    }
    // Five-degree divisions, with longer marks every 15° and 30°.
    // Ticks lap the inner rim and rotate with its axis.
    for (let i = 0; i < 72; i++) {
      const major = i % 6 === 0;
      const length = major ? 0.083 : i % 3 === 0 ? 0.058 : 0.034;
      const tick = new THREE.BoxGeometry(major ? 0.016 : 0.009, length, 0.018);
      tick.translate(0, 1.022 - length * 0.5, 0);
      tick.rotateZ(i * TAU / 72);
      geos.push(normalizeGeo(tick));
    }
    // Opposed flanged bearings on the tilted polar shaft. The boss and
    // retaining collars are part of the rotating meridian, not world props.
    for (const pole of [-1, 1]) {
      for (const [offset, radius, width] of [[0.987, 0.066, 0.022], [1.03, 0.047, 0.074],
        [1.072, 0.060, 0.016], [1.096, 0.032, 0.032]]) {
        const collar = new THREE.CylinderGeometry(radius, radius, width, 8);
        collar.translate(0, pole * offset, 0);
        collar.rotateZ(0.408);
        geos.push(normalizeGeo(collar));
      }
    }
    // Delicate polar axis rod & golden spear finials
    const axis = new THREE.CylinderGeometry(0.010, 0.010, 2.26, 6);
    axis.rotateZ(0.408);
    geos.push(normalizeGeo(axis));
    const spear = new THREE.ConeGeometry(0.028, 0.14, 6);
    spear.translate(0, 1.18, 0);
    spear.rotateZ(0.408);
    geos.push(normalizeGeo(spear));

    const mesh = new THREE.Mesh(mergeBucket(geos), mats.orreryBrass);
    mesh.name = 'Observatory_orreryOuterRings';
    orreryRoot.add(mesh);
    return mesh;
  })();

  // 4c) Counter-Orbiting Inner Gilded Brass Gimbal Meridian Rings (Draw Call #11)
  const orreryInnerRings = (() => {
    const geos = [];
    const ringSpecs = [
      { r: 0.78, tube: 0.014, segments: 28, rx: Math.PI * 0.5 + 0.34, rz: 0.18 },
      { r: 0.58, tube: 0.013, segments: 24, rx: Math.PI * 0.5 - 0.42, rz: -0.26 },
      { r: 0.38, tube: 0.011, segments: 20, rx: Math.PI * 0.5 + 0.24, rz: 0.48 },
    ];
    for (const sp of ringSpecs) {
      const g = new THREE.TorusGeometry(sp.r, sp.tube, 4, sp.segments);
      g.applyMatrix4(makeMatrix(0, 0, 0, 0, sp.rx, sp.rz));
      geos.push(normalizeGeo(g));
    }
    const mesh = new THREE.Mesh(mergeBucket(geos), mats.agedBronze);
    mesh.name = 'Observatory_orreryInnerRings';
    orreryRoot.add(mesh);
    return mesh;
  })();

  // 4d) 6 Independently Orbiting Jewel-Tone Planets + 2 Moons (InstancedMesh, Draw Call #12)
  //     + 6 Precision Radial Brass Carrier Arms (InstancedMesh, Draw Call #13)
  //     + Sculpted Tilted Gilded Saturn Ring (Draw Call #14)
  const PLANETS = [
    { name: 'mercury', r: 0.29, yOff: -0.08, inc: 0.12, omega: 1.18, phase: 0.40, size: 0.036, hex: 0xedf2ff }, // Pearl
    { name: 'venus',   r: 0.41, yOff: -0.05, inc: -0.09, omega: 0.84, phase: 1.95, size: 0.052, hex: 0xf4ae38 }, // Amber
    { name: 'earth',   r: 0.54, yOff: -0.01, inc: 0.08, omega: 0.62, phase: 3.55, size: 0.058, hex: 0x2674f2, moon: { r: 0.105, omega: 2.9, size: 0.021, hex: 0xf4f7ff } }, // Sapphire + Pearl Moon
    { name: 'mars',    r: 0.67, yOff: 0.03,  inc: -0.11, omega: 0.46, phase: 5.10, size: 0.048, hex: 0xdc2a46 }, // Ruby
    { name: 'jupiter', r: 0.80, yOff: 0.07,  inc: 0.07, omega: 0.32, phase: 0.95, size: 0.084, hex: 0xe49852, moon: { r: 0.138, omega: 2.2, size: 0.024, hex: 0xffe6b0 } }, // Rose-Gold + Moon
    { name: 'saturn',  r: 0.94, yOff: 0.11,  inc: -0.10, omega: 0.23, phase: 2.75, size: 0.072, hex: 0xe8cc76, ringed: true }, // Champagne Saturn
  ];

  // Planet carrier arm base geometry (unit horizontal rod along +X with tiny vertical riser pin at x = 1)
  const armBaseGeo = (() => {
    const rod = new THREE.BoxGeometry(1.0, 0.012, 0.012);
    rod.translate(0.5, 0, 0);
    const hub = new THREE.CylinderGeometry(0.032, 0.032, 0.028, 6);
    const pin = new THREE.CylinderGeometry(0.008, 0.008, 0.07, 6, 1, true);
    pin.translate(1.0, 0.035, 0);
    // Turned counterweight opposite each planet and a flanged pivot directly
    // under its pin. All six inherit the arm transform even during conjunction.
    const tail = new THREE.CylinderGeometry(0.009, 0.009, 0.43, 6, 1, true);
    tail.rotateZ(Math.PI / 2);
    tail.translate(-0.215, 0, 0);
    const parts = [rod, hub, pin, tail];
    // The flanges cover both ends of the counterweight barrel.
    for (const [x, radius, width, open] of [
      [-0.385, 0.032, 0.082, true],
      [-0.34, 0.038, 0.014, false],
      [-0.43, 0.038, 0.014, false],
    ]) {
      const weight = new THREE.CylinderGeometry(radius, radius, width, 8, 1, open);
      weight.rotateZ(Math.PI / 2);
      weight.translate(x, 0, 0);
      parts.push(weight);
    }
    const socket = new THREE.CylinderGeometry(0.021, 0.029, 0.024, 6);
    socket.translate(1.0, 0.005, 0);
    parts.push(socket);
    return mergeBucket(parts.map(part => normalizeGeo(part)));
  })();
  const orreryArms = new THREE.InstancedMesh(armBaseGeo, mats.agedBronze, PLANETS.length);
  orreryArms.name = 'Observatory_orreryArms';
  orreryRoot.add(orreryArms);

  // 8 jewel-tone faceted spheres (6 planets + 2 orbiting moons)
  const planetCount = PLANETS.length + 2;
  const planetGeo = new THREE.IcosahedronGeometry(1, 1);
  const orreryPlanets = new THREE.InstancedMesh(planetGeo, mats.orreryPlanets, planetCount);
  orreryPlanets.name = 'Observatory_orreryPlanets';
  const tmpCol = new THREE.Color();
  PLANETS.forEach((p, idx) => {
    orreryPlanets.setColorAt(idx, tmpCol.setHex(p.hex));
  });
  orreryPlanets.setColorAt(PLANETS.length, tmpCol.setHex(PLANETS[2].moon.hex));
  orreryPlanets.setColorAt(PLANETS.length + 1, tmpCol.setHex(PLANETS[4].moon.hex));
  orreryPlanets.instanceColor.needsUpdate = true;
  orreryRoot.add(orreryPlanets);

  // Sculpted tilted champagne-gold Saturn Ring riding with Saturn!
  const saturnRingGeo = new THREE.TorusGeometry(0.132, 0.022, 4, 16);
  saturnRingGeo.scale(1.0, 1.0, 0.24);
  const saturnRing = new THREE.Mesh(saturnRingGeo, mats.orreryBrass);
  saturnRing.name = 'Observatory_saturnRing';
  orreryRoot.add(saturnRing);

  // Clickable Invisible Hit Volume wrapping the Brass Orrery (userData.indoorProp = { room: 'observatory', kind: 'orrery' })
  const hitOrrery = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 1.18, 2.38, 14),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitOrrery.position.set(DOME_X, Y_FLOOR + 1.25, DOME_Z);
  hitOrrery.name = 'ObservatoryHit_orrery';
  hitOrrery.userData.indoorProp = { room: 'observatory', kind: 'orrery' };
  group.add(hitOrrery);

  // ============================================================================================
  // 5. SPIRALING SILVER-GOLD ZODIAC STARDUST STREAMS + AMBIENT MOTES (Draw Call #15)
  // ============================================================================================
  const stardustUniforms = {
    uTime: { value: 0 },
    uAlignAge: { value: -10 },
    uPixel: { value: 0.001 },
  };
  const stardustMesh = (() => {
    const rng = mulberry32(7731);
    const ambientCount = 85;
    const burstCount = 195;
    const total = ambientCount + burstCount;
    const pos = new Float32Array(total * 3);
    const colArr = new Float32Array(total * 3);
    const size = new Float32Array(total);
    const phase = new Float32Array(total);
    const mode = new Float32Array(total);

    for (let i = 0; i < ambientCount; i++) {
      const a = rng() * TAU;
      const rad = 0.8 + Math.sqrt(rng()) * 3.9;
      pos[i * 3] = DOME_X + Math.cos(a) * rad;
      pos[i * 3 + 1] = Y_FLOOR + 0.55 + rng() * 5.6;
      pos[i * 3 + 2] = DOME_Z + Math.sin(a) * rad;
      const gold = i % 3 !== 0;
      colArr[i * 3] = gold ? 1.0 : 0.84;
      colArr[i * 3 + 1] = gold ? 0.86 : 0.92;
      colArr[i * 3 + 2] = gold ? 0.54 : 1.0;
      size[i] = 0.048 + rng() * 0.042;
      phase[i] = rng();
      mode[i] = 0;
    }

    for (let j = 0; j < burstCount; j++) {
      const idx = ambientCount + j;
      pos[idx * 3] = DOME_X;
      pos[idx * 3 + 1] = ORRERY_SUN_Y - 0.18 + (j % 3) * 0.14;
      pos[idx * 3 + 2] = DOME_Z;
      const silver = j % 3 === 0;
      colArr[idx * 3] = silver ? 0.86 : 1.0;
      colArr[idx * 3 + 1] = silver ? 0.93 : 0.84;
      colArr[idx * 3 + 2] = silver ? 1.0 : 0.44;
      size[idx] = 0.075 + rng() * 0.068;
      phase[idx] = j / burstCount;
      mode[idx] = 1;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aMode', new THREE.BufferAttribute(mode, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: stardustUniforms,
      vertexShader: STARDUST_VERT,
      fragmentShader: STARDUST_FRAG,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.name = 'Observatory_stardust';
    pts.frustumCulled = false;
    group.add(pts);
    return pts;
  })();

  // ============================================================================================
  // 6. OBSERVATORY CINEMATOGRAPHY LIGHT RIG (1 PointLight + 2 SpotLights, ALL visible=false outside!)
  //    - observatoryLight: warm golden Orrery core pool (<= 1 PointLight budget!)
  //    - observatoryMoonSpot: cool moonlit arched-window gobo slanting across the inlaid zodiac floor
  //    - deskLampSpot: intimate emerald-gold banker's lamp pool on the Astronomer's Desk & Star Atlas
  // ============================================================================================
  const observatoryLight = new THREE.PointLight(0xffc978, 0, 12.0, 1.75);
  observatoryLight.position.set(DOME_X, Y_FLOOR + 1.92, DOME_Z);
  observatoryLight.name = 'Observatory_mainLight';
  observatoryLight.visible = false;
  group.add(observatoryLight);

  const moonArchCookieTex = createMoonArchCookieTex();
  const observatoryMoonSpot = new THREE.SpotLight(0x88baff, 0, 15.5, 0.46, 0.24, 1.12);
  observatoryMoonSpot.name = 'Observatory_moonWindowGobo';
  observatoryMoonSpot.castShadow = false;
  observatoryMoonSpot.map = moonArchCookieTex;
  observatoryMoonSpot.position.set(DOME_X - 4.75, Y_FLOOR + 3.55, DOME_Z + 3.95);
  observatoryMoonSpot.target.position.set(DOME_X + 0.75, Y_FLOOR, DOME_Z - 1.05);
  observatoryMoonSpot.visible = false;
  group.add(observatoryMoonSpot);
  group.add(observatoryMoonSpot.target);

  const deskLampSpot = new THREE.SpotLight(0xa0ee8c, 0, 3.6, 0.78, 0.76, 1.65);
  deskLampSpot.name = 'Observatory_deskLampPool';
  deskLampSpot.castShadow = false;
  deskLampSpot.position.copy(deskLampPos);
  deskLampSpot.target.position.copy(deskLampTarget);
  deskLampSpot.visible = false;
  group.add(deskLampSpot);
  group.add(deskLampSpot.target);

  // ============================================================================================
  // 7. CIRCULAR WALK BOUNDS, INTERACTIVE CELESTIAL ALIGNMENT & PER-FRAME UPDATE
  // ============================================================================================
  const pickables = [hitOrrery];
  const state = {
    time: 0,
    obsMix: 0,
    wasActive: false,
    alignStart: -20,
    extraSpin: 0,
  };

  // Scratch objects for zero-GC InstancedMesh updates
  const m4 = new THREE.Matrix4();
  const posV = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const eul = new THREE.Euler();
  const scl = new THREE.Vector3();
  const earthPos = new THREE.Vector3();
  const jupPos = new THREE.Vector3();

  function shortestAngleDiff(from, to) {
    let d = (to - from) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
  }

  function clampPos(pos) {
    if (!pos) return pos;
    pos.y = clamp(pos.y, Y_FLOOR + 1.25, Y_FLOOR + 3.35);
    const dx = pos.x - DOME_X;
    const dz = pos.z - DOME_Z;
    const r = Math.hypot(dx, dz);
    if (r > WALK_MAX_R) {
      const s = WALK_MAX_R / r;
      pos.x = DOME_X + dx * s;
      pos.z = DOME_Z + dz * s;
    } else if (r < ORRERY_KEEP_R) {
      if (r > 1e-4) {
        const s = ORRERY_KEEP_R / r;
        pos.x = DOME_X + dx * s;
        pos.z = DOME_Z + dz * s;
      } else {
        pos.x = DOME_X;
        pos.z = DOME_Z - ORRERY_KEEP_R;
      }
    }
    return pos;
  }

  function triggerProp(propInfo, t) {
    const now = Number.isFinite(t) ? t : state.time;
    const kind = typeof propInfo === 'string' ? propInfo : (propInfo?.kind || 'orrery');
    if (kind === 'orrery' || !propInfo) {
      state.alignStart = now;
    }
  }

  function update(t, dt, activeRoomId, cur, pixel) {
    const time = Number.isFinite(t) ? t : state.time;
    const step = clamp(Number.isFinite(dt) ? dt : 0.016, 0, 0.05);
    const px = Number.isFinite(pixel) && pixel > 0 ? pixel : 0.001;
    state.time = time;

    const isObs = activeRoomId === 'observatory';
    if (isObs && !state.wasActive) {
      state.obsMix = 1.0;
    } else {
      state.obsMix = damp(state.obsMix, isObs ? 1 : 0, isObs ? 8.0 : 5.0, step);
    }
    state.wasActive = isObs;

    // 5-second Celestial Alignment choreography envelope (continuous, zero jump!)
    const age = time - state.alignStart;
    const alignActive = age >= 0 && age < 5.4;
    const alignGlow = alignActive
      ? smooth(0.0, 0.65, age) * (1 - smooth(3.85, 5.25, age))
      : 0;
    const alignPull = alignActive
      ? smooth(0.25, 1.35, age) * (1 - smooth(3.65, 5.10, age))
      : 0;

    // Smooth clockwork spin integration
    state.extraSpin += step * alignGlow * 1.95;
    const orbitClock = time + state.extraSpin;

    // Precessing brass armillary outer rings & counter-rotating inner meridian gimbal rings
    orreryOuterRings.rotation.y = orbitClock * 0.14;
    orreryOuterRings.rotation.z = 0.06 * Math.sin(time * 0.35);
    orreryInnerRings.rotation.y = -orbitClock * 0.28;
    orreryInnerRings.rotation.x = 0.22 * Math.sin(time * 0.42 + 0.8);

    // Subtle champagne-gold radiance pulse on Sun, brass rings, emerald lamp & single PointLight
    const wg = cur && typeof cur.windowGain === 'number' ? clamp(cur.windowGain, 0.6, 1.25) : 1.0;
    const pulse = 0.94 + 0.06 * Math.sin(time * 2.1);
    mats.orrerySun.emissiveIntensity = (1.02 * pulse + 0.62 * alignGlow) * wg;
    mats.orreryBrass.emissiveIntensity = 0.28 + 0.42 * alignGlow;
    mats.orreryPlanets.emissiveIntensity = 0.34 + 0.42 * alignGlow;
    mats.lapisCupola.emissiveIntensity = mix(0.56, 0.72, state.obsMix) + 0.20 * alignGlow;
    mats.warmGlow.emissiveIntensity = mix(0.56, 0.62, state.obsMix) * wg;
    mats.emeraldLamp.emissiveIntensity = mix(0.60, 0.92, state.obsMix);
    // Strictly 0 GPU light cost outdoors!
    observatoryLight.visible = isObs;
    observatoryMoonSpot.visible = isObs;
    deskLampSpot.visible = isObs;
    if (isObs) {
      observatoryLight.intensity = 6.8 * state.obsMix * wg * (1 + 0.28 * alignGlow);
      observatoryMoonSpot.intensity = 62.0 * 0.82 * state.obsMix * wg;
      deskLampSpot.intensity = 6.6 * state.obsMix * wg;
    } else {
      observatoryLight.intensity = 0;
      observatoryMoonSpot.intensity = 0;
      deskLampSpot.intensity = 0;
    }

    // Update all 6 planets, 6 radial brass clockwork arms, 2 moons & Saturn's ring!
    const conjunctionAngle = 0.22 + (alignActive ? age * 0.58 : 0);
    for (let i = 0; i < PLANETS.length; i++) {
      const p = PLANETS[i];
      const naturalAng = p.phase + orbitClock * p.omega;
      const ang = naturalAng + shortestAngleDiff(naturalAng, conjunctionAngle) * alignPull;
      const tilt = p.inc * (1 - 0.85 * alignPull);
      const pxL = Math.cos(ang) * p.r;
      const pzL = Math.sin(ang) * p.r;
      const pyL = p.yOff * (1 - 0.82 * alignPull) + Math.sin(ang) * p.r * tilt;

      // Radial brass clockwork carrier arm extending from Sun hub to planet
      posV.set(0, pyL - 0.045, 0);
      eul.set(0, -ang, 0);
      quat.setFromEuler(eul);
      scl.set(p.r, 1, 1);
      m4.compose(posV, quat, scl);
      orreryArms.setMatrixAt(i, m4);

      // Faceted jewel-tone planet sphere
      posV.set(pxL, pyL, pzL);
      eul.set(0.25, time * (0.6 + i * 0.15), 0.15);
      quat.setFromEuler(eul);
      scl.setScalar(p.size * (1 + 0.10 * alignGlow));
      m4.compose(posV, quat, scl);
      orreryPlanets.setMatrixAt(i, m4);

      if (i === 2) earthPos.set(pxL, pyL, pzL);
      if (i === 4) jupPos.set(pxL, pyL, pzL);
      if (p.ringed) {
        saturnRing.position.set(pxL, pyL, pzL);
        saturnRing.rotation.set(Math.PI * 0.5 - 0.45, ang * 0.4, 0.24);
      }
    }

    // 2 tiny orbiting pearl moons (Earth Moon & Jupiter Europa)
    const moonSpecs = [
      { host: earthPos, m: PLANETS[2].moon, slot: PLANETS.length, phase: 0.4 },
      { host: jupPos, m: PLANETS[4].moon, slot: PLANETS.length + 1, phase: 2.1 },
    ];
    for (const ms of moonSpecs) {
      const ma = ms.phase + orbitClock * ms.m.omega;
      posV.set(
        ms.host.x + Math.cos(ma) * ms.m.r,
        ms.host.y + Math.sin(ma * 1.1) * 0.024,
        ms.host.z + Math.sin(ma) * ms.m.r,
      );
      quat.identity();
      scl.setScalar(ms.m.size);
      m4.compose(posV, quat, scl);
      orreryPlanets.setMatrixAt(ms.slot, m4);
    }

    orreryArms.instanceMatrix.needsUpdate = true;
    orreryPlanets.instanceMatrix.needsUpdate = true;

    stardustUniforms.uTime.value = time;
    stardustUniforms.uAlignAge.value = alignActive ? age : -10;
    stardustUniforms.uPixel.value = px;
    stardustMesh.visible = state.obsMix > 0.02 || alignActive;
  }

  function setActiveRoom(roomId) {
    const on = roomId === 'observatory';
    observatoryLight.visible = on;
    observatoryMoonSpot.visible = on;
    deskLampSpot.visible = on;
    if (!on) {
      observatoryLight.intensity = 0;
      observatoryMoonSpot.intensity = 0;
      deskLampSpot.intensity = 0;
    }
  }

  // Initialize initial frame transforms so static renders at t = 0 look immediately sculpted (lights culled outdoors)!
  update(0, 0.016, null, null, 0.001);

  return {
    group,
    room: OBSERVATORY_ROOM,
    pickables,
    clampPos,
    triggerProp,
    setActiveRoom,
    update,
    lights: { observatoryLight, observatoryMoonSpot, deskLampSpot },
  };
}
