// Seventh palace interior: Subterranean Imperial Faberge Crystal & Music-Box Treasury Vault.
// Safely nested below y = 0 (yFloor = -6.00, yCeil = -1.75) with zero outdoor overlap.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, mulberry32, smooth } from './util.js';
import { buildTreasuryFrostPalace } from './treasury_frost_palace.js';

const PI = Math.PI;
const TAU = 2 * PI;

const FLOOR = -6.00;
const CEIL = -1.75;
const SOUTH_Z = -37.28;
const NORTH_Z = -46.72;
const MID_Z = -42.00;
const HALF_W = 7.06;

const EGG_X = 0.0;
const EGG_Z = -42.60;
const PLINTH_H = 0.92;
const PLINTH_TOP = FLOOR + PLINTH_H; // -5.08
const EGG_EQ_Y = PLINTH_TOP + 0.96;  // -4.12 (equator at eye-level vista)
const EGG_EQ_R = 0.56;

const VITRINE_SPOTS = [
  { x: -4.2, z: -44.4, kind: 'tiara', yaw: 0.58 },
  { x: 4.2, z: -44.4, kind: 'swan', yaw: -0.58 },
  { x: -4.2, z: -40.8, kind: 'scepter', yaw: 2.48 },
  { x: 4.2, z: -40.8, kind: 'musicbox', yaw: -2.48 },
];

const camPos = [0.0, -4.25, -38.4];
const camTarget = [0.0, -4.25, -43.4];

export const TREASURY_ROOM = {
  id: 'treasury',
  name: '皇家法贝热冰雪宝库',
  icon: '💎',
  shortName: '宝库',
  outsidePos: [0.0, 2.2, -31.0],
  doorPos: [0.0, -4.4, -37.3],
  insidePos: camPos,
  insideTarget: camTarget,
  camPos,
  camTarget,
  walkBounds: { minX: -5.8, maxX: 5.8, minZ: -45.6, maxZ: -38.0, minY: -4.8, maxY: -2.9 },
};

// Imperial palette
const CREAM = 0xf4ead8;
const CREAM_SHADE = 0xd9cbb4;
const CREAM_WARM = 0xeadbc4;
const MALACHITE = 0x17704c;
const MALACHITE_DEEP = 0x0d4c33;
const MALACHITE_LIGHT = 0x2a8e62;
const CRIMSON = 0x94162a;
const CRIMSON_DEEP = 0x6a0d1c;
const CRIMSON_PLUSH = 0xb21e36;
const BURGUNDY_ROPE = 0x5c1022;
const ROYAL_BLUE_VELVET = 0x1e3474; // renders deep regal #172756 through neutral damask map
const IVORY_SATIN = 0xfcf4e3;
const IVORY_GOLD = 0xf7e0a6;
const CHAMP_WHITE = 0xfffaf0;
const GOLD = 0xf4c86a;
const CHAMPAGNE = 0xffdfa0;
const BRASS = 0xc8923f;
const BRONZE = 0x8f5b28;
const PLATINUM = 0xdde8f6;
const SAPPHIRE = 0x1a4ca8;
const SAPPHIRE_DEEP = 0x0f2f72;
const SAPPHIRE_BRIGHT = 0x4b8cf0;
const ICE_DIAMOND = 0xd8f1ff;
const SNOW_WHITE = 0xf0f6ff;

// ---------------------------------------------------------------------------
// Procedural Texture Generators (CanvasTexture with clean DataTexture fallback)
// ---------------------------------------------------------------------------
function paintTexture(width, height, fallbackRgb, draw, repeatX = 1, repeatY = 1, isLinear = false) {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas')
    : typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, height) : null;
  if (canvas) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas?.getContext('2d');
  let tex;
  if (ctx) {
    draw(ctx, width, height);
    tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
  } else {
    tex = new THREE.DataTexture(new Uint8Array([fallbackRgb[0], fallbackRgb[1], fallbackRgb[2], 255]), 1, 1);
  }
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.colorSpace = isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeFloorMarbleTextures() {
  const map = paintTexture(512, 512, [196, 184, 162], (ctx, w, h) => {
    const rng = mulberry32(4701);
    const half = w * 0.5;
    const q = w * 0.25;
    // Base Calacatta ivory
    ctx.fillStyle = '#efe6d5';
    ctx.fillRect(0, 0, w, h);

    // Draw diagonal 50/50 diamond-checkerboard Nero-Marquina black & Calacatta ivory tiles
    const drawDiamond = (cx, cy, r, fill) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };

    // Ivory mineral veins across full sheet first
    for (let i = 0; i < 42; i++) {
      ctx.beginPath();
      let x = rng() * w;
      let y = rng() * h;
      ctx.moveTo(x, y);
      for (let s = 0; s < 6; s++) {
        x += (rng() - 0.35) * 85;
        y += (rng() - 0.35) * 85;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(196,164,106,0.22)' : 'rgba(138,132,122,0.18)';
      ctx.lineWidth = 1.0 + rng() * 2.4;
      ctx.stroke();
    }

    // Nero-Marquina black marble diamonds (radius q = w/4 -> exact 50% dark / 50% ivory lattice)
    const darkCenters = [
      [0, 0], [half, 0], [w, 0],
      [0, half], [half, half], [w, half],
      [0, h], [half, h], [w, h],
    ];
    const ivoryCenters = [[q, q], [3 * q, q], [q, 3 * q], [3 * q, 3 * q]];
    ctx.save();
    ctx.beginPath();
    for (const [cx, cy] of darkCenters) {
      ctx.moveTo(cx, cy - q);
      ctx.lineTo(cx + q, cy);
      ctx.lineTo(cx, cy + q);
      ctx.lineTo(cx - q, cy);
      ctx.closePath();
    }
    ctx.clip();
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#14161e');
    grad.addColorStop(0.5, '#1d202b');
    grad.addColorStop(1, '#12141c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Crisp white calcite & gold-ochre veins inside Nero-Marquina black marble
    for (let i = 0; i < 46; i++) {
      ctx.beginPath();
      let x = rng() * w;
      let y = rng() * h;
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (rng() - 0.32) * 76;
        y += (rng() - 0.42) * 76;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = i % 4 === 0 ? 'rgba(218,176,94,0.26)' : 'rgba(228,234,246,0.20)';
      ctx.lineWidth = 0.7 + rng() * 1.4;
      ctx.stroke();
    }
    ctx.restore();

    // Fine golden brass inlay seams along diamond edges
    ctx.strokeStyle = 'rgba(216,174,88,0.72)';
    ctx.lineWidth = 3.2;
    for (const [cx, cy] of darkCenters) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - q);
      ctx.lineTo(cx + q, cy);
      ctx.lineTo(cx, cy + q);
      ctx.lineTo(cx - q, cy);
      ctx.closePath();
      ctx.stroke();
    }
    // Delicate inner champagne pinstripe on Calacatta ivory diamonds
    ctx.strokeStyle = 'rgba(182,142,68,0.34)';
    ctx.lineWidth = 1.4;
    for (const [cx, cy] of ivoryCenters) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - (q - 10));
      ctx.lineTo(cx + (q - 10), cy);
      ctx.lineTo(cx, cy + (q - 10));
      ctx.lineTo(cx - (q - 10), cy);
      ctx.closePath();
      ctx.stroke();
    }
    // Corner brass cabochon diamonds at all 4-tile grid joints (q*a, q*b with a+b odd)
    for (let a = 0; a <= 4; a++) {
      for (let b = 0; b <= 4; b++) {
        if ((a + b) % 2 === 1) {
          const cx = q * a;
          const cy = q * b;
          drawDiamond(cx, cy, 11, '#d7ab54');
          drawDiamond(cx, cy, 5.5, '#f8e2a6');
        }
      }
    }
  }, 6.0, 4.0, false);

  const roughnessMap = paintTexture(256, 256, [54, 54, 54], (ctx, w, h) => {
    const half = w * 0.5;
    const q = w * 0.25;
    const darkCenters = [
      [0, 0], [half, 0], [w, 0],
      [0, half], [half, half], [w, half],
      [0, h], [half, h], [w, h],
    ];
    ctx.fillStyle = '#383838'; // ~0.22 polished Calacatta marble
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#282828'; // ~0.16 mirror-honed Nero-Marquina marble
    for (const [cx, cy] of darkCenters) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - q);
      ctx.lineTo(cx + q, cy);
      ctx.lineTo(cx, cy + q);
      ctx.lineTo(cx - q, cy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#686868';
    ctx.lineWidth = 2.4;
    for (const [cx, cy] of darkCenters) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - q);
      ctx.lineTo(cx + q, cy);
      ctx.lineTo(cx, cy + q);
      ctx.lineTo(cx - q, cy);
      ctx.closePath();
      ctx.stroke();
    }
  }, 6.0, 4.0, true);

  return { map, roughnessMap };
}

function makeCreamMarbleTextures() {
  const map = paintTexture(512, 512, [232, 222, 204], (ctx, w, h) => {
    const rng = mulberry32(4719);
    ctx.fillStyle = '#eee4d4';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 64; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 36 + rng() * 90;
      const g = ctx.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, i % 2 ? 'rgba(255,250,240,0.22)' : 'rgba(196,178,150,0.16)');
      g.addColorStop(1, 'rgba(238,228,212,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 38; i++) {
      ctx.beginPath();
      let x = rng() * w;
      let y = 0;
      ctx.moveTo(x, y);
      for (let s = 1; s <= 8; s++) {
        x += (rng() - 0.5) * 48;
        y = (s / 8) * h;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(176,154,120,0.20)' : 'rgba(255,252,244,0.26)';
      ctx.lineWidth = 1.0 + rng() * 2.6;
      ctx.stroke();
    }
  }, 2, 2, false);

  const bumpMap = paintTexture(256, 256, [128, 128, 128], (ctx, w, h) => {
    const rng = mulberry32(4723);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 36; i++) {
      ctx.beginPath();
      let x = rng() * w;
      let y = 0;
      ctx.moveTo(x, y);
      for (let s = 1; s <= 6; s++) {
        x += (rng() - 0.5) * 32;
        y = (s / 6) * h;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = i % 2 ? 'rgba(165,165,165,0.28)' : 'rgba(96,96,96,0.24)';
      ctx.lineWidth = 1.2 + rng() * 2.0;
      ctx.stroke();
    }
  }, 2, 2, true);

  return { map, bumpMap };
}

function makeMalachiteTexture() {
  // Authentic Russian Ural malachite: organic concentric botryoidal emerald & deep-viridian mineral rings
  const map = paintTexture(512, 512, [22, 108, 72], (ctx, w, h) => {
    const rng = mulberry32(4747);
    const baseGrad = ctx.createLinearGradient(0, 0, w, h);
    baseGrad.addColorStop(0.0, '#072a1c');
    baseGrad.addColorStop(0.5, '#0d462e');
    baseGrad.addColorStop(1.0, '#062417');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    const palette = [
      '#062317', '#0b422a', '#146a44', '#1f8a59',
      '#34ad75', '#52c890', '#18754b', '#093622',
    ];

    // Layered concentric organic malachite nodules (botryoidal eyes) wrapped seamlessly across edges
    const centers = [];
    for (let c = 0; c < 11; c++) {
      centers.push({
        x: rng() * w,
        y: rng() * h,
        maxR: 96 + rng() * 115,
        eccX: 0.78 + rng() * 0.48,
        eccY: 0.78 + rng() * 0.48,
        rot: rng() * TAU,
        phase: Math.floor(rng() * palette.length),
        wobble: 0.06 + rng() * 0.08,
        freq: 3 + Math.floor(rng() * 4),
      });
    }

    for (const nod of centers) {
      for (const ox of [-w, 0, w]) {
        for (const oy of [-h, 0, h]) {
          const cx = nod.x + ox;
          const cy = nod.y + oy;
          if (cx < -nod.maxR * 1.4 || cx > w + nod.maxR * 1.4 || cy < -nod.maxR * 1.4 || cy > h + nod.maxR * 1.4) continue;
          const rings = 14;
          for (let rIdx = rings; rIdx >= 1; rIdx--) {
            const frac = rIdx / rings;
            const rad = nod.maxR * frac;
            ctx.beginPath();
            const steps = 40;
            for (let s = 0; s <= steps; s++) {
              const a = (s / steps) * TAU;
              const undulate = 1 + nod.wobble * Math.sin(a * nod.freq + frac * 5.0) + 0.04 * Math.cos(a * (nod.freq + 2) - frac * 3.2);
              const lx = Math.cos(a) * rad * nod.eccX * undulate;
              const ly = Math.sin(a) * rad * nod.eccY * undulate;
              const rx = cx + lx * Math.cos(nod.rot) - ly * Math.sin(nod.rot);
              const ry = cy + lx * Math.sin(nod.rot) + ly * Math.cos(nod.rot);
              if (s === 0) ctx.moveTo(rx, ry);
              else ctx.lineTo(rx, ry);
            }
            ctx.closePath();
            ctx.fillStyle = palette[(nod.phase + rIdx) % palette.length];
            ctx.globalAlpha = 0.72;
            ctx.fill();
            if (rIdx % 3 === 0) {
              ctx.strokeStyle = 'rgba(116, 224, 168, 0.34)';
              ctx.lineWidth = 1.6;
              ctx.stroke();
            }
          }
        }
      }
    }
    ctx.globalAlpha = 1.0;

    // Sweeping wavy mineral agate ribbon veins across the polished stone slab
    for (let v = 0; v < 22; v++) {
      const y0 = (v / 22) * h;
      const amp = 12 + rng() * 20;
      const freq = 1 + Math.floor(rng() * 3);
      const ph = rng() * TAU;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 6) {
        const u = x / w;
        const y = y0 + Math.sin(u * TAU * freq + ph) * amp + Math.cos(u * TAU * (freq + 2) - ph) * (amp * 0.32);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = v % 3 === 0 ? 'rgba(92, 212, 152, 0.24)' : v % 3 === 1 ? 'rgba(4, 24, 15, 0.32)' : 'rgba(34, 146, 94, 0.26)';
      ctx.lineWidth = 2.0 + rng() * 4.5;
      ctx.stroke();
    }
  }, 2, 1, false);

  const bumpMap = paintTexture(256, 256, [128, 128, 128], (ctx, w, h) => {
    const rng = mulberry32(4751);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let c = 0; c < 10; c++) {
      const cx = rng() * w;
      const cy = rng() * h;
      for (let r = 80; r >= 10; r -= 10) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, TAU);
        ctx.strokeStyle = (r / 10) % 2 === 0 ? 'rgba(176,176,176,0.30)' : 'rgba(84,84,84,0.28)';
        ctx.lineWidth = 3.0;
        ctx.stroke();
      }
    }
  }, 2, 1, true);

  return { map, bumpMap };
}

function makeVelvetDamaskTexture() {
  // Neutral high-value plush damask & velvet nap map so vertex colors render true
  // (lush Louvre crimson in alcoves AND deep royal blue #172756 on the plinth cushion).
  return paintTexture(256, 256, [214, 210, 206], (ctx, w, h) => {
    const rng = mulberry32(4733);
    ctx.fillStyle = '#d4d0cb';
    ctx.fillRect(0, 0, w, h);
    // Subtle imperial diamond-brocade damask sheen
    ctx.strokeStyle = 'rgba(255, 252, 246, 0.36)';
    ctx.lineWidth = 2.0;
    const step = 64;
    for (let y = 0; y <= h; y += step) {
      for (let x = 0; x <= w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, y - 24);
        ctx.quadraticCurveTo(x + 14, y - 10, x + 24, y);
        ctx.quadraticCurveTo(x + 14, y + 10, x, y + 24);
        ctx.quadraticCurveTo(x - 14, y + 10, x - 24, y);
        ctx.quadraticCurveTo(x - 14, y - 10, x, y - 24);
        ctx.stroke();
        ctx.fillStyle = 'rgba(248, 244, 238, 0.24)';
        ctx.beginPath();
        ctx.arc(x, y, 5.5, 0, TAU);
        ctx.fill();
      }
    }
    // Fine plush velvet nap grain
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = rng() < 0.5 ? 'rgba(255,252,248,0.09)' : 'rgba(110,104,98,0.11)';
      ctx.fillRect(rng() * w, rng() * h, 1.5, 2.2);
    }
  }, 3, 3, false);
}

