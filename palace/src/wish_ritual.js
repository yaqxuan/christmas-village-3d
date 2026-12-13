// Interactive 3D Calligraphy Royal Silk Wish Lanterns (皇家锦绣祈愿天灯).
// Self-contained 3D lantern pool (max 6 active, <= 8 draw calls max, 0 when idle),
// live 512x256 gold-calligraphy CanvasTexture generator, trailing golden ember sparks,
// and a matching dark-gold frosted-glass wish composer <dialog id="wishDialog">.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, smooth, mix, GLSL_COMMON } from './util.js';
import { FOG, fogUniforms, createSkyStars } from './env.js';

const TAU = Math.PI * 2;
const MAX_LANTERNS = 6;
const MAX_EMBERS = 144;
const MAX_WISH_CHARS = 24;
const MAX_USER_WISH_STARS = 12;
const WISH_STAR_PICK_NDC_TOL = 0.055;
const CEILING_Y = 64.0;
const BASE_LIFETIME = 28.0;

const STYLE_ID = 'wishRitualStyle';
const DIALOG_ID = 'wishDialog';

export const WISH_PRESETS = [
  '明年下雪的时候，我还想和你一起看',
  '愿冬夜灯火，永远为你而亮',
  '岁岁平安 · 万事胜意',
  'Merry Christmas ✦',
];

export const SILK_STYLES = {
  crimson: {
    id: 'crimson',
    label: '宫廷朱红',
    swatch: 'linear-gradient(135deg, #a81c26, #e68a38)',
    topHex: '#5e0c16',
    midHex: '#9e1922',
    lowHex: '#d84e22',
    glowHex: '#f6ad49',
    borderHex: '#f5cc74',
    textTop: '#fff8de',
    textMid: '#f8d379',
    textBot: '#e5a43e',
    shadowRgba: 'rgba(42, 6, 4, 0.78)',
    warmTint: [1.18, 0.42, 0.14],
    emberCol: [1.88, 1.18, 0.42],
    styleIndex: 0.0,
    previewBg: 'linear-gradient(180deg, rgba(114, 18, 28, 0.92), rgba(188, 56, 28, 0.90) 68%, rgba(235, 146, 56, 0.88))',
  },
  gold: {
    id: 'gold',
    label: '香槟鎏金',
    swatch: 'linear-gradient(135deg, #c68d34, #fae09b)',
    topHex: '#5f3b11',
    midHex: '#a87225',
    lowHex: '#df9f3d',
    glowHex: '#ffe296',
    borderHex: '#fff0bf',
    textTop: '#fffdf2',
    textMid: '#ffe8a8',
    textBot: '#f0bc58',
    shadowRgba: 'rgba(54, 24, 5, 0.84)',
    warmTint: [1.22, 0.76, 0.24],
    emberCol: [1.94, 1.48, 0.62],
    styleIndex: 1.0,
    previewBg: 'linear-gradient(180deg, rgba(112, 72, 22, 0.92), rgba(182, 126, 40, 0.90) 68%, rgba(238, 188, 88, 0.88))',
  },
  indigo: {
    id: 'indigo',
    label: '极光靛蓝',
    swatch: 'linear-gradient(135deg, #163066, #3294a8)',
    topHex: '#0b183a',
    midHex: '#17366d',
    lowHex: '#24588c',
    glowHex: '#c68b44',
    borderHex: '#f4d58d',
    textTop: '#fff8e2',
    textMid: '#f9db8b',
    textBot: '#e3ae4f',
    shadowRgba: 'rgba(5, 11, 30, 0.86)',
    warmTint: [0.42, 0.78, 1.08],
    emberCol: [1.65, 1.42, 0.78],
    styleIndex: 2.0,
    previewBg: 'linear-gradient(180deg, rgba(14, 30, 68, 0.94), rgba(26, 62, 116, 0.92) 66%, rgba(62, 116, 134, 0.88))',
  },
};

const STYLE_ALIASES = {
  crimson: 'crimson',
  '宫廷朱红': 'crimson',
  red: 'crimson',
  gold: 'gold',
  '香槟鎏金': 'gold',
  champagne: 'gold',
  indigo: 'indigo',
  '极光靛蓝': 'indigo',
  aurora: 'indigo',
  blue: 'indigo',
};

function normalizeStyle(style) {
  if (typeof style !== 'string') return 'crimson';
  const key = style.trim().toLowerCase();
  return STYLE_ALIASES[key] || STYLE_ALIASES[style.trim()] || 'crimson';
}

function sanitizeWishText(raw, fallbackIdx = 0) {
  const cleaned = String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!cleaned) return WISH_PRESETS[fallbackIdx % WISH_PRESETS.length];
  return Array.from(cleaned).slice(0, MAX_WISH_CHARS).join('').trim()
    || WISH_PRESETS[fallbackIdx % WISH_PRESETS.length];
}

