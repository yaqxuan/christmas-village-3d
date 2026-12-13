// Procedural PBR & fine-art CanvasTexture library for the Imperial Winter Palace & 3 interiors.
// 100% offline, deterministic (seeded mulberry32), fast (<150ms), and headless-Node safe.
import * as THREE from 'three';

const TAU = Math.PI * 2;

function mulberry32(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function makeFallbackTexture(rgba, { srgb = true, wrapS = THREE.RepeatWrapping, wrapT = THREE.RepeatWrapping } = {}) {
  const data = new Uint8Array(rgba);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createCanvasSurface(w, h) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function finalizeCanvasTex(canvas, { srgb = true, wrapS = THREE.RepeatWrapping, wrapT = THREE.RepeatWrapping } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Reflected ballroom, with overscan for the view-dependent offset on the glass.
// The fixed diamond bevels are drawn separately in the mirror shader.
export function createVersaillesMirrorTex() {
  const w = 512, h = 1024;
  const opts = { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping };
  const surface = createCanvasSurface(w, h);
  if (!surface) return makeFallbackTexture([181, 189, 199, 255], opts);
  const { canvas, ctx } = surface;
  const rng = mulberry32(1715);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  for (const [stop, tint] of [
    [0, '#424359'], [0.23, '#728197'], [0.49, '#c5cbd0'], [0.63, '#edd9b6'],
    [0.72, '#afa299'], [0.78, '#756b6a'], [0.81, '#c6b7a4'], [1, '#656d80'],
  ]) sky.addColorStop(stop, tint);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  function halo(x, y, radius, strength) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, `rgba(255,255,242,${strength})`);
    g.addColorStop(0.24, `rgba(255,226,157,${strength * 0.8})`);
    g.addColorStop(1, 'rgba(255,177,80,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  // Receding fluted piers, cornices and their faint echoes in the marble.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(256, 620);
    ctx.scale(side, 1);
    for (const x of [58, 110, 190]) {
      ctx.fillStyle = 'rgba(46,51,71,.22)';
      ctx.fillRect(x, -2.4 * x, x * 0.22, 3.42 * x);
      ctx.fillStyle = 'rgba(255,245,212,.32)';
      ctx.fillRect(x, -2.4 * x, x * 0.05, 3.42 * x);
      halo(x + 4, -0.18 * x, 0.46 * x, 0.91);
    }
    for (const slope of [-2.45, -2.29, 1.02, 1.12, 1.92]) {
      ctx.strokeStyle = 'rgba(255,241,214,.22)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(270, 270 * slope);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Foreshortened hoops, suspended swags, crystal drops and candle flames.
  function chandelier(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    halo(0, 0, 214, 0.49);
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(88,62,47,.57)';
    ctx.beginPath();
    ctx.moveTo(0, -530);
    ctx.lineTo(0, 95);
    ctx.stroke();
    for (const [radius, cy, count] of [[91, -90, 8], [159, 0, 14]]) {
      ctx.beginPath();
      ctx.ellipse(0, cy, radius, radius * 0.21, 0, 0, TAU);
      ctx.stroke();
      for (let i = 0; i < count; i++) {
        const a = TAU * (i + 0.5) / count;
        const tx = Math.cos(a) * radius, ty = cy + Math.sin(a) * radius * 0.21;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(0, cy - 141);
        ctx.quadraticCurveTo(tx * 0.65, ty + 22, tx, ty);
        ctx.lineTo(tx, ty - 28);
        ctx.stroke();
        halo(tx, ty - 32, 48, 0.96);
        ctx.fillStyle = '#fffde5';
        ctx.beginPath();
        ctx.ellipse(tx, ty - 32, 5, 11, 0, 0, TAU);
        ctx.ellipse(tx, ty + 17 + rng() * 16, 3, 10, 0, 0, TAU);
        ctx.fill();
      }
    }
    halo(0, 88, 77, 1);
    ctx.restore();
  }
  chandelier(337, 516, 0.39);
  chandelier(226, 351, 1);
  for (let i = 0; i < 40; i++) {
    const x = rng() * w, y = 300 + rng() * 479, r = 4 + rng() * 12;
    halo(x, y, r * 3, 0.65);
    ctx.fillStyle = 'rgba(255,241,201,.42)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  const sheen = ctx.createLinearGradient(0, 145, w, 540);
  for (const [stop, alpha] of [[0, 0], [0.34, 0.05], [0.47, 0.4], [0.48, 0.09],
    [0.53, 0.25], [0.55, 0], [0.87, 0.03], [1, 0.29]]) {
    sheen.addColorStop(stop, `rgba(235,248,255,${alpha})`);
  }
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
  return finalizeCanvasTex(canvas, opts);
}

// Fast tileable micro-noise canvas (128x128) for stone, plaster, wood, and oil impasto patina.
function buildTileableNoiseCanvas(size, seed, contrast = 1.0, bias = 128) {
  const surf = createCanvasSurface(size, size);
  if (!surf) return null;
  const { canvas, ctx } = surf;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const rng = mulberry32(seed);
  // Coarse periodic value grid (16x16) + fine pixel grain for organic multi-scale texture.
  const G = 16;
  const grid = new Float32Array(G * G);
  for (let i = 0; i < grid.length; i++) grid[i] = rng() * 2 - 1;
  const scale = G / size;
  for (let y = 0; y < size; y++) {
    const gy = y * scale;
    const y0 = Math.floor(gy) & (G - 1);
    const y1 = (y0 + 1) & (G - 1);
    const fy = gy - Math.floor(gy);
    const sy = fy * fy * (3 - 2 * fy);
    for (let x = 0; x < size; x++) {
      const gx = x * scale;
      const x0 = Math.floor(gx) & (G - 1);
      const x1 = (x0 + 1) & (G - 1);
      const fx = gx - Math.floor(gx);
      const sx = fx * fx * (3 - 2 * fx);
      const v00 = grid[y0 * G + x0];
      const v10 = grid[y0 * G + x1];
      const v01 = grid[y1 * G + x0];
      const v11 = grid[y1 * G + x1];
      const coarse = (v00 * (1 - sx) + v10 * sx) * (1 - sy) + (v01 * (1 - sx) + v11 * sx) * sy;
      const fine = rng() * 2 - 1;
      const val = clamp(Math.round(bias + (coarse * 34 + fine * 20) * contrast), 0, 255);
      const idx = (y * size + x) * 4;
      d[idx] = val;
      d[idx + 1] = val;
      d[idx + 2] = val;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// Fast tileable woven textile pattern (64x64) for damask, velvet, tapestry, Persian rug & linen canvas.
function buildWeaveCanvas(size, seed) {
  const surf = createCanvasSurface(size, size);
  if (!surf) return null;
  const { canvas, ctx } = surf;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const rng = mulberry32(seed);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const warp = Math.sin(x * Math.PI * 0.5) * 14;
      const weft = Math.sin(y * Math.PI * 0.5) * 14;
      const cross = ((x + y) & 1) ? 10 : -10;
      const slub = (rng() - 0.5) * 16;
      const val = clamp(Math.round(128 + warp + weft + cross + slub), 0, 255);
      const idx = (y * size + x) * 4;
      d[idx] = val;
      d[idx + 1] = val;
      d[idx + 2] = val;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function overlayPattern(ctx, patternCanvas, w, h, alpha, composite = 'overlay') {
  if (!patternCanvas) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = composite;
  const pat = ctx.createPattern(patternCanvas, 'repeat');
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

// ============================================================================
// 1. EXTERIOR: DRESSED ASHLAR LIMESTONE (512x512, tiled: Map, Bump, Rough)
// ============================================================================
function buildLimestoneSet(noiseCanvas) {
  const W = 512;
  const H = 512;
  const mapS = createCanvasSurface(W, H);
  const bmpS = createCanvasSurface(W, H);
  const rghS = createCanvasSurface(W, H);
  const m = mapS.ctx;
  const b = bmpS.ctx;
  const r = rghS.ctx;
  const rng = mulberry32(1107);

  // Recessed lime mortar background
  m.fillStyle = '#aba08b';
  m.fillRect(0, 0, W, H);
  b.fillStyle = 'rgb(74,74,74)';
  b.fillRect(0, 0, W, H);
  r.fillStyle = 'rgb(232,232,232)';
  r.fillRect(0, 0, W, H);

  const rows = 8;
  const rowH = H / rows; // 64px exact
  const joint = 3.5;
  const palettes = [
    [235, 225, 206], // #ebe1ce
    [231, 220, 199],
    [226, 214, 192],
    [221, 208, 184],
    [216, 202, 178], // #d8cab2
    [238, 229, 212],
    [224, 211, 188],
  ];
  const widthSets = [
    [122, 134, 124, 132],
    [130, 120, 136, 126],
    [126, 132, 122, 132],
    [134, 124, 128, 126],
  ];

  const drawBlock = (bx, by, bw, bh, tone, shadeShift, roughVal, pits) => {
    const ix = bx + joint * 0.5;
    const iy = by + joint * 0.5;
    const iw = bw - joint;
    const ih = bh - joint;

    // Albedo block with subtle warm limestone mineral gradient
    const r0 = clamp(tone[0] + shadeShift, 204, 245);
    const g0 = clamp(tone[1] + shadeShift * 0.92, 190, 236);
    const b0 = clamp(tone[2] + shadeShift * 0.82, 168, 220);
    const grad = m.createLinearGradient(ix, iy, ix + iw * 0.35, iy + ih);
    grad.addColorStop(0, `rgb(${clamp(r0 + 6, 0, 255)},${clamp(g0 + 5, 0, 255)},${clamp(b0 + 4, 0, 255)})`);
    grad.addColorStop(0.55, `rgb(${r0},${g0},${b0})`);
    grad.addColorStop(1, `rgb(${clamp(r0 - 9, 0, 255)},${clamp(g0 - 9, 0, 255)},${clamp(b0 - 8, 0, 255)})`);
    m.fillStyle = grad;
    m.fillRect(ix, iy, iw, ih);

    // Subtle sedimentary stone bedding streaks
    m.fillStyle = 'rgba(176, 158, 130, 0.13)';
    for (let s = 0; s < 3; s++) {
      const sy = iy + ih * (0.22 + s * 0.27);
      m.fillRect(ix + 4, sy, iw - 8, 1.5);
    }

    // Chamfered block edge lighting (warm ivory top/left highlight, soft umber bottom/right bevel)
    m.strokeStyle = 'rgba(255, 250, 238, 0.48)';
    m.lineWidth = 1.6;
    m.beginPath();
    m.moveTo(ix + 1, iy + ih - 1);
    m.lineTo(ix + 1, iy + 1);
    m.lineTo(ix + iw - 1, iy + 1);
    m.stroke();

    m.strokeStyle = 'rgba(130, 114, 90, 0.42)';
    m.lineWidth = 1.6;
    m.beginPath();
    m.moveTo(ix + iw - 1, iy + 1);
    m.lineTo(ix + iw - 1, iy + ih - 1);
    m.lineTo(ix + 1, iy + ih - 1);
    m.stroke();

    // Bump block: sloped chamfer border around raised stone face
    b.fillStyle = 'rgb(154,154,154)';
    b.fillRect(ix, iy, iw, ih);
    const faceLvl = clamp(Math.round(196 + shadeShift * 0.7), 180, 222);
    b.fillStyle = `rgb(${faceLvl},${faceLvl},${faceLvl})`;
    b.fillRect(ix + 2.5, iy + 2.5, iw - 5, ih - 5);

    // Roughness block: honed satin-matte stone face with slightly rougher edges
    const rv = clamp(Math.round(roughVal), 134, 198);
    r.fillStyle = `rgb(${clamp(rv + 18, 0, 240)},${clamp(rv + 18, 0, 240)},${clamp(rv + 18, 0, 240)})`;
    r.fillRect(ix, iy, iw, ih);
    r.fillStyle = `rgb(${rv},${rv},${rv})`;
    r.fillRect(ix + 4, iy + 4, iw - 8, ih - 8);

    // Travertine micro-pitting (horizontal porous flecks)
    for (let p = 0; p < pits.length; p++) {
      const pt = pits[p];
      const px = ix + 4 + pt.u * (iw - 10);
      const py = iy + 4 + pt.v * (ih - 8);
      m.fillStyle = `rgba(145, 130, 106, ${pt.a})`;
      m.fillRect(px, py, pt.w, pt.h);
      const bp = clamp(Math.round(faceLvl - 42 - pt.a * 70), 96, 170);
      b.fillStyle = `rgb(${bp},${bp},${bp})`;
      b.fillRect(px, py, pt.w, pt.h);
      const rp = clamp(Math.round(rv + 36), 175, 228);
      r.fillStyle = `rgb(${rp},${rp},${rp})`;
      r.fillRect(px, py, pt.w + 0.5, pt.h + 0.5);
    }
  };

  for (let row = 0; row < rows; row++) {
    const by = row * rowH;
    const widths = widthSets[row % widthSets.length];
    let cursorX = (row % 2 === 1) ? 64 : 0;
    for (let col = 0; col < widths.length; col++) {
      const bw = widths[col];
      const tone = palettes[Math.floor(rng() * palettes.length)];
      const shadeShift = Math.round((rng() - 0.5) * 14);
      const roughVal = 148 + rng() * 34; // ~0.58..0.71 varied matte-to-satin
      const pitCount = 14 + Math.floor(rng() * 10);
      const pits = [];
      for (let p = 0; p < pitCount; p++) {
        pits.push({
          u: rng(),
          v: rng(),
          w: 1.5 + rng() * 5.2,
          h: 0.9 + rng() * 1.4,
          a: 0.14 + rng() * 0.24,
        });
      }
      const xWrap = cursorX % W;
      drawBlock(xWrap, by, bw, rowH, tone, shadeShift, roughVal, pits);
      if (xWrap + bw > W) {
        drawBlock(xWrap - W, by, bw, rowH, tone, shadeShift, roughVal, pits);
      }
      cursorX += bw;
    }
  }

  overlayPattern(m, noiseCanvas, W, H, 0.14, 'overlay');
  overlayPattern(b, noiseCanvas, W, H, 0.22, 'overlay');
  overlayPattern(r, noiseCanvas, W, H, 0.16, 'overlay');

  return {
    limestoneMap: finalizeCanvasTex(mapS.canvas, { srgb: true }),
    limestoneBump: finalizeCanvasTex(bmpS.canvas, { srgb: false }),
    limestoneRough: finalizeCanvasTex(rghS.canvas, { srgb: false }),
  };
}

// ============================================================================
// 2. EXTERIOR: VERSAILLES SCALLOPED SLATE ROOF (512x512, tiled: Map, Bump)
// ============================================================================
function buildSlateRoofSet(noiseCanvas) {
  const W = 512;
  const H = 512;
  const mapS = createCanvasSurface(W, H);
  const bmpS = createCanvasSurface(W, H);
  const m = mapS.ctx;
  const b = bmpS.ctx;
  const rng = mulberry32(2209);

  m.fillStyle = '#151f34';
  m.fillRect(0, 0, W, H);
  b.fillStyle = 'rgb(64,64,64)';
  b.fillRect(0, 0, W, H);

  const cols = 8;
  const rows = 8;
  const colW = W / cols; // 64
  const rowH = H / rows; // 64

  // Precompute deterministic per-tile properties modulo (cols, rows) so edge tiles wrap identically.
  const tileProps = [];
  for (let r = 0; r < rows; r++) {
    const rowArr = [];
    for (let c = 0; c < cols; c++) {
      rowArr.push({
        baseR: 25 + Math.floor(rng() * 16), // #19..#29
        baseG: 37 + Math.floor(rng() * 20), // #25..#39
        baseB: 62 + Math.floor(rng() * 26), // #3e..#58
        frost: 0.24 + rng() * 0.42,
        frostShift: (rng() - 0.5) * 6,
        cleaveCount: 3 + Math.floor(rng() * 3),
        cleaveSeed: rng() * 100,
      });
    }
    tileProps.push(rowArr);
  }

  const traceScallop = (ctx, x, y, w, h) => {
    const midX = x + w * 0.5;
    const straightY = y + h * 0.62;
    const tipY = y + h * 1.18;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, y);
    ctx.lineTo(x + w - 0.5, y);
    ctx.lineTo(x + w - 0.5, straightY);
    ctx.bezierCurveTo(x + w - 0.5, y + h * 0.96, midX + w * 0.26, tipY, midX, tipY);
    ctx.bezierCurveTo(midX - w * 0.26, tipY, x + 0.5, y + h * 0.96, x + 0.5, straightY);
    ctx.closePath();
  };

  // Draw bottom-to-top so upper overlapping tiles drape cleanly over lower rows!
  for (let row = rows; row >= -1; row--) {
    const modRow = ((row % rows) + rows) % rows;
    const offset = (modRow & 1) ? colW * 0.5 : 0;
    const y = row * rowH;

    for (let col = -1; col <= cols; col++) {
      const modCol = ((col % cols) + cols) % cols;
      const x = col * colW - offset;
      const p = tileProps[modRow][modCol];

      // Drop shadow beneath overlapping scalloped lip
      m.save();
      traceScallop(m, x, y + 4.5, colW, rowH);
      m.fillStyle = 'rgba(7, 11, 22, 0.72)';
      m.fill();
      m.restore();

      b.save();
      traceScallop(b, x, y + 4.5, colW, rowH);
      b.fillStyle = 'rgb(44,44,44)';
      b.fill();
      b.restore();

      // Main slate shingle albedo
      m.save();
      traceScallop(m, x, y, colW, rowH);
      const sg = m.createLinearGradient(x, y, x, y + rowH * 1.18);
      sg.addColorStop(0, `rgb(${p.baseR - 7},${p.baseG - 9},${p.baseB - 12})`);
      sg.addColorStop(0.55, `rgb(${p.baseR},${p.baseG},${p.baseB})`);
      sg.addColorStop(1, `rgb(${p.baseR + 10},${p.baseG + 13},${p.baseB + 16})`);
      m.fillStyle = sg;
      m.fill();
      m.clip();

      // Subtle vertical slate mineral cleavage lines
      m.strokeStyle = 'rgba(130, 158, 198, 0.10)';
      m.lineWidth = 1.1;
      for (let k = 0; k < p.cleaveCount; k++) {
        const cx = x + 10 + ((p.cleaveSeed + k * 19.3) % (colW - 20));
        m.beginPath();
        m.moveTo(cx, y + 6);
        m.lineTo(cx + ((k & 1) ? 1.5 : -1.5), y + rowH * 1.14);
        m.stroke();
      }

      // Delicate moonlit frosted-snow dusting along the curved lower scalloped rim
      const midX = x + colW * 0.5;
      const fg = m.createRadialGradient(
        midX + p.frostShift,
        y + rowH * 1.14,
        2,
        midX,
        y + rowH * 1.06,
        colW * 0.56
      );
      fg.addColorStop(0, `rgba(226, 238, 252, ${p.frost * 0.85})`);
      fg.addColorStop(0.42, `rgba(196, 216, 240, ${p.frost * 0.36})`);
      fg.addColorStop(1, 'rgba(170, 196, 226, 0)');
      m.fillStyle = fg;
      m.fillRect(x, y + rowH * 0.55, colW, rowH * 0.7);
      m.restore();

      // Crisp moonlit frost highlight stroke right on lower scallop lip
      m.save();
      m.beginPath();
      m.moveTo(x + 2, y + rowH * 0.66);
      m.bezierCurveTo(x + 2, y + rowH * 0.96, x + colW * 0.28, y + rowH * 1.16, x + colW * 0.5, y + rowH * 1.16);
      m.bezierCurveTo(x + colW * 0.72, y + rowH * 1.16, x + colW - 2, y + rowH * 0.96, x + colW - 2, y + rowH * 0.66);
      m.strokeStyle = `rgba(218, 232, 248, ${0.18 + p.frost * 0.45})`;
      m.lineWidth = 2.1;
      m.stroke();
      m.restore();

      // Bump shingle: rises smoothly toward exposed lower edge
      b.save();
      traceScallop(b, x, y, colW, rowH);
      const bg = b.createLinearGradient(x, y, x, y + rowH * 1.18);
      bg.addColorStop(0, 'rgb(132,132,132)');
      bg.addColorStop(0.65, 'rgb(196,196,196)');
      bg.addColorStop(1, 'rgb(236,236,236)');
      b.fillStyle = bg;
      b.fill();
      b.strokeStyle = 'rgb(245,245,245)';
      b.lineWidth = 1.4;
      b.stroke();
      b.restore();
    }
  }

  overlayPattern(m, noiseCanvas, W, H, 0.12, 'overlay');
  overlayPattern(b, noiseCanvas, W, H, 0.14, 'overlay');

  return {
    slateRoofMap: finalizeCanvasTex(mapS.canvas, { srgb: true }),
    slateRoofBump: finalizeCanvasTex(bmpS.canvas, { srgb: false }),
  };
}

// ============================================================================
// 3. EXTERIOR: GILDED BAROQUE ARCHITECTURAL FRIEZE (512x128, repeatX)
// ============================================================================
function buildGildedFriezeSet(noiseCanvas) {
  const W = 512;
  const H = 128;
  const mapS = createCanvasSurface(W, H);
  const bmpS = createCanvasSurface(W, H);
  const m = mapS.ctx;
  const b = bmpS.ctx;

  // Recessed cream-ivory limestone frieze bed
  const bgGrad = m.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#c8b89b');
  bgGrad.addColorStop(0.2, '#e6dac4');
  bgGrad.addColorStop(0.5, '#ede2ce');
  bgGrad.addColorStop(0.82, '#d8c8ab');
  bgGrad.addColorStop(1, '#b9a687');
  m.fillStyle = bgGrad;
  m.fillRect(0, 0, W, H);

  b.fillStyle = 'rgb(68,68,68)';
  b.fillRect(0, 0, W, H);

  // Upper cornice fillet + gilded dentil molding (y = 0..24)
  const topGold = m.createLinearGradient(0, 0, 0, 24);
  topGold.addColorStop(0, '#f3dc98');
  topGold.addColorStop(0.45, '#cca14a');
  topGold.addColorStop(1, '#8c6825');
  m.fillStyle = topGold;
  m.fillRect(0, 0, W, 9);
  b.fillStyle = 'rgb(218,218,218)';
  b.fillRect(0, 0, W, 9);

  // Repeating dentil blocks (32 across 512px = 16px exact repeat)
  for (let x = 0; x < W; x += 16) {
    m.fillStyle = 'rgba(72, 50, 20, 0.38)';
    m.fillRect(x + 2, 11, 10, 11);
    m.fillStyle = '#dec074';
    m.fillRect(x + 1, 10, 10, 10);
    m.fillStyle = '#f8e6ae';
    m.fillRect(x + 1, 10, 10, 2.2);
    b.fillStyle = 'rgb(215,215,215)';
    b.fillRect(x + 1, 10, 10, 10);
  }
  m.fillStyle = '#a37b30';
  m.fillRect(0, 22, W, 3);
  b.fillStyle = 'rgb(168,168,168)';
  b.fillRect(0, 22, W, 3);

  // Lower classical astragal & champagne-gold pearl bead molding (y = 102..128)
  m.fillStyle = '#99722a';
  m.fillRect(0, 102, W, 3);
  m.fillStyle = '#c89e47';
  m.fillRect(0, 105, W, 14);
  m.fillStyle = '#f1d990';
  m.fillRect(0, 119, W, 9);
  b.fillStyle = 'rgb(185,185,185)';
  b.fillRect(0, 102, W, 26);

  for (let x = 8; x < W; x += 16) {
    const pg = m.createRadialGradient(x - 1.5, 110.5, 0.8, x, 112, 5.2);
    pg.addColorStop(0, '#fff4cf');
    pg.addColorStop(0.55, '#ddb660');
    pg.addColorStop(1, '#7a571c');
    m.fillStyle = pg;
    m.beginPath();
    m.arc(x, 112, 4.8, 0, TAU);
    m.fill();

    b.fillStyle = 'rgb(246,246,246)';
    b.beginPath();
    b.arc(x, 112, 4.6, 0, TAU);
    b.fill();
  }

  // Central baroque acanthus scrollwork band (4 exact 128px seamless cycles)
  const drawScrollBay = (ctx, cx, isBump) => {
    const cy = 63;
    const strokeRelief = (drawPath, lw) => {
      if (isBump) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgb(160,160,160)';
        ctx.lineWidth = lw + 3;
        drawPath();
        ctx.stroke();
        ctx.strokeStyle = 'rgb(236,236,236)';
        ctx.lineWidth = lw;
        drawPath();
        ctx.stroke();
      } else {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // Carved cast shadow
        ctx.save();
        ctx.translate(1.8, 2.4);
        ctx.strokeStyle = 'rgba(72, 48, 18, 0.45)';
        ctx.lineWidth = lw + 1.4;
        drawPath();
        ctx.stroke();
        ctx.restore();
        // Antique champagne-gold body
        ctx.strokeStyle = '#c89b41';
        ctx.lineWidth = lw;
        drawPath();
        ctx.stroke();
        // Specular gilded ridge
        ctx.save();
        ctx.translate(-0.8, -0.9);
        ctx.strokeStyle = '#f6e1a2';
        ctx.lineWidth = Math.max(1.2, lw * 0.42);
        drawPath();
        ctx.stroke();
        ctx.restore();
      }
    };

    // Symmetrical left & right sweeping baroque S-scroll acanthus volutes
    for (const dir of [-1, 1]) {
      strokeRelief(() => {
        ctx.beginPath();
        ctx.moveTo(cx + dir * 10, cy + 2);
        ctx.bezierCurveTo(cx + dir * 24, cy - 26, cx + dir * 48, cy - 28, cx + dir * 56, cy - 8);
        ctx.bezierCurveTo(cx + dir * 62, cy + 8, cx + dir * 48, cy + 24, cx + dir * 36, cy + 16);
        ctx.bezierCurveTo(cx + dir * 28, cy + 10, cx + dir * 32, cy - 4, cx + dir * 42, cy - 2);
      }, 6.2);

      // Lower secondary acanthus curl
      strokeRelief(() => {
        ctx.beginPath();
        ctx.moveTo(cx + dir * 8, cy + 12);
        ctx.bezierCurveTo(cx + dir * 20, cy + 32, cx + dir * 48, cy + 30, cx + dir * 64, cy + 8);
      }, 4.5);

      // Delicate upper leaf frond
      strokeRelief(() => {
        ctx.beginPath();
        ctx.moveTo(cx + dir * 22, cy - 14);
        ctx.quadraticCurveTo(cx + dir * 38, cy - 32, cx + dir * 56, cy - 26);
      }, 3.6);
    }

    // Central baroque palmette rosette medallion
    const drawRosette = (rx, ry, rad) => {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const px = rx + Math.cos(a) * rad * 0.72;
        const py = ry + Math.sin(a) * rad * 0.72;
        if (!isBump) {
          ctx.fillStyle = 'rgba(72, 48, 18, 0.35)';
          ctx.beginPath();
          ctx.ellipse(px + 1.4, py + 1.8, rad * 0.44, rad * 0.24, a, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#d7ad54';
        } else {
          ctx.fillStyle = 'rgb(228,228,228)';
        }
        ctx.beginPath();
        ctx.ellipse(px, py, rad * 0.42, rad * 0.22, a, 0, TAU);
        ctx.fill();
        if (!isBump) {
          ctx.fillStyle = '#f8e7b2';
          ctx.beginPath();
          ctx.ellipse(px - 0.6, py - 0.6, rad * 0.22, rad * 0.1, a, 0, TAU);
          ctx.fill();
        }
      }
      ctx.fillStyle = isBump ? 'rgb(252,252,252)' : '#f9e7b0';
      ctx.beginPath();
      ctx.arc(rx, ry, rad * 0.32, 0, TAU);
      ctx.fill();
    };
    drawRosette(cx, cy, 15.5);
    // Seam-bridging diamond fleuron at bay boundaries (cx - 64 & cx + 64)
    drawRosette(cx - 64, cy, 10.5);
    drawRosette(cx + 64, cy, 10.5);
  };

  for (let i = 0; i < 4; i++) {
    const cx = i * 128 + 64;
    drawScrollBay(m, cx, false);
    drawScrollBay(b, cx, true);
  }

  overlayPattern(m, noiseCanvas, W, H, 0.09, 'overlay');
  overlayPattern(b, noiseCanvas, W, H, 0.1, 'overlay');

  const opts = { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping };
  return {
    gildedFriezeMap: finalizeCanvasTex(mapS.canvas, { ...opts, srgb: true }),
    gildedFriezeBump: finalizeCanvasTex(bmpS.canvas, { ...opts, srgb: false }),
  };
}

// ============================================================================
// 4. BALLROOM: CALACATTA GOLD MARBLE FLOOR (512x512, tiled: Map, Rough, Bump)
// ============================================================================
function buildMarbleFloorSet(noiseCanvas) {
  const W = 512;
  const H = 512;
  const mapS = createCanvasSurface(W, H);
  const rghS = createCanvasSurface(W, H);
  const bmpS = createCanvasSurface(W, H);
  const m = mapS.ctx;
  const r = rghS.ctx;
  const b = bmpS.ctx;
  const rng = mulberry32(3313);

  // Recessed warm taupe stone grout base
  m.fillStyle = '#9c907c';
  m.fillRect(0, 0, W, H);
  r.fillStyle = 'rgb(228,228,228)';
  r.fillRect(0, 0, W, H);
  b.fillStyle = 'rgb(76,76,76)';
  b.fillRect(0, 0, W, H);

  const cells = 4;
  const cw = W / cells; // 128
  const grout = 2.6;

  // Deterministic book-matched vein generator per tile pair
  const makeVeins = (seed) => {
    const vr = mulberry32(seed);
    const veins = [];
    for (let v = 0; v < 6; v++) {
      const pts = [];
      let vx = -10 + vr() * (cw * 0.45);
      let vy = (v / 6) * cw + (vr() - 0.5) * 28;
      pts.push([vx, vy]);
      for (let s = 0; s < 6; s++) {
        vx += cw * (0.14 + vr() * 0.14);
        vy += (vr() - 0.38) * cw * 0.28;
        pts.push([vx, vy]);
      }
      veins.push({
        pts,
        isGold: vr() > 0.44,
        width: 0.9 + vr() * 2.2,
        alpha: 0.16 + vr() * 0.2,
      });
    }
    return veins;
  };

  for (let gy = 0; gy < cells; gy++) {
    for (let gx = 0; gx < cells; gx++) {
      const isWarm = ((gx + gy) & 1) === 1;
      const x0 = gx * cw;
      const y0 = gy * cw;
      const ix = x0 + grout * 0.5;
      const iy = y0 + grout * 0.5;
      const iw = cw - grout;
      const ih = cw - grout;

      const shift = (rng() - 0.5) * 9;
      const grad = m.createLinearGradient(ix, iy, ix + iw, iy + ih);
      if (isWarm) {
        grad.addColorStop(0, `rgb(${Math.round(234 + shift)},${Math.round(217 + shift * 0.9)},${Math.round(186 + shift * 0.8)})`);
        grad.addColorStop(0.5, `rgb(${Math.round(223 + shift)},${Math.round(201 + shift * 0.9)},${Math.round(162 + shift * 0.8)})`);
        grad.addColorStop(1, `rgb(${Math.round(211 + shift)},${Math.round(186 + shift * 0.9)},${Math.round(143 + shift * 0.8)})`);
      } else {
        grad.addColorStop(0, `rgb(${Math.round(248 + shift * 0.5)},${Math.round(243 + shift * 0.5)},${Math.round(232 + shift * 0.5)})`);
        grad.addColorStop(0.5, `rgb(${Math.round(242 + shift * 0.6)},${Math.round(234 + shift * 0.6)},${Math.round(219 + shift * 0.6)})`);
        grad.addColorStop(1, `rgb(${Math.round(235 + shift * 0.6)},${Math.round(224 + shift * 0.6)},${Math.round(205 + shift * 0.6)})`);
      }

      // Polished marble slab fill across all 3 maps
      m.fillStyle = grad;
      m.fillRect(ix, iy, iw, ih);

      const baseR = Math.round((isWarm ? 46 : 38) + rng() * 14);
      r.fillStyle = `rgb(${baseR},${baseR},${baseR})`;
      r.fillRect(ix, iy, iw, ih);

      b.fillStyle = 'rgb(168,168,168)';
      b.fillRect(ix, iy, iw, ih);
      b.fillStyle = 'rgb(214,214,214)';
      b.fillRect(ix + 1.5, iy + 1.5, iw - 3, ih - 3);

      // Book-matched veining (pairs share seed & mirror cleanly!)
      const pairSeed = 3400 + Math.floor(gx / 2) * 31 + Math.floor(gy / 2) * 97;
      const veins = makeVeins(pairSeed);
      const flipX = (gx & 1) === 1;
      const flipY = (gy & 1) === 1;

      const drawVeinsOn = (ctx, mode) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(ix, iy, iw, ih);
        ctx.clip();
        ctx.translate(x0 + (flipX ? cw : 0), y0 + (flipY ? cw : 0));
        ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);

        for (let i = 0; i < veins.length; i++) {
          const vn = veins[i];
          const trace = () => {
            ctx.beginPath();
            ctx.moveTo(vn.pts[0][0], vn.pts[0][1]);
            for (let s = 1; s < vn.pts.length - 1; s++) {
              const mx = (vn.pts[s][0] + vn.pts[s + 1][0]) * 0.5;
              const my = (vn.pts[s][1] + vn.pts[s + 1][1]) * 0.5;
              ctx.quadraticCurveTo(vn.pts[s][0], vn.pts[s][1], mx, my);
            }
          };

          if (mode === 'map') {
            // Soft mineral halo
            trace();
            ctx.strokeStyle = vn.isGold
              ? (isWarm ? 'rgba(255, 245, 222, 0.14)' : 'rgba(196, 152, 78, 0.12)')
              : 'rgba(130, 132, 140, 0.10)';
            ctx.lineWidth = vn.width * 3.8;
            ctx.stroke();

            // Crisp organic vein core
            trace();
            ctx.strokeStyle = vn.isGold
              ? (isWarm ? `rgba(252, 238, 206, ${vn.alpha * 1.1})` : `rgba(182, 138, 66, ${vn.alpha * 1.05})`)
              : `rgba(124, 126, 134, ${vn.alpha * 0.85})`;
            ctx.lineWidth = vn.width;
            ctx.stroke();

            // Fine secondary branching hairline
            if (vn.pts.length >= 4) {
              ctx.beginPath();
              ctx.moveTo(vn.pts[2][0], vn.pts[2][1]);
              ctx.quadraticCurveTo(vn.pts[2][0] + 18, vn.pts[2][1] - 12, vn.pts[3][0] + 22, vn.pts[3][1] - 18);
              ctx.strokeStyle = vn.isGold ? 'rgba(190, 146, 74, 0.22)' : 'rgba(130, 132, 142, 0.18)';
              ctx.lineWidth = 0.7;
              ctx.stroke();
            }
          } else if (mode === 'rough') {
            trace();
            ctx.strokeStyle = 'rgba(86, 86, 86, 0.65)';
            ctx.lineWidth = vn.width * 1.8;
            ctx.stroke();
          } else {
            trace();
            ctx.strokeStyle = 'rgba(194, 194, 194, 0.65)';
            ctx.lineWidth = vn.width * 1.2;
            ctx.stroke();
          }
        }
        ctx.restore();
      };

      drawVeinsOn(m, 'map');
      drawVeinsOn(r, 'rough');
      drawVeinsOn(b, 'bump');

      // Subtle hairline gilded inlay border inside each marble tile
      m.strokeStyle = 'rgba(198, 160, 84, 0.34)';
      m.lineWidth = 1.2;
      m.strokeRect(ix + 5.5, iy + 5.5, iw - 11, ih - 11);
    }
  }

  // Inlaid champagne-brass diamond corner cabochons (seamlessly wrapped across 0 & 512)
  const rad = 11.5;
  for (let gy = 0; gy <= cells; gy++) {
    for (let gx = 0; gx <= cells; gx++) {
      const cx = gx * cw;
      const cy = gy * cw;
      const traceDiamond = (ctx, s) => {
        ctx.beginPath();
        ctx.moveTo(cx, cy - s);
        ctx.lineTo(cx + s, cy);
        ctx.lineTo(cx, cy + s);
        ctx.lineTo(cx - s, cy);
        ctx.closePath();
      };
      // Brass diamond albedo with metallic bevel facets
      traceDiamond(m, rad);
      const dg = m.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
      dg.addColorStop(0, '#f7e4a6');
      dg.addColorStop(0.5, '#cfa249');
      dg.addColorStop(1, '#8c6622');
      m.fillStyle = dg;
      m.fill();
      m.strokeStyle = 'rgba(104, 76, 28, 0.55)';
      m.lineWidth = 1;
      m.stroke();

      traceDiamond(r, rad);
      r.fillStyle = 'rgb(64,64,64)';
      r.fill();

      traceDiamond(b, rad);
      b.fillStyle = 'rgb(236,236,236)';
      b.fill();
    }
  }

  overlayPattern(m, noiseCanvas, W, H, 0.04, 'overlay');
  overlayPattern(r, noiseCanvas, W, H, 0.08, 'overlay');

  return {
    marbleFloorMap: finalizeCanvasTex(mapS.canvas, { srgb: true }),
    marbleFloorRough: finalizeCanvasTex(rghS.canvas, { srgb: false }),
    marbleFloorBump: finalizeCanvasTex(bmpS.canvas, { srgb: false }),
  };
}

// ============================================================================
// 5. BALLROOM: BAROQUE DAMASK WALL PANELING (512x512, tiled: Map, Bump)
// ============================================================================
function buildDamaskWallSet(weaveCanvas) {
  const W = 512;
  const H = 512;
  const mapS = createCanvasSurface(W, H);
  const bmpS = createCanvasSurface(W, H);
  const m = mapS.ctx;
  const b = bmpS.ctx;

  // Opulent warm European ivory-cream silk ground
  const bg = m.createLinearGradient(0, 0, W, 0);
  bg.addColorStop(0, '#e5d8bf');
  bg.addColorStop(0.25, '#f0e7d6');
  bg.addColorStop(0.5, '#e5d8bf');
  bg.addColorStop(0.75, '#f0e7d6');
  bg.addColorStop(1, '#e5d8bf');
  m.fillStyle = bg;
  m.fillRect(0, 0, W, H);

  b.fillStyle = 'rgb(132,132,132)';
  b.fillRect(0, 0, W, H);

  // Subtle silk weave base
  overlayPattern(m, weaveCanvas, W, H, 0.09, 'overlay');
  overlayPattern(b, weaveCanvas, W, H, 0.16, 'overlay');

  // Baroque damask floral medallion unit (drawn symmetrically on albedo & bump)
  const drawDamaskMotif = (ctx, cx, cy, isBump) => {
    const fillMain = isBump ? 'rgb(208,208,208)' : 'rgba(204, 174, 114, 0.44)';
    const fillHi = isBump ? 'rgb(234,234,234)' : 'rgba(228, 203, 146, 0.56)';
    const strokeGold = isBump ? 'rgb(220,220,220)' : 'rgba(186, 152, 88, 0.52)';

    ctx.save();
    ctx.translate(cx, cy);

    // Outer scalloped ogee-lattice frame
    ctx.strokeStyle = strokeGold;
    ctx.lineWidth = 2.6;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, sy * 92);
        ctx.bezierCurveTo(sx * 36, sy * 76, sx * 76, sy * 44, sx * 86, 0);
        ctx.stroke();

        // Delicate scroll leaves flanking the ogee rib
        ctx.fillStyle = fillMain;
        ctx.beginPath();
        ctx.ellipse(sx * 46, sy * 46, 16, 6.5, sx * sy * 0.78, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(sx * 24, sy * 66, 13, 5, sx * sy * 0.5, 0, TAU);
        ctx.fill();
      }
    }

    // Symmetrical central baroque fleur-de-lis & acanthus floral crown
    for (const sx of [-1, 1]) {
      // Sweeping lower acanthus petals
      ctx.fillStyle = fillMain;
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.bezierCurveTo(sx * 24, 24, sx * 52, 18, sx * 54, -4);
      ctx.bezierCurveTo(sx * 46, -18, sx * 24, -10, sx * 12, 2);
      ctx.closePath();
      ctx.fill();

      // Upper curling floral scrolls
      ctx.fillStyle = fillHi;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.bezierCurveTo(sx * 28, -22, sx * 44, -46, sx * 24, -56);
      ctx.bezierCurveTo(sx * 12, -52, sx * 10, -34, 0, -24);
      ctx.closePath();
      ctx.fill();

      // Lower pendant scroll
      ctx.beginPath();
      ctx.moveTo(0, 18);
      ctx.bezierCurveTo(sx * 22, 34, sx * 36, 54, sx * 18, 62);
      ctx.bezierCurveTo(sx * 8, 56, sx * 6, 38, 0, 30);
      ctx.closePath();
      ctx.fill();
    }

    // Central vertical finial & rosette heart
    ctx.fillStyle = fillHi;
    ctx.beginPath();
    ctx.moveTo(0, -70);
    ctx.bezierCurveTo(14, -48, 12, -22, 0, -8);
    ctx.bezierCurveTo(-12, -22, -14, -48, 0, -70);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, 70);
    ctx.bezierCurveTo(11, 50, 10, 26, 0, 14);
    ctx.bezierCurveTo(-10, 26, -11, 50, 0, 70);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = isBump ? 'rgb(246,246,246)' : 'rgba(218, 188, 124, 0.72)';
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = strokeGold;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, TAU);
    ctx.stroke();

    ctx.restore();
  };

  // Seamless 2x2 damask panel placement cleanly centered inside each 256px boiserie bay
  // so vertical architectural molding trim (at x = 0, 256, 512) frames motifs with zero overlap!
  const centers = [
    [128, 128], [384, 128],
    [128, 384], [384, 384],
  ];
  for (const [cx, cy] of centers) {
    drawDamaskMotif(m, cx, cy, false);
    drawDamaskMotif(b, cx, cy, true);
  }

  // Delicate secondary half-medallion cartouche finials between vertical motifs (y = 0/512, 256)
  const drawSubFinial = (ctx, cx, cy, isBump) => {
    const fill = isBump ? 'rgb(206,206,206)' : 'rgba(206, 178, 118, 0.44)';
    const stroke = isBump ? 'rgb(226,226,226)' : 'rgba(190, 156, 92, 0.50)';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(sx * 54, 0, 18, 7, sx * 0.22, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sx * 16, 0);
      ctx.quadraticCurveTo(sx * 36, -14, sx * 68, -6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx * 16, 0);
      ctx.quadraticCurveTo(sx * 36, 14, sx * 68, 6);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(12, 0);
    ctx.lineTo(0, 14);
    ctx.lineTo(-12, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  for (const cx of [128, 384]) {
    for (const cy of [0, 256, 512]) {
      drawSubFinial(m, cx, cy, false);
      drawSubFinial(b, cx, cy, true);
    }
  }

  // Subtle vertical boiserie / wainscoting architectural trim framing the two 256px panels
  const drawVerticalTrim = (x) => {
    // Soft recessed molding shadow
    m.fillStyle = 'rgba(148, 126, 92, 0.30)';
    m.fillRect(x - 10, 0, 20, H);
    // Raised cream architectural stile
    m.fillStyle = '#efe6d4';
    m.fillRect(x - 7, 0, 14, H);
    // Twin champagne-gold vertical pinstripe moldings
    m.fillStyle = '#cca656';
    m.fillRect(x - 8, 0, 2.2, H);
    m.fillRect(x + 5.8, 0, 2.2, H);
    // Center highlight bead
    m.fillStyle = 'rgba(255, 250, 238, 0.65)';
    m.fillRect(x - 1.5, 0, 3, H);

    // Matching bump trim
    b.fillStyle = 'rgb(88,88,88)';
    b.fillRect(x - 10, 0, 20, H);
    b.fillStyle = 'rgb(214,214,214)';
    b.fillRect(x - 7, 0, 14, H);
    b.fillStyle = 'rgb(244,244,244)';
    b.fillRect(x - 2, 0, 4, H);
  };
  drawVerticalTrim(0);
  drawVerticalTrim(256);
  drawVerticalTrim(512);

  return {
    damaskWallMap: finalizeCanvasTex(mapS.canvas, { srgb: true }),
    damaskWallBump: finalizeCanvasTex(bmpS.canvas, { srgb: false }),
  };
}

// ============================================================================
// 6. BALLROOM: ROYAL WINTER TAPESTRY (512x768, non-repeating: Map)
// ============================================================================
function buildRoyalTapestryMap(weaveCanvas) {
  const W = 512;
  const H = 768;
  const surf = createCanvasSurface(W, H);
  const ctx = surf.ctx;
  const cx = W * 0.5;

  // Deep royal burgundy-velvet woven tapestry base with regal central illumination
  const bg = ctx.createRadialGradient(cx, H * 0.48, 30, cx, H * 0.5, H * 0.56);
  bg.addColorStop(0, '#781426');
  bg.addColorStop(0.45, '#580d1b');
  bg.addColorStop(0.85, '#3b0711');
  bg.addColorStop(1, '#26040a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle woven diaper damask pattern inside field
  ctx.strokeStyle = 'rgba(182, 134, 62, 0.12)';
  ctx.lineWidth = 1.2;
  for (let y = 84; y < H - 84; y += 36) {
    for (let x = 76; x < W - 76; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, y - 14);
      ctx.lineTo(x + 14, y);
      ctx.lineTo(x, y + 14);
      ctx.lineTo(x - 14, y);
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Outer multi-tiered antique-gold filigree borders
  const drawFrame = (pad, color, lw) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
  };
  drawFrame(14, '#8f6925', 6);
  drawFrame(22, '#e3be6c', 3.5);
  drawFrame(62, '#c89b42', 3);
  drawFrame(70, '#f4dc98', 1.8);

  // Repeating woven gold vine scrolls & diamond gems inside border band (pad 22..62)
  ctx.strokeStyle = '#d8ae58';
  ctx.fillStyle = '#f2d98e';
  ctx.lineWidth = 2.2;
  for (let x = 84; x <= W - 84; x += 34) {
    for (const y of [42, H - 42]) {
      ctx.beginPath();
      ctx.moveTo(x - 13, y);
      ctx.quadraticCurveTo(x, y - 11, x + 13, y);
      ctx.quadraticCurveTo(x, y + 11, x - 13, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, TAU);
      ctx.fill();
    }
  }
  for (let y = 92; y <= H - 92; y += 36) {
    for (const x of [42, W - 42]) {
      ctx.beginPath();
      ctx.moveTo(x, y - 14);
      ctx.quadraticCurveTo(x + 11, y, x, y + 14);
      ctx.quadraticCurveTo(x - 11, y, x, y - 14);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, TAU);
      ctx.fill();
    }
  }

  // Ornate baroque corner filigree rosettes
  const corners = [[42, 42], [W - 42, 42], [42, H - 42], [W - 42, H - 42]];
  for (const [rx, ry] of corners) {
    ctx.fillStyle = '#4c0a16';
    ctx.beginPath();
    ctx.arc(rx, ry, 20, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#ebc978';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      ctx.fillStyle = i & 1 ? '#cfa045' : '#f7e2a4';
      ctx.beginPath();
      ctx.ellipse(rx + Math.cos(a) * 10, ry + Math.sin(a) * 10, 6, 3, a, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#fff1c2';
    ctx.beginPath();
    ctx.arc(rx, ry, 4.5, 0, TAU);
    ctx.fill();
  }

  // Inner royal baroque pointed-arch cartouche framing the emblem
  ctx.strokeStyle = 'rgba(232, 194, 110, 0.72)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(86, H - 92);
  ctx.lineTo(86, 215);
  ctx.bezierCurveTo(86, 128, 172, 92, cx, 88);
  ctx.bezierCurveTo(W - 172, 92, W - 86, 128, W - 86, 215);
  ctx.lineTo(W - 86, H - 92);
  ctx.closePath();
  ctx.stroke();

  // ---- CENTRAL RADIATING BAROQUE SUNBURST STAR (cx, cy = 408) ----
  const sy = 408;
  // Soft warm golden radiance aura behind sunburst
  const aura = ctx.createRadialGradient(cx, sy, 12, cx, sy, 145);
  aura.addColorStop(0, 'rgba(246, 208, 118, 0.42)');
  aura.addColorStop(0.55, 'rgba(202, 146, 56, 0.16)');
  aura.addColorStop(1, 'rgba(120, 20, 38, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, sy, 145, 0, TAU);
  ctx.fill();

  // 16 alternating long faceted golden rays & sinuous flame rays
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU - Math.PI * 0.5;
    const isMajor = (i & 1) === 0;
    const len = isMajor ? 118 : 84;
    const halfW = isMajor ? 10.5 : 6.5;

    ctx.save();
    ctx.translate(cx, sy);
    ctx.rotate(a);

    if (isMajor) {
      // Faceted two-tone gold sun ray
      ctx.fillStyle = '#f5de9a';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len, 0);
      ctx.lineTo(24, -halfW);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#b98830';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len, 0);
      ctx.lineTo(24, halfW);
      ctx.closePath();
      ctx.fill();
    } else {
      // Wavy baroque flame ray
      ctx.fillStyle = '#dfb55c';
      ctx.beginPath();
      ctx.moveTo(16, -halfW * 0.7);
      ctx.bezierCurveTo(42, -halfW * 1.4, 58, halfW * 1.1, len, 0);
      ctx.bezierCurveTo(58, -halfW * 0.3, 42, halfW * 1.3, 16, halfW * 0.7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Central sculpted royal medallion & winter crystal star
  const medG = ctx.createRadialGradient(cx - 8, sy - 8, 4, cx, sy, 42);
  medG.addColorStop(0, '#fff2c4');
  medG.addColorStop(0.55, '#d7a84a');
  medG.addColorStop(1, '#8c6320');
  ctx.fillStyle = medG;
  ctx.beginPath();
  ctx.arc(cx, sy, 40, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#5c0e1c';
  ctx.beginPath();
  ctx.arc(cx, sy, 31, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#f4dc96';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner 8-point crystalline winter star
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const len = (i & 1) ? 18 : 26;
    ctx.fillStyle = (i & 1) ? '#e0b760' : '#fff0be';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * len, sy + Math.sin(a) * len);
    ctx.lineTo(cx + Math.cos(a + 0.36) * 6, sy + Math.sin(a + 0.36) * 6);
    ctx.lineTo(cx, sy);
    ctx.lineTo(cx + Math.cos(a - 0.36) * 6, sy + Math.sin(a - 0.36) * 6);
    ctx.closePath();
    ctx.fill();
  }

  // ---- SYMMETRICAL GOLDEN LAUREL WREATHS ----
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.strokeStyle = '#d3a548';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, sy + 6, 134, dir < 0 ? Math.PI * 0.62 : -Math.PI * 0.36, dir < 0 ? Math.PI * 1.36 : Math.PI * 0.38);
    ctx.stroke();

    const leaves = 13;
    for (let i = 0; i < leaves; i++) {
      const t = i / (leaves - 1);
      const ang = dir < 0
        ? Math.PI * 0.65 + t * Math.PI * 0.70
        : Math.PI * 0.35 - t * Math.PI * 0.70;
      const lx = cx + Math.cos(ang) * 134;
      const ly = sy + 6 + Math.sin(ang) * 134;
      const tangent = ang + (dir < 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
      for (const side of [-1, 1]) {
        const la = tangent + side * 0.52;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(la);
        const lg = ctx.createLinearGradient(0, 0, 24, 0);
        lg.addColorStop(0, '#b6862f');
        lg.addColorStop(0.5, '#e7c572');
        lg.addColorStop(1, '#f9e7b2');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.ellipse(12, 0, 12.5, 4.6, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      // Tiny golden laurel berry every 3rd pair
      if (i % 3 === 1) {
        ctx.fillStyle = '#fff0be';
        ctx.beginPath();
        ctx.arc(lx + Math.cos(ang) * 9, ly + Math.sin(ang) * 9, 3, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Sculpted flowing baroque golden ribbon bow tying the laurel wreaths at bottom (y ≈ 548)
  const by = 548;
  for (const dir of [-1, 1]) {
    const rg = ctx.createLinearGradient(cx, by - 14, cx + dir * 90, by + 56);
    rg.addColorStop(0, '#f3da92');
    rg.addColorStop(0.5, '#c99a3f');
    rg.addColorStop(1, '#8d6420');
    ctx.fillStyle = rg;
    // Bow loop
    ctx.beginPath();
    ctx.moveTo(cx, by);
    ctx.bezierCurveTo(cx + dir * 24, by - 26, cx + dir * 64, by - 20, cx + dir * 56, by + 2);
    ctx.bezierCurveTo(cx + dir * 48, by + 18, cx + dir * 18, by + 12, cx, by + 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fae7b4';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Flowing ribbon tail
    ctx.beginPath();
    ctx.moveTo(cx + dir * 6, by + 4);
    ctx.bezierCurveTo(cx + dir * 32, by + 26, cx + dir * 44, by + 54, cx + dir * 78, by + 68);
    ctx.lineTo(cx + dir * 66, by + 76);
    ctx.bezierCurveTo(cx + dir * 34, by + 58, cx + dir * 20, by + 34, cx + dir * 2, by + 12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#fae6ad';
  ctx.beginPath();
  ctx.ellipse(cx, by + 2, 12, 9, 0, 0, TAU);
  ctx.fill();

  // ---- INTRICATE BAROQUE IMPERIAL ROYAL CROWN (top center, y ≈ 184) ----
  const cyCrown = 198;
  // Plush crimson velvet crown cap
  ctx.fillStyle = '#8b1428';
  ctx.beginPath();
  ctx.ellipse(cx, cyCrown - 24, 52, 34, 0, Math.PI, TAU);
  ctx.fill();

  // 5 ornate golden crown arches studded with pearls
  for (const archX of [-56, -30, 0, 30, 56]) {
    ctx.strokeStyle = '#e7c46e';
    ctx.lineWidth = archX === 0 ? 7 : 5.5;
    ctx.beginPath();
    ctx.moveTo(cx + archX, cyCrown);
    ctx.bezierCurveTo(cx + archX * 1.12, cyCrown - 56, cx + archX * 0.45, cyCrown - 76, cx, cyCrown - 66);
    ctx.stroke();

    // Pearl studs along arches
    ctx.fillStyle = '#fff5d8';
    for (let k = 1; k <= 4; k++) {
      const t = k / 5;
      const px = cx + archX * (1 - t * 0.72);
      const py = cyCrown - Math.sin(t * Math.PI * 0.85) * 62;
      ctx.beginPath();
      ctx.arc(px, py, 2.6, 0, TAU);
      ctx.fill();
    }
  }

  // Crown imperial orb & finial cross/star
  const orbG = ctx.createRadialGradient(cx - 3, cyCrown - 76, 2, cx, cyCrown - 73, 12);
  orbG.addColorStop(0, '#fff7dc');
  orbG.addColorStop(0.6, '#ddb256');
  orbG.addColorStop(1, '#855d1c');
  ctx.fillStyle = orbG;
  ctx.beginPath();
  ctx.arc(cx, cyCrown - 73, 11, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#fae7b4';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx, cyCrown - 84);
  ctx.lineTo(cx, cyCrown - 104);
  ctx.moveTo(cx - 8, cyCrown - 95);
  ctx.lineTo(cx + 8, cyCrown - 95);
  ctx.stroke();

  // Jeweled gold crown circlet band
  const bandG = ctx.createLinearGradient(cx - 64, cyCrown - 8, cx + 64, cyCrown + 14);
  bandG.addColorStop(0, '#a67a29');
  bandG.addColorStop(0.35, '#f6e1a2');
  bandG.addColorStop(0.65, '#d5a84b');
  bandG.addColorStop(1, '#8c621d');
  ctx.fillStyle = bandG;
  ctx.beginPath();
  ctx.roundRect(cx - 62, cyCrown - 8, 124, 22, 6);
  ctx.fill();
  ctx.strokeStyle = '#fff0be';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Alternating ruby, sapphire & pearl cabochons on crown band
  const gems = ['#c81d38', '#f8efd4', '#265c96', '#f8efd4', '#c81d38', '#f8efd4', '#265c96', '#f8efd4', '#c81d38'];
  for (let i = 0; i < gems.length; i++) {
    const gx = cx - 48 + i * 12;
    ctx.fillStyle = gems[i];
    ctx.beginPath();
    ctx.arc(gx, cyCrown + 3, i % 2 === 0 ? 4.2 : 2.8, 0, TAU);
    ctx.fill();
  }

  // Subtle vertical tapestry fabric drape folds & authentic woven grain
  const foldG = ctx.createLinearGradient(0, 0, W, 0);
  foldG.addColorStop(0, 'rgba(18, 2, 6, 0.22)');
  foldG.addColorStop(0.18, 'rgba(255, 220, 180, 0.05)');
  foldG.addColorStop(0.38, 'rgba(18, 2, 6, 0.12)');
  foldG.addColorStop(0.55, 'rgba(255, 225, 190, 0.06)');
  foldG.addColorStop(0.78, 'rgba(18, 2, 6, 0.12)');
  foldG.addColorStop(1, 'rgba(18, 2, 6, 0.24)');
  ctx.fillStyle = foldG;
  ctx.fillRect(0, 0, W, H);

  overlayPattern(ctx, weaveCanvas, W, H, 0.19, 'overlay');

  return finalizeCanvasTex(surf.canvas, {
    srgb: true,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
  });
}

// ============================================================================
// 7. BALLROOM & SALON: ROYAL VELVET CURTAIN (256x512, tiled: Map, Bump)
// ============================================================================
function buildVelvetCurtainSet(weaveCanvas) {
  const W = 256;
  const H = 512;
  const mapS = createCanvasSurface(W, H);
  const bmpS = createCanvasSurface(W, H);
  const m = mapS.ctx;
  const b = bmpS.ctx;

  // 4 seamless vertical draped velvet pleats (64px period)
  const imgM = m.createImageData(W, H);
  const imgB = b.createImageData(W, H);
  const dm = imgM.data;
  const db = imgB.data;

  // Precompute horizontal pleat wave & silk-velvet grazing sheen profile
  const pleatH = new Float32Array(W);
  const velvetR = new Float32Array(W);
  const velvetG = new Float32Array(W);
  const velvetB = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const phi = (x / W) * TAU * 4;
    const h = 0.5 + 0.5 * Math.sin(phi); // 0 = deep trough, 1 = fold crest
    const slope = Math.cos(phi);
    // Velvet grazing sheen peaks slightly off-crest (classic plush nap look)
    const sheen = Math.pow(Math.max(0, 1 - Math.abs(h - 0.72) * 2.2), 1.8) * 0.42 + Math.max(0, slope) * 0.14;
    const base = 0.28 + 0.72 * Math.pow(h, 0.85);
    pleatH[x] = h;
    velvetR[x] = clamp((132 * base + 68 * sheen), 34, 210);
    velvetG[x] = clamp((16 * base + 24 * sheen), 4, 62);
    velvetB[x] = clamp((32 * base + 34 * sheen), 10, 84);
  }

  for (let y = 0; y < H; y++) {
    // Gentle vertical weight gradient (slightly richer near bottom hem, seamless wrap at ends)
    const vMod = 0.94 + 0.08 * Math.sin((y / H) * TAU);
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      dm[idx] = clamp(Math.round(velvetR[x] * vMod), 0, 255);
      dm[idx + 1] = clamp(Math.round(velvetG[x] * vMod), 0, 255);
      dm[idx + 2] = clamp(Math.round(velvetB[x] * vMod), 0, 255);
      dm[idx + 3] = 255;

      const bh = clamp(Math.round(76 + pleatH[x] * 158), 0, 255);
      db[idx] = bh;
      db[idx + 1] = bh;
      db[idx + 2] = bh;
      db[idx + 3] = 255;
    }
  }
  m.putImageData(imgM, 0, 0);
  b.putImageData(imgB, 0, 0);

  // Fine plush velvet pile nap
  overlayPattern(m, weaveCanvas, W, H, 0.11, 'overlay');
  overlayPattern(b, weaveCanvas, W, H, 0.14, 'overlay');

  // Ornate woven gold jacquard bottom trim (y = 436..512, bottom hem v ≈ 0)
  const trimTop = 436;
  const trimBot = 496;
  m.save();
  // Deep wine jacquard band backing
  m.fillStyle = 'rgba(54, 6, 15, 0.72)';
  m.fillRect(0, trimTop, W, trimBot - trimTop);

  // Upper & lower woven gold galloon braid stripes
  m.fillStyle = '#dcb55b';
  m.fillRect(0, trimTop, W, 6);
  m.fillRect(0, trimBot - 6, W, 6);
  m.fillStyle = '#f8e5aa';
  m.fillRect(0, trimTop + 1.5, W, 2);
  m.fillRect(0, trimBot - 4.5, W, 2);

  // Seamless baroque gold jacquard diamond-and-scroll embroidery (8 repeats of 32px)
  m.strokeStyle = '#e8c46c';
  m.lineWidth = 2.1;
  b.strokeStyle = 'rgb(245,245,245)';
  b.lineWidth = 2.4;
  for (let x = 0; x < W; x += 32) {
    const cx = x + 16;
    const cy = (trimTop + trimBot) * 0.5;
    const drawMotif = (ctx) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 16);
      ctx.lineTo(cx + 12, cy);
      ctx.lineTo(cx, cy + 16);
      ctx.lineTo(cx - 12, cy);
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x, cy);
      ctx.quadraticCurveTo(x + 8, cy - 12, cx, cy - 6);
      ctx.quadraticCurveTo(x + 24, cy - 12, x + 32, cy);
      ctx.stroke();
    };
    drawMotif(m);
    drawMotif(b);

    m.fillStyle = '#fae7b0';
    m.beginPath();
    m.arc(cx, cy, 3.6, 0, TAU);
    m.fill();
  }

  // Hanging gold bullion fringe threads along the bottom edge (y = 496..509), with clean 3px dark hem below
  for (let x = 0; x < W; x += 4) {
    m.fillStyle = (x & 4) ? '#d6ac4e' : '#f2d788';
    m.fillRect(x + 0.5, trimBot, 2.2, H - trimBot - 3);
    b.fillStyle = (x & 4) ? 'rgb(218,218,218)' : 'rgb(244,244,244)';
    b.fillRect(x + 0.5, trimBot, 2.2, H - trimBot - 3);
  }
  m.fillStyle = '#38050f';
  m.fillRect(0, H - 3, W, 3);

  // Re-apply subtle vertical pleat shading over the gold jacquard trim so it folds naturally!
  m.globalCompositeOperation = 'multiply';
  for (let x = 0; x < W; x++) {
    const sh = Math.round(135 + pleatH[x] * 120);
    m.fillStyle = `rgb(${sh},${sh},${sh})`;
    m.fillRect(x, trimTop, 1, H - trimTop);
  }
  m.restore();

  return {
    velvetCurtainMap: finalizeCanvasTex(mapS.canvas, { srgb: true }),
    velvetCurtainBump: finalizeCanvasTex(bmpS.canvas, { srgb: false }),
  };
}

// ============================================================================
// 8. ORANGERIE: VENETIAN CREAM, CELADON & GOLD STAR MOSAIC (512x512, tiled)
// ============================================================================
function buildOrangerieFloorSet(noiseCanvas) {
  const W = 512;
  const H = 512;
  const mapS = createCanvasSurface(W, H);
  const rghS = createCanvasSurface(W, H);
  const m = mapS.ctx;
  const r = rghS.ctx;
  const rng = mulberry32(4419);

  // Pale limestone mortar bed
  m.fillStyle = '#b9b4a5';
  m.fillRect(0, 0, W, H);
  r.fillStyle = 'rgb(220,220,220)';
  r.fillRect(0, 0, W, H);

  const cells = 4;
  const s = W / cells; // 128

  const traceOct = (ctx, cx, cy, rad, cut) => {
    ctx.beginPath();
    ctx.moveTo(cx - cut, cy - rad);
    ctx.lineTo(cx + cut, cy - rad);
    ctx.lineTo(cx + rad, cy - cut);
    ctx.lineTo(cx + rad, cy + cut);
    ctx.lineTo(cx + cut, cy + rad);
    ctx.lineTo(cx - cut, cy + rad);
    ctx.lineTo(cx - rad, cy + cut);
    ctx.lineTo(cx - rad, cy - cut);
    ctx.closePath();
  };

  for (let gy = 0; gy < cells; gy++) {
    for (let gx = 0; gx < cells; gx++) {
      const cx = (gx + 0.5) * s;
      const cy = (gy + 0.5) * s;
      const rad = s * 0.482;
      const cut = s * 0.21; // leaves crisp corner space for diamond star inlays

      const alt = ((gx + gy) & 1) === 0;
      const toneShift = (rng() - 0.5) * 8;

      // Venetian cream marble octagon
      traceOct(m, cx, cy, rad, cut);
      const mg = m.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
      if (alt) {
        mg.addColorStop(0, `rgb(${Math.round(244 + toneShift)},${Math.round(239 + toneShift)},${Math.round(227 + toneShift)})`);
        mg.addColorStop(1, `rgb(${Math.round(232 + toneShift)},${Math.round(224 + toneShift)},${Math.round(208 + toneShift)})`);
      } else {
        mg.addColorStop(0, `rgb(${Math.round(236 + toneShift)},${Math.round(232 + toneShift)},${Math.round(220 + toneShift)})`);
        mg.addColorStop(1, `rgb(${Math.round(223 + toneShift)},${Math.round(218 + toneShift)},${Math.round(204 + toneShift)})`);
      }
      m.fillStyle = mg;
      m.fill();

      // Soft celadon-cream stone veining inside octagon
      m.save();
      traceOct(m, cx, cy, rad - 2, cut - 1);
      m.clip();
      for (let v = 0; v < 4; v++) {
        m.beginPath();
        const vx = cx - rad + rng() * rad * 2;
        const vy = cy - rad + rng() * rad * 2;
        m.moveTo(vx, vy);
        m.quadraticCurveTo(cx + (rng() - 0.5) * 48, cy + (rng() - 0.5) * 48, vx + 45, vy + 28);
        m.strokeStyle = 'rgba(138, 160, 146, 0.16)';
        m.lineWidth = 1.6 + rng() * 1.8;
        m.stroke();
      }
      m.restore();

      // Delicate inner sage-celadon border band + antique-gold octagon inlay
      traceOct(m, cx, cy, rad * 0.84, cut * 0.84);
      m.strokeStyle = 'rgba(130, 160, 144, 0.58)';
      m.lineWidth = 3.2;
      m.stroke();

      traceOct(m, cx, cy, rad * 0.72, cut * 0.72);
      m.strokeStyle = 'rgba(202, 168, 92, 0.62)';
      m.lineWidth = 1.6;
      m.stroke();

      // Subtle central celadon floral quatrefoil accent inside each marble slab
      m.fillStyle = 'rgba(154, 180, 166, 0.28)';
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) * 0.5;
        m.beginPath();
        m.ellipse(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11, 8, 4, a, 0, TAU);
        m.fill();
      }
      m.fillStyle = '#c8a350';
      m.beginPath();
      m.arc(cx, cy, 3.2, 0, TAU);
      m.fill();

      // Roughness octagon: glossy Venetian stone with matte celadon band contrast
      traceOct(r, cx, cy, rad, cut);
      const rv = Math.round(58 + rng() * 16);
      r.fillStyle = `rgb(${rv},${rv},${rv})`;
      r.fill();
      traceOct(r, cx, cy, rad * 0.84, cut * 0.84);
      r.strokeStyle = 'rgb(112,112,112)';
      r.lineWidth = 3.6;
      r.stroke();
    }
  }

  // Soft sage-celadon & antique-gold 8-point star mosaic cabochons at every intersection (wrapped!)
  const dRad = s * 0.27;
  for (let gy = 0; gy <= cells; gy++) {
    for (let gx = 0; gx <= cells; gx++) {
      const ix = gx * s;
      const iy = gy * s;

      // Celadon diamond stone tile
      const traceDia = (ctx, d) => {
        ctx.beginPath();
        ctx.moveTo(ix, iy - d);
        ctx.lineTo(ix + d, iy);
        ctx.lineTo(ix, iy + d);
        ctx.lineTo(ix - d, iy);
        ctx.closePath();
      };
      traceDia(m, dRad);
      const cg = m.createLinearGradient(ix - dRad, iy - dRad, ix + dRad, iy + dRad);
      cg.addColorStop(0, '#8fb09e');
      cg.addColorStop(0.5, '#6c8f7d');
      cg.addColorStop(1, '#537364');
      m.fillStyle = cg;
      m.fill();
      m.strokeStyle = '#d4af5c';
      m.lineWidth = 2;
      m.stroke();

      // 8-point antique-gold compass star inlaid in the celadon diamond
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const len = (i & 1) ? dRad * 0.44 : dRad * 0.74;
        m.fillStyle = (i & 1) ? '#c29842' : '#f1d68a';
        m.beginPath();
        m.moveTo(ix + Math.cos(a) * len, iy + Math.sin(a) * len);
        m.lineTo(ix + Math.cos(a + 0.38) * 5.2, iy + Math.sin(a + 0.38) * 5.2);
        m.lineTo(ix, iy);
        m.lineTo(ix + Math.cos(a - 0.38) * 5.2, iy + Math.sin(a - 0.38) * 5.2);
        m.closePath();
        m.fill();
      }
      m.fillStyle = '#f8f2e4';
      m.beginPath();
      m.arc(ix, iy, 3.2, 0, TAU);
      m.fill();

      // Specular roughness contrast on celadon & gleaming gold star
      traceDia(r, dRad);
      r.fillStyle = 'rgb(88,88,88)';
      r.fill();
      r.fillStyle = 'rgb(54,54,54)';
      r.beginPath();
      r.arc(ix, iy, dRad * 0.52, 0, TAU);
      r.fill();
    }
  }

  overlayPattern(m, noiseCanvas, W, H, 0.06, 'overlay');
  overlayPattern(r, noiseCanvas, W, H, 0.08, 'overlay');

  return {
    orangerieFloorMap: finalizeCanvasTex(mapS.canvas, { srgb: true }),
    orangerieFloorRough: finalizeCanvasTex(rghS.canvas, { srgb: false }),
  };
}

// ============================================================================
// 9. SALON: FRENCH WALNUT HERRINGBONE PARQUET (512x512, tiled: Map, Rough, Bump)
// ============================================================================
function buildParquetSet(noiseCanvas) {
  const W = 512;
  const H = 512;
  const mapS = createCanvasSurface(W, H);
  const rghS = createCanvasSurface(W, H);
  const bmpS = createCanvasSurface(W, H);
  const m = mapS.ctx;
  const r = rghS.ctx;
  const b = bmpS.ctx;

  // Deep recessed walnut plank V-groove joints
  m.fillStyle = '#25140a';
  m.fillRect(0, 0, W, H);
  r.fillStyle = 'rgb(228,228,228)';
  r.fillRect(0, 0, W, H);
  b.fillStyle = 'rgb(58,58,58)';
  b.fillRect(0, 0, W, H);

  // Exact mathematically seamless 45-degree herringbone lattice:
  // L = 4 (plank aspect 1:4), S = 16px => horizontal period = 2*L*S = 128px (4 chevrons across 512px),
  // vertical period = 2*S = 32px (16 chevron rows across 512px). Zero seams on all 4 edges!
  const L = 4;
  const S = 16;
  const SQRT2 = Math.SQRT2;
  const plankW = S * SQRT2;
  const plankL = L * S * SQRT2;

  const walnutPalette = [
    [94, 56, 31],
    [108, 66, 37],
    [120, 75, 43],
    [82, 47, 25],
    [130, 82, 48],
    [100, 60, 34],
  ];

  // Draw one rotated walnut plank at lattice start (u0, v0) with direction dir (0 = +u, 1 = +v)
  const drawPlank = (u0, v0, dir, modM, modK) => {
    // Periodic hash guarantees wrapped copies across x=0/512 & y=0/512 have identical color & grain!
    const seed = 5501 + ((modM * 73 + modK * 19 + dir * 997) & 0xffff);
    const pr = mulberry32(seed);
    const col = walnutPalette[Math.floor(pr() * walnutPalette.length)];
    const tint = (pr() - 0.5) * 14;
    const rC = clamp(Math.round(col[0] + tint), 54, 152);
    const gC = clamp(Math.round(col[1] + tint * 0.72), 30, 102);
    const bC = clamp(Math.round(col[2] + tint * 0.5), 16, 66);
    const roughBase = Math.round(78 + pr() * 28); // Satin varnished walnut (~0.30..0.41)
    const bumpBase = Math.round(206 + (pr() - 0.5) * 18);

    // Center of plank in lattice space
    const uc = u0 + (dir === 0 ? L * 0.5 : 0.5);
    const vc = v0 + (dir === 0 ? 0.5 : L * 0.5);
    const cx = (uc - vc) * S;
    const cy = (uc + vc) * S;
    const angle = dir === 0 ? Math.PI * 0.25 : Math.PI * 0.75;

    // Quick visibility cull
    if (cx < -plankL || cx > W + plankL || cy < -plankL || cy > H + plankL) return;

    const hw = plankL * 0.5 - 1.1;
    const hh = plankW * 0.5 - 1.1;

    // Pre-generate plank grain streaks once for all 3 maps
    const streaks = [];
    const streakCount = 7 + Math.floor(pr() * 5);
    for (let i = 0; i < streakCount; i++) {
      streaks.push({
        y: (pr() - 0.5) * (hh * 1.75),
        amp: (pr() - 0.5) * 3.5,
        lw: 0.7 + pr() * 1.8,
        dark: pr() > 0.32,
        a: 0.14 + pr() * 0.22,
      });
    }

    // ---- Albedo plank ----
    m.save();
    m.translate(cx, cy);
    m.rotate(angle);
    const pg = m.createLinearGradient(-hw, 0, hw, 0);
    pg.addColorStop(0, `rgb(${clamp(rC - 9, 0, 255)},${clamp(gC - 6, 0, 255)},${clamp(bC - 4, 0, 255)})`);
    pg.addColorStop(0.5, `rgb(${rC},${gC},${bC})`);
    pg.addColorStop(1, `rgb(${clamp(rC + 8, 0, 255)},${clamp(gC + 5, 0, 255)},${clamp(bC + 4, 0, 255)})`);
    m.fillStyle = pg;
    m.fillRect(-hw, -hh, hw * 2, hh * 2);

    // Longitudinal walnut grain fibers
    m.beginPath();
    m.rect(-hw, -hh, hw * 2, hh * 2);
    m.clip();
    for (let i = 0; i < streaks.length; i++) {
      const st = streaks[i];
      m.strokeStyle = st.dark
        ? `rgba(38, 19, 8, ${st.a})`
        : `rgba(168, 118, 72, ${st.a * 0.75})`;
      m.lineWidth = st.lw;
      m.beginPath();
      m.moveTo(-hw, st.y);
      m.quadraticCurveTo(0, st.y + st.amp, hw, st.y - st.amp * 0.4);
      m.stroke();
    }

    // Subtle satin bevel edge highlight
    m.strokeStyle = 'rgba(218, 168, 116, 0.24)';
    m.lineWidth = 1.0;
    m.strokeRect(-hw + 0.5, -hh + 0.5, hw * 2 - 1, hh * 2 - 1);
    m.restore();

    // ---- Roughness plank ----
    r.save();
    r.translate(cx, cy);
    r.rotate(angle);
    r.fillStyle = `rgb(${roughBase},${roughBase},${roughBase})`;
    r.fillRect(-hw, -hh, hw * 2, hh * 2);
    for (let i = 0; i < streaks.length; i++) {
      const st = streaks[i];
      const sr = clamp(roughBase + (st.dark ? 18 : -10), 56, 140);
      r.strokeStyle = `rgba(${sr},${sr},${sr},0.55)`;
      r.lineWidth = st.lw;
      r.beginPath();
      r.moveTo(-hw, st.y);
      r.quadraticCurveTo(0, st.y + st.amp, hw, st.y - st.amp * 0.4);
      r.stroke();
    }
    r.restore();

    // ---- Bump plank ----
    b.save();
    b.translate(cx, cy);
    b.rotate(angle);
    b.fillStyle = 'rgb(142,142,142)';
    b.fillRect(-hw, -hh, hw * 2, hh * 2);
    b.fillStyle = `rgb(${bumpBase},${bumpBase},${bumpBase})`;
    b.fillRect(-hw + 1.4, -hh + 1.4, hw * 2 - 2.8, hh * 2 - 2.8);
    for (let i = 0; i < streaks.length; i++) {
      const st = streaks[i];
      const sb = clamp(bumpBase + (st.dark ? -16 : 8), 165, 238);
      b.strokeStyle = `rgba(${sb},${sb},${sb},0.55)`;
      b.lineWidth = st.lw * 0.85;
      b.beginPath();
      b.moveTo(-hw + 1.5, st.y);
      b.quadraticCurveTo(0, st.y + st.amp, hw - 1.5, st.y - st.amp * 0.4);
      b.stroke();
    }
    b.restore();
  };

  // Sweep sufficient (m, k) range to cover the entire 512x512 square with zero edge holes
  for (let mIdx = -3; mIdx <= 8; mIdx++) {
    const modM = ((mIdx % 4) + 4) % 4;
    // Center k range so cy = (2k + 2*L*mIdx)*S spans [-64, 576]
    const kMin = -L * mIdx - 6;
    const kMax = -L * mIdx + 22;
    for (let k = kMin; k <= kMax; k++) {
      // Shift by (mIdx -> mIdx+1, k -> k-L) shifts X by 128px and Y by 0!
      // So k_eff = (k + L*mIdx) mod 16 is invariant under horizontal 128px wrap & vertical 512px wrap!
      const modK = (((k + L * mIdx) % 16) + 16) % 16;
      const baseU = k + 2 * L * mIdx;
      drawPlank(baseU, k, 0, modM, modK);     // H plank: [baseU, baseU+L) x [k, k+1)
      drawPlank(baseU, k + 1, 1, modM, modK); // V plank: [baseU, baseU+1) x [k+1, k+1+L)
    }
  }

  overlayPattern(m, noiseCanvas, W, H, 0.05, 'overlay');
  overlayPattern(r, noiseCanvas, W, H, 0.08, 'overlay');

  return {
    parquetMap: finalizeCanvasTex(mapS.canvas, { srgb: true }),
    parquetRough: finalizeCanvasTex(rghS.canvas, { srgb: false }),
    parquetBump: finalizeCanvasTex(bmpS.canvas, { srgb: false }),
  };
}

// ============================================================================
// 10. SALON: PALACE PERSIAN CARPET (512x512, non-repeating: Map, Bump)
// ============================================================================
function buildPersianRugSet(weaveCanvas) {
  const W = 512;
  const H = 512;
  const mapS = createCanvasSurface(W, H);
  const bmpS = createCanvasSurface(W, H);
  const m = mapS.ctx;
  const b = bmpS.ctx;
  const cx = W * 0.5;
  const cy = H * 0.5;

  // Background under fringe ends
  m.fillStyle = '#3a1418';
  m.fillRect(0, 0, W, H);
  b.fillStyle = 'rgb(88,88,88)';
  b.fillRect(0, 0, W, H);

  // Fine woven cream-ivory fringe strands along top (0..14) and bottom (498..512)
  for (let x = 4; x < W - 4; x += 3) {
    const shade = (x % 6 === 0) ? '#efe3c6' : '#d7c6a0';
    m.fillStyle = shade;
    m.fillRect(x, 0, 1.8, 14);
    m.fillRect(x, H - 14, 1.8, 14);
    b.fillStyle = (x % 6 === 0) ? 'rgb(198,198,198)' : 'rgb(154,154,154)';
    b.fillRect(x, 0, 1.8, 14);
    b.fillRect(x, H - 14, 1.8, 14);
  }

  // Main carpet body bounds (inset 14px top/bottom for fringe, 8px sides for selvedge)
  const rx = 8;
  const ry = 14;
  const rw = W - 16;
  const rh = H - 28;

  // Outer crimson selvedge + champagne-gold guard border
  m.fillStyle = '#6c1320';
  m.fillRect(rx, ry, rw, rh);
  b.fillStyle = 'rgb(148,148,148)';
  b.fillRect(rx, ry, rw, rh);

  // Outer ivory & gold guard stripe
  m.strokeStyle = '#e7d7b4';
  m.lineWidth = 10;
  m.strokeRect(rx + 10, ry + 10, rw - 20, rh - 20);
  m.strokeStyle = '#c4963f';
  m.lineWidth = 2;
  m.strokeRect(rx + 5, ry + 5, rw - 10, rh - 10);

  // Wide midnight-indigo main floral border band
  m.fillStyle = '#15233e';
  m.fillRect(rx + 18, ry + 18, rw - 36, rh - 36);
  b.strokeStyle = 'rgb(188,188,188)';
  b.lineWidth = 34;
  b.strokeRect(rx + 36, ry + 36, rw - 72, rh - 72);

  // Inner ivory guard stripe
  m.fillStyle = '#e7d7b4';
  m.fillRect(rx + 60, ry + 60, rw - 120, rh - 120);
  m.strokeStyle = '#c99b44';
  m.lineWidth = 2.5;
  m.strokeRect(rx + 60, ry + 60, rw - 120, rh - 120);
  m.strokeRect(rx + 72, ry + 72, rw - 144, rh - 144);

  // Main antique crimson carpet field with subtle woven abrash warmth
  const fx = rx + 74;
  const fy = ry + 74;
  const fw = rw - 148;
  const fh = rh - 148;
  const fieldG = m.createRadialGradient(cx, cy, 18, cx, cy, fw * 0.72);
  fieldG.addColorStop(0, '#961e2c');
  fieldG.addColorStop(0.55, '#7a1522');
  fieldG.addColorStop(1, '#5d0e19');
  m.fillStyle = fieldG;
  m.fillRect(fx, fy, fw, fh);

  // Helper: stylized Persian lotus palmette rosette
  const drawPalmette = (ctx, x, y, sc, isBump) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      ctx.fillStyle = isBump
        ? 'rgb(220,220,220)'
        : (i % 2 === 0 ? '#d8aa4f' : '#a82230');
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 8, Math.sin(a) * 8, 5.5, 2.8, a, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = isBump ? 'rgb(242,242,242)' : '#f2e4c4';
    ctx.beginPath();
    ctx.arc(0, 0, 3.8, 0, TAU);
    ctx.fill();
    ctx.restore();
  };

  // Populate main midnight-indigo border with alternating palmettes & curling gold vines
  for (let i = 0; i < 12; i++) {
    const px = rx + 44 + (i / 11) * (rw - 88);
    drawPalmette(m, px, ry + 39, 1.05, false);
    drawPalmette(m, px, ry + rh - 39, 1.05, false);
    drawPalmette(b, px, ry + 39, 1.05, true);
    drawPalmette(b, px, ry + rh - 39, 1.05, true);
  }
  for (let i = 1; i < 10; i++) {
    const py = ry + 44 + (i / 10) * (rh - 88);
    drawPalmette(m, rx + 39, py, 1.05, false);
    drawPalmette(m, rx + rw - 39, py, 1.05, false);
    drawPalmette(b, rx + 39, py, 1.05, true);
    drawPalmette(b, rx + rw - 39, py, 1.05, true);
  }

  // Delicate diamond chain on inner ivory guard band
  for (let i = 0; i < 20; i++) {
    const t = i / 19;
    const gx = rx + 66 + t * (rw - 132);
    const gy = ry + 66 + t * (rh - 132);
    m.fillStyle = (i & 1) ? '#881926' : '#1b3158';
    m.fillRect(gx - 2, ry + 64, 4, 4);
    m.fillRect(gx - 2, ry + rh - 68, 4, 4);
    m.fillRect(rx + 64, gy - 2, 4, 4);
    m.fillRect(rx + rw - 68, gy - 2, 4, 4);
  }

  // Symmetrical all-over floral arabesque lattice inside crimson field
  m.save();
  m.beginPath();
  m.rect(fx, fy, fw, fh);
  m.clip();
  m.strokeStyle = 'rgba(222, 184, 108, 0.34)';
  m.lineWidth = 1.5;
  for (let y = fy + 24; y < fy + fh; y += 44) {
    for (let x = fx + 24; x < fx + fw; x += 44) {
      m.beginPath();
      m.moveTo(x, y - 16);
      m.quadraticCurveTo(x + 12, y - 4, x + 16, y);
      m.quadraticCurveTo(x + 12, y + 4, x, y + 16);
      m.quadraticCurveTo(x - 12, y + 4, x - 16, y);
      m.quadraticCurveTo(x - 12, y - 4, x, y - 16);
      m.stroke();
      m.fillStyle = 'rgba(238, 214, 156, 0.42)';
      m.beginPath();
      m.arc(x, y, 2.5, 0, TAU);
      m.fill();
    }
  }

  // 4 scalloped midnight-indigo & champagne-gold corner spandrels
  const spCorners = [
    [fx, fy, 1, 1],
    [fx + fw, fy, -1, 1],
    [fx, fy + fh, 1, -1],
    [fx + fw, fy + fh, -1, -1],
  ];
  for (const [sx, sy, dx, dy] of spCorners) {
    const drawSpandrel = (ctx, isBump) => {
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + dx * 82, sy);
      ctx.bezierCurveTo(sx + dx * 66, sy + dy * 42, sx + dx * 42, sy + dy * 66, sx, sy + dy * 82);
      ctx.closePath();
      ctx.fillStyle = isBump ? 'rgb(196,196,196)' : '#172644';
      ctx.fill();
      ctx.strokeStyle = isBump ? 'rgb(232,232,232)' : '#e2bc68';
      ctx.lineWidth = 3;
      ctx.stroke();
    };
    drawSpandrel(m, false);
    drawSpandrel(b, true);
    drawPalmette(m, sx + dx * 28, sy + dy * 28, 1.15, false);
    drawPalmette(b, sx + dx * 28, sy + dy * 28, 1.15, true);
  }
  m.restore();

  // Grand concentric lobed central floral medallion + vertical/horizontal finial pendants
  const drawLobedMedallion = (ctx, rxM, ryM, lobes, fill, stroke, lw) => {
    ctx.beginPath();
    const steps = lobes * 8;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * TAU;
      const mod = 1 + 0.085 * Math.cos(a * lobes);
      const px = cx + Math.cos(a) * rxM * mod;
      const py = cy + Math.sin(a) * ryM * mod;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
  };

  // Top & bottom medallion pendants
  for (const dir of [-1, 1]) {
    const py = cy + dir * 116;
    m.fillStyle = '#182848';
    m.beginPath();
    m.moveTo(cx, py + dir * 24);
    m.quadraticCurveTo(cx + 22, py, cx, py - dir * 22);
    m.quadraticCurveTo(cx - 22, py, cx, py + dir * 24);
    m.fill();
    m.strokeStyle = '#e5c16c';
    m.lineWidth = 2.2;
    m.stroke();
    drawPalmette(m, cx, py, 0.85, false);
    drawPalmette(b, cx, py, 0.85, true);
  }

  // Concentric medallion rings (albedo & bump)
  drawLobedMedallion(m, 92, 98, 16, '#172644', '#e8c570', 3.4);
  drawLobedMedallion(b, 92, 98, 16, 'rgb(198,198,198)', 'rgb(240,240,240)', 3.4);

  drawLobedMedallion(m, 68, 72, 12, '#efe1c2', '#c8983e', 2.4);
  drawLobedMedallion(b, 68, 72, 12, 'rgb(214,214,214)', 'rgb(236,236,236)', 2.4);

  drawLobedMedallion(m, 44, 46, 8, '#851826', '#f2d88e', 2.2);
  drawLobedMedallion(b, 44, 46, 8, 'rgb(228,228,228)', 'rgb(248,248,248)', 2.2);

  // Floral ring inside indigo medallion band
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    drawPalmette(m, cx + Math.cos(a) * 80, cy + Math.sin(a) * 85, 0.62, false);
  }
  // Golden starburst rosette at medallion heart
  drawPalmette(m, cx, cy, 1.9, false);
  drawPalmette(b, cx, cy, 1.9, true);

  // Fine woven wool pile knot grain
  overlayPattern(m, weaveCanvas, W, H, 0.22, 'overlay');
  overlayPattern(b, weaveCanvas, W, H, 0.34, 'overlay');

  const opts = { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping };
  return {
    persianRugMap: finalizeCanvasTex(mapS.canvas, { ...opts, srgb: true }),
    persianRugBump: finalizeCanvasTex(bmpS.canvas, { ...opts, srgb: false }),
  };
}

// ============================================================================
// 11. SALON: MOONLIT ALPINE CHATEAU OIL PAINTING (512x384, non-repeating: Map)
// ============================================================================
function buildAlpinePaintingMap(weaveCanvas, noiseCanvas) {
  const W = 512;
  const H = 384;
  const surf = createCanvasSurface(W, H);
  const ctx = surf.ctx;
  const rng = mulberry32(6617);

  // Helper: painterly oil dab stroke
  const oilDab = (x, y, rx, ry, ang, color) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  };

  // 1. Deep Romantic nocturnal Alpine sky (Prussian blue -> twilight teal -> icy moonlit mist)
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.64);
  sky.addColorStop(0, '#061124');
  sky.addColorStop(0.32, '#0c203d');
  sky.addColorStop(0.68, '#173758');
  sky.addColorStop(1, '#2d5776');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Soft painterly night clouds catching moonlight
  for (let i = 0; i < 64; i++) {
    const x = rng() * W;
    const y = 14 + rng() * 170;
    const rx = 20 + rng() * 58;
    const ry = 4 + rng() * 11;
    const nearMoon = Math.max(0, 1 - Math.hypot(x - 106, y - 64) / 160);
    const col = nearMoon > 0.35
      ? `rgba(156, 196, 224, ${0.06 + nearMoon * 0.09})`
      : (i % 3 === 0 ? 'rgba(56, 98, 136, 0.10)' : 'rgba(10, 22, 46, 0.16)');
    oilDab(x, y, rx, ry, (rng() - 0.5) * 0.22, col);
  }

  // 2. Shimmering emerald-gold aurora curtains painted in luminous feathered vertical oil strokes
  ctx.save();
  const drawAuroraRibbon = (yBase, amp, freq, phase, colLow, colMid, colTop, height) => {
    for (let x = 18; x < W - 14; x += 3) {
      const t = (x - 18) / (W - 32);
      const env = Math.pow(Math.sin(t * Math.PI), 0.75);
      const y0 = yBase + Math.sin(t * freq + phase) * amp + Math.cos(t * freq * 2.1 - phase) * (amp * 0.36);
      const wave = 0.55 + 0.45 * Math.sin(t * 14.0 + phase * 1.3);
      const hCur = height * (0.45 + 0.55 * wave) * env;
      if (hCur < 10) continue;
      const g = ctx.createLinearGradient(x, y0 + 12, x - 6, y0 - hCur);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.18, colLow);
      g.addColorStop(0.52, colMid);
      g.addColorStop(1, colTop);
      ctx.fillStyle = g;
      ctx.fillRect(x, y0 - hCur, 4.2, hCur + 12);
    }
  };
  drawAuroraRibbon(116, 24, 5.1, 0.5, 'rgba(64, 232, 174, 0.28)', 'rgba(240, 214, 118, 0.18)', 'rgba(42, 138, 172, 0)', 94);
  drawAuroraRibbon(88, 17, 6.2, 2.2, 'rgba(116, 246, 196, 0.23)', 'rgba(250, 228, 146, 0.15)', 'rgba(112, 92, 188, 0)', 72);
  ctx.restore();

  // 3. Luminous moon with layered misty corona & starry Alpine sky
  const mx = 104;
  const my = 62;
  const moonHalo = ctx.createRadialGradient(mx, my, 7, mx, my, 92);
  moonHalo.addColorStop(0, 'rgba(255, 250, 228, 0.94)');
  moonHalo.addColorStop(0.16, 'rgba(222, 238, 252, 0.46)');
  moonHalo.addColorStop(0.45, 'rgba(130, 178, 216, 0.16)');
  moonHalo.addColorStop(1, 'rgba(32, 68, 108, 0)');
  ctx.fillStyle = moonHalo;
  ctx.beginPath();
  ctx.arc(mx, my, 92, 0, TAU);
  ctx.fill();

  ctx.fillStyle = '#fff9e6';
  ctx.beginPath();
  ctx.arc(mx, my, 12.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(188, 198, 210, 0.30)';
  ctx.beginPath();
  ctx.arc(mx + 3, my - 2, 4.5, 0, TAU);
  ctx.arc(mx - 3.5, my + 2.8, 3.2, 0, TAU);
  ctx.fill();

  for (let i = 0; i < 96; i++) {
    const sx = rng() * W;
    const sy = 6 + rng() * 148;
    if (Math.hypot(sx - mx, sy - my) < 26) continue;
    const rad = rng() > 0.9 ? 1.5 : 0.65 + rng() * 0.65;
    ctx.fillStyle = rng() > 0.74 ? 'rgba(255, 244, 212, 0.88)' : 'rgba(214, 236, 255, 0.72)';
    ctx.beginPath();
    ctx.arc(sx, sy, rad, 0, TAU);
    ctx.fill();
  }

  // 4. Majestic multi-layered Alpine snow peaks with sculpted painterly rock & ice facets
  const drawMountainRange = (peaks, baseY, snowLit, snowMid, rockDark) => {
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    for (let i = 0; i < peaks.length; i++) ctx.lineTo(peaks[i][0], peaks[i][1]);
    ctx.lineTo(W, baseY);
    ctx.closePath();
    const mg = ctx.createLinearGradient(0, baseY - 125, 0, baseY);
    mg.addColorStop(0, snowMid);
    mg.addColorStop(0.55, rockDark);
    mg.addColorStop(1, '#10233a');
    ctx.fillStyle = mg;
    ctx.fill();

    // Sculpted jagged snow faces & shadowed crag ribs
    for (let i = 1; i < peaks.length - 1; i++) {
      const [px, py] = peaks[i];
      const [lx, ly] = peaks[i - 1];
      const [rx, ry] = peaks[i + 1];
      if (py < ly && py < ry) {
        // Moonlit left snow apron (irregular alpine snow gully)
        ctx.fillStyle = snowLit;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(lx + (px - lx) * 0.16, ly + (baseY - ly) * 0.36);
        ctx.lineTo(px - 22, py + (baseY - py) * 0.56);
        ctx.lineTo(px - 6, py + (baseY - py) * 0.44);
        ctx.lineTo(px - 10, py + (baseY - py) * 0.72);
        ctx.closePath();
        ctx.fill();

        // Deep blue-slate shadowed eastern massif
        ctx.fillStyle = rockDark;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - 5, py + (baseY - py) * 0.72);
        ctx.lineTo(rx - (rx - px) * 0.1, ry + (baseY - ry) * 0.45);
        ctx.closePath();
        ctx.fill();

        // Painterly rock-rib dabs along ridge
        for (let k = 0; k < 5; k++) {
          const f = 0.18 + k * 0.14;
          oilDab(px + f * 24, py + f * (baseY - py) * 0.55, 8 - k, 2.2, 0.7, 'rgba(130, 168, 204, 0.18)');
        }
      }
    }
  };

  drawMountainRange(
    [[0, 214], [48, 148], [98, 174], [168, 106], [224, 158], [282, 118], [344, 162], [418, 108], [472, 156], [512, 134]],
    244,
    'rgba(186, 214, 236, 0.72)',
    'rgba(96, 134, 168, 0.86)',
    'rgba(24, 48, 78, 0.92)'
  );
  drawMountainRange(
    [[0, 224], [76, 164], [148, 202], [210, 172], [278, 212], [374, 158], [448, 194], [512, 166]],
    250,
    'rgba(212, 230, 246, 0.78)',
    'rgba(104, 138, 168, 0.88)',
    'rgba(18, 38, 66, 0.94)'
  );

  // Atmospheric silver-blue mountain valley mist
  const mist = ctx.createLinearGradient(0, 186, 0, 246);
  mist.addColorStop(0, 'rgba(148, 196, 220, 0)');
  mist.addColorStop(0.48, 'rgba(166, 210, 232, 0.28)');
  mist.addColorStop(1, 'rgba(64, 118, 148, 0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 186, W, 60);

  // 5. Frozen turquoise-sapphire Alpine lake with painterly mirrored reflections (y = 234..384)
  const lake = ctx.createLinearGradient(0, 234, 0, H);
  lake.addColorStop(0, '#133d54');
  lake.addColorStop(0.24, '#1b576d');
  lake.addColorStop(0.58, '#14445a');
  lake.addColorStop(1, '#091f32');
  ctx.fillStyle = lake;
  ctx.fillRect(0, 234, W, H - 234);

  // Inverted shadowy mountain & chateau silhouette mirrored in the frozen lake!
  ctx.save();
  ctx.globalAlpha = 0.34;
  ctx.fillStyle = '#0a1f34';
  ctx.beginPath();
  ctx.moveTo(188, 238);
  ctx.lineTo(256, 294);
  ctx.lineTo(298, 282);
  ctx.lineTo(328, 322);
  ctx.lineTo(366, 288);
  ctx.lineTo(418, 238);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Emerald-gold aurora reflection sweep on turquoise ice
  const aurRefl = ctx.createLinearGradient(110, 240, 390, 336);
  aurRefl.addColorStop(0, 'rgba(66, 220, 174, 0.18)');
  aurRefl.addColorStop(0.48, 'rgba(206, 216, 134, 0.15)');
  aurRefl.addColorStop(1, 'rgba(54, 176, 168, 0.08)');
  ctx.fillStyle = aurRefl;
  ctx.fillRect(46, 240, 415, 98);

  // Wind-swept frosted snow drifts & crisp hairline ice fractures on the frozen lake
  for (let i = 0; i < 22; i++) {
    const ix = 70 + rng() * 370;
    const iy = 248 + rng() * 116;
    oilDab(ix, iy, 18 + rng() * 34, 1.5 + rng() * 2.5, (rng() - 0.5) * 0.08, 'rgba(186, 224, 240, 0.10)');
  }
  // Shimmering silvery moon reflection strokes below moon
  for (let i = 0; i < 26; i++) {
    const ry = 242 + i * 4.2;
    const rw = 9 + i * 1.5 + rng() * 14;
    ctx.fillStyle = `rgba(226, 242, 255, ${0.34 - i * 0.011})`;
    ctx.fillRect(mx - rw * 0.5 + (rng() - 0.5) * 12, ry, rw, 1.8);
  }

  // 6. Rocky snow-draped lakeside promontory, arched stone bridge & Fairytale Alpine Chateau
  ctx.fillStyle = '#1e3048';
  ctx.beginPath();
  ctx.moveTo(156, 242);
  ctx.quadraticCurveTo(198, 206, 254, 198);
  ctx.lineTo(362, 202);
  ctx.quadraticCurveTo(408, 212, 434, 242);
  ctx.closePath();
  ctx.fill();

  // Moonlit snow blanket over promontory rock ledges
  ctx.fillStyle = '#cfe0f0';
  ctx.beginPath();
  ctx.moveTo(170, 236);
  ctx.quadraticCurveTo(212, 204, 260, 197);
  ctx.lineTo(356, 200);
  ctx.quadraticCurveTo(392, 210, 416, 234);
  ctx.quadraticCurveTo(340, 220, 286, 226);
  ctx.quadraticCurveTo(234, 218, 170, 236);
  ctx.closePath();
  ctx.fill();

  // Stone arched bridge leading toward the chateau gate (x = 178..228)
  ctx.fillStyle = '#8b8f99';
  ctx.fillRect(176, 210, 52, 16);
  ctx.fillStyle = '#d8e4f0';
  ctx.fillRect(176, 208, 52, 3);
  ctx.fillStyle = '#132a42';
  for (let a = 0; a < 3; a++) {
    ctx.beginPath();
    ctx.arc(186 + a * 16, 226, 5.5, Math.PI, TAU);
    ctx.fill();
  }

  // ---- FAIRYTALE CHATEAU (layered medieval-romantic masonry + snow-dusted turrets) ----
  const glowWindows = [];
  const drawStoneMass = (x, y, w, h, cLit, cMid, cShad) => {
    const wg = ctx.createLinearGradient(x, y, x + w, y + h * 0.2);
    wg.addColorStop(0, cLit);
    wg.addColorStop(0.55, cMid);
    wg.addColorStop(1, cShad);
    ctx.fillStyle = wg;
    ctx.fillRect(x, y, w, h);
    // Painterly subtle stone masonry horizontal bands
    ctx.fillStyle = 'rgba(42, 52, 72, 0.14)';
    for (let sy = y + 6; sy < y + h - 3; sy += 7) {
      ctx.fillRect(x, sy, w, 1);
    }
  };
  const drawSpire = (cxS, baseY, halfW, hSpire) => {
    ctx.fillStyle = '#182844';
    ctx.beginPath();
    ctx.moveTo(cxS - halfW, baseY);
    ctx.lineTo(cxS, baseY - hSpire);
    ctx.lineTo(cxS + halfW, baseY);
    ctx.closePath();
    ctx.fill();
    // Moonlit snow slope on left half of spire
    ctx.fillStyle = '#d7e6f5';
    ctx.beginPath();
    ctx.moveTo(cxS - halfW, baseY);
    ctx.lineTo(cxS, baseY - hSpire);
    ctx.lineTo(cxS - halfW * 0.08, baseY);
    ctx.closePath();
    ctx.fill();
    // Golden finial needle
    ctx.strokeStyle = '#f2cf78';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cxS, baseY - hSpire);
    ctx.lineTo(cxS, baseY - hSpire - 6);
    ctx.stroke();
  };
  const drawWin = (wx, wy, ww, wh) => {
    const cxW = wx + ww * 0.5;
    const cyW = wy + wh * 0.5;
    glowWindows.push([cxW, cyW]);
    const wg = ctx.createRadialGradient(cxW, cyW, 1, cxW, cyW, ww * 2.8);
    wg.addColorStop(0, 'rgba(255, 206, 108, 0.62)');
    wg.addColorStop(0.5, 'rgba(255, 168, 66, 0.20)');
    wg.addColorStop(1, 'rgba(255, 145, 50, 0)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.arc(cxW, cyW, ww * 2.8, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#ffe394';
    ctx.beginPath();
    ctx.arc(cxW, wy + ww * 0.5, ww * 0.5, Math.PI, TAU);
    ctx.lineTo(wx + ww, wy + wh);
    ctx.lineTo(wx, wy + wh);
    ctx.closePath();
    ctx.fill();
  };

  // West gatehouse wing
  drawStoneMass(222, 174, 44, 34, '#c2c0bc', '#9ea2ac', '#646e82');
  drawSpire(232, 174, 10.5, 28);
  // Central Palas Grand Hall
  drawStoneMass(258, 152, 74, 58, '#d4cec2', '#b0b2b8', '#6b7488');
  // Steep snow-dusted Palas gable roof
  ctx.fillStyle = '#1b2c4b';
  ctx.beginPath();
  ctx.moveTo(254, 152);
  ctx.lineTo(295, 127);
  ctx.lineTo(336, 152);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d9e7f4';
  ctx.beginPath();
  ctx.moveTo(254, 152);
  ctx.lineTo(295, 127);
  ctx.lineTo(290, 152);
  ctx.closePath();
  ctx.fill();

  // Soaring fairy-tale castle towers & conical snow-dusted spires
  drawStoneMass(246, 134, 17, 76, '#d9d3c6', '#b2b4bc', '#6c768a');
  drawSpire(254.5, 134, 12, 36);

  drawStoneMass(314, 114, 22, 96, '#e0d9cc', '#b8b8bf', '#6d778c');
  drawSpire(325, 114, 14.5, 44);

  drawStoneMass(342, 146, 19, 64, '#cfc9bd', '#a3a6b0', '#606a7e');
  drawSpire(351.5, 146, 12.5, 34);

  // Glowing golden chateau windows (Palas arcade, keep, gatehouse & bridge lanterns)
  drawWin(232, 184, 4.5, 8.5);
  drawWin(244, 184, 4.5, 8.5);
  drawWin(252, 148, 5, 9);
  drawWin(268, 162, 5.5, 11);
  drawWin(280, 162, 5.5, 11);
  drawWin(292, 162, 5.5, 11);
  drawWin(304, 162, 5.5, 11);
  drawWin(275, 183, 6.5, 12);
  drawWin(291, 183, 6.5, 12);
  drawWin(322, 128, 5.5, 10.5);
  drawWin(322, 152, 5.5, 10.5);
  drawWin(322, 176, 5.5, 10.5);
  drawWin(349, 162, 5, 9.5);
  drawWin(349, 180, 5, 9.5);
  // Warm bridge lanterns
  drawWin(186, 203, 3, 4);
  drawWin(204, 203, 3, 4);

  // Warm ambient golden chateau radiance spilling gently onto snowy cliff
  const castGlow = ctx.createRadialGradient(294, 184, 12, 294, 196, 82);
  castGlow.addColorStop(0, 'rgba(255, 196, 98, 0.24)');
  castGlow.addColorStop(1, 'rgba(255, 156, 62, 0)');
  ctx.fillStyle = castGlow;
  ctx.beginPath();
  ctx.arc(294, 194, 82, 0, TAU);
  ctx.fill();

  // Shimmering broken golden oil reflections on the frozen turquoise lake directly below the chateau!
  for (let i = 0; i < glowWindows.length; i++) {
    const [wx, wy] = glowWindows[i];
    const dist = 238 - wy;
    for (let k = 0; k < 8; k++) {
      const ry = 242 + dist * 0.45 + k * 7.2 + (rng() - 0.5) * 3;
      if (ry > 352) continue;
      const rw = 5 + k * 2.3 + rng() * 10;
      ctx.fillStyle = `rgba(255, 206, 108, ${0.40 - k * 0.042})`;
      ctx.fillRect(wx - rw * 0.5 + (rng() - 0.5) * 7, ry, rw, 2.0);
    }
  }

  // 7. Painterly foreground snowbanks & organic brushstroke snow-laden Alpine pines
  const drawSnowBank = (pts) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    const sg = ctx.createLinearGradient(0, 286, 0, H);
    sg.addColorStop(0, '#c6d9ec');
    sg.addColorStop(0.42, '#6f92b2');
    sg.addColorStop(1, '#1e344e');
    ctx.fillStyle = sg;
    ctx.fill();
  };
  drawSnowBank([[0, 282], [68, 298], [134, 338], [182, H], [0, H]]);
  drawSnowBank([[W, 274], [434, 294], [368, 342], [318, H], [W, H]]);

  // Organic painterly snow-laden spruce/pine helper (soft brushstroke clusters, NOT sharp triangles!)
  const drawPainterlyPine = (px, baseY, height, maxW, seedOffset) => {
    const tr = mulberry32(8100 + seedOffset);
    // Dark winter trunk
    ctx.fillStyle = '#181412';
    ctx.fillRect(px - 2.5, baseY - height * 0.85, 5, height * 0.87);

    const layers = 11;
    for (let t = 0; t < layers; t++) {
      const f = t / (layers - 1); // 0 = base, 1 = crown
      const ty = baseY - height * (0.12 + f * 0.86);
      const span = maxW * (1 - f * 0.78) * (0.86 + tr() * 0.24);
      const boughCount = Math.max(3, Math.round(7 - f * 4));

      // Deep pine-shadow needle clusters
      for (let k = 0; k < boughCount; k++) {
        const u = (k / (boughCount - 1)) * 2 - 1; // -1..1
        const bx = px + u * span * 0.82 + (tr() - 0.5) * 4;
        const by = ty + Math.abs(u) * (8 - f * 4) + (tr() - 0.5) * 3;
        const rx = (9 + tr() * 6) * (1 - f * 0.45);
        const ry = (4.5 + tr() * 2.5) * (1 - f * 0.35);
        oilDab(bx, by + 2.5, rx, ry, u * 0.38, tr() > 0.4 ? '#0a2022' : '#122f2c');
      }

      // Soft painterly moonlit snow cushions nestled on upper pine boughs (stronger on moonlit left!)
      for (let k = 0; k < boughCount; k++) {
        const u = (k / (boughCount - 1)) * 2 - 1;
        const bx = px + u * span * 0.76 + (tr() - 0.5) * 3;
        const by = ty + Math.abs(u) * (7 - f * 4) - 1.5;
        const rx = (7.2 + tr() * 4.5) * (1 - f * 0.45);
        const ry = (2.8 + tr() * 1.8) * (1 - f * 0.35);
        const snowCol = u < 0.2 ? 'rgba(218, 234, 248, 0.86)' : 'rgba(154, 184, 212, 0.72)';
        oilDab(bx, by, rx, ry, u * 0.32, snowCol);
      }
    }
    // Delicate snow-tipped spire crown
    oilDab(px, baseY - height, 3.2, 7.5, 0, '#d8e8f6');
  };

  // Left Alpine spruce grove
  drawPainterlyPine(132, 326, 84, 24, 11);
  drawPainterlyPine(92, 348, 128, 34, 23);
  drawPainterlyPine(46, 370, 168, 42, 37);
  drawPainterlyPine(10, 386, 148, 38, 41);
  // Right Alpine spruce grove
  drawPainterlyPine(392, 328, 92, 26, 53);
  drawPainterlyPine(434, 350, 140, 36, 67);
  drawPainterlyPine(480, 376, 178, 44, 79);

  // 8. Impasto oil-painting brushstroke texture & subtle museum linen weave + warm varnish vignette
  for (let i = 0; i < 320; i++) {
    const bx = rng() * W;
    const by = rng() * H;
    const bl = 6 + rng() * 15;
    const bw = 1.3 + rng() * 2.2;
    const ang = by > 235 ? (rng() - 0.5) * 0.1 : (rng() - 0.5) * 0.65;
    oilDab(bx, by, bl * 0.5, bw * 0.5, ang, rng() > 0.48 ? 'rgba(255, 248, 232, 0.05)' : 'rgba(10, 20, 40, 0.06)');
  }

  overlayPattern(ctx, weaveCanvas, W, H, 0.13, 'overlay');
  overlayPattern(ctx, noiseCanvas, W, H, 0.08, 'overlay');

  const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.28, W * 0.5, H * 0.5, W * 0.64);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(14, 10, 8, 0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  return finalizeCanvasTex(surf.canvas, {
    srgb: true,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
  });
}

// ============================================================================
// 12. SALON: ANTIQUE LEATHER LIBRARY BOOK SPINES (512x512, tiled: Map)
// ============================================================================
function buildBookcaseSpineMap(noiseCanvas) {
  const W = 512;
  const H = 512;
  const surf = createCanvasSurface(W, H);
  const ctx = surf.ctx;
  const rng = mulberry32(7723);

  const shelves = 4;
  const shelfH = H / shelves; // 128px exact
  const plankH = 15;

  const leatherColors = [
    ['#6c1824', '#4a0d16'], // deep burgundy
    ['#561519', '#380b0e'], // oxblood
    ['#194534', '#0e2b1f'], // forest emerald
    ['#182d4f', '#0d1b33'], // royal navy
    ['#8d572c', '#5e3618'], // warm cognac tan
    ['#d8cab0', '#afa084'], // ivory parchment
    ['#3f4b2a', '#283119'], // antique olive
    ['#482818', '#2d170c'], // espresso leather
    ['#54233c', '#351325'], // deep plum
  ];
  const labelColors = ['#1b1512', '#5f131d', '#163829', '#251a14', '#7a4520'];

  for (let row = 0; row < shelves; row++) {
    const sy = row * shelfH;
    const bookBaseY = sy + shelfH - plankH;

    // Dark recessed cabinet interior behind book tops
    const backG = ctx.createLinearGradient(0, sy, 0, bookBaseY);
    backG.addColorStop(0, '#0e0805');
    backG.addColorStop(0.45, '#1d120c');
    backG.addColorStop(1, '#261810');
    ctx.fillStyle = backG;
    ctx.fillRect(0, sy, W, shelfH - plankH);

    // Pack books cleanly across 0..512 so wrap edge falls cleanly on a book boundary!
    let x = 0;
    while (x < W) {
      const rem = W - x;
      let bw = 14 + Math.floor(rng() * 17); // 14..30px
      if (rem <= 32) bw = rem;
      else if (rem - bw < 14) bw = rem - 14;

      const bh = 74 + Math.floor(rng() * 31); // 74..104px varied heights
      const by = bookBaseY - bh;
      const [cMid, cDark] = leatherColors[Math.floor(rng() * leatherColors.length)];
      const isParchment = cMid === '#d8cab0';

      // Cylindrical leather spine shading
      const sg = ctx.createLinearGradient(x, 0, x + bw, 0);
      sg.addColorStop(0, cDark);
      sg.addColorStop(0.28, cMid);
      sg.addColorStop(0.55, cMid);
      sg.addColorStop(0.88, cDark);
      sg.addColorStop(1, '#120a07');
      ctx.fillStyle = sg;
      ctx.fillRect(x, by, bw, bh);

      // Subtle highlight edge along spine shoulder
      ctx.fillStyle = isParchment ? 'rgba(255,252,244,0.34)' : 'rgba(255,236,204,0.14)';
      ctx.fillRect(x + bw * 0.22, by + 2, Math.max(2, bw * 0.18), bh - 4);

      // Gilded top page-edge cap
      ctx.fillStyle = '#cdb47a';
      ctx.fillRect(x + 1, by, bw - 2, 2.2);

      // Raised leather spine ribs & gold-leaf horizontal bands
      const bandPositions = [0.14, 0.20, 0.44, 0.78, 0.86];
      const hasBands = rng() > 0.14;
      if (hasBands) {
        for (let bi = 0; bi < bandPositions.length; bi++) {
          if (bi === 2 && rng() > 0.5) continue;
          const bandY = by + bh * bandPositions[bi];
          ctx.fillStyle = 'rgba(18, 10, 6, 0.55)';
          ctx.fillRect(x + 1, bandY + 1.5, bw - 2, 1.5);
          ctx.fillStyle = isParchment ? '#a8843e' : '#deb862';
          ctx.fillRect(x + 1, bandY, bw - 2, 1.8);
        }
      }

      // Contrasting leather title label plate + delicate gold-leaf title filigree
      if (bw >= 16 && rng() > 0.22) {
        const ly = by + bh * 0.23;
        const lh = Math.max(12, bh * 0.17);
        ctx.fillStyle = isParchment ? '#631722' : labelColors[Math.floor(rng() * labelColors.length)];
        ctx.fillRect(x + 2, ly, bw - 4, lh);
        ctx.strokeStyle = '#e2be6a';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(x + 2.5, ly + 0.5, bw - 5, lh - 1);
        // Tiny simulated gold-leaf lettering lines
        ctx.fillStyle = '#f1d58c';
        ctx.fillRect(x + 4.5, ly + lh * 0.34, bw - 9, 1.3);
        ctx.fillRect(x + 5.5, ly + lh * 0.62, bw - 11, 1.1);
      }

      // Miniature gold fleur/diamond ornament on lower spine
      if (bw >= 15 && rng() > 0.4) {
        const oy = by + bh * 0.62;
        const ox = x + bw * 0.5;
        ctx.fillStyle = isParchment ? '#b08b42' : '#e4c16c';
        ctx.beginPath();
        ctx.moveTo(ox, oy - 3.5);
        ctx.lineTo(ox + 3, oy);
        ctx.lineTo(ox, oy + 3.5);
        ctx.lineTo(ox - 3, oy);
        ctx.closePath();
        ctx.fill();
      }

      // Crisp crevice shadow between books
      ctx.fillStyle = 'rgba(8, 4, 2, 0.68)';
      ctx.fillRect(x, by, 1.1, bh);

      x += bw;
    }

    // Top-of-shelf ambient occlusion cast from shelf plank above
    const topAO = ctx.createLinearGradient(0, sy, 0, sy + 26);
    topAO.addColorStop(0, 'rgba(6, 3, 2, 0.72)');
    topAO.addColorStop(1, 'rgba(6, 3, 2, 0)');
    ctx.fillStyle = topAO;
    ctx.fillRect(0, sy, W, 26);

    // Warm polished mahogany/walnut shelf plank
    const plG = ctx.createLinearGradient(0, bookBaseY, 0, bookBaseY + plankH);
    plG.addColorStop(0, '#7d4d2c');
    plG.addColorStop(0.22, '#5e371d');
    plG.addColorStop(0.78, '#412311');
    plG.addColorStop(1, '#261308');
    ctx.fillStyle = plG;
    ctx.fillRect(0, bookBaseY, W, plankH);
    // Crisp chamfered brass-warm edge catch-light on shelf nose
    ctx.fillStyle = 'rgba(218, 166, 110, 0.34)';
    ctx.fillRect(0, bookBaseY, W, 1.6);
  }

  overlayPattern(ctx, noiseCanvas, W, H, 0.09, 'overlay');

  return finalizeCanvasTex(surf.canvas, { srgb: true });
}

// ============================================================================
// 13. BALLROOM: BAROQUE GILDED COFFERED CELESTIAL CEILING (512x512, tiled: Map)
// ============================================================================
function buildBallroomCeilingMap(noiseCanvas, weaveCanvas) {
  const W = 512;
  const H = 512;
  const surf = createCanvasSurface(W, H);
  const ctx = surf.ctx;
  const rng = mulberry32(8831);

  // Warm cream-ivory Baroque stucco plaster base
  ctx.fillStyle = '#e7dcc8';
  ctx.fillRect(0, 0, W, H);

  const cells = 2;
  const cw = W / cells; // 256px exact per coffer bay

  // Helper: draw sculpted antique champagne-gold 8-petal acanthus rosette medallion
  const drawGoldRosette = (cx, cy, outerR) => {
    const shG = ctx.createRadialGradient(cx + 2, cy + 2.5, outerR * 0.15, cx + 1.5, cy + 2, outerR * 1.18);
    shG.addColorStop(0, 'rgba(66, 46, 20, 0.42)');
    shG.addColorStop(0.7, 'rgba(74, 52, 24, 0.24)');
    shG.addColorStop(1, 'rgba(74, 52, 24, 0)');
    ctx.fillStyle = shG;
    ctx.beginPath();
    ctx.arc(cx + 1.5, cy + 2, outerR * 1.18, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = '#c59942';
    ctx.lineWidth = Math.max(1.8, outerR * 0.09);
    ctx.beginPath();
    ctx.arc(cx, cy, outerR * 0.96, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#f8e6ae';
    ctx.lineWidth = Math.max(1.0, outerR * 0.04);
    ctx.beginPath();
    ctx.arc(cx - 0.6, cy - 0.6, outerR * 0.92, 0, TAU);
    ctx.stroke();

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const px = cx + Math.cos(a) * outerR * 0.56;
      const py = cy + Math.sin(a) * outerR * 0.56;
      ctx.fillStyle = 'rgba(76, 50, 16, 0.34)';
      ctx.beginPath();
      ctx.ellipse(px + 1.4, py + 1.6, outerR * 0.34, outerR * 0.16, a, 0, TAU);
      ctx.fill();

      const pg = ctx.createRadialGradient(px - 1, py - 1, 0.5, px, py, outerR * 0.36);
      pg.addColorStop(0, '#fae8b2');
      pg.addColorStop(0.55, '#d7ac53');
      pg.addColorStop(1, '#986f27');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(px, py, outerR * 0.32, outerR * 0.145, a, 0, TAU);
      ctx.fill();
    }

    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU;
      const px = cx + Math.cos(a) * outerR * 0.33;
      const py = cy + Math.sin(a) * outerR * 0.33;
      ctx.fillStyle = '#e7c36c';
      ctx.beginPath();
      ctx.ellipse(px, py, outerR * 0.21, outerR * 0.10, a, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff3ca';
      ctx.beginPath();
      ctx.ellipse(px - 0.5, py - 0.5, outerR * 0.11, outerR * 0.05, a, 0, TAU);
      ctx.fill();
    }

    const cG = ctx.createRadialGradient(cx - outerR * 0.08, cy - outerR * 0.08, 0.5, cx, cy, outerR * 0.22);
    cG.addColorStop(0, '#fff8de');
    cG.addColorStop(0.55, '#e5bd64');
    cG.addColorStop(1, '#8c6420');
    ctx.fillStyle = cG;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR * 0.21, 0, TAU);
    ctx.fill();
  };

  for (let gy = 0; gy < cells; gy++) {
    for (let gx = 0; gx < cells; gx++) {
      const x0 = gx * cw;
      const y0 = gy * cw;
      const cx = x0 + cw * 0.5;
      const cy = y0 + cw * 0.5;

      // 1) Cream-ivory sculpted stucco ceiling beams around bay perimeter
      const beamG = ctx.createLinearGradient(x0, y0, x0 + cw, y0 + cw);
      beamG.addColorStop(0, '#f4ecdc');
      beamG.addColorStop(0.5, '#e8dcc6');
      beamG.addColorStop(1, '#d7c6aa');
      ctx.fillStyle = beamG;
      ctx.fillRect(x0, y0, cw, cw);

      const pad1 = 18;
      ctx.strokeStyle = 'rgba(136, 114, 84, 0.55)';
      ctx.lineWidth = 4;
      ctx.strokeRect(x0 + pad1, y0 + pad1, cw - pad1 * 2, cw - pad1 * 2);
      ctx.strokeStyle = 'rgba(255, 250, 240, 0.72)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 + pad1 - 2, y0 + pad1 - 2, cw - pad1 * 2 + 4, cw - pad1 * 2 + 4);

      // Recessed cream-ivory coffer inner step
      const pad2 = 28;
      const stepG = ctx.createLinearGradient(x0 + pad2, y0 + pad2, x0 + cw - pad2, y0 + cw - pad2);
      stepG.addColorStop(0, '#cbba9c');
      stepG.addColorStop(0.45, '#e5d8c0');
      stepG.addColorStop(1, '#f3ebdc');
      ctx.fillStyle = stepG;
      ctx.fillRect(x0 + pad2, y0 + pad2, cw - pad2 * 2, cw - pad2 * 2);

      // Gilded outer coffer molding fillet
      ctx.strokeStyle = '#c89e44';
      ctx.lineWidth = 4.5;
      ctx.strokeRect(x0 + pad2, y0 + pad2, cw - pad2 * 2, cw - pad2 * 2);
      ctx.strokeStyle = '#f8e5aa';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x0 + pad2 + 1.5, y0 + pad2 + 1.5, cw - pad2 * 2 - 3, cw - pad2 * 2 - 3);

      // 2) Soft Celestial Dusk-Sky Painted Fresco Inset Panel (octagonal chamfered coffer well)
      const pad3 = 40;
      const chamfer = 22;
      const traceOct = (p, c) => {
        const l = x0 + p;
        const r = x0 + cw - p;
        const t = y0 + p;
        const b = y0 + cw - p;
        ctx.beginPath();
        ctx.moveTo(l + c, t);
        ctx.lineTo(r - c, t);
        ctx.lineTo(r, t + c);
        ctx.lineTo(r, b - c);
        ctx.lineTo(r - c, b);
        ctx.lineTo(l + c, b);
        ctx.lineTo(l, b - c);
        ctx.lineTo(l, t + c);
        ctx.closePath();
      };

      ctx.save();
      traceOct(pad3, chamfer);
      const skyG = ctx.createRadialGradient(cx, cy, 10, cx, cy, cw * 0.42);
      skyG.addColorStop(0, '#c8b8a6');
      skyG.addColorStop(0.28, '#959ab4');
      skyG.addColorStop(0.62, '#627397');
      skyG.addColorStop(1, '#44557a');
      ctx.fillStyle = skyG;
      ctx.fill();
      ctx.clip();

      // Painted wispy dusk cumulus clouds bathed in warm apricot-champagne & pearl light
      for (let k = 0; k < 10; k++) {
        const ang = (k / 10) * TAU + (gx * 0.7 + gy * 1.1);
        const dist = 34 + rng() * 38;
        const clx = cx + Math.cos(ang) * dist;
        const cly = cy + Math.sin(ang) * dist;
        const cr = 24 + rng() * 24;
        const cg = ctx.createRadialGradient(clx - 4, cly - 4, 2, clx, cly, cr);
        const warmCloud = (k & 1) === 0;
        cg.addColorStop(0, warmCloud ? 'rgba(246, 232, 206, 0.36)' : 'rgba(222, 218, 236, 0.30)');
        cg.addColorStop(0.55, warmCloud ? 'rgba(224, 198, 168, 0.16)' : 'rgba(170, 178, 210, 0.14)');
        cg.addColorStop(1, 'rgba(150, 162, 198, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(clx, cly, cr, 0, TAU);
        ctx.fill();
      }

      // Delicate gilded celestial halo ring & tiny 4-point painted gold stars
      ctx.strokeStyle = 'rgba(238, 206, 132, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 58, 0, TAU);
      ctx.stroke();

      for (let s = 0; s < 12; s++) {
        const sa = (s / 12) * TAU + 0.18;
        const sr = (s % 2 === 0) ? 58 : 74;
        const sx = cx + Math.cos(sa) * sr;
        const sy = cy + Math.sin(sa) * sr;
        const sz = (s % 2 === 0) ? 5.2 : 3.6;
        ctx.fillStyle = 'rgba(252, 235, 180, 0.78)';
        ctx.beginPath();
        ctx.moveTo(sx, sy - sz);
        ctx.lineTo(sx + sz * 0.28, sy - sz * 0.28);
        ctx.lineTo(sx + sz, sy);
        ctx.lineTo(sx + sz * 0.28, sy + sz * 0.28);
        ctx.lineTo(sx, sy + sz);
        ctx.lineTo(sx - sz * 0.28, sy + sz * 0.28);
        ctx.lineTo(sx - sz, sy);
        ctx.lineTo(sx - sz * 0.28, sy - sz * 0.28);
        ctx.closePath();
        ctx.fill();
      }

      traceOct(pad3, chamfer);
      ctx.strokeStyle = 'rgba(26, 30, 48, 0.42)';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.restore();

      // Ornate double champagne-gold molding framing the octagonal celestial panel
      traceOct(pad3, chamfer);
      ctx.strokeStyle = '#bc903b';
      ctx.lineWidth = 4.2;
      ctx.stroke();
      traceOct(pad3 - 2.5, chamfer + 1);
      ctx.strokeStyle = '#f6e1a2';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Corner gilded acanthus bosses in the 4 triangular coffer spandrels
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const spx = cx + sx * 84;
          const spy = cy + sy * 84;
          ctx.fillStyle = '#d4a94f';
          ctx.beginPath();
          ctx.arc(spx, spy, 5.2, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#fae8b2';
          ctx.beginPath();
          ctx.arc(spx - 1, spy - 1, 2.4, 0, TAU);
          ctx.fill();
        }
      }

      // 3) Central Sculpted Champagne-Gold Baroque Rosette Medallion
      drawGoldRosette(cx, cy, 34);
    }
  }

  // 4) Beam-Center Champagne-Gold Bead Lines & Seamless Intersection Rosette Bosses
  for (let i = 0; i <= cells; i++) {
    const pos = i * cw;
    ctx.strokeStyle = '#c89f48';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(W, pos);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, H);
    ctx.stroke();

    for (let k = 16; k < W; k += 16) {
      if ((k % cw) < 20 || (k % cw) > cw - 20) continue;
      ctx.fillStyle = '#f4dc96';
      ctx.beginPath();
      ctx.arc(k, pos, 2.3, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(pos, k, 2.3, 0, TAU);
      ctx.fill();
    }
  }
  for (let gy = 0; gy <= cells; gy++) {
    for (let gx = 0; gx <= cells; gx++) {
      drawGoldRosette(gx * cw, gy * cw, 16);
    }
  }

  overlayPattern(ctx, weaveCanvas, W, H, 0.05, 'overlay');
  overlayPattern(ctx, noiseCanvas, W, H, 0.09, 'overlay');

  return finalizeCanvasTex(surf.canvas, { srgb: true });
}

// ============================================================================
// 14. SALON: FLORENTINE CARVED WALNUT & MAHOGANY BOISERIE PANELING (512x512, tiled: Map, Bump)
// ============================================================================
function buildSalonWoodSet(noiseCanvas) {
  const W = 512;
  const H = 512;
  const mapS = createCanvasSurface(W, H);
  const bmpS = createCanvasSurface(W, H);
  const m = mapS.ctx;
  const b = bmpS.ctx;
  const rng = mulberry32(8941);

  m.fillStyle = '#472515';
  m.fillRect(0, 0, W, H);
  b.fillStyle = 'rgb(164,164,164)';
  b.fillRect(0, 0, W, H);

  const drawWoodGrain = (ctxM, ctxB, x, y, w, h, vertical, seedOffset, toneShift = 0) => {
    const gr = mulberry32(9100 + seedOffset);
    ctxM.save();
    ctxM.beginPath();
    ctxM.rect(x, y, w, h);
    ctxM.clip();

    ctxB.save();
    ctxB.beginPath();
    ctxB.rect(x, y, w, h);
    ctxB.clip();

    const rBase = clamp(76 + toneShift, 48, 112);
    const gBase = clamp(41 + Math.round(toneShift * 0.62), 24, 68);
    const bBase = clamp(24 + Math.round(toneShift * 0.42), 12, 42);
    const grad = vertical
      ? ctxM.createLinearGradient(x, y, x + w, y)
      : ctxM.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, `rgb(${rBase - 12},${gBase - 7},${bBase - 4})`);
    grad.addColorStop(0.35, `rgb(${rBase + 8},${gBase + 5},${bBase + 3})`);
    grad.addColorStop(0.7, `rgb(${rBase + 3},${gBase + 2},${bBase + 1})`);
    grad.addColorStop(1, `rgb(${rBase - 14},${gBase - 8},${bBase - 5})`);
    ctxM.fillStyle = grad;
    ctxM.fillRect(x, y, w, h);

    const strands = vertical ? Math.max(18, Math.round(w * 0.42)) : Math.max(14, Math.round(h * 0.42));
    for (let i = 0; i < strands; i++) {
      const dark = gr() > 0.36;
      const alpha = 0.08 + gr() * 0.16;
      const lw = 0.7 + gr() * 1.9;
      const waveAmp = 1.4 + gr() * 4.2;
      const phase = gr() * TAU;
      const freq = 0.014 + gr() * 0.022;

      ctxM.strokeStyle = dark ? `rgba(22, 10, 5, ${alpha})` : `rgba(146, 86, 48, ${alpha * 0.78})`;
      ctxM.lineWidth = lw;
      ctxB.strokeStyle = dark ? 'rgba(132, 132, 132, 0.24)' : 'rgba(196, 196, 196, 0.22)';
      ctxB.lineWidth = lw * 0.9;

      const traceGrain = (c) => {
        c.beginPath();
        if (vertical) {
          const bx = x + (i / strands) * w + (gr() - 0.5) * 3;
          c.moveTo(bx, y);
          for (let py = y + 12; py <= y + h + 12; py += 16) {
            c.lineTo(bx + Math.sin(py * freq + phase) * waveAmp, py);
          }
        } else {
          const by = y + (i / strands) * h + (gr() - 0.5) * 3;
          c.moveTo(x, by);
          for (let px = x + 12; px <= x + w + 12; px += 16) {
            c.lineTo(px, by + Math.sin(px * freq + phase) * waveAmp);
          }
        }
        c.stroke();
      };
      traceGrain(ctxM);
      traceGrain(ctxB);
    }

    ctxM.restore();
    ctxB.restore();
  };

  // 2x2 symmetrical Florentine carved walnut boiserie bays (256x256 each — seamless repeat!)
  const cols = 2;
  const rows = 2;
  const cw = W / cols;
  const ch = H / rows;

  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const x0 = gx * cw;
      const y0 = gy * ch;
      const idx = gy * cols + gx;
      const stileW = 24;

      drawWoodGrain(m, b, x0, y0, cw, ch, true, idx * 31 + 1, 2);
      drawWoodGrain(m, b, x0 + stileW, y0, cw - stileW * 2, stileW, false, idx * 31 + 7, 5);
      drawWoodGrain(m, b, x0 + stileW, y0 + ch - stileW, cw - stileW * 2, stileW, false, idx * 31 + 13, -3);

      m.strokeStyle = 'rgba(20, 9, 4, 0.58)';
      m.lineWidth = 1.6;
      m.strokeRect(x0 + 0.8, y0 + 0.8, cw - 1.6, ch - 1.6);
      b.strokeStyle = 'rgb(96,96,96)';
      b.lineWidth = 2.0;
      b.strokeRect(x0 + 1, y0 + 1, cw - 2, ch - 2);

      // Deep recessed carved molding cove
      const p1 = stileW;
      const w1 = cw - p1 * 2;
      const h1 = ch - p1 * 2;
      m.fillStyle = '#251108';
      m.fillRect(x0 + p1, y0 + p1, w1, h1);
      b.fillStyle = 'rgb(74,74,74)';
      b.fillRect(x0 + p1, y0 + p1, w1, h1);

      m.strokeStyle = 'rgba(12, 5, 2, 0.80)';
      m.lineWidth = 4.5;
      m.beginPath();
      m.moveTo(x0 + p1 + 2, y0 + p1 + h1 - 2);
      m.lineTo(x0 + p1 + 2, y0 + p1 + 2);
      m.lineTo(x0 + p1 + w1 - 2, y0 + p1 + 2);
      m.stroke();

      m.strokeStyle = 'rgba(138, 86, 50, 0.52)';
      m.lineWidth = 3.2;
      m.beginPath();
      m.moveTo(x0 + p1 + w1 - 2, y0 + p1 + 2);
      m.lineTo(x0 + p1 + w1 - 2, y0 + p1 + h1 - 2);
      m.lineTo(x0 + p1 + 2, y0 + p1 + h1 - 2);
      m.stroke();

      // Warm antique-gold pinstripe bead trim inlaid along recessed cove lip
      const pGold = 32;
      const wGold = cw - pGold * 2;
      const hGold = ch - pGold * 2;
      m.strokeStyle = 'rgba(30, 14, 6, 0.72)';
      m.lineWidth = 5.4;
      m.strokeRect(x0 + pGold + 1.2, y0 + pGold + 1.2, wGold, hGold);

      m.strokeStyle = '#c89b44';
      m.lineWidth = 3.2;
      m.strokeRect(x0 + pGold, y0 + pGold, wGold, hGold);

      m.strokeStyle = '#f3da96';
      m.lineWidth = 1.1;
      m.strokeRect(x0 + pGold - 0.6, y0 + pGold - 0.6, wGold + 1.2, hGold + 1.2);

      b.strokeStyle = 'rgb(218,218,218)';
      b.lineWidth = 3.4;
      b.strokeRect(x0 + pGold, y0 + pGold, wGold, hGold);

      for (const [cx, cy] of [
        [x0 + pGold, y0 + pGold],
        [x0 + pGold + wGold, y0 + pGold],
        [x0 + pGold + wGold, y0 + pGold + hGold],
        [x0 + pGold, y0 + pGold + hGold],
      ]) {
        m.fillStyle = '#e8c168';
        m.beginPath();
        m.arc(cx, cy, 3.2, 0, TAU);
        m.fill();
        b.fillStyle = 'rgb(242,242,242)';
        b.beginPath();
        b.arc(cx, cy, 3.2, 0, TAU);
        b.fill();
      }

      // Raised beveled central dark-walnut panel
      const p2 = 42;
      const p3 = 58;
      const xA = x0 + p2;
      const yA = y0 + p2;
      const xB = x0 + cw - p2;
      const yB = y0 + ch - p2;
      const ixA = x0 + p3;
      const iyA = y0 + p3;
      const ixB = x0 + cw - p3;
      const iyB = y0 + ch - p3;

      drawWoodGrain(m, b, xA, yA, xB - xA, yB - yA, true, idx * 31 + 19, 10 + Math.round((rng() - 0.5) * 6));

      const fillQuad = (ctx, pts, style) => {
        ctx.fillStyle = style;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
        ctx.closePath();
        ctx.fill();
      };
      fillQuad(m, [[xA, yA], [xB, yA], [ixB, iyA], [ixA, iyA]], 'rgba(182, 118, 72, 0.34)');
      fillQuad(m, [[xA, yA], [ixA, iyA], [ixA, iyB], [xA, yB]], 'rgba(154, 94, 52, 0.24)');
      fillQuad(m, [[xB, yA], [xB, yB], [ixB, iyB], [ixB, iyA]], 'rgba(20, 8, 3, 0.44)');
      fillQuad(m, [[xA, yB], [ixA, iyB], [ixB, iyB], [xB, yB]], 'rgba(14, 5, 2, 0.56)');

      fillQuad(b, [[xA, yA], [xB, yA], [ixB, iyA], [ixA, iyA]], 'rgba(186, 186, 186, 0.85)');
      fillQuad(b, [[xA, yA], [ixA, iyA], [ixA, iyB], [xA, yB]], 'rgba(178, 178, 178, 0.85)');
      fillQuad(b, [[xB, yA], [xB, yB], [ixB, iyB], [ixB, iyA]], 'rgba(162, 162, 162, 0.85)');
      fillQuad(b, [[xA, yB], [ixA, iyB], [ixB, iyB], [xB, yB]], 'rgba(152, 152, 152, 0.85)');
      b.fillStyle = 'rgba(226, 226, 226, 0.88)';
      b.fillRect(ixA, iyA, ixB - ixA, iyB - iyA);

      m.strokeStyle = 'rgba(224, 180, 96, 0.44)';
      m.lineWidth = 1.2;
      m.strokeRect(ixA + 7, iyA + 7, (ixB - ixA) - 14, (iyB - iyA) - 14);
      m.strokeStyle = 'rgba(210, 148, 96, 0.40)';
      m.lineWidth = 1.3;
      m.beginPath();
      m.moveTo(ixA, iyB);
      m.lineTo(ixA, iyA);
      m.lineTo(ixB, iyA);
      m.stroke();
    }
  }

  overlayPattern(m, noiseCanvas, W, H, 0.08, 'overlay');
  overlayPattern(b, noiseCanvas, W, H, 0.14, 'overlay');

  return {
    salonWoodMap: finalizeCanvasTex(mapS.canvas, { srgb: true }),
    salonWoodBump: finalizeCanvasTex(bmpS.canvas, { srgb: false }),
  };
}

