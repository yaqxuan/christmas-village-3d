// 4th Enterable Luxury 3D Interior: Candlelit Royal Gothic Chapel Sanctuary (`id: 'chapel'`).
// Built strictly inside the hollowed Gothic Cathedral shell in architecture.js:
// - Flagstone sanctuary marble floor + royal navy-and-gold nave aisle carpet runner
// - Soaring 4-bay pointed Gothic stone groin-vault ceiling ribs & bundled wall colonnettes
// - Luminous interior stained-glass rose windows & lancets casting feathered jewel-colored light shafts
// - 6 rows of sculpted dark-oak Gothic pews flanking the central aisle
// - Carved white-marble & gold Winter-Star High Altar with Bethlehem cross, evergreen boughs & 24 votive candles
// - Hanging Gothic ring chandelier & gently swaying suspended gilded sanctuary censer
// - Interactive Carved Oak Choir Lectern / Illuminated Carol Manuscript Stand (`chapel:choir`)
// Strict budgets: <= 16 draw calls, 1 PointLight + 1 cookie SpotLight (all visible=false outside).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLSL_COMMON, clamp, damp, mix, mulberry32, smooth } from './util.js';

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

const DEFAULT_CATHEDRAL_POS = { x: -18.5, y: 0, z: -21.5, yaw: 0.60 };

// Nave inner envelope strictly inside architecture.js's hollowed Gothic shell (|x| <= 2.82, z in [-4.50, 3.30])
const NAVE_HALF_W = 2.78;
const NAVE_BACK_Z = -4.46;
const NAVE_FRONT_Z = 3.26;
const FLOOR_Y = 0.295;
const VAULT_SPRING_Y = 4.68;
const VAULT_APEX_Y = 7.86;

// Local walkable bounds inside the nave (clear of walls, side pews edges, altar dais at z=-2.52, and doorway z=3.30)
const WALK_LOCAL = { minX: -2.14, maxX: 2.14, minZ: -2.22, maxZ: 2.78, minY: 1.35, maxY: 4.85 };

function resolveCathedralTransform(cathedralPos, cathedralYaw) {
  let x = DEFAULT_CATHEDRAL_POS.x;
  let y = DEFAULT_CATHEDRAL_POS.y;
  let z = DEFAULT_CATHEDRAL_POS.z;
  let yaw = DEFAULT_CATHEDRAL_POS.yaw;
  if (Array.isArray(cathedralPos)) {
    x = Number.isFinite(cathedralPos[0]) ? cathedralPos[0] : x;
    y = Number.isFinite(cathedralPos[1]) ? cathedralPos[1] : y;
    z = Number.isFinite(cathedralPos[2]) ? cathedralPos[2] : z;
  } else if (cathedralPos && typeof cathedralPos === 'object') {
    if (Number.isFinite(cathedralPos.x)) x = cathedralPos.x;
    if (Number.isFinite(cathedralPos.y)) y = cathedralPos.y;
    if (Number.isFinite(cathedralPos.z)) z = cathedralPos.z;
    if (Number.isFinite(cathedralPos.yaw)) yaw = cathedralPos.yaw;
  }
  if (Number.isFinite(cathedralYaw)) yaw = cathedralYaw;
  return { x, y, z, yaw };
}

function localToWorld(tx, lx, ly, lz) {
  const c = Math.cos(tx.yaw);
  const s = Math.sin(tx.yaw);
  return [
    +(tx.x + lx * c + lz * s).toFixed(4),
    +(tx.y + ly).toFixed(4),
    +(tx.z - lx * s + lz * c).toFixed(4),
  ];
}

function computeChapelRoom(cathedralPos = DEFAULT_CATHEDRAL_POS, cathedralYaw = undefined) {
  const tx = resolveCathedralTransform(cathedralPos, cathedralYaw);
  const corners = [
    localToWorld(tx, WALK_LOCAL.minX, 0, WALK_LOCAL.minZ),
    localToWorld(tx, WALK_LOCAL.maxX, 0, WALK_LOCAL.minZ),
    localToWorld(tx, WALK_LOCAL.minX, 0, WALK_LOCAL.maxZ),
    localToWorld(tx, WALK_LOCAL.maxX, 0, WALK_LOCAL.maxZ),
  ];
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [wx, , wz] of corners) {
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wz < minZ) minZ = wz;
    if (wz > maxZ) maxZ = wz;
  }
  return {
    id: 'chapel',
    name: '皇家哥特圣殿',
    icon: '⛪',
    outsidePos: localToWorld(tx, 0, 2.35, 7.60),
    doorPos: localToWorld(tx, 0, 2.05, 3.65),
    insidePos: localToWorld(tx, 0, 2.15, 2.45),
    insideTarget: localToWorld(tx, 0, 2.55, -3.55),
    walkBounds: {
      minX: +minX.toFixed(3),
      maxX: +maxX.toFixed(3),
      minZ: +minZ.toFixed(3),
      maxZ: +maxZ.toFixed(3),
      minY: WALK_LOCAL.minY,
      maxY: WALK_LOCAL.maxY,
    },
    localTransform: tx,
  };
}

export const CHAPEL_ROOM = computeChapelRoom(DEFAULT_CATHEDRAL_POS);

// ---------------------------------------------------------------- Pointed Gothic Vault & Arch Math
function vaultHeightAt(x) {
  const u = Math.min(1, Math.abs(x) / NAVE_HALF_W);
  return VAULT_SPRING_Y + (VAULT_APEX_Y - VAULT_SPRING_Y) * Math.pow(Math.max(0, 1 - Math.pow(u, 1.65)), 0.72);
}

function archOutlinePts(width, height) {
  const half = width * 0.5;
  const shoulder = height * 0.57;
  const arc = [];
  for (let i = 0; i <= 4; i++) {
    const f = i / 4;
    arc.push([-half * (1 - f * f), shoulder + (height - shoulder) * f]);
  }
  return [[-half, 0], ...arc, ...arc.slice(0, -1).reverse().map(([x, y]) => [-x, y]), [half, 0]];
}

function shapeFromPts(pts) {
  const s = new THREE.Shape();
  s.setFromPoints(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  s.closePath();
  return s;
}

// ---------------------------------------------------------------- DOM-Safe Procedural CanvasTextures
function makeFallbackTex(rgba, srgb = true, repeat = true) {
  const dt = new THREE.DataTexture(new Uint8Array(rgba), 1, 1, THREE.RGBAFormat);
  dt.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  dt.wrapS = dt.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  dt.needsUpdate = true;
  return dt;
}

function makeCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  return ctx ? { c, ctx } : null;
}

function finishTex(canvas, repeat = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// 1) Honed Gothic Sanctuary Flagstone Marble Texture (alternating Carrara ivory & dove slate + brass inlays)
function createFlagstoneMarbleTex() {
  const surf = makeCanvas(512, 512);
  if (!surf) return makeFallbackTex([216, 206, 190, 255]);
  const { c, ctx } = surf;
  const rng = mulberry32(4109);

  ctx.fillStyle = '#38332e';
  ctx.fillRect(0, 0, 512, 512);

  const n = 4;
  const cell = 512 / n;
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const dark = (row + col) % 2 === 1;
      const x0 = col * cell + 3;
      const y0 = row * cell + 3;
      const sz = cell - 6;

      // Subtle marble stone base gradient
      const g = ctx.createLinearGradient(x0, y0, x0 + sz, y0 + sz);
      if (dark) {
        g.addColorStop(0, '#727684');
        g.addColorStop(0.5, '#5f6473');
        g.addColorStop(1, '#505564');
      } else {
        g.addColorStop(0, '#ede3cf');
        g.addColorStop(0.5, '#dfd2ba');
        g.addColorStop(1, '#d2c2a7');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x0, y0, sz, sz);

      // Delicate organic marble veins
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0, sz, sz);
      ctx.clip();
      for (let v = 0; v < 5; v++) {
        ctx.strokeStyle = dark ? 'rgba(196, 204, 218, 0.16)' : 'rgba(116, 102, 86, 0.18)';
        ctx.lineWidth = 1.1 + rng() * 1.6;
        ctx.beginPath();
        let vx = x0 + rng() * sz;
        let vy = y0;
        ctx.moveTo(vx, vy);
        for (let s = 1; s <= 4; s++) {
          vx += (rng() - 0.5) * 38;
          vy = y0 + (s / 4) * sz;
          ctx.lineTo(vx, vy);
        }
        ctx.stroke();
      }
      // Subtle inlaid champagne-gold diamond cabochon at tile intersections
      ctx.strokeStyle = dark ? 'rgba(218, 184, 108, 0.28)' : 'rgba(182, 146, 78, 0.30)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x0 + 7, y0 + 7, sz - 14, sz - 14);
      ctx.restore();
    }
  }
  return finishTex(c, true);
}

// 2) Plush Royal Burgundy-and-Gold Gothic Aisle Carpet Runner Texture
function createNavyGoldRunnerTex() {
  const surf = makeCanvas(512, 1024);
  if (!surf) return makeFallbackTex([76, 16, 28, 255]);
  const { c, ctx } = surf;
  const w = 512, h = 1024;

  ctx.fillStyle = '#470d19';
  ctx.fillRect(0, 0, w, h);

  // Plush deep-burgundy velvet pile shading across runner width
  const pile = ctx.createLinearGradient(0, 0, w, 0);
  pile.addColorStop(0, 'rgba(26, 4, 10, 0.62)');
  pile.addColorStop(0.14, 'rgba(84, 16, 30, 0.22)');
  pile.addColorStop(0.5, 'rgba(118, 24, 42, 0.34)');
  pile.addColorStop(0.86, 'rgba(84, 16, 30, 0.22)');
  pile.addColorStop(1, 'rgba(26, 4, 10, 0.62)');
  ctx.fillStyle = pile;
  ctx.fillRect(0, 0, w, h);

  // Subtle woven damask velvet sheen ribs
  ctx.fillStyle = 'rgba(24, 4, 9, 0.14)';
  for (let y = 0; y < h; y += 8) {
    ctx.fillRect(88, y, w - 176, 2);
  }

  // Double woven gilded-gold & deep-oxblood royal side borders
  ctx.fillStyle = '#dfb75c';
  ctx.fillRect(14, 0, 16, h);
  ctx.fillRect(w - 30, 0, 16, h);
  ctx.fillStyle = '#2c060f';
  ctx.fillRect(34, 0, 24, h);
  ctx.fillRect(w - 58, 0, 24, h);
  ctx.fillStyle = '#f4d98c';
  ctx.fillRect(62, 0, 8, h);
  ctx.fillRect(w - 70, 0, 8, h);
  ctx.fillStyle = '#330812';
  ctx.fillRect(74, 0, 10, h);
  ctx.fillRect(w - 84, 0, 10, h);

  // Gothic Bethlehem-star medallions & gilded quatrefoil embroidery along aisle
  ctx.strokeStyle = 'rgba(238, 200, 112, 0.80)';
  ctx.lineWidth = 3;
  for (let y = 64; y < h; y += 128) {
    // Central 8-point gold star inside Gothic quatrefoil
    ctx.fillStyle = 'rgba(232, 192, 104, 0.20)';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, y - 44);
    ctx.quadraticCurveTo(w * 0.67, y, w * 0.5, y + 44);
    ctx.quadraticCurveTo(w * 0.33, y, w * 0.5, y - 44);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(246, 214, 132, 0.76)';
    ctx.beginPath();
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * TAU;
      const r = k % 2 === 0 ? (k % 4 === 0 ? 24 : 17) : 7;
      const px = w * 0.5 + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Oxblood border golden fleur-de-lis medallions
    ctx.fillStyle = '#efd386';
    for (const bx of [46, w - 46]) {
      ctx.beginPath();
      ctx.arc(bx, y, 5.5, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx, y + 64, 3.4, 0, TAU);
      ctx.fill();
    }
  }
  return finishTex(c, true);
}