// Balance wish text into 1 or 2 poetic calligraphy lines for maximum legibility at 10-30m.
function wrapWishLines(text) {
  const chars = Array.from(text);
  const len = chars.length;
  if (len <= 6) return [text];

  // Prefer natural semantic separators near the middle (e.g. "岁岁平安 · 万事胜意")
  const seps = ['·', '•', '，', ',', '、', '—', '|', '/'];
  let bestIdx = -1;
  let bestDist = Infinity;
  const mid = len * 0.5;
  for (let i = 2; i < len - 2; i++) {
    if (seps.includes(chars[i])) {
      const d = Math.abs(i - mid);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
  }
  if (bestIdx >= 0 && bestDist <= len * 0.28) {
    const a = chars.slice(0, bestIdx).join('').trim();
    const b = chars.slice(bestIdx + 1).join('').trim();
    if (a && b) return [a, b];
  }

  // Next prefer whitespace word boundary (e.g. "Merry Christmas ✦")
  let spaceIdx = -1;
  let spaceDist = Infinity;
  for (let i = 2; i < len - 2; i++) {
    if (chars[i] === ' ') {
      const d = Math.abs(i - mid);
      if (d < spaceDist) {
        spaceDist = d;
        spaceIdx = i;
      }
    }
  }
  if (spaceIdx >= 0 && spaceDist <= len * 0.32) {
    const a = chars.slice(0, spaceIdx).join('').trim();
    const b = chars.slice(spaceIdx + 1).join('').trim();
    if (a && b) return [a, b];
  }

  // Otherwise split CJK / continuous strings evenly like a classical lantern couplet
  const cut = Math.ceil(len * 0.5);
  return [chars.slice(0, cut).join('').trim(), chars.slice(cut).join('').trim()];
}

// Sculpted octagonal Kongming silk silhouette (height ~0.92m silk, total ~1.05m with crown, width ~0.69m).
const SHADE_PROFILE = [
  [0.215, -0.44],
  [0.275, -0.32],
  [0.330, -0.11],
  [0.345, 0.12],
  [0.312, 0.32],
  [0.248, 0.43],
  [0.195, 0.48],
];

// Build an 8-sided tapered silk shade whose flat front panel (67.5..112.5 deg) faces +Z directly
// and whose UVs wrap cleanly 2x around 360 deg so BOTH front & back panels read left-to-right!
function buildSilkShadeGeometry() {
  const segs = 8;
  const rings = SHADE_PROFILE.length;
  const cols = segs + 1;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  // Compute smooth profile tangent slopes for outward normals
  const profNormals = SHADE_PROFILE.map(([r, y], j) => {
    const prev = SHADE_PROFILE[Math.max(0, j - 1)];
    const next = SHADE_PROFILE[Math.min(rings - 1, j + 1)];
    const dr = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const inv = 1 / Math.max(1e-6, Math.hypot(dr, dy));
    return [dy * inv, -dr * inv]; // outward radial + vertical normal components
  });

  for (let j = 0; j < rings; j++) {
    const [r, y] = SHADE_PROFILE[j];
    const [nr, ny] = profNormals[j];
    const v = (y - SHADE_PROFILE[0][1]) / (SHADE_PROFILE[rings - 1][1] - SHADE_PROFILE[0][1]);
    for (let k = 0; k < cols; k++) {
      // Offset by PI/8 so front center (+Z, angle = PI/2) lands squarely on a flat facet!
      const angle = (k * TAU) / segs + Math.PI / segs;
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);
      // At angle = 0 -> (-r, y, 0); angle = PI/2 -> (0, y, +r) front; angle = PI -> (+r, y, 0)
      const x = -r * ca;
      const z = r * sa;
      positions.push(x, y, z);
      normals.push(-nr * ca, ny, nr * sa);
      // u increases from left -> right on BOTH front (u: 0..1) and back (u: 1..2)
      uvs.push(angle / Math.PI, v);
    }
  }

  for (let j = 0; j < rings - 1; j++) {
    for (let k = 0; k < segs; k++) {
      const a = j * cols + k;
      const b = a + 1;
      const c = (j + 1) * cols + k;
      const d = c + 1;
      // CCW outward winding
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

// Helper to normalize a sub-geometry with part ID (0=ebony, 1=gold/tassel, 2=flame) and tassel sway factor.
function tagHardwarePart(rawGeo, partId, swayTopY = null, swayBotY = null) {
  const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (g.attributes.uv) g.deleteAttribute('uv');
  const pos = g.attributes.position;
  const count = pos.count;
  const partArr = new Float32Array(count).fill(partId);
  const swayArr = new Float32Array(count);
  if (swayTopY !== null && swayBotY !== null) {
    const span = Math.max(1e-5, swayTopY - swayBotY);
    for (let i = 0; i < count; i++) {
      const y = pos.getY(i);
      const t = clamp((swayTopY - y) / span, 0, 1);
      swayArr[i] = t * t;
    }
  }
  g.setAttribute('aPart', new THREE.BufferAttribute(partArr, 1));
  g.setAttribute('aSway', new THREE.BufferAttribute(swayArr, 1));
  rawGeo.dispose();
  return g;
}

// Single merged geometry for dark-ebony carved wood rims & corner ribs, antique-gold crown & swaying tassel,
// and internal glowing amber flame core (all rendered in 1 InstancedMesh draw call across all active lanterns!).
function buildHardwareFlameGeometry() {
  const parts = [];
  const segs = 8;
  const rotOff = Math.PI / segs;

  // --- PART 0: Dark-Ebony Carved Wood Frames ---
  // Top stepped carved wood collar rim
  const topRim = new THREE.CylinderGeometry(0.208, 0.222, 0.046, segs);
  topRim.rotateY(rotOff);
  topRim.translate(0, 0.492, 0);
  parts.push(tagHardwarePart(topRim, 0));

  const topEave = new THREE.CylinderGeometry(0.175, 0.236, 0.032, segs);
  topEave.rotateY(rotOff);
  topEave.translate(0, 0.526, 0);
  parts.push(tagHardwarePart(topEave, 0));

  // Bottom carved wood mouth collar (open cylinder + flanged lip)
  const botRim = new THREE.CylinderGeometry(0.224, 0.214, 0.044, segs, 1, true);
  botRim.rotateY(rotOff);
  botRim.translate(0, -0.442, 0);
  parts.push(tagHardwarePart(botRim, 0));

  const botRing = new THREE.TorusGeometry(0.214, 0.016, 6, segs);
  botRing.rotateX(Math.PI * 0.5);
  botRing.rotateY(rotOff);
  botRing.translate(0, -0.456, 0);
  parts.push(tagHardwarePart(botRing, 0));

  // 8 slender carved ebony ribs hugging the exact octagonal shade corners
  for (let k = 0; k < segs; k++) {
    const angle = (k * TAU) / segs + rotOff;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const pts = SHADE_PROFILE.map(([r, y]) => new THREE.Vector3(-(r + 0.005) * ca, y, (r + 0.005) * sa));
    const rib = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.009, 4, false);
    parts.push(tagHardwarePart(rib, 0));
  }

  // --- PART 1: Antique Champagne-Gold Filigree, Crown Finial & Swaying Tassel ---
  // Gilded upper trim ring & lotus spire finial (top reaches ~+0.61m -> total body height ~1.05m)
  const goldTrimTop = new THREE.TorusGeometry(0.224, 0.009, 5, segs);
  goldTrimTop.rotateX(Math.PI * 0.5);
  goldTrimTop.rotateY(rotOff);
  goldTrimTop.translate(0, 0.474, 0);
  parts.push(tagHardwarePart(goldTrimTop, 1));

  const goldTrimBot = new THREE.TorusGeometry(0.222, 0.008, 5, segs);
  goldTrimBot.rotateX(Math.PI * 0.5);
  goldTrimBot.rotateY(rotOff);
  goldTrimBot.translate(0, -0.422, 0);
  parts.push(tagHardwarePart(goldTrimBot, 1));

  const crownCap = new THREE.ConeGeometry(0.115, 0.068, segs);
  crownCap.rotateY(rotOff);
  crownCap.translate(0, 0.562, 0);
  parts.push(tagHardwarePart(crownCap, 1));

  const finialRing = new THREE.TorusGeometry(0.028, 0.007, 5, 10);
  finialRing.translate(0, 0.606, 0);
  parts.push(tagHardwarePart(finialRing, 1));

  // Bottom fine gold burner cross-wires
  for (let i = 0; i < 4; i++) {
    const wire = new THREE.BoxGeometry(0.42, 0.008, 0.008);
    wire.rotateY((i * Math.PI) / 4);
    wire.translate(0, -0.448, 0);
    parts.push(tagHardwarePart(wire, 1));
  }

  // Hanging golden silk tassel fringe + royal knot bead below the bottom collar (y: -0.45 -> -0.76)
  const tasselCord = new THREE.CylinderGeometry(0.007, 0.007, 0.075, 5);
  tasselCord.translate(0, -0.486, 0);
  parts.push(tagHardwarePart(tasselCord, 1, -0.45, -0.76));

  const tasselBead = new THREE.SphereGeometry(0.028, 7, 6);
  tasselBead.scale(1.0, 1.15, 1.0);
  tasselBead.translate(0, -0.532, 0);
  parts.push(tagHardwarePart(tasselBead, 1, -0.45, -0.76));

  const tasselCap = new THREE.CylinderGeometry(0.016, 0.032, 0.035, 8);
  tasselCap.translate(0, -0.568, 0);
  parts.push(tagHardwarePart(tasselCap, 1, -0.45, -0.76));

  const tasselSkirt = new THREE.CylinderGeometry(0.024, 0.048, 0.175, 10, 4, false);
  tasselSkirt.translate(0, -0.668, 0);
  parts.push(tagHardwarePart(tasselSkirt, 1, -0.45, -0.76));

  // --- PART 2: Internal Glowing Amber Flame Core ---
  const flame = new THREE.SphereGeometry(0.056, 8, 7);
  const fPos = flame.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const fx = fPos.getX(i);
    const fy = fPos.getY(i);
    const fz = fPos.getZ(i);
    // Sculpt into an upright tapered candle teardrop
    const normY = clamp((fy / 0.056 + 1) * 0.5, 0, 1);
    const taper = mix(1.08, 0.24, normY * normY);
    fPos.setXYZ(i, fx * taper, fy * 1.55, fz * taper);
  }
  flame.computeVertexNormals();
  flame.translate(0, -0.34, 0);
  parts.push(tagHardwarePart(flame, 2));

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

// Draw a delicate auspicious cloud scroll (祥云纹) corner ornament in aspect-compensated space.
function drawCornerCloud(ctx, x, y, sx, sy, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(26, 0);
  ctx.quadraticCurveTo(33, 0, 33, 6);
  ctx.quadraticCurveTo(33, 12, 26, 12);
  ctx.quadraticCurveTo(21, 12, 21, 8);
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 24);
  ctx.quadraticCurveTo(0, 31, 6, 31);
  ctx.quadraticCurveTo(12, 31, 12, 24);
  ctx.quadraticCurveTo(12, 19, 8, 19);
  ctx.stroke();

  // Tiny accent diamond at the inner corner
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(10, 6);
  ctx.lineTo(13.5, 9.5);
  ctx.lineTo(10, 13);
  ctx.lineTo(6.5, 9.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Draw the Imperial Winter 8-pointed Star motif above/below the calligraphy.
function drawImperialStar(ctx, cx, cy, rOuter, rInner, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8 - Math.PI * 0.5;
    const r = i % 2 === 0 ? (i % 4 === 0 ? rOuter : rOuter * 0.68) : rInner;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Paint a crisp 512x256 live Royal Silk & Gold-Calligraphy CanvasTexture (with Node-safe fallback).
function createCalligraphyTexture(text, styleKey) {
  const st = SILK_STYLES[styleKey] || SILK_STYLES.crimson;

  // Headless Node smoke-test fallback when DOM canvas is absent
  if (typeof document === 'undefined') {
    const data = new Uint8Array(4 * 4 * 4);
    const c = new THREE.Color(st.midHex);
    const r = Math.round(c.r * 255);
    const g = Math.round(c.g * 255);
    const b = Math.round(c.b * 255);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
    }
    const tex = new THREE.DataTexture(data, 4, 4, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    return tex;
  }

  // 1) Rich translucent silk vertical gradient illuminated warmly from the internal flame below
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0.0, st.topHex);
  bg.addColorStop(0.28, st.midHex);
  bg.addColorStop(0.72, st.lowHex);
  bg.addColorStop(1.0, st.glowHex);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle warm radial flame bloom centered near the lower belly
  const glow = ctx.createRadialGradient(256, 206, 18, 256, 178, 235);
  glow.addColorStop(0.0, 'rgba(255, 224, 150, 0.36)');
  glow.addColorStop(0.5, 'rgba(255, 176, 86, 0.14)');
  glow.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 512, 256);

  // 2) Fine woven silk weft grain + subtle imperial brocade lattice
  ctx.fillStyle = 'rgba(255, 240, 204, 0.045)';
  for (let y = 0; y < 256; y += 3) {
    ctx.fillRect(0, y, 512, 1);
  }
  ctx.strokeStyle = 'rgba(255, 226, 160, 0.075)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = -256; x < 768; x += 48) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 256, 256);
    ctx.moveTo(x + 256, 0);
    ctx.lineTo(x, 256);
  }
  ctx.stroke();

  // 3) Top, bottom, and seamless vertical gold-leaf brocade trim bands
  ctx.strokeStyle = st.borderHex;
  ctx.globalAlpha = 0.78;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, 14); ctx.lineTo(512, 14);
  ctx.moveTo(0, 242); ctx.lineTo(512, 242);
  ctx.stroke();

  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, 20); ctx.lineTo(512, 20);
  ctx.moveTo(0, 236); ctx.lineTo(512, 236);
  // Subtle seamless side trim near u = 0 / 1
  ctx.moveTo(5, 14); ctx.lineTo(5, 242);
  ctx.moveTo(507, 14); ctx.lineTo(507, 242);
  ctx.stroke();
  ctx.globalAlpha = 1.0;

  // 4) Compensate for the 512x256-to-half-circumference aspect ratio (1.72x more px/m in X than Y)
  // so clouds, star motif, and Chinese/English calligraphy render with exact 1:1 physical proportions!
  const aspectCompX = 1.72;
  ctx.save();
  ctx.translate(256, 128);
  ctx.scale(aspectCompX, 1.0);

  // Delicate gilded central cartouche corners (virtual space: x in [-112, +112], y in [-96, +96])
  ctx.globalAlpha = 0.86;
  drawCornerCloud(ctx, -108, -94, 1, 1, st.borderHex);
  drawCornerCloud(ctx, 108, -94, -1, 1, st.borderHex);
  drawCornerCloud(ctx, -108, 94, 1, -1, st.borderHex);
  drawCornerCloud(ctx, 108, 94, -1, -1, st.borderHex);

  // Imperial Winter Star emblem above calligraphy + matching filigree flourish below
  drawImperialStar(ctx, 0, -76, 11.5, 3.6, st.borderHex);
  ctx.strokeStyle = st.borderHex;
  ctx.globalAlpha = 0.62;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-42, -76); ctx.lineTo(-17, -76);
  ctx.moveTo(17, -76); ctx.lineTo(42, -76);
  ctx.moveTo(-34, 78); ctx.lineTo(-10, 78);
  ctx.moveTo(10, 78); ctx.lineTo(34, 78);
  ctx.stroke();
  drawImperialStar(ctx, 0, 78, 6.2, 2.2, st.borderHex);
  ctx.globalAlpha = 1.0;

  // 5) Crisp Golden Chinese/English Calligraphy (1 or 2 auto-wrapped lines)
  const lines = wrapWishLines(text);
  const maxTextW = 196;
  const fontFamily = '"STKaiti", "Kaiti SC", "Songti SC", "PingFang SC", "Noto Serif SC", Georgia, serif';
  let fontSize = lines.length === 1 ? 44 : 40;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  while (fontSize > 16) {
    ctx.font = `700 ${fontSize}px ${fontFamily}`;
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
    if (widest <= maxTextW) break;
    fontSize -= 2;
  }
  ctx.font = `700 ${fontSize}px ${fontFamily}`;

  const textGrad = ctx.createLinearGradient(0, -52, 0, 56);
  textGrad.addColorStop(0.0, st.textTop);
  textGrad.addColorStop(0.55, st.textMid);
  textGrad.addColorStop(1.0, st.textBot);

  const lineGap = fontSize * 1.24;
  const startY = lines.length === 1 ? 2 : -lineGap * 0.5 + 2;

  for (let i = 0; i < lines.length; i++) {
    const ly = startY + i * lineGap;
    // Deep lacquer drop shadow so gold calligraphy pops clearly from 10-30m
    ctx.save();
    ctx.shadowColor = st.shadowRgba;
    ctx.shadowBlur = 7;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 2.5;
    ctx.strokeStyle = st.shadowRgba;
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.strokeText(lines[i], 0, ly);
    ctx.fillStyle = textGrad;
    ctx.fillText(lines[i], 0, ly);
    ctx.restore();

    // Fine bright gold-leaf highlight pass
    ctx.fillStyle = textGrad;
    ctx.fillText(lines[i], 0, ly);
  }

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Create per-slot translucent silk ShaderMaterial with internal flame backlight, rib depth, & fog.
function createSilkMaterial(tex, styleCfg, phase) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: tex },
      uTime: { value: 0 },
      uPhase: { value: phase },
      uFade: { value: 0 },
      uWarmTint: { value: new THREE.Vector3(...styleCfg.warmTint) },
      ...fogUniforms,
    },
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNorm = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uPhase;
      uniform float uFade;
      uniform vec3 uWarmTint;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;

      void main() {
        if (uFade <= 0.002) discard;
        vec3 baseTex = texture2D(uMap, vUv).rgb;

        // Multi-harmonic warm candle flame pulse inside the silk shade
        float drift = sin(uTime * 1.7 + uPhase);
        float pulse = 0.94 + 0.044 * sin(uTime * 5.1 + uPhase + drift)
                           + 0.020 * sin(uTime * 11.3 + uPhase * 2.7);

        // Soft vertical crease along the 8 octagonal panel seams for crisp 3D volume
        float panelCoord = fract(vUv.x * 4.0) - 0.5;
        float ribShade = 0.87 + 0.13 * cos(panelCoord * 3.14159);

        // Internal flame transmission peaks near the lower belly
        float hOff = vUv.y - 0.22 - 0.022 * drift;
        float flameGlow = exp(-3.4 * hOff * hOff);

        // Detect bright gilded calligraphy / filigree pixels for subtle gold-leaf shimmer
        float luma = dot(baseTex, vec3(0.299, 0.587, 0.114));
        float goldMask = smoothstep(0.56, 0.88, luma) * smoothstep(0.05, 0.35, baseTex.r - baseTex.b * 0.45);

        vec3 viewDir = safeNormalize3(cameraPosition - vWorldPos);
        float ndv = abs(dot(safeNormalize3(vWorldNorm), viewDir));
        float rimSilk = mix(0.86, 1.14, smoothstep(0.12, 0.85, ndv));

        vec3 col = baseTex * (0.95 + 0.58 * flameGlow) * ribShade * rimSilk;
        col += uWarmTint * (0.42 * flameGlow + 0.18 * exp(-18.0 * hOff * hOff));
        col += vec3(0.42, 0.30, 0.09) * goldMask * (0.85 + 0.25 * sin(uTime * 3.2 + uPhase + vUv.x * 6.283));
        col *= pulse;

        // Gentle atmospheric distance blend while keeping high-altitude lanterns warmly luminous
        float dist = length(vWorldPos - cameraPosition);
        vec3 fogged = applyFog(col, dist * 0.62, vWorldPos);
        col = mix(col, fogged, 0.52);

        gl_FragColor = vec4(clamp(col, 0.0, 2.0), 0.94 * uFade);
      }
    `,
  });
}

// Single InstancedMesh shader for carved ebony rims, champagne-gold crown/tassel, and glowing amber flame core.
function createHardwareFlameMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uWind: { value: new THREE.Vector2(0.15, 0.0) },
      ...fogUniforms,
    },
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute float aPart;
      attribute float aSway;
      attribute float aPhase;
      attribute float aFade;
      attribute float aStyle;
      uniform float uTime;
      uniform vec2 uWind;
      varying float vPart;
      varying float vFade;
      varying float vPhase;
      varying float vStyle;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;

      void main() {
        vPart = aPart;
        vFade = aFade;
        vPhase = aPhase;
        vStyle = aStyle;

        vec3 localPos = position;
        // Subtle breeze sway on the hanging golden tassel fringe
        if (aSway > 0.001) {
          float sw = sin(uTime * 2.6 + aPhase) * 0.045 + uWind.x * 0.08;
          float swZ = cos(uTime * 2.1 + aPhase * 1.4) * 0.032 + uWind.y * 0.06;
          localPos.x += sw * aSway;
          localPos.z += swZ * aSway;
        }
        // Subtle live flicker dance on the internal flame teardrop
        if (aPart > 1.5) {
          float fl = sin(uTime * 12.4 + aPhase * 3.1) * 0.055;
          localPos.x *= 1.0 + fl;
          localPos.z *= 1.0 - fl * 0.7;
          localPos.y += sin(uTime * 8.7 + aPhase) * 0.009;
        }

        vec4 wp = modelMatrix * instanceMatrix * vec4(localPos, 1.0);
        vWorldPos = wp.xyz;
        vWorldNorm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform float uTime;
      varying float vPart;
      varying float vFade;
      varying float vPhase;
      varying float vStyle;
      varying vec3 vWorldPos;
      varying vec3 vWorldNorm;

      void main() {
        if (vFade <= 0.002) discard;
        vec3 nrm = safeNormalize3(vWorldNorm);
        vec3 viewDir = safeNormalize3(cameraPosition - vWorldPos);
        vec3 keyDir = safeNormalize3(vec3(0.32, 0.78, 0.54));
        vec3 halfVec = safeNormalize3(keyDir + viewDir);

        float ndl = max(dot(nrm, keyDir), 0.0);
        float rim = safePow(1.0 - abs(dot(nrm, viewDir)), 2.4);
        float spec = safePow(max(dot(nrm, halfVec), 0.0), 26.0);
        float pulse = 0.92 + 0.08 * sin(uTime * 6.8 + vPhase);

        vec3 col;
        if (vPart > 1.5) {
          // Part 2: Glowing internal amber flame core (HDR <= 1.98)
          float core = clamp(abs(dot(nrm, viewDir)), 0.0, 1.0);
          vec3 outerFlame = vec3(1.88, 0.86, 0.20);
          vec3 innerFlame = vec3(1.98, 1.72, 0.94);
          col = mix(outerFlame, innerFlame, safePow(core, 0.85)) * (0.94 + 0.09 * pulse);
        } else if (vPart > 0.5) {
          // Part 1: Antique champagne-gold crown, filigree & hanging tassel
          vec3 goldBase = mix(vec3(0.82, 0.58, 0.22), vec3(0.95, 0.78, 0.40), smoothstep(0.4, 1.2, vStyle));
          vec3 flameBounce = vec3(0.48, 0.24, 0.07) * pulse;
          col = goldBase * (0.42 + 0.65 * ndl) + vec3(1.25, 0.98, 0.52) * spec * 0.75 + flameBounce * 0.55 + goldBase * rim * 0.32;
        } else {
          // Part 0: Carved dark-ebony lacquer wood rims & ribs with warm inner flame reflection
          vec3 ebony = vec3(0.11, 0.065, 0.045);
          vec3 warmGlow = vec3(0.55, 0.24, 0.08) * pulse;
          col = ebony * (0.48 + 0.72 * ndl) + vec3(0.65, 0.46, 0.24) * spec * 0.34 + warmGlow * (0.30 + 0.40 * rim);
        }

        float dist = length(vWorldPos - cameraPosition);
        col = mix(col, applyFog(col, dist * 0.65, vWorldPos), 0.55);
        gl_FragColor = vec4(clamp(col, 0.0, 2.0), vFade);
      }
    `,
  });
}

