// Decorations: filigree hand-painted glass baubles, 5 tiers of golden bead swags, glowing wax tree candles,
// cascading velvet & gold-trimmed 3D ribbon garlands + sculpted couture bows, hanging faceted crystal icicles
// & pierced gold snowflake medallions, grand octagonal carved-stone & antique-brass tree sanctuary plinth,
// clickable 5-ring living astrolabe crystal-star topper, and clickable gift boxes + warm antique base lanterns.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { H, I, ORB_Y, GOLDEN, GIFT_SPOTS, mulberry32, treeRadius, timeAtU, uAtY, clamp, smooth, easeOut, mix, GLSL_COMMON } from './util.js';
import { boughRadius } from './tree.js';

function createCanvas2D(w, h) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function makeFallbackTex(rgba, { srgb = true, wrapS = THREE.RepeatWrapping, wrapT = THREE.RepeatWrapping } = {}) {
  const tex = new THREE.DataTexture(new Uint8Array(rgba), 1, 1, THREE.RGBAFormat);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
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

// 512x128 Dior/Harrods couture velvet: brushed pile, double gold-thread braided selvedges & subtle snowflake damask.
// Packed linear bumpMap channels: R = embossed height, G = metallic gold embroidery mask, B = satin damask jacquard mask.
function createVelvetCoutureTextures() {
  const W = 512, Htex = 128;
  const optsC = { srgb: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping };
  const optsB = { srgb: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping };
  const colSurf = createCanvas2D(W, Htex);
  const bumpSurf = createCanvas2D(W, Htex);
  if (!colSurf || !bumpSurf) {
    return {
      map: makeFallbackTex([224, 216, 220, 255], optsC),
      bumpMap: makeFallbackTex([128, 0, 0, 255], optsB),
    };
  }
  const cCtx = colSurf.ctx;
  const bCtx = bumpSurf.ctx;
  const rng = mulberry32(9101);

  // Neutral-luminous cloth base so material.color tints cleanly for every theme & tree dress
  const grad = cCtx.createLinearGradient(0, 0, 0, Htex);
  grad.addColorStop(0.0, '#c8bfc2');
  grad.addColorStop(0.16, '#ded6d9');
  grad.addColorStop(0.50, '#eee7ea');
  grad.addColorStop(0.84, '#ded6d9');
  grad.addColorStop(1.0, '#c8bfc2');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, W, Htex);

  // Base bump height = 118, goldMask = 0, jacquardMask = 0
  bCtx.fillStyle = 'rgb(118, 0, 0)';
  bCtx.fillRect(0, 0, W, Htex);

  // Subtle brushed velvet pile micro-grain (seamless horizontally)
  for (let i = 0; i < 1400; i++) {
    const x = rng() * W, y = rng() * Htex;
    const len = 6 + rng() * 16;
    const bright = rng() > 0.5;
    cCtx.strokeStyle = bright ? 'rgba(255,250,252,0.06)' : 'rgba(60,30,38,0.08)';
    cCtx.lineWidth = 0.8 + rng() * 1.1;
    cCtx.beginPath(); cCtx.moveTo(x, y); cCtx.lineTo(x + len, y + (rng() - 0.5) * 2.2); cCtx.stroke();
    const hVal = Math.round(108 + rng() * 26);
    bCtx.strokeStyle = `rgb(${hVal}, 0, 0)`;
    bCtx.lineWidth = 1.0;
    bCtx.beginPath(); bCtx.moveTo(x, y); bCtx.lineTo(x + len * 0.7, y); bCtx.stroke();
  }

  // Subtle repeating damask snowflake medallions & scrolling vine lace down the velvet spine
  const drawSnowflakeMotif = (ctx, cx, cy, r, style, lw) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = style;
    ctx.fillStyle = style;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    for (let k = 0; k < 6; k++) {
      ctx.save();
      ctx.rotate((k * Math.PI) / 3);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r); ctx.stroke();
      for (const frac of [0.48, 0.76]) {
        const yy = -r * frac, bl = r * (frac < 0.6 ? 0.30 : 0.20);
        ctx.beginPath();
        ctx.moveTo(-bl * 0.72, yy - bl * 0.55); ctx.lineTo(0, yy); ctx.lineTo(bl * 0.72, yy - bl * 0.55);
        ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(0, -r - 1.4, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  };

  for (let i = 0; i < 4; i++) {
    const cx = 64 + i * 128;
    const cy = Htex * 0.5;
    // Tone-on-tone luminous velvet jacquard
    drawSnowflakeMotif(cCtx, cx, cy, 24, 'rgba(255,250,244,0.28)', 2.1);
    drawSnowflakeMotif(cCtx, cx, cy, 13, 'rgba(255,248,236,0.22)', 1.2);
    // Raised damask relief + satin jacquard mask (B=210) + whisper-fine gold shimmer (G=62)
    drawSnowflakeMotif(bCtx, cx, cy, 24, 'rgb(168, 56, 210)', 2.3);
    drawSnowflakeMotif(bCtx, cx, cy, 13, 'rgb(186, 86, 235)', 1.3);

    // Interlocking diamond-scroll trellis between medallions
    const mx = (cx + 64) % W;
    for (const target of [
      { ctx: cCtx, st: 'rgba(255,248,240,0.20)', lw: 1.4 },
      { ctx: bCtx, st: 'rgb(154, 48, 185)', lw: 1.6 },
    ]) {
      target.ctx.strokeStyle = target.st;
      target.ctx.lineWidth = target.lw;
      target.ctx.beginPath();
      target.ctx.moveTo(mx - 22, cy);
      target.ctx.quadraticCurveTo(mx, cy - 19, mx + 22, cy);
      target.ctx.quadraticCurveTo(mx, cy + 19, mx - 22, cy);
      target.ctx.stroke();
      target.ctx.fillStyle = target.st;
      target.ctx.beginPath(); target.ctx.arc(mx, cy, 3.0, 0, Math.PI * 2); target.ctx.fill();
    }
  }

  // Dual gold-thread braided selvedges + inner picot stitch beads along BOTH ribbon borders
  const borderBands = [
    { yOuter: 7, yInner: 15, yTrough: 20, yPicot: 24 },
    { yOuter: Htex - 7, yInner: Htex - 15, yTrough: Htex - 20, yPicot: Htex - 24 },
  ];
  for (const band of borderBands) {
    // Dark stitched couture seam trough beside gold braid
    cCtx.fillStyle = 'rgba(28, 12, 16, 0.42)';
    cCtx.fillRect(0, band.yTrough - 1.5, W, 3.0);
    bCtx.fillStyle = 'rgb(62, 0, 0)';
    bCtx.fillRect(0, band.yTrough - 1.5, W, 3.0);

    // Twin continuous metallic lurex gold braids
    for (const yLine of [band.yOuter, band.yInner]) {
      cCtx.fillStyle = '#fff5d8';
      cCtx.fillRect(0, yLine - 2.6, W, 5.2);
      bCtx.fillStyle = 'rgb(228, 255, 40)';
      bCtx.fillRect(0, yLine - 2.8, W, 5.6);
      // Twisted rope chevron stitches along each braid (seamless across 512px)
      for (let x = 0; x < W; x += 8) {
        cCtx.strokeStyle = 'rgba(135, 102, 46, 0.42)';
        cCtx.lineWidth = 1.4;
        cCtx.beginPath(); cCtx.moveTo(x, yLine - 2.6); cCtx.lineTo(x + 5, yLine + 2.6); cCtx.stroke();
        bCtx.strokeStyle = 'rgb(255, 255, 64)';
        bCtx.lineWidth = 1.8;
        bCtx.beginPath(); bCtx.moveTo(x + 2, yLine - 2.4); bCtx.lineTo(x + 6, yLine + 2.4); bCtx.stroke();
      }
    }
    // Delicate embroidered gold picot beading just inside the trough
    for (let x = 4; x < W; x += 12) {
      cCtx.fillStyle = 'rgba(255, 246, 214, 0.85)';
      cCtx.beginPath(); cCtx.arc(x, band.yPicot, 1.7, 0, Math.PI * 2); cCtx.fill();
      bCtx.fillStyle = 'rgb(232, 245, 90)';
      bCtx.beginPath(); bCtx.arc(x, band.yPicot, 2.0, 0, Math.PI * 2); bCtx.fill();
    }
  }

  return {
    map: finalizeCanvasTex(colSurf.canvas, optsC),
    bumpMap: finalizeCanvasTex(bumpSurf.canvas, optsB),
  };
}

// 512x512 Fabergé Baroque gold-wire scroll belt + diamond-cut guilloché crystal facets + polar starburst calyx.
// Packed linear bumpMap channels: R = relief height, G = metallic gold wirework mask, B = gem cabochon / facet sparkle mask.
function createFabergeBaubleTextures() {
  const W = 512, Htex = 512;
  const optsC = { srgb: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping };
  const optsB = { srgb: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping };
  const colSurf = createCanvas2D(W, Htex);
  const bumpSurf = createCanvas2D(W, Htex);
  if (!colSurf || !bumpSurf) {
    return {
      map: makeFallbackTex([235, 232, 228, 255], optsC),
      bumpMap: makeFallbackTex([128, 0, 0, 255], optsB),
    };
  }
  const cCtx = colSurf.ctx;
  const bCtx = bumpSurf.ctx;

  // Base glossy enamel & neutral height
  cCtx.fillStyle = '#e8e5e2';
  cCtx.fillRect(0, 0, W, Htex);
  bCtx.fillStyle = 'rgb(112, 0, 0)';
  bCtx.fillRect(0, 0, W, Htex);

  // 1) Upper & lower hemisphere diamond-cut guilloché crystal facets (seamless 16 columns)
  const cols = 16;
  const cellW = W / cols;
  const drawDiamondBand = (yStart, yEnd, rows) => {
    const cellH = (yEnd - yStart) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const cx = (c + (r % 2) * 0.5) * cellW;
        const cy = yStart + (r + 0.5) * cellH;
        const hw = cellW * 0.5, hh = cellH * 0.5;
        // Upper-left bright crystal facet vs lower-right deep facet
        cCtx.fillStyle = 'rgba(255,255,255,0.16)';
        cCtx.beginPath(); cCtx.moveTo(cx, cy - hh); cCtx.lineTo(cx + hw, cy); cCtx.lineTo(cx, cy); cCtx.closePath(); cCtx.fill();
        cCtx.fillStyle = 'rgba(255,255,255,0.08)';
        cCtx.beginPath(); cCtx.moveTo(cx, cy - hh); cCtx.lineTo(cx - hw, cy); cCtx.lineTo(cx, cy); cCtx.closePath(); cCtx.fill();
        cCtx.fillStyle = 'rgba(20,16,26,0.15)';
        cCtx.beginPath(); cCtx.moveTo(cx, cy + hh); cCtx.lineTo(cx + hw, cy); cCtx.lineTo(cx, cy); cCtx.closePath(); cCtx.fill();
        cCtx.fillStyle = 'rgba(20,16,26,0.09)';
        cCtx.beginPath(); cCtx.moveTo(cx, cy + hh); cCtx.lineTo(cx - hw, cy); cCtx.lineTo(cx, cy); cCtx.closePath(); cCtx.fill();

        // Raised diamond bevel wireframe + delicate micro-bead at intersection
        cCtx.strokeStyle = 'rgba(255,248,224,0.34)';
        cCtx.lineWidth = 1.2;
        cCtx.beginPath();
        cCtx.moveTo(cx, cy - hh); cCtx.lineTo(cx + hw, cy); cCtx.lineTo(cx, cy + hh); cCtx.lineTo(cx - hw, cy); cCtx.closePath();
        cCtx.stroke();

        bCtx.strokeStyle = 'rgb(168, 92, 118)';
        bCtx.lineWidth = 1.8;
        bCtx.beginPath();
        bCtx.moveTo(cx, cy - hh); bCtx.lineTo(cx + hw, cy); bCtx.lineTo(cx, cy + hh); bCtx.lineTo(cx - hw, cy); bCtx.closePath();
        bCtx.stroke();

        // Tiny gem cabochon pinpoint at every diamond lattice node
        cCtx.fillStyle = '#fff9eb';
        cCtx.beginPath(); cCtx.arc(cx, cy - hh, 2.2, 0, Math.PI * 2); cCtx.fill();
        bCtx.fillStyle = 'rgb(242, 155, 255)';
        bCtx.beginPath(); bCtx.arc(cx, cy - hh, 2.6, 0, Math.PI * 2); bCtx.fill();
      }
    }
  };
  drawDiamondBand(82, 186, 3);
  drawDiamondBand(326, 430, 3);

  // 2) Grand Equatorial Baroque Fabergé Filigree Waist Belt (y = 186 .. 326)
  // Deep shadow recess framing the raised metalwork belt for rich jewel contrast
  const beltGrad = cCtx.createLinearGradient(0, 182, 0, 330);
  beltGrad.addColorStop(0.0, 'rgba(18, 12, 18, 0.36)');
  beltGrad.addColorStop(0.16, 'rgba(30, 20, 28, 0.22)');
  beltGrad.addColorStop(0.50, 'rgba(12, 8, 16, 0.30)');
  beltGrad.addColorStop(0.84, 'rgba(30, 20, 28, 0.22)');
  beltGrad.addColorStop(1.0, 'rgba(18, 12, 18, 0.36)');
  cCtx.fillStyle = beltGrad;
  cCtx.fillRect(0, 182, W, 148);
  bCtx.fillStyle = 'rgb(84, 0, 0)';
  bCtx.fillRect(0, 188, W, 136);

  // Twin gilded milgrain pearl rails framing the equatorial waist belt
  for (const ry of [190, 202, 310, 322]) {
    const isOuter = ry === 190 || ry === 322;
    cCtx.fillStyle = '#fff6dc';
    cCtx.fillRect(0, ry - (isOuter ? 3.2 : 1.8), W, isOuter ? 6.4 : 3.6);
    bCtx.fillStyle = isOuter ? 'rgb(238, 255, 45)' : 'rgb(218, 255, 30)';
    bCtx.fillRect(0, ry - (isOuter ? 3.5 : 2.0), W, isOuter ? 7.0 : 4.0);
  }
  for (let x = 4; x < W; x += 8) {
    for (const ry of [196, 316]) {
      cCtx.fillStyle = '#fff9ea';
      cCtx.beginPath(); cCtx.arc(x, ry, 2.3, 0, Math.PI * 2); cCtx.fill();
      bCtx.fillStyle = 'rgb(252, 255, 175)';
      bCtx.beginPath(); bCtx.arc(x, ry, 2.6, 0, Math.PI * 2); bCtx.fill();
    }
  }

  // 8 Repeating Imperial Baroque Filigree Cartouches + Intertwined S/C Volute Scrolls
  const repeats = 8;
  const span = W / repeats;
  const midY = 256;
  const drawScrollPattern = (ctx, strokeCol, fillCol, gemCol, lw) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < repeats; i++) {
      const cx = (i + 0.5) * span;
      // Central scalloped Baroque diamond-oval cartouche frame
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = lw * 1.15;
      ctx.beginPath();
      ctx.moveTo(cx, midY - 40);
      ctx.bezierCurveTo(cx + 18, midY - 34, cx + 24, midY - 14, cx + 23, midY);
      ctx.bezierCurveTo(cx + 24, midY + 14, cx + 18, midY + 34, cx, midY + 40);
      ctx.bezierCurveTo(cx - 18, midY + 34, cx - 24, midY + 14, cx - 23, midY);
      ctx.bezierCurveTo(cx - 24, midY - 14, cx - 18, midY - 34, cx, midY - 40);
      ctx.stroke();

      // Inner filigree rosette ring inside cartouche
      ctx.lineWidth = lw * 0.65;
      ctx.beginPath(); ctx.ellipse(cx, midY, 13, 21, 0, 0, Math.PI * 2); ctx.stroke();

      // Paired symmetrical Baroque C-scroll & S-scroll volutes linking neighbor cartouches
      ctx.lineWidth = lw * 0.92;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(cx + sx * 21, midY + sy * 10);
          ctx.bezierCurveTo(
            cx + sx * 31, midY + sy * 16,
            cx + sx * 32, midY + sy * 41,
            cx + sx * 18, midY + sy * 43
          );
          ctx.bezierCurveTo(
            cx + sx * 10, midY + sy * 44,
            cx + sx * 9, midY + sy * 31,
            cx + sx * 16, midY + sy * 30
          );
          ctx.stroke();
        }
        // Horizontal filigree bridge fleur-de-lis between adjacent medallions
        const bx = cx + sx * (span * 0.5);
        ctx.beginPath();
        ctx.moveTo(bx, midY - 26); ctx.lineTo(bx, midY + 26);
        ctx.moveTo(bx - 7, midY); ctx.lineTo(bx + 7, midY);
        ctx.stroke();
      }
      // Crown & nadir acanthus trefoil tips
      ctx.fillStyle = fillCol;
      for (const sy of [-1, 1]) {
        ctx.beginPath(); ctx.arc(cx, midY + sy * 43, 3.4, 0, Math.PI * 2); ctx.fill();
      }
      // Luminous central diamond-pearl cabochon + side jewel bosses
      ctx.fillStyle = gemCol;
      ctx.beginPath(); ctx.ellipse(cx, midY, 6.2, 8.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + span * 0.5, midY, 3.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  };
  // Recessed dark drop-shadow pass for 3D embossed openwork feel
  cCtx.save(); cCtx.translate(1.5, 2.0);
  drawScrollPattern(cCtx, 'rgba(15, 8, 12, 0.52)', 'rgba(15, 8, 12, 0.52)', 'rgba(15, 8, 12, 0.45)', 4.2);
  cCtx.restore();
  // Bright gold filigree highlight pass
  drawScrollPattern(cCtx, '#fff5d4', '#fff7e0', '#ffffff', 3.4);
  // Linear bumpMap pass: R=244 raised wire, G=255 pure gold metallic mask, B=255 on gem cabochons
  drawScrollPattern(bCtx, 'rgb(242, 255, 65)', 'rgb(248, 255, 95)', 'rgb(255, 40, 255)', 3.8);

  // 3) Polar Imperial Starburst Calyx Rosettes (top y < 82 & bottom y > 430)
  for (const isTop of [true, false]) {
    const yBase = isTop ? 0 : Htex;
    const dir = isTop ? 1 : -1;
    cCtx.fillStyle = '#fff3cf';
    cCtx.fillRect(0, isTop ? 0 : Htex - 36, W, 36);
    bCtx.fillStyle = 'rgb(236, 255, 45)';
    bCtx.fillRect(0, isTop ? 0 : Htex - 36, W, 36);
    for (let i = 0; i < 16; i++) {
      const px = (i + 0.5) * (W / 16);
      for (const tgt of [
        { ctx: cCtx, st: '#fff5da', lw: 2.6 },
        { ctx: bCtx, st: 'rgb(240, 255, 85)', lw: 3.0 },
      ]) {
        tgt.ctx.strokeStyle = tgt.st;
        tgt.ctx.fillStyle = tgt.st;
        tgt.ctx.lineWidth = tgt.lw;
        tgt.ctx.beginPath();
        tgt.ctx.moveTo(px - 10, yBase + dir * 34);
        tgt.ctx.quadraticCurveTo(px, yBase + dir * 78, px + 10, yBase + dir * 34);
        tgt.ctx.stroke();
        tgt.ctx.beginPath(); tgt.ctx.arc(px, yBase + dir * 72, 2.8, 0, Math.PI * 2); tgt.ctx.fill();
      }
    }
  }

  return {
    map: finalizeCanvasTex(colSurf.canvas, optsC),
    bumpMap: finalizeCanvasTex(bumpSurf.canvas, optsB),
  };
}

function standard(params) {
  const mat = new THREE.MeshStandardMaterial(params);
  mat.customProgramCacheKey = () => 'deco_std_215';
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight = clamp(outgoingLight, 0.0, 2.15);\n#include <opaque_fragment>');
  };
  return mat;
}