// ============================================================================
// 15. EXTERIOR / TRANSOM: FROSTED GOLD-LEADED FANLIGHT STAINED GLASS (256x256, Clamp: Map)
// ============================================================================
function buildTransomGlassMap(noiseCanvas) {
  const W = 256;
  const H = 256;
  const surf = createCanvasSurface(W, H);
  const ctx = surf.ctx;

  // Map semicircular fanlight UV [0..1]x[0..1] cleanly across the entire 256x256 canvas
  // (v=0 -> bottom transom bar at y=H-4, v=1 -> arch apex near y=6, u=0.5 -> center x=W/2)
  const cx = W * 0.5;
  const baseY = H - 4;
  const maxR = W * 0.485; // ~124px
  const scaleY = (baseY - 6) / maxR; // ~1.984 so semicircle fills full canvas height cleanly!

  // Soft warm frosted champagne-amber stained-glass wash (subtle, never opaque or harsh!)
  const bgG = ctx.createRadialGradient(cx, baseY - 24, 14, cx, baseY, H * 1.05);
  bgG.addColorStop(0, '#f4e4c4');
  bgG.addColorStop(0.38, '#e8cfa2');
  bgG.addColorStop(0.76, '#d4b37e');
  bgG.addColorStop(1, '#bb955d');
  ctx.fillStyle = bgG;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(1, scaleY);

  const sectors = 8;
  for (let i = 0; i < sectors; i++) {
    const a0 = Math.PI + (i / sectors) * Math.PI;
    const a1 = Math.PI + ((i + 1) / sectors) * Math.PI;
    ctx.fillStyle = (i & 1) === 0 ? 'rgba(255, 245, 220, 0.22)' : 'rgba(216, 168, 96, 0.16)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, maxR, a0, a1, false);
    ctx.closePath();
    ctx.fill();
  }

  const hubR = 36;
  const midR = 84;
  const rimInnerR = 110;

  const hubG = ctx.createRadialGradient(0, -6, 4, 0, 0, hubR);
  hubG.addColorStop(0, 'rgba(255, 249, 230, 0.58)');
  hubG.addColorStop(1, 'rgba(232, 194, 122, 0.24)');
  ctx.fillStyle = hubG;
  ctx.beginPath();
  ctx.arc(0, 0, hubR, Math.PI, TAU, false);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < 16; i++) {
    const am = Math.PI + ((i + 0.5) / 16) * Math.PI;
    const bx = Math.cos(am) * ((rimInnerR + maxR) * 0.5);
    const by = Math.sin(am) * ((rimInnerR + maxR) * 0.5);
    ctx.fillStyle = (i & 1) === 0 ? 'rgba(255, 238, 192, 0.36)' : 'rgba(198, 146, 68, 0.28)';
    ctx.beginPath();
    ctx.arc(bx, by, 4.8, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  overlayPattern(ctx, noiseCanvas, W, H, 0.12, 'overlay');

  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(1, scaleY);

  const strokeLead = (drawPath, lw) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(84, 58, 24, 0.78)';
    ctx.lineWidth = lw + 1.5;
    drawPath();
    ctx.stroke();
    ctx.strokeStyle = '#cda34e';
    ctx.lineWidth = lw;
    drawPath();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(248, 228, 174, 0.65)';
    ctx.lineWidth = Math.max(0.7, lw * 0.36);
    drawPath();
    ctx.stroke();
  };

  for (const [rad, lw] of [[hubR, 2.8], [midR, 2.3], [rimInnerR, 2.1], [maxR, 3.2]]) {
    strokeLead(() => {
      ctx.beginPath();
      ctx.arc(0, 0, rad, Math.PI, TAU, false);
    }, lw);
  }

  for (let i = 1; i < sectors; i++) {
    const a = Math.PI + (i / sectors) * Math.PI;
    strokeLead(() => {
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * hubR, Math.sin(a) * hubR);
      ctx.lineTo(Math.cos(a) * maxR, Math.sin(a) * maxR);
    }, 2.2);
  }

  for (let i = 0; i < sectors; i++) {
    const a0 = Math.PI + (i / sectors) * Math.PI;
    const a1 = Math.PI + ((i + 1) / sectors) * Math.PI;
    const am = (a0 + a1) * 0.5;
    const p0x = Math.cos(a0) * midR;
    const p0y = Math.sin(a0) * midR;
    const p1x = Math.cos(a1) * midR;
    const p1y = Math.sin(a1) * midR;
    const ctrlX = Math.cos(am) * (midR * 0.72);
    const ctrlY = Math.sin(am) * (midR * 0.72);
    strokeLead(() => {
      ctx.beginPath();
      ctx.moveTo(p0x, p0y);
      ctx.quadraticCurveTo(ctrlX, ctrlY, p1x, p1y);
    }, 1.7);

    const qx = Math.cos(am) * ((midR + rimInnerR) * 0.5);
    const qy = Math.sin(am) * ((midR + rimInnerR) * 0.5);
    strokeLead(() => {
      ctx.beginPath();
      ctx.arc(qx, qy, 6.4, 0, TAU);
    }, 1.4);
  }

  strokeLead(() => {
    ctx.beginPath();
    ctx.moveTo(-maxR, 0);
    ctx.lineTo(maxR, 0);
  }, 3.0);

  ctx.restore();

  return finalizeCanvasTex(surf.canvas, {
    srgb: true,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
  });
}