// Single shared Points system for soft trailing golden ember sparks (depthWrite: false, HDR <= 2.0).
function createEmberSystem() {
  const geo = new THREE.BufferGeometry();
  const posArr = new Float32Array(MAX_EMBERS * 3);
  const colArr = new Float32Array(MAX_EMBERS * 3);
  const sizeArr = new Float32Array(MAX_EMBERS);
  const alphaArr = new Float32Array(MAX_EMBERS);

  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colArr, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphaArr, 1));
  geo.setDrawRange(0, 0);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aAlpha;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vColor = aColor;
        vAlpha = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float dist = max(1.0, -mv.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (195.0 / dist), 1.5, 22.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        if (vAlpha <= 0.004) discard;
        vec2 p = gl_PointCoord - vec2(0.5);
        float r2 = dot(p, p);
        if (r2 > 0.25) discard;
        float core = exp(-r2 * 18.0);
        float halo = (1.0 - smoothstep(0.0, 0.25, r2)) * 0.45;
        float mask = core + halo;
        vec3 col = clamp(vColor * (0.75 + 0.65 * core), 0.0, 2.0);
        gl_FragColor = vec4(col, clamp(mask * vAlpha, 0.0, 1.0));
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  points.renderOrder = 4;

  return { points, geo, mat, posArr, colArr, sizeArr, alphaArr };
}