// Couture velvet cloth with gold-thread embroidered selvedges, damask satin contrast, grazing rimVelvet luster,
// and optional spiral-peel unwind + golden stardust dissolve during tree -> galaxy/heart transitions.
function velvet(params, tint, goldHex = 0xf4cd6e, opts = {}) {
  const mat = new THREE.MeshStandardMaterial(params);
  const fibres = new THREE.Color(tint);
  const goldCol = new THREE.Color(goldHex);
  const ribbonMorph = !!opts.ribbonMorph;
  const morphU = ribbonMorph ? { uRibGal: { value: 0 }, uRibHeart: { value: 0 }, uRibTime: { value: 0 } } : null;
  mat.customProgramCacheKey = () => (ribbonMorph ? 'deco_velvet_morph_v19' : 'deco_velvet_v19');
  mat.onBeforeCompile = shader => {
    shader.uniforms.uFibres = { value: fibres };
    shader.uniforms.uGoldThread = { value: goldCol };
    if (ribbonMorph) {
      shader.uniforms.uRibGal = morphU.uRibGal;
      shader.uniforms.uRibHeart = morphU.uRibHeart;
      shader.uniforms.uRibTime = morphU.uRibTime;
      shader.vertexShader = `uniform float uRibGal, uRibHeart, uRibTime;\nvarying float vRibDissolve;\n` +
        shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          vRibDissolve = 0.0;
          float ribChaos = max(uRibGal, uRibHeart);
          if (ribChaos > 0.001) {
            float wy = transformed.y + 5.2;
            float hFrac = clamp(wy / 12.6, 0.0, 1.0);
            float gLag = clamp(uRibGal * 1.36 - hFrac * 0.24, 0.0, 1.0);
            float gK = gLag * gLag * (3.0 - 2.0 * gLag);
            float hLag = clamp(uRibHeart * 1.36 - (1.0 - hFrac) * 0.22, 0.0, 1.0);
            float hK = hLag * hLag * (3.0 - 2.0 * hLag);
            float rk = max(gK, hK);
            float rAng = rk * (1.0 - rk) * (3.6 + 1.4 * hFrac) + rk * 1.35;
            float cA = cos(rAng), sA = sin(rAng);
            float rScale = 1.0 + rk * 0.72;
            vec2 rxz = vec2(transformed.x * cA - transformed.z * sA, transformed.x * sA + transformed.z * cA) * rScale;
            transformed.x = rxz.x;
            transformed.z = rxz.y;
            transformed.y += rk * (1.0 - rk) * 1.35;
            vRibDissolve = smoothstep(0.46, 0.90, rk);
          }`);
    }
    const fragHeader = (ribbonMorph ? 'varying float vRibDissolve;\n' : '') + 'uniform vec3 uFibres, uGoldThread;\n';
    shader.fragmentShader = fragHeader + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float vGoldMask = 0.0;
        float vJacqMask = 0.0;
        #ifdef USE_BUMPMAP
          vec3 velMask = texture2D(bumpMap, vBumpMapUv).rgb;
          vGoldMask = velMask.g;
          vJacqMask = velMask.b;
          diffuseColor.rgb = mix(diffuseColor.rgb, uGoldThread, vGoldMask);
          diffuseColor.rgb *= (1.0 + 0.14 * vJacqMask * (1.0 - vGoldMask));
        #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor * (1.0 - 0.18 * vJacqMask), 0.20, vGoldMask);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.94, vGoldMask);`)
      .replace('#include <opaque_fragment>', `
        float vNdv = clamp(abs(dot(normal, geometryViewDir)), 0.0, 1.0);
        float rimVelvet = pow(1.0 - vNdv, 2.35);
        outgoingLight += uFibres * (0.28 * rimVelvet * (1.0 - 0.85 * vGoldMask) * (0.88 + 0.30 * vJacqMask));
        outgoingLight += uGoldThread * (0.14 * vGoldMask * (0.45 + 0.55 * rimVelvet));
        ${ribbonMorph ? `
        if (vRibDissolve > 0.001) {
          float spNoise = fract(sin(dot(floor(gl_FragCoord.xy * 0.5), vec2(12.9898, 78.233))) * 43758.5453);
          if (vRibDissolve > 0.96 || vRibDissolve > spNoise) discard;
          float sparkEdge = smoothstep(0.14, 0.0, spNoise - vRibDissolve);
          outgoingLight += uGoldThread * (sparkEdge * 1.45);
        }` : ''}
        outgoingLight = clamp(outgoingLight, 0.0, 2.15);
        #include <opaque_fragment>`);
  };
  return { mat, fibres, goldCol, morphU };
}

// Fabergé jeweled bauble material: deep guilloché enamel + metallic Baroque gold-wire belt + gem cabochons.
function fabergeBauble(params, goldHex, beltGain = 1.0, pearlGlow = 0.0) {
  const mat = new THREE.MeshStandardMaterial(params);
  const goldCol = new THREE.Color(goldHex);
  mat.customProgramCacheKey = () => 'deco_faberge_v19';
  mat.onBeforeCompile = shader => {
    shader.uniforms.uFabGold = { value: goldCol };
    shader.uniforms.uBeltGain = { value: beltGain };
    shader.uniforms.uPearlGlow = { value: pearlGlow };
    shader.fragmentShader = 'uniform vec3 uFabGold;\nuniform float uBeltGain, uPearlGlow;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float fWireK = 0.0;
        float fGemK = 0.0;
        float fFacetK = 0.0;
        #ifdef USE_BUMPMAP
          vec3 fabM = texture2D(bumpMap, vBumpMapUv).rgb;
          fWireK = clamp(fabM.g * uBeltGain, 0.0, 1.0);
          fGemK = smoothstep(0.62, 0.96, fabM.b);
          fFacetK = fabM.b * (1.0 - fGemK);
          diffuseColor.rgb = mix(diffuseColor.rgb, uFabGold, fWireK);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.99, 0.97, 0.93), fGemK * 0.85);
        #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.13, fWireK);
        roughnessFactor = mix(roughnessFactor, 0.06, fGemK);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.96, fWireK);
        metalnessFactor = mix(metalnessFactor, 0.25, fGemK);`)
      .replace('#include <opaque_fragment>', `
        float fNdv = clamp(abs(dot(normal, geometryViewDir)), 0.0, 1.0);
        float fRim = pow(1.0 - fNdv, 3.1);
        outgoingLight += mix(uFabGold, vec3(1.0, 0.96, 0.88), 0.45 + 0.45 * uPearlGlow) * fRim * (0.14 + 0.18 * uPearlGlow);
        outgoingLight += vec3(1.0, 0.97, 0.90) * (fGemK * 0.32 + fFacetK * 0.07 * fRim);
        outgoingLight = clamp(outgoingLight, 0.0, 2.15);
        #include <opaque_fragment>`);
  };
  return { mat, goldCol };
}

const _g = [0, 0, 0], _h = [0, 0, 0];
function rotY(p, a) { const c = Math.cos(a), s = Math.sin(a); const x = p[0] * c - p[2] * s, z = p[0] * s + p[2] * c; p[0] = x; p[2] = z; return p; }
export function galaxyJS(s1, s2, s3, S, out) {
  const arm = Math.floor(s1 * 3), r = 2.6 + Math.pow(s2, 0.7) * 15;
  const a = arm * 2.0944 + r * 0.30 + (s3 - 0.5) * (0.9 + 6 / r) + S.time * (0.50 / (0.4 + r * 0.12));
  let x = Math.cos(a) * r, y = (s3 - 0.5) * (1.8 - r * 0.05) + Math.sin(a * 2 + s1 * 9) * 0.35, z = Math.sin(a) * r;
  const c = Math.cos(0.55), s = Math.sin(0.55);
  const y2 = y * c - z * s, z2 = y * s + z * c;
  out[0] = x; out[1] = y2; out[2] = z2; rotY(out, S.viewRot); out[1] += 6.4;
  return out;
}
export function heartJS(s1, s2, s3, S, out) {
  const t = s1 * Math.PI * 2; const fill = s2 < 0.62 ? 1 : 0.25 + 0.75 * Math.sqrt(Math.max(0, (s2 - 0.62) / 0.38));
  const x = 16 * Math.pow(Math.sin(t), 3), y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  const sc = 0.40 * fill;
  out[0] = x * sc; out[1] = y * sc; out[2] = (s3 - 0.5) * (fill < 1 ? 1.8 : 0.55);
  rotY(out, S.viewRot); out[1] += 6.8; return out;
}
export function morphJS(tx, ty, tz, tA, s1, s2, s3, S, out) {
  const ki = clamp((S.intro - tA) / 0.95, 0, 1);
  const ci = 1 - ki * ki * (3 - 2 * ki);
  const hFrac = clamp(ty / 12.6, 0, 1);
  const stagger = hFrac * 0.24 + s3 * 0.10;
  const gLag = clamp(S.gal * 1.36 - stagger, 0, 1);
  const gK = gLag * gLag * (3 - 2 * gLag);
  let chaos = Math.max(ci, gK);
  galaxyJS(s1, s2, s3, S, _g);
  const swirl = chaos * (1 - chaos) * (3.6 + 1.4 * hFrac);
  const lift = chaos * (1 - chaos) * (1.15 + 0.65 * s2);
  out[0] = mix(tx, _g[0], chaos); out[1] = mix(ty, _g[1], chaos); out[2] = mix(tz, _g[2], chaos);
  out[1] -= 6.0; rotY(out, swirl); out[1] += 6.0 + lift;
  const hs1 = s1 * 3.7 + s2;
  heartJS(hs1 - Math.floor(hs1), s2, s3, S, _h);
  const hLag = clamp(S.heart * 1.36 - (1 - hFrac) * 0.22 - s3 * 0.12, 0, 1);
  const hk = hLag * hLag * (3 - 2 * hLag);
  const hSwirl = hk * (1 - hk) * 2.8;
  out[0] = mix(out[0], _h[0], hk); out[1] = mix(out[1], _h[1], hk); out[2] = mix(out[2], _h[2], hk);
  out[1] -= 6.4; rotY(out, hSwirl); out[1] += 6.4;
  chaos = Math.max(chaos, hk);
  return chaos;
}

const pop = (t, t0, d = 0.45) => { const k = clamp((t - t0) / d); if (k <= 0) return 0; return 1 + Math.sin(k * Math.PI) * 0.35 * (1 - k) + (easeOut(k) - 1); };

// Safely merge heterogeneous Three.js BufferGeometries by normalizing index & attributes
function mergeClean(geos, keepUv = false) {
  const list = [];
  for (const raw of geos) {
    if (!raw) continue;
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!keepUv && g.attributes.uv) g.deleteAttribute('uv');
    list.push(g);
  }
  const merged = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  return merged;
}

// Sweep a cushioned 3D velvet ribbon band (with arc-length embroidery UVs) + dual metallic gold piping borders
function buildTrimmedRibbonStrip(points, outNormals, halfWidths, thickness = 0.013, edgeR = 0.011, closed = false, sash = false) {
  const n = points.length;
  const T = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();
  const prev = new THREE.Vector3();
  const frames = [];
  let arcLen = 0;
  let hwSum = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) arcLen += points[i].distanceTo(points[i - 1]);
    hwSum += halfWidths[i];
    const p0 = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const p1 = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    T.subVectors(p1, p0);
    if (T.lengthSq() < 1e-10) T.set(0, -1, 0);
    T.normalize();
    N.copy(outNormals[i]);
    B.crossVectors(T, N);
    if (B.lengthSq() < 1e-8) {
      prev.set(0, 1, 0);
      B.crossVectors(T, prev);
      if (B.lengthSq() < 1e-8) B.set(1, 0, 0);
    }
    B.normalize();
    N.crossVectors(B, T).normalize();
    frames.push({ p: points[i], B: B.clone(), N: N.clone(), hw: halfWidths[i], arc: arcLen });
  }

  // Texture aspect is 512x128 (4:1): 1 u-repeat spans ~4 ribbon widths so snowflakes stay round & crisp
  const uvPeriod = Math.max(0.18, (hwSum / Math.max(1, n)) * 8.0);
  const vPos = [], vUv = [], vIdx = [];
  const stride = sash ? 3 : 4;
  for (const { p, B: b, N: nm, hw, arc } of frames) {
    const th = thickness * clamp(hw / 0.055, 0.55, 1.35);
    const u = arc / uvPeriod;
    if (sash) {
      for (let k = 0; k < 3; k++) {
        const s = k - 1;
        const camber = th * (1 - s * s);
        vPos.push(
          p.x + b.x * (s * hw) + nm.x * camber,
          p.y + b.y * (s * hw) + nm.y * camber,
          p.z + b.z * (s * hw) + nm.z * camber
        );
        vUv.push(u, k * 0.5);
      }
    } else {
      vPos.push(
        p.x - b.x * hw, p.y - b.y * hw, p.z - b.z * hw,
        p.x + nm.x * th, p.y + nm.y * th, p.z + nm.z * th,
        p.x + b.x * hw, p.y + b.y * hw, p.z + b.z * hw,
        p.x - nm.x * th * 0.55, p.y - nm.y * th * 0.55, p.z - nm.z * th * 0.55
      );
      vUv.push(u, 0.0, u, 0.5, u, 1.0, u, 0.5);
    }
  }
  const segs = closed ? n : n - 1;
  const quadCount = sash ? stride - 1 : stride;
  for (let i = 0; i < segs; i++) {
    const a = i * stride, c = ((i + 1) % n) * stride;
    for (let k = 0; k < quadCount; k++) {
      const k2 = (k + 1) % stride;
      // Consistent outward (+N) winding for both sash and closed couture bow cross-sections
      vIdx.push(a + k, c + k2, c + k, a + k, a + k2, c + k2);
    }
  }
  const velvet = new THREE.BufferGeometry();
  velvet.setAttribute('position', new THREE.Float32BufferAttribute(vPos, 3));
  velvet.setAttribute('uv', new THREE.Float32BufferAttribute(vUv, 2));
  velvet.setIndex(vIdx);
  velvet.computeVertexNormals();

  // Dual stitched gold piping beads running cleanly along both edges (-hw, +hw)
  const gPos = [], gIdx = [];
  const pipeSides = 3;
  let baseVert = 0;
  for (const side of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const { p, B: b, N: nm, hw } = frames[i];
      const er = edgeR * clamp(hw / 0.055, 0.65, 1.25);
      const cx = p.x + b.x * side * (hw + er * 0.28);
      const cy = p.y + b.y * side * (hw + er * 0.28);
      const cz = p.z + b.z * side * (hw + er * 0.28);
      for (let k = 0; k < pipeSides; k++) {
        const ang = (k / pipeSides) * Math.PI * 2 + Math.PI * 0.25;
        const cb = Math.cos(ang) * er, cn = Math.sin(ang) * er;
        gPos.push(cx + b.x * cb + nm.x * cn, cy + b.y * cb + nm.y * cn, cz + b.z * cb + nm.z * cn);
      }
    }
    for (let i = 0; i < segs; i++) {
      const a = baseVert + i * pipeSides, c = baseVert + ((i + 1) % n) * pipeSides;
      for (let k = 0; k < pipeSides; k++) {
        const k2 = (k + 1) % pipeSides;
        gIdx.push(a + k, c + k, c + k2, a + k, c + k2, a + k2);
      }
    }
    baseVert += n * pipeSides;
  }
  const gold = new THREE.BufferGeometry();
  gold.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
  gold.setIndex(gIdx);
  gold.computeVertexNormals();
  return { velvet, gold };
}

// Sculpted Parisian couture 3D velvet bow (plump cinched knot + 4 deep pillowy 3D loops + 2 billowing swallowtail tails)
function buildCoutureBowGeometries() {
  const vParts = [], gParts = [];
  // Plump cinched velvet knot + metallic gold waist collar with full 3D depth
  const knot = new THREE.SphereGeometry(0.078, 8, 6);
  knot.scale(1.16, 1.02, 1.06);
  // Keep knot UVs inside the central jacquard velvet band so selvedges never pinch at the poles
  const kUv = knot.attributes.uv;
  for (let i = 0; i < kUv.count; i++) kUv.setXY(i, kUv.getX(i) * 0.65, 0.26 + kUv.getY(i) * 0.48);
  vParts.push(knot);
  const clasp = new THREE.TorusGeometry(0.074, 0.013, 5, 12);
  clasp.scale(1.08, 1.02, 0.96);
  gParts.push(clasp);

  // 4 sculpted 3D ribbon loops (deep outward billowing arch so every bow reads as lush 3D couture, never a flat sticker)
  const loopSpecs = [
    { side: 1, spanX: 0.33, liftY: 0.165, bulgeZ: 0.178, maxW: 0.088, tiltY: 0.05, twist: 0.24 },
    { side: -1, spanX: 0.33, liftY: 0.165, bulgeZ: 0.178, maxW: 0.088, tiltY: 0.05, twist: 0.24 },
    { side: 1, spanX: 0.23, liftY: 0.210, bulgeZ: 0.220, maxW: 0.070, tiltY: 0.24, twist: 0.32 },
    { side: -1, spanX: 0.23, liftY: 0.210, bulgeZ: 0.220, maxW: 0.070, tiltY: 0.24, twist: 0.32 },
  ];
  for (const sp of loopSpecs) {
    const pts = [], nrms = [], hws = [];
    const M = 10;
    for (let i = 0; i <= M; i++) {
      const u = i / M;
      const th = u * Math.PI * 2;
      const lobe = Math.sin(u * Math.PI); // 0 at knot, 1 at outer loop lobe
      const fold = Math.cos(th); // +1 front crest of loop, -1 rear return behind knot
      const x = sp.side * (0.024 + sp.spanX * Math.pow(lobe, 0.78));
      const y = sp.liftY * Math.sin(th) * (0.68 + 0.32 * lobe) + sp.tiltY * lobe * 0.42;
      const z = 0.036 + sp.bulgeZ * Math.pow(lobe, 0.95) * (0.64 + 0.36 * fold);
      pts.push(new THREE.Vector3(x, y, z));
      nrms.push(new THREE.Vector3(
        sp.side * (0.28 + sp.twist * fold) * lobe,
        0.26 * Math.sin(th),
        0.92 + 0.22 * fold,
      ).normalize());
      hws.push(0.022 + sp.maxW * Math.pow(lobe, 0.72));
    }
    const { velvet, gold } = buildTrimmedRibbonStrip(pts, nrms, hws, 0.022, 0.010, false);
    vParts.push(velvet); gParts.push(gold);
  }

  // 2 gracefully draped flowing 3D S-curved swallowtail tails
  for (const side of [-1, 1]) {
    const pts = [], nrms = [], hws = [];
    const M = 9;
    for (let i = 0; i <= M; i++) {
      const u = i / M;
      const x = side * (0.032 + 0.172 * Math.pow(u, 0.84) + Math.sin(u * Math.PI * 1.7) * 0.032);
      const y = -0.02 - 0.60 * u;
      const z = 0.056 + Math.sin(u * Math.PI) * 0.132 + Math.sin(u * Math.PI * 2.0) * 0.026 - u * 0.042;
      pts.push(new THREE.Vector3(x, y, z));
      nrms.push(new THREE.Vector3(
        side * (0.18 + 0.14 * Math.cos(u * Math.PI)),
        0.18 + 0.12 * Math.sin(u * Math.PI),
        1.0,
      ).normalize());
      // Flared ribbon tapering gently toward a swallowtail notch at the very tip
      const flare = 0.028 + 0.056 * Math.pow(u, 0.60);
      const notch = u > 0.88 ? 1.0 - (u - 0.88) / 0.12 * 0.55 : 1.0;
      hws.push(flare * notch);
    }
    const { velvet, gold } = buildTrimmedRibbonStrip(pts, nrms, hws, 0.019, 0.0095, false);
    vParts.push(velvet); gParts.push(gold);
  }
  return { velvetGeo: mergeClean(vParts, true), goldGeo: mergeClean(gParts) };
}

