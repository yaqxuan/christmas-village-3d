// Grand European Winter Imperial Palace Estate (Cour d'Honneur) exterior complex.
// Built with hollow architectural shells around the 3 enterable interiors in palace_interiors.js,
// procedural PBR ashlar limestone / scalloped slate roof / gilded baroque frieze textures with
// world-space UV projection, elevated 28.5m crowned Baroque dome, custom architectural facade
// uplight wash shaders, festive spruce swags & velvet bows, ceremonial avenue limestone urn
// planters, glare-free burnished bronze portal transoms, independent ice reflection proxies,
// and strict draw-call batching (<= 32 main draw calls, <= 6 reflection draw calls).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PAL } from './architecture.js';
import { PALACE_WINDOW_GLSL, createPalaceTextures, applyWinterSurface, setWinterUplights, updateWinterSurface } from './palace_textures.js';
import { I, clamp, damp, mix, mulberry32, smooth } from './util.js';

const TAU = Math.PI * 2;

// ---------------------------------------------------------------- geometry batching & world-UV helpers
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
      uvs[i * 2] = pos.getX(i) * 0.25 + pos.getZ(i) * 0.25;
      uvs[i * 2 + 1] = pos.getY(i) * 0.25;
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

// Living windows: every warmGlow piece gets a constant per-piece seed plus its own 0..1 pane UV,
// so a pane never splits into two brightness cells the way a world-grid hash would.
// aWin = (seed, kind: 0 lantern / 1 flat pane / 2 pane with an indoor figure, u, v)
function attachWindowSeed(geo, matrix) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const sx = Math.max(1e-4, bb.max.x - bb.min.x);
  const sy = Math.max(1e-4, bb.max.y - bb.min.y);
  const sz = bb.max.z - bb.min.z;
  const isPane = sz < 0.03 * Math.max(sx, sy) && Math.min(sx, sy) > 0.20;
  const c = new THREE.Vector3();
  bb.getCenter(c);
  if (matrix) c.applyMatrix4(matrix);
  const h = Math.sin(c.x * 12.9898 + c.y * 78.233 + c.z * 37.719) * 43758.5453;
  const seed = h - Math.floor(h);
  const pos = geo.attributes.position;
  const arr = new Float32Array(pos.count * 4);
  const size = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
  for (let i = 0; i < pos.count; i++) {
    size.setXY(i, sx, sy);
    arr[i * 4] = seed;
    arr[i * 4 + 1] = isPane ? 1 : 0;
    arr[i * 4 + 2] = (pos.getX(i) - bb.min.x) / sx;
    arr[i * 4 + 3] = (pos.getY(i) - bb.min.y) / sy;
  }
  geo.setAttribute('aWinSize', size);
  geo.setAttribute('aWin', new THREE.BufferAttribute(arr, 4));
}

// Pick 3 south-facing hero-visible panes for slowly passing warm indoor silhouettes.
function markWindowFigures(list, count = 3) {
  const cands = [];
  for (const g of list) {
    const a = g.attributes.aWin;
    if (!a || a.getY(0) < 0.5) continue;
    const n = g.attributes.normal;
    if (!n || n.getZ(0) < 0.7) continue;
    const p = g.attributes.position;
    let x = 0;
    let y = 0;
    for (let i = 0; i < p.count; i++) { x += p.getX(i); y += p.getY(i); }
    x /= p.count;
    y /= p.count;
    if (y < 1.5 || g.attributes.aWinSize.getY(0) < 2) continue;
    cands.push({ g, x, y });
  }
  cands.sort((a, b) => a.x - b.x || a.y - b.y);
  if (!cands.length) return 0;
  const picks = new Set();
  for (let k = 0; k < count && picks.size < cands.length; k++) {
    picks.add(Math.min(cands.length - 1, Math.floor(((k + 0.5) / count) * cands.length)));
  }
  for (const idx of picks) {
    const a = cands[idx].g.attributes.aWin;
    for (let i = 0; i < a.count; i++) a.setY(i, 2);
  }
  return picks.size;
}

// World-space box/triplanar UV projection so dressed limestone ashlar & slate tiles never stretch!
function projectWorldBoxUVs(geo, scaleU = 0.24, scaleV = 0.24, slopeBoost = 1.0) {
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
      uvs[i * 2 + 1] = y * scaleV * slopeBoost;
    } else {
      uvs[i * 2] = x * scaleU;
      uvs[i * 2 + 1] = y * scaleV * slopeBoost;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function scaleLatheUVs(geo, repeatU, repeatV) {
  const uv = geo.attributes.uv;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * repeatU, uv.getY(i) * repeatV);
  }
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

function createGeoCollector(uvConfig = {}) {
  const stoneU = uvConfig.stoneU ?? 0.25;
  const stoneV = uvConfig.stoneV ?? 0.25;
  const slateU = uvConfig.slateU ?? 0.28;
  const slateV = uvConfig.slateV ?? 0.32;
  const friezeU = uvConfig.friezeU ?? 0.42;

  const buckets = new Map();
  const colorBuckets = new Set(['garlandRibbon']);

  const add = (key, rawGeo, matrix = null, uvMode = 'auto') => {
    const keepColors = colorBuckets.has(key);
    const geo = normalizeGeo(rawGeo, keepColors);
    if (key === 'warmGlow') attachWindowSeed(geo, matrix);
    if (matrix) geo.applyMatrix4(matrix);
    if (uvMode === 'auto') {
      if (key === 'limestone' || key === 'shadow') {
        projectWorldBoxUVs(geo, stoneU, stoneV, 1.0);
      } else if (key === 'trim') {
        projectWorldBoxUVs(geo, stoneU * 1.15, stoneV * 1.15, 1.0);
      } else if (key === 'slateRoof') {
        projectWorldBoxUVs(geo, slateU, slateV, 1.18);
      }
    }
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
    const g = new THREE.BoxGeometry(w, h, d);
    add(key, g, makeMatrix(x, y, z, ry, rx, rz));
  };

  // Horizontal gilded baroque acanthus frieze box with exact 4:1 aspect-matched U tiling & full [0..1] vertical framing
  const addFriezeBox = (x, y, z, w, h, d, ry = 0, repPerM = null) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const geo = normalizeGeo(g, false);
    const norm = geo.attributes.normal;
    const uv = geo.attributes.uv;
    const autoRep = repPerM ?? (1 / (4 * Math.max(h, 0.24)));
    for (let i = 0; i < uv.count; i++) {
      const ax = Math.abs(norm.getX(i));
      const az = Math.abs(norm.getZ(i));
      if (az > 0.5) {
        uv.setX(i, uv.getX(i) * Math.max(1, Math.round(w * autoRep)));
      } else if (ax > 0.5) {
        uv.setX(i, uv.getX(i) * Math.max(1, Math.round(d * autoRep)));
      } else {
        uv.setX(i, uv.getX(i) * Math.max(1, Math.round(w * autoRep)));
      }
    }
    geo.applyMatrix4(makeMatrix(x, y, z, ry));
    if (!buckets.has('gildedFrieze')) buckets.set('gildedFrieze', []);
    buckets.get('gildedFrieze').push(geo);
  };

  const addCyl = (key, x, y, z, rt, rb, h, seg = 12, open = false, ry = 0, rx = 0, rz = 0, uvMode = 'auto') => {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
    if (uvMode === 'radial') {
      const avgR = Math.max(0.2, (rt + rb) * 0.5);
      const circ = TAU * avgR;
      const su = key === 'slateRoof' ? slateU : key === 'gildedFrieze' ? (1 / (4 * Math.max(h, 0.24))) : stoneU;
      const sv = key === 'slateRoof' ? slateV : key === 'gildedFrieze' ? (1 / Math.max(h, 0.2)) : stoneV;
      scaleLatheUVs(g, Math.max(1, Math.round(circ * su)), key === 'gildedFrieze' ? 1 : Math.max(0.5, h * sv));
      add(key, g, makeMatrix(x, y, z, ry, rx, rz), 'keep');
    } else {
      add(key, g, makeMatrix(x, y, z, ry, rx, rz), uvMode);
    }
  };

  const addSphere = (key, x, y, z, rx, ry = rx, rz = rx, ws = 10, hs = 6, phiLen = TAU, thetaLen = Math.PI) => {
    const g = new THREE.SphereGeometry(1, ws, hs, 0, phiLen, 0, thetaLen);
    add(key, g, makeMatrix(x, y, z, 0, 0, 0, rx, ry, rz));
  };

  const addLathe = (key, x, y, z, profile, seg = 12, ry = 0, uvMode = 'auto') => {
    const pts = profile.map(([r, py]) => new THREE.Vector2(r, py));
    const g = new THREE.LatheGeometry(pts, seg);
    if (uvMode === 'radial') {
      let maxR = 0.5;
      let arcLen = 0;
      for (let i = 0; i < profile.length; i++) {
        maxR = Math.max(maxR, profile[i][0]);
        if (i > 0) arcLen += Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]);
      }
      const su = key === 'slateRoof' ? slateU : stoneU;
      const sv = key === 'slateRoof' ? slateV : stoneV;
      const uTiles = Math.max(2, Math.round(TAU * maxR * 0.72 * su));
      const vTiles = Math.max(1, arcLen * sv);
      scaleLatheUVs(g, uTiles, vTiles);
      add(key, g, makeMatrix(x, y, z, ry), 'keep');
    } else {
      add(key, g, makeMatrix(x, y, z, ry), uvMode);
    }
  };

  const addExtrude = (key, shape, depth, x, y, z, ry = 0, rx = 0, rz = 0, curveSegments = 10) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments });
    add(key, g, makeMatrix(x, y, z, ry, rx, rz));
  };

  const addTorus = (key, x, y, z, r, tube, rSeg = 6, tSeg = 16, ry = 0, rx = 0, rz = 0, arc = TAU) => {
    const g = new THREE.TorusGeometry(r, tube, rSeg, tSeg, arc);
    add(key, g, makeMatrix(x, y, z, ry, rx, rz));
  };

  const addPlane = (key, x, y, z, w, h, ry = 0, rx = 0, rz = 0, uvMode = 'auto') => {
    const g = new THREE.PlaneGeometry(w, h);
    add(key, g, makeMatrix(x, y, z, ry, rx, rz), uvMode);
  };

  const mergeAll = (parent, materialMap, namePrefix = 'Palace') => {
    const meshes = {};
    for (const [key, list] of buckets) {
      if (!list.length) continue;
      const mat = materialMap[key];
      if (!mat) {
        for (const g of list) g.dispose();
        continue;
      }
      if (key === 'warmGlow') markWindowFigures(list, 3);
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = `${namePrefix}_${key}`;
      parent.add(mesh);
      meshes[key] = mesh;
    }
    return meshes;
  };

  return {
    buckets, add, addColored, addBox, addFriezeBox, addCyl,
    addSphere, addLathe, addExtrude, addTorus, addPlane, mergeAll,
  };
}

// ---------------------------------------------------------------- custom architectural facade uplight wash shader (1 draw call!)
const UPLIGHT_VERT = /* glsl */`
attribute float aStrength;
attribute float aPhase;
attribute vec2 aCue; // start time, surface (0 wash, 1 dome/pavilion rib, 2 cupola lantern, 3 crown spire star)
uniform float uSymphony;
uniform float uConfessWave;
varying vec2 vCue;
varying vec2 vUv;
varying vec3 vCol;
varying vec3 vWPos;
varying float vStr;
varying float vPhase;
void main() {
  vUv = uv;
  vCol = color;
  vStr = aStrength;
  vPhase = aPhase;
  vCue = aCue;
  // Triple-crown rib, lantern & spire sleeves have literal zero idle fragment cost when resting!
  if (aCue.y > 0.5 && uSymphony < 0.0 && uConfessWave < 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vWPos = vec3(0.0);
    return;
  }
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const UPLIGHT_FRAG = /* glsl */`
uniform float uGain;
uniform vec3 uTint;
uniform float uTime;
uniform float uSymphony;
uniform float uConfessWave;
uniform float uLanternRoom;
varying vec2 vCue;
varying vec2 vUv;
varying vec3 vCol;
varying vec3 vWPos;
varying float vStr;
varying float vPhase;
void main() {
  float x = abs(vUv.x * 2.0 - 1.0);
  float y = clamp(vUv.y, 0.0, 1.0);
  // Real narrow-flood architectural grazing cone widens smoothly upward
  float spread = mix(0.46, 1.0, smoothstep(0.0, 0.88, y));
  float nx = x / max(spread, 0.08);
  float radial = exp(-3.0 * nx * nx) * (1.0 - smoothstep(0.60, 1.0, x));
  // Soft warm grazing base hotspot + rich velvety column-base uplight gradient tapering toward the eave
  float vertIn = smoothstep(0.0, 0.055, y);
  float vertFall = exp(-1.90 * y) * (1.0 - smoothstep(0.74, 1.0, y));
  float basePool = smoothstep(0.0, 0.045, y) * exp(-5.0 * y) * 0.40;
  float beam = (vertIn * vertFall + basePool) * radial;
  // Warm incandescent champagne core at base shifting to rich golden honey aloft
  vec3 warmShift = mix(vec3(1.10, 0.88, 0.58), vec3(0.98, 0.54, 0.20), smoothstep(0.06, 0.78, y));
  float pulse = 0.97 + 0.03 * sin(uTime * 1.15 + vPhase * 6.283185);
  vec3 outCol = vCol * uTint * warmShift * beam * vStr * uGain * pulse;
  outCol = clamp(outCol, 0.0, 1.14);

  bool sleeve = vCue.y > 0.5;
  bool isCrownStar = vCue.y > 2.5;
  if (sleeve && !isCrownStar && !gl_FrontFacing) discard;

  float starMask = 1.0;
  if (isCrownStar) {
    vec2 sp = vUv * 2.0 - 1.0;
    float sr = length(sp);
    if (sr > 1.0) discard;
    float starCore = exp(-sr * sr * 9.5);
    float starRay = exp(-abs(sp.x) * 14.0 - abs(sp.y) * 2.8) + exp(-abs(sp.y) * 14.0 - abs(sp.x) * 2.8);
    float starHalo = exp(-sr * sr * 3.2) * (1.0 - smoothstep(0.62, 1.0, sr));
    starMask = clamp(starCore * 0.96 + starRay * 0.46 + starHalo * 0.30, 0.0, 1.25) * (1.0 - smoothstep(0.84, 1.0, sr));
  }

  vec3 resCol = sleeve ? vec3(0.0) : outCol;

  if (uSymphony >= 0.0) {
    // TubeGeometry runs along U. The wall and column washes climb along V.
    float rise = sleeve ? (vCue.y < 1.5 ? 0.66 * vUv.x : 0.0) : 0.42 * y;
    float age = uSymphony - vCue.x - rise;
    float crest = smoothstep(0.0, 0.42, age) * (1.0 - smoothstep(0.52, 1.58, age));
    float finale = smoothstep(5.8, 6.98, uSymphony) * smoothstep(0.0, 0.45, age);
    float wave = min(1.0, crest + 0.54 * finale) * (1.0 - smoothstep(7.0, 8.0, uSymphony));
    vec3 gold = mix(vec3(1.0, 0.76, 0.39), vec3(1.0, 0.36, 0.26),
                    smoothstep(0.32, 1.18, age) * (1.0 - 0.65 * finale));
    if (isCrownStar) gold = mix(vec3(1.0, 0.88, 0.56), vec3(1.0, 0.72, 0.44), 0.35 * (1.0 - finale));
    float weight = sleeve
      ? (isCrownStar ? vStr * starMask : vStr)
      : vStr * (0.82 * beam + 0.26 * radial * vertIn * (1.0 - smoothstep(0.65, 1.0, y)));
    if (vCue.y > 1.5 && vCue.y < 2.5) weight = min(weight, uLanternRoom);
    resCol += gold * wave * weight;
  }

  // Triple-Crown Resonance ("三冠齐明") during Confession Wave: Central Dome + Twin Wing Lantern Pavilions
  if (uConfessWave >= 0.0 && sleeve) {
    float cDistX = clamp(abs(vWPos.x) / 36.0, 0.0, 1.28);
    float cRise = vCue.y < 1.5 ? 0.09 * vUv.x : 0.05;
    float cWave = smoothstep(cDistX + cRise - 0.08, cDistX + cRise + 0.16, uConfessWave);
    float cCrest = exp(-pow((uConfessWave - (cDistX + cRise)) / 0.16, 2.0));
    float cBreath = 0.88 + 0.12 * sin(uTime * 3.4 - abs(vWPos.x) * 0.22 + vPhase * 6.283185);
    vec3 cGold = isCrownStar
      ? mix(vec3(1.0, 0.86, 0.54), vec3(1.0, 0.64, 0.50), cCrest * 0.52)
      : mix(vec3(1.0, 0.78, 0.42), vec3(1.0, 0.54, 0.42), cCrest * 0.56);
    float cWeight = isCrownStar
      ? vStr * starMask * (0.50 * cWave + 0.62 * cCrest)
      : vStr * (0.34 * cWave + 0.54 * cCrest);
    if (vCue.y > 1.5 && vCue.y < 2.5) cWeight = min(cWeight, uLanternRoom * 0.85);
    resCol += cGold * cWeight * cBreath;
  }

  if (max(resCol.r, max(resCol.g, resCol.b)) < 0.002) discard;
  gl_FragColor = vec4(clamp(resCol, 0.0, 1.38), 1.0);
}`;

function createUplightCollector() {
  const geos = [];

  const pushWashGeo = (rawGeo, matrix, tintRgb, strength, phase, start, surface = 0) => {
    // v8: flat additive wall / column / cornice wash decals are retired. Their light now comes
    // from the analytic cone uplights inside applyWinterSurface (real N·L, real column volume).
    // Only the symphony-only dome rib and lantern sleeves (surface 1 / 2) stay in this mesh.
    if (surface === 0) {
      rawGeo.dispose();
      return;
    }
    const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
    if (rawGeo !== geo) rawGeo.dispose();
    if (matrix) geo.applyMatrix4(matrix);
    const count = geo.attributes.position.count;
    const colors = new Float32Array(count * 3);
    const strengths = new Float32Array(count);
    const phases = new Float32Array(count);
    const cues = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = tintRgb[0];
      colors[i * 3 + 1] = tintRgb[1];
      colors[i * 3 + 2] = tintRgb[2];
      strengths[i] = strength;
      phases[i] = phase;
      cues[2 * i] = start;
      cues[2 * i + 1] = surface;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aStrength', new THREE.BufferAttribute(strengths, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aCue', new THREE.BufferAttribute(cues, 2));
    geo.deleteAttribute('normal');
    geos.push(geo);
  };

  // Both halves leave the portico together. The outer facade picks up the
  // wave as it crests the dome. Gallery and wing cues follow their own paths.
  function facadeStart(x) {
    const side = Math.abs(x);
    if (side <= 8) return 0.11 * Math.max(0, side - 3.4);
    return 2.30 + 0.96 * clamp((side - 8) / 15.6);
  }

  // Flat grazing wall wash spanning y in [y0, y0 + height], facing local +Z rotated by yaw
  const addWallWash = (x, y0, z, width, height, yaw = 0, tint = [1.0, 0.78, 0.44], strength = 0.56, phase = 0, start = facadeStart(x)) => {
    const g = new THREE.PlaneGeometry(width, height, 1, 1);
    g.translate(0, height * 0.5, 0);
    pushWashGeo(g, makeMatrix(x, y0, z, yaw), tint, strength, phase, start);
  };

  // Inverted grazing cove light hanging beneath a cornice eave (yTop down to yTop - dropH)
  const addCorniceWash = (x, yTop, z, width, dropH, yaw = 0, tint = [1.0, 0.76, 0.40], strength = 0.36, phase = 0, start = facadeStart(x)) => {
    const g = new THREE.PlaneGeometry(width, dropH, 1, 1);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    g.translate(0, -dropH * 0.5, 0);
    pushWashGeo(g, makeMatrix(x, yTop, z, yaw), tint, strength, phase, start);
  };

  // Curved open cylinder sleeve wrapping the courtyard-facing arc of a Corinthian column shaft
  const addColumnWash = (cx, y0, cz, radius, height, yawCenter = 0, arcSpan = Math.PI * 1.18, tint = [1.0, 0.84, 0.52], strength = 0.66, phase = 0, start = facadeStart(cx)) => {
    const r = radius + 0.055;
    const g = new THREE.CylinderGeometry(r * 0.96, r * 1.06, height, 6, 1, true, -arcSpan * 0.5, arcSpan);
    g.translate(0, height * 0.5, 0);
    pushWashGeo(g, makeMatrix(cx, y0, cz, yawCenter), tint, strength, phase, start);
  };

  const addRib = (path, index) => {
    const g = new THREE.TubeGeometry(path, 14, 0.094, 6, false);
    pushWashGeo(g, null, [1, 1, 1], 0.86, 0, 1.24 + 0.14 * Math.min(index, 16 - index), 1);
  };
  const addWingRib = (path, index) => {
    const g = new THREE.TubeGeometry(path, 10, 0.062, 5, false);
    pushWashGeo(g, null, [1, 1, 1], 0.78, index / 8, 2.18 + 0.09 * Math.min(index, 8 - index), 1);
  };
  const addLantern = z => {
    const g = new THREE.CylinderGeometry(1.069, 1.109, 1.30, 16, 1, true);
    pushWashGeo(g, makeMatrix(0, 26.54, z), [1, 1, 1], 0.20, 0, 2.84, 2);
  };
  // Crossed 3-plane starlight crown resonance halo (0 idle fragment cost; blooms strictly in symphony/confession!)
  const addCrownStar = (cx, cy, cz, radius = 0.56, start = 2.84, strength = 0.86, phase = 0) => {
    const d = radius * 2;
    for (const ry of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
      const g = new THREE.PlaneGeometry(d, d, 1, 1);
      pushWashGeo(g, makeMatrix(cx, cy, cz, ry), [1, 1, 1], strength, phase, start, 3);
    }
  };

  const buildMesh = (parent) => {
    const uniforms = {
      uGain: { value: 0.90 },
      uTint: { value: new THREE.Color(1, 1, 1) },
      uTime: { value: 0 },
      uSymphony: { value: -1 },
      uConfessWave: { value: -1 },
      uLanternRoom: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: UPLIGHT_VERT,
      fragmentShader: UPLIGHT_FRAG,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    if (!geos.length) return { mesh: null, uniforms, mat };
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = 'ImperialPalace_uplightWash';
    mesh.renderOrder = 2;
    parent.add(mesh);
    return { mesh, uniforms, mat };
  };

  return { addWallWash, addCorniceWash, addColumnWash, addRib, addWingRib, addLantern, addCrownStar, buildMesh };
}

// ---------------------------------------------------------------- living per-window variation (warmGlow)
// Each pane: brightness 0.42..1.18, 2400K amber .. 3300K ivory, thin velvet curtain edges,
// ~18 % half-drawn crimson curtains, 3 marked panes with a slow warm indoor silhouette,
// plus symmetric center-to-wings confession & palaceSymphony triple-crown resonance waves.
// Lanterns (kind 0) only get a gentle 0.88..1.10 level spread. No new draw calls.
function applyLivingWindows(material) {
  const winTime = { value: 0 };
  const confessWave = { value: -1.0 };
  const symphony = { value: -1.0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWinTime = winTime;
    shader.uniforms.uConfessWave = confessWave;
    shader.uniforms.uWinSymphony = symphony;
    const varyings = 'varying vec4 vWin; varying vec2 vWinSize; varying vec3 vRoomRay; varying vec3 vWorldPos;';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aWin;
attribute vec2 aWinSize;
${varyings}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vWin = aWin;
vWinSize = aWinSize;
vRoomRay = vec3(0.0, 0.0, 1.0);
vec4 wWorld4 = modelMatrix * vec4(position, 1.0);
vWorldPos = wWorld4.xyz;
if (aWin.y > 0.5) {
  // Geometry is already batched in palace space. Keep the ray unnormalised
  // until interpolation, including on the sloping dome lights.
  vec3 paneN = normalize(mat3(modelMatrix) * normal);
  vec3 paneU = normalize(cross(vec3(0.0, 1.0, 0.0), paneN));
  vec3 eyeRay = wWorld4.xyz - cameraPosition;
  vRoomRay = vec3(dot(eyeRay, paneU), dot(eyeRay, cross(paneN, paneU)), -dot(eyeRay, paneN));
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uWinTime;
uniform float uConfessWave;
uniform float uWinSymphony;
${varyings}
${PALACE_WINDOW_GLSL}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float wWave = 0.0;
float wCrest = 0.0;
if (uConfessWave >= 0.0) {
  float distX = clamp(abs(vWorldPos.x) / 36.0, 0.0, 1.28);
  wWave = smoothstep(distX - 0.08, distX + 0.14, uConfessWave);
  wCrest = exp(-pow((uConfessWave - distX) / 0.15, 2.0));
}
// Triple-Crown mask: Central Observatory Dome / Cupola + Twin Wing Royal Lantern Pavilions (x = +-12, y = 17..19.4)
float wingCrown = (1.0 - smoothstep(1.9, 2.7, abs(abs(vWorldPos.x) - 12.0))) * smoothstep(16.4, 17.0, vWorldPos.y) * (1.0 - smoothstep(19.8, 20.8, vWorldPos.y));
float mainCrown = (1.0 - smoothstep(5.4, 6.4, abs(vWorldPos.x))) * smoothstep(17.2, 18.0, vWorldPos.y);
float crownMask = clamp(max(wingCrown, mainCrown), 0.0, 1.0);
float sCrownWave = 0.0;
if (uWinSymphony >= 0.0 && crownMask > 0.01) {
  float sStart = mix(2.26, 1.65, mainCrown);
  float sAge = uWinSymphony - sStart;
  float sCrest = smoothstep(0.0, 0.42, sAge) * (1.0 - smoothstep(0.55, 1.65, sAge));
  float sFinale = smoothstep(5.8, 6.95, uWinSymphony) * smoothstep(0.0, 0.45, sAge);
  sCrownWave = min(1.0, sCrest + 0.58 * sFinale) * (1.0 - smoothstep(7.0, 8.0, uWinSymphony)) * crownMask;
}
if (vWin.y > 0.5) {
  float wSeed = vWin.x;
  float wBright = mix(0.42, 1.18, fract(wSeed * 7.13 + 0.31));
  vec3 wTint = mix(vec3(1.10, 0.82, 0.56), vec3(0.95, 1.03, 1.18), fract(wSeed * 3.71 + 0.57));
  float crownLift = (0.20 * wWave + 0.30 * wCrest) * crownMask + 0.34 * sCrownWave;
  float confBright = mix(wBright, max(wBright, 0.96) * 1.24, wWave) + crownLift;
  vec3 confTint = mix(wTint, vec3(1.14, 0.96, 0.78), clamp(0.42 * wWave + 0.36 * sCrownWave, 0.0, 1.0))
                + vec3(0.22, 0.13, 0.07) * wCrest
                + vec3(0.24, 0.16, 0.07) * (wCrest * crownMask + sCrownWave * 0.75);
  vec3 wRoom = palaceRoom(clamp(vWin.zw, 0.0, 1.0), normalize(vRoomRay), vWinSize,
                          wSeed, step(1.5, vWin.y), uWinTime);
  diffuseColor.rgb *= 0.24 * wRoom;
  totalEmissiveRadiance *= confTint * confBright * wRoom;
} else {
  totalEmissiveRadiance *= mix(0.88, 1.10, fract(vWin.x * 5.31)) * (1.0 + 0.22 * wWave + 0.16 * wCrest + 0.24 * sCrownWave);
}`)
      .replace('#include <opaque_fragment>', 'outgoingLight = clamp(outgoingLight, 0.0, 2.2);\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => 'palace-living-windows-v15';
  material.needsUpdate = true;
  return { winTime, confessWave, symphony };
}