// Scoped dark-gold frosted-glass CSS for <dialog id="wishDialog" class="sheet">.
const WISH_DIALOG_CSS = /* css */`
#${DIALOG_ID} {
  z-index: 8;
  width: min(468px, calc(100vw - 28px));
}
body.pure #${DIALOG_ID},
body.clean #${DIALOG_ID} {
  display: none !important;
}
#${DIALOG_ID} .wr-preview {
  position: relative;
  border-radius: 14px;
  padding: 15px 18px 14px;
  text-align: center;
  border: 1px solid rgba(245, 206, 122, 0.48);
  box-shadow: inset 0 0 28px rgba(255, 194, 96, 0.18), 0 10px 26px rgba(0, 0, 0, 0.36);
  overflow: hidden;
  transition: background 0.28s ease;
}
#${DIALOG_ID} .wr-preview::before {
  content: "";
  position: absolute;
  inset: 5px;
  border-radius: 10px;
  border: 1px solid rgba(255, 228, 166, 0.32);
  pointer-events: none;
}
#${DIALOG_ID} .wr-preview-star {
  font-size: 11px;
  color: rgba(255, 232, 174, 0.85);
  letter-spacing: 0.24em;
  margin-bottom: 5px;
}
#${DIALOG_ID} .wr-preview-text {
  font-family: "STKaiti", "Kaiti SC", "Songti SC", Georgia, serif;
  font-size: 19px;
  font-weight: 700;
  line-height: 1.42;
  color: #fff6dc;
  text-shadow: 0 2px 10px rgba(32, 6, 4, 0.72), 0 0 14px rgba(255, 208, 120, 0.32);
  min-height: 28px;
  word-break: break-word;
}
#${DIALOG_ID} .wr-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
#${DIALOG_ID} .wr-count {
  font-size: 11px;
  color: rgba(246, 234, 210, 0.58);
  font-variant-numeric: tabular-nums;
}
#${DIALOG_ID} .wr-section-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--gold, #e8c27a);
  letter-spacing: 0.03em;
  margin-bottom: 6px;
}
#${DIALOG_ID} .wr-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}
#${DIALOG_ID} .wr-chip {
  all: unset;
  cursor: pointer;
  padding: 6px 11px;
  border-radius: 999px;
  font-size: 12px;
  color: rgba(246, 234, 210, 0.88);
  background: rgba(255, 255, 255, 0.055);
  border: 1px solid rgba(255, 220, 160, 0.18);
  transition: background 0.18s, border-color 0.18s, color 0.18s, transform 0.14s;
}
#${DIALOG_ID} .wr-chip:hover {
  background: rgba(232, 194, 122, 0.18);
  border-color: rgba(232, 194, 122, 0.46);
  color: #fff8ea;
}
#${DIALOG_ID} .wr-chip:active {
  transform: scale(0.96);
}
#${DIALOG_ID} .wr-chip.active {
  background: rgba(232, 194, 122, 0.28);
  border-color: rgba(232, 194, 122, 0.72);
  color: #fff8ea;
}
#${DIALOG_ID} .wr-styles {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
#${DIALOG_ID} .wr-style-btn {
  all: unset;
  cursor: pointer;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 8px 10px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 500;
  color: rgba(246, 234, 210, 0.86);
  background: rgba(255, 255, 255, 0.045);
  border: 1px solid rgba(255, 220, 160, 0.16);
  transition: background 0.18s, border-color 0.18s, box-shadow 0.18s, transform 0.14s;
}
#${DIALOG_ID} .wr-style-btn:hover {
  background: rgba(232, 194, 122, 0.14);
  border-color: rgba(232, 194, 122, 0.44);
  color: #fff;
}
#${DIALOG_ID} .wr-style-btn.active {
  background: rgba(232, 194, 122, 0.24);
  border-color: rgba(232, 194, 122, 0.78);
  color: #fff8ea;
  box-shadow: 0 0 16px rgba(232, 194, 122, 0.18);
  font-weight: 600;
}
#${DIALOG_ID} .wr-swatch {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  border: 1px solid rgba(255, 240, 200, 0.55);
  flex-shrink: 0;
}
#${DIALOG_ID} .wr-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 2px;
}
#${DIALOG_ID} .wr-status {
  font-size: 11.5px;
  color: rgba(246, 234, 210, 0.64);
}
#${DIALOG_ID} .wr-submit {
  all: unset;
  cursor: pointer;
  padding: 9px 18px;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.03em;
  color: #fff8ec;
  background: linear-gradient(135deg, rgba(186, 36, 58, 0.92), rgba(218, 152, 66, 0.92));
  border: 1px solid rgba(255, 228, 174, 0.56);
  box-shadow: 0 6px 22px rgba(196, 86, 44, 0.34);
  transition: filter 0.18s, transform 0.14s, box-shadow 0.18s;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
#${DIALOG_ID} .wr-submit:hover {
  filter: brightness(1.1);
  box-shadow: 0 8px 26px rgba(224, 134, 58, 0.44);
}
#${DIALOG_ID} .wr-submit:active {
  transform: scale(0.96);
}
`;