// Faceted 8-flute twisted diamond-cut crystal icicle prism + fine gold wire hanger (origin = branch tip hook at y=0)
function buildIcicleGeometries() {
  const hParts = [
    new THREE.TorusGeometry(0.016, 0.004, 4, 8).translate(0, -0.006, 0),
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.142, 4).translate(0, -0.080, 0),
    new THREE.ConeGeometry(0.036, 0.048, 6).translate(0, -0.170, 0),
    new THREE.TorusGeometry(0.034, 0.0065, 4, 10).rotateX(Math.PI / 2).translate(0, -0.194, 0),
  ];

  // Upper faceted briolette diamond bead + chamfered crystal collar + 8-sided twisted ice-diamond prism
  const cParts = [
    new THREE.OctahedronGeometry(0.039, 0).scale(1.04, 1.24, 1.04).translate(0, -0.228, 0),
    new THREE.OctahedronGeometry(0.024, 0).scale(1.12, 0.72, 1.12).rotateY(Math.PI / 4).translate(0, -0.272, 0),
  ];
  const rings = [
    { y: -0.285, r: 0.020, tw: 0.00 },
    { y: -0.320, r: 0.056, tw: 0.24 },
    { y: -0.392, r: 0.047, tw: 0.60 },
    { y: -0.478, r: 0.036, tw: 0.98 },
    { y: -0.576, r: 0.022, tw: 1.38 },
    { y: -0.668, r: 0.009, tw: 1.72 },
    { y: -0.715, r: 0.0012, tw: 1.92 },
  ];
  const sides = 8;
  const pos = [], idx = [];
  for (const rg of rings) {
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2 + rg.tw;
      // Alternating subtle ridge depth sharpens diamond-cut ice facets
      const flute = k % 2 === 0 ? 1.05 : 0.93;
      pos.push(Math.cos(a) * rg.r * flute, rg.y, Math.sin(a) * rg.r * flute);
    }
  }
  for (let ri = 0; ri < rings.length - 1; ri++) {
    const a0 = ri * sides, b0 = (ri + 1) * sides;
    for (let k = 0; k < sides; k++) {
      const k2 = (k + 1) % sides;
      idx.push(a0 + k, b0 + k2, b0 + k, a0 + k, a0 + k2, b0 + k2);
    }
  }
  const prism = new THREE.BufferGeometry();
  prism.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  prism.setIndex(idx);
  const flatPrism = prism.toNonIndexed();
  flatPrism.computeVertexNormals();
  prism.dispose();
  cParts.push(flatPrism);

  return { hangerGeo: mergeClean(hParts), crystalGeo: mergeClean(cParts) };
}

// Ornate pierced golden snowflake / 12-ray baroque star medallion + inset central crystal gem (origin = hook y=0)
function buildSnowflakeGeometries() {
  const cy = -0.34;
  const gParts = [
    new THREE.TorusGeometry(0.015, 0.0038, 4, 8).translate(0, -0.005, 0),
    new THREE.CylinderGeometry(0.0042, 0.0042, 0.135, 4).translate(0, -0.075, 0),
    new THREE.TorusGeometry(0.018, 0.005, 4, 8).translate(0, cy + 0.195, 0),
    // Outer & inner pierced filigree halo rings
    new THREE.TorusGeometry(0.184, 0.0085, 4, 16).translate(0, cy, 0),
    new THREE.TorusGeometry(0.088, 0.007, 4, 12).translate(0, cy, 0),
  ];
  const gemParts = [
    new THREE.OctahedronGeometry(0.044, 0).scale(1, 1, 0.56).translate(0, cy, 0),
  ];

  // 6 primary pierced diamond snowflake rays with chevron barbs + tip crystal studs
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const ray = new THREE.OctahedronGeometry(0.018, 0);
    ray.scale(0.85, 5.4, 0.45);
    ray.translate(0, 0.105, 0);
    ray.rotateZ(a);
    ray.translate(0, cy, 0);
    gParts.push(ray);

    for (const s of [-1, 1]) {
      const barb = new THREE.BoxGeometry(0.011, 0.068, 0.011);
      barb.translate(0, 0.032, 0);
      barb.rotateZ(s * 0.68);
      barb.translate(0, 0.118, 0);
      barb.rotateZ(a);
      barb.translate(0, cy, 0);
      gParts.push(barb);
    }
    const tipGem = new THREE.OctahedronGeometry(0.017, 0);
    tipGem.scale(0.85, 1.15, 0.6);
    tipGem.translate(0, 0.198, 0);
    tipGem.rotateZ(a);
    tipGem.translate(0, cy, 0);
    gemParts.push(tipGem);
  }
  // 6 secondary star rays between primary spokes
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * Math.PI * 2;
    const sub = new THREE.OctahedronGeometry(0.013, 0);
    sub.scale(0.85, 4.7, 0.42);
    sub.translate(0, 0.072, 0);
    sub.rotateZ(a);
    sub.translate(0, cy, 0);
    gParts.push(sub);
  }
  return { goldGeo: mergeClean(gParts), gemGeo: mergeClean(gemParts) };
}

// Fine gilded astrolabe vernier degree-ticks, pierced filigree inner hoop & star studs on each celestial ring
function buildAstrolabeRingTrim(radius, tubeR, tickCount, studCount, hasInnerFiligree = false, cardinalGems = false) {
  const goldParts = [];
  const gemParts = [];
  for (let i = 0; i < tickCount; i++) {
    const a = (i / tickCount) * Math.PI * 2;
    const cardinal = i % 6 === 0;
    const major = i % 2 === 0;
    const len = cardinal ? tubeR * 3.1 : major ? tubeR * 2.15 : tubeR * 1.25;
    const w = cardinal ? 0.015 : major ? 0.010 : 0.0065;
    const tick = new THREE.BoxGeometry(len, w, tubeR * 1.50);
    tick.translate(radius + tubeR * 0.52 + len * 0.36, 0, 0);
    tick.rotateZ(a);
    goldParts.push(tick);
    // Matching inner brass degree pointer on cardinal divisions
    if (cardinal) {
      const ptr = new THREE.OctahedronGeometry(tubeR * 0.92, 0);
      ptr.scale(1.65, 0.55, 0.55);
      ptr.translate(radius - tubeR * 1.35, 0, 0);
      ptr.rotateZ(a);
      goldParts.push(ptr);
    }
  }
  for (let i = 0; i < studCount; i++) {
    const a = (i / studCount) * Math.PI * 2;
    const stud = new THREE.OctahedronGeometry(tubeR * 1.44, 0);
    stud.scale(1.28, 1.28, 0.76);
    stud.translate(radius, 0, 0);
    stud.rotateZ(a);
    goldParts.push(stud);
    // Tiny collar bezel hugging every astrolabe star stud
    const bezel = new THREE.TorusGeometry(tubeR * 1.15, tubeR * 0.24, 4, 7);
    bezel.rotateY(Math.PI / 2);
    bezel.translate(radius, 0, 0);
    bezel.rotateZ(a);
    goldParts.push(bezel);
    if (cardinalGems) {
      const gp = new THREE.OctahedronGeometry(tubeR * 1.42, 0);
      gp.scale(1.72, 0.88, 0.88);
      gp.translate(radius + tubeR * 2.65, 0, 0);
      gp.rotateZ(a);
      gemParts.push(gp);
    }
  }
  if (hasInnerFiligree) {
    goldParts.push(new THREE.TorusGeometry(radius - 0.068, 0.0065, 4, 44));
    goldParts.push(new THREE.TorusGeometry(radius - 0.036, 0.0042, 4, 44));
    for (let i = 0; i < studCount; i++) {
      const a = (i / studCount) * Math.PI * 2;
      const strut = new THREE.CylinderGeometry(0.0048, 0.0048, 0.068, 4);
      strut.rotateZ(Math.PI / 2);
      strut.translate(radius - 0.034, 0, 0);
      strut.rotateZ(a);
      goldParts.push(strut);
    }
  }
  return {
    goldGeo: mergeClean(goldParts),
    gemGeo: gemParts.length ? mergeClean(gemParts) : null,
  };
}

// Sculpted dual-layer 3D teardrop wax-candle flame (aLayer=0 incandescent white-gold core + aLayer=1 warm amber outer veil)
function buildTeardropFlameGeo() {
  const buildDrop = (profile, segs, layerVal) => {
    const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
    const raw = new THREE.LatheGeometry(pts, segs);
    const g = raw.index ? raw.toNonIndexed() : raw;
    if (raw.index) raw.dispose();
    g.computeVertexNormals();
    if (g.attributes.uv) g.deleteAttribute('uv');
    const pos = g.attributes.position;
    const minY = profile[0][1], maxY = profile[profile.length - 1][1];
    const invSpan = 1 / Math.max(1e-5, maxY - minY);
    const layerArr = new Float32Array(pos.count).fill(layerVal);
    const relYArr = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) relYArr[i] = clamp((pos.getY(i) - minY) * invSpan, 0, 1);
    g.setAttribute('aLayer', new THREE.BufferAttribute(layerArr, 1));
    g.setAttribute('aRelY', new THREE.BufferAttribute(relYArr, 1));
    return g;
  };
  const inner = buildDrop([
    [0.0001, 0.292], [0.011, 0.304], [0.0185, 0.324], [0.017, 0.348],
    [0.011, 0.372], [0.0045, 0.390], [0.0001, 0.404],
  ], 6, 0.0);
  const outer = buildDrop([
    [0.0001, 0.282], [0.022, 0.298], [0.040, 0.328], [0.041, 0.362],
    [0.031, 0.398], [0.018, 0.432], [0.007, 0.458], [0.0001, 0.476],
  ], 7, 1.0);
  const merged = mergeGeometries([inner, outer], false);
  inner.dispose(); outer.dispose();
  return merged;
}

// Sculpted deep-pleated velvet tree skirt with scalloped double-gold embroidered hem & 3D antique-brass cord piping
function buildTreeSkirtGeometries() {
  const radRings = 10, angSegs = 72;
  const rIn = 0.35;
  const skirtOuterR = (a) => 2.48 + 0.14 * Math.cos(12 * a) + 0.03 * Math.cos(24 * a);
  const skirtY = (t, a) => {
    const collar = 0.25 * Math.pow(1 - t, 2.3);
    const drape = (0.046 * (0.5 + 0.5 * Math.cos(12 * a)) + 0.014 * (0.5 + 0.5 * Math.cos(24 * a + 0.6)))
      * Math.sin(t * Math.PI * 0.92);
    const hemLip = 0.024 * Math.sin(clamp((t - 0.85) / 0.15, 0, 1) * Math.PI);
    return 0.022 + collar + drape + hemLip;
  };

  const pos = [], uvs = [], idx = [];
  for (let ri = 0; ri <= radRings; ri++) {
    const t = ri / radRings;
    for (let ai = 0; ai <= angSegs; ai++) {
      const uFrac = ai / angSegs;
      const a = uFrac * Math.PI * 2;
      const r = mix(rIn, skirtOuterR(a), t);
      const y = skirtY(t, a);
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
      // Map inner collar to central damask band (v=0.22) and scalloped outer hem to double gold-thread selvedge (v=0.985)
      uvs.push(uFrac * 14.0, mix(0.22, 0.985, Math.pow(t, 1.18)));
    }
  }
  const stride = angSegs + 1;
  for (let ri = 0; ri < radRings; ri++) {
    for (let ai = 0; ai < angSegs; ai++) {
      const i00 = ri * stride + ai;
      const i01 = i00 + 1;
      const i10 = i00 + stride;
      const i11 = i10 + 1;
      // Upward (+Y) outward winding
      idx.push(i00, i01, i11, i00, i11, i10);
    }
  }
  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  skirtGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  skirtGeo.setIndex(idx);
  skirtGeo.computeVertexNormals();

  // Raised 3D antique-brass braided cord edging around scalloped hem + gathered trunk collar + 12 scallop tassel bosses
  const hemPts = [];
  for (let ai = 0; ai < angSegs; ai++) {
    const a = (ai / angSegs) * Math.PI * 2;
    const r = skirtOuterR(a) + 0.008;
    hemPts.push(new THREE.Vector3(Math.cos(a) * r, skirtY(1.0, a) + 0.008, Math.sin(a) * r));
  }
  const hemCurve = new THREE.CatmullRomCurve3(hemPts, true);
  const goldParts = [
    new THREE.TubeGeometry(hemCurve, 72, 0.017, 4, true),
    new THREE.TorusGeometry(rIn + 0.024, 0.018, 4, 24).rotateX(Math.PI / 2).translate(0, 0.274, 0),
  ];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const r = skirtOuterR(a) + 0.020;
    const y = skirtY(1.0, a) + 0.012;
    goldParts.push(new THREE.OctahedronGeometry(0.032, 0).scale(1.25, 0.72, 1.25).translate(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  return { skirtGeo, goldTrimGeo: mergeClean(goldParts) };
}

// Sculpted 4-loop luxury satin couture bow + pinched knot + twin flowing tails for every gift lid (1 draw per gift!)
function buildLuxuryGiftBowGeo(unit) {
  const parts = [];
  const s = unit;
  // Plump pinched satin knot
  parts.push(new THREE.SphereGeometry(s * 0.072, 6, 4).scale(1.15, 0.85, 1.05).translate(0, s * 0.068, 0));
  // 4 billowing arched satin loops (2 grand outer + 2 lifted inner couture ears)
  const loopSpecs = [
    { side: 1, span: 0.21, lift: 0.125, zOff: 0.0, rotY: 0.08, tube: 0.034 },
    { side: -1, span: 0.21, lift: 0.125, zOff: 0.0, rotY: -0.08, tube: 0.034 },
    { side: 1, span: 0.145, lift: 0.145, zOff: 0.038, rotY: 0.56, tube: 0.028 },
    { side: -1, span: 0.145, lift: 0.145, zOff: -0.038, rotY: 0.56, tube: 0.028 },
  ];
  for (const sp of loopSpecs) {
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const u = i / 14;
      const th = u * Math.PI * 2;
      const lobe = Math.sin(u * Math.PI);
      pts.push(new THREE.Vector3(
        sp.side * s * (0.015 + sp.span * Math.pow(lobe, 0.78)),
        s * (0.052 + sp.lift * (0.5 + 0.5 * Math.sin(th - 0.5)) * lobe),
        s * (sp.zOff + 0.042 * Math.cos(th) * lobe)
      ));
    }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, s * sp.tube, 4, false);
    g.scale(1, 0.78, 1.38);
    if (sp.rotY) g.rotateY(sp.rotY);
    parts.push(g);
  }
  // 2 graceful draped satin ribbon tails spilling lightly across the lid top
  for (const side of [-1, 1]) {
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * s * 0.03, s * 0.055, side * s * 0.02),
      new THREE.Vector3(side * s * 0.13, s * 0.038, side * s * 0.10),
      new THREE.Vector3(side * s * 0.24, s * 0.018, side * s * 0.17),
    ]);
    const tg = new THREE.TubeGeometry(tailCurve, 5, s * 0.026, 3, false);
    tg.scale(1, 0.36, 1);
    parts.push(tg);
  }
  return mergeClean(parts);
}

