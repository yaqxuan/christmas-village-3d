// Monumental Royal Palace Exterior Details for the Imperial Winter Palace Cour d'Honneur.
// Features:
//  1. Animated Prague-Style 24-Hour Royal Astronomical Clock & Twin Golden Mechanical Herald
//     Trumpeters mounted cleanly (+0.08m proud) over the Main Palace portico pediment clock,
//     with orbiting eccentric gilded ecliptic ring, rotating Sun & crescent Moon arms, clickable
//     hit sphere (userData.palaceClock = true), and 4.5s musical-chime stardust fanfare rings.
//  2. 12 Vertex-Shader Fluttering Crimson-and-Gold Imperial Heraldic Swallowtail Silk Banners
//     hanging from sculpted antique-brass finials along the NW & NE Curved Colonnades and Main
//     Palace flanks (analytical displaced normals, fog-integrated, zero column clipping).
//  3. 6 Sculpted Classical White-Marble Winged Winter Angel Statues atop fluted cream-limestone
//     plinths with golden laurel crowns & softly glowing frosted crystal winter stars at 6
//     mathematically verified clear terrace positions (>= 2.6m clear of all landmarks & tour.js).
// Strict draw-call budget: <= 14 main draw calls (12 idle, 13 during angel resonance, 14 during chime+resonance) + 1 reflection proxy.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FOG, fogUniforms, MOON_DIR } from './env.js';
import { GLSL_COMMON, I, clamp, damp, mix, mulberry32, smooth } from './util.js';

const TAU = Math.PI * 2;

// Exact Main Palace portico clock coordinates verified from src/palace.js (portZ = -32.35,
// pediment tympanum front = -31.95, existing clock face = -31.90). Offset +0.08m proud => -31.82.
const PORT_Z = -32.35;
const CLOCK_CENTER = [0, 10.90, PORT_Z + 0.53]; // (0, 10.90, -31.82)
const CHIME_DURATION = 4.5;
const ANGEL_RESONANCE_DURATION = 5.2;
let activeAngelResonanceFn = null;

export function triggerAngelResonance(t) {
  if (activeAngelResonanceFn) activeAngelResonanceFn(t);
}

// 6 mathematically verified clear architectural terrace spots (>= 2.7m edge-to-edge clear of
// tour.js spline incl. v5 bridge arrival sweep, Kiosks, Chapel, Carousel, Ferris Wheel, Pyramid,
// Parterre Gardens, Ice Swan, Sleigh, Sentinels, Urns, South Balustrade, Frozen Moat, Bridge
// pedestals, and all 3 Palace Portals — with ZERO Hero-camera edge cropping!).
export const ANGEL_STATUE_SPOTS = [
  { name: 'Forecourt South-West Angel', x: -14.5, z: 29.2, yaw: 0.85 },
  { name: 'Forecourt South-East Angel', x: 14.5, z: 29.2, yaw: -0.85 },
  { name: 'NW Colonnade North Angel', x: -19.8, z: -31.6, yaw: 0.42 },
  { name: 'NE Colonnade North Angel', x: 19.8, z: -31.6, yaw: -0.42 },
  { name: 'NW Colonnade South Angel', x: -33.2, z: -16.8, yaw: 1.06 },
  { name: 'NE Colonnade South Angel', x: 33.2, z: -16.8, yaw: -1.06 },
];

// ---------------------------------------------------------------- geometry helpers
function makeMatrix(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  return m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
}