// ============================================================================
// PUBLIC EXPORT: createPalaceTextures()
// ============================================================================
export function createPalaceTextures() {
  const clampOpts = { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping };
  const repeatXOpts = { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping };

  // Headless Node safety fallback (returns valid lightweight 1x1 DataTextures for all 28 keys)
  if (typeof document === 'undefined' || !createCanvasSurface(1, 1)) {
    return {
      limestoneMap: makeFallbackTexture([226, 214, 192, 255], { srgb: true }),
      limestoneBump: makeFallbackTexture([185, 185, 185, 255], { srgb: false }),
      limestoneRough: makeFallbackTexture([166, 166, 166, 255], { srgb: false }),
      slateRoofMap: makeFallbackTexture([34, 49, 78, 255], { srgb: true }),
      slateRoofBump: makeFallbackTexture([185, 185, 185, 255], { srgb: false }),
      gildedFriezeMap: makeFallbackTexture([212, 174, 96, 255], { ...repeatXOpts, srgb: true }),
      gildedFriezeBump: makeFallbackTexture([180, 180, 180, 255], { ...repeatXOpts, srgb: false }),
      marbleFloorMap: makeFallbackTexture([236, 224, 202, 255], { srgb: true }),
      marbleFloorRough: makeFallbackTexture([48, 48, 48, 255], { srgb: false }),
      marbleFloorBump: makeFallbackTexture([208, 208, 208, 255], { srgb: false }),
      damaskWallMap: makeFallbackTexture([234, 222, 198, 255], { srgb: true }),
      damaskWallBump: makeFallbackTexture([160, 160, 160, 255], { srgb: false }),
      royalTapestryMap: makeFallbackTexture([108, 22, 38, 255], { ...clampOpts, srgb: true }),
      velvetCurtainMap: makeFallbackTexture([132, 20, 40, 255], { srgb: true }),
      velvetCurtainBump: makeFallbackTexture([160, 160, 160, 255], { srgb: false }),
      orangerieFloorMap: makeFallbackTexture([228, 224, 212, 255], { srgb: true }),
      orangerieFloorRough: makeFallbackTexture([70, 70, 70, 255], { srgb: false }),
      parquetMap: makeFallbackTexture([106, 65, 36, 255], { srgb: true }),
      parquetRough: makeFallbackTexture([90, 90, 90, 255], { srgb: false }),
      parquetBump: makeFallbackTexture([198, 198, 198, 255], { srgb: false }),
      persianRugMap: makeFallbackTexture([126, 26, 40, 255], { ...clampOpts, srgb: true }),
      persianRugBump: makeFallbackTexture([165, 165, 165, 255], { ...clampOpts, srgb: false }),
      alpinePaintingMap: makeFallbackTexture([34, 66, 98, 255], { ...clampOpts, srgb: true }),
      bookcaseSpineMap: makeFallbackTexture([96, 48, 34, 255], { srgb: true }),
      ballroomCeilingMap: makeFallbackTexture([218, 204, 182, 255], { srgb: true }),
      salonWoodMap: makeFallbackTexture([82, 46, 26, 255], { srgb: true }),
      salonWoodBump: makeFallbackTexture([172, 172, 172, 255], { srgb: false }),
      transomGlassMap: makeFallbackTexture([228, 198, 146, 255], { ...clampOpts, srgb: true }),
    };
  }

  const noiseCanvas = buildTileableNoiseCanvas(128, 9001, 1.0, 128);
  const weaveCanvas = buildWeaveCanvas(64, 9007);

  const limestone = buildLimestoneSet(noiseCanvas);
  const slateRoof = buildSlateRoofSet(noiseCanvas);
  const gildedFrieze = buildGildedFriezeSet(noiseCanvas);
  const marbleFloor = buildMarbleFloorSet(noiseCanvas);
  const damaskWall = buildDamaskWallSet(weaveCanvas);
  const royalTapestryMap = buildRoyalTapestryMap(weaveCanvas);
  const velvetCurtain = buildVelvetCurtainSet(weaveCanvas);
  const orangerieFloor = buildOrangerieFloorSet(noiseCanvas);
  const parquet = buildParquetSet(noiseCanvas);
  const persianRug = buildPersianRugSet(weaveCanvas);
  const alpinePaintingMap = buildAlpinePaintingMap(weaveCanvas, noiseCanvas);
  const bookcaseSpineMap = buildBookcaseSpineMap(noiseCanvas);
  const ballroomCeilingMap = buildBallroomCeilingMap(noiseCanvas, weaveCanvas);
  const salonWood = buildSalonWoodSet(noiseCanvas);
  const transomGlassMap = buildTransomGlassMap(noiseCanvas);

  return {
    ...limestone,
    ...slateRoof,
    ...gildedFrieze,
    ...marbleFloor,
    ...damaskWall,
    royalTapestryMap,
    ...velvetCurtain,
    ...orangerieFloor,
    ...parquet,
    ...persianRug,
    alpinePaintingMap,
    bookcaseSpineMap,
    ballroomCeilingMap,
    ...salonWood,
    transomGlassMap,
  };
}