// Grand Octagonal Carved-Stone & Antique-Brass Tree Sanctuary Plinth (A_in = 4.56, A_out = 4.78)
function buildSanctuaryPlinth(scene, paperTex, velvetMat, orbU) {
  const A_IN = 4.56, A_OUT = 4.78, A_MID = 4.67;
  const COS8 = Math.cos(Math.PI / 8), TAN8 = Math.tan(Math.PI / 8);
  const R_IN = A_IN / COS8, R_MID = A_MID / COS8;
  const SIDE_LEN = 2 * A_MID * TAN8;

  const stoneMat = standard({
    color: 0x847c72, roughness: 0.68, metalness: 0.08,
    bumpMap: paperTex, bumpScale: 0.011, envMapIntensity: 0.92,
  });
  const stoneDarkMat = standard({
    color: 0x2a3140, roughness: 0.82, metalness: 0.08, envMapIntensity: 0.56,
  });
  const brassMat = standard({
    color: 0xe2b458, metalness: 0.96, roughness: 0.16, envMapIntensity: 2.45,
  });
  const pineMat = standard({
    color: 0x16402b, roughness: 0.80, metalness: 0.02, envMapIntensity: 0.45,
  });
  const snowFlockMat = standard({
    color: 0x9ab0cf, roughness: 0.88, metalness: 0.01, envMapIntensity: 0.34,
  });
  const cornerApronMat = standard({
    color: 0x161f36, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.14,
  });

  const stoneParts = [], darkParts = [], brassParts = [], pineParts = [], snowParts = [], miniBowParts = [], apronParts = [];
  const reflDarkParts = [];
  const contactStatic = [];
  const pearlPos = [], pearlSeed = [], pearlPhase = [];
  const rndS = mulberry32(6109);

  // Sculpted lathe profile for the 8 ornate corner bronze finials (y = 0.312 .. 0.625)
  const finialProfile = [
    [0.118, 0.000], [0.112, 0.022], [0.072, 0.045], [0.056, 0.072],
    [0.082, 0.095], [0.054, 0.116], [0.092, 0.165], [0.096, 0.205],
    [0.070, 0.242], [0.036, 0.264], [0.054, 0.278], [0.024, 0.295],
    [0.008, 0.314], [0.000, 0.326],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const baseFinial = new THREE.LatheGeometry(finialProfile, 10);

  // Tiny sculpted miniature velvet bow placed at each swag clasp (keeps UVs for couture velvet texture)
  const miniBowBase = mergeClean([
    new THREE.SphereGeometry(0.026, 6, 4),
    new THREE.TorusGeometry(0.036, 0.012, 4, 8).scale(1.15, 0.82, 0.7).translate(0.038, 0.010, 0.008),
    new THREE.TorusGeometry(0.036, 0.012, 4, 8).scale(1.15, 0.82, 0.7).translate(-0.038, 0.010, 0.008),
    new THREE.BoxGeometry(0.020, 0.088, 0.008).rotateZ(0.24).translate(-0.024, -0.048, 0.008),
    new THREE.BoxGeometry(0.020, 0.088, 0.008).rotateZ(-0.24).translate(0.024, -0.048, 0.008),
  ], true);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);

  // Paired repoussé laurel leaves rise from the centre tie. The relief
  // sits below the velvet tails and inside the existing garland depth.
  const laurel = [new THREE.TorusGeometry(.043, .004, 4, 14),
    new THREE.OctahedronGeometry(.019).scale(.7, 1.3, .4)];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; ++i) {
      const angle = side * (.18 + i * .38);
      laurel.push(new THREE.OctahedronGeometry(.009).scale(.88, 1.52, .55)
        .rotateZ(-side * 1.05).translate(0, -.043, .004).rotateZ(angle));
    }
  }
  const wreath = mergeClean(laurel).translate(0, .117, .145);

  // 1) 8 carved stone & brass sides + evergreen festoon garland + fairy pearls
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4; // outward face normal angle (k=2 faces straight +Z!)
    const yaw = Math.PI / 2 - a;
    const cx = Math.cos(a) * A_MID, cz = Math.sin(a) * A_MID;
    q.setFromAxisAngle(up, yaw);
    m4.compose(new THREE.Vector3(cx, 0, cz), q, new THREE.Vector3(1, 1, 1));

    const addLocal = (arr, geo) => { geo.applyMatrix4(m4); arr.push(geo); };

    // Stepped dark granite base footer (grounds firmly to y = -0.026)
    addLocal(darkParts, new THREE.BoxGeometry(SIDE_LEN + 0.16, 0.072, 0.275).translate(0, 0.010, 0));
    // Carved limestone main curb body + overhanging beveled coping
    addLocal(stoneParts, new THREE.BoxGeometry(SIDE_LEN + 0.02, 0.146, 0.210).translate(0, 0.118, 0));
    addLocal(stoneParts, new THREE.BoxGeometry(SIDE_LEN + 0.08, 0.044, 0.256).translate(0, 0.208, 0));
    // 3 sculpted vertical relief pilasters along outer face
    for (const px of [-1.05, 0, 1.05]) {
      addLocal(stoneParts, new THREE.BoxGeometry(0.12, 0.144, 0.032).translate(px, 0.118, 0.112));
    }
    // Subtle top snow dusting ribbon along stone coping
    addLocal(snowParts, new THREE.BoxGeometry(SIDE_LEN - 0.16, 0.016, 0.115).translate(0, 0.236, -0.018));

    // Continuous antique-brass outer & inner cornice rails, lower dado bead & flanking pilaster rosette medallions
    addLocal(brassParts, new THREE.BoxGeometry(SIDE_LEN + 0.04, 0.024, 0.038).translate(0, 0.239, 0.106));
    addLocal(brassParts, new THREE.BoxGeometry(SIDE_LEN - 0.04, 0.018, 0.026).translate(0, 0.235, -0.098));
    addLocal(brassParts, new THREE.BoxGeometry(SIDE_LEN + 0.06, 0.014, 0.022).translate(0, 0.056, 0.120));
    addLocal(darkParts, new THREE.CylinderGeometry(.054,.057,.013,12).rotateX(Math.PI/2).translate(0,.117,.134));
    const relief = wreath.clone();
    relief.setAttribute('aCrownPhase', new THREE.BufferAttribute(
      new Float32Array(relief.attributes.position.count).fill(a), 1));
    addLocal(brassParts, relief);
    for (const px of [-1.05, 1.05]) {
      addLocal(brassParts, new THREE.OctahedronGeometry(0.028, 0).scale(1.0, 1.0, 0.52).translate(px, 0.122, 0.132));
    }

    // Reflection proxy dark hull for this curb wall
    addLocal(reflDarkParts, new THREE.BoxGeometry(SIDE_LEN + 0.06, 0.245, 0.24).translate(0, 0.12, 0));

    // Static contact AO footprint along this curb side (rx >= rz for capsule!)
    contactStatic.push({
      type: 'capsule', x: cx, z: cz, rx: SIDE_LEN * 0.5, rz: 0.14,
      yaw, strength: 0.54, softness: 0.24, height: 0, visible: true,
    });

    // Two graceful snow-flocked evergreen festoon swags along the outer curb face
    for (const half of [-1, 1]) {
      const x0 = half < 0 ? -SIDE_LEN * 0.46 : 0.02;
      const x1 = half < 0 ? -0.02 : SIDE_LEN * 0.46;
      const curvePts = [];
      for (let s = 0; s <= 10; s++) {
        const u = s / 10;
        const lx = mix(x0, x1, u);
        const sag = Math.sin(u * Math.PI);
        const ly = 0.214 - sag * 0.088;
        const lz = 0.144 + sag * 0.028;
        curvePts.push(new THREE.Vector3(lx, ly, lz));
      }
      const curve = new THREE.CatmullRomCurve3(curvePts);
      const bough = new THREE.TubeGeometry(curve, 10, 0.042, 5, false);
      // Organic needle-tuft waviness along tube radius
      const bp = bough.attributes.position;
      for (let vi = 0; vi < bp.count; vi++) {
        const vx = bp.getX(vi), vy = bp.getY(vi), vz = bp.getZ(vi);
        const w = 1 + 0.20 * Math.sin(vx * 26.0 + vy * 35.0);
        const cPt = curve.getPoint(clamp((vx - x0) / (x1 - x0)));
        bp.setXYZ(vi, cPt.x + (vx - cPt.x) * w, cPt.y + (vy - cPt.y) * w, cPt.z + (vz - cPt.z) * w);
      }
      bough.computeVertexNormals();
      addLocal(pineParts, bough);

      // Subtle top snow frosting pearls nestled along the evergreen swag
      for (let sp = 1; sp <= 4; sp++) {
        const pt = curve.getPoint(sp / 5);
        addLocal(snowParts, new THREE.SphereGeometry(0.028, 5, 4).scale(1.45, 0.55, 0.95).translate(pt.x, pt.y + 0.032, pt.z + 0.004));
      }
      // 6 warm fairy pearls per swag (6 * 16 = 96 total!)
      for (let pi = 0; pi < 6; pi++) {
        const u = (pi + 0.5) / 6;
        const pt = curve.getPoint(u);
        pt.y += (pi % 2 ? 0.020 : -0.016);
        pt.z += 0.044;
        pt.applyMatrix4(m4);
        pearlPos.push(pt.x, pt.y, pt.z);
        pearlSeed.push(rndS());
        pearlPhase.push(Math.atan2(pt.z, pt.x));
      }
    }
    // Center brass-clasp mini velvet bow on this side
    const mb = miniBowBase.clone().translate(0, 0.218, 0.156);
    addLocal(miniBowParts, mb);
  }

  // 2) 8 ornate octagonal corner piers + lathe bronze finials + corner snow-apron wedges
  for (let k = 0; k < 8; k++) {
    const ca = (k + 0.5) * Math.PI / 4;
    const x = Math.cos(ca) * R_MID, z = Math.sin(ca) * R_MID;
    const yaw = Math.PI / 2 - ca;
    q.setFromAxisAngle(up, yaw);
    m4.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(1, 1, 1));
    const addCorner = (arr, geo) => { geo.applyMatrix4(m4); arr.push(geo); };

    addCorner(darkParts, new THREE.CylinderGeometry(0.215, 0.245, 0.078, 8).translate(0, 0.013, 0));
    addCorner(stoneParts, new THREE.CylinderGeometry(0.185, 0.198, 0.218, 8).translate(0, 0.160, 0));
    addCorner(stoneParts, new THREE.CylinderGeometry(0.216, 0.190, 0.044, 8).translate(0, 0.282, 0));
    addCorner(snowParts, new THREE.CylinderGeometry(0.174, 0.192, 0.018, 8).translate(0, 0.308, 0));
    addCorner(brassParts, new THREE.TorusGeometry(0.194, 0.012, 6, 8).rotateX(Math.PI / 2).translate(0, 0.258, 0));
    addCorner(brassParts, new THREE.CylinderGeometry(0.138, 0.152, 0.026, 8).translate(0, 0.312, 0));
    addCorner(brassParts, baseFinial.clone().translate(0, 0.316, 0));
    // Tiny cardinal finial star ring at crown neck
    addCorner(brassParts, new THREE.OctahedronGeometry(0.036, 0).scale(1.12, 1.55, 1.12).translate(0, 0.625, 0));
    // Corner mini velvet bow facing outward
    addCorner(miniBowParts, miniBowBase.clone().translate(0, 0.232, 0.198));

    // Reflection proxy for corner pier + finial
    addCorner(reflDarkParts, new THREE.CylinderGeometry(0.18, 0.22, 0.30, 8).translate(0, 0.15, 0));
    addCorner(reflDarkParts, new THREE.CylinderGeometry(0.045, 0.095, 0.31, 6).translate(0, 0.46, 0));

    contactStatic.push({
      type: 'ellipse', x, z, rx: 0.26, rz: 0.26, yaw: 0,
      strength: 0.60, softness: 0.22, height: 0, visible: true,
    });

    // Flush inner corner wedge snow-apron at y = -0.010 (0.010m above ground y=-0.02, 0.010m below gifts y=0)
    // Covers only the tiny corner triangle between circular snow island r=4.54 and octagonal inner corner R_in=4.936
    const aL = k * Math.PI / 4, aR = (k + 1) * Math.PI / 4;
    const pCorner = new THREE.Vector3(Math.cos(ca) * (R_IN + 0.06), -0.010, Math.sin(ca) * (R_IN + 0.06));
    const pL = new THREE.Vector3(Math.cos(aL) * 4.52, -0.010, Math.sin(aL) * 4.52);
    const pM = new THREE.Vector3(Math.cos(ca) * 4.50, -0.010, Math.sin(ca) * 4.50);
    const pR = new THREE.Vector3(Math.cos(aR) * 4.52, -0.010, Math.sin(aR) * 4.52);
    const wedge = new THREE.BufferGeometry();
    wedge.setAttribute('position', new THREE.Float32BufferAttribute([
      pCorner.x, pCorner.y, pCorner.z, pM.x, pM.y, pM.z, pL.x, pL.y, pL.z,
      pCorner.x, pCorner.y, pCorner.z, pR.x, pR.y, pR.z, pM.x, pM.y, pM.z,
    ], 3));
    wedge.computeVertexNormals();
    apronParts.push(wedge);
  }
  baseFinial.dispose();
  miniBowBase.dispose();
  wreath.dispose();

  // 3) Sculpted gold-trimmed deep-pleated velvet tree skirt circling the fir trunk inside the gift ring
  const treeSkirtGeos = buildTreeSkirtGeometries();
  brassParts.push(treeSkirtGeos.goldTrimGeo);

  const group = new THREE.Group();
  const stoneMesh = new THREE.Mesh(mergeClean(stoneParts, true), stoneMat);
  const darkMesh = new THREE.Mesh(mergeClean(darkParts), stoneDarkMat);
  // The wreaths and pearls follow the topper's pulse and the same two
  // travelling harmonics. A negative marker leaves the other brass untouched.
  const shimmer = `
    uniform float uCrownTime, uCrownPulse;
    attribute float aCrownPhase;
    float crownLight() {
      float a = 2.2 * uCrownTime - 2.0 * aCrownPhase;
      float glint = 0.50 + 0.34 * sin(a) + 0.16 * sin(2.0 * a + 0.6);
      return glint + (0.72 + 0.28 * glint) * clamp(uCrownPulse, 0.0, 1.0);
    }`;
  for (const part of brassParts) {
    if (!part.hasAttribute('aCrownPhase')) part.setAttribute('aCrownPhase',
      new THREE.BufferAttribute(new Float32Array(part.attributes.position.count).fill(-1), 1));
  }
  brassMat.customProgramCacheKey = () => 'deco_sanctuary_brass_v19';
  brassMat.onBeforeCompile = shader => {
    shader.uniforms.uCrownTime = orbU.uTime;
    shader.uniforms.uCrownPulse = orbU.uPulse;
    shader.vertexShader = shimmer + '\nvarying float vLaurel;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      vLaurel = aCrownPhase < 0.0 ? 0.0 : 0.045 + 0.16 * crownLight();`);
    shader.fragmentShader = 'varying float vLaurel;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
      outgoingLight = clamp(outgoingLight + vec3(1.0, 0.63, 0.24) * vLaurel, 0.0, 2.15);
      #include <opaque_fragment>`);
  };
  const brassMesh = new THREE.Mesh(mergeClean(brassParts), brassMat);
  const pineMesh = new THREE.Mesh(mergeClean(pineParts), pineMat);
  const snowMesh = new THREE.Mesh(mergeClean(snowParts), snowFlockMat);
  const miniBowMesh = new THREE.Mesh(mergeClean(miniBowParts, true), velvetMat);
  const treeSkirtMesh = new THREE.Mesh(treeSkirtGeos.skirtGeo, velvetMat);
  treeSkirtMesh.name = 'TreeCoutureVelvetSkirt';
  const apronMesh = new THREE.Mesh(mergeClean(apronParts), cornerApronMat);
  group.add(stoneMesh, darkMesh, brassMesh, pineMesh, snowMesh, miniBowMesh, treeSkirtMesh, apronMesh);
  scene.add(group);

  // 96 warm garland fairy pearls (linear HDR additive glow)
  const pearlGeo = new THREE.BufferGeometry();
  pearlGeo.setAttribute('position', new THREE.Float32BufferAttribute(pearlPos, 3));
  pearlGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(pearlSeed, 1));
  pearlGeo.setAttribute('aCrownPhase', new THREE.Float32BufferAttribute(pearlPhase, 1));
  const pearlU = {
    uCrownTime: orbU.uTime, uCrownPulse: orbU.uPulse,
    uPixel: { value: 0.001 }, uOn: { value: 0 },
    uCol: { value: new THREE.Color(1.0, 0.78, 0.42) },
  };
  const pearlMat = new THREE.ShaderMaterial({
    uniforms: pearlU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `${shimmer}
      attribute float aSeed; uniform float uPixel, uOn; varying float vI; varying float vS;
      void main(){
        float tw = 0.68 + 0.20 * crownLight() + 0.09 * sin(uCrownTime * (2.2 + aSeed * 2.8) + aSeed * 42.0);
        vec4 mv = viewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(0.115 / (max(-mv.z, 0.1) * max(uPixel, 1e-5)), 2.5, 16.0);
        vI = tw * uOn; vS = aSeed;
        if (vI < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `uniform vec3 uCol; varying float vI; varying float vS;
      void main(){
        float r = length(gl_PointCoord - 0.5) * 2.0;
        if (r >= 1.0) discard;
        float core = 1.0 - smoothstep(0.05, 0.36, r);
        float halo = exp(-r * r * 6.0) * (1.0 - smoothstep(0.55, 1.0, r));
        vec3 c = mix(uCol, vec3(1.0, 0.96, 0.85), 0.35 * core + 0.18 * vS);
        gl_FragColor = vec4(clamp(c * (core * 2.6 + halo * 0.55) * vI, 0.0, 2.15), 1.0);
      }`,
  });
  const pearls = new THREE.Points(pearlGeo, pearlMat);
  pearls.frustumCulled = false;
  scene.add(pearls);

  // Reflection proxy: dark octagonal silhouette + mirrored garland fairy pearl dots
  const reflHull = new THREE.Mesh(
    mergeClean(reflDarkParts),
    new THREE.MeshBasicMaterial({ color: 0x151a24, depthWrite: true, toneMapped: false })
  );
  const reflPearlU = { uReflPixel: { value: 0.002 }, uOn: { value: 0 }, uCol: pearlU.uCol };
  const reflPearls = new THREE.Points(pearlGeo, new THREE.ShaderMaterial({
    uniforms: reflPearlU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `uniform float uReflPixel, uOn; varying float vI;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(0.14 / (max(-mv.z, 0.1) * max(uReflPixel, 1e-5)), 2.2, 14.0);
        vI = uOn;
        if (vI < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `uniform vec3 uCol; varying float vI;
      void main(){
        vec2 p = gl_PointCoord - 0.5;
        gl_FragColor = vec4(clamp(uCol * (2.4 * exp(-dot(p, p) * 20.0)) * vI, 0.0, 2.15), 1.0);
      }`,
  }));

  return {
    group, brassMat, snowFlockMat, cornerApronMat, pearlU, reflHull, reflPearls, reflPearlU,
    treeSkirtMesh, contactStatic, pearlCount: pearlSeed.length,
  };
}