function makeIvorySatinTexture() {
  // Luminous ivory-white quilted satin & subtle champagne-gold guilloche weave for egg petal interior lining
  return paintTexture(256, 256, [250, 241, 222], (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#fffaf0');
    grad.addColorStop(0.5, '#f8ebd0');
    grad.addColorStop(1, '#ecd6a8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Delicate pleated radial silk sheen ribs
    for (let i = 0; i < 24; i++) {
      const x = (i / 24) * w;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,250,0.22)' : 'rgba(196,162,98,0.12)';
      ctx.fillRect(x, 0, w / 48, h);
    }
    // Fine champagne diamond quilting stitch
    ctx.strokeStyle = 'rgba(218, 180, 102, 0.26)';
    ctx.lineWidth = 1.2;
    const step = 32;
    for (let y = -h; y <= h * 2; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + w);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y - w);
      ctx.stroke();
    }
    // Subtle champagne-gold edge trim
    ctx.strokeStyle = 'rgba(235, 194, 106, 0.55)';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, w - 6, h - 6);
  }, 1, 1, false);
}

function makeGuillocheEnamelTextures() {
  const map = paintTexture(512, 512, [28, 76, 178], (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#103585');
    grad.addColorStop(0.48, '#1b56c4');
    grad.addColorStop(1, '#0b2664');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Engine-turned sinusoidal guilloche engraving waves
    for (let row = 0; row < 48; row++) {
      const baseY = (row / 48) * h;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 4) {
        const u = x / w;
        const wave = 8.5 * Math.sin(u * TAU * 6 + (row % 2) * PI) + 3.2 * Math.sin(u * TAU * 18);
        const y = baseY + wave;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = row % 2 === 0 ? 'rgba(136,204,255,0.22)' : 'rgba(6,18,52,0.28)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Subtle starburst sunburst lines & champagne-gold filigree edge border
    ctx.strokeStyle = 'rgba(170,224,255,0.14)';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 32; i++) {
      const x = (i / 32) * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(245,205,120,0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  }, 1, 1, false);

  const bumpMap = paintTexture(256, 256, [128, 128, 128], (ctx, w, h) => {
    ctx.fillStyle = '#7c7c7c';
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 36; row++) {
      const baseY = (row / 36) * h;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 4) {
        const u = x / w;
        const y = baseY + 5.0 * Math.sin(u * TAU * 6 + (row % 2) * PI);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = row % 2 === 0 ? 'rgba(220,220,220,0.42)' : 'rgba(42,42,42,0.36)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  }, 1, 1, true);

  return { map, bumpMap };
}

// Crisp 256x256 procedural starburst-and-diamond-facet prismatic gobo cookie (DataTexture)
function makeDiamondCausticCookie() {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    const ny = ((j + 0.5) / size) * 2 - 1;
    for (let i = 0; i < size; i++) {
      const nx = ((i + 0.5) / size) * 2 - 1;
      const r = Math.hypot(nx, ny);
      const ang = Math.atan2(ny, nx);
      const mask = 1 - smooth(0.84, 0.99, r);

      // Brilliant-cut octagonal diamond table + star bezel + 16-ray starburst dispersion
      const oct = Math.cos(((ang + PI) % (TAU / 8)) - PI / 8);
      const rOct = r * oct;
      const tableRing = Math.exp(-Math.pow((rOct - 0.19) / 0.032, 2));
      const girdleRing = Math.exp(-Math.pow((rOct - 0.54) / 0.042, 2));
      const outerCrown = Math.exp(-Math.pow((rOct - 0.78) / 0.036, 2));

      const star8 = Math.pow(Math.max(0, Math.cos(ang * 8)), 6);
      const star16 = Math.pow(Math.max(0, Math.cos(ang * 16 + PI * 0.5)), 8);
      const facetGrid = Math.pow(Math.abs(Math.sin(ang * 8 + r * 6.5) * Math.cos(ang * 8 - r * 5.2)), 0.75);
      const centerGlow = Math.exp(-r * r * 14.0);

      // Separate champagne-gold rays & ice-sapphire diamond caustic facets
      const goldRay = (0.58 * star8 + 0.42 * tableRing + 0.45 * centerGlow) * (1 - smooth(0.65, 0.98, r));
      const sapphFacet = (0.64 * star16 + 0.52 * girdleRing + 0.36 * outerCrown + 0.32 * facetGrid * (1 - r)) * smooth(0.08, 0.32, r);
      const crispSpike = (0.75 * tableRing + 0.55 * girdleRing) * (0.45 + 0.55 * star8);

      const cr = clamp((goldRay * 1.04 + sapphFacet * 0.44 + crispSpike * 0.95 + centerGlow * 0.55) * mask, 0, 1);
      const cg = clamp((goldRay * 0.86 + sapphFacet * 0.80 + crispSpike * 0.92 + centerGlow * 0.50) * mask, 0, 1);
      const cb = clamp((goldRay * 0.48 + sapphFacet * 1.12 + crispSpike * 0.88 + centerGlow * 0.42) * mask, 0, 1);

      const idx = 4 * (j * size + i);
      pixels[idx] = Math.round(cr * 255);
      pixels[idx + 1] = Math.round(cg * 255);
      pixels[idx + 2] = Math.round(cb * 255);
      pixels[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(pixels, size, size);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Material & Geometry Batch Helpers (standard PBR only, HDR <= 2.12)
// ---------------------------------------------------------------------------
function makeStandardMat(options) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, ...options });
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(2.12));\n#include <opaque_fragment>'
    );
  };
  return mat;
}

function createBatch() {
  const pieces = [];
  const bones = [];
  let activeBoneIndex = -1;

  function addBone(name, x, y, z, rx = 0, ry = 0, rz = 0) {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.rotation.order = 'YXZ';
    bone.position.set(x, y, z);
    bone.rotation.set(rx, ry, rz);
    bones.push(bone);
    activeBoneIndex = bones.length - 1;
    return bone;
  }

  function selectBone(index) {
    activeBoneIndex = index;
  }

  function add(rawGeo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo;
    if (g !== rawGeo) rawGeo.dispose();

    // Strip any non-standard attributes so mergeGeometries always succeeds
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv' && key !== 'color') {
        g.deleteAttribute(key);
      }
    }

    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    if (x || y || z) g.translate(x, y, z);

    if (activeBoneIndex >= 0) {
      const bone = bones[activeBoneIndex];
      const m = new THREE.Matrix4().compose(
        bone.position,
        new THREE.Quaternion().setFromEuler(bone.rotation),
        new THREE.Vector3(1, 1, 1)
      );
      g.applyMatrix4(m);
    }

    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }

    if (color !== null) {
      const tint = new THREE.Color(color);
      const rgb = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) tint.toArray(rgb, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    } else if (!g.attributes.color) {
      const rgb = new Float32Array(n * 3).fill(1);
      g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    }

    if (bones.length > 0) {
      const bIdx = activeBoneIndex >= 0 ? activeBoneIndex : 0;
      const ids = new Uint16Array(n * 4);
      const weights = new Uint8Array(n * 4);
      for (let i = 0; i < n * 4; i += 4) {
        ids[i] = bIdx;
        weights[i] = 255;
      }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(ids, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
    }
    pieces.push(g);
  }

  function box(c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    add(new THREE.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
  }

  function cyl(c, x, y, z, rt, rb, h, seg = 16, rx = 0, ry = 0, rz = 0) {
    add(new THREE.CylinderGeometry(rt, rb, h, seg), c, x, y, z, rx, ry, rz);
  }

  function sphere(c, x, y, z, sx, sy = sx, sz = sx, segW = 12, segH = 8) {
    const g = new THREE.SphereGeometry(1, segW, segH);
    g.scale(sx, sy, sz);
    add(g, c, x, y, z);
  }

  function torus(c, x, y, z, r, tube, rx = 0, ry = 0, rz = 0, arc = TAU, seg = 32) {
    add(new THREE.TorusGeometry(r, tube, 7, seg, arc), c, x, y, z, rx, ry, rz);
  }

  function oct(c, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
    const g = new THREE.OctahedronGeometry(1, 0);
    g.scale(sx, sy, sz);
    add(g, c, x, y, z, rx, ry, rz);
  }

  function cone(c, x, y, z, r, h, seg = 12, rx = 0, ry = 0, rz = 0) {
    add(new THREE.ConeGeometry(r, h, seg), c, x, y, z, rx, ry, rz);
  }

  function finish(group, name, material) {
    if (bones.length > 0) {
      // Ensure every piece has skinIndex/skinWeight even if added before first bone
      for (const p of pieces) {
        if (!p.attributes.skinIndex) {
          const n = p.attributes.position.count;
          const ids = new Uint16Array(n * 4);
          const weights = new Uint8Array(n * 4);
          for (let i = 0; i < n * 4; i += 4) {
            ids[i] = 0;
            weights[i] = 255;
          }
          p.setAttribute('skinIndex', new THREE.BufferAttribute(ids, 4));
          p.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
        }
      }
    }
    const geo = mergeGeometries(pieces, false);
    for (const p of pieces) p.dispose();
    pieces.length = 0;
    const mesh = bones.length > 0 ? new THREE.SkinnedMesh(geo, material) : new THREE.Mesh(geo, material);
    mesh.name = name;
    if (bones.length > 0) {
      for (const b of bones) mesh.add(b);
      mesh.updateMatrixWorld(true);
      mesh.bind(new THREE.Skeleton(bones));
      geo.computeBoundingSphere();
      mesh.boundingSphere = geo.boundingSphere.clone();
      mesh.boundingSphere.radius += 1.2;
    }
    group.add(mesh);
    return mesh;
  }

  return { addBone, selectBone, add, box, cyl, sphere, torus, oct, cone, finish };
}

// Split Faberge egg petal lune into outer sapphire guilloche shell & independent ivory-satin/champagne-gold inner lining
function evalEggPetalPoint(rEq, height, halfSpanRad, u, v, inset) {
  const phi = v * (PI * 0.5);
  const r = Math.max(0.002, rEq * Math.cos(phi) * (1 - 0.14 * Math.sin(phi)) - inset);
  const y = height * Math.sin(phi);
  const ang = (u * 2 - 1) * halfSpanRad * (1 - 0.06 * v);
  // Bone local space: hinge sits at (0, 0, 0); egg axis sits at (0, y, -rEq)
  const lx = r * Math.sin(ang);
  const lz = r * Math.cos(ang) - rEq;
  return [lx, y, lz];
}

function evalEggPetalNormal(rEq, height, halfSpanRad, u, v, inset, inward = false) {
  const eps = 0.002;
  const u0 = clamp(u - eps, 0, 1);
  const u1 = clamp(u + eps, 0, 1);
  const v0 = clamp(v - eps, 0, 1);
  const v1 = clamp(v + eps, 0, 1);
  const pu0 = evalEggPetalPoint(rEq, height, halfSpanRad, u0, v, inset);
  const pu1 = evalEggPetalPoint(rEq, height, halfSpanRad, u1, v, inset);
  const pv0 = evalEggPetalPoint(rEq, height, halfSpanRad, u, v0, inset);
  const pv1 = evalEggPetalPoint(rEq, height, halfSpanRad, u, v1, inset);
  const duX = pu1[0] - pu0[0], duY = pu1[1] - pu0[1], duZ = pu1[2] - pu0[2];
  const dvX = pv1[0] - pv0[0], dvY = pv1[1] - pv0[1], dvZ = pv1[2] - pv0[2];
  let nx = duY * dvZ - duZ * dvY;
  let ny = duZ * dvX - duX * dvZ;
  let nz = duX * dvY - duY * dvX;
  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-6) {
    // At apex pole (v -> 1), analytic upward/outward normal
    nx = 0; ny = 1; nz = 0;
  } else {
    nx /= len; ny /= len; nz /= len;
  }
  return inward ? [-nx, -ny, -nz] : [nx, ny, nz];
}