// The pane is the z=0 plane of a room in metres. Inward depth is positive.
// One slab exit and two parallel decoration planes, independent of screen resolution.
export const PALACE_WINDOW_GLSL = /* glsl */`
vec3 palaceRoom(vec2 pane, vec3 ray, vec2 sizeM, float seed, float figure, float clockT) {
  vec2 origin = (pane - 0.5) * sizeM;
  vec3 extent = vec3(sizeM * vec2(0.72, 0.56), 2.5);
  vec3 dir = vec3(ray.xy, max(abs(ray.z), 0.0001));
  vec2 toEdge = extent.xy - sign(dir.xy) * origin;
  vec3 exits = vec3(toEdge, extent.z) / max(abs(dir), vec3(0.00001));
  float travel = min(min(exits.x, exits.y), exits.z);
  vec3 hit = vec3(origin, 0.0) + dir * travel;
  vec3 q = vec3(0.5 + 0.5 * hit.xy / extent.xy, hit.z / extent.z);

  // Back wall: damask repeats above panelled wainscot and a walnut console.
  vec3 lining;
  if (exits.z <= min(exits.x, exits.y)) {
    vec2 motif = cos(q.xy * vec2(37.699, 56.549));
    float silk = 0.80 + 0.13 * motif.x * motif.y;
    float rail = 1.0 - smoothstep(0.006, 0.016, abs(q.y - 0.28));
    lining = vec3(1.12, 0.93, 0.78) * silk * (0.48 + 0.52 * smoothstep(0.26, 0.29, q.y));
    lining += rail * vec3(0.48, 0.38, 0.16);
    vec2 cabinet = abs(q.xy - vec2(0.5, 0.145));
    float wood = 1.0 - smoothstep(0.0, 0.012, max(cabinet.x - 0.24, cabinet.y - 0.11));
    lining *= 1.0 - 0.67 * wood;
  } else if (exits.y <= exits.x) {
    vec2 inset = abs(fract(q.xz * vec2(4.0, 3.0)) - 0.5);
    float rim = max(inset.x, inset.y);
    float gilt = 1.0 - smoothstep(0.012, 0.052, abs(rim - 0.35));
    lining = hit.y > 0.0
      ? vec3(1.15, 1.09, 0.94) * (0.84 + 0.30 * gilt - 0.38 * smoothstep(0.39, 0.46, rim))
      : vec3(0.32, 0.21, 0.18) * (0.55 + 0.45 * q.z);
  } else {
    float pleat = 0.5 + 0.5 * cos(q.z * 31.416 + seed * 6.28 + q.y * 1.6);
    lining = mix(vec3(0.31, 0.085, 0.095), vec3(0.78, 0.37, 0.26), pleat);
    lining *= 0.66 + 0.42 * q.y;
  }

  // Hanging candle tier casts a warm wash onto the walls behind it.
  vec2 lamp = vec2(0.5 + 0.10 * (seed - 0.5), 0.66 + 0.065 * seed);
  vec2 halo = (q.xy - lamp) * vec2(3.5, 4.0);
  lining += vec3(0.72, 0.84, 1.02) * exp(-dot(halo, halo)) * q.z;
  vec2 slope = dir.xy / dir.z / sizeM;
  if (hit.z > 1.12) {
    vec2 d = pane + slope * 1.12 - lamp;
    float arm = abs(d.x);
    float brass = min(max(arm - 0.009, -d.y), max(arm - 0.16, abs(d.y + 0.035 - arm * 0.24) - 0.01));
    lining *= 0.34 + 0.66 * smoothstep(0.0, 0.012, brass);
    vec2 flame = vec2(min(arm, abs(arm - 0.145)), d.y - 0.025) * vec2(31.0, 23.0);
    lining += vec3(1.38, 1.70, 2.1) * exp(-dot(flame, flame));
  }
  if (figure > 0.5 && hit.z > 0.58) {
    float walk = 0.5 + 0.27 * sin(clockT * (0.13 + 0.08 * fract(seed * 9.1)) + seed * 40.0);
    vec2 person = pane + slope * 0.58 - vec2(walk, 0.28);
    float body = length(person / vec2(0.15, 0.27));
    float head = length((person - vec2(0.0, 0.30)) / vec2(0.078, 0.055));
    lining *= 0.40 + 0.60 * smoothstep(0.70, 1.0, min(body, head));
  }
  vec2 cloth = pane + slope * min(0.13, hit.z);
  float tie = cloth.y - 0.4;
  float sway = 0.012 * sin(clockT * 0.37 + seed * 31.0 + tie * 2.4) / sizeM.x;
  float sweep = 0.075 + 0.035 * seed + 0.24 * tie * tie + sway * (1.0 - cloth.y);
  float drawn = step(fract(seed * 11.3 + 0.17), 0.18) * (1.0 - figure);
  float nearEdge = mix(cloth.x, 1.0 - cloth.x, step(0.5, fract(seed * 19.7)));
  float edge = min(nearEdge - 0.22 * drawn, 1.0 - nearEdge);
  float fold = 0.74 + 0.26 * sin(90.0 * (edge - sweep) + seed * 12.0);
  lining = mix(vec3(0.38, 0.083, 0.09) * fold, lining, smoothstep(sweep - 0.014, sweep + 0.014, edge));
  return lining * (0.36 + 0.64 * smoothstep(0.0, 0.16, pane.y));
}
`;

