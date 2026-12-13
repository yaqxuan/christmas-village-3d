// Three walkable AAA luxury 3D palace interiors built strictly inside the Imperial Winter Palace shells:
// 1. ballroom     — 冬宫水晶宴会厅 (Versailles Hall of Mirrors + Hermitage Grandeur)
// 2. conservatory — 皇家冰雪花房 (Enchanted Grand Palais Crystal Winter Garden)
// 3. salon        — 皇家壁炉书房与暖饮沙龙 (Opulent European Royal Chateau Library)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPalaceTextures, createVersaillesMirrorTex } from './palace_textures.js';
import { GLSL_COMMON, clamp, damp, mix, mulberry32, smooth } from './util.js';

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

export const PALACE_ROOMS = {
  ballroom: {
    id: 'ballroom',
    name: '冬宫水晶宴会厅',
    icon: '👑',
    outsidePos: [0, 3.1, -28.5],
    doorPos: [0, 2.7, -36.0],
    // Keep the doorway glide between the drapes and the crown in the 54° view.
    insidePos: [-2.45, 3.35, -37.55],
    insideTarget: [0.35, 6.28, -46.4],
    walkBounds: { minX: -15.5, maxX: 15.5, minZ: -46.2, maxZ: -37.5, minY: 1.5, maxY: 8.5 },
  },
  conservatory: {
    id: 'conservatory',
    name: '皇家冰雪花房',
    icon: '🌿',
    outsidePos: [-23.5, 2.7, -2.0],
    doorPos: [-30.0, 2.5, -2.0],
    insidePos: [-33.6, 2.45, -2.0],
    insideTarget: [-38.2, 2.3, -2.0],
    walkBounds: { minX: -42.5, maxX: -31.8, minZ: -9.5, maxZ: 5.5, minY: 1.4, maxY: 6.5 },
  },
  salon: {
    id: 'salon',
    name: '皇家壁炉书房',
    icon: '🔥',
    outsidePos: [23.5, 2.7, -2.0],
    doorPos: [30.0, 2.5, -2.0],
    insidePos: [33.6, 2.45, -2.0],
    insideTarget: [38.8, 2.2, -2.0],
    walkBounds: { minX: 31.8, maxX: 42.5, minZ: -9.5, maxZ: 5.5, minY: 1.4, maxY: 6.0 },
  },
};

// ---------------------------------------------------------------- Royal Crimson Carpet Runner Texture (DOM-safe)
function createRunnerCarpetTex() {
  if (typeof document === 'undefined') {
    const dt = new THREE.DataTexture(new Uint8Array([124, 18, 30, 255]), 1, 1, THREE.RGBAFormat);
    dt.colorSpace = THREE.SRGBColorSpace;
    dt.wrapS = dt.wrapT = THREE.RepeatWrapping;
    dt.needsUpdate = true;
    return dt;
  }
  const w = 512;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#75101d';
  ctx.fillRect(0, 0, w, h);

  // Plush velvet nap & subtle edge wear gradient
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, 'rgba(32, 3, 8, 0.52)');
  g.addColorStop(0.14, 'rgba(155, 22, 36, 0.14)');
  g.addColorStop(0.5, 'rgba(188, 34, 48, 0.22)');
  g.addColorStop(0.86, 'rgba(155, 22, 36, 0.14)');
  g.addColorStop(1, 'rgba(32, 3, 8, 0.52)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Double woven champagne-gold & navy borders
  ctx.fillStyle = '#d4aa52';
  ctx.fillRect(18, 0, 14, h);
  ctx.fillRect(w - 32, 0, 14, h);
  ctx.fillStyle = '#1b2742';
  ctx.fillRect(36, 0, 20, h);
  ctx.fillRect(w - 56, 0, 20, h);
  ctx.fillStyle = '#efd284';
  ctx.fillRect(60, 0, 6, h);
  ctx.fillRect(w - 66, 0, 6, h);
  ctx.fillStyle = '#4c0711';
  ctx.fillRect(72, 0, 12, h);
  ctx.fillRect(w - 84, 0, 12, h);

  // Ornate Baroque damask medallions & border vine scrolls
  ctx.strokeStyle = 'rgba(232, 192, 104, 0.72)';
  ctx.fillStyle = 'rgba(220, 176, 86, 0.28)';
  ctx.lineWidth = 3;
  for (let y = 64; y < h; y += 128) {
    ctx.beginPath();
    ctx.moveTo(w * 0.5, y - 44);
    ctx.quadraticCurveTo(w * 0.68, y, w * 0.5, y + 44);
    ctx.quadraticCurveTo(w * 0.32, y, w * 0.5, y - 44);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(w * 0.5, y, 14, 0, TAU);
    ctx.stroke();

    // Fine gold rosettes in navy border
    ctx.fillStyle = '#e5bf6c';
    for (const bx of [46, w - 46]) {
      ctx.beginPath();
      ctx.arc(bx, y, 5.5, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(220, 176, 86, 0.28)';
    for (const sx of [104, w - 104]) {
      ctx.beginPath();
      ctx.arc(sx, y, 12, 0, TAU);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// One reflection atlas for all twelve panes. Only the virtual room shifts with
// the eye. The cut glass stays registered to the frame even at grazing angles.
function createMirrorMaterial(map) {
  return new THREE.ShaderMaterial({
    uniforms: { reflection: { value: map } },
    vertexShader: /* glsl */`
      varying vec2 vUv, vReflection;
      varying float vPaneSeed;
      void main() {
        vec3 up = vec3(0.0, 1.0, 0.0);
        vec3 eye = cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz;
        vec3 localEye = normalize(eye * mat3(modelMatrix));
        vec3 right = cross(up, normal);
        vec2 vEye = vec2(dot(localEye, right), dot(localEye, up));
        // Offset the reflected hall relative to the real chandelier, so
        // adjacent panes and the lower gallery don't repeat the same crop.
        vec3 delta = position - vec3(0.0, 7.65, -44.4);
        vec2 shift = vec2(dot(delta, right), delta.y) * vec2(0.066, 0.17);
        vReflection = 0.5 + (uv - 0.5) * vec2(0.65, 0.72)
          + tanh(shift - vEye * 0.82) * vec2(0.17, 0.135);
        vPaneSeed = 0.5 + 0.5 * sin(position.x * 0.41 + position.z * 0.37 + position.y * 0.23);
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D reflection;
      varying vec2 vUv, vReflection;
      varying float vPaneSeed;
      void main() {
        vec2 uvGlass = vUv - 0.5;
        vec3 glass = texture2D(reflection, vReflection).rgb;
        vec2 q = uvGlass * vec2(3.4, 5.2);
        vec2 seams = vec2(q.x + q.y, q.x - q.y);
        vec2 aa = max(fwidth(seams), vec2(0.001));
        vec2 bevel = fract(seams + 0.5) - 0.5;
        vec2 shadow = 1.0 - smoothstep(vec2(0.004), 0.012 + aa, abs(bevel + 0.011));
        vec2 lip = 1.0 - smoothstep(vec2(0.002), 0.010 + aa, abs(bevel - 0.012));
        float detail = 1.0 - smoothstep(0.025, 0.14, max(aa.x, aa.y));
        float glint = pow(max(0.0, cos(dot(q + 4.0 * vReflection, vec2(3.0, 2.0)))), 8.0);
        // Antique silvered mirror patina: subdued warm reflection depth with per-pane tonal variance
        float depthGrad = mix(0.66, 1.06, smoothstep(-0.48, 0.34, uvGlass.y));
        float paneTone = mix(0.42, 0.53, vPaneSeed);
        glass *= (paneTone - 0.38 * dot(uvGlass, uvGlass)) * depthGrad;
        glass *= vec3(1.04, 0.96, 0.86);
        // Localized warm twin-sconce candle reflections resting softly on the silvered glass
        vec2 dL = uvGlass - vec2(-0.30, -0.05 + 0.06 * (vPaneSeed - 0.5));
        vec2 dR = uvGlass - vec2( 0.30, -0.05 - 0.06 * (vPaneSeed - 0.5));
        float sconceGlow = exp(-15.0 * dot(dL, dL)) + exp(-15.0 * dot(dR, dR));
        glass += vec3(0.24, 0.145, 0.055) * sconceGlow * mix(0.75, 1.18, vPaneSeed);
        glass *= 1.0 - detail * 0.44 * max(shadow.x, shadow.y);
        glass += detail * vec3(0.96, 0.86, 0.66) *
          (0.11 * max(lip.x, lip.y) + (0.12 + 0.55 * glint) * lip.x * lip.y);
        gl_FragColor = vec4(clamp(glass, 0.0, 1.55), 1.0);
      }`,
  });
}

// Graceful fallback Baroque Coffered Fresco Ceiling texture (automatically superseded when palaceTextures.ballroomCeilingMap exists!)
function createFallbackCeilingTex() {
  if (typeof document === 'undefined') {
    const dt = new THREE.DataTexture(new Uint8Array([228, 214, 186, 255]), 1, 1, THREE.RGBAFormat);
    dt.colorSpace = THREE.SRGBColorSpace;
    dt.wrapS = dt.wrapT = THREE.RepeatWrapping;
    dt.needsUpdate = true;
    return dt;
  }
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ede2cb';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#d4aa54';
  ctx.lineWidth = 14;
  ctx.strokeRect(18, 18, s - 36, s - 36);
  ctx.strokeStyle = '#f5ecd9';
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 36, s - 72, s - 72);

  // Soft celestial dusk-sky painted Baroque fresco inset
  const sky = ctx.createRadialGradient(s * 0.5, s * 0.5, 24, s * 0.5, s * 0.5, s * 0.42);
  sky.addColorStop(0.0, '#f4e8cd');
  sky.addColorStop(0.45, '#c7d3df');
  sky.addColorStop(0.78, '#7b8fa8');
  sky.addColorStop(1.0, '#5a6b84');
  ctx.fillStyle = sky;
  ctx.fillRect(54, 54, s - 108, s - 108);

  // Gilded rosette medallion & corner scrolls
  ctx.strokeStyle = '#e2ba62';
  ctx.lineWidth = 8;
  ctx.strokeRect(54, 54, s - 108, s - 108);
  ctx.beginPath();
  ctx.arc(s * 0.5, s * 0.5, 74, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = 'rgba(232, 194, 108, 0.52)';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    ctx.beginPath();
    ctx.ellipse(s * 0.5 + Math.cos(a) * 44, s * 0.5 + Math.sin(a) * 44, 18, 8, a, 0, TAU);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Graceful fallback Florentine Carved Walnut Wall Paneling texture (automatically superseded when palaceTextures.salonWoodMap exists!)
function createFallbackSalonWoodTex() {
  if (typeof document === 'undefined') {
    const dt = new THREE.DataTexture(new Uint8Array([104, 56, 32, 255]), 1, 1, THREE.RGBAFormat);
    dt.colorSpace = THREE.SRGBColorSpace;
    dt.wrapS = dt.wrapT = THREE.RepeatWrapping;
    dt.needsUpdate = true;
    return dt;
  }
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#5c3019';
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(36,16,7,0.22)' : 'rgba(132,76,42,0.14)';
    ctx.fillRect(0, y, s, 2);
  }
  // Double carved raised Florentine wainscot panels with warm antique-gold pinstripe bead
  for (const [px, py, pw, ph] of [[26, 26, 214, 460], [272, 26, 214, 460]]) {
    ctx.fillStyle = '#472211';
    ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = '#6f3c21';
    ctx.fillRect(px + 14, py + 14, pw - 28, ph - 28);
    ctx.strokeStyle = '#c89e4c';
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 22, py + 22, pw - 44, ph - 44);
    ctx.strokeStyle = 'rgba(24, 10, 4, 0.55)';
    ctx.lineWidth = 5;
    ctx.strokeRect(px + 4, py + 4, pw - 8, ph - 8);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// 256x256 Moonlit Arched-Window Pane Cookie for SpotLight.map (zero shadow maps!)
function createArchedWindowCookieTex() {
  const S = 256;
  if (typeof document === 'undefined') {
    const px = [];
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const lit = (x === 1 || x === 2) && y >= 1 && y <= 2;
        px.push(lit ? 190 : 0, lit ? 220 : 0, lit ? 255 : 0, 255);
      }
    }
    const dt = new THREE.DataTexture(new Uint8Array(px), 4, 4, THREE.RGBAFormat);
    dt.colorSpace = THREE.SRGBColorSpace;
    dt.wrapS = dt.wrapT = THREE.ClampToEdgeWrapping;
    dt.needsUpdate = true;
    return dt;
  }
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, S, S);

  // Twin tall Versailles semicircular-arched windows separated by a solid stone mullion pier
  const drawTallArch = (cx, w, yBot, yTop) => {
    const r = w * 0.5;
    const springY = yTop + r;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - r, yBot);
    ctx.lineTo(cx - r, springY);
    ctx.arc(cx, springY, r, Math.PI, 0, false);
    ctx.lineTo(cx + r, yBot);
    ctx.closePath();
    const g = ctx.createLinearGradient(cx, yTop, cx, yBot);
    g.addColorStop(0.0, '#e2f1ff');
    g.addColorStop(0.45, '#b8d9ff');
    g.addColorStop(1.0, '#72a6ea');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.clip();

    // Fine Versailles casement grid + radial fanlight muntins
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(cx, springY);
    ctx.lineTo(cx, yBot);
    ctx.stroke();
    for (const my of [springY, springY + 42, springY + 84, springY + 126]) {
      ctx.beginPath();
      ctx.moveTo(cx - r - 4, my);
      ctx.lineTo(cx + r + 4, my);
      ctx.stroke();
    }
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, springY, r * 0.52, Math.PI, 0, false);
    ctx.stroke();
    for (const ang of [-Math.PI * 0.75, -Math.PI * 0.5, -Math.PI * 0.25]) {
      ctx.beginPath();
      ctx.moveTo(cx, springY);
      ctx.lineTo(cx + Math.cos(ang) * r, springY + Math.sin(ang) * r);
      ctx.stroke();
    }
    ctx.restore();
  };

  drawTallArch(76, 80, 238, 32);
  drawTallArch(180, 80, 238, 32);

  // Subtle glass diffusion blur + strict black outer border so spotlight edge stays crisp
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

  const tex = new THREE.CanvasTexture(outC);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 1;
  tex.needsUpdate = true;
  return tex;
}

// 256x256 Warm Golden Radial Chandelier Crystal Light Pool Cookie for SpotLight.map
function createChandelierPoolCookieTex() {
  const S = 256;
  if (typeof document === 'undefined') {
    const px = [];
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const inner = x >= 1 && x <= 2 && y >= 1 && y <= 2;
        px.push(inner ? 255 : 0, inner ? 210 : 0, inner ? 130 : 0, 255);
      }
    }
    const dt = new THREE.DataTexture(new Uint8Array(px), 4, 4, THREE.RGBAFormat);
    dt.colorSpace = THREE.SRGBColorSpace;
    dt.wrapS = dt.wrapT = THREE.ClampToEdgeWrapping;
    dt.needsUpdate = true;
    return dt;
  }
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, S, S);

  const half = S * 0.5;
  // Sample a smooth radial lobe with zero slope at the edge of the cookie.
  const rad = ctx.createRadialGradient(half, half, 0, half, half, half * 0.98);
  for (let i = 0; i <= 32; i++) {
    const r = i / 32;
    const gain = (1 - r * r) ** 2;
    const rgb = [255, 240 - 54 * r, 200 - 104 * r].map(v => Math.round(v * gain));
    rad.addColorStop(r, 'rgb(' + rgb.join(',') + ')');
  }
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, S, S);

  // Subtle 12-arm crystal prism caustic petals (reads like real overhead crystal chandelier!)
  ctx.save();
  ctx.translate(half, half);
  for (let k = 0; k < 12; k++) {
    ctx.rotate(TAU / 12);
    ctx.save();
    ctx.scale(1, 0.36);
    const petal = ctx.createRadialGradient(34, 0, 2, 46, 0, 34);
    petal.addColorStop(0, 'rgba(255, 240, 198, 0.18)');
    petal.addColorStop(1, 'rgba(255, 200, 120, 0.0)');
    ctx.fillStyle = petal;
    ctx.beginPath();
    ctx.arc(46, 0, 34, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Soft black radial mask around border to avoid square artifacts
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 10;
  ctx.strokeRect(0, 0, S, S);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 1;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------- Geometry & UV Normalization Helpers
function scaleGeoUV(geo, repU = 1, repV = 1, offU = 0, offV = 0) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * repU + offU, uv.getY(i) * repV + offV);
  }
  uv.needsUpdate = true;
  return geo;
}

function normalizeUvGeo(rawGeo) {
  const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (rawGeo !== g) rawGeo.dispose();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const pos = g.attributes.position;
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.25 + pos.getZ(i) * 0.25;
      uvs[i * 2 + 1] = pos.getY(i) * 0.25;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  for (const k of Object.keys(g.attributes)) {
    if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  }
  return g;
}

function createTexturedCollector() {
  const list = [];
  const tmpM = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion();
  const tmpE = new THREE.Euler();
  const tmpP = new THREE.Vector3();
  const tmpS = new THREE.Vector3();

  function add(rawGeo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = normalizeUvGeo(rawGeo);
    tmpP.set(x, y, z);
    tmpE.set(rx, ry, rz);
    tmpQ.setFromEuler(tmpE);
    tmpS.set(sx, sy, sz);
    tmpM.compose(tmpP, tmpQ, tmpS);
    g.applyMatrix4(tmpM);
    list.push(g);
  }

  function addPlane(w, h, x, y, z, rx = 0, ry = 0, rz = 0, repU = 1, repV = 1, offU = 0, offV = 0, segX = 1, segY = 1) {
    const g = new THREE.PlaneGeometry(w, h, segX, segY);
    scaleGeoUV(g, repU, repV, offU, offV);
    add(g, x, y, z, rx, ry, rz);
  }

  function bake(parent, mat, name) {
    if (!list.length) return null;
    const merged = mergeGeometries(list, false);
    list.forEach((g) => g.dispose());
    list.length = 0;
    if (!merged) return null;
    const m = new THREE.Mesh(merged, mat);
    m.name = name;
    parent.add(m);
    return m;
  }

  return { add, addPlane, bake, list };
}

// ---------------------------------------------------------------- Custom Multi-Faceted Venetian Briolette Crystal Geometry
function createFacetedCrystalGeo() {
  // Crisp 6-sided faceted teardrop / briolette crystal prism (ultra-lean tris, razor-sharp flat crystal facets!)
  const profile = [
    [0.001, -1.0],
    [0.72, -0.18],
    [0.86, 0.26],
    [0.34, 0.84],
    [0.001, 1.0],
  ];
  const raw = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 6);
  const g = raw.index ? raw.toNonIndexed() : raw;
  if (raw !== g) raw.dispose();
  g.computeVertexNormals();
  return g;
}

// Shared single-lobe PBR materials reused across all three room sub-groups (zero extra shaders!)
function createInteriorMaterials() {
  return {
    cream: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.72, metalness: 0.03,
      emissive: new THREE.Color(0x2a1d10), emissiveIntensity: 0.08,
    }),
    marble: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.20, metalness: 0.06, envMapIntensity: 1.15,
      emissive: new THREE.Color(0x261f16), emissiveIntensity: 0.08,
    }),
    gold: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.37, metalness: 0.78, envMapIntensity: 1.24,
      emissive: new THREE.Color(0x362209), emissiveIntensity: 0.11,
    }),
    silver: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.34, metalness: 0.78, envMapIntensity: 1.02,
      emissive: new THREE.Color(0x22262e), emissiveIntensity: 0.08,
    }),
    wood: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.44, metalness: 0.05, envMapIntensity: 0.78,
      emissive: new THREE.Color(0x442513), emissiveIntensity: 0.28,
    }),
    velvet: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.86, metalness: 0.03, envMapIntensity: 0.28,
      emissive: new THREE.Color(0x24090c), emissiveIntensity: 0.14,
    }),
    foliage: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.46, metalness: 0.05, envMapIntensity: 0.86,
      emissive: new THREE.Color(0x102216), emissiveIntensity: 0.14,
    }),
    iron: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.40, metalness: 0.62, envMapIntensity: 0.96,
      emissive: new THREE.Color(0x141210), emissiveIntensity: 0.09,
    }),
    glow: new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.44, metalness: 0.04,
      emissive: new THREE.Color(0xffb858), emissiveIntensity: 0.40,
    }),
  };
}

// ---------------------------------------------------------------- Geometry Batcher (9 clean PBR buckets, zero merge null risk)
function createBatcher(sharedMats = null) {
  const buckets = {
    cream: [],
    marble: [],
    gold: [],
    silver: [],
    wood: [],
    velvet: [],
    foliage: [],
    iron: [],
    glow: [],
  };
  const tmpM = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();
  const tmpCol = new THREE.Color();

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const cylCache = new Map();
  const sphereCache = new Map();
  const getCyl = (s) => {
    if (!cylCache.has(s)) cylCache.set(s, new THREE.CylinderGeometry(1, 1, 1, s, 1));
    return cylCache.get(s);
  };
  const getSphere = (s, r) => {
    const k = `${s}_${r}`;
    if (!sphereCache.has(k)) sphereCache.set(k, new THREE.SphereGeometry(1, s, r));
    return sphereCache.get(k);
  };

  function pushRaw(bucketName, srcGeo, hexColor, matrix) {
    const g = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
    g.applyMatrix4(matrix);
    if (g.attributes.uv) g.deleteAttribute('uv');
    if (g.attributes.uv1) g.deleteAttribute('uv1');
    if (!g.attributes.normal) g.computeVertexNormals();
    const count = g.attributes.position.count;
    const cols = new Float32Array(count * 3);
    tmpCol.setHex(hexColor);
    for (let i = 0; i < count * 3; i += 3) {
      cols[i] = tmpCol.r;
      cols[i + 1] = tmpCol.g;
      cols[i + 2] = tmpCol.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    buckets[bucketName].push(g);
  }

  function addGeo(bucket, geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    tmpPos.set(x, y, z);
    tmpEuler.set(rx, ry, rz);
    tmpQuat.setFromEuler(tmpEuler);
    tmpScale.set(sx, sy, sz);
    tmpM.compose(tmpPos, tmpQuat, tmpScale);
    pushRaw(bucket, geo, color, tmpM);
  }

  function box(bucket, color, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) {
    addGeo(bucket, unitBox, color, x, y, z, rx, ry, rz, w, h, d);
  }

  function cyl(bucket, color, x, y, z, rTop, rBot, h, segs = 10, rx = 0, ry = 0, rz = 0) {
    if (Math.abs(rTop - rBot) < 1e-4) {
      addGeo(bucket, getCyl(segs), color, x, y, z, rx, ry, rz, rTop, h, rTop);
    } else {
      const g = new THREE.CylinderGeometry(rTop, rBot, h, segs, 1);
      addGeo(bucket, g, color, x, y, z, rx, ry, rz, 1, 1, 1);
      g.dispose();
    }
  }

  function ball(bucket, color, x, y, z, rx, ry = rx, rz = rx, segs = 10, rings = 7) {
    addGeo(bucket, getSphere(segs, rings), color, x, y, z, 0, 0, 0, rx, ry, rz);
  }

  function ballRot(bucket, color, x, y, z, rx, ry, rz, sx, sy, sz, segs = 8, rings = 6) {
    addGeo(bucket, getSphere(segs, rings), color, x, y, z, rx, ry, rz, sx, sy, sz);
  }

  function lathe(bucket, color, x, y, z, pts, segs = 14, ry = 0) {
    const g = new THREE.LatheGeometry(pts.map(([r, py]) => new THREE.Vector2(r, py)), segs);
    addGeo(bucket, g, color, x, y, z, 0, ry, 0, 1, 1, 1);
    g.dispose();
  }

  function torus(bucket, color, x, y, z, radius, tube, radSeg = 5, tubSeg = 14, rx = Math.PI * 0.5, ry = 0, rz = 0, arc = TAU) {
    const g = new THREE.TorusGeometry(radius, tube, Math.min(radSeg, 6), Math.min(tubSeg, 18), arc);
    addGeo(bucket, g, color, x, y, z, rx, ry, rz, 1, 1, 1);
    g.dispose();
  }

  function rod(bucket, color, a, b, rBot, rTop = rBot, segs = 6) {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    if (len < 1e-4) return;
    const mid = va.addScaledVector(dir, 0.5);
    tmpQuat.setFromUnitVectors(UP, dir.normalize());
    tmpScale.set(1, 1, 1);
    tmpM.compose(mid, tmpQuat, tmpScale);
    const g = new THREE.CylinderGeometry(rTop, rBot, len, segs, 1);
    pushRaw(bucket, g, color, tmpM);
    g.dispose();
  }

  function tube(bucket, color, points, radius, tubSeg = 10, radSeg = 5) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const g = new THREE.TubeGeometry(curve, Math.min(tubSeg, 12), radius, Math.min(radSeg, 5), false);
    tmpM.identity();
    pushRaw(bucket, g, color, tmpM);
    g.dispose();
  }

  function bake(parent, prefix = 'interior') {
    const mats = sharedMats || createInteriorMaterials();
    const meshes = {};
    for (const [key, list] of Object.entries(buckets)) {
      if (!list.length) continue;
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (!merged) continue;
      const m = new THREE.Mesh(merged, mats[key]);
      m.name = `${prefix}_${key}`;
      // Staircase, piano, fountain, carved urns and furniture share two depth draws per visible room.
      if (key === 'marble' || key === 'wood') {
        m.castShadow = true;
        m.material.shadowSide = THREE.BackSide;
      }
      parent.add(m);
      meshes[key] = m;
    }
    unitBox.dispose();
    cylCache.forEach((g) => g.dispose());
    sphereCache.forEach((g) => g.dispose());
    return { meshes, mats };
  }

  return { addGeo, box, cyl, ball, ballRot, lathe, torus, rod, tube, bake };
}

// ---------------------------------------------------------------- Custom Shaders (Strict GLSL & FP16 Bloom Hygiene)
const FIRE_VERT = /* glsl */`
varying vec2 vUv;
varying float vLayer, vFlare;
uniform vec2 uFlares;
attribute float aLayer;
void main() {
  vUv = uv;
  vLayer = mod(aLayer, 3.0);
  vFlare = aLayer < 3.0 ? uFlares.x : uFlares.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FIRE_FRAG = /* glsl */`
${GLSL_COMMON}
uniform float uTime;
varying vec2 vUv;
varying float vLayer, vFlare;
float fbm2(vec2 p) {
  float v = 0.0, a = 0.54;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.07 + vec2(1.7, -3.1);
    a *= 0.48;
  }
  return v;
}
void main() {
  vec2 p = vUv;
  float x = (p.x - 0.5) * 2.0;
  float y = p.y;
  float t = uTime * (2.6 + 0.5 * vFlare) + vLayer * 7.3;
  float sway = (fbm2(vec2(x * 2.2 + vLayer * 3.1, y * 3.2 - t)) - 0.5) * (0.48 + 0.35 * y);
  float nx = x + sway;
  float width = mix(0.88, 0.06, safePow(y, 0.72));
  float body = 1.0 - smoothstep(width * 0.25, max(width, 0.08), abs(nx));
  float n = fbm2(vec2(nx * 3.8 + vLayer * 4.5, y * 4.6 - t * 1.35));
  float lick = smoothstep(0.24, 0.76, n + (1.0 - y) * 0.62 + 0.16 * vFlare);
  float vFade = smoothstep(0.0, 0.12, y) * (1.0 - smoothstep(0.68, 1.0, y));
  float alpha = clamp(body * lick * vFade * (0.94 + 0.22 * vFlare), 0.0, 1.0);
  if (alpha < 0.02) discard;

  float core = (1.0 - smoothstep(0.0, 0.48, y)) * (1.0 - smoothstep(0.0, 0.42, abs(nx)));
  vec3 col = mix(vec3(1.10, 0.22, 0.04), vec3(1.68, 0.76, 0.15), smoothstep(0.15, 0.72, lick));
  col = mix(col, vec3(2.10, 1.68, 0.84), core * (0.70 + 0.22 * vFlare));
  col *= 1.0 + 0.24 * vFlare;
  gl_FragColor = vec4(clamp(col, 0.0, 2.15), alpha * 0.92);
}`;

const WATER_VERT = /* glsl */`
varying vec2 vUv;
varying vec3 vPos;
void main() {
  vUv = uv;
  vPos = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// Shared by the jet curves and the corresponding impact circles in the water shader.
const JET_LANDINGS = { lower: 1.54, middle: 0.80, inward: 0.82 };

const WATER_FRAG = /* glsl */`
${GLSL_COMMON}
uniform float uTime;
uniform float uPulse;
varying vec2 vUv;
varying vec3 vPos;
// Fold into the nearest jet sector. Each wave dies before it reaches a neighbour.
float impactRing(float radius, float angle, float jetR, float pitch, float phase) {
  float delta = mod(angle + pitch * 0.5, pitch) - pitch * 0.5;
  float distM = length(vec2(radius * cos(delta) - jetR, radius * sin(delta)));
  float reach = min(0.34, jetR * sin(0.5 * pitch));
  float fade = 1.0 - smoothstep(0.025, reach, distM);
  float crest = 0.5 + 0.5 * cos(58.0 * distM - uTime * 8.2 + phase);
  return fade * (0.13 + 0.87 * crest * crest * crest);
}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = r > 0.0001 ? atan(-p.y, p.x) : 0.0;
  float ripples = 0.0;
  if (vPos.y < 1.0) {
    ripples = impactRing(r * 1.84, ang, ${JET_LANDINGS.lower}, 0.52359878, 0.0);
  } else if (vPos.y < 2.0) {
    ripples = impactRing(r * 0.88, ang, ${JET_LANDINGS.middle}, 0.52359878, 1.4)
            + impactRing(r * 0.88, ang - 0.39269908, ${JET_LANDINGS.inward}, 0.78539816, 3.2);
  }
  float ring1 = 0.5 + 0.5 * sin(r * 28.0 - uTime * 3.2);
  float ring2 = 0.5 + 0.5 * sin(r * 17.0 - uTime * 2.3 + sin(ang * 6.0 + uTime * 0.8) * 0.6);
  float ringSpec = safePow(ring1 * 0.65 + ring2 * 0.35, 2.6);
  // Crossing narrow light filaments below the surface. Offset the projection
  // toward the basin floor at oblique angles, tapering to zero at the coping.
  vec3 eye = safeNormalize3(cameraPosition - vPos);
  vec2 bed = p - vec2(eye.x, -eye.z) * (0.16 * (1.0 - r));
  float caustA = vnoise(bed * 6.8 + uTime * vec2(0.28, -0.19));
  float caustB = vnoise(bed * 10.4 + uTime * vec2(-0.34, -0.24) + 0.52 * caustA);
  vec2 threads = 1.0 - smoothstep(vec2(0.01), vec2(0.115), abs(vec2(caustA, caustB) - 0.50));
  float caustic = dot(threads, vec2(0.44, 0.31)) + 0.24 * threads.x * threads.y;

  vec3 deepAqua = vec3(0.05, 0.30, 0.44);
  vec3 brightAqua = vec3(0.20, 0.70, 0.88);
  vec3 champGold = vec3(1.02, 0.82, 0.48);

  float centerGlow = 1.0 - smoothstep(0.0, 0.86, r);
  float rimGlow = smoothstep(0.74, 0.98, r);
  vec3 col = mix(deepAqua, brightAqua, 0.30 + 0.40 * centerGlow + 0.24 * ring1 * ring2);
  col += vec3(0.52, 0.78, 0.85) * ripples * (0.52 + 0.24 * uPulse);
  col += brightAqua * (caustic * (0.46 + 0.36 * uPulse) + ringSpec * 0.24);
  col += champGold * (0.16 * centerGlow + 0.22 * rimGlow + 0.24 * caustic * ring1);

  float wave = 1.0 - smoothstep(0.0, 0.22, abs(r - fract(uTime * 0.65)));
  vec3 prism = 0.65 + 0.35 * cos(vec3(0.0, 2.1, 4.2) + r * 8.0 - uTime * 4.5);
  col += prism * wave * uPulse * 0.68;

  gl_FragColor = vec4(clamp(col, 0.0, 1.38), 0.90);
}`;

const GLOW_SPRITE_VERT = /* glsl */`
${GLSL_COMMON}
attribute vec4 aMeta; // x=phase, y=size, z=roomId(0..2), w=mode(0=candle, 1=star)
uniform float uTime, uPixel;
uniform vec3 uRoomGain;
varying vec3 vColor;
varying float vMode, vSeed, vGain;
void main() {
  vColor = color;
  vMode = aMeta.w;
  vSeed = aMeta.x;
  float g = aMeta.z < 0.5 ? uRoomGain.x : (aMeta.z < 1.5 ? uRoomGain.y : uRoomGain.z);
  float flick = vMode < 0.5
    ? (0.88 + 0.12 * sin(uTime * 8.2 + vSeed * 31.0) * cos(uTime * 5.1 + vSeed * 17.0))
    : (0.74 + 0.26 * sin(uTime * 3.1 + vSeed * 23.0));
  vGain = g * flick;
  vec3 pos = position;
  if (vMode < 0.5) {
    pos.x += 0.007 * sin(uTime * 7.0 + vSeed * 19.0);
    pos.y += 0.005 * cos(uTime * 9.0 + vSeed * 13.0);
  }
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_PointSize = clamp(aMeta.y / (max(-mv.z, 0.12) * max(uPixel, 0.00001)), 1.8, 46.0);
  gl_Position = projectionMatrix * mv;
}`;

const GLOW_SPRITE_FRAG = /* glsl */`
varying vec3 vColor;
varying float vMode, vSeed, vGain;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r >= 1.0) discard;
  vec3 col;
  float a;
  if (vMode < 0.5) {
    // Crisp jewel-like tapered candle flame teardrop (clamped <= 1.42, zero sun blowout)
    vec2 q = vec2(p.x * (1.32 + 0.65 * max(-p.y, 0.0)), p.y + 0.12);
    float d = length(q);
    float core = 1.0 - smoothstep(0.05, 0.30, d);
    float halo = exp(-6.2 * r * r) * (1.0 - smoothstep(0.50, 1.0, r));
    col = mix(vColor, vec3(1.0, 0.94, 0.78), 0.38 * core) * (1.26 * core + 0.28 * halo) * vGain;
    a = clamp(core + halo * 0.52, 0.0, 1.0);
  } else {
    // Crisp 4-point fairy star / crystal glint
    float star = exp(-8.5 * abs(p.x)) * exp(-2.7 * abs(p.y)) + exp(-8.5 * abs(p.y)) * exp(-2.7 * abs(p.x));
    float core = 1.0 - smoothstep(0.04, 0.24, r);
    float halo = exp(-6.0 * r * r) * (1.0 - smoothstep(0.52, 1.0, r));
    col = mix(vColor, vec3(1.0, 0.96, 0.88), 0.30 * core) * (1.12 * core + 0.32 * star + 0.22 * halo) * vGain;
    a = clamp(core + 0.42 * halo + 0.26 * star, 0.0, 1.0);
  }
  gl_FragColor = vec4(clamp(col, 0.0, 1.42), a);
}`;

const FX_PARTICLE_VERT = /* glsl */`
attribute vec4 aLife;      // x=start, y=dur, z=size, w=seed
attribute vec3 aVel;
attribute vec3 aAcc;       // gravity, swirl, mode (0 spark, 1 steam, 2 dust, 3 ribbon, 4 note)
uniform float uTime, uPixel;
uniform int uLoopCount;
varying vec3 vColor;
varying float vAlpha, vMode, vSeed;
void main() {
  float dur = max(aLife.y, 0.05);
  float age = uTime - aLife.x;
  if (gl_VertexID < uLoopCount) age = mod(max(age, 0.0), dur);
  float f = clamp(age / dur, 0.0, 1.0);
  float s = f * dur;
  vec3 p = position + aVel * s;
  p.y += 0.5 * aAcc.x * s * s;
  float sw = aAcc.y * s;
  p.x += sin(s * 2.1 + aLife.w * 24.0) * sw;
  p.z += cos(s * 1.9 + aLife.w * 19.0) * sw;
  if (aAcc.z > 2.5) {
    // Two intertwined strands. Each note and its wake share a path, delayed per bead.
    float radius = 0.46 * sin(3.141593 * f);
    float theta = f * 13.0 + aVel.x;
    p = mix(position, vec3(0.0, 6.78, -44.4), vec3(smoothstep(0.04, 1.0, f), f, f));
    p += radius * vec3(cos(theta), 0.48 * cos(theta), sin(theta));
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vColor = color;
  vMode = aAcc.z;
  vSeed = aLife.w;
  float alive = step(0.0, age) * step(age, dur);
  float env = smoothstep(0.0, 0.16, f) * (1.0 - smoothstep(0.48, 1.0, f));
  if (vMode > 2.5) env = smoothstep(0.0, 0.06, f) * (1.0 - smoothstep(0.82, 1.0, f));
  vAlpha = alive * env;
  float sz = aLife.z * (vMode > 1.5 ? (0.85 + 0.30 * sin(uTime * 2.2 + aLife.w * 19.0)) : mix(1.0 - 0.35 * f, 0.7 + 1.45 * f, step(0.5, vMode)));
  gl_PointSize = clamp(sz / (max(-mv.z, 0.12) * max(uPixel, 0.00001)), 1.5, 58.0);
  gl_Position = vAlpha < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
}`;

const FX_PARTICLE_FRAG = /* glsl */`
${GLSL_COMMON}
varying vec3 vColor;
varying float vAlpha, vMode, vSeed;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r >= 1.0) discard;
  float edge = 1.0 - smoothstep(0.35, 1.0, r);
  if (vMode > 3.5) {
    // A screen-facing eighth note with a sloping head and curling flag.
    p.x += 0.12 * p.y;
    vec2 q = p - vec2(-0.19, 0.43);
    float head = length(vec2(q.x, (q.y + 0.32 * q.x) * 1.38)) - 0.29;
    float stem = max(abs(p.x - 0.04) - 0.057, abs(p.y + 0.15) - 0.55);
    float flag = abs(p.x - 0.04 - 0.40 * sin((p.y + 0.70) * 3.4)) - 0.078;
    float d = min(min(head, stem), max(flag, abs(p.y + 0.42) - 0.28));
    float ink = 1.0 - smoothstep(-0.04, 0.055, d);
    gl_FragColor = vec4(clamp(vColor * (1.2 + ink), 0.0, 2.2), vAlpha * (0.85 * ink + 0.13 * edge));
  } else if (vMode > 2.5) {
    float bead = exp(-5.0 * r * r);
    gl_FragColor = vec4(clamp(vColor * 1.65, 0.0, 2.2), vAlpha * bead * edge);
  } else if (vMode > 1.5) {
    // Sunlit-gold drifting ballroom dust mote / gentle enchanted firefly orb
    float orb = exp(-4.8 * r * r) * (1.0 - smoothstep(0.45, 1.0, r));
    vec3 col = clamp(vColor * (0.95 * orb), 0.0, 1.25);
    gl_FragColor = vec4(col, clamp(orb * vAlpha * 0.62, 0.0, 0.85));
  } else if (vMode < 0.5) {
    float spark = 0.46 * exp(-5.4 * r * r) + 0.80 * (1.0 - smoothstep(0.06, 0.28, r));
    float glint = 0.34 * (exp(-8.5 * abs(p.x)) * exp(-2.6 * abs(p.y)) + exp(-8.5 * abs(p.y)) * exp(-2.6 * abs(p.x)));
    vec3 col = clamp(vColor * (1.02 * spark + 0.52 * glint), 0.0, 1.52);
    gl_FragColor = vec4(col, clamp((spark + glint) * edge * vAlpha * 0.82, 0.0, 1.0));
  } else {
    float wisp = exp(-3.0 * r * r) * (0.55 + 0.45 * vnoise(p * 2.5 + vSeed * 12.0));
    gl_FragColor = vec4(clamp(vColor * 0.44, 0.0, 0.62), wisp * edge * vAlpha * 0.18);
  }
}`;

// Subtle Feathered Volumetric Chandelier Mist + Museum Picture-Light + Warm Desk/Hearth Bounce Shader (1 draw call!)
const VOL_GLOW_VERT = /* glsl */`
attribute vec3 aColor;
attribute vec4 aParams; // x=roomId(0..2), y=mode(0=shaftCone, 1=softPool, 2=pictureWash), z=opacity, w=seed
varying vec2 vUv;
varying vec3 vColor;
varying vec4 vParams;
varying vec3 vWorldPos;
varying vec3 vWorldNorm;
void main() {
  vUv = uv;
  vColor = aColor;
  vParams = aParams;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNorm = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const VOL_GLOW_FRAG = /* glsl */`
${GLSL_COMMON}
uniform float uTime;
uniform vec3 uRoomGain;
varying vec2 vUv;
varying vec3 vColor;
varying vec4 vParams;
varying vec3 vWorldPos;
varying vec3 vWorldNorm;
void main() {
  float g = vParams.x < 0.5 ? uRoomGain.x : (vParams.x < 1.5 ? uRoomGain.y : uRoomGain.z);
  float mode = vParams.y;
  float alpha = 0.0;
  if (mode < 0.5) {
    // Mode 0: Descending volumetric golden chandelier light mist cone (feathered smoothly at all edges!)
    vec3 toCam = cameraPosition - vWorldPos;
    float camLen = max(length(toCam), 0.001);
    vec3 V = toCam / camLen;
    float nLen = max(length(vWorldNorm), 0.001);
    vec3 N = vWorldNorm / nLen;
    float edgeSoft = safePow(abs(dot(N, V)), 1.45);
    float vTop = 1.0 - smoothstep(0.68, 1.0, vUv.y);
    float vBot = smoothstep(0.0, 0.42, vUv.y);
    float ray = 0.72 + 0.28 * sin(vUv.x * 37.699 + uTime * 0.35 + vParams.w * 6.0);
    float shimmer = 0.88 + 0.12 * vnoise(vec2(vUv.x * 6.0, vUv.y * 3.0 - uTime * 0.14));
    alpha = edgeSoft * vTop * vBot * ray * shimmer * vParams.z * g;
  } else if (mode < 1.5) {
    // Mode 1: Soft warm amber desk pool / hearth bounce glow
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r >= 1.0) discard;
    float fall = exp(-3.2 * r * r) * (1.0 - smoothstep(0.45, 1.0, r));
    float pulse = 0.94 + 0.06 * sin(uTime * 3.8 + vParams.w * 11.0);
    alpha = fall * pulse * vParams.z * g;
  } else {
    // Mode 2: Soft museum brass picture-light downward warm wash
    float x = abs(vUv.x * 2.0 - 1.0);
    float y = vUv.y; // 1 = top lamp bar, 0 = bottom edge of painting
    float spread = mix(0.95, 0.56, y);
    float horiz = 1.0 - smoothstep(spread * 0.32, max(spread, 0.08), x);
    float vert = smoothstep(0.0, 0.36, y) * (1.0 - smoothstep(0.84, 1.0, y));
    alpha = horiz * vert * vParams.z * g;
  }
  if (alpha < 0.003) discard;
  vec3 col = clamp(vColor * alpha, 0.0, 0.88);
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
}`;

function createVolumetricCollector() {
  const geos = [];
  const tmpM = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion();
  const tmpE = new THREE.Euler();
  const tmpP = new THREE.Vector3();
  const tmpS = new THREE.Vector3();

  function push(rawGeo, colRGB, roomId, mode, opacity, seed, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = normalizeUvGeo(rawGeo);
    tmpP.set(x, y, z);
    tmpE.set(rx, ry, rz);
    tmpQ.setFromEuler(tmpE);
    tmpS.set(1, 1, 1);
    tmpM.compose(tmpP, tmpQ, tmpS);
    g.applyMatrix4(tmpM);
    const n = g.attributes.position.count;
    const cols = new Float32Array(n * 3);
    const params = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      cols[i * 3] = colRGB[0];
      cols[i * 3 + 1] = colRGB[1];
      cols[i * 3 + 2] = colRGB[2];
      params[i * 4] = roomId;
      params[i * 4 + 1] = mode;
      params[i * 4 + 2] = opacity;
      params[i * 4 + 3] = seed;
    }
    g.setAttribute('aColor', new THREE.BufferAttribute(cols, 3));
    g.setAttribute('aParams', new THREE.BufferAttribute(params, 4));
    geos.push(g);
  }

  function addCone(rTop, rBot, h, colRGB, roomId, opacity, seed, x, y, z) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, 28, 1, true);
    push(g, colRGB, roomId, 0, opacity, seed, x, y, z);
  }

  function addPool(w, h, colRGB, roomId, opacity, seed, x, y, z, rx = -Math.PI * 0.5, ry = 0, rz = 0) {
    const g = new THREE.PlaneGeometry(w, h);
    push(g, colRGB, roomId, 1, opacity, seed, x, y, z, rx, ry, rz);
  }

  function addPictureWash(w, h, colRGB, roomId, opacity, seed, x, y, z, ry = 0) {
    const g = new THREE.PlaneGeometry(w, h);
    push(g, colRGB, roomId, 2, opacity, seed, x, y, z, 0, ry, 0);
  }

  function bake(parent, sharedMat = null, name = 'interior_volumetric_glow') {
    if (!geos.length) return null;
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    geos.length = 0;
    if (!merged) return null;
    const mat = sharedMat || new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uRoomGain: { value: new THREE.Vector3(1, 1, 1) },
      },
      vertexShader: VOL_GLOW_VERT,
      fragmentShader: VOL_GLOW_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    parent.add(mesh);
    return { mesh, uniforms: mat.uniforms, mat };
  }

  return { addCone, addPool, addPictureWash, bake };
}

function createFlameMesh(parent, hearths, opts = null) {
  const layerBase = opts?.layerBase ?? 0;
  const planes = hearths.flatMap(({ w, h, x, z, yaw }, room) => [0, Math.PI / 3, -Math.PI / 3].map((ang, idx) => {
    const g = new THREE.PlaneGeometry(w, h, 2, 4);
    g.rotateY(ang + yaw);
    g.translate(x, 0.28 + h * 0.5, z);
    const n = g.attributes.position.count;
    const layers = new Float32Array(n).fill((layerBase + room) * 3 + idx);
    g.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));
    return g;
  }));
  const merged = mergeGeometries(planes, false);
  planes.forEach((g) => g.dispose());
  const mat = opts?.sharedMat || new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFlares: { value: new THREE.Vector2() } },
    vertexShader: FIRE_VERT,
    fragmentShader: FIRE_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = opts?.name || 'interior_hearths';
  parent.add(mesh);
  return mat.uniforms;
}

function addHitBox(parent, pickables, propInfo, x, y, z, w, h, d, ry = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.userData.indoorProp = propInfo;
  parent.add(m);
  pickables.push(m);
  return m;
}

// ---------------------------------------------------------------- Sculptural Architectural & Luxury Furniture Primitives
function addPilaster(b, x, z, h, yaw = 0, woodMode = false) {
  const mainB = woodMode ? 'wood' : 'cream';
  const col = woodMode ? 0x744023 : 0xf1e8d6;
  const baseCol = woodMode ? 0x5c3119 : 0xe5d8c2;
  const trim = 0xdcb45c;
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  // Sculpted stepped plinth & torus base
  b.box(mainB, baseCol, x, 0.36, z, 0.64, 0.64, 0.44, yaw);
  b.box('gold', trim, x, 0.70, z, 0.68, 0.08, 0.48, yaw);
  // Fluted shaft with gilded flutes
  b.box(mainB, col, x, h * 0.5 + 0.12, z, 0.48, h - 1.25, 0.34, yaw);
  for (const off of [-0.14, 0, 0.14]) {
    const fx = x + dz * off + dx * 0.175;
    const fz = z - dx * off + dz * 0.175;
    b.box('gold', 0xcfa650, fx, h * 0.5 + 0.12, fz, 0.036, h - 1.55, 0.04, yaw);
  }
  // Sculpted Corinthian acanthus capital & abacus
  b.box('gold', 0xd5ab52, x, h - 0.50, z, 0.54, 0.10, 0.40, yaw);
  b.box('gold', trim, x, h - 0.34, z, 0.66, 0.24, 0.48, yaw);
  b.box(mainB, col, x, h - 0.14, z, 0.74, 0.16, 0.54, yaw);
}

function addWallSconce(b, glowSprites, x, y, z, yaw, roomIdx) {
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  const px = (lx, lz) => x + dz * lx + dx * lz;
  const pz = (lx, lz) => z - dx * lx + dz * lz;
  // Baroque ribboned gilt backplate
  b.box('gold', 0xdeb660, px(0, 0.04), y, pz(0, 0.04), 0.18, 0.46, 0.06, yaw);
  b.ball('gold', 0xe8c46e, px(0, 0.06), y + 0.28, pz(0, 0.06), 0.08, 0.10, 0.05, 7, 5);
  // Twin curved brass scroll arms & wax tapers
  for (const s of [-1, 1]) {
    const cx = px(s * 0.21, 0.23);
    const cz = pz(s * 0.21, 0.23);
    b.tube('gold', 0xd6ab52, [
      [px(0, 0.05), y - 0.06, pz(0, 0.05)],
      [px(s * 0.12, 0.16), y - 0.10, pz(s * 0.12, 0.16)],
      [cx, y + 0.05, cz],
    ], 0.017, 7, 5);
    b.cyl('gold', 0xe2bc66, cx, y + 0.07, cz, 0.068, 0.04, 0.045, 8);
    b.cyl('glow', 0xfff3d8, cx, y + 0.21, cz, 0.023, 0.025, 0.24, 7);
    glowSprites.push({ p: [cx, y + 0.37, cz], c: [1.0, 0.76, 0.36], size: 0.22, room: roomIdx, mode: 0 });
  }
}

function addCandelabra(b, glowSprites, x, y, z, scale, roomIdx) {
  const s = scale;
  b.lathe('gold', 0xe0b860, x, y, z, [
    [0.18 * s, 0], [0.16 * s, 0.05 * s], [0.06 * s, 0.12 * s],
    [0.035 * s, 0.36 * s], [0.078 * s, 0.46 * s], [0.035 * s, 0.56 * s], [0.07 * s, 0.72 * s],
  ], 10);
  const candlePts = [[0, 0.72 * s, 0], [-0.22 * s, 0.64 * s, 0], [0.22 * s, 0.64 * s, 0]];
  for (const [ox, oy, oz] of candlePts) {
    if (ox !== 0) {
      b.tube('gold', 0xd9af54, [
        [x, y + 0.46 * s, z],
        [x + ox * 0.55, y + 0.42 * s, z + oz * 0.55],
        [x + ox, y + oy, z + oz],
      ], 0.015 * s, 7, 5);
    }
    b.cyl('gold', 0xe6c26e, x + ox, y + oy + 0.02 * s, z + oz, 0.058 * s, 0.03 * s, 0.04 * s, 8);
    b.cyl('glow', 0xfff5dc, x + ox, y + oy + 0.15 * s, z + oz, 0.021 * s, 0.023 * s, 0.22 * s, 7);
    glowSprites.push({ p: [x + ox, y + oy + 0.30 * s, z + oz], c: [1.0, 0.78, 0.38], size: 0.20 * s, room: roomIdx, mode: 0 });
  }
}

// Sculpted Arched Gilt Baroque Wall Mirror with Carved Crest & Mounted Twin Brass Sconce Candles (Hall of Mirrors!)
function addArchedMirror(b, mirrorCol, glowSprites, x, y, z, w, h, yaw = 0, roomIdx = 0) {
  const r = w * 0.5;
  const straightH = Math.max(0.4, h - r);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
    new THREE.Vector3(1, 1, 1)
  );
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  const pt = (lx, ly, lz) => [x + dz * lx + dx * lz, y + ly, z - dx * lx + dz * lz];

  // Arched reflective mirror glass pane with normalized [0..1] UVs for warm Versailles reflection map!
  const shape = new THREE.Shape();
  shape.moveTo(-r, -h * 0.5);
  shape.lineTo(r, -h * 0.5);
  shape.lineTo(r, -h * 0.5 + straightH);
  shape.absarc(0, -h * 0.5 + straightH, r, 0, Math.PI, false);
  shape.closePath();
  const paneGeo = new THREE.ShapeGeometry(shape, 12);
  const puv = paneGeo.attributes.uv;
  if (puv) {
    for (let i = 0; i < puv.count; i++) {
      puv.setXY(i, clamp((puv.getX(i) + r) / Math.max(w, 0.01), 0, 1), clamp((puv.getY(i) + h * 0.5) / Math.max(h, 0.01), 0, 1));
    }
    puv.needsUpdate = true;
  }
  mirrorCol.add(paneGeo, x + dx * 0.06, y, z + dz * 0.06, 0, yaw, 0);

  // Double-stepped antique-gold arched Baroque frame + bright inner beaded fillet + carved console apron sill
  const fT = 0.16;
  b.box('gold', 0xcfa54c, ...pt(0, -h * 0.5 - 0.07, 0.05), w + fT * 2.5, fT * 1.15, 0.14, yaw);
  b.box('gold', 0xebd07a, ...pt(0, -h * 0.5 - 0.01, 0.08), w + fT * 0.5, 0.045, 0.08, yaw);
  // Carved lower console shell apron under mirror sill
  b.ball('gold', 0xe5be64, ...pt(0, -h * 0.5 - 0.18, 0.07), 0.24, 0.09, 0.07, 6, 4);
  for (const s of [-1, 1]) {
    b.box('gold', 0xd6ab50, ...pt(s * (r + fT * 0.52), -h * 0.5 + straightH * 0.5, 0.045), fT, straightH + 0.06, 0.13, yaw);
    b.box('gold', 0xf0d282, ...pt(s * (r + 0.015), -h * 0.5 + straightH * 0.5, 0.085), 0.04, straightH + 0.02, 0.06, yaw);
    // Corner carved corner acanthus bosses at bottom corners
    b.ball('gold', 0xebd07a, ...pt(s * (r + fT * 0.52), -h * 0.5 - 0.06, 0.08), 0.11, 0.11, 0.08, 6, 4);
  }
  const archOuter = new THREE.TorusGeometry(r + fT * 0.50, fT * 0.52, 4, 12, Math.PI);
  archOuter.translate(0, -h * 0.5 + straightH, 0.045);
  archOuter.applyMatrix4(m);
  b.addGeo('gold', archOuter, 0xdcb45a);
  archOuter.dispose();

  const archInner = new THREE.TorusGeometry(r + 0.01, 0.032, 3, 12, Math.PI);
  archInner.translate(0, -h * 0.5 + straightH, 0.085);
  archInner.applyMatrix4(m);
  b.addGeo('gold', archInner, 0xf2d484);
  archInner.dispose();

  // Opulent sculpted Baroque laurel crown crest, sunburst cabochon & sweeping shoulder acanthus volutes
  b.torus('gold', 0xe8c46c, ...pt(0, h * 0.5 + 0.22, 0.07), 0.34, 0.058, 4, 10, 0, yaw, 0);
  b.ball('gold', 0xf4d888, ...pt(0, h * 0.5 + 0.22, 0.09), 0.16, 0.20, 0.08, 5, 4);
  b.cyl('gold', 0xf2d482, ...pt(0, h * 0.5 + 0.56, 0.08), 0.02, 0.075, 0.24, 5);
  for (const s of [-1, 1]) {
    b.torus('gold', 0xe0b95e, ...pt(s * 0.44, h * 0.5 + 0.04, 0.07), 0.16, 0.042, 3, 8, 0, yaw, s * 0.4, Math.PI * 1.25);
    b.ball('gold', 0xebd07c, ...pt(s * 0.56, h * 0.5 - 0.06, 0.07), 0.11, 0.075, 0.06, 5, 3);
  }

  // Mounted Twin Brass Wall-Sconce Candles RIGHT ON THE MIRROR FRAME (illuminating the beveled glass directly!)
  if (glowSprites) {
    const sconceY = -h * 0.12;
    for (const s of [-1, 1]) {
      const mountX = s * (r + fT * 0.48);
      const candX = s * (r - 0.10); // Curves gracefully slightly in front of glass edge!
      b.ball('gold', 0xebd07a, ...pt(mountX, sconceY, 0.10), 0.068, 0.085, 0.045, 5, 3);
      b.tube('gold', 0xdcb458, [
        pt(mountX, sconceY - 0.03, 0.09),
        pt(s * (r + 0.02), sconceY - 0.10, 0.22),
        pt(candX, sconceY + 0.02, 0.26),
      ], 0.016, 5, 4);
      b.cyl('gold', 0xe8c46c, ...pt(candX, sconceY + 0.04, 0.26), 0.060, 0.032, 0.038, 6);
      b.cyl('glow', 0xfff5dc, ...pt(candX, sconceY + 0.16, 0.26), 0.020, 0.022, 0.21, 5);
      glowSprites.push({ p: pt(candX, sconceY + 0.30, 0.26), c: [1.0, 0.78, 0.36], size: 0.19, room: roomIdx, mode: 0 });
    }
  }
}

// Sculpted Pleated Sweeping Tied-Back Crimson Velvet Drapery Curtain (zero ray obstruction!)
function addPleatedVelvetDrape(b, drapeCol, {
  x, z, yBot, yTop, width, side, yaw = 0, tieFrac = 0.38, includeValance = false, valanceWidth = 0,
}) {
  // side = -1 means curtain sits on left of opening and sweeps LEFT (-local X) at waist
  // side = +1 means curtain sits on right of opening and sweeps RIGHT (+local X) at waist
  const cols = 12;
  const rows = 16;
  const h = yTop - yBot;
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array((cols + 1) * (rows + 1) * 3);
  const uvs = new Float32Array((cols + 1) * (rows + 1) * 2);
  const indices = [];

  for (let r = 0; r <= rows; r++) {
    const v = r / rows; // 0 = bottom floor hem (gold jacquard!), 1 = top header
    const y = yBot + v * h;
    // Smooth hourglass pinch peaking at tieFrac, sweeping OUTWARD away from portal/window!
    const distTie = (v - tieFrac) / 0.32;
    const pinch = Math.exp(-distTie * distTie);
    const localW = width * (1.0 - 0.44 * pinch);
    // Outer edge stays anchored at outer pier (`side * width * 0.5`), inner edge pulls outward away from window!
    const outerEdge = side * width * 0.5;
    const innerEdge = outerEdge - side * localW;

    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const lx = mix(innerEdge, outerEdge, side > 0 ? u : 1 - u);
      // 4 deep organic sinusoidal velvet pleats (tighter at waist, flowing softly below)
      const pleatAmp = (0.11 - 0.035 * pinch) * (0.85 + 0.25 * (1 - v));
      const lz = 0.16 + Math.sin(u * Math.PI * 7.0) * pleatAmp + 0.06 * (1.0 - v) * (1.0 - pinch);

      const idx = r * (cols + 1) + c;
      positions[idx * 3] = lx;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = lz;
      uvs[idx * 2] = u * 1.45;
      uvs[idx * 2 + 1] = v;
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const bIdx = a + 1;
      const d = a + (cols + 1);
      const e = d + 1;
      indices.push(a, bIdx, d, bIdx, e, d);
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  drapeCol.add(geo, x, 0, z, 0, yaw, 0);

  // Golden braided tie-back cord & hanging gilded bell tassel at waist!
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  const pt = (lx, ly, lz) => [x + dz * lx + dx * lz, ly, z - dx * lx + dz * lz];
  const tieY = yBot + h * tieFrac;
  const outerEdge = side * width * 0.5;
  const innerWaist = outerEdge - side * width * 0.56;
  const midWaist = (outerEdge + innerWaist) * 0.5;

  b.tube('gold', 0xe5be62, [
    pt(outerEdge, tieY + 0.10, 0.06),
    pt(midWaist, tieY - 0.06, 0.30),
    pt(innerWaist - side * 0.02, tieY - 0.02, 0.18),
    pt(outerEdge, tieY + 0.08, 0.05),
  ], 0.032, 12, 6);

  // Sculpted golden tassel hanging from tie-back knot
  const [tx, ty, tz] = pt(innerWaist + side * 0.06, tieY - 0.08, 0.24);
  b.ball('gold', 0xebd07c, tx, ty, tz, 0.055, 0.065, 0.055, 7, 5);
  b.cyl('gold', 0xdcb354, tx, ty - 0.16, tz, 0.032, 0.068, 0.24, 8);

  // Optional draped scalloped crimson velvet pelmet valance & gilded finial rod across header
  if (includeValance && valanceWidth > 0.2) {
    const vc = 18;
    const vr = 5;
    const vGeo = new THREE.BufferGeometry();
    const vPos = new Float32Array((vc + 1) * (vr + 1) * 3);
    const vUvs = new Float32Array((vc + 1) * (vr + 1) * 2);
    const vIdx = [];
    for (let r = 0; r <= vr; r++) {
      const vf = r / vr; // 0 = scalloped fringed bottom hem (gold jacquard!), 1 = top rod
      for (let c = 0; c <= vc; c++) {
        const uf = c / vc;
        const lx = (uf - 0.5) * valanceWidth;
        const scallop = Math.abs(Math.sin(uf * Math.PI * 3.0)) * 0.24;
        const vy = mix(yTop - 0.42 - scallop, yTop + 0.18, vf);
        const vz = 0.26 + Math.sin(uf * Math.PI * 9.0) * 0.045 + (1 - vf) * 0.04;
        const id = r * (vc + 1) + c;
        vPos[id * 3] = lx;
        vPos[id * 3 + 1] = vy;
        vPos[id * 3 + 2] = vz;
        vUvs[id * 2] = uf * 2.5;
        vUvs[id * 2 + 1] = vf * 0.55; // Keeps ornate gold jacquard hem along the scalloped bottom!
      }
    }
    for (let r = 0; r < vr; r++) {
      for (let c = 0; c < vc; c++) {
        const a = r * (vc + 1) + c;
        const bI = a + 1;
        const d = a + (vc + 1);
        const e = d + 1;
        vIdx.push(a, bI, d, bI, e, d);
      }
    }
    vGeo.setAttribute('position', new THREE.BufferAttribute(vPos, 3));
    vGeo.setAttribute('uv', new THREE.BufferAttribute(vUvs, 2));
    vGeo.setIndex(vIdx);
    vGeo.computeVertexNormals();
    // Place valance centered at x = x - side * (valanceWidth * 0.5 - width * 0.5) — caller passes center X directly!
    drapeCol.add(vGeo, x, 0, z, 0, yaw, 0);
  }
}

// Standalone Scalloped Crimson Velvet Pelmet Valance + Gilded Curtain Rod with Finials
function addCurtainValance(b, drapeCol, x, z, yTop, spanW, yaw = 0) {
  const vc = 18;
  const vr = 5;
  const vGeo = new THREE.BufferGeometry();
  const vPos = new Float32Array((vc + 1) * (vr + 1) * 3);
  const vUvs = new Float32Array((vc + 1) * (vr + 1) * 2);
  const vIdx = [];
  for (let r = 0; r <= vr; r++) {
    const vf = r / vr;
    for (let c = 0; c <= vc; c++) {
      const uf = c / vc;
      const lx = (uf - 0.5) * spanW;
      const scallop = Math.abs(Math.sin(uf * Math.PI * 3.0)) * 0.22;
      const vy = mix(yTop - 0.38 - scallop, yTop + 0.16, vf);
      const vz = 0.28 + Math.sin(uf * Math.PI * 8.0) * 0.04 + (1 - vf) * 0.035;
      const id = r * (vc + 1) + c;
      vPos[id * 3] = lx;
      vPos[id * 3 + 1] = vy;
      vPos[id * 3 + 2] = vz;
      vUvs[id * 2] = uf * Math.max(1.5, spanW * 0.45);
      vUvs[id * 2 + 1] = vf * 0.52;
    }
  }
  for (let r = 0; r < vr; r++) {
    for (let c = 0; c < vc; c++) {
      const a = r * (vc + 1) + c;
      const bI = a + 1;
      const d = a + (vc + 1);
      const e = d + 1;
      vIdx.push(a, bI, d, bI, e, d);
    }
  }
  vGeo.setAttribute('position', new THREE.BufferAttribute(vPos, 3));
  vGeo.setAttribute('uv', new THREE.BufferAttribute(vUvs, 2));
  vGeo.setIndex(vIdx);
  vGeo.computeVertexNormals();
  drapeCol.add(vGeo, x, 0, z, 0, yaw, 0);

  // Gilded curtain rod & carved finial spheres at both ends
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  const pt = (lx, ly, lz) => [x + dz * lx + dx * lz, ly, z - dx * lx + dz * lz];
  b.rod('gold', 0xe2ba60, pt(-spanW * 0.52, yTop + 0.18, 0.28), pt(spanW * 0.52, yTop + 0.18, 0.28), 0.042, 0.042, 8);
  for (const s of [-1, 1]) {
    b.ball('gold', 0xebd07c, ...pt(s * (spanW * 0.55), yTop + 0.18, 0.28), 0.095, 0.08, 0.08, 8, 6);
  }
}

// Refined Louis XVI Carved Gilt Settee (used in Ballroom & Conservatory)
function addVelvetSettee(b, x, y, z, yaw, fabricCol = 0x7b1522, width = 2.1, frameBucket = 'gold', frameCol = 0xd8ae56) {
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  const pt = (lx, ly, lz) => [x + dz * lx + dx * lz, y + ly, z - dx * lx + dz * lz];
  // 4 fluted tapered cabriole legs
  for (const sx of [-width * 0.44, width * 0.44]) {
    for (const sz of [-0.36, 0.36]) {
      b.cyl(frameBucket, frameCol, ...pt(sx, 0.19, sz), 0.044, 0.026, 0.38, 8);
      b.torus('gold', 0xe2ba60, ...pt(sx, 0.36, sz), 0.046, 0.014, 5, 10);
    }
  }
  // Carved apron rail & twin plump beveled seat cushions
  b.box(frameBucket, frameCol, ...pt(0, 0.39, 0), width, 0.09, 0.84, yaw);
  const cushW = (width - 0.22) * 0.5;
  for (const s of [-0.5, 0.5]) {
    b.box('velvet', fabricCol, ...pt(s * cushW, 0.51, 0.02), cushW - 0.03, 0.17, 0.74, yaw);
    b.cyl('velvet', fabricCol, ...pt(s * cushW, 0.51, 0.39), 0.085, 0.085, cushW - 0.04, 8, 0, yaw, Math.PI * 0.5);
  }
  // Gently arched medallion backrest + carved gold crest
  b.box('velvet', fabricCol, ...pt(0, 0.88, -0.34), width - 0.18, 0.58, 0.16, yaw);
  b.ballRot('velvet', fabricCol, ...pt(0, 1.15, -0.34), 0, yaw, 0, (width - 0.22) * 0.48, 0.14, 0.09, 10, 6);
  b.box('gold', 0xdfba64, ...pt(0, 1.22, -0.35), width - 0.08, 0.07, 0.11, yaw);
  b.ball('gold', 0xebd07a, ...pt(0, 1.30, -0.35), 0.16, 0.09, 0.07, 8, 5);
  // Tufted button dimples across backrest
  const nButtons = width > 1.7 ? 5 : 3;
  for (let i = 0; i < nButtons; i++) {
    const bx = mix(-(width * 0.34), width * 0.34, i / Math.max(1, nButtons - 1));
    b.ball('gold', 0xdfba64, ...pt(bx, 0.90, -0.25), 0.024, 0.024, 0.024, 6, 4);
  }
  // Curved rolled armrests with gilt front volutes
  for (const s of [-1, 1]) {
    b.cyl('velvet', fabricCol, ...pt(s * (width * 0.46), 0.71, -0.02), 0.125, 0.125, 0.82, 10, Math.PI * 0.5, yaw, 0);
    b.ball('gold', 0xe2ba60, ...pt(s * (width * 0.46), 0.71, 0.39), 0.08, 0.08, 0.04, 8, 6);
    b.box(frameBucket, frameCol, ...pt(s * (width * 0.46), 0.50, 0.36), 0.11, 0.28, 0.08, yaw);
  }
  // Angled square velvet accent pillows with gold piping
  for (const s of [-1, 1]) {
    const pyaw = yaw + s * 0.35;
    b.box('velvet', 0xe6d2a4, ...pt(s * (width * 0.32), 0.72, -0.14), 0.32, 0.28, 0.12, pyaw, -0.18, s * 0.10);
    b.box('gold', 0xdfb85e, ...pt(s * (width * 0.32), 0.72, -0.14), 0.34, 0.30, 0.05, pyaw, -0.18, s * 0.10);
  }
}

// Bespoke Opulent Tufted Velvet Chesterfield Sofa & Armchair (Salon Hero Lounge!)
function addChesterfieldSofa(b, sofaVelvetCol, x, y, z, yaw, width = 2.75, { hasThrow = false, isArmchair = false } = {}) {
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  const pt = (lx, ly, lz) => [x + dz * lx + dx * lz, y + ly, z - dx * lx + dz * lz];

  const pushVelvet = (rawGeo, lx, ly, lz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    // Remap V strictly into [0.24..0.92] so pure plush crimson velvet (NO curtain gold hem) wraps upholstery!
    const uv = rawGeo.attributes.uv;
    if (uv) {
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * 1.4, mix(0.24, 0.90, uv.getY(i)));
      }
      uv.needsUpdate = true;
    }
    const baseM = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
      new THREE.Vector3(1, 1, 1)
    );
    const locM = new THREE.Matrix4().compose(
      new THREE.Vector3(lx, ly, lz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz)
    );
    locM.premultiply(baseM);
    const wp = new THREE.Vector3();
    const wq = new THREE.Quaternion();
    const ws = new THREE.Vector3();
    locM.decompose(wp, wq, ws);
    const we = new THREE.Euler().setFromQuaternion(wq);
    sofaVelvetCol.add(rawGeo, wp.x, wp.y, wp.z, we.x, we.y, we.z, ws.x, ws.y, ws.z);
  };

  // 1. Turned mahogany bun feet & gilded casters + carved lower walnut plinth
  for (const sx of [-width * 0.44, width * 0.44]) {
    for (const sz of [-0.40, 0.40]) {
      b.lathe('wood', 0x5c3018, ...pt(sx, 0, sz), [[0.032, 0], [0.072, 0.09], [0.052, 0.19]], 8);
      b.ball('gold', 0xdcb358, ...pt(sx, 0.035, sz), 0.034, 0.034, 0.034, 6, 4);
    }
  }
  b.box('wood', 0x62341b, ...pt(0, 0.25, 0), width - 0.06, 0.14, 0.92, yaw);
  b.box('gold', 0xd8ae54, ...pt(0, 0.33, 0.46), width - 0.10, 0.035, 0.035, yaw);

  // 2. Sculpted plump multi-cushion Chesterfield seats (3 cushions on sofa, 1 wide cushion on armchair)
  const nCush = isArmchair ? 1 : 3;
  const innerW = width - 0.56;
  const cW = innerW / nCush;
  for (let i = 0; i < nCush; i++) {
    const cx = -innerW * 0.5 + (i + 0.5) * cW;
    // Gently crowned plump seat cushion body + curved front bullnose roll
    const seatGeo = new THREE.BoxGeometry(cW - 0.032, 0.20, 0.72, 6, 2, 4);
    const sPos = seatGeo.attributes.position;
    for (let k = 0; k < sPos.count; k++) {
      const sx = sPos.getX(k) / ((cW - 0.032) * 0.5);
      const sy = sPos.getY(k);
      const sz = sPos.getZ(k) / 0.36;
      if (sy > 0.02) {
        const crown = Math.max(0, 1 - sx * sx * 0.85) * Math.max(0, 1 - sz * sz * 0.80);
        sPos.setY(k, sy + 0.026 * crown);
      }
    }
    seatGeo.computeVertexNormals();
    pushVelvet(seatGeo, cx, 0.44, 0.06);
    pushVelvet(new THREE.CylinderGeometry(0.10, 0.10, cW - 0.04, 10), cx, 0.44, 0.42, 0, 0, Math.PI * 0.5);
    // Subtle gold piping along cushion front edge
    b.cyl('gold', 0xdcb45c, ...pt(cx, 0.535, 0.42), 0.011, 0.011, cW - 0.05, 6, 0, yaw, Math.PI * 0.5);
  }

  // 3. Sculpted Deep Button-Tufted Chesterfield Backrest (true concave dimples & diamond folds!) + Rolled Crest Rail
  pushVelvet(new THREE.BoxGeometry(innerW + 0.18, 0.62, 0.19), 0, 0.80, -0.375);
  // Rolled horizontal Chesterfield crest bolster spanning full top back
  pushVelvet(new THREE.CylinderGeometry(0.155, 0.155, width - 0.16, 12), 0, 1.09, -0.34, 0, 0, Math.PI * 0.5);
  // Continuous subdivided upholstered front panel sculpted with inward button dimples & soft diamond creases
  const tuftCols = isArmchair ? 3 : 6;
  const buttons = [];
  for (let row = 0; row < 2; row++) {
    const ty = row === 0 ? 0.70 : 0.91;
    const colsHere = row === 0 ? tuftCols : tuftCols - 1;
    for (let c = 0; c < colsHere; c++) {
      const tx = colsHere === 1 ? 0 : mix(-innerW * 0.41, innerW * 0.41, c / (colsHere - 1));
      buttons.push([tx, ty]);
    }
  }
  const backW = innerW + 0.12;
  const backH = 0.58;
  const tuftGeo = new THREE.PlaneGeometry(backW, backH, isArmchair ? 16 : 34, 14);
  const tPos = tuftGeo.attributes.position;
  const colStep = tuftCols > 1 ? (innerW * 0.82) / (tuftCols - 1) : 0.36;
  for (let k = 0; k < tPos.count; k++) {
    const vx = tPos.getX(k);
    const vy = tPos.getY(k) + 0.80;
    const edgeX = clamp(1 - Math.pow(Math.abs(vx) / (backW * 0.5), 4), 0, 1);
    const edgeY = clamp(1 - Math.pow(Math.abs(tPos.getY(k)) / (backH * 0.5), 4), 0, 1);
    const edgeMask = edgeX * edgeY;
    let minD2 = 99;
    let crease = 0;
    for (let bi = 0; bi < buttons.length; bi++) {
      const ddx = vx - buttons[bi][0];
      const ddy = vy - buttons[bi][1];
      const d2 = ddx * ddx + ddy * ddy;
      if (d2 < minD2) minD2 = d2;
      // Subtle diagonal diamond fold lines radiating between staggered tuft buttons
      const uDiag = Math.abs(ddx / (colStep * 0.52) - ddy / 0.21);
      const vDiag = Math.abs(ddx / (colStep * 0.52) + ddy / 0.21);
      const near = Math.exp(-d2 / (colStep * colStep * 0.42));
      crease = Math.max(crease, near * Math.exp(-Math.min(uDiag, vDiag) * 5.2));
    }
    const dimple = -0.056 * Math.exp(-minD2 / (0.068 * 0.068));
    const pillow = 0.028 * clamp((Math.sqrt(minD2) - 0.045) / 0.14, 0, 1);
    const zDisp = (pillow + dimple - 0.011 * crease) * edgeMask;
    tPos.setZ(k, zDisp);
  }
  tuftGeo.computeVertexNormals();
  pushVelvet(tuftGeo, 0, 0.80, -0.252);
  // Recessed antique-gold tuft buttons nested cleanly inside each velvet dimple
  for (const [tx, ty] of buttons) {
    b.ball('gold', 0xcfa44c, ...pt(tx, ty, -0.285), 0.020, 0.020, 0.016, 6, 4);
  }

  // 4. Sweeping Rolled Outward Chesterfield Arms with Brass Stud Nailhead Trim!
  for (const s of [-1, 1]) {
    const ax = s * (width * 0.5 - 0.18);
    // Lower arm wall
    pushVelvet(new THREE.BoxGeometry(0.26, 0.54, 0.94), ax, 0.60, 0.02);
    // Iconic outward-scrolling plump rolled arm bolster (level with back crest!)
    pushVelvet(new THREE.CylinderGeometry(0.175, 0.175, 0.96, 12), ax + s * 0.06, 0.92, 0.02, Math.PI * 0.5, 0, 0);
    // Front circular scrolled medallion (deep wine burgundy) + antique brass nailhead trim arc
    b.cyl('velvet', 0x4c0b14, ...pt(ax + s * 0.06, 0.92, 0.50), 0.155, 0.155, 0.03, 12, Math.PI * 0.5, yaw, 0);
    for (let k = 0; k < 7; k++) {
      const a = (k / 6) * Math.PI * 1.35 - Math.PI * 0.15;
      const nx = ax + s * 0.06 + Math.cos(a) * 0.14;
      const ny = 0.92 + Math.sin(a) * 0.14;
      b.ball('gold', 0xe2bc62, ...pt(nx, ny, 0.515), 0.018, 0.018, 0.014, 5, 4);
    }
  }

  // 5. Gold-Piped Plush Square Velvet Throw Pillows (tucked naturally into the corners!)
  const pillowSides = isArmchair ? [1] : [-1, 1];
  for (const s of pillowSides) {
    const px = isArmchair ? 0.08 : s * (innerW * 0.38);
    const pyaw = yaw + s * 0.42;
    const pCol = s < 0 ? 0xc89a4a : 0x1e4c3a; // Antique champagne-gold & deep royal emerald velvet pillows
    // Plump sculpted square pillow with gold corner piping
    b.ballRot('velvet', pCol, ...pt(px, 0.72, -0.08), -0.22, pyaw, s * 0.12, 0.23, 0.22, 0.10, 10, 7);
    b.torus('gold', 0xe5be64, ...pt(px, 0.72, -0.08), 0.215, 0.014, 5, 16, -0.22, pyaw, s * 0.12);
  }

  // 6. Continuous Sculpted Draped Cream-Ivory Cashmere Throw Blanket over One Rolled Arm & Seat Corner!
  if (hasThrow) {
    const tx = width * 0.5 - 0.18;
    // Smooth local-space drape spine flowing down outer arm, across rolled crest, inner slope, seat & front edge
    const spineCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(tx + 0.24, 0.42, 0.17),
      new THREE.Vector3(tx + 0.25, 0.85, 0.16),
      new THREE.Vector3(tx + 0.08, 1.115, 0.14),
      new THREE.Vector3(tx - 0.15, 0.88, 0.12),
      new THREE.Vector3(tx - 0.26, 0.57, 0.14),
      new THREE.Vector3(tx - 0.52, 0.56, 0.27),
      new THREE.Vector3(tx - 0.60, 0.46, 0.45),
      new THREE.Vector3(tx - 0.62, 0.27, 0.50),
    ]);
    const uSegs = 28;
    const vSegs = 14;
    const halfThick = 0.009;
    const topPts = [];
    const botPts = [];
    const tan = new THREE.Vector3();
    const widthDir = new THREE.Vector3();
    const surfNorm = new THREE.Vector3();
    const upHint = new THREE.Vector3();
    for (let ui = 0; ui <= uSegs; ui++) {
      const u = ui / uSegs;
      const p = spineCurve.getPoint(u);
      spineCurve.getTangent(u, tan).normalize();
      // Gradually pivot the blanket width direction from local +Z on arm to angled front-seat drape
      const turn = smooth(0.55, 1.0, u);
      widthDir.set(turn * 0.44, 0, Math.sqrt(1 - (turn * 0.44) * (turn * 0.44)));
      // Orthogonalize widthDir against spine tangent
      widthDir.addScaledVector(tan, -widthDir.dot(tan)).normalize();
      // Outward/upward surface normal
      surfNorm.crossVectors(widthDir, tan).normalize();
      upHint.set(u < 0.28 ? 1 : (u > 0.82 ? 0 : 0.2), u > 0.22 && u < 0.86 ? 1 : 0.1, u > 0.78 ? 1 : 0).normalize();
      if (surfNorm.dot(upHint) < 0) surfNorm.negate();
      const halfW = mix(0.21, 0.25, Math.sin(u * Math.PI * 0.85)) + 0.018 * Math.sin(u * Math.PI * 3.0);
      const hemZone = Math.max(1 - smooth(0.0, 0.20, u), smooth(0.80, 1.0, u));
      for (let vi = 0; vi <= vSegs; vi++) {
        const v = (vi / vSegs) * 2 - 1; // -1..+1
        // Delicate soft cashmere longitudinal pleats + natural edge curl + organic hem wave
        const pleat = (0.013 * Math.sin(v * Math.PI * 2.5 + u * 2.6)
          + 0.006 * Math.cos(v * Math.PI * 4.5 - u * 1.8)) * (0.65 + 0.55 * hemZone);
        const edgeDip = -0.009 * Math.pow(Math.max(0, Math.abs(v) - 0.62) / 0.38, 2);
        const dropWave = 0.016 * hemZone * Math.sin(v * Math.PI * 2.2 + (u > 0.5 ? 0.8 : 0.0));
        const px = p.x + widthDir.x * (v * halfW) + surfNorm.x * (pleat + edgeDip) + tan.x * dropWave;
        const py = p.y + widthDir.y * (v * halfW) + surfNorm.y * (pleat + edgeDip) + tan.y * dropWave;
        const pz = p.z + widthDir.z * (v * halfW) + surfNorm.z * (pleat + edgeDip) + tan.z * dropWave;
        topPts.push(px + surfNorm.x * halfThick, py + surfNorm.y * halfThick, pz + surfNorm.z * halfThick);
        botPts.push(px - surfNorm.x * halfThick, py - surfNorm.y * halfThick, pz - surfNorm.z * halfThick);
      }
    }
    const rowStride = vSegs + 1;
    const gridCount = (uSegs + 1) * rowStride;
    const positions = new Float32Array(gridCount * 6);
    positions.set(topPts, 0);
    positions.set(botPts, gridCount * 3);
    const indices = [];
    const idx = (ui, vi, back = 0) => back * gridCount + ui * rowStride + vi;
    for (let ui = 0; ui < uSegs; ui++) {
      for (let vi = 0; vi < vSegs; vi++) {
        const a = idx(ui, vi, 0), b1 = idx(ui + 1, vi, 0), c = idx(ui + 1, vi + 1, 0), d = idx(ui, vi + 1, 0);
        indices.push(a, b1, c, a, c, d);
        const a2 = idx(ui, vi, 1), b2 = idx(ui + 1, vi, 1), c2 = idx(ui + 1, vi + 1, 1), d2 = idx(ui, vi + 1, 1);
        indices.push(a2, c2, b2, a2, d2, c2);
      }
    }
    // Stitch both long side edges & both hem edges for a solid watertight folded cashmere sheet
    for (let ui = 0; ui < uSegs; ui++) {
      for (const vi of [0, vSegs]) {
        const t0 = idx(ui, vi, 0), t1 = idx(ui + 1, vi, 0), bt0 = idx(ui, vi, 1), bt1 = idx(ui + 1, vi, 1);
        if (vi === 0) indices.push(t0, bt0, bt1, t0, bt1, t1);
        else indices.push(t0, t1, bt1, t0, bt1, bt0);
      }
    }
    for (const ui of [0, uSegs]) {
      for (let vi = 0; vi < vSegs; vi++) {
        const t0 = idx(ui, vi, 0), t1 = idx(ui, vi + 1, 0), bt0 = idx(ui, vi, 1), bt1 = idx(ui, vi + 1, 1);
        if (ui === 0) indices.push(t0, t1, bt1, t0, bt1, bt0);
        else indices.push(t0, bt0, bt1, t0, bt1, t1);
      }
    }
    const throwGeo = new THREE.BufferGeometry();
    throwGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    throwGeo.setIndex(indices);
    throwGeo.computeVertexNormals();
    b.addGeo('cream', throwGeo, 0xf2e7d4, x, y, z, 0, yaw, 0);
    throwGeo.dispose();

    // Delicate fine knotted cashmere fringe tassels hanging along both front & outer arm hems
    for (const endU of [0, uSegs]) {
      for (let vi = 1; vi < vSegs; vi += 1) {
        if (vi % 2 === 0 && vi !== vSegs - 1) continue;
        const baseIdx = (endU * rowStride + vi) * 3;
        const hx = (topPts[baseIdx] + botPts[baseIdx]) * 0.5;
        const hy = (topPts[baseIdx + 1] + botPts[baseIdx + 1]) * 0.5;
        const hz = (topPts[baseIdx + 2] + botPts[baseIdx + 2]) * 0.5;
        const tLen = 0.082 + (vi % 3) * 0.008;
        b.cyl('cream', 0xe8dac2, ...pt(hx, hy - tLen * 0.48, hz), 0.0065, 0.0045, tLen, 5, (vi - 7) * 0.014, yaw, 0);
      }
    }
  }
}

// Sculpted Multi-Tiered Frosted-Silver & Champagne-Gold Indoor Christmas Tree (NO smooth white cones!)
function addSculptedFrostedTree(b, ornaments, glowSprites, x, y, z, rng) {
  // Fluted classical marble Medici urn on gilded square plinth
  b.box('marble', 0xede5d6, x, y + 0.08, z, 0.78, 0.16, 0.78);
  b.lathe('marble', 0xf5efe3, x, y + 0.16, z, [
    [0.36, 0], [0.24, 0.14], [0.20, 0.26], [0.46, 0.56], [0.52, 0.66], [0.44, 0.70],
  ], 14);
  b.torus('gold', 0xe2ba60, x, y + 0.78, z, 0.49, 0.032, 6, 18);
  b.cyl('wood', 0x5c361e, x, y + 1.85, z, 0.05, 0.12, 2.30, 8);

  // 6 sculpted layered royal dark-spruce bough tiers (rich deep evergreen lightly dusted with gold/ivory elegance!)
  const boughTiers = [
    { y0: 1.12, r: 1.12, n: 13, droop: 0.40, bLen: 0.92, colA: 0x163826, colB: 0x0f2a1c },
    { y0: 1.54, r: 0.96, n: 12, droop: 0.36, bLen: 0.80, colA: 0x1b422d, colB: 0x123222 },
    { y0: 1.94, r: 0.80, n: 11, droop: 0.32, bLen: 0.68, colA: 0x1f4b33, colB: 0x153927 },
    { y0: 2.32, r: 0.64, n: 10, droop: 0.28, bLen: 0.54, colA: 0x24543a, colB: 0x19412c },
    { y0: 2.68, r: 0.46, n: 8,  droop: 0.24, bLen: 0.40, colA: 0x295d40, colB: 0x1e4a32 },
    { y0: 3.00, r: 0.28, n: 7,  droop: 0.18, bLen: 0.26, colA: 0x2f6647, colB: 0x235238 },
  ];
  const baubleCols = [0xe8c058, 0xf6ebd2, 0xc22030, 0xd9a944, 0xf2e2be];

  // Deep recessed evergreen inner spruce core so boughs read lush and regal against the warm ballroom marble
  b.cyl('foliage', 0x0d2318, x, y + 2.08, z, 0.06, 0.66, 2.15, 10);

  boughTiers.forEach((tr, ti) => {
    for (let i = 0; i < tr.n; i++) {
      const a = (i / tr.n) * TAU + ti * 0.47 + (rng() - 0.5) * 0.12;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const midR = tr.r * 0.52;
      const tipR = tr.r * 0.98;
      // Drooping primary dark-spruce bough frond (flattened diamond-tapered spray)
      const bx = x + ca * midR;
      const by = y + tr.y0 + 0.08 - tr.droop * 0.28;
      const bz = z + sa * midR;
      b.ballRot('foliage', i % 2 === 0 ? tr.colA : tr.colB, bx, by, bz, 0, -a, -tr.droop, tr.bLen * 0.58, 0.115, 0.22, 5, 4);
      // Secondary slightly upturned spruce tip sprig with sparse delicate champagne-gold/ivory winter dusting
      const tx = x + ca * (tr.r * 0.80);
      const ty = y + tr.y0 - tr.droop * 0.42;
      const tz = z + sa * (tr.r * 0.80);
      const tipCol = (i + ti) % 4 === 0 ? 0xbcae88 : 0x2f6345;
      b.ballRot('foliage', tipCol, tx, ty, tz, 0, -a, -tr.droop * 0.55, tr.bLen * 0.34, 0.082, 0.15, 5, 3);

      // Glossy crimson & champagne-gold baubles hanging cleanly beneath bough tips
      if (i % 2 === 0 || ti >= 4) {
        const ox = x + ca * tipR * 0.92;
        const oy = y + tr.y0 - tr.droop * 0.48 - 0.04;
        const oz = z + sa * tipR * 0.92;
        ornaments.push({ p: [ox, oy, oz], r: 0.056 - ti * 0.004, col: baubleCols[(i + ti) % baubleCols.length] });
      }
      // Warm twinkling fairy lights nestled on alternating bough tips
      if ((i + ti) % 2 === 1) {
        const fx = x + ca * tipR * 0.98;
        const fy = y + tr.y0 - tr.droop * 0.32 + 0.04;
        const fz = z + sa * tipR * 0.98;
        glowSprites.push({ p: [fx, fy, fz], c: [1.0, 0.85, 0.50], size: 0.17, room: 0, mode: 1 });
      }
    }

    // Delicate draped champagne-pearl garland swag looping around tiers 0..4
    if (ti < 5) {
      const nPearls = 18 - ti * 2;
      for (let p = 0; p < nPearls; p++) {
        const u = p / nPearls;
        const a = u * TAU;
        const swag = Math.abs(Math.sin(u * Math.PI * 5.0)) * 0.11;
        const rr = tr.r * 0.94;
        ornaments.push({
          p: [x + Math.cos(a) * rr, y + tr.y0 - 0.04 - swag, z + Math.sin(a) * rr],
          r: 0.024,
          col: 0xf7e6be,
        });
      }
    }
  });

  // Sculpted 8-point golden sunburst star topper at apex (y + 3.44)
  const sy = y + 3.44;
  b.ball('gold', 0xf6d476, x, sy, z, 0.075, 0.075, 0.055, 7, 5);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    const len = k % 2 === 0 ? 0.24 : 0.14;
    b.cyl('gold', 0xf4cf6c, x + Math.sin(a) * len * 0.5, sy + Math.cos(a) * len * 0.5, z, 0.005, 0.036, len, 4, 0, 0, -a);
  }
  glowSprites.push({ p: [x, sy, z], c: [1.0, 0.88, 0.54], size: 0.36, room: 0, mode: 1 });
}

// Sculpted Multi-Layered Winter Botanical Arrangement in Marble Urn (NO green sphere blobs!)
function addLushBotanicalUrn(b, glowSprites, x, z, idx, rng) {
  // Molded square marble pedestal + fluted classical Medici urn + gilded rim & ring handles
  b.box('marble', 0xede5d6, x, 0.24, z, 0.74, 0.40, 0.74);
  b.lathe('marble', 0xf6f0e4, x, 0.44, z, [
    [0.34, 0], [0.22, 0.14], [0.16, 0.28], [0.46, 0.62], [0.54, 0.80], [0.59, 0.88], [0.46, 0.90],
  ], 14);
  b.torus('gold', 0xdfb85e, x, 1.26, z, 0.55, 0.028, 6, 18);
  for (const s of [-1, 1]) {
    b.torus('gold', 0xd8ae54, x + s * 0.50, 1.04, z, 0.09, 0.018, 5, 12, 0, Math.PI * 0.5, 0);
  }
  // Dark organic soil dome nestled inside urn rim
  b.ball('wood', 0x3a2518, x, 1.30, z, 0.44, 0.10, 0.44, 8, 5);

  // Layer 1: Cascading Curled Fern & Ivy Fronds spilling gracefully over the marble urn rim
  const leafCols = [0x154a2d, 0x1d5d39, 0x266c44, 0x357854];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + idx * 0.4;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    b.tube('foliage', leafCols[i % 2], [
      [x + ca * 0.26, 1.34, z + sa * 0.26],
      [x + ca * 0.62, 1.38, z + sa * 0.62],
      [x + ca * 0.76, 1.14, z + sa * 0.76],
      [x + ca * 0.70, 0.92, z + sa * 0.70],
    ], 0.022, 5, 4);
    b.ballRot('foliage', 0x22663f, x + ca * 0.68, 1.24, z + sa * 0.68, 0, -a, -0.72, 0.20, 0.032, 0.11, 5, 3);
  }

  // Layer 2 & 3: Radiating Glossy Deep-Emerald Camellia Foliage Rosettes & Arched Palm Fronds!
  const tiers = [
    { n: 10, y0: 1.46, r: 0.44, pitch: 0.34, len: 0.38, w: 0.15 },
    { n: 8,  y0: 1.72, r: 0.36, pitch: 0.68, len: 0.34, w: 0.14 },
    { n: 6,  y0: 1.96, r: 0.22, pitch: 1.04, len: 0.30, w: 0.12 },
  ];
  tiers.forEach((tr, ti) => {
    for (let i = 0; i < tr.n; i++) {
      const a = (i / tr.n) * TAU + ti * 0.55 + idx * 0.3;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const lx = x + ca * tr.r;
      const ly = tr.y0 + (rng() - 0.5) * 0.08;
      const lz = z + sa * tr.r;
      b.ballRot('foliage', leafCols[(i + ti) % leafCols.length], lx, ly, lz, 0, -a, tr.pitch, tr.len, 0.036, tr.w, 5, 3);
    }
  });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + idx * 0.7;
    b.ballRot('foliage', 0x3b805c, x + Math.cos(a) * 0.10, 2.16, z + Math.sin(a) * 0.10, 0, -a, 1.22, 0.24, 0.028, 0.08, 5, 3);
  }

  // Sculpted Multi-Petal Ivory & Blush Winter Camellia Blossoms (layered outer/inner petals + golden heart!)
  const bloomPal = [0xfff8f0, 0xf7cdd6, 0xffeef2, 0xf2b4c4];
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU + idx * 0.65;
    const tier = k % 3;
    const rad = tier === 0 ? 0.64 : tier === 1 ? 0.52 : 0.32;
    const bx = x + Math.cos(a) * rad;
    const by = tier === 0 ? 1.50 : tier === 1 ? 1.78 : 2.02;
    const bz = z + Math.sin(a) * rad;
    const pCol = bloomPal[(k + idx) % bloomPal.length];
    for (let p = 0; p < 5; p++) {
      const pa = (p / 5) * TAU + a;
      b.ballRot(
        'foliage', pCol,
        bx + Math.cos(pa) * 0.055, by + 0.015, bz + Math.sin(pa) * 0.055,
        0, -pa, 0.35, 0.072, 0.026, 0.056, 4, 3
      );
    }
    b.ball('foliage', 0xfffaf4, bx, by + 0.036, bz, 0.044, 0.036, 0.044, 5, 3);
    b.ball('gold', 0xf0c964, bx, by + 0.052, bz, 0.022, 0.020, 0.022, 4, 3);

    if (k % 2 === 0) {
      glowSprites.push({ p: [bx, by + 0.08, bz], c: [1.0, 0.86, 0.52], size: 0.18, room: 1, mode: 1 });
    }
  }
}

// Sculpted Emerald-Glass & Antique Brass Banker Reading Lamp (Salon Signature Accent!)
function addBankerLamp(b, volGlow, glowSprites, x, y, z, yaw = 0, addDeskPool = true) {
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  const pt = (lx, ly, lz) => [x + dz * lx + dx * lz, y + ly, z - dx * lx + dz * lz];
  // Stepped burnished brass base & slender curved arm
  b.lathe('gold', 0xd8ae52, x, y, z, [[0.14, 0], [0.13, 0.04], [0.06, 0.08], [0.028, 0.36], [0.04, 0.42]], 10);
  b.cyl('gold', 0xe0b85c, ...pt(0, 0.43, 0.04), 0.016, 0.016, 0.28, 6, 0, yaw, Math.PI * 0.5);
  // Iconic curved emerald-jade cased glass hood
  const hood = new THREE.CylinderGeometry(0.11, 0.11, 0.30, 10, 1, false, 0, Math.PI);
  hood.rotateZ(Math.PI * 0.5);
  b.addGeo('foliage', hood, 0x168a4c, ...pt(0, 0.43, 0.04), 0.18, yaw, 0);
  hood.dispose();
  // Warm cream inner bulb & subtle amber glow sprite under emerald shade
  b.ball('glow', 0xffe4a4, ...pt(0, 0.40, 0.04), 0.045, 0.036, 0.045, 7, 5);
  glowSprites.push({ p: pt(0, 0.39, 0.04), c: [1.0, 0.80, 0.38], size: 0.28, room: 2, mode: 1 });
  if (addDeskPool) {
    // Cozy warm amber light pool cast directly onto the walnut tabletop!
    volGlow.addPool(1.15, 1.15, [1.0, 0.72, 0.32], 2, 0.28, x * 0.3 + z, x, y + 0.015, z);
  }
}

// The gallery faces south-east. Keep all casework in the room's shared batches.
function addRoyalOrgan(root, b, { pickables, glowSprites }) {
  const yaw = 0.68, c = Math.cos(yaw), s = Math.sin(yaw);
  const pt = (x, y, z) => [-11.5 + c * x + s * z, 4.84 + y, -48.14 - s * x + c * z];
  const box = (mat, col, x, y, z, w, h, d) => b.box(mat, col, ...pt(x, y, z), w, h, d, yaw);
  const gold = 0xe1ae53, gilt = 0xffe299, wood = 0x531d18, ebony = 0x1c1013;
  const scroll = (points, radius, col = gold) =>
    b.tube('gold', col, points.map(p => pt(...p)), radius, 12, 5);

  box('wood', wood, 0, 0.74, 0, 4.08, 1.48, 0.72);
  for (const y of [0.09, 1.41]) {
    box('wood', 0x381310, 0, y, 0, 4.22, 0.18, 0.84);
    box('gold', gold, 0, y + 0.065, 0, 4.25, 0.045, 0.87);
  }
  // Projecting towers flank the vaulted central flat. Each rank bows forward.
  for (const side of [-1, 0, 1]) {
    const tower = side !== 0;
    const x = side * 1.54, width = tower ? 1.02 : 2.07;
    const n = tower ? 7 : 14;
    const top = tower ? 4.48 : 4.0;
    const depth = tower ? 0.15 : 0;
    box('wood', wood, x, (top + 1.45) / 2, -0.26, width, top - 1.45, 0.22);
    box('velvet', 0x430e19, x, (top + 1.45) / 2, -0.13, width - 0.11, top - 1.45, 0.05);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) * 2 / n - 1;
      const arch = 1 - u * u;
      const px = x + u * (width - 0.14) / 2;
      const z = depth + 0.05 + 0.10 * arch;
      const end = top - 0.63 + 0.57 * arch;
      const mouth = 1.84 + 0.12 * arch;
      const r = (tower ? 0.051 : 0.055) + 0.007 * arch;
      b.cyl('gold', 0xc88c39, ...pt(px, (1.5 + mouth) / 2, z), r, 0.019, mouth - 1.5, 8);
      b.cyl('gold', 0xffcf76, ...pt(px, (mouth + end) / 2, z), r, r, end - mouth, 10);
      for (const y of [mouth, end]) {
        b.cyl('gold', gilt, ...pt(px, y, z), r + 0.006, r + 0.006, 0.044, 10);
      }
      b.cyl('iron', ebony, ...pt(px, end + 0.023, z), r * 0.8, r * 0.8, 0.006, 10);
      box('iron', ebony, px, mouth + 0.061, z + r, r * 1.45, 0.062, 0.009);
      box('gold', gilt, px, mouth + 0.105, z + r, r * 1.55, 0.024, 0.014);
    }
    for (const sign of [-1, 1]) {
      const post = x + sign * (width / 2 - 0.036);
      box('wood', wood, post, (top + 1.45) / 2, depth, 0.09, top - 1.45, 0.56);
      b.cyl('gold', gold, ...pt(post, (top + 1.45) / 2, depth + 0.29), 0.041, 0.058, top - 1.45, 8);
      for (const y of [1.59, top - 0.1]) {
        b.lathe('gold', gilt, ...pt(post, y, depth + 0.29),
          [[0.06,-0.09],[0.092,-0.06],[0.056,0],[0.09,0.06],[0.09,0.09]], 8);
      }
    }
    box('wood', wood, x, top + 0.11, 0, width + 0.08, 0.21, 0.79);
    for (const y of [top + 0.015, top + 0.22]) {
      box('gold', gold, x, y, 0, width + 0.1, 0.045, 0.84);
    }
    const arc = [];
    for (let j = -5; j <= 5; j++) {
      arc.push([x + width * j / 10, top + 0.03 - 0.54 * (j / 5) ** 2, 0.26 + depth]);
    }
    scroll(arc, 0.047);
    scroll(arc.map(([a, y, z]) => [a, y - 0.086, z]), 0.015, gilt);
    if (tower) {
      b.lathe('gold', gold, ...pt(x, top + 0.24, 0),
        [[0.22,0],[0.12,0.11],[0.21,0.26],[0.15,0.39],[0.18,0.43],[0.035,0.52]], 12);
      b.ball('glow', gilt, ...pt(x, top + 0.84, 0), 0.064, 0.13, 0.064, 8, 5);
      glowSprites.push({ p: pt(x, top + 0.88, 0), c: [1, 0.77, 0.32], size: 0.41, room: 0, mode: 0 });
    }
  }
  // Openwork crown and paired acanthus scrolls framing the sun medallion.
  const crestY = 4.64;
  b.torus('gold', gilt, ...pt(0, crestY, 0.23), 0.31, 0.045, 5, 18, 0, yaw);
  for (let i = 0; i < 12; i++) {
    const a = TAU * i / 12;
    b.rod('gold', gold, pt(0, crestY, 0.23), pt(0.31 * Math.cos(a), crestY + 0.31 * Math.sin(a), 0.23), 0.04, 0.008);
  }
  b.ball('glow', gilt, ...pt(0, crestY, 0.25), 0.11, 0.11, 0.11, 8, 5);
  for (const sign of [-1, 1]) {
    const curve = (pairs, r) => scroll(pairs.map(([x,y]) => [x * sign, y, 0.24]), r);
    curve([[0.18,4.24],[0.65,4.69],[0.97,4.58],[0.82,4.32],[0.67,4.46],[0.77,4.53]], 0.036);
    curve([[0.23,4.86],[0.54,4.92],[0.89,4.73],[1.19,4.84],[1.13,4.96],[1.05,4.9]], 0.022);
    curve([[0.19,4.91],[0.43,5.23],[0.18,5.21],[0,5.45]], 0.035);
    for (const x of [1.05, 1.6]) {
      box('gold', gold, sign * x, 0.755, 0.37, 0.49, 0.99, 0.04);
      box('wood', 0x762c21, sign * x, 0.755, 0.4, 0.437, 0.934, 0.04);
      b.torus('gold', gold, ...pt(sign * x, 0.755, 0.43), 0.157, 0.025, 4, 12, 0, yaw);
    }
    // Porcelain stop knobs and turned bench legs.
    box('wood', wood, sign * 0.9, 1, 0.414, 0.265, 0.44, 0.108);
    for (let row = 0; row < 3; row++) {
      for (const x of [0.83, 0.97]) b.ball('cream', 0xffedbf, ...pt(sign * x, 0.86 + row * 0.14, 0.49), 0.042);
    }
    for (const z of [1.07, 1.34]) {
      b.lathe('wood', wood, ...pt(sign * 0.51, 0, z),
        [[0.064,0],[0.034,0.11],[0.065,0.3],[0.04,0.36],[0.07,0.47]], 8);
    }
  }
  box('wood', ebony, 0, 0.93, 0.42, 1.53, 0.72, 0.14);
  for (let row = 0; row < 2; row++) {
    const y = 0.82 + row * 0.14, z = 0.71 - row * 0.15;
    box('wood', wood, 0, y - 0.059, z, 1.51, 0.073, 0.31);
    for (let key = 0; key < 28; key++) {
      const x = (key - 13.5) * 0.048;
      box('cream', 0xfff5d7, x, y, z, 0.045, 0.044, 0.29);
      if (![2, 6].includes(key % 7)) box('iron', ebony, x + 0.024, y + 0.04, z - 0.048, 0.028, 0.05, 0.18);
    }
  }
  box('gold', gold, 0, 0.47, 1.2, 1.26, 0.058, 0.42);
  box('velvet', 0x871a29, 0, 0.55, 1.2, 1.28, 0.11, 0.43);
  addHitBox(root, pickables, { room: 'ballroom', kind: 'organ' }, ...pt(0, 2.74, 0.025), 4.29, 5.48, 0.94, yaw);
  return addOrganRings(root, pt(0, 1.94, 0.37));
}

// Four attacks at the same tempo as organChorale. One transparent draw while active.
function addOrganRings(root, origin) {
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.RingGeometry(0.9, 1.1, 80));
  geo.instanceCount = 4;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: { uAge: { value: 0 }, uMouth: { value: new THREE.Vector3(...origin) } },
    vertexShader: /* glsl */`
      uniform float uAge;
      uniform vec3 uMouth;
      varying float vBand, vGain;
      void main() {
        float f = clamp((uAge - 0.8 * float(gl_InstanceID)) / 2.1, 0.0, 1.0);
        float t = 1.0 - (1.0 - f) * (1.0 - f);
        vec3 center = mix(uMouth, vec3(0.0, 11.01, -44.4), vec3(t, f, t));
        float radius = 0.18 + 1.55 * t + 0.11 * sin(12.56637 * f);
        vBand = (length(position.xy) - 1.0) * 10.0;
        vec2 d = normalize(position.xy) * (radius + 0.12 * vBand);
        center += vec3(d.x, 0.16 * d.y, d.y);
        vGain = smoothstep(0.0, 0.09, f) * (1.0 - smoothstep(0.69, 1.0, f));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(center, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying float vBand, vGain;
      void main() {
        float r = abs(vBand);
        float core = 1.0 - smoothstep(0.04, 0.19 + fwidth(r), r);
        float halo = 1.0 - smoothstep(0.0, 1.0, r);
        vec3 col = mix(vec3(1.45, 0.57, 0.08), vec3(2.18, 1.58, 0.57), core);
        gl_FragColor = vec4(clamp(col, 0.0, 2.2), vGain * (0.64 * core + 0.27 * halo));
      }`,
  });
  const rings = new THREE.Mesh(geo, mat);
  rings.name = 'ballroom_organ_rings';
  rings.frustumCulled = false;
  rings.visible = false;
  root.add(rings);
  return rings;
}

// ---------------------------------------------------------------- ROOM 1: GRAND CRYSTAL BALLROOM
function buildBallroom(root, b, ctx) {
  const { crystals, ornaments, glowSprites, pickables, rng, palaceTextures, runnerTex, volGlow } = ctx;
  // Envelope: x in [-18.0, +18.0], y in [0.02, 12.2], z in [-51.0, -36.8]
  // South wall z = -37.10 MUST leave portal x in [-2.6, +2.6] & windows x = ±6, ±10, ±14 OPEN!

  // 1. Gleaming gold-veined Calacatta marble floor
  const floorGeo = new THREE.PlaneGeometry(35.8, 14.0);
  scaleGeoUV(floorGeo, 9.0, 3.5);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: palaceTextures.marbleFloorMap,
    roughnessMap: palaceTextures.marbleFloorRough,
    bumpMap: palaceTextures.marbleFloorBump,
    bumpScale: 0.020,
    roughness: 0.92, // Driven directly by physical marbleFloorRough (~0.16-0.24 vs grout 0.89)
    metalness: 0.08,
    envMapIntensity: 0.72,
    emissive: new THREE.Color(0x1e160d),
    emissiveIntensity: 0.03,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI * 0.5;
  floor.position.set(0, 0.04, -43.9);
  floor.name = 'ballroom_floor';
  root.add(floor);

  // 2. Royal Crimson-and-Gold Carpet Runner (Entrance Portal -> Grand Staircase)
  const runnerGeo = new THREE.PlaneGeometry(4.2, 9.5);
  scaleGeoUV(runnerGeo, 1.0, 2.2);
  const runnerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: runnerTex,
    bumpMap: palaceTextures.velvetCurtainBump,
    bumpScale: 0.016,
    roughness: 0.84,
    metalness: 0.04,
    emissive: new THREE.Color(0x28070c),
    emissiveIntensity: 0.10,
  });
  const runner = new THREE.Mesh(runnerGeo, runnerMat);
  runner.rotation.x = -Math.PI * 0.5;
  runner.position.set(0, 0.056, -41.7);
  runner.name = 'ballroom_runner';
  root.add(runner);

  // 3. Tactile Baroque Silk-Damask Walls (1 merged PBR draw call!) + Sculpted Pilasters, Dado & Tall Arched Gilt Mirrors
  const damaskCol = createTexturedCollector();
  const mirrorCol = createTexturedCollector();
  const drapeCol = createTexturedCollector();

  const wallH = 10.60;
  const wallY = 0.62 + wallH * 0.5;
  // North, West, East full silk-damask wall expanses (subdivided vertically for floor-to-cornice shadow drama!)
  damaskCol.addPlane(35.8, wallH, 0, wallY, -50.80, 0, 0, 0, 10.5, 3.1, 0, 0, 12, 8);
  damaskCol.addPlane(13.9, wallH, -17.80, wallY, -43.9, 0, Math.PI * 0.5, 0, 4.1, 3.1, 0, 0, 6, 8);
  damaskCol.addPlane(13.9, wallH, 17.80, wallY, -43.9, 0, -Math.PI * 0.5, 0, 4.1, 3.1, 0, 0, 6, 8);
  // South interior damask piers STRICTLY between windows (±6, ±10, ±14) & clear of open portal [-2.6, +2.6]
  for (const s of [-1, 1]) {
    // Upper frieze band above windows (y = 9.65..10.65)
    damaskCol.addPlane(14.9, 1.0, s * 10.3, 10.15, -37.16, 0, Math.PI, 0, 4.4, 0.30, 0, 0, 4, 2);
    // Solid piers between south windows (matching palace.js piers!)
    for (const [px, pw] of [[3.65, 1.95], [8.0, 1.35], [12.0, 1.35], [16.55, 2.35]]) {
      damaskCol.addPlane(pw, 8.65, s * px, 5.40, -37.16, 0, Math.PI, 0, pw / 3.4, 2.55, 0, 0, 2, 6);
    }
  }
  // Damask transom spandrel strictly ABOVE open portal archway (y = 6.12..10.60, leaving y = 0..5.75 100% OPEN!)
  damaskCol.addPlane(5.8, 4.48, 0, 8.36, -37.16, 0, Math.PI, 0, 1.7, 1.32, 0, 0, 3, 4);

  const damaskMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: palaceTextures.damaskWallMap,
    bumpMap: palaceTextures.damaskWallBump,
    bumpScale: 0.028,
    roughness: 0.72,
    metalness: 0.06,
    envMapIntensity: 0.42,
    emissive: new THREE.Color(0x1f160c),
    emissiveIntensity: 0.03,
  });
  const damaskMesh = damaskCol.bake(root, damaskMat, 'ballroom_damask_walls');
  if (damaskMesh) {
    // Architectural vertical wall gradient: rich dark dado base -> warm sconce mid-wall -> moody shadow at ceiling cornice & corners
    const pos = damaskMesh.geometry.attributes.position;
    const vc = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const low = mix(0.68, 0.96, smooth(0.8, 3.2, vy));
      const high = 1.0 - 0.44 * smooth(5.8, 10.9, vy);
      const cornerX = 0.76 + 0.24 * smooth(0.0, 3.2, 17.85 - Math.abs(vx));
      const cornerZ = 0.80 + 0.20 * smooth(0.0, 2.4, Math.min(Math.abs(vz + 50.8), Math.abs(vz + 37.16)));
      const shade = low * high * Math.min(cornerX, cornerZ);
      vc[i * 3] = shade;
      vc[i * 3 + 1] = shade * 0.96;
      vc[i * 3 + 2] = shade * 0.90;
    }
    damaskMesh.geometry.setAttribute('color', new THREE.BufferAttribute(vc, 3));
  }

  // Sculpted Wainscoting Dado, Boiserie Panel Rhythm & Gilded Chair Rail (West, East, North)
  b.box('cream', 0xe5d8c2, -17.74, 0.62, -43.9, 0.16, 1.16, 13.7);
  b.box('cream', 0xe5d8c2, 17.74, 0.62, -43.9, 0.16, 1.16, 13.7);
  b.box('cream', 0xe5d8c2, 0, 0.62, -50.74, 35.5, 1.16, 0.16);
  b.box('gold', 0xdab25a, -17.66, 1.22, -43.9, 0.12, 0.10, 13.7);
  b.box('gold', 0xdab25a, 17.66, 1.22, -43.9, 0.12, 0.10, 13.7);
  b.box('gold', 0xdab25a, 0, 1.22, -50.66, 35.5, 0.10, 0.12);

  // Rhythmic Versailles carved boiserie dado recesses & upper gilded wall-frame moldings (0 extra draw calls!)
  const addBoiserieFrame = (wx, wy, wz, w, h, yaw) => {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const pt = (lx, ly, lz) => [wx + lx * c + lz * s, wy + ly, wz - lx * s + lz * c];
    const t = 0.055;
    // Raised cream boiserie panel & 4-sided gilded perimeter molding strips + corner rosettes
    b.box('cream', 0xf2e7d4, ...pt(0, 0, 0.015), w - 0.14, h - 0.14, 0.032, yaw);
    b.box('gold', 0xdab25a, ...pt(0, h * 0.5, 0.030), w, t, 0.040, yaw);
    b.box('gold', 0xdab25a, ...pt(0, -h * 0.5, 0.030), w, t, 0.040, yaw);
    b.box('gold', 0xdab25a, ...pt(-w * 0.5, 0, 0.030), t, h, 0.040, yaw);
    b.box('gold', 0xdab25a, ...pt(w * 0.5, 0, 0.030), t, h, 0.040, yaw);
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        b.ball('gold', 0xecd07c, ...pt(sx * (w * 0.5), sy * (h * 0.5), 0.042), 0.052, 0.052, 0.028, 6, 4);
      }
    }
  };
  // North wall wainscoting bays + upper gilded boiserie wall framing around mirrors & corners
  for (const s of [-1, 1]) {
    for (const [bx, bw] of [[4.2, 1.85], [8.0, 3.20], [12.8, 3.20], [16.5, 1.65]]) {
      addBoiserieFrame(s * bx, 0.64, -50.65, bw, 0.72, 0);
    }
    // Lower damask panel molding directly below upper mirror at x = ±8.0 & tall outer bay at ±16.5
    addBoiserieFrame(s * 8.0, 3.25, -50.74, 2.75, 2.85, 0);
    addBoiserieFrame(s * 16.5, 5.65, -50.74, 1.65, 7.20, 0);
    // Upper gilded frieze molding panel above mirrors at x = ±8.0, ±12.8
    addBoiserieFrame(s * 8.0, 10.02, -50.74, 2.55, 0.54, 0);
    addBoiserieFrame(s * 12.8, 10.02, -50.74, 2.55, 0.54, 0);
  }
  // East & West wall wainscoting dado bays + under-mirror & over-mirror boiserie moldings
  for (const ez of [-38.3, -41.2, -44.8, -48.4]) {
    addBoiserieFrame(17.65, 0.64, ez, ez === -38.3 ? 1.45 : 2.55, 0.72, -Math.PI * 0.5);
    if (ez !== -38.3) {
      addBoiserieFrame(17.73, 1.92, ez, 2.25, 0.92, -Math.PI * 0.5);
      addBoiserieFrame(17.73, 9.52, ez, 2.25, 1.02, -Math.PI * 0.5);
    }
  }
  for (const wz of [-38.8, -47.4, -49.5]) {
    addBoiserieFrame(-17.65, 0.64, wz, wz === -49.5 ? 1.25 : 2.35, 0.72, Math.PI * 0.5);
    if (wz !== -49.5) {
      addBoiserieFrame(-17.73, 1.92, wz, 2.15, 0.92, Math.PI * 0.5);
      addBoiserieFrame(-17.73, 9.52, wz, 2.15, 1.02, Math.PI * 0.5);
    }
  }

  // Upper Gilded Crown Cornice Band on all 4 sides (y = 10.52..11.15)
  b.box('cream', 0xf5ebd9, 0, 10.85, -37.12, 35.6, 0.56, 0.34);
  b.box('gold', 0xdfb860, 0, 10.52, -37.16, 35.6, 0.14, 0.38);
  b.box('cream', 0xf5ebd9, 0, 10.85, -50.72, 35.6, 0.56, 0.34);
  b.box('gold', 0xdfb860, 0, 10.52, -50.68, 35.6, 0.14, 0.38);
  b.box('cream', 0xf5ebd9, -17.72, 10.85, -43.9, 0.34, 0.56, 13.6);
  b.box('gold', 0xdfb860, -17.68, 10.52, -43.9, 0.38, 0.14, 13.6);
  b.box('cream', 0xf5ebd9, 17.72, 10.85, -43.9, 0.34, 0.56, 13.6);
  b.box('gold', 0xdfb860, 17.68, 10.52, -43.9, 0.38, 0.14, 13.6);

  // South Interior Wall Dado + Pilaster Piers + Portal Crown Medallion (portal [-2.6, +2.6] & windows ±6, ±10, ±14 CLEAR!)
  for (const s of [-1, 1]) {
    b.box('cream', 0xe5d8c2, s * 10.3, 0.54, -37.12, 14.9, 1.00, 0.18);
    b.box('gold', 0xdab25a, s * 10.3, 1.06, -37.14, 14.9, 0.08, 0.22);
    for (const px of [3.15, 8.0, 12.0, 16.0, 17.6]) {
      addPilaster(b, s * px, -37.18, 10.5, Math.PI, false);
    }
  }
  // Ornate gilded architrave & imperial sunburst crest above South open portal
  b.box('gold', 0xdcb35c, 0, 6.18, -37.18, 6.2, 0.28, 0.28);
  b.torus('gold', 0xe6be66, 0, 8.2, -37.24, 1.25, 0.09, 6, 22, 0, 0, 0);
  b.ball('gold', 0xf0cc74, 0, 8.2, -37.26, 0.32, 0.32, 0.10, 10, 6);

  // GRAND PLEATED CRIMSON VELVET DRAPERY CURTAINS framing South Entrance Archway & all 6 South Arched Windows!
  // Note: yaw = Math.PI flips local +X to world -X, so side:+1 sweeps outward LEFT (-worldX), side:-1 sweeps outward RIGHT (+worldX)!
  // 1) Framing the open South Entrance Archway (x in [-2.4, +2.4] kept 100% OPEN: drapes sit strictly at |x| >= 2.67!)
  addPleatedVelvetDrape(b, drapeCol, { x: -3.26, z: -37.24, yBot: 0.06, yTop: 6.10, width: 1.18, side: 1,  yaw: Math.PI, tieFrac: 0.36 });
  addPleatedVelvetDrape(b, drapeCol, { x: 3.26,  z: -37.24, yBot: 0.06, yTop: 6.10, width: 1.18, side: -1, yaw: Math.PI, tieFrac: 0.36 });
  addCurtainValance(b, drapeCol, 0, -37.24, 6.24, 7.6, Math.PI);

  // 2) Framing all 6 Tall South Arched Windows (wx = ±6, ±10, ±14 — window glass [wx-1.23, wx+1.23] kept 100% CLEAR!)
  for (const wx of [-14, -10, -6, 6, 10, 14]) {
    addPleatedVelvetDrape(b, drapeCol, { x: wx - 1.54, z: -37.22, yBot: 1.08, yTop: 9.85, width: 0.62, side: 1,  yaw: Math.PI, tieFrac: 0.40 });
    addPleatedVelvetDrape(b, drapeCol, { x: wx + 1.54, z: -37.22, yBot: 1.08, yTop: 9.85, width: 0.62, side: -1, yaw: Math.PI, tieFrac: 0.40 });
    addCurtainValance(b, drapeCol, wx, -37.22, 9.96, 3.65, Math.PI);
  }

  const velvetDrapeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: palaceTextures.velvetCurtainMap,
    bumpMap: palaceTextures.velvetCurtainBump,
    bumpScale: 0.038,
    roughness: 0.80,
    metalness: 0.05,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(0x28060c),
    emissiveIntensity: 0.14,
  });
  drapeCol.bake(root, velvetDrapeMat, 'ballroom_velvet_drapes');

  // Fluted Corinthian Pilasters + Twin Sconces along West, East, North Walls
  for (const pz of [-39.4, -43.0, -46.6, -50.2]) {
    if (Math.abs(pz + 43.0) > 0.5) {
      addPilaster(b, -17.68, pz, 10.5, Math.PI * 0.5, false);
      addWallSconce(b, glowSprites, -17.52, 4.1, pz, Math.PI * 0.5, 0);
    }
    addPilaster(b, 17.68, pz, 10.5, -Math.PI * 0.5, false);
    addWallSconce(b, glowSprites, 17.52, 4.1, pz, -Math.PI * 0.5, 0);
  }
  for (const px of [-15.2, -10.4, -5.6, 5.6, 10.4, 15.2]) {
    addPilaster(b, px, -50.68, 10.5, 0, false);
    addWallSconce(b, glowSprites, px, 7.35, -50.52, 0, 0);
  }

  // Tall Arched Gilt Wall Mirrors with Mounted Twin Brass Sconce Candles (Versailles Hall of Mirrors!)
  // North wall flanking the grand tapestry & upper mezzanine (prominently visible in Ballroom hero shot!)
  for (const s of [-1, 1]) {
    addArchedMirror(b, mirrorCol, glowSprites, s * 8.0, 7.65, -50.70, 2.35, 3.65, 0, 0);
    addArchedMirror(b, mirrorCol, glowSprites, s * 12.8, 7.65, -50.70, 2.35, 3.65, 0, 0);
    addArchedMirror(b, mirrorCol, glowSprites, s * 12.8, 2.75, -50.70, 2.15, 2.95, 0, 0);
  }
  // East wall 3 monumental arched mirrors
  for (const pz of [-41.2, -44.8, -48.4]) {
    addArchedMirror(b, mirrorCol, glowSprites, 17.70, 5.55, pz, 2.25, 5.65, -Math.PI * 0.5, 0);
  }
  // West wall 2 monumental arched mirrors flanking fireplace
  for (const pz of [-38.8, -47.4]) {
    addArchedMirror(b, mirrorCol, glowSprites, -17.70, 5.55, pz, 2.15, 5.45, Math.PI * 0.5, 0);
  }

  // 4. Opulent Coffered Baroque Fresco Ceiling (`ballroomCeilingMap` is 2x2 coffers/tile -> 4.0 x 1.6 = 8 x 3.2 stately coffers!)
  const ceilMap = palaceTextures?.ballroomCeilingMap || createFallbackCeilingTex();
  const ceilGeo = new THREE.PlaneGeometry(35.8, 14.0);
  scaleGeoUV(ceilGeo, 4.0, 1.6);
  const ceilMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: ceilMap,
    bumpMap: palaceTextures?.damaskWallBump || null,
    bumpScale: 0.018,
    roughness: 0.62,
    metalness: 0.14,
    envMapIntensity: 0.68,
    emissive: new THREE.Color(0x241a0e),
    emissiveIntensity: 0.07,
  });
  const ceilMesh = new THREE.Mesh(ceilGeo, ceilMat);
  ceilMesh.rotation.x = Math.PI * 0.5;
  ceilMesh.position.set(0, 11.96, -43.9);
  ceilMesh.name = 'ballroom_ceiling';
  root.add(ceilMesh);
  for (const px of [-15.2, -10.4, -5.6, 0, 5.6, 10.4, 15.2]) {
    b.box('cream', 0xede2cc, px, 11.72, -43.9, 0.44, 0.44, 13.8);
    b.box('gold', 0xdcb45c, px, 11.48, -43.9, 0.50, 0.08, 13.8);
  }
  for (const pz of [-39.6, -43.9, -48.2]) {
    b.box('cream', 0xede2cc, 0, 11.72, pz, 35.6, 0.44, 0.44);
    b.box('gold', 0xdcb45c, 0, 11.48, pz, 35.6, 0.08, 0.50);
  }
  // Ornate gilded dome rosette medallion above Chandelier (0, 11.86, -44.4)
  b.cyl('gold', 0xd8ae56, 0, 11.86, -44.4, 2.20, 2.40, 0.24, 24);
  b.torus('gold', 0xe5be64, 0, 11.72, -44.4, 2.30, 0.11, 8, 28);
  b.torus('gold', 0xcfa44a, 0, 11.72, -44.4, 1.38, 0.08, 6, 24);
  for (const px of [-12.8, -8.0, 8.0, 12.8]) {
    for (const pz of [-41.7, -46.0]) {
      b.torus('gold', 0xdab25a, px, 11.86, pz, 0.82, 0.06, 6, 16);
      b.ball('gold', 0xebca78, px, 11.86, pz, 0.26, 0.10, 0.26, 10, 6);
    }
  }

  // 5. Grand Twin Sweeping Imperial Marble Staircase & Upper Royal Mezzanine Balcony (z = -46.4..-50.8)
  const nLow = 12;
  for (let i = 0; i < nLow; i++) {
    const stepTop = 0.04 + (i + 1) * 0.20;
    const riserH = stepTop - 0.04;
    const sz = -46.45 - i * 0.19;
    const sw = 4.8 + (i === 0 ? 0.55 : i === 1 ? 0.28 : 0);
    b.box('marble', 0xf3ece0, 0, 0.04 + riserH * 0.5, sz, sw, riserH, 0.23);
    b.box('velvet', 0x7d121f, 0, stepTop + 0.008, sz, 2.9, 0.022, 0.22);
    b.box('velvet', 0x6e0e1a, 0, stepTop - 0.10, sz + 0.112, 2.9, 0.20, 0.018);
    // Rolled gilt lip with a darker return against the riser, beyond the runner.
    b.box('gold', 0xb97a30, 0, stepTop - 0.012, sz + 0.119, sw - 0.10, 0.037, 0.018);
    b.cyl('gold', 0xffdf8e, 0, stepTop + 0.013, sz + 0.121, 0.021, 0.021, sw - 0.08, 8, 0, 0, Math.PI * 0.5);
  }
  b.box('marble', 0xe8decb, 0, 1.24, -49.7, 6.6, 2.32, 2.12);
  b.box('marble', 0xf6f0e4, 0, 2.34, -49.7, 6.8, 0.24, 2.2);
  b.box('velvet', 0x7d121f, 0, 2.47, -49.7, 4.6, 0.025, 1.6);

  // Monumental Woven Royal Winter Tapestry (`royalTapestryMap`) framed inside a Sculpted Baroque Triumphal Arch Portal!
  const tapY = 6.18;
  const tapW = 4.40;
  const tapH = 6.40; // Crisp 2:3 proportion matching 512x768 royalTapestryMap!
  // Stepped antique-gold Baroque outer frame, beaded inner fillet, velvet mat & sculpted console sill apron
  b.box('gold', 0xc99c42, 0, tapY, -50.74, tapW + 0.76, tapH + 0.76, 0.14);
  b.box('gold', 0xe4be66, 0, tapY, -50.68, tapW + 0.46, tapH + 0.46, 0.14);
  b.box('velvet', 0x3b0710, 0, tapY, -50.64, tapW + 0.18, tapH + 0.18, 0.08);
  b.box('cream', 0xf2e8d6, 0, 2.74, -50.56, tapW + 1.95, 0.24, 0.34);
  b.box('gold', 0xe2ba60, 0, 2.86, -50.52, tapW + 1.85, 0.08, 0.38);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      b.ball('gold', 0xedd07e, sx * (tapW * 0.5 + 0.26), tapY + sy * (tapH * 0.5 + 0.26), -50.60, 0.20, 0.20, 0.10, 8, 6);
    }
    // Twin engaged fluted Corinthian portal columns & molded pedestals framing the Royal Tapestry arch
    const colX = sx * 2.92;
    b.box('cream', 0xede3d0, colX, 2.84, -50.52, 0.74, 0.72, 0.44);
    b.box('gold', 0xdcb45c, colX, 3.22, -50.50, 0.78, 0.09, 0.48);
    b.cyl('cream', 0xf5ecd9, colX, 5.76, -50.54, 0.24, 0.27, 5.00, 12);
    for (let fl = -2; fl <= 2; fl++) {
      const fa = fl * 0.38;
      b.cyl('gold', 0xe5be64, colX + Math.sin(fa) * 0.255, 5.76, -50.54 + Math.cos(fa) * 0.255, 0.018, 0.020, 4.78, 5);
    }
    // Carved Baroque Corinthian acanthus capital & entablature impost block
    b.cyl('gold', 0xe2ba60, colX, 8.38, -50.54, 0.34, 0.25, 0.32, 12);
    b.box('cream', 0xf4ead8, colX, 8.64, -50.50, 0.82, 0.24, 0.52);
    b.box('gold', 0xebd07a, colX, 8.79, -50.48, 0.88, 0.09, 0.56);
    // Decorative spandrel gilded scroll rosettes flanking arch haunches
    b.torus('gold', 0xe4be66, sx * 2.38, 9.92, -50.58, 0.26, 0.042, 5, 14, 0, 0, 0);
    b.ball('gold', 0xf2d482, sx * 2.38, 9.92, -50.56, 0.09, 0.09, 0.06, 6, 4);
  }
  // Monumental Multi-Stepped Baroque Semicircular Gilded Archivolt crowning the Tapestry Portal!
  const makeArchGeo = (rx, ry, tube, seg = 28) => {
    const g = new THREE.TorusGeometry(1, tube, 7, seg, Math.PI);
    g.scale(rx, ry, 0.24);
    g.translate(0, 8.76, -50.54);
    return g;
  };
  const outerMarbleArch = makeArchGeo(3.04, 1.56, 0.056, 28);
  b.addGeo('cream', outerMarbleArch, 0xf3ead8);
  outerMarbleArch.dispose();
  const midGoldArch = makeArchGeo(2.90, 1.46, 0.040, 28);
  b.addGeo('gold', midGoldArch, 0xe2ba60);
  midGoldArch.dispose();
  const innerBeadArch = makeArchGeo(2.74, 1.35, 0.024, 24);
  b.addGeo('gold', innerBeadArch, 0xf5da88);
  innerBeadArch.dispose();

  // Sculpted 3D Imperial Crown Crest & Keystone Cartouche crowning the tapestry arch apex (y = 9.6..10.42)
  b.torus('gold', 0xe6bf66, 0, tapY + tapH * 0.5 + 0.48, -50.56, 0.52, 0.075, 6, 18, 0, 0, 0, Math.PI);
  b.box('gold', 0xe2ba60, 0, tapY + tapH * 0.5 + 0.44, -50.56, 1.24, 0.20, 0.16);
  b.ball('gold', 0xf3d684, 0, tapY + tapH * 0.5 + 0.94, -50.54, 0.14, 0.16, 0.10, 8, 6);
  for (const sx of [-0.52, -0.26, 0, 0.26, 0.52]) {
    b.cyl('gold', 0xebd07a, sx, tapY + tapH * 0.5 + 0.68, -50.54, 0.03, 0.07, 0.34, 6);
  }
  const tapMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: palaceTextures.royalTapestryMap,
    bumpMap: palaceTextures.velvetCurtainBump,
    bumpScale: 0.015,
    roughness: 0.72,
    metalness: 0.12,
    emissive: new THREE.Color(0x2c100b),
    emissiveIntensity: 0.14,
  });
  const tapMesh = new THREE.Mesh(new THREE.PlaneGeometry(tapW, tapH), tapMat);
  tapMesh.position.set(0, tapY, -50.58);
  tapMesh.name = 'ballroom_tapestry';
  root.add(tapMesh);

  // Helper: Lush dark-spruce & champagne-gold ribbon Christmas garland with glowing pearls spiraling down stair rails!
  const addStairGarland = (p0, p1, nTufts, turns, swagAmp, normX, normZ) => {
    const ribPts = [];
    const nRib = Math.max(8, Math.min(12, nTufts));
    for (let i = 0; i <= nTufts; i++) {
      const f = i / nTufts;
      const gx = mix(p0[0], p1[0], f);
      const gy = mix(p0[1], p1[1], f) - Math.sin(f * Math.PI) * swagAmp;
      const gz = mix(p0[2], p1[2], f);
      const ang = f * TAU * turns;
      const spX = gx + normX * (0.04 + 0.055 * Math.cos(ang));
      const spY = gy - 0.03 + 0.045 * Math.sin(ang);
      const spZ = gz + normZ * (0.04 + 0.055 * Math.cos(ang));
      b.ballRot(
        'foliage', i % 2 === 0 ? 0x154729 : 0x205d36,
        spX, spY, spZ,
        0.22 * Math.sin(ang), f * 2.5, 0.32 * Math.cos(ang),
        0.115, 0.095, 0.145, 4, 3
      );
      if (i % 2 === 0) {
        ornaments.push({
          p: [spX + normX * 0.06, spY + 0.04, spZ + normZ * 0.06],
          r: 0.028,
          col: i % 4 === 0 ? 0xf8e7be : 0xe8bf5c,
        });
      }
      if (i % 3 === 1) {
        glowSprites.push({
          p: [spX + normX * 0.075, spY + 0.055, spZ + normZ * 0.075],
          c: [1.0, 0.86, 0.50],
          size: 0.14,
          room: 0,
          mode: 1,
        });
      }
    }
    for (let i = 0; i <= nRib; i++) {
      const f = i / nRib;
      const a = f * TAU * turns + 0.6;
      ribPts.push([
        mix(p0[0], p1[0], f) + normX * (0.085 + 0.06 * Math.cos(a)),
        mix(p0[1], p1[1], f) - Math.sin(f * Math.PI) * swagAmp + 0.05 * Math.sin(a),
        mix(p0[2], p1[2], f) + normZ * (0.085 + 0.06 * Math.cos(a)),
      ]);
    }
    b.tube('gold', 0xebd076, ribPts, 0.020, 8, 4);
  };

  // Twin Symmetrical Upper Flights & Mezzanine Balcony Wings
  const nUp = 12;
  for (const s of [-1, 1]) {
    for (let i = 0; i < nUp; i++) {
      const sy = 2.44 + (i + 0.5) * 0.197;
      const sx = s * (3.35 + i * 0.36);
      b.box('marble', 0xf6f0e4, sx, sy, -49.75, 0.42, 0.20, 2.0);
      b.box('velvet', 0x7d121f, sx, sy + 0.106, -49.75, 0.40, 0.022, 1.35);
      b.box('gold', 0xb97a30, sx - s * 0.212, sy + 0.086, -49.75, 0.018, 0.037, 1.92);
      b.cyl('gold', 0xffdf8e, sx - s * 0.214, sy + 0.112, -49.75, 0.020, 0.020, 1.94, 8, Math.PI * 0.5, 0, 0);
      b.cyl('marble', 0xf4ece0, sx, sy + 0.56, -48.82, 0.048, 0.062, 0.86, 8);
    }
    b.rod('gold', 0xdfb75e, [s * 3.15, 3.45, -48.82], [s * 7.65, 5.82, -48.82], 0.065, 0.065, 8);
    // Spiraling dark-spruce & champagne-gold ribbon Christmas garland sweeping down upper staircase balustrade!
    addStairGarland([s * 3.15, 3.42, -48.82], [s * 7.65, 5.78, -48.82], 14, 2.5, 0.08, 0, 1);

    // Carved dark-walnut sloped stringer skirtboard, gilded moldings & Baroque brackets along upper flight front fascia
    const upSlope = Math.atan2(2.364, 4.32);
    const upLen = Math.hypot(4.32, 2.364);
    b.box('wood', 0x3b1f12, s * 5.34, 3.36, -48.74, upLen + 0.24, 0.44, 0.09, 0, 0, s * upSlope);
    b.box('wood', 0x4f2b19, s * 5.34, 3.36, -48.685, upLen - 0.16, 0.26, 0.04, 0, 0, s * upSlope);
    b.rod('gold', 0xe2ba60, [s * 3.16, 2.36, -48.67], [s * 7.56, 4.74, -48.67], 0.026, 0.026, 6);
    b.rod('gold', 0xd4a64c, [s * 3.16, 1.98, -48.67], [s * 7.56, 4.36, -48.67], 0.022, 0.022, 6);
    for (let rk = 0; rk < 5; rk++) {
      const rf = (rk + 0.5) / 5;
      b.ball('gold', 0xebd07a, s * mix(3.38, 7.36, rf), mix(2.26, 4.44, rf), -48.66, 0.052, 0.052, 0.024, 6, 4);
    }

    // Carved dark-walnut sloped outer skirtboard & gilded molding along lower central staircase flank
    const loSlope = Math.atan2(2.34, 2.26);
    const loLen = Math.hypot(2.26, 2.34);
    b.box('wood', 0x3b1f12, s * 2.45, 1.24, -47.55, 0.09, 0.42, loLen + 0.12, 0, loSlope, 0);
    b.box('wood', 0x4e2a18, s * 2.50, 1.24, -47.55, 0.04, 0.24, loLen - 0.24, 0, loSlope, 0);
    b.rod('gold', 0xe2ba60, [s * 2.51, 0.34, -46.46], [s * 2.51, 2.66, -48.68], 0.024, 0.024, 6);
    b.rod('gold', 0xd2a348, [s * 2.51, 0.08, -46.52], [s * 2.51, 2.24, -48.68], 0.020, 0.020, 6);

    for (let i = 0; i < 6; i++) {
      const f = i / 5;
      b.cyl('marble', 0xf4ece0, s * 2.42, mix(0.65, 2.95, f), mix(-46.5, -48.6, f), 0.05, 0.065, 0.88, 8);
    }
    b.rod('gold', 0xdfb75e, [s * 2.42, 1.15, -46.45], [s * 2.42, 3.45, -48.68], 0.07, 0.07, 8);
    // Spiraling dark-spruce & champagne-gold ribbon Christmas garland wrapping lower grand stair balustrade!
    addStairGarland([s * 2.42, 1.24, -46.52], [s * 2.42, 3.42, -48.66], 11, 2.0, 0.04, s, 0.35);
    // Plush crimson velvet ribbon bow with gold knot at stair landing turn
    b.box('velvet', 0x9e1524, s * 2.50, 3.38, -48.70, 0.18, 0.24, 0.10);
    b.ball('gold', 0xebd07a, s * 2.52, 3.46, -48.66, 0.055, 0.055, 0.055, 5, 4);

    // Grand stepped stone newel plinth with carved walnut side panels, gilded trim & crystal globe candelabra!
    const nx = s * 2.55;
    const nz = -46.38;
    b.box('marble', 0xe6dccb, nx, 0.12, nz, 0.68, 0.18, 0.68);
    b.box('marble', 0xeee5d5, nx, 0.26, nz, 0.58, 0.12, 0.58);
    b.box('gold', 0xd8ae52, nx, 0.33, nz, 0.56, 0.035, 0.56);
    b.box('marble', 0xf3ebdc, nx, 0.80, nz, 0.46, 0.98, 0.46);
    b.box('wood', 0x422314, nx, 0.80, nz, 0.485, 0.68, 0.32);
    b.box('wood', 0x422314, nx, 0.80, nz, 0.32, 0.68, 0.485);
    b.box('gold', 0xe2ba60, nx, 0.80, nz, 0.495, 0.58, 0.24);
    b.box('gold', 0xe2ba60, nx, 0.80, nz, 0.24, 0.58, 0.495);
    b.box('marble', 0xf6efe2, nx, 1.31, nz, 0.54, 0.08, 0.54);
    b.box('gold', 0xe0b75e, nx, 1.38, nz, 0.56, 0.08, 0.56);
    b.lathe('gold', 0xdeb55c, nx, 1.41, nz, [[0.16, 0], [0.11, 0.08], [0.055, 0.28], [0.09, 0.42], [0.12, 0.48]], 10);
    // Central glowing faceted frosted-crystal globe lantern
    b.ball('glow', 0xffe9b4, nx, 2.04, nz, 0.145, 0.17, 0.145, 8, 6);
    crystals.push({ p: [nx, 2.04, nz], s: [0.185, 0.225, 0.185], rotY: s * 0.4, col: 0xfff4da });
    b.torus('gold', 0xe8c46c, nx, 1.90, nz, 0.14, 0.020, 5, 12);
    b.cyl('gold', 0xefd07e, nx, 2.28, nz, 0.008, 0.036, 0.14, 5);
    glowSprites.push({ p: [nx, 2.06, nz], c: [1.0, 0.84, 0.48], size: 0.28, room: 0, mode: 1 });
    // 4 graceful curved brass candelabra branches holding glowing frosted-crystal tulip globes!
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + Math.PI * 0.25;
      const gx = nx + Math.cos(a) * 0.26;
      const gz = nz + Math.sin(a) * 0.26;
      b.tube('gold', 0xdab254, [
        [nx, 1.72, nz],
        [nx + Math.cos(a) * 0.16, 1.66, nz + Math.sin(a) * 0.16],
        [gx, 1.84, gz],
      ], 0.015, 6, 4);
      b.cyl('gold', 0xe8c46c, gx, 1.86, gz, 0.055, 0.03, 0.035, 6);
      b.ball('glow', 0xfff0c8, gx, 1.96, gz, 0.072, 0.088, 0.072, 7, 5);
      crystals.push({ p: [gx, 1.96, gz], s: [0.086, 0.105, 0.086], rotY: a, col: 0xfff6e2 });
      glowSprites.push({ p: [gx, 2.00, gz], c: [1.0, 0.78, 0.38], size: 0.16, room: 0, mode: 0 });
    }

    // Mezzanine Balcony Wings
    b.box('marble', 0xf3eadb, s * 12.6, 4.68, -49.5, 10.3, 0.32, 2.65);
    for (const cx of [7.8, 12.4, 16.8]) {
      b.cyl('marble', 0xf2e9d8, s * cx, 2.34, -48.45, 0.24, 0.28, 4.45, 12);
      b.box('gold', 0xdcb45c, s * cx, 4.48, -48.45, 0.68, 0.18, 0.68);
      b.box('marble', 0xe5d8c2, s * cx, 0.20, -48.45, 0.68, 0.32, 0.68);
    }
    // The west organ bay projects beyond the original 2.65 m gallery.
    // Return its balustrade to the original line before the stair landing.
    if (s < 0) {
      b.box('marble', 0xf3eadb, -11.7, 4.68, -47.1975, 6.8, 0.32, 1.955);
      for (const x of [-15.03, -8.37]) {
        b.box('gold', 0xdab25a, x, 4.52, -47.28, 0.12, 0.12, 2.04);
        b.box('gold', 0xe0b860, x, 5.80, -47.28, 0.16, 0.10, 1.96);
        for (let j = 1; j < 4; j++) {
          b.cyl('marble', 0xf5ede0, x, 5.32, -48.26 + 0.49 * j, 0.045, 0.058, 0.88, 7);
        }
      }
    }
    const rails = s > 0 ? [[7.5, 17.7, -48.26]]
      : [[7.5, 8.37, -48.26], [8.37, 15.03, -46.30], [15.03, 17.7, -48.26]];
    for (const [a, end, z] of rails) {
      const mid = (a + end) / 2, count = Math.ceil((end - a) / 0.58);
      b.box('gold', 0xdab25a, s * mid, 4.52, z + 0.10, s > 0 ? 10.3 : end - a, 0.12, 0.12);
      b.box('gold', 0xe0b860, s * mid, 5.80, z, end - a, 0.10, 0.16);
      if (s > 0) {
        for (let bx = 7.9; bx <= 17.3; bx += 0.58) {
          b.cyl('marble', 0xf5ede0, bx, 5.32, z, 0.045, 0.058, 0.88, 7);
        }
      } else {
        for (let i = 0; i <= count; i++) {
          b.cyl('marble', 0xf5ede0, -mix(a, end, i / count), 5.32, z, 0.045, 0.058, 0.88, 7);
        }
      }
      if (end - a < 3) continue;
      const knots = s > 0 ? [7.9, 12.4, 16.9] : [a, mid, end];
      for (let i = 0; i < 2; i++) {
        addStairGarland([s * knots[i], 5.76, z + 0.08], [s * knots[i + 1], 5.76, z + 0.08], 10, 2, 0.24, 0, 1);
      }
      for (const bx of knots) {
        b.box('velvet', 0x9e1524, s * bx, 5.66, z + 0.14, 0.22, 0.26, 0.10);
        b.ball('gold', 0xebd07a, s * bx, 5.74, z + 0.18, 0.06, 0.06, 0.06, 5, 4);
      }
    }
  }

  // 5B. Upper Mezzanine Royal Orchestra Ensemble (y = 4.84 — Sculpted Antique Gilded Concert Harp + Cello & Violin on Stands!)
  const addConcertHarp = (hx, hy, hz, yaw) => {
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    const pt = (lx, ly, lz) => [hx + dz * lx + dx * lz, hy + ly, hz - dx * lx + dz * lz];
    // Carved mahogany-and-gold pedal box base + tiny gilded feet & brass pedals
    b.box('wood', 0x5c2f18, ...pt(0, 0.09, 0), 0.44, 0.14, 0.62, yaw);
    b.box('gold', 0xe4be64, ...pt(0, 0.17, 0), 0.48, 0.05, 0.66, yaw);
    for (const ps of [-0.14, -0.05, 0.05, 0.14]) {
      b.box('gold', 0xf0d27c, ...pt(ps, 0.04, -0.34), 0.03, 0.02, 0.10, yaw);
    }
    // Tall slender fluted antique-gold fore-pillar + ornate Baroque scrolled crown capital (rises cleanly above balustrade!)
    b.cyl('gold', 0xe5be62, ...pt(0, 1.04, 0.28), 0.036, 0.048, 1.82, 8);
    b.torus('gold', 0xf2d482, ...pt(0, 1.82, 0.28), 0.072, 0.022, 5, 12);
    b.lathe('gold', 0xefd07a, ...pt(0, 1.86, 0.28), [[0.06, 0], [0.11, 0.08], [0.08, 0.18], [0.02, 0.24]], 8);
    // Tapered spruce & gilt soundboard angling gracefully from base up to shoulder knee
    b.rod('wood', 0xa87038, pt(0, 0.18, -0.22), pt(0, 1.38, -0.58), 0.15, 0.065, 8);
    b.rod('gold', 0xe2ba60, pt(0, 0.18, -0.18), pt(0, 1.38, -0.54), 0.032, 0.026, 6);
    // Iconic S-curved gilded harmonic neck connecting crown capital back to soundboard shoulder!
    b.tube('gold', 0xebd076, [
      pt(0, 1.94, 0.28),
      pt(0, 1.96, 0.04),
      pt(0, 1.66, -0.24),
      pt(0, 1.48, -0.44),
      pt(0, 1.38, -0.58),
    ], 0.042, 10, 5);
    // 10 gleaming fine vertical harp strings spanning cleanly between harmonic neck & soundboard
    for (let i = 0; i < 10; i++) {
      const f = (i + 0.6) / 10.6;
      const sz = mix(0.20, -0.48, f);
      const topY = mix(1.90, 1.44, f) - Math.sin(f * Math.PI) * 0.12;
      const botY = mix(0.26, 1.24, f);
      b.rod('silver', i % 3 === 0 ? 0xf6de9a : 0xf4f0e4, pt(0, botY, sz), pt(0, topY, sz), 0.006, 0.006, 4);
    }
  };

  const addCelloOnStand = (cx, cy, cz, yaw) => {
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    const pt = (lx, ly, lz) => [cx + dz * lx + dx * lz, cy + ly, cz - dx * lx + dz * lz];
    // Ornate brass tripod concert stand elevating cello cleanly above balcony railing!
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + yaw;
      b.rod('gold', 0xd8ae54, [cx, cy + 0.36, cz], [cx + Math.cos(a) * 0.26, cy + 0.02, cz + Math.sin(a) * 0.26], 0.018, 0.014, 5);
    }
    b.cyl('gold', 0xe2ba60, cx, cy + 0.30, cz, 0.024, 0.028, 0.52, 6);
    b.cyl('silver', 0xe8edf4, ...pt(0, 0.56, 0), 0.010, 0.010, 0.32, 5);
    // Varnished amber-mahogany sculpted figure-8 cello body (lower bout, waist, upper bout)
    b.ballRot('wood', 0x8f3e18, ...pt(0, 0.90, 0), 0, yaw, 0, 0.24, 0.22, 0.09, 8, 6);
    b.ballRot('wood', 0x9b461c, ...pt(0, 1.22, 0), 0, yaw, 0, 0.19, 0.18, 0.085, 8, 6);
    b.box('wood', 0x853714, ...pt(0, 1.07, 0), 0.22, 0.20, 0.13, yaw);
    // Ebony fingerboard, tailpiece, maple bridge, neck & carved scroll pegbox
    b.box('iron', 0x1e1816, ...pt(0, 1.38, 0.075), 0.055, 0.58, 0.025, yaw);
    b.box('iron', 0x1e1816, ...pt(0, 0.84, 0.085), 0.058, 0.18, 0.02, yaw);
    b.box('cream', 0xe8d5b0, ...pt(0, 1.04, 0.092), 0.075, 0.028, 0.025, yaw);
    b.cyl('wood', 0x7b3516, ...pt(0, 1.58, 0.02), 0.026, 0.032, 0.36, 6);
    b.ball('wood', 0x8c3c18, ...pt(0, 1.78, 0.02), 0.042, 0.056, 0.036, 6, 4);
    b.rod('silver', 0xf2f4f8, pt(0, 0.84, 0.098), pt(0, 1.72, 0.06), 0.005, 0.005, 4);
    // Fine violin/cello bow resting diagonally across stand
    b.rod('wood', 0x6e3014, pt(-0.22, 0.62, 0.10), pt(0.26, 1.46, 0.10), 0.008, 0.008, 4);
  };

  const addViolinOnStand = (vx, vy, vz, yaw) => {
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    const pt = (lx, ly, lz) => [vx + dz * lx + dx * lz, vy + ly, vz - dx * lx + dz * lz];
    b.lathe('gold', 0xdfb85e, vx, vy, vz, [[0.18, 0], [0.14, 0.05], [0.025, 0.12], [0.018, 0.94]], 8);
    // Honey-amber violin figure-8 body elevated at y = 1.04..1.58 above balcony floor
    b.ballRot('wood', 0xa64e1e, ...pt(0, 1.08, 0.02), -0.14, yaw, 0, 0.125, 0.115, 0.045, 7, 5);
    b.ballRot('wood', 0xb25824, ...pt(0, 1.24, -0.01), -0.14, yaw, 0, 0.098, 0.095, 0.042, 7, 5);
    b.box('iron', 0x1c1614, ...pt(0, 1.34, 0.035), 0.030, 0.30, 0.014, yaw, -0.14);
    b.cyl('wood', 0x8d3f18, ...pt(0, 1.44, -0.02), 0.016, 0.018, 0.22, 5, -0.14, yaw);
    b.ball('wood', 0x9c461c, ...pt(0, 1.56, -0.035), 0.026, 0.034, 0.022, 5, 4);
    b.rod('wood', 0x6c3014, pt(-0.18, 0.96, 0.06), pt(0.22, 1.48, 0.02), 0.006, 0.006, 4);
  };

  const addMusicStand = (mx, my, mz, yaw) => {
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    const pt = (lx, ly, lz) => [mx + dz * lx + dx * lz, my + ly, mz - dx * lx + dz * lz];
    b.lathe('gold', 0xdcb45a, mx, my, mz, [[0.18, 0], [0.12, 0.06], [0.024, 0.16], [0.018, 1.08]], 8);
    b.box('gold', 0xe4be64, ...pt(0, 1.18, 0), 0.52, 0.34, 0.028, yaw, -0.42);
    b.box('glow', 0xfff7e2, ...pt(0, 1.19, 0.022), 0.44, 0.28, 0.014, yaw, -0.42);
  };

  // Right Mezzanine Orchestra (prominently framed above right marble columns in Ballroom hero view!)
  addConcertHarp(9.55, 4.84, -49.05, -0.38);
  addMusicStand(10.50, 4.84, -48.92, -0.18);
  addCelloOnStand(11.55, 4.84, -49.05, -0.28);
  addViolinOnStand(12.65, 4.84, -49.00, -0.35);
  const organRings = addRoyalOrgan(root, b, ctx);
  // The west strings sit beside the new organ bay.
  addCelloOnStand(-16.60, 4.84, -49.05, 0.32);
  addMusicStand(-15.65, 4.84, -48.92, 0.22);

  // 6. Sculpted Multi-Tiered Frosted-Silver & Champagne-Gold Indoor Christmas Trees at (±4.55, 0.04, -46.6)
  addSculptedFrostedTree(b, ornaments, glowSprites, -4.55, 0.04, -46.6, rng);
  addSculptedFrostedTree(b, ornaments, glowSprites, 4.55, 0.04, -46.6, rng);

  // 7. Showstopper Venetian Crystal & Antique-Gold 3-Tier Inverted-Bell Chandelier at (0, 7.65, -44.4)
  const chY = 7.65;
  const chZ = -44.4;
  // Refined slender gilded suspension chain + ornate sculpted crystal-and-brass central baluster stem
  b.cyl('gold', 0xd8ae52, 0, 10.50, chZ, 0.046, 0.060, 2.75, 8);
  for (let cl = 0; cl < 7; cl++) {
    b.torus('gold', 0xe4be64, 0, 9.45 + cl * 0.34, chZ, 0.082, 0.018, 4, 10, cl % 2 === 0 ? 0 : Math.PI * 0.5, 0, 0);
  }
  b.lathe('gold', 0xdab256, 0, 5.52, chZ, [
    [0.05, 0], [0.20, 0.22], [0.10, 0.56], [0.30, 0.98], [0.13, 1.60],
    [0.25, 2.16], [0.11, 2.66], [0.22, 3.22], [0.10, 3.74],
  ], 10);
  // Central multi-faceted crystal baluster globes along spine
  crystals.push({ p: [0, 6.26, chZ], s: [0.22, 0.26, 0.22], rotY: 0.4, col: 0xf4f8ff });
  crystals.push({ p: [0, 7.36, chZ], s: [0.19, 0.22, 0.19], rotY: 0.8, col: 0xf4f8ff });

  // Upper royal crystal crown ring (y = 9.25) feeding cascading crystal chains down to upper tier
  b.torus('gold', 0xe2ba60, 0, 9.25, chZ, 0.64, 0.036, 5, 16);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    for (let k = 1; k <= 4; k++) {
      const f = k / 5;
      const rr = mix(0.64, 1.04, f);
      const yy = mix(9.25, chY + 0.78, f) - Math.sin(f * Math.PI) * 0.14;
      crystals.push({ p: [Math.cos(a) * rr, yy, chZ + Math.sin(a) * rr], s: [0.048, 0.078, 0.048], rotY: a, col: 0xf5f9ff });
    }
  }

  const tiers = [
    { r: 2.50, y: chY - 1.12, nArms: 12, nDrops: 36 },
    { r: 1.76, y: chY - 0.16, nArms: 8,  nDrops: 26 },
    { r: 1.04, y: chY + 0.78, nArms: 4,  nDrops: 18 },
  ];
  tiers.forEach((tier, ti) => {
    // Slimmed ~20% filigree antique-gold hoops so crystal cascades dominate the silhouette!
    b.torus('gold', 0xdab254, 0, tier.y, chZ, tier.r, 0.054, 6, 22);
    b.torus('gold', 0xe6c068, 0, tier.y + 0.072, chZ, tier.r * 0.968, 0.022, 5, 20);
    b.torus('gold', 0xcca248, 0, tier.y - 0.060, chZ, tier.r * 0.982, 0.017, 4, 18);

    // Ornate slender curved brass S-scroll arms + faceted crystal bobeches + 24 jewel-like flickering candles!
    for (let i = 0; i < tier.nArms; i++) {
      const a = (i / tier.nArms) * TAU + ti * 0.25;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      b.tube('gold', 0xd6ab4e, [
        [ca * 0.16, tier.y + 0.42, chZ + sa * 0.16],
        [ca * tier.r * 0.42, tier.y - 0.22, chZ + sa * tier.r * 0.42],
        [ca * tier.r * 0.78, tier.y - 0.13, chZ + sa * tier.r * 0.78],
        [ca * (tier.r + 0.04), tier.y + 0.02, chZ + sa * (tier.r + 0.04)],
        [ca * (tier.r + 0.13), tier.y + 0.12, chZ + sa * (tier.r + 0.13)],
      ], 0.022, 8, 4);

      const cx = ca * (tier.r + 0.14);
      const cz = chZ + sa * (tier.r + 0.14);
      crystals.push({ p: [cx, tier.y + 0.08, cz], s: [0.105, 0.036, 0.105], rotY: a, col: 0xf4f8ff });
      b.cyl('gold', 0xe2bc66, cx, tier.y + 0.11, cz, 0.068, 0.038, 0.048, 6);
      b.cyl('cream', 0xfff3d8, cx, tier.y + 0.26, cz, 0.024, 0.026, 0.28, 6);
      glowSprites.push({ p: [cx, tier.y + 0.45, cz], c: [1.0, 0.75, 0.32], size: 0.21, room: 0, mode: 0 });
    }

    // Lush multi-faceted hanging Venetian crystal teardrops & draped crystal bead swags!
    for (let j = 0; j < tier.nDrops; j++) {
      const a = (j / tier.nDrops) * TAU;
      const aNext = ((j + 1) / tier.nDrops) * TAU;
      const isLong = j % 2 === 0;
      crystals.push({
        p: [Math.cos(a) * tier.r, tier.y - (isLong ? 0.36 : 0.23), chZ + Math.sin(a) * tier.r],
        s: isLong ? [0.072, 0.225, 0.072] : [0.056, 0.155, 0.056],
        rotY: a,
        col: isLong ? 0xfff6e2 : 0xe8f3ff,
      });

      // Draped horizontal swag of crystal beads looping around rim (every 2nd span)
      if (j % 2 === 0) {
        const aEnd = ((j + 2) / tier.nDrops) * TAU;
        for (let k = 1; k <= 3; k++) {
          const f = k / 4;
          const am = mix(a, aEnd, f);
          const sag = Math.sin(f * Math.PI) * 0.24;
          crystals.push({
            p: [Math.cos(am) * (tier.r * 0.96), tier.y - 0.08 - sag, chZ + Math.sin(am) * (tier.r * 0.96)],
            s: [0.044, 0.066, 0.044],
            rotY: am,
            col: 0xf6f9ff,
          });
        }
      }

      // Draped inter-tier Venetian crystal bead swags cascading between rings
      if (ti < 2 && j % 2 === 0) {
        const upR = tiers[ti + 1].r;
        const upY = tiers[ti + 1].y;
        const aMid = (a + aNext) * 0.5;
        for (let k = 1; k <= 4; k++) {
          const f = k / 5;
          const mr = mix(tier.r, upR, f);
          const my = mix(tier.y, upY, f) - Math.sin(f * Math.PI) * 0.22;
          crystals.push({
            p: [Math.cos(aMid) * mr, my, chZ + Math.sin(aMid) * mr],
            s: [0.048, 0.082, 0.048],
            rotY: aMid,
            col: 0xedf5ff,
          });
        }
      }

      if (j % 6 === 0) {
        glowSprites.push({
          p: [Math.cos(a) * tier.r, tier.y - 0.28, chZ + Math.sin(a) * tier.r],
          c: [1.0, 0.88, 0.62],
          size: 0.13,
          room: 0,
          mode: 1,
        });
      }
    }
  });

  // Three-Tier Tapered Inverted-Bell Faceted Crystal Curtain Basket + Grand Teardrop Pendant Finial!
  const basketTiers = [
    { r0: 2.38, y0: chY - 1.18, r1: 1.66, y1: chY - 1.78, nStrands: 24, nBeads: 4, sBead: [0.056, 0.115, 0.056] },
    { r0: 1.66, y0: chY - 1.78, r1: 0.96, y1: chY - 2.26, nStrands: 18, nBeads: 4, sBead: [0.052, 0.108, 0.052] },
    { r0: 0.96, y0: chY - 2.26, r1: 0.28, y1: chY - 2.62, nStrands: 12, nBeads: 3, sBead: [0.048, 0.098, 0.048] },
  ];
  b.torus('gold', 0xe2bc62, 0, chY - 1.78, chZ, 1.66, 0.024, 5, 20);
  b.torus('gold', 0xe4be64, 0, chY - 2.26, chZ, 0.96, 0.020, 5, 18);
  basketTiers.forEach((bt, bi) => {
    for (let i = 0; i < bt.nStrands; i++) {
      const a = (i / bt.nStrands) * TAU + bi * 0.16;
      const ca = Math.cos(a), sa = Math.sin(a);
      for (let k = 1; k <= bt.nBeads; k++) {
        const f = k / (bt.nBeads + 0.35);
        const rr = mix(bt.r0, bt.r1, f);
        const yy = mix(bt.y0, bt.y1, f) - Math.sin(f * Math.PI) * 0.10;
        crystals.push({
          p: [ca * rr, yy, chZ + sa * rr],
          s: bt.sBead,
          rotY: a + k * 0.35,
          col: (i + k) % 2 === 0 ? 0xfbf5e6 : 0xe7f2ff,
        });
      }
      // Alternating lower tier fringe prism drops hanging cleanly beneath each basket collector ring
      if (i % 2 === 0 && bi < 2) {
        crystals.push({
          p: [ca * bt.r1, bt.y1 - 0.18, chZ + sa * bt.r1],
          s: [0.054, 0.155, 0.054],
          rotY: a,
          col: 0xfff4dc,
        });
      }
    }
  });
  // Sculpted gilded calyx collar + luminous full-bodied grand faceted crystal teardrop pendant finial!
  b.lathe('gold', 0xe8c46a, 0, chY - 2.74, chZ, [[0.06, 0], [0.22, 0.10], [0.28, 0.16], [0.16, 0.22]], 10);
  crystals.push({ p: [0, chY - 2.94, chZ], s: [0.32, 0.50, 0.32], rotY: 0.25, col: 0xfff8ea });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU;
    crystals.push({
      p: [Math.cos(a) * 0.24, chY - 2.76, chZ + Math.sin(a) * 0.24],
      s: [0.068, 0.19, 0.068],
      rotY: a,
      col: 0xedf5ff,
    });
  }
  glowSprites.push({ p: [0, chY - 2.94, chZ], c: [1.0, 0.90, 0.66], size: 0.24, room: 0, mode: 1 });

  // Ultra-subtle Descending Volumetric Golden Chandelier Light Mist Shafts (kept cleanly below chandelier hoop so Tapestry Crown shines crisp!)
  volGlow.addCone(1.15, 3.6, 5.2, [1.0, 0.84, 0.50], 0, 0.068, 1.3, 0, 3.05, chZ);
  volGlow.addCone(2.15, 5.4, 5.4, [1.0, 0.78, 0.42], 0, 0.048, 4.7, 0, 2.95, chZ);

  addHitBox(root, pickables, { room: 'ballroom', kind: 'chandelier' }, 0, chY, chZ, 5.4, 4.2, 5.4);

  // 8. Carved White Marble Royal Fireplace on West Wall (x = -17.25, z = -43.0, facing +X)
  const fx = -17.25;
  const fz = -43.0;
  b.box('marble', 0xf3ecdf, fx + 0.42, 0.12, fz, 1.38, 0.16, 4.45);
  b.box('marble', 0xf7f2e8, fx + 0.18, 1.32, fz - 1.48, 0.96, 2.28, 0.74);
  b.box('marble', 0xf7f2e8, fx + 0.18, 1.32, fz + 1.48, 0.96, 2.28, 0.74);
  // Sculpted fluted marble jamb pilasters & carved corbels
  for (const s of [-1, 1]) {
    b.cyl('marble', 0xfbf7ef, fx + 0.66, 1.32, fz + s * 1.48, 0.16, 0.18, 2.15, 10);
    b.box('gold', 0xe2ba62, fx + 0.68, 2.38, fz + s * 1.48, 0.34, 0.24, 0.42);
  }
  b.box('marble', 0xf7f2e8, fx + 0.18, 2.38, fz, 1.04, 0.58, 3.88);
  b.box('marble', 0xfbf7ef, fx + 0.36, 2.74, fz, 1.28, 0.18, 4.30);
  b.box('gold', 0xe2ba62, fx + 0.73, 2.38, fz, 0.08, 0.14, 3.65);
  b.ball('gold', 0xebd07a, fx + 0.76, 2.38, fz, 0.10, 0.24, 0.32, 8, 6);
  // Cast-iron firebox, stacked logs, ember bed, brass fender rail & andirons
  b.box('iron', 0x1a1718, fx - 0.18, 1.15, fz, 0.45, 2.0, 2.25);
  b.cyl('wood', 0x452414, fx + 0.14, 0.34, fz, 0.13, 0.14, 1.45, 8, Math.PI * 0.5, 0.18, 0);
  b.cyl('wood', 0x361b0e, fx + 0.24, 0.44, fz + 0.10, 0.11, 0.12, 1.22, 8, Math.PI * 0.5, -0.22, 0.1);
  b.ball('glow', 0xff6218, fx + 0.18, 0.26, fz, 0.32, 0.14, 0.72, 8, 5);
  b.rod('gold', 0xdcb052, [fx + 0.64, 0.26, fz - 1.15], [fx + 0.64, 0.26, fz + 1.15], 0.025, 0.025, 6);
  for (const s of [-1, 1]) {
    b.cyl('gold', 0xdcb052, fx + 0.46, 0.48, fz + s * 0.85, 0.04, 0.06, 0.58, 8);
    b.ball('gold', 0xe6be64, fx + 0.46, 0.82, fz + s * 0.85, 0.11, 0.13, 0.11, 8, 6);
  }
  const ballFire = { w: 1.72, h: 1.58, x: fx + 0.24, z: fz, yaw: Math.PI * 0.5 };
  // Subtle warm hearth floor bounce glow in Ballroom
  volGlow.addPool(3.8, 3.8, [1.0, 0.58, 0.22], 0, 0.18, 2.1, fx + 1.8, 0.08, fz);

  // Lush sculpted spruce-bough mantelpiece garland + velvet ribbons + twin candelabras
  for (let i = 0; i < 15; i++) {
    const u = i / 14;
    const gz = mix(fz - 1.98, fz + 1.98, u);
    const dip = Math.sin(u * Math.PI * 3) * 0.10;
    b.ballRot('foliage', i % 2 === 0 ? 0x1a4d2c : 0x26623a, fx + 0.88, 2.74 - Math.abs(dip), gz, 0.2, 0, (i % 2 ? 0.3 : -0.3), 0.14, 0.12, 0.26, 6, 4);
    if (i % 3 === 1) {
      ornaments.push({ p: [fx + 0.99, 2.71 - Math.abs(dip), gz], r: 0.052, col: i % 2 === 0 ? 0xe6ba58 : 0xc72230 });
    }
    if (i === 0 || i === 7 || i === 14) {
      b.box('velvet', 0x9e1524, fx + 0.97, 2.66, gz, 0.08, 0.24, 0.16);
      b.ball('gold', 0xe6be62, fx + 1.01, 2.74, gz, 0.06, 0.06, 0.06, 6, 4);
    }
  }
  addCandelabra(b, glowSprites, fx + 0.45, 2.83, fz - 1.55, 0.92, 0);
  addCandelabra(b, glowSprites, fx + 0.45, 2.83, fz + 1.55, 0.92, 0);

  // Monumental Arched Baroque Gilded Overmantel Mirror above Ballroom Fireplace (with twin frame candles!)
  addArchedMirror(b, mirrorCol, glowSprites, fx - 0.14, 5.25, fz, 2.85, 4.45, Math.PI * 0.5, 0);

  // Bake all Ballroom arched gilt mirrors in 1 draw call (Luminous Antique-Silvered Versailles Glass — candlelit bokeh + beveled diamond lattice!)
  const mirrorMat = createMirrorMaterial(ctx.mirrorTex);
  mirrorCol.bake(root, mirrorMat, 'ballroom_mirrors');

  addHitBox(root, pickables, { room: 'ballroom', kind: 'hearth' }, fx + 0.3, 1.5, fz, 2.0, 3.0, 4.2);

  // West salon plush velvet settees flanking the fireplace sightline
  addVelvetSettee(b, -12.8, 0.04, -45.6, -Math.PI * 0.72, 0x7d1422, 2.2);
  addVelvetSettee(b, -12.8, 0.04, -40.2, -Math.PI * 0.28, 0x7d1422, 2.2);

  // 9. Gleaming White-and-Gold Concert Grand Piano at (6.3, 0.04, -44.0) with Internal Brass Harp & Strings!
  const px = 6.3;
  const pz = -44.0;
  const pYaw = 3.42;
  const pGroup = new THREE.Group();
  pGroup.position.set(px, 0.04, pz);
  pGroup.rotation.y = pYaw;
  pGroup.updateMatrix();
  const pushPiano = (bucket, geo, color, lx, ly, lz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(lx, ly, lz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz)
    );
    m.premultiply(pGroup.matrix);
    const wp = new THREE.Vector3();
    const wq = new THREE.Quaternion();
    const ws = new THREE.Vector3();
    m.decompose(wp, wq, ws);
    const we = new THREE.Euler().setFromQuaternion(wq);
    b.addGeo(bucket, geo, color, wp.x, wp.y, wp.z, we.x, we.y, we.z, ws.x, ws.y, ws.z);
  };

  const pShape = new THREE.Shape();
  pShape.moveTo(-0.82, -0.78);
  pShape.lineTo(0.82, -0.78);
  pShape.lineTo(0.82, 0.22);
  pShape.bezierCurveTo(0.82, 0.78, 0.28, 0.72, 0.24, 1.28);
  pShape.bezierCurveTo(0.20, 1.72, -0.82, 1.75, -0.82, 1.12);
  pShape.closePath();

  // Lacquered ivory-white grand rim with gilded trim band
  const bodyGeo = new THREE.ExtrudeGeometry(pShape, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2 });
  bodyGeo.rotateX(Math.PI * 0.5);
  pushPiano('marble', bodyGeo, 0xfcf8f0, 0, 1.08, 0);
  // Gilded exterior belt-line molding around piano case
  const trimGeo = new THREE.ExtrudeGeometry(pShape, { depth: 0.045, bevelEnabled: false });
  trimGeo.rotateX(Math.PI * 0.5);
  pushPiano('gold', trimGeo, 0xe4bc60, 0, 0.90, 0, 0, 0, 0, 1.02, 1, 1.02);

  // Recessed warm spruce soundboard + gleaming internal gilded cast-iron harp frame & strings!
  const sbGeo = new THREE.ExtrudeGeometry(pShape, { depth: 0.03, bevelEnabled: false });
  sbGeo.rotateX(Math.PI * 0.5);
  pushPiano('wood', sbGeo, 0x9b6a36, 0, 1.095, 0, 0, 0, 0, 0.90, 1, 0.90);
  const harpGeo = new THREE.ExtrudeGeometry(pShape, { depth: 0.045, bevelEnabled: false });
  harpGeo.rotateX(Math.PI * 0.5);
  pushPiano('gold', harpGeo, 0xe8c468, 0, 1.11, 0, 0, 0, 0, 0.86, 1, 0.86);

  // Diagonal gilded cast-iron harp struts, acoustic soundholes & 14 gleaming bronze/gold piano strings!
  const box1 = new THREE.BoxGeometry(1, 1, 1);
  const cyl1 = new THREE.CylinderGeometry(1, 1, 1, 6);
  pushPiano('gold', box1, 0xdfb85a, -0.18, 1.135, 0.30, 0, 0.22, 0, 0.08, 0.035, 1.85);
  pushPiano('gold', box1, 0xdfb85a, 0.28, 1.135, 0.14, 0, -0.18, 0, 0.07, 0.035, 1.35);
  pushPiano('velvet', box1, 0x8c1424, 0, 1.132, -0.56, 0, 0, 0, 1.36, 0.025, 0.08); // Crimson felt damper strip
  for (let s = 0; s < 14; s++) {
    const f = s / 13;
    const sx = mix(-0.66, 0.66, f);
    const sLen = mix(1.96, 0.74, f);
    pushPiano('silver', cyl1, s < 5 ? 0xd99e4c : 0xeaeef4, sx, 1.136, -0.52 + sLen * 0.5, Math.PI * 0.5, 0, 0, 0.008, sLen, 0.008);
  }

  // Open angled piano lid (warm luminous ivory top & underside!)
  const lidGeo = new THREE.ExtrudeGeometry(pShape, { depth: 0.044, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1 });
  lidGeo.rotateX(Math.PI * 0.5);
  lidGeo.translate(0.80, 0.044, 0);
  pushPiano('marble', lidGeo, 0xfdf9ef, -0.80, 1.10, 0, 0, 0, 0.54, 1, 1, 1);
  bodyGeo.dispose(); trimGeo.dispose(); sbGeo.dispose(); harpGeo.dispose(); lidGeo.dispose();

  // Brass lid prop stick + fluted tapered legs with brass casters + pedal lyre
  pushPiano('gold', cyl1, 0xe6be62, 0.44, 1.42, 0.08, 0, 0, 0.16, 0.018, 0.76, 0.018);
  const legGeo = new THREE.CylinderGeometry(0.068, 0.042, 0.72, 10);
  for (const [lx, lz] of [[-0.66, -0.58], [0.66, -0.58], [-0.32, 1.28]]) {
    pushPiano('marble', legGeo, 0xf6f0e4, lx, 0.36, lz);
    pushPiano('gold', cyl1, 0xe0b75c, lx, 0.05, lz, 0, 0, 0, 0.046, 0.08, 0.046);
  }
  legGeo.dispose();
  pushPiano('gold', box1, 0xdfb75e, 0, 0.36, -0.34, 0, 0, 0, 0.28, 0.62, 0.06);
  pushPiano('gold', box1, 0xeac56e, 0, 0.09, -0.38, 0, 0, 0, 0.30, 0.04, 0.16);

  // Crisp ivory white keys, ebony sharps & softly glowing sheet music stand
  pushPiano('marble', box1, 0xfbf7ef, 0, 0.80, -0.88, 0, 0, 0, 1.56, 0.12, 0.32);
  pushPiano('cream', box1, 0xfffdf6, 0, 0.87, -0.92, 0, 0, 0, 1.44, 0.036, 0.22);
  for (let k = -9; k <= 9; k++) {
    if ((k + 12) % 7 === 0 || (k + 12) % 7 === 3) continue;
    pushPiano('iron', box1, 0x18161a, k * 0.072, 0.896, -0.87, 0, 0, 0, 0.034, 0.032, 0.13);
  }
  pushPiano('gold', box1, 0xdcb358, 0, 1.24, -0.52, -0.28, 0, 0, 0.90, 0.32, 0.03);
  pushPiano('glow', box1, 0xfff7e2, 0, 1.26, -0.54, -0.28, 0, 0, 0.56, 0.30, 0.02);
  // Subtle music stave lines on sheet music
  for (const sy of [-0.07, 0.0, 0.07]) {
    pushPiano('iron', box1, 0x3b2d22, 0, 1.26 + sy, -0.555, -0.28, 0, 0, 0.44, 0.012, 0.008);
  }
  // Tufted ivory-velvet Piano Bench
  pushPiano('velvet', box1, 0xf6eedf, 0, 0.56, -1.42, 0, 0, 0, 0.98, 0.12, 0.46);
  pushPiano('gold', box1, 0xdab258, 0, 0.49, -1.42, 0, 0, 0, 1.00, 0.05, 0.48);
  for (const sx of [-0.42, 0.42]) {
    for (const sz of [-1.24, -1.60]) {
      pushPiano('marble', box1, 0xf6efe2, sx, 0.25, sz, 0, 0, 0, 0.07, 0.48, 0.07);
    }
  }
  box1.dispose();
  cyl1.dispose();
  addHitBox(root, pickables, { room: 'ballroom', kind: 'piano' }, px, 1.0, pz, 2.8, 2.2, 3.2, pYaw);

  // 10. Festive Royal Banquet Table on East Side (x = 12.2, z = -46.0)
  const bx = 12.2;
  const bz = -46.0;
  b.box('velvet', 0xf7f0e2, bx, 0.45, bz, 3.8, 0.82, 1.45);
  b.box('velvet', 0x841422, bx, 0.875, bz, 3.86, 0.03, 0.46);
  b.box('gold', 0xe2ba62, bx, 0.885, bz - 0.24, 3.86, 0.02, 0.04);
  b.box('gold', 0xe2ba62, bx, 0.885, bz + 0.24, 3.86, 0.02, 0.04);
  addCandelabra(b, glowSprites, bx - 1.15, 0.89, bz, 0.82, 0);
  addCandelabra(b, glowSprites, bx + 1.15, 0.89, bz, 0.82, 0);
  b.lathe('gold', 0xebd080, bx, 0.89, bz, [[0.14, 0], [0.06, 0.10], [0.24, 0.28], [0.22, 0.36]], 12);
  for (let i = -3; i <= 3; i++) {
    const cx = bx + i * 0.48;
    b.ball('foliage', 0x245934, cx, 0.94, bz, 0.14, 0.09, 0.18, 6, 4);
    for (const s of [-1, 1]) {
      b.cyl('marble', 0xfbf7ee, cx, 0.90, bz + s * 0.46, 0.15, 0.14, 0.022, 10);
      b.torus('gold', 0xe0b85c, cx, 0.915, bz + s * 0.46, 0.14, 0.012, 4, 12);
      crystals.push({ p: [cx + 0.16, 1.02, bz + s * 0.38], s: [0.046, 0.105, 0.046], rotY: 0, col: 0xf4faff });
    }
  }
  for (const cx of [bx - 1.1, bx, bx + 1.1]) {
    for (const s of [-1, 1]) {
      const chZ = bz + s * 0.98;
      for (const lx of [-0.18, 0.18]) {
        for (const lz of [-0.18, 0.18]) {
          b.cyl('gold', 0xd6ad54, cx + lx, 0.26, chZ + lz, 0.024, 0.018, 0.44, 6);
        }
      }
      b.box('velvet', 0x831524, cx, 0.49, chZ, 0.44, 0.09, 0.44);
      b.cyl('gold', 0xdcb45c, cx, 0.88, chZ + s * 0.20, 0.22, 0.22, 0.05, 12, Math.PI * 0.5, 0, 0);
      b.cyl('velvet', 0x831524, cx, 0.88, chZ + s * 0.20, 0.18, 0.18, 0.06, 10, Math.PI * 0.5, 0, 0);
    }
  }

  return {
    ballFire,
    organRings,
    ballroomMats: { floorMat, runnerMat, damaskMat, velvetDrapeMat, ceilMat, tapMat },
  };
}

// ---------------------------------------------------------------- ROOM 2: ROYAL CRYSTAL ORANGERIE (CONSERVATORY)
function buildConservatory(root, b, ctx) {
  const { crystals, ornaments, glowSprites, pickables, rng, palaceTextures } = ctx;
  // Envelope: x in [-44.2, -30.8], y in [0.02, 9.2], z in [-11.2, +7.2]
  // East Entrance Archway at (-30.0, 0, -2.0): keep z in [-4.2, +0.2] 100% OPEN!

  // 1. Venetian Cream & Sage-Marble Octagonal Mosaic Floor (Fast Glossy MeshStandardMaterial!)
  const floorGeo = new THREE.PlaneGeometry(13.2, 18.2);
  scaleGeoUV(floorGeo, 4.4, 6.0);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: palaceTextures.orangerieFloorMap,
    roughnessMap: palaceTextures.orangerieFloorRough,
    roughness: 0.92, // Driven by orangerieFloorRough (~0.23-0.35 vs grout 0.86)
    metalness: 0.06,
    envMapIntensity: 0.58,
    emissive: new THREE.Color(0x0f1a1c),
    emissiveIntensity: 0.03,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI * 0.5;
  floor.position.set(-37.5, 0.04, -2.0);
  floor.name = 'conservatory_floor';
  root.add(floor);

  // 2. Low Carved Limestone Perimeter Curb & Delicate Cream-and-Gold Wrought-Iron Vaulted Ribs
  b.box('cream', 0xece4d4, -44.0, 0.38, -2.0, 0.22, 0.68, 18.0);
  b.box('cream', 0xece4d4, -37.5, 0.38, -11.0, 13.0, 0.68, 0.22);
  b.box('cream', 0xece4d4, -37.5, 0.38, 7.0, 13.0, 0.68, 0.22);
  b.box('cream', 0xece4d4, -31.0, 0.38, -7.7, 0.22, 0.68, 6.6);
  b.box('cream', 0xece4d4, -31.0, 0.38, 3.7, 0.22, 0.68, 6.6);
  b.box('gold', 0xd8b25e, -43.96, 0.74, -2.0, 0.26, 0.06, 18.0);
  b.box('gold', 0xd8b25e, -37.5, 0.74, -10.96, 13.0, 0.06, 0.26);
  b.box('gold', 0xd8b25e, -37.5, 0.74, 6.96, 13.0, 0.06, 0.26);

  // Helper: Climbing Winter Rose & Dark-Emerald Ivy Trellis spiraling up interior conservatory iron columns!
  const addColumnRoseVine = (cx, cz, colIdx) => {
    const vinePts = [];
    const nPts = 12;
    const turns = 1.65;
    const phase = colIdx * 1.15;
    for (let i = 0; i <= nPts; i++) {
      const f = i / nPts;
      const a = f * TAU * turns + phase;
      const rad = 0.145 + 0.015 * Math.sin(f * Math.PI * 3);
      const vx = cx + Math.cos(a) * rad;
      const vy = mix(0.76, 4.60, f);
      const vz = cz + Math.sin(a) * rad;
      vinePts.push([vx, vy, vz]);
      // Sculpted dark-emerald ivy leaf sprays alternating along spiral
      if (i > 0 && i < nPts) {
        const lx = cx + Math.cos(a) * (rad + 0.045);
        const lz = cz + Math.sin(a) * (rad + 0.045);
        b.ballRot('foliage', i % 2 === 0 ? 0x164d2d : 0x22643d, lx, vy, lz, 0.2, -a, 0.35, 0.095, 0.028, 0.068, 4, 2);
        b.ballRot('foliage', 0x2c7249, lx, vy + 0.04, lz, -0.15, -a + 0.5, -0.25, 0.078, 0.024, 0.056, 4, 2);
      }
      // Blooming ivory & blush winter roses nestled along the trellis spiral!
      if (i === 2 || i === 5 || i === 8 || i === 10) {
        const rx = cx + Math.cos(a + 0.25) * (rad + 0.055);
        const rz = cz + Math.sin(a + 0.25) * (rad + 0.055);
        const roseCol = (i + colIdx) % 2 === 0 ? 0xfff6ee : 0xf6c6d4;
        for (let p = 0; p < 4; p++) {
          const pa = (p / 4) * TAU + a;
          b.ballRot('foliage', roseCol, rx + Math.cos(pa) * 0.036, vy + 0.01, rz + Math.sin(pa) * 0.036, 0, -pa, 0.35, 0.048, 0.022, 0.038, 4, 2);
        }
        b.ball('foliage', 0xfffaf4, rx, vy + 0.024, rz, 0.032, 0.028, 0.032, 4, 2);
        b.ball('gold', 0xf0c964, rx, vy + 0.034, rz, 0.015, 0.015, 0.015, 4, 2);
        if (i === 5 || i === 10) {
          glowSprites.push({ p: [rx, vy + 0.06, rz], c: [1.0, 0.88, 0.56], size: 0.14, room: 1, mode: 1 });
        }
      }
    }
    b.tube('foliage', 0x15492a, vinePts, 0.016, 10, 3);
  };

  const archZs = [-10.7, -6.35, -2.0, 2.35, 6.7];
  archZs.forEach((az, ai) => {
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI;
      const ax = -37.5 - Math.cos(a) * 6.35;
      const ay = 4.65 + Math.sin(a) * 4.25;
      pts.push([ax, ay, az]);
    }
    b.tube('cream', 0xefe8da, pts, 0.092, 16, 6);
    const inPts = pts.map(([x, y, z]) => [mix(-37.5, x, 0.94), y - 0.24, z]);
    b.tube('gold', 0xdcb45c, inPts, 0.036, 14, 5);
    b.cyl('cream', 0xefe8da, -43.85, 2.7, az, 0.11, 0.13, 4.0, 8);
    b.cyl('gold', 0xdcb45c, -43.85, 4.68, az, 0.16, 0.12, 0.16, 8);
    addColumnRoseVine(-43.85, az, ai);
    if (Math.abs(az + 2.0) > 1.0) {
      b.cyl('cream', 0xefe8da, -31.15, 2.7, az, 0.11, 0.13, 4.0, 8);
      b.cyl('gold', 0xdcb45c, -31.15, 4.68, az, 0.16, 0.12, 0.16, 8);
      addColumnRoseVine(-31.15, az, ai + 5);
    }
  });
  b.rod('cream', 0xefe8da, [-37.5, 8.90, -10.8], [-37.5, 8.90, 6.8], 0.09, 0.09, 8);
  b.rod('gold', 0xdfb860, [-37.5, 8.66, -10.8], [-37.5, 8.66, 6.8], 0.04, 0.04, 6);
  for (const s of [-1, 1]) {
    b.rod('cream', 0xefe8da, [-37.5 + s * 4.45, 7.62, -10.8], [-37.5 + s * 4.45, 7.62, 6.8], 0.06, 0.06, 6);
  }

  // 3. Museum-Grade Carved Marble & Crystal Lotus Starlight Fountain at (-37.5, 0.04, -2.0)
  const fx = -37.5;
  const fz = -2.0;
  // Stepped octagonal carved marble outer basin + gilded scroll coping + decorative corner acanthus bosses
  b.cyl('marble', 0xeee7da, fx, 0.10, fz, 2.18, 2.28, 0.12, 8);
  b.lathe('marble', 0xf6f0e4, fx, 0.16, fz, [
    [1.92, 0], [1.96, 0.36], [2.10, 0.48], [2.04, 0.57], [1.80, 0.57], [1.76, 0.14], [0.05, 0.12],
  ], 16);
  b.torus('gold', 0xe2ba60, fx, 0.69, fz, 1.96, 0.048, 6, 28);
  // Sculpted fluted central marble pedestal & scalloped tiered overflow bowls
  b.lathe('marble', 0xf9f4eb, fx, 0.24, fz, [
    [0.56, 0], [0.44, 0.24], [0.28, 0.62], [0.38, 1.08],
    [0.98, 1.38], [0.94, 1.48], [0.90, 1.48], [0.86, 1.34], [0.24, 1.32], [0.19, 1.84],
    [0.60, 2.14], [0.56, 2.24], [0.53, 2.24], [0.49, 2.11], [0.16, 2.10], [0.14, 2.66], [0.22, 2.74],
  ], 18);
  b.torus('gold', 0xe6bf66, fx, 1.70, fz, 0.96, 0.032, 6, 22);
  b.torus('gold', 0xe6bf66, fx, 2.46, fz, 0.58, 0.026, 6, 18);
  // Ornate golden lotus calyx collar cradling the crystal lotus crown!
  b.torus('gold', 0xe8c46c, fx, 2.94, fz, 0.24, 0.032, 6, 16);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // Decorative fluted scroll ribs around central pedestal & golden spouts on bowl rims
    b.tube('gold', 0xdfb85e, [
      [fx + ca * 0.44, 0.42, fz + sa * 0.44],
      [fx + ca * 0.34, 0.84, fz + sa * 0.34],
      [fx + ca * 0.42, 1.24, fz + sa * 0.42],
    ], 0.022, 6, 5);
    b.ball('gold', 0xe6c066, fx + ca * 0.96, 1.70, fz + sa * 0.96, 0.048, 0.042, 0.048, 6, 4);
    b.ball('gold', 0xe6c066, fx + ca * 0.58, 2.46, fz + sa * 0.58, 0.038, 0.034, 0.038, 6, 4);
    // Gilded lotus calyx sepals below crystal lotus
    b.ballRot('gold', 0xe6c068, fx + ca * 0.22, 2.98, fz + sa * 0.22, 0, -a, 0.55, 0.14, 0.025, 0.065, 5, 4);
  }

  // Shimmering Concentric-Ripple GLSL Water Pool (main basin + 2 upper tiers)
  const waterUniforms = { uTime: { value: 0 }, uPulse: { value: 0 } };
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    depthWrite: false,
  });
  const poolGeos = [];
  const addPoolDisc = (r, py) => {
    const g = new THREE.CircleGeometry(r, 32);
    g.rotateX(-Math.PI * 0.5);
    g.translate(fx, py, fz);
    poolGeos.push(g);
  };
  addPoolDisc(1.84, 0.61);
  addPoolDisc(0.88, 1.66);
  addPoolDisc(0.51, 2.43);
  const waterPool = new THREE.Mesh(mergeGeometries(poolGeos, false), waterMat);
  poolGeos.forEach((g) => g.dispose());
  waterPool.name = 'conservatory_water';
  root.add(waterPool);

  // 3B. Six Glowing Floating Ivory-and-Gold Crystal Water-Lily Candle Lanterns drifting smoothly on slow circular ripples (1 InstancedMesh!)
  const lotusParts = [];
  const pushLotusPart = (raw, hex) => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (raw !== g) raw.dispose();
    if (g.attributes.uv) g.deleteAttribute('uv');
    g.computeVertexNormals();
    const n = g.attributes.position.count;
    const cols = new Float32Array(n * 3);
    const c = new THREE.Color(hex);
    for (let i = 0; i < n; i++) {
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    lotusParts.push(g);
  };
  // Gilded floating calyx saucer base
  const lSaucer = new THREE.CylinderGeometry(0.155, 0.125, 0.022, 10);
  lSaucer.translate(0, 0.011, 0);
  pushLotusPart(lSaucer, 0xe8c264);
  // Outer ring of 6 cupped ivory-crystal water-lily petals + inner ring of 6 upright champagne-ivory petals
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const pOut = new THREE.OctahedronGeometry(1, 0);
    pOut.scale(0.056, 0.115, 0.020);
    pOut.translate(0, 0.085, 0);
    pOut.rotateX(1.06);
    pOut.rotateY(a);
    pOut.translate(Math.sin(a) * 0.045, 0.015, Math.cos(a) * 0.045);
    pushLotusPart(pOut, 0xfff8ec);

    const pIn = new THREE.OctahedronGeometry(1, 0);
    pIn.scale(0.042, 0.098, 0.018);
    pIn.translate(0, 0.072, 0);
    pIn.rotateX(0.58);
    pIn.rotateY(a + Math.PI / 6);
    pIn.translate(Math.sin(a + Math.PI / 6) * 0.032, 0.022, Math.cos(a + Math.PI / 6) * 0.032);
    pushLotusPart(pIn, 0xffecc8);
  }
  // Glowing ivory wax tea-light pillar & warm golden candle flame crystal heart
  const lCand = new THREE.CylinderGeometry(0.032, 0.034, 0.068, 7);
  lCand.translate(0, 0.055, 0);
  pushLotusPart(lCand, 0xfff3d4);
  const lFlame = new THREE.OctahedronGeometry(1, 0);
  lFlame.scale(0.024, 0.055, 0.024);
  lFlame.translate(0, 0.128, 0);
  pushLotusPart(lFlame, 0xffe07c);

  const lotusGeo = mergeGeometries(lotusParts, false);
  lotusParts.forEach((g) => g.dispose());
  const lotusMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.18,
    metalness: 0.16,
    flatShading: true,
    envMapIntensity: 1.45,
    emissive: new THREE.Color(0xffc25c),
    emissiveIntensity: 0.36,
  });
  const lilyLanternMeta = [
    { baseAng: 0.25, baseR: 1.12, speed: 0.11, phase: 0.4, scale: 1.06 },
    { baseAng: 1.32, baseR: 1.34, speed: -0.09, phase: 1.7, scale: 0.96 },
    { baseAng: 2.38, baseR: 1.16, speed: 0.10, phase: 2.9, scale: 1.04 },
    { baseAng: 3.45, baseR: 1.38, speed: -0.10, phase: 4.1, scale: 0.94 },
    { baseAng: 4.50, baseR: 1.14, speed: 0.12, phase: 5.2, scale: 1.02 },
    { baseAng: 5.56, baseR: 1.32, speed: -0.08, phase: 0.9, scale: 0.98 },
  ];
  const lilyLanterns = new THREE.InstancedMesh(lotusGeo, lotusMat, lilyLanternMeta.length);
  lilyLanterns.name = 'conservatory_lily_lanterns';
  {
    const lm = new THREE.Matrix4();
    const lp = new THREE.Vector3();
    const lq = new THREE.Quaternion();
    const ls = new THREE.Vector3();
    lilyLanternMeta.forEach((it, idx) => {
      lp.set(fx + Math.cos(it.baseAng) * it.baseR, 0.622, fz + Math.sin(it.baseAng) * it.baseR);
      lq.setFromEuler(new THREE.Euler(0, it.baseAng, 0));
      ls.setScalar(it.scale);
      lm.compose(lp, lq, ls);
      lilyLanterns.setMatrixAt(idx, lm);
    });
    lilyLanterns.instanceMatrix.needsUpdate = true;
  }
  root.add(lilyLanterns);

  // Sparkling Translucent Parabolic Water Curtain Cascades (12 upper + 12 lower + 8 inward rim jets + 6 crown sprays!)
  const arcGeos = [];
  // Relative targets lift the middle of each tube, leaving the source and splash fixed.
  // Separate tiers can crest in sequence without rebuilding any geometry per frame.
  function addJet(curve, segments, radius, tier, lift) {
    const tube = new THREE.TubeGeometry(curve, segments, radius, 6, false);
    const uv = tube.attributes.uv;
    tube.morphTargetsRelative = true;
    tube.morphAttributes.position = [0, 1, 2].map((k) => {
      const offsets = new THREE.BufferAttribute(new Float32Array(uv.count * 3), 3);
      if (k === tier) {
        for (let j = 0; j < uv.count; j++) {
          const u = uv.getX(j);
          offsets.setY(j, lift * 4 * u * (1 - u));
        }
      }
      return offsets;
    });
    arcGeos.push(tube);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // True high-arching graceful parabolic upper cascade (springs upward before curving down to middle bowl)
    const c1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(fx + ca * 0.50, 2.43, fz + sa * 0.50),
      new THREE.Vector3(fx + ca * 0.58, 2.66, fz + sa * 0.58),
      new THREE.Vector3(fx + ca * 0.68, 2.54, fz + sa * 0.68),
      new THREE.Vector3(fx + ca * 0.76, 2.18, fz + sa * 0.76),
      new THREE.Vector3(fx + ca * JET_LANDINGS.middle, 1.65, fz + sa * JET_LANDINGS.middle),
    ]);
    addJet(c1, 14, 0.023, 0, 0.52);
    // True arching parabolic lower cascade (springs out & upward from middle rim before sweeping down into basin)
    const c2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(fx + ca * 0.90, 1.67, fz + sa * 0.90),
      new THREE.Vector3(fx + ca * 1.08, 1.88, fz + sa * 1.08),
      new THREE.Vector3(fx + ca * 1.28, 1.66, fz + sa * 1.28),
      new THREE.Vector3(fx + ca * 1.44, 1.20, fz + sa * 1.44),
      new THREE.Vector3(fx + ca * JET_LANDINGS.lower, 0.60, fz + sa * JET_LANDINGS.lower),
    ]);
    addJet(c2, 16, 0.027, 1, 0.86);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // Soaring outer-basin parabolic water curtain arcing gracefully inward into the middle tier!
    const c3 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(fx + ca * 1.76, 0.66, fz + sa * 1.76),
      new THREE.Vector3(fx + ca * 1.56, 1.62, fz + sa * 1.56),
      new THREE.Vector3(fx + ca * 1.32, 2.08, fz + sa * 1.32),
      new THREE.Vector3(fx + ca * 1.04, 1.98, fz + sa * 1.04),
      new THREE.Vector3(fx + ca * JET_LANDINGS.inward, 1.66, fz + sa * JET_LANDINGS.inward),
    ]);
    addJet(c3, 16, 0.020, 2, 1.06);
    // Faceted crystal ornaments & aqua splash glints around rim
    crystals.push({ p: [fx + ca * 1.96, 0.82, fz + sa * 1.96], s: [0.065, 0.135, 0.065], rotY: a, col: 0xd4f2ff });
    glowSprites.push({ p: [fx + ca * 1.50, 0.67, fz + sa * 1.50], c: [0.46, 0.90, 1.0], size: 0.18, room: 1, mode: 1 });
  }
  // 6 delicate crown chalice parabolic sprays arching out into the top bowl
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + Math.PI / 6;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const cTop = new THREE.CatmullRomCurve3([
      new THREE.Vector3(fx + ca * 0.15, 2.80, fz + sa * 0.15),
      new THREE.Vector3(fx + ca * 0.24, 3.04, fz + sa * 0.24),
      new THREE.Vector3(fx + ca * 0.36, 2.86, fz + sa * 0.36),
      new THREE.Vector3(fx + ca * 0.44, 2.43, fz + sa * 0.44),
    ]);
    addJet(cTop, 12, 0.015, 0, 0.38);
  }
  const arcMat = new THREE.MeshStandardMaterial({
    flatShading: true,
    color: 0xd6f6ff,
    roughness: 0.09,
    metalness: 0.10,
    transparent: true,
    opacity: 0.50,
    depthWrite: false,
    envMapIntensity: 1.55,
    emissive: new THREE.Color(0x36a2c8),
    emissiveIntensity: 0.34,
  });
  const waterArcs = new THREE.Mesh(mergeGeometries(arcGeos, false), arcMat);
  arcGeos.forEach((g) => g.dispose());
  waterArcs.name = 'conservatory_water_arcs';
  root.add(waterArcs);

  // EXQUISITE FACETED CRYSTAL LOTUS CROWN & SLENDER MULTI-POINTED GLASS STAR SCULPTURE (NO chunky opaque block!)
  const crystalStarParts = [];
  const pushStarPart = (raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (raw !== g) raw.dispose();
    if (g.attributes.uv) g.deleteAttribute('uv');
    g.computeVertexNormals();
    crystalStarParts.push(g);
  };
  // 1) Two concentric rings of opening faceted crystal lotus petals cradling the star heart (y = -0.34..-0.05)
  const makePetalGeo = (len, w, thick) => {
    const g = new THREE.OctahedronGeometry(1, 0);
    g.scale(w, len, thick);
    g.translate(0, len * 0.72, 0);
    return g;
  };
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const outerP = makePetalGeo(0.32, 0.085, 0.036);
    outerP.rotateX(0.92);
    outerP.rotateY(a);
    outerP.translate(0, -0.34, 0);
    pushStarPart(outerP);

    const innerP = makePetalGeo(0.26, 0.068, 0.030);
    innerP.rotateX(0.54);
    innerP.rotateY(a + Math.PI / 8);
    innerP.translate(0, -0.28, 0);
    pushStarPart(innerP);
  }
  // 2) Faceted crystal jewel core + slender multi-pointed 14-ray crystal glass star spire!
  pushStarPart(new THREE.IcosahedronGeometry(0.16, 0));
  // Tall slender diamond-faceted vertical upper & lower crystal needles
  const topSpire = new THREE.ConeGeometry(0.068, 0.68, 6);
  topSpire.translate(0, 0.42, 0);
  pushStarPart(topSpire);
  const botSpire = new THREE.ConeGeometry(0.058, 0.36, 6);
  botSpire.rotateX(Math.PI);
  botSpire.translate(0, -0.24, 0);
  pushStarPart(botSpire);
  // 4 major slender horizontal crystal rays + 4 diagonal upper starburst rays + 4 diagonal lower rays
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    const hRay = new THREE.ConeGeometry(0.054, 0.54, 4);
    hRay.rotateZ(-Math.PI * 0.5);
    hRay.translate(0.34, 0.04, 0);
    hRay.rotateY(a);
    pushStarPart(hRay);

    const uRay = new THREE.ConeGeometry(0.038, 0.42, 4);
    uRay.rotateZ(-Math.PI * 0.27);
    uRay.translate(0.18, 0.24, 0);
    uRay.rotateY(a + Math.PI * 0.25);
    pushStarPart(uRay);

    const dRay = new THREE.ConeGeometry(0.032, 0.30, 4);
    dRay.rotateZ(-Math.PI * 0.70);
    dRay.translate(0.16, -0.10, 0);
    dRay.rotateY(a + Math.PI * 0.25);
    pushStarPart(dRay);
  }

  const starGeo = mergeGeometries(crystalStarParts, false);
  crystalStarParts.forEach((g) => g.dispose());
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xdaf4ff,
    emissive: new THREE.Color(0x2d8fc4),
    emissiveIntensity: 0.30,
    roughness: 0.10,
    metalness: 0.18,
    flatShading: true,
    envMapIntensity: 1.85,
  });
  const fountainStar = new THREE.Mesh(starGeo, starMat);
  fountainStar.position.set(fx, 3.36, fz);
  fountainStar.name = 'conservatory_crystal_star';
  root.add(fountainStar);
  glowSprites.push({ p: [fx, 3.38, fz], c: [0.64, 0.92, 1.0], size: 0.26, room: 1, mode: 1 });
  addHitBox(root, pickables, { room: 'conservatory', kind: 'fountain' }, fx, 1.7, fz, 4.2, 3.7, 4.2);

  // 4. Lush Multi-Layered Winter Botanical Arrangements in Carved Marble Urns (NO green sphere blobs!)
  const camelliaSites = [
    [-42.1, -8.8], [-33.3, -9.0], [-42.4, -2.0],
    [-42.1, 4.8],  [-33.3, 5.0],  [-37.5, -9.6], [-37.5, 5.6],
  ];
  camelliaSites.forEach(([ux, uz], idx) => {
    addLushBotanicalUrn(b, glowSprites, ux, uz, idx, rng);
  });

  // Two Sculpted Leafy Citrus Topiaries flanking the Inner Entrance Portal (portal [-4.2, +0.2] 100% CLEAR!)
  for (const tz of [-5.0, 1.0]) {
    const tx = -31.85;
    b.lathe('marble', 0xf4ede1, tx, 0.04, tz, [[0.34, 0], [0.24, 0.24], [0.40, 0.62], [0.45, 0.70]], 12);
    b.torus('gold', 0xe0b85e, tx, 0.70, tz, 0.43, 0.026, 6, 16);
    b.cyl('wood', 0x623d22, tx, 1.46, tz, 0.052, 0.068, 1.56, 8);
    // Sculpted layered evergreen leaf rosettes around twin citrus crowns
    for (const [gy, gr, nL] of [[1.50, 0.46, 14], [2.34, 0.36, 10]]) {
      b.ball('foliage', 0x164a2c, tx, gy, tz, gr * 0.78, gr * 0.74, gr * 0.78, 8, 6);
      for (let i = 0; i < nL; i++) {
        const a = (i / nL) * TAU + gy * 1.4;
        const elev = ((i % 3) - 1) * 0.42;
        const rr = gr * 0.80 * Math.cos(elev);
        b.ballRot('foliage', i % 2 === 0 ? 0x1e5d38 : 0x2a6e44, tx + Math.cos(a) * rr, gy + Math.sin(elev) * gr * 0.68, tz + Math.sin(a) * rr, 0, -a, elev + 0.3, 0.22, 0.045, 0.13, 5, 4);
      }
      for (let c = 0; c < 6; c++) {
        const a = (c / 6) * TAU + gy;
        ornaments.push({
          p: [tx + Math.cos(a) * gr * 0.92, gy + (c % 2 - 0.5) * 0.22, tz + Math.sin(a) * gr * 0.92],
          r: 0.054,
          col: c % 2 === 0 ? 0xf59d26 : 0xfad24b,
        });
      }
    }
    glowSprites.push({ p: [tx, 2.76, tz], c: [1.0, 0.88, 0.54], size: 0.24, room: 1, mode: 1 });
  }

  // 5. Cozy Garden Tea Nook: Cream-and-Gold Wrought-Iron Benches with Embroidered Damask Cushions + Two Ornate Tea Side Tables!
  const benches = [
    [-37.5, -6.5, 0],
    [-37.5, 2.5, Math.PI],
    [-41.8, -5.4, Math.PI * 0.32],
    [-41.8, 1.4, Math.PI * 0.68],
  ];
  benches.forEach(([bx, bz, yaw], bi) => {
    addVelvetSettee(b, bx, 0.04, bz, yaw, 0x266250, 1.98, 'cream', 0xeee6d6);
    // Extra plump embroidered champagne-ivory & rose-gold damask cushions + gold braided piping & corner tassels!
    const bdx = Math.sin(yaw);
    const bdz = Math.cos(yaw);
    const bpt = (lx, ly, lz) => [bx + bdz * lx + bdx * lz, 0.04 + ly, bz - bdx * lx + bdz * lz];
    const damaskCol = bi % 2 === 0 ? 0xf2e4c6 : 0xe9d2c4;
    b.ballRot('velvet', damaskCol, ...bpt(0, 0.72, -0.13), -0.18, yaw, 0, 0.25, 0.21, 0.095, 8, 5);
    b.torus('gold', 0xe6be62, ...bpt(0, 0.72, -0.13), 0.22, 0.015, 4, 12, -0.18, yaw, 0);
    b.ball('gold', 0xebd07a, ...bpt(0, 0.72, -0.05), 0.042, 0.042, 0.022, 5, 4);
    for (const s of [-1, 1]) {
      b.ballRot('velvet', 0xc99660, ...bpt(s * 0.44, 0.67, -0.08), -0.16, yaw + s * 0.25, 0, 0.16, 0.15, 0.08, 6, 4);
      b.ball('gold', 0xe8c468, ...bpt(s * 0.24, 0.56, -0.11), 0.024, 0.024, 0.024, 5, 4);
    }
  });

  // Two Ornate Cream-Wrought-Iron Garden Tea Side Tables with Glowing Glass Lantern Globes & Porcelain Teacups!
  const teaTables = [[-40.6, -4.65], [-40.6, 0.65]];
  teaTables.forEach(([tx, tz], ti) => {
    // Scalloped cream marble tabletop + gilded scrolled rim
    b.cyl('marble', 0xf8f3e8, tx, 0.68, tz, 0.42, 0.40, 0.045, 14);
    b.torus('gold', 0xe2ba60, tx, 0.68, tz, 0.42, 0.016, 5, 16);
    // Delicate cream-wrought-iron 3-scroll cabriole base & filigree center ring
    b.cyl('cream', 0xf2eadc, tx, 0.36, tz, 0.036, 0.042, 0.60, 7);
    b.torus('gold', 0xdfb85e, tx, 0.36, tz, 0.15, 0.016, 4, 12);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + ti * 0.6;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      b.tube('cream', 0xf2eadc, [
        [tx + ca * 0.34, 0.65, tz + sa * 0.34],
        [tx + ca * 0.16, 0.38, tz + sa * 0.16],
        [tx + ca * 0.32, 0.06, tz + sa * 0.32],
      ], 0.018, 8, 4);
      b.ball('gold', 0xe4be64, tx + ca * 0.32, 0.07, tz + sa * 0.32, 0.028, 0.024, 0.028, 5, 4);
    }
    // Glowing frosted-glass garden lantern globe in delicate gilded wire cage right on tabletop!
    b.lathe('gold', 0xe2ba60, tx - 0.04, 0.70, tz, [[0.11, 0], [0.095, 0.03], [0.06, 0.06]], 8);
    b.ball('glow', 0xffe9b4, tx - 0.04, 0.88, tz, 0.125, 0.145, 0.125, 8, 6);
    b.torus('gold', 0xe6c068, tx - 0.04, 0.77, tz, 0.11, 0.012, 4, 12);
    b.torus('gold', 0xe6c068, tx - 0.04, 1.00, tz, 0.085, 0.012, 4, 12);
    b.torus('gold', 0xebd07a, tx - 0.04, 1.07, tz, 0.036, 0.010, 4, 10, 0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU;
      b.tube('gold', 0xdcb458, [
        [tx - 0.04 + Math.cos(a) * 0.10, 0.76, tz + Math.sin(a) * 0.10],
        [tx - 0.04 + Math.cos(a) * 0.145, 0.88, tz + Math.sin(a) * 0.145],
        [tx - 0.04 + Math.cos(a) * 0.08, 1.00, tz + Math.sin(a) * 0.08],
      ], 0.008, 5, 4);
    }
    glowSprites.push({ p: [tx - 0.04, 0.90, tz], c: [1.0, 0.80, 0.40], size: 0.22, room: 1, mode: 0 });
    // Two dainty porcelain garden tea cups on gold-rimmed saucers beside the glowing lantern
    for (const [ox, oz] of [[0.18, -0.10], [0.16, 0.14]]) {
      b.cyl('marble', 0xfffaf0, tx + ox, 0.71, tz + oz, 0.075, 0.052, 0.012, 8);
      b.cyl('marble', 0xfffbf4, tx + ox, 0.75, tz + oz, 0.048, 0.034, 0.076, 8);
      b.torus('gold', 0xe4be64, tx + ox, 0.788, tz + oz, 0.047, 0.005, 4, 10);
    }
  });

  // 6. Four Tall Antique Brass Conservatory Candelabra Lamp Posts
  const lampPts = [[-34.6, -5.8], [-34.6, 1.8], [-40.4, -5.8], [-40.4, 1.8]];
  lampPts.forEach(([lx, lz]) => {
    b.lathe('iron', 0x453b2b, lx, 0.04, lz, [
      [0.24, 0], [0.22, 0.14], [0.12, 0.36], [0.06, 0.85], [0.042, 2.65], [0.10, 2.82],
    ], 10);
    b.torus('gold', 0xdfb860, lx, 2.82, lz, 0.11, 0.026, 6, 12);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + 0.4;
      const gx = lx + Math.cos(a) * 0.30;
      const gz = lz + Math.sin(a) * 0.30;
      b.tube('gold', 0xd8ae54, [[lx, 2.74, lz], [mix(lx, gx, 0.55), 2.70, mix(lz, gz, 0.55)], [gx, 2.98, gz]], 0.017, 7, 5);
      b.ball('glow', 0xffe6b6, gx, 3.12, gz, 0.145, 0.165, 0.145, 9, 7);
      glowSprites.push({ p: [gx, 3.14, gz], c: [1.0, 0.80, 0.42], size: 0.24, room: 1, mode: 1 });
    }
  });

  // 7. Four Hanging Wrought-Iron & Crystal Floral Star Baskets suspended gracefully beneath the vaulted glass dome!
  const basketPts = [
    [-35.0, 5.42, -5.5],
    [-35.0, 5.42,  1.5],
    [-40.2, 5.42, -5.5],
    [-40.2, 5.42,  1.5],
  ];
  basketPts.forEach(([bx, by, bz], bi) => {
    const anchorX = bx < -37.5 ? -41.95 : -33.05;
    // Graceful suspension rod & 3 delicate golden chains down to wrought-iron basket ring
    b.rod('gold', 0xdcb358, [bx, 7.55, bz], [bx, by + 0.72, bz], 0.014, 0.014, 5);
    b.rod('gold', 0xdcb358, [anchorX, 7.62, bz], [bx, 7.55, bz], 0.014, 0.014, 5);
    b.torus('iron', 0x3b352c, bx, by + 0.12, bz, 0.44, 0.026, 6, 16);
    b.torus('gold', 0xe2ba60, bx, by + 0.14, bz, 0.45, 0.014, 5, 16);
    // Openwork wrought-iron scrolled bowl ribs
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      b.tube('iron', 0x3f382e, [
        [bx + ca * 0.44, by + 0.12, bz + sa * 0.44],
        [bx + ca * 0.30, by - 0.14, bz + sa * 0.30],
        [bx, by - 0.24, bz],
      ], 0.016, 6, 4);
      if (k % 2 === 0) {
        b.rod('gold', 0xdcb358, [bx, by + 0.72, bz], [bx + ca * 0.44, by + 0.14, bz + sa * 0.44], 0.011, 0.011, 4);
      }
      // Cascading emerald ivy & blush camellia blooms spilling gracefully from basket!
      b.ballRot('foliage', k % 2 === 0 ? 0x1a5634 : 0x266a42, bx + ca * 0.42, by + 0.16, bz + sa * 0.42, 0, -a, -0.42, 0.24, 0.04, 0.14, 5, 4);
      b.tube('foliage', 0x1e5c38, [
        [bx + ca * 0.38, by + 0.12, bz + sa * 0.38],
        [bx + ca * 0.56, by - 0.08, bz + sa * 0.56],
        [bx + ca * 0.50, by - 0.42, bz + sa * 0.50],
      ], 0.016, 6, 4);
      b.ball('foliage', k % 2 === 0 ? 0xfff6ec : 0xf6c6d2, bx + ca * 0.32, by + 0.24, bz + sa * 0.32, 0.075, 0.058, 0.075, 6, 4);
      // Hanging crystal prism beneath rim
      crystals.push({ p: [bx + ca * 0.42, by - 0.05, bz + sa * 0.42], s: [0.042, 0.095, 0.042], rotY: a, col: 0xdcf4ff });
    }
    // Central faceted crystal star pendant & warm lantern glow under basket
    crystals.push({ p: [bx, by - 0.42, bz], s: [0.09, 0.18, 0.09], rotY: bi * 0.7, col: 0xf7e8c4 });
    glowSprites.push({ p: [bx, by + 0.28, bz], c: [1.0, 0.86, 0.54], size: 0.28, room: 1, mode: 1 });
  });

  // 8. Five Hanging Crystal Star Lanterns along the Vaulted Conservatory Ridge
  [-8.4, -5.2, -2.0, 1.2, 4.4].forEach((sz, idx) => {
    const sy = idx === 2 ? 6.95 : 6.65;
    b.rod('gold', 0xdcb358, [-37.5, 8.85, sz], [-37.5, sy + 0.38, sz], 0.016, 0.016, 5);
    crystals.push({ p: [-37.5, sy, sz], s: [0.28, 0.38, 0.28], rotY: idx * 0.5, col: 0xf9e8be });
    b.torus('gold', 0xe5be64, -37.5, sy, sz, 0.34, 0.022, 5, 14, 0, 0, 0);
    b.torus('gold', 0xe5be64, -37.5, sy, sz, 0.34, 0.022, 5, 14, 0, Math.PI * 0.5, 0);
    glowSprites.push({ p: [-37.5, sy, sz], c: [1.0, 0.82, 0.48], size: 0.34, room: 1, mode: 1 });
  });

  // 9. Lush Conservatory Perimeter & Fountain-Base Winter Flowerbeds (2 InstancedMeshes: ~264 emerald foliage & white rose / crimson poinsettia clusters, 0 clearcoat!)
  {
    // Carved limestone planter bed borders along West, North, South & East flanking walls + fountain floral collar
    b.box('cream', 0xe8dfd0, -42.55, 0.20, -2.0, 0.14, 0.34, 17.4);
    b.box('gold', 0xdcb45c, -42.55, 0.39, -2.0, 0.16, 0.04, 17.4);
    b.box('cream', 0xe8dfd0, -37.4, 0.20, -9.65, 10.6, 0.34, 0.14);
    b.box('gold', 0xdcb45c, -37.4, 0.39, -9.65, 10.6, 0.04, 0.16);
    b.box('cream', 0xe8dfd0, -37.4, 0.20, 5.65, 10.6, 0.34, 0.14);
    b.box('gold', 0xdcb45c, -37.4, 0.39, 5.65, 10.6, 0.04, 0.16);
    b.box('cream', 0xe8dfd0, -32.25, 0.20, -7.25, 0.14, 0.34, 4.9);
    b.box('cream', 0xe8dfd0, -32.25, 0.20, 3.25, 0.14, 0.34, 4.9);
    b.torus('cream', 0xece3d4, fx, 0.16, fz, 2.70, 0.11, 5, 24);
    b.torus('gold', 0xdcb45c, fx, 0.26, fz, 2.70, 0.025, 4, 24);

    // Rich dark garden soil strips inside beds (batch into wood bucket -> 0 draw calls)
    b.box('wood', 0x261a12, -43.25, 0.24, -2.0, 1.25, 0.28, 17.2);
    b.box('wood', 0x261a12, -37.4, 0.24, -10.30, 10.4, 0.28, 1.15);
    b.box('wood', 0x261a12, -37.4, 0.24, 6.30, 10.4, 0.28, 1.15);
    b.box('wood', 0x261a12, -31.65, 0.24, -7.25, 1.05, 0.28, 4.7);
    b.box('wood', 0x261a12, -31.65, 0.24, 3.25, 1.05, 0.28, 4.7);

    // Helper: build non-indexed vertex-colored part for instanced botanical clusters
    const pushBotPart = (list, raw, hex) => {
      const g = raw.index ? raw.toNonIndexed() : raw.clone();
      if (raw !== g) raw.dispose();
      if (g.attributes.uv) g.deleteAttribute('uv');
      g.computeVertexNormals();
      const n = g.attributes.position.count;
      const c = new THREE.Color(hex);
      const cols = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        cols[i * 3] = c.r;
        cols[i * 3 + 1] = c.g;
        cols[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      list.push(g);
    };

    // InstancedMesh #1 Geometry: Sculpted radiating botanical emerald foliage rosette
    const leafParts = [];
    const baseTuft = new THREE.DodecahedronGeometry(0.16, 0);
    baseTuft.scale(1.25, 0.52, 1.25);
    baseTuft.translate(0, 0.08, 0);
    pushBotPart(leafParts, baseTuft, 0x8db898);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const blade = new THREE.OctahedronGeometry(1, 0);
      blade.scale(0.085, 0.024, 0.24);
      blade.translate(0, 0.06, 0.19);
      blade.rotateX(-0.34);
      blade.rotateY(a);
      pushBotPart(leafParts, blade, i % 2 === 0 ? 0xd2f0da : 0xb2dbb9);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI * 0.25;
      const inner = new THREE.OctahedronGeometry(1, 0);
      inner.scale(0.068, 0.022, 0.17);
      inner.translate(0, 0.14, 0.12);
      inner.rotateX(-0.66);
      inner.rotateY(a);
      pushBotPart(leafParts, inner, 0xe8fae8);
    }
    const foliageClusterGeo = mergeGeometries(leafParts, false);
    leafParts.forEach((g) => g.dispose());

    // InstancedMesh #2 Geometry: Multi-petal winter rose & poinsettia blossom spray (central full bloom + 2 side buds)
    const bloomParts = [];
    const addBlossom = (ox, oy, oz, scale, tiltX, tiltZ) => {
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * TAU;
        const pet = new THREE.OctahedronGeometry(1, 0);
        pet.scale(0.048 * scale, 0.018 * scale, 0.108 * scale);
        pet.translate(0, 0, 0.072 * scale);
        pet.rotateX(-0.26);
        pet.rotateY(a);
        pet.rotateX(tiltX);
        pet.rotateZ(tiltZ);
        pet.translate(ox, oy, oz);
        pushBotPart(bloomParts, pet, p % 2 === 0 ? 0xffffff : 0xf4ece6);
      }
      for (let p = 0; p < 4; p++) {
        const a = (p / 4) * TAU + Math.PI * 0.25;
        const cup = new THREE.OctahedronGeometry(1, 0);
        cup.scale(0.034 * scale, 0.022 * scale, 0.064 * scale);
        cup.translate(0, 0.016 * scale, 0.036 * scale);
        cup.rotateX(-0.56);
        cup.rotateY(a);
        cup.rotateX(tiltX);
        cup.rotateZ(tiltZ);
        cup.translate(ox, oy, oz);
        pushBotPart(bloomParts, cup, 0xfcf6ee);
      }
      const center = new THREE.OctahedronGeometry(0.024 * scale, 0);
      center.translate(ox, oy + 0.028 * scale, oz);
      pushBotPart(bloomParts, center, 0xffe488);
    };
    addBlossom(0, 0.24, 0, 1.10, 0, 0);
    addBlossom(0.14, 0.18, 0.08, 0.78, 0.26, -0.28);
    addBlossom(-0.13, 0.19, -0.07, 0.74, -0.24, 0.26);
    const bloomClusterGeo = mergeGeometries(bloomParts, false);
    bloomParts.forEach((g) => g.dispose());

    const foliageItems = [];
    const bloomItems = [];
    const foliagePalette = [0x1a5632, 0x22683e, 0x164a2a, 0x2c7448];
    const pushCluster = (cx, cy, cz, sc, colorKind) => {
      const yaw = rng() * TAU;
      const sx = sc * (0.90 + rng() * 0.24);
      const sy = sc * (0.88 + rng() * 0.28);
      const sz = sc * (0.90 + rng() * 0.24);
      foliageItems.push({
        p: [cx, cy, cz],
        s: [sx, sy, sz],
        rotY: yaw,
        col: foliagePalette[Math.floor(rng() * foliagePalette.length)],
      });
      // Harmonious royal winter palette: Winter White Roses, Festive Crimson Poinsettias & Blush Frost Roses
      let bCol;
      if (colorKind === 0) bCol = rng() < 0.72 ? 0xfffaf0 : 0xf7e8d8; // Ivory white rose
      else if (colorKind === 1) bCol = rng() < 0.65 ? 0xd21e30 : 0xe42c3e; // Christmas poinsettia crimson
      else bCol = 0xf7cdd8; // Frost blush rose
      bloomItems.push({
        p: [cx, cy + 0.02 * sy, cz],
        s: [sx * 1.04, sy * 1.04, sz * 1.04],
        rotY: yaw + 0.35,
        col: bCol,
      });
    };

    // 1) West grand terraced flowerbed (directly facing entrance hero camera — 2 lush stepped rows, ~92 clusters!)
    for (let i = 0; i < 46; i++) {
      const f = i / 45;
      const zBase = mix(-10.15, 6.15, f);
      // Rear taller tier along curb
      pushCluster(-43.48 + (rng() - 0.5) * 0.26, 0.42 + (rng() - 0.5) * 0.06, zBase + (rng() - 0.5) * 0.16, 1.12 + rng() * 0.24, i % 3 === 1 ? 1 : (i % 5 === 0 ? 2 : 0));
      // Front cascading tier
      pushCluster(-42.88 + (rng() - 0.5) * 0.24, 0.34 + (rng() - 0.5) * 0.04, zBase + (rng() - 0.5) * 0.18, 0.92 + rng() * 0.22, i % 3 === 0 ? 1 : 0);
    }
    // 2) North & South perimeter conservatory flowerbeds (~104 clusters)
    for (const zWall of [-10.22, 6.22]) {
      const inward = zWall < 0 ? 1 : -1;
      for (let i = 0; i < 26; i++) {
        const f = i / 25;
        const xBase = mix(-42.35, -32.45, f);
        pushCluster(xBase + (rng() - 0.5) * 0.18, 0.40, zWall + (rng() - 0.5) * 0.22, 1.08 + rng() * 0.22, (i + (zWall > 0 ? 1 : 0)) % 3 === 1 ? 1 : 0);
        pushCluster(xBase + (rng() - 0.5) * 0.18, 0.34, zWall + inward * 0.44 + (rng() - 0.5) * 0.18, 0.88 + rng() * 0.20, i % 4 === 2 ? 2 : (i % 3 === 0 ? 1 : 0));
      }
    }
    // 3) East flanking flowerbeds (strictly keeping portal z in [-4.5, +0.5] 100% OPEN! ~32 clusters)
    for (const [zA, zB] of [[-9.55, -5.05], [1.05, 5.55]]) {
      for (let i = 0; i < 16; i++) {
        const f = i / 15;
        const zBase = mix(zA, zB, f);
        pushCluster(-31.68 + (rng() - 0.5) * 0.34, 0.36 + (i % 2) * 0.05, zBase + (rng() - 0.5) * 0.14, 0.94 + rng() * 0.22, i % 3 === 1 ? 1 : 0);
      }
    }
    // 4) Circular botanical floral border ring hugging the central marble fountain plinth (~36 clusters)
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * TAU;
      const rad = 2.46 + (i % 2) * 0.14 + (rng() - 0.5) * 0.06;
      pushCluster(fx + Math.cos(a) * rad, 0.22, fz + Math.sin(a) * rad, 0.88 + rng() * 0.20, i % 3 === 0 ? 1 : (i % 6 === 2 ? 2 : 0));
    }

    const floralFoliageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.64,
      metalness: 0.04,
      envMapIntensity: 0.55,
      emissive: new THREE.Color(0x0d2415),
      emissiveIntensity: 0.18,
    });
    // Floor-level winter roses & foliage sit at y=0.22..0.42m strictly behind the 1.24m opaque stone dado outdoors.
    // Grouping them lets outdoor mode cull ~100k unseen tris while stepping inside shows 100% lush floral beds!
    const closeFloral = new THREE.Group();
    closeFloral.name = 'conservatory_close_detail';
    root.add(closeFloral);
    root.userData.closeDetail = closeFloral;
    buildInstancedList(closeFloral, foliageClusterGeo, floralFoliageMat, foliageItems, 'conservatory_floral_foliage');

    const floralBloomMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.48,
      metalness: 0.04,
      envMapIntensity: 0.62,
      emissive: new THREE.Color(0x281c14),
      emissiveIntensity: 0.22,
    });
    buildInstancedList(closeFloral, bloomClusterGeo, floralBloomMat, bloomItems, 'conservatory_floral_blooms');
  }

  // 10. Warm Champagne-Gold Fairy Light Festoon Garlands suspended beneath the vaulted glass ribs (1 merged draw call!)
  {
    const bulbGeos = [];
    const baseBulb = new THREE.OctahedronGeometry(0.042, 1);
    const pushBulb = (bx, by, bz, hex) => {
      const g = baseBulb.clone();
      g.translate(bx, by, bz);
      const ng = g.index ? g.toNonIndexed() : g;
      if (ng !== g) g.dispose();
      if (ng.attributes.uv) ng.deleteAttribute('uv');
      const n = ng.attributes.position.count;
      const c = new THREE.Color(hex);
      const cols = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        cols[i * 3] = c.r;
        cols[i * 3 + 1] = c.g;
        cols[i * 3 + 2] = c.b;
      }
      ng.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      bulbGeos.push(ng);
    };

    // Drape delicate scalloped champagne-gold fairy strands beneath all 5 vaulted glass arches
    archZs.forEach((az, ai) => {
      const swagSpans = 3;
      for (let sp = 0; sp < swagSpans; sp++) {
        const a0 = (sp / swagSpans) * Math.PI;
        const a1 = ((sp + 1) / swagSpans) * Math.PI;
        const wirePts = [];
        const steps = 8;
        for (let k = 0; k <= steps; k++) {
          const u = k / steps;
          const a = mix(a0, a1, u);
          const wx = -37.5 - Math.cos(a) * 6.02;
          const archY = 4.46 + Math.sin(a) * 4.02;
          const sag = Math.sin(u * Math.PI) * 0.44;
          const wy = archY - sag;
          wirePts.push([wx, wy, az]);
          if (k > 0 && k < steps) {
            pushBulb(wx, wy - 0.045, az, (k + ai) % 3 === 0 ? 0xfff4d2 : 0xffdf96);
            if (k % 2 === 0) {
              glowSprites.push({ p: [wx, wy - 0.045, az], c: [1.0, 0.84, 0.48], size: 0.16, room: 1, mode: 1 });
            }
          }
        }
        b.tube('gold', 0xcba04a, wirePts, 0.011, 8, 4);
      }
    });
    // Longitudinal scalloped champagne-gold garlands linking consecutive arches along both upper vaulted sides
    for (const s of [-1, 1]) {
      const lx = -37.5 + s * 4.25;
      for (let i = 0; i < archZs.length - 1; i++) {
        const z0 = archZs[i];
        const z1 = archZs[i + 1];
        const wirePts = [];
        const steps = 6;
        for (let k = 0; k <= steps; k++) {
          const u = k / steps;
          const wz = mix(z0, z1, u);
          const wy = 7.36 - Math.sin(u * Math.PI) * 0.42;
          wirePts.push([lx, wy, wz]);
          if (k > 0 && k < steps) {
            pushBulb(lx, wy - 0.045, wz, k % 2 === 0 ? 0xfff2cc : 0xffdc8a);
            if (k === 3) {
              glowSprites.push({ p: [lx, wy - 0.045, wz], c: [1.0, 0.84, 0.48], size: 0.17, room: 1, mode: 1 });
            }
          }
        }
        b.tube('gold', 0xcba04a, wirePts, 0.010, 6, 4);
      }
    }
    baseBulb.dispose();
    const fairyGeo = mergeGeometries(bulbGeos, false);
    bulbGeos.forEach((g) => g.dispose());
    const fairyMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      color: new THREE.Color(1.46, 1.16, 0.70),
    });
    const fairyMesh = new THREE.Mesh(fairyGeo, fairyMat);
    fairyMesh.name = 'conservatory_fairy_lights';
    root.add(fairyMesh);
  }

  return {
    waterUniforms, waterArcs, fountainStar, lilyLanterns, lilyLanternMeta,
    conservatoryCloseDetail: root.userData.closeDetail || null,
  };
}

// ---------------------------------------------------------------- ROOM 3: ROYAL HEARTH LIBRARY & HOT-COCOA SALON
function buildSalon(root, b, ctx) {
  const { books, crystals, ornaments, glowSprites, pickables, palaceTextures, volGlow } = ctx;
  // Envelope: x in [+30.8, +44.2], y in [0.02, 8.5], z in [-11.2, +7.2]
  // West Entrance Archway at (+30.0, 0, -2.0): leave z in [-4.2, +0.2] 100% OPEN!
  // West Arched Windows at z = -9.0, -6.0, +2.0, +5.0: keep glass centers 100% OPEN!

  // 1. Aged French Walnut Herringbone Parquet Floor (`parquetMap` + `parquetRough` + `parquetBump`)
  const floorGeo = new THREE.PlaneGeometry(13.2, 18.2);
  scaleGeoUV(floorGeo, 4.4, 6.0);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: palaceTextures.parquetMap,
    roughnessMap: palaceTextures.parquetRough,
    bumpMap: palaceTextures.parquetBump,
    bumpScale: 0.024,
    roughness: 1.0, // Driven directly by parquetRough (~0.31-0.42 vs seams 0.89)
    metalness: 0.05,
    envMapIntensity: 0.92,
    emissive: new THREE.Color(0x341e0f),
    emissiveIntensity: 0.24,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI * 0.5;
  floor.position.set(37.5, 0.04, -2.0);
  floor.name = 'salon_floor';
  root.add(floor);

  // 2. Plush Woven Crimson/Navy/Gold Persian Palace Rug (`persianRugMap` + `persianRugBump`)
  const rugMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: palaceTextures.persianRugMap,
    bumpMap: palaceTextures.persianRugBump,
    bumpScale: 0.034,
    roughness: 0.88,
    metalness: 0.02,
    emissive: new THREE.Color(0x361012),
    emissiveIntensity: 0.24,
  });
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 8.2), rugMat);
  rug.rotation.x = -Math.PI * 0.5;
  rug.position.set(37.8, 0.056, -2.0);
  rug.name = 'salon_rug';
  root.add(rug);
  // Subtle ivory-gold braided fringe borders on east & west ends of Persian rug
  for (const s of [-1, 1]) {
    b.box('cream', 0xe5d6b6, 37.8 + s * 3.66, 0.058, -2.0, 0.14, 0.012, 8.15);
  }

  // 3. Florentine Carved Walnut Wall Paneling (`salonWoodMap` + `salonWoodBump`) & Coffered Walnut Ceiling!
  const wallH = 8.11;
  const wallY = 0.04 + wallH * 0.5;
  b.box('wood', 0x6c3b20, 44.08, wallY, -2.0, 0.14, wallH, 18.1);
  b.box('wood', 0x6c3b20, 37.5, wallY, -11.08, 13.1, wallH, 0.14);
  b.box('wood', 0x6c3b20, 37.5, wallY, 7.08, 13.1, wallH, 0.14);

  const salonWoodCol = createTexturedCollector();
  // West Interior Wall (x = 30.94): dado below windows (skipping open portal [-4.25, +0.25]), pilasters & frieze
  b.box('wood', 0x703e22, 30.96, 0.52, -7.65, 0.18, 0.96, 6.7);
  b.box('wood', 0x703e22, 30.96, 0.52, 3.65, 0.18, 0.96, 6.7);
  salonWoodCol.addPlane(6.65, 0.94, 31.07, 0.52, -7.65, 0, Math.PI * 0.5, 0, 3.0, 0.5);
  salonWoodCol.addPlane(6.65, 0.94, 31.07, 0.52, 3.65, 0, Math.PI * 0.5, 0, 3.0, 0.5);
  b.box('gold', 0xdab258, 31.02, 1.02, -7.65, 0.14, 0.06, 6.7);
  b.box('gold', 0xdab258, 31.02, 1.02, 3.65, 0.14, 0.06, 6.7);
  b.box('wood', 0x703e22, 30.96, 7.45, -2.0, 0.22, 1.4, 18.1);
  salonWoodCol.addPlane(17.9, 1.32, 31.09, 7.45, -2.0, 0, Math.PI * 0.5, 0, 7.5, 0.6);
  b.box('gold', 0xdcb45c, 31.04, 6.76, -2.0, 0.14, 0.10, 18.1);
  for (const pz of [-10.6, -4.6, 0.6, 6.6]) {
    addPilaster(b, 31.12, pz, 7.2, Math.PI * 0.5, true);
    if (Math.abs(pz + 2.0) < 3.5) {
      addWallSconce(b, glowSprites, 31.30, 3.6, pz, Math.PI * 0.5, 2);
    }
  }
  b.box('gold', 0xdcb35c, 31.02, 5.25, -2.0, 0.24, 0.22, 4.9);

  // Coffered Walnut-and-Gold Ceiling (y = 8.05..8.40 < 8.5!)
  b.box('wood', 0x5d321a, 37.5, 8.34, -2.0, 13.2, 0.14, 18.2);
  for (const bx of [33.2, 37.5, 41.8]) {
    b.box('wood', 0x744023, bx, 8.14, -2.0, 0.36, 0.32, 18.0);
    b.box('gold', 0xd8af56, bx, 7.96, -2.0, 0.40, 0.06, 18.0);
  }
  for (const bz of [-8.0, -2.0, 4.0]) {
    b.box('wood', 0x744023, 37.5, 8.14, bz, 13.0, 0.32, 0.36);
    b.box('gold', 0xd8af56, 37.5, 7.96, bz, 13.0, 0.06, 0.40);
  }

  // 4. Floor-to-Ceiling Mahogany Bookcases backed by `bookcaseSpineMap` + 3D Instanced Antique Leather Books + Rolling Brass Ladders!
  const bookcaseBackCol = createTexturedCollector();
  // Curated antique leather library palette: dark brown calfskin, oxblood burgundy, vintage forest green, aged vellum ivory & warm russet
  const bookPalette = [
    0x4c2918, 0x5c341f, 0x3d2215, 0x6b3d22,
    0x681c26, 0x54151e,
    0x1e3c2d, 0x294637,
    0x1e2c44,
    0xcab892, 0xb9a47d,
    0x784a26,
  ];

  // Use the projected width and height of each tilted volume, punctuated by occasional horizontal stacked sets.
  const bookRand = mulberry32(18473);
  function fillShelf(start, end, sy, back, facing, east = false) {
    const height = (east ? 0.57 : 0.50) + 0.10 * bookRand();
    let cursor = start;
    let stacksPlaced = 0;
    while (cursor < end - 0.07) {
      // Occasional horizontal stacked book pile (adds authentic lived-in library rhythm, 0 extra draw calls!)
      if (stacksPlaced < 1 && end - cursor > 0.44 && bookRand() < 0.14) {
        cursor += 0.04 + 0.06 * bookRand();
        const stackLen = 0.28 + bookRand() * 0.08;
        if (cursor + stackLen < end - 0.04) {
          const nFlat = 2 + (bookRand() < 0.45 ? 1 : 0);
          let syCur = sy + 0.036;
          const along = cursor + stackLen * 0.5;
          const depth = back + facing * (0.072 + 0.022 * bookRand());
          for (let fi = 0; fi < nFlat; fi++) {
            const thick = 0.056 + bookRand() * 0.022;
            const bLen = stackLen - fi * (0.02 + bookRand() * 0.02);
            const bDep = 0.24 + bookRand() * 0.045;
            books.push({
              p: east ? [depth, syCur + thick * 0.5, along] : [along, syCur + thick * 0.5, depth],
              s: east ? [bDep, thick, bLen] : [bLen, thick, bDep],
              rotY: (bookRand() - 0.5) * 0.16,
              col: bookPalette[Math.floor(bookRand() * bookPalette.length)],
            });
            syCur += thick + 0.002;
          }
          cursor += stackLen + 0.05 + 0.06 * bookRand();
          stacksPlaced++;
          continue;
        }
      }
      const gap = bookRand() < 0.15;
      if (gap) cursor += 0.07 + 0.16 * bookRand();
      const w = 0.068 + bookRand() * 0.065;
      const h = height + (bookRand() - 0.4) * 0.25;
      const d = 0.27 + bookRand() * 0.065;
      const tilt = (bookRand() - 0.5) * (gap ? 0.26 : 0.047);
      const width = w * Math.cos(tilt) + h * Math.abs(Math.sin(tilt));
      if (cursor + width > end) break;
      const along = cursor + width * 0.5;
      const y = sy + 0.035 + (h * Math.cos(tilt) + w * Math.abs(Math.sin(tilt))) * 0.5;
      const depth = back + facing * (0.062 + 0.034 * bookRand());
      books.push({
        p: east ? [depth, y, along] : [along, y, depth],
        s: east ? [d, h, w] : [w, h, d],
        rotX: east ? tilt : 0,
        rotZ: east ? 0 : tilt,
        col: bookPalette[Math.floor(bookRand() * bookPalette.length)],
      });
      cursor += width + 0.005 + 0.017 * bookRand();
    }
  }

  const addBookcaseRow = (x0, x1, zFace, facingSign, hasLadder, ladderX) => {
    const zBack = zFace - facingSign * 0.34;
    const len = x1 - x0;
    const midX = (x0 + x1) * 0.5;
    // Lower panelled credenza base & gilded crown cornice
    b.box('wood', 0x66371d, midX, 0.54, zBack, len, 1.0, 0.64);
    salonWoodCol.addPlane(len - 0.06, 0.94, midX, 0.54, zBack + facingSign * 0.335, 0, facingSign > 0 ? 0 : Math.PI, 0, len / 2.2, 0.5);
    b.box('gold', 0xdfb75e, midX, 1.06, zFace + facingSign * 0.03, len + 0.08, 0.06, 0.08);
    b.box('wood', 0x764224, midX, 7.48, zBack + facingSign * 0.05, len + 0.16, 0.34, 0.74);
    b.box('gold', 0xe2ba60, midX, 7.28, zFace + facingSign * 0.08, len + 0.14, 0.08, 0.08);

    // Rich textured leather-spine bookcase backing (1.5 vertical repeats = 6 exact shelf rows!)
    bookcaseBackCol.addPlane(
      len - 0.14, 5.64, midX, 3.90, zBack - facingSign * 0.14,
      0, facingSign > 0 ? 0 : Math.PI, 0,
      len / 1.9, 1.5
    );

    const bays = 5;
    const bayW = len / bays;
    for (let i = 0; i <= bays; i++) {
      const sx = x0 + i * bayW;
      b.box('wood', 0x723f22, sx, 4.25, zBack, 0.14, 6.4, 0.58);
      if (i < bays) {
        b.ball('gold', 0xe2ba60, sx + bayW * 0.42, 0.58, zFace + facingSign * 0.02, 0.035);
        b.ball('gold', 0xe2ba60, sx + bayW * 0.58, 0.58, zFace + facingSign * 0.02, 0.035);
      }
    }
    const shelfYs = [1.08, 2.02, 2.96, 3.90, 4.84, 5.78, 6.72];
    shelfYs.forEach((sy, si) => {
      b.box('wood', 0x7a4628, midX, sy, zBack, len, 0.07, 0.54);
      if (si < shelfYs.length - 1) {
        for (let bi = 0; bi < bays; bi++) {
          fillShelf(x0 + bi * bayW + 0.12, x0 + (bi + 1) * bayW - 0.12, sy, zBack, facingSign);
        }
      }
    });
    // Gleaming brass library ladder rail & rolling brass-accented library ladder!
    b.cyl('gold', 0xe5be64, midX, 5.15, zFace + facingSign * 0.14, 0.028, 0.028, len, 8, 0, 0, Math.PI * 0.5);
    if (hasLadder) {
      const topZ = zFace + facingSign * 0.14;
      const botZ = zFace + facingSign * 0.88;
      for (const s of [-0.24, 0.24]) {
        b.rod('gold', 0xd8ae54, [ladderX + s, 0.05, botZ], [ladderX + s, 5.20, topZ], 0.028, 0.028, 6);
        b.ball('gold', 0xebd07c, ladderX + s, 5.18, topZ, 0.052);
      }
      for (let r = 1; r <= 12; r++) {
        const f = r / 13;
        b.box('wood', 0x86502d, ladderX, mix(0.10, 5.12, f), mix(botZ, topZ, f), 0.48, 0.04, 0.10);
      }
    }
  };

  addBookcaseRow(31.8, 43.0, -10.35, 1, true, 34.8);
  addBookcaseRow(31.8, 43.0, 6.35, -1, true, 40.4);

  // Flanking East Wall Bookcases (left & right of fireplace — prominently featured in Salon hero shot!)
  for (const [z0, z1] of [[-10.0, -4.7], [0.7, 6.0]]) {
    const midZ = (z0 + z1) * 0.5;
    const len = z1 - z0;
    b.box('wood', 0x66371d, 43.68, 0.54, midZ, 0.62, 1.0, len);
    salonWoodCol.addPlane(len - 0.06, 0.94, 43.35, 0.54, midZ, 0, -Math.PI * 0.5, 0, len / 2.2, 0.5);
    b.box('gold', 0xdfb75e, 43.36, 1.06, midZ, 0.06, 0.06, len + 0.08);
    b.box('wood', 0x764224, 43.68, 7.48, midZ, 0.72, 0.34, len + 0.1);
    b.box('gold', 0xe2ba60, 43.32, 7.28, midZ, 0.08, 0.08, len + 0.12);
    // Textured gold-tooled spine backing aligned 1:1 with the 5 East bookcase shelves (5/4 = 1.25 repeats!)
    bookcaseBackCol.addPlane(len - 0.14, 5.60, 43.82, 3.88, midZ, 0, -Math.PI * 0.5, 0, len / 1.9, 1.25);

    for (const sz of [z0, midZ, z1]) b.box('wood', 0x723f22, 43.68, 4.25, sz, 0.56, 6.4, 0.14);
    // Horizontal brass rail + rolling brass library ladder on the right East bookcase!
    b.cyl('gold', 0xe5be64, 43.24, 5.15, midZ, 0.026, 0.026, len, 8, Math.PI * 0.5, 0, 0);
    if (z0 > 0) {
      const lz = 3.6;
      for (const s of [-0.22, 0.22]) {
        b.rod('gold', 0xd8ae54, [42.65, 0.05, lz + s], [43.24, 5.20, lz + s], 0.026, 0.026, 6);
        b.ball('gold', 0xebd07c, 43.24, 5.18, lz + s, 0.048);
      }
      for (let r = 1; r <= 11; r++) {
        const f = r / 12;
        b.box('wood', 0x86502d, mix(42.65, 43.24, f), mix(0.10, 5.12, f), lz, 0.10, 0.038, 0.44);
      }
    }

    for (const sy of [1.08, 2.20, 3.32, 4.44, 5.56, 6.68]) {
      b.box('wood', 0x7a4628, 43.68, sy, midZ, 0.52, 0.07, len);
      if (sy < 6.5) {
        fillShelf(z0 + 0.12, midZ - 0.10, sy, 43.68, -1, true);
        fillShelf(midZ + 0.10, z1 - 0.12, sy, 43.68, -1, true);
      }
    }
  }

  const bookcaseBackMat = new THREE.MeshStandardMaterial({
    color: 0xdccbb6,
    map: palaceTextures.bookcaseSpineMap,
    roughness: 0.68,
    metalness: 0.06,
    emissive: new THREE.Color(0x3a2010),
    emissiveIntensity: 0.28,
  });
  bookcaseBackCol.bake(root, bookcaseBackMat, 'salon_bookcase_backs');

  // 5. Roaring Stone Hearth Fireplace on East Wall (x = 43.35, z = -2.0, facing -X)
  const hx = 43.35;
  const hz = -2.0;
  // Sculpted warm dressed-limestone hearth, fluted jambs, carved corbels & walnut mantelpiece
  b.box('cream', 0xe2d6c2, hx - 0.46, 0.13, hz, 1.48, 0.18, 4.28);
  b.box('cream', 0xede2cf, hx - 0.15, 1.25, hz - 1.42, 1.02, 2.18, 0.78);
  b.box('cream', 0xede2cf, hx - 0.15, 1.25, hz + 1.42, 1.02, 2.18, 0.78);
  for (const s of [-1, 1]) {
    b.cyl('cream', 0xf4ead8, hx - 0.64, 1.25, hz + s * 1.42, 0.15, 0.17, 2.04, 10);
    b.box('cream', 0xf0e6d4, hx - 0.66, 2.26, hz + s * 1.42, 0.34, 0.28, 0.42);
  }
  b.box('cream', 0xede2cf, hx - 0.15, 2.26, hz, 1.08, 0.52, 3.74);
  b.box('wood', 0x6e3c20, hx - 0.30, 2.60, hz, 1.32, 0.20, 4.22);
  b.box('gold', 0xd8b056, hx - 0.68, 2.26, hz, 0.08, 0.10, 3.40);
  // Chimney breast rising to ceiling + Florentine Carved Wood Wall Paneling around Fireplace Surround!
  b.box('wood', 0x6a391e, hx + 0.15, 5.4, hz, 0.72, 5.4, 3.82);
  // Textured Florentine carved wood panels wrapping fireplace chimney breast & flanking surround walls (2x2 boiserie bays/tile!)
  salonWoodCol.addPlane(3.80, 5.36, hx - 0.225, 5.40, hz, 0, -Math.PI * 0.5, 0, 1.0, 1.5);
  salonWoodCol.addPlane(0.72, 5.36, hx + 0.15, 5.40, hz - 1.92, 0, Math.PI, 0, 0.25, 1.5);
  salonWoodCol.addPlane(0.72, 5.36, hx + 0.15, 5.40, hz + 1.92, 0, 0, 0, 0.25, 1.5);
  // Flanking fireplace surround East wall wainscoting panels between hearth & East bookcases
  salonWoodCol.addPlane(1.10, 7.90, 43.98, 4.02, -4.20, 0, -Math.PI * 0.5, 0, 0.5, 2.0);
  salonWoodCol.addPlane(1.10, 7.90, 43.98, 4.02, 0.20, 0, -Math.PI * 0.5, 0, 0.5, 2.0);

  const salonWoodMap = palaceTextures?.salonWoodMap || createFallbackSalonWoodTex();
  const salonWoodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: salonWoodMap,
    bumpMap: palaceTextures?.salonWoodBump || null,
    bumpScale: 0.028,
    roughness: 0.46,
    metalness: 0.06,
    envMapIntensity: 0.72,
    emissive: new THREE.Color(0x522c16),
    emissiveIntensity: 0.40,
  });
  salonWoodCol.bake(root, salonWoodMat, 'salon_wood_paneling');

  const paintY = 4.98;
  const paintW = 2.92;
  const paintH = 2.19; // Exact 4:3 matching 512x384 alpinePaintingMap!
  // Multi-stepped Baroque antique-gold gallery frame + carved corner rosettes (satin gold roughness 0.37 = ZERO glare!)
  b.box('gold', 0xb88b3a, hx - 0.22, paintY, hz, 0.14, paintH + 0.46, paintW + 0.46);
  b.box('gold', 0xdab258, hx - 0.26, paintY, hz, 0.10, paintH + 0.28, paintW + 0.28);
  b.box('wood', 0x3b2010, hx - 0.29, paintY, hz, 0.06, paintH + 0.10, paintW + 0.10);
  for (const sy of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.ball('gold', 0xe2bc64, hx - 0.31, paintY + sy * (paintH * 0.5 + 0.16), hz + sz * (paintW * 0.5 + 0.16), 0.07, 0.12, 0.12, 7, 5);
    }
  }
  const paintMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: palaceTextures.alpinePaintingMap,
    roughness: 0.42,
    metalness: 0.04,
    emissive: new THREE.Color(0x282016),
    emissiveIntensity: 0.26, // Museum-lit clarity without bloom!
  });
  const painting = new THREE.Mesh(new THREE.PlaneGeometry(paintW, paintH), paintMat);
  painting.position.set(hx - 0.33, paintY, hz);
  painting.rotation.y = -Math.PI * 0.5;
  painting.name = 'salon_painting';
  root.add(painting);

  // Delicate Brass Museum Picture-Light Bar mounted above the Oil Painting + Soft Feathered Downward Light Wash!
  const plY = paintY + paintH * 0.5 + 0.28;
  for (const sz of [-0.52, 0.52]) {
    b.tube('gold', 0xd6ab50, [
      [hx - 0.22, plY - 0.04, hz + sz],
      [hx - 0.46, plY + 0.06, hz + sz],
      [hx - 0.62, plY - 0.04, hz + sz],
    ], 0.016, 7, 5);
  }
  b.cyl('gold', 0xdcb358, hx - 0.63, plY - 0.05, hz, 0.036, 0.036, 1.38, 8, Math.PI * 0.5, 0, 0);
  // Soft warm museum light wash fanning gently over the Alpine painting (mode 2, zero glare orb!)
  volGlow.addPictureWash(paintW * 0.96, paintH * 0.92, [1.0, 0.84, 0.54], 2, 0.20, 3.2, hx - 0.36, paintY + 0.04, hz, -Math.PI * 0.5);

  // Dark firebox, stacked logs, glowing embers, forged brass andirons & roaring GLSL fire
  b.box('iron', 0x161314, hx + 0.22, 1.12, hz, 0.42, 1.92, 2.08);
  b.cyl('wood', 0x452414, hx - 0.12, 0.36, hz, 0.13, 0.14, 1.42, 8, Math.PI * 0.5, -0.15, 0);
  b.cyl('wood', 0x33190d, hx - 0.24, 0.48, hz - 0.12, 0.11, 0.12, 1.18, 8, Math.PI * 0.5, 0.24, 0.1);
  b.ball('glow', 0xff5e14, hx - 0.16, 0.26, hz, 0.34, 0.15, 0.70, 8, 5);
  for (const s of [-1, 1]) {
    b.cyl('gold', 0xd6ab50, hx - 0.44, 0.44, hz + s * 0.78, 0.036, 0.052, 0.50, 8);
    b.ball('gold', 0xdfb85c, hx - 0.44, 0.74, hz + s * 0.78, 0.095, 0.11, 0.095, 8, 6);
  }
  const salonFire = { w: 1.66, h: 1.54, x: hx - 0.22, z: hz, yaw: -Math.PI * 0.5 };

  // Gentle Warm Hearth Floor & Wall-Bounce Glow (tamed & tucked close to hearth so ZERO glare haze hits the coffee table!)
  volGlow.addPool(3.0, 4.0, [1.0, 0.60, 0.22], 2, 0.13, 5.5, hx - 1.55, 0.08, hz);
  volGlow.addPool(4.8, 3.2, [1.0, 0.62, 0.26], 2, 0.11, 7.1, hx - 0.76, 2.3, hz, 0, -Math.PI * 0.5, 0);

  // 4 Plush Velvet Christmas Stockings with Folded Ivory Fur Cuffs & Gold Trim
  const stockCols = [0x9b1828, 0x1e5e3c, 0x9b1828, 0x1e5e3c];
  [-1.25, -0.45, 0.45, 1.25].forEach((oz, si) => {
    const sx = hx - 0.96;
    b.box('cream', 0xfaf5eb, sx, 2.42, hz + oz, 0.10, 0.13, 0.25);
    b.box('gold', 0xdcb358, sx - 0.01, 2.35, hz + oz, 0.105, 0.024, 0.24);
    b.box('velvet', stockCols[si], sx, 2.16, hz + oz, 0.08, 0.40, 0.20);
    b.ball('velvet', stockCols[si], sx - 0.02, 1.94, hz + oz + 0.08, 0.09, 0.09, 0.15, 7, 5);
  });

  // MATTE BURNISHED BRONZE, WALNUT & PARCHMENT MANTEL CLOCK (ZERO bloom orb / ZERO metallic glare!)
  b.box('wood', 0x4f2a16, hx - 0.42, 2.86, hz, 0.28, 0.34, 0.62);
  b.cyl('wood', 0x5c331c, hx - 0.42, 3.12, hz, 0.22, 0.22, 0.26, 14, 0, 0, Math.PI * 0.5);
  b.torus('iron', 0x6a5534, hx - 0.56, 3.08, hz, 0.165, 0.022, 6, 18, 0, Math.PI * 0.5, 0); // Satin bronze bezel
  b.cyl('cream', 0xede0c4, hx - 0.56, 3.08, hz, 0.15, 0.15, 0.025, 16, 0, 0, Math.PI * 0.5); // Matte parchment dial
  b.box('iron', 0x1a1512, hx - 0.58, 3.12, hz, 0.02, 0.095, 0.018);
  b.box('iron', 0x1a1512, hx - 0.58, 3.08, hz + 0.036, 0.02, 0.018, 0.075);

  addCandelabra(b, glowSprites, hx - 0.44, 2.70, hz - 1.52, 0.72, 2);
  addCandelabra(b, glowSprites, hx - 0.44, 2.70, hz + 1.52, 0.72, 2);
  // Sculpted evergreen spruce boughs & holly berries along mantel
  for (let i = -5; i <= 5; i++) {
    if (Math.abs(i) < 1) continue;
    const mz = hz + i * 0.34;
    b.ballRot('foliage', i % 2 === 0 ? 0x1c5430 : 0x26663d, hx - 0.74, 2.74, mz, 0.2, 0, 0.25, 0.13, 0.10, 0.24, 6, 4);
    if (Math.abs(i) % 2 === 0) {
      ornaments.push({ p: [hx - 0.85, 2.75, mz], r: 0.032, col: 0xc92232 });
    }
  }
  addHitBox(root, pickables, { room: 'salon', kind: 'hearth' }, hx - 0.35, 1.5, hz, 2.0, 2.9, 4.1);

  // 6. Opulent Sculpted Tufted Velvet Chesterfield Sofas + Draped Cashmere Throw + Emerald Banker End-Tables!
  const sofaVelvetCol = createTexturedCollector();
  addChesterfieldSofa(b, sofaVelvetCol, 37.8, 0.06, -4.62, 0, 2.80, { hasThrow: true });
  addChesterfieldSofa(b, sofaVelvetCol, 37.8, 0.06,  0.62, Math.PI, 2.80, { hasThrow: false });
  // Two matching tufted velvet wingback armchairs angled toward the hearth
  addChesterfieldSofa(b, sofaVelvetCol, 35.10, 0.06, -4.15, Math.PI * 0.32, 1.28, { isArmchair: true });
  addChesterfieldSofa(b, sofaVelvetCol, 35.10, 0.06,  0.15, Math.PI * 0.68, 1.28, { isArmchair: true });

  const chesterfieldVelvetMat = new THREE.MeshStandardMaterial({
    color: 0x9a525c,
    map: palaceTextures.velvetCurtainMap,
    bumpMap: palaceTextures.velvetCurtainBump,
    bumpScale: 0.036,
    roughness: 0.86,
    metalness: 0.02,
    envMapIntensity: 0.22,
    emissive: new THREE.Color(0x22050a),
    emissiveIntensity: 0.14,
  });
  sofaVelvetCol.bake(root, chesterfieldVelvetMat, 'salon_chesterfield_velvet');

  // Two Carved Mahogany Side End-Tables flanking the Chesterfield Sofas with Glowing Emerald-Glass Banker Lamps!
  for (const [ex, ez, eyaw] of [[40.05, -4.60, 0.25], [40.05, 0.60, Math.PI - 0.25]]) {
    b.cyl('wood', 0x6e3d20, ex, 0.68, ez, 0.44, 0.44, 0.06, 14);
    b.torus('gold', 0xdfb75e, ex, 0.68, ez, 0.44, 0.015, 5, 16);
    b.lathe('wood', 0x5c3018, ex, 0.05, ez, [[0.24, 0], [0.16, 0.08], [0.06, 0.28], [0.09, 0.46], [0.07, 0.62]], 10);
    addBankerLamp(b, volGlow, glowSprites, ex, 0.71, ez, eyaw, true);
  }

  // 7. Carved Travertine Marble Coffee Table + Gleaming Fluted Silver Hot-Cocoa Service + Glass Dome Cloche over Pastel Macarons!
  const tx = 37.8;
  const tz = -2.0;
  b.box('marble', 0xeee4d2, tx, 0.56, tz, 2.38, 0.09, 1.36);
  b.box('gold', 0xe0b75e, tx, 0.50, tz, 2.42, 0.05, 1.40);
  for (const sx of [-1.06, 1.06]) {
    for (const sz of [-0.55, 0.55]) {
      b.cyl('gold', 0xd8ae54, tx + sx, 0.28, tz + sz, 0.042, 0.030, 0.44, 8);
    }
  }

  // Gleaming Hammered-Silver Serving Tray with Raised Chased Rim & Handles (`silver` bucket!)
  b.cyl('silver', 0xe8edf4, tx - 0.34, 0.62, tz, 0.54, 0.50, 0.028, 20);
  b.torus('silver', 0xf2f6fc, tx - 0.34, 0.64, tz, 0.53, 0.018, 6, 22);
  for (const s of [-1, 1]) {
    b.torus('silver', 0xe8edf4, tx - 0.34, 0.66, tz + s * 0.54, 0.075, 0.014, 5, 12, 0, Math.PI * 0.5, 0, Math.PI);
  }

  // Gleaming Fluted Silver Hot-Cocoa Pot (fluted 10-sided body, swan-neck spout, curved C-handle & domed finial lid!)
  const potX = tx - 0.46;
  const potZ = tz - 0.05;
  b.lathe('silver', 0xf0f4fa, potX, 0.64, potZ, [
    [0.105, 0], [0.072, 0.06], [0.15, 0.18], [0.12, 0.32], [0.078, 0.39], [0.11, 0.43], [0.05, 0.47], [0.022, 0.52],
  ], 10);
  b.torus('gold', 0xe4be64, potX, 0.39 + 0.64, potZ, 0.082, 0.012, 5, 14);
  // Graceful curved swan-neck silver pouring spout & scrolled handle
  b.tube('silver', 0xf0f4fa, [
    [potX + 0.10, 0.78, potZ],
    [potX + 0.20, 0.84, potZ],
    [potX + 0.23, 0.99, potZ],
    [potX + 0.27, 1.02, potZ],
  ], 0.018, 10, 6);
  b.tube('silver', 0xe4e9f0, [
    [potX - 0.09, 0.99, potZ],
    [potX - 0.22, 0.94, potZ],
    [potX - 0.21, 0.78, potZ],
    [potX - 0.10, 0.75, potZ],
  ], 0.015, 10, 5);

  // 4 Delicate Ivory-and-Gold Porcelain Cups on Matching Saucers with Rich Cocoa & Mini Marshmallows
  const mugPts = [
    [tx - 0.04, tz - 0.22], [tx - 0.02, tz + 0.18],
    [tx - 0.52, tz + 0.28], [tx + 0.28, tz - 0.34],
  ];
  mugPts.forEach(([mx, mz]) => {
    // Porcelain saucer with fine gold rim
    b.cyl('marble', 0xfdf8ee, mx, 0.635, mz, 0.115, 0.078, 0.016, 12);
    b.torus('gold', 0xe2ba60, mx, 0.644, mz, 0.112, 0.007, 4, 14);
    // Tapered fine-china teacup
    b.cyl('marble', 0xfffaf2, mx, 0.70, mz, 0.072, 0.052, 0.125, 12);
    b.torus('gold', 0xe2ba60, mx, 0.76, mz, 0.072, 0.006, 4, 14);
    b.cyl('wood', 0x3e1e10, mx, 0.752, mz, 0.062, 0.062, 0.018, 10);
    b.ball('cream', 0xfffaf2, mx - 0.018, 0.770, mz + 0.01, 0.022, 0.015, 0.022, 6, 4);
    b.ball('cream', 0xfffaf2, mx + 0.020, 0.770, mz - 0.012, 0.020, 0.015, 0.020, 6, 4);
    b.torus('gold', 0xe2ba60, mx + 0.074, 0.70, mz, 0.032, 0.009, 4, 10, 0, 0, 0);
  });

  // Opened Cream-Vellum Correspondence, Burgundy Wax Seal & Brass Letter Opener on Foreground Coffee Table Corner (0 extra calls!)
  {
    const lx = tx - 0.94;
    const ly = 0.608;
    const lz = tz + 0.34;
    const lyaw = 0.36;
    const ldx = Math.sin(lyaw), ldz = Math.cos(lyaw);
    const lpt = (u, v, w) => [lx + ldz * u + ldx * w, ly + v, lz - ldx * u + ldz * w];
    // Cream parchment envelope body & angled open flap
    b.box('cream', 0xf3e8d2, ...lpt(0, 0.005, 0), 0.24, 0.008, 0.155, lyaw);
    b.box('cream', 0xede0c6, ...lpt(0, 0.017, -0.092), 0.22, 0.005, 0.078, lyaw, 0.24, 0);
    // Rich burgundy wax seal impressed on envelope flap + tiny broken wax fleck beside it
    b.cyl('velvet', 0x7b111e, ...lpt(0.005, 0.014, -0.048), 0.025, 0.028, 0.011, 10);
    b.torus('velvet', 0x981a28, ...lpt(0.005, 0.020, -0.048), 0.019, 0.0045, 5, 12);
    b.cyl('velvet', 0x70101b, ...lpt(0.042, 0.010, -0.056), 0.009, 0.010, 0.006, 6);
    // Partially unfolded ivory letter sheet resting diagonally beside the envelope with delicate sepia script lines
    const sYaw = lyaw - 0.48;
    const sdx = Math.sin(sYaw), sdz = Math.cos(sYaw);
    const spt = (u, v, w) => [lx + 0.09 + sdz * u + sdx * w, ly + 0.010 + v, lz + 0.08 - sdx * u + sdz * w];
    b.box('cream', 0xfbf4e4, ...spt(0, 0.003, 0), 0.20, 0.005, 0.24, sYaw);
    b.box('cream', 0xf5ebd6, ...spt(0, 0.010, -0.088), 0.20, 0.004, 0.068, sYaw, 0.14, 0);
    for (let li = 0; li < 4; li++) {
      const lw = li === 3 ? 0.095 : 0.142;
      b.box('wood', 0x452c1b, ...spt(-0.072 + lw * 0.5, 0.0065, -0.045 + li * 0.032), lw, 0.002, 0.004, sYaw);
    }
    // Slender antique-brass letter opener resting alongside the opened letter
    b.box('gold', 0xe4be62, ...lpt(-0.155, 0.008, 0.03), 0.016, 0.005, 0.22, lyaw + 0.18);
    b.cyl('gold', 0xd6aa4c, ...lpt(-0.174, 0.010, 0.145), 0.011, 0.013, 0.075, 7, Math.PI * 0.5, lyaw + 0.18, 0);
  }

  // Brass Hurricane Candleholder with Translucent Glass Sleeve (offset cleanly to back-left corner away from teapot & macarons -> ZERO glare!)
  const candX = tx + 0.72;
  const candZ = tz - 0.42;
  b.cyl('gold', 0xd6ab52, candX, 0.64, candZ, 0.084, 0.096, 0.05, 10);
  b.cyl('cream', 0xfff0d0, candX, 0.74, candZ, 0.038, 0.038, 0.15, 8);
  glowSprites.push({ p: [candX, 0.85, candZ], c: [1.0, 0.72, 0.30], size: 0.13, room: 2, mode: 0 });

  // 2-Tiered Gilded Pastry Stand with Sculpted Pastel Macarons & Crisp Glare-Free Blown-Glass Dome Cloche!
  const stx = tx + 0.58;
  const stz = tz + 0.16;
  b.cyl('gold', 0xe4bc62, stx, 0.84, stz, 0.018, 0.032, 0.42, 8);
  b.cyl('marble', 0xfcf7ee, stx, 0.72, stz, 0.30, 0.28, 0.026, 16);
  b.torus('gold', 0xe4bc62, stx, 0.73, stz, 0.295, 0.010, 5, 18);
  b.cyl('marble', 0xfcf7ee, stx, 0.92, stz, 0.20, 0.18, 0.022, 16);
  const macCols = [0xf4acc0, 0xaae0a4, 0xf8e6b4, 0xcab0ea, 0x8a5236, 0xf296b2];
  // Sculpted two-shell pastel macarons with creamy center filling!
  const addMacaron = (mx, my, mz, colHex) => {
    b.cyl('marble', colHex, mx, my - 0.014, mz, 0.042, 0.040, 0.018, 10);
    b.cyl('cream', 0xfffaf0, mx, my, mz, 0.043, 0.043, 0.012, 10);
    b.cyl('marble', colHex, mx, my + 0.014, mz, 0.040, 0.042, 0.018, 10);
  };
  for (let m = 0; m < 7; m++) {
    const a = (m / 7) * TAU;
    addMacaron(stx + Math.cos(a) * 0.18, 0.765, stz + Math.sin(a) * 0.18, macCols[m % macCols.length]);
  }
  for (let m = 0; m < 4; m++) {
    const a = (m / 4) * TAU + 0.4;
    addMacaron(stx + Math.cos(a) * 0.10, 0.96, stz + Math.sin(a) * 0.10, macCols[(m + 2) % macCols.length]);
  }
  addMacaron(stx, 0.995, stz, 0xf4acc0);

  // Delicate Blown-Glass Dome Cloche over Macarons + Hurricane Glass Sleeve (satin-soft glass sheen -> ZERO white flare!)
  const glassCol = createTexturedCollector();
  glassCol.add(new THREE.CylinderGeometry(0.32, 0.32, 0.34, 18, 1, true), stx, 0.89, stz);
  glassCol.add(new THREE.SphereGeometry(0.32, 18, 10, 0, TAU, 0, Math.PI * 0.5), stx, 1.06, stz);
  glassCol.add(new THREE.SphereGeometry(0.042, 10, 7), stx, 1.41, stz);
  glassCol.add(new THREE.CylinderGeometry(0.084, 0.078, 0.26, 12, 1, true), candX, 0.78, candZ);
  const clocheGlassMat = new THREE.MeshStandardMaterial({
    forceSinglePass: true,
    color: 0xf4fbff,
    roughness: 0.26,
    metalness: 0.06,
    transparent: true,
    opacity: 0.17,
    depthWrite: false,
    side: THREE.DoubleSide,
    envMapIntensity: 0.95,
    emissive: new THREE.Color(0x223040),
    emissiveIntensity: 0.05,
  });
  glassCol.bake(root, clocheGlassMat, 'salon_glass_cloche');

  // Fit the tray and cloche, keeping the sightline to the hearth cat clear from the door.
  addHitBox(root, pickables, { room: 'salon', kind: 'cocoa' }, tx, 0.99, tz - 0.04, 2.0, 0.96, 1.24);

  // 8. Antique Brass Celestial Globe, Vintage Brass Telescope & NW Reading Desk with Emerald Banker Lamp
  const gx = 32.65;
  const gz = 3.75;
  b.cyl('wood', 0x62341b, gx, 0.42, gz, 0.06, 0.10, 0.76, 8);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    b.rod('wood', 0x62341b, [gx, 0.24, gz], [gx + Math.cos(a) * 0.42, 0.06, gz + Math.sin(a) * 0.42], 0.036, 0.028, 6);
  }
  b.torus('gold', 0xe0b75c, gx, 1.18, gz, 0.44, 0.026, 6, 20, Math.PI * 0.5, 0, 0);
  b.torus('gold', 0xe5be64, gx, 1.18, gz, 0.40, 0.022, 6, 20, 0, 0.4, 0.41);
  b.ball('cream', 0xe8d5aa, gx, 1.18, gz, 0.35, 0.35, 0.35, 14, 10);
  b.torus('gold', 0xd8aa4c, gx, 1.18, gz, 0.356, 0.012, 4, 20, Math.PI * 0.5 + 0.41, 0, 0);

  // Vintage Brass Refractor Telescope aimed out west window toward Christmas Tree (0, 6.0, 0)
  const scx = 32.35;
  const scz = 2.25;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.3;
    b.rod('wood', 0x66361c, [scx, 1.24, scz], [scx + Math.cos(a) * 0.50, 0.05, scz + Math.sin(a) * 0.50], 0.028, 0.022, 6);
  }
  b.cyl('gold', 0xdfb75e, scx, 1.32, scz, 0.075, 0.09, 0.20, 10);
  const aimDir = new THREE.Vector3(-scx, 6.0 - 1.46, -scz).normalize();
  const tail = [scx - aimDir.x * 0.58, 1.46 - aimDir.y * 0.58, scz - aimDir.z * 0.58];
  const nose = [scx + aimDir.x * 0.88, 1.46 + aimDir.y * 0.88, scz + aimDir.z * 0.88];
  b.rod('gold', 0xe8c266, tail, nose, 0.052, 0.092, 12);
  b.rod('gold', 0xd6ab50, [tail[0], tail[1] + 0.14, tail[2]], [scx + aimDir.x * 0.35, 1.60 + aimDir.y * 0.35, scz + aimDir.z * 0.35], 0.018, 0.024, 6);

  // NW Reading Table + Sculpted Emerald-Glass Banker's Lamp at (32.5, 0.04, -6.5)
  b.cyl('wood', 0x6c3b20, 32.5, 0.72, -6.5, 0.56, 0.56, 0.07, 14);
  b.cyl('wood', 0x5c3018, 32.5, 0.38, -6.5, 0.08, 0.28, 0.66, 10);
  addBankerLamp(b, volGlow, glowSprites, 32.5, 0.755, -6.5, 0.4, true);

  // 9. Overhead Carved Antique Bronze-and-Amber 8-Arm Library Chandelier at (37.5, 6.6, -2.0) (no extra PointLight!)
  const chX = 37.5;
  const chY = 6.60;
  const chZ = -2.0;
  // Carved bronze ceiling canopy rosette + suspension chain down to turned bronze-and-brass baluster
  b.cyl('iron', 0x4b351f, chX, 8.24, chZ, 0.36, 0.26, 0.14, 12);
  b.torus('gold', 0xd8ae52, chX, 8.18, chZ, 0.32, 0.026, 5, 16);
  b.cyl('iron', 0x4b351f, chX, 7.64, chZ, 0.036, 0.042, 1.15, 7);
  for (let cl = 0; cl < 4; cl++) {
    b.torus('gold', 0xd6aa50, chX, 7.22 + cl * 0.24, chZ, 0.065, 0.016, 4, 8, cl % 2 === 0 ? 0 : Math.PI * 0.5, 0, 0);
  }
  b.lathe('iron', 0x4e3720, chX, 6.04, chZ, [
    [0.02, 0], [0.09, 0.10], [0.05, 0.24], [0.22, 0.48], [0.11, 0.74], [0.16, 0.96], [0.06, 1.16],
  ], 10);
  b.torus('gold', 0xe0b85c, chX, 6.52, chZ, 0.23, 0.026, 5, 14);
  // Sculpted carved antique-bronze chandelier wheel hoop + gilded filigree trim
  b.torus('iron', 0x4c351e, chX, chY, chZ, 1.36, 0.058, 6, 22);
  b.torus('gold', 0xdfb85e, chX, chY + 0.055, chZ, 1.35, 0.020, 4, 20);
  b.torus('gold', 0xc99c44, chX, chY - 0.055, chZ, 1.35, 0.018, 4, 20);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const ax = chX + ca * 1.46;
    const az = chZ + sa * 1.46;
    // Curved carved antique-bronze S-scroll arm with gold collar & brass shade gallery
    b.tube('iron', 0x523922, [
      [chX + ca * 0.16, chY + 0.34, chZ + sa * 0.16],
      [chX + ca * 0.74, chY - 0.18, chZ + sa * 0.74],
      [chX + ca * 1.24, chY - 0.06, chZ + sa * 1.24],
      [ax, chY + 0.06, az],
    ], 0.024, 8, 5);
    b.ball('gold', 0xe2ba60, chX + ca * 1.36, chY, chZ + sa * 1.36, 0.045, 0.045, 0.045, 5, 4);
    b.cyl('gold', 0xdfb85c, ax, chY + 0.09, az, 0.064, 0.036, 0.048, 8);
    // Warm glowing tulip-bell amber glass shade (cozy emissive amber glass sheen, zero harsh glare!)
    b.lathe('glow', 0xffc96c, ax, chY + 0.11, az, [
      [0.042, 0], [0.115, 0.08], [0.145, 0.18], [0.105, 0.25], [0.062, 0.27],
    ], 9);
    b.torus('gold', 0xe2ba60, ax, chY + 0.36, az, 0.065, 0.010, 4, 10);
    glowSprites.push({ p: [ax, chY + 0.24, az], c: [1.0, 0.76, 0.36], size: 0.22, room: 2, mode: 0 });
  }

  // 10. NEW INTERACTIVE EASTER EGG (`salon:cat`): Cozy Sleeping Ginger-and-Cream Winter Cat on Velvet Hearth Cushion!
  const catX = 41.6;
  const catZ = -0.35;
  // Plush burgundy velvet hearth cushion with antique-gold braided piping & 4 golden tassels (in batch -> 0 draw calls!)
  b.ball('velvet', 0x6c101e, catX, 0.115, catZ, 0.47, 0.105, 0.42, 12, 7);
  b.torus('gold', 0xe2ba60, catX, 0.125, catZ, 0.44, 0.018, 5, 18);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + Math.PI * 0.25;
    b.ball('gold', 0xebd07a, catX + Math.cos(a) * 0.46, 0.095, catZ + Math.sin(a) * 0.42, 0.038, 0.032, 0.038, 5, 4);
    b.cyl('gold', 0xd8ae52, catX + Math.cos(a) * 0.51, 0.075, catZ + Math.sin(a) * 0.46, 0.018, 0.034, 0.08, 6, 0, -a, Math.PI * 0.35);
  }

  // Sculpted Sleeping Ginger-and-Cream Winter Cat (3 tiny animated meshes: breathing body, cozy head, twitching right ear!)
  const catRoot = new THREE.Group();
  catRoot.name = 'salon_cat_root';
  catRoot.position.set(catX, 0.195, catZ);
  catRoot.rotation.y = -2.42; // Face & curled crescent angled warmly toward both Salon camera & roaring hearth!
  root.add(catRoot);

  const catFurMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.80,
    metalness: 0.02,
    emissive: new THREE.Color(0x3a1c0a),
    emissiveIntensity: 0.16,
  });

  const makeCatMesh = (specs, name) => {
    const parts = [];
    const tm = new THREE.Matrix4();
    const tp = new THREE.Vector3();
    const tq = new THREE.Quaternion();
    const te = new THREE.Euler();
    const ts = new THREE.Vector3();
    const tc = new THREE.Color();
    for (const sp of specs) {
      const g = sp.geo.index ? sp.geo.toNonIndexed() : sp.geo.clone();
      sp.geo.dispose();
      if (g.attributes.uv) g.deleteAttribute('uv');
      tp.set(...(sp.p || [0, 0, 0]));
      te.set(...(sp.r || [0, 0, 0]));
      tq.setFromEuler(te);
      ts.set(...(sp.s || [1, 1, 1]));
      tm.compose(tp, tq, ts);
      g.applyMatrix4(tm);
      if (!g.attributes.normal) g.computeVertexNormals();
      const cnt = g.attributes.position.count;
      const cols = new Float32Array(cnt * 3);
      tc.setHex(sp.col);
      for (let i = 0; i < cnt; i++) {
        cols[i * 3] = tc.r;
        cols[i * 3 + 1] = tc.g;
        cols[i * 3 + 2] = tc.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      parts.push(g);
    }
    const merged = mergeGeometries(parts, false);
    parts.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, catFurMat);
    mesh.name = name;
    return mesh;
  };

  // 1) Curled breathing ginger-and-cream cat body + tabby stripes + cream chest/paws + striped curled tail!
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, 0.055, -0.04),
    new THREE.Vector3(-0.24, 0.050, 0.12),
    new THREE.Vector3(-0.08, 0.048, 0.23),
    new THREE.Vector3(0.11, 0.052, 0.21),
    new THREE.Vector3(0.22, 0.058, 0.12),
  ]);
  const catBody = makeCatMesh([
    // Plump curled main ginger torso & rounded rump
    { geo: new THREE.SphereGeometry(1, 10, 7), col: 0xdf8238, p: [0.02, 0.095, -0.02], s: [0.22, 0.115, 0.165], r: [0, 0.18, 0] },
    { geo: new THREE.SphereGeometry(1, 9, 6),  col: 0xd8782f, p: [-0.13, 0.088, -0.04], s: [0.145, 0.105, 0.145] },
    // Soft fluffy cream chest & underbelly bib
    { geo: new THREE.SphereGeometry(1, 8, 6),  col: 0xfbf0dc, p: [0.14, 0.072, 0.055], s: [0.115, 0.078, 0.105] },
    // Classic warm russet-cinnamon tabby dorsal saddle stripes arching over back
    { geo: new THREE.SphereGeometry(1, 7, 5),  col: 0xa64a18, p: [0.04, 0.185, -0.04], s: [0.034, 0.032, 0.132], r: [0, 0.15, 0.12] },
    { geo: new THREE.SphereGeometry(1, 7, 5),  col: 0xa64a18, p: [-0.04, 0.184, -0.05], s: [0.032, 0.030, 0.130], r: [0, 0.08, -0.08] },
    { geo: new THREE.SphereGeometry(1, 7, 5),  col: 0xa64a18, p: [-0.12, 0.168, -0.05], s: [0.030, 0.028, 0.115], r: [0, -0.10, -0.22] },
    // Tucked soft cream front paws resting snugly under chin
    { geo: new THREE.SphereGeometry(1, 7, 5),  col: 0xfdf4e4, p: [0.22, 0.045, 0.095], s: [0.068, 0.036, 0.052], r: [0, 0.35, 0] },
    { geo: new THREE.SphereGeometry(1, 7, 5),  col: 0xfdf4e4, p: [0.16, 0.044, 0.148], s: [0.064, 0.035, 0.048], r: [0, -0.25, 0] },
    // Plush curled ginger tail wrapping warmly around front flank + cream tail tip & stripe rings
    { geo: new THREE.TubeGeometry(tailCurve, 12, 0.040, 6, false), col: 0xdc7d34 },
    { geo: new THREE.SphereGeometry(1, 6, 5),  col: 0xfcf1dd, p: [0.225, 0.060, 0.120], s: [0.046, 0.042, 0.046] },
    { geo: new THREE.SphereGeometry(1, 6, 4),  col: 0xaa4d1a, p: [-0.08, 0.052, 0.232], s: [0.042, 0.042, 0.042] },
    { geo: new THREE.SphereGeometry(1, 6, 4),  col: 0xf9ebd2, p: [0.04, 0.052, 0.225], s: [0.042, 0.042, 0.042] },
  ], 'salon_cat_body');
  catRoot.add(catBody);

  // 2) Peaceful sleeping cat head (ginger tabby crown, cream muzzle cheeks, closed happy eyes, rose nose, whiskers & left ear!)
  const catHead = makeCatMesh([
    { geo: new THREE.SphereGeometry(1, 10, 7), col: 0xe68b40, p: [0, 0, 0], s: [0.118, 0.104, 0.112] },
    // Cream muzzle & plump cheeks
    { geo: new THREE.SphereGeometry(1, 7, 5),  col: 0xfcf2e0, p: [0.075, -0.026, 0.036], s: [0.058, 0.042, 0.046] },
    { geo: new THREE.SphereGeometry(1, 7, 5),  col: 0xfcf2e0, p: [0.075, -0.026, -0.036], s: [0.058, 0.042, 0.046] },
    { geo: new THREE.SphereGeometry(1, 6, 5),  col: 0xfef7ea, p: [0.095, -0.038, 0], s: [0.042, 0.030, 0.048] },
    // Forehead russet tabby stripes
    { geo: new THREE.BoxGeometry(0.055, 0.014, 0.016), col: 0xa44816, p: [0.025, 0.094, 0], r: [0, 0, -0.25] },
    { geo: new THREE.BoxGeometry(0.048, 0.012, 0.014), col: 0xa44816, p: [0.020, 0.090, 0.026], r: [0, 0.18, -0.25] },
    { geo: new THREE.BoxGeometry(0.048, 0.012, 0.014), col: 0xa44816, p: [0.020, 0.090, -0.026], r: [0, -0.18, -0.25] },
    // Tiny cute rose-pink nose
    { geo: new THREE.SphereGeometry(1, 6, 4),  col: 0xec929a, p: [0.118, -0.014, 0], s: [0.018, 0.014, 0.022] },
    // Peaceful closed happy-sleep eye arcs (curved dark-espresso eyelash strokes)
    { geo: new THREE.TorusGeometry(0.022, 0.0045, 4, 8, Math.PI), col: 0x2a160c, p: [0.096, 0.012, 0.044], r: [0, Math.PI * 0.34, Math.PI] },
    { geo: new THREE.TorusGeometry(0.022, 0.0045, 4, 8, Math.PI), col: 0x2a160c, p: [0.096, 0.012, -0.044], r: [0, -Math.PI * 0.34, Math.PI] },
    // Delicate cream whiskers on both cheeks
    { geo: new THREE.CylinderGeometry(0.0022, 0.0018, 0.11, 4), col: 0xfdf5e6, p: [0.095, -0.024, 0.088], r: [Math.PI * 0.5, 0, 0.14] },
    { geo: new THREE.CylinderGeometry(0.0022, 0.0018, 0.10, 4), col: 0xfdf5e6, p: [0.092, -0.034, 0.085], r: [Math.PI * 0.5, 0, -0.10] },
    { geo: new THREE.CylinderGeometry(0.0022, 0.0018, 0.11, 4), col: 0xfdf5e6, p: [0.095, -0.024, -0.088], r: [Math.PI * 0.5, 0, -0.14] },
    { geo: new THREE.CylinderGeometry(0.0022, 0.0018, 0.10, 4), col: 0xfdf5e6, p: [0.092, -0.034, -0.085], r: [Math.PI * 0.5, 0, 0.10] },
    // Left pointed ginger ear + blush-pink inner ear
    { geo: new THREE.ConeGeometry(0.044, 0.092, 4), col: 0xdc7e34, p: [-0.012, 0.118, 0.068], r: [0.22, 0.25, 0.12] },
    { geo: new THREE.ConeGeometry(0.026, 0.064, 4), col: 0xf4b2b8, p: [0.002, 0.114, 0.066], r: [0.22, 0.25, 0.12] },
  ], 'salon_cat_head');
  catHead.position.set(0.185, 0.135, 0.045);
  catHead.rotation.set(0.08, 0.34, -0.16);
  catRoot.add(catHead);

  // 3) Independent twitching right ear (child of catHead — flicks gently during sleep & perks up when petted!)
  const catEar = makeCatMesh([
    { geo: new THREE.ConeGeometry(0.044, 0.092, 4), col: 0xdc7e34, p: [0, 0.042, 0], r: [-0.18, -0.22, 0.08] },
    { geo: new THREE.ConeGeometry(0.026, 0.064, 4), col: 0xf4b2b8, p: [0.012, 0.038, 0.002], r: [-0.18, -0.22, 0.08] },
  ], 'salon_cat_ear');
  catEar.position.set(-0.012, 0.080, -0.066);
  catHead.add(catEar);

  const catRig = {
    root: catRoot,
    body: catBody,
    head: catHead,
    ear: catEar,
    worldPos: [catX, 0.34, catZ],
  };
  addHitBox(root, pickables, { room: 'salon', kind: 'cat' }, catX, 0.32, catZ, 1.05, 0.65, 1.05);

  // Warm bounce on the rug and upholstery, strongest at the fire-facing end.
  const hearthBounce = { value: 0 };
  for (const fabric of [rugMat, chesterfieldVelvetMat]) {
    fabric.onBeforeCompile = (shader) => {
      shader.uniforms.uHearthBounce = hearthBounce;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vToHearth;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vToHearth = vec3(42.25, 1.48, -2.0) - (modelMatrix * vec4(position, 1.0)).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vToHearth; uniform float uHearthBounce;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float warmth = uHearthBounce / (1.0 + 0.14 * dot(vToHearth, vToHearth));
          totalEmissiveRadiance += (diffuseColor.rgb + 0.075) * vec3(0.46, 0.15, 0.035) * warmth;`)
        .replace('#include <opaque_fragment>', 'outgoingLight = clamp(outgoingLight, 0.0, 2.2);\n#include <opaque_fragment>');
    };
  }
  return { salonFire, mugPts, catRig, hearthBounce, salonWoodMat };
}

// ---------------------------------------------------------------- Instanced Accents & Indoor Particle Systems
function buildInstancedList(parent, geo, mat, items, name) {
  if (!items.length) return null;
  const inst = new THREE.InstancedMesh(geo, mat, items.length);
  inst.name = name;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const col = new THREE.Color();
  items.forEach((it, i) => {
    p.set(...it.p);
    e.set(it.rotX || 0, it.rotY || 0, it.rotZ || 0);
    q.setFromEuler(e);
    if (Array.isArray(it.s)) s.set(...it.s);
    else s.setScalar(it.r || 1);
    m.compose(p, q, s);
    inst.setMatrixAt(i, m);
    col.setHex(it.col);
    inst.setColorAt(i, col);
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  parent.add(inst);
  return inst;
}

function buildGlowSprites(parent, list, sharedMat = null, name = 'interior_candle_sprites') {
  const n = list.length;
  if (!n) return null;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const meta = new Float32Array(n * 4);
  list.forEach((it, i) => {
    pos.set(it.p, i * 3);
    col.set(it.c, i * 3);
    meta.set([(i * 0.6180339) % 1, it.size, it.room, it.mode], i * 4);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));
  const mat = sharedMat || new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixel: { value: 0.001 },
      uRoomGain: { value: new THREE.Vector3(1, 1, 1) },
    },
    vertexShader: GLOW_SPRITE_VERT,
    fragmentShader: GLOW_SPRITE_FRAG,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.name = name;
  parent.add(pts);
  return { pts, uniforms: mat.uniforms, mat };
}

function buildIndoorParticles(parent, loopCount, burstCount, rng) {
  const count = loopCount + burstCount;
  const pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const col = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const vel = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const life = new THREE.BufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const acc = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < count; i++) life.setXYZW(i, -9999, 1, 0, rng());
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', pos);
  geo.setAttribute('color', col);
  geo.setAttribute('aVel', vel);
  geo.setAttribute('aLife', life);
  geo.setAttribute('aAcc', acc);
  const uniforms = { uTime: { value: 0 }, uPixel: { value: 0.001 }, uLoopCount: { value: loopCount } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: FX_PARTICLE_VERT,
    fragmentShader: FX_PARTICLE_FRAG,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.name = 'interior_particles';
  pts.frustumCulled = false;
  parent.add(pts);

  let cursor = 0;
  function emit(origin, velocity, colorRGB, start, dur, size, gravity = 0, swirl = 0.08, mode = 0) {
    pos.setXYZ(cursor, origin[0], origin[1], origin[2]);
    vel.setXYZ(cursor, velocity[0], velocity[1], velocity[2]);
    col.setXYZ(cursor, colorRGB[0], colorRGB[1], colorRGB[2]);
    life.setXYZW(cursor, start, dur, size, rng());
    acc.setXYZ(cursor, gravity, swirl, mode);
    // The first slots are permanently reserved for the looping ambient particles.
    if (++cursor === count) cursor = loopCount;
  }
  function flush() {
    pos.needsUpdate = true;
    vel.needsUpdate = true;
    col.needsUpdate = true;
    life.needsUpdate = true;
    acc.needsUpdate = true;
  }
  return { pts, uniforms, emit, flush };
}

// ---------------------------------------------------------------- PUBLIC ENTRYPOINT
export function buildPalaceInteriors(scene, palaceTextures = null) {
  const group = new THREE.Group();
  group.name = 'palace_interiors';
  scene.add(group);

  // Three independent per-room sub-groups (identity local transforms -> 100% unchanged world coords!)
  const ballroomGroup = new THREE.Group();
  ballroomGroup.name = 'ballroomGroup';
  const conservatoryGroup = new THREE.Group();
  conservatoryGroup.name = 'conservatoryGroup';
  const salonGroup = new THREE.Group();
  salonGroup.name = 'salonGroup';
  group.add(ballroomGroup, conservatoryGroup, salonGroup);

  const rng = mulberry32(92026);
  const pTex = palaceTextures || createPalaceTextures();
  const runnerTex = createRunnerCarpetTex();
  const mirrorTex = createVersaillesMirrorTex();

  const sharedMats = createInteriorMaterials();
  const pickables = [];

  const ballBatch = createBatcher(sharedMats);
  const consBatch = createBatcher(sharedMats);
  const salonBatch = createBatcher(sharedMats);

  const ballVol = createVolumetricCollector();
  const consVol = createVolumetricCollector();
  const salonVol = createVolumetricCollector();

  const ballCrystals = [], consCrystals = [], salonCrystals = [];
  const ballOrnaments = [], consOrnaments = [], salonOrnaments = [];
  const ballBooks = [], consBooks = [], salonBooks = [];
  const ballSprites = [], consSprites = [], salonSprites = [];

  const baseCtx = { rng, palaceTextures: pTex, runnerTex, mirrorTex, pickables };
  const { ballFire, organRings, ballroomMats } = buildBallroom(ballroomGroup, ballBatch, {
    ...baseCtx, crystals: ballCrystals, ornaments: ballOrnaments, books: ballBooks, glowSprites: ballSprites, volGlow: ballVol,
  });
  const {
    waterUniforms, waterArcs, fountainStar, lilyLanterns, lilyLanternMeta, conservatoryCloseDetail,
  } = buildConservatory(conservatoryGroup, consBatch, {
    ...baseCtx, crystals: consCrystals, ornaments: consOrnaments, books: consBooks, glowSprites: consSprites, volGlow: consVol,
  });
  const { salonFire, mugPts, catRig, hearthBounce, salonWoodMat } = buildSalon(salonGroup, salonBatch, {
    ...baseCtx, crystals: salonCrystals, ornaments: salonOrnaments, books: salonBooks, glowSprites: salonSprites, volGlow: salonVol,
  });

  // Shared hearth shader material split across Ballroom (layers 0..2 -> uFlares.x) & Salon (layers 3..5 -> uFlares.y)
  const fireUniforms = { uTime: { value: 0 }, uFlares: { value: new THREE.Vector2() } };
  const fireMat = new THREE.ShaderMaterial({
    uniforms: fireUniforms,
    vertexShader: FIRE_VERT,
    fragmentShader: FIRE_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  createFlameMesh(ballroomGroup, [ballFire], { sharedMat: fireMat, layerBase: 0, name: 'ballroom_hearth_flame' });
  createFlameMesh(salonGroup, [salonFire], { sharedMat: fireMat, layerBase: 1, name: 'salon_hearth_flame' });

  ballBatch.bake(ballroomGroup, 'ballroom');
  consBatch.bake(conservatoryGroup, 'conservatory');
  salonBatch.bake(salonGroup, 'salon');
  const mats = sharedMats;

  // Shared volumetric glow shader material baked per room
  const volUniforms = { uTime: { value: 0 }, uRoomGain: { value: new THREE.Vector3(1, 1, 1) } };
  const volMat = new THREE.ShaderMaterial({
    uniforms: volUniforms,
    vertexShader: VOL_GLOW_VERT,
    fragmentShader: VOL_GLOW_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  ballVol.bake(ballroomGroup, volMat, 'ballroom_volumetric_glow');
  consVol.bake(conservatoryGroup, volMat, 'conservatory_volumetric_glow');
  salonVol.bake(salonGroup, volMat, 'salon_volumetric_glow');
  const volSys = { uniforms: volUniforms };

  // Instanced Multi-Faceted Sparkling Venetian Crystals (shared geo & material, split per room!)
  const crystalGeo = createFacetedCrystalGeo();
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.08,
    metalness: 0.28,
    flatShading: true,
    envMapIntensity: 1.95,
    emissive: new THREE.Color(0x524228),
    emissiveIntensity: 0.18,
  });
  buildInstancedList(ballroomGroup, crystalGeo, crystalMat, ballCrystals, 'ballroom_crystals');
  buildInstancedList(conservatoryGroup, crystalGeo, crystalMat, consCrystals, 'conservatory_crystals');
  buildInstancedList(salonGroup, crystalGeo, crystalMat, salonCrystals, 'salon_crystals');

  // Instanced Glossy Baubles, Pearls & Citrus Orbs (shared geo & material, split per room!)
  const orbGeo = new THREE.SphereGeometry(1, 6, 5);
  const orbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.24,
    metalness: 0.54,
    envMapIntensity: 1.32,
  });
  buildInstancedList(ballroomGroup, orbGeo, orbMat, ballOrnaments, 'ballroom_ornaments');
  buildInstancedList(conservatoryGroup, orbGeo, orbMat, consOrnaments, 'conservatory_ornaments');
  buildInstancedList(salonGroup, orbGeo, orbMat, salonOrnaments, 'salon_ornaments');

  // Instanced 3D Leather-Bound Books across Salon Bookcases (strictly inside salonGroup!)
  const bookGeo = new THREE.BoxGeometry(1, 1, 1);
  const bookMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.62,
    metalness: 0.10,
    emissive: new THREE.Color(0x321c0e),
    emissiveIntensity: 0.22,
  });
  buildInstancedList(ballroomGroup, bookGeo, bookMat, ballBooks, 'ballroom_books');
  buildInstancedList(conservatoryGroup, bookGeo, bookMat, consBooks, 'conservatory_books');
  buildInstancedList(salonGroup, bookGeo, bookMat, salonBooks, 'salon_books');

  for (const roomGrp of [ballroomGroup, conservatoryGroup, salonGroup]) {
    roomGrp.traverse((mesh) => {
      const mat = mesh.material;
      if (mesh.isMesh && mat.isMeshStandardMaterial && !mat.transparent && mat !== mats.glow) {
        mesh.receiveShadow = true;
      }
    });
  }

  // Ultra-lightweight 10-triangle warm interior backdrops shown ONLY outdoors when the full room is culled,
  // preserving warm candlelit glow through the translucent South Ballroom & West Salon courtyard windows!
  const ballBgCol = createTexturedCollector();
  ballBgCol.addPlane(35.6, 11.9, 0, 5.98, -50.80, 0, 0, 0, 10.5, 3.2);
  ballBgCol.addPlane(13.8, 11.9, -17.80, 5.98, -43.9, 0, Math.PI * 0.5, 0, 4.1, 3.2);
  ballBgCol.addPlane(13.8, 11.9, 17.80, 5.98, -43.9, 0, -Math.PI * 0.5, 0, 4.1, 3.2);
  ballBgCol.addPlane(35.6, 13.8, 0, 0.04, -43.9, -Math.PI * 0.5, 0, 0, 8.0, 3.2);
  ballBgCol.addPlane(35.6, 13.8, 0, 11.94, -43.9, Math.PI * 0.5, 0, 0, 8.0, 3.2);
  const ballroomOutdoorBackdrop = ballBgCol.bake(group, ballroomMats.damaskMat, 'ballroom_outdoor_backdrop');
  if (ballroomOutdoorBackdrop) {
    const cnt = ballroomOutdoorBackdrop.geometry.attributes.position.count;
    const cols = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) {
      cols[i * 3] = 0.88;
      cols[i * 3 + 1] = 0.84;
      cols[i * 3 + 2] = 0.78;
    }
    ballroomOutdoorBackdrop.geometry.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    ballroomOutdoorBackdrop.castShadow = false;
    ballroomOutdoorBackdrop.receiveShadow = false;
    ballroomOutdoorBackdrop.raycast = () => {};
  }

  const salonBgCol = createTexturedCollector();
  salonBgCol.addPlane(18.0, 8.2, 44.04, 4.14, -2.0, 0, -Math.PI * 0.5, 0, 5.0, 2.2);
  salonBgCol.addPlane(13.0, 8.2, 37.52, 4.14, -11.04, 0, 0, 0, 3.6, 2.2);
  salonBgCol.addPlane(13.0, 8.2, 37.52, 4.14, 7.04, 0, Math.PI, 0, 3.6, 2.2);
  salonBgCol.addPlane(13.0, 18.0, 37.52, 0.04, -2.0, -Math.PI * 0.5, 0, 0, 3.6, 5.0);
  salonBgCol.addPlane(13.0, 18.0, 37.52, 8.24, -2.0, Math.PI * 0.5, 0, 0, 3.6, 5.0);
  const salonOutdoorBackdrop = salonBgCol.bake(group, salonWoodMat, 'salon_outdoor_backdrop');
  if (salonOutdoorBackdrop) {
    salonOutdoorBackdrop.castShadow = false;
    salonOutdoorBackdrop.receiveShadow = false;
    salonOutdoorBackdrop.raycast = () => {};
  }

  // Flickering Candles & Fairy Star Sprites (shared shader/uniforms, split cleanly per room!)
  const spriteUniforms = {
    uTime: { value: 0 },
    uPixel: { value: 0.001 },
    uRoomGain: { value: new THREE.Vector3(1, 1, 1) },
  };
  const spriteMat = new THREE.ShaderMaterial({
    uniforms: spriteUniforms,
    vertexShader: GLOW_SPRITE_VERT,
    fragmentShader: GLOW_SPRITE_FRAG,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  buildGlowSprites(ballroomGroup, ballSprites, spriteMat, 'ballroom_candle_sprites');
  buildGlowSprites(conservatoryGroup, consSprites, spriteMat, 'conservatory_candle_sprites');
  buildGlowSprites(salonGroup, salonSprites, spriteMat, 'salon_candle_sprites');
  const spriteSys = { uniforms: spriteUniforms };

  // Continuous Ambient Indoor Particles (1 draw call!):
  // Ballroom sunlit-gold dust motes + Conservatory fountain crystalline water mist & enchanted fireflies + Salon cocoa steam & cozy embers!
  const particles = buildIndoorParticles(group, 360, 560, rng);
  // 1) Ballroom drifting sunlit-gold dust motes floating through chandelier shafts (56 motes)
  for (let i = 0; i < 56; i++) {
    const a = rng() * TAU;
    const rad = 0.4 + rng() * 5.2;
    particles.emit(
      [Math.cos(a) * rad, 1.0 + rng() * 6.2, -44.4 + Math.sin(a) * rad * 0.85],
      [(rng() - 0.5) * 0.06, -0.05 + rng() * 0.12, (rng() - 0.5) * 0.06],
      rng() < 0.7 ? [1.0, 0.86, 0.50] : [1.0, 0.94, 0.76],
      -rng() * 5.0, 4.2 + rng() * 2.8, 0.08 + rng() * 0.07, 0.0, 0.16, 2
    );
  }
  // 2) Conservatory parabolic fountain crystalline water-mist & splash droplets (158 sparkles)
  for (let i = 0; i < 158; i++) {
    const a = rng() * TAU;
    if (i < 96) {
      // Crystalline splash spray droplets rising around the parabolic landing rings (r = 0.80 & 1.54)
      const isLower = i < 56;
      const rad = (isLower ? JET_LANDINGS.lower : JET_LANDINGS.middle) + (rng() - 0.5) * 0.26;
      const y0 = isLower ? 0.64 : 1.68;
      particles.emit(
        [-37.5 + Math.cos(a) * rad, y0, -2.0 + Math.sin(a) * rad],
        [Math.cos(a) * (0.12 + rng() * 0.26), 0.44 + rng() * 0.58, Math.sin(a) * (0.12 + rng() * 0.26)],
        rng() < 0.76 ? [0.68, 0.94, 1.0] : [1.0, 0.92, 0.66],
        -rng() * 2.4, 1.15 + rng() * 1.1, 0.072 + rng() * 0.065, -0.78, 0.05, 0
      );
    } else {
      // Soft iridescent floating fountain mist motes shimmering around tiers & crystal lotus star
      const rad = 0.24 + rng() * 1.55;
      particles.emit(
        [-37.5 + Math.cos(a) * rad, 0.75 + rng() * 2.45, -2.0 + Math.sin(a) * rad],
        [Math.cos(a) * (0.08 + rng() * 0.12), 0.14 + rng() * 0.22, Math.sin(a) * (0.08 + rng() * 0.12)],
        rng() < 0.68 ? [0.58, 0.90, 1.0] : [1.0, 0.88, 0.58],
        -rng() * 3.6, 2.2 + rng() * 1.6, 0.095 + rng() * 0.075, -0.14, 0.12, 2
      );
    }
  }
  // 3) Enchanted floating champagne-aqua firefly spirit motes drifting through Conservatory air (46 fireflies!)
  for (let i = 0; i < 46; i++) {
    particles.emit(
      [-42.8 + rng() * 10.6, 1.3 + rng() * 4.8, -9.2 + rng() * 14.4],
      [(rng() - 0.5) * 0.10, 0.06 + rng() * 0.12, (rng() - 0.5) * 0.10],
      i % 2 === 0 ? [1.0, 0.88, 0.52] : [0.48, 0.96, 0.88],
      -rng() * 5.0, 3.8 + rng() * 2.6, 0.11 + rng() * 0.08, 0.0, 0.22, 2
    );
  }
  // 4) Delicate wispy hot-cocoa steam curls over the 4 Salon porcelain teacups (28 wisps)
  for (let i = 0; i < 28; i++) {
    const [mx, mz] = mugPts[i % mugPts.length];
    particles.emit(
      [mx + (rng() - 0.5) * 0.035, 0.79, mz + (rng() - 0.5) * 0.035],
      [(rng() - 0.5) * 0.04, 0.22 + rng() * 0.12, (rng() - 0.5) * 0.04],
      [0.88, 0.80, 0.70],
      -rng() * 2.4, 1.8 + rng() * 1.0, 0.10 + rng() * 0.08, 0.02, 0.08, 1
    );
  }
  // 5) Cozy rising hearth ember motes in both fireplaces (72 motes: 32 Ballroom + 40 Salon)
  for (let i = 0; i < 72; i++) {
    const isBall = i < 32;
    const ox = isBall ? -17.02 : 43.08;
    const oz = isBall ? -43.0 : -2.0;
    particles.emit(
      [ox + (rng() - 0.5) * 0.25, 0.45 + rng() * 0.65, oz + (rng() - 0.5) * 1.15],
      [(isBall ? 0.12 : -0.14) + (rng() - 0.5) * 0.14, 0.46 + rng() * 0.54, (rng() - 0.5) * 0.18],
      [1.0, 0.58 + rng() * 0.32, 0.16],
      -rng() * 2.2, 1.3 + rng() * 1.2, 0.085 + rng() * 0.065, -0.05, 0.12, 0
    );
  }
  particles.flush();

  // 5 Smartly Managed Interior PointLights + 3 Zero-Shadow Gobo Cookie SpotLights (ALL visible=false when outdoors -> 0 outdoor GPU cost!)
  const archedWindowCookieTex = createArchedWindowCookieTex();
  const chandelierPoolCookieTex = createChandelierPoolCookieTex();

  const lights = {
    ballroomMain: new THREE.PointLight(0xffcb80, 0, 26, 1.55),
    ballroomHearth: new THREE.PointLight(0xff8430, 0, 17, 1.48),
    conservatory: new THREE.PointLight(0xffd496, 0, 19, 1.52),
    salonMain: new THREE.PointLight(0xffd296, 0, 28, 1.24),
    salonHearth: new THREE.PointLight(0xff9e4e, 0, 18.0, 1.36),
  };
  lights.ballroomMain.name = 'Palace_ballroomMain';
  lights.ballroomHearth.name = 'Palace_ballroomHearth';
  lights.conservatory.name = 'Palace_conservatoryMain';
  lights.salonMain.name = 'Palace_salonMain';
  lights.salonHearth.name = 'Palace_salonHearth';

  // Place ballroomMain cleanly south of chandelier stem so Royal Tapestry crown & chandelier hub never blow out
  lights.ballroomMain.position.set(0, 5.15, -41.6);
  lights.ballroomHearth.position.set(-14.6, 2.1, -43.0);
  lights.conservatory.position.set(-37.5, 4.35, -2.0);
  // Shift salonMain off the z=-2.0 camera-to-table reflection axis & tuck salonHearth inside firebox throat
  lights.salonMain.position.set(36.6, 6.20, -3.5);
  lights.salonHearth.position.set(42.25, 1.48, -2.0);
  Object.values(lights).forEach((l) => {
    l.visible = false;
    group.add(l);
  });

  // Cool silver-blue Moonlit Arched-Window Pane Cookie SpotLight aimed steeply onto right marble floor, urn tree & piano (ZERO rear-wall spill!)
  const ballroomMoonSpot = new THREE.SpotLight(0x88b8ff, 0, 15.2, 0.34, 0.34, 1.12);
  ballroomMoonSpot.name = 'Palace_ballroomMoonGobo';
  ballroomMoonSpot.castShadow = false;
  ballroomMoonSpot.map = archedWindowCookieTex;
  ballroomMoonSpot.position.set(11.0, 8.2, -37.2);
  ballroomMoonSpot.target.position.set(4.6, 0.04, -42.4);
  ballroomMoonSpot.visible = false;
  group.add(ballroomMoonSpot);
  group.add(ballroomMoonSpot.target);

  // Rich warm golden Radial Chandelier Light Pool SpotLight focusing on the central Calacatta marble floor & Grand Staircase
  const ballroomChandelierSpot = new THREE.SpotLight(0xffc970, 0, 16.0, 0.54, 0.64, 1.12);
  ballroomChandelierSpot.name = 'Palace_ballroomChandelierPool';
  ballroomChandelierSpot.castShadow = false;
  ballroomChandelierSpot.map = chandelierPoolCookieTex;
  ballroomChandelierSpot.position.set(0, 7.65, -43.9);
  ballroomChandelierSpot.target.position.set(0, 0.04, -45.2);
  ballroomChandelierSpot.visible = false;
  group.add(ballroomChandelierSpot);
  group.add(ballroomChandelierSpot.target);

  // Cool silver-blue Moonlit Glass-Vault Cookie SpotLight slanting across the Conservatory Venetian mosaic floor & fountain
  const conservatoryMoonSpot = new THREE.SpotLight(0x7eb6ff, 0, 19.5, 0.48, 0.24, 1.12);
  conservatoryMoonSpot.name = 'Palace_conservatoryMoonGobo';
  conservatoryMoonSpot.castShadow = false;
  conservatoryMoonSpot.map = archedWindowCookieTex;
  conservatoryMoonSpot.position.set(-32.0, 6.8, 3.8);
  conservatoryMoonSpot.target.position.set(-38.6, 0.04, -3.2);
  conservatoryMoonSpot.visible = false;
  group.add(conservatoryMoonSpot);
  group.add(conservatoryMoonSpot.target);

  const allSpotLights = { ballroomMoonSpot, ballroomChandelierSpot, conservatoryMoonSpot };

  // Reusable scratch objects for zero-GC floating water-lily lantern animation
  const lilyMat4 = new THREE.Matrix4();
  const lilyPos = new THREE.Vector3();
  const lilyQuat = new THREE.Quaternion();
  const lilyEuler = new THREE.Euler();
  const lilyScale = new THREE.Vector3();
  const starBlue = fountainStar.material.emissive.clone();
  const prism = new THREE.Color();

  // Interactive flare state
  const state = {
    time: 0,
    ballroomMix: 0,
    conservatoryMix: 0,
    salonMix: 0,
    wasBallroom: false,
    wasConservatory: false,
    wasSalon: false,
    chandelierBoost: 0,
    pianoStart: -10,
    organStart: -10,
    ballHearthFlare: 0,
    fountainStart: -10,
    spinOffset: 0,
    salonHearthFlare: 0,
    cocoaBoost: 0,
    catStart: -10,
  };

  // Outdoor warm candlelit stand-in emissives for Ballroom (visible through the 4 clear-glass South arched bays with 0 outdoor PointLights!)
  const BALL_OUTDOOR_WARM = new THREE.Color(0x8c521c);
  const BALL_OUTDOOR_CRIMSON = new THREE.Color(0x6e2412);
  const BALL_INDOOR_EMISSIVE = {
    floorMat: { col: new THREE.Color(0x1e160d), inten: 0.03 },
    runnerMat: { col: new THREE.Color(0x28070c), inten: 0.10 },
    damaskMat: { col: new THREE.Color(0x1f160c), inten: 0.03 },
    velvetDrapeMat: { col: new THREE.Color(0x28060c), inten: 0.14 },
    ceilMat: { col: new THREE.Color(0x241a0e), inten: 0.07 },
    tapMat: { col: new THREE.Color(0x2c100b), inten: 0.14 },
  };
  function syncBallroomStandin(isBall, wg = 1.0) {
    if (isBall) {
      for (const [k, cfg] of Object.entries(BALL_INDOOR_EMISSIVE)) {
        const m = ballroomMats[k];
        if (!m) continue;
        m.emissive.copy(cfg.col);
        m.emissiveIntensity = cfg.inten;
      }
    } else {
      ballroomMats.damaskMat.emissive.copy(BALL_OUTDOOR_WARM);
      ballroomMats.damaskMat.emissiveIntensity = 0.36 * wg;
      ballroomMats.floorMat.emissive.copy(BALL_OUTDOOR_WARM);
      ballroomMats.floorMat.emissiveIntensity = 0.24 * wg;
      ballroomMats.ceilMat.emissive.copy(BALL_OUTDOOR_WARM);
      ballroomMats.ceilMat.emissiveIntensity = 0.32 * wg;
      ballroomMats.tapMat.emissive.copy(BALL_OUTDOOR_WARM);
      ballroomMats.tapMat.emissiveIntensity = 0.28 * wg;
      ballroomMats.runnerMat.emissive.copy(BALL_OUTDOOR_CRIMSON);
      ballroomMats.runnerMat.emissiveIntensity = 0.24 * wg;
      ballroomMats.velvetDrapeMat.emissive.copy(BALL_OUTDOOR_CRIMSON);
      ballroomMats.velvetDrapeMat.emissiveIntensity = 0.24 * wg;
    }
  }

  const roomsGroups = {
    ballroom: ballroomGroup,
    conservatory: conservatoryGroup,
    salon: salonGroup,
  };

  function isDoorOpenInSet(openDoorsSet, roomId) {
    if (!openDoorsSet) return false;
    if (typeof openDoorsSet.has === 'function') return openDoorsSet.has(roomId);
    if (Array.isArray(openDoorsSet)) return openDoorsSet.includes(roomId);
    if (typeof openDoorsSet === 'object') return !!openDoorsSet[roomId];
    return false;
  }

  let explicitVisibility = false;

  function applyOutdoorCompact(isOutdoors, openDoorsSet = null) {
    if (isOutdoors) {
      const ballOpen = isDoorOpenInSet(openDoorsSet, 'ballroom');
      const consOpen = isDoorOpenInSet(openDoorsSet, 'conservatory');
      const salOpen = isDoorOpenInSet(openDoorsSet, 'salon');
      ballroomGroup.visible = ballOpen;
      conservatoryGroup.visible = true;
      if (conservatoryCloseDetail) conservatoryCloseDetail.visible = consOpen;
      salonGroup.visible = salOpen;
      if (ballroomOutdoorBackdrop) ballroomOutdoorBackdrop.visible = !ballOpen;
      if (salonOutdoorBackdrop) salonOutdoorBackdrop.visible = !salOpen;
    } else {
      ballroomGroup.visible = true;
      conservatoryGroup.visible = true;
      if (conservatoryCloseDetail) conservatoryCloseDetail.visible = true;
      salonGroup.visible = true;
      if (ballroomOutdoorBackdrop) ballroomOutdoorBackdrop.visible = false;
      if (salonOutdoorBackdrop) salonOutdoorBackdrop.visible = false;
    }
  }

  function applyActiveRoomOnly(roomId) {
    if (!roomId) {
      applyOutdoorCompact(true, null);
      return;
    }
    const isBall = roomId === 'ballroom';
    const isCons = roomId === 'conservatory';
    const isSal = roomId === 'salon';
    ballroomGroup.visible = isBall;
    conservatoryGroup.visible = isCons;
    if (conservatoryCloseDetail) conservatoryCloseDetail.visible = isCons;
    salonGroup.visible = isSal;
    if (ballroomOutdoorBackdrop) ballroomOutdoorBackdrop.visible = false;
    if (salonOutdoorBackdrop) salonOutdoorBackdrop.visible = false;
  }

  function setOutdoorCompact(isOutdoors, openDoorsSet = null) {
    explicitVisibility = true;
    applyOutdoorCompact(isOutdoors, openDoorsSet);
  }

  function setActiveRoomOnly(roomId) {
    explicitVisibility = true;
    applyActiveRoomOnly(roomId);
  }

  function setRoomVisibility(activeRoomId, openDoorsSet = null) {
    explicitVisibility = true;
    if (!activeRoomId) {
      applyOutdoorCompact(true, openDoorsSet);
    } else {
      applyActiveRoomOnly(activeRoomId);
    }
  }

  function setActiveRoom(roomId, wg = 1.0) {
    const isBall = roomId === 'ballroom';
    const isCons = roomId === 'conservatory';
    const isSal = roomId === 'salon';

    syncBallroomStandin(isBall, wg);

    // Ensure the active interior is always visible even before external setRoomVisibility calls;
    // when no external caller manages room culling yet, auto-apply compact outdoor / single-room visibility.
    if (!explicitVisibility) {
      if (!roomId) applyOutdoorCompact(true, null);
      else applyActiveRoomOnly(roomId);
    } else if (isBall) {
      ballroomGroup.visible = true;
      if (ballroomOutdoorBackdrop) ballroomOutdoorBackdrop.visible = false;
    } else if (isCons) {
      conservatoryGroup.visible = true;
      if (conservatoryCloseDetail) conservatoryCloseDetail.visible = true;
    } else if (isSal) {
      salonGroup.visible = true;
      if (salonOutdoorBackdrop) salonOutdoorBackdrop.visible = false;
    }

    lights.ballroomMain.visible = isBall;
    lights.ballroomHearth.visible = isBall;
    ballroomMoonSpot.visible = isBall;
    ballroomChandelierSpot.visible = isBall;
    if (!isBall) {
      lights.ballroomMain.intensity = 0;
      lights.ballroomHearth.intensity = 0;
      ballroomMoonSpot.intensity = 0;
      ballroomChandelierSpot.intensity = 0;
    }

    lights.conservatory.visible = isCons;
    conservatoryMoonSpot.visible = isCons;
    if (!isCons) {
      lights.conservatory.intensity = 0;
      conservatoryMoonSpot.intensity = 0;
    }

    if (!isSal) hearthBounce.value = 0;
    lights.salonMain.visible = isSal;
    lights.salonHearth.visible = isSal;
    if (!isSal) {
      lights.salonMain.intensity = 0;
      lights.salonHearth.intensity = 0;
    }
  }
  // Initialize outdoor state immediately so frozen frame-0 plaza views have warm Ballroom windows, compact outdoor tris & 0 outdoor PointLights
  setActiveRoom(null, 1.0);

  function triggerProp(propInfo, t) {
    if (!propInfo) return;
    const now = Number.isFinite(t) ? t : state.time;
    const { room, kind } = propInfo;

    if (room === 'ballroom' && kind === 'chandelier') {
      state.chandelierBoost = 1.0;
      for (let i = 0; i < 180; i++) {
        const a = rng() * TAU;
        const ring = rng() < 0.5 ? 2.50 : (rng() < 0.7 ? 1.76 : 1.04);
        const r = ring * (0.75 + rng() * 0.35);
        const y0 = 6.5 + rng() * 2.1;
        particles.emit(
          [Math.cos(a) * r, y0, -44.4 + Math.sin(a) * r],
          [(rng() - 0.5) * 0.65, -0.45 - rng() * 0.65, (rng() - 0.5) * 0.65],
          rng() < 0.72 ? [1.0, 0.86, 0.48] : [1.0, 0.97, 0.88],
          now + rng() * 0.35, 2.4 + rng() * 1.4, 0.20 + rng() * 0.14, -0.52, 0.18, 0
        );
      }
      particles.flush();
    } else if (room === 'ballroom' && kind === 'organ') {
      state.organStart = now;
    } else if (room === 'ballroom' && kind === 'piano') {
      state.pianoStart = now;
      // Eight attacks in 3/4. The last wake reaches the chandelier at 3.5 seconds.
      [0, 1, 2, 3, 4, 4.5, 5, 6].forEach((beat, i) => {
        const start = 0.36 * beat;
        const duration = Math.min(2.10, 3.5 - start - 0.32);
        const origin = [5.88 - 0.03 * i, 1.19, -43.76 + 0.08 * (i % 3)];
        const phase = [(i % 2) * Math.PI, 0, 0];
        particles.emit(origin, phase, [1, 0.76, 0.28], now + start, duration, 0.46, 0, 0, 4);
        for (let j = 1; j <= 48; j++) {
          const tail = j / 48;
          const color = [1 - tail * 0.82, 0.62 * (1 - tail), 0.16 * (1 - tail)];
          particles.emit(origin, phase, color, now + start + tail * 0.32, duration,
            j % 12 === 0 ? 0.27 : 0.13, 0, 0, 3);
        }
      });
      particles.flush();
    } else if (room === 'ballroom' && kind === 'hearth') {
      state.ballHearthFlare = 1.0;
      for (let i = 0; i < 130; i++) {
        particles.emit(
          [-16.95 + (rng() - 0.5) * 0.35, 0.45 + rng() * 0.85, -43.0 + (rng() - 0.5) * 1.6],
          [0.65 + rng() * 1.35, 0.85 + rng() * 1.55, (rng() - 0.5) * 0.95],
          rng() < 0.6 ? [1.0, 0.62, 0.18] : [1.0, 0.88, 0.42],
          now + rng() * 0.22, 1.4 + rng() * 1.1, 0.18 + rng() * 0.14, -0.35, 0.20, 0
        );
      }
      particles.flush();
    } else if (room === 'conservatory' && kind === 'fountain') {
      state.spinOffset = (fountainStar.rotation.y - state.time * 0.48) % TAU;
      state.fountainStart = now;
      const prismCols = [[0.45, 0.96, 1.0], [1.0, 0.86, 0.52], [0.76, 0.84, 1.0], [0.55, 1.0, 0.82]];
      for (let i = 0; i < 190; i++) {
        const a = rng() * TAU;
        const rad = 0.25 + rng() * 1.4;
        particles.emit(
          [-37.5 + Math.cos(a) * rad, 0.9 + rng() * 2.2, -2.0 + Math.sin(a) * rad],
          [Math.cos(a) * (0.45 + rng() * 0.95), 0.75 + rng() * 1.35, Math.sin(a) * (0.45 + rng() * 0.95)],
          prismCols[i % prismCols.length],
          now + (i % 6) * 0.48 + rng() * 0.14, 1.0 + rng() * 0.46, 0.22 + rng() * 0.16, -0.96, 0.18, 0
        );
      }
      particles.flush();
    } else if (room === 'salon' && (kind === 'hearth' || kind === 'cocoa')) {
      state.salonHearthFlare = 1.0;
      if (kind === 'cocoa') state.cocoaBoost = 1.0;
      for (let i = 0; i < 90; i++) {
        particles.emit(
          [43.05 + (rng() - 0.5) * 0.3, 0.45 + rng() * 0.8, -2.0 + (rng() - 0.5) * 1.5],
          [-0.55 - rng() * 1.25, 0.85 + rng() * 1.35, (rng() - 0.5) * 0.85],
          rng() < 0.65 ? [1.0, 0.64, 0.20] : [1.0, 0.88, 0.44],
          now + rng() * 0.25, 1.4 + rng() * 1.0, 0.18 + rng() * 0.14, -0.32, 0.18, 0
        );
      }
      for (let i = 0; i < 110; i++) {
        const [mx, mz] = mugPts[i % mugPts.length];
        particles.emit(
          [mx + (rng() - 0.5) * 0.24, 0.78 + rng() * 0.15, mz + (rng() - 0.5) * 0.24],
          [(rng() - 0.5) * 0.35, 0.65 + rng() * 0.85, (rng() - 0.5) * 0.35],
          i % 3 === 0 ? [1.0, 0.94, 0.78] : [1.0, 0.80, 0.44],
          now + rng() * 0.35, 1.9 + rng() * 1.2, 0.20 + rng() * 0.16, 0.02, 0.26, i % 4 === 0 ? 1 : 0
        );
      }
      particles.flush();
    } else if (room === 'salon' && kind === 'cat') {
      state.catStart = now;
      const [cx, cy, cz] = catRig.worldPos;
      // Each heart drifts as a unit so its outline stays legible from the salon door.
      for (let h = 0; h < 3; h++) {
        const scale = 0.016 - 0.003 * h;
        for (let i = 0; i < 32; i++) {
          const u = i * TAU / 32;
          const hx = 16 * Math.pow(Math.sin(u), 3) * scale;
          const hy = (13 * Math.cos(u) - 5 * Math.cos(2*u) - 2 * Math.cos(3*u) - Math.cos(4*u)) * scale;
          particles.emit(
            [cx - 0.08, cy + 0.48 + hy, cz + hx], [-0.04, 0.70, (h - 1) * 0.17],
            i % 3 ? [1, 0.55, 0.36] : [1, 0.84, 0.32],
            now + 0.16 + h * 0.58, 1.9, scale * 10, -0.07, 0, 0
          );
        }
      }
      // Swirling warm golden purr sparkle motes
      for (let i = 0; i < 58; i++) {
        const a = rng() * TAU;
        const rad = 0.08 + rng() * 0.42;
        particles.emit(
          [cx + Math.cos(a) * rad, cy + rng() * 0.25, cz + Math.sin(a) * rad],
          [Math.cos(a) * 0.18, 0.48 + rng() * 0.72, Math.sin(a) * 0.18],
          rng() < 0.7 ? [1.0, 0.84, 0.46] : [1.0, 0.76, 0.68],
          now + rng() * 0.45, 1.7 + rng() * 1.1, 0.16 + rng() * 0.12, 0.03, 0.24, 0
        );
      }
      particles.flush();
    }
  }

  function update(t, dt, activeRoomId, cur, pixel) {
    const time = Number.isFinite(t) ? t : state.time;
    const step = clamp(Number.isFinite(dt) ? dt : 0.016, 0, 0.05);
    const px = Number.isFinite(pixel) && pixel > 0 ? pixel : 0.001;
    state.time = time;

    const isBall = activeRoomId === 'ballroom';
    const isCons = activeRoomId === 'conservatory';
    const isSal = activeRoomId === 'salon';

    if (isBall && !state.wasBallroom) state.ballroomMix = 1.0;
    else state.ballroomMix = damp(state.ballroomMix, isBall ? 1 : 0, isBall ? 8.0 : 5.0, step);
    if (isCons && !state.wasConservatory) state.conservatoryMix = 1.0;
    else state.conservatoryMix = damp(state.conservatoryMix, isCons ? 1 : 0, isCons ? 8.0 : 5.0, step);
    if (isSal && !state.wasSalon) state.salonMix = 1.0;
    else state.salonMix = damp(state.salonMix, isSal ? 1 : 0, isSal ? 8.0 : 5.0, step);
    state.wasBallroom = isBall;
    state.wasConservatory = isCons;
    state.wasSalon = isSal;

    state.chandelierBoost = damp(state.chandelierBoost, 0, 0.85, step);
    const organAge = time - state.organStart;
    organRings.visible = organAge >= 0 && organAge < 4.5;
    if (organRings.visible) organRings.material.uniforms.uAge.value = organAge;
    const pianoBoost = 1 - smooth(2.16, 3.5, time - state.pianoStart);
    state.ballHearthFlare = damp(state.ballHearthFlare, 0, 1.05, step);
    const ballet = clamp(time - state.fountainStart, 0, 4);
    const envelope = smooth(0, 0.32, ballet) * (1 - smooth(3.25, 4, ballet));
    const beat = TAU * ballet / 0.48;
    const fountainPulse = envelope * (0.72 + 0.28 * Math.cos(beat));
    state.salonHearthFlare = damp(state.salonHearthFlare, 0, 1.05, step);
    state.cocoaBoost = damp(state.cocoaBoost, 0, 0.90, step);
    const pet = time - state.catStart;
    const catPurr = smooth(0, 0.18, pet) * (1 - smooth(2, 3.2, pet));

    const wg = cur && typeof cur.windowGain === 'number' ? clamp(cur.windowGain, 0.6, 1.25) : 1.0;

    const flickA = 0.89 + 0.11 * Math.sin(time * 9.3) + 0.05 * Math.sin(time * 17.1 + 1.2);
    const flickB = 0.90 + 0.10 * Math.sin(time * 8.7 + 2.4) + 0.05 * Math.sin(time * 15.9);

    // Strictly cull every inactive room's lights (`visible = false`) so outdoor pixels pay ZERO interior light loop cost!
    setActiveRoom(activeRoomId, wg);

    if (isBall) {
      lights.ballroomMain.intensity = 6.8 * state.ballroomMix * wg * (1 + 0.24 * state.chandelierBoost + 0.14 * pianoBoost);
      lights.ballroomHearth.intensity = 12.2 * state.ballroomMix * flickA * (1 + 0.55 * state.ballHearthFlare);
      ballroomChandelierSpot.intensity = 88.0 * state.ballroomMix * wg * (1 + 0.34 * state.chandelierBoost + 0.18 * pianoBoost);
      ballroomMoonSpot.intensity = 104.0 * state.ballroomMix * wg;
    }
    if (isCons) {
      lights.conservatory.intensity = 6.2 * state.conservatoryMix * wg * (1 + 0.34 * fountainPulse);
      conservatoryMoonSpot.intensity = 86.0 * state.conservatoryMix * wg;
    }
    if (isSal) {
      hearthBounce.value = state.salonMix * (0.48 + 0.84 * (flickB - 0.90)
        + 0.06 * Math.sin(time * 2.37) + 0.26 * state.salonHearthFlare);
      lights.salonMain.intensity = 28.0 * state.salonMix * wg * (1 + 0.14 * state.cocoaBoost + 0.10 * catPurr);
      lights.salonHearth.intensity = 14.2 * state.salonMix * flickB * (1 + 0.36 * state.salonHearthFlare + 0.12 * state.cocoaBoost + 0.14 * catPurr);
    }

    fireUniforms.uTime.value = time;
    fireUniforms.uFlares.value.set(state.ballHearthFlare, state.salonHearthFlare);
    waterUniforms.uTime.value = time;
    waterUniforms.uPulse.value = fountainPulse;

    // Integrate two extra revolutions analytically, preserving idle speed at both ends.
    fountainStar.rotation.y = time * 0.48 + state.spinOffset + 2 * TAU * smooth(0, 4, ballet);
    fountainStar.position.y = 3.36 + Math.sin(time * 2.0) * 0.04 + 0.08 * fountainPulse;
    prism.setHSL((0.53 + ballet * 0.31) % 1, 0.78, 0.64);
    fountainStar.material.emissive.copy(starBlue).lerp(prism, envelope);
    fountainStar.material.emissiveIntensity = 0.30 + 0.94 * fountainPulse;
    for (let tier = 0; tier < 3; tier++) {
      waterArcs.morphTargetInfluences[tier] = envelope * (0.62 + 0.38 * Math.cos(beat - tier * TAU / 3));
    }
    waterArcs.material.opacity = 0.50 + 0.30 * fountainPulse;
    waterArcs.material.emissiveIntensity = 0.34 + 1.45 * fountainPulse;

    // Gentle circular ripple drift & water bobbing for the 6 glowing Conservatory crystal water-lily lanterns!
    if (lilyLanterns) {
      const pulseLift = 0.024 * fountainPulse;
      lilyLanterns.material.emissiveIntensity = 0.36 + 0.92 * fountainPulse;
      for (let i = 0; i < lilyLanternMeta.length; i++) {
        const m = lilyLanternMeta[i];
        const ang = m.baseAng + time * m.speed;
        const rad = m.baseR + 0.045 * Math.sin(time * 0.72 + m.phase);
        const bob = 0.0085 * Math.sin(time * 2.15 + m.phase) + pulseLift * Math.sin(time * 4.5 + m.phase);
        lilyPos.set(-37.5 + Math.cos(ang) * rad, 0.622 + bob, -2.0 + Math.sin(ang) * rad);
        lilyEuler.set(
          0.045 * Math.sin(time * 1.7 + m.phase),
          ang + time * 0.18,
          0.045 * Math.cos(time * 1.5 + m.phase)
        );
        lilyQuat.setFromEuler(lilyEuler);
        const bloom = envelope * (0.20 + 0.09 * Math.cos(beat - m.baseAng));
        lilyScale.set(1 + bloom, 1 - 0.42 * bloom, 1 + bloom).multiplyScalar(m.scale);
        lilyMat4.compose(lilyPos, lilyQuat, lilyScale);
        lilyLanterns.setMatrixAt(i, lilyMat4);
      }
      lilyLanterns.instanceMatrix.needsUpdate = true;
    }

    // Cozy sleeping winter cat animation: slow soothing rib breathing + occasional ear twitch + happy stretch & purr!
    if (catRig) {
      const breath = Math.sin(time * 1.65);
      const stretch = smooth(0, 0.85, pet) * (1 - smooth(1.2, 2.85, pet));
      catRig.body.scale.set(
        1 + breath * 0.020 + stretch * 0.13,
        1 + breath * 0.058 + stretch * 0.22,
        1 + breath * 0.026 - stretch * 0.05
      );
      catRig.body.position.y = stretch * 0.032;

      catRig.head.position.set(0.185 + stretch * 0.035, 0.135 + stretch * 0.068, 0.045);
      catRig.head.rotation.set(
        0.08 - stretch * 0.20 + Math.sin(time * 15.0) * 0.025 * catPurr,
        0.34 + stretch * 0.18,
        -0.16 + stretch * 0.26
      );

      const twitchWave = Math.pow(Math.max(0, Math.sin(time * 0.73) * Math.sin(time * 2.91 + 0.8)), 10);
      const wiggle = Math.sin(pet * 17) * catPurr * (1 - smooth(0.7, 1.6, pet));
      catRig.ear.rotation.z = twitchWave * 0.42 * Math.sin(time * 34.0) + stretch * 0.24 + wiggle * 0.30;
      catRig.ear.rotation.x = -stretch * 0.16;
    }

    const bGain = mix(0.62, 0.80, state.ballroomMix) + 0.22 * state.chandelierBoost;
    const cGain = mix(0.64, 0.82, state.conservatoryMix) + 0.22 * fountainPulse;
    const sGain = mix(0.64, 0.84, state.salonMix) + 0.20 * state.cocoaBoost;

    spriteSys.uniforms.uTime.value = time;
    spriteSys.uniforms.uPixel.value = px;
    spriteSys.uniforms.uRoomGain.value.set(bGain, cGain, sGain);

    if (volSys) {
      volSys.uniforms.uTime.value = time;
      volSys.uniforms.uRoomGain.value.set(
        mix(0.45, 1.0, state.ballroomMix) * (1 + 0.30 * state.chandelierBoost),
        mix(0.45, 1.0, state.conservatoryMix),
        mix(0.45, 1.0, state.salonMix) * (0.94 + 0.06 * flickB)
      );
    }

    particles.uniforms.uTime.value = time;
    particles.uniforms.uPixel.value = px;
  }

  return {
    group,
    rooms: PALACE_ROOMS,
    roomsGroups,
    pickables,
    triggerProp,
    setActiveRoom,
    setOutdoorCompact,
    setActiveRoomOnly,
    setRoomVisibility,
    update,
    lights: { ...lights, ...allSpotLights },
  };
}