function makeEggPetalOuterGeometry(rEq, height, halfSpanRad, radialSegs = 14, heightSegs = 20) {
  const pos = [];
  const norm = [];
  const uv = [];
  const col = [];
  const cOuter = new THREE.Color(0xffffff);

  function pushTri(a, b, c, na, nb, nc, uva, uvb, uvc, tint) {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    norm.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
    uv.push(uva[0], uva[1], uvb[0], uvb[1], uvc[0], uvc[1]);
    for (let k = 0; k < 3; k++) col.push(tint.r, tint.g, tint.b);
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    const v0 = iy / heightSegs;
    const v1 = (iy + 1) / heightSegs;
    for (let ix = 0; ix < radialSegs; ix++) {
      const u0 = ix / radialSegs;
      const u1 = (ix + 1) / radialSegs;
      const o00 = evalEggPetalPoint(rEq, height, halfSpanRad, u0, v0, 0);
      const o10 = evalEggPetalPoint(rEq, height, halfSpanRad, u1, v0, 0);
      const o11 = evalEggPetalPoint(rEq, height, halfSpanRad, u1, v1, 0);
      const o01 = evalEggPetalPoint(rEq, height, halfSpanRad, u0, v1, 0);
      const n00 = evalEggPetalNormal(rEq, height, halfSpanRad, u0, v0, 0, false);
      const n10 = evalEggPetalNormal(rEq, height, halfSpanRad, u1, v0, 0, false);
      const n11 = evalEggPetalNormal(rEq, height, halfSpanRad, u1, v1, 0, false);
      const n01 = evalEggPetalNormal(rEq, height, halfSpanRad, u0, v1, 0, false);
      pushTri(o00, o10, o11, n00, n10, n11, [u0, v0], [u1, v0], [u1, v1], cOuter);
      pushTri(o00, o11, o01, n00, n11, n01, [u0, v0], [u1, v1], [u0, v1], cOuter);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return { geometry: g, vertexColors: col };
}

function makeEggPetalInnerGeometry(rEq, height, halfSpanRad, radialSegs = 14, heightSegs = 20) {
  const pos = [];
  const norm = [];
  const uv = [];
  const col = [];
  const cInner = new THREE.Color(IVORY_SATIN);
  const cLip = new THREE.Color(IVORY_GOLD);
  const thick = 0.025;

  function faceNormal(a, b, c) {
    const abX = b[0] - a[0], abY = b[1] - a[1], abZ = b[2] - a[2];
    const acX = c[0] - a[0], acY = c[1] - a[1], acZ = c[2] - a[2];
    const nx = abY * acZ - abZ * acY;
    const ny = abZ * acX - abX * acZ;
    const nz = abX * acY - abY * acX;
    const len = Math.hypot(nx, ny, nz);
    return len < 1e-6 ? [0, 1, 0] : [nx / len, ny / len, nz / len];
  }

  function pushTri(a, b, c, na, nb, nc, uva, uvb, uvc, tint) {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    norm.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
    uv.push(uva[0], uva[1], uvb[0], uvb[1], uvc[0], uvc[1]);
    for (let k = 0; k < 3; k++) col.push(tint.r, tint.g, tint.b);
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    const v0 = iy / heightSegs;
    const v1 = (iy + 1) / heightSegs;
    for (let ix = 0; ix < radialSegs; ix++) {
      const u0 = ix / radialSegs;
      const u1 = (ix + 1) / radialSegs;
      // Inner luminous ivory-white satin lining (reversed winding + smooth analytic inward normals)
      const i00 = evalEggPetalPoint(rEq, height, halfSpanRad, u0, v0, thick);
      const i10 = evalEggPetalPoint(rEq, height, halfSpanRad, u1, v0, thick);
      const i11 = evalEggPetalPoint(rEq, height, halfSpanRad, u1, v1, thick);
      const i01 = evalEggPetalPoint(rEq, height, halfSpanRad, u0, v1, thick);
      const n00 = evalEggPetalNormal(rEq, height, halfSpanRad, u0, v0, thick, true);
      const n10 = evalEggPetalNormal(rEq, height, halfSpanRad, u1, v0, thick, true);
      const n11 = evalEggPetalNormal(rEq, height, halfSpanRad, u1, v1, thick, true);
      const n01 = evalEggPetalNormal(rEq, height, halfSpanRad, u0, v1, thick, true);
      pushTri(i00, i11, i10, n00, n11, n10, [u0, v0], [u1, v1], [u1, v0], cInner);
      pushTri(i00, i01, i11, n00, n01, n11, [u0, v0], [u0, v1], [u1, v1], cInner);
    }

    // Beveled champagne-gold side lips joining outer sapphire shell to inner ivory satin
    const lo0 = evalEggPetalPoint(rEq, height, halfSpanRad, 0, v0, 0);
    const li0 = evalEggPetalPoint(rEq, height, halfSpanRad, 0, v0, thick);
    const lo1 = evalEggPetalPoint(rEq, height, halfSpanRad, 0, v1, 0);
    const li1 = evalEggPetalPoint(rEq, height, halfSpanRad, 0, v1, thick);
    const nlA = faceNormal(lo0, lo1, li1);
    const nlB = faceNormal(lo0, li1, li0);
    pushTri(lo0, lo1, li1, nlA, nlA, nlA, [0, v0], [0, v1], [0.05, v1], cLip);
    pushTri(lo0, li1, li0, nlB, nlB, nlB, [0, v0], [0.05, v1], [0.05, v0], cLip);

    const ro0 = evalEggPetalPoint(rEq, height, halfSpanRad, 1, v0, 0);
    const ri0 = evalEggPetalPoint(rEq, height, halfSpanRad, 1, v0, thick);
    const ro1 = evalEggPetalPoint(rEq, height, halfSpanRad, 1, v1, 0);
    const ri1 = evalEggPetalPoint(rEq, height, halfSpanRad, 1, v1, thick);
    const nrA = faceNormal(ro0, ri1, ro1);
    const nrB = faceNormal(ro0, ri0, ri1);
    pushTri(ro0, ri1, ro1, nrA, nrA, nrA, [1, v0], [0.95, v1], [1, v1], cLip);
    pushTri(ro0, ri0, ri1, nrB, nrB, nrB, [1, v0], [0.95, v0], [0.95, v1], cLip);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return { geometry: g, vertexColors: col };
}

// ---------------------------------------------------------------------------
// Gallery Architecture: Vaulted Cream Marble, Crimson Alcoves, 4 Candelabra Sconces
// ---------------------------------------------------------------------------
function buildVaultedGallery(group, marble, velvet, gold, crystal, glow, floorTex) {
  // Collect soft warm sconce wall-wash halos inside all arched alcoves (merged into 1 draw call!)
  const alcoveWashGeos = [];
  function pushAlcoveWash(cx, cy, cz, w, h, faceRotY) {
    const g = new THREE.PlaneGeometry(w, h);
    if (faceRotY) g.rotateY(faceRotY);
    g.translate(cx, cy, cz);
    alcoveWashGeos.push(g);
  }

  // 1. Polished Nero-Marquina & Calacatta diamond-checkerboard marble floor (DC #1)
  const floorGeo = new THREE.PlaneGeometry(HALF_W * 2, SOUTH_Z - NORTH_Z);
  floorGeo.rotateX(-PI * 0.5);
  floorGeo.translate(0, FLOOR, MID_Z);
  const floorMat = makeStandardMat({
    vertexColors: false,
    map: floorTex.map,
    roughnessMap: floorTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.10,
    envMapIntensity: 1.08,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.name = 'Nero-Marquina & Calacatta diamond marble floor';
  group.add(floorMesh);

  // Flush gilded brass floor border inlay & octagonal compass rose around central plinth
  const fy = FLOOR + 0.004;
  gold.box(BRASS, 0, fy, SOUTH_Z - 0.65, HALF_W * 2 - 1.3, 0.008, 0.075);
  gold.box(BRASS, 0, fy, NORTH_Z + 0.65, HALF_W * 2 - 1.3, 0.008, 0.075);
  for (const s of [-1, 1]) {
    gold.box(BRASS, s * (HALF_W - 0.65), fy, MID_Z, 0.075, 0.008, SOUTH_Z - NORTH_Z - 1.3);
  }
  gold.torus(GOLD, EGG_X, fy + 0.002, EGG_Z, 1.54, 0.016, PI * 0.5, 0, 0, TAU, 8);
  gold.torus(BRASS, EGG_X, fy + 0.002, EGG_Z, 2.22, 0.014, PI * 0.5, 0, 0, TAU, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    gold.box(GOLD, EGG_X + Math.sin(a) * 1.88, fy + 0.002, EGG_Z + Math.cos(a) * 1.88, 0.028, 0.006, 0.64, 0, a, 0);
  }

  // Helper: recessed crimson-velvet arched museum alcove along a wall
  function addArchedAlcove(cx, cz, width, faceRotY, archSpringY = -3.48, archRise = 0.72, decorate = true) {
    const c = Math.cos(faceRotY);
    const s = Math.sin(faceRotY);
    const place = (b, col, lx, ly, lz, w, h, d, rx = 0, ry = 0, rz = 0) => {
      const wx = cx + lx * c + lz * s;
      const wz = cz - lx * s + lz * c;
      b.box(col, wx, ly, wz, w, h, d, rx, faceRotY + ry, rz);
    };
    const toW = (lx, ly, lz) => [cx + lx * c + lz * s, ly, cz - lx * s + lz * c];

    const dadoH = 0.88;
    const baseY = FLOOR + dadoH; // -5.12
    const rectH = archSpringY - baseY;
    // Recessed plush crimson-velvet panel + arched tympanum
    place(velvet, CRIMSON, 0, baseY + rectH * 0.5, -0.05, width - 0.16, rectH, 0.08);
    // Velvet arch semi-disc approximated cleanly with stepped cylinder disk
    const archDisc = new THREE.CylinderGeometry(width * 0.46, width * 0.46, 0.08, 24, 1, false, 0, PI);
    archDisc.rotateZ(PI * 0.5);
    archDisc.rotateY(PI * 0.5);
    archDisc.scale(1.0, archRise / (width * 0.46), 1.0);
    velvet.add(archDisc, CRIMSON, cx - 0.05 * s, archSpringY, cz - 0.05 * c, 0, faceRotY, 0);

    // Subtle draped crimson velvet side pleats
    for (const side of [-1, 1]) {
      for (let p = 0; p < 2; p++) {
        const px = side * (width * 0.43 - p * 0.08);
        const wx = cx + px * c + 0.01 * s;
        const wz = cz - px * s + 0.01 * c;
        velvet.cyl(p === 0 ? CRIMSON_DEEP : CRIMSON_PLUSH, wx, baseY + rectH * 0.5, wz, 0.048, 0.056, rectH, 10);
      }
    }

    // Carved cream-marble dado base & sill
    place(marble, CREAM_SHADE, 0, FLOOR + dadoH * 0.5, 0.04, width + 0.12, dadoH, 0.18);
    place(marble, CREAM, 0, baseY + 0.04, 0.07, width + 0.18, 0.08, 0.24);
    place(gold, GOLD, 0, baseY + 0.085, 0.16, width + 0.06, 0.022, 0.03);

    // Carved marble archivolt & gilded inner arch trim
    const rArch = width * 0.47;
    const archTrim = new THREE.TorusGeometry(1, 0.045, 7, 24, PI);
    archTrim.scale(rArch, archRise, 0.16);
    marble.add(archTrim, CREAM, cx + 0.08 * s, archSpringY, cz + 0.08 * c, 0, faceRotY, 0);

    const goldArch = new THREE.TorusGeometry(1, 0.022, 6, 24, PI);
    goldArch.scale(rArch - 0.05, archRise - 0.045, 0.12);
    gold.add(goldArch, GOLD, cx + 0.11 * s, archSpringY, cz + 0.11 * c, 0, faceRotY, 0);

    // Sculpted gilded keystone crown at arch apex
    place(gold, CHAMPAGNE, 0, archSpringY + archRise + 0.03, 0.14, 0.18, 0.24, 0.14);
    place(marble, CREAM, 0, archSpringY + archRise + 0.03, 0.10, 0.24, 0.28, 0.10);

    // Soft warm sconce wall-wash halo hugging inner alcove back wall (eliminates dark black holes!)
    const washY = baseY + rectH * 0.56;
    const [wxWash, wyWash, wzWash] = toW(0, washY, 0.008);
    pushAlcoveWash(wxWash, wyWash, wzWash, Math.min(width - 0.34, 2.25), Math.min(rectH + archRise * 0.55, 2.15), faceRotY);

    if (decorate) {
      // Louvre Galerie d'Apollon oval Baroque carved gilt frame + Imperial Heraldic Relief Medallion + Gallery Picture-Light!
      const medY = baseY + rectH * 0.54; // ~ -4.22 (right at viewer eye line)
      const [mx, my, mz] = toW(0, medY, 0.032);
      const ovRx = Math.min(0.46, width * 0.22);
      const ovRy = 0.64;

      // Outer sculpted oval Baroque gilt frame & inner champagne beaded fillet
      const outerOval = new THREE.TorusGeometry(1, 0.048, 7, 28, TAU);
      outerOval.scale(ovRx, ovRy, 0.07);
      gold.add(outerOval, GOLD, mx, my, mz, 0, faceRotY, 0);

      const innerOval = new THREE.TorusGeometry(1, 0.024, 6, 24, TAU);
      innerOval.scale(ovRx * 0.80, ovRy * 0.82, 0.055);
      gold.add(innerOval, CHAMPAGNE, mx, my, mz, 0, faceRotY, 0);

      // Carved Baroque acanthus scroll volutes at top, bottom & left/right cardinal points
      place(gold, CHAMPAGNE, 0, medY + ovRy + 0.06, 0.045, 0.22, 0.14, 0.055);
      place(gold, GOLD, 0, medY - ovRy - 0.05, 0.040, 0.16, 0.10, 0.045);
      for (const side of [-1, 1]) {
        const [sx, sy, sz] = toW(side * (ovRx + 0.045), medY, 0.040);
        gold.sphere(CHAMPAGNE, sx, sy, sz, 0.046, 0.095, 0.032, 8, 6);
        // Sculpted crossed gilded laurel wreath branches embracing the lower medallion
        const wreath = new THREE.TorusGeometry(0.24, 0.016, 5, 14, PI * 0.78);
        gold.add(wreath, GOLD, ...toW(side * 0.08, medY - 0.08, 0.042), 0, faceRotY, side > 0 ? -0.95 : PI + 0.95);
      }

      // Embossed gilded Imperial Heraldic Relief Shield & 8-Ray Star Crest + sparkling diamond/sapphire cabochon
      const [bx, by, bz] = toW(0, medY, 0.036);
      gold.sphere(BRASS, bx, by, bz, ovRx * 0.44, ovRy * 0.36, 0.036, 12, 8);
      for (let r = 0; r < 8; r++) {
        const ang = (r * TAU) / 8;
        const rLen = r % 2 === 0 ? 0.22 : 0.14;
        place(gold, r % 2 === 0 ? CHAMPAGNE : GOLD, Math.cos(ang) * (rLen * 0.52), medY + Math.sin(ang) * (rLen * 0.52), 0.050, rLen, 0.018, 0.018, 0, 0, ang);
      }
      const [jx, jy, jz] = toW(0, medY, 0.072);
      crystal.oct(ICE_DIAMOND, jx, jy, jz, 0.048, 0.064, 0.030, 0, faceRotY, 0);

      // Miniature brass museum picture-light sconce bar crowning the frame
      place(gold, BRASS, 0, medY + ovRy + 0.20, 0.11, 0.44, 0.028, 0.042);
      place(gold, GOLD, 0, medY + ovRy + 0.19, 0.045, 0.036, 0.036, 0.11);
      place(glow, 0xffe4a6, 0, medY + ovRy + 0.184, 0.115, 0.36, 0.014, 0.022);
    }
  }

  // Helper: fluted Corinthian pilaster
  function addCorinthianPilaster(x, z, rotY) {
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const ox = (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c];

    // Stepped plinth base
    marble.box(CREAM_SHADE, x, FLOOR + 0.14, z, 0.56, 0.28, 0.40, 0, rotY, 0);
    marble.box(CREAM, x, FLOOR + 0.42, z, 0.46, 0.28, 0.34, 0, rotY, 0);
    gold.box(BRASS, x, FLOOR + 0.57, z, 0.48, 0.036, 0.36, 0, rotY, 0);

    // Pilaster shaft + 4 fluted ribs
    const shaftY = FLOOR + 1.82;
    const shaftH = 2.46;
    marble.box(CREAM_WARM, x, shaftY, z, 0.38, shaftH, 0.24, 0, rotY, 0);
    for (const fx of [-0.13, -0.045, 0.045, 0.13]) {
      const [px, pz] = ox(fx, 0.12);
      marble.cyl(CREAM, px, shaftY, pz, 0.024, 0.026, shaftH - 0.08, 8);
    }

    // Corinthian acanthus capital & gilded necking
    const capY = FLOOR + 3.06; // -2.94
    gold.box(GOLD, x, capY - 0.12, z, 0.44, 0.045, 0.30, 0, rotY, 0);
    marble.box(CREAM, x, capY, z, 0.50, 0.20, 0.36, 0, rotY, 0);
    gold.box(CHAMPAGNE, x, capY + 0.12, z, 0.58, 0.055, 0.42, 0, rotY, 0);
    // Corner acanthus volutes
    for (const side of [-1, 1]) {
      const [vx, vz] = ox(side * 0.22, 0.16);
      gold.sphere(GOLD, vx, capY + 0.04, vz, 0.052, 0.052, 0.048, 8, 6);
    }
  }

  // Outer perimeter backing walls (strictly inside [-7.14, 7.14] x [-6.00, -1.75] x [-46.76, -37.24])
  const wallH = CEIL - FLOOR; // 4.25
  const wallMidY = FLOOR + wallH * 0.5; // -3.875
  marble.box(CREAM_SHADE, 0, wallMidY, NORTH_Z - 0.03, HALF_W * 2 + 0.12, wallH, 0.08);
  marble.box(CREAM_SHADE, 0, wallMidY, SOUTH_Z + 0.03, HALF_W * 2 + 0.12, wallH, 0.08);
  for (const s of [-1, 1]) {
    marble.box(CREAM_SHADE, s * (HALF_W + 0.03), wallMidY, MID_Z, 0.08, wallH, SOUTH_Z - NORTH_Z + 0.12);
  }
  // Vaulted ceiling upper coffered cap (y = -1.78, top at -1.75)
  marble.box(CREAM_SHADE, 0, CEIL - 0.03, MID_Z, HALF_W * 2 + 0.08, 0.06, SOUTH_Z - NORTH_Z + 0.08);

  // Continuous dentil entablature cornice around all 4 walls (y = -2.92)
  const cornY = -2.84;
  marble.box(CREAM, 0, cornY, NORTH_Z + 0.16, HALF_W * 2, 0.22, 0.34);
  marble.box(CREAM, 0, cornY, SOUTH_Z - 0.16, HALF_W * 2, 0.22, 0.34);
  gold.box(GOLD, 0, cornY - 0.11, NORTH_Z + 0.31, HALF_W * 2 - 0.2, 0.036, 0.04);
  gold.box(GOLD, 0, cornY - 0.11, SOUTH_Z - 0.31, HALF_W * 2 - 0.2, 0.036, 0.04);
  for (const s of [-1, 1]) {
    marble.box(CREAM, s * (HALF_W - 0.16), cornY, MID_Z, 0.34, 0.22, SOUTH_Z - NORTH_Z);
    gold.box(GOLD, s * (HALF_W - 0.31), cornY - 0.11, MID_Z, 0.04, 0.036, SOUTH_Z - NORTH_Z - 0.2);
  }

  // North Hero Wall (z = NORTH_Z, facing +Z -> rotY = 0)
  addArchedAlcove(0.0, NORTH_Z + 0.08, 3.60, 0, -3.50, 0.84, false);
  addArchedAlcove(-4.75, NORTH_Z + 0.08, 2.30, 0, -3.55, 0.64, true);
  addArchedAlcove(4.75, NORTH_Z + 0.08, 2.30, 0, -3.55, 0.64, true);
  for (const px of [-6.65, -2.52, 2.52, 6.65]) {
    addCorinthianPilaster(px, NORTH_Z + 0.16, 0);
  }
  // Imperial gilded sunburst medallion centered inside North triumphal alcove behind the Faberge Egg
  gold.torus(GOLD, 0, -3.45, NORTH_Z + 0.16, 0.56, 0.026, 0, 0, 0, TAU, 32);
  gold.torus(CHAMPAGNE, 0, -3.45, NORTH_Z + 0.17, 0.34, 0.020, 0, 0, 0, TAU, 24);
  gold.sphere(GOLD, 0, -3.45, NORTH_Z + 0.16, 0.16, 0.16, 0.06, 12, 8);
  crystal.oct(SAPPHIRE_BRIGHT, 0, -3.45, NORTH_Z + 0.22, 0.10, 0.12, 0.05);
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16;
    const len = i % 2 === 0 ? 0.54 : 0.36;
    gold.box(i % 2 === 0 ? CHAMPAGNE : GOLD, Math.cos(a) * (0.28 + len * 0.5), -3.45 + Math.sin(a) * (0.28 + len * 0.5), NORTH_Z + 0.15, len, 0.026, 0.026, 0, 0, a);
  }

  // South Entrance Wall (z = SOUTH_Z, facing -Z -> rotY = PI)
  addArchedAlcove(-4.75, SOUTH_Z - 0.08, 2.30, PI, -3.55, 0.64);
  addArchedAlcove(4.75, SOUTH_Z - 0.08, 2.30, PI, -3.55, 0.64);
  for (const px of [-6.65, -2.15, 2.15, 6.65]) {
    addCorinthianPilaster(px, SOUTH_Z - 0.16, PI);
  }
  // Ornate Treasury Vault Double Portal Doors framing doorPos (0, -4.4, -37.3)
  velvet.box(CRIMSON_DEEP, 0, -4.55, SOUTH_Z - 0.04, 2.36, 2.84, 0.09);
  for (const s of [-1, 1]) {
    gold.box(BRASS, s * 0.58, -4.55, SOUTH_Z - 0.10, 1.06, 2.72, 0.04);
    velvet.box(CRIMSON, s * 0.58, -4.55, SOUTH_Z - 0.115, 0.88, 2.48, 0.03);
    gold.torus(GOLD, s * 0.24, -4.52, SOUTH_Z - 0.15, 0.075, 0.018);
  }
  const doorArch = new THREE.TorusGeometry(1, 0.055, 7, 24, PI);
  doorArch.scale(1.26, 0.68, 0.20);
  marble.add(doorArch, CREAM, 0, -3.28, SOUTH_Z - 0.14, 0, PI, 0);
  const doorGoldArch = new THREE.TorusGeometry(1, 0.022, 6, 24, PI);
  doorGoldArch.scale(1.18, 0.62, 0.16);
  gold.add(doorGoldArch, GOLD, 0, -3.28, SOUTH_Z - 0.18, 0, PI, 0);

  // East (+X, facing -X -> rotY = -PI/2) & West (-X, facing +X -> rotY = +PI/2) Walls
  const bayCentersZ = [-38.98, -42.00, -45.02];
  const pilasterZ = [-37.56, -40.50, -43.50, -46.44];
  for (const side of [-1, 1]) {
    const rotY = side === -1 ? PI * 0.5 : -PI * 0.5;
    const wx = side * (HALF_W - 0.08);
    for (const bz of bayCentersZ) {
      addArchedAlcove(wx, bz, 2.24, rotY, -3.52, 0.62);
    }
    for (const pz of pilasterZ) {
      addCorinthianPilaster(side * (HALF_W - 0.16), pz, rotY);
    }
  }

  // Carved Cream-Marble Groin-Vaulted Ceiling Ribs & Coffered Central Oculus
  for (const rz of pilasterZ) {
    // Elliptical transverse arch rib spanning across width (y = -2.86 up to -1.80)
    const mRib = new THREE.TorusGeometry(1, 0.020, 8, 40, PI);
    mRib.scale(HALF_W - 0.26, 0.99, 0.22);
    marble.add(mRib, CREAM, 0, -2.86, rz);
    const gRib = new THREE.TorusGeometry(1, 0.012, 6, 40, PI);
    gRib.scale(HALF_W - 0.32, 0.93, 0.14);
    gold.add(gRib, GOLD, 0, -2.86, rz);
  }
  // Longitudinal side vault arches & diagonal groin ribs meeting at ceiling bosses
  for (let b = 0; b < 3; b++) {
    const z0 = pilasterZ[b];
    const z1 = pilasterZ[b + 1];
    const zMid = (z0 + z1) * 0.5;
    const dz = z1 - z0;
    const spanX = (HALF_W - 0.26) * 2;
    const span = Math.hypot(spanX, dz);
    for (const diag of [-1, 1]) {
      const yaw = Math.atan2(dz * diag, spanX);
      const dRib = new THREE.TorusGeometry(1, 0.015, 7, 36, PI);
      dRib.scale(span * 0.49, 0.97, 0.12);
      marble.add(dRib, CREAM_WARM, 0, -2.84, zMid, 0, yaw, 0);
      const gdRib = new THREE.TorusGeometry(1, 0.009, 6, 36, PI);
      gdRib.scale(span * 0.485, 0.92, 0.07);
      gold.add(gdRib, BRASS, 0, -2.84, zMid, 0, yaw, 0);
    }
    // Gilded vault keystone boss at bay crown (except central bay which gets the oculus ring)
    if (b !== 1) {
      marble.cyl(CREAM, 0, CEIL - 0.09, zMid, 0.34, 0.38, 0.09, 16);
      gold.torus(GOLD, 0, CEIL - 0.13, zMid, 0.28, 0.026, PI * 0.5, 0, 0, TAU, 20);
      gold.sphere(CHAMPAGNE, 0, CEIL - 0.14, zMid, 0.09, 0.06, 0.09, 10, 6);
    }
  }
  // Grand Coffered Ceiling Oculus Medallion directly above the central Faberge Egg
  marble.torus(CREAM, EGG_X, CEIL - 0.08, EGG_Z, 1.44, 0.11, PI * 0.5, 0, 0, TAU, 36);
  gold.torus(GOLD, EGG_X, CEIL - 0.12, EGG_Z, 1.32, 0.036, PI * 0.5, 0, 0, TAU, 36);
  gold.torus(CHAMPAGNE, EGG_X, CEIL - 0.10, EGG_Z, 0.88, 0.024, PI * 0.5, 0, 0, TAU, 24);
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12;
    gold.sphere(CHAMPAGNE, EGG_X + Math.cos(a) * 1.12, CEIL - 0.12, EGG_Z + Math.sin(a) * 1.12, 0.045, 0.03, 0.045, 8, 6);
  }
  glow.cyl(0xfff1cc, EGG_X, CEIL - 0.07, EGG_Z, 0.36, 0.36, 0.02, 20);

  // 4 Warm Gilded 3-Branch Wall Candelabra Sconces on the 4 grand central pilasters
  const sconceSpots = [
    [-HALF_W + 0.30, -3.62, -40.50, 1],
    [-HALF_W + 0.30, -3.62, -43.50, 1],
    [HALF_W - 0.30, -3.62, -40.50, -1],
    [HALF_W - 0.30, -3.62, -43.50, -1],
  ];
  for (const [sx, sy, sz, inward] of sconceSpots) {
    // Embossed baroque gilt backplate
    gold.sphere(GOLD, sx, sy, sz, 0.045, 0.32, 0.16, 10, 8);
    gold.torus(CHAMPAGNE, sx + inward * 0.02, sy, sz, 0.16, 0.018, 0, PI * 0.5, 0, TAU, 16);
    gold.sphere(CHAMPAGNE, sx + inward * 0.04, sy + 0.31, sz, 0.04, 0.055, 0.04, 8, 6);
    // Central arm & twin curved side branches
    const arms = [
      [inward * 0.32, 0.06, 0.0],
      [inward * 0.25, 0.0, -0.22],
      [inward * 0.25, 0.0, 0.22],
    ];
    for (const [dx, dy, dz] of arms) {
      const cx = sx + dx;
      const cy = sy + dy;
      const cz = sz + dz;
      // Curved bracket bar
      const midX = sx + dx * 0.52;
      const midY = sy + dy * 0.4 - 0.08;
      const midZ = sz + dz * 0.52;
      const len = Math.hypot(dx, dy + 0.08, dz);
      const yaw = Math.atan2(-dz, dx);
      gold.box(BRASS, midX, midY, midZ, len, 0.024, 0.024, 0, yaw, inward * 0.22);
      // Lotus bobeche drip cup
      gold.cyl(GOLD, cx, cy - 0.01, cz, 0.068, 0.028, 0.048, 12);
      gold.torus(CHAMPAGNE, cx, cy + 0.014, cz, 0.064, 0.010, PI * 0.5, 0, 0, TAU, 14);
      // Hanging faceted crystal teardrop beneath bobeche
      crystal.oct(ICE_DIAMOND, cx, cy - 0.095, cz, 0.022, 0.052, 0.022);
      // Ivory wax taper candle + luminous warm flame
      marble.cyl(0xfff6e5, cx, cy + 0.11, cz, 0.020, 0.022, 0.19, 10);
      glow.sphere(0xffcf78, cx, cy + 0.245, cz, 0.024, 0.058, 0.024, 8, 6);
      glow.sphere(0xfff4cf, cx, cy + 0.232, cz, 0.014, 0.032, 0.014, 6, 6);
    }
  }

  // Merge all alcove soft warm sconce wall-wash halos into 1 ultra-clean ShaderMaterial draw call!
  let washUniforms = null;
  if (alcoveWashGeos.length > 0) {
    const washGeo = mergeGeometries(alcoveWashGeos, false);
    for (const g of alcoveWashGeos) g.dispose();
    washUniforms = { uDim: { value: 1.0 } };
    const washMat = new THREE.ShaderMaterial({
      uniforms: washUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vWashUv;
        void main() {
          vWashUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float uDim;
        varying vec2 vWashUv;
        void main() {
          vec2 p = vWashUv * 2.0 - 1.0;
          // Slightly top-biased warm sconce wash glowing smoothly across the heraldic medallion
          vec2 q = vec2(p.x * 1.15, (p.y - 0.12) * 1.05);
          float r2 = dot(q, q);
          float halo = exp(-2.85 * r2) * (1.0 - smoothstep(0.58, 1.0, length(p)));
          float topGlow = exp(-4.8 * dot(vec2(p.x * 1.35, (p.y - 0.56) * 1.65), vec2(p.x * 1.35, (p.y - 0.56) * 1.65)));
          float intensity = clamp(halo * 0.26 + topGlow * 0.18, 0.0, 0.42) * uDim;
          vec3 col = mix(vec3(1.12, 0.72, 0.34), vec3(1.32, 1.04, 0.62), topGlow);
          gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.45)), intensity);
        }`,
    });
    const washMesh = new THREE.Mesh(washGeo, washMat);
    washMesh.name = 'Alcove warm sconce wall-wash halos';
    washMesh.renderOrder = 1;
    group.add(washMesh);
  }
  return { washUniforms };
}

// ---------------------------------------------------------------------------
// Centerpiece: Octagonal Malachite Plinth, Stanchions, Giant Animated Faberge Egg
// ---------------------------------------------------------------------------
function buildCenterpieceFaberge(group, marble, malachite, velvet, gold, enamelStatic, crystal, glow, enamelTex) {
  // 1. Refined Octagonal Ural-Malachite & Burnished-Gold Jewelry Plinth (height = 0.92m, gallery cap r = 1.12m)
  marble.cyl(CREAM_SHADE, EGG_X, FLOOR + 0.06, EGG_Z, 1.22, 1.26, 0.12, 8, 0, PI / 8, 0);
  gold.cyl(BRASS, EGG_X, FLOOR + 0.13, EGG_Z, 1.14, 1.19, 0.028, 8, 0, PI / 8, 0);
  // True procedural concentric-banded Ural Malachite octagonal drum & base molding
  malachite.cyl(0xdaf0e4, EGG_X, FLOOR + 0.18, EGG_Z, 1.04, 1.08, 0.09, 8, 0, PI / 8, 0);
  malachite.cyl(0xffffff, EGG_X, FLOOR + 0.47, EGG_Z, 0.94, 0.98, 0.66, 8, 0, PI / 8, 0);
  gold.cyl(BRASS, EGG_X, FLOOR + 0.23, EGG_Z, 1.01, 1.03, 0.018, 8, 0, PI / 8, 0);
  // Cantilevered cornice & slender double-molded gilded gallery cap (r = 1.12m, top at PLINTH_TOP = -5.08)
  gold.cyl(BRASS, EGG_X, PLINTH_TOP - 0.125, EGG_Z, 1.00, 0.98, 0.018, 8, 0, PI / 8, 0);
  marble.cyl(CREAM, EGG_X, PLINTH_TOP - 0.072, EGG_Z, 1.09, 0.99, 0.095, 8, 0, PI / 8, 0);
  gold.cyl(GOLD, EGG_X, PLINTH_TOP - 0.016, EGG_Z, 1.12, 1.10, 0.030, 8, 0, PI / 8, 0);
  gold.torus(CHAMPAGNE, EGG_X, PLINTH_TOP - 0.034, EGG_Z, 1.07, 0.009, PI * 0.5, 0, 0, TAU, 8);
  // Inlaid malachite top bezel & deep Royal-Blue Velvet (#172756) tufted cushion deck with double gilded piping
  malachite.cyl(0xf2fff8, EGG_X, PLINTH_TOP + 0.008, EGG_Z, 0.98, 1.00, 0.018, 8, 0, PI / 8, 0);
  velvet.cyl(ROYAL_BLUE_VELVET, EGG_X, PLINTH_TOP + 0.028, EGG_Z, 0.74, 0.81, 0.044, 28);
  velvet.sphere(ROYAL_BLUE_VELVET, EGG_X, PLINTH_TOP + 0.048, EGG_Z, 0.74, 0.028, 0.74, 24, 8);
  gold.torus(CHAMPAGNE, EGG_X, PLINTH_TOP + 0.042, EGG_Z, 0.78, 0.017, PI * 0.5, 0, 0, TAU, 32);
  gold.torus(GOLD, EGG_X, PLINTH_TOP + 0.016, EGG_Z, 0.82, 0.012, PI * 0.5, 0, 0, TAU, 32);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    gold.sphere(CHAMPAGNE, EGG_X + Math.sin(a) * 0.80, PLINTH_TOP + 0.042, EGG_Z + Math.cos(a) * 0.80, 0.021, 0.021, 0.021, 8, 6);
  }

  // Refined gilded brass frame panels on all 8 faces; hero Imperial Heraldic Crest reserved for the front (+Z) facet
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    const sa = Math.sin(a);
    const ca = Math.cos(a);
    gold.box(GOLD, EGG_X + sa * 0.895, FLOOR + 0.47, EGG_Z + ca * 0.895, 0.58, 0.46, 0.024, 0, a, 0);
    malachite.box(0xe2f5eb, EGG_X + sa * 0.905, FLOOR + 0.47, EGG_Z + ca * 0.905, 0.50, 0.38, 0.020, 0, a, 0);
    if (i === 0) {
      // Front-facing Imperial Heraldic Laurel Medallion & Sapphire-Diamond Cabochon
      gold.torus(CHAMPAGNE, EGG_X + sa * 0.922, FLOOR + 0.47, EGG_Z + ca * 0.922, 0.135, 0.015, 0, a, 0, TAU, 20);
      gold.torus(GOLD, EGG_X + sa * 0.922, FLOOR + 0.47, EGG_Z + ca * 0.922, 0.095, 0.010, 0, a, 0, TAU, 16);
      for (let r = 0; r < 8; r++) {
        const ra = (r * TAU) / 8;
        const rLen = r % 2 === 0 ? 0.085 : 0.056;
        gold.box(CHAMPAGNE, EGG_X + Math.cos(ra) * 0.055, FLOOR + 0.47 + Math.sin(ra) * 0.055, EGG_Z + 0.924, rLen, 0.012, 0.012, 0, 0, ra);
      }
      crystal.oct(SAPPHIRE_BRIGHT, EGG_X + sa * 0.934, FLOOR + 0.47, EGG_Z + ca * 0.934, 0.044, 0.058, 0.024, 0, a, 0);
    } else {
      // Quiet gilded corner cabochon studs on flanking facets for true museum restraint
      gold.torus(BRASS, EGG_X + sa * 0.918, FLOOR + 0.47, EGG_Z + ca * 0.918, 0.072, 0.009, 0, a, 0, TAU, 14);
      gold.sphere(CHAMPAGNE, EGG_X + sa * 0.920, FLOOR + 0.47, EGG_Z + ca * 0.920, 0.020, 0.020, 0.012, 8, 6);
    }
  }

  // 2. Refined Royal Viewing Stanchions: 8 Slender Turned Brass Posts + Open Front (+Z) Viewing Gap + 0.017m Deep Burgundy Ropes
  const stanchionR = 1.88;
  const posts = [];
  for (let i = 0; i < 8; i++) {
    // Open the two south-facing front posts (i = 0, i = 7) outward by +/-0.09 rad for a welcoming royal vista
    const frontOpenOffset = i === 0 ? 0.09 : i === 7 ? -0.09 : 0.0;
    const a = PI / 8 + (i * TAU) / 8 + frontOpenOffset;
    const px = EGG_X + Math.sin(a) * stanchionR;
    const pz = EGG_Z + Math.cos(a) * stanchionR;
    posts.push(new THREE.Vector3(px, FLOOR + 0.70, pz));
    gold.cyl(BRASS, px, FLOOR + 0.024, pz, 0.098, 0.128, 0.048, 14);
    gold.cyl(GOLD, px, FLOOR + 0.38, pz, 0.019, 0.024, 0.68, 12);
    // Finial crown cap scaled down ~15% for refined museum proportions
    gold.sphere(CHAMPAGNE, px, FLOOR + 0.745, pz, 0.040, 0.044, 0.040, 10, 8);
    gold.torus(BRASS, px, FLOOR + 0.70, pz, 0.032, 0.008, PI * 0.5, 0, 0, TAU, 12);
    // Gilded velvet-cordon end tassels flanking the open front viewing gap
    if (i === 0 || i === 7) {
      gold.cyl(CHAMPAGNE, px, FLOOR + 0.61, pz, 0.013, 0.020, 0.075, 8);
      velvet.cyl(BURGUNDY_ROPE, px, FLOOR + 0.54, pz, 0.016, 0.022, 0.075, 8);
    }
  }
  // Connect 7 surrounding spans (i = 0..6); intentionally leave the front south span (posts[7] -> posts[0]) OPEN!
  for (let i = 0; i < 7; i++) {
    const p0 = posts[i];
    const p1 = posts[i + 1];
    const mid = p0.clone().lerp(p1, 0.5);
    mid.y -= 0.16;
    const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
    velvet.add(new THREE.TubeGeometry(curve, 14, 0.017, 7, false), BURGUNDY_ROPE);
  }

  // 3. Sculpted Rococo S-Scroll Gilded Claw Stand & Lower Sapphire Guilloche Egg Bowl
  const standBaseY = PLINTH_TOP + 0.048; // sits flush atop royal-blue velvet cushion
  const chaliceProfile = [
    new THREE.Vector2(0.50, 0.00),
    new THREE.Vector2(0.46, 0.05),
    new THREE.Vector2(0.30, 0.11),
    new THREE.Vector2(0.19, 0.21),
    new THREE.Vector2(0.24, 0.28),
    new THREE.Vector2(0.32, 0.34),
  ];
  gold.add(new THREE.LatheGeometry(chaliceProfile, 24), GOLD, EGG_X, standBaseY, EGG_Z);
  gold.torus(CHAMPAGNE, EGG_X, standBaseY + 0.05, EGG_Z, 0.47, 0.018, PI * 0.5, 0, 0, TAU, 28);
  gold.torus(CHAMPAGNE, EGG_X, standBaseY + 0.22, EGG_Z, 0.21, 0.024, PI * 0.5, 0, 0, TAU, 24);

  // 4 Sculpted Baroque/Rococo S-scroll gilded brackets (TubeGeometry along CatmullRomCurve3 + pearl finials)
  for (let i = 0; i < 4; i++) {
    const a = PI / 4 + (i * TAU) / 4;
    const sa = Math.sin(a);
    const ca = Math.cos(a);
    const scrollCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(EGG_X + sa * 0.54, standBaseY + 0.035, EGG_Z + ca * 0.54),
      new THREE.Vector3(EGG_X + sa * 0.44, standBaseY + 0.10,  EGG_Z + ca * 0.44),
      new THREE.Vector3(EGG_X + sa * 0.29, standBaseY + 0.18,  EGG_Z + ca * 0.29),
      new THREE.Vector3(EGG_X + sa * 0.48, standBaseY + 0.33,  EGG_Z + ca * 0.48),
      new THREE.Vector3(EGG_X + sa * 0.55, standBaseY + 0.46,  EGG_Z + ca * 0.55),
      new THREE.Vector3(EGG_X + sa * 0.44, standBaseY + 0.56,  EGG_Z + ca * 0.44),
    ]);
    gold.add(new THREE.TubeGeometry(scrollCurve, 24, 0.030, 8, false), GOLD);
    // Delicate inner gilded volute curl hugging the stem
    const innerCurl = new THREE.CatmullRomCurve3([
      new THREE.Vector3(EGG_X + sa * 0.26, standBaseY + 0.22, EGG_Z + ca * 0.26),
      new THREE.Vector3(EGG_X + sa * 0.38, standBaseY + 0.29, EGG_Z + ca * 0.38),
      new THREE.Vector3(EGG_X + sa * 0.36, standBaseY + 0.41, EGG_Z + ca * 0.36),
    ]);
    gold.add(new THREE.TubeGeometry(innerCurl, 12, 0.016, 6, false), CHAMPAGNE);
    // Finial gold pearls at scroll foot, knee & clasping crown tip + faceted ice-diamond accent
    gold.sphere(CHAMPAGNE, EGG_X + sa * 0.55, standBaseY + 0.038, EGG_Z + ca * 0.55, 0.046, 0.038, 0.046, 10, 8);
    gold.sphere(CHAMPAGNE, EGG_X + sa * 0.44, standBaseY + 0.565, EGG_Z + ca * 0.44, 0.038, 0.038, 0.038, 10, 8);
    gold.sphere(GOLD, EGG_X + sa * 0.555, standBaseY + 0.44, EGG_Z + ca * 0.555, 0.028, 0.028, 0.028, 8, 6);
    crystal.oct(CHAMP_WHITE, EGG_X + sa * 0.52, standBaseY + 0.36, EGG_Z + ca * 0.52, 0.030, 0.042, 0.030, 0, a, 0);
  }

  // Lower Faberge Egg Shell (y = -4.74 to -4.12) in Royal-Sapphire Guilloche Enamel
  const lowerPts = [];
  for (let i = 0; i <= 14; i++) {
    const u = i / 14;
    const phi = -PI * 0.5 + u * (PI * 0.5); // -PI/2 -> 0
    const r = EGG_EQ_R * Math.cos(phi) * (1 + 0.04 * Math.sin(u * PI));
    const y = 0.62 * Math.sin(phi);
    lowerPts.push(new THREE.Vector2(Math.max(0.004, r), y));
  }
  // Inner lip drop to form thick hollow jewel chalice
  lowerPts.push(new THREE.Vector2(EGG_EQ_R - 0.04, 0.0));
  lowerPts.push(new THREE.Vector2(EGG_EQ_R - 0.06, -0.14));
  lowerPts.push(new THREE.Vector2(0.02, -0.22));
  enamelStatic.add(new THREE.LatheGeometry(lowerPts, 36), 0xffffff, EGG_X, EGG_EQ_Y, EGG_Z);

  // Braided champagne-gold meridian ribs, equatorial gallery collar & diamond swags on lower egg
  gold.torus(CHAMPAGNE, EGG_X, EGG_EQ_Y - 0.01, EGG_Z, EGG_EQ_R + 0.012, 0.026, PI * 0.5, 0, 0, TAU, 36);
  gold.torus(GOLD, EGG_X, EGG_EQ_Y - 0.065, EGG_Z, EGG_EQ_R + 0.006, 0.014, PI * 0.5, 0, 0, TAU, 36);
  // Inner radiant gold-and-ice chalice mirror ring inside the egg well
  glow.torus(0xffe6aa, EGG_X, EGG_EQ_Y - 0.12, EGG_Z, 0.34, 0.024, PI * 0.5, 0, 0, TAU, 24);
  glow.cyl(0x9bd8ff, EGG_X, EGG_EQ_Y - 0.18, EGG_Z, 0.28, 0.22, 0.016, 20);

  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    const ribCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(EGG_X, EGG_EQ_Y - 0.62, EGG_Z),
      new THREE.Vector3(EGG_X + Math.sin(a) * (EGG_EQ_R + 0.03), EGG_EQ_Y - 0.38, EGG_Z + Math.cos(a) * (EGG_EQ_R + 0.03)),
      new THREE.Vector3(EGG_X + Math.sin(a) * (EGG_EQ_R + 0.015), EGG_EQ_Y, EGG_Z + Math.cos(a) * (EGG_EQ_R + 0.015))
    );
    gold.add(new THREE.TubeGeometry(ribCurve, 12, 0.014, 6, false), GOLD);
    // Meridian gilded pearl chain beading along lower egg ribs
    for (let p = 1; p <= 5; p++) {
      const pt = ribCurve.getPoint(p / 6);
      gold.sphere(CHAMPAGNE, pt.x, pt.y, pt.z, 0.019, 0.019, 0.019, 7, 5);
    }

    // Hinge knuckles & sparkling champagne-white diamond studs along the equator
    const ha = PI / 6 + a;
    gold.cyl(CHAMPAGNE, EGG_X + Math.sin(ha) * (EGG_EQ_R + 0.01), EGG_EQ_Y, EGG_Z + Math.cos(ha) * (EGG_EQ_R + 0.01), 0.022, 0.022, 0.10, 8, 0, ha, PI * 0.5);
    crystal.oct(CHAMP_WHITE, EGG_X + Math.sin(a) * (EGG_EQ_R + 0.025), EGG_EQ_Y - 0.035, EGG_Z + Math.cos(a) * (EGG_EQ_R + 0.025), 0.026, 0.034, 0.022, 0, a, 0);
    // Champagne-white diamond star rosette mid-belly
    const sx = EGG_X + Math.sin(ha) * (EGG_EQ_R * 0.90);
    const sy = EGG_EQ_Y - 0.28;
    const sz = EGG_Z + Math.cos(ha) * (EGG_EQ_R * 0.90);
    crystal.oct(CHAMP_WHITE, sx, sy, sz, 0.034, 0.048, 0.024, 0, ha, 0);
    crystal.oct(ICE_DIAMOND, sx, sy, sz, 0.048, 0.024, 0.022, 0, ha, 0);
    gold.torus(CHAMPAGNE, EGG_X + Math.sin(ha) * (EGG_EQ_R * 0.89), sy, EGG_Z + Math.cos(ha) * (EGG_EQ_R * 0.89), 0.056, 0.010, 0.35, ha, 0, TAU, 12);
  }

  // 4. Hinged Upper Faberge Egg Petals split cleanly into 3 coordinated SkinnedMeshes:
  //    - Outer Royal-Sapphire Guilloche Enamel Shell
  //    - Inner Luminous Ivory-White Satin / Champagne-Gold Lining (dazzling blue/ivory contrast on open!)
  //    - Pure Burnished Champagne-Gold Meridian Pearl Chains, Sparkling White-Diamond Star Rosettes & Double-Eagle Finial
  const petalOuterBatch = createBatch();
  const petalInnerBatch = createBatch();
  const petalGoldBatch = createBatch();
  const petalOuterBones = [];
  const petalInnerBones = [];
  const petalGoldBones = [];
  const petalHeight = 0.84;

  for (let k = 0; k < 6; k++) {
    const theta = PI / 6 + (k * TAU) / 6;
    const hx = EGG_X + Math.sin(theta) * EGG_EQ_R;
    const hz = EGG_Z + Math.cos(theta) * EGG_EQ_R;

    petalOuterBones.push(petalOuterBatch.addBone(`FabergePetalOuter_${k}`, hx, EGG_EQ_Y, hz, 0, theta, 0));
    petalInnerBones.push(petalInnerBatch.addBone(`FabergePetalInner_${k}`, hx, EGG_EQ_Y, hz, 0, theta, 0));
    petalGoldBones.push(petalGoldBatch.addBone(`FabergePetalGold_${k}`, hx, EGG_EQ_Y, hz, 0, theta, 0));

    // Outer sapphire-guilloche shell (14x20 smooth analytic parametric normals, zero facet grit!)
    const { geometry: outerGeo, vertexColors: outerCols } = makeEggPetalOuterGeometry(EGG_EQ_R, petalHeight, PI / 6 - 0.032, 14, 20);
    outerGeo.setAttribute('color', new THREE.Float32BufferAttribute(outerCols, 3));
    petalOuterBatch.add(outerGeo, null, 0, 0, 0);

    // Inner bright ivory-white satin & champagne-gold lining (14x20 smooth analytic normals, synchronised bone!)
    const { geometry: innerGeo, vertexColors: innerCols } = makeEggPetalInnerGeometry(EGG_EQ_R, petalHeight, PI / 6 - 0.032, 14, 20);
    innerGeo.setAttribute('color', new THREE.Float32BufferAttribute(innerCols, 3));
    petalInnerBatch.add(innerGeo, null, 0, 0, 0);

    // Pure champagne-gold filigree meridian rib, pearl bead chains & sparkling champagne-white diamond star rosettes
    const spineCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0.02, 0.014),
      new THREE.Vector3(0, petalHeight * 0.56, -EGG_EQ_R * 0.24),
      new THREE.Vector3(0, petalHeight + 0.01, -EGG_EQ_R + 0.02)
    );
    petalGoldBatch.add(new THREE.TubeGeometry(spineCurve, 12, 0.013, 6, false), GOLD);
    // Meridian gilded pearl chain beading running up the petal spine (replaces dark beetle-eye ovals!)
    for (let p = 1; p <= 8; p++) {
      const pt = spineCurve.getPoint(p / 9);
      const pr = p === 4 || p === 7 ? 0.016 : 0.018;
      petalGoldBatch.sphere(p % 2 === 0 ? CHAMP_WHITE : CHAMPAGNE, pt.x, pt.y, pt.z + 0.008, pr, pr, pr, 7, 5);
    }
    // Two sparkling champagne-white diamond star rosettes framed by delicate gold filigree
    for (const frac of [0.36, 0.66]) {
      const sp = spineCurve.getPoint(frac);
      const sz = frac < 0.5 ? 1.0 : 0.78;
      petalGoldBatch.oct(CHAMP_WHITE, sp.x, sp.y, sp.z + 0.018, 0.018 * sz, 0.056 * sz, 0.018 * sz);
      petalGoldBatch.oct(CHAMP_WHITE, sp.x, sp.y, sp.z + 0.018, 0.056 * sz, 0.018 * sz, 0.018 * sz);
      petalGoldBatch.oct(ICE_DIAMOND, sp.x, sp.y, sp.z + 0.016, 0.038 * sz, 0.038 * sz, 0.016 * sz, 0, 0, PI * 0.25);
      petalGoldBatch.torus(GOLD, sp.x, sp.y, sp.z + 0.010, 0.044 * sz, 0.007, 0.18, 0, 0, TAU, 12);
    }
    // Delicate diamond-tip crest at petal apex
    petalGoldBatch.oct(CHAMP_WHITE, 0, petalHeight + 0.03, -EGG_EQ_R + 0.03, 0.032, 0.054, 0.024);
    // Side gilded filigree border arcs with tiny meridian pearls
    for (const s of [-1, 1]) {
      const edgeCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(s * 0.24, 0.02, -0.048),
        new THREE.Vector3(s * 0.17, petalHeight * 0.54, -EGG_EQ_R * 0.295),
        new THREE.Vector3(s * 0.03, petalHeight - 0.02, -EGG_EQ_R + 0.02)
      );
      petalGoldBatch.add(new THREE.TubeGeometry(edgeCurve, 10, 0.011, 5, false), GOLD);
      for (let p = 1; p <= 4; p++) {
        const ep = edgeCurve.getPoint(p / 5);
        petalGoldBatch.sphere(CHAMPAGNE, ep.x, ep.y, ep.z + 0.005, 0.013, 0.013, 0.013, 6, 4);
      }
    }
  }

  // Bone 6 on petalGoldBatch: Rear-Hinged Burnished-Gold Baroque Crown Canopy Arch & Double-Eagle / Imperial Star Finial
  // Pivots from rear equator (0, EGG_EQ_Y, EGG_Z - EGG_EQ_R - 0.04) and crowns the egg at y ~ -2.84!
  const finialBone = petalGoldBatch.addBone('ImperialFinialCrest', EGG_X, EGG_EQ_Y, EGG_Z - EGG_EQ_R - 0.05, 0, 0, 0);
  // Sweeping gilded scroll spine curving cleanly behind & over the egg apex
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.0, 0.0),
    new THREE.Vector3(0, 0.40, -0.10),
    new THREE.Vector3(0, 0.82, 0.14),
    new THREE.Vector3(0, 0.95, EGG_EQ_R + 0.05),
  ]);
  petalGoldBatch.add(new THREE.TubeGeometry(archCurve, 18, 0.022, 7, false), GOLD);
  for (const s of [-1, 1]) {
    const flankScroll = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.09, 0.06, 0.02),
      new THREE.Vector3(s * 0.16, 0.52, 0.04),
      new THREE.Vector3(s * 0.05, 0.91, EGG_EQ_R + 0.05),
    ]);
    petalGoldBatch.add(new THREE.TubeGeometry(flankScroll, 12, 0.011, 5, false), CHAMPAGNE);
  }
  // Imperial Crown Cushion & Double-Headed Eagle + 8-Point Star Finial at apex (world y ~ -2.81)
  const fx = 0;
  const fy = 0.95;
  const fz = EGG_EQ_R + 0.05;
  petalGoldBatch.cyl(GOLD, fx, fy, fz, 0.095, 0.068, 0.075, 14);
  petalGoldBatch.torus(CHAMPAGNE, fx, fy + 0.04, fz, 0.092, 0.014, PI * 0.5, 0, 0, TAU, 16);
  // Sculpted Imperial Double-Headed Eagle (spread wings, twin heads, heraldic chest)
  petalGoldBatch.sphere(GOLD, fx, fy + 0.14, fz, 0.058, 0.082, 0.036, 10, 8);
  for (const s of [-1, 1]) {
    // Sweeping spread eagle wings (layered feathers)
    petalGoldBatch.box(GOLD, fx + s * 0.115, fy + 0.16, fz, 0.14, 0.088, 0.022, 0, 0, s * 0.34);
    petalGoldBatch.box(CHAMPAGNE, fx + s * 0.165, fy + 0.21, fz, 0.11, 0.052, 0.018, 0, 0, s * 0.52);
    petalGoldBatch.box(GOLD, fx + s * 0.095, fy + 0.10, fz, 0.10, 0.046, 0.018, 0, 0, -s * 0.22);
    // Twin crowned eagle necks & heads looking +/-X
    petalGoldBatch.cyl(GOLD, fx + s * 0.045, fy + 0.22, fz, 0.016, 0.022, 0.072, 8, 0, 0, -s * 0.38);
    petalGoldBatch.sphere(CHAMPAGNE, fx + s * 0.068, fy + 0.255, fz, 0.024, 0.020, 0.020, 8, 6);
    petalGoldBatch.cone(GOLD, fx + s * 0.098, fy + 0.255, fz, 0.010, 0.028, 6, 0, 0, -s * PI * 0.5);
  }
  // 8-Point Imperial Winter Star Finial atop the eagle (world y ~ -2.80)
  const starY = fy + 0.33;
  petalGoldBatch.oct(CHAMP_WHITE, fx, starY, fz, 0.052, 0.095, 0.034);
  petalGoldBatch.oct(CHAMP_WHITE, fx, starY, fz, 0.095, 0.052, 0.034);
  petalGoldBatch.oct(CHAMPAGNE, fx, starY, fz, 0.068, 0.068, 0.030, 0, 0, PI * 0.25);

  const fabergePetalsOuterMat = makeStandardMat({
    map: enamelTex.map,
    bumpMap: enamelTex.bumpMap,
    bumpScale: 0.014,
    metalness: 0.56,
    roughness: 0.18,
    envMapIntensity: 1.18,
    emissive: 0x0a1c4a,
    emissiveIntensity: 0.44,
  });
  petalOuterBatch.finish(group, 'Animated Imperial Faberge Egg sapphire enamel outer petals', fabergePetalsOuterMat);

  const ivorySatinTex = makeIvorySatinTexture();
  const fabergePetalsInnerMat = makeStandardMat({
    map: ivorySatinTex,
    metalness: 0.16,
    roughness: 0.34,
    envMapIntensity: 0.96,
    emissive: 0x4c3f26,
    emissiveIntensity: 0.42,
  });
  petalInnerBatch.finish(group, 'Animated Imperial Faberge Egg ivory-white satin inner lining', fabergePetalsInnerMat);

  const fabergePetalsGoldMat = makeStandardMat({
    metalness: 0.84,
    roughness: 0.18,
    envMapIntensity: 1.24,
    emissive: 0x3b2b0f,
    emissiveIntensity: 0.44,
  });
  petalGoldBatch.finish(group, 'Animated Imperial Faberge Egg meridian pearl chains, white-diamond stars & eagle finial', fabergePetalsGoldMat);

  return { petalOuterBones, petalInnerBones, petalGoldBones, finialBone, fabergePetalsOuterMat, fabergePetalsGoldMat };
}

// ---------------------------------------------------------------------------
// 4 Flanking Museum Display Vitrines & Royal Treasures + Animated Cores
// ---------------------------------------------------------------------------
function buildVitrinesAndCores(group, marble, malachite, velvet, gold, enamelStatic, crystal, glow, vitrineGlass, animCore, crystalAnim) {
  // ---- Animated Core Bone 0: Miniature Golden Winter Palace inside the Faberge Egg ----
  // Nested cleanly inside closed 0.065 rad egg cavity at rest (-4.22); rises +0.48m to -3.74 at t = 2.10s climax!
  const palaceBone = animCore.addBone('MiniatureGoldenWinterPalace', EGG_X, EGG_EQ_Y - 0.10, EGG_Z);
  // Sculpted floating filigree snow-terrace disk
  animCore.cyl(CHAMPAGNE, 0, 0.0, 0, 0.30, 0.24, 0.042, 16);
  animCore.torus(GOLD, 0, 0.022, 0, 0.295, 0.012, PI * 0.5, 0, 0, TAU, 24);
  animCore.torus(CHAMPAGNE, 0, -0.04, 0, 0.34, 0.008, 0.24, 0, 0.12, TAU, 28);
  // Central Baroque Palace corps-de-logis + colonnade + twin wings
  animCore.box(GOLD, 0, 0.115, 0, 0.24, 0.18, 0.16);
  animCore.box(CHAMPAGNE, 0, 0.215, 0, 0.26, 0.026, 0.18);
  // Triangular classical pediment on front & back
  animCore.cone(CHAMPAGNE, 0, 0.255, 0.07, 0.095, 0.065, 4, 0, PI * 0.25, 0);
  for (const s of [-1, 1]) {
    // Flanking classical pavilions
    animCore.box(GOLD, s * 0.17, 0.095, 0.02, 0.11, 0.14, 0.14);
    animCore.cone(CHAMPAGNE, s * 0.17, 0.20, 0.02, 0.072, 0.08, 8);
    animCore.cyl(CHAMPAGNE, s * 0.17, 0.25, 0.02, 0.006, 0.010, 0.055, 6);
    // Miniature facade columns
    for (const cx of [-0.08, -0.028, 0.028, 0.08]) {
      animCore.cyl(CHAMPAGNE, cx, 0.115, s * 0.086, 0.009, 0.010, 0.15, 6);
    }
  }
  // Grand central imperial dome + lantern + needle spire
  animCore.cyl(GOLD, 0, 0.255, 0, 0.072, 0.080, 0.065, 14);
  animCore.sphere(CHAMPAGNE, 0, 0.305, 0, 0.086, 0.078, 0.086, 14, 10);
  animCore.cyl(GOLD, 0, 0.375, 0, 0.016, 0.026, 0.062, 10);
  animCore.cone(CHAMPAGNE, 0, 0.435, 0, 0.012, 0.072, 8);

  // ---- Animated Crystal Bone 1: Luminous Crystal Snowflake Diamond Core above the Mini Palace ----
  // Tucked cleanly inside 0.065 rad closed shell at rest (-3.74); rises +0.58m to -3.16 at t = 2.10s climax!
  const diamondCoreBone = crystalAnim.addBone('CrystalSnowflakeDiamondCore', EGG_X, EGG_EQ_Y + 0.38, EGG_Z);
  // Multi-faceted brilliant octahedron diamond heart
  crystalAnim.oct(ICE_DIAMOND, 0, 0, 0, 0.125, 0.175, 0.125);
  crystalAnim.oct(SAPPHIRE_BRIGHT, 0, 0, 0, 0.145, 0.072, 0.145, 0, PI * 0.25, 0);
  // 6-pointed 3D Crystal Snowflake Rays & diamond chevron barbs radiating around the core
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    const rx = Math.sin(a) * 0.17;
    const rz = Math.cos(a) * 0.17;
    crystalAnim.oct(ICE_DIAMOND, rx, 0, rz, 0.024, 0.024, 0.135, 0, a, 0);
    // Vertical star rays for 3D crystal elegance
    crystalAnim.oct(SNOW_WHITE, Math.sin(a) * 0.11, 0.09, Math.cos(a) * 0.11, 0.018, 0.056, 0.018, 0.42, a, 0);
    crystalAnim.oct(SAPPHIRE_BRIGHT, Math.sin(a) * 0.24, 0, Math.cos(a) * 0.24, 0.028, 0.036, 0.028, 0, a, 0);
  }
  crystalAnim.oct(SNOW_WHITE, 0, 0.21, 0, 0.032, 0.068, 0.032);
  crystalAnim.oct(SNOW_WHITE, 0, -0.21, 0, 0.032, 0.068, 0.032);

  // Return to static bone 0 on crystalAnim for static vitrine diamonds & crystal swan
  crystalAnim.selectBone(0);

  let ballerinaBone = null;
  let swanHaloBone = null;

  // ---- Build the 4 Flanking Glass Museum Display Vitrines ----
  for (const spot of VITRINE_SPOTS) {
    const { x, z, kind, yaw } = spot;
    const deckY = FLOOR + 1.08; // -4.92
    const caseH = 1.24;
    const caseTopY = deckY + caseH; // -3.68
    const cw = 1.02;

    // 1. Fluted cream-marble museum pedestal
    marble.box(CREAM_SHADE, x, FLOOR + 0.07, z, 1.08, 0.14, 1.08);
    gold.box(BRASS, x, FLOOR + 0.15, z, 0.98, 0.028, 0.98);
    marble.cyl(CREAM, x, FLOOR + 0.56, z, 0.36, 0.40, 0.80, 16);
    // 12 vertical marble fluting ribs around shaft
    for (let f = 0; f < 12; f++) {
      const a = (f * TAU) / 12;
      marble.cyl(CREAM_WARM, x + Math.sin(a) * 0.385, FLOOR + 0.56, z + Math.cos(a) * 0.385, 0.024, 0.026, 0.76, 6);
    }
    // True Ural malachite collar band & molded capital table
    malachite.cyl(0xffffff, x, deckY - 0.16, z, 0.42, 0.39, 0.09, 16);
    marble.box(CREAM, x, deckY - 0.06, z, 1.08, 0.12, 1.08);
    gold.box(GOLD, x, deckY + 0.01, z, 1.06, 0.026, 1.06);
    // Plush crimson velvet showcase deck lining + warm gilded museum display tray & interior nameplate
    velvet.box(CRIMSON, x, deckY + 0.032, z, 0.92, 0.024, 0.92);
    gold.cyl(CHAMPAGNE, x, deckY + 0.050, z, 0.36, 0.39, 0.022, 24);
    gold.torus(GOLD, x, deckY + 0.061, z, 0.365, 0.010, PI * 0.5, 0, 0, TAU, 24);
    glow.torus(0xffe7b2, x, deckY + 0.045, z, 0.395, 0.009, PI * 0.5, 0, 0, TAU, 24);
    // Engraved gilded museum plaque on pedestal front & tilted interior showcase caption card facing center
    const px = x + Math.sin(yaw) * 0.54;
    const pz = z + Math.cos(yaw) * 0.54;
    gold.box(CHAMPAGNE, px, deckY - 0.06, pz, 0.36, 0.082, 0.024, -0.22, yaw, 0);
    const ipx = x + Math.sin(yaw) * 0.36;
    const ipz = z + Math.cos(yaw) * 0.36;
    gold.box(CHAMPAGNE, ipx, deckY + 0.072, ipz, 0.24, 0.058, 0.016, -0.45, yaw, 0);

    // 2. Slender champagne-gold corner mullions, crown frame, anti-reflective glass panels & overhead jewel pin-light
    const hw = cw * 0.48;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        gold.box(CHAMPAGNE, x + sx * hw, deckY + caseH * 0.5, z + sz * hw, 0.020, caseH, 0.020);
      }
    }
    // Delicate lower & upper champagne-gold border fillets framing the crystal-clear glass
    for (const fy of [deckY + 0.032, caseTopY - 0.016]) {
      gold.box(CHAMPAGNE, x, fy, z + hw, cw - 0.02, 0.018, 0.018);
      gold.box(CHAMPAGNE, x, fy, z - hw, cw - 0.02, 0.018, 0.018);
      gold.box(CHAMPAGNE, x + hw, fy, z, 0.018, 0.018, cw - 0.02);
      gold.box(CHAMPAGNE, x - hw, fy, z, 0.018, 0.018, cw - 0.02);
    }
    gold.box(GOLD, x, caseTopY + 0.02, z, cw + 0.04, 0.044, cw + 0.04);
    gold.box(CHAMPAGNE, x, caseTopY + 0.058, z, cw - 0.12, 0.028, cw - 0.12);
    glow.cyl(0xfff1cc, x, caseTopY - 0.012, z, 0.14, 0.10, 0.022, 16);

    // 4 vertical anti-reflective glass panes in single vitrineGlass batch
    const gMidY = deckY + caseH * 0.5;
    vitrineGlass.box(ICE_DIAMOND, x, gMidY, z + hw, cw - 0.04, caseH - 0.04, 0.010);
    vitrineGlass.box(ICE_DIAMOND, x, gMidY, z - hw, cw - 0.04, caseH - 0.04, 0.010);
    vitrineGlass.box(ICE_DIAMOND, x + hw, gMidY, z, 0.010, caseH - 0.04, cw - 0.04);
    vitrineGlass.box(ICE_DIAMOND, x - hw, gMidY, z, 0.010, caseH - 0.04, cw - 0.04);

    // Local placement helper oriented by yaw
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const toWorld = (lx, ly, lz) => [x + lx * cy + lz * sy, deckY + ly, z - lx * sy + lz * cy];

    // 3. Build each distinct royal treasure
    if (kind === 'tiara') {
      // ① Miniature Platinum & Ice-Diamond Tiara Crown on tilted crimson velvet cushion
      const [cx, cy0, cz] = toWorld(0, 0.13, 0);
      velvet.sphere(CRIMSON_PLUSH, cx, cy0, cz, 0.30, 0.11, 0.25, 16, 10);
      gold.torus(GOLD, cx, cy0 - 0.01, cz, 0.28, 0.012, PI * 0.5, 0, 0, TAU, 24);
      // Platinum imperial kokoshnik diadem crown (tilted subtly toward viewer)
      const [tx, ty, tz] = toWorld(0, 0.25, 0.02);
      gold.torus(PLATINUM, tx, ty, tz, 0.19, 0.016, PI * 0.5 + 0.18, yaw, 0, TAU, 28);
      for (let i = 0; i < 11; i++) {
        const a = -PI * 0.62 + (i / 10) * (PI * 1.24);
        const hPeak = 0.09 + 0.14 * Math.pow(Math.cos(a * 0.8), 2);
        const [ax, ay, az] = toWorld(Math.sin(a) * 0.19, 0.27 + hPeak * 0.5, Math.cos(a) * 0.19);
        gold.box(PLATINUM, ax, ay, az, 0.018, hPeak, 0.018, -0.14, yaw + a, 0);
        const [gx, gy, gz] = toWorld(Math.sin(a) * 0.19, 0.28 + hPeak, Math.cos(a) * 0.19);
        crystalAnim.oct(i === 5 ? SNOW_WHITE : ICE_DIAMOND, gx, gy, gz,
          i === 5 ? 0.036 : 0.022, i === 5 ? 0.056 : 0.032, i === 5 ? 0.026 : 0.018, 0, yaw + a, 0);
      }
      // Central sapphire-ice heart jewel
      const [hx, hy, hz] = toWorld(0, 0.34, 0.205);
      crystalAnim.oct(SAPPHIRE_BRIGHT, hx, hy, hz, 0.032, 0.044, 0.024, 0, yaw, 0);
    } else if (kind === 'swan') {
      // ② Miniature Sculpted Crystal Swan Winter Globe
      gold.cyl(GOLD, x, deckY + 0.09, z, 0.28, 0.32, 0.12, 20);
      gold.torus(CHAMPAGNE, x, deckY + 0.155, z, 0.285, 0.016, PI * 0.5, 0, 0, TAU, 24);
      // Frozen crystal pond & winter bridge inside dome
      crystalAnim.cyl(SAPPHIRE_BRIGHT, x, deckY + 0.175, z, 0.25, 0.25, 0.022, 20);
      for (const s of [-1, 1]) {
        const [px, py, pz] = toWorld(s * 0.16, 0.26, -0.12);
        gold.cone(CHAMPAGNE, px, py, pz, 0.048, 0.14, 7);
        gold.cone(GOLD, px, py + 0.07, pz, 0.036, 0.10, 7);
      }
      // Sculpted Faceted Crystal Swan (body, folded crystal wings, graceful S-curve neck & golden crown)
      const [bx, by, bz] = toWorld(0, 0.26, 0.0);
      crystalAnim.oct(ICE_DIAMOND, bx, by, bz, 0.095, 0.072, 0.14, 0, yaw, 0);
      for (const s of [-1, 1]) {
        const [wx, wy, wz] = toWorld(s * 0.078, 0.31, -0.02);
        crystalAnim.oct(SNOW_WHITE, wx, wy, wz, 0.032, 0.088, 0.12, -0.35, yaw + s * 0.24, s * 0.36);
      }
      // Arched swan neck segments + head + tiny golden beak/crown
      const neckPts = [
        [0, 0.31, 0.10, 0.024],
        [0, 0.39, 0.135, 0.020],
        [0, 0.47, 0.115, 0.019],
        [0, 0.51, 0.145, 0.026],
      ];
      for (const [nx, ny, nz, nr] of neckPts) {
        const [wx, wy, wz] = toWorld(nx, ny, nz);
        crystalAnim.oct(SNOW_WHITE, wx, wy, wz, nr, nr * 1.25, nr);
      }
      const [bkx, bky, bkz] = toWorld(0, 0.505, 0.185);
      gold.cone(GOLD, bkx, bky, bkz, 0.011, 0.036, 6, PI * 0.5, yaw, 0);
      const [crx, cry, crz] = toWorld(0, 0.545, 0.142);
      gold.cyl(CHAMPAGNE, crx, cry, crz, 0.016, 0.012, 0.022, 8);

      // Clear spherical Crystal Winter Globe Dome
      vitrineGlass.sphere(ICE_DIAMOND, x, deckY + 0.44, z, 0.33, 0.33, 0.33, 18, 12);

      // Animated Bone 2: Delicate Rotating Golden Snowflake Halo inside the Swan Globe
      swanHaloBone = animCore.addBone('SwanGlobeSnowflakeHalo', x, deckY + 0.58, z);
      animCore.torus(CHAMPAGNE, 0, 0, 0, 0.19, 0.007, PI * 0.5 + 0.14, 0, 0, TAU, 24);
      for (let s = 0; s < 6; s++) {
        const a = (s * TAU) / 6;
        animCore.oct(GOLD, Math.cos(a) * 0.19, Math.sin(a) * 0.025, Math.sin(a) * 0.19, 0.018, 0.024, 0.018);
      }
    } else if (kind === 'scepter') {
      // ③ Gilded Imperial Snowflake Scepter & Coronation Orb
      const [sx, sy0, sz] = toWorld(-0.08, 0.11, 0.0);
      velvet.box(CRIMSON_PLUSH, sx, sy0, sz, 0.58, 0.12, 0.32, 0, yaw, 0);
      // Diagonally cradled Golden Imperial Snowflake Scepter
      const [scx, scy, scz] = toWorld(-0.04, 0.34, 0.0);
      gold.cyl(GOLD, scx, scy, scz, 0.020, 0.024, 0.66, 12, 0.10, yaw, -0.82);
      // Decorative collar rings & pommel
      const [pmx, pmy, pmz] = toWorld(-0.28, 0.16, -0.02);
      gold.sphere(CHAMPAGNE, pmx, pmy, pmz, 0.042, 0.042, 0.042, 10, 8);
      // 6-pointed Snowflake Scepter Finial head
      const [fx, fy, fz] = toWorld(0.22, 0.54, 0.02);
      crystalAnim.oct(ICE_DIAMOND, fx, fy, fz, 0.056, 0.068, 0.042, 0, yaw, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6;
        const rx = Math.cos(a) * 0.09;
        const ry = Math.sin(a) * 0.09;
        const [kx, ky, kz] = toWorld(0.22 + rx, 0.54 + ry, 0.02);
        gold.box(CHAMPAGNE, kx, ky, kz, 0.12, 0.016, 0.016, 0, yaw, a);
        const [tx, ty, tz] = toWorld(0.22 + Math.cos(a) * 0.145, 0.54 + Math.sin(a) * 0.145, 0.02);
        crystalAnim.oct(SNOW_WHITE, tx, ty, tz, 0.020, 0.024, 0.016, 0, yaw, a);
      }
      // Imperial Coronation Orb (Globus Cruciger) beside the scepter
      const [ox, oy, oz] = toWorld(0.18, 0.24, 0.14);
      gold.torus(GOLD, ox, oy - 0.10, oz, 0.082, 0.016, PI * 0.5, 0, 0, TAU, 16);
      enamelStatic.sphere(SAPPHIRE, ox, oy, oz, 0.115, 0.115, 0.115, 16, 12);
      gold.torus(CHAMPAGNE, ox, oy, oz, 0.118, 0.014, PI * 0.5, 0, 0, TAU, 20);
      gold.torus(CHAMPAGNE, ox, oy, oz, 0.118, 0.014, 0, yaw, 0, TAU, 20);
      // Bejeweled Imperial Cross atop Orb
      gold.box(CHAMPAGNE, ox, oy + 0.18, oz, 0.022, 0.13, 0.022, 0, yaw, 0);
      gold.box(CHAMPAGNE, ox, oy + 0.20, oz, 0.092, 0.022, 0.022, 0, yaw, 0);
      crystalAnim.oct(ICE_DIAMOND, ox, oy + 0.20, oz, 0.024, 0.024, 0.024);
    } else if (kind === 'musicbox') {
      // ④ Open Antique Enamel & Brass Royal Music Box with Miniature Rotating Ballerina Star
      const [mx, my, mz] = toWorld(0, 0.15, 0);
      // Chased brass claw feet + sapphire-enamel casket body
      enamelStatic.box(0xffffff, mx, my, mz, 0.54, 0.20, 0.38, 0, yaw, 0);
      gold.box(GOLD, mx, my - 0.105, mz, 0.58, 0.026, 0.42, 0, yaw, 0);
      gold.box(CHAMPAGNE, mx, my + 0.102, mz, 0.57, 0.024, 0.41, 0, yaw, 0);
      velvet.box(CRIMSON_PLUSH, mx, my + 0.112, mz, 0.48, 0.014, 0.32, 0, yaw, 0);
      // Keyhole escutcheon & brass winding key on front
      const [kx, ky, kz] = toWorld(0, 0.15, 0.20);
      gold.sphere(CHAMPAGNE, kx, ky, kz, 0.032, 0.042, 0.016, 8, 6);
      // Miniature brass pin-cylinder music comb inside left half
      const [drx, dry, drz] = toWorld(-0.14, 0.285, -0.02);
      gold.cyl(BRASS, drx, dry, drz, 0.032, 0.032, 0.18, 12, 0, yaw, PI * 0.5);
      // Propped open hinged enamel lid at ~62 deg with inner gilded mirror frame
      const [lx, ly, lz] = toWorld(0, 0.42, -0.25);
      enamelStatic.box(0xffffff, lx, ly, lz, 0.54, 0.032, 0.36, 1.08, yaw, 0);
      gold.box(CHAMPAGNE, lx, ly, lz, 0.56, 0.018, 0.38, 1.08, yaw, 0);

      // Animated Bone 1: Miniature Rotating Ballerina Star rising from the Music Box stage!
      const [blx, bly, blz] = toWorld(0.06, 0.27, 0.02);
      ballerinaBone = animCore.addBone('MusicBoxBallerinaStar', blx, bly, blz);
      // Mirror stage disk
      animCore.cyl(CHAMPAGNE, 0, 0.008, 0, 0.095, 0.105, 0.016, 16);
      // Sculpted golden pirouetting ballerina figurine
      animCore.cyl(GOLD, 0, 0.09, 0, 0.010, 0.012, 0.15, 8); // poised legs
      animCore.cone(CHAMPAGNE, 0, 0.175, 0, 0.088, 0.072, 14); // flaring pleated tutu skirt
      animCore.cyl(GOLD, 0, 0.24, 0, 0.018, 0.022, 0.085, 10); // graceful torso
      animCore.sphere(CHAMPAGNE, 0, 0.305, 0, 0.026, 0.030, 0.026, 10, 8); // head
      // Raised arched ballet arms en haut
      animCore.torus(GOLD, 0, 0.315, 0, 0.056, 0.009, 0, 0, 0, PI, 14);
      // 6-Point Star Halo hovering right above her raised hands
      animCore.oct(CHAMPAGNE, 0, 0.395, 0, 0.028, 0.052, 0.016);
      animCore.oct(CHAMPAGNE, 0, 0.395, 0, 0.052, 0.028, 0.016);
    }
  }

  return { palaceBone, diamondCoreBone, ballerinaBone, swanHaloBone };
}

// ---------------------------------------------------------------------------
// Volumetric Prismatic Jeweler's Light Veil & Rising Diamond Stardust Helices
// ---------------------------------------------------------------------------
function buildCausticLightVeil(group) {
  const geo = new THREE.CylinderGeometry(0.48, 2.15, 4.02, 32, 1, true);
  geo.translate(EGG_X, FLOOR + 2.04, EGG_Z);
  const uniforms = {
    uTime: { value: 0 },
    uBoost: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      varying vec2 vUvCoord;
      varying vec3 vViewN;
      varying vec3 vViewDir;
      void main() {
        vUvCoord = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewN = normalMatrix * normal;
        vViewDir = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uBoost;
      varying vec2 vUvCoord;
      varying vec3 vViewN;
      varying vec3 vViewDir;
      void main() {
        float ang = vUvCoord.x * 6.2831853;
        vec3 viewN = normalize(vViewN + vec3(0.0, 0.0, 0.00001));
        vec3 viewDir = normalize(vViewDir + vec3(0.0, 0.0, 0.00001));
        float fresnelSoft = pow(clamp(abs(dot(viewN, viewDir)), 0.0, 1.0), 2.8);
        float heightFade = smoothstep(0.04, 0.36, vUvCoord.y) * (1.0 - smoothstep(0.70, 1.0, vUvCoord.y));
        float raysA = 0.55 + 0.45 * sin(ang * 7.0 + uTime * 0.36);
        float raysB = 0.55 + 0.45 * cos(ang * 13.0 - uTime * 0.24 + sin(vUvCoord.y * 4.5) * 0.32);
        float dustStreak = 0.72 + 0.28 * sin(vUvCoord.y * 15.0 - uTime * 0.38 + sin(ang * 3.0) * 1.25);
        vec3 champagneCol = vec3(1.85, 1.48, 0.88);
        vec3 sapphireCol = vec3(0.76, 1.44, 1.98);
        vec3 tint = mix(champagneCol, sapphireCol, 0.38 + 0.28 * sin(ang * 4.0 + vUvCoord.y * 4.0 - uTime * 0.42));
        float alpha = (0.0045 + 0.017 * uBoost) * fresnelSoft * heightFade * dustStreak * (0.42 + 0.36 * raysA + 0.22 * raysB);
        gl_FragColor = vec4(clamp(tint, vec3(0.0), vec3(2.05)), alpha);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Prismatic jewel caustic light veil';
  group.add(mesh);
  return uniforms;
}

function buildDiamondStardust(group) {
  const rng = mulberry32(4799);
  const ambientCount = 220;
  const helixCount = 640;
  const totalCount = ambientCount + helixCount;
  const seeds = Array.from({ length: totalCount }, () => [rng(), rng(), rng(), rng()]);

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(new Float32Array(totalCount * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const sparkAttr = new THREE.BufferAttribute(new Float32Array(totalCount * 3), 3).setUsage(THREE.DynamicDrawUsage);

  for (let i = 0; i < totalCount; i++) {
    posAttr.setXYZ(i, EGG_X, EGG_EQ_Y, EGG_Z);
    sparkAttr.setXYZ(i, 0, 0, i % 2);
  }
  geo.setAttribute('position', posAttr);
  geo.setAttribute('aGlint', sparkAttr);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 aGlint;
      varying vec3 vGlint;
      void main() {
        vec4 eyePos = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * eyePos;
        gl_PointSize = clamp((11.5 + 24.0 * aGlint.y) / max(0.25, -eyePos.z), 1.4, 19.5);
        vGlint = aGlint;
      }`,
    fragmentShader: `
      varying vec3 vGlint;
      void main() {
        vec2 p = abs(gl_PointCoord * 2.0 - 1.0);
        float d2 = dot(p, p);
        float core = exp(-5.4 * d2);
        float starCross = vGlint.y * 0.62 * exp(-14.5 * min(p.x, p.y));
        float fade = (1.0 - smoothstep(0.32, 1.0, d2)) * min(core + starCross, 1.0);
        vec3 champ = vec3(1.94, 1.58, 0.94);
        vec3 sapph = vec3(0.86, 1.58, 2.06);
        vec3 col = mix(champ, sapph, vGlint.z);
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(2.08)), fade * vGlint.x);
      }`,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'Diamond stardust & rising resonance helices';
  points.frustumCulled = false;
  points.renderOrder = 2;
  group.add(points);

  return (time, age, strength) => {
    const drawCount = strength > 0.001 ? totalCount : ambientCount;
    geo.setDrawRange(0, drawCount);
    for (let i = 0; i < drawCount; i++) {
      const [a, b, c, d] = seeds[i];
      if (i < ambientCount) {
        // Gentle gallery diamond motes catching light around the Faberge Egg & flanking vitrines
        const angle = TAU * a + time * (0.09 + 0.07 * b) * (i % 2 === 0 ? 1 : -1);
        const rad = 0.75 + 4.35 * Math.sqrt(c);
        const px = clamp(EGG_X + Math.cos(angle) * rad, -6.5, 6.5);
        const pz = clamp(MID_Z + Math.sin(angle) * rad * 0.78, NORTH_Z + 0.5, SOUTH_Z - 0.5);
        const py = clamp(FLOOR + 0.35 + ((d + time * 0.018) % 1) * 3.65, FLOOR + 0.25, CEIL - 0.22);
        posAttr.setXYZ(i, px, py, pz);
        const twinkle = 0.24 + 0.24 * Math.sin(time * (2.2 + 1.8 * b) + d * TAU);
        sparkAttr.setXYZ(i, twinkle, 0.26 + 0.36 * d, i % 3 === 0 ? 1.0 : 0.0);
      } else {
        // 640-sparkle dual intertwined rising diamond stardust helices spiraling from Egg core up to groin vault
        const strand = i % 2;
        const speed = 0.38 + 0.28 * b;
        const cycle = Math.max(0, age) * speed + a;
        const u = cycle % 1;
        const theta = strand * PI + u * TAU * 3.4 + time * 1.48 + c * 0.55;
        const radius = (0.18 + 1.02 * Math.pow(u, 0.84)) * (0.76 + 0.42 * d);
        const px = EGG_X + Math.cos(theta) * radius;
        const pz = EGG_Z + Math.sin(theta) * radius;
        const py = clamp(EGG_EQ_Y - 0.08 + u * (CEIL - 0.16 - (EGG_EQ_Y - 0.08)), FLOOR + 0.4, CEIL - 0.16);
        posAttr.setXYZ(i, px, py, pz);
        const env = smooth(0.0, 0.10, u) * (1 - smooth(0.76, 1.0, u));
        const sizeTaper = (0.62 + 0.46 * d) * (1.0 - 0.34 * u);
        sparkAttr.setXYZ(i, strength * env * 1.0, sizeTaper, strand === 0 ? 0.0 : 1.0);
      }
    }
    posAttr.needsUpdate = true;
    sparkAttr.needsUpdate = true;
  };
}

// Smooth raised-cosine surge integral so repeated resonance triggers stay continuous (0 pops)
const RESONANCE_DUR = 6.0;
const RESONANCE_RAMP = 0.85;
function surgeIntegral(age) {
  const a = clamp(age, 0, RESONANCE_DUR);
  const ramp = u => 0.5 * (u - (RESONANCE_RAMP / PI) * Math.sin((PI * u) / RESONANCE_RAMP));
  if (a < RESONANCE_RAMP) return ramp(a);
  if (a > RESONANCE_DUR - RESONANCE_RAMP) return RESONANCE_DUR - RESONANCE_RAMP - ramp(RESONANCE_DUR - a);
  return a - 0.5 * RESONANCE_RAMP;
}

// ---------------------------------------------------------------------------
// Main Builder Export
// ---------------------------------------------------------------------------
export function buildTreasuryInterior(scene, palaceTextures = null) {
  const group = new THREE.Group();
  group.name = 'Imperial Faberge Crystal & Music-Box Treasury Vault';

  const floorTex = makeFloorMarbleTextures();
  const creamTex = makeCreamMarbleTextures();
  const malachiteTex = makeMalachiteTexture();
  const velvetTex = makeVelvetDamaskTexture();
  const enamelTex = makeGuillocheEnamelTextures();

  // Geometry batches (resting total = 16 draw calls <= 16 budget; active peak with frost palace = 20 <= 21!)
  const marble = createBatch();
  const malachite = createBatch();
  const velvet = createBatch();
  const gold = createBatch();
  const enamelStatic = createBatch();
  const glow = createBatch();
  const vitrineGlass = createBatch();
  const animCore = createBatch();
  const crystalAnim = createBatch();
  // Bone 0 on crystalAnim is an identity static bone for vitrine diamonds & crystal swan
  crystalAnim.addBone('StaticCrystalJewels', 0, 0, 0);

  const { washUniforms } = buildVaultedGallery(group, marble, velvet, gold, crystalAnim, glow, floorTex);
  const {
    petalOuterBones, petalInnerBones, petalGoldBones, finialBone,
    fabergePetalsOuterMat, fabergePetalsGoldMat,
  } = buildCenterpieceFaberge(
    group, marble, malachite, velvet, gold, enamelStatic, crystalAnim, glow, enamelTex
  );
  const { palaceBone, diamondCoreBone, ballerinaBone, swanHaloBone } = buildVitrinesAndCores(
    group, marble, malachite, velvet, gold, enamelStatic, crystalAnim, glow, vitrineGlass, animCore, crystalAnim
  );

  // Finish batched static & animated meshes
  const marbleMat = makeStandardMat({
    map: creamTex.map,
    bumpMap: palaceTextures?.limestoneBump ?? creamTex.bumpMap,
    bumpScale: 0.018,
    roughness: 0.30,
    metalness: 0.06,
    envMapIntensity: 0.92,
  });
  marble.finish(group, 'Vaulted cream marble, pilasters & vitrine pedestals', marbleMat);

  const malachiteMat = makeStandardMat({
    map: malachiteTex.map,
    bumpMap: malachiteTex.bumpMap,
    bumpScale: 0.012,
    roughness: 0.22,
    metalness: 0.08,
    envMapIntensity: 1.05,
  });
  malachite.finish(group, 'Ural malachite octagonal jewelry plinth & vitrine collars', malachiteMat);

  const velvetMat = makeStandardMat({
    map: velvetTex,
    roughness: 0.88,
    metalness: 0.03,
    envMapIntensity: 0.28,
    emissive: 0x100c14,
    emissiveIntensity: 0.32,
  });
  velvet.finish(group, 'Crimson-velvet arched alcoves, royal-blue plinth cushion, ropes & decks', velvetMat);

  const goldMat = makeStandardMat({
    metalness: 0.86,
    roughness: 0.24,
    envMapIntensity: 1.08,
    emissive: 0x1a1004,
    emissiveIntensity: 0.42,
  });
  gold.finish(group, 'Burnished champagne-gold fittings, Rococo scrolls, sconces & royal regalia', goldMat);

  const enamelStaticMat = makeStandardMat({
    map: enamelTex.map,
    bumpMap: enamelTex.bumpMap,
    bumpScale: 0.015,
    metalness: 0.44,
    roughness: 0.18,
    envMapIntensity: 1.12,
    emissive: 0x051030,
    emissiveIntensity: 0.40,
  });
  enamelStatic.finish(group, 'Royal-sapphire guilloche lower Faberge bowl & music box', enamelStaticMat);

  const animCoreMat = makeStandardMat({
    metalness: 0.86,
    roughness: 0.20,
    envMapIntensity: 1.18,
    emissive: 0x4a3008,
    emissiveIntensity: 0.42,
  });
  animCore.finish(group, 'Rotating miniature Golden Winter Palace & Music-Box ballerina star', animCoreMat);

  const crystalMat = makeStandardMat({
    metalness: 0.34,
    roughness: 0.08,
    envMapIntensity: 1.45,
    flatShading: true,
    emissive: 0x3b7bc4,
    emissiveIntensity: 0.56,
  });
  crystalAnim.finish(group, 'Crystal Snowflake Diamond Core, Crystal Swan & cut ice-diamonds', crystalMat);

  // Ultra-clear single-sided low-haze Fresnel museum vitrine glass (0.055 straight-on -> 0.22 grazing sheen, 0 emissive haze!)
  const glassMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.10,
    roughness: 0.04,
    metalness: 0.04,
    emissive: 0x000000,
    emissiveIntensity: 0.0,
    depthWrite: false,
    side: THREE.FrontSide,
    envMapIntensity: 0.85,
  });
  glassMat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float glassNdv = clamp(abs(dot(normalize(normal), normalize(vViewPosition + vec3(0.0, 0.0, 0.00001)))), 0.0, 1.0);
float glassFres = pow(1.0 - glassNdv, 3.0);
diffuseColor.a = mix(0.055, 0.22, glassFres);
outgoingLight = clamp(outgoingLight + vec3(0.45, 0.58, 0.74) * glassFres * 0.22, vec3(0.0), vec3(2.12));
#include <opaque_fragment>`
    );
  };
  glassMat.customProgramCacheKey = () => 'treasury-fresnel-museum-glass-v13';
  const glassMesh = vitrineGlass.finish(group, 'Museum display vitrine glass & Swan crystal globe', glassMat);
  glassMesh.renderOrder = 1;

  const glowMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    color: new THREE.Color(1.86, 1.56, 1.18),
  });
  glow.finish(group, 'Candelabra candle flames, vitrine pin-lenses & Faberge well glow', glowMat);

  // Volumetric Prismatic Light Veil & Rising Diamond Stardust Helices
  const veilUniforms = buildCausticLightVeil(group);
  const animateStardust = buildDiamondStardust(group);

  // North-Wall 6-Second "Faberge Egg Awakens Crystal Winter Palace" Spectacle
  // Strictly hidden (0 draw calls) at rest & outdoors; 4 draw calls during active ceremony!
  const frostPalace = buildTreasuryFrostPalace(group);

  // Dramatic Jewelry-Vault Lighting: 1 warm key PointLight + 1 zero-shadow Prismatic Gobo SpotLight
  // BOTH strictly visible = false & intensity = 0 outdoors!
  const treasuryLight = new THREE.PointLight(0xffd9a4, 0, 14.5, 1.52);
  treasuryLight.position.set(-1.65, -2.62, -40.85);
  treasuryLight.castShadow = false;
  treasuryLight.visible = false;

  const treasuryGoboSpot = new THREE.SpotLight(0xfff5e4, 0, 8.6, 0.78, 0.24, 1.32);
  treasuryGoboSpot.position.set(0.0, -1.86, -42.18);
  treasuryGoboSpot.target.position.set(EGG_X, FLOOR, EGG_Z);
  treasuryGoboSpot.castShadow = false;
  treasuryGoboSpot.visible = false;
  treasuryGoboSpot.map = makeDiamondCausticCookie();
  group.add(treasuryLight, treasuryGoboSpot, treasuryGoboSpot.target);
  const lights = { treasuryLight, treasuryGoboSpot };

  // Interactive 26th Easter Egg Hit Sphere around Central Imperial Faberge Egg (0 draw calls)
  const propTag = { room: 'treasury', kind: 'faberge' };
  const hitMat = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
  const fabergeHit = new THREE.Mesh(new THREE.SphereGeometry(1.12, 16, 12), hitMat);
  fabergeHit.name = 'Imperial Faberge Egg hit target';
  fabergeHit.position.set(EGG_X, EGG_EQ_Y + 0.10, EGG_Z);
  fabergeHit.userData.palaceProp = fabergeHit.userData.indoorProp = propTag;
  group.add(fabergeHit);
  const hitTargets = [fabergeHit];

  // Rest poses for smooth animated lifting
  const palaceRestY = palaceBone.position.y;
  const diamondRestY = diamondCoreBone.position.y;

  let time = 0;
  let resonanceStart = -Infinity;
  let accumulatedBoost = 0;
  let activeRoom = null;

  function setActiveRoom(roomId) {
    activeRoom = roomId;
    const inside = roomId === TREASURY_ROOM.id;
    group.visible = inside;
    treasuryLight.visible = inside;
    treasuryGoboSpot.visible = inside;
    treasuryLight.intensity = inside ? 14.0 : 0;
    treasuryGoboSpot.intensity = inside ? 66 : 0;
    if (!inside) {
      frostPalace.update(-1, 0, time);
    }
  }

  function triggerProp(prop = 'faberge', now = time) {
    const kind = typeof prop === 'string' ? prop : prop?.kind;
    if (prop?.room && prop.room !== TREASURY_ROOM.id) return false;
    if (kind !== 'faberge' && kind !== 'treasury:faberge') return false;
    const when = Number.isFinite(now) ? now : time;
    if (Number.isFinite(resonanceStart)) {
      accumulatedBoost += surgeIntegral(when - resonanceStart);
    }
    resonanceStart = when;
    return true;
  }

  function countVisibleDrawCalls() {
    if (!group.visible) return 0;
    let calls = 0;
    const visit = obj => {
      if (!obj.visible) return;
      if ((obj.isMesh || obj.isPoints) && obj.material?.visible !== false) calls++;
      for (let i = 0; i < obj.children.length; i++) visit(obj.children[i]);
    };
    visit(group);
    return calls;
  }

  function update(t, dt, intro, activeRoomId) {
    const resolvedId = typeof activeRoomId === 'string' ? activeRoomId
      : typeof intro === 'string' ? intro
      : arguments.length >= 4 || intro === null ? null : activeRoom;
    if (resolvedId !== activeRoom) setActiveRoom(resolvedId);

    if (Number.isFinite(t)) time = t;
    const inside = activeRoom === TREASURY_ROOM.id;
    const age = time - resonanceStart;
    const inCeremony = age >= 0 && age < RESONANCE_DUR;

    // 6.0-Second Music-Box Ritual Envelope (exact climax aligned with audio.js fabergeMusicBox high-E at t = 2.10s!)
    //   0.00-0.55s: candlelights dim & equatorial gold lock glints
    //   0.55-1.35s: 6 sapphire enamel petals bloom from 0.065 rad closed seam revealing ivory satin lining
    //   1.35-2.10s: miniature Golden Winter Palace (-3.74) & Star Diamond (-3.16) ascend; north frost branches spread
    //   2.10-4.60s: 2.5s peak photo-op hold — open egg + 8.0m Crystal Winter Palace fully lit + spiraling stardust
    //   4.60-6.00s: gentle sublimation & serene closing back to mysterious 0.065 rad seam
    const ceremonyEnv = inCeremony
      ? smooth(0.0, 0.35, age) * (1.0 - smooth(5.35, RESONANCE_DUR, age))
      : 0;
    const roomDim = inCeremony
      ? smooth(0.0, 0.55, age) * (1.0 - smooth(4.60, 5.95, age))
      : 0;
    const unlockFlash = inCeremony
      ? smooth(0.04, 0.24, age) * (1.0 - smooth(0.32, 0.62, age))
      : 0;
    const finialUnlock = inCeremony
      ? smooth(0.26, 0.72, age) * (1.0 - smooth(4.80, 5.95, age))
      : 0;
    const petalBloom = inCeremony
      ? smooth(0.55, 1.35, age) * (1.0 - smooth(4.65, 5.95, age))
      : 0;
    const coreRise = inCeremony
      ? smooth(1.25, 2.10, age) * (1.0 - smooth(4.60, 5.75, age))
      : 0;
    const diamondRise = inCeremony
      ? smooth(1.38, 2.10, age) * (1.0 - smooth(4.55, 5.65, age))
      : 0;
    const climaxHold = inCeremony
      ? smooth(1.95, 2.25, age) * (1.0 - smooth(4.60, 5.55, age))
      : 0;
    const stardustEnv = inCeremony
      ? smooth(1.25, 2.10, age) * (1.0 - smooth(4.65, 5.85, age))
      : 0;

    const boostDrive = accumulatedBoost + (Number.isFinite(resonanceStart) ? surgeIntegral(age) : 0);

    // 1. Hinged Imperial Faberge Egg Petals:
    //    Restrained mysterious 0.065 rad micro-seam at rest -> graceful 0.96 rad lotus bloom across 0.55-1.35s!
    const restSeam = 0.065 + 0.005 * Math.sin(time * 1.15);
    for (let k = 0; k < petalOuterBones.length; k++) {
      const staggerAge = age - k * 0.025;
      const kBloom = inCeremony
        ? smooth(0.55, 1.35, staggerAge) * (1.0 - smooth(4.65, 5.95, age))
        : 0;
      const breathe = 0.012 * petalBloom * Math.sin(time * 1.8 + k * 1.05);
      const ang = restSeam + 0.96 * kBloom + breathe;
      petalOuterBones[k].rotation.x = ang;
      petalInnerBones[k].rotation.x = ang;
      petalGoldBones[k].rotation.x = ang;
    }
    // Rear-hinged double-eagle & star finial crown unlocks back smoothly before petals unfurl
    finialBone.rotation.x = -(0.04 + 0.008 * Math.sin(time * 1.15) + 0.14 * finialUnlock + 0.38 * petalBloom);

    // 2. Miniature Golden Winter Palace core rises smoothly from -4.22 -> -3.74 peaking at t = 2.10s
    palaceBone.position.y = palaceRestY + 0.48 * coreRise + 0.018 * climaxHold * Math.sin(time * 1.45);
    palaceBone.rotation.y = time * 0.36 + boostDrive * 2.15;

    // 3. Crystal Snowflake Diamond Core rises from -3.74 -> -3.16 peaking at t = 2.10s
    diamondCoreBone.position.y = diamondRestY + 0.58 * diamondRise + 0.024 * climaxHold * Math.sin(time * 1.45 + 0.8);
    diamondCoreBone.rotation.y = -time * 0.62 - boostDrive * 2.75;
    diamondCoreBone.rotation.x = 0.10 * Math.sin(time * 1.15);
    diamondCoreBone.rotation.z = 0.09 * Math.cos(time * 0.95);

    // 4. Vitrine animated treasures: Music-Box Ballerina Star & Swan Globe Snowflake Halo
    if (ballerinaBone) {
      ballerinaBone.rotation.y = time * 1.18 + boostDrive * 1.65;
    }
    if (swanHaloBone) {
      swanHaloBone.rotation.y = -time * 0.52 - boostDrive * 0.90;
    }

    // 5. Subtle interior sapphire heartbeat glow at rest + equatorial gold unlock flash + climax radiance
    const heartbeat = 0.5 + 0.5 * Math.sin(time * 2.15);
    animCoreMat.emissiveIntensity = 0.38 + 0.08 * heartbeat + 0.58 * coreRise + 0.16 * climaxHold;
    crystalMat.emissiveIntensity = 0.48 + 0.14 * heartbeat + 0.72 * diamondRise + 0.18 * climaxHold;
    goldMat.emissiveIntensity = 0.42 + 0.48 * unlockFlash + 0.12 * climaxHold;
    fabergePetalsGoldMat.emissiveIntensity = 0.44 + 0.52 * unlockFlash + 0.14 * climaxHold;
    fabergePetalsOuterMat.emissiveIntensity = 0.38 + 0.08 * heartbeat + 0.14 * climaxHold;
    if (washUniforms) {
      washUniforms.uDim.value = 1.0 - 0.56 * roomDim;
    }

    veilUniforms.uTime.value = time;
    veilUniforms.uBoost.value = Math.max(unlockFlash * 0.35, climaxHold * 0.85 + coreRise * 0.25);

    if (inside) {
      treasuryLight.visible = true;
      treasuryGoboSpot.visible = true;
      // Candlelights gracefully dim during ceremony (0.0-0.55s) so the North-Wall Crystal Winter Palace shines!
      treasuryLight.intensity = 14.0 - 6.8 * roomDim + 0.28 * Math.sin(time * 5.4) + 1.4 * unlockFlash;
      treasuryGoboSpot.intensity = 66 - 10 * roomDim + 34 * climaxHold + 14 * unlockFlash + 2.8 * Math.sin(time * 2.6);
      treasuryGoboSpot.target.position.set(
        EGG_X + 0.06 * Math.sin(time * 0.55),
        FLOOR,
        EGG_Z + 0.06 * Math.cos(time * 0.45)
      );
      treasuryGoboSpot.target.updateMatrixWorld();
      frostPalace.update(inCeremony ? age : -1, ceremonyEnv, time);
    } else {
      treasuryLight.visible = false;
      treasuryGoboSpot.visible = false;
      treasuryLight.intensity = 0;
      treasuryGoboSpot.intensity = 0;
      frostPalace.update(-1, 0, time);
    }

    // 6. Ambient diamond dust + rising 6s resonance diamond stardust helices
    animateStardust(time, age, stardustEnv);
  }

  // Compute accurate resting vs active draw call & triangle metrics before hiding outdoors
  group.visible = true;
  frostPalace.update(-1, 0, 0);
  const restDrawCalls = countVisibleDrawCalls();
  let totalTriangles = 0;
  group.traverse(obj => {
    if (!obj.material?.visible) return;
    if (obj.isMesh) {
      totalTriangles += (obj.geometry.index?.count ?? obj.geometry.attributes.position.count) / 3;
    }
  });
  const activeDrawCalls = restDrawCalls + frostPalace.maxDrawCalls;

  // Initialize safely hidden outdoors (0 draw calls, 0 active lights)
  setActiveRoom(null);
  update(0, 0, 0, null);
  scene.add(group);
  group.updateMatrixWorld(true);

  const stats = {
    drawCalls: restDrawCalls,
    restDrawCalls,
    activeDrawCalls,
    frostPalaceDrawCalls: frostPalace.maxDrawCalls,
    outdoorDrawCalls: 0,
    triangles: totalTriangles,
    vitrines: VITRINE_SPOTS.length,
    petals: petalOuterBones.length,
  };

  function getFrostState() {
    const base = frostPalace.getState();
    return {
      ...base,
      totalDrawCalls: countVisibleDrawCalls(),
      restDrawCalls,
      activeDrawCalls,
    };
  }

  return {
    group,
    room: TREASURY_ROOM,
    hitTargets,
    pickables: hitTargets,
    lights,
    frostPalace,
    getFrostState,
    setActiveRoom,
    triggerProp,
    update,
    getVisibleDrawCalls: countVisibleDrawCalls,
    stats,
  };
}