// ============================================================================
// PUBLIC EXPORT: applyWinterSurface(material, opts)
// ----------------------------------------------------------------------------
// Shared MeshStandardMaterial onBeforeCompile injection for every exterior
// stone / roof / snow batch (palace.js, architecture.js, palace_decor.js ...).
// All world-space, so it is safe on merged meshes, InstancedMesh and BatchedMesh.
//   - up-facing snow accumulation with an organic noise edge (albedo + rough 0.88, metal 0)
//   - 4–9 m macro patina (albedo ±8 %, roughness ±0.14) + vertical rain streaks below ledges
//   - view-dependent snow micro-glints toward the moon and the warm plaza (never time-strobed)
//   - cold moonlight Fresnel silhouette rim on edges turned toward the (back-lighting) moon
//   - optional analytic architectural uplights (16 cone lamps through RE_Direct, so they get
//     real N·L modelling + GGX on gold) + warm plaza bounce fill fading with height,
//     and the triggerSymphony() gold wave sweeping through those lamps.
// Uniforms shared by every winter material live in WINTER_SHARED; drive them with
// setWinterUplights(list) once and updateWinterSurface({...}) per frame.
// ============================================================================
export const WINTER_MAX_UPLIGHTS = 16;

const WINTER_DEFAULT_MOON = new THREE.Vector3(0.24, 0.35, -1).normalize();