export function createWishRitual(scene, opts = {}) {
  const onLaunch = typeof opts?.onLaunch === 'function' ? opts.onLaunch : null;
  let onPulseStar = typeof opts?.onPulseStar === 'function' ? opts.onPulseStar : null;
  const group = new THREE.Group();
  group.name = 'WishRitualLanterns';
  if (scene && typeof scene.add === 'function') scene.add(group);

  // Shared 3D geometry & pooled resources
  const shadeGeo = buildSilkShadeGeometry();
  const hardwareFlameGeo = buildHardwareFlameGeometry();

  const phaseAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LANTERNS), 1);
  const fadeAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LANTERNS), 1);
  const styleAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LANTERNS), 1);
  hardwareFlameGeo.setAttribute('aPhase', phaseAttr);
  hardwareFlameGeo.setAttribute('aFade', fadeAttr);
  hardwareFlameGeo.setAttribute('aStyle', styleAttr);

  const hardwareFlameMat = createHardwareFlameMaterial();
  const hardwareFlameBatch = new THREE.InstancedMesh(hardwareFlameGeo, hardwareFlameMat, MAX_LANTERNS);
  hardwareFlameBatch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  hardwareFlameBatch.frustumCulled = false;
  hardwareFlameBatch.count = 0;
  hardwareFlameBatch.visible = false;
  hardwareFlameBatch.renderOrder = 2;
  group.add(hardwareFlameBatch);

  const emberSys = createEmberSystem();
  group.add(emberSys.points);

  // Pooled 6 Hero Wish Lantern slots (0 draw calls when idle!)
  const slots = [];
  for (let i = 0; i < MAX_LANTERNS; i++) {
    const dummyTex = null;
    const mat = createSilkMaterial(dummyTex, SILK_STYLES.crimson, i * 1.13);
    const mesh = new THREE.Mesh(shadeGeo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    group.add(mesh);

    slots.push({
      index: i,
      active: false,
      mesh,
      mat,
      tex: null,
      text: '',
      style: 'crimson',
      pos: new THREE.Vector3(),
      baseX: 0,
      launchX: 0,
      baseZ: 15.2,
      rotY: 0,
      spin: 0.18,
      age: 0,
      maxAge: BASE_LIFETIME,
      phase: i * 1.37,
      swayAmp: 0.36,
      riseBase: 0.58,
      riseCruise: 2.05,
      driftX: 0,
      driftZ: -0.18,
      scale: 1.0,
      fade: 0,
      nextEmber: 0,
      launchOrder: 0,
      isUserWish: false,
    });
  }

  // Ember particle state pool & personal wish-star echo registry (latest 12, newest first)
  const embers = [];
  const userWishStars = [];
  const dummyObj = new THREE.Object3D();
  const _camPos = new THREE.Vector3();
  const _camFwd = new THREE.Vector3();
  const _projVec = new THREE.Vector3();

  let simTime = 0;
  let totalLaunched = 0;
  let activeCount = 0;
  let rngState = 20261225;
  function nextRand() {
    rngState = (rngState + 0x6d2b79f5) | 0;
    let r = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  }

  const stats = {
    maxLanterns: MAX_LANTERNS,
    activeCount: 0,
    totalLaunched: 0,
    activeEmbers: 0,
    wishStars: 0,
    userWishStars: 0,
    drawCalls: 0,
    lastWish: null,
    lastUserWish: null,
  };

  // Append to the palace's existing Points draw. In a standalone scene,
  // create the same star field lazily when the first wish reaches the sky.
  const palaceStars = scene?.getObjectByName?.('PalaceSkyStars');
  const originalSky = palaceStars?.geometry;
  const baseCount = originalSky?.attributes.position.count ?? 0;
  let stars = palaceStars;

  function addWishStar(slot) {
    if (!stars) {
      stars = createSkyStars({
        uTime: { value: simTime }, uPixel: { value: 0.001 },
        uSkyHor: fogUniforms.uFogSkyHor, uMoonHalo: fogUniforms.uFogMoonHalo,
        uMoonPulse: { value: 0 }, uAurora: { value: 0 },
      });
      (scene ?? group).add(stars);
    }
    const index = baseCount + stats.wishStars;
    if (index >= stars.geometry.attributes.position.count) {
      const old = stars.geometry;
      const next = new THREE.BufferGeometry();
      const capacity = Math.max(16, index * 2);
      for (const name of ['position', 'aMeta']) {
        const attr = old.attributes[name];
        const data = new Float32Array(capacity * attr.itemSize);
        data.set(attr.array);
        next.setAttribute(name, new THREE.BufferAttribute(data, attr.itemSize));
      }
      stars.geometry = next;
      if (old !== originalSky) old.dispose();
    }

    // Scatter successive wishes across both shoulders of the northern sky.
    const side = Math.sign(slot.launchX) || 1;
    const az = side * (0.27 + 0.25 * ((slot.launchOrder * 0.618034) % 1));
    const el = 0.395 + 0.076 * ((slot.launchOrder * 0.414214) % 1);
    const radius = 459 * Math.cos(el);
    const sx = Math.sin(az) * radius;
    const sy = 459 * Math.sin(el);
    const sz = -Math.cos(az) * radius;
    const { position, aMeta } = stars.geometry.attributes;
    position.setXYZ(index, sx, sy, sz);
    // Negative aMeta.w marks a wish star (< 0) and encodes -(starIdx + 1) for GLSL100 pulse matching.
    aMeta.setXYZW(index, 1.85, slot.style === 'indigo' ? 0.18 : 0.96, slot.phase / TAU, -(index + 1));
    position.needsUpdate = aMeta.needsUpdate = true;
    stars.geometry.setDrawRange(0, index + 1);
    stats.wishStars++;

    // Record personal user wishes separately so automated show lanterns never overwrite them.
    if (slot.isUserWish) {
      const dir = new THREE.Vector3(sx, sy, sz).normalize();
      const rec = {
        dir,
        text: slot.text,
        style: slot.style,
        starIdx: index,
        createdAt: simTime,
      };
      userWishStars.unshift(rec);
      if (userWishStars.length > MAX_USER_WISH_STARS) userWishStars.length = MAX_USER_WISH_STARS;
      stats.userWishStars = userWishStars.length;
      stats.lastUserWish = { text: rec.text, style: rec.style, starIdx: rec.starIdx };
      onPulseStar?.(index, simTime);
    }
    return index;
  }

  function syncStats() {
    stats.activeCount = activeCount;
    stats.totalLaunched = totalLaunched;
    stats.activeEmbers = embers.length;
    stats.drawCalls = activeCount > 0
      ? activeCount + 1 + (embers.length > 0 ? 1 : 0)
      : (embers.length > 0 ? 1 : 0);
  }

  function releaseSlotTexture(slot) {
    if (slot.tex) {
      slot.tex.dispose();
      slot.tex = null;
      slot.mat.uniforms.uMap.value = null;
    }
  }

  function deactivateSlot(slot) {
    if (!slot.active) return;
    // Preserve the wish even when a seventh launch retires the oldest slot.
    addWishStar(slot);
    slot.active = false;
    slot.fade = 0;
    slot.mesh.visible = false;
    slot.mat.uniforms.uFade.value = 0;
    releaseSlotTexture(slot);
    activeCount = Math.max(0, activeCount - 1);
  }

  function spawnEmber(x, y, z, col) {
    if (embers.length >= MAX_EMBERS) embers.shift();
    embers.push({
      x: x + (nextRand() - 0.5) * 0.18,
      y: y + (nextRand() - 0.5) * 0.08,
      z: z + (nextRand() - 0.5) * 0.18,
      vx: (nextRand() - 0.5) * 0.34,
      vy: -0.22 + nextRand() * 0.44,
      vz: (nextRand() - 0.5) * 0.34,
      age: 0,
      maxAge: 1.35 + nextRand() * 0.95,
      size: 0.10 + nextRand() * 0.11,
      phase: nextRand() * TAU,
      col,
    });
  }

  function pickSlotForLaunch() {
    for (let i = 0; i < MAX_LANTERNS; i++) {
      if (!slots[i].active) return slots[i];
    }
    // Pool full: recycle the oldest active Hero Wish Lantern cleanly
    let oldest = slots[0];
    for (let i = 1; i < MAX_LANTERNS; i++) {
      if (slots[i].launchOrder < oldest.launchOrder) oldest = slots[i];
    }
    deactivateSlot(oldest);
    return oldest;
  }

  function syncInstanceBuffers() {
    let idx = 0;
    for (let i = 0; i < MAX_LANTERNS; i++) {
      const slot = slots[i];
      if (!slot.active) continue;
      dummyObj.position.copy(slot.pos);
      dummyObj.rotation.copy(slot.mesh.rotation);
      dummyObj.scale.copy(slot.mesh.scale);
      dummyObj.updateMatrix();
      hardwareFlameBatch.setMatrixAt(idx, dummyObj.matrix);
      phaseAttr.setX(idx, slot.phase);
      fadeAttr.setX(idx, slot.fade);
      styleAttr.setX(idx, SILK_STYLES[slot.style].styleIndex);
      idx++;
    }
    hardwareFlameBatch.count = idx;
    hardwareFlameBatch.visible = idx > 0;
    if (idx > 0) {
      hardwareFlameBatch.instanceMatrix.needsUpdate = true;
      phaseAttr.needsUpdate = true;
      fadeAttr.needsUpdate = true;
      styleAttr.needsUpdate = true;
    }
  }

  function syncEmberBuffers() {
    const n = embers.length;
    if (n === 0) {
      emberSys.geo.setDrawRange(0, 0);
      emberSys.points.visible = false;
      return;
    }
    const { posArr, colArr, sizeArr, alphaArr } = emberSys;
    for (let i = 0; i < n; i++) {
      const e = embers[i];
      const u = clamp(e.age / e.maxAge, 0, 1);
      const fade = smooth(0, 0.16, u) * (1 - smooth(0.45, 1.0, u));
      const twinkle = 0.78 + 0.22 * Math.sin(simTime * 11.5 + e.phase);
      const i3 = i * 3;
      posArr[i3] = e.x;
      posArr[i3 + 1] = e.y;
      posArr[i3 + 2] = e.z;
      colArr[i3] = e.col[0];
      colArr[i3 + 1] = e.col[1];
      colArr[i3 + 2] = e.col[2];
      sizeArr[i] = e.size * (1.0 - 0.35 * u);
      alphaArr[i] = clamp(fade * twinkle, 0, 1);
    }
    emberSys.geo.attributes.position.needsUpdate = true;
    emberSys.geo.attributes.aColor.needsUpdate = true;
    emberSys.geo.attributes.aSize.needsUpdate = true;
    emberSys.geo.attributes.aAlpha.needsUpdate = true;
    emberSys.geo.setDrawRange(0, n);
    emberSys.points.visible = true;
  }

  function launchWish(rawText, rawStyle = 'crimson', launchOpts = {}) {
    const styleKey = normalizeStyle(rawStyle);
    const styleCfg = SILK_STYLES[styleKey];
    const wishText = sanitizeWishText(rawText, totalLaunched);
    const isUserWish = typeof launchOpts === 'boolean'
      ? launchOpts
      : (launchOpts && launchOpts.isUserWish !== undefined
          ? Boolean(launchOpts.isUserWish)
          : !(launchOpts?.isAuto || launchOpts?.demo));

    const slot = pickSlotForLaunch();
    releaseSlotTexture(slot);

    const tex = createCalligraphyTexture(wishText, styleKey);
    slot.tex = tex;
    slot.text = wishText;
    slot.style = styleKey;
    slot.isUserWish = isUserWish;
    slot.active = true;
    activeCount++;
    totalLaunched++;
    slot.launchOrder = totalLaunched;

    const side = totalLaunched % 2 === 1 ? 1 : -1;
    const launchX = side * (3.6 + nextRand() * 1.2);
    const launchY = 1.8 + (nextRand() - 0.5) * 0.16;
    const launchZ = 14.8 + nextRand() * 1.4;

    // Ease in from the forecourt toward the reading position in the 42° hero view.
    const aspect = typeof window !== 'undefined' && window.innerHeight > 0
      ? window.innerWidth / window.innerHeight : 16 / 9;
    const viewHeight = 2 * (25.8 - launchZ) * Math.tan(21 * Math.PI / 180);
    slot.launchX = launchX;
    slot.baseX = side * clamp(0.15 * viewHeight * aspect, 1.25, 3.5);
    slot.baseZ = launchZ;
    slot.pos.set(launchX, launchY, launchZ);
    slot.rotY = Math.atan2(-launchX, 25.8 - launchZ);
    slot.spin = (side > 0 ? 1 : -1) * (0.16 + nextRand() * 0.08);
    slot.age = 0;
    slot.maxAge = BASE_LIFETIME + (nextRand() - 0.5) * 2.4;
    slot.phase = nextRand() * TAU;
    slot.swayAmp = 0.28 + nextRand() * 0.24;
    slot.riseBase = 0.54 + nextRand() * 0.12;
    slot.riseCruise = 1.92 + nextRand() * 0.36;
    slot.driftX = side * (0.04 + nextRand() * 0.07);
    slot.driftZ = -(0.16 + nextRand() * 0.12);
    // About one fifth of the frame from the burner rim to the finial.
    slot.scale = viewHeight * 0.20 / 1.05;
    slot.fade = 0.18;
    slot.nextEmber = 0.12;

    slot.mat.uniforms.uMap.value = tex;
    slot.mat.uniforms.uPhase.value = slot.phase;
    slot.mat.uniforms.uWarmTint.value.set(...styleCfg.warmTint);
    slot.mat.uniforms.uFade.value = slot.fade;

    slot.mesh.position.copy(slot.pos);
    slot.mesh.rotation.set(0, slot.rotY, 0);
    slot.mesh.scale.setScalar(slot.scale * 0.86);
    slot.mesh.visible = true;

    // Gentle celebratory ignition burst of warm embers under the burner rim
    for (let k = 0; k < 6; k++) {
      spawnEmber(launchX, launchY - 0.44 * slot.mesh.scale.y, launchZ, styleCfg.emberCol);
    }

    syncInstanceBuffers();
    syncEmberBuffers();
    stats.lastWish = { text: wishText, style: styleKey, isUserWish };
    syncStats();
    updateDialogStatus();

    if (onLaunch) onLaunch(wishText, styleKey, { isUserWish });

    return {
      text: wishText,
      style: styleKey,
      isUserWish,
      slotIndex: slot.index,
      activeCount,
      position: [launchX, launchY, launchZ],
    };
  }

  // Project recorded personal wish stars to screen NDC matching PalaceSkyStars' camera-centered sky dome.
  function pickWishStar(ndcX, ndcY, camera, now = simTime) {
    if (!camera || userWishStars.length === 0) return null;
    if (!Number.isFinite(ndcX) || !Number.isFinite(ndcY)) return null;
    camera.updateMatrixWorld?.();
    camera.getWorldPosition(_camPos);
    camera.getWorldDirection(_camFwd);

    let best = null;
    let bestDist = WISH_STAR_PICK_NDC_TOL;
    for (let i = 0; i < userWishStars.length; i++) {
      const rec = userWishStars[i];
      if (rec.dir.dot(_camFwd) <= 0.01) continue;
      // Exact match to GLSL: projectionMatrix * vec4(mat3(viewMatrix) * (dir * 459), 1.0)
      _projVec.copy(rec.dir).multiplyScalar(459).add(_camPos).project(camera);
      if (_projVec.z < -1 || _projVec.z > 1) continue;
      const dist = Math.hypot(_projVec.x - ndcX, _projVec.y - ndcY);
      if (dist <= bestDist) {
        bestDist = dist;
        best = rec;
      }
    }
    if (!best) return null;
    const pulseAt = Number.isFinite(now) ? now : simTime;
    onPulseStar?.(best.starIdx, pulseAt);
    return {
      text: best.text,
      dir: best.dir.clone(),
      starIdx: best.starIdx,
      createdAt: best.createdAt,
      style: best.style,
    };
  }

  function getLatestUserWish() {
    if (userWishStars.length === 0) return null;
    const rec = userWishStars[0];
    return {
      text: rec.text,
      dir: rec.dir.clone(),
      starIdx: rec.starIdx,
      createdAt: rec.createdAt,
      style: rec.style,
    };
  }

  function getUserWishStars() {
    return userWishStars.map((rec) => ({
      text: rec.text,
      dir: rec.dir.clone(),
      starIdx: rec.starIdx,
      createdAt: rec.createdAt,
      style: rec.style,
    }));
  }

  function setOnPulseStar(fn) {
    onPulseStar = typeof fn === 'function' ? fn : null;
  }

  function parseWind(wind) {
    if (wind == null) return [0.14, -0.04];
    if (typeof wind === 'number') {
      const w = Number.isFinite(wind) ? wind : 0;
      return [w * 0.28, -w * 0.06];
    }
    const wx = Number.isFinite(wind.x) ? wind.x : 0.14;
    const wz = Number.isFinite(wind.z) ? wind.z : (Number.isFinite(wind.y) ? wind.y : -0.04);
    return [wx, wz];
  }

  function update(t, dt, wind) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
    simTime = Number.isFinite(t) ? t : simTime + safeDt;

    if (stars && !palaceStars) stars.material.uniforms.uTime.value = simTime;
    if (activeCount === 0 && embers.length === 0) {
      hardwareFlameBatch.visible = false;
      emberSys.points.visible = false;
      syncStats();
      return;
    }

    const [windX, windZ] = parseWind(wind);
    hardwareFlameMat.uniforms.uTime.value = simTime;
    hardwareFlameMat.uniforms.uWind.value.set(windX, windZ);

    for (let i = 0; i < MAX_LANTERNS; i++) {
      const slot = slots[i];
      if (!slot.active) continue;

      slot.age += safeDt;
      // Gentle courtyard linger for first ~3.5s so wish text is clearly read, then smooth thermal climb
      const climbRamp = smooth(1.2, 6.2, slot.age);
      const vy = mix(slot.riseBase, slot.riseCruise, climbRamp);
      slot.pos.y += vy * safeDt;

      const settle = smooth(0, 1.45, slot.age);
      const drift = smooth(3.0, 6.5, slot.age);
      const sway = slot.swayAmp * settle * mix(0.16, 1.0, drift);
      slot.baseX += (slot.driftX + windX * 0.22) * drift * safeDt;
      slot.baseZ += (slot.driftZ + windZ * 0.18) * drift * safeDt;
      const x = mix(slot.launchX, slot.baseX, settle) + Math.sin(simTime * 0.62 + slot.phase) * sway;
      const side = Math.sign(slot.launchX);
      slot.pos.x = side * Math.max(1.15, side * x);
      slot.pos.z = slot.baseZ + Math.cos(simTime * 0.48 + slot.phase * 1.17) * sway * 0.72;

      // Keep the written panel facing the reader until lift-off.
      if (slot.age <= 3) slot.rotY = Math.atan2(-slot.pos.x, 25.8 - slot.pos.z);
      else slot.rotY += slot.spin * drift * safeDt;

      const tiltZ = -Math.cos(simTime * 0.62 + slot.phase) * 0.058 - clamp(windX * 0.04, -0.06, 0.06);
      const tiltX = Math.sin(simTime * 0.48 + slot.phase * 1.17) * 0.045;

      const fadeIn = smooth(0, 0.85, slot.age);
      const fadeOutAge = 1 - smooth(slot.maxAge - 3.6, slot.maxAge, slot.age);
      const fadeOutAlt = 1 - smooth(CEILING_Y - 8.0, CEILING_Y, slot.pos.y);
      slot.fade = clamp(fadeIn * fadeOutAge * fadeOutAlt, 0, 1);

      const birthScale = mix(0.86, 1.0, smooth(0, 1.1, slot.age));
      slot.mesh.position.copy(slot.pos);
      slot.mesh.rotation.set(tiltX, slot.rotY, tiltZ);
      slot.mesh.scale.setScalar(slot.scale * birthScale);

      slot.mat.uniforms.uTime.value = simTime;
      slot.mat.uniforms.uFade.value = slot.fade;

      // Trailing golden ember sparks (stop emitting 2.5s before expiry so embers clear before idle)
      const canEmit = slot.fade > 0.30 && slot.age < slot.maxAge - 2.5 && slot.pos.y < CEILING_Y - 9.5;
      if (canEmit && slot.age >= slot.nextEmber) {
        slot.nextEmber = slot.age + 0.16 + nextRand() * 0.18;
        spawnEmber(
          slot.pos.x,
          slot.pos.y - 0.44 * slot.mesh.scale.y,
          slot.pos.z,
          SILK_STYLES[slot.style].emberCol,
        );
      }

      if (slot.age >= slot.maxAge || slot.pos.y >= CEILING_Y) {
        deactivateSlot(slot);
      }
    }

    // Update trailing ember sparks
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i];
      e.age += safeDt;
      if (e.age >= e.maxAge) {
        embers.splice(i, 1);
        continue;
      }
      const curl = Math.sin(simTime * 3.1 + e.phase) * 0.35;
      e.vx += (windX * 0.42 + curl * 0.25) * safeDt;
      e.vz += (windZ * 0.32 + Math.cos(simTime * 2.6 + e.phase) * 0.22) * safeDt;
      e.vy += 0.36 * safeDt; // warm updraft lift
      e.vx *= Math.exp(-1.1 * safeDt);
      e.vz *= Math.exp(-1.1 * safeDt);
      e.x += e.vx * safeDt;
      e.y += e.vy * safeDt;
      e.z += e.vz * safeDt;
    }

    syncInstanceBuffers();
    syncEmberBuffers();
    syncStats();
    if (dialogEl && dialogEl.open) updateDialogStatus();
  }

  // ---------------------------------------------------------------- Sleek Frosted-Glass Wish Composer Dialog
  let styleEl = null;
  let ownsStyle = false;
  let dialogEl = null;
  let inputEl = null;
  let previewEl = null;
  let previewTextEl = null;
  let charCountEl = null;
  let statusEl = null;
  let selectedStyle = 'crimson';
  const chipEls = [];
  const styleBtnEls = [];
  const cleanupFns = [];

  function updateDialogStatus() {
    if (!statusEl) return;
    statusEl.textContent = activeCount > 0
      ? `空中祈愿天灯：${activeCount} / ${MAX_LANTERNS}`
      : '灯火将在前院近景缓缓升空';
  }

  function syncComposerUI() {
    if (!dialogEl) return;
    const raw = inputEl ? inputEl.value : '';
    const charLen = Array.from(raw).length;
    if (charCountEl) charCountEl.textContent = `${charLen}/${MAX_WISH_CHARS}`;

    const previewWish = sanitizeWishText(raw, 0);
    const lines = wrapWishLines(previewWish);
    if (previewTextEl) {
      previewTextEl.textContent = '';
      lines.forEach((line, idx) => {
        if (idx > 0) previewTextEl.appendChild(document.createElement('br'));
        previewTextEl.appendChild(document.createTextNode(line));
      });
    }
    if (previewEl) {
      previewEl.style.background = SILK_STYLES[selectedStyle].previewBg;
    }
    for (const btn of chipEls) {
      btn.classList.toggle('active', raw.trim() === btn.dataset.preset);
    }
    for (const btn of styleBtnEls) {
      const isCur = btn.dataset.style === selectedStyle;
      btn.classList.toggle('active', isCur);
      btn.setAttribute('aria-pressed', isCur ? 'true' : 'false');
    }
    updateDialogStatus();
  }

  function ensureDialogMounted() {
    if (dialogEl || typeof document === 'undefined' || !document.body) return;

    styleEl = document.getElementById(STYLE_ID);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = STYLE_ID;
      styleEl.textContent = WISH_DIALOG_CSS;
      document.head?.appendChild(styleEl);
      ownsStyle = true;
    }

    const existing = document.getElementById(DIALOG_ID);
    if (existing) existing.remove();

    const dlg = document.createElement('dialog');
    dlg.id = DIALOG_ID;
    dlg.className = 'sheet';
    dlg.setAttribute('closedby', 'any');
    dlg.setAttribute('aria-labelledby', 'wishDlgTitle');

    // Header
    const head = document.createElement('div');
    head.className = 'dlg-head';
    const h1 = document.createElement('h1');
    h1.id = 'wishDlgTitle';
    h1.textContent = '🏮 放飞皇家锦绣祈愿天灯';
    const closeForm = document.createElement('form');
    closeForm.method = 'dialog';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'submit';
    closeBtn.className = 'dlg-close';
    closeBtn.setAttribute('aria-label', '关闭');
    closeBtn.textContent = '✕';
    closeForm.appendChild(closeBtn);
    head.append(h1, closeForm);

    // Body form
    const form = document.createElement('form');
    form.className = 'dlg-body';

    // Live silk calligraphy preview plaque
    const preview = document.createElement('div');
    preview.className = 'wr-preview';
    const pStar = document.createElement('div');
    pStar.className = 'wr-preview-star';
    pStar.textContent = '✦  冬宫祈愿笺  ✦';
    const pText = document.createElement('div');
    pText.className = 'wr-preview-text';
    preview.append(pStar, pText);

    // Wish text input
    const field = document.createElement('div');
    field.className = 'field';
    const labelRow = document.createElement('div');
    labelRow.className = 'wr-label-row';
    const label = document.createElement('label');
    label.setAttribute('for', 'wishTextInput');
    label.textContent = '手书圣诞祈愿（正反丝绸灯面烫金呈现）';
    const counter = document.createElement('span');
    counter.className = 'wr-count';
    counter.textContent = `0/${MAX_WISH_CHARS}`;
    labelRow.append(label, counter);

    const input = document.createElement('input');
    input.type = 'text';
    input.id = 'wishTextInput';
    input.maxLength = MAX_WISH_CHARS;
    input.autocomplete = 'off';
    input.placeholder = '写下你的圣诞心愿（如：岁岁平安 · 万事胜意）';
    field.append(labelRow, input);

    // 4 Quick-Pick Poetic Presets
    const presetWrap = document.createElement('div');
    const presetLabel = document.createElement('div');
    presetLabel.className = 'wr-section-label';
    presetLabel.textContent = '诗意快捷签语';
    const chipsBox = document.createElement('div');
    chipsBox.className = 'wr-chips';
    for (const preset of WISH_PRESETS) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'wr-chip';
      chip.dataset.preset = preset;
      chip.textContent = preset;
      const onChipClick = () => {
        input.value = preset;
        syncComposerUI();
        input.focus();
      };
      chip.addEventListener('click', onChipClick);
      cleanupFns.push(() => chip.removeEventListener('click', onChipClick));
      chipsBox.appendChild(chip);
      chipEls.push(chip);
    }
    presetWrap.append(presetLabel, chipsBox);

    // 3 Royal Silk Styles
    const styleWrap = document.createElement('div');
    const styleLabel = document.createElement('div');
    styleLabel.className = 'wr-section-label';
    styleLabel.textContent = '锦绣灯面色泽';
    const stylesGrid = document.createElement('div');
    stylesGrid.className = 'wr-styles';
    for (const key of ['crimson', 'gold', 'indigo']) {
      const cfg = SILK_STYLES[key];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wr-style-btn';
      btn.dataset.style = key;
      const sw = document.createElement('span');
      sw.className = 'wr-swatch';
      sw.style.background = cfg.swatch;
      btn.append(sw, document.createTextNode(cfg.label));
      const onStyleClick = () => {
        selectedStyle = key;
        syncComposerUI();
      };
      btn.addEventListener('click', onStyleClick);
      cleanupFns.push(() => btn.removeEventListener('click', onStyleClick));
      stylesGrid.appendChild(btn);
      styleBtnEls.push(btn);
    }
    styleWrap.append(styleLabel, stylesGrid);

    // Footer + Submit
    const footer = document.createElement('div');
    footer.className = 'wr-footer';
    const status = document.createElement('span');
    status.className = 'wr-status';
    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.className = 'wr-submit';
    submitBtn.textContent = '🏮 放飞祈愿天灯';
    footer.append(status, submitBtn);

    form.append(preview, field, presetWrap, styleWrap, footer);
    dlg.append(head, form);
    document.body.appendChild(dlg);

    dialogEl = dlg;
    inputEl = input;
    previewEl = preview;
    previewTextEl = pText;
    charCountEl = counter;
    statusEl = status;

    const onInput = () => syncComposerUI();
    input.addEventListener('input', onInput);
    cleanupFns.push(() => input.removeEventListener('input', onInput));

    // Prevent scene hotkeys while typing inside the dialog
    const onDlgKeyDown = (e) => {
      if (e.key !== 'Escape') e.stopPropagation();
    };
    dlg.addEventListener('keydown', onDlgKeyDown);
    cleanupFns.push(() => dlg.removeEventListener('keydown', onDlgKeyDown));

    // Backdrop click fallback for browsers without native closedby="any"
    const onDlgClick = (e) => {
      if (e.target === dlg) closeComposer();
    };
    dlg.addEventListener('click', onDlgClick);
    cleanupFns.push(() => dlg.removeEventListener('click', onDlgClick));

    const onSubmit = (e) => {
      e.preventDefault();
      const wishText = input.value;
      closeComposer();
      launchWish(wishText, selectedStyle, { isUserWish: true });
    };
    form.addEventListener('submit', onSubmit);
    cleanupFns.push(() => form.removeEventListener('submit', onSubmit));

    syncComposerUI();
  }

  function openComposer() {
    if (typeof document === 'undefined' || !document.body) return false;
    const cls = document.body.classList;
    if (cls.contains('pure') || cls.contains('clean')) return false;
    ensureDialogMounted();
    if (!dialogEl) return false;
    syncComposerUI();
    if (!dialogEl.open) {
      if (typeof dialogEl.showModal === 'function') dialogEl.showModal();
      else dialogEl.setAttribute('open', '');
    }
    if (inputEl) {
      inputEl.focus();
      inputEl.select?.();
    }
    return true;
  }

  function closeComposer() {
    if (!dialogEl || !dialogEl.open) return;
    if (typeof dialogEl.close === 'function') dialogEl.close();
    else dialogEl.removeAttribute('open');
  }

  function isOpen() {
    return Boolean(dialogEl && dialogEl.open);
  }

  function getActiveCount() {
    return activeCount;
  }

  function dispose() {
    closeComposer();
    for (const fn of cleanupFns) fn();
    cleanupFns.length = 0;
    dialogEl?.remove();
    dialogEl = null;
    inputEl = null;
    previewEl = null;
    previewTextEl = null;
    charCountEl = null;
    statusEl = null;
    if (ownsStyle) styleEl?.remove();
    styleEl = null;

    for (let i = 0; i < MAX_LANTERNS; i++) {
      releaseSlotTexture(slots[i]);
      slots[i].active = false;
      slots[i].mat.dispose();
    }
    activeCount = 0;
    embers.length = 0;
    shadeGeo.dispose();
    hardwareFlameGeo.dispose();
    hardwareFlameMat.dispose();
    emberSys.geo.dispose();
    emberSys.mat.dispose();
    if (stars && stars.geometry !== originalSky) {
      stars.geometry.dispose();
      if (palaceStars) stars.geometry = originalSky;
      else {
        stars.removeFromParent();
        stars.material.dispose();
      }
    }
    stats.wishStars = 0;
    userWishStars.length = 0;
    stats.userWishStars = 0;
    stats.lastUserWish = null;
    group.parent?.remove(group);
    syncStats();
  }

  syncStats();

  return {
    group,
    launchWish,
    pickWishStar,
    getLatestUserWish,
    getUserWishStars,
    setOnPulseStar,
    openComposer,
    closeComposer,
    isOpen,
    getActiveCount,
    update,
    dispose,
    stats,
  };
}