// Share the center-to-wings confession wave with ground-floor translucent arched windows
// so hero-level Ballroom & East Salon tall windows glow warm gold and ripple in unison.
function applyClearGlassConfessWave(material, confessWave) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uConfessWave = confessWave;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vGlassWorldPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vGlassWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uConfessWave;
varying vec3 vGlassWorldPos;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
// Gentle warm-gold candlelit interior gradient on ground-floor tall arched panes
float paneLift = 0.84 + 0.32 * smoothstep(1.2, 8.8, vGlassWorldPos.y);
float gWave = 0.0;
float gCrest = 0.0;
if (uConfessWave >= 0.0) {
  float gDistX = clamp(abs(vGlassWorldPos.x) / 36.0, 0.0, 1.28);
  gWave = smoothstep(gDistX - 0.08, gDistX + 0.14, uConfessWave);
  gCrest = exp(-pow((uConfessWave - gDistX) / 0.15, 2.0));
}
vec3 gBoostCol = vec3(1.0) + vec3(0.68, 0.56, 0.42) * gWave + vec3(0.54, 0.34, 0.20) * gCrest;
totalEmissiveRadiance *= paneLift * gBoostCol;`)
      .replace('#include <opaque_fragment>', 'outgoingLight = clamp(outgoingLight, 0.0, 2.05);\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => 'palace-clear-glass-wave-v13';
  material.needsUpdate = true;
}

// ---------------------------------------------------------------- fallback procedural textures (if palaceTextures omitted)
function createFallbackLimestoneBump() {
  const w = 128;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  const rng = mulberry32(9103);
  for (let y = 0; y < h; y++) {
    const course = Math.floor(y / 16);
    const mortarY = (y % 16) < 2;
    for (let x = 0; x < w; x++) {
      const shiftedX = (x + (course % 2) * 16) % 32;
      const mortarX = shiftedX < 2;
      const grain = 188 + Math.floor((rng() - 0.5) * 30);
      const val = mortarY || mortarX ? 115 : grain;
      const idx = (y * w + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// Shared 3-row gilded Imperial Palace portal plaque texture atlas (1 draw call for all 3 plaques!)
function createPlaqueAtlasTexture() {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!canvas) {
    const dt = new THREE.DataTexture(new Uint8Array([90, 28, 34, 255]), 1, 1, THREE.RGBAFormat);
    dt.colorSpace = THREE.SRGBColorSpace;
    dt.needsUpdate = true;
    return dt;
  }
  canvas.width = 768;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const entries = [
    { cn: '冬宫水晶宴会厅', en: 'GRAND CRYSTAL BALLROOM' },
    { cn: '皇家冰雪花房', en: 'ROYAL CRYSTAL ORANGERIE' },
    { cn: '皇家壁炉书房', en: 'ROYAL HEARTH SALON' },
  ];
  const rowH = Math.floor(512 / 3);
  entries.forEach((item, idx) => {
    const y0 = idx * rowH;
    const grad = ctx.createLinearGradient(0, y0, 0, y0 + rowH);
    grad.addColorStop(0, '#2a1c28');
    grad.addColorStop(0.5, '#191322');
    grad.addColorStop(1, '#100c18');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, 768, rowH);

    // Double gilded imperial border
    ctx.strokeStyle = '#e5be6b';
    ctx.lineWidth = 4;
    ctx.strokeRect(14, y0 + 10, 740, rowH - 20);
    ctx.strokeStyle = '#a87d36';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(24, y0 + 18, 720, rowH - 36);

    // Corner filigree diamonds
    ctx.fillStyle = '#f2ce7c';
    for (const cx of [48, 720]) {
      const cy = y0 + rowH * 0.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 11);
      ctx.lineTo(cx + 11, cy);
      ctx.lineTo(cx, cy + 11);
      ctx.lineTo(cx - 11, cy);
      ctx.closePath();
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe5ad';
    ctx.font = '600 54px "Songti SC", "Noto Serif CJK SC", Georgia, serif';
    ctx.fillText(item.cn, 384, y0 + rowH * 0.43, 620);
    ctx.fillStyle = '#d8b46d';
    ctx.font = '500 22px Georgia, "Times New Roman", serif';
    ctx.fillText(item.en, 384, y0 + rowH * 0.77, 620);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makeAtlasPlaqueGeo(width, height, rowIndex) {
  const geo = new THREE.PlaneGeometry(width, height);
  const uv = geo.attributes.uv;
  const vMax = 1 - rowIndex / 3;
  const vMin = 1 - (rowIndex + 1) / 3;
  for (let i = 0; i < uv.count; i++) {
    const v = uv.getY(i);
    uv.setY(i, mix(vMin + 0.015, vMax - 0.015, v));
  }
  return geo;
}

// ---------------------------------------------------------------- reusable classical & festive motifs
function addCorinthianColumn(col, x, y0, z, height, radius = 0.34, seg = 12) {
  // Molded marble plinth & Attic torus base
  col.addBox('trim', x, y0 + 0.14, z, radius * 2.75, 0.28, radius * 2.75);
  col.addCyl('trim', x, y0 + 0.36, z, radius * 1.18, radius * 1.32, 0.18, seg);
  col.addTorus('gold', x, y0 + 0.44, z, radius * 1.12, 0.034, 5, seg, 0, Math.PI / 2);

  // Subtle entasis fluted shaft (seamless radial stone UV wrapping!)
  const shaftH = Math.max(1.2, height - 1.12);
  const shaftY = y0 + 0.45 + shaftH * 0.5;
  col.addCyl('trim', x, shaftY, z, radius * 0.88, radius * 1.0, shaftH, seg, false, 0, 0, 0, 'radial');

  // Carved champagne-gold Corinthian bell capital & abacus
  const capY = y0 + height - 0.42;
  col.addTorus('gold', x, capY - 0.24, z, radius * 0.94, 0.038, 5, seg, 0, Math.PI / 2);
  col.addCyl('gold', x, capY, z, radius * 1.36, radius * 0.90, 0.46, seg);
  col.addBox('trim', x, y0 + height - 0.10, z, radius * 2.88, 0.20, radius * 2.88);
}

// Classical wrought-iron scrolled bracket lantern flanking portals & colonnades
function addWallSconce(col, lights, x, y, z, yaw = 0, scale = 1) {
  const m = makeMatrix(x, y, z, yaw);
  const push = (key, raw) => col.add(key, raw, m);

  const plate = new THREE.BoxGeometry(0.18 * scale, 0.52 * scale, 0.06 * scale);
  plate.translate(0, 0, 0.03 * scale);
  push('bronze', plate);

  const plateTrim = new THREE.BoxGeometry(0.12 * scale, 0.42 * scale, 0.025 * scale);
  plateTrim.translate(0, 0, 0.062 * scale);
  push('gold', plateTrim);

  // Curved wrought-iron S-scroll arm
  const scrollPts = [
    new THREE.Vector3(0, -0.22 * scale, 0.05 * scale),
    new THREE.Vector3(0, -0.06 * scale, 0.18 * scale),
    new THREE.Vector3(0, 0.05 * scale, 0.26 * scale),
    new THREE.Vector3(0, 0.03 * scale, 0.38 * scale),
  ];
  push('bronze', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(scrollPts), 8, 0.024 * scale, 5, false));

  const upperBar = new THREE.CylinderGeometry(0.022 * scale, 0.026 * scale, 0.34 * scale, 6);
  upperBar.rotateX(Math.PI / 2);
  upperBar.translate(0, 0.16 * scale, 0.20 * scale);
  push('bronze', upperBar);

  const cup = new THREE.CylinderGeometry(0.14 * scale, 0.07 * scale, 0.12 * scale, 6);
  cup.translate(0, 0.04 * scale, 0.38 * scale);
  push('gold', cup);

  const glass = new THREE.CylinderGeometry(0.16 * scale, 0.12 * scale, 0.35 * scale, 6);
  glass.translate(0, 0.27 * scale, 0.38 * scale);
  push('warmGlow', glass);

  // Wrought-iron lantern corner ribs & golden crown cap
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    const rib = new THREE.CylinderGeometry(0.012 * scale, 0.012 * scale, 0.36 * scale, 4);
    rib.translate(Math.cos(a) * 0.15 * scale, 0.27 * scale, 0.38 * scale + Math.sin(a) * 0.15 * scale);
    push('bronze', rib);
  }

  const cap = new THREE.ConeGeometry(0.21 * scale, 0.19 * scale, 6);
  cap.translate(0, 0.53 * scale, 0.38 * scale);
  push('bronze', cap);

  const finial = new THREE.SphereGeometry(0.045 * scale, 6, 4);
  finial.translate(0, 0.65 * scale, 0.38 * scale);
  push('gold', finial);

  const wp = new THREE.Vector3(0, 0.27 * scale, 0.42 * scale).applyMatrix4(m);
  lights.push({ p: [wp.x, wp.y, wp.z], c: PAL.warm, size: 0.27 * scale });
}

function addClassicalUrn(col, x, y, z, scale = 1) {
  const profile = [
    [0, 0],
    [0.24 * scale, 0],
    [0.24 * scale, 0.09 * scale],
    [0.14 * scale, 0.16 * scale],
    [0.11 * scale, 0.28 * scale],
    [0.26 * scale, 0.44 * scale],
    [0.29 * scale, 0.62 * scale],
    [0.22 * scale, 0.72 * scale],
    [0.27 * scale, 0.78 * scale],
    [0.18 * scale, 0.80 * scale],
    [0, 0.78 * scale],
  ];
  col.addLathe('trim', x, y, z, profile, 8);
  col.addTorus('gold', x, y + 0.60 * scale, z, 0.28 * scale, 0.022 * scale, 4, 8, 0, Math.PI / 2);
  col.addSphere('snow', x, y + 0.80 * scale, z, 0.20 * scale, 0.11 * scale, 0.20 * scale, 6, 4);
}

// Sculpted Versailles vase-turned classical limestone baluster spindle
function addBaroqueBaluster(col, x, y0, z, height = 0.86, radius = 0.105) {
  const h = height;
  const r = radius;
  const profile = [
    [r * 1.04, 0],
    [r * 0.68, h * 0.18],
    [r * 1.02, h * 0.38],
    [r * 0.56, h * 0.70],
    [r * 0.96, h * 0.90],
    [r * 0.96, h],
  ];
  col.addLathe('trim', x, y0, z, profile, 6);
}

// Continuous sculpted limestone rooftop balustrade parapet with turned balusters, piers & carved urn finials
function addRooftopBalustradeRun(col, {
  x0, z0, x1, z1, y0, height = 0.96, depth = 0.30,
  spacing = 0.78, pierFracs = [0, 0.5, 1], urnScale = 0.88,
}) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 0.5) return;
  const yaw = Math.atan2(dx, dz);
  const mx = (x0 + x1) * 0.5;
  const mz = (z0 + z1) * 0.5;
  const plinthH = 0.14;
  const railH = 0.15;
  const balH = Math.max(0.42, height - plinthH - railH);

  // Molded limestone base curb, coping handrail, antique-gold drip fillet & winter snow cap
  col.addBox('trim', mx, y0 + plinthH * 0.5, mz, depth + 0.06, plinthH, len + 0.08, yaw);
  col.addBox('trim', mx, y0 + height - railH * 0.5, mz, depth + 0.08, railH, len + 0.12, yaw);
  col.addBox('gold', mx, y0 + height - railH - 0.025, mz, depth + 0.02, 0.045, len + 0.04, yaw);
  col.addBox('snow', mx, y0 + height + 0.055, mz, depth + 0.12, 0.10, len + 0.14, yaw);

  // Carved pedestal die-piers topped with classical urn finials
  const pierCoords = pierFracs.map((f) => ({
    f,
    x: mix(x0, x1, f),
    z: mix(z0, z1, f),
  }));
  const pierW = depth + 0.18;
  for (const p of pierCoords) {
    col.addBox('limestone', p.x, y0 + height * 0.5, p.z, pierW, height + 0.06, pierW, yaw);
    col.addBox('trim', p.x, y0 + height + 0.05, p.z, pierW + 0.10, 0.12, pierW + 0.10, yaw);
    col.addBox('gold', p.x, y0 + height - 0.12, p.z, pierW + 0.04, 0.06, pierW + 0.04, yaw);
    if (urnScale > 0) {
      addClassicalUrn(col, p.x, y0 + height + 0.11, p.z, urnScale);
    }
  }

  // Sculpted vase-turned balusters neatly filling the spans between die-piers
  const count = Math.max(2, Math.floor(len / spacing));
  for (let i = 1; i < count; i++) {
    const f = i / count;
    const distToPier = pierCoords.reduce((acc, p) => Math.min(acc, Math.abs(f - p.f) * len), Infinity);
    if (distToPier < pierW * 0.72) continue;
    addBaroqueBaluster(col, mix(x0, x1, f), y0 + plinthH, mix(z0, z1, f), balH, 0.095);
  }
}

// Sculpted Baroque tapered carved keystone console with antique-gold acanthus cartouche
function addCarvedKeystone(col, x, y, z, yaw = 0, scale = 1, depth = 0.24) {
  const m = makeMatrix(x, y, z, yaw);
  const push = (key, raw) => col.add(key, raw, m);

  // Tapered limestone keystone wedge (wider at top crown, narrower at intrados)
  const wedge = new THREE.BoxGeometry(0.28 * scale, 0.44 * scale, depth * scale);
  const wp = wedge.attributes.position;
  for (let i = 0; i < wp.count; i++) {
    const t = wp.getY(i) > 0 ? 1.24 : 0.78;
    wp.setX(i, wp.getX(i) * t);
  }
  wedge.computeVertexNormals();
  push('trim', wedge);

  // Projecting classical cornice cap on keystone top
  const cap = new THREE.BoxGeometry(0.40 * scale, 0.09 * scale, (depth + 0.07) * scale);
  cap.translate(0, 0.24 * scale, 0.025 * scale);
  push('trim', cap);

  // Sculpted gilded acanthus cartouche plate, central boss & Baroque drop pendant
  const plate = new THREE.BoxGeometry(0.18 * scale, 0.34 * scale, 0.055 * scale);
  plate.translate(0, 0.01 * scale, (depth * 0.5 + 0.02) * scale);
  push('gold', plate);
  const boss = new THREE.SphereGeometry(0.085 * scale, 5, 4);
  boss.scale(1.0, 1.28, 0.65);
  boss.translate(0, 0.04 * scale, (depth * 0.5 + 0.055) * scale);
  push('gold', boss);
  const drop = new THREE.SphereGeometry(0.052 * scale, 4, 3);
  drop.translate(0, -0.22 * scale, (depth * 0.5 + 0.015) * scale);
  push('gold', drop);
}

// Delicate Versailles gilded wrought-iron Juliet balcony beneath 2nd-floor tall French windows
// (open slender ironwork keeping window panes & interior chandeliers 100% unobstructed!)
function addJulietBalcony(col, x, y, z, width = 2.46, yaw = 0, depth = 0.36) {
  const m = makeMatrix(x, y, z, yaw);
  const push = (key, raw) => col.add(key, raw, m);
  const hw = width * 0.5 + 0.14;
  const fullW = hw * 2;
  const railH = 0.74;

  // Cantilevered carved cream-limestone sill platform & twin classical scroll corbels underneath
  const slab = new THREE.BoxGeometry(fullW + 0.24, 0.12, depth + 0.12);
  slab.translate(0, -0.02, depth * 0.5);
  push('trim', slab);
  const slabGold = new THREE.BoxGeometry(fullW + 0.16, 0.036, depth + 0.08);
  slabGold.translate(0, 0.055, depth * 0.5);
  push('gold', slabGold);
  const slabSnow = new THREE.BoxGeometry(fullW + 0.20, 0.05, depth * 0.75);
  slabSnow.translate(0, 0.065, depth * 0.62);
  push('snow', slabSnow);

  for (const s of [-1, 1]) {
    const corbel = new THREE.BoxGeometry(0.18, 0.34, depth * 0.85);
    corbel.translate(s * (hw - 0.16), -0.24, depth * 0.38);
    push('trim', corbel);
    const volute = new THREE.TorusGeometry(0.095, 0.028, 4, 7, Math.PI * 1.25);
    volute.rotateY(Math.PI * 0.5);
    volute.translate(s * (hw - 0.16), -0.26, depth * 0.74);
    push('gold', volute);
  }

  // Slender burnished wrought-iron front & side guardrails (bottom rail, top rail, gold cap)
  const frontZ = depth;
  const topBar = new THREE.BoxGeometry(fullW + 0.04, 0.042, 0.048);
  topBar.translate(0, railH, frontZ);
  push('bronze', topBar);
  const goldHandrail = new THREE.BoxGeometry(fullW + 0.08, 0.028, 0.056);
  goldHandrail.translate(0, railH + 0.032, frontZ);
  push('gold', goldHandrail);
  const botBar = new THREE.BoxGeometry(fullW, 0.034, 0.038);
  botBar.translate(0, 0.12, frontZ);
  push('bronze', botBar);

  for (const s of [-1, 1]) {
    // Side return bars
    const sTop = new THREE.BoxGeometry(0.042, 0.042, depth);
    sTop.translate(s * hw, railH, depth * 0.5);
    push('bronze', sTop);
    const sBot = new THREE.BoxGeometry(0.036, 0.034, depth);
    sBot.translate(s * hw, 0.12, depth * 0.5);
    push('bronze', sBot);
    // Corner newel post + gilded orb finial
    const post = new THREE.CylinderGeometry(0.026, 0.030, railH + 0.04, 6);
    post.translate(s * hw, railH * 0.5 + 0.02, frontZ);
    push('bronze', post);
    const orb = new THREE.SphereGeometry(0.046, 6, 4);
    orb.translate(s * hw, railH + 0.085, frontZ);
    push('gold', orb);
  }

  // Open delicate wrought-iron vertical balusters (ultra-thin 0.018m rods -> zero chandelier obstruction!)
  const bays = Math.max(6, Math.round(fullW / 0.28));
  for (let i = 1; i < bays; i++) {
    const bx = mix(-hw, hw, i / bays);
    if (Math.abs(bx) < 0.28) continue; // Keep center oval royal medallion clean & airy!
    const rod = new THREE.CylinderGeometry(0.014, 0.014, railH - 0.12, 5);
    rod.translate(bx, 0.12 + (railH - 0.12) * 0.5, frontZ);
    push('bronze', rod);
    if (i % 2 === 1) {
      const collar = new THREE.SphereGeometry(0.024, 5, 4);
      collar.translate(bx, 0.12 + (railH - 0.12) * 0.5, frontZ);
      push('gold', collar);
    }
  }

  // Central gilded Baroque royal oval crest medallion & flanking C-scroll filigree curls
  const midY = 0.12 + (railH - 0.12) * 0.5;
  const oval = new THREE.TorusGeometry(0.22, 0.024, 4, 10);
  oval.scale(1.22, 0.92, 1);
  oval.translate(0, midY, frontZ + 0.012);
  push('gold', oval);
  const centerGem = new THREE.SphereGeometry(0.055, 5, 4);
  centerGem.scale(1.1, 1.3, 0.55);
  centerGem.translate(0, midY, frontZ + 0.016);
  push('gold', centerGem);

  for (const s of [-1, 1]) {
    const scrollA = new THREE.TorusGeometry(0.14, 0.018, 4, 7, Math.PI * 1.25);
    scrollA.rotateZ(s > 0 ? -0.35 : Math.PI - 0.35);
    scrollA.translate(s * 0.44, midY + 0.06, frontZ + 0.01);
    push('gold', scrollA);
    const scrollB = new THREE.TorusGeometry(0.12, 0.016, 4, 7, Math.PI * 1.25);
    scrollB.rotateZ(s > 0 ? Math.PI + 0.35 : 0.35);
    scrollB.translate(s * (hw - 0.30), midY - 0.04, frontZ + 0.01);
    push('gold', scrollB);
  }
}

// Semicircular or chord-clipped fanlight arch glass with normalized [0..1]x[0..1] UVs for transomGlassMap
function makeFanlightTransomGeo(radius, chordYOffset = 0, segs = 18) {
  const safeOffset = clamp(chordYOffset, 0, radius * 0.88);
  const aStart = Math.asin(safeOffset / radius);
  const aEnd = Math.PI - aStart;
  const s = new THREE.Shape();
  s.moveTo(Math.cos(aStart) * radius, Math.sin(aStart) * radius);
  for (let i = 1; i <= segs; i++) {
    const a = mix(aStart, aEnd, i / segs);
    s.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
  }
  s.closePath();
  const geo = new THREE.ShapeGeometry(s, segs);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const halfSpan = Math.max(0.05, Math.cos(aStart) * radius);
  const vSpan = Math.max(0.05, radius - safeOffset);
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    uv.setXY(i, clamp(0.5 + px / (2 * halfSpan), 0.01, 0.99), clamp((py - safeOffset) / vSpan, 0.01, 0.99));
  }
  return geo;
}

// Monumental carved ashlar limestone colonnade terminal pier crowned with a glowing frosted-crystal palace urn lamp
function addColonnadeTerminalPier(col, uplightCol, lights, contactStatic, x, z, yaw, seedPhase, start) {
  const m = makeMatrix(x, 0, z, yaw);
  const push = (key, raw) => col.add(key, raw, m);
  const w = 1.42;

  // Rusticated stepped limestone pedestal & water-table molding (y = 0..0.92)
  col.addBox('shadow', x, 0.24, z, w + 0.30, 0.48, w + 0.30, yaw);
  col.addBox('limestone', x, 0.64, z, w + 0.14, 0.36, w + 0.14, yaw);
  col.addBox('trim', x, 0.88, z, w + 0.26, 0.14, w + 0.26, yaw);

  // Dressed ashlar limestone monumental pier shaft (y = 0.92..5.86) + corner pilasters + recessed stone panels
  col.addBox('limestone', x, 3.40, z, w, 4.94, w, yaw);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pil = new THREE.BoxGeometry(0.26, 4.86, 0.26);
      pil.translate(sx * (w * 0.5 - 0.04), 3.38, sz * (w * 0.5 - 0.04));
      push('trim', pil);
      const cap = new THREE.BoxGeometry(0.32, 0.24, 0.32);
      cap.translate(sx * (w * 0.5 - 0.03), 5.72, sz * (w * 0.5 - 0.03));
      push('gold', cap);
    }
  }
  // Recessed shadow frame & gilded Baroque laurel wreath medallion on courtyard-facing face (+Z local)
  const panel = new THREE.BoxGeometry(0.84, 3.60, 0.06);
  panel.translate(0, 3.38, w * 0.5 + 0.01);
  push('shadow', panel);
  const medallion = new THREE.TorusGeometry(0.28, 0.045, 5, 14);
  medallion.translate(0, 4.35, w * 0.5 + 0.055);
  push('gold', medallion);
  const medCore = new THREE.SphereGeometry(0.11, 7, 5);
  medCore.scale(1, 1, 0.45);
  medCore.translate(0, 4.35, w * 0.5 + 0.06);
  push('gold', medCore);

  // Gilded frieze neck, projecting classical cornice & winter snow cap (y = 5.86..6.76)
  col.addFriezeBox(x, 6.08, z, w + 0.14, 0.42, w + 0.14, yaw);
  col.addBox('trim', x, 6.46, z, w + 0.44, 0.34, w + 0.44, yaw);
  col.addBox('gold', x, 6.29, z, w + 0.24, 0.07, w + 0.24, yaw);
  col.addBox('snow', x, 6.70, z, w + 0.48, 0.16, w + 0.48, yaw);

  // Glowing Frosted-Crystal Palace Urn Lamp crowning the terminal pier (y = 6.76..8.82)
  col.addBox('trim', x, 6.98, z, 0.88, 0.44, 0.88, yaw);
  col.addBox('gold', x, 7.24, z, 0.76, 0.08, 0.76, yaw);
  col.addLathe('gold', x, 7.28, z, [
    [0.32, 0], [0.28, 0.08], [0.16, 0.18], [0.34, 0.30], [0.36, 0.36],
  ], 10, yaw);
  // Sculpted glowing frosted-crystal classical urn globe (soft amber warmth, zero bloom blowout!)
  col.addLathe('warmGlow', x, 7.56, z, [
    [0.24, 0], [0.38, 0.18], [0.42, 0.42], [0.34, 0.64], [0.22, 0.78], [0, 0.84],
  ], 12, yaw);
  col.addTorus('gold', x, 7.98, z, 0.43, 0.028, 5, 14, yaw, Math.PI / 2);
  col.addTorus('gold', x, 8.28, z, 0.28, 0.024, 5, 12, yaw, Math.PI / 2);
  // 4 sculpted gilded bronze lantern ribs & twin scrolled handles embracing the crystal urn
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + Math.PI / 4;
    const ribPts = [
      new THREE.Vector3(Math.cos(a) * 0.27, 7.56, Math.sin(a) * 0.27),
      new THREE.Vector3(Math.cos(a) * 0.44, 7.96, Math.sin(a) * 0.44),
      new THREE.Vector3(Math.cos(a) * 0.24, 8.34, Math.sin(a) * 0.24),
    ];
    push('bronze', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribPts), 8, 0.020, 5, false));
  }
  for (const s of [-1, 1]) {
    const handle = new THREE.TorusGeometry(0.14, 0.024, 5, 10, Math.PI * 1.15);
    handle.rotateZ(s > 0 ? -Math.PI * 0.55 : Math.PI * 0.45);
    handle.translate(s * 0.42, 7.96, 0);
    push('gold', handle);
  }
  // Sculpted golden imperial flame/acorn finial crown
  col.addCyl('gold', x, 8.46, z, 0.08, 0.22, 0.22, 8);
  col.addSphere('gold', x, 8.66, z, 0.11, 0.16, 0.11, 8, 5);
  col.addCyl('gold', x, 8.84, z, 0.015, 0.04, 0.22, 6);

  lights.push({ p: [x, 8.00, z], c: PAL.warm, size: 0.44, ph: seedPhase });

  // Warm grazing uplight washing up the courtyard face of the monumental terminal pier
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  uplightCol.addWallWash(x + fx * (w * 0.5 + 0.10), 0.90, z + fz * (w * 0.5 + 0.10), 1.48, 5.2, yaw, [1.0, 0.80, 0.44], 0.66, seedPhase, start);

  contactStatic.push({
    type: 'roundedBox', x, z, rx: w * 0.70, rz: w * 0.70, yaw,
    strength: 0.64, softness: 0.44, height: 0, visible: true,
  });
}

// Sculpted 3D velvet bow (champagne-gold or imperial burgundy) batched into 1 vertex-colored draw call
function addVelvetBow(col, x, y, z, yaw = 0, scale = 0.48, bowHex = 0xdcb45c, knotHex = 0xf0cc74) {
  const m = makeMatrix(x, y, z, yaw);
  const darkHex = new THREE.Color(bowHex).multiplyScalar(0.82).getHex();
  for (const s of [-1, 1]) {
    const loop = new THREE.SphereGeometry(0.24 * scale, 7, 5);
    loop.scale(1.45, 0.72, 0.48);
    loop.rotateZ(s * 0.30);
    loop.translate(s * 0.28 * scale, 0.06 * scale, 0.03 * scale);
    col.addColored('garlandRibbon', loop, bowHex, m);

    const tail = new THREE.BoxGeometry(0.18 * scale, 0.56 * scale, 0.055 * scale);
    tail.rotateZ(s * 0.24);
    tail.translate(s * 0.18 * scale, -0.28 * scale, -0.02 * scale);
    col.addColored('garlandRibbon', tail, darkHex, m);
  }
  const knot = new THREE.SphereGeometry(0.13 * scale, 7, 5);
  knot.scale(1.05, 0.92, 0.78);
  knot.translate(0, 0.02 * scale, 0.07 * scale);
  col.addColored('garlandRibbon', knot, knotHex, m);
}

// Lush sculpted dark-spruce Christmas swag with snow dusting, velvet bows, baubles & warm fairy pearls
function addFestiveSwag(col, lights, pA, pB, {
  sag = 0.55,
  radius = 0.12,
  outDir = [0, 0, 1],
  tuftCount = 12,
  bowEnds = false,
  bowCenter = true,
  bowScale = 0.62,
  bowHex = 0xdcb45c,
  seed = 101,
} = {}) {
  const rng = mulberry32(seed);
  const a = new THREE.Vector3(...pA);
  const b = new THREE.Vector3(...pB);
  const out = new THREE.Vector3(...outDir).normalize();
  const yawOut = Math.atan2(out.x, out.z);
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    const dip = Math.sin(u * Math.PI);
    const p = new THREE.Vector3().lerpVectors(a, b, u);
    p.y -= sag * dip;
    p.addScaledVector(out, radius * 0.75 * dip);
    pts.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  col.add('garlandSpruce', new THREE.TubeGeometry(curve, 12, radius, 6, false), null, 'keep');

  for (let i = 1; i < tuftCount; i++) {
    const u = i / tuftCount;
    const p = curve.getPointAt(u);
    const tang = curve.getTangentAt(u);
    for (const side of [-1, 1]) {
      const cone = new THREE.ConeGeometry(radius * 0.85, radius * 2.15, 5);
      const q = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(
          out.x * 0.65 + tang.x * 0.45 * side,
          -0.38 + side * 0.30 + (rng() - 0.5) * 0.18,
          out.z * 0.65 + tang.z * 0.45 * side,
        ).normalize(),
      );
      const mat = new THREE.Matrix4().compose(
        p.clone().addScaledVector(out, radius * 0.35),
        q,
        new THREE.Vector3(1, 1, 1),
      );
      col.add('garlandSpruce', cone, mat, 'keep');
    }
    if (i % 2 === 0) {
      const snowPos = p.clone().add(new THREE.Vector3(0, radius * 0.82, 0)).addScaledVector(out, radius * 0.25);
      col.addSphere('snow', snowPos.x, snowPos.y, snowPos.z, radius * 0.75, radius * 0.34, radius * 0.65, 6, 4);
    }
    if (i % 3 === 1) {
      const bp = p.clone().addScaledVector(out, radius * 1.12);
      const orb = new THREE.SphereGeometry(radius * 0.56, 6, 4);
      col.addColored('garlandRibbon', orb, i % 2 === 0 ? 0xe8bf68 : 0x9b1626, makeMatrix(bp.x, bp.y, bp.z));
    }
    if (i % 2 === 1) {
      const lp = p.clone().addScaledVector(out, radius * 1.28);
      lights.push({ p: [lp.x, lp.y, lp.z], c: i % 4 === 1 ? PAL.warm : PAL.gold, size: 0.16, ph: u });
    }
  }

  if (bowCenter) {
    const mid = curve.getPointAt(0.5).addScaledVector(out, radius * 1.15);
    addVelvetBow(col, mid.x, mid.y, mid.z, yawOut, bowScale, bowHex, 0xf2d17c);
  }
  if (bowEnds) {
    for (const ep of [a, b]) {
      const bp = ep.clone().addScaledVector(out, radius * 1.05);
      addVelvetBow(col, bp.x, bp.y, bp.z, yawOut, bowScale * 0.92, bowHex, 0xf2d17c);
    }
  }
}

// Sculpted carved limestone royal urn planter overflowing with frosted evergreens, burgundy velvet ribbon & fairy lights
function addCeremonialUrnPlanter(col, lights, contactStatic, x, z, yaw = 0, seed = 700) {
  const rng = mulberry32(seed);
  const m = makeMatrix(x, 0, z, yaw);

  // Stepped carved limestone square pedestal + gilded band
  col.addBox('shadow', x, 0.09, z, 0.86, 0.18, 0.86, yaw);
  col.addBox('limestone', x, 0.32, z, 0.70, 0.30, 0.70, yaw);
  col.addBox('trim', x, 0.50, z, 0.78, 0.09, 0.78, yaw);
  col.addBox('gold', x, 0.56, z, 0.64, 0.05, 0.64, yaw);

  // Classical Baroque fluted limestone urn bowl (y = 0.56..1.24)
  const urnProfile = [
    [0, 0], [0.27, 0], [0.26, 0.09], [0.16, 0.17], [0.14, 0.29],
    [0.34, 0.45], [0.39, 0.59], [0.32, 0.67], [0.37, 0.72], [0.27, 0.72], [0, 0.64],
  ];
  col.addLathe('limestone', x, 0.56, z, urnProfile, 12, yaw, 'radial');
  col.addTorus('gold', x, 1.13, z, 0.38, 0.024, 5, 14, yaw, Math.PI / 2);

  // Twin gilded bronze scrolled urn handles
  for (const s of [-1, 1]) {
    const hGeo = new THREE.TorusGeometry(0.11, 0.022, 5, 10, Math.PI * 1.15);
    hGeo.rotateZ(s > 0 ? -Math.PI * 0.55 : Math.PI * 0.45);
    hGeo.translate(s * 0.36, 1.02, 0);
    col.add('gold', hGeo, m);
  }

  // Deep burgundy velvet ribbon sash & sculpted front bow facing the avenue
  const sash = new THREE.TorusGeometry(0.365, 0.028, 5, 14);
  sash.rotateX(Math.PI / 2);
  sash.translate(0, 1.05, 0);
  col.addColored('garlandRibbon', sash, 0x8e1424, m);
  const bowPos = new THREE.Vector3(0, 1.05, 0.38).applyMatrix4(m);
  addVelvetBow(col, bowPos.x, bowPos.y, bowPos.z, yaw, 0.54, 0x9b1626, 0xe8bf68);

  // Snow soil bed & overflowing cascading frosted spruce boughs + 3-tier miniature topiary crown (y = 1.20..2.02)
  col.addSphere('snow', x, 1.24, z, 0.32, 0.10, 0.32, 8, 5);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + rng() * 0.2;
    const frond = new THREE.ConeGeometry(0.13, 0.44, 5);
    frond.rotateX(1.18 + rng() * 0.18);
    frond.rotateY(a);
    frond.translate(Math.sin(a) * 0.32, 1.22, Math.cos(a) * 0.32);
    col.add('garlandSpruce', frond, m, 'keep');

    if (i % 2 === 0) {
      const snowTip = new THREE.SphereGeometry(0.11, 6, 4);
      snowTip.scale(1.1, 0.45, 1.1);
      snowTip.translate(Math.sin(a) * 0.36, 1.29, Math.cos(a) * 0.36);
      col.add('snow', snowTip, m, 'keep');
    }
    const berry = new THREE.SphereGeometry(0.036, 5, 4);
    berry.translate(Math.sin(a + 0.35) * 0.30, 1.32, Math.cos(a + 0.35) * 0.30);
    col.addColored('garlandRibbon', berry, i % 2 === 0 ? 0xe8bf68 : 0xb01a2c, m);
  }

  const tiers = [
    { y: 1.44, r: 0.37, h: 0.44 },
    { y: 1.72, r: 0.28, h: 0.38 },
    { y: 1.94, r: 0.18, h: 0.30 },
  ];
  for (let ti = 0; ti < tiers.length; ti++) {
    const t = tiers[ti];
    const rot = rng() * TAU;
    const pine = new THREE.ConeGeometry(t.r, t.h, 9);
    pine.rotateY(rot);
    pine.translate(0, t.y, 0);
    col.add('garlandSpruce', pine, m, 'keep');

    const flock = new THREE.ConeGeometry(t.r * 0.84, t.h * 0.50, 9);
    flock.rotateY(rot + 0.25);
    flock.translate(0, t.y + t.h * 0.24, 0);
    col.add('snow', flock, m, 'keep');
  }
  col.addSphere('gold', x, 2.11, z, 0.055, 0.068, 0.055, 6, 4);

  // Warm micro-fairy lights nestled inside frosted planter foliage
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + seed * 0.37;
    const ly = 1.34 + (i % 3) * 0.24;
    const lr = 0.34 - (i % 3) * 0.07;
    const lp = new THREE.Vector3(Math.sin(a) * lr, ly, Math.cos(a) * lr).applyMatrix4(m);
    lights.push({ p: [lp.x, lp.y, lp.z], c: i % 2 ? PAL.gold : PAL.warm, size: 0.145, ph: i / 5 });
  }

  contactStatic.push({
    type: 'ellipse', x, z, rx: 0.52, rz: 0.52, yaw: 0,
    strength: 0.56, softness: 0.34, height: 0, visible: true,
  });
}

// Extruded rectangular spandrel with semicircular arch cut out
function makeArchSpandrelShape(width, archR, topMargin = 0.24) {
  const hw = width * 0.5;
  const h = archR + topMargin;
  const s = new THREE.Shape();
  s.moveTo(-hw, 0);
  s.lineTo(-hw, h);
  s.lineTo(hw, h);
  s.lineTo(hw, 0);
  s.absarc(0, 0, archR, 0, Math.PI, false);
  s.closePath();
  return s;
}

function makeArchedGlassShape(width, height) {
  const r = width * 0.5;
  const straightH = Math.max(0.1, height - r);
  const s = new THREE.Shape();
  s.moveTo(-r, 0);
  s.lineTo(r, 0);
  s.lineTo(r, straightH);
  s.absarc(0, straightH, r, 0, Math.PI, false);
  s.closePath();
  return s;
}

const BRONZE_OFFSET = 0.032;

function addFanlight(push, r, springY, barZ, divisions, gauge) {
  const hub = new THREE.TorusGeometry(r * 0.36, gauge * 0.78, 5, 12, Math.PI);
  hub.translate(0, springY, barZ);
  push('portalBronze', hub);
  for (let k = 1; k < divisions; k++) {
    const spoke = new THREE.BoxGeometry(gauge, r * 0.98, gauge * 1.3);
    spoke.translate(0, r * 0.49, 0);
    spoke.rotateZ(Math.PI * (k / divisions - 0.5));
    spoke.translate(0, springY, barZ);
    push('portalBronze', spoke);
  }
}

// Decorative Baroque arched window surround + carved keystone + pediment + Juliet balcony + leaded fanlight transom
function addArchedWindowAssembly(col, {
  x, y, z, yaw = 0, width = 2.4, height = 8.0, wallDepth = 0.74,
  translucent = true, pediment = 'triangular', glassBucket = 'clearGlass',
  julietBalcony = null, fanlightTransom = false,
}) {
  const m = makeMatrix(x, y, z, yaw);
  const r = width * 0.5;
  const springY = height - r;
  const push = (key, raw, uvMode = 'auto') => col.add(key, raw, m, uvMode);

  const spandrel = new THREE.ExtrudeGeometry(
    makeArchSpandrelShape(width + 0.04, r, 0.22),
    { depth: wallDepth, bevelEnabled: false, curveSegments: 12 },
  );
  spandrel.translate(0, springY, -wallDepth);
  push('limestone', spandrel);

  const sill = new THREE.BoxGeometry(width + 0.46, 0.20, wallDepth + 0.32);
  sill.translate(0, -0.08, -wallDepth * 0.5 + 0.09);
  push('trim', sill);
  for (const sx of [-1, 1]) {
    const corbel = new THREE.BoxGeometry(0.20, 0.36, 0.26);
    corbel.translate(sx * (r + 0.04), -0.33, 0.08);
    push('trim', corbel);
  }

  // Deepened dark cut-stone inner reveal & beveled arch soffit shadow on tall Ballroom translucent windows
  if (translucent && wallDepth >= 0.6) {
    const revD = wallDepth * 0.48;
    const revZ = -revD * 0.5 + 0.01;
    for (const sx of [-1, 1]) {
      const revealJamb = new THREE.BoxGeometry(0.11, springY + 0.04, revD);
      revealJamb.translate(sx * (r - 0.02), springY * 0.5, revZ);
      push('shadow', revealJamb);
      const innerShadowLine = new THREE.BoxGeometry(0.06, springY + 0.04, 0.10);
      innerShadowLine.translate(sx * (r - 0.01), springY * 0.5, 0.03);
      push('shadow', innerShadowLine);
    }
    const archReveal = new THREE.TorusGeometry(r - 0.01, 0.068, 5, 14, Math.PI);
    archReveal.translate(0, springY, -0.05);
    push('shadow', archReveal);
  }

  for (const sx of [-1, 1]) {
    const jamb = new THREE.BoxGeometry(0.18, springY + 0.06, 0.14);
    jamb.translate(sx * (r + 0.08), springY * 0.5, 0.04);
    push('trim', jamb);
  }
  const archRim = new THREE.TorusGeometry(r + 0.08, 0.095, 6, 16, Math.PI);
  archRim.translate(0, springY, 0.04);
  push('trim', archRim);

  // Sculpted Baroque tapered carved keystone console crowning the arch apex
  const kPos = new THREE.Vector3(0, height + 0.08, 0.10).applyMatrix4(m);
  addCarvedKeystone(col, kPos.x, kPos.y, kPos.z, yaw, 0.96, 0.22);

  if (pediment === 'triangular') {
    const pedShape = new THREE.Shape();
    pedShape.moveTo(-(r + 0.38), 0);
    pedShape.lineTo(0, 0.62);
    pedShape.lineTo(r + 0.38, 0);
    pedShape.closePath();
    const ped = new THREE.ExtrudeGeometry(pedShape, { depth: 0.28, bevelEnabled: false });
    ped.translate(0, height + 0.26, -0.02);
    push('trim', ped);
    const pedSnow = new THREE.BoxGeometry(r * 1.50, 0.09, 0.26);
    pedSnow.rotateZ(-0.35);
    pedSnow.translate(r * 0.52, height + 0.58, 0.12);
    push('snow', pedSnow);
    const pedSnowL = new THREE.BoxGeometry(r * 1.50, 0.09, 0.26);
    pedSnowL.rotateZ(0.35);
    pedSnowL.translate(-r * 0.52, height + 0.58, 0.12);
    push('snow', pedSnowL);
    const hoodBar = new THREE.BoxGeometry(width + 0.84, 0.14, 0.30);
    hoodBar.translate(0, height + 0.24, 0.10);
    push('gold', hoodBar);
  } else if (pediment === 'curved') {
    const hoodArc = new THREE.TorusGeometry(r + 0.34, 0.09, 6, 16, Math.PI * 0.72);
    hoodArc.rotateZ(Math.PI * 0.14);
    hoodArc.translate(0, springY + 0.26, 0.12);
    push('gold', hoodArc);
  }

  // Real openings retain their recessed glazing and slender leadwork.
  // All blind arches use one French frame, including the east wing.
  const glassZ = translucent ? -wallDepth * 0.42 : 0.02;
  const barZ = translucent ? glassZ : glassZ + BRONZE_OFFSET;
  const bar = (bx, by, w, h, d) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(bx, by, barZ);
    push('portalBronze', g);
  };
  if (translucent) {
    bar(0, springY * 0.5, 0.065, springY, 0.075);
    const transomY = Math.min(springY - 0.04, height * 0.54);
    bar(0, transomY, width - 0.04, 0.09, 0.085);
    bar(0, springY, width - 0.04, 0.075, 0.08);
    for (const fy of [0.22, 0.42, 0.72]) {
      if (Math.abs(springY * fy - transomY) >= 0.35) bar(0, springY * fy, width - 0.06, 0.04, 0.05);
    }
    addFanlight(push, r, springY, barZ, 4, 0.036);
  } else {
    bar(0, springY * 0.5, 0.075, springY, 0.055);
    for (const sx of [-0.52, 0.52]) bar(sx * r, springY * 0.5, 0.038, springY, 0.042);
    bar(0, springY, width - 0.04, 0.085, 0.062);
    const fillet = new THREE.BoxGeometry(width - 0.06, 0.026, 0.016);
    fillet.translate(0, springY, barZ + 0.033);
    push('gold', fillet);
    for (const fy of [0.22, 0.44, 0.66, 0.84]) {
      bar(0, springY * fy, width - 0.04, fy === 0.44 ? 0.072 : 0.042, 0.046);
    }
    addFanlight(push, r, springY, barZ, 6, 0.038);
  }

  if (translucent && fanlightTransom) {
    // Keep main window pane 100% clear glass so Ballroom/Salon chandeliers shine unobstructed!
    const rectPane = new THREE.PlaneGeometry(width - 0.04, springY - 0.02);
    rectPane.translate(0, springY * 0.5, glassZ);
    push(glassBucket, rectPane);
    // Frosted antique gold-leaded fanlight stained-glass solely inside upper semicircular arch
    const fanGeo = makeFanlightTransomGeo(r - 0.02, 0, 14);
    fanGeo.translate(0, springY, glassZ);
    push('transomGlass', fanGeo, 'keep');
  } else {
    const pane = new THREE.ShapeGeometry(makeArchedGlassShape(width - 0.04, height - 0.02), 12);
    pane.translate(0, 0.01, glassZ);
    push(translucent ? glassBucket : 'warmGlow', pane);
  }

  // Optional delicate gilded wrought-iron Juliet balcony beneath 2nd-floor tall French window
  if (julietBalcony) {
    const jPos = new THREE.Vector3(0, julietBalcony.yLocal ?? 0, 0.02).applyMatrix4(m);
    addJulietBalcony(col, jPos.x, jPos.y, jPos.z, width, yaw, julietBalcony.depth ?? 0.36);
  }
}

// Ornate gilded Baroque arched Mansard dormer window with carved scroll volutes, sunburst shell crest & warm attic light
function addMansardDormer(col, lights, x, y, z, yaw = 0, scale = 1) {
  const m = makeMatrix(x, y, z, yaw);
  const push = (key, raw) => col.add(key, raw, m);

  // Carved limestone cheek housing + projecting sill ledge + engaged side pilasters
  const box = new THREE.BoxGeometry(1.30 * scale, 1.72 * scale, 1.18 * scale);
  box.translate(0, 0.86 * scale, -0.44 * scale);
  push('trim', box);
  const sill = new THREE.BoxGeometry(1.52 * scale, 0.14 * scale, 0.34 * scale);
  sill.translate(0, 0.14 * scale, 0.12 * scale);
  push('trim', sill);

  // Flanking classical cheek pilasters & carved Baroque scroll volutes with gold bosses
  for (const s of [-1, 1]) {
    const pil = new THREE.BoxGeometry(0.16 * scale, 1.32 * scale, 0.18 * scale);
    pil.translate(s * 0.58 * scale, 0.82 * scale, 0.10 * scale);
    push('trim', pil);
    const pilCap = new THREE.BoxGeometry(0.22 * scale, 0.12 * scale, 0.22 * scale);
    pilCap.translate(s * 0.58 * scale, 1.48 * scale, 0.12 * scale);
    push('gold', pilCap);

    const volute = new THREE.TorusGeometry(0.20 * scale, 0.062 * scale, 4, 8, Math.PI * 1.25);
    volute.rotateZ(s > 0 ? -Math.PI * 0.25 : Math.PI * 0.75);
    volute.translate(s * 0.74 * scale, 0.56 * scale, 0.06 * scale);
    push('trim', volute);
    const goldAccent = new THREE.SphereGeometry(0.068 * scale, 5, 4);
    goldAccent.translate(s * 0.74 * scale, 0.56 * scale, 0.11 * scale);
    push('gold', goldAccent);
  }

  // Curved scalloped slate Mansard barrel hood + drifted snow cap
  const roofCap = new THREE.CylinderGeometry(0.74 * scale, 0.80 * scale, 1.34 * scale, 8, 1, false, 0, Math.PI);
  roofCap.rotateZ(Math.PI / 2);
  roofCap.rotateY(Math.PI / 2);
  roofCap.translate(0, 1.62 * scale, -0.44 * scale);
  push('slateRoof', roofCap);

  const snowCap = new THREE.SphereGeometry(0.68 * scale, 6, 4, 0, TAU, 0, Math.PI * 0.55);
  snowCap.scale(1.12, 0.44, 1.06);
  snowCap.translate(0, 2.00 * scale, -0.36 * scale);
  push('snow', snowCap);

  // Ornate gilded Baroque arched hood pediment, carved keystone & radiant shell/sunburst crest + finial spire
  const crestArc = new THREE.TorusGeometry(0.62 * scale, 0.078 * scale, 5, 12, Math.PI);
  crestArc.translate(0, 1.42 * scale, 0.16 * scale);
  push('gold', crestArc);
  const archStone = new THREE.TorusGeometry(0.52 * scale, 0.065 * scale, 4, 10, Math.PI);
  archStone.translate(0, 1.36 * scale, 0.14 * scale);
  push('trim', archStone);
  for (let k = -2; k <= 2; k++) {
    const ray = new THREE.BoxGeometry(0.052 * scale, 0.28 * scale, 0.05 * scale);
    ray.translate(0, 0.24 * scale, 0);
    ray.rotateZ(k * 0.34);
    ray.translate(0, 1.78 * scale, 0.16 * scale);
    push('gold', ray);
  }
  const topFinial = new THREE.SphereGeometry(0.115 * scale, 7, 5);
  topFinial.translate(0, 2.34 * scale, 0.02 * scale);
  push('gold', topFinial);
  const finialTip = new THREE.CylinderGeometry(0.016 * scale, 0.045 * scale, 0.30 * scale, 6);
  finialTip.translate(0, 2.54 * scale, 0.02 * scale);
  push('gold', finialTip);

  // Tall Baroque arched attic window pane with burnished bronze muntins & warm cozy attic glow
  const winW = 0.84 * scale;
  const winH = 1.24 * scale;
  const archGlass = new THREE.ShapeGeometry(makeArchedGlassShape(winW, winH), 12);
  archGlass.translate(0, 0.24 * scale, 0.16 * scale);
  push('warmGlow', archGlass);

  const frameRim = new THREE.TorusGeometry(winW * 0.5, 0.048 * scale, 5, 12, Math.PI);
  frameRim.translate(0, 0.24 * scale + (winH - winW * 0.5), 0.175 * scale);
  push('gold', frameRim);
  const barZ = 0.16 * scale + BRONZE_OFFSET;
  const spring = winH - winW * 0.5;
  const barV = new THREE.BoxGeometry(0.038 * scale, spring, 0.042 * scale);
  barV.translate(0, 0.24 * scale + spring * 0.5, barZ);
  push('portalBronze', barV);
  for (const fy of [0.5, 1]) {
    const rail = new THREE.BoxGeometry(winW * 0.96, 0.036 * scale, 0.04 * scale);
    rail.translate(0, 0.24 * scale + spring * fy, barZ);
    push('portalBronze', rail);
  }
  addFanlight(push, winW * 0.5, 0.24 * scale + spring, barZ, 4, 0.024 * scale);

  // Tiny warm glowing attic light pearl sparkling softly inside the dormer window
  const wp = new THREE.Vector3(0, 0.88 * scale, 0.26 * scale).applyMatrix4(m);
  lights.push({ p: [wp.x, wp.y, wp.z], c: PAL.warm, size: 0.24 * scale });
}

// ---------------------------------------------------------------- Royal Gilded Baroque Roof Lantern Pavilion
// Symmetrical pair perched on the Main Mansard Roof at x = ±12.0, yBase = 16.45, z = -40.4
// (aligned axially with facade x = ±12 pilasters & dormers, clear of Central Observatory Dome & Corner Pavilions).
// Creates the 5-peak imperial skyline: Corner Pavilion 19.9m -> Wing Lantern Pavilion 21.8m -> Central Dome 28.6m.
function addRoyalLanternPavilion(col, lights, uplightCol, x, yBase, z) {
  const baseY = yBase - 0.20; // 16.25m anchored solidly into Mansard roof deck

  // 1) Stepped Classical Limestone Pedestal Base (y = 16.25 .. 16.85)
  col.addBox('shadow', x, baseY + 0.11, z, 4.94, 0.22, 4.14);
  col.addBox('limestone', x, baseY + 0.30, z, 4.78, 0.34, 3.98);
  col.addBox('gold', x, baseY + 0.48, z, 4.82, 0.065, 4.02);
  col.addBox('trim', x, baseY + 0.555, z, 4.72, 0.095, 3.92);
  col.addBox('snow', x, baseY + 0.605, z, 4.84, 0.055, 4.04);

  // 2) Structural Recessed Core Wall behind the 4 arched bays (y = 16.80 .. 19.50, zero sky leak!)
  col.addBox('limestone', x, 18.16, z, 3.44, 2.68, 2.72);
  // Subtle recessed dark corner shadow reveals behind the paired columns
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      col.addBox('shadow', x + sx * 1.66, 18.16, z + sz * 1.30, 0.34, 2.66, 0.34);
    }
  }

  // 3) 8 Paired Sculpted Corinthian Columns per Pavilion (height = 2.80m, y = 16.80 .. 19.60, 4.4 x 3.6m bay!)
  const addPavilionColumn = (cx, y0, cz, h = 2.80, r = 0.155) => {
    col.addBox('trim', cx, y0 + 0.08, cz, r * 2.65, 0.16, r * 2.65);
    col.addCyl('trim', cx, y0 + 0.20, cz, r * 1.15, r * 1.28, 0.10, 10);
    col.addTorus('gold', cx, y0 + 0.25, cz, r * 1.08, 0.022, 5, 10, 0, Math.PI / 2);
    const shaftH = h - 0.66;
    col.addCyl('trim', cx, y0 + 0.25 + shaftH * 0.5, cz, r * 0.88, r * 1.0, shaftH, 10, false, 0, 0, 0, 'radial');
    const capY = y0 + h - 0.27;
    col.addTorus('gold', cx, capY - 0.14, cz, r * 0.94, 0.024, 5, 10, 0, Math.PI / 2);
    col.addCyl('gold', cx, capY, cz, r * 1.34, r * 0.90, 0.28, 10);
    col.addBox('trim', cx, y0 + h - 0.06, cz, r * 2.78, 0.12, r * 2.78);
  };
  // Coupled Baroque corner pairs framing South, East, West & North arched bays (8 columns total per pavilion)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addPavilionColumn(x + sx * 1.42, 16.80, z + sz * 1.72, 2.80, 0.155);
      addPavilionColumn(x + sx * 2.12, 16.80, z + sz * 1.12, 2.80, 0.155);
    }
  }

  // 4) 3 Tall Warm-Gold Arched Windows (South, East, West) + Matching Rear North Window (height = 2.25m!)
  //    Reuses mats.warmGlow so every pane automatically inherits applyLivingWindows & uConfessWave!
  const addLanternWindow = (lx, ly, lz, yaw, winW, winH) => {
    const m = makeMatrix(x + lx, ly, z + lz, yaw);
    const push = (key, raw, uvMode = 'auto') => col.add(key, raw, m, uvMode);
    const wr = winW * 0.5;
    const springY = winH - wr;

    // Dark recessed reveal frame & carved stone surround
    for (const s of [-1, 1]) {
      const rev = new THREE.BoxGeometry(0.10, springY + 0.04, 0.22);
      rev.translate(s * (wr + 0.03), springY * 0.5, -0.06);
      push('shadow', rev);
      const jamb = new THREE.BoxGeometry(0.14, springY + 0.08, 0.14);
      jamb.translate(s * (wr + 0.11), springY * 0.5, 0.04);
      push('trim', jamb);
    }
    const sill = new THREE.BoxGeometry(winW + 0.44, 0.13, 0.28);
    sill.translate(0, -0.05, 0.06);
    push('trim', sill);

    const archRim = new THREE.TorusGeometry(wr + 0.09, 0.068, 5, 14, Math.PI);
    archRim.translate(0, springY, 0.04);
    push('trim', archRim);

    const goldHood = new THREE.TorusGeometry(wr + 0.18, 0.044, 5, 14, Math.PI * 0.86);
    goldHood.rotateZ(Math.PI * 0.07);
    goldHood.translate(0, springY + 0.02, 0.08);
    push('gold', goldHood);

    // Sculpted gilded keystone at arch apex
    const ks = new THREE.BoxGeometry(0.18, 0.24, 0.16);
    ks.translate(0, winH + 0.06, 0.09);
    push('gold', ks);

    // Warm living candlelit arched pane (z = 0 in local XY -> attachWindowSeed tags isPane = 1!)
    const paneGeo = new THREE.ShapeGeometry(makeArchedGlassShape(winW, winH), 12);
    push('warmGlow', paneGeo);

    // Delicate burnished bronze French muntins & radial fanlight
    const barZ = BRONZE_OFFSET;
    const bar = (bx, by, bw, bh, bd) => {
      const g = new THREE.BoxGeometry(bw, bh, bd);
      g.translate(bx, by, barZ);
      push('portalBronze', g);
    };
    bar(0, springY * 0.5, 0.052, springY, 0.048);
    bar(0, springY, winW - 0.02, 0.058, 0.052);
    for (const fy of [0.34, 0.68]) bar(0, springY * fy, winW - 0.04, 0.036, 0.040);
    const fillet = new THREE.BoxGeometry(winW - 0.04, 0.024, 0.016);
    fillet.translate(0, springY, barZ + 0.026);
    push('gold', fillet);
    addFanlight(push, wr, springY, barZ, 4, 0.028);
  };

  addLanternWindow(0, 17.02, 1.48, 0, 1.62, 2.25);             // South hero face
  addLanternWindow(1.84, 17.02, 0, Math.PI * 0.5, 1.32, 2.25); // East face
  addLanternWindow(-1.84, 17.02, 0, -Math.PI * 0.5, 1.32, 2.25); // West face
  addLanternWindow(0, 17.02, -1.48, Math.PI, 1.52, 2.25);      // North rear face

  // 5) Classical Baroque Entablature, Shadow Soffit & Snow-Capped Cornice (y = 19.44 .. 19.88)
  col.addBox('limestone', x, 19.50, z, 4.52, 0.16, 3.72);
  col.addFriezeBox(x, 19.62, z, 4.64, 0.22, 3.84, 0);
  col.addBox('shadow', x, 19.72, z, 4.74, 0.08, 3.94);
  col.addBox('trim', x, 19.80, z, 5.00, 0.16, 4.20);
  col.addBox('gold', x, 19.87, z, 5.04, 0.045, 4.24);
  col.addBox('snow', x, 19.91, z, 4.92, 0.075, 4.12);

  // 4 Petite Classical Corner Urn Acroteria & subtle warm cornice pearls
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addClassicalUrn(col, x + sx * 2.18, 19.88, z + sz * 1.78, 0.44);
      lights.push({ p: [x + sx * 2.18, 19.84, z + sz * 1.78], c: PAL.gold, size: 0.20, ph: (sx + sz) * 0.25 + 0.5 });
    }
  }

  // 6) Deep-Blue Copper-Slate Baroque Ogee Bell Dome Roof (springing at y = 19.50m -> crown y = 21.06m, snow-draped!)
  const bellProfile = [
    [1.96, 0.00],
    [1.92, 0.26],
    [1.64, 0.64],
    [1.16, 1.04],
    [0.64, 1.34],
    [0.32, 1.48],
    [0.00, 1.56],
  ];
  const bellScaleX = 1.16;
  const bellScaleZ = 0.94;
  const bellPts = bellProfile.map(([r, py]) => new THREE.Vector2(r, py));
  const bellGeo = new THREE.LatheGeometry(bellPts, 16);
  scaleLatheUVs(bellGeo, 4, 1.4);
  bellGeo.scale(bellScaleX, 1.0, bellScaleZ);
  bellGeo.computeVertexNormals();
  col.add('slateRoof', bellGeo, makeMatrix(x, 19.50, z), 'keep');

  // Moonlit winter snow blanket resting gracefully over the upper bell dome shoulders (y = 20.18 .. 21.05)
  const snowBellPts = [
    [1.62, 0.68],
    [1.22, 1.04],
    [0.72, 1.34],
    [0.36, 1.48],
    [0.00, 1.56],
  ].map(([r, py]) => new THREE.Vector2(r + 0.032, py + 0.022));
  const snowBellGeo = new THREE.LatheGeometry(snowBellPts, 14);
  snowBellGeo.scale(bellScaleX, 1.0, bellScaleZ);
  snowBellGeo.computeVertexNormals();
  col.add('snow', snowBellGeo, makeMatrix(x, 19.50, z));

  // 8 Sculpted Champagne-Gold Meridian Bell Ribs + Base Scroll Bosses + Symphony/Confession Resonance Sleeves (+0 calls!)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const sa = Math.sin(a);
    const ca = Math.cos(a);
    const rPts = bellProfile.slice(1).map(([r, py]) =>
      new THREE.Vector3(x + sa * (r + 0.045) * bellScaleX, 19.50 + py, z + ca * (r + 0.045) * bellScaleZ),
    );
    const ribPath = new THREE.CatmullRomCurve3(rPts);
    col.add('gold', new THREE.TubeGeometry(ribPath, 10, 0.044, 5, false), null, 'keep');
    if (uplightCol) uplightCol.addWingRib(ribPath, i);
    col.addSphere('gold', x + sa * 1.96 * bellScaleX, 19.86, z + ca * 1.96 * bellScaleZ, 0.085, 0.10, 0.085, 6, 4);
  }

  // 7) Crowning Gilded Sunburst Floral Finial Spire reaching exact peak y = 21.80m!
  col.addCyl('gold', x, 21.04, z, 0.34, 0.44, 0.14, 12);
  col.addTorus('gold', x, 21.11, z, 0.36, 0.038, 5, 12, 0, Math.PI / 2);
  col.addCyl('gold', x, 21.21, z, 0.14, 0.24, 0.20, 10);
  col.addSphere('gold', x, 21.34, z, 0.14, 0.135, 0.14, 8, 6);
  // Slender tapered finial needle & radiant 8-ray gilded sunburst flower rosette (top tip exact y = 21.80m!)
  col.addCyl('gold', x, 21.58, z, 0.016, 0.056, 0.44, 6);
  col.addTorus('gold', x, 21.56, z, 0.125, 0.024, 5, 12);
  col.addSphere('gold', x, 21.56, z, 0.068, 0.068, 0.052, 7, 5);
  for (let k = 0; k < 8; k++) {
    const ra = (k / 8) * TAU;
    const isMajor = k % 2 === 0;
    const rLen = isMajor ? 0.19 : 0.12;
    const ray = new THREE.BoxGeometry(isMajor ? 0.036 : 0.026, rLen, 0.032);
    ray.translate(0, 0.05 + rLen * 0.5, 0);
    ray.rotateZ(ra);
    col.add('gold', ray, makeMatrix(x, 21.56, z));
  }
  lights.push({ p: [x, 21.56, z + 0.06], c: PAL.gold, size: 0.42 });
  if (uplightCol) uplightCol.addCrownStar(x, 21.56, z, 0.44, 2.74, 0.78, x < 0 ? 0.25 : 0.75);
}

// ---------------------------------------------------------------- animated double door builder
function buildAnimatedDoubleDoors(parent, {
  x, y, z, yaw = 0,
  openingWidth = 4.8,
  leafHeight = 4.35,
  swingOutSign = 1,
  style = 'ballroom',
  mats,
}) {
  const frameGroup = new THREE.Group();
  frameGroup.position.set(x, y, z);
  frameGroup.rotation.y = yaw;
  parent.add(frameGroup);

  const leafW = openingWidth * 0.5 - 0.04;
  const leafDepth = 0.11;
  const glassMat = style === 'conservatory' ? mats.conservatoryGlass : mats.clearGlass;

  const makeLeaf = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (openingWidth * 0.5 - 0.02), 0, 0);
    frameGroup.add(pivot);

    const cx = -side * leafW * 0.5;
    const opaqueGeos = [];
    const pushColored = (raw, hex) => {
      const geo = normalizeGeo(raw, true);
      setVertexColor(geo, hex);
      opaqueGeos.push(geo);
    };

    const baseHex = style === 'salon' ? 0x4c2619 : style === 'conservatory' ? 0xe7dcc6 : 0x342620;
    const trimHex = 0xc99f4c; // burnished antique champagne-gold (zero glare!)

    const stileW = 0.14;
    for (const sx of [0.07, leafW - 0.07]) {
      const g = new THREE.BoxGeometry(stileW, leafHeight, leafDepth);
      g.translate(-side * sx, leafHeight * 0.5, 0);
      pushColored(g, baseHex);
    }
    const kickH = style === 'salon' ? 1.45 : style === 'conservatory' ? 0.92 : 1.05;
    const kick = new THREE.BoxGeometry(leafW, kickH, leafDepth);
    kick.translate(cx, kickH * 0.5, 0);
    pushColored(kick, baseHex);

    for (const fz of [-1, 1]) {
      const panel = new THREE.BoxGeometry(leafW - 0.34, kickH - 0.28, 0.025);
      panel.translate(cx, kickH * 0.5, fz * (leafDepth * 0.5 + 0.01));
      pushColored(panel, trimHex);
    }

    const topRail = new THREE.BoxGeometry(leafW, 0.18, leafDepth);
    topRail.translate(cx, leafHeight - 0.09, 0);
    pushColored(topRail, baseHex);

    const midRailY = mix(kickH, leafHeight, 0.52);
    const midRail = new THREE.BoxGeometry(leafW - 0.18, 0.08, leafDepth * 0.85);
    midRail.translate(cx, midRailY, 0);
    pushColored(midRail, trimHex);

    const vertBar = new THREE.BoxGeometry(0.06, leafHeight - kickH - 0.18, leafDepth * 0.72);
    vertBar.translate(cx, (kickH + leafHeight - 0.18) * 0.5, 0);
    pushColored(vertBar, trimHex);

    const handleX = -side * (leafW - 0.22);
    for (const fz of [-1, 1]) {
      const plate = new THREE.BoxGeometry(0.09, 0.34, 0.028);
      plate.translate(handleX, 1.38, fz * (leafDepth * 0.5 + 0.014));
      pushColored(plate, trimHex);
      const ring = new THREE.TorusGeometry(0.075, 0.016, 5, 10);
      ring.translate(handleX, 1.32, fz * (leafDepth * 0.5 + 0.042));
      pushColored(ring, trimHex);
    }

    const mergedOpaque = mergeGeometries(opaqueGeos, false);
    for (const g of opaqueGeos) g.dispose();
    const frameMesh = new THREE.Mesh(mergedOpaque, mats.doorOpaque);
    frameMesh.name = `PalaceDoor_${style}_${side < 0 ? 'L' : 'R'}`;
    pivot.add(frameMesh);

    const glassH = leafHeight - kickH - 0.16;
    const glassGeo = new THREE.PlaneGeometry(leafW - 0.22, glassH);
    glassGeo.translate(cx, kickH + glassH * 0.5, 0);
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.name = `PalaceDoorGlass_${style}_${side < 0 ? 'L' : 'R'}`;
    pivot.add(glassMesh);

    return pivot;
  };

  const leftPivot = makeLeaf(-1);
  const rightPivot = makeLeaf(1);

  return {
    group: frameGroup,
    leftPivot,
    rightPivot,
    openFrac: 0,
    targetFrac: 0,
    holdUntil: -Infinity,
    swingOutSign,
    applyAngle(frac) {
      const a = clamp(frac, 0, 1) * 1.82 * swingOutSign;
      leftPivot.rotation.y = -a;
      rightPivot.rotation.y = a;
    },
  };
}

// ---------------------------------------------------------------- main builder
export function buildPalace(scene, textures, ledSys, palaceTextures = null) {
  const group = new THREE.Group();
  group.name = 'Imperial Winter Palace Complex';
  scene.add(group);

  const ptex = palaceTextures || createPalaceTextures();
  const fallbackBump = ptex.limestoneBump ? null : createFallbackLimestoneBump();
  const plaqueAtlas = createPlaqueAtlasTexture();

  // Compute repeat-invariant world-space UV scale factors calibrated to palace_textures.js (8x4 ashlar, 8x8 slate, 4:1 frieze)
  const lmRepX = ptex.limestoneMap?.repeat?.x || 1;
  const lmRepY = ptex.limestoneMap?.repeat?.y || 1;
  const slRepX = ptex.slateRoofMap?.repeat?.x || 1;
  const slRepY = ptex.slateRoofMap?.repeat?.y || 1;

  // Calibrated luxury Imperial Winter Palace PBR material palette
  const mats = {
    limestone: new THREE.MeshStandardMaterial({
      color: ptex.limestoneMap ? 0xfffaf3 : 0xebdcca,
      map: ptex.limestoneMap || null,
      bumpMap: ptex.limestoneBump || fallbackBump,
      bumpScale: 0.038,
      roughnessMap: ptex.limestoneRough || null,
      emissive: new THREE.Color(0x523b22),
      emissiveIntensity: 0.03,
      roughness: ptex.limestoneRough ? 1.0 : 0.78,
      metalness: 0.04,
      envMapIntensity: 0.98,
    }),
    trim: new THREE.MeshStandardMaterial({
      color: ptex.limestoneMap ? 0xfffdf8 : 0xf6ede0,
      map: ptex.limestoneMap || null,
      bumpMap: ptex.limestoneBump || fallbackBump,
      bumpScale: 0.020,
      roughnessMap: ptex.limestoneRough || null,
      emissive: new THREE.Color(0x62492f),
      emissiveIntensity: 0.035,
      roughness: ptex.limestoneRough ? 0.86 : 0.64,
      metalness: 0.06,
      envMapIntensity: 1.08,
    }),
    shadow: new THREE.MeshStandardMaterial({
      color: ptex.limestoneMap ? 0xc2b097 : 0xc4b299,
      map: ptex.limestoneMap || null,
      bumpMap: ptex.limestoneBump || fallbackBump,
      bumpScale: 0.052,
      roughnessMap: ptex.limestoneRough || null,
      emissive: new THREE.Color(0x2d2117),
      emissiveIntensity: 0.0,
      roughness: ptex.limestoneRough ? 1.0 : 0.86,
      metalness: 0.03,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: 0xebc26b,
      emissive: new THREE.Color(0x7c5318),
      emissiveIntensity: 0.06,
      roughness: 0.26,
      metalness: 0.78,
      envMapIntensity: 1.40,
    }),
    gildedFrieze: new THREE.MeshStandardMaterial({
      color: ptex.gildedFriezeMap ? 0xffffff : 0xe8bf68,
      map: ptex.gildedFriezeMap || null,
      bumpMap: ptex.gildedFriezeBump || null,
      bumpScale: 0.062,
      emissive: new THREE.Color(0x704d1b),
      emissiveIntensity: 0.04,
      roughness: 0.36,
      metalness: 0.44,
      envMapIntensity: 1.25,
    }),
    slateRoof: new THREE.MeshStandardMaterial({
      color: ptex.slateRoofMap ? 0xffffff : 0x1f2d47,
      map: ptex.slateRoofMap || null,
      bumpMap: ptex.slateRoofBump || null,
      bumpScale: 0.058,
      emissive: new THREE.Color(0x132242),
      emissiveIntensity: 0.025,
      roughness: 0.46,
      metalness: 0.16,
      envMapIntensity: 1.28,
    }),
    snow: new THREE.MeshStandardMaterial({
      color: 0xe8f1fc,
      emissive: new THREE.Color(0x3a527c),
      emissiveIntensity: 0.045,
      roughness: 0.86,
      metalness: 0.02,
    }),
    bronze: new THREE.MeshStandardMaterial({
      color: 0x322723,
      emissive: new THREE.Color(0x120d0c),
      emissiveIntensity: 0.04,
      roughness: 0.40,
      metalness: 0.64,
      envMapIntensity: 1.05,
    }),
    // Glare-free burnished antique bronze / champagne-gold for open Ballroom & Wing portal fanlight transoms!
    portalBronze: new THREE.MeshStandardMaterial({
      color: 0x5c452d,
      emissive: new THREE.Color(0x1d1308),
      emissiveIntensity: 0.08,
      roughness: 0.58,
      metalness: 0.52,
      envMapIntensity: 0.48,
    }),
    warmGlow: new THREE.MeshStandardMaterial({
      color: 0xffd99c,
      emissive: new THREE.Color(0xffbe66),
      emissiveIntensity: 1.04,
      roughness: 0.36,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
    clearGlass: new THREE.MeshStandardMaterial({
      color: 0xffe8c2,
      emissive: new THREE.Color(0xffb454),
      emissiveIntensity: 0.46,
      transparent: true,
      opacity: 0.23,
      roughness: 0.10,
      metalness: 0.10,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMapIntensity: 1.05,
    }),
    conservatoryGlass: new THREE.MeshStandardMaterial({
      color: 0xd0eeff,
      emissive: new THREE.Color(0x30485c),
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.22,
      roughness: 0.26,
      metalness: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMapIntensity: 1.45,
    }),
    // Delicate frosted antique-gold leaded fanlight stained glass for upper palace arch transoms (zero glare!)
    transomGlass: new THREE.MeshStandardMaterial({
      color: 0xfff3dd,
      map: ptex.transomGlassMap || null,
      emissiveMap: ptex.transomGlassMap || null,
      emissive: new THREE.Color(0x9a6d2c),
      emissiveIntensity: 0.26,
      transparent: true,
      opacity: 0.30,
      roughness: 0.24,
      metalness: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMapIntensity: 0.68,
    }),
    plaque: new THREE.MeshStandardMaterial({
      map: plaqueAtlas,
      emissiveMap: plaqueAtlas,
      emissive: new THREE.Color(0xffe0a6),
      emissiveIntensity: 0.78,
      roughness: 0.42,
      metalness: 0.12,
    }),
    garlandSpruce: new THREE.MeshStandardMaterial({
      color: 0x1b4e30,
      emissive: new THREE.Color(0x06160c),
      emissiveIntensity: 0.08,
      roughness: 0.84,
      metalness: 0.03,
    }),
    garlandRibbon: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0x2e1e0c),
      emissiveIntensity: 0.08,
      roughness: 0.36,
      metalness: 0.32,
      vertexColors: true,
      envMapIntensity: 1.25,
    }),
    doorOpaque: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0x281b10),
      emissiveIntensity: 0.05,
      roughness: 0.48,
      metalness: 0.36,
      vertexColors: true,
      envMapIntensity: 0.90,
    }),
    clock: new THREE.MeshStandardMaterial({
      map: textures?.clock || null,
      emissiveMap: textures?.clock || null,
      emissive: new THREE.Color(0xffe1a8),
      emissiveIntensity: 0.88,
      roughness: 0.52,
    }),
  };

  // Thin sheets have no separate rear surface to composite. Keep both face
  // orientations visible inside and outside, including the six door panes.
  for (const glass of [mats.clearGlass, mats.conservatoryGlass, mats.transomGlass]) {
    glass.forceSinglePass = true;
  }

  // v8 night lighting: stone is no longer self-lit. Real light comes from 16 analytic cone
  // uplights + warm plaza bounce, the moon rim, snow on every up-facing ledge and macro patina.
  setWinterUplights([
    // Main Portico Corinthian columns (4 grazing architectural floods)
    { pos: [-6.7, 0.45, -30.5], aim: [0.0, 0.88, -0.47], intensity: 32, cosOuter: 0.34 },
    { pos: [-3.4, 0.45, -30.4], aim: [0.0, 0.88, -0.47], intensity: 32, cosOuter: 0.34 },
    { pos: [3.4, 0.45, -30.4], aim: [0.0, 0.88, -0.47], intensity: 32, cosOuter: 0.34 },
    { pos: [6.7, 0.45, -30.5], aim: [0.0, 0.88, -0.47], intensity: 32, cosOuter: 0.34 },
    // Main Palace South Facade flanking piers & arched Ballroom windows
    { pos: [-12.8, 0.65, -33.0], aim: [0.0, 0.85, -0.52], intensity: 34, cosOuter: 0.32 },
    { pos: [12.8, 0.65, -33.0], aim: [0.0, 0.85, -0.52], intensity: 34, cosOuter: 0.32 },
    // Corner Pavilions (West & East quoins / pilasters)
    { pos: [-21.05, 0.65, -32.6], aim: [0.0, 0.86, -0.51], intensity: 32, cosOuter: 0.32 },
    { pos: [21.05, 0.65, -32.6], aim: [0.0, 0.86, -0.51], intensity: 32, cosOuter: 0.32 },
    // Elevated Baroque Dome Drum (2 Mansard roof-deck floods illuminating drum pilasters)
    { pos: [-4.4, 16.5, -37.0], aim: [0.28, 0.78, -0.56], intensity: 32, cosOuter: 0.34 },
    { pos: [4.4, 16.5, -37.0], aim: [-0.28, 0.78, -0.56], intensity: 32, cosOuter: 0.34 },
    // NW & NE Sweeping Curved Corinthian Colonnades
    { pos: [-31.8, 0.55, -24.5], aim: [-0.52, 0.78, -0.35], intensity: 32, cosOuter: 0.25 },
    { pos: [31.8, 0.55, -24.5], aim: [0.52, 0.78, -0.35], intensity: 32, cosOuter: 0.25 },
    // West Crystal Orangerie Courtyard Facade & Porch
    { pos: [-26.2, 0.55, -6.2], aim: [-0.58, 0.81, 0.0], intensity: 28, cosOuter: 0.30 },
    { pos: [-26.2, 0.55, 2.4], aim: [-0.58, 0.81, 0.0], intensity: 28, cosOuter: 0.30 },
    // East Royal Salon Courtyard Facade & Porch
    { pos: [26.2, 0.55, -6.2], aim: [0.58, 0.81, 0.0], intensity: 30, cosOuter: 0.30 },
    { pos: [26.2, 0.55, 2.4], aim: [0.58, 0.81, 0.0], intensity: 30, cosOuter: 0.30 },
  ]);

  applyWinterSurface(mats.limestone, { uplights: true, snowAmt: 1.0, patina: 1.0, rimAmt: 0.32, glint: 0.7 });
  applyWinterSurface(mats.trim, { uplights: true, snowAmt: 1.0, patina: 0.7, rimAmt: 0.40, glint: 0.7 });
  applyWinterSurface(mats.shadow, { uplights: true, snowAmt: 0.8, patina: 1.0, rimAmt: 0.20, glint: 0.5 });
  applyWinterSurface(mats.gold, { uplights: true, snowAmt: 0.55, patina: 0.25, rimAmt: 0.30, glint: 0.5 });
  applyWinterSurface(mats.gildedFrieze, { uplights: true, snowAmt: 0.5, patina: 0.35, rimAmt: 0.25, glint: 0.4 });
  applyWinterSurface(mats.bronze, { uplights: true, snowAmt: 0.45, patina: 0.3, rimAmt: 0.25, glint: 0.3 });
  applyWinterSurface(mats.garlandSpruce, { uplights: true, snowAmt: 0.65, patina: 0.15, rimAmt: 0.25, glint: 0.6 });
  applyWinterSurface(mats.garlandRibbon, { uplights: true, snowAmt: 0.2, patina: 0.0, rimAmt: 0.20, glint: 0.0 });
  applyWinterSurface(mats.doorOpaque, { uplights: true, snowAmt: 0.0, patina: 0.2, rimAmt: 0.15, glint: 0.0 });
  // Mansard slopes are 60–70°, so the roof uses a lower snow band: patchy snow clings to the slates,
  // ridges and dormer hoods stay white, and the dark roof gets a silver moon rim.
  applyWinterSurface(mats.slateRoof, { snowAmt: 0.92, snowRange: [0.30, 0.66], patina: 0.5, rimAmt: 0.85, glint: 0.8 });
  applyWinterSurface(mats.snow, { isSnow: true, rimAmt: 0.55, glint: 1.0 });
  const windowLife = applyLivingWindows(mats.warmGlow);
  applyClearGlassConfessWave(mats.clearGlass, windowLife.confessWave);

  const col = createGeoCollector({
    stoneU: 0.26 / lmRepX,
    stoneV: 0.26 / lmRepY,
    slateU: 0.32 / slRepX,
    slateV: 0.34 / slRepY,
  });
  const uplightCol = createUplightCollector();
  const wingStart = z => 5.25 + (z + 12) * 0.055;
  const lights = [];
  const pools = [];
  const contactStatic = [];
  const pickables = [];
  const chimneyPositions = [];

  // ============================================================================================
  // A. MAIN IMPERIAL PALACE (Corps de Logis): x in [-24, +24], z in [-36, -52]
  //    HOLLOW INTERIOR VOLUME: x in [-18.0, +18.0], y in [0, 12.2], z in [-36.8, -51.0]
  // ============================================================================================
  {
    const facadeZ = -36.0;
    const wallT = 0.72; // spans z in [-36.72, -36.0] — clean gap from interior z = -36.80!
    const wallCenterZ = facadeZ - wallT * 0.5;

    // 1) South Facade Lower Dado (y = 0..1.20) — split around OPEN portal x in [-2.4, +2.4]
    for (const s of [-1, 1]) {
      col.addBox('shadow', s * 10.22, 0.24, wallCenterZ + 0.04, 15.64, 0.48, wallT + 0.14);
      col.addBox('limestone', s * 10.22, 0.84, wallCenterZ, 15.64, 0.72, wallT);
      col.addBox('trim', s * 10.22, 1.20, wallCenterZ + 0.05, 15.70, 0.14, wallT + 0.16);
    }

    // 2) South Facade Rusticated Piers between open portal (-2.4..+2.4) & translucent French windows (±6, ±10, ±14)
    const pierSpecs = [
      [-16.65, 2.80], [-12.00, 1.50], [-8.00, 1.50], [-3.575, 2.35],
      [3.575, 2.35], [8.00, 1.50], [12.00, 1.50], [16.65, 2.80],
    ];
    pierSpecs.forEach(([px, pw], pi) => {
      col.addBox('limestone', px, 5.30, wallCenterZ, pw, 8.20, wallT);
      const isPrimaryOuter = Math.abs(px) >= 7.5;
      if (isPrimaryOuter) {
        // St. Petersburg deep-relief engaged Corinthian wall pilasters (bold projection & stepped Attic pedestals)
        const isWideFlank = Math.abs(px) > 15.0;
        const backW = isWideFlank ? 1.56 : 0.88;
        // Crisp dark vertical shadow channels flanking each primary pilaster so relief reads from 60m+
        for (const fs of [-1, 1]) {
          col.addBox('shadow', px + fs * (backW * 0.5 + 0.045), 5.30, facadeZ + 0.08, 0.09, 8.10, 0.16);
        }
        // Thickened projecting backing pilaster & heavy stepped classical pedestal plinth (y = 0..1.66)
        col.addBox('trim', px, 5.30, facadeZ + 0.16, backW, 8.15, 0.32);
        col.addBox('shadow', px, 0.28, facadeZ + 0.22, backW + 0.26, 0.56, 0.46);
        col.addBox('limestone', px, 0.90, facadeZ + 0.20, backW + 0.18, 0.72, 0.42);
        col.addBox('trim', px, 1.38, facadeZ + 0.23, backW + 0.24, 0.28, 0.48);

        // Engaged fluted semi-cylindrical Corinthian columns (paired on ±16.65 piers, grand single on ±8, ±12)
        const colOffsets = isWideFlank ? [-0.42, 0.42] : [0];
        const colR = isWideFlank ? 0.22 : 0.27;
        for (const ox of colOffsets) {
          const cx = px + ox;
          col.addCyl('trim', cx, 1.62, facadeZ + 0.28, colR * 1.15, colR * 1.28, 0.22, 10);
          col.addTorus('gold', cx, 1.74, facadeZ + 0.28, colR * 1.08, 0.032, 5, 10, 0, Math.PI / 2);
          col.addCyl('trim', cx, 5.34, facadeZ + 0.28, colR * 0.88, colR * 1.0, 7.16, 10, false, 0, 0, 0, 'radial');
          col.addTorus('gold', cx, 8.92, facadeZ + 0.28, colR * 0.96, 0.036, 5, 10, 0, Math.PI / 2);
          col.addCyl('gold', cx, 9.14, facadeZ + 0.28, colR * 1.38, colR * 0.90, 0.44, 10);
        }
        // Deep projecting gilded capital frieze & molded classical abacus locking into entablature
        col.addBox('gold', px, 9.20, facadeZ + 0.23, backW + 0.16, 0.36, 0.44);
        col.addBox('trim', px, 9.40, facadeZ + 0.26, backW + 0.26, 0.16, 0.52);

        // Warm palace wrought-iron bracket lanterns mounted proudly on the engaged shaft face
        if (Math.abs(px) >= 7.5 && Math.abs(px) <= 13.0) {
          addWallSconce(col, lights, px, 4.15, facadeZ + 0.52, 0, 1.08);
        }
        uplightCol.addWallWash(px, 1.15, facadeZ + 0.54, 1.75, 8.4, 0, [1.0, 0.78, 0.42], 0.58, pi * 0.13);
      } else {
        // Inner portico-flanking piers at x = ±3.575 (clean behind 6-column entrance portico)
        col.addBox('trim', px, 5.30, facadeZ + 0.14, 0.68, 8.15, 0.28);
        col.addBox('gold', px, 9.24, facadeZ + 0.17, 0.84, 0.34, 0.34);
        col.addBox('trim', px, 1.38, facadeZ + 0.16, 0.80, 0.28, 0.32);
        uplightCol.addWallWash(px, 1.15, facadeZ + 0.29, 1.75, 8.4, 0, [1.0, 0.78, 0.42], 0.58, pi * 0.13);
      }
    });

    // 3) South Facade Upper Entablature, Gilded Baroque Frieze, Deep Shadow Soffit Cove & Snow-Capped Cornice (y = 9.40..12.46)
    col.addBox('limestone', 0, 10.90, wallCenterZ, 36.2, 3.00, wallT);
    col.addBox('shadow', 0, 9.36, facadeZ + 0.14, 36.4, 0.10, 0.34);
    col.addBox('trim', 0, 9.52, facadeZ + 0.14, 36.4, 0.28, 0.40);
    col.addFriezeBox(0, 10.16, facadeZ + 0.15, 36.4, 0.72, 0.30, 0);
    col.addBox('gold', 0, 10.58, facadeZ + 0.18, 36.5, 0.14, 0.38);
    // Deep recessed dark shadow soffit band + projecting classical modillion corbels cleanly separating snow/cornice/frieze
    col.addBox('shadow', 0, 11.84, facadeZ + 0.26, 36.6, 0.26, 0.58);
    for (let mx = -17.4; mx <= 17.4; mx += 0.96) {
      if (Math.abs(mx) < 9.3) continue; // clear behind portico triangular pediment
      col.addBox('trim', mx, 11.88, facadeZ + 0.46, 0.22, 0.20, 0.30);
    }
    col.addBox('trim', 0, 12.18, facadeZ + 0.32, 36.9, 0.44, 0.82);
    col.addBox('snow', 0, 12.46, facadeZ + 0.36, 37.0, 0.19, 0.86);
    // Warm cornice cove under-glow along left & right facade eaves
    for (const s of [-1, 1]) {
      uplightCol.addCorniceWash(s * 13.4, 12.02, facadeZ + 0.20, 8.8, 2.3, 0, [1.0, 0.74, 0.38], 0.32, s > 0 ? 0.2 : 0.7);
    }

    // 4) Central Portal Arch Spandrel, Carved Keystone & GLARE-FREE Burnished Antique Bronze Fanlight Transom!
    col.addExtrude('limestone', makeArchSpandrelShape(4.84, 2.40, 0.36), wallT, 0, 3.20, facadeZ - wallT, 0, 0, 0, 16);
    col.addBox('limestone', 0, 7.68, wallCenterZ, 4.84, 3.44, wallT);
    col.addTorus('trim', 0, 3.20, facadeZ + 0.06, 2.48, 0.16, 6, 20, 0, 0, 0, Math.PI);
    addCarvedKeystone(col, 0, 5.74, facadeZ + 0.14, 0, 1.32, 0.26);

    // Burnished antique-bronze fanlight transom + subtle frosted gold-leaded glass strictly above 4.41m doors (ZERO glare!)
    col.addBox('portalBronze', 0, 4.41, facadeZ - 0.19, 4.76, 0.11, 0.10);
    col.addTorus('portalBronze', 0, 4.41, facadeZ - 0.19, 0.56, 0.036, 5, 14, 0, 0, 0, Math.PI);
    col.addTorus('portalBronze', 0, 3.20, facadeZ - 0.19, 2.34, 0.048, 5, 18, 0, 0, 0, Math.PI);
    col.add('transomGlass', makeFanlightTransomGeo(2.34, 4.41 - 3.20, 18), makeMatrix(0, 3.20, facadeZ - 0.21), 'keep');
    for (let k = 1; k <= 7; k++) {
      const a = (Math.PI * k) / 8;
      const dy = Math.sin(a);
      const rLen = -1.21 * dy + Math.sqrt(Math.max(0.01, 1.21 * 1.21 * dy * dy + 2.35 * 2.35 - 1.21 * 1.21));
      const innerR = 0.56;
      const segL = Math.max(0.18, rLen - innerR);
      const spoke = new THREE.BoxGeometry(0.038, segL, 0.052);
      spoke.translate(0, innerR + segL * 0.5, 0);
      spoke.rotateZ(a - Math.PI / 2);
      col.add('portalBronze', spoke, makeMatrix(0, 4.41, facadeZ - 0.19));
    }
    // Delicate antique-bronze scrollwork rings nestled between the radial spokes
    for (let k = 1; k <= 6; k++) {
      const a = (Math.PI * (k + 0.5)) / 8;
      const rr = 0.94;
      col.addTorus('portalBronze', Math.cos(a) * rr, 4.41 + Math.sin(a) * rr, facadeZ - 0.19, 0.12, 0.022, 4, 10);
    }

    // Carved limestone & champagne-gold royal crest medallion above portal (below portico soffit y = 8.44)
    col.addBox('trim', 0, 7.12, facadeZ + 0.06, 3.64, 1.58, 0.14);
    col.addBox('shadow', 0, 7.12, facadeZ + 0.12, 3.28, 1.26, 0.08);
    col.addTorus('gold', 0, 7.12, facadeZ + 0.19, 0.56, 0.065, 6, 18);
    col.addSphere('gold', 0, 7.12, facadeZ + 0.21, 0.22, 0.22, 0.10, 10, 6);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      const ray = new THREE.BoxGeometry(0.055, 0.34, 0.055);
      ray.translate(0, 0.34, 0);
      ray.rotateZ(a);
      col.add('gold', ray, makeMatrix(0, 7.12, facadeZ + 0.20));
    }
    for (const s of [-1, 1]) {
      col.addTorus('gold', s * 1.14, 7.12, facadeZ + 0.18, 0.30, 0.045, 5, 12);
    }

    // 5) 6 Real Translucent Tall Arched French Ballroom Windows at x = ±6, ±10, ±14 (y = 1.20..9.40)
    //    Each features a sculpted Baroque keystone, delicate gilded wrought-iron 2nd-floor Juliet balcony (z ≈ -35.82)
    //    and frosted antique-gold fanlight transom strictly above springline — keeping panes & chandeliers 100% unobstructed!
    for (const wx of [-14, -10, -6, 6, 10, 14]) {
      addArchedWindowAssembly(col, {
        x: wx, y: 1.20, z: facadeZ, yaw: 0, width: 2.46, height: 8.16,
        wallDepth: wallT, translucent: true, pediment: Math.abs(wx) === 10 ? 'curved' : 'triangular',
        julietBalcony: { yLocal: 4.34, depth: 0.36 },
        fanlightTransom: true,
      });
    }

    // 6) Grand 6-Column Corinthian Entrance Portico (z = -32.2..-36.0, x in [-8.6, +8.6])
    const portZ = -32.35;
    // Ultra-gentle low ceremonial white marble steps + seamless portal threshold (central x in [-3.1, +3.1] 100% open & flat!)
    col.addBox('trim', 0, 0.014, -31.15, 18.4, 0.028, 1.85);
    col.addBox('trim', 0, 0.022, -34.05, 17.6, 0.044, 4.20);
    col.addBox('trim', 0, 0.018, -36.55, 5.50, 0.036, 1.44);

    // Grand twin stone-and-bronze royal staircases/cheek-walls with carved marble ball finials!
    // Keeps central x in [-3.12, +3.12] (6.24m wide, far beyond [-2.5, +2.5]) 100% unobstructed!
    for (const s of [-1, 1]) {
      // Flanking sculpted marble risers outside the central ceremonial carpet ramp (|x| in [3.85, 8.40])
      col.addBox('trim', s * 6.12, 0.06, -31.65, 4.50, 0.12, 1.15);
      col.addBox('trim', s * 6.12, 0.10, -32.35, 4.50, 0.20, 0.90);
      // Inner grand stepped marble-and-bronze cheek walls extending forward from the ±3.4 columns (inner face at |x| = 3.16!)
      const ix = s * 3.44;
      col.addBox('limestone', ix, 0.34, -31.35, 0.52, 0.68, 1.65);
      col.addBox('trim', ix, 0.70, -31.35, 0.60, 0.09, 1.74);
      col.addBox('limestone', ix, 0.44, -30.58, 0.60, 0.88, 0.60);
      col.addBox('trim', ix, 0.91, -30.58, 0.70, 0.10, 0.70);
      col.addTorus('gold', ix, 0.98, -30.58, 0.18, 0.032, 5, 12, 0, Math.PI / 2);
      col.addSphere('trim', ix, 1.18, -30.58, 0.22, 0.22, 0.22, 10, 7);
      col.addSphere('snow', ix, 1.33, -30.58, 0.15, 0.07, 0.15, 8, 5);
      // Sweeping bronze stair handrail & scroll balusters crowning inner cheek wall
      col.addBox('bronze', ix, 0.84, -31.42, 0.10, 0.06, 1.48);
      col.addBox('gold', ix, 0.88, -31.42, 0.12, 0.035, 1.48);
      for (const bz of [-31.05, -31.45, -31.85]) {
        col.addCyl('bronze', ix, 0.77, bz, 0.025, 0.028, 0.16, 6);
      }

      // Outer grand stepped stone-and-bronze cheek walls (x = ±8.70, z = -30.65..-34.15)
      const ox = s * 8.70;
      col.addBox('limestone', ox, 0.46, -32.45, 0.66, 0.92, 3.45);
      col.addBox('trim', ox, 0.95, -32.45, 0.76, 0.10, 3.55);
      col.addBox('bronze', ox, 1.16, -32.45, 0.12, 0.34, 2.75);
      col.addBox('gold', ox, 1.34, -32.45, 0.16, 0.05, 2.85);
      // Front outer cheek pedestal with carved marble ball finial & rear pedestal with classical urn
      col.addBox('limestone', ox, 0.52, -30.68, 0.76, 1.04, 0.76);
      col.addBox('trim', ox, 1.08, -30.68, 0.86, 0.11, 0.86);
      col.addTorus('gold', ox, 1.15, -30.68, 0.21, 0.035, 5, 12, 0, Math.PI / 2);
      col.addSphere('trim', ox, 1.38, -30.68, 0.26, 0.26, 0.26, 10, 7);
      col.addSphere('snow', ox, 1.56, -30.68, 0.18, 0.08, 0.18, 8, 5);
      addClassicalUrn(col, ox, 1.02, -33.85, 1.10);
    }

    // 6 Fluted Corinthian Columns (central opening x in [-3.4, +3.4] = 6.8m clear!) + Rich Warm Golden Uplight Sleeves!
    const portCols = [-7.8, -5.6, -3.4, 3.4, 5.6, 7.8];
    portCols.forEach((cx, ci) => {
      addCorinthianColumn(col, cx, 0.044, portZ, 8.40, 0.35, 12);
      // Curved grazing architectural uplight sleeve hugging each fluted Corinthian column shaft!
      uplightCol.addColumnWash(cx, 0.42, portZ, 0.37, 7.8, 0, Math.PI * 1.25, [1.0, 0.82, 0.46], 0.80, ci * 0.17);
    });

    // Lush sculpted dark-spruce Christmas swags & champagne-gold velvet bows across Portico frieze!
    for (let i = 0; i < portCols.length - 1; i++) {
      const xA = portCols[i];
      const xB = portCols[i + 1];
      const isCenter = i === 2;
      addFestiveSwag(col, lights, [xA, 8.46, portZ + 0.34], [xB, 8.46, portZ + 0.34], {
        sag: isCenter ? 0.68 : 0.46,
        radius: isCenter ? 0.135 : 0.115,
        outDir: [0, 0, 1],
        tuftCount: isCenter ? 16 : 10,
        bowEnds: true,
        bowCenter: isCenter,
        bowScale: isCenter ? 0.85 : 0.62,
        bowHex: 0xdcb45c,
        seed: 210 + i * 19,
      });
    }

    // Portico Entablature, Gilded Baroque Frieze, Ceiling Soffit & Triangular Pediment (y = 8.44..12.80)
    col.addBox('trim', 0, 8.66, -34.15, 17.6, 0.44, 4.40);
    col.addFriezeBox(0, 9.14, portZ + 0.14, 17.8, 0.52, 0.34, 0);
    col.addBox('trim', 0, 9.58, -34.10, 18.4, 0.32, 4.76);
    // Classical dentil blocks cleanly nestled beneath portico cornice
    for (let dx = -8.6; dx <= 8.6; dx += 0.56) {
      col.addBox('trim', dx, 9.44, portZ + 0.39, 0.20, 0.12, 0.16);
    }

    // Pediment triangular tympanum (ashlar limestone + recessed sculpted frame)
    const pedTri = new THREE.Shape();
    pedTri.moveTo(-9.15, 0);
    pedTri.lineTo(0, 3.12);
    pedTri.lineTo(9.15, 0);
    pedTri.closePath();
    col.addExtrude('limestone', pedTri, 4.10, 0, 9.68, -36.05);
    // Raking cornice + gilded underside molding + snow caps along pediment roof slopes
    for (const s of [-1, 1]) {
      const slopeLen = Math.hypot(9.45, 3.22);
      const slopeAng = -s * Math.atan2(3.22, 9.45);
      col.addBox('trim', s * 4.68, 11.34, -33.95, slopeLen, 0.32, 4.72, 0, 0, slopeAng);
      col.addBox('gold', s * 4.68, 11.16, portZ + 0.40, slopeLen - 0.3, 0.10, 0.16, 0, 0, slopeAng);
      col.addBox('snow', s * 4.68, 11.56, -33.95, slopeLen, 0.20, 4.80, 0, 0, slopeAng);
    }

    // Ornate sculpted triangular tympanum gilded sunburst crest & flanking laurel garlands!
    col.addTorus('gold', 0, 10.90, portZ + 0.40, 1.16, 0.12, 6, 24);
    col.addTorus('gold', 0, 10.90, portZ + 0.38, 1.46, 0.055, 5, 24);
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * TAU;
      const longRay = k % 2 === 0;
      const len = longRay ? 0.62 : 0.36;
      const ray = new THREE.BoxGeometry(longRay ? 0.085 : 0.055, len, 0.08);
      ray.translate(0, 1.24 + len * 0.5, 0);
      ray.rotateZ(a);
      col.add('gold', ray, makeMatrix(0, 10.90, portZ + 0.37));
    }
    // Flanking sculpted gilded laurel scroll flourishes filling left & right pediment wings
    for (const s of [-1, 1]) {
      const scrollPts = [
        new THREE.Vector3(s * 1.75, 10.82, portZ + 0.38),
        new THREE.Vector3(s * 3.20, 10.42, portZ + 0.39),
        new THREE.Vector3(s * 4.90, 10.30, portZ + 0.38),
        new THREE.Vector3(s * 6.45, 10.02, portZ + 0.36),
      ];
      col.add('gold', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(scrollPts), 14, 0.085, 6, false));
      for (const [fx, fy, fr] of [[2.85, 10.68, 0.24], [4.55, 10.44, 0.20], [5.85, 10.16, 0.16]]) {
        col.addTorus('gold', s * fx, fy, portZ + 0.38, fr, 0.042, 5, 12);
      }
    }
    // Crowned Pediment Apex: Sculpted Gilded Royal Eagle & Radiant Sunburst Finial Sculpture
    // flanked by two monumental classical marble urn acroteria on stepped marble corner plinths!
    {
      const ez = portZ + 0.18;
      // Stepped classical marble acroterion pedestal (y = 12.80..13.42)
      col.addBox('trim', 0, 12.96, ez, 1.04, 0.32, 0.66);
      col.addBox('limestone', 0, 13.22, ez, 0.82, 0.24, 0.54);
      col.addBox('gold', 0, 13.38, ez, 0.90, 0.09, 0.60);

      // Imperial gilded orb & twin laurel wreath branches perching the Royal Eagle (y = 13.42..13.86)
      col.addSphere('gold', 0, 13.64, ez, 0.24, 0.22, 0.22, 10, 6);
      for (const s of [-1, 1]) {
        col.addTorus('gold', s * 0.34, 13.62, ez + 0.04, 0.24, 0.036, 5, 10, 0, 0, s > 0 ? -0.45 : Math.PI - 0.55, Math.PI * 0.95);
      }

      // Sculpted Gilded Imperial Eagle: noble torso, fanned tail plumage, crowned head & 2.88m outspread Baroque wings!
      col.addLathe('gold', 0, 13.78, ez + 0.02, [
        [0.08, 0], [0.22, 0.16], [0.26, 0.36], [0.19, 0.54], [0.11, 0.68], [0, 0.74],
      ], 10);
      // Fanned tail feathers sweeping below torso
      for (let t = -2; t <= 2; t++) {
        const tailF = new THREE.BoxGeometry(0.08, 0.34, 0.045);
        tailF.translate(0, -0.17, 0);
        tailF.rotateZ(t * 0.22);
        tailF.rotateX(0.35);
        col.add('gold', tailF, makeMatrix(0, 13.82, ez - 0.10));
      }
      // Arched royal neck, eagle head, curved beak & imperial mini-crown
      col.addSphere('gold', 0, 14.54, ez + 0.06, 0.125, 0.135, 0.145, 8, 6);
      const beak = new THREE.ConeGeometry(0.048, 0.17, 6);
      beak.rotateX(Math.PI * 0.62);
      col.add('gold', beak, makeMatrix(0, 14.52, ez + 0.22));
      col.addTorus('gold', 0, 14.69, ez + 0.05, 0.09, 0.025, 5, 10, 0, Math.PI / 2);

      // Sweeping outspread Baroque wings (spanning x in [-1.44, +1.44]) with 6 layered sculpted flight pinions per side!
      for (const s of [-1, 1]) {
        const wingArchPts = [
          new THREE.Vector3(s * 0.18, 14.22, ez + 0.02),
          new THREE.Vector3(s * 0.58, 14.58, ez - 0.02),
          new THREE.Vector3(s * 1.06, 14.74, ez - 0.06),
          new THREE.Vector3(s * 1.44, 14.52, ez - 0.08),
        ];
        col.add('gold', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wingArchPts), 12, 0.068, 6, false), null, 'keep');

        const feathers = [
          { fx: 0.36, fy: 14.22, len: 0.50, ang: -0.25 },
          { fx: 0.56, fy: 14.36, len: 0.62, ang: -0.44 },
          { fx: 0.78, fy: 14.48, len: 0.72, ang: -0.64 },
          { fx: 1.00, fy: 14.56, len: 0.74, ang: -0.84 },
          { fx: 1.20, fy: 14.56, len: 0.66, ang: -1.04 },
          { fx: 1.36, fy: 14.50, len: 0.52, ang: -1.24 },
        ];
        for (const ft of feathers) {
          const pinion = new THREE.BoxGeometry(0.11, ft.len, 0.042);
          pinion.translate(0, -ft.len * 0.45, 0);
          pinion.rotateZ(s * ft.ang);
          col.add('gold', pinion, makeMatrix(s * ft.fx, ft.fy, ez - 0.04));
        }
      }

      // Radiant Sunburst Aureole Halo framing behind the Royal Eagle (y = 14.12..15.16)
      col.addTorus('gold', 0, 14.18, ez - 0.12, 0.66, 0.042, 5, 20, 0, 0, -Math.PI * 0.12, Math.PI * 1.24);
      for (let k = -5; k <= 5; k++) {
        const a = (k / 5) * (Math.PI * 0.52);
        const longRay = k % 2 === 0;
        const len = longRay ? 0.56 : 0.34;
        const ray = new THREE.BoxGeometry(longRay ? 0.052 : 0.036, len, 0.038);
        ray.translate(0, 0.62 + len * 0.5, 0);
        ray.rotateZ(a);
        col.add('gold', ray, makeMatrix(0, 14.18, ez - 0.13));
      }
      lights.push({ p: [0, 14.66, ez + 0.14], c: PAL.gold, size: 0.34 });

      // Flanking Monumental Classical Marble Urn Acroteria on Stepped Corner Plinths (x = ±8.70)
      for (const s of [-1, 1]) {
        col.addBox('trim', s * 8.70, 9.94, ez, 0.76, 0.36, 0.68);
        col.addBox('gold', s * 8.70, 10.16, ez, 0.68, 0.07, 0.62);
        addClassicalUrn(col, s * 8.70, 10.20, ez, 1.14);
      }
    }

    // Illuminated Palace Clock centered in the pediment tympanum!
    const clockMesh = new THREE.Mesh(new THREE.CircleGeometry(0.98, 24), mats.clock);
    clockMesh.name = 'PalacePedimentClock';
    clockMesh.position.set(0, 10.90, portZ + 0.45);
    group.add(clockMesh);

    // Suspended warm golden portico chandelier lantern & twin wrought-iron portal bracket lanterns
    col.addCyl('bronze', 0, 7.82, -34.10, 0.032, 0.032, 1.25, 6);
    col.addSphere('warmGlow', 0, 7.05, -34.10, 0.40, 0.48, 0.40, 10, 7);
    col.addTorus('gold', 0, 7.05, -34.10, 0.46, 0.045, 5, 14, 0, Math.PI / 2);
    lights.push({ p: [0, 7.05, -34.10], c: PAL.gold, size: 0.48 });
    for (const s of [-1, 1]) {
      addWallSconce(col, lights, s * 3.05, 3.85, facadeZ + 0.16, 0, 1.22);
    }

    // Gilded Portal Plaque for Grand Ballroom (row 0 of shared atlas, cleanly proud of portico frieze!)
    col.addBox('gold', 0, 9.06, portZ + 0.40, 4.92, 0.96, 0.12);
    col.add('plaque', makeAtlasPlaqueGeo(4.72, 0.80, 0), makeMatrix(0, 9.06, portZ + 0.475), 'keep');

    // 7) Twin Corner Pavilions (Pavillons d'Angle): x in [-24, -18.08] & [+18.08, +24], z in [-52, -35.4]
    //    Strictly outside Ballroom interior (|x| <= 18.0)!
    for (const s of [-1, 1]) {
      const px = s * 21.05;
      const pz = -43.70;
      const pw = 5.90;
      const pd = 16.60;
      col.addBox('shadow', px, 0.28, pz, pw + 0.24, 0.56, pd + 0.24);
      col.addBox('limestone', px, 6.50, pz, pw, 12.20, pd);
      col.addBox('trim', px, 1.32, pz, pw + 0.22, 0.24, pd + 0.22);
      col.addBox('trim', px, 6.42, pz, pw + 0.20, 0.22, pd + 0.20);
      col.addFriezeBox(px, 11.78, pz, pw + 0.26, 0.56, pd + 0.26, 0);
      col.addBox('trim', px, 12.48, pz, pw + 0.54, 0.48, pd + 0.54);
      col.addBox('snow', px, 12.78, pz, pw + 0.62, 0.20, pd + 0.62);

      // Corner quoins, pilasters & warm architectural uplight washes on South face
      for (const qx of [-2.65, 2.65]) {
        col.addBox('trim', px + qx, 6.45, -35.34, 0.58, 11.8, 0.22);
        uplightCol.addWallWash(px + qx, 0.95, -35.16, 1.55, 9.6, 0, [1.0, 0.78, 0.42], 0.54, (s + qx) * 0.11);
      }

      // Crowned Corner Pavilion Sculpted Rooftop Stone Balustrades & Carved Classical Urns (y = 12.72..13.78)
      addRooftopBalustradeRun(col, {
        x0: px - 2.78, z0: -35.56, x1: px + 2.78, z1: -35.56,
        y0: 12.72, height: 0.94, spacing: 0.76, pierFracs: [0, 1], urnScale: 0.94,
      });
      // Outer East/West Pavilion flank rooftop balustrade parapet
      addRooftopBalustradeRun(col, {
        x0: s * 23.86, z0: -35.70, x1: s * 23.86, z1: -51.60,
        y0: 12.72, height: 0.94, spacing: 0.88, pierFracs: [0, 0.34, 0.67, 1], urnScale: 0.86,
      });

      // Warm glowing arched corner pavilion windows (2nd-floor windows crowned with gilded wrought-iron Juliet balconies!)
      addArchedWindowAssembly(col, {
        x: px, y: 1.55, z: -35.40, yaw: 0, width: 2.25, height: 4.10,
        wallDepth: 0.20, translucent: false, pediment: 'triangular',
      });
      addArchedWindowAssembly(col, {
        x: px, y: 6.85, z: -35.40, yaw: 0, width: 2.25, height: 3.95,
        wallDepth: 0.20, translucent: false, pediment: 'curved',
        julietBalcony: { yLocal: -0.06, depth: 0.34 },
      });
      const outerX = s * 24.0;
      for (const wz of [-39.4, -43.7, -48.0]) {
        addArchedWindowAssembly(col, {
          x: outerX, y: 1.55, z: wz, yaw: s * Math.PI * 0.5, width: 2.05, height: 4.00,
          wallDepth: 0.20, translucent: false, pediment: 'triangular',
        });
        addArchedWindowAssembly(col, {
          x: outerX, y: 6.85, z: wz, yaw: s * Math.PI * 0.5, width: 2.05, height: 3.80,
          wallDepth: 0.20, translucent: false, pediment: 'curved',
          julietBalcony: { yLocal: -0.06, depth: 0.30 },
        });
      }

      // Twin Corner Mansard Domed Roofs (y = 12.75..19.65) with radial scalloped slate UVs + 8 gilded dome ribs!
      const domeProfile = [
        [3.38, 0], [3.34, 0.45], [2.98, 2.00], [2.26, 3.35], [1.28, 4.25], [0.44, 4.72], [0, 4.88],
      ];
      col.addLathe('slateRoof', px, 12.75, -39.2, domeProfile, 12, Math.PI / 12, 'radial');
      col.addLathe('slateRoof', px, 12.75, -48.2, domeProfile, 12, Math.PI / 12, 'radial');
      col.addBox('slateRoof', px, 14.35, pz, 5.1, 3.1, 10.6);
      col.addBox('snow', px, 15.96, pz, 4.8, 0.24, 10.2);

      for (const dz of [-39.2, -48.2]) {
        for (let r = 0; r < 8; r++) {
          const a = (r / 8) * TAU;
          const rPts = domeProfile.slice(0, -1).map(([rad, py]) =>
            new THREE.Vector3(px + Math.sin(a) * (rad + 0.05), 12.75 + py, dz + Math.cos(a) * (rad + 0.05)),
          );
          col.add('gold', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rPts), 10, 0.055, 5, false), null, 'keep');
        }
        col.addSphere('snow', px, 16.72, dz, 1.98, 0.78, 1.98, 10, 5, TAU, Math.PI * 0.52);
        col.addCyl('gold', px, 18.05, dz, 0.08, 0.24, 1.15, 8);
        col.addSphere('gold', px, 18.80, dz, 0.26, 0.26, 0.26, 8, 6);
        col.addCyl('gold', px, 19.38, dz, 0.02, 0.08, 0.96, 6);
        lights.push({ p: [px, 18.95, dz], c: PAL.gold, size: 0.44 });
      }
      addMansardDormer(col, lights, px, 13.05, -35.85, 0, 1.05);
    }

    // 8) Rear Main Wall (z in [-52.0, -51.1], x in [-18.1, +18.1]) — strictly behind interior z = -51.0!
    col.addBox('limestone', 0, 6.20, -51.55, 36.2, 12.40, 0.90);
    col.addBox('trim', 0, 12.18, -51.95, 36.6, 0.44, 0.56);
    col.addBox('snow', 0, 12.46, -51.98, 36.7, 0.18, 0.60);
    for (const wx of [-12, -6, 0, 6, 12]) {
      addArchedWindowAssembly(col, {
        x: wx, y: 2.20, z: -52.00, yaw: Math.PI, width: 2.30, height: 6.20,
        wallDepth: 0.22, translucent: false, pediment: 'curved',
      });
    }

    // 9) Grand Rooftop Balustrade + Baroque Mansard Roof (y >= 12.40, strictly above interior y = 12.20!)
    col.addBox('slateRoof', 0, 12.58, -44.0, 36.6, 0.36, 16.2);
    const mansardGeo = new THREE.BoxGeometry(36.2, 3.65, 16.0, 1, 1, 1);
    const mp = mansardGeo.attributes.position;
    for (let i = 0; i < mp.count; i++) {
      if (mp.getY(i) > 0) {
        mp.setX(i, mp.getX(i) * 0.88);
        mp.setZ(i, mp.getZ(i) * 0.72);
      }
    }
    mansardGeo.computeVertexNormals();
    col.add('slateRoof', mansardGeo, makeMatrix(0, 14.42, -44.0));
    col.addBox('snow', 0, 16.32, -44.0, 31.8, 0.24, 11.4);
    col.addBox('gold', 0, 16.64, -38.30, 31.6, 0.20, 0.16);
    col.addBox('gold', 0, 16.64, -49.70, 31.6, 0.20, 0.16);
    // Ornamental gilded cresting spikes along Mansard roof ridge (cleanly interrupted for Central Dome & Wing Lantern Pavilions)
    for (let rx = -15.0; rx <= 15.0; rx += 2.0) {
      if (Math.abs(rx) < 6.4 || Math.abs(Math.abs(rx) - 12.0) < 2.6) continue;
      col.addCyl('gold', rx, 16.86, -38.30, 0.025, 0.06, 0.36, 5);
    }

    // Crowned South & Rear Sculpted Limestone Rooftop Balustrade Parapets with Carved Classical Urn Finials (y = 12.56..13.80)
    for (const s of [-1, 1]) {
      addRooftopBalustradeRun(col, {
        x0: s * 9.25, z0: -35.85, x1: s * 17.85, z1: -35.85,
        y0: 12.56, height: 1.00, spacing: 0.78, pierFracs: [0, 0.34, 0.67, 1], urnScale: 0.90,
      });
    }
    addRooftopBalustradeRun(col, {
      x0: -17.6, z0: -51.82, x1: 17.6, z1: -51.82,
      y0: 12.56, height: 0.96, spacing: 0.95, pierFracs: [0, 0.2, 0.4, 0.6, 0.8, 1], urnScale: 0.82,
    });
    // 6 Ornate Gilded Baroque Arched Dormer Windows with Warm Glowing Attic Lights along Main Slate Mansard Roof
    for (const dx of [-15.8, -12.0, -8.4, 8.4, 12.0, 15.8]) {
      addMansardDormer(col, lights, dx, 13.06, -36.52, 0, 0.98);
    }

    // 9B) SYMMETRICAL TWIN WING ROYAL GILDED LANTERN PAVILIONS (Proposal A, x = ±12.0, yBase = 16.45, z = -40.4)
    //     Completes the 5-peak imperial silhouette: Corner 19.9m -> Wing Lantern 21.8m -> Central Dome 28.6m!
    for (const s of [-1, 1]) {
      addRoyalLanternPavilion(col, lights, uplightCol, s * 12.0, 16.45, -40.4);
    }

    // 10) ELEVATED GRAND CENTRAL BAROQUE RIBBED DOME & GOLDEN LANTERN CUPOLA SPIRE (y = 16.25..28.72m!)
    //     HOLLOW PANORAMIC OBSERVATORY DRUM (y = 17.24..25.45m, r_inner = 5.38m) housing the 5th enterable interior!
    const domeZ = -43.6;
    // Stepped classical drum pedestal & balustrade ring (y = 16.25..17.19, cleanly beneath Observatory floor y = 17.24)
    col.addCyl('trim', 0, 16.72, domeZ, 6.08, 6.30, 0.94, 32, false, 0, 0, 0, 'radial');
    col.addTorus('gold', 0, 17.22, domeZ, 6.04, 0.09, 6, 32, 0, Math.PI / 2);
    // 15 classical balustrade urns anchored in front of each drum pier (skip i = 0 so South panoramic vista stays 100% open!)
    for (let i = 1; i < 16; i++) {
      const a = (i / 16) * TAU;
      addClassicalUrn(col, Math.sin(a) * 6.06, 17.22, domeZ + Math.cos(a) * 6.06, 0.62);
    }

    // Hollow Colonnaded Classical Limestone Drum Ring (y = 17.20..20.84 — ZERO opaque inner core or ceiling cap!)
    for (let i = 0; i < 16; i++) {
      const segA = (i + 0.5) / 16 * TAU;
      const ssa = Math.sin(segA);
      const sca = Math.cos(segA);
      // Hollow lower perimeter curb (y = 17.20..17.44, r = 5.38..5.82)
      col.addBox('trim', ssa * 5.60, 17.32, domeZ + sca * 5.60, 2.30, 0.24, 0.44, segA);
      // Hollow upper entablature backing & projecting cornice ring (y = 20.14..20.84, r >= 5.38)
      col.addBox('limestone', ssa * 5.58, 20.32, domeZ + sca * 5.58, 2.28, 0.36, 0.38, segA);
      col.addBox('trim', ssa * 5.76, 20.66, domeZ + sca * 5.76, 2.38, 0.34, 0.66, segA);
    }
    col.addCyl('gildedFrieze', 0, 20.32, domeZ, 5.79, 5.79, 0.36, 32, true, 0, 0, 0, 'radial');
    col.addTorus('gold', 0, 20.82, domeZ, 5.96, 0.12, 6, 32, 0, Math.PI / 2);
    col.addTorus('snow', 0, 20.98, domeZ, 5.82, 0.17, 6, 32, 0, Math.PI / 2);

    // Continuous Curved Clear Low-Opacity Observatory Panoramic Glass Cylinder (opacity 0.17, DoubleSide, open ends!)
    col.addCyl('clearGlass', 0, 18.79, domeZ, 5.58, 5.58, 2.70, 32, true);

    // 15 Slim Corinthian Drum Piers (omitting i = 0 for a 3.84m-wide Grand Panoramic South Observatory Arch!)
    // + 14 Arched Translucent Side/Rear Observatory Windows + Uplight Washes preserving triggerSymphony(t) 100%!
    for (let i = 1; i < 16; i++) {
      const a = (i / 16) * TAU;
      const sa = Math.sin(a);
      const ca = Math.cos(a);
      // Slim limestone structural drum pier + outer fluted pilaster + gilded Corinthian capital
      col.addBox('limestone', sa * 5.57, 18.81, domeZ + ca * 5.57, 0.42, 2.74, 0.38, a);
      col.addBox('trim', sa * 5.78, 18.81, domeZ + ca * 5.78, 0.34, 2.74, 0.22, a);
      col.addBox('gold', sa * 5.82, 20.06, domeZ + ca * 5.82, 0.46, 0.24, 0.34, a);
      // Warm architectural uplight grazing each front-facing drum pilaster
      if (ca > -0.35) {
        uplightCol.addWallWash(sa * 5.98, 17.35, domeZ + ca * 5.98, 1.05, 2.95, a, [1.0, 0.80, 0.45], 0.52, i * 0.09, 0.90 + Math.min(i, 16 - i) * 0.10);
      }

      // 14 Arched Clerestory Observatory Window Frames around East/North/West/SE/SW circumference
      if (i < 15) {
        const winA = a + TAU / 32;
        const wsa = Math.sin(winA);
        const wca = Math.cos(winA);
        col.addTorus('gold', wsa * 5.71, 19.30, domeZ + wca * 5.71, 0.84, 0.062, 5, 12, winA, 0, 0, Math.PI);
        col.addTorus('portalBronze', wsa * 5.61, 19.30, domeZ + wca * 5.61, 0.82, 0.030, 4, 12, winA, 0, 0, Math.PI);
        col.addBox('portalBronze', wsa * 5.61, 19.30, domeZ + wca * 5.61, 1.64, 0.044, 0.044, winA);
        col.addBox('trim', wsa * 5.74, 17.44, domeZ + wca * 5.74, 1.66, 0.10, 0.20, winA);
        if (i % 2 === 0) {
          lights.push({ p: [wsa * 5.90, 20.32, domeZ + wca * 5.90], c: PAL.gold, size: 0.24 });
        }
      }
    }

    // Grand South Panoramic Observatory Arch Crown Molding & Sculpted Gilded Dome-Star Crest (a = 0, x = 0)
    // Leaves y = 17.44..20.12, x in [-1.92, +1.92] 100% open & crystal-clear straight out to the Christmas Tree & Alps!
    for (const segA of [-TAU / 32, TAU / 32]) {
      const ssa = Math.sin(segA);
      const sca = Math.cos(segA);
      col.addBox('gold', ssa * 5.74, 20.10, domeZ + sca * 5.74, 2.08, 0.11, 0.18, segA);
      col.addBox('trim', ssa * 5.76, 17.43, domeZ + sca * 5.76, 2.08, 0.10, 0.20, segA);
    }
    // Subtle gilded 8-point observatory compass star emblem crowning the South panoramic arch frieze (strictly above y = 20.08!)
    col.addTorus('gold', 0, 20.34, domeZ + 5.84, 0.22, 0.034, 5, 14);
    col.addSphere('gold', 0, 20.34, domeZ + 5.86, 0.085, 0.085, 0.06, 8, 5);
    for (let k = 0; k < 8; k++) {
      const sa = (k / 8) * TAU;
      const rLen = k % 2 === 0 ? 0.22 : 0.14;
      const ray = new THREE.BoxGeometry(0.036, rLen, 0.036);
      ray.translate(0, 0.10 + rLen * 0.5, 0);
      ray.rotateZ(sa);
      col.add('gold', ray, makeMatrix(0, 20.34, domeZ + 5.85));
    }
    lights.push({ p: [0, 20.34, domeZ + 5.94], c: PAL.gold, size: 0.30 });

    // Grand Sculpted Ribbed Baroque Dome Shell (y = 20.80..25.60) with seamless radial scalloped slate UVs
    const centralDomeProfile = [
      [5.66, 0], [5.58, 0.55], [5.22, 1.50], [4.46, 2.52], [3.38, 3.45], [2.22, 4.20], [1.44, 4.66], [1.32, 4.82],
    ];
    col.addLathe('slateRoof', 0, 20.80, domeZ, centralDomeProfile, 32, 0, 'radial');
    // Subtle moonlit snow frosting hugging the upper dome shoulder
    col.addLathe('snow', 0, 23.30, domeZ, [
      [4.38, 0], [3.95, 0.42], [3.08, 1.15], [1.96, 1.78], [1.34, 2.22],
    ], 32);

    // 16 Sculpted Champagne-Gold Meridian Dome Ribs converging cleanly to the Lantern Cupola!
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      const sa = Math.sin(a);
      const ca = Math.cos(a);
      const ribPts = centralDomeProfile.map(([r, py]) =>
        new THREE.Vector3(sa * (r + 0.065), 20.80 + py, domeZ + ca * (r + 0.065)),
      );
      const ribPath = new THREE.CatmullRomCurve3(ribPts);
      col.add('gold', new THREE.TubeGeometry(ribPath, 14, 0.072, 5, false), null, 'keep');
      uplightCol.addRib(ribPath, i);
      // Gilded rib base scroll boss
      col.addSphere('gold', sa * 5.72, 20.96, domeZ + ca * 5.72, 0.14, 0.18, 0.14, 6, 4);
    }

    // 8 Petite Baroque Gilded Lucarne Oculus Windows nestled around lower dome haunch
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + TAU / 16;
      const sa = Math.sin(a);
      const ca = Math.cos(a);
      const ox = sa * 5.18;
      const oz = domeZ + ca * 5.18;
      const oy = 22.05;
      col.addTorus('gold', ox, oy, oz, 0.36, 0.062, 5, 12, a, -0.22);
      const frame = makeMatrix(sa * 5.15, oy, domeZ + ca * 5.15, a, -0.22);
      col.add('warmGlow', new THREE.CircleGeometry(0.30, 16), frame);
      for (let k = 0; k < 4; k++) {
        const spoke = new THREE.BoxGeometry(0.60, 0.019, 0.025);
        spoke.rotateZ(k * Math.PI / 4);
        spoke.translate(0, 0, BRONZE_OFFSET);
        col.add('portalBronze', spoke, frame);
      }
    }

    // Tall Illuminated Golden Lantern Cupola & Imperial Crown Spire (y = 25.55..28.72m!)
    col.addCyl('trim', 0, 25.72, domeZ, 1.50, 1.62, 0.34, 16, false, 0, 0, 0, 'radial');
    col.addTorus('gold', 0, 25.88, domeZ, 1.52, 0.08, 5, 16, 0, Math.PI / 2);
    // Illuminated cupola lantern windows with dark bronze mullions
    const lanternR = 1.10;
    for (let i = 0; i < 16; i++) {
      const a = (i + 0.5) * TAU / 16;
      const faceR = lanternR * Math.cos(Math.PI / 16);
      const frame = makeMatrix(Math.sin(a) * faceR, 26.54, domeZ + Math.cos(a) * faceR, a);
      const span = 2 * lanternR * Math.sin(Math.PI / 16);
      col.add('warmGlow', new THREE.PlaneGeometry(span, 1.32), frame);
      const rail = new THREE.BoxGeometry(span + 0.016, 0.034, 0.042);
      rail.translate(0, 0.22, BRONZE_OFFSET);
      col.add('portalBronze', rail, frame);
      const stile = new THREE.BoxGeometry(0.036, 1.32, 0.044);
      stile.translate(-span * 0.5, 0, BRONZE_OFFSET);
      col.add('portalBronze', stile, frame);
    }
    uplightCol.addLantern(domeZ);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const sa = Math.sin(a);
      const ca = Math.cos(a);
      col.addCyl('gold', sa * 1.28, 26.54, domeZ + ca * 1.28, 0.082, 0.092, 1.38, 6);
    }
    // Cupola cornice + mini ribbed golden ogee imperial crown dome + ornate spire reaching y = 28.72m!
    col.addCyl('gold', 0, 27.28, domeZ, 1.46, 1.32, 0.24, 16);
    col.addLathe('gold', 0, 27.38, domeZ, [
      [1.36, 0], [1.22, 0.24], [0.78, 0.54], [0.24, 0.78], [0, 0.88],
    ], 16);
    col.addSphere('gold', 0, 28.18, domeZ, 0.25, 0.25, 0.25, 10, 6);
    col.addCyl('gold', 0, 28.58, domeZ, 0.02, 0.075, 0.72, 6);
    // Delicate 4-point royal sunburst cross finial at spire crown (y = 28.56)
    col.addBox('gold', 0, 28.56, domeZ, 0.52, 0.07, 0.07);
    col.addBox('gold', 0, 28.56, domeZ, 0.07, 0.07, 0.52);
    lights.push({ p: [0, 26.55, domeZ], c: PAL.gold, size: 0.78 });
    lights.push({ p: [0, 28.42, domeZ], c: PAL.white, size: 0.62 });
    uplightCol.addCrownStar(0, 28.56, domeZ, 0.62, 2.86, 0.90, 0.0);

    // 2 Sculpted Stone Palace Chimneys on rear Mansard flanks (export for market_craft.js smoke!)
    for (const s of [-1, 1]) {
      const cx = s * 13.8;
      const cz = -49.2;
      col.addBox('limestone', cx, 16.90, cz, 1.35, 2.20, 1.15);
      col.addBox('trim', cx, 18.08, cz, 1.56, 0.24, 1.36);
      col.addBox('snow', cx, 18.24, cz, 1.60, 0.14, 1.40);
      for (const ox of [-0.30, 0.30]) {
        col.addCyl('shadow', cx + ox, 18.48, cz, 0.14, 0.17, 0.42, 8);
      }
      chimneyPositions.push([cx, 18.75, cz]);
    }

    // Warm Golden Palace Roof-Ridge & Drum Cornice LED Pearls
    for (let x = -23.5; x <= 23.5; x += 1.45) {
      lights.push({ p: [x, 12.42, -35.58], c: Math.abs(x) < 9 ? PAL.white : PAL.gold, size: 0.21, ph: (x + 24) / 48 });
    }
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      lights.push({ p: [Math.sin(a) * 5.96, 20.88, domeZ + Math.cos(a) * 5.96], c: PAL.gold, size: 0.24, ph: i / 24 });
    }

    // Main Palace Portico Hit Box (clickable portal to enter Ballroom!)
    const hitBallroom = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 5.8, 2.6),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitBallroom.position.set(0, 2.9, -35.5);
    hitBallroom.name = 'PortalHit_ballroom';
    hitBallroom.userData.enterRoom = 'ballroom';
    group.add(hitBallroom);
    pickables.push(hitBallroom);

    // Baroque Dome Drum Gallery Hit Target (clickable subtle dome-star portal to enter the 5th wonder: Observatory!)
    const hitObservatory = new THREE.Mesh(
      new THREE.CylinderGeometry(6.15, 6.15, 4.1, 16),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitObservatory.position.set(0, 19.2, domeZ);
    hitObservatory.name = 'PortalHit_observatory';
    hitObservatory.userData.enterRoom = 'observatory';
    group.add(hitObservatory);
    pickables.push(hitObservatory);

    // Static ground contact AO footprints (hollow perimeter — never darkens interior floor!)
    contactStatic.push(
      { type: 'roundedBox', x: -13.2, z: -36.2, rx: 11.2, rz: 0.85, yaw: 0, strength: 0.68, softness: 0.80, height: 0, visible: true },
      { type: 'roundedBox', x: 13.2, z: -36.2, rx: 11.2, rz: 0.85, yaw: 0, strength: 0.68, softness: 0.80, height: 0, visible: true },
      { type: 'roundedBox', x: -21.2, z: -44.0, rx: 3.4, rz: 8.4, yaw: 0, strength: 0.66, softness: 0.85, height: 0, visible: true },
      { type: 'roundedBox', x: 21.2, z: -44.0, rx: 3.4, rz: 8.4, yaw: 0, strength: 0.66, softness: 0.85, height: 0, visible: true },
      { type: 'roundedBox', x: 0, z: -51.8, rx: 24.2, rz: 0.9, yaw: 0, strength: 0.64, softness: 0.85, height: 0, visible: true },
    );

    // Warm golden courtyard ground light pools in front of Main Palace (3 of <= 8)
    pools.push(
      { pos: [0, 0, -31.2], k: 0.44, col: [1.0, 0.72, 0.36], always: true },
      { pos: [-11.5, 0, -34.2], k: 0.28, col: [1.0, 0.68, 0.34], always: true },
      { pos: [11.5, 0, -34.2], k: 0.28, col: [1.0, 0.68, 0.34], always: true },
    );
  }

  // ============================================================================================
  // B. WEST WING — ROYAL GLASS CONSERVATORY / CRYSTAL ORANGERIE
  //    Exterior: x in [-45, -30], z in [-12, +8], Portal at (-30.0, 0, -2.0) facing +X
  //    HOLLOW INTERIOR: x in [-44.2, -30.8], y in [0, 9.2], z in [-11.2, +7.2]
  // ============================================================================================
  {
    const xMin = -45.0;
    const xMax = -30.0;
    const zMin = -12.0;
    const zMax = 8.0;
    const cx = -37.5;
    const cz = -2.0;
    const wallT = 0.54;
    const dadoH = 1.24;
    const eaveY = 6.20;

    // 1) Carved Cream-Limestone Lower Dado Perimeter (OPEN at East portal z in [-4.1, +0.1]!)
    col.addBox('limestone', xMax - wallT * 0.5, dadoH * 0.5, -8.05, wallT, dadoH, 7.90);
    col.addBox('limestone', xMax - wallT * 0.5, dadoH * 0.5, 4.05, wallT, dadoH, 7.90);
    col.addBox('trim', xMax - wallT * 0.5, dadoH + 0.07, -8.05, wallT + 0.16, 0.16, 8.00);
    col.addBox('trim', xMax - wallT * 0.5, dadoH + 0.07, 4.05, wallT + 0.16, 0.16, 8.00);
    col.addBox('limestone', xMin + wallT * 0.5, dadoH * 0.5, cz, wallT, dadoH, 20.0);
    col.addBox('trim', xMin + wallT * 0.5, dadoH + 0.07, cz, wallT + 0.16, 0.16, 20.1);
    col.addBox('limestone', cx, dadoH * 0.5, zMin + wallT * 0.5, 15.0, dadoH, wallT);
    col.addBox('trim', cx, dadoH + 0.07, zMin + wallT * 0.5, 15.1, 0.16, wallT + 0.16);
    col.addBox('limestone', cx, dadoH * 0.5, zMax - wallT * 0.5, 15.0, dadoH, wallT);
    col.addBox('trim', cx, dadoH + 0.07, zMax - wallT * 0.5, 15.1, 0.16, wallT + 0.16);

    // 2) Corner Limestone Piers & Slender Conservatory Columns + Warm Architectural Uplight Sleeves!
    const eastZ = [-11.75, -8.0, -4.25, 0.25, 4.0, 7.75];
    eastZ.forEach((pz, pi) => {
      const isCorner = Math.abs(pz + 2.0) > 9.0;
      const r = isCorner ? 0.28 : 0.17;
      addCorinthianColumn(col, xMax - 0.24, isCorner ? 0 : dadoH, pz, isCorner ? eaveY : eaveY - dadoH, r, 10);
      addCorinthianColumn(col, xMin + 0.24, isCorner ? 0 : dadoH, pz, isCorner ? eaveY : eaveY - dadoH, r, 10);
      // Warm architectural uplight grazing each courtyard-facing Orangerie column & arch!
      uplightCol.addColumnWash(xMax - 0.22, isCorner ? 0.35 : dadoH + 0.15, pz, r + 0.04, eaveY - (isCorner ? 0.5 : dadoH + 0.2), Math.PI * 0.5, Math.PI * 1.15, [1.0, 0.85, 0.58], 0.52, pi * 0.16, wingStart(pz));
      if (pz === -8.0 || pz === 4.0) {
        addWallSconce(col, lights, xMax + 0.02, 3.35, pz, Math.PI * 0.5, 0.92);
      }
    });
    for (const px of [-41.25, -37.5, -33.75]) {
      addCorinthianColumn(col, px, dadoH, zMin + 0.24, eaveY - dadoH, 0.16, 10);
      addCorinthianColumn(col, px, dadoH, zMax - 0.24, eaveY - dadoH, 0.16, 10);
    }

    // Perimeter top eave cornice, gilded frieze, filigree & snow-draped cornice edge
    for (const ex of [xMin + 0.24, xMax - 0.24]) {
      col.addBox('trim', ex, eaveY + 0.12, cz, 0.56, 0.24, 20.3);
      col.addFriezeBox(ex, eaveY + 0.34, cz, 0.60, 0.24, 20.4, 0);
      col.addBox('snow', ex + (ex > cx ? 0.12 : -0.12), eaveY + 0.50, cz, 0.66, 0.16, 20.5);
    }
    for (const ez of [zMin + 0.24, zMax - 0.24]) {
      col.addBox('trim', cx, eaveY + 0.12, ez, 15.3, 0.24, 0.56);
      col.addFriezeBox(cx, eaveY + 0.34, ez, 15.4, 0.24, 0.60, 0);
    }

    // 3) Translucent Icy-Clear Crystal Wall Glazing + Wrought-Iron & Gold Botanical Arch Filigree
    for (const [z0, z1] of [[-11.6, -8.0], [-8.0, -4.25], [0.25, 4.0], [4.0, 7.6]]) {
      const span = z1 - z0;
      const mz = (z0 + z1) * 0.5;
      col.addPlane('conservatoryGlass', xMax - 0.24, dadoH + (eaveY - dadoH) * 0.5, mz, span - 0.10, eaveY - dadoH, Math.PI * 0.5);
      // Wrought-iron vertical glazing bars, transom, arched upper bow & spandrel filigree rings
      col.addBox('bronze', xMax - 0.24, 3.65, mz, 0.08, 0.08, span - 0.12);
      col.addBox('bronze', xMax - 0.24, dadoH + (eaveY - dadoH) * 0.5, mz, 0.055, eaveY - dadoH - 0.10, 0.055);
      col.addTorus('bronze', xMax - 0.24, eaveY - span * 0.44, mz, span * 0.44, 0.052, 5, 14, Math.PI * 0.5, 0, 0, Math.PI);
      col.addTorus('gold', xMax - 0.24, eaveY - span * 0.44, mz, span * 0.36, 0.028, 4, 12, Math.PI * 0.5, 0, 0, Math.PI);
      for (const sd of [-1, 1]) {
        col.addTorus('gold', xMax - 0.24, eaveY - 0.36, mz + sd * (span * 0.36), 0.18, 0.024, 4, 10, Math.PI * 0.5);
      }
      // Festive spruce swag under each courtyard conservatory arch eave
      addFestiveSwag(col, lights, [xMax + 0.06, eaveY + 0.04, z0 + 0.16], [xMax + 0.06, eaveY + 0.04, z1 - 0.16], {
        sag: 0.38, radius: 0.095, outDir: [1, 0, 0], tuftCount: 8, bowEnds: false, bowCenter: true, bowScale: 0.48, bowHex: 0xdcb45c, seed: 330 + Math.round(mz * 7),
      });
    }
    col.addPlane('conservatoryGlass', xMin + 0.24, dadoH + (eaveY - dadoH) * 0.5, cz, 19.4, eaveY - dadoH, -Math.PI * 0.5);
    col.addBox('bronze', xMin + 0.24, 3.65, cz, 0.08, 0.08, 19.4);
    col.addPlane('conservatoryGlass', cx, dadoH + (eaveY - dadoH) * 0.5, zMin + 0.24, 14.4, eaveY - dadoH, Math.PI);
    col.addPlane('conservatoryGlass', cx, dadoH + (eaveY - dadoH) * 0.5, zMax - 0.24, 14.4, eaveY - dadoH, 0);
    col.addBox('bronze', cx, 3.65, zMin + 0.24, 14.4, 0.08, 0.08);
    col.addBox('bronze', cx, 3.65, zMax - 0.24, 14.4, 0.08, 0.08);

    // 4) Vaulted Snow-Rimmed Crystal Glass Barrel Roof + SOARING OCTAGONAL PALMENHAUS GLASS CUPOLA DOME
    //    (x = -37.5, y = 9.36..14.85, z = -2.0 — 100% HOLLOW underneath & strictly above interior y <= 9.20!)
    const vaultRx = 7.26;
    const vaultRy = 3.62;
    const addBarrelSpan = (zCenter, len, thetaStart = 0, thetaLen = Math.PI, segs = 20) => {
      const g = new THREE.CylinderGeometry(1, 1, len, segs, 1, true, thetaStart, thetaLen);
      g.rotateZ(Math.PI / 2);
      g.rotateY(Math.PI / 2);
      g.scale(vaultRx, vaultRy, 1);
      col.add('conservatoryGlass', g, makeMatrix(cx, eaveY + 0.16, zCenter));
    };
    // North & South full barrel glass spans + Middle side-haunch glass arcs leaving the central cupola aperture 100% OPEN!
    addBarrelSpan(-8.5, 6.6, 0, Math.PI, 20);
    addBarrelSpan(4.5, 6.6, 0, Math.PI, 20);
    addBarrelSpan(cz, 6.4, 0, 1.06, 8);
    addBarrelSpan(cz, 6.4, Math.PI - 1.06, 1.06, 8);

    for (const [ez, ry] of [[zMax - 0.24, 0], [zMin + 0.24, Math.PI]]) {
      const lunette = new THREE.Shape();
      lunette.moveTo(-vaultRx, 0);
      for (let i = 0; i <= 16; i++) {
        const a = Math.PI - (Math.PI * i) / 16;
        lunette.lineTo(Math.cos(a) * vaultRx, Math.sin(a) * vaultRy);
      }
      lunette.closePath();
      col.add('conservatoryGlass', new THREE.ShapeGeometry(lunette), makeMatrix(cx, eaveY + 0.16, ez, ry));
      for (let k = 1; k <= 5; k++) {
        const a = (Math.PI * k) / 6;
        const px = Math.cos(a) * vaultRx;
        const py = Math.sin(a) * vaultRy;
        const len = Math.hypot(px, py);
        const rib = new THREE.BoxGeometry(0.06, len, 0.08);
        rib.translate(0, len * 0.5, 0);
        rib.rotateZ(Math.atan2(py, px) - Math.PI / 2);
        col.add('bronze', rib, makeMatrix(cx, eaveY + 0.16, ez));
      }
    }

    // Full vault structural ribs flanking the central cupola opening (clear of z in [-5.2, +1.2]!)
    for (const rz of [-11.75, -8.50, -5.30, 1.30, 4.50, 7.75]) {
      const ribPts = [];
      for (let i = 0; i <= 14; i++) {
        const a = (Math.PI * i) / 14;
        ribPts.push(new THREE.Vector3(cx + Math.cos(a) * (vaultRx + 0.06), eaveY + 0.16 + Math.sin(a) * (vaultRy + 0.06), rz));
      }
      col.add('trim', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribPts), 16, 0.12, 6, false));
      col.add('gold', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribPts.map((p) => p.clone().add(new THREE.Vector3(0, 0.07, 0)))), 14, 0.045, 5, false));
    }
    // Side haunch buttress ribs at cz = -2.0 supporting the octagonal dome base without crossing the hollow center
    for (const [a0, a1] of [[0, 1.06], [Math.PI - 1.06, Math.PI]]) {
      const hPts = [];
      for (let i = 0; i <= 6; i++) {
        const a = mix(a0, a1, i / 6);
        hPts.push(new THREE.Vector3(cx + Math.cos(a) * (vaultRx + 0.06), eaveY + 0.16 + Math.sin(a) * (vaultRy + 0.06), cz));
      }
      col.add('trim', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hPts), 8, 0.11, 6, false));
      col.add('gold', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hPts.map((p) => p.clone().add(new THREE.Vector3(0, 0.06, 0)))), 8, 0.042, 5, false));
    }

    // Slender open Victorian wrought-iron & gilded filigree ridge spine rails flanking the central octagonal cupola
    // (width <= 0.14m, ZERO opaque planks or slate slabs -> barrel vault stays 100% open to stars inside & sleek outside!)
    for (const [zStart, zEnd] of [[-11.75, -5.45], [1.45, 7.75]]) {
      const mLen = zEnd - zStart;
      const mz = (zStart + zEnd) * 0.5;
      // Slender structural bronze ridge spine & delicate gilded filigree cresting rail
      col.addBox('bronze', cx, 10.04, mz, 0.14, 0.12, mLen);
      col.addBox('gold', cx, 10.36, mz, 0.055, 0.045, mLen - 0.12);
      const loops = 7;
      for (let i = 0; i < loops; i++) {
        const lz = mix(zStart + 0.45, zEnd - 0.45, i / (loops - 1));
        col.addTorus('gold', cx, 10.22, lz, 0.12, 0.020, 4, 8, Math.PI * 0.5);
        col.addCyl('bronze', cx, 10.22, lz, 0.020, 0.022, 0.28, 5);
        if (i % 2 === 0) {
          col.addCyl('gold', cx, 10.56, lz, 0.018, 0.048, 0.36, 5);
          col.addSphere('gold', cx, 10.78, lz, 0.075, 0.075, 0.075, 6, 4);
        }
      }
    }
    for (const fz of [-10.8, -7.2, 3.2, 6.8]) {
      lights.push({ p: [cx, 10.80, fz], c: PAL.ice, size: 0.22 });
    }

    // SOARING OCTAGONAL VICTORIAN WROUGHT-IRON & CRYSTAL GLASS PALMENHAUS CUPOLA DOME (y = 9.36..14.85, HOLLOW!)
    {
      const octRot = Math.PI / 8;
      const rDrum = 3.56;
      const rGlass = 3.44;
      const sideChord = 2 * rDrum * Math.sin(Math.PI / 8); // ~2.725m per octagon bay
      const apothem = rDrum * Math.cos(Math.PI / 8); // ~3.289m

      // Helper: build an open hollow octagonal perimeter ring from 8 beams (ZERO bottom/top cap!)
      const addOctRing = (key, yMid, h, rOut, thick) => {
        const ap = rOut * Math.cos(Math.PI / 8);
        const ch = 2 * rOut * Math.sin(Math.PI / 8) + thick * 0.42;
        for (let i = 0; i < 8; i++) {
          const faceA = (i / 8) * TAU;
          col.addBox(key, cx + Math.sin(faceA) * ap, yMid, cz + Math.cos(faceA) * ap, ch, h, thick, faceA);
        }
      };

      // 1) Hollow Octagonal Base Curb & Molded Wrought-Iron Collar (y = 9.36..9.96 — strictly above interior y = 9.20!)
      addOctRing('trim', 9.64, 0.56, rDrum + 0.08, 0.30);
      addOctRing('bronze', 9.94, 0.14, rDrum + 0.04, 0.24);
      addOctRing('gold', 9.84, 0.08, rDrum + 0.12, 0.10);

      // 2) Tall Open-Ended Octagonal Translucent Crystal Glass Drum (y = 9.96..11.72) + Victorian Wrought-Iron Tracery!
      const drumGlass = new THREE.CylinderGeometry(rGlass, rGlass, 1.76, 8, 1, true);
      col.add('conservatoryGlass', drumGlass, makeMatrix(cx, 10.84, cz, octRot));

      // 8 sculpted corner wrought-iron pilasters & golden capitals + 8 arched Victorian Palmenhaus window bays
      for (let i = 0; i < 8; i++) {
        const cornerA = (i / 8) * TAU + octRot;
        const cpx = cx + Math.sin(cornerA) * (rDrum - 0.02);
        const cpz = cz + Math.cos(cornerA) * (rDrum - 0.02);
        col.addCyl('bronze', cpx, 10.84, cpz, 0.095, 0.115, 1.82, 6);
        col.addCyl('gold', cpx, 11.66, cpz, 0.145, 0.10, 0.18, 6);
        col.addSphere('gold', cpx, 12.16, cpz, 0.11, 0.13, 0.11, 6, 4);
        col.addCyl('gold', cpx, 12.36, cpz, 0.02, 0.055, 0.28, 5);

        const faceA = (i / 8) * TAU;
        const fx = cx + Math.sin(faceA) * (apothem - 0.06);
        const fz = cz + Math.cos(faceA) * (apothem - 0.06);
        // Slender vertical center mullion + horizontal transom bar + graceful gilded Palmenhaus arch filigree
        col.addBox('bronze', fx, 10.84, fz, 0.055, 1.70, 0.06, faceA);
        col.addBox('bronze', fx, 10.96, fz, sideChord - 0.24, 0.06, 0.06, faceA);
        col.addTorus('bronze', fx, 10.96, fz, sideChord * 0.36, 0.042, 5, 12, faceA, 0, 0, Math.PI);
        col.addTorus('gold', fx, 10.96, fz, sideChord * 0.28, 0.024, 4, 10, faceA, 0, 0, Math.PI);
        lights.push({ p: [cx + Math.sin(faceA) * (apothem + 0.16), 11.88, cz + Math.cos(faceA) * (apothem + 0.16)], c: i % 2 ? PAL.gold : PAL.ice, size: 0.22, ph: i / 8 });
      }

      // 3) Hollow Octagonal Cornice Gallery Ring (y = 11.72..11.98 — open center!)
      addOctRing('trim', 11.80, 0.18, rDrum + 0.18, 0.34);
      addOctRing('gold', 11.93, 0.10, rDrum + 0.12, 0.14);
      addOctRing('snow', 11.96, 0.10, rDrum + 0.22, 0.18);

      // 4) Soaring Curved Octagonal Ribbed Victorian Crystal Glass Palmenhaus Dome (y = 11.90..13.78 — OPEN BOTTOM & TOP!)
      const cupProfile = [
        [3.42, 0.00], [3.28, 0.38], [2.84, 0.88], [2.14, 1.34], [1.34, 1.68], [0.88, 1.88],
      ];
      col.addLathe('conservatoryGlass', cx, 11.90, cz, cupProfile, 8, octRot);

      // 8 Curved Wrought-Iron & Gold Meridian Hip Ribs + 2 Hollow Concentric Octagonal Glazing Purlin Rings!
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + octRot;
        const sa = Math.sin(a);
        const ca = Math.cos(a);
        const ribPts = cupProfile.map(([r, py]) => new THREE.Vector3(cx + sa * (r + 0.04), 11.90 + py, cz + ca * (r + 0.04)));
        col.add('bronze', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribPts), 12, 0.068, 5, false), null, 'keep');
        const goldPts = cupProfile.map(([r, py]) => new THREE.Vector3(cx + sa * (r + 0.095), 11.90 + py + 0.02, cz + ca * (r + 0.095)));
        col.add('gold', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(goldPts), 10, 0.028, 4, false), null, 'keep');
      }
      addOctRing('bronze', 12.50, 0.065, 3.08, 0.08);
      addOctRing('bronze', 13.18, 0.06, 2.26, 0.075);
      addOctRing('gold', 13.78, 0.10, 0.94, 0.14);

      // 5) Crowning Open-Ended Octagonal Crystal Lantern Cupola & Golden Finial Spire (y = 13.78..14.85!)
      const lanternGlass = new THREE.CylinderGeometry(0.84, 0.88, 0.56, 8, 1, true);
      col.add('conservatoryGlass', lanternGlass, makeMatrix(cx, 14.06, cz, octRot));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + octRot;
        col.addCyl('gold', cx + Math.sin(a) * 0.90, 14.06, cz + Math.cos(a) * 0.90, 0.036, 0.042, 0.60, 5);
      }
      addOctRing('gold', 14.34, 0.09, 0.96, 0.14);
      // Graceful curved golden-and-crystal mini ogee crown cap + finial orb & spire tip at y = 14.85
      col.addLathe('gold', cx, 14.36, cz, [[0.86, 0], [0.62, 0.16], [0.22, 0.30], [0, 0.34]], 8, octRot);
      col.addSphere('gold', cx, 14.66, cz, 0.13, 0.13, 0.13, 8, 5);
      col.addCyl('gold', cx, 14.82, cz, 0.015, 0.045, 0.24, 6);
      lights.push({ p: [cx, 14.12, cz], c: PAL.ice, size: 0.42 });
      lights.push({ p: [cx, 14.78, cz], c: PAL.gold, size: 0.32 });
    }
    for (let lz = -11.5; lz <= 7.5; lz += 1.35) {
      lights.push({ p: [xMax + 0.05, eaveY + 0.44, lz], c: lz % 2 ? PAL.white : PAL.gold, size: 0.20, ph: (lz + 12) / 20 });
    }

    // 5) Projecting East-Facing Arched Conservatory Portal Porch at (-30.0, 0, -2.0)
    col.addBox('trim', -29.0, 0.02, cz, 2.4, 0.04, 5.8);
    col.addBox('trim', -30.52, 0.018, cz, 1.36, 0.036, 4.65);
    for (const sz of [-4.85, 0.85]) {
      addCorinthianColumn(col, -27.85, 0.04, sz, 5.05, 0.24, 10);
      uplightCol.addColumnWash(-27.85, 0.35, sz, 0.26, 4.5, Math.PI * 0.5, Math.PI * 1.2, [1.0, 0.85, 0.55], 0.62, sz * 0.11, wingStart(sz));
      addWallSconce(col, lights, xMax + 0.06, 3.25, sz > cz ? 0.55 : -4.55, Math.PI * 0.5, 1.04);
    }
    // Portal arch spandrel + sculpted keystone + glare-free burnished bronze & leaded glass fanlight transom above 3.92m doors!
    col.addExtrude('trim', makeArchSpandrelShape(4.30, 2.10, 1.20), 0.44, xMax - 0.44, 2.90, cz, Math.PI * 0.5, 0, 0, 14);
    col.addTorus('gold', xMax + 0.05, 2.90, cz, 2.14, 0.10, 6, 18, Math.PI * 0.5, 0, 0, Math.PI);
    addCarvedKeystone(col, xMax + 0.08, 5.06, cz, Math.PI * 0.5, 1.04, 0.22);
    col.addBox('portalBronze', xMax - 0.18, 3.99, cz, 0.09, 0.09, 4.16);
    col.addTorus('portalBronze', xMax - 0.18, 3.99, cz, 0.42, 0.03, 5, 12, Math.PI * 0.5, 0, 0, Math.PI);
    col.add('transomGlass', makeFanlightTransomGeo(2.04, 3.99 - 2.90, 16), makeMatrix(xMax - 0.20, 2.90, cz, Math.PI * 0.5), 'keep');
    for (let k = 1; k <= 5; k++) {
      const a = (Math.PI * k) / 6;
      const dy = Math.sin(a);
      const rLen = -1.09 * dy + Math.sqrt(Math.max(0.01, 1.09 * 1.09 * dy * dy + 2.04 * 2.04 - 1.09 * 1.09));
      const segL = Math.max(0.16, rLen - 0.42);
      const spoke = new THREE.BoxGeometry(0.045, segL, 0.036);
      spoke.translate(0, 0.42 + segL * 0.5, 0);
      spoke.rotateX(a - Math.PI / 2);
      col.add('portalBronze', spoke, makeMatrix(xMax - 0.18, 3.99, cz));
    }

    // Porch arched glass canopy, gilded plaque (row 1) & festive Christmas swag!
    col.addBox('trim', -28.95, 5.20, cz, 2.45, 0.30, 6.10);
    col.addBox('gold', -27.72, 5.42, cz, 0.14, 0.84, 4.18);
    col.add('plaque', makeAtlasPlaqueGeo(3.98, 0.70, 1), makeMatrix(-27.64, 5.42, cz, Math.PI * 0.5), 'keep');
    addFestiveSwag(col, lights, [-27.66, 5.06, -4.85], [-27.66, 5.06, 0.85], {
      sag: 0.44, radius: 0.11, outDir: [1, 0, 0], tuftCount: 12, bowEnds: true, bowCenter: true, bowScale: 0.58, bowHex: 0xdcb45c, seed: 381,
    });
    const porchArch = new THREE.CylinderGeometry(2.65, 2.65, 2.40, 14, 1, true, 0, Math.PI);
    porchArch.rotateZ(Math.PI / 2);
    col.add('conservatoryGlass', porchArch, makeMatrix(-28.95, 5.34, cz));
    col.addTorus('gold', -27.75, 5.34, cz, 2.68, 0.08, 6, 16, Math.PI * 0.5, 0, 0, Math.PI);
    col.addSphere('warmGlow', -28.85, 4.75, cz, 0.28, 0.34, 0.28, 8, 6);
    lights.push({ p: [-28.85, 4.75, cz], c: PAL.gold, size: 0.38 });

    const hitConservatory = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 5.2, 4.8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitConservatory.position.set(-29.4, 2.6, cz);
    hitConservatory.name = 'PortalHit_conservatory';
    hitConservatory.userData.enterRoom = 'conservatory';
    group.add(hitConservatory);
    pickables.push(hitConservatory);

    contactStatic.push(
      { type: 'roundedBox', x: xMin + 0.3, z: cz, rx: 0.65, rz: 10.2, yaw: 0, strength: 0.62, softness: 0.72, height: 0, visible: true },
      { type: 'roundedBox', x: cx, z: zMin + 0.3, rx: 7.6, rz: 0.65, yaw: 0, strength: 0.62, softness: 0.72, height: 0, visible: true },
      { type: 'roundedBox', x: cx, z: zMax - 0.3, rx: 7.6, rz: 0.65, yaw: 0, strength: 0.62, softness: 0.72, height: 0, visible: true },
      { type: 'roundedBox', x: xMax - 0.3, z: -8.1, rx: 0.65, rz: 4.1, yaw: 0, strength: 0.62, softness: 0.68, height: 0, visible: true },
      { type: 'roundedBox', x: xMax - 0.3, z: 4.1, rx: 0.65, rz: 4.1, yaw: 0, strength: 0.62, softness: 0.68, height: 0, visible: true },
    );

    pools.push({ pos: [-27.8, 0, cz], k: 0.40, col: [0.86, 0.88, 0.74], always: true });
  }

  // ============================================================================================
  // C. EAST WING — ROYAL HEARTH LIBRARY & COCOA SALON
  //    Exterior: x in [+30, +45], z in [-12, +8], Portal at (+30.0, 0, -2.0) facing -X
  //    HOLLOW INTERIOR: x in [+30.8, +44.2], y in [0, 8.5], z in [-11.2, +7.2]
  // ============================================================================================
  {
    const xMin = 30.0;
    const xMax = 45.0;
    const zMin = -12.0;
    const zMax = 8.0;
    const cx = 37.5;
    const cz = -2.0;
    const wallT = 0.64;
    const eaveY = 8.65;

    const wx = xMin + wallT * 0.5;
    col.addBox('shadow', wx - 0.03, 0.22, -8.05, wallT + 0.12, 0.44, 7.90);
    col.addBox('shadow', wx - 0.03, 0.22, 4.05, wallT + 0.12, 0.44, 7.90);
    col.addBox('limestone', wx, 0.82, -8.05, wallT, 0.76, 7.90);
    col.addBox('limestone', wx, 0.82, 4.05, wallT, 0.76, 7.90);
    col.addBox('trim', xMin - 0.05, 1.22, -8.05, 0.20, 0.14, 7.96);
    col.addBox('trim', xMin - 0.05, 1.22, 4.05, 0.20, 0.14, 7.96);

    const salonPiers = [
      [-11.0, 2.00], [-7.5, 1.00], [-4.55, 0.90],
      [0.55, 0.90], [3.5, 1.00], [7.0, 2.00],
    ];
    salonPiers.forEach(([pz, pw], pi) => {
      col.addBox('limestone', wx, 4.00, pz, wallT, 5.60, pw);
      addCorinthianColumn(col, xMin - 0.06, 1.22, pz, 5.64, pw > 1.5 ? 0.25 : 0.21, 10);
      // Warm architectural facade uplight flanking East Salon French windows!
      uplightCol.addWallWash(xMin - 0.22, 1.10, pz, 1.25, 6.0, -Math.PI * 0.5, [1.0, 0.76, 0.40], 0.56, pi * 0.18, wingStart(pz));
      if (pz === -7.5 || pz === 3.5) {
        addWallSconce(col, lights, xMin - 0.18, 3.65, pz, -Math.PI * 0.5, 0.96);
      }
    });

    // Upper gilded baroque frieze, classical dentils & cornice across West wall (y = 6.80..8.65)
    col.addBox('limestone', wx, 7.72, cz, wallT, 1.85, 20.0);
    col.addBox('trim', xMin - 0.08, 7.18, cz, 0.24, 0.16, 20.24);
    col.addFriezeBox(xMin - 0.10, 7.56, cz, 0.24, 0.52, 20.2, 0);
    col.addBox('gold', xMin - 0.12, 7.88, cz, 0.20, 0.08, 20.24);
    for (let dz = -11.4; dz <= 7.4; dz += 0.62) {
      col.addBox('trim', xMin - 0.20, 8.22, dz, 0.16, 0.12, 0.20);
    }
    col.addBox('trim', xMin - 0.22, 8.48, cz, 0.54, 0.36, 20.4);
    col.addBox('snow', xMin - 0.26, 8.72, cz, 0.60, 0.18, 20.5);
    // Crowned Sculpted Limestone Rooftop Balustrade Parapets & Carved Classical Urn Finials along ALL 4 East Salon Eaves!
    addRooftopBalustradeRun(col, {
      x0: xMin - 0.06, z0: -11.75, x1: xMin - 0.06, z1: 7.75,
      y0: 8.74, height: 0.90, spacing: 0.86, pierFracs: [0, 0.30, 0.70, 1], urnScale: 0.84,
    });
    for (const bz of [zMin + 0.10, zMax - 0.10]) {
      addRooftopBalustradeRun(col, {
        x0: xMin + 0.35, z0: bz, x1: xMax - 0.25, z1: bz,
        y0: 8.74, height: 0.88, spacing: 0.88, pierFracs: [0.34, 0.67, 1], urnScale: 0.82,
      });
    }
    // Matching East rooftop balustrade flanking the Hearth Chimney cleanly (strictly above eave y = 8.74)
    addRooftopBalustradeRun(col, {
      x0: xMax - 0.10, z0: -11.65, x1: xMax - 0.10, z1: -3.75,
      y0: 8.74, height: 0.88, spacing: 0.92, pierFracs: [0.5, 1], urnScale: 0.78,
    });
    addRooftopBalustradeRun(col, {
      x0: xMax - 0.10, z0: -0.25, x1: xMax - 0.10, z1: 7.65,
      y0: 8.74, height: 0.88, spacing: 0.92, pierFracs: [0, 0.5], urnScale: 0.78,
    });

    // Portal Arch Spandrel + Carved Keystone + Glare-Free Burnished Bronze & Leaded Fanlight Transom above 3.92m doors!
    col.addExtrude('limestone', makeArchSpandrelShape(4.24, 2.10, 1.82), wallT, xMin + wallT, 2.90, cz, -Math.PI * 0.5, 0, 0, 14);
    col.addTorus('trim', xMin - 0.05, 2.90, cz, 2.16, 0.12, 6, 18, -Math.PI * 0.5, 0, 0, Math.PI);
    addCarvedKeystone(col, xMin - 0.08, 5.10, cz, -Math.PI * 0.5, 1.06, 0.22);
    col.addBox('portalBronze', xMin + 0.18, 3.99, cz, 0.09, 0.09, 4.16);
    col.addTorus('portalBronze', xMin + 0.18, 3.99, cz, 0.42, 0.03, 5, 12, -Math.PI * 0.5, 0, 0, Math.PI);
    col.add('transomGlass', makeFanlightTransomGeo(2.04, 3.99 - 2.90, 16), makeMatrix(xMin + 0.20, 2.90, cz, -Math.PI * 0.5), 'keep');
    for (let k = 1; k <= 5; k++) {
      const a = (Math.PI * k) / 6;
      const dy = Math.sin(a);
      const rLen = -1.09 * dy + Math.sqrt(Math.max(0.01, 1.09 * 1.09 * dy * dy + 2.04 * 2.04 - 1.09 * 1.09));
      const segL = Math.max(0.16, rLen - 0.42);
      const spoke = new THREE.BoxGeometry(0.045, segL, 0.036);
      spoke.translate(0, 0.42 + segL * 0.5, 0);
      spoke.rotateX(a - Math.PI / 2);
      col.add('portalBronze', spoke, makeMatrix(xMin + 0.18, 3.99, cz));
    }

    // 4 Real Translucent Arched Courtyard Windows along West Wall (with frosted leaded upper fanlights & sill swags!)
    for (const wz of [-9.0, -6.0, 2.0, 5.0]) {
      addArchedWindowAssembly(col, {
        x: xMin, y: 1.20, z: wz, yaw: -Math.PI * 0.5, width: 1.96, height: 5.56,
        wallDepth: wallT, translucent: true, pediment: Math.abs(wz + 2.0) > 5 ? 'triangular' : 'curved',
        fanlightTransom: true,
      });
      if (wz === -9.0 || wz === 5.0) {
        addFestiveSwag(col, lights, [xMin - 0.16, 1.14, wz - 1.10], [xMin - 0.16, 1.14, wz + 1.10], {
          sag: 0.26, radius: 0.085, outDir: [-1, 0, 0], tuftCount: 7, bowEnds: false, bowCenter: true, bowScale: 0.46, bowHex: 0x9b1626, seed: 440 + Math.round(wz * 7),
        });
      }
    }

    // 2) North, South & East Exterior Walls — Elevated Versailles Baroque Masonry, Pilasters, Architraves & Festive Swags
    col.addBox('limestone', xMax - wallT * 0.5, eaveY * 0.5, cz, wallT, eaveY, 20.0);
    col.addBox('limestone', cx, eaveY * 0.5, zMin + wallT * 0.5, 15.0, eaveY, wallT);
    col.addBox('limestone', cx, eaveY * 0.5, zMax - wallT * 0.5, 15.0, eaveY, wallT);

    // Continuous rusticated shadow plinth, limestone dado & water-table cornice along South, North & East exterior walls
    for (const [ezSign, ezWall] of [[1, zMax], [-1, zMin]]) {
      col.addBox('shadow', cx, 0.24, ezWall + ezSign * 0.05, 15.22, 0.48, 0.18);
      col.addBox('limestone', cx, 0.84, ezWall + ezSign * 0.03, 15.16, 0.72, 0.14);
      col.addBox('trim', cx, 1.24, ezWall + ezSign * 0.09, 15.36, 0.16, 0.26);
      col.addBox('snow', cx, 1.35, ezWall + ezSign * 0.14, 15.28, 0.07, 0.16);
      // Molded architrave, gilded baroque frieze, classical dentils & projecting eave cornice
      col.addBox('trim', cx, 7.18, ezWall + ezSign * 0.09, 15.32, 0.16, 0.24);
      col.addFriezeBox(cx, 7.56, ezWall + ezSign * 0.10, 15.24, 0.52, 0.24, 0);
      col.addBox('gold', cx, 7.88, ezWall + ezSign * 0.12, 15.28, 0.08, 0.20);
      for (let dx = xMin + 0.6; dx <= xMax - 0.6; dx += 0.60) {
        col.addBox('trim', dx, 8.22, ezWall + ezSign * 0.20, 0.20, 0.12, 0.16);
      }
      col.addBox('trim', cx, 8.48, ezWall + ezSign * 0.18, 15.48, 0.36, 0.48);
      col.addBox('snow', cx, 8.72, ezWall + ezSign * 0.22, 15.56, 0.18, 0.54);
    }
    // East wall matching plinth dado, gilded frieze, dentils & cornice
    col.addBox('shadow', xMax + 0.05, 0.24, cz, 0.18, 0.48, 20.22);
    col.addBox('limestone', xMax + 0.03, 0.84, cz, 0.14, 0.72, 20.16);
    col.addBox('trim', xMax + 0.09, 1.24, cz, 0.26, 0.16, 20.36);
    col.addBox('trim', xMax + 0.09, 7.18, cz, 0.24, 0.16, 20.32);
    col.addFriezeBox(xMax + 0.10, 7.56, cz, 0.24, 0.52, 20.20, 0);
    col.addBox('gold', xMax + 0.12, 7.88, cz, 0.20, 0.08, 20.24);
    for (let dz = zMin + 0.6; dz <= zMax - 0.6; dz += 0.62) {
      if (Math.abs(dz - cz) < 1.55) continue;
      col.addBox('trim', xMax + 0.20, 8.22, dz, 0.16, 0.12, 0.20);
    }
    col.addBox('trim', xMax + 0.18, 8.48, cz, 0.48, 0.36, 20.48);
    col.addBox('snow', xMax + 0.22, 8.72, cz, 0.54, 0.18, 20.56);

    // Rusticated corner quoins anchoring the SW, SE, NW & NE exterior corners of the East Salon
    for (const [qx, qz] of [[xMin, zMax], [xMax, zMax], [xMin, zMin], [xMax, zMin]]) {
      const sx = qx === xMax ? 1 : -1;
      const sz = qz === zMax ? 1 : -1;
      for (let q = 0; q < 7; q++) {
        const qy = 1.65 + q * 0.78;
        const longX = q % 2 === 0;
        col.addBox('trim', qx - sx * (longX ? 0.30 : 0.18) + sx * 0.08, qy, qz + sz * 0.06, longX ? 0.68 : 0.44, 0.36, 0.16);
        col.addBox('trim', qx + sx * 0.06, qy, qz - sz * (longX ? 0.18 : 0.30) + sz * 0.08, 0.16, 0.36, longX ? 0.44 : 0.68);
      }
    }

    // Helper: crisp proud exterior French mullions, deep carved architrave frame, enlarged gilded keystone & crimson sill swag
    const addExteriorSalonWindowCraft = ({ x, y, z, yaw, width, height, addSwag = true, seed = 500 }) => {
      const m = makeMatrix(x, y, z, yaw);
      const push = (key, raw) => col.add(key, raw, m);
      const r = width * 0.5;
      const springY = height - r;

      // Deep layered carved limestone outer architrave jambs, raised sill apron & molded semicircular archivolt
      for (const sx of [-1, 1]) {
        const outerJamb = new THREE.BoxGeometry(0.24, springY + 0.14, 0.18);
        outerJamb.translate(sx * (r + 0.21), springY * 0.5 + 0.03, 0.08);
        push('trim', outerJamb);
        const pilCap = new THREE.BoxGeometry(0.32, 0.11, 0.24);
        pilCap.translate(sx * (r + 0.21), springY + 0.06, 0.10);
        push('gold', pilCap);
      }
      const outerArch = new THREE.TorusGeometry(r + 0.20, 0.115, 6, 18, Math.PI);
      outerArch.translate(0, springY, 0.09);
      push('trim', outerArch);
      const goldFillet = new THREE.TorusGeometry(r + 0.09, 0.036, 5, 16, Math.PI);
      goldFillet.translate(0, springY, 0.13);
      push('gold', goldFillet);
      // Molded projecting sill apron beneath the window corbels
      const sillApron = new THREE.BoxGeometry(width + 0.72, 0.16, 0.28);
      sillApron.translate(0, -0.06, 0.12);
      push('trim', sillApron);
      const sillGold = new THREE.BoxGeometry(width + 0.54, 0.055, 0.22);
      sillGold.translate(0, -0.16, 0.10);
      push('gold', sillGold);

      // Prominent gilded Baroque keystone crowning the outer archivolt
      const kPos = new THREE.Vector3(0, height + 0.12, 0.16).applyMatrix4(m);
      addCarvedKeystone(col, kPos.x, kPos.y, kPos.z, yaw, 1.08, 0.24);

      // Festive snow-dusted spruce & royal crimson-ribbon window-sill swag draped cleanly beneath each arched window!
      if (addSwag) {
        const pA = new THREE.Vector3(-(r + 0.24), -0.14, 0.19).applyMatrix4(m);
        const pB = new THREE.Vector3(r + 0.24, -0.14, 0.19).applyMatrix4(m);
        const outDir = [Math.sin(yaw), 0, Math.cos(yaw)];
        addFestiveSwag(col, lights, [pA.x, pA.y, pA.z], [pB.x, pB.y, pB.z], {
          sag: 0.34, radius: 0.095, outDir, tuftCount: 9,
          bowEnds: true, bowCenter: true, bowScale: 0.50, bowHex: 0x9b1626, seed,
        });
      }
    };

    // Classical Engaged Fluted Corinthian Corner & Center Pilasters framing the South Gable Facade (z = +8.15)
    const southPilasters = [
      [30.55, 0.26], [32.52, 0.23], [36.68, 0.24],
      [38.32, 0.24], [42.48, 0.23], [44.45, 0.26],
    ];
    southPilasters.forEach(([px, pr], idx) => {
      addCorinthianColumn(col, px, 1.24, zMax + 0.14, 5.92, pr, 10);
      // Warm golden architectural uplight grazing the South Corinthian pilasters (matching Main Palace warmth!)
      if (idx === 0 || idx === 2 || idx === 3 || idx === 5) {
        uplightCol.addColumnWash(px, 1.48, zMax + 0.14, pr + 0.03, 5.35, 0, Math.PI * 1.15, [1.0, 0.78, 0.44], 0.64, idx * 0.21, wingStart(zMax));
      }
    });
    // Central South Baroque Royal Crest Medallion, Sculpted Niche Frame & Wrought-Iron Sconce (x = 37.50, z = +8.08)
    col.addBox('trim', cx, 4.22, zMax + 0.05, 1.08, 4.70, 0.12);
    col.addBox('shadow', cx, 4.22, zMax + 0.09, 0.84, 4.38, 0.06);
    col.addTorus('gold', cx, 5.65, zMax + 0.14, 0.34, 0.048, 5, 16);
    col.addSphere('gold', cx, 5.65, zMax + 0.16, 0.13, 0.13, 0.07, 8, 5);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      const ray = new THREE.BoxGeometry(0.038, 0.22, 0.042);
      ray.translate(0, 0.22, 0);
      ray.rotateZ(a);
      col.add('gold', ray, makeMatrix(cx, 5.65, zMax + 0.15));
    }
    addWallSconce(col, lights, cx, 3.65, zMax + 0.10, 0, 1.04);
    uplightCol.addWallWash(cx, 1.35, zMax + 0.20, 2.20, 5.90, 0, [1.0, 0.76, 0.40], 0.50, 0.37, wingStart(zMax));
    // Festive spruce & crimson-ribbon cornice swags across the South facade upper frieze bays
    addFestiveSwag(col, lights, [30.55, 7.06, zMax + 0.22], [32.52, 7.06, zMax + 0.22], {
      sag: 0.34, radius: 0.095, outDir: [0, 0, 1], tuftCount: 7, bowEnds: false, bowCenter: true, bowScale: 0.48, bowHex: 0x9b1626, seed: 511,
    });
    addFestiveSwag(col, lights, [36.68, 7.06, zMax + 0.22], [38.32, 7.06, zMax + 0.22], {
      sag: 0.32, radius: 0.095, outDir: [0, 0, 1], tuftCount: 7, bowEnds: false, bowCenter: true, bowScale: 0.50, bowHex: 0xdcb45c, seed: 512,
    });
    addFestiveSwag(col, lights, [42.48, 7.06, zMax + 0.22], [44.45, 7.06, zMax + 0.22], {
      sag: 0.34, radius: 0.095, outDir: [0, 0, 1], tuftCount: 7, bowEnds: false, bowCenter: true, bowScale: 0.48, bowHex: 0x9b1626, seed: 513,
    });

    // Twin South & North Arched Windows with Sculpted Architraves, Proud French Mullions & Festive Sill Swags
    for (const wx2 of [34.5, 40.5]) {
      addArchedWindowAssembly(col, { x: wx2, y: 1.45, z: zMax, yaw: 0, width: 2.10, height: 5.20, wallDepth: 0.20, translucent: false, pediment: 'triangular' });
      addExteriorSalonWindowCraft({ x: wx2, y: 1.45, z: zMax, yaw: 0, width: 2.10, height: 5.20, addSwag: true, seed: 520 + Math.round(wx2) });
      addArchedWindowAssembly(col, { x: wx2, y: 1.45, z: zMin, yaw: Math.PI, width: 2.10, height: 5.20, wallDepth: 0.20, translucent: false, pediment: 'triangular' });
      addExteriorSalonWindowCraft({ x: wx2, y: 1.45, z: zMin, yaw: Math.PI, width: 2.10, height: 5.20, addSwag: false, seed: 530 + Math.round(wx2) });
    }

    // East Exterior Facade Corinthian Pilasters & Arched Windows (flanking the Hearth Chimney cleanly)
    const eastPilasters = [-11.45, -9.48, -5.52, 1.52, 5.48, 7.45];
    eastPilasters.forEach((pz, idx) => {
      addCorinthianColumn(col, xMax + 0.14, 1.24, pz, 5.92, (idx === 0 || idx === 5) ? 0.26 : 0.22, 10);
      if (idx === 1 || idx === 4) {
        uplightCol.addColumnWash(xMax + 0.14, 1.48, pz, 0.25, 5.35, Math.PI * 0.5, Math.PI * 1.15, [1.0, 0.78, 0.44], 0.52, idx * 0.19, wingStart(pz));
      }
    });
    for (const ez2 of [-7.5, 3.5]) {
      addArchedWindowAssembly(col, { x: xMax, y: 1.45, z: ez2, yaw: Math.PI * 0.5, width: 2.10, height: 5.20, wallDepth: 0.20, translucent: false, pediment: 'curved' });
      addExteriorSalonWindowCraft({ x: xMax, y: 1.45, z: ez2, yaw: Math.PI * 0.5, width: 2.10, height: 5.20, addSwag: true, seed: 540 + Math.round(ez2 + 20) });
    }

    // 3) Sculpted Limestone Hearth Chimney on East Wall (x = +44.8, z = -2.0) -> smoke source!
    col.addBox('shadow', 45.25, 0.42, cz, 1.55, 0.84, 3.10);
    col.addBox('limestone', 45.10, 4.60, cz, 1.35, 8.20, 2.70);
    col.addBox('trim', 45.80, 4.55, cz, 0.10, 5.40, 1.72);
    col.addBox('gold', 45.12, 8.58, cz, 1.58, 0.09, 2.98);
    col.addBox('trim', 45.10, 8.75, cz, 1.55, 0.32, 2.95);
    col.addBox('limestone', 45.00, 11.15, cz, 1.18, 4.65, 2.15);
    col.addBox('gold', 45.00, 13.38, cz, 1.32, 0.08, 2.28);
    col.addBox('trim', 45.00, 13.56, cz, 1.44, 0.28, 2.42);
    col.addBox('snow', 45.00, 13.76, cz, 1.48, 0.16, 2.46);
    for (const oz of [-0.52, 0, 0.52]) {
      col.addCyl('shadow', 45.00, 14.04, cz + oz, 0.16, 0.20, 0.46, 8);
    }
    chimneyPositions.push([45.0, 14.32, cz]);

    // 4) Baroque Mansard Roof (y = 8.65..13.70, strictly above interior y = 8.50!)
    col.addBox('slateRoof', cx, 8.80, cz, 15.2, 0.30, 20.2);
    const wingMansard = new THREE.BoxGeometry(15.2, 3.50, 20.2);
    const wmp = wingMansard.attributes.position;
    for (let i = 0; i < wmp.count; i++) {
      if (wmp.getY(i) > 0) {
        wmp.setX(i, wmp.getX(i) * 0.72);
        wmp.setZ(i, wmp.getZ(i) * 0.84);
      }
    }
    wingMansard.computeVertexNormals();
    col.add('slateRoof', wingMansard, makeMatrix(cx, 10.55, cz));
    // Wind-sculpted snow, 6–22 cm above the slate. The side vertices share
    // the same height field as the top so the drift stays closed at the eaves.
    const drift = new THREE.BoxGeometry(10.8, 0.20, 16.8, 36, 1, 56);
    const dp = drift.attributes.position;
    for (let i = 0; i < dp.count; i++) {
      if (dp.getY(i) < 0) continue;
      const x = dp.getX(i), z = dp.getZ(i);
      const wind = x + 0.42 * z + 0.54 * Math.sin(1.22 * z);
      const rolls = 0.52 * Math.sin(wind * 1.56) + 0.31 * Math.cos(1.84 * z - x)
        + 0.17 * Math.sin(3.46 * wind + z);
      const bank = smooth(0.72, 1, Math.max(Math.abs(x) / 5.4, Math.abs(z) / 8.4));
      dp.setY(i, 0.14 + 0.08 * clamp(1.17 * rolls + 0.40 * bank, -1, 1));
    }
    drift.computeVertexNormals();
    col.add('snow', drift, makeMatrix(cx, 12.30, cz));

    // Delicate Versailles Gilded Rooftop Cresting Rail & Corner Finials crowning ALL 4 Mansard Deck Edges (y = 12.48..13.26)
    const crX0 = 32.16, crX1 = 42.84, crZ0 = -10.34, crZ1 = 6.34, crY = 12.50;
    for (const rz of [crZ0, crZ1]) {
      col.addBox('bronze', cx, crY - 0.04, rz, crX1 - crX0 + 0.12, 0.25, 0.12);
      col.addBox('gold', cx, crY + 0.52, rz, crX1 - crX0 + 0.16, 0.075, 0.10);
      col.addBox('bronze', cx, crY + 0.28, rz, crX1 - crX0, 0.045, 0.06);
      for (let rx = crX0 + 0.62; rx <= crX1 - 0.52; rx += 0.78) {
        col.addCyl('bronze', rx, crY + 0.28, rz, 0.022, 0.026, 0.48, 5);
        col.addCyl('gold', rx, crY + 0.66, rz, 0.010, 0.036, 0.22, 5);
      }
    }
    for (const rx of [crX0, crX1]) {
      col.addBox('bronze', rx, crY - 0.04, cz, 0.12, 0.25, crZ1 - crZ0 + 0.12);
      col.addBox('gold', rx, crY + 0.52, cz, 0.10, 0.075, crZ1 - crZ0 + 0.16);
      col.addBox('bronze', rx, crY + 0.28, cz, 0.06, 0.045, crZ1 - crZ0);
      for (let rz = crZ0 + 0.70; rz <= crZ1 - 0.60; rz += 0.86) {
        col.addCyl('bronze', rx, crY + 0.28, rz, 0.022, 0.026, 0.48, 5);
        col.addCyl('gold', rx, crY + 0.66, rz, 0.010, 0.036, 0.22, 5);
      }
    }
    // 4 Sculpted Gilded Baroque Rooftop Corner Urn/Orb Finials + micro roof-ridge fairy lights
    for (const [fx, fz] of [[crX0, crZ0], [crX1, crZ0], [crX0, crZ1], [crX1, crZ1]]) {
      col.addBox('trim', fx, crY + 0.26, fz, 0.34, 0.52, 0.34);
      col.addBox('gold', fx, crY + 0.55, fz, 0.40, 0.08, 0.40);
      col.addSphere('gold', fx, crY + 0.74, fz, 0.14, 0.16, 0.14, 7, 5);
      col.addCyl('gold', fx, crY + 0.96, fz, 0.014, 0.046, 0.28, 6);
      lights.push({ p: [fx, crY + 0.92, fz], c: PAL.gold, size: 0.22 });
    }

    // Sculpted Second-Empire Slate & Gold Roof Ridge Clerestory Cupola breaking up the flat snow roof deck (y = 12.48..13.72)
    col.addBox('trim', cx, 12.59, cz, 4.90, 0.50, 8.10);
    col.addBox('slateRoof', cx, 13.06, cz, 4.46, 0.48, 7.66);
    for (const side of [-1, 1]) {
      for (const [dx, dz, yaw, span, bays] of [
        [side * 2.26, 0, side * Math.PI / 2, 6.40, 6],
        [0, side * 3.86, side > 0 ? 0 : Math.PI, 3.20, 4],
      ]) {
        const frame = makeMatrix(cx + dx, 13.04, cz + dz, yaw);
        col.add('warmGlow', new THREE.PlaneGeometry(span, 0.24), frame);
        for (let i = 0; i <= bays; i++) {
          const stile = new THREE.BoxGeometry(0.065, 0.34, 0.058);
          stile.translate((i / bays - 0.5) * span, 0, BRONZE_OFFSET);
          col.add('portalBronze', stile, frame);
        }
      }
    }
    const ridgeCap = new THREE.BoxGeometry(4.78, 0.58, 7.98);
    const rcp = ridgeCap.attributes.position;
    for (let i = 0; i < rcp.count; i++) {
      if (rcp.getY(i) > 0) {
        rcp.setX(i, rcp.getX(i) * 0.28);
        rcp.setZ(i, rcp.getZ(i) * 0.62);
      }
    }
    ridgeCap.computeVertexNormals();
    col.add('slateRoof', ridgeCap, makeMatrix(cx, 13.56, cz));
    col.addBox('snow', cx, 13.86, cz, 1.38, 0.12, 4.96);
    col.addBox('gold', cx, 13.98, cz, 0.14, 0.18, 4.90);
    for (const fz of [cz - 2.40, cz + 2.40]) {
      col.addSphere('gold', cx, 14.12, fz, 0.12, 0.13, 0.12, 7, 5);
      col.addCyl('gold', cx, 14.34, fz, 0.014, 0.042, 0.30, 6);
      lights.push({ p: [cx, 14.28, fz], c: PAL.warm, size: 0.24 });
    }

    // Warm Illuminated Baroque Mansard Attic Dormer Windows proudly aligned on ALL 4 Roof Slopes!
    for (const dz of [-7.5, -2.0, 3.5]) {
      addMansardDormer(col, lights, 30.58, 9.54, dz, -Math.PI * 0.5, 1.00);
    }
    // 2 Warm Illuminated Mansard Attic Dormer Windows on South & North Slopes (aligned directly above twin arched windows!)
    for (const dx of [34.5, 40.5]) {
      addMansardDormer(col, lights, dx, 9.54, 7.56, 0, 1.02);
      addMansardDormer(col, lights, dx, 9.54, -11.56, Math.PI, 1.02);
    }
    // 2 Warm Illuminated Mansard Attic Dormers on East Slope flanking the Hearth Chimney
    for (const dz of [-7.5, 3.5]) {
      addMansardDormer(col, lights, 44.42, 9.54, dz, Math.PI * 0.5, 1.00);
    }
    for (let lz = -11.5; lz <= 7.5; lz += 1.45) {
      lights.push({ p: [xMin - 0.18, 8.68, lz], c: PAL.gold, size: 0.20, ph: (lz + 12) / 20 });
    }
    for (let lx = xMin + 0.7; lx <= xMax - 0.7; lx += 1.45) {
      lights.push({ p: [lx, 8.68, zMax + 0.20], c: PAL.gold, size: 0.20, ph: (lx - xMin) / 15 });
    }

    // 5) Projecting West-Facing Classical Entrance Portico at (+30.0, 0, -2.0)
    col.addBox('trim', 29.0, 0.02, cz, 2.4, 0.04, 5.8);
    col.addBox('trim', 30.52, 0.018, cz, 1.36, 0.036, 4.65);
    for (const sz of [-4.85, 0.85]) {
      addCorinthianColumn(col, 27.85, 0.04, sz, 5.15, 0.25, 10);
      uplightCol.addColumnWash(27.85, 0.35, sz, 0.27, 4.6, -Math.PI * 0.5, Math.PI * 1.2, [1.0, 0.82, 0.48], 0.64, sz * 0.13, wingStart(sz));
      addWallSconce(col, lights, xMin - 0.06, 3.30, sz > cz ? 0.55 : -4.55, -Math.PI * 0.5, 1.04);
    }
    col.addBox('trim', 28.95, 5.32, cz, 2.45, 0.34, 6.20);
    col.addBox('gold', 27.72, 5.56, cz, 0.14, 0.84, 4.18);
    col.add('plaque', makeAtlasPlaqueGeo(3.98, 0.70, 2), makeMatrix(27.64, 5.56, cz, -Math.PI * 0.5), 'keep');
    // Lush festive Christmas swag draped across East Salon portico lintel!
    addFestiveSwag(col, lights, [27.66, 5.16, -4.85], [27.66, 5.16, 0.85], {
      sag: 0.44, radius: 0.11, outDir: [-1, 0, 0], tuftCount: 12, bowEnds: true, bowCenter: true, bowScale: 0.58, bowHex: 0xdcb45c, seed: 417,
    });
    const sPed = new THREE.Shape();
    sPed.moveTo(-3.15, 0);
    sPed.lineTo(0, 1.55);
    sPed.lineTo(3.15, 0);
    sPed.closePath();
    col.addExtrude('limestone', sPed, 2.35, 30.05, 5.92, cz, -Math.PI * 0.5);
    col.addSphere('warmGlow', 28.85, 4.82, cz, 0.28, 0.34, 0.28, 8, 6);
    lights.push({ p: [28.85, 4.82, cz], c: PAL.warm, size: 0.38 });

    const hitSalon = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 5.2, 4.8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitSalon.position.set(29.4, 2.6, cz);
    hitSalon.name = 'PortalHit_salon';
    hitSalon.userData.enterRoom = 'salon';
    group.add(hitSalon);
    pickables.push(hitSalon);

    contactStatic.push(
      { type: 'roundedBox', x: xMax - 0.3, z: cz, rx: 0.75, rz: 10.2, yaw: 0, strength: 0.64, softness: 0.75, height: 0, visible: true },
      { type: 'roundedBox', x: cx, z: zMin + 0.3, rx: 7.6, rz: 0.65, yaw: 0, strength: 0.64, softness: 0.75, height: 0, visible: true },
      { type: 'roundedBox', x: cx, z: zMax - 0.3, rx: 7.6, rz: 0.65, yaw: 0, strength: 0.64, softness: 0.75, height: 0, visible: true },
      { type: 'roundedBox', x: xMin + 0.3, z: -8.1, rx: 0.65, rz: 4.1, yaw: 0, strength: 0.64, softness: 0.70, height: 0, visible: true },
      { type: 'roundedBox', x: xMin + 0.3, z: 4.1, rx: 0.65, rz: 4.1, yaw: 0, strength: 0.64, softness: 0.70, height: 0, visible: true },
    );

    pools.push({ pos: [27.8, 0, cz], k: 0.42, col: [1.0, 0.64, 0.30], always: true });
  }

  // ============================================================================================
  // D. SWEEPING CURVED CORINTHIAN COLONNADE ARCADES (Galeries Courbes)
  //    Sweeps from Main Palace corner pavilions (±23.6, -36.4) -> (±36.8, -11.6)
  // ============================================================================================
  const colonnadeCurves = [];
  for (const s of [-1, 1]) {
    const curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(s * 23.6, 0, -36.4),
      new THREE.Vector3(s * 34.8, 0, -33.4),
      new THREE.Vector3(s * 38.4, 0, -23.6),
      new THREE.Vector3(s * 36.8, 0, -11.6),
    );
    colonnadeCurves.push({ s, curve });

    const colCount = 10;
    const pts = curve.getSpacedPoints(colCount - 1);
    // Follow arc length so the pace is constant around each bend.
    const galleryStart = bay => 3.35 + 1.78 * bay / (colCount - 1);
    const colH = 5.45;

    for (let i = 0; i < colCount; i++) {
      const p = pts[i];
      const inwardYaw = Math.atan2(-p.x, -p.z);
      addCorinthianColumn(col, p.x, 0.26, p.z, colH, 0.28, 10);
      // Warm architectural uplight sleeve grazing each curved gallery column.
      uplightCol.addColumnWash(p.x, 0.44, p.z, 0.30, colH - 0.46, inwardYaw, Math.PI * 1.20, [1.0, 0.79, 0.42], 0.68, i * 0.14 + (s > 0 ? 0.5 : 0), galleryStart(i));
      if (i % 2 === 0) {
        contactStatic.push({
          type: 'ellipse', x: p.x, z: p.z, rx: 0.62, rz: 0.62, yaw: 0,
          strength: 0.56, softness: 0.38, height: 0, visible: true,
        });
      }
      if (i % 2 === 1) {
        addClassicalUrn(col, p.x, 7.12, p.z, 0.78);
      }
      // Classical wrought-iron bracket lanterns on alternate colonnade columns facing inward
      if (i === 2 || i === 5 || i === 8) {
        const ix = Math.sin(inwardYaw);
        const iz = Math.cos(inwardYaw);
        addWallSconce(col, lights, p.x + ix * 0.28, 3.35, p.z + iz * 0.28, inwardYaw, 0.86);
      }
    }

    // Monumental Carved Limestone Terminal Piers topped with Glowing Frosted-Crystal Palace Urn Lamps
    // anchoring BOTH ends of the NW & NE Curved Colonnades (strictly clear of all interior envelopes!)
    addColonnadeTerminalPier(
      col, uplightCol, lights, contactStatic,
      s * 24.65, -35.85, Math.atan2(-s * 24.65, 35.85), s > 0 ? 0.15 : 0.65, galleryStart(0),
    );
    addColonnadeTerminalPier(
      col, uplightCol, lights, contactStatic,
      s * 36.75, -12.60, Math.atan2(-s * 36.75, 12.60), s > 0 ? 0.40 : 0.90, galleryStart(colCount - 1),
    );

    for (let i = 0; i < colCount - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const midX = (a.x + b.x) * 0.5;
      const midZ = (a.z + b.z) * 0.5;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const segLen = Math.hypot(dx, dz) + 0.14;
      const yaw = Math.atan2(dx, dz);
      const inYaw = Math.atan2(-midX, -midZ);
      const inDir = [Math.sin(inYaw), 0, Math.cos(inYaw)];

      col.addBox('trim', midX, 0.13, midZ, 1.38, 0.26, segLen, yaw);
      col.addBox('limestone', midX, 6.00, midZ, 1.36, 0.68, segLen, yaw);
      col.addFriezeBox(midX, 5.94, midZ, 1.44, 0.32, segLen, yaw);
      col.addBox('trim', midX, 6.46, midZ, 1.66, 0.26, segLen + 0.08, yaw);
      col.addBox('snow', midX, 6.66, midZ, 1.72, 0.16, segLen + 0.10, yaw);
      col.addBox('trim', midX, 7.10, midZ, 0.30, 0.14, segLen, yaw);
      for (const f of [0.25, 0.50, 0.75]) {
        addBaroqueBaluster(col, mix(a.x, b.x, f), 6.58, mix(a.z, b.z, f), 0.48, 0.078);
      }
      const archR = segLen * 0.36;
      col.addTorus('trim', midX, 4.92, midZ, archR, 0.12, 6, 12, yaw + Math.PI * 0.5, 0, 0, Math.PI);
      // Sculpted Gilded Baroque Arch Keystones crowning every curved colonnade bay (courtyard + outer faces!)
      const archCrownY = 4.92 + archR - 0.04;
      addCarvedKeystone(col, midX + inDir[0] * 0.62, archCrownY, midZ + inDir[2] * 0.62, inYaw, 0.86, 0.24);
      addCarvedKeystone(col, midX - inDir[0] * 0.62, archCrownY, midZ - inDir[2] * 0.62, inYaw + Math.PI, 0.82, 0.20);
      col.addCyl('bronze', midX, 5.38, midZ, 0.022, 0.022, 0.58, 5);
      col.addSphere('warmGlow', midX, 4.98, midZ, 0.20, 0.24, 0.20, 8, 5);
      lights.push({ p: [midX, 4.98, midZ], c: PAL.gold, size: 0.30, ph: i / colCount });

      // Soft warm architectural under-arch bay wash facing the courtyard
      uplightCol.addCorniceWash(midX + inDir[0] * 0.68, 5.75, midZ + inDir[2] * 0.68, segLen * 0.84, 1.95, inYaw, [1.0, 0.76, 0.40], 0.44, i * 0.15, galleryStart(i + 0.5));

      // Festive dark-spruce Christmas swag & champagne-gold bow draped across every curved colonnade arch!
      addFestiveSwag(col, lights, [a.x + inDir[0] * 0.48, 5.66, a.z + inDir[2] * 0.48], [b.x + inDir[0] * 0.48, 5.66, b.z + inDir[2] * 0.48], {
        sag: 0.46, radius: 0.095, outDir: inDir, tuftCount: 8, bowEnds: false, bowCenter: true, bowScale: 0.46, bowHex: 0xdcb45c, seed: 500 + (s > 0 ? 50 : 0) + i * 7,
      });
    }

    const midPt = curve.getPoint(0.5);
    pools.push({ pos: [midPt.x - s * 2.2, 0, midPt.z + 1.8], k: 0.26, col: [1.0, 0.70, 0.38], always: true });
  }

  // ============================================================================================
  // E. SOUTHERN ROYAL FORECOURT BALUSTRADE & GILDED ENTRY GATE PIERS
  //    r = 27.0, angle ±29°..±66° from south (+Z) -> 26.2m wide completely open central southern vista!
  // ============================================================================================
  {
    const R = 27.0;
    const degStart = 29;
    const degEnd = 66;
    const segs = 6;
    for (const s of [-1, 1]) {
      const arcPts = [];
      for (let i = 0; i <= segs; i++) {
        const ang = THREE.MathUtils.degToRad(mix(degStart, degEnd, i / segs)) * s;
        arcPts.push(new THREE.Vector3(Math.sin(ang) * R, 0, Math.cos(ang) * R));
      }
      for (let i = 0; i < segs; i++) {
        const a = arcPts[i];
        const b = arcPts[i + 1];
        const mx = (a.x + b.x) * 0.5;
        const mz = (a.z + b.z) * 0.5;
        const len = Math.hypot(b.x - a.x, b.z - a.z) + 0.06;
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        col.addBox('trim', mx, 0.16, mz, 0.52, 0.32, len, yaw);
        col.addBox('trim', mx, 1.06, mz, 0.56, 0.16, len, yaw);
        col.addBox('snow', mx, 1.20, mz, 0.58, 0.14, len, yaw);
        col.addBox('bronze', mx, 0.65, mz, 0.08, 0.54, len - 0.12, yaw);
        col.addTorus('gold', mx, 0.66, mz, 0.22, 0.032, 5, 10, yaw + Math.PI * 0.5);
        for (const f of [0.20, 0.40, 0.60, 0.80]) {
          col.addCyl('trim', mix(a.x, b.x, f), 0.64, mix(a.z, b.z, f), 0.075, 0.095, 0.68, 7);
        }
      }
      for (const [idx, isGrand] of [[0, true], [3, false], [segs, true]]) {
        const p = arcPts[idx];
        const pyaw = Math.atan2(-p.x, -p.z);
        const h = isGrand ? 3.25 : 2.15;
        const w = isGrand ? 1.05 : 0.74;
        col.addBox('shadow', p.x, 0.24, p.z, w + 0.24, 0.48, w + 0.24, pyaw);
        col.addBox('limestone', p.x, h * 0.5, p.z, w, h, w, pyaw);
        col.addBox('trim', p.x, h + 0.12, p.z, w + 0.22, 0.24, w + 0.22, pyaw);
        col.addBox('gold', p.x, h - 0.26, p.z, w + 0.08, 0.16, w + 0.08, pyaw);
        col.addBox('snow', p.x, h + 0.30, p.z, w + 0.24, 0.14, w + 0.24, pyaw);
        if (isGrand) {
          col.addCyl('gold', p.x, h + 0.48, p.z, 0.18, 0.26, 0.24, 8);
          col.addSphere('warmGlow', p.x, h + 0.84, p.z, 0.28, 0.36, 0.28, 8, 6);
          col.addCyl('gold', p.x, h + 1.28, p.z, 0.03, 0.22, 0.26, 8);
          lights.push({ p: [p.x, h + 0.86, p.z], c: PAL.warm, size: 0.36 });
        } else {
          addClassicalUrn(col, p.x, h + 0.32, p.z, 0.85);
        }
        contactStatic.push({
          type: 'roundedBox', x: p.x, z: p.z, rx: w * 0.72, rz: w * 0.72, yaw: pyaw,
          strength: 0.56, softness: 0.36, height: 0, visible: true,
        });
      }
    }
  }

  // ============================================================================================
  // E2. 4 PAIRS OF SCULPTED CARVED LIMESTONE ROYAL URN PLANTERS FLANKING THE CEREMONIAL AVENUE
  //     Strictly clear of x in [-4.5, +4.5] tour corridor (centered at x = ±5.05, inner edge ±4.67)
  //     and >= 3.0m clear of Gifts Kiosk (-7.8,-16.5), Pyramid (8.8,-13.8), Bollards & Portico steps!
  // ============================================================================================
  {
    const avenueZ = [-15.2, -19.8, -24.4, -29.0];
    avenueZ.forEach((az, idx) => {
      for (const s of [-1, 1]) {
        // Face inward toward the ceremonial avenue (s < 0 faces +X, s > 0 faces -X)
        addCeremonialUrnPlanter(col, lights, contactStatic, s * 5.05, az, -s * Math.PI * 0.5, 720 + idx * 17 + (s > 0 ? 5 : 0));
      }
    });
  }

  // Merge all static palace geometries into <= 15 draw calls!
  col.mergeAll(group, mats, 'ImperialPalace');

  // Build single-draw-call merged architectural facade uplight wash shader mesh
  const uplightSys = uplightCol.buildMesh(group);

  // 1 subtle warm portico PointLight so Corinthian columns & marble steps glint warmly
  const porticoLight = new THREE.PointLight(0xffcb84, 5.2, 14.5, 1.8);
  porticoLight.position.set(0, 5.8, -33.6);
  group.add(porticoLight);

  // Merge all Palace exterior LED pearls into 1 draw call via ledSys
  ledSys.leds(lights, group, 26.0);

  // ============================================================================================
  // F. ANIMATED DOUBLE DOORS FOR ALL 3 ENTERABLE PALACE PORTALS
  // ============================================================================================
  const doors = {
    ballroom: buildAnimatedDoubleDoors(group, {
      x: 0, y: 0.03, z: -36.06, yaw: 0,
      openingWidth: 4.76, leafHeight: 4.35, swingOutSign: 1, style: 'ballroom', mats,
    }),
    conservatory: buildAnimatedDoubleDoors(group, {
      x: -30.04, y: 0.03, z: -2.0, yaw: Math.PI * 0.5,
      openingWidth: 4.16, leafHeight: 3.92, swingOutSign: 1, style: 'conservatory', mats,
    }),
    salon: buildAnimatedDoubleDoors(group, {
      x: 30.04, y: 0.03, z: -2.0, yaw: -Math.PI * 0.5,
      openingWidth: 4.16, leafHeight: 3.92, swingOutSign: 1, style: 'salon', mats,
    }),
  };

  // Only the solid building batches and hinged frames enter the moon depth pass.
  // Back faces keep fine cornices off their own PCF sample plane. The light owns normalBias.
  const solids = new Set([
    mats.limestone, mats.trim, mats.shadow, mats.gold, mats.gildedFrieze,
    mats.slateRoof, mats.snow, mats.bronze, mats.portalBronze, mats.doorOpaque,
    mats.garlandSpruce, mats.garlandRibbon,
  ]);
  group.traverse((mesh) => {
    const mat = mesh.material;
    if (!mesh.isMesh || !mat.isMeshStandardMaterial || mat.transparent || mat.opacity < 0.9) return;
    if (mat === mats.warmGlow) return;
    mesh.receiveShadow = true;
    if (solids.has(mat)) {
      mat.shadowSide = THREE.BackSide;
      mesh.castShadow = true;
    }
  });

  let activeRoom = null;
  let lastT = 0;
  let symphonyStart = -Infinity;

  function triggerSymphony(t = lastT) {
    symphonyStart = Number.isFinite(t) ? t : lastT;
  }

  function openDoor(roomId, t = lastT) {
    const d = doors[roomId];
    if (!d) return;
    d.holdUntil = Math.max(d.holdUntil, (Number.isFinite(t) ? t : lastT) + 4.8);
    d.targetFrac = 1;
  }

  function setActiveRoom(roomId) {
    activeRoom = roomId && doors[roomId] ? roomId : null;
  }

  // ============================================================================================
  // G. INDEPENDENT LIGHTWEIGHT ICE REFLECTION PROXIES (<= 5 draw calls, NEVER reparents!)
  // ============================================================================================
  const reflGroup = new THREE.Group();
  reflGroup.name = 'ImperialPalaceReflectionProxy';
  const rCol = createGeoCollector();

  const reflMats = {
    stone: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x2d272c) }),
    roof: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x0f1628) }),
    gold: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xd2a44c) }),
    snow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6e84ab) }),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.38, 1.02, 0.54) }),
  };

  // Main Palace silhouette + corner pavilions + portico + Mansard + Elevated 28.5m Baroque Dome
  rCol.addBox('stone', 0, 6.2, -44.0, 48.0, 12.4, 16.0);
  rCol.addBox('roof', 0, 14.3, -44.0, 35.0, 3.6, 14.5);
  rCol.addBox('snow', 0, 12.5, -35.8, 48.2, 0.32, 0.8);
  rCol.addBox('gold', 0, 10.2, -35.7, 48.2, 0.45, 0.4);
  for (const s of [-1, 1]) {
    rCol.addLathe('roof', s * 21.05, 12.8, -39.2, [[3.35, 0], [2.4, 2.9], [0.5, 4.7], [0, 5.0]], 8);
    rCol.addCyl('gold', s * 21.05, 18.4, -39.2, 0.14, 0.24, 1.5, 6);
    rCol.addPlane('glow', s * 21.05, 4.0, -35.3, 2.2, 4.0);
    rCol.addPlane('glow', s * 21.05, 8.8, -35.3, 2.2, 3.8);
    // Low-poly twin wing Royal Lantern Pavilion silhouette merged into existing reflection proxy (+0 calls!)
    const lx = s * 12.0;
    const lz = -40.4;
    rCol.addBox('stone', lx, 18.16, lz, 4.4, 3.25, 3.6);
    rCol.addPlane('glow', lx, 18.14, lz + 1.84, 1.72, 2.25);
    rCol.addLathe('roof', lx, 19.55, lz, [[2.15, 0], [1.62, 0.68], [0.62, 1.32], [0, 1.50]], 8);
    rCol.addCyl('gold', lx, 21.42, lz, 0.06, 0.22, 0.76, 6);
  }
  for (const cx of [-7.8, -5.6, -3.4, 3.4, 5.6, 7.8]) {
    rCol.addCyl('stone', cx, 4.2, -32.35, 0.34, 0.36, 8.4, 8);
  }
  rCol.addPlane('glow', 0, 2.8, -35.7, 4.6, 5.2);
  for (const wx of [-14, -10, -6, 6, 10, 14]) {
    rCol.addPlane('glow', wx, 5.2, -35.7, 2.35, 7.8);
  }
  // Elevated Central Baroque Dome + glowing drum + cupola spire matching y ≈ 28.5m!
  rCol.addCyl('stone', 0, 18.9, -43.6, 5.6, 5.7, 3.3, 16);
  rCol.addCyl('glow', 0, 18.7, -43.6, 5.75, 5.75, 1.9, 16, true);
  rCol.addLathe('roof', 0, 20.8, -43.6, [[5.65, 0], [4.5, 2.5], [1.45, 4.7], [0, 4.9]], 16);
  rCol.addCyl('glow', 0, 26.5, -43.6, 1.08, 1.12, 1.35, 10);
  rCol.addCyl('gold', 0, 27.95, -43.6, 0.08, 0.56, 1.55, 8);

  // West Crystal Orangerie (+ Soaring Octagonal Glass Cupola Dome) & East Royal Salon glowing reflection silhouettes
  rCol.addBox('stone', -37.5, 3.2, -2.0, 14.8, 6.2, 19.6);
  rCol.addPlane('glow', -29.9, 3.6, -2.0, 18.6, 4.8, Math.PI * 0.5);
  rCol.addCyl('roof', -37.5, 7.8, -2.0, 4.6, 7.2, 19.2, 10, false, 0, Math.PI * 0.5);
  rCol.addCyl('glow', -37.5, 10.8, -2.0, 3.45, 3.45, 1.8, 8);
  rCol.addLathe('roof', -37.5, 11.9, -2.0, [[3.4, 0], [2.4, 1.2], [0.9, 1.9], [0, 2.1]], 8);
  rCol.addCyl('gold', -37.5, 14.3, -2.0, 0.12, 0.72, 1.0, 8);

  rCol.addBox('stone', 37.5, 4.3, -2.0, 14.8, 8.6, 19.6);
  rCol.addBox('roof', 37.5, 10.4, -2.0, 13.0, 3.4, 18.4);
  rCol.addPlane('glow', 29.9, 3.8, -2.0, 18.2, 5.0, -Math.PI * 0.5);

  for (const { s, curve } of colonnadeCurves) {
    const pts = curve.getSpacedPoints(6);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      rCol.addBox('stone', (a.x + b.x) * 0.5, 6.0, (a.z + b.z) * 0.5, 1.3, 1.0, len, yaw);
      rCol.addSphere('glow', (a.x + b.x) * 0.5, 5.0, (a.z + b.z) * 0.5, 0.24, 0.28, 0.24, 6, 4);
    }
    // Terminal pier glowing urn lamp glints in ice reflection
    rCol.addSphere('glow', s * 24.65, 8.0, -35.85, 0.42, 0.52, 0.42, 6, 4);
    rCol.addSphere('glow', s * 36.75, 8.0, -12.60, 0.42, 0.52, 0.42, 6, 4);
  }
  rCol.mergeAll(reflGroup, reflMats, 'PalaceRefl'); // 5 draw calls <= 6!
  const reflectionProxies = [reflGroup];

  // ============================================================================================
  // H. PER-FRAME UPDATE & REFLECTION SYNC
  // ============================================================================================
  const baseGlowCol = new THREE.Color(0xffbe66);
  const baseClearGlowCol = new THREE.Color(0xffb454);
  const baseReflGlow = new THREE.Color(1.38, 1.02, 0.54);
  const tmpTint = new THREE.Color(1, 1, 1);
  let confessWaveVal = -1.0;

  function setConfessionWave(v) {
    const next = Number.isFinite(v) ? v : -1.0;
    confessWaveVal = next;
    windowLife.confessWave.value = next;
    uplightSys.uniforms.uConfessWave.value = next;
  }

  function update(t, dt, S, pixel, cur) {
    const safeT = Number.isFinite(t) ? t : 0;
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    lastT = safeT;

    const intro = S?.intro ?? I.full + 3;
    const running = smooth(I.village, I.village + 1.5, intro);
    const winGain = cur?.windowGain ?? 1.0;
    const wt = cur?.windowTint;
    if (wt) tmpTint.setRGB(wt[0], wt[1], wt[2]); else tmpTint.setRGB(1, 1, 1);

    // Only truly self-luminous elements glow (living windows, warm ground-floor glass, transom glass, clock, portico lamp).
    // Exterior limestone/trim/shadow/slate/snow stay free of flat self-lit emissive breathing.
    mats.warmGlow.emissive.copy(baseGlowCol).multiply(tmpTint);
    mats.warmGlow.emissiveIntensity = mix(0.60, 1.08, running) * winGain;
    mats.clearGlass.emissive.copy(baseClearGlowCol).multiply(tmpTint);
    const insideRoom = activeRoom !== null;
    mats.clearGlass.emissiveIntensity = insideRoom ? 0.12 : mix(0.32, 0.50, running) * mix(0.86, 1.12, winGain);
    mats.clearGlass.opacity = insideRoom ? 0.15 : 0.23;
    mats.transomGlass.emissiveIntensity = mix(0.16, 0.28, running) * mix(0.84, 1.08, winGain);
    mats.clock.emissiveIntensity = mix(0.56, 0.90, running) * winGain;
    porticoLight.intensity = mix(2.8, 6.8, running) * winGain;
    windowLife.winTime.value = safeT;

    // Drive shared analytic architectural uplights + symphony light wave & warm plaza bounce
    const elapsed = safeT - symphonyStart;
    const sympT = elapsed >= 0 && elapsed < 8 ? elapsed : -1;
    const upGain = mix(0.45, 1.45, running) * mix(0.80, 1.08, winGain);
    updateWinterSurface({
      upGain,
      upWave: sympT,
      upTint: tmpTint,
      bounce: mix(0.16, 0.42, running) * mix(0.82, 1.08, winGain),
    });

    // Update symphony-only & confession triple-crown dome rib, lantern & spire sleeves (0 idle fragment cost when resting!)
    windowLife.symphony.value = sympT;
    uplightSys.uniforms.uTime.value = safeT;
    uplightSys.uniforms.uGain.value = upGain;
    uplightSys.uniforms.uTint.value.copy(tmpTint);
    uplightSys.uniforms.uSymphony.value = sympT;
    uplightSys.uniforms.uLanternRoom.value = Math.max(0, 1.35 - mats.warmGlow.emissiveIntensity);

    // Smoothly animate all 3 palace double doors (open while activeRoom or within holdUntil window)
    for (const [id, d] of Object.entries(doors)) {
      const shouldOpen = activeRoom === id || safeT <= d.holdUntil;
      d.targetFrac = shouldOpen ? 1 : 0;
      d.openFrac = damp(d.openFrac, d.targetFrac, shouldOpen ? 4.2 : 2.6, safeDt);
      d.applyAngle(d.openFrac);
    }
  }

  function updateReflection(reflState) {
    const intro = reflState?.S?.intro ?? I.full + 3;
    const running = smooth(I.village, I.village + 1.5, intro);
    const winGain = reflState?.themeState?.windowGain ?? 1.0;
    const waveBoost = reflState?.waveBoost ?? 0;
    const wt = reflState?.themeState?.windowTint;
    if (wt) tmpTint.setRGB(wt[0], wt[1], wt[2]); else tmpTint.setRGB(1, 1, 1);
    const confLift = confessWaveVal >= 0 ? 0.18 * clamp(confessWaveVal, 0, 1) : 0;
    reflMats.glow.color.copy(baseReflGlow).multiply(tmpTint).multiplyScalar(mix(0.55, 1.0, running) * winGain + waveBoost * 0.25 + confLift);
  }

  return {
    group,
    pickables,
    pools,
    contactStatic,
    reflectionProxies,
    chimneyPositions,
    openDoor,
    setActiveRoom,
    setConfessionWave,
    triggerSymphony,
    update,
    updateReflection,
  };
}