export const WINTER_SHARED = {
  uWinterMoonDir: { value: WINTER_DEFAULT_MOON.clone() },
  uWinterMoonCol: { value: new THREE.Color(0.50, 0.62, 0.92) },
  uWinterSnowCol: { value: new THREE.Color(0.86, 0.91, 0.985) },
  uUpLights: { value: Array.from({ length: WINTER_MAX_UPLIGHTS }, () => new THREE.Vector4(0, -999, 0, 0)) },
  uUpAim: { value: Array.from({ length: WINTER_MAX_UPLIGHTS }, () => new THREE.Vector4(0, 1, 0, 0.7)) },
  uUpCount: { value: 0 },
  uUpColor: { value: new THREE.Color(1.0, 0.68, 0.36) },
  uUpGain: { value: 1.0 },
  uUpWave: { value: -1.0 },
  uBounceCol: { value: new THREE.Color(1.0, 0.64, 0.34) },
  uBounce: { value: 0.36 },
};

const WINTER_UP_BASE = new THREE.Color(1.0, 0.68, 0.36);

// list: [{ pos:[x,y,z], aim:[x,y,z], intensity, cosOuter }] (max 16; extra entries ignored)
export function setWinterUplights(list = []) {
  const n = Math.min(WINTER_MAX_UPLIGHTS, list.length);
  const tmp = new THREE.Vector3();
  for (let i = 0; i < WINTER_MAX_UPLIGHTS; i++) {
    const L = WINTER_SHARED.uUpLights.value[i];
    const A = WINTER_SHARED.uUpAim.value[i];
    if (i < n) {
      const e = list[i];
      L.set(e.pos[0], e.pos[1], e.pos[2], Math.max(0, e.intensity ?? 10));
      tmp.set(e.aim?.[0] ?? 0, e.aim?.[1] ?? 1, e.aim?.[2] ?? 0).normalize();
      A.set(tmp.x, tmp.y, tmp.z, clamp(e.cosOuter ?? 0.7, -0.5, 0.98));
    } else {
      L.set(0, -999, 0, 0);
      A.set(0, 1, 0, 0.7);
    }
  }
  WINTER_SHARED.uUpCount.value = n;
  return n;
}