export function buildDeco(scene, textures) {
  const rnd = mulberry32(31);
  const velvetTex = createVelvetCoutureTextures();
  const fabergeTex = createFabergeBaubleTextures();

  // ---------------------------------------------------------------- Fabergé baroque filigree & guilloché baubles
  // 4 distinct couture jewel finishes (all MeshStandardMaterial + Baroque gold-wire waist belt & diamond guilloché):
  //   0: Deep Royal Ruby Filigree   1: Antique Champagne Gold Repoussé
  //   2: Luminous Ivory Satin Pearl 3: Imperial Emerald Gold-Filigree
  const baubleSpecs = [
    fabergeBauble({
      color: 0xa81224, map: fabergeTex.map, bumpMap: fabergeTex.bumpMap, bumpScale: 0.042,
      metalness: 0.24, roughness: 0.16, envMapIntensity: 2.25,
    }, 0xf8d474, 1.0, 0.0),
    fabergeBauble({
      color: 0xf0d290, map: fabergeTex.map, bumpMap: fabergeTex.bumpMap, bumpScale: 0.036,
      metalness: 0.80, roughness: 0.18, envMapIntensity: 2.40,
    }, 0xfff0c2, 0.92, 0.0),
    fabergeBauble({
      color: 0xf6ecd8, map: fabergeTex.map, bumpMap: fabergeTex.bumpMap, bumpScale: 0.022,
      metalness: 0.36, roughness: 0.25, envMapIntensity: 2.10,
    }, 0xf0cf82, 0.56, 1.0),
    fabergeBauble({
      color: 0x0e6344, map: fabergeTex.map, bumpMap: fabergeTex.bumpMap, bumpScale: 0.042,
      metalness: 0.26, roughness: 0.16, envMapIntensity: 2.20,
    }, 0xf7d270, 1.0, 0.0),
  ];
  const mats = baubleSpecs.map((b) => b.mat);
  const baubleGoldCols = baubleSpecs.map((b) => b.goldCol);
  const sph = new THREE.SphereGeometry(1, 16, 12);
  const capGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.28, 6); capGeo.translate(0, 1.05, 0);
  const capMat = standard({ color: 0xdfb460, metalness: 1, roughness: 0.26 });
  // Three intentional jewel tiers with curated breathing room so deep emerald fir boughs frame each cluster:
  //   focal  ~0.33 m  champagne antique-gold filigree / deep ruby heirlooms (first 12 wear crown hangers; trimmed ~20% vs v13)
  //   medium ~0.185 m champagne, antique filigree, ivory pearl, restrained ruby (large+medium red/gold trimmed ~23%)
  //   small  ~0.095 m delicate frosted ivory-white pearls (+ sparse warm gold pinpoints)
  // kind: 0 crimson-gold filigree heirloom, 1 champagne gold, 2 frosted ivory pearl, 3 deep ruby.
  const HERO_COUNT = 12, FOCAL_N = 24, MED_N = 66, SMALL_N = 140, NB = FOCAL_N + MED_N + SMALL_N;
  const placed = [];
  const TIER = [0.33, 0.185, 0.095];
  const pickKind = (w) => { let u = rnd(); for (let k = 0; k < 4; k++) { u -= w[k]; if (u <= 0) return k; } return 1; };
  const W_MED = [0.14, 0.29, 0.36, 0.21], W_SMALL = [0.0, 0.20, 0.80, 0.0];
  const fits = (x, y, z, s, gap) => !placed.some((p) => Math.hypot(p.x - x, p.y - y, p.z - z) < p.s + s + gap);
  const hang = (x, y, z, s, kind, tier) => placed.push({ x, y, z, s, kind, tier, seed: rnd(), s2: rnd(), s3: rnd(), yaw: rnd() * 6.28,
    tA: timeAtU(uAtY(y)) + [0.24, 0.27, 0.3][tier] });
  const onBough = (y, a, depth) => { const r = boughRadius(y, a) * depth; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  // 1) focal anchors — golden-angle spiral with generous emerald foliage pockets between hero orbs
  const focalKinds = [];
  for (let i = 0; i < FOCAL_N; i++) focalKinds.push(i < HERO_COUNT ? (i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : 3) : (i % 3 === 0 ? 3 : 1));
  const anchors = [];
  for (let i = 0; i < FOCAL_N; i++) {
    const s = TIER[0] * (0.94 + 0.11 * rnd());
    for (let tries = 0; tries < 48; tries++) {
      const h = 0.11 + 0.62 * Math.pow((i + 0.5 + (rnd() - 0.5) * 0.6) / FOCAL_N, 1.12);
      const y = h * H, a = i * GOLDEN * 1.4 + 0.3 + tries * 0.37;
      const [x, , z] = onBough(y, a, 0.93);
      if (!fits(x, y, z, s, 0.38)) continue;
      hang(x, y, z, s, focalKinds[i], 0); anchors.push({ y, a }); break;
    }
  }
  // 2) cluster members: 1-2 medium + 3 delicate ivory-pearl small accents nestled around each focal piece
  const clusterAround = (anc, count, tier, w, gap) => {
    for (let c = 0, tries = 0; c < count && tries < 60; tries++) {
      const y = anc.y + (rnd() - 0.5) * 1.12;
      if (y < 0.9 || y > H - 1.0) continue;
      const a = anc.a + (rnd() - 0.5) * 0.92 / Math.max(0.6, treeRadius(y));
      const s = TIER[tier] * (0.9 + 0.18 * rnd());
      const [x, , z] = onBough(y, a, 0.89 + 0.05 * rnd());
      if (!fits(x, y, z, s, gap)) continue;
      hang(x, y, z, s, pickKind(w), tier); c++;
    }
  };
  anchors.forEach((anc, idx) => { clusterAround(anc, idx % 2 === 0 ? 2 : 1, 1, W_MED, 0.07); clusterAround(anc, 3, 2, W_SMALL, 0.04); });
  // 3) spread the remaining tiers with wider spacing so deep emerald fir needles breathe between ornaments
  const fill = (tier, total, w, gap, hMax) => {
    const want = placed.filter((p) => p.tier === tier).length;
    for (let i = 0, n = want, tries = 0; n < total && tries < 9000; i++, tries++) {
      const y = 0.95 + (1 - Math.sqrt(rnd())) * (hMax - 0.95);
      const a = i * GOLDEN + rnd() * 0.5;
      const s = TIER[tier] * (0.9 + 0.18 * rnd());
      const [x, , z] = onBough(y, a, 0.87 + 0.08 * rnd());
      if (!fits(x, y, z, s, gap)) continue;
      hang(x, y, z, s, pickKind(w), tier); n++;
    }
  };
  fill(1, MED_N, W_MED, 0.34, H - 1.6);
  fill(2, SMALL_N, W_SMALL, 0.12, H - 0.9);
  const groups = mats.map((m) => { const g = new THREE.InstancedMesh(sph, m, NB); g.count = 0; g.frustumCulled = false; scene.add(g); return g; });
  const caps = new THREE.InstancedMesh(capGeo, capMat, NB); caps.frustumCulled = false; scene.add(caps);

  // One instance per hero. Local +X faces out, the fine wire leans back into the bough.
  const crown = [
    new THREE.TorusGeometry(.231,.022,4,14).rotateX(Math.PI/2).translate(0,1,0),
    new THREE.TorusGeometry(.219,.016,4,14).rotateX(Math.PI/2).translate(0,1.16,0),
  ];
  for (let i=0; i<8; ++i) {
    const a = i*Math.PI/4;
    crown.push(new THREE.TorusGeometry(.072,.012,3,7).scale(1,1.46,1)
      .translate(0,1.107,.229).rotateY(a),
      new THREE.OctahedronGeometry(.028).translate(0,1.21,.229).rotateY(a));
  }
  const hangerGeo = mergeClean([
    ...crown,
    new THREE.TorusGeometry(0.115,0.022,4,10).rotateY(Math.PI/2).translate(0,1.28,0),
    new THREE.CylinderGeometry(0.012,0.014,0.90,4).translate(0,0.45,0).rotateZ(0.36).translate(0,1.38,0),
  ]);
  const hangers = new THREE.InstancedMesh(hangerGeo,capMat,HERO_COUNT);
  hangers.frustumCulled = false; scene.add(hangers);

  // ---------------------------------------------------------------- classic European wax tree candles (36) with 3D dual-layer teardrop flames
  const candles = [];
  for (let i = 0; i < 36; i++) {
    const h = 0.10 + (i / 36) * 0.78; const y = h * H;
    const a = i * GOLDEN * 2.1 + 1.1; const r = boughRadius(y, a) * 0.96 + 0.08;
    candles.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, seed: rnd(), s2: rnd(), s3: rnd(), height: 0.88 + 0.24 * rnd(), tA: timeAtU(uAtY(y)) + 0.55 });
  }
  // Sculpted beeswax taper profile with subtle melted crown lip & brass-cupped base collar
  const candleProfile = [
    [0.042, 0.000], [0.044, 0.016], [0.037, 0.022], [0.036, 0.080],
    [0.034, 0.180], [0.0355, 0.244], [0.033, 0.262], [0.020, 0.258], [0.008, 0.256],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const candleGeo = new THREE.LatheGeometry(candleProfile, 6);
  const candleMesh = new THREE.InstancedMesh(candleGeo, standard({ color: 0xfff5e0, emissive: new THREE.Color(0.36, 0.22, 0.08), roughness: 0.54 }), candles.length);
  candleMesh.frustumCulled = false; scene.add(candleMesh);
  const wickMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0055, 0.0075, 0.048, 4).translate(0, 0.280, 0),
    standard({ color: 0x2c180e, roughness: 0.92 }), candles.length);
  wickMesh.frustumCulled = false; scene.add(wickMesh);

  // Dual-layer volumetric 3D teardrop candle flames (1 single InstancedMesh draw call replaces old flat Points!)
  const flameGeo = buildTeardropFlameGeo();
  const flameSeedArr = new Float32Array(candles.length);
  candles.forEach((c, i) => { flameSeedArr[i] = c.seed; });
  const flameSeedAttr = new THREE.InstancedBufferAttribute(flameSeedArr, 1);
  flameGeo.setAttribute('aSeed', flameSeedAttr);
  const flameU = { uTime: { value: 0 }, uOn: { value: 0 } };
  const candleFlames = new THREE.InstancedMesh(flameGeo, new THREE.ShaderMaterial({
    uniforms: flameU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      ${GLSL_COMMON}
      attribute float aLayer, aRelY, aSeed;
      uniform float uTime, uOn;
      varying float vLayer, vRelY, vFlicker, vNdv;
      void main() {
        float t1 = uTime * (3.1 + aSeed * 2.5) + aSeed * 37.0;
        float t2 = uTime * (7.4 + aSeed * 3.8) + aSeed * 19.0;
        float fl = 0.86 + 0.14 * (0.62 * sin(t1 * 1.45) + 0.38 * sin(t2));
        vec4 anchorW = modelMatrix * instanceMatrix * vec4(0.0, 0.30, 0.0, 1.0);
        float gust = 0.72 + 0.45 * sin(uTime * 0.92 + anchorW.x * 0.42 - anchorW.z * 0.36);
        float tipK = aRelY * aRelY;
        float swayAmp = (0.022 + 0.011 * aLayer) * tipK * gust;
        float swayX = (sin(t1) * 0.65 + sin(t2 * 1.15) * 0.35) * swayAmp;
        float swayZ = (cos(t1 * 0.88 + 1.1) * 0.65 + sin(t2 * 0.92 + 2.3) * 0.35) * swayAmp;
        vec3 lp = position;
        float baseY = mix(0.292, 0.282, aLayer);
        lp.y = baseY + (lp.y - baseY) * (0.90 + 0.20 * fl);
        lp.x += swayX;
        lp.z += swayZ;
        vec4 wp = modelMatrix * instanceMatrix * vec4(lp, 1.0);
        vec3 wn = safeNormalize3(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vec3 wv = safeNormalize3(cameraPosition - wp.xyz);
        vNdv = clamp(abs(dot(wn, wv)), 0.0, 1.0);
        vLayer = aLayer;
        vRelY = aRelY;
        vFlicker = fl * uOn;
        gl_Position = projectionMatrix * viewMatrix * wp;
        if (vFlicker < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `
      ${GLSL_COMMON}
      varying float vLayer, vRelY, vFlicker, vNdv;
      void main() {
        vec3 col;
        if (vLayer < 0.5) {
          // High-energy incandescent white-gold inner teardrop core
          float coreProf = safePow(vNdv, 0.65) * smoothstep(0.0, 0.14, vRelY) * invSmooth(0.78, 1.0, vRelY);
          vec3 coreTint = mix(vec3(1.0, 0.98, 0.90), vec3(1.0, 0.84, 0.44), smoothstep(0.28, 0.95, vRelY));
          col = coreTint * (coreProf * 2.05);
        } else {
          // Soft translucent warm-amber outer flame veil + subtle sapphire blue wick base
          float veilProf = safePow(vNdv, 1.25) * smoothstep(0.0, 0.12, vRelY) * invSmooth(0.82, 1.0, vRelY);
          vec3 amberTint = mix(vec3(1.0, 0.72, 0.24), vec3(1.0, 0.36, 0.05), smoothstep(0.18, 0.88, vRelY));
          vec3 blueBase = vec3(0.28, 0.52, 1.0) * invSmooth(0.06, 0.22, vRelY) * 0.34;
          col = (amberTint * 1.18 + blueBase) * veilProf;
        }
        col *= vFlicker;
        if (max(col.r, max(col.g, col.b)) < 0.008) discard;
        gl_FragColor = vec4(clamp(col, 0.0, 2.15), 1.0);
      }`,
  }), candles.length);
  candleFlames.name = 'TreeTeardropCandleFlames';
  candleFlames.frustumCulled = false; scene.add(candleFlames);

  // ---------------------------------------------------------------- gold bead swags (5 tiers, graceful catenary & graduated pearls)
  const beads = [];
  const tierHeights = [2.1, 4.1, 6.1, 8.0, 9.6];
  tierHeights.forEach((y0, li) => {
    const n = Math.max(4, 8 - li); const off = li * 0.72;
    for (let s = 0; s < n; s++) {
      const a0 = off + s * Math.PI * 2 / n, a1 = off + (s + 1) * Math.PI * 2 / n;
      for (let k = 0; k <= 26; k++) {
        const f = k / 26, a = a0 + (a1 - a0) * f;
        const arc = Math.pow(Math.sin(f * Math.PI), 1.15);
        const y = y0 - arc * (0.68 - li * 0.03) - (a - a0) * 0.11;
        const ca = Math.cos(a), sa = Math.sin(a);
        let r = boughRadius(y, a) * 0.995 + 0.035;
        // A shallow parabola encloses the ball, bead radius and the 2 cm bauble sway.
        for (const ball of placed) {
          const clearance = ball.s + 0.092;
          const lateral2 = (ball.z * ca - ball.x * sa) ** 2 + (ball.y - y) ** 2;
          if (lateral2 > 2 * clearance * clearance) continue;
          const front = ball.x * ca + ball.z * sa + clearance - lateral2 / (2 * clearance);
          r = Math.max(r, front);
        }
        // Graduated couture gold beads: plumper hero bead at nadir & clasp, slender pearls along swag arms
        const bScale = (k === 13 ? 1.24 : (k === 0 || k === 26 || k % 4 === 0) ? 1.08 : 0.86);
        beads.push({ x: ca * r, y, z: sa * r, sc: bScale, seed: rnd(), s2: rnd(), s3: rnd(), tA: timeAtU(uAtY(y)) + 0.45 });
      }
    }
  });
  const beadMat = standard({ color: 0xf4cf80, metalness: 0.94, roughness: 0.16, envMapIntensity: 2.35 });
  const beadMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.052, 6, 5), beadMat, beads.length);
  beadMesh.frustumCulled = false; scene.add(beadMesh);

  // ---------------------------------------------------------------- Haute-Joaillerie couture ribbons, bows, icicles & snowflakes
  const rndC = mulberry32(8421);
  // Deterministic greeting card coordinates (mirrors cards.js) so couture pieces never overlap cards or top velvet loops
  const cardSlots = [];
  for (let i = 0; i < 10; i++) {
    const cy = 1.9 + ((i * 0.618) % 1) * 7.6;
    const ca = i * GOLDEN * 1.7 + 0.9;
    const cr = Math.max(treeRadius(cy) * 0.98 + 0.16, boughRadius(cy, ca) * 1.02 + 0.16);
    cardSlots.push({ x: Math.cos(ca) * cr, y: cy, z: Math.sin(ca) * cr });
  }

  // Theme- & dress-responsive Dior couture gold-embroidered velvet & piping materials
  const { mat: velvetMat, fibres: bowFibres, goldCol: bowGoldCol } = velvet({
    color: 0x8b0c1d, map: velvetTex.map, bumpMap: velvetTex.bumpMap, bumpScale: 0.024,
    roughness: 0.72, metalness: 0.04, envMapIntensity: 1.22,
  }, 0xe63b4e, 0xf6cf70);
  const goldTrimMat = standard({
    color: 0xf2c86e, metalness: 1.0, roughness: 0.14,
    envMapIntensity: 2.35,
  });
  // Spiral velvet sash shares the gold-embroidered jacquard texture + unwinds smoothly during tree morphs
  const { mat: sashMat, fibres: sashFibres, goldCol: sashGoldCol, morphU: sashMorphU } = velvet({
    color: 0x6f0f20, map: velvetTex.map, bumpMap: velvetTex.bumpMap, bumpScale: 0.022,
    roughness: 0.84, metalness: 0.02, envMapIntensity: 1.08, side: THREE.DoubleSide,
  }, 0xc4485c, 0xf2c968, { ribbonMorph: true });
  const pipingMat = new THREE.MeshStandardMaterial({
    color: 0xdcb368, metalness: 0.95, roughness: 0.24, envMapIntensity: 1.95,
  });
  pipingMat.customProgramCacheKey = () => 'deco_piping_morph_v19';
  pipingMat.onBeforeCompile = shader => {
    shader.uniforms.uRibGal = sashMorphU.uRibGal;
    shader.uniforms.uRibHeart = sashMorphU.uRibHeart;
    shader.vertexShader = `uniform float uRibGal, uRibHeart;\nvarying float vPipeDissolve;\n` +
      shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vPipeDissolve = 0.0;
        float ribChaos = max(uRibGal, uRibHeart);
        if (ribChaos > 0.001) {
          float wy = transformed.y + 5.2;
          float hFrac = clamp(wy / 12.6, 0.0, 1.0);
          float gLag = clamp(uRibGal * 1.36 - hFrac * 0.24, 0.0, 1.0);
          float gK = gLag * gLag * (3.0 - 2.0 * gLag);
          float hLag = clamp(uRibHeart * 1.36 - (1.0 - hFrac) * 0.22, 0.0, 1.0);
          float hK = hLag * hLag * (3.0 - 2.0 * hLag);
          float rk = max(gK, hK);
          float rAng = rk * (1.0 - rk) * (3.6 + 1.4 * hFrac) + rk * 1.35;
          float cA = cos(rAng), sA = sin(rAng);
          float rScale = 1.0 + rk * 0.72;
          vec2 rxz = vec2(transformed.x * cA - transformed.z * sA, transformed.x * sA + transformed.z * cA) * rScale;
          transformed.x = rxz.x;
          transformed.z = rxz.y;
          transformed.y += rk * (1.0 - rk) * 1.35;
          vPipeDissolve = smoothstep(0.46, 0.90, rk);
        }`);
    shader.fragmentShader = 'varying float vPipeDissolve;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      if (vPipeDissolve > 0.001) {
        float spNoise = fract(sin(dot(floor(gl_FragCoord.xy * 0.5), vec2(12.9898, 78.233))) * 43758.5453);
        if (vPipeDissolve > 0.96 || vPipeDissolve > spNoise) discard;
      }
      outgoingLight = clamp(outgoingLight, 0.0, 2.15);
      #include <opaque_fragment>`);
  };
  const icicleMat = new THREE.MeshStandardMaterial({
    color: 0xeef9ff, metalness: 0.16, roughness: 0.04,
    envMapIntensity: 2.95, emissive: new THREE.Color(0.08, 0.14, 0.25), emissiveIntensity: 0.34,
    flatShading: true,
  });
  const snowflakeGoldMat = new THREE.MeshStandardMaterial({
    color: 0xf6cf74, metalness: 1.0, roughness: 0.11,
    envMapIntensity: 2.65, flatShading: true,
  });

  // Faceted diamond-cut catch-light + crisp ice-prism grazing edge dispersion (shared PBR pass, HDR <= 2.15)
  const jewelClock = { value: 0 };
  icicleMat.customProgramCacheKey = () => 'deco_icicle_diamond_v19';
  icicleMat.onBeforeCompile = shader => {
    shader.uniforms.uJewelTime = jewelClock;
    shader.fragmentShader = 'uniform float uJewelTime;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
        vec3 vDir = vViewPosition * inversesqrt(max(dot(vViewPosition, vViewPosition), 1e-8));
        float sweep = uJewelTime * 0.64 + dot(vViewPosition, vec3(0.61, 0.38, 0.27));
        vec3 lamp = vec3(0.83 * sin(sweep), 0.46 * cos(sweep * 0.73), 1.0);
        vec3 halfRay = lamp + vDir;
        halfRay *= inversesqrt(max(dot(halfRay, halfRay), 1e-8));
        float catchLight = smoothstep(0.952, 0.999, dot(normal, halfRay));
        float iceNdv = clamp(abs(dot(normal, vDir)), 0.0, 1.0);
        float iceRim = pow(1.0 - iceNdv, 2.55);
        vec3 prismDisp = vec3(0.76, 0.92, 1.0) + vec3(0.12, 0.04, 0.16) * sin(vec3(0.0, 2.1, 4.2) + iceNdv * 26.0 + sweep);
        outgoingLight += prismDisp * (iceRim * 0.48 + catchLight * catchLight * 0.95);
        outgoingLight = clamp(outgoingLight, 0.0, 2.15);
        #include <opaque_fragment>`);
  };
  snowflakeGoldMat.customProgramCacheKey = () => 'deco_snowflake_gold_v19';
  snowflakeGoldMat.onBeforeCompile = shader => {
    shader.uniforms.uJewelTime = jewelClock;
    shader.fragmentShader = 'uniform float uJewelTime;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
        float sweep = uJewelTime * 0.64 + dot(vViewPosition, vec3(0.61, 0.38, 0.27));
        vec3 lamp = vec3(0.83 * sin(sweep), 0.46 * cos(sweep * 0.73), 1.0);
        vec3 halfRay = lamp + vViewPosition * inversesqrt(max(dot(vViewPosition, vViewPosition), 1e-8));
        halfRay *= inversesqrt(max(dot(halfRay, halfRay), 1e-8));
        float catchLight = smoothstep(0.961, 0.999, dot(normal, halfRay));
        outgoingLight += vec3(1.0, 0.78, 0.36) * catchLight * catchLight * 0.84;
        outgoingLight = clamp(outgoingLight, 0.0, 2.15);
        #include <opaque_fragment>`);
  };

  // 1) 3 cascading velvet & gold-trimmed 3D ribbon garlands spiraling gracefully down the boughs
  const RIBBON_CENTER_Y = 5.2;
  const ribbonVParts = [], ribbonGParts = [];
  const ribbonCrests = [];
  for (let si = 0; si < 3; si++) {
    const pts = [], nrms = [], hws = [];
    const SAMPLES = 108;
    const basePhase = si * (Math.PI * 2 / 3) + 0.42;
    for (let k = 0; k <= SAMPLES; k++) {
      const u = k / SAMPLES; // 0 = near crown, 1 = lower grand boughs
      const yBase = mix(10.25, 1.55, u);
      const wave = Math.sin(u * Math.PI * 8.0);
      const y = yBase - wave * wave * 0.15;
      const a = basePhase + u * Math.PI * 2 * 1.48;
      const ca = Math.cos(a), sa = Math.sin(a);
      const taper = smooth(0.0, 0.08, u) * (1 - 0.18 * smooth(0.92, 1.0, u));
      const hw = mix(0.066, 0.106, u) * (0.45 + 0.55 * taper);
      const contour = boughRadius(y, a) * 1.005 - 0.035 + Math.max(0, wave) * 0.04;
      let r = contour;
      for (const ball of placed) {
        const br = Math.hypot(ball.x, ball.z);
        const clearance = ball.s + hw + 0.05;
        const lateral = Math.hypot(ball.x - br * ca, ball.y - y, ball.z - br * sa);
        const fold = 1 - smooth(0.28 * clearance, 2.0 * clearance, lateral);
        r = Math.min(r, mix(contour, br - clearance, fold));
      }
      const wx = ca * r, wz = sa * r;
      pts.push(new THREE.Vector3(wx, y - RIBBON_CENTER_Y, wz));
      nrms.push(new THREE.Vector3(ca, 0.39 + 0.15 * wave, sa).normalize());
      hws.push(hw);
      if (k === 18 || k === 42 || k === 68 || k === 92) {
        ribbonCrests.push({ x: wx, y, z: wz, a, h: y / H });
      }
    }
    const { velvet: stripV, gold: stripG } = buildTrimmedRibbonStrip(pts, nrms, hws, 0.008, 0.0068, false, true);
    ribbonVParts.push(stripV); ribbonGParts.push(stripG);
  }
  const ribbonGroup = new THREE.Group();
  ribbonGroup.position.set(0, RIBBON_CENTER_Y, 0);
  ribbonGroup.add(
    new THREE.Mesh(mergeClean(ribbonVParts, true), sashMat),
    new THREE.Mesh(mergeClean(ribbonGParts), pipingMat)
  );
  scene.add(ribbonGroup);

  // Double-strand champagne-ivory pearl festoons draping gracefully beneath gold bead clasps (with synchronized morphJS!)
  const festoonItems = [];
  const nearCard = new Set(placed.filter(b => cardSlots.some(c =>
    Math.hypot(b.x - c.x, b.y - c.y, b.z - c.z) < b.s + 0.80)));
  tierHeights.forEach((height, tier) => {
    const spans = 8 - tier;
    for (let span = 0; span < spans; ++span) {
      const knots = [];
      for (let i = 0; i <= 32; ++i) {
        const u = i / 32, angle = tier * 0.72 + (span + u) * 2 * Math.PI / spans;
        const ca = Math.cos(angle), sa = Math.sin(angle);
        // Elegant deep double-grace catenary arc
        const dropCurve = Math.pow(4 * u * (1 - u), 1.12);
        const y = height - (1.08 - 0.045 * tier) * dropCurve;
        const edge = boughRadius(y, angle) + 0.070;
        let r = edge;
        let recess = Infinity;
        for (const ball of placed) {
          const along = ball.x * ca + ball.z * sa;
          if (along <= 0) continue;
          const clearance = ball.s + 0.108;
          const d2 = (ball.z * ca - ball.x * sa) ** 2 + (ball.y - y) ** 2;
          const bulge = clearance - d2 / (2 * clearance);
          if (d2 > 4 * clearance * clearance) continue;
          if (nearCard.has(ball)) {
            const fold = smooth(clearance * clearance, 4 * clearance * clearance, d2);
            recess = Math.min(recess, mix(along - bulge, edge + 0.48, fold));
          } else r = Math.max(r, along + bulge);
        }
        r = Math.min(r, recess);
        for (const card of cardSlots) {
          const d = Math.hypot(card.z * ca - card.x * sa, card.y - y);
          if (card.x * ca + card.z * sa > 0 && d < 0.84)
            r = Math.min(r, mix(Math.hypot(card.x, card.z) - 0.26, edge, smooth(0.60, 0.84, d)));
        }
        knots.push(new THREE.Vector3(ca * r, y, sa * r));
      }
      const chain = new THREE.CatmullRomCurve3(knots);
      const n = 2 * Math.round(chain.getLength() / 0.156);
      for (let k = 0; k < n; ++k) {
        const pt = chain.getPointAt(k / n);
        const isNadir = k === n / 2;
        const rx = isNadir ? 0.044 : k % 5 === 0 ? 0.036 : 0.027;
        const ry = isNadir ? 0.068 : rx;
        festoonItems.push({
          x: pt.x, y: pt.y, z: pt.z, rx, ry,
          seed: rndC(), s2: rndC(), s3: rndC(), tA: timeAtU(uAtY(pt.y)) + 0.48,
        });
      }
    }
  });
  const festoonMat = new THREE.MeshStandardMaterial({
    color: 0xffecd0, metalness: 0.46, roughness: 0.18,
    emissive: 0x624322, emissiveIntensity: 0.72, envMapIntensity: 1.95,
  });
  festoonMat.customProgramCacheKey = () => 'deco_pearl_festoon_v19';
  festoonMat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float pNdv = clamp(abs(dot(normal, geometryViewDir)), 0.0, 1.0);
      float pRim = pow(1.0 - pNdv, 2.8);
      outgoingLight += vec3(1.0, 0.94, 0.82) * (pRim * 0.30);
      outgoingLight = clamp(outgoingLight, 0.0, 2.15);
      #include <opaque_fragment>`);
  };
  const festoons = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), festoonMat, festoonItems.length);
  festoons.name = 'Champagne pearl festoons';
  festoons.frustumCulled = false;
  scene.add(festoons);
  let festoonsRestDirty = true;

  // Give the ribbon crests first choice of the full-size bows.
  const heroBows = 14, secondaryBows = 8;
  const bows = [];
  const clearOfCardsAndBaubles = (x, y, z, minBauble, minCard) => {
    for (const p of placed) if (Math.hypot(p.x - x, p.y - y, p.z - z) < p.s + minBauble) return false;
    for (const c of cardSlots) {
      if (Math.hypot(c.x - x, c.y - y, c.z - z) < minCard) return false;
      if (Math.hypot(c.x - x, (c.y + 0.44) - y, c.z - z) < minCard * 0.72) return false;
    }
    return true;
  };
  for (const cr of ribbonCrests) {
    if (clearOfCardsAndBaubles(cr.x, cr.y, cr.z, 0.22, 0.62)) {
      const r = Math.hypot(cr.x, cr.z) + 0.04;
      bows.push({
        x: Math.cos(cr.a) * r, y: cr.y, z: Math.sin(cr.a) * r,
        a: cr.a, s: 0.78 + (1 - cr.h) * 0.44, seed: rndC(), s2: rndC(), s3: rndC(),
        tA: timeAtU(uAtY(cr.y)) + 0.34,
      });
    }
  }
  for (let i = 0, tries = 0; bows.length < heroBows + secondaryBows && tries < 2400; i++, tries++) {
    const h = 0.16 + rndC() * 0.68;
    const y = h * H;
    const a = i * GOLDEN * 1.65 + rndC() * 0.45;
    const r = boughRadius(y, a) * 1.015 + 0.055;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!clearOfCardsAndBaubles(x, y, z, 0.28, 0.72)) continue;
    if (bows.some((b) => Math.hypot(b.x - x, b.y - y, b.z - z) < 1.15)) continue;
    bows.push({
      x, y, z, a, s: 0.76 + (1 - h) * 0.42, seed: rndC(), s2: rndC(), s3: rndC(),
      tA: timeAtU(uAtY(y)) + 0.36,
    });
  }
  for (let i = heroBows; i < bows.length; i++) bows[i].s *= 0.58;
  const bowGeos = buildCoutureBowGeometries();
  const bowVelvetMesh = new THREE.InstancedMesh(bowGeos.velvetGeo, velvetMat, bows.length);
  const bowGoldMesh = new THREE.InstancedMesh(bowGeos.goldGeo, goldTrimMat, bows.length);
  bowVelvetMesh.frustumCulled = false; bowGoldMesh.frustumCulled = false;
  scene.add(bowVelvetMesh, bowGoldMesh);

  // 3) 20 hanging faceted crystal icicle prisms + 16 ornate pierced gold snowflake medallions (36 total!)
  const icicles = [];
  for (let i = 0, tries = 0; icicles.length < 20 && tries < 3000; i++, tries++) {
    const h = 0.15 + rndC() * 0.72;
    const y = h * H;
    const a = i * GOLDEN * 2.25 + 0.55 + rndC() * 0.35;
    const r = boughRadius(y, a) * 1.02 + 0.075;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!clearOfCardsAndBaubles(x, y - 0.34, z, 0.26, 0.75)) continue;
    if (bows.some((b) => Math.hypot(b.x - x, b.y - (y - 0.26), b.z - z) < 0.72)) continue;
    if (icicles.some((ic) => Math.hypot(ic.x - x, ic.y - y, ic.z - z) < 0.88)) continue;
    icicles.push({
      x, y, z, a, s: (0.86 + (1 - h) * 0.34) * (0.90 + rndC() * 0.22),
      seed: rndC(), s2: rndC(), s3: rndC(), spin: 0.38 + rndC() * 0.42, tA: timeAtU(uAtY(y)) + 0.42,
    });
  }
  const icicleGeos = buildIcicleGeometries();
  const icicleCrystalMesh = new THREE.InstancedMesh(icicleGeos.crystalGeo, icicleMat, icicles.length);
  const icicleHangerMesh = new THREE.InstancedMesh(icicleGeos.hangerGeo, goldTrimMat, icicles.length);
  icicleCrystalMesh.frustumCulled = false; icicleHangerMesh.frustumCulled = false;
  scene.add(icicleCrystalMesh, icicleHangerMesh);

  const snowflakes = [];
  for (let i = 0, tries = 0; snowflakes.length < 16 && tries < 3000; i++, tries++) {
    const h = 0.17 + rndC() * 0.68;
    const y = h * H;
    const a = i * GOLDEN * 1.85 + 1.9 + rndC() * 0.35;
    const r = boughRadius(y, a) * 1.02 + 0.085;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!clearOfCardsAndBaubles(x, y - 0.32, z, 0.28, 0.78)) continue;
    if (bows.some((b) => Math.hypot(b.x - x, b.y - (y - 0.28), b.z - z) < 0.76)) continue;
    if (icicles.some((ic) => Math.hypot(ic.x - x, ic.y - y, ic.z - z) < 0.72)) continue;
    if (snowflakes.some((sf) => Math.hypot(sf.x - x, sf.y - y, sf.z - z) < 0.96)) continue;
    snowflakes.push({
      x, y, z, a, s: (0.88 + (1 - h) * 0.32) * (0.92 + rndC() * 0.20),
      seed: rndC(), s2: rndC(), s3: rndC(), spin: 0.26 + rndC() * 0.32, tA: timeAtU(uAtY(y)) + 0.44,
    });
  }
  const sfGeos = buildSnowflakeGeometries();
  const sfGoldMesh = new THREE.InstancedMesh(sfGeos.goldGeo, snowflakeGoldMat, snowflakes.length);
  const sfGemMesh = new THREE.InstancedMesh(sfGeos.gemGeo, icicleMat, snowflakes.length);
  sfGoldMesh.frustumCulled = false; sfGemMesh.frustumCulled = false;
  scene.add(sfGoldMesh, sfGemMesh);

  // ---------------------------------------------------------------- Regal living 5-ring astrolabe crystal-star topper
  const pickables = [];
  const orbGroup = new THREE.Group();
  orbGroup.position.set(0, ORB_Y, 0); scene.add(orbGroup);

  const orbU = {
    uTime: { value: 0 }, uI: { value: 0 }, uPulse: { value: 0 },
    uA: { value: new THREE.Color(1,0.76,0.38) }, uB: { value: new THREE.Color(0.55,0.38,1) },
  };
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72, 5), new THREE.ShaderMaterial({
    uniforms: orbU, transparent: true,
    vertexShader: `varying vec3 vN, vV, vAxis;
      void main(){
        vN = normalMatrix*normal;
        vec4 mv = modelViewMatrix*vec4(position,1.0);
        vV = -mv.xyz;
        vAxis = -modelViewMatrix[3].xyz;
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform float uTime, uI, uPulse;
      uniform vec3 uA, uB;
      varying vec3 vN, vV, vAxis;
      void main(){
        vec3 N = safeNormalize3(vN), V = safeNormalize3(vV), axis = safeNormalize3(vAxis);
        vec3 facet = safeNormalize3(cross(dFdx(vN),dFdy(vN)));
        vec3 glassN = safeNormalize3(mix(N,facet,0.25));
        float ndv = clamp(dot(N,V),0.0,1.0);
        float rim = safePow(1.0-ndv,4.2);
        // Trace into the crystal to a floating faceted 8-pointed Bethlehem star plane through its centre.
        vec3 ray = refract(-V,glassN,0.68);
        vec3 hit = N + ray*(dot(N,axis)/max(0.14,-dot(ray,axis)));
        vec3 right = safeNormalize3(cross(vec3(0.0,1.0,0.0),axis));
        vec2 p = vec2(dot(hit,right),dot(hit,cross(axis,right)));
        p.y -= 0.032*sin(uTime*1.65);
        float a = (dot(p,p)>1e-10 ? atan(p.x,p.y) : 0.0)+0.095*sin(uTime*0.78);
        float r = length(p);
        // Primary 4-point cardinal star + secondary 4-point diagonal star (true 8-ray Bethlehem crystal!)
        float s4a = mod(a+0.785398,1.570796)-0.785398;
        float breath = sin(uTime*.93);
        float e1 = r*(cos(s4a)+3.15*abs(sin(s4a)))-.455-.023*breath;
        float s4b = mod(a,1.570796)-0.785398;
        float e2 = r*(cos(s4b)+2.85*abs(sin(s4b)))-.325+.014*breath;
        float edge = min(e1,e2);
        float aa = clamp(fwidth(edge),0.005,0.038);
        float star = invSmooth(-aa,aa,edge);
        // Crisp faceted diamond bevel shading: alternating warm/bright crystal facets along every ray
        float raySide = step(0.0, e1 < e2 ? s4a : s4b);
        float activeAng = e1 < e2 ? s4a : s4b;
        float facetWave = 0.5 + 0.5 * cos(floor((a + 3.14159) / 0.392699) * 1.95 + uTime * 1.55);
        float bevel = mix(0.32, 1.14, raySide) * mix(0.70, 1.16, facetWave);
        float crownRidge = exp(-abs(activeAng) * 14.0) * invSmooth(0.05, 0.46, r);
        float spineSpark = exp(-abs(activeAng) * 34.0) * smoothstep(0.06, 0.22, r) * invSmooth(0.32, 0.48, r);
        vec3 gold = mix(vec3(0.98, 0.56, 0.14), vec3(1.0, 0.93, 0.66), clamp(0.08 + 0.30 * facetWave + 0.36 * raySide + 0.30 * crownRidge, 0.0, 1.0));
        // Disciplined HDR luminance: noble jewel starlight with razor facets idle, radiant surge on pulse
        vec3 core = gold * (0.28 + 1.08 * bevel + 0.32 * crownRidge + 0.42 * spineSpark + 0.34 * uPulse);
        // Eight kite facets around a crisp octagonal table + delicate internal astrolabe degree ring
        float cut = a + 0.16 * sin(0.52 * uTime);
        float sector = floor((cut + 3.141593) / 0.785398);
        float plane = r * cos(mod(cut, 0.785398) - 0.392699);
        float flash = 0.5 + 0.5 * cos(2.356194 * sector + uTime * 0.88);
        vec3 prism = mix(vec3(0.54, 0.78, 1.0), vec3(1.0, 0.80, 0.44), flash);
        prism *= 0.34 + 1.42 * flash + 0.26 * step(0.5, fract(cut / 0.785398));
        prism = mix(prism, vec3(1.88, 1.72, 1.32), invSmooth(0.036, 0.052, plane));
        core = mix(core, prism, invSmooth(0.092, 0.120, plane));
        float cloud = vnoise(p * 4.2 + uTime * 0.08) * 0.65 + vnoise(p * 9.2 - uTime * 0.14) * 0.35;
        float veil = safePow(0.5 + 0.5 * sin(r * 13.0 + cloud * 6.0 - uTime * 0.56), 3.2);
        // Delicate refracted celestial compass halo & 24 brass degree ticks hovering around the 8-point crystal star
        float compassRing = exp(-abs(r - 0.495) * 95.0) * 0.42;
        float compassTick = exp(-abs(r - 0.515) * 34.0) * safePow(0.5 + 0.5 * cos(a * 24.0 - uTime * 0.35), 14.0) * 0.52;
        vec3 col = vec3(0.005, 0.011, 0.028) + mix(uB, uA, cloud) * veil * 0.15;
        col += uA * (exp(-r * r * 10.5) * (0.12 + 0.34 * uPulse) + (compassRing + compassTick) * (0.65 + 0.45 * uPulse));
        col = mix(col, core, star);
        float glint = safePow(dot(glassN, safeNormalize3(vec3(-0.45, 0.54, 0.74))), 150.0);
        vec3 dispersion = vec3(0.032, 0.014, 0.044) * sin(vec3(0.0, 2.1, 4.2) + ndv * 56.0);
        col += (vec3(0.76, 0.89, 1.0) + dispersion) * rim * 0.94 + vec3(0.90, 0.95, 1.0) * glint * 1.60;
        gl_FragColor = vec4(clamp(col * uI, 0.0, 2.15), clamp((0.74 + star * 0.26 + rim * 0.26 + glint * 0.22) * uI, 0.0, 1.0));
      }`,
  }));
  orb.userData.orb = true; pickables.push(orb); orbGroup.add(orb);

  // Three golden celestial astrolabe rings with engraved degree-ticks & star studs + sculpted base mount
  const ringGlow = [0.115, 0.092, 0.075];
  const ringMats = [0xffe092, 0xdba04c, 0xfff0cc].map((color, i) => standard({
    color, metalness: 1, roughness: [0.10, 0.20, 0.07][i], envMapIntensity: [2.25, 1.90, 2.45][i],
    emissive: new THREE.Color(1, 0.74, 0.32), emissiveIntensity: ringGlow[i],
  }));
  const ringMat = ringMats[0];
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.026, 8, 48), ringMat);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.020, 8, 48), ringMats[1]);
  const ring3 = new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.015, 8, 48), ringMats[2]);
  const trim1 = buildAstrolabeRingTrim(0.94, 0.026, 24, 8, false, false);
  const trim2 = buildAstrolabeRingTrim(1.12, 0.020, 36, 12, true, false);
  const trim3 = buildAstrolabeRingTrim(1.26, 0.015, 48, 8, false, true);
  ring1.add(new THREE.Mesh(trim1.goldGeo, ringMats[2]));
  ring2.add(new THREE.Mesh(trim2.goldGeo, ringMats[0]));
  ring3.add(new THREE.Mesh(trim3.goldGeo, ringMats[2]));
  if (trim3.gemGeo) ring3.add(new THREE.Mesh(trim3.gemGeo, icicleMat));
  orbGroup.add(ring1, ring2, ring3);

  // Two pierced celestial meridians with engraved degree ticks share one brass batch (between 0.72 crystal & 0.94 armature)
  const meridianParts = [
    new THREE.TorusGeometry(0.79, 0.010, 5, 44),
    new THREE.TorusGeometry(0.758, 0.0045, 4, 44),
  ];
  for (let i = 0; i < 16; ++i) {
    const a = i * Math.PI / 8;
    meridianParts.push(
      new THREE.TorusGeometry(0.028, 0.005, 3, 7).scale(0.68, 2.27, 1).translate(0.79, 0, 0).rotateZ(a),
      new THREE.BoxGeometry(0.026, 0.006, 0.012).translate(0.774, 0, 0).rotateZ(a + Math.PI / 16)
    );
  }
  const meridians = new THREE.InstancedMesh(mergeClean(meridianParts), ringMats[1], 2);
  meridians.name = 'Counter-rotating brass meridians';
  const meridianEuler = new THREE.Euler();
  orbGroup.add(meridians);

  // Sculpted golden chalice mount seating the astrolabe onto the tree apex
  const mountProfile = [
    [0.12, -1.24], [0.18, -1.14], [0.09, -1.04], [0.15, -0.96], [0.06, -0.90], [0.02, -0.84],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  orbGroup.add(new THREE.Mesh(new THREE.LatheGeometry(mountProfile, 12), ringMats[1]));

  const crownRod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.028, 0.68, 8), ringMat); crownRod.position.y = 1.42; orbGroup.add(crownRod);
  // Crisp multi-ray faceted Bethlehem star finial (sharp 8-ray jewelry facets + twin pierced halo rings)
  const crownStar = new THREE.Group();
  crownStar.position.y = 1.84;
  const crownSpikeGeo = mergeClean([
    new THREE.OctahedronGeometry(0.118, 0).scale(0.52, 2.42, 0.46),
    new THREE.OctahedronGeometry(0.108, 0).scale(1.92, 0.44, 0.44),
    new THREE.OctahedronGeometry(0.088, 0).scale(0.44, 0.44, 1.62),
    new THREE.OctahedronGeometry(0.082, 0).scale(0.35, 1.50, 0.35).rotateZ(Math.PI / 4),
    new THREE.OctahedronGeometry(0.082, 0).scale(0.35, 1.50, 0.35).rotateZ(-Math.PI / 4),
    new THREE.OctahedronGeometry(0.068, 0).scale(0.32, 1.24, 0.32).rotateX(Math.PI / 4),
    new THREE.OctahedronGeometry(0.068, 0).scale(0.32, 1.24, 0.32).rotateX(-Math.PI / 4),
    new THREE.TorusGeometry(0.168, 0.009, 4, 20),
    new THREE.TorusGeometry(0.122, 0.006, 4, 18),
  ]);
  crownStar.add(
    new THREE.Mesh(crownSpikeGeo, ringMats[2]),
    new THREE.Mesh(new THREE.OctahedronGeometry(0.078, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.55, 1.28, 0.72) }))
  );
  orbGroup.add(crownStar);

  // 2 delicate orbiting golden micro-moons with tilted equatorial halo rings
  const buildMicroMoon = (rCore, rRing, mat) => {
    const g = new THREE.Group();
    g.add(
      new THREE.Mesh(new THREE.OctahedronGeometry(rCore, 1), mat),
      new THREE.Mesh(new THREE.TorusGeometry(rRing, rCore * 0.14, 4, 16), ringMats[2])
    );
    g.children[1].rotation.x = Math.PI * 0.38;
    const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(rCore * 0.48, 0), icicleMat);
    jewel.position.set(rRing, 0, 0);
    g.children[1].add(jewel);
    return g;
  };
  const microMoon1 = buildMicroMoon(0.068, 0.118, ringMats[0]);
  const microMoon2 = buildMicroMoon(0.052, 0.094, ringMats[2]);
  orbGroup.add(microMoon1, microMoon2);

  const pendants = [-.7,0,.7].map(ang => new THREE.OctahedronGeometry(.065)
    .scale(1,1.5,1).translate(Math.sin(ang)*1.15,-Math.cos(ang)*1.18-.22,0));
  orbGroup.add(new THREE.Mesh(mergeClean(pendants),ringMat));

  // Single-focal-point refined 4-way optical starlight cross flare (unique focal crown of the entire scene; zero washout)
  const flareU = { uI: { value: 0 }, uRot: { value: 0 }, uC: { value: new THREE.Color(1, 0.84, 0.52) } };
  const flare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: flareU, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv - 0.5; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform float uI, uRot; uniform vec3 uC; varying vec2 vUv;
      void main(){
        vec2 raw = vUv * 2.0;
        float ca = cos(uRot), sa = sin(uRot);
        vec2 p = vec2(raw.x * ca - raw.y * sa, raw.x * sa + raw.y * ca);
        float r = length(p);
        float edgeFade = invSmooth(0.84, 1.0, r);
        if (edgeFade <= 0.001) discard;
        // Crisp 4-way optical diffraction spikes (slightly wider horizontal bar + lofty vertical spire)
        float hRay = exp(-abs(p.y) * 92.0) * exp(-abs(p.x) * 2.55) * 0.92
                   + exp(-abs(p.y) * 32.0) * exp(-abs(p.x) * 4.4) * 0.16;
        float vRay = exp(-abs(p.x) * 102.0) * exp(-abs(p.y) * 2.90) * 0.82
                   + exp(-abs(p.x) * 36.0) * exp(-abs(p.y) * 5.0) * 0.14;
        // Tight diamond pinpoint core + restrained aura (no milky haze washout over the sky or crystal star)
        float pinpoint = exp(-r * r * 34.0) * 0.42 + exp(-r * 6.8) * 0.075;
        vec3 warmCore = mix(vec3(1.0, 0.97, 0.88), uC, smoothstep(0.04, 0.42, r));
        vec3 tipTint = mix(warmCore, vec3(0.92, 0.96, 1.0), smoothstep(0.32, 0.85, r) * 0.25);
        vec3 c = warmCore * pinpoint + tipTint * (hRay + vRay);
        gl_FragColor = vec4(clamp(c * uI * edgeFade, 0.0, 2.15), 1.0);
      }`,
  }));
  flare.renderOrder = 20; scene.add(flare);

  // ---------------------------------------------------------------- gifts (14 clickable boxes) + 4 glowing base lanterns + octagonal sanctuary plinth
  const gifts = [];
  const grain = mulberry32(7102);
  const pixels = new Uint8Array(128*128*4);
  for (let i=0; i<pixels.length; i+=4) {
    const v = Math.floor(165+90*grain());
    pixels[i] = pixels[i+1] = pixels[i+2] = v; pixels[i+3] = 255;
  }
  const paper = new THREE.DataTexture(pixels,128,128);
  paper.wrapS = paper.wrapT = THREE.RepeatWrapping;
  paper.repeat.set(3,3);
  paper.generateMipmaps = true;
  paper.minFilter = THREE.LinearMipmapLinearFilter;
  paper.magFilter = THREE.LinearFilter;
  paper.needsUpdate = true;

  // Build Grand Octagonal Carved-Stone & Antique-Brass Tree Sanctuary Plinth right at snow-island edge
  const sanctuary = buildSanctuaryPlinth(scene, paper, velvetMat, orbU);

  const palette = [[0x8f111a, 0xe8bc64], [0x0f4732, 0xe0b45e], [0xf0e4cc, 0xb81a24], [0x14264a, 0xe0b45e], [0x9e1622, 0xf5ebd6], [0xdec288, 0x8f111a], [0x1c523a, 0xe8bc64], [0x6b0d30, 0xf0c97a], [0xf5f1e8, 0xc8922f], [0xa81c24, 0x1c523a], [0x243666, 0xf0c97a], [0xd49c34, 0x8f111a], [0x7a1228, 0xf5ebd6], [0x123e2e, 0xd49c34]];
  // Subtle clearance tuck on only the 2 outermost front gifts so all 14 sit cleanly inside the octagonal sanctuary curb (A_in = 4.56)
  const giftSanctuaryFit = {
    7: { x: -2.08, z: 3.68, yaw: Math.PI / 4 },
    13: { x: -0.34, z: 4.08, yaw: 0.08 },
  };
  GIFT_SPOTS.forEach(([sx, sz, w, h, d], i) => {
    const fit = giftSanctuaryFit[i];
    const x = fit ? fit.x : sx;
    const z = fit ? fit.z : sz;
    const [cb, cr] = palette[i % palette.length];
    const g = new THREE.Group();
    const boxM = standard({ color: cb, roughness: 0.69, roughnessMap: paper, bumpMap: paper, bumpScale: 0.0007, metalness: 0.06, envMapIntensity: 0.82 });
    const ribM = standard({ color: cr, roughness: 0.205, metalness: 0.56, envMapIntensity: 1.38 });
    const body = new THREE.Mesh(new RoundedBoxGeometry(w, h * 0.86, d, 1, 0.024), boxM); body.position.y = h * 0.43; g.add(body);
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.01, h * 0.87, d * 0.16), ribM); r1.position.y = h * 0.43; g.add(r1);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, h * 0.87, d * 1.01), ribM); r2.position.y = h * 0.43; g.add(r2);
    const lid = new THREE.Group();
    const lb = new THREE.Mesh(new RoundedBoxGeometry(w * 1.06, h * 0.16, d * 1.06, 1, 0.018), boxM); lid.add(lb);
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.07, h * 0.17, d * 0.16), ribM); lid.add(l1);
    const l2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, h * 0.17, d * 1.07), ribM); lid.add(l2);
    // Single merged sculpted 4-loop satin couture bow + pinched knot + flowing tails (saves 14 draw calls!)
    const bowMesh = new THREE.Mesh(buildLuxuryGiftBowGeo(Math.min(w, d)), ribM);
    bowMesh.position.y = h * 0.08;
    lid.add(bowMesh);
    lid.position.y = h * 0.92; g.add(lid);
    const randYaw = rnd() * 1.2 - 0.6;
    g.position.set(x, 0, z); g.rotation.y = fit ? fit.yaw : randYaw;
    scene.add(g);
    const gift = { g, lid, h, w, d, x, z, t0: I.ignite + 0.5 + i * 0.08, open: -10, seed: rnd(), s2: rnd(), s3: rnd(), id: i };
    g.traverse((m) => { if (m.isMesh) { m.userData.gift = gift; pickables.push(m); } });
    gifts.push(gift);
  });
  // Warm antique glass lanterns flanking the front sanctuary apron (clear of curb, finials, gifts & train)
  const baseLanterns = [];
  const lantFrameM = standard({ color: 0x623820, metalness: 0.88, roughness: 0.27 });
  const lantGlassM = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vUv; varying vec3 vN, vV;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.0);
        vUv=uv; vN=normalMatrix*normal; vV=-mv.xyz;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `${GLSL_COMMON}
      varying vec2 vUv; varying vec3 vN,vV;
      void main(){
        vec2 p = abs(vUv-0.5)*2.0;
        float edge = smoothstep(0.62,1.0,max(p.x,p.y));
        float rim = safePow(1.0-abs(dot(safeNormalize3(vN),safeNormalize3(vV))),3.0);
        vec3 warm = vec3(1.0,0.43,0.10)*(0.24+0.82*exp(-2.6*dot(p,p)));
        vec3 col = mix(warm,vec3(0.046,0.022,0.009),edge)+vec3(0.16,0.22,0.29)*rim;
        gl_FragColor = vec4(clamp(col,0.0,2.15),0.34+edge*0.49+rim*0.12);
      }`,
  });
  const frame = [new THREE.BoxGeometry(0.42,0.08,0.42).translate(0,0.04,0),
    new THREE.BoxGeometry(0.395,0.032,0.395).translate(0,0.60,0),
    new THREE.ConeGeometry(0.32,0.24,4).rotateY(Math.PI/4).translate(0,0.72,0)];
  for (const x of [-0.17,0.17]) for (const z of [-0.17,0.17])
    frame.push(new THREE.BoxGeometry(0.025,0.54,0.025).translate(x,0.335,z));
  const frameGeo = mergeGeometries(frame);
  const glassGeo = new THREE.BoxGeometry(0.34,0.52,0.34);
  const wickGeo = new THREE.SphereGeometry(1,8,6);
  const wickPos = wickGeo.attributes.position;
  const wickColors = new THREE.BufferAttribute(new Float32Array(3*wickPos.count),3);
  const ember = new THREE.Color(1.92,0.54,0.10), ivory = new THREE.Color(2.10,1.65,0.88);
  const fire = new THREE.Color();
  for (let i=0; i<wickPos.count; i++) {
    const y = wickPos.getY(i), tip = smooth(-0.32,1,y);
    const width = 1-0.79*tip;
    wickPos.setXYZ(i,wickPos.getX(i)*width+0.15*tip*tip,y+0.28*tip,wickPos.getZ(i)*width);
    fire.copy(ivory).lerp(ember,smooth(-0.68,0.85,y));
    wickColors.setXYZ(i,fire.r,fire.g,fire.b);
  }
  wickGeo.setAttribute('color',wickColors);
  const wickMat = new THREE.MeshBasicMaterial({vertexColors:true});
  [[-1.22, 5.10], [1.22, 5.10], [-4.05, 3.35], [4.05, 3.35]].forEach(([x,z])=>{
    const lg = new THREE.Group(); lg.position.set(x,0,z);
    const glass = new THREE.Mesh(glassGeo,lantGlassM); glass.position.y=0.34;
    const wick = new THREE.Mesh(wickGeo,wickMat);
    wick.position.y=0.33; wick.scale.set(0.066,0.155,0.066);
    lg.add(new THREE.Mesh(frameGeo,lantFrameM),glass,wick);
    scene.add(lg); baseLanterns.push({lg,wick});
  });

  const contactStatic = [
    { type: 'ellipse', x: 0, z: 0, rx: 2.55, rz: 2.55, yaw: 0, strength: 0.67, softness: 1.64, height: 0, visible: true },
    ...sanctuary.contactStatic,
  ];
  // Strictly 18 pre-allocated dynamic slots (14 gifts + 4 lanterns) so total dynamic slots stay <= 28
  const contactDynamic = gifts.map(({g,x,z,w,d})=>({
    type: 'roundedBox', x, z, rx: w/2, rz: d/2, yaw: g.rotation.y,
    strength: 0.64, softness: 0.22, height: 0, visible: false,
  }));
  for (const {lg} of baseLanterns) contactDynamic.push({
    type: 'roundedBox', x: lg.position.x, z: lg.position.z, rx: 0.21, rz: 0.21,
    yaw: 0, strength: 0.61, softness: 0.16, height: 0, visible: false,
  });

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qY = new THREE.Quaternion(), qX = new THREE.Quaternion(), qZ = new THREE.Quaternion();
  const sc = new THREE.Vector3(), pv = new THREE.Vector3(), P = [0, 0, 0];
  const counts = [0, 0, 0, 0];
  const tint = new THREE.Color(), tint2 = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const xAxis = new THREE.Vector3(1, 0, 0), zAxis = new THREE.Vector3(0, 0, 1);

  // Tree Dress Couture Style: 0 = 经典绿金冷杉, 1 = 初雪银霜冷杉, 2 = 玫瑰金高定冷杉
  let treeDress = 0;
  let lastTheme = null;
  const DRESS_PALETTES = {
    1: { // 初雪银霜冷杉 — frosted alpine ice-blue, sterling silver & moonlight champagne
      baubles: [0x4b80c4, 0xe6e4dc, 0xf2f7ff, 0x1d4e78],
      baubleWire: [0xedf4ff, 0xf8fbff, 0xdce8fa, 0xeaf2ff],
      sash: 0x163664, sashRim: 0x82beff, sashGold: 0xe6effc,
      velvet: 0x1b4278, velvetRim: 0x9ad0ff, velvetGold: 0xeaf2ff,
      piping: 0xd6e2f2, goldTrim: 0xe4eefb, snowflake: 0xeaf2ff,
      bead: 0xe6edf6, festoon: 0xf2f7ff, festoonEmissive: 0x32465e,
      icicle: 0xd8f2ff, icicleEmissive: 0x14385c,
    },
    2: { // 玫瑰金高定冷杉 — Parisian rose-gold, champagne blush & velvet rose-garnet
      baubles: [0xb84664, 0xe8a892, 0xfbece6, 0x6e203e],
      baubleWire: [0xffcfb4, 0xffe4d4, 0xf5beaa, 0xfbc4a8],
      sash: 0x7c2942, sashRim: 0xe87c9a, sashGold: 0xffcfb4,
      velvet: 0x9a3652, velvetRim: 0xff96b0, velvetGold: 0xffd6be,
      piping: 0xe4ab90, goldTrim: 0xf4bfa4, snowflake: 0xf7c2a6,
      bead: 0xf6c9b2, festoon: 0xffe3d4, festoonEmissive: 0x683c34,
      icicle: 0xfff0f2, icicleEmissive: 0x281422,
    },
  };

  function setTheme(th, k) {
    if (!th) return;
    lastTheme = th;
    const warm = th.name === '暖金冬夜';
    const isIce = th.name === '极光冰晶';
    const isNoir = th.name === '黑金奢华';
    const dp = DRESS_PALETTES[treeDress];

    if (dp) {
      for (let i = 0; i < 4; i++) {
        mats[i].color.lerp(tint.setHex(dp.baubles[i]), k);
        baubleGoldCols[i].lerp(tint2.setHex(dp.baubleWire[i]), k);
      }
      sashMat.color.lerp(tint.setHex(dp.sash), k);
      sashFibres.lerp(tint2.setHex(dp.sashRim), k);
      sashGoldCol.lerp(tint.setHex(dp.sashGold), k);
      pipingMat.color.lerp(tint.setHex(dp.piping), k);
      velvetMat.color.lerp(tint.setHex(dp.velvet), k);
      bowFibres.lerp(tint2.setHex(dp.velvetRim), k);
      bowGoldCol.lerp(tint.setHex(dp.velvetGold), k);
      goldTrimMat.color.lerp(tint.setHex(dp.goldTrim), k);
      snowflakeGoldMat.color.lerp(tint.setHex(dp.snowflake), k);
      beadMat.color.lerp(tint.setHex(dp.bead), k);
      festoonMat.color.lerp(tint.setHex(dp.festoon), k);
      festoonMat.emissive.lerp(tint2.setHex(dp.festoonEmissive), k);
      icicleMat.color.lerp(tint.setHex(dp.icicle), k);
      icicleMat.emissive.lerp(tint2.setHex(dp.icicleEmissive), k);
    } else {
      // Classic Green-Gold Fir (dress 0): Ruby, Champagne Gold, Ivory Pearl, Imperial Emerald under warm theme
      const classicBaubles = warm ? [0xa81224, 0xf0d290, 0xf6ecd8, 0x0e6344] : th.baubles;
      const wireHex = isIce ? 0xe4eeff : 0xf8d474;
      for (let i = 0; i < 4; i++) {
        mats[i].color.lerp(tint.setHex(classicBaubles[i]), k);
        baubleGoldCols[i].lerp(tint2.setHex(i === 1 && !isIce ? 0xfff0c2 : wireHex), k);
      }
      sashMat.color.lerp(tint.setHex(isIce ? 0x153973 : isNoir ? 0x17151c : 0x6f0f20), k);
      sashFibres.lerp(tint2.setHex(isIce ? 0x7cbcff : isNoir ? 0xe5b858 : 0xc4485c), k);
      sashGoldCol.lerp(tint.setHex(isIce ? 0xe4efff : isNoir ? 0xf6cf6c : 0xf2c968), k);
      pipingMat.color.lerp(tint.setHex(isIce ? 0xdde8fa : isNoir ? 0xf5cb68 : 0xdcb368), k);
      velvetMat.color.lerp(tint.setHex(isIce ? 0x153973 : isNoir ? 0x17151c : 0x8b0c1d), k);
      bowFibres.lerp(tint2.setHex(isIce ? 0x7cbcff : isNoir ? 0xe5b858 : 0xe63b4e), k);
      bowGoldCol.lerp(tint.setHex(isIce ? 0xe6f0ff : isNoir ? 0xf8d26e : 0xf6cf70), k);
      goldTrimMat.color.lerp(tint.setHex(isIce ? 0xdde8fa : isNoir ? 0xf5cb68 : 0xf2c86e), k);
      snowflakeGoldMat.color.lerp(tint.setHex(isIce ? 0xe6f0ff : isNoir ? 0xf8d06c : 0xf6cf74), k);
      beadMat.color.lerp(tint.setHex(isIce ? 0xe2ecfb : 0xf4cf80), k);
      festoonMat.color.lerp(tint.setHex(isIce ? 0xeef5ff : 0xffecd0), k);
      festoonMat.emissive.lerp(tint2.setHex(isIce ? 0x2c425e : 0x624322), k);
      icicleMat.color.lerp(tint.setHex(isIce ? 0xdcf4ff : isNoir ? 0xfff3de : 0xeef9ff), k);
      icicleMat.emissive.lerp(tint2.setHex(isIce ? 0x123254 : isNoir ? 0x22190c : 0x101c34), k);
    }

    orbU.uB.value.lerp(tint.fromArray(th.accent).multiplyScalar(0.85), k);
    tint.fromArray(th.spark);
    if (treeDress === 1) tint.lerp(tint2.setHex(0xd4ebff), 0.42);
    else if (treeDress === 2) tint.lerp(tint2.setHex(0xffb8a8), 0.40);
    orbU.uA.value.lerp(tint, k); flareU.uC.value.lerp(tint, k);
    for (const mat of ringMats) mat.emissive.lerp(tint, k);
    sanctuary.pearlU.uCol.value.lerp(tint, k);
    sanctuary.snowFlockMat.color.lerp(tint.setHex(isIce || treeDress === 1 ? 0xa8cae6 : isNoir ? 0x5c6474 : 0x9ab0cf), k);
    sanctuary.cornerApronMat.color.lerp(tint.setHex(isIce ? 0x13263e : isNoir ? 0x0d111a : 0x161f36), k);
  }

  function setTreeDress(styleIdx, opts = {}) {
    const idx = clamp(Math.round(Number(styleIdx) || 0), 0, 2);
    treeDress = idx;
    if (lastTheme) setTheme(lastTheme, opts && opts.instant ? 1.0 : 0.35);
    return treeDress;
  }
  function getTreeDress() { return treeDress; }

  function update(t, S, pixel) {
    jewelClock.value = t;
    counts.fill(0); let ci = 0, hi = 0;
    for (let i = 0; i < placed.length; i++) {
      const b = placed[i];
      let s = pop(S.intro, b.tA) * b.s; if (s <= 0) continue;
      const chaos = morphJS(b.x, b.y, b.z, b.tA, b.seed, b.s2, b.s3, S, P);
      s *= mix(1, 1.45, chaos);
      pv.set(P[0] + Math.sin(t * 1.2 + b.seed * 20) * 0.02, P[1], P[2]);
      qY.setFromAxisAngle(up, b.yaw + t * 0.12 * chaos);
      sc.setScalar(s); m4.compose(pv, qY, sc);
      groups[b.kind].setMatrixAt(counts[b.kind]++, m4);
      q.identity(); m4.compose(pv, q, sc); caps.setMatrixAt(ci++, m4);
      if (i < HERO_COUNT) {
        q.setFromAxisAngle(up, -Math.atan2(b.z, b.x));
        hangers.setMatrixAt(hi++, m4.compose(pv, q, sc));
      }
    }
    groups.forEach((g, k) => { g.count = counts[k]; g.instanceMatrix.needsUpdate = true; });
    hangers.count = hi; hangers.instanceMatrix.needsUpdate = true;
    caps.count = ci; caps.instanceMatrix.needsUpdate = true;

    // Total morph occupancy prevents mid-transition pop-back when switching directly between Galaxy <-> Heart
    const chaosAll = Math.min(1, S.gal + S.heart);

    // wax candles + sculpted 3D dual-layer teardrop flames with per-candle staggered breeze sway
    let ki = 0;
    const candleIgnite = smooth(I.ignite + 0.3, I.full + 0.3, S.intro) * (1 - chaosAll);
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const s = pop(S.intro, c.tA, 0.35) * (1 - chaosAll);
      if (s <= 0.01) continue;
      pv.set(c.x, c.y, c.z); q.identity(); sc.set(s, s * c.height, s); m4.compose(pv, q, sc);
      wickMesh.setMatrixAt(ki, m4);
      candleMesh.setMatrixAt(ki, m4);
      // Anchor flame base squarely onto wick tip; organic staggered breeze sway runs in vertex shader around baseY
      candleFlames.setMatrixAt(ki, m4);
      flameSeedAttr.setX(ki, c.seed);
      ki++;
    }
    wickMesh.count = ki; wickMesh.instanceMatrix.needsUpdate = true;
    candleMesh.count = ki; candleMesh.instanceMatrix.needsUpdate = true;
    candleFlames.count = ki; candleFlames.instanceMatrix.needsUpdate = true;
    candleFlames.visible = ki > 0 && candleIgnite > 0.01;
    flameSeedAttr.needsUpdate = true;
    flameU.uTime.value = t;
    flameU.uOn.value = candleIgnite;

    // cascading gold-embroidered velvet ribbon garlands (unwind smoothly along spiral peel during morph!)
    const ribIntro = smooth(I.climb0 + 0.45, I.ignite + 0.55, S.intro);
    sashMorphU.uRibGal.value = S.gal;
    sashMorphU.uRibHeart.value = S.heart;
    sashMorphU.uRibTime.value = t;
    ribbonGroup.visible = ribIntro > 0.015 && chaosAll < 0.88;
    if (ribbonGroup.visible) ribbonGroup.scale.setScalar(0.18 + 0.82 * easeOut(ribIntro));

    // double-strand champagne pearl festoons (100% synced morphJS; zero per-frame matrix loop when settled!)
    const festoonMoving = chaosAll > 0.0005 || S.intro < I.full + 1.0;
    if (festoonMoving || festoonsRestDirty) {
      let fi = 0;
      for (let i = 0; i < festoonItems.length; i++) {
        const f = festoonItems[i];
        const s = pop(S.intro, f.tA, 0.32); if (s <= 0.01) continue;
        const ch = morphJS(f.x, f.y, f.z, f.tA, f.seed, f.s2, f.s3, S, P);
        const fs = s * mix(1.0, 1.32, ch);
        pv.set(P[0], P[1], P[2]); q.identity(); sc.set(f.rx * fs, f.ry * fs, f.rx * fs);
        m4.compose(pv, q, sc);
        festoons.setMatrixAt(fi++, m4);
      }
      festoons.count = fi;
      festoons.instanceMatrix.needsUpdate = true;
      festoonsRestDirty = festoonMoving;
    }

    // sculpted 3D velvet couture bows (synchronized morphJS spiral peel!)
    let bwi = 0;
    for (let i = 0; i < bows.length; i++) {
      const bw = bows[i];
      const baseS = pop(S.intro, bw.tA, 0.42) * bw.s;
      if (baseS <= 0.01) continue;
      const ch = morphJS(bw.x, bw.y, bw.z, bw.tA, bw.seed, bw.s2, bw.s3, S, P);
      const s = baseS * (1 - smooth(0.56, 0.96, ch));
      if (s <= 0.01) continue;
      pv.set(P[0], P[1], P[2]);
      qY.setFromAxisAngle(up, Math.PI / 2 - bw.a + ch * (2.6 + bw.seed * 1.4));
      qX.setFromAxisAngle(xAxis, -0.22 + Math.sin(t * 1.1 + bw.seed * 19) * 0.025 + ch * 0.55);
      q.multiplyQuaternions(qY, qX);
      sc.setScalar(s);
      m4.compose(pv, q, sc);
      bowVelvetMesh.setMatrixAt(bwi, m4);
      bowGoldMesh.setMatrixAt(bwi++, m4);
    }
    bowVelvetMesh.count = bowGoldMesh.count = bwi;
    bowVelvetMesh.instanceMatrix.needsUpdate = true;
    bowGoldMesh.instanceMatrix.needsUpdate = true;

    // hanging faceted crystal icicle prisms (synchronized morphJS spiral peel!)
    let ici = 0;
    for (let i = 0; i < icicles.length; i++) {
      const ic = icicles[i];
      const baseS = pop(S.intro, ic.tA, 0.40) * ic.s;
      if (baseS <= 0.01) continue;
      const ch = morphJS(ic.x, ic.y, ic.z, ic.tA, ic.seed, ic.s2, ic.s3, S, P);
      const s = baseS * (1 - smooth(0.60, 0.98, ch));
      if (s <= 0.01) continue;
      pv.set(P[0], P[1], P[2]);
      qY.setFromAxisAngle(up, ic.a + t * ic.spin + ic.seed * 6.28 + ch * 3.2);
      qZ.setFromAxisAngle(zAxis, Math.sin(t * 1.35 + ic.seed * 24) * 0.045 + ch * 0.42);
      q.multiplyQuaternions(qZ, qY);
      sc.setScalar(s);
      m4.compose(pv, q, sc);
      icicleCrystalMesh.setMatrixAt(ici, m4);
      icicleHangerMesh.setMatrixAt(ici++, m4);
    }
    icicleCrystalMesh.count = icicleHangerMesh.count = ici;
    icicleCrystalMesh.instanceMatrix.needsUpdate = true;
    icicleHangerMesh.instanceMatrix.needsUpdate = true;

    // hanging ornate pierced gold snowflake medallions (synchronized morphJS spiral peel!)
    let sfi = 0;
    for (let i = 0; i < snowflakes.length; i++) {
      const sf = snowflakes[i];
      const baseS = pop(S.intro, sf.tA, 0.42) * sf.s;
      if (baseS <= 0.01) continue;
      const ch = morphJS(sf.x, sf.y, sf.z, sf.tA, sf.seed, sf.s2, sf.s3, S, P);
      const s = baseS * (1 - smooth(0.60, 0.98, ch));
      if (s <= 0.01) continue;
      pv.set(P[0], P[1], P[2]);
      const twirl = Math.sin(t * sf.spin + sf.seed * 20) * 0.52 + ch * 2.8;
      qY.setFromAxisAngle(up, Math.PI / 2 - sf.a + twirl);
      qZ.setFromAxisAngle(zAxis, Math.sin(t * 1.2 + sf.seed * 17) * 0.038);
      q.multiplyQuaternions(qY, qZ);
      sc.setScalar(s);
      m4.compose(pv, q, sc);
      sfGoldMesh.setMatrixAt(sfi, m4);
      sfGemMesh.setMatrixAt(sfi++, m4);
    }
    sfGoldMesh.count = sfGemMesh.count = sfi;
    sfGoldMesh.instanceMatrix.needsUpdate = true;
    sfGemMesh.instanceMatrix.needsUpdate = true;

    // sanctuary garland fairy pearls
    sanctuary.pearlU.uPixel.value = pixel || 0.001;
    sanctuary.pearlU.uOn.value = mix(0.28, 1.0, smooth(I.ignite, I.full, S.intro)) * (1 + 0.16 * (S.ledBoost ?? 0));

    // graduated gold bead swags (synchronized morphJS!)
    let bi = 0;
    for (const b of beads) {
      const s = pop(S.intro, b.tA, 0.3); if (s <= 0) continue;
      const ch = morphJS(b.x, b.y, b.z, b.tA, b.seed, b.s2, b.s3, S, P);
      pv.set(P[0], P[1], P[2]); q.identity(); sc.setScalar(s * b.sc * mix(1.0, 1.25, ch));
      m4.compose(pv, q, sc); beadMesh.setMatrixAt(bi++, m4);
    }
    beadMesh.count = bi; beadMesh.instanceMatrix.needsUpdate = true;

    // orb + 5 gilded celestial astrolabe rings + 2 orbiting micro-moons + Bethlehem crown star (scaled 1.45x as #1 focal crown)
    const ig = smooth(I.ignite - 0.15, I.ignite + 0.2, S.intro);
    orbU.uTime.value = t; orbU.uI.value = ig;
    const TOPPER_SCALE = 1.45;
    orbGroup.scale.setScalar(Math.max(0.0001, pop(S.intro, I.ignite - 0.1, 0.6)) * TOPPER_SCALE * mix(1, 1.18, chaosAll));
    orbGroup.visible = ig > 0.001;
    orbGroup.position.set(0, mix(ORB_Y + 0.36, 14.8, chaosAll), 0);
    ring1.rotation.set(0.75 + t * 0.35, t * 0.52, 0.2);
    ring2.rotation.set(-0.55 - t * 0.28, -t * 0.40, 0.6);
    ring3.rotation.set(0.25 + t * 0.18, t * 0.25, -0.45);
    meridians.setMatrixAt(0,m4.makeRotationFromEuler(meridianEuler.set(.46,.21*t,.38)));
    meridians.setMatrixAt(1,m4.makeRotationFromEuler(meridianEuler.set(-.51,-.17*t+.93,-.38)).scale(sc.setScalar(1.099)));
    meridians.instanceMatrix.needsUpdate = true;
    crownStar.rotation.y = t * 0.85;
    const a1 = t * 0.68, r1 = 1.46;
    microMoon1.position.set(Math.cos(a1) * r1, Math.sin(a1) * r1 * 0.42, Math.sin(a1) * r1 * 0.91);
    microMoon1.rotation.set(t * 0.45, -a1, 0.35);
    const a2 = -t * 0.52 + 2.2, r2 = 1.62;
    microMoon2.position.set(Math.cos(a2) * r2 * 0.88, Math.sin(a2) * r2 * 0.48, Math.sin(a2) * r2 * 0.88);
    microMoon2.rotation.set(-0.3, a2, t * 0.55);

    const burst = Math.exp(-Math.max(0, S.intro - I.ignite) * 2.2) * smooth(I.ignite - 0.1, I.ignite + 0.05, S.intro);
    const pulse = ig * smooth(0.18,1,S.ledBoost ?? 0);
    orbU.uPulse.value = pulse + burst;
    for (let i = 0; i < 3; i++) ringMats[i].emissiveIntensity = ringGlow[i] * (0.88 + 0.18 * Math.sin(t * 2.2 + i * 1.9)) + 0.88 * (pulse + burst);
    flareU.uI.value = (ig * (0.50 + 0.075 * Math.sin(t * 1.15)) + burst * 1.75 + pulse * 1.05) * (1 - (S.focusK || 0) * 0.78);
    flareU.uRot.value = 0.022 * Math.sin(t * 0.42);
    flare.visible = orbGroup.visible && flareU.uI.value > 0.003;
    flare.position.copy(orbGroup.position); flare.scale.setScalar(6.2 + burst * 8.2 + pulse * 3.8);

    // gifts & base lanterns
    for (const gf of gifts) {
      const k = clamp((S.intro - gf.t0) / 0.5);
      gf.g.visible = k > 0;
      const drop = (1 - easeOut(k)) * 2.4;
      galaxyJS(gf.seed, 0.15 + gf.s2 * 0.5, gf.s3, S, P);
      const ch = S.gal;
      gf.g.rotation.x = ch * Math.sin(t * 0.7 + gf.seed * 10) * 0.6;
      gf.g.rotation.z = ch * Math.cos(t * 0.5 + gf.seed * 7) * 0.5;
      const foot = contactDynamic[gf.id];
      // Project the tilted base corners onto world Y before measuring clearance.
      const rot = m4.makeRotationFromQuaternion(gf.g.quaternion).elements;
      const tilt = foot.rx*Math.abs(rot[1]) + foot.rz*Math.abs(rot[9]);
      const bounce = Math.abs(Math.sin(k*Math.PI*2))*0.12*(1-k);
      const altitude = Math.max(tilt, (P[1]-0.3)*ch);
      gf.g.position.set(mix(gf.x,P[0],ch), drop+bounce+altitude, mix(gf.z,P[2],ch));
      foot.x = gf.g.position.x; foot.z = gf.g.position.z;
      foot.height = gf.g.position.y-tilt+0.02;
      foot.visible = gf.g.visible; foot.yaw = gf.g.rotation.y;
      const ok = t - gf.open;
      const lift = ok >= 0 && ok < 2.2 ? Math.sin(Math.min(1, ok / 1.6) * Math.PI) : 0;
      gf.lid.position.y = gf.h * 0.92 + lift * 1.4;
      gf.lid.rotation.z = lift * 0.9; gf.lid.rotation.y = lift * 2.0;
    }
    const lanVis = S.intro > I.ignite + 0.6 && chaosAll < 0.7;
    for (let i=0; i<baseLanterns.length; i++) {
      const {lg,wick} = baseLanterns[i];
      lg.visible = lanVis;
      wick.scale.y = 0.151+0.009*Math.sin(t*9.4+i*2.5);
      wick.position.y = 0.332+0.012*Math.sin(t*4.7+i);
      const foot = contactDynamic[gifts.length+i];
      foot.visible = lanVis;
      foot.height = lg.position.y+0.02;
    }
  }
  const reflection = decoReflection(orbGroup, orbU, gifts, baseLanterns, palette, sanctuary);
  return {
    update, setTheme, setTreeDress, getTreeDress, gifts, pickables, orb, orbGroup,
    treeSkirt: sanctuary.treeSkirtMesh, candleFlames,
    ...reflection, contactStatic, contactDynamic,
    counts: {
      baubles: placed.length,
      candles: candles.length,
      beads: beads.length, microPearls: festoonItems.length,
      gifts: gifts.length,
      bows: bows.length, heroBows, secondaryBows: bows.length - heroBows,
      icicles: icicles.length,
      snowflakes: snowflakes.length,
      sanctuaryPearls: sanctuary.pearlCount,
    },
  };
}

// One draw per material, with opaque depth for boxes, lantern frames, sanctuary plinth and luminous cores.
function decoReflection(orbGroup, orbU, gifts, lanterns, palette, sanctuary) {
  const basic = (color) => new THREE.MeshBasicMaterial({color, depthWrite: true, toneMapped: false});
  const topper = new THREE.Mesh(new THREE.OctahedronGeometry(0.54,1),basic(0xffffff));
  const box = new THREE.BoxGeometry();
  const bodies = new THREE.InstancedMesh(box,basic(0xffffff),gifts.length);
  const lids = new THREE.InstancedMesh(box,basic(0xffffff),gifts.length);
  const bronze = new THREE.InstancedMesh(new THREE.BoxGeometry(0.40,0.12,0.40),basic(0x301a0e),lanterns.length*2);
  const flames = new THREE.InstancedMesh(new THREE.SphereGeometry(1,10,6),basic(new THREE.Color(1.85,0.88,0.25)),lanterns.length);
  const instancedProxies = [bodies, lids, bronze, flames];
  const reflectionProxies = [topper, ...instancedProxies, sanctuary.reflHull, sanctuary.reflPearls];
  for (const obj of reflectionProxies) { obj.visible = false; obj.frustumCulled = false; }
  const colors = palette.map(([paper,ribbon])=>new THREE.Color(paper).lerp(new THREE.Color(ribbon),0.08).multiplyScalar(0.24));
  const matrix = new THREE.Matrix4(), local = new THREE.Matrix4();
  function updateReflection(state = {}) {
    topper.visible = orbGroup.visible;
    topper.position.copy(orbGroup.position);
    topper.scale.copy(orbGroup.scale);
    topper.material.color.copy(orbU.uA.value).multiplyScalar(orbU.uI.value*Math.min(2.15,1.3+orbU.uPulse.value));
    let n = 0;
    for (const gf of gifts) {
      if (!gf.g.visible) continue;
      gf.g.updateMatrix(); gf.lid.updateMatrix();
      local.makeScale(gf.w,gf.h*0.86,gf.d).setPosition(0,gf.h*0.43,0);
      bodies.setMatrixAt(n,matrix.multiplyMatrices(gf.g.matrix,local));
      local.makeScale(gf.w*1.06,gf.h*0.16,gf.d*1.06);
      lids.setMatrixAt(n,matrix.multiplyMatrices(gf.g.matrix,gf.lid.matrix).multiply(local));
      bodies.setColorAt(n,colors[gf.id]); lids.setColorAt(n,colors[gf.id]);
      n++;
    }
    bodies.count = lids.count = n;
    if (n > 0) {
      bodies.instanceColor.needsUpdate = true;
      lids.instanceColor.needsUpdate = true;
    }
    n = 0;
    for (const {lg,wick} of lanterns) {
      if (!lg.visible) continue;
      const {x,y,z} = lg.position;
      bronze.setMatrixAt(2*n,matrix.makeTranslation(x,y+0.06,z));
      bronze.setMatrixAt(2*n+1,matrix.makeTranslation(x,y+0.65,z));
      flames.setMatrixAt(n,matrix.makeScale(0.08,wick.scale.y*1.12,0.08).setPosition(x,y+wick.position.y,z));
      n++;
    }
    bronze.count = 2*n; flames.count = n;
    for (const obj of instancedProxies) {
      obj.visible = obj.count > 0;
      obj.instanceMatrix.needsUpdate = true;
    }
    // Keep grounded sanctuary curb silhouette + garland fairy lights mirrored in the inner ice
    sanctuary.reflHull.visible = true;
    sanctuary.reflPearlU.uReflPixel.value = Math.max(1e-6, state.reflPixel ?? 0.002);
    sanctuary.reflPearlU.uOn.value = sanctuary.pearlU.uOn.value;
    sanctuary.reflPearls.visible = sanctuary.reflPearlU.uOn.value > 0.01;
  }
  return { reflectionProxies, updateReflection };
}