function normalizeGeo(rawGeo, { keepColors = false, keepArmMask = false } = {}) {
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
    if (
      key !== 'position' &&
      key !== 'normal' &&
      key !== 'uv' &&
      !(keepColors && key === 'color') &&
      !(keepArmMask && key === 'aArmMask')
    ) {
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

function setArmMask(geo, val) {
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count);
  arr.fill(val);
  geo.setAttribute('aArmMask', new THREE.BufferAttribute(arr, 1));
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

function mergeBucket(geos) {
  if (!geos.length) return null;
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged;
}

// ---------------------------------------------------------------- procedural CanvasTextures (100% offline)
function makeFallbackTex(rgba) {
  const dt = new THREE.DataTexture(new Uint8Array(rgba), 1, 1, THREE.RGBAFormat);
  dt.colorSpace = THREE.SRGBColorSpace;
  dt.needsUpdate = true;
  return dt;
}

// 512x512 Prague-style 24-Hour Royal Astronomical Zodiac Dial texture
function createAstronomicalDialTexture() {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!canvas) return makeFallbackTex([22, 46, 112, 255]);
  const S = 512;
  const C = S * 0.5;
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackTex([22, 46, 112, 255]);

  // 1) Deep Royal Lapis-Blue Enamel Radial Base
  const bg = ctx.createRadialGradient(C, C, 18, C, C, 254);
  bg.addColorStop(0.0, '#1c3e82');
  bg.addColorStop(0.42, '#112a63');
  bg.addColorStop(0.74, '#0c1f4e');
  bg.addColorStop(0.92, '#081436');
  bg.addColorStop(1.0, '#050c24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Subtle Orloj astronomical twilight / golden daylight horizon arcs in the inner astrolabe plate
  ctx.save();
  ctx.beginPath();
  ctx.arc(C, C, 184, 0, TAU);
  ctx.clip();
  // Upper golden-azure daylight dome & lower midnight astronomical zone
  const skyGrad = ctx.createLinearGradient(0, C - 184, 0, C + 184);
  skyGrad.addColorStop(0.0, 'rgba(62, 118, 198, 0.42)');
  skyGrad.addColorStop(0.44, 'rgba(218, 162, 74, 0.24)');
  skyGrad.addColorStop(0.62, 'rgba(24, 48, 108, 0.35)');
  skyGrad.addColorStop(1.0, 'rgba(5, 11, 30, 0.72)');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, S, S);

  // Offset twilight horizon circle (classic Prague Orloj astrolabe geometry)
  ctx.strokeStyle = 'rgba(232, 190, 102, 0.72)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(C, C + 44, 146, 0, TAU);
  ctx.stroke();

  // Subtle midnight celestial starfield specks inside enamel
  const rng = mulberry32(4109);
  for (let i = 0; i < 64; i++) {
    const a = rng() * TAU;
    const rr = 38 + rng() * 140;
    const sx = C + Math.cos(a) * rr;
    const sy = C + Math.sin(a) * rr;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 232, 168, 0.85)' : 'rgba(186, 218, 255, 0.65)';
    ctx.beginPath();
    ctx.arc(sx, sy, i % 5 === 0 ? 2.1 : 1.25, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // 2) Outer Gilded Chapter Ring & Concentric Astronomical Rings (Tropic of Capricorn, Equator, Cancer)
  const rings = [
    { r: 248, w: 6.0, col: '#f0cb78' },
    { r: 240, w: 2.2, col: '#9e7229' },
    { r: 194, w: 4.0, col: '#e8bf68' },
    { r: 186, w: 1.8, col: '#a87c32' },
    { r: 146, w: 2.8, col: '#dfba6a' },
    { r: 102, w: 2.2, col: '#d4ab58' },
    { r: 58, w: 2.0, col: '#c99c46' },
  ];
  for (const rg of rings) {
    ctx.strokeStyle = rg.col;
    ctx.lineWidth = rg.w;
    ctx.beginPath();
    ctx.arc(C, C, rg.r, 0, TAU);
    ctx.stroke();
  }

  // 3) 12 Gilded Zodiac Wedge Divisions + Stylized Constellation / Zodiac Star Emblems
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU - Math.PI / 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    ctx.strokeStyle = 'rgba(238, 198, 108, 0.85)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(C + ca * 58, C + sa * 58);
    ctx.lineTo(C + ca * 194, C + sa * 194);
    ctx.stroke();

    // Subtle alternating gilded enamel wedge highlight
    const aMid = a + Math.PI / 12;
    ctx.save();
    ctx.translate(C + Math.cos(aMid) * 168, C + Math.sin(aMid) * 168);
    ctx.rotate(aMid + Math.PI / 2);
    // Crisp 4-point celestial zodiac star emblem + curved brass flourish
    ctx.fillStyle = '#f5d586';
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const ka = (k / 8) * TAU;
      const kr = k % 2 === 0 ? 10.5 : 3.6;
      const px = Math.cos(ka) * kr;
      const py = Math.sin(ka) * kr;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d9ae55';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 14, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.stroke();
    ctx.restore();
  }

  // 4) Outer 24-Hour Gothic Roman Numeral Ring (I .. XXIV) & Fine Degree Ticks
  const romans24 = [
    'XXIV', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI',
    'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'XXII', 'XXIII',
  ];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU - Math.PI / 2;
    const major = i % 3 === 0;
    const r0 = major ? 194 : 198;
    const r1 = major ? 205 : 202;
    ctx.strokeStyle = major ? '#f3cf7c' : 'rgba(220, 182, 98, 0.55)';
    ctx.lineWidth = major ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(C + Math.cos(a) * r0, C + Math.sin(a) * r0);
    ctx.lineTo(C + Math.cos(a) * r1, C + Math.sin(a) * r1);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU - Math.PI / 2;
    const isCardinal = i % 6 === 0;
    ctx.save();
    ctx.translate(C + Math.cos(a) * 220, C + Math.sin(a) * 220);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = isCardinal ? '#ffebb8' : '#e6be6c';
    ctx.font = isCardinal
      ? '700 18px Georgia, "Times New Roman", serif'
      : '600 14px Georgia, "Times New Roman", serif';
    ctx.fillText(romans24[i], 0, 0, 34);
    ctx.restore();
  }

  // 5) Central Gilded Royal Astrolabe Earth & Sunburst Medallion
  const coreG = ctx.createRadialGradient(C, C, 4, C, C, 56);
  coreG.addColorStop(0.0, '#ffe8ad');
  coreG.addColorStop(0.52, '#d5a448');
  coreG.addColorStop(0.72, '#163578');
  coreG.addColorStop(1.0, '#0d2254');
  ctx.fillStyle = coreG;
  ctx.beginPath();
  ctx.arc(C, C, 56, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = '#f2cc78';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(C, C, 32, 0, TAU);
  ctx.stroke();
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU;
    ctx.beginPath();
    ctx.moveTo(C + Math.cos(a) * 16, C + Math.sin(a) * 16);
    ctx.lineTo(C + Math.cos(a) * (k % 2 === 0 ? 48 : 38), C + Math.sin(a) * (k % 2 === 0 ? 48 : 38));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// 256x512 Velvet Burgundy & Antique Champagne-Gold Imperial Heraldic Banner Texture
function createHeraldicBannerTexture() {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!canvas) return makeFallbackTex([122, 14, 34, 255]);
  const W = 256;
  const H = 512;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackTex([122, 14, 34, 255]);

  // 1) Deep Velvet Imperial Burgundy Ground (#7a0e22 core with rich edge vignette)
  const bg = ctx.createLinearGradient(0, 0, W, 0);
  bg.addColorStop(0.0, '#4f0715');
  bg.addColorStop(0.18, '#7a0e22');
  bg.addColorStop(0.50, '#8d1329');
  bg.addColorStop(0.82, '#7a0e22');
  bg.addColorStop(1.0, '#4f0715');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle vertical silk sheen & royal brocade lattice
  ctx.strokeStyle = 'rgba(218, 174, 88, 0.08)';
  ctx.lineWidth = 1;
  for (let y = -W; y < H + W; y += 26) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y + W);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(W, y);
    ctx.lineTo(0, y + W);
    ctx.stroke();
  }

  // 2) Top Gilded Rod Sleeve Band
  const topGrad = ctx.createLinearGradient(0, 0, 0, 34);
  topGrad.addColorStop(0, '#c2923c');
  topGrad.addColorStop(0.5, '#f2d385');
  topGrad.addColorStop(1, '#9e7026');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, W, 24);
  ctx.fillStyle = '#530917';
  ctx.fillRect(0, 24, W, 6);
  ctx.fillStyle = '#e5be6a';
  ctx.fillRect(0, 30, W, 4);

  // 3) Double Antique Champagne-Gold Heraldic Frame Border + Swallowtail Chevron Trim
  // Note: geometry maps uv.y=1 at top (canvas y=0) and uv.y=0 at swallowtail bottom tips (canvas y=H).
  // The bottom V-notch vertex is cleanly shaped in geometry along uv.y=0, so painting gold fringe
  // along the bottom band follows the curved swallowtail contour seamlessly!
  ctx.strokeStyle = '#ebd088';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 38, W - 28, H - 54);
  ctx.strokeStyle = '#a87a2e';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(24, 48, W - 48, H - 74);

  // Bottom golden braided fringe & embroidered V-accent along the lower hem
  const botGrad = ctx.createLinearGradient(0, H - 36, 0, H);
  botGrad.addColorStop(0, '#a87a2e');
  botGrad.addColorStop(0.35, '#f2d385');
  botGrad.addColorStop(1, '#c89942');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, H - 22, W, 22);
  ctx.strokeStyle = '#6b4714';
  ctx.lineWidth = 1.5;
  for (let fx = 6; fx < W; fx += 8) {
    ctx.beginPath();
    ctx.moveTo(fx, H - 18);
    ctx.lineTo(fx, H);
    ctx.stroke();
  }

  // Corner antique-gold fleur-de-lis medallions inside the frame
  ctx.fillStyle = '#f0cf80';
  for (const [cx, cy] of [[42, 68], [W - 42, 68], [42, H - 56], [W - 42, H - 56]]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 12);
    ctx.lineTo(cx + 8, cy);
    ctx.lineTo(cx, cy + 12);
    ctx.lineTo(cx - 8, cy);
    ctx.closePath();
    ctx.fill();
  }

  // 4) Central Imperial Snowflake-Crown Motif (Hero Emblem)
  const mx = W * 0.5;
  const starY = 248;

  // Regal Baroque Imperial Crown perched above the Snowflake Crest
  ctx.save();
  ctx.translate(mx, 136);
  // Crown base band
  ctx.fillStyle = '#f2d384';
  ctx.strokeStyle = '#8f631d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-42, 8, 84, 15, 4);
  ctx.fill();
  ctx.stroke();
  // Arched imperial crown mitre lobes & velvet lining
  ctx.fillStyle = '#a3162b';
  ctx.beginPath();
  ctx.arc(-18, 4, 20, Math.PI, 0);
  ctx.arc(18, 4, 20, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = '#f2d384';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-38, 8);
  ctx.quadraticCurveTo(-44, -22, -16, -24);
  ctx.quadraticCurveTo(0, -25, 0, -10);
  ctx.quadraticCurveTo(0, -25, 16, -24);
  ctx.quadraticCurveTo(44, -22, 38, 8);
  ctx.stroke();
  // Central vertical imperial arch + cross-orb finial
  ctx.beginPath();
  ctx.moveTo(0, 8);
  ctx.lineTo(0, -34);
  ctx.stroke();
  ctx.fillStyle = '#ffe9ad';
  ctx.beginPath();
  ctx.arc(0, -36, 7, 0, TAU);
  ctx.fill();
  ctx.fillRect(-2, -50, 4, 14);
  ctx.fillRect(-7, -46, 14, 3.5);
  // Crown pearls
  for (let px = -30; px <= 30; px += 15) {
    ctx.beginPath();
    ctx.arc(px, 15.5, 3, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Ornate Gilded Oval Heraldic Wreath Ring enclosing the Imperial Winter Snowflake
  ctx.strokeStyle = '#e8c26d';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(mx, starY, 72, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(244, 212, 134, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(mx, starY, 80, 0, TAU);
  ctx.stroke();

  // Crisp 8-Pointed Crystalline Imperial Snowflake Star
  ctx.save();
  ctx.translate(mx, starY);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const isMain = i % 2 === 0;
    const len = isMain ? 62 : 46;
    ctx.save();
    ctx.rotate(a);
    ctx.strokeStyle = '#fae09e';
    ctx.lineWidth = isMain ? 4.5 : 3.0;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -len);
    ctx.stroke();
    // Delicate crystalline chevron barbs along each ray
    const b1 = len * 0.52;
    const b2 = len * 0.76;
    const bw = isMain ? 14 : 10;
    ctx.lineWidth = isMain ? 2.6 : 2.0;
    ctx.beginPath();
    ctx.moveTo(-bw, -b1 - 9);
    ctx.lineTo(0, -b1);
    ctx.lineTo(bw, -b1 - 9);
    ctx.moveTo(-bw * 0.65, -b2 - 7);
    ctx.lineTo(0, -b2);
    ctx.lineTo(bw * 0.65, -b2 - 7);
    ctx.stroke();
    // Diamond crystalline tip
    ctx.fillStyle = '#fff0be';
    ctx.beginPath();
    ctx.moveTo(0, -len - 7);
    ctx.lineTo(4.5, -len);
    ctx.lineTo(0, -len + 5);
    ctx.lineTo(-4.5, -len);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Central gilded snowflake boss
  ctx.fillStyle = '#ffe9ad';
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#7a0e22';
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Lower Gilded Laurel Flourish & Imperial Star Pendant below crest
  ctx.strokeStyle = '#e5be6a';
  ctx.lineWidth = 3;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(mx, 360);
    ctx.quadraticCurveTo(mx + s * 46, 355, mx + s * 62, 326);
    ctx.stroke();
    for (let k = 0; k < 4; k++) {
      const lx = mx + s * (18 + k * 13);
      const ly = 356 - k * 7;
      ctx.fillStyle = '#f2d384';
      ctx.beginPath();
      ctx.ellipse(lx, ly - 5, 4.5, 8.5, s * (0.4 + k * 0.14), 0, TAU);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#ffe7a6';
  ctx.beginPath();
  ctx.moveTo(mx, 372);
  ctx.lineTo(mx + 10, 396);
  ctx.lineTo(mx, 420);
  ctx.lineTo(mx - 10, 396);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------- Part 1: Prague Astronomical Clock & Heralds
function buildAstronomicalClockAndHeralds(group, pickables, reflectionGeos) {
  const [cx, cy, cz] = CLOCK_CENTER;
  const clockGroup = new THREE.Group();
  clockGroup.name = 'PalaceAstronomicalClock';
  clockGroup.position.set(cx, cy, cz);
  group.add(clockGroup);

  const dialTex = createAstronomicalDialTexture();

  // 1) 24-Hour Celestial Zodiac Dial Face (Draw Call #1)
  const dialMat = new THREE.MeshStandardMaterial({
    map: dialTex,
    emissiveMap: dialTex,
    emissive: new THREE.Color(0xffe3a6),
    emissiveIntensity: 0.72,
    roughness: 0.36,
    metalness: 0.24,
    envMapIntensity: 1.15,
  });
  const dialMesh = new THREE.Mesh(new THREE.CircleGeometry(1.04, 44), dialMat);
  dialMesh.name = 'PalaceClock_dial';
  dialMesh.position.set(0, 0, 0);
  clockGroup.add(dialMesh);

  // Subtle clock dial glint for ice reflection proxy
  const reflClock = normalizeGeo(new THREE.CircleGeometry(0.96, 16));
  reflClock.translate(cx, cy, cz + 0.02);
  setVertexColor(reflClock, 0xd8b25e);
  reflectionGeos.push(reflClock);

  // 2) Static Sculpted Clock Bezel + Twin Flanking Ornate Golden Herald Niches (Draw Call #2)
  const ornGeos = [];
  const pushOrn = (raw, hex, mat = null) => {
    const g = normalizeGeo(raw, { keepColors: true });
    setVertexColor(g, hex);
    if (mat) g.applyMatrix4(mat);
    ornGeos.push(g);
  };
  const GOLD_BRIGHT = 0xf2cb72;
  const GOLD_ANTIQUE = 0xcfa044;
  const LAPIS_DEEP = 0x0f224d;
  const BRONZE_DARK = 0x3b2a1c;

  // Molded double bezel frame around the 1.04m dial
  pushOrn(new THREE.TorusGeometry(1.06, 0.068, 7, 36), GOLD_BRIGHT, makeMatrix(0, 0, 0.015));
  pushOrn(new THREE.TorusGeometry(1.13, 0.036, 6, 36), GOLD_ANTIQUE, makeMatrix(0, 0, -0.01));
  // 12 raised gilded zodiac pearl bosses around the outer bezel
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    pushOrn(
      new THREE.SphereGeometry(i % 3 === 0 ? 0.062 : 0.044, 7, 5),
      GOLD_BRIGHT,
      makeMatrix(Math.cos(a) * 1.09, Math.sin(a) * 1.09, 0.055),
    );
  }
  // Crown fleur-de-lis crest atop clock bezel & scrolled base pendant
  pushOrn(new THREE.ConeGeometry(0.09, 0.24, 6), GOLD_BRIGHT, makeMatrix(0, 1.24, 0.02));
  for (const s of [-1, 1]) {
    pushOrn(
      new THREE.TorusGeometry(0.11, 0.026, 5, 10, Math.PI * 1.1),
      GOLD_ANTIQUE,
      makeMatrix(s * 0.14, 1.15, 0.02, 0, 0, s > 0 ? -0.35 : Math.PI + 0.35),
    );
  }
  pushOrn(new THREE.SphereGeometry(0.085, 7, 5), GOLD_ANTIQUE, makeMatrix(0, -1.16, 0.03, 0, 0, 0, 1.2, 0.85, 0.7));

  // Twin Ornate Golden Mechanical Herald Niches at local x = ±2.24, y = -0.14 (world y = 10.76)
  // Strictly clear of sunburst rays (r = 1.86) and safely 0.44m below pediment raking cornice (12.04m)!
  const NICHE_X = 2.24;
  const NICHE_Y = -0.14;
  const NICHE_FLOOR_Y = NICHE_Y - 0.48; // local -0.62 -> world y = 10.28
  for (const s of [-1, 1]) {
    const nx = s * NICHE_X;
    // Deep lapis-blue arched niche shadow recess backing (z = -0.09 local => -31.91 world, proud of -31.95 tympanum)
    const backShape = new THREE.Shape();
    backShape.moveTo(-0.34, 0);
    backShape.lineTo(0.34, 0);
    backShape.lineTo(0.34, 0.78);
    backShape.absarc(0, 0.78, 0.34, 0, Math.PI, false);
    backShape.closePath();
    pushOrn(new THREE.ShapeGeometry(backShape, 14), LAPIS_DEEP, makeMatrix(nx, NICHE_FLOOR_Y, -0.09));

    // Sculpted Baroque corbel console & semicircular stage shelf supporting the gliding herald
    pushOrn(new THREE.CylinderGeometry(0.42, 0.36, 0.10, 14, 1, false, -Math.PI * 0.5, Math.PI), GOLD_BRIGHT, makeMatrix(nx, NICHE_FLOOR_Y - 0.05, -0.07));
    pushOrn(new THREE.CylinderGeometry(0.32, 0.14, 0.24, 10), GOLD_ANTIQUE, makeMatrix(nx, NICHE_FLOOR_Y - 0.22, -0.05));
    pushOrn(new THREE.BoxGeometry(0.84, 0.08, 0.34), GOLD_BRIGHT, makeMatrix(nx, NICHE_FLOOR_Y - 0.04, 0.06));
    // Slender decorative brass glide track groove on floor
    pushOrn(new THREE.BoxGeometry(0.18, 0.025, 0.42), BRONZE_DARK, makeMatrix(nx, NICHE_FLOOR_Y + 0.01, 0.10));

    // Twin slender gilded flanking colonnettes + capitals framing each herald niche
    for (const cs of [-1, 1]) {
      const colX = nx + cs * 0.37;
      pushOrn(new THREE.CylinderGeometry(0.036, 0.042, 0.86, 8), GOLD_BRIGHT, makeMatrix(colX, NICHE_FLOOR_Y + 0.43, 0.07));
      pushOrn(new THREE.BoxGeometry(0.11, 0.07, 0.11), GOLD_ANTIQUE, makeMatrix(colX, NICHE_FLOOR_Y + 0.03, 0.07));
      pushOrn(new THREE.CylinderGeometry(0.064, 0.038, 0.10, 8), GOLD_BRIGHT, makeMatrix(colX, NICHE_FLOOR_Y + 0.88, 0.07));
    }

    // Ornate golden arched niche canopy hood (solid sculpted cornice + dome crown so underside is watertight from below!)
    const archY = NICHE_FLOOR_Y + 0.86;
    pushOrn(new THREE.TorusGeometry(0.37, 0.048, 6, 16, Math.PI), GOLD_BRIGHT, makeMatrix(nx, archY, 0.08));
    pushOrn(new THREE.CylinderGeometry(0.38, 0.38, 0.18, 14, 1, false, -Math.PI * 0.5, Math.PI), GOLD_ANTIQUE, makeMatrix(nx, archY + 0.04, -0.04, 0, Math.PI * 0.5));
    pushOrn(new THREE.SphereGeometry(0.36, 12, 8), GOLD_ANTIQUE, makeMatrix(nx, archY + 0.06, -0.02, 0, 0, 0, 1.0, 0.92, 0.58));
    pushOrn(new THREE.SphereGeometry(0.065, 7, 5), GOLD_BRIGHT, makeMatrix(nx, archY + 0.44, 0.04));
    pushOrn(new THREE.ConeGeometry(0.035, 0.16, 6), GOLD_BRIGHT, makeMatrix(nx, archY + 0.56, 0.04));
  }

  const ornMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: new THREE.Color(0x523712),
    emissiveIntensity: 0.34,
    roughness: 0.28,
    metalness: 0.74,
    envMapIntensity: 1.38,
  });
  const ornMesh = new THREE.Mesh(mergeBucket(ornGeos), ornMat);
  ornMesh.name = 'PalaceClock_ornament';
  ornMesh.castShadow = true;
  ornMesh.receiveShadow = true;
  clockGroup.add(ornMesh);

  // 3) Orbiting Eccentric Gilded Ecliptic Ring (Draw Call #3)
  const eclipticPivot = new THREE.Group();
  eclipticPivot.position.set(0, 0, 0.036);
  clockGroup.add(eclipticPivot);
  {
    const eGeos = [];
    const pushE = (raw, hex, mat = null) => {
      const g = normalizeGeo(raw, { keepColors: true });
      setVertexColor(g, hex);
      if (mat) g.applyMatrix4(mat);
      eGeos.push(g);
    };
    const eOffY = 0.155; // Eccentric offset inside the 1.04m dial (sweeps cleanly up to r = 0.725m)
    const eR = 0.56;
    pushE(new THREE.TorusGeometry(eR, 0.042, 6, 36), GOLD_BRIGHT, makeMatrix(0, eOffY, 0));
    pushE(new THREE.TorusGeometry(eR - 0.09, 0.022, 5, 32), GOLD_ANTIQUE, makeMatrix(0, eOffY, -0.005));
    // Lapis enamel inner zodiac band between outer & inner gilded rims
    pushE(new THREE.RingGeometry(eR - 0.085, eR - 0.02, 32), LAPIS_DEEP, makeMatrix(0, eOffY, -0.008));
    // 12 raised gilded zodiac sign bosses + 4 delicate brass spider spokes connecting eccentric ring to center hub
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      pushE(
        new THREE.OctahedronGeometry(0.032, 0),
        GOLD_BRIGHT,
        makeMatrix(Math.cos(a) * (eR - 0.05), eOffY + Math.sin(a) * (eR - 0.05), 0.018),
      );
    }
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + Math.PI * 0.25;
      const sx = Math.cos(a) * (eR - 0.09);
      const sy = eOffY + Math.sin(a) * (eR - 0.09);
      const len = Math.hypot(sx, sy);
      const spoke = new THREE.BoxGeometry(0.018, len, 0.014);
      spoke.translate(0, len * 0.5, 0);
      spoke.rotateZ(Math.atan2(sy, sx) - Math.PI / 2);
      pushE(spoke, GOLD_ANTIQUE, makeMatrix(0, 0, -0.008));
    }
    const eMesh = new THREE.Mesh(mergeBucket(eGeos), ornMat);
    eMesh.name = 'PalaceClock_ecliptic';
    eclipticPivot.add(eMesh);
  }

  // 4) Rotating Antique-Gold Sun-Arm (Draw Call #4)
  const sunArmPivot = new THREE.Group();
  sunArmPivot.position.set(0, 0, 0.062);
  clockGroup.add(sunArmPivot);
  {
    const sGeos = [];
    const pushS = (raw, hex, mat = null) => {
      const g = normalizeGeo(raw, { keepColors: true });
      setVertexColor(g, hex);
      if (mat) g.applyMatrix4(mat);
      sGeos.push(g);
    };
    // Tapered Gothic pointer shaft + counterweight tail
    pushS(new THREE.BoxGeometry(0.036, 0.92, 0.022), GOLD_BRIGHT, makeMatrix(0, 0.44, 0));
    pushS(new THREE.ConeGeometry(0.048, 0.16, 4), GOLD_BRIGHT, makeMatrix(0, 0.94, 0));
    pushS(new THREE.BoxGeometry(0.044, 0.24, 0.022), GOLD_ANTIQUE, makeMatrix(0, -0.14, 0));
    pushS(new THREE.OctahedronGeometry(0.068, 0), GOLD_BRIGHT, makeMatrix(0, -0.26, 0, 0, 0, 0, 1.0, 1.35, 0.55));
    // Radiant 12-ray gilded Sun medallion perched on the arm at r = 0.64
    const sunY = 0.64;
    pushS(new THREE.SphereGeometry(0.092, 10, 7), 0xffe494, makeMatrix(0, sunY, 0.012, 0, 0, 0, 1, 1, 0.48));
    pushS(new THREE.TorusGeometry(0.098, 0.018, 5, 16), GOLD_BRIGHT, makeMatrix(0, sunY, 0.012));
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      const rLen = k % 2 === 0 ? 0.095 : 0.060;
      const ray = new THREE.ConeGeometry(0.018, rLen, 4);
      ray.translate(0, 0.095 + rLen * 0.5, 0);
      ray.rotateZ(a);
      pushS(ray, GOLD_BRIGHT, makeMatrix(0, sunY, 0.006));
    }
    const sunArmMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      emissive: new THREE.Color(0x885c18),
      emissiveIntensity: 0.48,
      roughness: 0.22,
      metalness: 0.80,
      envMapIntensity: 1.5,
    });
    const sunMesh = new THREE.Mesh(mergeBucket(sGeos), sunArmMat);
    sunMesh.name = 'PalaceClock_sunArm';
    sunArmPivot.add(sunMesh);
  }

  // 5) Rotating Crescent Moon-Arm & Central Rosette Spindle Boss (Draw Call #5)
  const moonArmPivot = new THREE.Group();
  moonArmPivot.position.set(0, 0, 0.090);
  clockGroup.add(moonArmPivot);
  {
    const mGeos = [];
    const pushM = (raw, hex, mat = null) => {
      const g = normalizeGeo(raw, { keepColors: true });
      setVertexColor(g, hex);
      if (mat) g.applyMatrix4(mat);
      mGeos.push(g);
    };
    const SILVER_MOON = 0xe8f0ff;
    // Slender gilt-silver lunar arm + fleur-de-lis counterweight
    pushM(new THREE.BoxGeometry(0.028, 0.78, 0.020), GOLD_BRIGHT, makeMatrix(0, 0.37, 0));
    pushM(new THREE.ConeGeometry(0.036, 0.13, 4), SILVER_MOON, makeMatrix(0, 0.80, 0));
    pushM(new THREE.BoxGeometry(0.034, 0.20, 0.018), GOLD_ANTIQUE, makeMatrix(0, -0.11, 0));
    // Sculpted 3D Crescent Moon Emblem at r = 0.54 (bright pearl crescent embracing dark lapis sphere)
    const moonY = 0.54;
    pushM(new THREE.SphereGeometry(0.078, 10, 7), LAPIS_DEEP, makeMatrix(0.018, moonY, 0.008, 0, 0, 0, 0.88, 0.92, 0.52));
    pushM(new THREE.TorusGeometry(0.086, 0.028, 6, 16, Math.PI * 1.28), SILVER_MOON, makeMatrix(-0.008, moonY, 0.014, 0, 0, Math.PI * 0.36));
    pushM(new THREE.SphereGeometry(0.024, 6, 5), GOLD_BRIGHT, makeMatrix(-0.08, moonY, 0.016));
    // Central gilded rosette boss cap pinning the clock hands cleanly
    pushM(new THREE.CylinderGeometry(0.11, 0.13, 0.048, 14), GOLD_BRIGHT, makeMatrix(0, 0, 0.010, 0, Math.PI * 0.5));
    pushM(new THREE.SphereGeometry(0.065, 8, 6), 0xffe8a8, makeMatrix(0, 0, 0.036));

    const moonArmMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      emissive: new THREE.Color(0x4c5870),
      emissiveIntensity: 0.42,
      roughness: 0.24,
      metalness: 0.76,
      envMapIntensity: 1.45,
    });
    const moonMesh = new THREE.Mesh(mergeBucket(mGeos), moonArmMat);
    moonMesh.name = 'PalaceClock_moonArm';
    moonArmPivot.add(moonMesh);
  }

  // 6 & 7) Twin Mechanical Golden Royal Herald Trumpeters (Draw Calls #6 & #7)
  // Shader-articulated upper arms & trumpet raise via `aArmMask` (zero extra draw calls!)
  const heraldUniforms = {
    uRaise: { value: 0 },
    uFanfare: { value: 0 },
    uTime: { value: 0 },
  };
  const heraldMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: new THREE.Color(0x6b4714),
    emissiveIntensity: 0.40,
    roughness: 0.24,
    metalness: 0.82,
    envMapIntensity: 1.52,
  });
  heraldMat.customProgramCacheKey = () => 'palace-herald-arm-v1';
  heraldMat.onBeforeCompile = (shader) => {
    shader.uniforms.uRaise = heraldUniforms.uRaise;
    shader.uniforms.uFanfare = heraldUniforms.uFanfare;
    shader.uniforms.uTime = heraldUniforms.uTime;
    shader.vertexShader =
      'attribute float aArmMask;\nuniform float uRaise;\nuniform float uFanfare;\nuniform float uTime;\n' +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
          float hAng = -(uRaise * 0.58 + sin(uTime * 15.0) * 0.032 * uFanfare) * aArmMask;
          float hCs = cos(hAng);
          float hSn = sin(hAng);
          objectNormal = vec3(objectNormal.x, objectNormal.y * hCs - objectNormal.z * hSn, objectNormal.y * hSn + objectNormal.z * hCs);`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          if (aArmMask > 0.5) {
            vec3 hPiv = vec3(0.0, 0.56, 0.06);
            vec3 hRel = transformed - hPiv;
            transformed = hPiv + vec3(hRel.x, hRel.y * hCs - hRel.z * hSn, hRel.y * hSn + hRel.z * hCs);
          }`,
        );
  };

  function buildMechanicalHeraldMesh(side) {
    const hGeos = [];
    const pushH = (raw, hex, armMask = 0, mat = null) => {
      const g = normalizeGeo(raw, { keepColors: true, keepArmMask: true });
      setVertexColor(g, hex);
      setArmMask(g, armMask);
      if (mat) g.applyMatrix4(mat);
      hGeos.push(g);
    };
    const CRIMSON = 0x8e1226;

    // Mechanical gilded turntable disc base
    pushH(new THREE.CylinderGeometry(0.18, 0.20, 0.045, 12), GOLD_ANTIQUE, 0, makeMatrix(0, 0.022, 0));
    // Sculpted royal herald tunic & armored torso (y = 0.045..0.64)
    const bodyProfile = [
      [0.145, 0.0], [0.165, 0.08], [0.132, 0.24], [0.105, 0.36],
      [0.142, 0.48], [0.155, 0.56], [0.062, 0.61], [0.048, 0.65],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    pushH(new THREE.LatheGeometry(bodyProfile, 12), GOLD_BRIGHT, 0, makeMatrix(0, 0.045, 0));
    // Waist belt & crimson royal mantle flowing behind shoulders
    pushH(new THREE.TorusGeometry(0.112, 0.022, 5, 12), CRIMSON, 0, makeMatrix(0, 0.40, 0, 0, Math.PI * 0.5));
    pushH(new THREE.BoxGeometry(0.24, 0.46, 0.045), CRIMSON, 0, makeMatrix(0, 0.36, -0.11, 0, 0.14));
    // Sculpted gilded shoulder pauldrons
    for (const ps of [-1, 1]) {
      pushH(new THREE.SphereGeometry(0.068, 7, 5), GOLD_BRIGHT, 0, makeMatrix(ps * 0.155, 0.58, 0.01));
    }
    // Noble herald head + Renaissance gilded plumed helm (y = 0.68..0.88)
    pushH(new THREE.SphereGeometry(0.082, 9, 7), GOLD_BRIGHT, 0, makeMatrix(0, 0.72, 0.015));
    pushH(new THREE.SphereGeometry(0.092, 9, 6, 0, TAU, 0, Math.PI * 0.56), GOLD_ANTIQUE, 0, makeMatrix(0, 0.75, 0.01));
    pushH(new THREE.TorusGeometry(0.095, 0.020, 5, 12), GOLD_BRIGHT, 0, makeMatrix(0, 0.75, 0.01, 0, Math.PI * 0.5));
    // Swept crimson-gold heraldic helm plume
    const plumePts = [
      new THREE.Vector3(0, 0.84, 0.02),
      new THREE.Vector3(0, 0.90, -0.05),
      new THREE.Vector3(0, 0.86, -0.14),
    ];
    pushH(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(plumePts), 7, 0.028, 5, false), CRIMSON, 0);

    // ARTICULATED ARMS & LONG FLARED GOLDEN FANFARE TRUMPET (aArmMask = 1.0 -> lifts smoothly on chime!)
    // Rest posture pitches trumpet politely slightly downward (+0.26 rad), and uRaise = 1 lifts it by -0.58 rad to +18° proud fanfare!
    for (const as of [-1, 1]) {
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(as * 0.145, 0.56, 0.03),
        new THREE.Vector3(as * 0.11, 0.54, 0.16),
        new THREE.Vector3(as * 0.042, 0.58, 0.26),
      ]);
      pushH(new THREE.TubeGeometry(armCurve, 7, 0.032, 6, false), GOLD_BRIGHT, 1);
    }
    // Long Baroque Herald Trumpet extending forward (+Z) with flared golden bell & crimson heraldic pennon!
    const trPitch = 0.24; // slight polite downward rest tilt; lifts upward cleanly on chime!
    const trBase = makeMatrix(0, 0.64, 0.10, 0, trPitch);
    const tube = new THREE.CylinderGeometry(0.024, 0.015, 0.54, 8);
    tube.rotateX(Math.PI * 0.5);
    tube.translate(0, 0, 0.27);
    pushH(tube, GOLD_BRIGHT, 1, trBase);
    // Flared trumpet bell
    const bellProfile = [
      [0.024, 0.0], [0.034, 0.07], [0.058, 0.14], [0.108, 0.20], [0.118, 0.215],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const bell = new THREE.LatheGeometry(bellProfile, 12);
    bell.rotateX(Math.PI * 0.5);
    bell.translate(0, 0, 0.52);
    pushH(bell, 0xffe394, 1, trBase);
    // Miniature imperial crimson-and-gold royal trumpet pennon hanging beneath barrel
    const pennon = new THREE.BoxGeometry(0.016, 0.18, 0.22);
    pennon.translate(0, -0.105, 0.38);
    pushH(pennon, CRIMSON, 1, trBase);
    const pennonTrim = new THREE.BoxGeometry(0.022, 0.026, 0.23);
    pennonTrim.translate(0, -0.195, 0.38);
    pushH(pennonTrim, GOLD_BRIGHT, 1, trBase);

    const mesh = new THREE.Mesh(mergeBucket(hGeos), heraldMat);
    mesh.name = side < 0 ? 'PalaceClock_heraldL' : 'PalaceClock_heraldR';
    mesh.position.set(side * NICHE_X, NICHE_FLOOR_Y, 0.02);
    mesh.rotation.y = -side * 0.44;
    clockGroup.add(mesh);
    return mesh;
  }

  const heraldL = buildMechanicalHeraldMesh(-1);
  const heraldR = buildMechanicalHeraldMesh(1);

  // 8) Cascading Golden Musical-Chime Stardust Rings & Sparkles (Draw Call #8 — hidden when idle!)
  const CHIME_COUNT = 228;
  const chimePos = new Float32Array(CHIME_COUNT * 3);
  const chimeSpec = new Float32Array(CHIME_COUNT * 4); // x: ringDelay, y: angle, z: speed, w: sourceId (0=L, 1=R, 2=Clock)
  const chimeRng = mulberry32(8421);
  let idx = 0;
  // 4 staggered harmonic rings from Left & Right trumpet bells (24 pts per ring x 4 rings x 2 bells = 192)
  for (let src = 0; src < 2; src++) {
    const sx = (src === 0 ? -1 : 1) * (NICHE_X + 0.10);
    const sy = 0.26;
    const sz = 1.14;
    for (let ring = 0; ring < 4; ring++) {
      const delay = 0.72 + ring * 0.62 + src * 0.08;
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * TAU + ring * 0.26;
        chimePos[idx * 3] = sx;
        chimePos[idx * 3 + 1] = sy;
        chimePos[idx * 3 + 2] = sz;
        chimeSpec[idx * 4] = delay;
        chimeSpec[idx * 4 + 1] = a;
        chimeSpec[idx * 4 + 2] = 0.95 + chimeRng() * 0.35;
        chimeSpec[idx * 4 + 3] = src;
        idx++;
      }
    }
  }
  // 36 radiant golden halo chime motes expanding from the Astronomical Clock dial face
  while (idx < CHIME_COUNT) {
    const k = idx - 192;
    const a = (k / 36) * TAU;
    chimePos[idx * 3] = Math.cos(a) * 1.02;
    chimePos[idx * 3 + 1] = Math.sin(a) * 1.02;
    chimePos[idx * 3 + 2] = 0.16;
    chimeSpec[idx * 4] = 0.35 + (k % 3) * 0.85;
    chimeSpec[idx * 4 + 1] = a;
    chimeSpec[idx * 4 + 2] = 1.25 + chimeRng() * 0.45;
    chimeSpec[idx * 4 + 3] = 2.0;
    idx++;
  }

  const chimeGeo = new THREE.BufferGeometry();
  chimeGeo.setAttribute('position', new THREE.BufferAttribute(chimePos, 3));
  chimeGeo.setAttribute('aSpec', new THREE.BufferAttribute(chimeSpec, 4));

  const chimeUniforms = {
    uAge: { value: 99 },
    uTime: { value: 0 },
    uPixel: { value: 0.002 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    ...fogUniforms,
  };

  const chimeMat = new THREE.ShaderMaterial({
    uniforms: chimeUniforms,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec4 aSpec;
      uniform float uAge;
      uniform float uTime;
      uniform float uPixel;
      varying float vAlpha;
      varying float vKind;
      varying float vDist;
      varying float vTwinkle;
      void main() {
        float localAge = uAge - aSpec.x;
        float dur = aSpec.w > 1.5 ? 2.15 : 1.75;
        float u = clamp(localAge / dur, 0.0, 1.0);
        float alive = step(0.0, localAge) * (1.0 - step(dur, localAge));
        float a = aSpec.y + u * 0.45;
        vec3 p = position;
        if (aSpec.w < 1.5) {
          // Cascading musical chime rings sailing gracefully outward from both golden trumpet bells
          float ringR = mix(0.08, 1.48, safePow(u, 0.72)) * aSpec.z;
          float sgn = aSpec.w < 0.5 ? -1.0 : 1.0;
          p.x += cos(a) * ringR + sgn * u * 0.48;
          p.y += sin(a) * ringR * 0.92 + u * (0.62 - 0.38 * u);
          p.z += u * 2.25 + sin(a * 3.0 + uTime * 4.0) * 0.08 * u;
        } else {
          // Radiant golden celestial ring wave blooming outward from the Prague Clock dial
          float expand = safePow(u, 0.78) * 1.95 * aSpec.z;
          p.x += cos(a) * expand;
          p.y += sin(a) * expand;
          p.z += u * 1.15;
        }
        float env = smoothstep(0.0, 0.14, u) * (1.0 - smoothstep(0.56, 1.0, u));
        vAlpha = alive * env;
        vKind = aSpec.w;
        vTwinkle = 0.72 + 0.28 * sin(uTime * 11.0 + aSpec.y * 5.0 + aSpec.x * 7.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vDist = max(-mv.z, 0.1);
        float sz = (aSpec.w > 1.5 ? 0.40 : 0.34) * mix(0.68, 1.18, sin(u * 3.14159));
        gl_PointSize = clamp(sz / max(0.0001, vDist * max(uPixel, 0.0001)), 2.0, 44.0);
        gl_Position = vAlpha < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform vec3 uTint;
      varying float vAlpha;
      varying float vKind;
      varying float vDist;
      varying float vTwinkle;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        // Crisp 4-point musical stardust flare + soft golden halo
        float core = exp(-r2 * 7.2);
        float crossSp = exp(-abs(q.x) * 8.5) * exp(-abs(q.y) * 2.4) + exp(-abs(q.y) * 8.5) * exp(-abs(q.x) * 2.4);
        float glow = (core * 1.15 + crossSp * 0.42 + exp(-r2 * 2.6) * 0.32) * vAlpha * vTwinkle;
        vec3 baseCol = mix(vec3(1.0, 0.80, 0.34), vec3(1.0, 0.95, 0.74), clamp(core, 0.0, 1.0));
        if (vKind > 1.5) baseCol = mix(baseCol, vec3(0.82, 0.90, 1.0), 0.18);
        vec3 col = clamp(baseCol * uTint * glow * 1.48, 0.0, 1.95);
        col = applyFog(col, vDist);
        if (max(col.r, max(col.g, col.b)) < 0.003) discard;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const chimePoints = new THREE.Points(chimeGeo, chimeMat);
  chimePoints.name = 'PalaceClock_chimeFX';
  chimePoints.visible = false;
  chimePoints.frustumCulled = false;
  clockGroup.add(chimePoints);

  // Invisible generous hit sphere covering clock dial + flanking golden heralds (0 draw calls!)
  const clockHit = new THREE.Mesh(
    new THREE.SphereGeometry(2.65, 12, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  clockHit.name = 'PalaceAstronomicalClockHit';
  clockHit.position.set(cx, cy, cz + 0.10);
  clockHit.userData.palaceClock = true;
  group.add(clockHit);
  pickables.push(clockHit);

  return {
    dialMat,
    ornMat,
    eclipticPivot,
    sunArmPivot,
    moonArmPivot,
    heraldL,
    heraldR,
    heraldUniforms,
    chimeUniforms,
    chimePoints,
    NICHE_X,
    NICHE_FLOOR_Y,
  };
}

// ---------------------------------------------------------------- Part 2: 12 Fluttering Imperial Silk Banners
function computeBannerPlacements() {
  const placements = [];

  // A) 4 Grand Tall Banners on Main Palace South Flanks & Corner Pavilion Outer Pilasters
  //    (strictly clear of Ballroom windows/balconies at ±14 and Pavilion windows at ±21.05!)
  const palaceFlanks = [
    { x: -16.65, wallZ: -36.0, topY: 8.45, width: 0.94, length: 3.90, bracketLen: 0.78, phase: 0.25 },
    { x: 16.65, wallZ: -36.0, topY: 8.45, width: 0.94, length: 3.90, bracketLen: 0.78, phase: 1.85 },
    { x: -23.65, wallZ: -35.4, topY: 10.15, width: 0.94, length: 4.00, bracketLen: 0.78, phase: 3.15 },
    { x: 23.65, wallZ: -35.4, topY: 10.15, width: 0.94, length: 4.00, bracketLen: 0.78, phase: 4.60 },
  ];
  for (const pf of palaceFlanks) {
    placements.push({
      mountX: pf.x,
      mountZ: pf.wallZ,
      topY: pf.topY,
      yaw: 0, // faces +Z toward Cour d'Honneur & Hero camera
      bracketLen: pf.bracketLen,
      width: pf.width,
      length: pf.length,
      notchDepth: 0.52,
      phase: pf.phase,
      isColonnade: false,
    });
  }

  // B) 8 Royal Banners along the NW & NE Curved Colonnades (exact CubicBezierCurve3 from palace.js)
  //    Mounted on columns i = 1, 3, 6, 7 (sconces sit on i = 2, 5, 8; terminal piers on i = 0, 9 -> ZERO overlap!)
  const colIndices = [1, 3, 6, 7];
  for (const s of [-1, 1]) {
    const curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(s * 23.6, 0, -36.4),
      new THREE.Vector3(s * 34.8, 0, -33.4),
      new THREE.Vector3(s * 38.4, 0, -23.6),
      new THREE.Vector3(s * 36.8, 0, -11.6),
    );
    const pts = curve.getSpacedPoints(9);
    colIndices.forEach((ci, k) => {
      const p = pts[ci];
      const inYaw = Math.atan2(-p.x, -p.z);
      placements.push({
        mountX: p.x,
        mountZ: p.z,
        topY: 5.00, // 0.66m cleanly below the 5.66m spruce swags!
        yaw: inYaw,
        bracketLen: 0.82, // 0.46m clear of the 0.36m column + uplight sleeve!
        width: 0.78,
        length: 2.86,
        notchDepth: 0.40,
        phase: (s > 0 ? 0.9 : 2.3) + k * 1.37,
        isColonnade: true,
      });
    });
  }

  return placements; // Exactly 12 banners!
}

// Builds 1 subdivided tapered swallowtail cloth mesh in world space with custom wind attributes
function makeSwallowtailBannerGeo(spec) {
  const segX = 10;
  const segY = 20;
  const nx = Math.sin(spec.yaw);
  const nz = Math.cos(spec.yaw);
  const tx = Math.cos(spec.yaw);
  const tz = -Math.sin(spec.yaw);

  const rodX = spec.mountX + nx * spec.bracketLen;
  const rodZ = spec.mountZ + nz * spec.bracketLen;

  const vertCount = (segX + 1) * (segY + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const phases = new Float32Array(vertCount);
  const tangents = new Float32Array(vertCount * 3);
  const lengths = new Float32Array(vertCount);

  let ptr = 0;
  for (let iy = 0; iy <= segY; iy++) {
    const v = 1.0 - iy / segY; // v = 1 at top rod -> v = 0 at bottom swallowtail edge
    const dropFrac = 1.0 - v;
    // Graceful subtle royal taper from top rod toward bottom tips
    const halfW = spec.width * 0.5 * mix(1.0, 0.86, dropFrac);
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX; // 0..1 across width
      const sU = u * 2.0 - 1.0; // -1..+1
      // Crisp swallowtail V-notch rising up at center near the bottom edge
      const notchLift = (1.0 - Math.abs(sU)) * spec.notchDepth * Math.pow(dropFrac, 2.2);
      const localX = sU * halfW;
      const worldY = spec.topY - dropFrac * spec.length + notchLift;
      const worldX = rodX + tx * localX;
      const worldZ = rodZ + tz * localX;

      positions[ptr * 3] = worldX;
      positions[ptr * 3 + 1] = worldY;
      positions[ptr * 3 + 2] = worldZ;

      normals[ptr * 3] = nx;
      normals[ptr * 3 + 1] = 0;
      normals[ptr * 3 + 2] = nz;

      uvs[ptr * 2] = u;
      uvs[ptr * 2 + 1] = v;

      phases[ptr] = spec.phase;
      tangents[ptr * 3] = tx;
      tangents[ptr * 3 + 1] = 0;
      tangents[ptr * 3 + 2] = tz;
      lengths[ptr] = spec.length;
      ptr++;
    }
  }

  const indices = [];
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  raw.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  raw.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  raw.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  raw.setAttribute('aTangent', new THREE.BufferAttribute(tangents, 3));
  raw.setAttribute('aLength', new THREE.BufferAttribute(lengths, 1));
  raw.setIndex(indices);
  const nonIdx = raw.toNonIndexed();
  raw.dispose();
  return nonIdx;
}

function addBannerHardwareToBucket(goldBucket, spec) {
  const pushG = (raw, hex, mat = null) => {
    const g = normalizeGeo(raw, { keepColors: true });
    setVertexColor(g, hex);
    if (mat) g.applyMatrix4(mat);
    goldBucket.push(g);
  };
  const BRASS = 0xd9ad54;
  const GOLD_FINIAL = 0xf4cf76;
  const BRONZE = 0x3b2d22;

  const m = makeMatrix(spec.mountX, spec.topY, spec.mountZ, spec.yaw);
  const L = spec.bracketLen;
  const halfBar = spec.width * 0.5 + 0.12;

  if (spec.isColonnade) {
    // Sculpted brass column collar band clasping the Corinthian column shaft cleanly
    pushG(new THREE.TorusGeometry(0.305, 0.026, 5, 14), BRASS, makeMatrix(spec.mountX, spec.topY, spec.mountZ, 0, Math.PI * 0.5));
  } else {
    // Ornate wall mounting escutcheon plate on Main Palace pier
    const plate = new THREE.BoxGeometry(0.20, 0.42, 0.05);
    plate.translate(0, -0.08, 0.025);
    pushG(plate, BRONZE, m);
    const boss = new THREE.BoxGeometry(0.14, 0.30, 0.03);
    boss.translate(0, -0.08, 0.055);
    pushG(boss, BRASS, m);
  }

  // Projecting horizontal brass arm + diagonal scrolled supporting brace
  const arm = new THREE.CylinderGeometry(0.024, 0.028, L, 7);
  arm.rotateX(Math.PI * 0.5);
  arm.translate(0, 0.025, L * 0.5);
  pushG(arm, BRASS, m);

  const bracePts = [
    new THREE.Vector3(0, -0.26, spec.isColonnade ? 0.28 : 0.04),
    new THREE.Vector3(0, -0.14, L * 0.48),
    new THREE.Vector3(0, 0.01, L * 0.82),
  ];
  pushG(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bracePts), 7, 0.018, 5, false), BRONZE, m);

  // Horizontal banner hanging crossbar + spearhead/orb brass end finials + hanging rings
  const bar = new THREE.CylinderGeometry(0.022, 0.022, halfBar * 2, 8);
  bar.rotateZ(Math.PI * 0.5);
  bar.translate(0, 0.01, L);
  pushG(bar, BRASS, m);

  for (const s of [-1, 1]) {
    const orb = new THREE.SphereGeometry(0.052, 7, 5);
    orb.translate(s * (halfBar + 0.03), 0.01, L);
    pushG(orb, GOLD_FINIAL, m);
    const tip = new THREE.ConeGeometry(0.032, 0.13, 6);
    tip.rotateZ(-s * Math.PI * 0.5);
    tip.translate(s * (halfBar + 0.12), 0.01, L);
    pushG(tip, GOLD_FINIAL, m);
  }
  for (const frac of [-0.42, -0.16, 0.16, 0.42]) {
    const ring = new THREE.TorusGeometry(0.034, 0.010, 4, 8);
    ring.rotateY(Math.PI * 0.5);
    ring.translate(frac * spec.width, 0.005, L);
    pushG(ring, GOLD_FINIAL, m);
  }
}

function buildFlutteringBanners(group, goldBucket, reflectionGeos) {
  const specs = computeBannerPlacements();
  const clothGeos = [];

  for (const sp of specs) {
    addBannerHardwareToBucket(goldBucket, sp);
    clothGeos.push(makeSwallowtailBannerGeo(sp));

    // Tiny subtle burgundy-gold reflection proxy strip for the 4 prominent Main Palace flank banners
    if (!sp.isColonnade) {
      const rp = normalizeGeo(new THREE.PlaneGeometry(sp.width * 0.85, sp.length * 0.88), { keepColors: true });
      setVertexColor(rp, 0x7a1628);
      rp.applyMatrix4(makeMatrix(sp.mountX, sp.topY - sp.length * 0.48, sp.mountZ + sp.bracketLen, sp.yaw));
      reflectionGeos.push(rp);
    }
  }

  const bannerTex = createHeraldicBannerTexture();
  const bannerUniforms = {
    uMap: { value: bannerTex },
    uTime: { value: 0 },
    uGain: { value: 0.92 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uMoonDir: { value: MOON_DIR.clone() },
    uChimeBoost: { value: 0 },
    ...fogUniforms,
  };

  const bannerMat = new THREE.ShaderMaterial({
    uniforms: bannerUniforms,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute float aPhase;
      attribute vec3 aTangent;
      attribute float aLength;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vDist;
      varying float vFold;

      // Smooth travelling winter breeze wave pinned rigidly at top rod (uv.y = 1.0 => s = 0.0)
      float windWave(float s, float u, float phase, float t, float gust) {
        float w1 = sin(s * 5.0 - t * 2.35 + phase + u * 1.15);
        float w2 = sin(s * 10.4 - t * 3.70 + phase * 1.65 - u * 2.30);
        float env = safePow(s, 1.38);
        return (0.048 * s + (0.092 * w1 + 0.026 * w2) * gust) * env;
      }

      void main() {
        vUv = uv;
        float s = clamp(1.0 - uv.y, 0.0, 1.0);
        float gust = 0.74 + 0.26 * sin(uTime * 0.62 + aPhase * 0.85);
        float scaleL = aLength / 3.2;

        float dN = windWave(s, uv.x, aPhase, uTime, gust) * scaleL;
        float eps = 0.025;
        float dNs = (windWave(min(1.0, s + eps), uv.x, aPhase, uTime, gust) - windWave(max(0.0, s - eps), uv.x, aPhase, uTime, gust)) * scaleL / (2.0 * eps * max(aLength, 0.5));
        float dNu = (windWave(s, min(1.0, uv.x + eps), aPhase, uTime, gust) - windWave(s, max(0.0, uv.x - eps), aPhase, uTime, gust)) * scaleL / (2.0 * eps * 0.85);

        vec3 N0 = safeNormalize3(normal);
        vec3 T0 = safeNormalize3(aTangent);
        vec3 B0 = vec3(0.0, -1.0, 0.0);

        // Lateral silky sway & subtle inextensible vertical lift
        float env = safePow(s, 1.38);
        float swayT = 0.024 * sin(uTime * 1.65 + aPhase + s * 2.2) * env * scaleL;
        float liftY = 0.016 * env * abs(sin(s * 5.0 - uTime * 2.35 + aPhase));

        vec3 displaced = position + N0 * dN + T0 * swayT + vec3(0.0, liftY, 0.0);

        // Analytical perturbed silk normal from surface partials dP/du and dP/ds
        vec3 dPdu = T0 + N0 * dNu;
        vec3 dPds = B0 + N0 * dNs;
        vec3 Ndisp = safeNormalize3(cross(dPds, dPdu));
        if (dot(Ndisp, N0) < 0.0) Ndisp = -Ndisp;

        vNormalW = safeNormalize3(mat3(modelMatrix) * Ndisp);
        vFold = dNs;
        vec4 wp = modelMatrix * vec4(displaced, 1.0);
        vWorldPos = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vDist = max(-mv.z, 0.1);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform sampler2D uMap;
      uniform float uGain;
      uniform vec3 uTint;
      uniform vec3 uMoonDir;
      uniform float uChimeBoost;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vDist;
      varying float vFold;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        vec3 albedo = tex.rgb;
        vec3 N = safeNormalize3(gl_FrontFacing ? vNormalW : -vNormalW);
        vec3 V = safeNormalize3(cameraPosition - vWorldPos);
        float ndv = clamp(dot(N, V), 0.0, 1.0);

        // Distinguish antique champagne-gold embroidery from deep burgundy velvet silk
        float goldMask = smoothstep(0.14, 0.44, albedo.g - albedo.b * 0.72) * smoothstep(0.20, 0.52, albedo.r);

        // 1) Cool silver moonlight directional lighting
        vec3 Lmoon = safeNormalize3(uMoonDir);
        float diffMoon = clamp(dot(N, Lmoon) * 0.5 + 0.5, 0.0, 1.0);
        vec3 Hmoon = safeNormalize3(Lmoon + V);
        float specMoon = safePow(clamp(dot(N, Hmoon), 0.0, 1.0), mix(14.0, 42.0, goldMask));

        // 2) Warm golden courtyard & palace uplight fill from below/courtyard center
        vec3 Lwarm = safeNormalize3(vec3(0.0, 1.8, -14.0) - vWorldPos);
        float diffWarm = clamp(dot(N, Lwarm) * 0.58 + 0.42, 0.0, 1.0);
        vec3 Hwarm = safeNormalize3(Lwarm + V);
        float specWarm = safePow(clamp(dot(N, Hwarm), 0.0, 1.0), mix(10.0, 32.0, goldMask));

        // 3) Lush velvet Fresnel sheen on burgundy silk + crisp metallic shimmer on gold crest
        float fres = safePow(1.0 - ndv, 2.5);
        vec3 velvetSheen = vec3(0.32, 0.04, 0.09) * fres * (1.0 - goldMask);
        vec3 goldSheen = vec3(1.0, 0.84, 0.44) * (specWarm * 0.58 + specMoon * 0.34 + fres * 0.25) * goldMask;

        // Subtle silk pleat ambient-occlusion contrast from wave slope
        float foldShade = clamp(0.88 + 0.16 * clamp(vFold, -1.0, 1.0), 0.72, 1.08);
        // Subtle warm uplight gradient illuminating lower silk gently from courtyard lanterns
        float upGlow = mix(0.92, 1.18, smoothstep(0.15, 0.92, 1.0 - vUv.y));

        vec3 lit = albedo * (
          vec3(0.16, 0.21, 0.34) * diffMoon +
          vec3(0.68, 0.52, 0.32) * uTint * diffWarm * uGain * upGlow +
          vec3(0.11, 0.08, 0.08)
        ) * foldShade;

        lit += velvetSheen * uGain + goldSheen * (0.85 + 0.45 * uChimeBoost) * uTint * uGain;
        lit += albedo * goldMask * vec3(0.28, 0.20, 0.08) * uTint * uGain;
        lit = clamp(lit, 0.0, 1.85);
        lit = applyFog(lit, vDist);
        gl_FragColor = vec4(lit, 1.0);
      }
    `,
    side: THREE.DoubleSide,
  });

  const bannerMesh = new THREE.Mesh(mergeBucket(clothGeos), bannerMat);
  bannerMesh.name = 'PalaceBanners_silk';
  bannerMesh.castShadow = false;
  bannerMesh.receiveShadow = false;
  group.add(bannerMesh);

  return { bannerUniforms, bannerMesh };
}

// ---------------------------------------------------------------- Part 3: Six Winged White-Marble Winter Angel Statues
function buildWingedAngelStatues(group, goldBucket, palaceTextures, pools, contactStatic, reflectionGeos) {
  const plinthGeos = [];
  const marbleGeos = [];
  const starGeos = [];

  const lmRepX = palaceTextures?.limestoneMap?.repeat?.x || 1;
  const lmRepY = palaceTextures?.limestoneMap?.repeat?.y || 1;
  const stoneU = 0.28 / lmRepX;
  const stoneV = 0.28 / lmRepY;

  const pushPlinth = (raw, mat) => {
    const g = normalizeGeo(raw);
    if (mat) g.applyMatrix4(mat);
    projectWorldBoxUVs(g, stoneU, stoneV);
    plinthGeos.push(g);
  };
  const pushMarble = (raw, mat) => {
    const g = normalizeGeo(raw);
    if (mat) g.applyMatrix4(mat);
    marbleGeos.push(g);
  };
  const pushGold = (raw, hex, mat) => {
    const g = normalizeGeo(raw, { keepColors: true });
    setVertexColor(g, hex);
    if (mat) g.applyMatrix4(mat);
    goldBucket.push(g);
  };

  const GOLD_BRIGHT = 0xf2cb72;
  const GOLD_ANTIQUE = 0xd6a84c;
  const ringPos = [];
  const ringSpec = []; // [startDelay, baseAngle, tier, seed]
  const ringRng = mulberry32(6812);
  const angelWaveOrders = [];

  ANGEL_STATUE_SPOTS.forEach((spot, idx) => {
    const rootM = makeMatrix(spot.x, 0, spot.z, spot.yaw);
    // Sweeping North-Palace -> Curved Colonnade -> South-Forecourt courtyard harmonic wave order [0..0.95]
    const waveOrder = clamp((spot.z + 32.0) / 72.0, 0.0, 0.85) + (spot.x > 0 ? 0.10 : 0.0);
    angelWaveOrders.push(waveOrder);

    // ---- A) Fluted Cream-Limestone Classical Plinth (y = 0.00..1.18m) ----
    // Stepped square molded base + beveled shoe
    const base1 = new THREE.BoxGeometry(1.06, 0.16, 1.06);
    base1.translate(0, 0.08, 0);
    pushPlinth(base1, rootM);

    const base2 = new THREE.BoxGeometry(0.90, 0.14, 0.90);
    base2.translate(0, 0.23, 0);
    pushPlinth(base2, rootM);

    // Molded Attic torus plinth collar
    const baseTorus = new THREE.TorusGeometry(0.39, 0.055, 6, 16);
    baseTorus.rotateX(Math.PI * 0.5);
    baseTorus.translate(0, 0.32, 0);
    pushPlinth(baseTorus, rootM);

    // Classical 12-fluted cream-limestone pedestal shaft (y = 0.32..0.98)
    const shaft = new THREE.CylinderGeometry(0.35, 0.38, 0.66, 12);
    shaft.translate(0, 0.65, 0);
    pushPlinth(shaft, rootM);
    for (let f = 0; f < 12; f++) {
      const a = (f / 12) * TAU;
      const flute = new THREE.CylinderGeometry(0.036, 0.040, 0.62, 5);
      flute.translate(Math.cos(a) * 0.365, 0.65, Math.sin(a) * 0.365);
      pushPlinth(flute, rootM);
    }

    // Projecting molded cornice cap + sculpted marble statue pad (y = 0.98..1.18)
    const capNeck = new THREE.CylinderGeometry(0.42, 0.36, 0.10, 12);
    capNeck.translate(0, 1.01, 0);
    pushPlinth(capNeck, rootM);

    const capSlab = new THREE.BoxGeometry(0.92, 0.12, 0.92);
    capSlab.translate(0, 1.10, 0);
    pushPlinth(capSlab, rootM);

    const marblePad = new THREE.CylinderGeometry(0.36, 0.40, 0.08, 16);
    marblePad.translate(0, 1.18, 0);
    pushMarble(marblePad, rootM);

    // Antique-gold plinth neck collar & Baroque front laurel medallion
    const neckGold = new THREE.TorusGeometry(0.37, 0.022, 5, 16);
    neckGold.rotateX(Math.PI * 0.5);
    neckGold.translate(0, 0.96, 0);
    pushGold(neckGold, GOLD_ANTIQUE, rootM);

    const medRing = new THREE.TorusGeometry(0.135, 0.022, 5, 14);
    medRing.translate(0, 0.65, 0.39);
    pushGold(medRing, GOLD_BRIGHT, rootM);
    const medBoss = new THREE.OctahedronGeometry(0.062, 0);
    medBoss.scale(1.0, 1.15, 0.45);
    medBoss.translate(0, 0.65, 0.395);
    pushGold(medBoss, GOLD_BRIGHT, rootM);

    // ---- B) Sculpted Classical White-Marble Winged Winter Angel (y = 1.22..3.16m) ----
    // Draped classical columnar gown with Empire waist & graceful bell flare
    const gownProfile = [
      [0.32, 0.00], [0.30, 0.12], [0.25, 0.36], [0.21, 0.64], [0.18, 0.86],
      [0.145, 1.00], [0.165, 1.14], [0.185, 1.26], [0.155, 1.34], [0.062, 1.38], [0.052, 1.44],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const gown = new THREE.LatheGeometry(gownProfile, 16);
    gown.translate(0, 1.22, 0);
    pushMarble(gown, rootM);

    // 10 carved vertical classical drapery pleats hugging the gown skirt
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU + 0.15;
      const pleat = new THREE.CylinderGeometry(0.024, 0.044, 0.96, 5);
      pleat.rotateX(Math.cos(a) * 0.08);
      pleat.rotateZ(-Math.sin(a) * 0.08);
      pleat.translate(Math.sin(a) * 0.22, 1.70, Math.cos(a) * 0.22);
      pushMarble(pleat, rootM);
    }

    // Solid sculpted classical draped mantle cloak sweeping behind torso & shoulders (watertight from all angles)
    const cape = new THREE.ConeGeometry(0.28, 1.12, 10);
    cape.scale(0.92, 1.0, 0.48);
    cape.rotateX(0.14);
    cape.translate(0, 1.94, -0.14);
    pushMarble(cape, rootM);

    // Sculpted shoulders, serene oval marble head & classical chignon hair bun
    const shoulders = new THREE.SphereGeometry(0.18, 10, 7);
    shoulders.scale(1.24, 0.64, 0.78);
    shoulders.translate(0, 2.48, 0);
    pushMarble(shoulders, rootM);

    const head = new THREE.SphereGeometry(0.118, 12, 9);
    head.scale(0.92, 1.14, 0.98);
    head.rotateX(0.14); // serene slight downward gaze toward guests
    head.translate(0, 2.75, 0.02);
    pushMarble(head, rootM);

    const chignon = new THREE.SphereGeometry(0.085, 8, 6);
    chignon.translate(0, 2.74, -0.095);
    pushMarble(chignon, rootM);

    // Graceful sculpted raised classical arms with draped sleeves cradling the frosted crystal winter star!
    for (const s of [-1, 1]) {
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.20, 2.50, 0.01),
        new THREE.Vector3(s * 0.23, 2.56, 0.18),
        new THREE.Vector3(s * 0.12, 2.74, 0.32),
        new THREE.Vector3(s * 0.045, 2.86, 0.36),
      ]);
      pushMarble(new THREE.TubeGeometry(armCurve, 10, 0.044, 7, false), rootM);
      // Carved draped hanging classical sleeve fold beneath upper arm
      const sleeve = new THREE.ConeGeometry(0.072, 0.26, 6);
      sleeve.rotateX(0.55);
      sleeve.translate(s * 0.20, 2.42, 0.12);
      pushMarble(sleeve, rootM);
      // Cupped hand beneath star cradle
      const hand = new THREE.SphereGeometry(0.040, 6, 5);
      hand.scale(0.9, 0.7, 1.3);
      hand.translate(s * 0.048, 2.87, 0.37);
      pushMarble(hand, rootM);
    }

    // Majestic Swept Carved-Marble Angel Wings (spanning ~1.40m wide, cresting at y = 3.18m!)
    for (const s of [-1, 1]) {
      const spinePts = [
        new THREE.Vector3(s * 0.09, 2.46, -0.10),
        new THREE.Vector3(s * 0.32, 2.88, -0.22),
        new THREE.Vector3(s * 0.56, 3.12, -0.34),
        new THREE.Vector3(s * 0.72, 2.94, -0.44),
      ];
      pushMarble(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spinePts), 12, 0.056, 7, false), rootM);

      // 7 sculpted tapered primary flight pinions sweeping cleanly downward & back
      const primaries = [
        { x: 0.22, y: 2.66, z: -0.18, len: 0.54, rz: 0.16, rx: 0.24 },
        { x: 0.32, y: 2.80, z: -0.23, len: 0.68, rz: 0.26, rx: 0.28 },
        { x: 0.42, y: 2.94, z: -0.28, len: 0.80, rz: 0.36, rx: 0.32 },
        { x: 0.52, y: 3.04, z: -0.33, len: 0.86, rz: 0.48, rx: 0.34 },
        { x: 0.60, y: 3.06, z: -0.37, len: 0.82, rz: 0.60, rx: 0.36 },
        { x: 0.67, y: 3.00, z: -0.41, len: 0.70, rz: 0.74, rx: 0.38 },
        { x: 0.71, y: 2.90, z: -0.44, len: 0.54, rz: 0.88, rx: 0.40 },
      ];
      for (const ft of primaries) {
        const blade = new THREE.BoxGeometry(0.092, ft.len, 0.036);
        // Taper feather tip cleanly
        const bp = blade.attributes.position;
        for (let vi = 0; vi < bp.count; vi++) {
          if (bp.getY(vi) < 0) {
            bp.setX(vi, bp.getX(vi) * 0.38);
            bp.setZ(vi, bp.getZ(vi) * 0.45);
          }
        }
        blade.computeVertexNormals();
        blade.translate(0, -ft.len * 0.46, 0);
        blade.rotateX(ft.rx);
        blade.rotateZ(-s * ft.rz);
        blade.rotateY(-s * 0.26);
        blade.translate(s * ft.x, ft.y, ft.z);
        pushMarble(blade, rootM);
      }

      // 5 sculpted layered upper covert feathers giving sculptural wing volume
      for (let c = 0; c < 5; c++) {
        const u = (c + 1) / 6;
        const fx = mix(0.16, 0.58, u);
        const fy = mix(2.58, 3.02, u);
        const fz = mix(-0.14, -0.34, u);
        const cov = new THREE.BoxGeometry(0.088, 0.32, 0.042);
        cov.translate(0, -0.14, 0);
        cov.rotateX(0.20);
        cov.rotateZ(-s * mix(0.18, 0.62, u));
        cov.rotateY(-s * 0.24);
        cov.translate(s * fx, fy, fz + 0.02);
        pushMarble(cov, rootM);
      }
    }

    // ---- C) Golden Laurel Crown, Gilded Empire Waist Sash & Star Cradle Ring ----
    const crownRing = new THREE.TorusGeometry(0.114, 0.018, 5, 14);
    crownRing.rotateX(Math.PI * 0.5 + 0.16);
    crownRing.translate(0, 2.84, 0.02);
    pushGold(crownRing, GOLD_BRIGHT, rootM);
    for (let l = 0; l < 8; l++) {
      const a = (l / 8) * TAU;
      const leaf = new THREE.ConeGeometry(0.020, 0.068, 4);
      leaf.rotateZ(Math.cos(a) * 0.45);
      leaf.rotateX(-Math.sin(a) * 0.45);
      leaf.translate(Math.sin(a) * 0.122, 2.86, 0.02 + Math.cos(a) * 0.122);
      pushGold(leaf, GOLD_BRIGHT, rootM);
    }
    const sash = new THREE.TorusGeometry(0.155, 0.018, 5, 14);
    sash.rotateX(Math.PI * 0.5);
    sash.translate(0, 2.22, 0);
    pushGold(sash, GOLD_ANTIQUE, rootM);

    const cradle = new THREE.TorusGeometry(0.072, 0.014, 5, 12);
    cradle.rotateX(Math.PI * 0.5);
    cradle.translate(0, 2.89, 0.36);
    pushGold(cradle, GOLD_BRIGHT, rootM);

    // ---- D) Softly Glowing Frosted Crystal Winter Star Held Aloft (local y = 3.04, z = 0.36) ----
    const starM = makeMatrix(0, 3.04, 0.36);
    const fullStarM = new THREE.Matrix4().multiplyMatrices(rootM, starM);
    const pushStarPart = (raw) => {
      const g = normalizeGeo(raw);
      g.applyMatrix4(fullStarM);
      // Store per-statue breathing phase in uv.x & courtyard harmonic wave order in uv.y
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, idx * 1.15, waveOrder);
      starGeos.push(g);
    };
    // Sculpted multifaceted 8-point crystal winter star (vertical + horizontal + diagonal spikes)
    const vSpike = new THREE.OctahedronGeometry(0.11, 0);
    vSpike.scale(0.46, 2.15, 0.46);
    pushStarPart(vSpike);
    const hSpike = new THREE.OctahedronGeometry(0.10, 0);
    hSpike.scale(1.85, 0.46, 0.46);
    pushStarPart(hSpike);
    const zSpike = new THREE.OctahedronGeometry(0.095, 0);
    zSpike.scale(0.46, 0.46, 1.55);
    pushStarPart(zSpike);
    for (const dAng of [Math.PI * 0.25, -Math.PI * 0.25]) {
      const diag = new THREE.OctahedronGeometry(0.085, 0);
      diag.scale(0.36, 1.48, 0.36);
      diag.rotateZ(dAng);
      pushStarPart(diag);
    }

    // Subtle reflection star glint for ice mirror + rising golden resonance sparkle ring anchor
    const starWorld = new THREE.Vector3(0, 3.04, 0.36).applyMatrix4(rootM);
    const rStar = normalizeGeo(new THREE.OctahedronGeometry(0.18, 0), { keepColors: true });
    setVertexColor(rStar, 0xffdfa2);
    rStar.translate(starWorld.x, starWorld.y, starWorld.z);
    reflectionGeos.push(rStar);

    // 3 concentric golden harmonic sparkle rings (18 motes each = 54 per angel, 324 total in 1 draw call!)
    const baseDelay = waveOrder * 1.45;
    for (let tier = 0; tier < 3; tier++) {
      const tierDelay = baseDelay + tier * 0.42;
      for (let m = 0; m < 18; m++) {
        const ang = (m / 18) * TAU + tier * 0.35 + (ringRng() - 0.5) * 0.10;
        ringPos.push(starWorld.x, starWorld.y, starWorld.z);
        ringSpec.push(tierDelay, ang, tier, ringRng());
      }
    }

    // Static ground contact AO footprint for every plinth (6 total)
    contactStatic.push({
      type: 'roundedBox',
      x: spot.x,
      z: spot.z,
      rx: 0.68,
      rz: 0.68,
      yaw: spot.yaw,
      strength: 0.62,
      softness: 0.36,
      height: 0,
      visible: true,
    });

    // Subtle warm glow pools for the 4 foreground/north-terrace hero angels (strictly <= 4 pools!)
    if (idx < 4) {
      pools.push({
        pos: [spot.x, 0, spot.z],
        k: 0.24,
        col: [1.0, 0.84, 0.56],
        always: true,
      });
    }
  });

  // Plinth Mesh (Draw Call #11)
  const plinthMat = new THREE.MeshStandardMaterial({
    color: palaceTextures?.limestoneMap ? 0xfffaf3 : 0xebdcca,
    map: palaceTextures?.limestoneMap || null,
    bumpMap: palaceTextures?.limestoneBump || null,
    bumpScale: 0.036,
    roughnessMap: palaceTextures?.limestoneRough || null,
    emissive: new THREE.Color(0x503a24),
    emissiveIntensity: 0.30,
    roughness: palaceTextures?.limestoneRough ? 0.92 : 0.76,
    metalness: 0.04,
    envMapIntensity: 1.0,
    shadowSide: THREE.BackSide,
  });
  const plinthMesh = new THREE.Mesh(mergeBucket(plinthGeos), plinthMat);
  plinthMesh.name = 'PalaceAngels_plinths';
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  group.add(plinthMesh);

  // Carved Classical White-Marble Angel Mesh (Draw Call #12)
  const marbleMat = new THREE.MeshStandardMaterial({
    color: 0xf4f0e8,
    bumpMap: palaceTextures?.limestoneBump || null,
    bumpScale: 0.008,
    emissive: new THREE.Color(0x3a3742),
    emissiveIntensity: 0.26,
    roughness: 0.38,
    metalness: 0.05,
    envMapIntensity: 1.24,
    shadowSide: THREE.BackSide,
  });
  const marbleMesh = new THREE.Mesh(mergeBucket(marbleGeos), marbleMat);
  marbleMesh.name = 'PalaceAngels_marble';
  marbleMesh.castShadow = true;
  marbleMesh.receiveShadow = true;
  group.add(marbleMesh);

  // Frosted Crystal Winter Stars Mesh (Draw Call #12 — sweeping golden harmonic wave, HDR <= 2.05!)
  const starUniforms = {
    uTime: { value: 0 },
    uGain: { value: 0.95 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uChimeBoost: { value: 0 },
    uResAge: { value: 99 },
    uResGain: { value: 0 },
    ...fogUniforms,
  };
  const starMat = new THREE.ShaderMaterial({
    uniforms: starUniforms,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      uniform float uResAge;
      uniform float uResGain;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vPhase;
      varying float vResPulse;
      varying float vDist;
      void main() {
        vPhase = uv.x;
        float waveDelay = uv.y * 1.45;
        float dt1 = uResAge - waveDelay;
        float wave1 = smoothstep(0.0, 0.34, dt1) * (1.0 - smoothstep(0.55, 2.35, dt1)) * step(0.0, dt1);
        float dt2 = uResAge - (waveDelay + 1.55);
        float wave2 = smoothstep(0.0, 0.32, dt2) * (1.0 - smoothstep(0.45, 1.95, dt2)) * step(0.0, dt2) * 0.58;
        vResPulse = clamp((wave1 + wave2) * uResGain, 0.0, 1.0);
        vNormalW = safeNormalize3(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vDist = max(-mv.z, 0.1);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform float uTime;
      uniform float uGain;
      uniform vec3 uTint;
      uniform float uChimeBoost;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vPhase;
      varying float vResPulse;
      varying float vDist;
      void main() {
        vec3 N = safeNormalize3(vNormalW);
        vec3 V = safeNormalize3(cameraPosition - vWorldPos);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fres = safePow(1.0 - ndv, 2.2);
        float shimmer = 0.91 + 0.09 * sin(uTime * 8.2 + vPhase * 2.0);
        float breathe = 0.88 + 0.12 * sin(uTime * 1.9 + vPhase) + 0.18 * uChimeBoost + 0.42 * vResPulse * shimmer;
        // Frosted crystalline ice rim + warm candlelight core shifting to radiant champagne-gold during harmonic wave
        vec3 coreCol = vec3(1.18, 0.96, 0.68) * uTint;
        vec3 frostRim = vec3(0.92, 0.98, 1.18);
        vec3 idleCol = mix(coreCol, frostRim, fres * 0.65);
        vec3 goldWave = mix(vec3(1.38, 1.02, 0.42), vec3(1.62, 1.38, 0.88), ndv * 0.52 + fres * 0.48) * uTint;
        vec3 baseCol = mix(idleCol, goldWave, vResPulse * 0.82);
        vec3 col = baseCol * (0.76 + 0.44 * ndv + 0.42 * fres) * breathe * uGain;
        col += vec3(1.12, 0.90, 0.50) * uTint * fres * vResPulse * 0.56;
        col = clamp(col, 0.0, 2.05);
        col = applyFog(col, vDist);
        gl_FragColor = vec4(col, 0.94);
      }
    `,
    transparent: true,
    depthWrite: true,
  });
  const starMesh = new THREE.Mesh(mergeBucket(starGeos), starMat);
  starMesh.name = 'PalaceAngels_stars';
  starMesh.castShadow = false;
  starMesh.receiveShadow = false;
  group.add(starMesh);

  // Subtle Golden Resonance Sparkle Rings rising around each angel's star (strictly <= +1 draw call, visible only during resonance!)
  const ringGeo = new THREE.BufferGeometry();
  ringGeo.setAttribute('position', new THREE.Float32BufferAttribute(ringPos, 3));
  ringGeo.setAttribute('aRing', new THREE.Float32BufferAttribute(ringSpec, 4));
  const ringUniforms = {
    uResAge: { value: 99 },
    uResGain: { value: 0 },
    uTime: { value: 0 },
    uPixel: { value: 0.002 },
    uTint: { value: new THREE.Color(1, 1, 1) },
  };
  const ringMat = new THREE.ShaderMaterial({
    uniforms: ringUniforms,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec4 aRing; // [startDelay, baseAngle, tier, seed]
      uniform float uResAge;
      uniform float uResGain;
      uniform float uTime;
      uniform float uPixel;
      varying float vAlpha;
      varying float vGoldMix;
      varying float vTwinkle;
      void main() {
        float localAge = uResAge - aRing.x;
        float dur = 2.05;
        float u = clamp(localAge / dur, 0.0, 1.0);
        float alive = step(0.0, localAge) * (1.0 - step(dur, localAge));
        float spinDir = mod(aRing.z, 2.0) < 0.5 ? 1.0 : -1.0;
        float ang = aRing.y + u * 1.45 * spinDir;
        float ringR = mix(0.22, 0.66 + aRing.z * 0.08, safePow(u, 0.74));
        ringR += 0.028 * sin(ang * 4.0 + uTime * 3.2 + aRing.w * 6.2831853) * u;
        float riseY = mix(-0.08, 0.92 + aRing.z * 0.10, safePow(u, 0.85));

        vec3 p = position + vec3(cos(ang) * ringR, riseY, sin(ang) * ringR);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(-mv.z, 0.15);
        float env = smoothstep(0.0, 0.16, u) * (1.0 - smoothstep(0.55, 1.0, u));
        float distFade = 1.0 - smoothstep(48.0, 96.0, dist);

        vAlpha = alive * env * uResGain * distFade;
        vGoldMix = aRing.w;
        vTwinkle = 0.70 + 0.30 * sin(uTime * 10.5 + aRing.y * 4.0 + aRing.w * 12.0);
        float sz = mix(0.14, 0.24, sin(u * 3.14159)) * mix(0.82, 1.18, aRing.w);
        gl_PointSize = clamp(sz / max(0.0001, dist * max(uPixel, 0.0001)), 1.8, 22.0);
        gl_Position = vAlpha < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uTint;
      varying float vAlpha;
      varying float vGoldMix;
      varying float vTwinkle;
      void main() {
        if (vAlpha < 0.004) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float core = exp(-r2 * 11.0);
        float crossSp = exp(-abs(q.x) * 8.8) * exp(-abs(q.y) * 2.6) + exp(-abs(q.y) * 8.8) * exp(-abs(q.x) * 2.6);
        float halo = exp(-r2 * 3.4) * 0.36;
        float glow = (core * 1.24 + crossSp * 0.38 + halo) * vAlpha * vTwinkle;
        if (glow < 0.004) discard;
        vec3 warmGold = vec3(1.0, 0.80, 0.36);
        vec3 ivoryStar = vec3(1.0, 0.96, 0.78);
        vec3 baseCol = mix(warmGold, ivoryStar, clamp(core * 0.65 + vGoldMix * 0.35, 0.0, 1.0));
        vec3 col = clamp(baseCol * uTint * glow * 1.42, 0.0, 1.98);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const resonanceRingPoints = new THREE.Points(ringGeo, ringMat);
  resonanceRingPoints.name = 'PalaceAngels_resonanceRings';
  resonanceRingPoints.visible = false;
  resonanceRingPoints.frustumCulled = false;
  resonanceRingPoints.renderOrder = 4;
  group.add(resonanceRingPoints);

  return { plinthMat, marbleMat, starUniforms, ringUniforms, resonanceRingPoints, angelWaveOrders };
}

// ---------------------------------------------------------------- Part 4: Triple-Crown Falling Champagne-Gold Stardust
// Graceful slow-drifting warm champagne-gold stardust cascading above the Main Palace Baroque Dome Crown
// (0, 29.05, -43.6) and Twin Wing Royal Lantern Pavilion Spires (±12.0, 21.92, -40.4) strictly during
// triggerAngelResonance / triggerClockChime (1 lightweight Points draw call, visible = false when idle -> 0 idle cost!).
function buildCrownGoldDust(group) {
  const emitters = [
    { x:   0.0, y: 29.05, z: -43.6, count: 84, rMin: 0.55, rMax: 4.35, ySpan: 1.95, dropMin: 3.8, dropMax: 7.5, outMax: 1.35, delayMin: 0.15, delayMax: 1.15, szBase: 0.46 },
    { x: -12.0, y: 21.92, z: -40.4, count: 48, rMin: 0.35, rMax: 2.55, ySpan: 1.35, dropMin: 2.8, dropMax: 5.5, outMax: 1.00, delayMin: 0.35, delayMax: 1.40, szBase: 0.38 },
    { x:  12.0, y: 21.92, z: -40.4, count: 48, rMin: 0.35, rMax: 2.55, ySpan: 1.35, dropMin: 2.8, dropMax: 5.5, outMax: 1.00, delayMin: 0.35, delayMax: 1.40, szBase: 0.38 },
  ];
  const total = emitters.reduce((s, e) => s + e.count, 0);
  const posArr = new Float32Array(total * 3);
  const dustA = new Float32Array(total * 4); // [startDelay, duration, dropDist, swirlPhase]
  const dustB = new Float32Array(total * 4); // [radialOut, baseSize, warmMix, swirlAmp]
  const dustRng = mulberry32(170931);

  let ptr = 0;
  for (const em of emitters) {
    for (let i = 0; i < em.count; i++) {
      const ang = (i / em.count) * TAU + (dustRng() - 0.5) * 0.42;
      const rad = mix(em.rMin, em.rMax, Math.pow(dustRng(), 0.72));
      const sy = em.y - 0.12 + dustRng() * em.ySpan;
      posArr[ptr * 3] = em.x + Math.cos(ang) * rad;
      posArr[ptr * 3 + 1] = sy;
      posArr[ptr * 3 + 2] = em.z + Math.sin(ang) * rad;

      const delay = mix(em.delayMin, em.delayMax, dustRng());
      const dur = mix(3.25, 3.85, dustRng());
      const drop = mix(em.dropMin, em.dropMax, dustRng());
      const phase = ang + dustRng() * TAU;

      dustA[ptr * 4] = delay;
      dustA[ptr * 4 + 1] = dur;
      dustA[ptr * 4 + 2] = drop;
      dustA[ptr * 4 + 3] = phase;

      dustB[ptr * 4] = mix(0.28, em.outMax, dustRng());
      dustB[ptr * 4 + 1] = em.szBase * mix(0.74, 1.32, dustRng());
      dustB[ptr * 4 + 2] = dustRng();
      dustB[ptr * 4 + 3] = mix(0.24, 0.56, dustRng());
      ptr++;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('aDustA', new THREE.BufferAttribute(dustA, 4));
  geo.setAttribute('aDustB', new THREE.BufferAttribute(dustB, 4));

  const uniforms = {
    uResAge: { value: 99 },
    uResGain: { value: 0 },
    uTime: { value: 0 },
    uPixel: { value: 0.002 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    ...fogUniforms,
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec4 aDustA; // [startDelay, duration, dropDist, swirlPhase]
      attribute vec4 aDustB; // [radialOut, baseSize, warmMix, swirlAmp]
      uniform float uResAge;
      uniform float uResGain;
      uniform float uTime;
      uniform float uPixel;
      varying float vAlpha;
      varying float vWarm;
      varying float vTwinkle;
      varying float vDist;
      void main() {
        float localAge = uResAge - aDustA.x;
        float dur = max(aDustA.y, 0.5);
        float u = clamp(localAge / dur, 0.0, 1.0);
        float alive = step(0.0, localAge) * (1.0 - step(dur, localAge));

        float phase = aDustA.w;
        float dropY = aDustA.z * (0.28 * u + 0.72 * safePow(u, 1.24));
        float outR = aDustB.x * safePow(u, 0.84);
        float flutter = aDustB.w * sin(uTime * 1.48 + phase + u * 4.2) * (0.35 + 0.65 * u);
        float driftX = cos(phase + u * 0.85) * outR + flutter;
        float driftZ = sin(phase + u * 0.85) * outR + aDustB.w * 0.72 * cos(uTime * 1.18 + phase * 1.3 + u * 3.1) * u;

        vec3 p = position + vec3(driftX, -dropY, driftZ);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(-mv.z, 0.25);
        vDist = dist;

        float env = smoothstep(0.0, 0.16, u) * (1.0 - smoothstep(0.56, 1.0, u));
        float distFade = 1.0 - smoothstep(105.0, 195.0, dist);
        vAlpha = alive * env * uResGain * distFade;
        vWarm = aDustB.z;
        vTwinkle = 0.72 + 0.28 * sin(uTime * 7.8 + phase * 3.1 + aDustB.z * 9.0);

        float sz = aDustB.y * mix(0.76, 1.22, sin(u * 3.14159));
        gl_PointSize = clamp(sz / max(0.0001, dist * max(uPixel, 0.0001)), 2.2, 26.0);
        gl_Position = vAlpha < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform vec3 uTint;
      varying float vAlpha;
      varying float vWarm;
      varying float vTwinkle;
      varying float vDist;
      void main() {
        if (vAlpha < 0.004) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float core = exp(-r2 * 10.5);
        float crossSp = exp(-abs(q.x) * 8.6) * exp(-abs(q.y) * 2.5) + exp(-abs(q.y) * 8.6) * exp(-abs(q.x) * 2.5);
        float halo = exp(-r2 * 3.1) * 0.38;
        float energy = (core * 1.22 + crossSp * 0.34 + halo) * vAlpha * vTwinkle;
        if (energy < 0.004) discard;
        vec3 champagne = vec3(1.0, 0.80, 0.40);
        vec3 ivoryGold = vec3(1.0, 0.96, 0.80);
        vec3 baseCol = mix(champagne, ivoryGold, clamp(core * 0.60 + vWarm * 0.38, 0.0, 1.0));
        vec3 col = clamp(baseCol * uTint * energy * 1.38, 0.0, 2.02);
        float fogFade = exp(-safePow(vDist * uFogDen * 0.65, 1.45));
        gl_FragColor = vec4(clamp(col * fogFade, 0.0, 2.02), 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'PalaceCrowns_goldDust';
  points.visible = false;
  points.frustumCulled = false;
  points.renderOrder = 4;
  group.add(points);

  return { points, uniforms, count: total };
}

// ---------------------------------------------------------------- Main Export
export function buildPalaceDecor(scene, palaceTextures = null) {
  const group = new THREE.Group();
  group.name = 'Imperial Palace Monumental Decor';
  scene.add(group);

  const pickables = [];
  const pools = [];
  const contactStatic = [];
  const reflectionGeos = [];
  const sharedGoldBucket = []; // Merged banner hardware + angel crowns/medallions/cradles (1 draw call!)

  // 1) Animated Prague-Style Royal Astronomical Clock & Twin Golden Mechanical Heralds
  const clockSys = buildAstronomicalClockAndHeralds(group, pickables, reflectionGeos);

  // 2) 12 Vertex-Shader Fluttering Crimson-and-Gold Imperial Heraldic Silk Banners
  const bannerSys = buildFlutteringBanners(group, sharedGoldBucket, reflectionGeos);

  // 3) 6 Sculpted Classical White-Marble Winged Winter Angel Statues
  const angelSys = buildWingedAngelStatues(group, sharedGoldBucket, palaceTextures, pools, contactStatic, reflectionGeos);

  // 4) Triple-Crown Falling Champagne-Gold Stardust Afterglow (visible = false when idle!)
  const crownDustSys = buildCrownGoldDust(group);

  // Merged Antique-Gold & Brass Hardware (Banner brackets/finials + Angel crowns/plinth medallions: Draw Call #10)
  const goldBrassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: new THREE.Color(0x5c3e12),
    emissiveIntensity: 0.34,
    roughness: 0.28,
    metalness: 0.78,
    envMapIntensity: 1.42,
    shadowSide: THREE.BackSide,
  });
  const goldBrassMesh = new THREE.Mesh(mergeBucket(sharedGoldBucket), goldBrassMat);
  goldBrassMesh.name = 'PalaceDecor_goldBrass';
  goldBrassMesh.castShadow = true;
  goldBrassMesh.receiveShadow = true;
  group.add(goldBrassMesh);

  // Lightweight independent reflection proxy (1 draw call, NEVER reparents main meshes!)
  const reflGroup = new THREE.Group();
  reflGroup.name = 'PalaceDecorReflectionProxy';
  const reflMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
  });
  const reflMerged = mergeBucket(reflectionGeos);
  if (reflMerged) {
    const reflMesh = new THREE.Mesh(reflMerged, reflMat);
    reflMesh.name = 'PalaceDecorRefl_accents';
    reflGroup.add(reflMesh);
  }
  const reflectionProxies = reflMerged ? [reflGroup] : [];

  // ---------------------------------------------------------------- Per-frame animation & chime state
  let lastT = 0;
  let chimeStart = -99;
  let angelResonanceStart = -99;
  let chimeSpin = 0;
  let smoothEmerge = 0;
  let smoothRaise = 0;
  let smoothFanfare = 0;

  const baseClockEm = new THREE.Color(0xffe3a6);
  const basePlinthEm = new THREE.Color(0x503a24);
  const baseMarbleEm = new THREE.Color(0x3a3742);
  const baseGoldEm = new THREE.Color(0x5c3e12);
  const tmpTint = new THREE.Color(1, 1, 1);

  function triggerAngelResonanceInstance(t = lastT) {
    const now = Number.isFinite(t) ? t : lastT;
    angelResonanceStart = now;
  }
  activeAngelResonanceFn = triggerAngelResonanceInstance;

  function triggerClockChime(t = lastT) {
    const now = Number.isFinite(t) ? t : lastT;
    chimeStart = now;
    angelResonanceStart = now;
  }

  function update(t, dt, S, pixel, cur) {
    const safeT = Number.isFinite(t) ? t : 0;
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    const safePixel = Number.isFinite(pixel) && pixel > 0 ? pixel : 0.002;
    lastT = safeT;

    const intro = S?.intro ?? I.full + 3;
    const running = smooth(I.village, I.village + 1.5, intro);
    const winGain = cur?.windowGain ?? 1.0;
    const wt = cur?.windowTint;
    if (wt) tmpTint.setRGB(wt[0], wt[1], wt[2]);
    else tmpTint.setRGB(1, 1, 1);

    // 1) Prague Astronomical Clock chime choreography (4.5s royal trumpet fanfare!)
    const age = safeT - chimeStart;
    const inChime = age >= 0 && age <= CHIME_DURATION + 0.15;
    const targetEmerge = inChime ? smooth(0.0, 0.62, age) * (1 - smooth(3.72, 4.50, age)) : 0;
    const targetRaise = inChime ? smooth(0.42, 1.02, age) * (1 - smooth(3.48, 4.22, age)) : 0;
    const targetFanfare = inChime ? smooth(0.82, 1.18, age) * (1 - smooth(3.38, 3.82, age)) : 0;

    smoothEmerge = damp(smoothEmerge, targetEmerge, 8.5, safeDt);
    smoothRaise = damp(smoothRaise, targetRaise, 8.0, safeDt);
    smoothFanfare = damp(smoothFanfare, targetFanfare, 9.5, safeDt);

    // Gently flourish the astronomical dials during chime, then return to stately celestial motion
    chimeSpin += safeDt * smoothEmerge * 0.92;
    clockSys.eclipticPivot.rotation.z = -(safeT * 0.048 + chimeSpin * 0.85);
    clockSys.sunArmPivot.rotation.z = 0.56 - (safeT * 0.022 + chimeSpin * 1.45);
    clockSys.moonArmPivot.rotation.z = -0.82 - (safeT * 0.036 + chimeSpin * 2.10);

    // Glide Twin Golden Heralds forward out of niches & pivot proudly outward to sound fanfare
    const glideZ = 0.02 + smoothEmerge * 0.36;
    const sweep = Math.sin(safeT * 3.4) * 0.075 * smoothFanfare;
    clockSys.heraldL.position.z = glideZ;
    clockSys.heraldR.position.z = glideZ;
    clockSys.heraldL.rotation.y = mix(0.44, -0.14, smoothEmerge) + sweep;
    clockSys.heraldR.rotation.y = mix(-0.44, 0.14, smoothEmerge) - sweep;

    clockSys.heraldUniforms.uRaise.value = smoothRaise;
    clockSys.heraldUniforms.uFanfare.value = smoothFanfare;
    clockSys.heraldUniforms.uTime.value = safeT;

    // Cascading golden musical-chime stardust rings (visible strictly during chime!)
    clockSys.chimePoints.visible = inChime;
    if (inChime) {
      clockSys.chimeUniforms.uAge.value = age;
      clockSys.chimeUniforms.uTime.value = safeT;
      clockSys.chimeUniforms.uPixel.value = safePixel;
      clockSys.chimeUniforms.uTint.value.copy(tmpTint);
    }

    // 2) Update clock, herald, plinth, marble, gold & banner lighting with theme state
    const dialGain = mix(0.48, 0.82, running) * winGain + smoothEmerge * 0.24;
    clockSys.dialMat.emissive.copy(baseClockEm).multiply(tmpTint);
    clockSys.dialMat.emissiveIntensity = clamp(dialGain, 0.35, 1.15);

    clockSys.ornMat.emissiveIntensity = mix(0.24, 0.38, running) * mix(0.84, 1.06, winGain) + smoothEmerge * 0.16;
    goldBrassMat.emissive.copy(baseGoldEm).multiply(tmpTint);
    goldBrassMat.emissiveIntensity = mix(0.24, 0.38, running) * mix(0.84, 1.06, winGain);

    angelSys.plinthMat.emissive.copy(basePlinthEm).multiply(tmpTint);
    angelSys.plinthMat.emissiveIntensity = mix(0.20, 0.32, running) * mix(0.84, 1.04, winGain);
    angelSys.marbleMat.emissive.copy(baseMarbleEm).lerp(tmpTint, 0.22);
    angelSys.marbleMat.emissiveIntensity = mix(0.18, 0.28, running) * mix(0.86, 1.06, winGain);

    // 3) Vertex-shader fluttering banners
    bannerSys.bannerUniforms.uTime.value = safeT;
    bannerSys.bannerUniforms.uGain.value = mix(0.55, 0.98, running) * mix(0.78, 1.08, winGain);
    bannerSys.bannerUniforms.uTint.value.copy(tmpTint);
    bannerSys.bannerUniforms.uChimeBoost.value = smoothEmerge;

    // 4) Frosted crystal angel winter stars + sweeping golden harmonic wave & rising sparkle rings
    const resAge = safeT - angelResonanceStart;
    const inResonance = resAge >= 0 && resAge <= ANGEL_RESONANCE_DURATION + 0.15;
    const resGain = inResonance
      ? smooth(0.0, 0.22, resAge) * (1 - smooth(ANGEL_RESONANCE_DURATION - 0.65, ANGEL_RESONANCE_DURATION, resAge))
      : 0;

    angelSys.starUniforms.uTime.value = safeT;
    angelSys.starUniforms.uGain.value = mix(0.56, 1.00, running) * mix(0.80, 1.06, winGain);
    angelSys.starUniforms.uTint.value.copy(tmpTint);
    angelSys.starUniforms.uChimeBoost.value = smoothEmerge;
    angelSys.starUniforms.uResAge.value = inResonance ? resAge : 99;
    angelSys.starUniforms.uResGain.value = resGain;

    angelSys.resonanceRingPoints.visible = inResonance;
    crownDustSys.points.visible = inResonance;
    if (inResonance) {
      angelSys.ringUniforms.uResAge.value = resAge;
      angelSys.ringUniforms.uResGain.value = resGain;
      angelSys.ringUniforms.uTime.value = safeT;
      angelSys.ringUniforms.uPixel.value = safePixel;
      angelSys.ringUniforms.uTint.value.copy(tmpTint);

      crownDustSys.uniforms.uResAge.value = resAge;
      crownDustSys.uniforms.uResGain.value = resGain;
      crownDustSys.uniforms.uTime.value = safeT;
      crownDustSys.uniforms.uPixel.value = safePixel;
      crownDustSys.uniforms.uTint.value.copy(tmpTint);
    }

    // Gently warm the 4 hero angel ground pools in sync with the sweeping courtyard harmonic wave
    for (let i = 0; i < pools.length; i++) {
      let waveLift = 0;
      if (inResonance && i < angelSys.angelWaveOrders.length) {
        const dtWave = resAge - angelSys.angelWaveOrders[i] * 1.45;
        if (dtWave > 0) {
          waveLift = smooth(0.0, 0.34, dtWave) * (1 - smooth(0.55, 2.35, dtWave)) * resGain;
        }
      }
      pools[i].k = 0.24 * mix(0.75, 1.0, running) * (1.0 + 0.52 * waveLift);
    }
  }

  return {
    group,
    pickables,
    pools,
    contactStatic,
    reflectionProxies,
    triggerClockChime,
    triggerAngelResonance: triggerAngelResonanceInstance,
    crownDustPoints: crownDustSys.points,
    crownDustCount: crownDustSys.count,
    update,
  };
}