// Per-frame driver. upGain: overall uplight level; upWave: symphony elapsed seconds (or <0 off);
// upTint: optional [r,g,b] / THREE.Color multiplied onto the 2700K base; bounce: plaza fill level.
export function updateWinterSurface({ upGain, upWave, upTint, bounce, moonDir, moonCol } = {}) {
  if (Number.isFinite(upGain)) WINTER_SHARED.uUpGain.value = clamp(upGain, 0, 4);
  if (Number.isFinite(upWave)) WINTER_SHARED.uUpWave.value = upWave;
  if (upTint) {
    const c = WINTER_SHARED.uUpColor.value.copy(WINTER_UP_BASE);
    if (upTint.isColor) c.multiply(upTint);
    else c.multiply(new THREE.Color(upTint[0], upTint[1], upTint[2]));
  }
  if (Number.isFinite(bounce)) WINTER_SHARED.uBounce.value = clamp(bounce, 0, 2);
  if (moonDir) WINTER_SHARED.uWinterMoonDir.value.copy(moonDir).normalize();
  if (moonCol) {
    if (moonCol.isColor) WINTER_SHARED.uWinterMoonCol.value.copy(moonCol);
    else WINTER_SHARED.uWinterMoonCol.value.setRGB(moonCol[0], moonCol[1], moonCol[2]);
  }
}