// 3) Combined Stained-Glass Atlas (1024x512): Left [0..0.5] = 12-Petal Rose Window, Right [0.5..1] = Gothic Lancet
function createStainedGlassAtlas() {
  const surf = makeCanvas(1024, 512);
  if (!surf) return makeFallbackTex([168, 132, 200, 255], true, false);
  const { c, ctx } = surf;

  ctx.fillStyle = '#090a12';
  ctx.fillRect(0, 0, 1024, 512);

  // ---- LEFT HALF (0..512): 12-Petal Cathedral Rose Window ----
  ctx.save();
  ctx.translate(256, 256);
  const outerR = 242;

  const bg = ctx.createRadialGradient(0, 0, 8, 0, 0, outerR);
  bg.addColorStop(0, '#fff4cc');
  bg.addColorStop(0.20, '#f2a438');
  bg.addColorStop(0.45, '#b81d42');
  bg.addColorStop(0.74, '#1b479e');
  bg.addColorStop(1.0, '#111d42');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(0, 0, outerR, 0, TAU);
  ctx.fill();

  const jewelPalette = ['#2358c8', '#c81e42', '#e8a234', '#1d8a64', '#6b2ca4', '#d83848'];
  // 12 radial stained-glass petals + outer trefoil medallions
  for (let i = 0; i < 12; i++) {
    const a0 = (i / 12) * TAU;
    const a1 = ((i + 1) / 12) * TAU;
    const am = (a0 + a1) * 0.5;

    // Inner lancet lobe
    ctx.fillStyle = jewelPalette[i % jewelPalette.length];
    ctx.beginPath();
    ctx.moveTo(Math.cos(a0) * 52, Math.sin(a0) * 52);
    ctx.arc(0, 0, 152, a0 + 0.03, a1 - 0.03);
    ctx.lineTo(Math.cos(a1) * 52, Math.sin(a1) * 52);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0b0c12';
    ctx.lineWidth = 6;
    ctx.stroke();

    // Outer jewel rosette oculus
    const ox = Math.cos(am) * 194;
    const oy = Math.sin(am) * 194;
    const og = ctx.createRadialGradient(ox, oy, 2, ox, oy, 34);
    og.addColorStop(0, '#fff2c2');
    og.addColorStop(0.45, jewelPalette[(i + 2) % jewelPalette.length]);
    og.addColorStop(1, '#101528');
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(ox, oy, 34, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#0b0c12';
    ctx.lineWidth = 5.5;
    ctx.stroke();

    // Inner bright teardrop highlight
    const mx = Math.cos(am) * 105;
    const my = Math.sin(am) * 105;
    ctx.fillStyle = i % 2 === 0 ? '#ffd878' : '#74b8ff';
    ctx.beginPath();
    ctx.arc(mx, my, 17, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#0b0c12';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // Concentric Gothic stone/lead rings
  ctx.strokeStyle = '#0b0c12';
  for (const [r, lw] of [[52, 8], [154, 9], [236, 12]]) {
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
  }

  // Center luminous Bethlehem Star medallion
  const cg = ctx.createRadialGradient(0, 0, 2, 0, 0, 48);
  cg.addColorStop(0, '#fffbe6');
  cg.addColorStop(0.55, '#ffbe4a');
  cg.addColorStop(1, '#c84228');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(0, 0, 48, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#fff9df';
  ctx.beginPath();
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU;
    const r = k % 2 === 0 ? 36 : 12;
    if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // ---- RIGHT HALF (512..1024): Pointed Gothic Stained-Glass Lancet ----
  ctx.save();
  ctx.translate(512, 0);
  const lg = ctx.createLinearGradient(0, 0, 0, 512);
  lg.addColorStop(0.0, '#f4b448');
  lg.addColorStop(0.24, '#b82246');
  lg.addColorStop(0.55, '#1d4da8');
  lg.addColorStop(0.84, '#1b6d62');
  lg.addColorStop(1.0, '#242e5c');
  ctx.fillStyle = lg;
  ctx.fillRect(0, 0, 512, 512);

  // Jewel-colored diamond stained-glass quarries with crisp lead cames
  const cols = ['#2456c4', '#c22048', '#eaa63a', '#1b8868', '#5c2ea0', '#d85432'];
  const step = 48;
  for (let y = -step; y < 512 + step; y += step) {
    for (let x = -step; x < 512 + step; x += step) {
      const idx = Math.abs(Math.floor(x / step) * 3 + Math.floor(y / step) * 5) % cols.length;
      ctx.fillStyle = cols[idx];
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(x + step * 0.5, y);
      ctx.lineTo(x + step, y + step * 0.5);
      ctx.lineTo(x + step * 0.5, y + step);
      ctx.lineTo(x, y + step * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1.0;
      ctx.strokeStyle = '#0c0d14';
      ctx.lineWidth = 3.2;
      ctx.stroke();
    }
  }

  // Ornate glowing vertical central medallions & Gothic gold side borders
  ctx.fillStyle = '#e5a43b';
  ctx.fillRect(10, 0, 24, 512);
  ctx.fillRect(478, 0, 24, 512);
  ctx.strokeStyle = '#0b0c12';
  ctx.lineWidth = 7;
  ctx.strokeRect(10, 0, 24, 512);
  ctx.strokeRect(478, 0, 24, 512);

  for (const my of [118, 256, 394]) {
    const mg = ctx.createRadialGradient(256, my, 4, 256, my, 64);
    mg.addColorStop(0, '#fff5cc');
    mg.addColorStop(0.42, my === 118 ? '#ffbe44' : (my === 256 ? '#d4244c' : '#2a72e0'));
    mg.addColorStop(1, '#121830');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(256, my, 62, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#0b0c12';
    ctx.lineWidth = 6.5;
    ctx.stroke();

    // Inner golden star cross
    ctx.strokeStyle = '#ffe59c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(256, my - 34);
    ctx.lineTo(256, my + 34);
    ctx.moveTo(222, my);
    ctx.lineTo(290, my);
    ctx.stroke();
  }
  // Vertical iron mullions & horizontal saddle bars
  ctx.strokeStyle = '#0a0b10';
  ctx.lineWidth = 8;
  for (const bx of [168, 344]) {
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx, 512);
    ctx.stroke();
  }
  for (const by of [185, 325]) {
    ctx.beginPath();
    ctx.moveTo(0, by);
    ctx.lineTo(512, by);
    ctx.stroke();
  }
  ctx.restore();

  return finishTex(c, false);
}

// 4) Illuminated Medieval Carol Manuscript Texture (for the interactive Choir Lectern!)
function createCarolManuscriptTex() {
  const surf = makeCanvas(256, 256);
  if (!surf) return makeFallbackTex([244, 232, 204, 255], true, false);
  const { c, ctx } = surf;

  // Warm cream vellum spread
  ctx.fillStyle = '#f2e3c2';
  ctx.fillRect(0, 0, 256, 256);
  // Center spine crease shadow
  const spine = ctx.createLinearGradient(116, 0, 140, 0);
  spine.addColorStop(0, 'rgba(65, 42, 22, 0)');
  spine.addColorStop(0.5, 'rgba(42, 24, 12, 0.45)');
  spine.addColorStop(1, 'rgba(65, 42, 22, 0)');
  ctx.fillStyle = spine;
  ctx.fillRect(114, 0, 28, 256);

  // Gilded & crimson illuminated borders on both pages
  for (const [px, pw] of [[10, 108], [138, 108]]) {
    ctx.strokeStyle = '#b8862e';
    ctx.lineWidth = 4;
    ctx.strokeRect(px, 12, pw, 232);
    ctx.strokeStyle = '#8e182e';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(px + 5, 17, pw - 10, 222);

    // Musical 4-line Gregorian carol staves + square neume notes
    for (let row = 0; row < 5; row++) {
      const sy = 56 + row * 36;
      const sx = (px < 100 && row < 2) ? px + 44 : px + 14;
      const ex = px + pw - 12;
      ctx.strokeStyle = 'rgba(138, 34, 42, 0.65)';
      ctx.lineWidth = 1;
      for (let ln = 0; ln < 4; ln++) {
        ctx.beginPath();
        ctx.moveTo(sx, sy + ln * 4);
        ctx.lineTo(ex, sy + ln * 4);
        ctx.stroke();
      }
      ctx.fillStyle = '#241812';
      for (let nx = sx + 6; nx < ex - 6; nx += 11) {
        const ny = sy + ((nx * 7 + row * 5) % 4) * 4;
        ctx.fillRect(nx, ny - 2, 4, 4);
      }
      // Latin carol lyric line below staff
      ctx.fillStyle = '#4a2e1c';
      ctx.fillRect(sx, sy + 20, (ex - sx) * 0.82, 2.5);
    }
  }
  // Illuminated crimson & gold drop-cap "G" (Gloria!) on left page
  ctx.fillStyle = '#9a1830';
  ctx.fillRect(20, 24, 30, 34);
  ctx.strokeStyle = '#f2cc6c';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(20, 24, 30, 34);
  ctx.fillStyle = '#f8df8c';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('G', 26, 49);

  // Small gilded winter star on right page header
  ctx.fillStyle = '#d49e38';
  ctx.beginPath();
  ctx.arc(192, 34, 9, 0, TAU);
  ctx.fill();

  return finishTex(c, false);
}

// 5) 256x256 Stained-Glass Gobo Cookie for the SpotLight.map projection (twin jewel lancets + quatrefoil rose on black).
//    Black = no light, so only the leaded jewel panes print onto pews, carpet and flagstones (no shadow map needed).
function createStainedCookieTex() {
  const S = 256;
  const surf = makeCanvas(S, S);
  if (!surf) {
    // DOM-free fallback: 4x4 jewel checker with black leading so SpotLight.map is always populated
    const jewels = [[200, 34, 52], [40, 84, 210], [236, 170, 52], [36, 150, 96]];
    const px = [];
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const lead = x === 0 || y === 0;
        const j = jewels[(x + y * 2) % 4];
        px.push(lead ? 0 : j[0], lead ? 0 : j[1], lead ? 0 : j[2], 255);
      }
    }
    const dt = new THREE.DataTexture(new Uint8Array(px), 4, 4, THREE.RGBAFormat);
    dt.colorSpace = THREE.SRGBColorSpace;
    dt.needsUpdate = true;
    return dt;
  }
  const { c, ctx } = surf;
  const rng = mulberry32(5150);
  const jewel = ['#c4182e', '#a0122a', '#1f46c8', '#2a5ee0', '#e8a630', '#d98a1c', '#1f8f5c', '#6a2fb0', '#f0d48a'];
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, S, S);

  const lancetPath = (cx, w, yBot, yTop) => {
    const half = w * 0.5;
    const shoulder = yBot - (yBot - yTop) * 0.62;
    ctx.beginPath();
    ctx.moveTo(cx - half, yBot);
    ctx.lineTo(cx - half, shoulder);
    ctx.quadraticCurveTo(cx - half, yTop + (shoulder - yTop) * 0.2, cx, yTop);
    ctx.quadraticCurveTo(cx + half, yTop + (shoulder - yTop) * 0.2, cx + half, shoulder);
    ctx.lineTo(cx + half, yBot);
    ctx.closePath();
  };

  // Twin lancets: bold jewel panes in ruby / sapphire / amber / emerald with crisp black lead cames
  for (const cx of [84, 172]) {
    ctx.save();
    lancetPath(cx, 72, 240, 66);
    ctx.clip();
    const q = 22;
    for (let gy = 56; gy < 244; gy += q) {
      for (let gx = cx - 44; gx < cx + 44; gx += q) {
        const ox = ((gy / q) % 2) * q * 0.5;
        ctx.fillStyle = jewel[Math.floor(rng() * jewel.length)];
        ctx.beginPath();
        ctx.moveTo(gx + ox, gy - q * 0.5);
        ctx.lineTo(gx + ox + q * 0.5, gy);
        ctx.lineTo(gx + ox, gy + q * 0.5);
        ctx.lineTo(gx + ox - q * 0.5, gy);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Lead cames (diagonal lattice)
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3.0;
    for (let k = -260; k < 260; k += q) {
      ctx.beginPath(); ctx.moveTo(cx - 60 + k, 40); ctx.lineTo(cx + 140 + k, 240); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 60 - k, 40); ctx.lineTo(cx - 140 - k, 240); ctx.stroke();
    }
    // Horizontal saddle bars
    ctx.lineWidth = 4.5;
    for (const by of [118, 166, 212]) {
      ctx.beginPath(); ctx.moveTo(cx - 44, by); ctx.lineTo(cx + 44, by); ctx.stroke();
    }
    ctx.restore();
    // Stone mullion edge
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 6.5;
    lancetPath(cx, 72, 240, 66);
    ctx.stroke();
  }

  // Quatrefoil rose above the lancets (amber heart, ruby + sapphire foils)
  const rx = 128;
  const ry = 40;
  const foils = [[0, -14, '#c4182e'], [14, 0, '#1f46c8'], [0, 14, '#c4182e'], [-14, 0, '#1f46c8']];
  for (const [dx, dy, colr] of foils) {
    ctx.fillStyle = colr;
    ctx.beginPath();
    ctx.arc(rx + dx, ry + dy, 12, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#e8a630';
  ctx.beginPath();
  ctx.arc(rx, ry, 8, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 3;
  for (const [dx, dy] of foils) {
    ctx.beginPath();
    ctx.arc(rx + dx, ry + dy, 12, 0, TAU);
    ctx.stroke();
  }

  // Soft-focus pass (like light diffusing through old glass) + guaranteed black border for a clean cone edge
  const soft = makeCanvas(S, S);
  let outCanvas = c;
  if (soft && 'filter' in soft.ctx) {
    soft.ctx.fillStyle = '#000';
    soft.ctx.fillRect(0, 0, S, S);
    soft.ctx.filter = 'blur(0.8px)';
    soft.ctx.drawImage(c, 0, 0);
    soft.ctx.filter = 'none';
    outCanvas = soft.c;
  }
  const octx = outCanvas.getContext('2d');
  octx.strokeStyle = '#000';
  octx.lineWidth = 8;
  octx.strokeRect(0, 0, S, S);
  const tex = finishTex(outCanvas, false);
  tex.anisotropy = 1;
  return tex;
}

// Ashlar limestone wall lining (side walls, rear apse wall + gable, front portal wall) with floor-to-vault
// vertical darkening and corner AO baked into vertex colors. Sits 2cm inside the shell, behind every window pane.
function buildAshlarLiningGeometry() {
  const geos = [];
  const zLen = NAVE_FRONT_Z - NAVE_BACK_Z;
  const zMid = (NAVE_FRONT_Z + NAVE_BACK_Z) * 0.5;
  const wallTop = VAULT_SPRING_Y + 0.03;
  const wallH = wallTop - FLOOR_Y;
  const X = NAVE_HALF_W - 0.006;

  for (const s of [-1, 1]) {
    const g = new THREE.PlaneGeometry(zLen, wallH, 6, 12);
    g.rotateY(s > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
    g.translate(s * X, FLOOR_Y + wallH * 0.5, zMid);
    geos.push(g);
  }

  // Rear apse wall: grid clamped under the pointed vault profile (rose + apse lancet panes sit in front of it)
  const gableH = VAULT_APEX_Y + 0.1 - FLOOR_Y;
  const rear = new THREE.PlaneGeometry(NAVE_HALF_W * 2, gableH, 14, 20);
  rear.translate(0, FLOOR_Y + gableH * 0.5, NAVE_BACK_Z + 0.022);
  geos.push(rear);

  // Front gable above the portal (faces -Z into the nave)
  const frontGableH = VAULT_APEX_Y + 0.1 - VAULT_SPRING_Y;
  const frontGable = new THREE.PlaneGeometry(NAVE_HALF_W * 2, frontGableH, 14, 10);
  frontGable.rotateY(Math.PI);
  frontGable.translate(0, VAULT_SPRING_Y + frontGableH * 0.5, NAVE_FRONT_Z - 0.022);
  geos.push(frontGable);

  // Front portal wall: U-shaped outline wrapping the pointed doorway (hidden edge tucked behind the portal frame)
  const doorPts = archOutlinePts(2.80, 3.78).map(([u, v]) => [u, v <= 1e-6 ? FLOOR_Y : v + 0.30]);
  const outline = [[-NAVE_HALF_W, FLOOR_Y], ...doorPts, [NAVE_HALF_W, FLOOR_Y]];
  for (let k = 1; k <= 8; k++) outline.push([NAVE_HALF_W, mix(FLOOR_Y, wallTop, k / 8)]);
  for (let k = 0; k <= 8; k++) outline.push([-NAVE_HALF_W, mix(wallTop, FLOOR_Y, k / 8)]);
  outline.pop();
  const front = new THREE.ShapeGeometry(shapeFromPts(outline));
  front.rotateY(Math.PI);
  front.translate(0, 0, NAVE_FRONT_Z - 0.022);
  geos.push(front);

  const parts = [];
  for (const raw of geos) {
    const g = raw.index ? raw.toNonIndexed() : raw;
    if (g !== raw) raw.dispose();
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    const uv = new Float32Array(pos.count * 2);
    const colr = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      const z = pos.getZ(i);
      const side = Math.abs(nor.getX(i)) > 0.5;
      if (!side) {
        y = Math.min(y, vaultHeightAt(x) + 0.02);
        pos.setY(i, y);
      }
      uv[i * 2] = (side ? z : x) * 0.42;
      uv[i * 2 + 1] = y * 0.42;
      // Floor-to-vault drama: dark dado base -> lit mid-wall -> dusky vault
      const base = mix(0.52, 0.86, smooth(FLOOR_Y, FLOOR_Y + 1.35, y));
      const top = 1 - 0.50 * smooth(3.0, VAULT_APEX_Y, y);
      const edgeD = side ? Math.min(z - NAVE_BACK_Z, NAVE_FRONT_Z - z) : NAVE_HALF_W - Math.abs(x);
      const corner = 0.78 + 0.22 * smooth(0.0, 0.9, edgeD);
      const g0 = base * top * corner;
      colr[i * 3] = g0;
      colr[i * 3 + 1] = g0 * 0.95;
      colr[i * 3 + 2] = g0 * 0.88;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(colr, 3));
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return merged;
}

// ---------------------------------------------------------------- Lean Vertex-Colored Geometry Batcher
function createChapelBatcher() {
  const buckets = {
    stone: [],
    marble: [],
    wood: [],
    gold: [],
    foliage: [],
    candles: [],
    censer: [],
  };
  const tmpM = new THREE.Matrix4();
  const tmpP = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  const tmpE = new THREE.Euler();
  const tmpS = new THREE.Vector3();
  const tmpC = new THREE.Color();

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const cylCache = new Map();
  const sphCache = new Map();
  const getCyl = (seg) => {
    if (!cylCache.has(seg)) cylCache.set(seg, new THREE.CylinderGeometry(1, 1, 1, seg, 1));
    return cylCache.get(seg);
  };
  const getSph = (s, r) => {
    const k = `${s}_${r}`;
    if (!sphCache.has(k)) sphCache.set(k, new THREE.SphereGeometry(1, s, r));
    return sphCache.get(k);
  };

  function pushRaw(bucket, rawGeo, hexColor, matrix = null, tintFn = null) {
    const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
    if (matrix) g.applyMatrix4(matrix);
    if (g.attributes.uv) g.deleteAttribute('uv');
    if (g.attributes.uv1) g.deleteAttribute('uv1');
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position;
    const count = pos.count;
    const cols = new Float32Array(count * 3);
    tmpC.setHex(hexColor);
    if (tintFn) {
      for (let i = 0; i < count; i++) {
        const shade = tintFn(pos.getX(i), pos.getY(i), pos.getZ(i));
        cols[i * 3] = tmpC.r * shade;
        cols[i * 3 + 1] = tmpC.g * shade;
        cols[i * 3 + 2] = tmpC.b * shade;
      }
    } else {
      for (let i = 0; i < count * 3; i += 3) {
        cols[i] = tmpC.r;
        cols[i + 1] = tmpC.g;
        cols[i + 2] = tmpC.b;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    buckets[bucket].push(g);
  }

  function addGeo(bucket, geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, tintFn = null) {
    tmpP.set(x, y, z);
    tmpE.set(rx, ry, rz);
    tmpQ.setFromEuler(tmpE);
    tmpS.set(sx, sy, sz);
    tmpM.compose(tmpP, tmpQ, tmpS);
    pushRaw(bucket, geo, color, tmpM, tintFn);
  }

  function box(bucket, color, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) {
    addGeo(bucket, unitBox, color, x, y, z, rx, ry, rz, w, h, d);
  }

  function cyl(bucket, color, x, y, z, rt, rb, h, seg = 8, rx = 0, ry = 0, rz = 0) {
    if (Math.abs(rt - rb) < 1e-4) {
      addGeo(bucket, getCyl(seg), color, x, y, z, rx, ry, rz, rt, h, rt);
    } else {
      const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1);
      addGeo(bucket, g, color, x, y, z, rx, ry, rz, 1, 1, 1);
      g.dispose();
    }
  }

  function ball(bucket, color, x, y, z, rx, ry = rx, rz = rx, seg = 8, rings = 5) {
    addGeo(bucket, getSph(seg, rings), color, x, y, z, 0, 0, 0, rx, ry, rz);
  }

  function torus(bucket, color, x, y, z, radius, tube, rSeg = 5, tSeg = 18, rx = Math.PI * 0.5, ry = 0, rz = 0) {
    const g = new THREE.TorusGeometry(radius, tube, rSeg, tSeg);
    addGeo(bucket, g, color, x, y, z, rx, ry, rz, 1, 1, 1);
    g.dispose();
  }

  function lathe(bucket, color, x, y, z, pts, seg = 10, ry = 0) {
    const g = new THREE.LatheGeometry(pts.map(([r, py]) => new THREE.Vector2(r, py)), seg);
    addGeo(bucket, g, color, x, y, z, 0, ry, 0, 1, 1, 1);
    g.dispose();
  }

  function rod(bucket, color, a, b, rBot, rTop = rBot, seg = 6) {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    if (len < 1e-4) return;
    const mid = va.addScaledVector(dir, 0.5);
    tmpQ.setFromUnitVectors(UP, dir.normalize());
    tmpS.set(1, 1, 1);
    tmpM.compose(mid, tmpQ, tmpS);
    const g = new THREE.CylinderGeometry(rTop, rBot, len, seg, 1);
    pushRaw(bucket, g, color, tmpM);
    g.dispose();
  }

  function tube(bucket, color, pts, radius, tubSeg = 12, radSeg = 5, tintFn = null) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const g = new THREE.TubeGeometry(curve, tubSeg, radius, radSeg, false);
    tmpM.identity();
    pushRaw(bucket, g, color, tmpM, tintFn);
    g.dispose();
  }

  function extrudeShape(bucket, color, shape, depth, x, y, z, ry = 0) {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 });
    addGeo(bucket, g, color, x, y, z, 0, ry, 0, 1, 1, 1);
    g.dispose();
  }

  function bakeBucket(bucketName, parent, material, name) {
    const list = buckets[bucketName];
    if (!list || !list.length) return null;
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    list.length = 0;
    if (!merged) return null;
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  }

  function disposeCache() {
    unitBox.dispose();
    cylCache.forEach((g) => g.dispose());
    sphCache.forEach((g) => g.dispose());
  }

  return { pushRaw, addGeo, box, cyl, ball, torus, lathe, rod, tube, extrudeShape, bakeBucket, disposeCache };
}

// ---------------------------------------------------------------- Textured Collector Helper
function createUvCollector() {
  const list = [];
  const tmpM = new THREE.Matrix4();
  const tmpP = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  const tmpE = new THREE.Euler();
  const tmpS = new THREE.Vector3();

  function add(rawGeo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
    if (rawGeo !== g) rawGeo.dispose();
    if (!g.attributes.normal) g.computeVertexNormals();
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    }
    tmpP.set(x, y, z);
    tmpE.set(rx, ry, rz);
    tmpQ.setFromEuler(tmpE);
    tmpS.set(sx, sy, sz);
    tmpM.compose(tmpP, tmpQ, tmpS);
    g.applyMatrix4(tmpM);
    list.push(g);
  }

  function addPlane(w, h, x, y, z, rx = 0, ry = 0, rz = 0, repU = 1, repV = 1, offU = 0, offV = 0) {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * repU + offU, uv.getY(i) * repV + offV);
    }
    add(g, x, y, z, rx, ry, rz);
  }

  function bake(parent, mat, name) {
    if (!list.length) return null;
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    list.length = 0;
    if (!merged) return null;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  }

  return { add, addPlane, bake };
}

// ---------------------------------------------------------------- Custom Shaders (Strict GLSL & Clamp Hygiene)
// 1) Delicate Feathered Jewel-Colored Stained-Glass Light Shafts (clamped <= 0.88, zero streaks/glare!)
const SHAFT_VERT = /* glsl */`
attribute vec3 aTint;
attribute float aStrength;
attribute float aSeed;
varying vec2 vUv;
varying vec3 vTint;
varying float vStrength;
varying float vSeed;
varying vec3 vWorldPos;
varying vec3 vWorldNorm;
void main() {
  vUv = uv;
  vTint = aTint;
  vStrength = aStrength;
  vSeed = aSeed;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNorm = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const SHAFT_FRAG = /* glsl */`
${GLSL_COMMON}
uniform float uTime;
uniform float uGain;
uniform float uChoir;
varying vec2 vUv;
varying vec3 vTint;
varying float vStrength;
varying float vSeed;
varying vec3 vWorldPos;
varying vec3 vWorldNorm;
void main() {
  vec3 V = safeNormalize3(cameraPosition - vWorldPos);
  vec3 N = safeNormalize3(vWorldNorm);
  float graz = smoothstep(0.14, 0.58, abs(dot(N, V)));
  float lat = (vUv.x - 0.5) * 2.0;
  float radial = exp(-3.4 * lat * lat) * (1.0 - smoothstep(0.46, 0.98, abs(lat)));
  float axial = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.56, 1.0, vUv.y));
  float moteCloud = 0.78 + 0.22 * vnoise(vec2(lat * 2.4 + vSeed * 5.0, vUv.y * 4.2 - uTime * 0.14));
  float breath = 0.92 + 0.08 * sin(uTime * 1.15 + vSeed * 9.0);
  float alpha = clamp(radial * axial * graz * moteCloud * breath * vStrength * uGain * (1.0 + 0.48 * uChoir), 0.0, 0.65);
  if (alpha < 0.002) discard;
  vec3 col = clamp(vTint * (0.72 + 0.26 * uChoir) * alpha, 0.0, 0.86);
  gl_FragColor = vec4(col, alpha);
}`;

// 2) Flickering Beeswax Candle Flames (1 draw call for all 42 sanctuary candles + censer ember!)
const FLAME_VERT = /* glsl */`
attribute vec3 aMeta; // x=phase, y=size, z=isEmber(0=flame, 1=ember)
uniform float uTime;
uniform float uPixel;
uniform float uGain;
varying vec3 vColor;
varying float vGain;
varying float vEmber;
void main() {
  vColor = color;
  vEmber = aMeta.z;
  float flick = 0.88 + 0.12 * sin(uTime * 8.4 + aMeta.x * 29.0) * cos(uTime * 5.3 + aMeta.x * 17.0);
  vGain = uGain * flick;
  vec3 p = position;
  if (aMeta.z < 0.5) {
    p.x += 0.005 * sin(uTime * 7.2 + aMeta.x * 21.0);
    p.y += 0.004 * cos(uTime * 9.4 + aMeta.x * 13.0);
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp(aMeta.y / (max(-mv.z, 0.12) * max(uPixel, 0.00001)), 1.8, 42.0);
  gl_Position = projectionMatrix * mv;
}`;

const FLAME_FRAG = /* glsl */`
varying vec3 vColor;
varying float vGain;
varying float vEmber;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r >= 1.0) discard;
  vec3 col;
  float a;
  if (vEmber < 0.5) {
    vec2 q = vec2(p.x * (1.35 + 0.65 * max(-p.y, 0.0)), p.y + 0.12);
    float d = length(q);
    float core = 1.0 - smoothstep(0.05, 0.30, d);
    float halo = exp(-6.0 * r * r) * (1.0 - smoothstep(0.50, 1.0, r));
    col = mix(vColor, vec3(1.0, 0.95, 0.80), 0.38 * core) * (1.22 * core + 0.26 * halo) * vGain;
    a = clamp(core + halo * 0.52, 0.0, 1.0);
  } else {
    float glow = exp(-4.2 * r * r) * (1.0 - smoothstep(0.55, 1.0, r));
    col = vColor * (0.95 * glow) * vGain;
    a = clamp(glow * 0.72, 0.0, 1.0);
  }
  gl_FragColor = vec4(clamp(col, 0.0, 1.38), a);
}`;

// 3) Sanctuary Incense Motes + Interactive Choir Harmony Light Motes & Musical Notes (1 draw call!)
const CHOIR_FX_VERT = /* glsl */`
attribute vec4 aLife; // x=start, y=dur, z=size, w=seed
attribute vec3 aVel;
attribute vec3 aAcc;  // x=gravity, y=swirl, z=mode(0=mote, 1=harmonyNote, 2=incenseLoop)
uniform float uTime;
uniform float uPixel;
uniform float uAmbientGain;
varying vec3 vColor;
varying float vAlpha;
varying float vMode;
void main() {
  float dur = max(aLife.y, 0.05);
  float age = uTime - aLife.x;
  bool isLoop = aAcc.z > 1.5;
  if (isLoop) age = mod(max(age, 0.0), dur);
  float f = clamp(age / dur, 0.0, 1.0);
  float s = f * dur;
  vec3 p = position + aVel * s;
  p.y += 0.5 * aAcc.x * s * s;
  float sw = aAcc.y * s;
  p.x += sin(s * 1.9 + aLife.w * 23.0) * sw;
  p.z += cos(s * 1.7 + aLife.w * 19.0) * sw;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vColor = color;
  vMode = aAcc.z;
  float alive = isLoop ? 1.0 : step(0.0, age) * step(age, dur);
  float env = smoothstep(0.0, 0.14, f) * (1.0 - smoothstep(0.55, 1.0, f));
  vAlpha = alive * env * (isLoop ? uAmbientGain : 1.0);
  float sz = aLife.z * (isLoop ? (0.85 + 0.25 * sin(uTime * 2.1 + aLife.w * 17.0)) : (0.90 + 0.30 * sin(f * 3.14159)));
  gl_PointSize = clamp(sz / (max(-mv.z, 0.12) * max(uPixel, 0.00001)), 1.5, 52.0);
  gl_Position = vAlpha < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
}`;

const CHOIR_FX_FRAG = /* glsl */`
varying vec3 vColor;
varying float vAlpha;
varying float vMode;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r >= 1.0) discard;
  float edge = 1.0 - smoothstep(0.36, 1.0, r);
  if (vMode > 0.5 && vMode < 1.5) {
    // Crisp glowing eighth-note SDF rising from the Choir Lectern!
    p.x += 0.12 * p.y;
    vec2 q = p - vec2(-0.18, 0.42);
    float head = length(vec2(q.x, (q.y + 0.30 * q.x) * 1.38)) - 0.28;
    float stem = max(abs(p.x - 0.04) - 0.056, abs(p.y + 0.15) - 0.54);
    float flag = abs(p.x - 0.04 - 0.38 * sin((p.y + 0.68) * 3.4)) - 0.076;
    float d = min(min(head, stem), max(flag, abs(p.y + 0.40) - 0.28));
    float ink = 1.0 - smoothstep(-0.04, 0.06, d);
    vec3 col = clamp(vColor * (1.15 + 0.85 * ink), 0.0, 1.85);
    gl_FragColor = vec4(col, vAlpha * (0.86 * ink + 0.14 * edge));
  } else if (vMode > 1.5) {
    float orb = exp(-4.8 * r * r) * (1.0 - smoothstep(0.45, 1.0, r));
    gl_FragColor = vec4(clamp(vColor * (0.88 * orb), 0.0, 1.15), clamp(orb * vAlpha * 0.58, 0.0, 0.78));
  } else {
    float spark = 0.48 * exp(-5.2 * r * r) + 0.82 * (1.0 - smoothstep(0.06, 0.28, r));
    float glint = 0.36 * (exp(-8.5 * abs(p.x)) * exp(-2.6 * abs(p.y)) + exp(-8.5 * abs(p.y)) * exp(-2.6 * abs(p.x)));
    gl_FragColor = vec4(clamp(vColor * (1.05 * spark + 0.52 * glint), 0.0, 1.68), clamp((spark + glint) * edge * vAlpha * 0.86, 0.0, 1.0));
  }
}`;

// ---------------------------------------------------------------- Geometry Builders
function buildPointedVaultGeometry(boundaries, segX = 16, segZPerBay = 4) {
  const bays = boundaries.length - 1;
  const totalSegZ = bays * segZPerBay;
  const positions = [];
  const indices = [];

  for (let iz = 0; iz <= totalSegZ; iz++) {
    const bay = Math.min(bays - 1, Math.floor(iz / segZPerBay));
    const bayPhase = iz / segZPerBay - bay;
    const z = mix(boundaries[bay], boundaries[bay + 1], bayPhase);
    // Each raised web meets the transverse ribs, including the shorter bays.
    const bayLift = Math.sin(bayPhase * Math.PI) * 0.14;
    for (let ix = 0; ix <= segX; ix++) {
      const fx = ix / segX;
      const x = mix(-NAVE_HALF_W, NAVE_HALF_W, fx);
      const centerFactor = 1 - Math.abs(x) / NAVE_HALF_W;
      const y = vaultHeightAt(x) + bayLift * centerFactor * centerFactor;
      positions.push(x, y, z);
    }
  }
  const stride = segX + 1;
  for (let iz = 0; iz < totalSegZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      // Winding faces DOWNWARD/INWARD toward the chapel floor!
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildShaftGeometry(shaftSpecs) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const tints = [];
  const strengths = [];
  const seeds = [];
  const indices = [];

  const pushQuad = (topA, botB, topHalfW, botHalfW, roll, tint, strength, seed) => {
    const dir = botB.clone().sub(topA).normalize();
    const refUp = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const baseSide = new THREE.Vector3().crossVectors(dir, refUp).normalize();
    const baseUp = new THREE.Vector3().crossVectors(baseSide, dir).normalize();
    const c = Math.cos(roll);
    const s = Math.sin(roll);
    const side = baseSide.clone().multiplyScalar(c).addScaledVector(baseUp, s).normalize();
    const norm = new THREE.Vector3().crossVectors(side, dir).normalize();

    const tl = topA.clone().addScaledVector(side, -topHalfW);
    const tr = topA.clone().addScaledVector(side, topHalfW);
    const bl = botB.clone().addScaledVector(side, -botHalfW);
    const br = botB.clone().addScaledVector(side, botHalfW);
    // Keep every light-shaft vertex strictly inside the hollowed cathedral masonry envelope
    for (const pt of [tl, tr, bl, br]) {
      pt.x = clamp(pt.x, -NAVE_HALF_W + 0.02, NAVE_HALF_W - 0.02);
      pt.z = clamp(pt.z, NAVE_BACK_Z + 0.04, NAVE_FRONT_Z - 0.04);
      pt.y = clamp(pt.y, FLOOR_Y + 0.05, vaultHeightAt(pt.x) - 0.10);
    }

    const base = positions.length / 3;
    positions.push(tl.x, tl.y, tl.z, tr.x, tr.y, tr.z, bl.x, bl.y, bl.z, br.x, br.y, br.z);
    for (let k = 0; k < 4; k++) {
      normals.push(norm.x, norm.y, norm.z);
      tints.push(tint[0], tint[1], tint[2]);
      strengths.push(strength);
      seeds.push(seed);
    }
    uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
    indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  };

  for (let i = 0; i < shaftSpecs.length; i++) {
    const sp = shaftSpecs[i];
    const topA = new THREE.Vector3(...sp.top);
    const botB = new THREE.Vector3(...sp.bot);
    for (const roll of [-0.52, 0.52]) {
      pushQuad(topA, botB, sp.topW, sp.botW, roll, sp.tint, sp.strength, (i + 1) * 0.73 + roll);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aTint', new THREE.Float32BufferAttribute(tints, 3));
  geo.setAttribute('aStrength', new THREE.Float32BufferAttribute(strengths, 1));
  geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  geo.setIndex(indices);
  return geo;
}

// ============================================================================
// PUBLIC EXPORT: buildChapelInterior(scene, cathedralPos, cathedralYaw, palaceTextures)
// ============================================================================
export function buildChapelInterior(scene, cathedralPos = DEFAULT_CATHEDRAL_POS, cathedralYaw = undefined, palaceTextures = null) {
  const tx = resolveCathedralTransform(cathedralPos, cathedralYaw);
  const room = computeChapelRoom(tx, tx.yaw);

  const group = new THREE.Group();
  group.name = 'Royal Gothic Chapel Sanctuary';
  group.position.set(tx.x, tx.y, tx.z);
  group.rotation.y = tx.yaw;
  scene.add(group);

  const pickables = [];
  const b = createChapelBatcher();
  const candleFlames = []; // { pos: [x,y,z], size, col, isEmber }

  // ---------------------------------------------------------------- 1. Flagstone Marble Floor & Sanctuary Dais (1 draw call)
  const floorTex = createFlagstoneMarbleTex();
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    bumpMap: palaceTextures?.marbleFloorBump || null,
    bumpScale: 0.015,
    roughness: 0.28,
    metalness: 0.05,
    envMapIntensity: 0.72,
    emissive: new THREE.Color(0x1c150e),
    emissiveIntensity: 0.05,
  });
  const floorCol = createUvCollector();
  // Main sanctuary floor (y = 0.295, cleanly above exterior snow at y=0 and flush with top portal step at 0.2915)
  const floorW = NAVE_HALF_W * 2;
  const floorD = NAVE_FRONT_Z - NAVE_BACK_Z;
  const floorMidZ = (NAVE_FRONT_Z + NAVE_BACK_Z) * 0.5;
  floorCol.addPlane(floorW, floorD, 0, FLOOR_Y, floorMidZ, -Math.PI * 0.5, 0, 0, 3.5, 4.8);
  // Subtle perimeter sub-floor sill skirt sealing any gap at floor level inside doorway
  floorCol.add(new THREE.BoxGeometry(floorW - 0.02, 0.20, floorD - 0.02), 0, FLOOR_Y - 0.105, floorMidZ);

  // 3 stepped white-marble & limestone sanctuary dais risers leading to the High Altar
  const daisSteps = [
    { zFront: -2.52, zBack: NAVE_BACK_Z + 0.01, h: 0.135, yTop: FLOOR_Y + 0.135 },
    { zFront: -2.84, zBack: NAVE_BACK_Z + 0.01, h: 0.140, yTop: FLOOR_Y + 0.275 },
    { zFront: -3.16, zBack: NAVE_BACK_Z + 0.01, h: 0.140, yTop: FLOOR_Y + 0.415 },
  ];
  for (const st of daisSteps) {
    const sd = st.zFront - st.zBack;
    const sz = (st.zFront + st.zBack) * 0.5;
    floorCol.add(new THREE.BoxGeometry(floorW - 0.06, st.h, sd), 0, st.yTop - st.h * 0.5, sz);
  }
  const ALTAR_FLOOR_Y = daisSteps[2].yTop; // 0.71m
  const floorMesh = floorCol.bake(group, floorMat, 'chapel_floor');
  if (floorMesh) floorMesh.receiveShadow = true;

  // ---------------------------------------------------------------- 2. Plush Deep-Burgundy & Gilded-Trim Aisle Carpet Runner (1 draw call)
  const runnerTex = createNavyGoldRunnerTex();
  const runnerMat = new THREE.MeshStandardMaterial({
    map: runnerTex,
    roughness: 0.88,
    metalness: 0.04,
    emissive: new THREE.Color(0x26070f),
    emissiveIntensity: 0.12,
  });
  const runnerCol = createUvCollector();
  // Main nave runner from doorway threshold straight to sanctuary steps
  runnerCol.addPlane(1.44, 5.72, 0, FLOOR_Y + 0.008, 0.34, -Math.PI * 0.5, 0, 0, 1, 2.8);
  // Stair carpet ascending the 3 sanctuary steps to the High Altar
  runnerCol.addPlane(1.44, 0.32, 0, daisSteps[0].yTop + 0.008, -2.68, -Math.PI * 0.5, 0, 0, 1, 0.18);
  runnerCol.addPlane(1.44, 0.135, 0, FLOOR_Y + 0.068, -2.514, 0, 0, 0, 1, 0.08);
  runnerCol.addPlane(1.44, 0.32, 0, daisSteps[1].yTop + 0.008, -3.00, -Math.PI * 0.5, 0, 0, 1, 0.18);
  runnerCol.addPlane(1.44, 0.140, 0, daisSteps[0].yTop + 0.070, -2.834, 0, 0, 0, 1, 0.08);
  runnerCol.addPlane(1.44, 0.58, 0, ALTAR_FLOOR_Y + 0.008, -3.45, -Math.PI * 0.5, 0, 0, 1, 0.32);
  runnerCol.addPlane(1.44, 0.140, 0, daisSteps[1].yTop + 0.070, -3.154, 0, 0, 0, 1, 0.08);
  const carpetMesh = runnerCol.bake(group, runnerMat, 'chapel_carpet');
  if (carpetMesh) carpetMesh.receiveShadow = true;

  // ---------------------------------------------------------------- 3. Gothic Stone Vault, Ribs, Walls & Arcade Piers
  // Soaring 4-bay pointed groin-vault web ceiling (height gradient warm below -> cathedral twilight stone above)
  // Keep the bundled piers and sconces clear of all three lancet reveals.
  const bayZs = [NAVE_BACK_Z + 0.19, -2.18, 0.32, 1.24, NAVE_FRONT_Z - 0.19];
  const vaultGeo = buildPointedVaultGeometry([NAVE_BACK_Z, ...bayZs.slice(1, -1), NAVE_FRONT_Z]);
  b.pushRaw('stone', vaultGeo, 0xd8cbb6, null, (_x, y) => mix(0.84, 0.50, smooth(VAULT_SPRING_Y, VAULT_APEX_Y, y)));
  vaultGeo.dispose();

  // Textured ashlar limestone wall lining (1 draw call): replaces the flat beige shell faces with dressed stone
  // that darkens from a lit mid-wall into a dusky vault, so candle pools + stained-glass gobo light read clearly.
  const ashlarMat = new THREE.MeshStandardMaterial({
    color: palaceTextures?.limestoneMap ? 0xf0e4d0 : 0xcbbca2,
    map: palaceTextures?.limestoneMap || null,
    bumpMap: palaceTextures?.limestoneBump || null,
    bumpScale: 0.032,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.28,
    emissive: new THREE.Color(0x20150c),
    emissiveIntensity: 0.03,
  });
  const ashlarMesh = new THREE.Mesh(buildAshlarLiningGeometry(), ashlarMat);
  ashlarMesh.name = 'chapel_ashlar_walls';
  ashlarMesh.receiveShadow = true;
  group.add(ashlarMesh);

  // Interior stone wall wainscot & dressed ashlar dado along flanks + rear apse (strictly within |x|<=2.78, z>=-4.46)
  for (const s of [-1, 1]) {
    b.box('stone', 0xc9bba4, s * 2.75, 0.78, floorMidZ, 0.08, 0.96, floorD - 0.04);
    b.box('stone', 0xdfd3be, s * 2.73, 1.28, floorMidZ, 0.12, 0.08, floorD - 0.04);
    // Upper stone wall cornice stringcourse below vault springline
    b.box('stone', 0xdfd3be, s * 2.72, VAULT_SPRING_Y - 0.06, floorMidZ, 0.14, 0.14, floorD - 0.04);
  }
  // Rear apse lower dado & sanctuary stone stringcourse
  b.box('stone', 0xc9bba4, 0, 0.88, NAVE_BACK_Z + 0.04, floorW - 0.04, 1.18, 0.08);
  b.box('stone', 0xdfd3be, 0, 3.92, NAVE_BACK_Z + 0.05, floorW - 0.04, 0.14, 0.12);

  // Interior pointed Gothic portal arch surround framing the open oak doors cleanly (opening 2.52 x 3.58 >= 2.48 x 3.55!)
  const innerPortalFrame = shapeFromPts(archOutlinePts(2.88, 3.82));
  innerPortalFrame.holes.push(shapeFromPts(archOutlinePts(2.52, 3.58)));
  b.extrudeShape('stone', 0xddd0bb, innerPortalFrame, 0.14, 0, 0.30, NAVE_FRONT_Z - 0.14, 0);

  // Bundled Gothic wall colonnettes, transverse arches and cross-ribs.
  for (let i = 0; i < bayZs.length; i++) {
    const bz = bayZs[i];
    // Bundled triple-shaft wall colonnettes + carved bases & gilded capitals on both sides
    for (const s of [-1, 1]) {
      const px = s * 2.66;
      b.box('stone', 0xc6b8a1, px, 0.52, bz, 0.28, 0.45, 0.34);
      b.cyl('stone', 0xd8cbb6, px, 2.65, bz, 0.10, 0.11, 3.95, 8);
      b.cyl('stone', 0xcfc1ab, px - s * 0.05, 2.65, bz - 0.10, 0.055, 0.06, 3.92, 6);
      b.cyl('stone', 0xcfc1ab, px - s * 0.05, 2.65, bz + 0.10, 0.055, 0.06, 3.92, 6);
      // Gilded foliate capital & stone abacus
      b.lathe('gold', 0xe2bc66, px, 4.46, bz, [[0.09, 0], [0.13, 0.12], [0.15, 0.22], [0.12, 0.26]], 8);
      b.box('stone', 0xe5d8c2, px, 4.73, bz, 0.30, 0.10, 0.34);
      b.rod('stone', 0xd9cbb6, [px, 4.76, bz], [px, vaultHeightAt(px) - 0.04, bz], 0.135, 0.11, 8);
      // Warm gilded brass sanctuary wall sconce & glowing taper on interior nave piers (3 pairs = 6 sconces!)
      if (i >= 1 && i <= 3) {
        const sx = s * 2.48;
        const sy = 2.62;
        b.box('gold', 0xc89a44, s * 2.57, sy - 0.05, bz, 0.16, 0.04, 0.06);
        b.cyl('gold', 0xe2ba62, sx, sy, bz, 0.075, 0.042, 0.05, 8);
        b.cyl('candles', 0xfff0d2, sx, sy + 0.14, bz, 0.022, 0.025, 0.24, 6);
        candleFlames.push({ pos: [sx, sy + 0.29, bz], size: 0.22, col: [1.0, 0.78, 0.36], isEmber: 0 });
      }
    }

    // Transverse pointed Gothic stone arch rib spanning across the nave
    const transPts = [];
    for (let k = 0; k <= 12; k++) {
      const x = mix(-2.68, 2.68, k / 12);
      transPts.push([x, vaultHeightAt(x) - 0.06, bz]);
    }
    b.tube('stone', 0xe4d7c2, transPts, 0.095, 16, 5);
    // Delicate gold-leaf ridge bead running along underside of each transverse arch
    const goldRibPts = transPts.map(([x, y, z]) => [x, y - 0.06, z]);
    b.tube('gold', 0xd8ae56, goldRibPts, 0.020, 14, 4);

    // Diagonal cross-vault groin ribs & gilded central ceiling boss inside each bay
    if (i < bayZs.length - 1) {
      const z0 = bayZs[i];
      const z1 = bayZs[i + 1];
      const zm = (z0 + z1) * 0.5;
      for (const diag of [-1, 1]) {
        const dPts = [];
        for (let k = 0; k <= 10; k++) {
          const f = k / 10;
          const x = mix(-2.66 * diag, 2.66 * diag, f);
          const z = mix(z0, z1, f);
          const bayLift = Math.sin(f * Math.PI) * 0.14;
          const cf = 1 - Math.abs(x) / NAVE_HALF_W;
          dPts.push([x, vaultHeightAt(x) + bayLift * cf * cf - 0.05, z]);
        }
        b.tube('stone', 0xdcd0bc, dPts, 0.068, 14, 5);
      }
      // Sculpted gilded Gothic vault ceiling boss where the groin ribs intersect!
      const bossY = VAULT_APEX_Y + 0.06;
      b.cyl('gold', 0xe8c268, 0, bossY, zm, 0.22, 0.18, 0.10, 8);
      b.ball('gold', 0xf2d17c, 0, bossY - 0.06, zm, 0.12, 0.08, 0.12, 8, 5);
    }
  }
  // Longitudinal central stone ridge rib connecting all 4 gilded ceiling bosses
  b.rod('stone', 0xe4d7c2, [0, VAULT_APEX_Y + 0.04, NAVE_BACK_Z + 0.14], [0, VAULT_APEX_Y + 0.04, NAVE_FRONT_Z - 0.14], 0.065, 0.065, 6);

  // Stone Gothic frames around the 6 interior side lancets, rear apse rose & flanking lancets, and front rose window
  for (const s of [-1, 1]) {
    for (const lz of [-3.08, -0.55, 2.12]) {
      const frame = shapeFromPts(archOutlinePts(1.16, 3.52));
      frame.holes.push(shapeFromPts(archOutlinePts(0.92, 3.28).map(([u, v]) => [u, v + 0.08])));
      b.extrudeShape('stone', 0xe0d3be, frame, 0.20, s * 2.77, 1.18, lz, s > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
      // Window stone sill
      b.box('stone', 0xe6dac5, s * 2.64, 1.21, lz, 0.28, 0.10, 1.24);
    }
  }
  // A deep cylindrical reveal behind the moulding. The glass stays just in
  // front of the masonry lining, with separate stone ribs and fine lead cames.
  function addRoseTracery(y, wallZ, radius, inward) {
    const z = depth => wallZ + inward * depth;
    const jamb = new THREE.Shape();
    jamb.absarc(0, 0, radius + 0.085, 0, TAU, false);
    const aperture = new THREE.Path();
    aperture.absarc(0, 0, radius - 0.032, 0, TAU, true);
    jamb.holes.push(aperture);
    b.extrudeShape('stone', 0x978578, jamb, 0.19, 0, y, z(0.03), inward > 0 ? 0 : Math.PI);
    b.torus('stone', 0xe2d5bf, 0, y, z(0.206), radius + 0.055, 0.092, 6, 36, 0);
    b.torus('gold', 0xe6bf68, 0, y, z(0.224), radius - 0.04, 0.024, 5, 36, 0);
    // Match the atlas artwork at radii 52, 152 and 194 of 242 pixels.
    const unit = radius / 242;
    b.torus('stone', 0xe4d6bf, 0, y, z(0.107), 52 * unit, 0.031, 5, 24, 0);
    b.torus('stone', 0xd7c4a9, 0, y, z(0.107), 152 * unit, 0.024, 5, 36, 0);
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12;
      const mid = a + Math.PI / 12;
      const radial = (r, depth) => [r * Math.cos(a), y + r * Math.sin(a), z(depth)];
      b.rod('stone', 0xd9cbb6, radial(52 * unit, 0.107), radial(radius - 0.02, 0.107), 0.016, 0.026);
      b.rod('stone', 0x423940, radial(52 * unit, 0.135), radial(radius - 0.02, 0.135), 0.009, 0.012, 5);
      b.torus('stone', 0x52444a, 194 * unit * Math.cos(mid), y + 194 * unit * Math.sin(mid),
        z(0.074), 34 * unit, 0.013, 4, 14, 0);
    }
  }
  addRoseTracery(5.25, NAVE_BACK_Z, 1.14, 1);
  addRoseTracery(6.03, NAVE_FRONT_Z, 1.28, -1);
  for (const s of [-1, 1]) {
    const apseFrame = shapeFromPts(archOutlinePts(0.84, 2.58));
    apseFrame.holes.push(shapeFromPts(archOutlinePts(0.64, 2.36).map(([u, v]) => [u, v + 0.08])));
    b.extrudeShape('stone', 0xe0d3be, apseFrame, 0.20, s * 1.76, 1.98, NAVE_BACK_Z + 0.02, 0);
  }

  // ---------------------------------------------------------------- 4. Carved White-Marble & Gold Winter-Star High Altar
  const altarZ = -3.78;
  // Stepped marble altar plinth + sculpted mensa body
  b.box('marble', 0xe8e0d2, 0, ALTAR_FLOOR_Y + 0.07, altarZ, 2.64, 0.14, 1.06);
  b.box('marble', 0xf2ece1, 0, ALTAR_FLOOR_Y + 0.58, altarZ, 2.38, 0.88, 0.86);
  // Overhanging honed Carrara marble mensa table top + beveled molding
  b.box('marble', 0xf7f2e8, 0, ALTAR_FLOOR_Y + 1.06, altarZ, 2.58, 0.10, 1.00);
  b.box('gold', 0xe4bc62, 0, ALTAR_FLOOR_Y + 1.005, altarZ + 0.45, 2.48, 0.035, 0.08);
  const ALTAR_TOP_Y = ALTAR_FLOOR_Y + 1.11; // 1.82m

  // 5 Gothic relief arches & recessed royal-burgundy + gold Winter-Star altar frontal
  b.box('wood', 0x4c0d1b, 0, ALTAR_FLOOR_Y + 0.56, altarZ + 0.432, 2.08, 0.72, 0.025);
  for (let i = -2; i <= 2; i++) {
    const ax = i * 0.44;
    b.cyl('marble', 0xf6f0e4, ax - 0.21, ALTAR_FLOOR_Y + 0.56, altarZ + 0.45, 0.030, 0.032, 0.72, 6);
    if (i === 2) b.cyl('marble', 0xf6f0e4, ax + 0.21, ALTAR_FLOOR_Y + 0.56, altarZ + 0.45, 0.030, 0.032, 0.72, 6);
    b.torus('gold', 0xe8c166, ax, ALTAR_FLOOR_Y + 0.78, altarZ + 0.45, 0.16, 0.018, 4, 10, 0, 0, 0);
  }
  // Golden 8-point Winter-Star relief medallion centered on the High Altar frontal
  for (let r = 0; r < 4; r++) {
    b.box('gold', 0xf4cf72, 0, ALTAR_FLOOR_Y + 0.56, altarZ + 0.46, 0.34, 0.042, 0.028, 0, 0, r * Math.PI / 4);
  }
  b.ball('candles', 0xfff2cc, 0, ALTAR_FLOOR_Y + 0.56, altarZ + 0.475, 0.055, 0.055, 0.030, 8, 5);

  // Carved White-Marble Tripartite Pointed-Arch Gothic Reredos Screen rising behind the High Altar (stops cleanly below Rose!)
  const reredosZ = -4.20;
  b.box('marble', 0xeee7da, 0, ALTAR_TOP_Y + 0.68, reredosZ, 2.52, 1.36, 0.18);
  b.box('marble', 0xf6f0e4, 0, ALTAR_TOP_Y + 1.40, reredosZ, 2.64, 0.12, 0.24);
  b.box('gold', 0xe4bc62, 0, ALTAR_TOP_Y + 1.48, reredosZ + 0.06, 2.58, 0.045, 0.14);
  // Tripartite Pointed Gothic Shallow Stone Relief Arcade (central sanctuary arch + twin flanking blind lancets!)
  const reredosNiches = [
    { cx: 0.0, w: 0.90, h: 1.24, y0: ALTAR_TOP_Y + 0.08, isCenter: true },
    { cx: -0.88, w: 0.58, h: 1.08, y0: ALTAR_TOP_Y + 0.12, isCenter: false },
    { cx:  0.88, w: 0.58, h: 1.08, y0: ALTAR_TOP_Y + 0.12, isCenter: false },
  ];
  for (const n of reredosNiches) {
    const faceZ = reredosZ + 0.098;
    const archPts = archOutlinePts(n.w, n.h);
    // Shadowed recessed carved limestone shallow-relief niche backing
    b.box('marble', n.isCenter ? 0xd9cfc0 : 0xd3c8b7, n.cx, n.y0 + n.h * 0.42, faceZ - 0.008, n.w * 0.88, n.h * 0.72, 0.018);
    // Pointed Gothic outer stone archivolt molding & fine inner gilded relief tracery fillet
    for (let k = 0; k < archPts.length - 1; k++) {
      const [x0, y0] = archPts[k];
      const [x1, y1] = archPts[k + 1];
      b.rod('marble', 0xf6f0e4, [n.cx + x0, n.y0 + y0, faceZ + 0.024], [n.cx + x1, n.y0 + y1, faceZ + 0.024], 0.026, 0.026, 5);
      b.rod('gold', 0xe2ba60, [n.cx + x0 * 0.90, n.y0 + y0 * 0.94, faceZ + 0.032], [n.cx + x1 * 0.90, n.y0 + y1 * 0.94, faceZ + 0.032], 0.011, 0.011, 4);
    }
    // Slender engaged marble jamb colonnettes with gilded bases & capitals framing each pointed bay
    for (const s of [-1, 1]) {
      const jx = n.cx + s * (n.w * 0.5);
      const jh = n.h * 0.57;
      b.cyl('marble', 0xf8f3e8, jx, n.y0 + jh * 0.5, faceZ + 0.028, 0.024, 0.028, jh, 6);
      b.box('gold', 0xe4be64, jx, n.y0 + 0.03, faceZ + 0.030, 0.072, 0.045, 0.064);
      b.box('gold', 0xebd076, jx, n.y0 + jh + 0.01, faceZ + 0.030, 0.076, 0.046, 0.068);
    }
    // Carved Gothic trefoil rosette medallion tucked cleanly inside the pointed arch spandrel
    const foilY = n.y0 + n.h * 0.75;
    b.torus('marble', 0xf5efe3, n.cx, foilY, faceZ + 0.022, n.isCenter ? 0.14 : 0.095, 0.016, 4, 12, 0, 0, 0);
    b.torus('gold', 0xe8c46a, n.cx, foilY, faceZ + 0.028, n.isCenter ? 0.095 : 0.064, 0.010, 4, 10, 0, 0, 0);
    if (!n.isCenter) {
      // Flanking blind vertical Gothic tracery mullion bar dividing each side niche
      b.cyl('marble', 0xf2ebde, n.cx, n.y0 + n.h * 0.34, faceZ + 0.016, 0.016, 0.018, n.h * 0.66, 5);
    }
  }
  // Central Gothic gable canopy over the Bethlehem Altar Cross + 4 slender marble pinnacles with gilded finials
  for (const s of [-1, 1]) {
    b.rod('marble', 0xf4ede0, [s * 0.66, ALTAR_TOP_Y + 1.42, reredosZ + 0.06], [0, ALTAR_TOP_Y + 2.04, reredosZ + 0.06], 0.055, 0.055, 5);
    b.rod('gold', 0xf0ca70, [s * 0.62, ALTAR_TOP_Y + 1.44, reredosZ + 0.11], [0, ALTAR_TOP_Y + 2.02, reredosZ + 0.11], 0.022, 0.022, 4);
  }
  b.ball('gold', 0xf6d680, 0, ALTAR_TOP_Y + 2.10, reredosZ + 0.06, 0.065, 0.085, 0.065, 8, 5);
  for (const px of [-1.22, -0.62, 0.62, 1.22]) {
    const tall = Math.abs(px) < 0.9 ? 1.82 : 1.56;
    b.box('marble', 0xf4eee2, px, ALTAR_TOP_Y + tall * 0.5, reredosZ + 0.04, 0.14, tall, 0.16);
    b.cyl('marble', 0xf8f3e8, px, ALTAR_TOP_Y + tall + 0.24, reredosZ + 0.04, 0.008, 0.09, 0.48, 4, 0, Math.PI * 0.25);
    b.ball('gold', 0xf4cf72, px, ALTAR_TOP_Y + tall + 0.50, reredosZ + 0.04, 0.042, 0.058, 0.042, 6, 4);
  }

  // Radiant Golden Bethlehem Altar Cross & Eight-Point Winter-Star Halo crowning the High Altar
  const crossBaseY = ALTAR_TOP_Y;
  b.lathe('gold', 0xe4bc62, 0, crossBaseY, altarZ - 0.08, [
    [0.24, 0], [0.22, 0.06], [0.14, 0.14], [0.06, 0.26], [0.09, 0.34], [0.045, 0.40],
  ], 10);
  b.box('gold', 0xf4ce6c, 0, crossBaseY + 0.86, altarZ - 0.08, 0.075, 0.98, 0.052);
  b.box('gold', 0xf4ce6c, 0, crossBaseY + 1.02, altarZ - 0.08, 0.58, 0.072, 0.052);
  // Trefoil cross finials + radiant 8-point Bethlehem starburst halo behind the cross intersection
  for (const [fx, fy] of [[0, crossBaseY + 1.36], [-0.30, crossBaseY + 1.02], [0.30, crossBaseY + 1.02]]) {
    b.ball('gold', 0xfbe08e, fx, fy, altarZ - 0.08, 0.055, 0.055, 0.040, 8, 5);
  }
  for (let r = 0; r < 8; r++) {
    const a = (r / 8) * TAU;
    const len = r % 2 === 0 ? 0.36 : 0.24;
    b.rod('gold', 0xfbe088,
      [0, crossBaseY + 1.02, altarZ - 0.10],
      [Math.cos(a) * len, crossBaseY + 1.02 + Math.sin(a) * len, altarZ - 0.10],
      0.018, 0.004, 4);
  }
  b.ball('candles', 0xfff6d8, 0, crossBaseY + 1.02, altarZ - 0.04, 0.065, 0.065, 0.036, 8, 6);

  // Carved Marble Sanctuary Communion Rail flanking the central aisle steps (leaves center 1.72m wide open!)
  for (const s of [-1, 1]) {
    const railX = s * 1.80;
    const railZ = -2.56;
    b.box('marble', 0xeee7da, railX, FLOOR_Y + 0.06, railZ, 1.76, 0.12, 0.20);
    b.box('marble', 0xf7f2e8, railX, FLOOR_Y + 0.78, railZ, 1.80, 0.09, 0.22);
    b.box('gold', 0xe2bc62, railX, FLOOR_Y + 0.73, railZ + 0.09, 1.74, 0.024, 0.03);
    for (let k = 0; k < 5; k++) {
      const bx = s * (1.02 + k * 0.38);
      b.cyl('marble', 0xf3ece0, bx, FLOOR_Y + 0.42, railZ, 0.038, 0.048, 0.62, 7);
    }
    b.box('marble', 0xf5efe4, s * 0.94, FLOOR_Y + 0.44, railZ, 0.16, 0.80, 0.20);
    b.ball('gold', 0xe8c268, s * 0.94, FLOOR_Y + 0.90, railZ, 0.068, 0.075, 0.068, 8, 5);
  }

  // ---------------------------------------------------------------- 5. 24 Flickering Warm Beeswax Votive Candles (Stepped Brass Candelabras)
  const addCandle = (x, yBase, z, height, radius = 0.024, flameSize = 0.21) => {
    b.cyl('gold', 0xdca94e, x, yBase, z, radius * 1.85, radius * 1.35, 0.024, 8);
    b.cyl('candles', 0xfff0d4, x, yBase + height * 0.5 + 0.01, z, radius * 0.92, radius, height, 7);
    candleFlames.push({
      pos: [x, yBase + height + 0.038, z],
      size: flameSize,
      col: [1.0, 0.78, 0.36],
      isEmber: 0,
    });
  };

  // A) Two Stepped 6-Branch Brass Altar Candelabras (12 altar candles total: 6 left + 6 right!)
  for (const s of [-1, 1]) {
    const cx = s * 0.88;
    const cz = altarZ - 0.04;
    b.lathe('gold', 0xd8a84c, cx, ALTAR_TOP_Y, cz, [
      [0.14, 0], [0.11, 0.04], [0.04, 0.14], [0.055, 0.22], [0.032, 0.34],
    ], 8);
    const branchOffsets = [
      [-0.28, 0.20, 0.06, 0.19],
      [-0.17, 0.30, 0.02, 0.23],
      [-0.06, 0.38, -0.02, 0.27],
      [0.06, 0.38, -0.02, 0.27],
      [0.17, 0.30, 0.02, 0.23],
      [0.28, 0.20, 0.06, 0.19],
    ];
    for (const [ox, oy, oz, ch] of branchOffsets) {
      const px = cx + ox * s;
      const py = ALTAR_TOP_Y + oy;
      const pz = cz + oz;
      b.rod('gold', 0xcfa046, [cx, ALTAR_TOP_Y + 0.16, cz], [px, py, pz], 0.014, 0.012, 5);
      addCandle(px, py, pz, ch, 0.020, 0.19);
    }
  }

  // B) Two Standing Stepped Sanctuary Brass Votive Candle Racks (12 votive candles total: 6 left + 6 right = 24 total!)
  for (const s of [-1, 1]) {
    const rx = s * 1.94;
    const rz = -3.18;
    const rBaseY = ALTAR_FLOOR_Y;
    // Sculpted brass floor stand & two stepped curved votive trays
    b.cyl('gold', 0xbe8f3c, rx, rBaseY + 0.04, rz, 0.22, 0.28, 0.08, 8);
    b.cyl('gold', 0xd4a44a, rx, rBaseY + 0.44, rz, 0.036, 0.052, 0.78, 8);
    b.box('gold', 0xcfa048, rx, rBaseY + 0.84, rz, 0.68, 0.042, 0.22, -s * 0.22);
    b.box('gold', 0xdcb054, rx, rBaseY + 1.00, rz - 0.12, 0.62, 0.042, 0.18, -s * 0.22);
    const cosA = Math.cos(-s * 0.22);
    const sinA = Math.sin(-s * 0.22);
    for (let k = -1; k <= 1; k++) {
      // Front lower tier (3 candles)
      const lx1 = k * 0.22;
      addCandle(rx + lx1 * cosA, rBaseY + 0.87, rz - lx1 * sinA, 0.15 + (k === 0 ? 0.04 : 0), 0.024, 0.20);
      // Back upper tier (3 candles)
      const lx2 = k * 0.20;
      addCandle(rx + lx2 * cosA, rBaseY + 1.03, rz - 0.12 - lx2 * sinA, 0.17 + (k === 0 ? 0.04 : 0), 0.024, 0.20);
    }
  }

  // Festive Christmas Evergreen Boughs, Velvet Ribbons & Gold Baubles adorning the High Altar & Sanctuary Urns
  for (let i = -5; i <= 5; i++) {
    const gx = i * 0.22;
    const sag = 0.06 * Math.cos((i / 5) * Math.PI * 0.5);
    b.ball('foliage', i % 2 === 0 ? 0x184c2e : 0x225e38, gx, ALTAR_TOP_Y + 0.02 - sag, altarZ + 0.48, 0.15, 0.09, 0.11, 7, 5);
    if (i % 2 === 0) {
      b.ball('gold', i % 4 === 0 ? 0xf2c868 : 0xb81c30, gx, ALTAR_TOP_Y + 0.02 - sag, altarZ + 0.56, 0.036, 0.036, 0.036, 6, 4);
    }
  }
  // Two sculpted multi-tiered deep-emerald Alpine fir trees in marble urns flanking the rear apse corners (0 extra calls!)
  const boughGeo = new THREE.ConeGeometry(0.11, 0.42, 5);
  boughGeo.rotateX(Math.PI * 0.5);
  boughGeo.translate(0, 0, 0.19);
  const firGreens = [0x0d3620, 0x134529, 0x1a5433, 0x103d24];
  for (const s of [-1, 1]) {
    const ux = s * 2.18;
    const uz = -4.02;
    b.lathe('marble', 0xece5d8, ux, ALTAR_FLOOR_Y, uz, [
      [0.24, 0], [0.16, 0.14], [0.12, 0.28], [0.28, 0.56], [0.30, 0.64], [0.24, 0.66],
    ], 10);
    // Slender dark wooden fir trunk + inner dark-foliage core so no bare gaps show between boughs
    b.cyl('wood', 0x3b2113, ux, ALTAR_FLOOR_Y + 1.38, uz, 0.024, 0.052, 1.56, 6);
    b.cyl('foliage', 0x0b2d1a, ux, ALTAR_FLOOR_Y + 1.46, uz, 0.025, 0.21, 1.50, 7);
    // 5 natural ascending whorls of layered drooping deep-emerald fir boughs!
    const firTiers = [
      { y: 0.84, n: 8, scale: 1.18, droop: 0.42 },
      { y: 1.16, n: 7, scale: 1.00, droop: 0.36 },
      { y: 1.48, n: 6, scale: 0.82, droop: 0.30 },
      { y: 1.78, n: 5, scale: 0.64, droop: 0.24 },
      { y: 2.04, n: 4, scale: 0.46, droop: 0.16 },
    ];
    firTiers.forEach((tier, ti) => {
      for (let bi = 0; bi < tier.n; bi++) {
        const a = (bi / tier.n) * TAU + ti * 0.52 + (s > 0 ? 0.35 : 0);
        const col = firGreens[(ti + bi) % firGreens.length];
        const bScale = tier.scale * (0.92 + ((bi * 3 + ti) % 3) * 0.08);
        // Primary drooping needle bough + upper side sprig for lush natural evergreen silhouette
        b.addGeo('foliage', boughGeo, col, ux, ALTAR_FLOOR_Y + tier.y, uz, tier.droop, a, 0, bScale, bScale * 0.72, bScale);
        b.addGeo('foliage', boughGeo, firGreens[(ti + bi + 1) % firGreens.length],
          ux, ALTAR_FLOOR_Y + tier.y + 0.055, uz, tier.droop - 0.16, a + 0.24, 0, bScale * 0.76, bScale * 0.60, bScale * 0.80);
      }
    });
    // Crown apical fir shoot + golden Bethlehem star finial
    b.cyl('foliage', 0x1a5634, ux, ALTAR_FLOOR_Y + 2.25, uz, 0.012, 0.085, 0.30, 6);
    b.ball('gold', 0xf6d47a, ux, ALTAR_FLOOR_Y + 2.45, uz, 0.058, 0.078, 0.058, 6, 4);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + (s > 0 ? 0.4 : 0);
      const oy = ALTAR_FLOOR_Y + 0.88 + k * 0.175;
      const or = 0.40 - k * 0.036;
      b.ball('gold', k % 2 === 0 ? 0xf2ca6c : 0xa8182a, ux + Math.cos(a) * or, oy, uz + Math.sin(a) * or, 0.034, 0.034, 0.034, 6, 4);
    }
  }
  boughGeo.dispose();

  // ---------------------------------------------------------------- 6. 6 Rows of Sculpted Carved Dark-Oak Gothic Cathedral Pews
  const pewZs = [1.48, 0.74, 0.00, -0.74, -1.48, -2.18];
  const pewLen = 1.44; // spans |x| from 1.06 to 2.50, leaving generous 2.12m central navy-and-gold aisle & clear choir sightline!
  for (let row = 0; row < pewZs.length; row++) {
    const pz = pewZs[row];
    for (const s of [-1, 1]) {
      const cx = s * 1.78;
      // Beveled oak seat plank + angled carved Gothic backrest + top cap rail + lower kneeler rail
      b.box('wood', 0x52311e, cx, FLOOR_Y + 0.45, pz, pewLen, 0.055, 0.40);
      b.box('wood', 0x452717, cx, FLOOR_Y + 0.74, pz + 0.19, pewLen, 0.44, 0.050, 0, -0.11);
      b.box('wood', 0x623b24, cx, FLOOR_Y + 0.97, pz + 0.21, pewLen + 0.04, 0.062, 0.082);
      b.box('wood', 0x3b2113, cx, FLOOR_Y + 0.14, pz + 0.28, pewLen - 0.08, 0.055, 0.14);
      // Sculpted Gothic poppyhead bench ends (both aisle end & wall end!)
      for (const end of [-1, 1]) {
        const ex = cx + end * (pewLen * 0.5 + 0.02);
        b.box('wood', 0x482a19, ex, FLOOR_Y + 0.50, pz + 0.04, 0.075, 1.00, 0.48);
        // Carved trefoil Gothic finial atop each pew bench end
        b.cyl('wood', 0x5e3822, ex, FLOOR_Y + 1.06, pz + 0.14, 0.025, 0.058, 0.16, 6);
        b.ball('gold', 0xd8ae52, ex, FLOOR_Y + 1.15, pz + 0.14, 0.030, 0.036, 0.030, 6, 4);
      }
      // Subtle festive evergreen winter sprig & tiny gold bow on aisle-facing pew ends!
      const aisleX = s * 1.01;
      b.ball('foliage', 0x1b5231, aisleX, FLOOR_Y + 0.86, pz + 0.12, 0.060, 0.090, 0.056, 6, 4);
      b.ball('gold', row % 2 === 0 ? 0xe8be62 : 0xb41c30, aisleX - s * 0.03, FLOOR_Y + 0.86, pz + 0.14, 0.026, 0.026, 0.026, 5, 3);
    }
  }

  // ---------------------------------------------------------------- 7. Interactive Carved Oak Choir Lectern / Carol Manuscript Stand
  const lecternPos = [1.02, daisSteps[0].yTop, -2.42]; // right side of sanctuary step, 100% clear sightline from nave entry!
  const lecternYaw = -0.34;
  {
    const [lx, ly, lz] = lecternPos;
    // Octagonal stepped dark-oak pedestal base & fluted Gothic lectern column
    b.cyl('wood', 0x3f2314, lx, ly + 0.06, lz, 0.28, 0.34, 0.12, 8);
    b.cyl('wood', 0x52301d, lx, ly + 0.16, lz, 0.18, 0.24, 0.10, 8);
    b.cyl('wood', 0x4a2a18, lx, ly + 0.66, lz, 0.075, 0.092, 0.92, 8);
    // Gilded brass Gothic shaft rings & spread-wing support brackets
    b.torus('gold', 0xe6be62, lx, ly + 0.36, lz, 0.098, 0.022, 5, 12);
    b.torus('gold', 0xe6be62, lx, ly + 0.96, lz, 0.092, 0.024, 5, 12);
    b.cyl('gold', 0xdfb454, lx, ly + 1.09, lz, 0.16, 0.065, 0.12, 8);
    // Tilted carved oak reading desk + golden book lip facing toward the nave & choir
    const deskTilt = 0.44;
    b.box('wood', 0x5c3620, lx, ly + 1.22, lz, 0.64, 0.048, 0.46, lecternYaw, deskTilt, 0);
    b.box('gold', 0xeac368, lx - Math.sin(lecternYaw) * 0.21, ly + 1.13, lz + Math.cos(lecternYaw) * 0.21, 0.66, 0.036, 0.042, lecternYaw);
    // Dedicated lectern brass reading candle on the side bracket
    const lcX = lx + Math.cos(lecternYaw) * 0.36;
    const lcZ = lz - Math.sin(lecternYaw) * 0.36;
    b.rod('gold', 0xdba948, [lx, ly + 1.02, lz], [lcX, ly + 1.16, lcZ], 0.015, 0.012, 5);
    addCandle(lcX, ly + 1.16, lcZ, 0.17, 0.020, 0.22);
  }

  // Open Illuminated Carol Manuscript resting on the Choir Lectern (1 draw call with medieval calligraphy!)
  const manuscriptTex = createCarolManuscriptTex();
  const manuscriptMat = new THREE.MeshStandardMaterial({
    map: manuscriptTex,
    emissiveMap: manuscriptTex,
    emissive: new THREE.Color(0xffe0a4),
    emissiveIntensity: 0.44,
    roughness: 0.62,
    metalness: 0.04,
  });
  const manuscriptMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.38), manuscriptMat);
  manuscriptMesh.name = 'chapel_manuscript';
  manuscriptMesh.position.set(lecternPos[0], lecternPos[1] + 1.268, lecternPos[2]);
  manuscriptMesh.rotation.order = 'YXZ';
  manuscriptMesh.rotation.y = lecternYaw;
  manuscriptMesh.rotation.x = -Math.PI * 0.5 + 0.44;
  group.add(manuscriptMesh);

  // Generous invisible click target on the Choir Lectern (`chapel:choir` easter egg!)
  const choirHit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.48, 0.52, 1.56, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  choirHit.name = 'ChapelChoirLecternHit';
  choirHit.position.set(lecternPos[0], lecternPos[1] + 0.86, lecternPos[2]);
  choirHit.userData.indoorProp = { room: 'chapel', kind: 'choir' };
  group.add(choirHit);
  pickables.push(choirHit);

  // ---------------------------------------------------------------- 8. Hanging Gothic Ring Chandelier & Suspended Gilded Sanctuary Censer
  // A) Monumental Hanging Gothic Ring Chandelier suspended from the central vault boss (y=7.80 -> ring at y=4.82)
  const chandZ = -0.58;
  const chandY = 4.82;
  const chandR = 1.04;
  b.torus('gold', 0xcfa044, 0, chandY, chandZ, chandR, 0.048, 6, 28);
  b.torus('gold', 0xe8c36c, 0, chandY + 0.08, chandZ, chandR, 0.022, 5, 28);
  b.torus('gold', 0xb68734, 0, chandY - 0.07, chandZ, chandR * 0.96, 0.020, 5, 24);
  // Central vertical Gothic stem & 4 radial suspension chains up to the central vault boss
  b.rod('gold', 0xc89942, [0, chandY - 0.28, chandZ], [0, VAULT_APEX_Y + 0.04, chandZ], 0.024, 0.024, 6);
  b.ball('gold', 0xf0cc74, 0, chandY - 0.34, chandZ, 0.11, 0.14, 0.11, 8, 5);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI * 0.25;
    const rx = Math.cos(a) * chandR;
    const rz = chandZ + Math.sin(a) * chandR;
    b.rod('gold', 0xcfa046, [rx, chandY + 0.06, rz], [0, chandY + 1.55, chandZ], 0.015, 0.015, 5);
    b.rod('gold', 0xc2923c, [rx, chandY, rz], [0, chandY - 0.06, chandZ], 0.014, 0.014, 5);
  }
  // 12 Gothic crown turrets & flickering beeswax pillar candles around the Ring Chandelier
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const px = Math.cos(a) * (chandR + 0.02);
    const pz = chandZ + Math.sin(a) * (chandR + 0.02);
    b.cyl('gold', 0xe6be64, px, chandY + 0.12, pz, 0.068, 0.046, 0.06, 6);
    b.cyl('candles', 0xfff2d6, px, chandY + 0.24, pz, 0.025, 0.028, 0.20, 6);
    candleFlames.push({ pos: [px, chandY + 0.37, pz], size: 0.22, col: [1.0, 0.80, 0.40], isEmber: 0 });
  }

  // B) Gently Swinging Suspended Gilded Sanctuary Censer — hung on Gospel side of sanctuary so the central Rose Window is 100% unobstructed!
  const censerX = -1.02;
  const censerZ = -2.75;
  const censerTopY = vaultHeightAt(censerX);
  const censerDrop = 4.22; // floats gracefully at y ≈ 3.19m beside the sanctuary steps, balancing the Choir Lectern on +X!
  const censerY = censerTopY - censerDrop;
  const censerPivot = new THREE.Group();
  censerPivot.name = 'ChapelSanctuaryCenserPivot';
  censerPivot.position.set(censerX, censerTopY, censerZ);
  group.add(censerPivot);
  b.rod('censer', 0xd4a64c, [0, 0, 0], [0, -censerDrop + 0.45, 0], 0.011, 0.011, 5);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    b.rod('censer', 0xe4bd64, [0, -censerDrop + 0.45, 0], [Math.cos(a) * 0.16, -censerDrop + 0.06, Math.sin(a) * 0.16], 0.009, 0.009, 4);
  }
  b.lathe('censer', 0xedc66c, 0, -censerDrop - 0.18, 0, [
    [0.01, 0], [0.05, 0.08], [0.18, 0.18], [0.21, 0.26], [0.16, 0.36], [0.11, 0.46], [0.04, 0.56], [0.01, 0.62],
  ], 10);
  b.torus('censer', 0xf6d884, 0, -censerDrop + 0.06, 0, 0.20, 0.022, 5, 16);
  // Warm glowing censer incense coal ember synchronized to relocated censer anchor
  candleFlames.push({ pos: [censerX, censerY + 0.04, censerZ], size: 0.30, col: [1.0, 0.58, 0.20], isEmber: 1 });

  // ---------------------------------------------------------------- Bake Vertex-Colored PBR Buckets (7 draw calls)
  const stoneMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    bumpMap: palaceTextures?.limestoneBump || null,
    bumpScale: 0.022,
    roughness: 0.80,
    metalness: 0.03,
    emissive: new THREE.Color(0x2c2014),
    emissiveIntensity: 0.05,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.24,
    metalness: 0.06,
    envMapIntensity: 1.15,
    emissive: new THREE.Color(0x32291e),
    emissiveIntensity: 0.14,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.50,
    metalness: 0.05,
    envMapIntensity: 0.54,
    emissive: new THREE.Color(0x28160b),
    emissiveIntensity: 0.06,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.30,
    metalness: 0.82,
    envMapIntensity: 1.28,
    emissive: new THREE.Color(0x4a300c),
    emissiveIntensity: 0.18,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.58,
    metalness: 0.04,
    emissive: new THREE.Color(0x0e2416),
    emissiveIntensity: 0.18,
  });
  const candlesMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.02,
    emissive: new THREE.Color(0xffb858),
    emissiveIntensity: 0.44,
  });

  const stoneMesh = b.bakeBucket('stone', group, stoneMat, 'chapel_stone');
  const marbleMesh = b.bakeBucket('marble', group, marbleMat, 'chapel_marble');
  const woodMesh = b.bakeBucket('wood', group, woodMat, 'chapel_wood');
  const goldMesh = b.bakeBucket('gold', group, goldMat, 'chapel_gold');
  const foliageMesh = b.bakeBucket('foliage', group, foliageMat, 'chapel_foliage');
  const candlesMesh = b.bakeBucket('candles', group, candlesMat, 'chapel_candles');
  const censerMesh = b.bakeBucket('censer', censerPivot, goldMat, 'chapel_censer');
  b.disposeCache();
  if (marbleMesh) marbleMesh.receiveShadow = true;
  if (woodMesh) woodMesh.receiveShadow = true;

  // ---------------------------------------------------------------- 9. Luminous Interior Stained-Glass Windows (1 draw call!)
  const glassAtlas = createStainedGlassAtlas();
  const stainedGlassMat = new THREE.MeshStandardMaterial({
    map: glassAtlas,
    emissiveMap: glassAtlas,
    emissive: new THREE.Color(0xfff0dc),
    emissiveIntensity: 1.18,
    roughness: 0.28,
    metalness: 0.08,
  });
  const glassCol = createUvCollector();

  const addRosePane = (x, y, z, radius, ry) => {
    const g = new THREE.CircleGeometry(radius, 48);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      // Equal pixel scale on both axes keeps the lead rings on the jewels.
      uv.setXY(i, 0.25 + (uv.getX(i) - 0.5) * 484 / 1024, 0.5 + (uv.getY(i) - 0.5) * 484 / 512);
    }
    glassCol.add(g, x, y, z, 0, ry, 0);
  };

  const addLancetPane = (x, y, z, width, height, ry) => {
    const g = new THREE.ShapeGeometry(shapeFromPts(archOutlinePts(width, height)));
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      // Map lancet UV into right half [0.52..0.98] of stained-glass atlas
      const u = clamp(uv.getX(i) / width + 0.5, 0, 1);
      const v = clamp(uv.getY(i) / height, 0, 1);
      uv.setXY(i, 0.52 + u * 0.46, 0.02 + v * 0.96);
    }
    glassCol.add(g, x, y, z, 0, ry, 0);
  };

  // Rear Apse Sanctuary Rose Window + flanking apse lancet pair (facing +Z toward visitor!)
  addRosePane(0, 5.25, NAVE_BACK_Z + 0.04, 1.14, 0);
  addLancetPane(-1.76, 2.02, NAVE_BACK_Z + 0.04, 0.64, 2.34, 0);
  addLancetPane(+1.76, 2.02, NAVE_BACK_Z + 0.04, 0.64, 2.34, 0);
  // 6 Side Nave Stained-Glass Lancets (matching exterior lancets at z = -3.08, -0.55, 2.12!)
  for (const lz of [-3.08, -0.55, 2.12]) {
    addLancetPane(-2.76, 1.24, lz, 0.92, 3.26, Math.PI * 0.5);
    addLancetPane(+2.76, 1.24, lz, 0.92, 3.26, -Math.PI * 0.5);
  }
  // Interior Front Gable Rose Window (facing -Z into the nave!)
  addRosePane(0, 6.03, NAVE_FRONT_Z - 0.04, 1.28, Math.PI);
  glassCol.bake(group, stainedGlassMat, 'chapel_stained_glass');

  // ---------------------------------------------------------------- 10. Feathered Jewel-Colored Stained-Glass Light Shafts (1 draw call!)
  const shaftUniforms = {
    uTime: { value: 0 },
    uGain: { value: 0.72 },
    uChoir: { value: 0 },
  };
  // One axis for the luminous west pane, dust shaft and projected cookie.
  const westPane = new THREE.Vector3(-2.76, 3.44, -0.55);
  const aisleSpot = new THREE.Vector3(0.45, FLOOR_Y + 0.04, -1.05);
  const shaftSpecs = [
    // Majestic Rear Apse Rose Window celestial light shaft descending onto the High Altar & Bethlehem Cross
    { top: [0.0, 5.00, -3.95], bot: [0.0, 1.45, -2.45], topW: 0.78, botW: 1.45, tint: [0.95, 0.74, 0.44], strength: 0.145 },
    // Left side nave stained-glass lancets streaming angled jewel rays down-right across the oak pews & aisle
    { top: [-2.48, 3.55, -3.08], bot: [-0.25, 0.75, -2.65], topW: 0.38, botW: 0.84, tint: [0.36, 0.64, 1.00], strength: 0.115 },
    { top: [-2.48, 3.55, 2.12], bot: [-0.30, 0.60, 1.65], topW: 0.36, botW: 0.80, tint: [0.34, 0.84, 0.72], strength: 0.095 },
    // Right side nave stained-glass lancets streaming angled jewel rays down-left across the aisle
    { top: [2.48, 3.55, -3.08], bot: [0.25, 0.75, -2.65], topW: 0.38, botW: 0.84, tint: [0.98, 0.72, 0.36], strength: 0.115 },
    { top: [2.48, 3.55, -0.55], bot: [0.15, 0.55, -0.25], topW: 0.38, botW: 0.88, tint: [0.54, 0.58, 1.00], strength: 0.105 },
    { top: [2.48, 3.55, 2.12], bot: [0.30, 0.60, 1.65], topW: 0.36, botW: 0.80, tint: [0.96, 0.62, 0.42], strength: 0.095 },
    // 2 soft angled dust-mote shafts riding the stained-glass gobo spotlight from the left lancets onto pews + carpet
    { top: westPane.clone().lerp(aisleSpot, 0.08).toArray(), bot: aisleSpot.toArray(), topW: 0.30, botW: 1.35, tint: [1.00, 0.58, 0.48], strength: 0.215 },
    { top: [-2.52, 3.85, 2.12], bot: [0.90, 0.42, 0.85], topW: 0.50, botW: 1.28, tint: [0.46, 0.68, 1.00], strength: 0.175 },
  ];
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: shaftUniforms,
    vertexShader: SHAFT_VERT,
    fragmentShader: SHAFT_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const shaftMesh = new THREE.Mesh(buildShaftGeometry(shaftSpecs), shaftMat);
  shaftMesh.name = 'chapel_light_shafts';
  shaftMesh.renderOrder = 3;
  group.add(shaftMesh);

  // ---------------------------------------------------------------- 11. 42 Flickering Candle Flames + Censer Ember (1 draw call!)
  const flameCount = candleFlames.length;
  const fPos = new Float32Array(flameCount * 3);
  const fCol = new Float32Array(flameCount * 3);
  const fMeta = new Float32Array(flameCount * 3);
  const fRng = mulberry32(7213);
  for (let i = 0; i < flameCount; i++) {
    const cf = candleFlames[i];
    fPos.set(cf.pos, i * 3);
    fCol.set(cf.col, i * 3);
    fMeta.set([fRng(), cf.size, cf.isEmber], i * 3);
  }
  const flameGeo = new THREE.BufferGeometry();
  flameGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  flameGeo.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
  flameGeo.setAttribute('aMeta', new THREE.BufferAttribute(fMeta, 3));
  const flameUniforms = {
    uTime: { value: 0 },
    uPixel: { value: 0.001 },
    uGain: { value: 0.92 },
  };
  const flamePoints = new THREE.Points(flameGeo, new THREE.ShaderMaterial({
    uniforms: flameUniforms,
    vertexShader: FLAME_VERT,
    fragmentShader: FLAME_FRAG,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  flamePoints.name = 'chapel_flames';
  flamePoints.renderOrder = 4;
  group.add(flamePoints);

  // ---------------------------------------------------------------- 12. Ambient Incense Motes + Choir Harmony Burst Pool (1 draw call!)
  const LOOP_MOTES = 72;
  const BURST_SLOTS = 200;
  const TOTAL_FX = LOOP_MOTES + BURST_SLOTS;
  const fxPos = new THREE.BufferAttribute(new Float32Array(TOTAL_FX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const fxCol = new THREE.BufferAttribute(new Float32Array(TOTAL_FX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const fxVel = new THREE.BufferAttribute(new Float32Array(TOTAL_FX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const fxLife = new THREE.BufferAttribute(new Float32Array(TOTAL_FX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const fxAcc = new THREE.BufferAttribute(new Float32Array(TOTAL_FX * 3), 3).setUsage(THREE.DynamicDrawUsage);

  const fxRng = mulberry32(9917);
  // Ambient looping sanctuary light motes & incense wisps rising from relocated censer & nave beams
  for (let i = 0; i < LOOP_MOTES; i++) {
    const nearCenser = i < 20;
    const ox = nearCenser ? censerX + (fxRng() - 0.5) * 0.30 : (fxRng() - 0.5) * 4.4;
    const oy = nearCenser ? censerY + 0.06 + fxRng() * 0.24 : 0.95 + fxRng() * 3.8;
    const oz = nearCenser ? censerZ + (fxRng() - 0.5) * 0.30 : mix(-3.9, 2.2, fxRng());
    fxPos.setXYZ(i, ox, oy, oz);
    fxVel.setXYZ(i, (fxRng() - 0.5) * 0.06, nearCenser ? 0.34 + fxRng() * 0.22 : 0.08 + fxRng() * 0.14, (fxRng() - 0.5) * 0.06);
    const tint = i % 4 === 0 ? [0.58, 0.80, 1.0] : (i % 3 === 0 ? [1.0, 0.82, 0.46] : [1.0, 0.92, 0.72]);
    fxCol.setXYZ(i, tint[0], tint[1], tint[2]);
    fxLife.setXYZW(i, -fxRng() * 6.0, 4.2 + fxRng() * 3.2, nearCenser ? 0.15 : 0.08 + fxRng() * 0.08, fxRng());
    fxAcc.setXYZ(i, 0.01, nearCenser ? 0.14 : 0.10, 2); // mode 2 = ambient loop
  }
  for (let i = LOOP_MOTES; i < TOTAL_FX; i++) {
    fxLife.setXYZW(i, -10000, 1, 0, fxRng());
    fxAcc.setXYZ(i, 0, 0, 0);
  }

  const fxGeo = new THREE.BufferGeometry();
  fxGeo.setAttribute('position', fxPos);
  fxGeo.setAttribute('color', fxCol);
  fxGeo.setAttribute('aVel', fxVel);
  fxGeo.setAttribute('aLife', fxLife);
  fxGeo.setAttribute('aAcc', fxAcc);
  const fxUniforms = {
    uTime: { value: 0 },
    uPixel: { value: 0.001 },
    uAmbientGain: { value: 0.75 },
  };
  const fxPoints = new THREE.Points(fxGeo, new THREE.ShaderMaterial({
    uniforms: fxUniforms,
    vertexShader: CHOIR_FX_VERT,
    fragmentShader: CHOIR_FX_FRAG,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  fxPoints.name = 'chapel_choir_fx';
  fxPoints.frustumCulled = false;
  fxPoints.renderOrder = 5;
  group.add(fxPoints);

  let burstSlot = 0;
  function emitBurst(origin, vel, col, start, dur, size, grav, swirl, mode) {
    const idx = LOOP_MOTES + burstSlot;
    burstSlot = (burstSlot + 1) % BURST_SLOTS;
    fxPos.setXYZ(idx, origin[0], origin[1], origin[2]);
    fxVel.setXYZ(idx, vel[0], vel[1], vel[2]);
    fxCol.setXYZ(idx, col[0], col[1], col[2]);
    fxLife.setXYZW(idx, start, dur, size, fxRng());
    fxAcc.setXYZ(idx, grav, swirl, mode);
  }
  function flushBurst() {
    fxPos.needsUpdate = true;
    fxVel.needsUpdate = true;
    fxCol.needsUpdate = true;
    fxLife.needsUpdate = true;
    fxAcc.needsUpdate = true;
  }

  // ---------------------------------------------------------------- 13. Sanctuary Light Rig (1 PointLight + 1 cookie SpotLight, both visible ONLY inside)
  // Positioned forward of the High Altar & votive candelabras so candlelit altar warmth pools on the dais
  // while the jewel-toned stained-glass gobo SpotLight carves dramatic color across the oak pews & aisle carpet.
  const chapelLight = new THREE.PointLight(0xffa44d, 0, 11.2, 1.88);
  chapelLight.name = 'ChapelSanctuaryLight';
  chapelLight.position.set(0, 2.85, -2.55);
  chapelLight.visible = false;
  group.add(chapelLight);

  // Stained-glass gobo: aimed steeply downward from the left lancets across dark oak pews & center navy-gold aisle carpet
  // (keeps jewel pattern saturated on pews + carpet without straddling the opposite right lancet window frame!)
  const stainedCookieTex = createStainedCookieTex();
  const chapelGoboSpot = new THREE.SpotLight(0xfff4ea, 0, 9.6, 0.36, 0.24, 1.12);
  chapelGoboSpot.name = 'ChapelStainedGlassGobo';
  chapelGoboSpot.castShadow = false;
  chapelGoboSpot.map = stainedCookieTex;
  // Retain the original throw distance so the cookie still covers the aisle.
  chapelGoboSpot.position.copy(aisleSpot).lerp(westPane, 6.43 / aisleSpot.distanceTo(westPane));
  chapelGoboSpot.target.position.copy(aisleSpot);
  chapelGoboSpot.visible = false;
  group.add(chapelGoboSpot);
  group.add(chapelGoboSpot.target);

  // ---------------------------------------------------------------- Rotated Walk Clamping & Room Detection
  const cosY = Math.cos(tx.yaw);
  const sinY = Math.sin(tx.yaw);

  function clampPos(pos) {
    if (!pos) return pos;
    const dx = pos.x - tx.x;
    const dz = pos.z - tx.z;
    // World -> cathedral local (inverse Y rotation)
    let lx = dx * cosY - dz * sinY;
    let lz = dx * sinY + dz * cosY;
    lx = clamp(lx, WALK_LOCAL.minX, WALK_LOCAL.maxX);
    lz = clamp(lz, WALK_LOCAL.minZ, WALK_LOCAL.maxZ);
    const ly = clamp(pos.y, WALK_LOCAL.minY, WALK_LOCAL.maxY);
    // Cathedral local -> world
    pos.x = tx.x + lx * cosY + lz * sinY;
    pos.y = ly;
    pos.z = tx.z - lx * sinY + lz * cosY;
    return pos;
  }

  function containsPos(pos) {
    if (!pos) return false;
    const dx = pos.x - tx.x;
    const dz = pos.z - tx.z;
    const lx = dx * cosY - dz * sinY;
    const lz = dx * sinY + dz * cosY;
    return Math.abs(lx) <= NAVE_HALF_W + 0.08 && lz >= NAVE_BACK_Z - 0.08 && lz <= NAVE_FRONT_Z + 0.35 && pos.y >= 0.25 && pos.y <= VAULT_APEX_Y;
  }
  room.containsPos = containsPos;
  room.clampPos = clampPos;

  // ---------------------------------------------------------------- Interactive Choir Lectern Easter Egg (`chapel:choir`)
  const state = {
    time: 0,
    chapelMix: 0,
    wasActive: false,
    choirStart: -100,
  };

  function triggerProp(propInfo = 'choir', t = state.time) {
    const kind = typeof propInfo === 'string' ? propInfo : (propInfo?.kind || 'choir');
    if (kind !== 'choir' && kind !== 'altar' && kind !== 'censer') return false;
    const now = Number.isFinite(t) ? t : state.time;
    state.choirStart = now;

    // 1) Golden-sapphire musical notes spiraling up from the Illuminated Carol Manuscript on the Choir Lectern!
    const noteCols = [
      [1.0, 0.86, 0.42], // cathedral gold
      [0.44, 0.76, 1.0], // royal sapphire
      [1.0, 0.94, 0.72], // ivory starlight
      [0.64, 0.84, 1.0], // celestial azure
    ];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * TAU * 2.0;
      const delay = (i / 36) * 2.6;
      emitBurst(
        [lecternPos[0] + Math.cos(a) * 0.18, lecternPos[1] + 1.32, lecternPos[2] + Math.sin(a) * 0.18],
        [Math.cos(a) * 0.22 - 0.14, 0.86 + fxRng() * 0.42, Math.sin(a) * 0.22 - 0.10],
        noteCols[i % noteCols.length],
        now + delay,
        2.1 + fxRng() * 0.8,
        0.24 + fxRng() * 0.08,
        0.05,
        0.26,
        1, // eighth-note SDF
      );
    }

    // 2) Rising golden-sapphire cathedral harmony light motes ascending from Choir Lectern & High Altar into the groin vault!
    for (let i = 0; i < 144; i++) {
      const fromAltar = i % 3 !== 0;
      const a = fxRng() * TAU;
      const rad = fromAltar ? (0.25 + fxRng() * 1.45) : (0.10 + fxRng() * 0.55);
      const ox = fromAltar ? Math.cos(a) * rad : lecternPos[0] + Math.cos(a) * rad;
      const oy = fromAltar ? (ALTAR_TOP_Y + 0.12 + fxRng() * 0.9) : (lecternPos[1] + 1.15 + fxRng() * 0.35);
      const oz = fromAltar ? (altarZ + 0.25 + Math.sin(a) * rad * 0.65) : (lecternPos[2] + Math.sin(a) * rad);
      const col = i % 2 === 0 ? [1.0, 0.84, 0.44] : (i % 5 === 0 ? [1.0, 0.96, 0.84] : [0.40, 0.72, 1.0]);
      emitBurst(
        [ox, oy, oz],
        [Math.cos(a) * (0.12 + fxRng() * 0.22), 0.75 + fxRng() * 1.05, Math.sin(a) * (0.12 + fxRng() * 0.22)],
        col,
        now + fxRng() * 2.4,
        1.7 + fxRng() * 1.1,
        0.14 + fxRng() * 0.12,
        0.04,
        0.24,
        0, // luminous sparkle mote
      );
    }
    flushBurst();
    return true;
  }

  // ---------------------------------------------------------------- Per-Frame Update
  function update(t, dt, activeRoomId, cur, pixel) {
    const time = Number.isFinite(t) ? t : state.time;
    const step = clamp(Number.isFinite(dt) ? dt : 0.016, 0, 0.05);
    const px = Number.isFinite(pixel) && pixel > 0 ? pixel : 0.001;
    state.time = time;

    const isActive = activeRoomId === 'chapel';
    if (isActive && !state.wasActive) {
      // Immediate warm illumination on entering so instant/snapshot frames are never dark
      state.chapelMix = 1.0;
    } else {
      state.chapelMix = damp(state.chapelMix, isActive ? 1 : 0, isActive ? 10.0 : 6.0, step);
    }
    state.wasActive = isActive;

    // 4.5-second smooth cathedral harmony swell envelope
    const choirAge = time - state.choirStart;
    const choirPulse = choirAge >= 0 && choirAge < 4.5
      ? smooth(0, 0.35, choirAge) * (1 - smooth(3.35, 4.5, choirAge))
      : 0;

    const wg = cur && typeof cur.windowGain === 'number' ? clamp(cur.windowGain, 0.65, 1.25) : 1.0;
    const candleFlick = 0.93 + 0.05 * Math.sin(time * 7.6) + 0.02 * Math.sin(time * 15.3 + 1.1);

    // Strictly 0 GPU light cost when outside the chapel!
    chapelLight.visible = isActive;
    chapelGoboSpot.visible = isActive;
    if (isActive) {
      chapelLight.intensity = 7.2 * state.chapelMix * wg * candleFlick * (1 + 0.36 * choirPulse);
      chapelGoboSpot.intensity = 135.0 * state.chapelMix * wg * (1 + 0.28 * choirPulse);
    } else {
      chapelLight.intensity = 0;
      chapelGoboSpot.intensity = 0;
    }

    // Gentle liturgical pendulum sway on the suspended gilded sanctuary censer
    const swayAmp = 0.042 + 0.050 * choirPulse;
    censerPivot.rotation.z = Math.sin(time * 0.92) * swayAmp;
    censerPivot.rotation.x = Math.cos(time * 0.68) * swayAmp * 0.45;

    // Warm sanctuary glow swell on stained glass, candles, gold altar cross & manuscript during choir crescendo
    stainedGlassMat.emissiveIntensity = (1.14 + 0.46 * choirPulse) * wg;
    candlesMat.emissiveIntensity = 0.44 + 0.32 * choirPulse;
    manuscriptMat.emissiveIntensity = 0.42 + 0.48 * choirPulse;
    goldMat.emissiveIntensity = 0.18 + 0.22 * choirPulse;

    shaftUniforms.uTime.value = time;
    shaftUniforms.uGain.value = mix(0.32, 0.88, state.chapelMix) * wg;
    shaftUniforms.uChoir.value = choirPulse;

    flameUniforms.uTime.value = time;
    flameUniforms.uPixel.value = px;
    flameUniforms.uGain.value = mix(0.65, 0.98, state.chapelMix) * (1 + 0.16 * choirPulse);

    fxUniforms.uTime.value = time;
    fxUniforms.uPixel.value = px;
    fxUniforms.uAmbientGain.value = mix(0.25, 0.85, state.chapelMix) * (1 + 0.45 * choirPulse);
  }

  return {
    group,
    room,
    pickables,
    clampPos,
    containsPos,
    triggerProp,
    update,
    setActiveRoom: (roomId) => {
      const on = roomId === 'chapel';
      chapelLight.visible = on;
      chapelGoboSpot.visible = on;
      if (!on) {
        chapelLight.intensity = 0;
        chapelGoboSpot.intensity = 0;
      }
    },
    lights: { chapelLight, chapelGoboSpot },
  };
}