const WINTER_VERT_PARS = /* glsl */ `
varying vec3 vWinterWorldPos;
varying vec3 vWinterWorldNorm;
`;

const WINTER_VERT_MAIN = /* glsl */ `
{
  vec4 wWinterP = vec4( transformed, 1.0 );
  #ifdef USE_BATCHING
    wWinterP = batchingMatrix * wWinterP;
  #endif
  #ifdef USE_INSTANCING
    wWinterP = instanceMatrix * wWinterP;
  #endif
  wWinterP = modelMatrix * wWinterP;
  vWinterWorldPos = wWinterP.xyz;
  // transformedNormal already carries the instancing / normalMatrix inverse-transpose
  vWinterWorldNorm = normalize( ( vec4( transformedNormal, 0.0 ) * viewMatrix ).xyz );
}
`;

const WINTER_FRAG_PARS = /* glsl */ `
uniform vec3 uWinterMoonDir;
uniform vec3 uWinterMoonCol;
uniform vec3 uWinterSnowCol;
uniform float uWinterSnow;
uniform vec2 uWinterSnowRange;
uniform float uWinterSnowMinY;
uniform float uWinterPatina;
uniform float uWinterRim;
uniform float uWinterGlint;
varying vec3 vWinterWorldPos;
varying vec3 vWinterWorldNorm;
#ifdef WINTER_UPLIGHTS
uniform vec4 uUpLights[ ${WINTER_MAX_UPLIGHTS} ];
uniform vec4 uUpAim[ ${WINTER_MAX_UPLIGHTS} ];
uniform int uUpCount;
uniform vec3 uUpColor;
uniform float uUpGain;
uniform float uUpWave;
uniform vec3 uBounceCol;
uniform float uBounce;
#endif
float wHash31( vec3 p ) {
  p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) );
  p += dot( p, p.yxz + 33.33 );
  return fract( ( p.x + p.y ) * p.z );
}
float wVnoise3( vec3 p ) {
  vec3 i = floor( p );
  vec3 f = fract( p );
  vec3 u = f * f * ( 3.0 - 2.0 * f );
  float a0 = mix( wHash31( i ), wHash31( i + vec3( 1.0, 0.0, 0.0 ) ), u.x );
  float a1 = mix( wHash31( i + vec3( 0.0, 1.0, 0.0 ) ), wHash31( i + vec3( 1.0, 1.0, 0.0 ) ), u.x );
  float b0 = mix( wHash31( i + vec3( 0.0, 0.0, 1.0 ) ), wHash31( i + vec3( 1.0, 0.0, 1.0 ) ), u.x );
  float b1 = mix( wHash31( i + vec3( 0.0, 1.0, 1.0 ) ), wHash31( i + vec3( 1.0, 1.0, 1.0 ) ), u.x );
  return mix( mix( a0, a1, u.y ), mix( b0, b1, u.y ), u.z );
}
`;

// After <color_fragment>: albedo patina + snow (keeps wSnowMask / wGlintMask in main scope)
const WINTER_FRAG_ALBEDO = /* glsl */ `
vec3 wWinterP = vWinterWorldPos;
vec3 wWinterN = normalize( vWinterWorldNorm );
#ifdef DOUBLE_SIDED
  wWinterN *= gl_FrontFacing ? 1.0 : - 1.0;
#endif
float wMacro = wVnoise3( wWinterP * 0.11 ) * 0.62 + wVnoise3( wWinterP * 0.23 + 17.0 ) * 0.38;
float wMacroS = wMacro * 2.0 - 1.0;
float wVertical = 1.0 - smoothstep( 0.35, 0.70, abs( wWinterN.y ) );
float wAlong = dot( wWinterP.xz, vec2( abs( wWinterN.z ), abs( wWinterN.x ) ) );
float wStreak = wVnoise3( vec3( wAlong * 2.6, wWinterP.y * 0.16, 5.3 ) );
float wLedge = 1.0 - fract( wWinterP.y * 0.24 + 0.15 );
wStreak = smoothstep( 0.54, 0.88, wStreak ) * wVertical * ( 0.30 + 0.70 * wLedge * wLedge );
diffuseColor.rgb *= max( 0.0, 1.0 + uWinterPatina * ( 0.08 * wMacroS - 0.10 * wStreak ) );
float wSnowN = wVnoise3( wWinterP * 1.35 + 3.1 );
float wSnowMask = smoothstep( uWinterSnowRange.x - 0.12 * wSnowN, uWinterSnowRange.y, wWinterN.y );
wSnowMask *= uWinterSnow * ( 0.92 + 0.12 * wSnowN ) * smoothstep( uWinterSnowMinY, uWinterSnowMinY + 0.45, wWinterP.y );
wSnowMask = clamp( wSnowMask, 0.0, 1.0 );
vec3 wSnowAlbedo = min( uWinterSnowCol * 1.065, vec3( 0.99 ) );
#ifdef WINTER_IS_SNOW
  // The thin vertical faces of modeled snow caps are visible from below the cornice.
  float wGlintMask = smoothstep( -0.45, 0.35, wWinterN.y );
  diffuseColor.rgb = mix( diffuseColor.rgb, wSnowAlbedo, 0.65 * wGlintMask );
#else
  float wGlintMask = wSnowMask;
  diffuseColor.rgb = mix( diffuseColor.rgb, wSnowAlbedo, wSnowMask );
#endif
`;

const WINTER_FRAG_ROUGH = /* glsl */ `
roughnessFactor = clamp( roughnessFactor + uWinterPatina * ( 0.14 * wMacroS + 0.06 * wStreak ), 0.04, 1.0 );
roughnessFactor = mix( roughnessFactor, 0.88, wSnowMask );
`;

const WINTER_FRAG_METAL = /* glsl */ `
metalnessFactor = mix( metalnessFactor, 0.0, wSnowMask );
`;

const WINTER_FRAG_LIGHT = /* glsl */ `
{
  vec3 wViewW = normalize( cameraPosition - wWinterP );
  #ifdef WINTER_UPLIGHTS
  {
    vec3 wNb = transformNormalByInverseViewMatrix( normal, viewMatrix );
    float wWave = 0.0;
    vec3 wWaveCol = vec3( 1.0, 0.76, 0.39 );
    if ( uUpWave >= 0.0 ) {
      float wRad = length( wWinterP.xz - vec2( 0.0, -33.0 ) );
      float wAge = uUpWave - clamp( wRad * 0.145, 0.0, 6.4 ) - 0.06 * wWinterP.y;
      float wCrest = smoothstep( 0.0, 0.42, wAge ) * ( 1.0 - smoothstep( 0.52, 1.58, wAge ) );
      float wFinale = smoothstep( 5.8, 6.98, uUpWave ) * smoothstep( 0.0, 0.45, wAge );
      wWave = min( 1.0, wCrest + 0.54 * wFinale ) * ( 1.0 - smoothstep( 7.0, 8.0, uUpWave ) );
      wWaveCol = mix( vec3( 1.0, 0.76, 0.39 ), vec3( 1.0, 0.36, 0.26 ), smoothstep( 0.32, 1.18, wAge ) * ( 1.0 - 0.65 * wFinale ) );
    }
    vec3 wUpCol = mix( uUpColor * uUpGain, wWaveCol * max( uUpGain, 0.65 ), 0.7 * wWave ) * ( 1.0 + 1.65 * wWave );
    for ( int i = 0; i < ${WINTER_MAX_UPLIGHTS}; i ++ ) {
      if ( i >= uUpCount ) break;
      vec4 wLamp = uUpLights[ i ];
      vec4 wAim = uUpAim[ i ];
      vec3 wToP = wWinterP - wLamp.xyz;
      float wD2 = dot( wToP, wToP );
      if ( wD2 > 289.0 ) continue;
      vec3 wDirLP = wToP * inversesqrt( max( wD2, 1e-4 ) );
      float wCone = smoothstep( wAim.w, mix( wAim.w, 1.0, 0.55 ), dot( wDirLP, wAim.xyz ) );
      if ( wCone <= 0.0 ) continue;
      float wWin = clamp( 1.0 - wD2 / 289.0, 0.0, 1.0 );
      float wUpBias = 0.68 + 0.32 * smoothstep( - 0.15, 0.75, wDirLP.y );
      float wAtt = min( wLamp.w * wCone * wUpBias * wWin * wWin / ( wD2 + 3.0 ), 5.2 );
      IncidentLight wInc;
      wInc.color = wUpCol * wAtt;
      wInc.direction = normalize( ( viewMatrix * vec4( - wDirLP, 0.0 ) ).xyz );
      wInc.visible = true;
      RE_Direct( wInc, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
    // Warm plaza bounce: the lamp-lit snowy courtyard re-lights the lower facade, fading with height.
    vec3 wToPlaza = vec3( - wWinterP.x, 0.0, - wWinterP.z );
    float wFace = clamp( dot( wNb, wToPlaza * inversesqrt( max( dot( wToPlaza, wToPlaza ), 1.0 ) ) ), 0.0, 1.0 );
    float wHeight = exp( - max( wWinterP.y, 0.0 ) * 0.12 );
    float wDown = 0.75 + 0.25 * clamp( 0.5 - wNb.y, 0.0, 1.0 );
    vec3 wBounce = uBounceCol * ( uBounce * wHeight * ( 0.35 + 0.65 * wFace ) * wDown * ( 1.0 + 1.1 * wWave ) );
    reflectedLight.indirectDiffuse += wBounce * BRDF_Lambert( material.diffuseContribution );
  }
  #endif
  // Cold moonlight silhouette rim: the moon sits behind the palace, so edges turned toward it glow silver.
  float wNV = min( 1.0, abs( dot( wWinterN, wViewW ) ) );
  float wBack = max( dot( - wViewW, uWinterMoonDir ), 0.0 );
  float wRim = pow( 1.0 - wNV, 3.5 ) * wBack * ( 0.30 + 0.70 * clamp( dot( wWinterN, uWinterMoonDir ) + 0.45, 0.0, 1.0 ) );
  reflectedLight.directSpecular += uWinterMoonCol * min( uWinterRim * wRim, 1.2 );
  // Add only the wrap beyond ordinary Lambert lighting, plus forward scatter at thin edges.
  if ( wGlintMask > 0.02 ) {
    float wNL = dot( wWinterN, uWinterMoonDir );
    float wWrap = clamp( ( wNL + 0.42 ) / 1.42, 0.0, 1.0 );
    float wLift = max( wWrap - max( wNL, 0.0 ), 0.0 );
    vec3 wScatterDir = normalize( uWinterMoonDir + wWinterN * 0.28 );
    float wForward = pow( max( dot( -wViewW, wScatterDir ), 0.0 ), 5.0 );
    float wEdge = ( 1.0 - wNV ) * ( 1.0 - wNV );
    float wPhase = 0.20 * wLift + 0.32 * wForward * wEdge * ( 0.45 + 0.55 * wSnowN );
    vec3 scatter = uWinterMoonCol * vec3( 0.62, 0.84, 1.0 ) * wPhase * wGlintMask;
    reflectedLight.indirectDiffuse += min(scatter, vec3(0.095));
  }
  // Diamond-dust snow glints: fixed in world space, they only move with the camera.
  if ( uWinterGlint > 0.0 && wGlintMask > 0.02 ) {
    vec3 wCellP = wWinterP * 26.0;
    vec3 wCell = floor( wCellP );
    float wPick = wHash31( wCell );
    float wDist = length( cameraPosition - wWinterP );
    if ( wPick > 0.9965 && wDist < 65.0 ) {
      vec3 wJit = vec3( wHash31( wCell + 1.7 ), wHash31( wCell + 4.3 ), wHash31( wCell + 8.9 ) ) - 0.5;
      vec3 wFacet = normalize( wWinterN + 0.45 * wJit );
      vec3 wRefl = reflect( - wViewW, wFacet );
      vec3 wToTree = normalize( vec3( 0.0, 6.0, 0.0 ) - wWinterP );
      float wMoonG = pow( max( dot( wRefl, uWinterMoonDir ), 0.0 ), 36.0 );
      float wWarmG = pow( max( dot( wRefl, wToTree ), 0.0 ), 36.0 );
      float wDot = 1.0 - smoothstep( 0.18, 0.42, length( fract( wCellP ) - 0.5 ) );
      float wFade = 1.0 - smoothstep( 20.0, 65.0, wDist );
      vec3 wGlint = uWinterMoonCol * ( 3.2 * wMoonG ) + vec3( 1.0, 0.72, 0.42 ) * ( 2.2 * wWarmG );
      reflectedLight.directSpecular += min( wGlint, vec3( 2.2 ) ) * ( uWinterGlint * wGlintMask * wDot * wFade );
    }
  }
}
`;

function replaceOnce(src, token, replacement, label) {
  if (!src.includes(token)) {
    console.warn(`[applyWinterSurface] missing ${label} (${token}); skipped`);
    return src;
  }
  return src.replace(token, replacement);
}

// opts: { snowAmt=1, snowRange=[0.58,0.88], patina=1, rimAmt=0.35, glint=0 (1 on snow),
//         isSnow=false, uplights=false }
// Returns the material. Per-material uniforms are exposed on material.userData.winterUniforms.
export function applyWinterSurface(material, opts = {}) {
  if (!material || !material.isMeshStandardMaterial) return material;
  if (material.userData?.winterApplied) return material;
  const isSnow = !!opts.isSnow;
  if (Array.isArray(opts.uplights)) setWinterUplights(opts.uplights);
  const uplights = !!opts.uplights;
  const range = opts.snowRange || [0.58, 0.88];
  const local = {
    uWinterSnow: { value: isSnow ? 0 : (opts.snowAmt ?? 1.0) },
    uWinterSnowRange: { value: new THREE.Vector2(range[0], range[1]) },
    uWinterSnowMinY: { value: opts.snowMinY ?? 0.25 },
    uWinterPatina: { value: opts.patina ?? (isSnow ? 0 : 1.0) },
    uWinterRim: { value: opts.rimAmt ?? 0.35 },
    uWinterGlint: { value: opts.glint ?? (isSnow ? 1.0 : 0.6) },
  };
  material.userData = material.userData || {};
  material.userData.winterApplied = true;
  material.userData.winterUniforms = local;
  material.defines = material.defines || {};
  if (uplights) material.defines.WINTER_UPLIGHTS = '';
  if (isSnow) material.defines.WINTER_IS_SNOW = '';

  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  const keyTag = `winter-v10|${uplights ? 'U' : ''}${isSnow ? 'S' : ''}`;

  material.onBeforeCompile = function winterSurfaceCompile(shader, renderer) {
    if (typeof prevCompile === 'function') prevCompile.call(this, shader, renderer);
    shader.uniforms.uWinterMoonDir = WINTER_SHARED.uWinterMoonDir;
    shader.uniforms.uWinterMoonCol = WINTER_SHARED.uWinterMoonCol;
    shader.uniforms.uWinterSnowCol = WINTER_SHARED.uWinterSnowCol;
    Object.assign(shader.uniforms, local);
    if (uplights) {
      for (const k of ['uUpLights', 'uUpAim', 'uUpCount', 'uUpColor', 'uUpGain', 'uUpWave', 'uBounceCol', 'uBounce']) {
        shader.uniforms[k] = WINTER_SHARED[k];
      }
    }
    let vs = shader.vertexShader;
    vs = replaceOnce(vs, '#include <common>', `#include <common>\n${WINTER_VERT_PARS}`, 'vertex common');
    vs = replaceOnce(vs, '#include <worldpos_vertex>', `#include <worldpos_vertex>\n${WINTER_VERT_MAIN}`, 'worldpos_vertex');
    shader.vertexShader = vs;

    let fs = shader.fragmentShader;
    fs = replaceOnce(fs, '#include <common>', `#include <common>\n${WINTER_FRAG_PARS}`, 'fragment common');
    fs = replaceOnce(fs, '#include <color_fragment>', `#include <color_fragment>\n${WINTER_FRAG_ALBEDO}`, 'color_fragment');
    fs = replaceOnce(fs, '#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${WINTER_FRAG_ROUGH}`, 'roughnessmap_fragment');
    fs = replaceOnce(fs, '#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${WINTER_FRAG_METAL}`, 'metalnessmap_fragment');
    fs = replaceOnce(fs, '#include <lights_fragment_end>', `#include <lights_fragment_end>\n${WINTER_FRAG_LIGHT}`, 'lights_fragment_end');
    shader.fragmentShader = fs;
  };
  material.customProgramCacheKey = function winterCacheKey() {
    // A custom previous key wins; otherwise key on the previous hook's source so two
    // materials with different earlier hooks never share one program.
    const custom = typeof prevKey === 'function' && prevKey !== THREE.Material.prototype.customProgramCacheKey;
    const base = custom ? prevKey.call(this) : String(prevCompile || '');
    return `${base}|${keyTag}`;
  };
  material.needsUpdate = true;
  return material;
}
