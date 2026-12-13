// Procedural 6-second Imperial Faberge Egg -> Crystal Winter Palace North-Wall Spectacle.
// Mounted under treasuryInterior.group; strictly hidden (0 draw calls) at rest and outdoors.
// Active peak budget: exactly 4 draw calls, 0 real-time lights, custom ShaderMaterial layers only.
// All vertex bounds strictly constrained inside x[-5.6, 5.6], y[-5.99, -1.84], z[-46.40, -39.5].
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, mulberry32, smooth } from './util.js';

const PI = Math.PI;
const TAU = 2 * PI;

// Strict subterranean vault interior envelope for frost-palace spectacle
const MIN_X = -5.56;
const MAX_X = 5.56;
const MIN_Y = -5.985;
const MAX_Y = -1.86;
const MIN_Z = -46.39;
const MAX_Z = -39.55;

// Natural soft-margin limits for frost vines so tips feather naturally well inside the wall (0 flat edge clipping)
const VINE_MIN_X = -5.42;
const VINE_MAX_X = 5.42;
const VINE_MIN_Y = -5.78;
const VINE_MAX_Y = -2.12;

const EGG_X = 0.0;
const EGG_Z = -42.60;
const FACADE_Z = -46.32;
const BRANCH_Z = -46.30;
const MANDALA_Y = -5.982;
const MANDALA_R = 2.65;

const CEREMONY_DUR = 6.0;

function clampX(x) { return clamp(x, MIN_X, MAX_X); }
function clampY(y) { return clamp(y, MIN_Y, MAX_Y); }
function clampZ(z) { return clamp(z, MIN_Z, MAX_Z); }

// ---------------------------------------------------------------------------
// Layer 1: North-Wall Organic Botanical Ice-Fern Frost Filigree (1 Draw Call)
// Graceful curving frost garlands, sweeping tapered ice-fern plumes, delicate
// curling botanical tendrils & 6-fold snow-blossom buds — strictly clear of all
// palace windows (inWindowZoneVerts === 0) and capped cleanly below y = -2.10!
// ---------------------------------------------------------------------------
function buildFrostBranches() {
  const rng = mulberry32(15047);
  const pos = [];
  const uv = [];
  const birth = [];
  const branchLvl = [];
  const tipFade = [];
  const seedAttr = [];

  // Strict top-edge cap (y <= -2.10 with ribbon half-width margin) & palace window exclusion guard
  const SAFE_TOP_Y = -2.105;
  const isInWindowZone = (x, y) => {
    const ax = Math.abs(x);
    // Main two-story arched window gallery & portico
    if (ax < 3.88 && y > -4.88 && y < -3.76) return true;
    // Twin gilded lantern pavilion beacon bays (x = +-2.18)
    if (Math.abs(ax - 2.18) < 0.45 && y >= -3.78 && y < -3.22) return true;
    // Flanking corner mansard tower dormer oculi (x = +-3.52)
    if (Math.abs(ax - 3.52) < 0.46 && y >= -3.78 && y < -3.32) return true;
    // Central dome drum clerestory & cupola lantern windows
    if (ax < 0.82 && y >= -3.78 && y < -2.92) return true;
    return false;
  };
  const isInsideSafeCanvas = (x, y) =>
    x >= VINE_MIN_X && x <= VINE_MAX_X && y >= VINE_MIN_Y && y <= SAFE_TOP_Y && !isInWindowZone(x, y);

  function pushRibbonSegment(x0, y0, z0, x1, y1, z1, w0, w1, b0, b1, lvl, tf0, tf1, seedVal, v0 = 0, v1 = 1) {
    const cx0 = clampX(x0), cy0 = Math.min(clampY(y0), SAFE_TOP_Y), cz0 = clampZ(z0);
    const cx1 = clampX(x1), cy1 = Math.min(clampY(y1), SAFE_TOP_Y), cz1 = clampZ(z1);
    const dx = cx1 - cx0;
    const dy = cy1 - cy0;
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) return false;
    const nx = -dy / len;
    const ny = dx / len;

    const ax = clampX(cx0 - nx * w0), ay = clampY(cy0 - ny * w0);
    const bx = clampX(cx0 + nx * w0), by = clampY(cy0 + ny * w0);
    const cx = clampX(cx1 + nx * w1), cy = clampY(cy1 + ny * w1);
    const dxp = clampX(cx1 - nx * w1), dyp = clampY(cy1 - ny * w1);

    // Guarantee zero corner vertices ever touch a palace window zone or clip flat against y = -2.10
    if (
      ay > SAFE_TOP_Y || by > SAFE_TOP_Y || cy > SAFE_TOP_Y || dyp > SAFE_TOP_Y ||
      isInWindowZone(ax, ay) || isInWindowZone(bx, by) ||
      isInWindowZone(cx, cy) || isInWindowZone(dxp, dyp)
    ) {
      return false;
    }

    // Triangle 1: a, b, c
    pos.push(ax, ay, cz0, bx, by, cz0, cx, cy, cz1);
    uv.push(0, v0, 1, v0, 1, v1);
    birth.push(b0, b0, b1);
    branchLvl.push(lvl, lvl, lvl);
    tipFade.push(tf0, tf0, tf1);
    seedAttr.push(seedVal, seedVal, seedVal);

    // Triangle 2: a, c, d
    pos.push(ax, ay, cz0, cx, cy, cz1, dxp, dyp, cz1);
    uv.push(0, v0, 1, v1, 0, v1);
    birth.push(b0, b1, b1);
    branchLvl.push(lvl, lvl, lvl);
    tipFade.push(tf0, tf1, tf1);
    seedAttr.push(seedVal, seedVal, seedVal);
    return true;
  }

  // Sweeping, progressively tapering organic ice-fern plume with silky curvature & delicate secondary pinnules
  function growOrganicPlume(
    ox, oy, oz, angle, totalLen, segs, startW, startBirth, birthSpan,
    depth, seedVal, curveRate, curlAccel = 0.35
  ) {
    let x = ox;
    let y = oy;
    let curAng = angle;
    const stepLen = totalLen / segs;

    for (let s = 0; s < segs; s++) {
      const f0 = s / segs;
      const f1 = (s + 1) / segs;
      const fm = (f0 + f1) * 0.5;
      // Organic botanical sweep: gently curving near base, gracefully curling toward airy tip
      curAng += (curveRate * (0.72 + curlAccel * fm * fm)) / segs + (rng() - 0.5) * 0.032;
      const nx = x + Math.cos(curAng) * stepLen;
      const ny = y + Math.sin(curAng) * stepLen;

      if (!isInsideSafeCanvas(nx, ny)) break;

      // Taper smoothly from slender stem to gossamer-thin needle tip (natural leaf silhouette)
      const taper0 = Math.pow(1.0 - 0.88 * f0, 1.25);
      const taper1 = Math.pow(1.0 - 0.88 * f1, 1.25);
      const swell0 = depth === 1 ? (0.86 + 0.24 * Math.sin(f0 * PI)) : 1.0;
      const swell1 = depth === 1 ? (0.86 + 0.24 * Math.sin(f1 * PI)) : 1.0;
      const w0 = startW * taper0 * swell0;
      const w1 = startW * taper1 * swell1;
      const b0 = clamp(startBirth + birthSpan * f0, 0.0, 0.97);
      const b1 = clamp(startBirth + birthSpan * f1, 0.0, 0.99);
      // Soft progressive mist-dissolve across the outer half of every frond
      const tf0 = smooth(0.0, 0.10, f0) * (1.0 - smooth(0.42, 1.0, f0));
      const tf1 = smooth(0.0, 0.10, f1) * (1.0 - smooth(0.42, 1.0, f1));
      const z0 = oz + 0.0025 * f0;
      const z1 = oz + 0.0025 * f1;

      if (!pushRibbonSegment(x, y, z0, nx, ny, z1, w0, w1, b0, b1, depth * 0.48, tf0, tf1, seedVal, f0, f1)) {
        break;
      }

      // Delicate acute-angle feathery frost pinnules (swept forward at 28-36 deg, never stiff 60 deg spikes!)
      if (depth === 1 && s >= 1 && s <= segs - 2) {
        const frondEnv = Math.sin(f1 * PI);
        const subLen = totalLen * (0.30 + 0.14 * frondEnv) * (1.0 - 0.45 * f1);
        const subW = Math.max(0.0045, w1 * 0.68);
        const subSpan = birthSpan * 0.34;
        const spread = 0.50 + 0.10 * (1.0 - f1); // ~28-34 deg swept feather angle
        const curveSign = curveRate >= 0 ? 1 : -1;
        // Staggered organic side bias (fuller on outer curve, airier on inner curve)
        growOrganicPlume(
          nx, ny, z1 + 0.001, curAng + spread * curveSign,
          subLen, 3, subW, b1, subSpan, 2, seedVal + 0.17 * s,
          0.22 * curveSign, 0.45
        );
        if (s % 2 === 1 || frondEnv > 0.65) {
          growOrganicPlume(
            nx, ny, z1 + 0.001, curAng - spread * 0.92 * curveSign,
            subLen * 0.78, 3, subW * 0.88, b1, subSpan, 2, seedVal + 0.41 * s,
            -0.18 * curveSign, 0.40
          );
        }
      }

      x = nx;
      y = ny;
    }
  }

  // Graceful tightening botanical frost volute / tendril curl at vine terminals
  function growFrostCurl(ox, oy, oz, startAng, arcLen, totalTurn, segs, startW, startBirth, birthSpan, seedVal) {
    let x = ox;
    let y = oy;
    let ang = startAng;
    let step = arcLen / segs;

    for (let s = 0; s < segs; s++) {
      const f0 = s / segs;
      const f1 = (s + 1) / segs;
      const turnWeight = 0.55 + 0.90 * f1;
      ang += (totalTurn / segs) * turnWeight;
      const curStep = step * (1.0 - 0.36 * f0);
      const nx = x + Math.cos(ang) * curStep;
      const ny = y + Math.sin(ang) * curStep;

      if (!isInsideSafeCanvas(nx, ny)) break;

      const w0 = startW * Math.pow(1.0 - 0.86 * f0, 1.35);
      const w1 = startW * Math.pow(1.0 - 0.86 * f1, 1.35);
      const b0 = clamp(startBirth + birthSpan * f0, 0.0, 0.97);
      const b1 = clamp(startBirth + birthSpan * f1, 0.0, 0.99);
      const tf0 = 1.0 - smooth(0.32, 1.0, f0);
      const tf1 = 1.0 - smooth(0.32, 1.0, f1);

      if (!pushRibbonSegment(x, y, oz + 0.001 * f0, nx, ny, oz + 0.001 * f1, w0, w1, b0, b1, 0.38, tf0, tf1, seedVal, f0, f1)) {
        break;
      }
      x = nx;
      y = ny;
    }
  }

  // Graceful curved Baroque frost vine with rhythmic organic plumes & delicate terminal scroll curl
  function growCurvedFrostVine(
    ctrlPts, steps, startW, startBirth, birthSpan, featherLen, featherSideMask,
    seedVal, curlSign = 1, mirrorSign = 1
  ) {
    const curve = new THREE.CatmullRomCurve3(ctrlPts.map(p => new THREE.Vector3(p[0], p[1], p[2])));
    const pts = curve.getPoints(steps);
    let lastPt = pts[0];
    let lastTang = 0;
    let lastB = startBirth;
    let lastW = startW * 0.4;

    for (let i = 0; i < steps; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      if (!isInsideSafeCanvas(p1.x, p1.y)) break;

      const f0 = i / steps;
      const f1 = (i + 1) / steps;
      // Silky tapered stem ribbon
      const w0 = startW * Math.pow(1.0 - 0.78 * f0, 1.15);
      const w1 = startW * Math.pow(1.0 - 0.78 * f1, 1.15);
      const b0 = clamp(startBirth + birthSpan * f0, 0.0, 0.96);
      const b1 = clamp(startBirth + birthSpan * f1, 0.0, 0.98);
      const tf0 = smooth(0.0, 0.08, f0) * (1.0 - smooth(0.64, 1.0, f0));
      const tf1 = smooth(0.0, 0.08, f1) * (1.0 - smooth(0.64, 1.0, f1));

      if (!pushRibbonSegment(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, w0, w1, b0, b1, 0.0, tf0, tf1, seedVal, f0, f1)) {
        break;
      }

      const tangAng = Math.atan2(p1.y - p0.y, p1.x - p0.x);
      lastPt = p1;
      lastTang = tangAng;
      lastB = b1;
      lastW = w1;

      // Natural botanical spacing cadence: alternating lush swept plumes + wispy interstitial fronds (never rigid comb spikes!)
      if (i >= 1 && i < steps - 1) {
        const macroEnv = Math.pow(Math.sin(f1 * PI), 0.76);
        const waveRhythm = 0.66 + 0.34 * Math.sin(f1 * PI * 2.6 + seedVal * 3.1);
        const tipDecay = 1.0 - 0.42 * smooth(0.55, 1.0, f1);
        const baseLen = featherLen * (0.36 + 0.78 * macroEnv * waveRhythm) * tipDecay;
        const fW = Math.max(0.0085, w1 * 0.92);
        const fSpan = birthSpan * 0.34;
        // Shallow graceful forward-sweeping departure angle (~24-35 deg)
        const departBase = 0.44 + 0.14 * Math.sin(f1 * PI * 2.0);
        const isMajor = (i % 2 === 1);
        const sA = fractSeed(seedVal + i * 0.173);
        const sB = fractSeed(seedVal + i * 0.291 + 0.41);

        // Positive normal side
        if (featherSideMask >= 0 && (isMajor || (i % 3 === 0))) {
          const lenA = baseLen * (isMajor ? 1.06 : 0.64);
          const segsA = isMajor ? 6 : 4;
          const curveA = (isMajor ? 0.52 : 0.34) * (1.0 + 0.25 * f1);
          growOrganicPlume(
            p1.x, p1.y, p1.z + 0.002, tangAng + departBase,
            lenA, segsA, fW * (isMajor ? 1.0 : 0.76), b1, fSpan, 1, sA, curveA, 0.48
          );
        }
        // Negative normal side (staggered cadence for organic botanical rhythm!)
        if (featherSideMask <= 0 && (!isMajor || (i % 3 === 1))) {
          const lenB = baseLen * (!isMajor ? 1.00 : 0.62);
          const segsB = !isMajor ? 6 : 4;
          const curveB = -(!isMajor ? 0.50 : 0.32) * (1.0 + 0.25 * f1);
          growOrganicPlume(
            p1.x, p1.y, p1.z + 0.002, tangAng - departBase,
            lenB, segsB, fW * (!isMajor ? 0.96 : 0.74), b1, fSpan, 1, sB, curveB, 0.48
          );
        }
      }
    }

    // Terminate the vine in a delicate tightening frost fiddlehead curl
    if (curlSign !== 0 && isInsideSafeCanvas(lastPt.x, lastPt.y)) {
      growFrostCurl(
        lastPt.x, lastPt.y, lastPt.z + 0.002, lastTang,
        featherLen * 0.82, curlSign * mirrorSign * 1.65, 9,
        Math.max(0.009, lastW * 1.05), lastB, birthSpan * 0.24, seedVal + 0.63
      );
    }
  }

  function fractSeed(v) { return v - Math.floor(v); }

  // Mirror any vine symmetrically across x = 0 for regal imperial symmetry
  function growMirroredVine(ctrlPts, steps, startW, startBirth, birthSpan, featherLen, featherSideMask = 0, curlSign = 1) {
    const seed = rng();
    growCurvedFrostVine(ctrlPts, steps, startW, startBirth, birthSpan, featherLen, featherSideMask, seed, curlSign, 1);
    const mirrored = ctrlPts.map(([x, y, z]) => [-x, y, z]);
    growCurvedFrostVine(mirrored, steps, startW, startBirth, birthSpan, featherLen, -featherSideMask, seed, curlSign, -1);
  }

  // 1. Central Arch Crown Halo: sweeping botanical frost garland arching gracefully above the central dome
  growMirroredVine([
    [0.10, -2.86, BRANCH_Z],
    [0.64, -2.50, BRANCH_Z + 0.004],
    [1.36, -2.36, BRANCH_Z + 0.006],
    [2.08, -2.48, BRANCH_Z + 0.006],
    [2.68, -2.82, BRANCH_Z + 0.004],
  ], 18, 0.025, 0.04, 0.44, 0.34, 0, -1);

  // Delicate upper vault scroll garland (strictly capped below y = -2.14, feathering softly into the upper frieze)
  growMirroredVine([
    [0.24, -2.68, BRANCH_Z + 0.002],
    [1.00, -2.28, BRANCH_Z + 0.005],
    [1.92, -2.23, BRANCH_Z + 0.005],
    [2.84, -2.42, BRANCH_Z + 0.004],
    [3.60, -2.76, BRANCH_Z + 0.002],
  ], 18, 0.021, 0.14, 0.50, 0.30, 0, 1);

  // 2. Twin Pilaster & Upper Wing Crown Frost Scrolls (framing above lantern pavilions & corner towers into outer alcove)
  growMirroredVine([
    [2.52, -3.04, -46.29],
    [2.94, -2.64, -46.285],
    [3.56, -2.54, -46.285],
    [4.20, -2.74, -46.285],
    [4.78, -3.16, -46.29],
    [5.18, -3.66, -46.29],
  ], 20, 0.024, 0.22, 0.52, 0.36, 0, -1);

  // 3. Outer Flanking Alcove Lush Botanical Frost Ferns (blooming out from corner towers over deep crimson velvet)
  growMirroredVine([
    [3.94, -4.52, -46.29],
    [4.38, -4.16, -46.286],
    [4.84, -3.84, -46.284],
    [5.20, -3.44, -46.286],
  ], 16, 0.024, 0.32, 0.48, 0.34, 0, 1);

  growMirroredVine([
    [3.96, -4.84, -46.29],
    [4.46, -4.74, -46.286],
    [4.94, -4.50, -46.284],
    [5.24, -4.16, -46.288],
  ], 14, 0.021, 0.38, 0.46, 0.29, 0, -1);

  // Gentle inward curling upper-side alcove frost plumes
  growMirroredVine([
    [3.98, -3.46, -46.29],
    [4.44, -3.14, -46.286],
    [4.92, -3.02, -46.286],
    [5.22, -3.20, -46.29],
  ], 14, 0.020, 0.40, 0.44, 0.26, 0, -1);

  // 4. Lower Terrace & Marble Dado Frost Skirt (gracefully bridging floor mandala to the palace terrace, strictly below plinth!)
  growMirroredVine([
    [1.36, -5.12, -46.29],
    [2.16, -5.26, -46.286],
    [3.12, -5.32, -46.286],
    [4.08, -5.24, -46.286],
    [4.92, -5.08, -46.29],
  ], 18, 0.022, 0.16, 0.54, 0.29, -1, 1);

  growMirroredVine([
    [2.48, -5.12, -46.288],
    [2.84, -5.38, -46.285],
    [3.44, -5.56, -46.285],
    [4.22, -5.54, -46.286],
    [4.84, -5.38, -46.288],
  ], 15, 0.019, 0.26, 0.50, 0.24, 0, -1);

  // Delicate 6-fold curved ice-blossom rosettes crowning the twin pilasters & crimson alcoves
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const ang = (k * TAU) / 6 + PI / 6;
      growOrganicPlume(s * 2.54, -2.86, -46.285, ang, 0.34, 5, 0.016, 0.26, 0.30, 1, fractSeed(0.11 + k * 0.17), 0.24 * s, 0.35);
      growOrganicPlume(s * 4.54, -3.72, -46.285, ang, 0.40, 5, 0.017, 0.44, 0.32, 1, fractSeed(0.37 + k * 0.17), -0.22 * s, 0.35);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aBirth', new THREE.Float32BufferAttribute(birth, 1));
  geo.setAttribute('aBranch', new THREE.Float32BufferAttribute(branchLvl, 1));
  geo.setAttribute('aTipFade', new THREE.Float32BufferAttribute(tipFade, 1));
  geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seedAttr, 1));

  const uniforms = {
    uAge: { value: 0 },
    uGrow: { value: 0 },
    uFade: { value: 0 },
    uTime: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute float aBirth;
      attribute float aBranch;
      attribute float aTipFade;
      attribute float aSeed;
      varying vec2 vUv;
      varying float vBirth;
      varying float vBranch;
      varying float vTipFade;
      varying float vSeed;
      void main() {
        vUv = uv;
        vBirth = aBirth;
        vBranch = aBranch;
        vTipFade = aTipFade;
        vSeed = aSeed;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uAge;
      uniform float uGrow;
      uniform float uFade;
      uniform float uTime;
      varying vec2 vUv;
      varying float vBirth;
      varying float vBranch;
      varying float vTipFade;
      varying float vSeed;
      void main() {
        float distEdge = abs(vUv.x * 2.0 - 1.0);
        // Gossamer crystalline leaf profile: silky translucent ice-vein core + feathery frost-mist edge
        float vein = exp(-distEdge * distEdge * 9.5);
        float mist = pow(1.0 - smoothstep(0.02, 1.0, distEdge), 1.65);
        float featherRib = 0.84 + 0.16 * sin(vUv.y * 26.0 - distEdge * 6.0 + vSeed * 21.0);

        // Crystallization growth mask & transient ice-cyan leading tip while growing
        float reveal = 1.0 - smoothstep(uGrow - 0.16, uGrow + 0.025, vBirth);
        float leadBand = exp(-pow((uGrow - vBirth) / 0.08, 2.0)) * smoothstep(0.01, 0.08, uGrow) * (1.0 - smoothstep(1.04, 1.18, uGrow));

        // Gentle sublimation dissolve from outer tips inward during closing phase
        float meltWave = smoothstep(0.0, 1.0, uFade * 1.35 - vBirth * 0.35);
        float sparkle = 0.82 + 0.18 * sin(uTime * 4.4 + vSeed * 41.0 + vBirth * 18.0);
        float glint = pow(max(0.0, sin(uTime * 3.5 + vSeed * 73.0 + vUv.y * 12.0)), 8.0);

        // Translucent ethereal glacial cyan & frosted sapphire mist palette (dreamy ice filigree, never hard white wire)
        vec3 deepIceCyan = vec3(0.14, 0.54, 1.24);
        vec3 frostAzure = vec3(0.46, 1.12, 1.72);
        vec3 frontIce = vec3(1.08, 1.60, 1.98);
        vec3 col = mix(deepIceCyan, frostAzure, clamp(vein * 0.72 + glint * 0.38, 0.0, 1.0));
        col = mix(col, frontIce, clamp(leadBand * 0.82 + glint * vein * 0.24, 0.0, 1.0));

        float softTip = smoothstep(0.0, 1.0, vTipFade);
        float weightBoost = mix(0.88, 0.56, clamp(vBranch, 0.0, 1.0));
        float alpha = reveal * meltWave * softTip * (mist * 0.28 + vein * 0.30 + leadBand * 0.34) * featherRib * sparkle * weightBoost;
        alpha = clamp(alpha, 0.0, 0.54);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.96)), alpha);
      }`,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'FrostBranches';
  mesh.renderOrder = 2;
  return { mesh, uniforms };
}

// ---------------------------------------------------------------------------
// Layer 2: 8.0m Crystal Winter Palace Bas-Relief Silhouette (1 Draw Call)
// Translucent sapphire-blue carved ice crystal silhouette:
// Central Baroque Dome + 6-Column Portico + Twin Gilded Lantern Pavilions +
// Corner Mansard Towers + Continuous Arched Window Arcades
// ---------------------------------------------------------------------------
function buildCrystalPalaceFacade() {
  const pieces = [];
  const baseZ = FACADE_Z; // -46.32
  const terraceY = -5.06; // sits cleanly above North wall marble dado (-5.04)

  // accent: 0.0-0.25 = ultra-sheer deep ice-sapphire wall veil (preserves dark backdrop for golden windows!),
  //         0.45-0.78 = crisp carved sapphire-crystal columns, archivolts, pediment & mansard roofs,
  //         0.85-1.00 = champagne-gold-kissed ice (central dome ribs, twin gilded lantern pavilions, spires)
  function pushGeo(rawGeo, x, y, z, accent = 0.0, rx = 0, ry = 0, rz = 0) {
    const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo;
    if (g !== rawGeo) rawGeo.dispose();

    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    if (x || y || z) g.translate(x, y, z);

    // Enforce strict vault bounds on every vertex
    const pAttr = g.attributes.position;
    const count = pAttr.count;
    const revealArr = new Float32Array(count);
    const accentArr = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const vx = clampX(pAttr.getX(i));
      const vy = clampY(pAttr.getY(i));
      const vz = clampZ(pAttr.getZ(i));
      pAttr.setXYZ(i, vx, vy, vz);
      const radial = clamp(Math.abs(vx) / 4.15, 0, 1);
      const vertical = clamp((vy - terraceY) / 2.45, 0, 1);
      revealArr[i] = clamp(radial * 0.72 + vertical * 0.28, 0, 1);
      accentArr[i] = accent;
    }

    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    g.setAttribute('aReveal', new THREE.BufferAttribute(revealArr, 1));
    g.setAttribute('aAccent', new THREE.BufferAttribute(accentArr, 1));
    pieces.push(g);
  }

  const box = (x, y, z, w, h, d, acc = 0.0, rx = 0, ry = 0, rz = 0) =>
    pushGeo(new THREE.BoxGeometry(w, h, d), x, y, z, acc, rx, ry, rz);
  const cyl = (x, y, z, rt, rb, h, seg = 10, acc = 0.55, rx = 0, ry = 0, rz = 0) =>
    pushGeo(new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, acc, rx, ry, rz);
  const arch = (x, y, z, rxScale, ryScale, tube, acc = 0.62) => {
    const g = new THREE.TorusGeometry(1, tube, 5, 12, PI);
    g.scale(rxScale, ryScale, 0.030);
    pushGeo(g, x, y, z, acc);
  };

  // 1. Grand Stepped Crystal Palace Terrace Plinth (x in [-4.00, 4.00], y in [-5.06, -4.86])
  box(0, -5.01, baseZ, 8.00, 0.10, 0.052, 0.16);
  box(0, -4.92, baseZ + 0.012, 7.82, 0.065, 0.056, 0.42);
  box(0, -4.87, baseZ + 0.024, 7.88, 0.024, 0.036, 0.88);
  box(0, -4.98, baseZ + 0.036, 1.96, 0.13, 0.036, 0.46);

  // 2. Sheer Sapphire-Ice Corps-de-Logis & Connecting Gallery Wings (low-alpha backdrop + crisp cornice lines!)
  box(0, -4.31, baseZ - 0.014, 7.64, 1.08, 0.024, 0.02);
  // Crisp horizontal mid-story stringcourse & upper entablature frieze across entire 8.0m facade
  box(0, -4.32, baseZ + 0.022, 7.84, 0.038, 0.038, 0.64);
  box(0, -3.78, baseZ + 0.026, 7.92, 0.064, 0.046, 0.58);
  box(0, -3.72, baseZ + 0.034, 8.00, 0.028, 0.044, 0.94); // gilded roofline cornice
  box(0, -3.65, baseZ + 0.024, 7.52, 0.020, 0.020, 0.72); // crystalline roof balustrade rail

  // 3. Central Hexastyle (6-Column) Imperial Portico & Carved Baroque Pediment (x in [-1.24, 1.24])
  box(0, -4.31, baseZ + 0.004, 2.48, 1.08, 0.028, 0.08);
  const porticoCols = [-1.04, -0.62, -0.20, 0.20, 0.62, 1.04];
  for (const cx of porticoCols) {
    cyl(cx, -4.32, baseZ + 0.044, 0.034, 0.040, 1.02, 10, 0.68);
    box(cx, -4.83, baseZ + 0.046, 0.098, 0.050, 0.062, 0.72);
    box(cx, -3.81, baseZ + 0.048, 0.108, 0.050, 0.064, 0.96);
  }
  box(0, -3.73, baseZ + 0.042, 2.52, 0.072, 0.056, 0.74);
  const pedShape = new THREE.Shape();
  pedShape.moveTo(-1.30, 0);
  pedShape.lineTo(1.30, 0);
  pedShape.lineTo(0, 0.30);
  pedShape.closePath();
  const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 0.038, bevelEnabled: false });
  pushGeo(pedGeo, 0, -3.69, baseZ + 0.016, 0.24);
  for (const s of [-1, 1]) {
    box(s * 0.65, -3.54, baseZ + 0.054, 1.36, 0.030, 0.034, 0.98, 0, 0, -s * 0.227);
  }
  const pedSeal = new THREE.TorusGeometry(0.085, 0.014, 5, 14);
  pedSeal.scale(1, 1, 0.45);
  pushGeo(pedSeal, 0, -3.58, baseZ + 0.064, 0.98);

  // 4. Elevated Grand Central Imperial Baroque Dome, Colonnaded Drum, Lantern & Needle Spire (y = -3.50..-2.62)
  const domeLift = 0.14;
  const drumGeo = new THREE.CylinderGeometry(0.76, 0.80, 0.34, 16, 1, false, -PI * 0.5, PI);
  drumGeo.scale(1.0, 1.0, 0.09);
  pushGeo(drumGeo, 0, -3.38 + domeLift, baseZ + 0.010, 0.16);
  box(0, -3.21 + domeLift, baseZ + 0.046, 1.62, 0.040, 0.050, 0.90);
  for (let i = 0; i < 7; i++) {
    const a = -PI * 0.44 + (i / 6) * (PI * 0.88);
    box(Math.sin(a) * 0.77, -3.38 + domeLift, baseZ + 0.018 + Math.cos(a) * 0.062, 0.030, 0.30, 0.032, 0.74);
  }
  const domePts = [
    new THREE.Vector2(0.76, 0.00),
    new THREE.Vector2(0.74, 0.07),
    new THREE.Vector2(0.65, 0.16),
    new THREE.Vector2(0.46, 0.24),
    new THREE.Vector2(0.24, 0.30),
    new THREE.Vector2(0.14, 0.32),
  ];
  const domeGeo = new THREE.LatheGeometry(domePts, 18, -PI * 0.5, PI);
  domeGeo.scale(1.0, 1.0, 0.10);
  pushGeo(domeGeo, 0, -3.19 + domeLift, baseZ + 0.010, 0.26);
  for (let i = 0; i < 7; i++) {
    const a = -PI * 0.42 + (i / 6) * (PI * 0.84);
    const ribPts = domePts.map(p => new THREE.Vector3(
      Math.sin(a) * p.x,
      -3.19 + domeLift + p.y,
      baseZ + 0.022 + Math.cos(a) * p.x * 0.098
    ));
    const ribCurve = new THREE.CatmullRomCurve3(ribPts);
    pushGeo(new THREE.TubeGeometry(ribCurve, 8, 0.014, 5, false), 0, 0, 0, 1.0);
  }
  cyl(0, -2.84 + domeLift, baseZ + 0.034, 0.11, 0.13, 0.10, 10, 0.90);
  pushGeo(new THREE.ConeGeometry(0.135, 0.075, 10), 0, -2.76 + domeLift, baseZ + 0.034, 0.96);
  pushGeo(new THREE.ConeGeometry(0.020, 0.12, 8), 0, -2.70 + domeLift, baseZ + 0.034, 1.0);

  // 5. Twin Gilded Lantern Pavilions (全新双翼鎏金灯亭) at x = +/-2.18 (y = -4.86..-3.08)
  for (const s of [-1, 1]) {
    const lx = s * 2.18;
    box(lx, -4.31, baseZ + 0.008, 0.86, 1.10, 0.030, 0.09);
    for (const dx of [-0.39, -0.15, 0.15, 0.39]) {
      cyl(lx + dx, -4.31, baseZ + 0.042, 0.024, 0.028, 1.04, 8, 0.72);
    }
    box(lx, -3.74, baseZ + 0.040, 0.94, 0.056, 0.054, 0.98);
    // Open-ribbed gilded lantern chamber (sheer inner chamber so golden lantern beacons blaze cleanly!)
    box(lx, -3.53, baseZ + 0.006, 0.68, 0.34, 0.022, 0.12);
    for (const dx of [-0.32, -0.11, 0.11, 0.32]) {
      cyl(lx + dx, -3.53, baseZ + 0.044, 0.018, 0.020, 0.34, 8, 0.98);
    }
    arch(lx, -3.44, baseZ + 0.046, 0.10, 0.08, 0.011, 1.0);
    arch(lx - 0.215, -3.45, baseZ + 0.044, 0.085, 0.068, 0.010, 0.96);
    arch(lx + 0.215, -3.45, baseZ + 0.044, 0.085, 0.068, 0.010, 0.96);
    box(lx, -3.35, baseZ + 0.042, 0.78, 0.036, 0.050, 1.0);
    const lanternRoofPts = [
      new THREE.Vector2(0.36, 0.00),
      new THREE.Vector2(0.31, 0.07),
      new THREE.Vector2(0.18, 0.15),
      new THREE.Vector2(0.07, 0.19),
    ];
    const lRoof = new THREE.LatheGeometry(lanternRoofPts, 10, -PI * 0.5, PI);
    lRoof.scale(1.0, 1.0, 0.14);
    pushGeo(lRoof, lx, -3.33, baseZ + 0.016, 0.96);
    pushGeo(new THREE.OctahedronGeometry(0.036, 0), lx, -3.15, baseZ + 0.038, 1.0);
    pushGeo(new THREE.ConeGeometry(0.016, 0.09, 6), lx, -3.10, baseZ + 0.038, 1.0);
  }

  // 6. Flanking Corner Mansard Towers (两侧角楼) at x = +/-3.52 (y = -4.86..-3.28)
  for (const s of [-1, 1]) {
    const tx = s * 3.52;
    box(tx, -4.31, baseZ + 0.008, 0.94, 1.10, 0.030, 0.08);
    for (const dx of [-0.43, 0.43]) {
      box(tx + dx, -4.31, baseZ + 0.038, 0.058, 1.08, 0.040, 0.66);
    }
    box(tx, -3.74, baseZ + 0.038, 1.02, 0.056, 0.052, 0.76);
    const towerRoofPts = [
      new THREE.Vector2(0.47, 0.00),
      new THREE.Vector2(0.42, 0.12),
      new THREE.Vector2(0.28, 0.22),
      new THREE.Vector2(0.14, 0.28),
    ];
    const tRoof = new THREE.LatheGeometry(towerRoofPts, 10, -PI * 0.5, PI);
    tRoof.scale(1.0, 1.0, 0.13);
    pushGeo(tRoof, tx, -3.71, baseZ + 0.016, 0.34);
    for (const rs of [-1, 1]) {
      box(tx + rs * 0.26, -3.57, baseZ + 0.046, 0.022, 0.30, 0.024, 0.94, 0, 0, rs * 0.48);
    }
    box(tx, -3.43, baseZ + 0.036, 0.34, 0.030, 0.036, 0.96);
    pushGeo(new THREE.ConeGeometry(0.018, 0.11, 6), tx, -3.35, baseZ + 0.036, 1.0);
  }

  // 7. Continuous Carved Arched Window Frame Archivolts across all facade bays
  const bayXs = [
    -0.83, -0.41, 0.0, 0.41, 0.83,
    -1.66, -1.44, 1.44, 1.66,
    -2.36, -2.18, -2.00, 2.00, 2.18, 2.36,
    -2.96, -2.74, 2.74, 2.96,
    -3.74, -3.52, -3.30, 3.30, 3.52, 3.74,
  ];
  for (const bx of bayXs) {
    const isPortico = Math.abs(bx) < 1.0;
    const rw = isPortico ? 0.115 : 0.072;
    const rh = isPortico ? 0.088 : 0.062;
    arch(bx, -3.97, baseZ + 0.040, rw, rh, 0.010, isPortico ? 0.78 : 0.64);
    arch(bx, -4.49, baseZ + 0.040, rw * 0.94, rh * 0.90, 0.009, 0.60);
  }

  const mergedGeo = mergeGeometries(pieces, false);
  for (const p of pieces) p.dispose();

  const uniforms = {
    uReveal: { value: 0 },
    uFade: { value: 0 },
    uTime: { value: 0 },
    uWindowGlow: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    vertexShader: `
      attribute float aReveal;
      attribute float aAccent;
      varying vec3 vViewN;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      varying float vReveal;
      varying float vAccent;
      void main() {
        vReveal = aReveal;
        vAccent = aAccent;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewN = normalMatrix * normal;
        vViewDir = -mvPos.xyz;
        vWorldPos = position;
        gl_Position = projectionMatrix * mvPos;
      }`,
    fragmentShader: `
      uniform float uReveal;
      uniform float uFade;
      uniform float uTime;
      uniform float uWindowGlow;
      varying vec3 vViewN;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      varying float vReveal;
      varying float vAccent;
      void main() {
        vec3 n = normalize(vViewN + vec3(0.0, 0.0, 0.0001));
        vec3 v = normalize(vViewDir + vec3(0.0, 0.0, 0.0001));
        float ndv = clamp(abs(dot(n, v)), 0.0, 1.0);
        float rim = pow(1.0 - ndv, 2.35);

        float keyL = clamp(dot(n, normalize(vec3(0.16, 0.56, 0.82))), 0.0, 1.0);
        float spec = pow(max(0.0, dot(reflect(-normalize(vec3(0.0, 0.35, 0.94)), n), v)), 12.0);

        float appear = 1.0 - smoothstep(uReveal - 0.16, uReveal + 0.02, vReveal);
        float edgeWave = exp(-pow((uReveal - vReveal) / 0.09, 2.0)) * smoothstep(0.02, 0.12, uReveal) * (1.0 - smoothstep(1.06, 1.20, uReveal));
        float melt = smoothstep(0.0, 1.0, uFade * 1.25 - vReveal * 0.25);

        // Deep royal translucent sapphire-ice crystal body + crisp cyan-blue architectural outlines + warm champagne-gold lantern/dome ribs
        vec3 deepSapphireIce = vec3(0.09, 0.42, 1.18);
        vec3 carvedIceBlue = vec3(0.32, 0.88, 1.62);
        vec3 giltTrim = vec3(1.62, 1.18, 0.46);

        float trimWeight = smoothstep(0.14, 0.72, vAccent);
        vec3 baseCol = mix(deepSapphireIce, carvedIceBlue, trimWeight);
        float goldMix = smoothstep(0.80, 1.0, vAccent);
        baseCol = mix(baseCol, giltTrim, goldMix * (0.68 + 0.30 * uWindowGlow));

        // Delicate warm champagne-gold micro-shimmer along Central Dome ribs & Twin Gilded Lantern Pavilions,
        // softly bridging the sapphire crystal sculpture and honey-amber miniature windows like hand-gilded glass
        float crownFocus = max(
          (1.0 - smoothstep(0.76, 1.44, abs(vWorldPos.x))) * smoothstep(-3.78, -3.40, vWorldPos.y),
          (1.0 - smoothstep(0.30, 0.64, abs(abs(vWorldPos.x) - 2.18))) * smoothstep(-3.82, -3.48, vWorldPos.y)
        );
        float giltTremor = 0.5 + 0.5 * sin(uTime * 3.4 + vWorldPos.x * 5.8 + vWorldPos.y * 7.4);
        float giltSpark = pow(max(0.0, sin(uTime * 4.7 - vWorldPos.x * 9.2 + vWorldPos.y * 11.4)), 7.0);
        float giltEdge = goldMix * (0.36 + 0.64 * crownFocus) * (0.44 + 0.56 * rim + 0.44 * spec);
        vec3 champagneMicro = vec3(1.88, 1.46, 0.76) * giltEdge * (0.14 + 0.15 * giltTremor + 0.28 * giltSpark) * (0.44 + 0.56 * uWindowGlow);
        vec3 candleBevel = vec3(1.42, 1.04, 0.48) * rim * trimWeight * (1.0 - goldMix) * uWindowGlow * 0.16;

        float shimmer = 0.91 + 0.09 * sin(uTime * 2.6 + vWorldPos.x * 2.0 - vWorldPos.y * 2.8);
        vec3 col = baseCol * (0.42 + 0.46 * keyL + 0.72 * rim + 0.38 * spec) * shimmer + champagneMicro + candleBevel;
        col += vec3(0.65, 1.32, 1.92) * edgeWave * 0.48;

        // Ultra-sheer wall plate (alpha ~0.05) vs crisp glowing columns, arches, dome ribs & twin gilded lantern pavilions!
        float plateAlpha = mix(0.045, 0.38, trimWeight);
        float goldAlphaBoost = goldMix * (0.14 + 0.05 * crownFocus * (0.5 + 0.5 * giltTremor));
        float alpha = appear * melt * (plateAlpha * (0.42 + 0.58 * keyL) + goldAlphaBoost + rim * 0.36 + spec * 0.18 + edgeWave * 0.26);
        alpha = clamp(alpha, 0.0, 0.64);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.88)), alpha);
      }`,
  });

  const mesh = new THREE.Mesh(mergedGeo, mat);
  mesh.name = 'CrystalPalaceFacade';
  mesh.renderOrder = 3;
  return { mesh, uniforms };
}

// ---------------------------------------------------------------------------
// Layer 3: Miniature Warm-Gold Palace Arched Windows Array (1 Draw Call)
// Uses NormalBlending so saturated royal candle-amber replaces the blue ice
// behind each pane cleanly — rich sapphire-ice vs molten-gold jewel contrast!
// Ignites sequentially from central dome -> twin gilded lantern pavilions ->
// corner towers across music-box climax t = 2.10s - 3.20s (HDR <= 2.1)
// ---------------------------------------------------------------------------
function buildCrystalPalaceWindows() {
  const rng = mulberry32(14083);
  const pos = [];
  const uv = [];
  const phaseAttr = [];
  const kindAttr = [];

  const winZ = FACADE_Z + 0.044; // -46.276, cleanly proud of sheer facade wall
  const domeLift = 0.14;

  function pushWindow(cx, cy, w, h, kind = 0.0) {
    const x0 = clampX(cx - w * 0.5);
    const x1 = clampX(cx + w * 0.5);
    const y0 = clampY(cy - h * 0.5);
    const y1 = clampY(cy + h * 0.5);
    const z = clampZ(winZ + (kind > 0.5 ? 0.008 : 0.0));

    const distX = clamp(Math.abs(cx) / 3.85, 0, 1);
    const domeBonus = cy > -3.65 && Math.abs(cx) < 0.85 ? -0.10 : 0.0;
    const tierDelay = cy < -4.25 ? 0.05 : 0.0;
    const ph = clamp(distX * 0.84 + domeBonus + tierDelay + (rng() - 0.5) * 0.05, 0.0, 0.94);

    pos.push(
      x0, y0, z,  x1, y0, z,  x1, y1, z,
      x0, y0, z,  x1, y1, z,  x0, y1, z
    );
    uv.push(
      0, 0,  1, 0,  1, 1,
      0, 0,  1, 1,  0, 1
    );
    for (let k = 0; k < 6; k++) {
      phaseAttr.push(ph);
      kindAttr.push(kind);
    }
  }

  // 1. Central Dome Drum Clerestory Windows (ignite first right at t = 2.10s!)
  for (const dx of [-0.52, -0.26, 0.0, 0.26, 0.52]) {
    pushWindow(dx, -3.38 + domeLift, 0.13, 0.22, 1.0);
  }
  pushWindow(0.0, -2.84 + domeLift, 0.13, 0.09, 1.0);

  // 2. Central 6-Column Portico Tall Arched Windows (2 tiers x 5 bays)
  for (const bx of [-0.83, -0.41, 0.0, 0.41, 0.83]) {
    pushWindow(bx, -4.05, 0.18, 0.30, 0.45);
    pushWindow(bx, -4.57, 0.17, 0.28, 0.30);
  }

  // 3. Inner Gallery Wing Arched Windows (2 tiers x 4 bays)
  for (const s of [-1, 1]) {
    for (const wx of [1.44, 1.66]) {
      pushWindow(s * wx, -4.05, 0.125, 0.24, 0.10);
      pushWindow(s * wx, -4.57, 0.120, 0.23, 0.05);
    }
  }

  // 4. Twin Gilded Lantern Pavilions: tall glowing lantern-chamber beacons + 2 lower tiers
  for (const s of [-1, 1]) {
    const lx = s * 2.18;
    pushWindow(lx, -3.52, 0.17, 0.25, 1.0);
    pushWindow(lx - 0.215, -3.53, 0.13, 0.22, 0.92);
    pushWindow(lx + 0.215, -3.53, 0.13, 0.22, 0.92);
    for (const dx of [-0.18, 0.0, 0.18]) {
      pushWindow(lx + dx, -4.05, 0.115, 0.24, 0.40);
      pushWindow(lx + dx, -4.57, 0.110, 0.22, 0.25);
    }
  }

  // 5. Outer Gallery Wing Arched Windows (2 tiers x 4 bays)
  for (const s of [-1, 1]) {
    for (const wx of [2.74, 2.96]) {
      pushWindow(s * wx, -4.05, 0.125, 0.24, 0.10);
      pushWindow(s * wx, -4.57, 0.120, 0.23, 0.05);
    }
  }

  // 6. Corner Mansard Tower Arched Windows (2 tiers x 6 bays + twin roof dormer oculi)
  for (const s of [-1, 1]) {
    const tx = s * 3.52;
    pushWindow(tx, -3.57, 0.14, 0.14, 0.82);
    for (const dx of [-0.22, 0.0, 0.22]) {
      pushWindow(tx + dx, -4.05, 0.125, 0.24, 0.20);
      pushWindow(tx + dx, -4.57, 0.120, 0.22, 0.15);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phaseAttr, 1));
  geo.setAttribute('aKind', new THREE.Float32BufferAttribute(kindAttr, 1));

  const uniforms = {
    uLitWave: { value: 0 },
    uFade: { value: 0 },
    uTime: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute float aPhase;
      attribute float aKind;
      varying vec2 vUv;
      varying float vPhase;
      varying float vKind;
      void main() {
        vUv = uv;
        vPhase = aPhase;
        vKind = aKind;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uLitWave;
      uniform float uFade;
      uniform float uTime;
      varying vec2 vUv;
      varying float vPhase;
      varying float vKind;
      void main() {
        // Arched Baroque window silhouette with warm gilded-bronze muntin bars
        vec2 p = vec2(vUv.x * 2.0 - 1.0, vUv.y);
        float rectMask = (1.0 - smoothstep(0.70, 0.90, abs(p.x))) * smoothstep(0.04, 0.14, p.y);
        float archDist = length(vec2(p.x / 0.82, max(0.0, p.y - 0.60) / 0.36));
        float archMask = p.y < 0.60 ? rectMask : (1.0 - smoothstep(0.84, 1.02, archDist));

        // Classical leaded window muntin crossbars
        float vBar = 1.0 - 0.54 * exp(-pow(p.x / 0.085, 2.0));
        float hBar = 1.0 - 0.50 * exp(-pow((p.y - 0.46) / 0.055, 2.0));
        float mullions = clamp(vBar * hBar, 0.34, 1.0);

        // Sequential ignition across t = 2.10s -> 3.20s
        float lit = smoothstep(vPhase - 0.05, vPhase + 0.14, uLitWave);
        float ignitePop = exp(-pow((uLitWave - vPhase) / 0.11, 2.0)) * smoothstep(0.0, 0.06, uLitWave);
        float flicker = 0.93 + 0.07 * sin(uTime * 5.8 + vPhase * 37.0);

        // Saturated royal candle-amber -> honey-champagne gold (low blue channel prevents ACES whiteout!)
        float core = exp(-dot(vec2(p.x * 0.95, (p.y - 0.44) * 1.15), vec2(p.x * 0.95, (p.y - 0.44) * 1.15)) * 2.2);
        vec3 deepAmber = vec3(1.32, 0.62, 0.08);
        vec3 royalGold = vec3(1.94, 1.18, 0.24);
        vec3 champagneCore = vec3(2.06, 1.52, 0.52);

        vec3 paneCol = mix(deepAmber, royalGold, clamp(core * 0.82 + vKind * 0.28, 0.0, 1.0));
        paneCol = mix(paneCol, champagneCore, clamp(core * core * 0.55 + ignitePop * 0.35 + vKind * 0.16, 0.0, 0.85));
        paneCol *= mix(0.46, 1.0, mullions);

        // Soft warm amber outer halo framing the arch sill
        float outerHalo = exp(-dot(vec2(p.x * 1.12, (p.y - 0.48) * 1.35), vec2(p.x * 1.12, (p.y - 0.48) * 1.35)) * 2.8) * 0.28;
        vec3 finalCol = mix(deepAmber, paneCol, clamp(archMask * 1.15, 0.0, 1.0)) * flicker;

        float alpha = lit * uFade * clamp(archMask * 0.94 + outerHalo, 0.0, 0.96);
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(clamp(finalCol, vec3(0.0), vec3(2.08)), alpha);
      }`,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'CrystalPalaceWindows';
  mesh.renderOrder = 4;
  return { mesh, uniforms };
}

// ---------------------------------------------------------------------------
// Layer 4: Floor Radial Snowflake Frost Mandala (1 Draw Call)
// High-precision procedural CanvasTexture (with procedural DataTexture fallback)
// ---------------------------------------------------------------------------
function makeFloorMandalaTexture() {
  const size = 512;
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas')
    : typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(size, size) : null;
  if (canvas) {
    canvas.width = size;
    canvas.height = size;
  }
  const ctx = canvas?.getContext('2d');
  if (ctx) {
    const cx = size * 0.5;
    const cy = size * 0.5;
    const R = size * 0.47;
    ctx.clearRect(0, 0, size, size);

    const bg = ctx.createRadialGradient(cx, cy, R * 0.36, cx, cy, R);
    bg.addColorStop(0.0, 'rgba(70, 160, 255, 0.0)');
    bg.addColorStop(0.22, 'rgba(110, 198, 255, 0.20)');
    bg.addColorStop(0.65, 'rgba(92, 182, 255, 0.13)');
    bg.addColorStop(1.0, 'rgba(65, 150, 255, 0.0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    const rings = [
      [0.44, 3.0, 'rgba(204, 238, 255, 0.82)'],
      [0.49, 1.5, 'rgba(255, 212, 126, 0.66)'],
      [0.64, 2.4, 'rgba(148, 216, 255, 0.72)'],
      [0.78, 1.8, 'rgba(255, 218, 138, 0.62)'],
      [0.92, 2.2, 'rgba(168, 224, 255, 0.68)'],
    ];
    for (const [rf, lw, col] of rings) {
      ctx.beginPath();
      ctx.arc(cx, cy, R * rf, 0, TAU);
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 16; i++) {
      const ang = (i * TAU) / 16;
      const primary = i % 2 === 0;
      ctx.save();
      ctx.rotate(ang);

      ctx.beginPath();
      ctx.moveTo(R * 0.42, 0);
      ctx.lineTo(R * (primary ? 0.96 : 0.84), 0);
      ctx.strokeStyle = primary ? 'rgba(218, 244, 255, 0.90)' : 'rgba(255, 214, 130, 0.74)';
      ctx.lineWidth = primary ? 3.0 : 1.8;
      ctx.stroke();

      const barbs = primary ? [0.54, 0.68, 0.82] : [0.58, 0.72];
      for (const b of barbs) {
        const bx = R * b;
        const bl = R * (primary ? 0.11 : 0.075) * (1.15 - b * 0.45);
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(bx, 0);
          ctx.lineTo(bx + bl * 0.72, s * bl * 0.86);
          ctx.strokeStyle = primary ? 'rgba(178, 228, 255, 0.84)' : 'rgba(255, 208, 124, 0.66)';
          ctx.lineWidth = primary ? 2.1 : 1.4;
          ctx.stroke();
        }
      }

      const tipX = R * (primary ? 0.94 : 0.82);
      const dSize = primary ? 9.5 : 6.0;
      ctx.beginPath();
      ctx.moveTo(tipX + dSize, 0);
      ctx.lineTo(tipX, dSize * 0.58);
      ctx.lineTo(tipX - dSize, 0);
      ctx.lineTo(tipX, -dSize * 0.58);
      ctx.closePath();
      ctx.fillStyle = primary ? 'rgba(228, 246, 255, 0.90)' : 'rgba(255, 218, 134, 0.82)';
      ctx.fill();

      if (primary) {
        ctx.beginPath();
        ctx.arc(R * 0.71, 0, R * 0.15, -PI * 0.38, PI * 0.38);
        ctx.strokeStyle = 'rgba(146, 212, 255, 0.56)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  const fallbackSize = 128;
  const pixels = new Uint8Array(fallbackSize * fallbackSize * 4);
  for (let j = 0; j < fallbackSize; j++) {
    const ny = ((j + 0.5) / fallbackSize) * 2 - 1;
    for (let i = 0; i < fallbackSize; i++) {
      const nx = ((i + 0.5) / fallbackSize) * 2 - 1;
      const r = Math.hypot(nx, ny);
      const a = Math.atan2(ny, nx);
      const ring = Math.exp(-Math.pow((r - 0.50) / 0.04, 2)) + Math.exp(-Math.pow((r - 0.74) / 0.04, 2)) + Math.exp(-Math.pow((r - 0.90) / 0.035, 2));
      const star = Math.pow(Math.max(0, Math.cos(a * 8)), 6) * smooth(0.40, 0.50, r) * (1 - smooth(0.88, 0.99, r));
      const mask = smooth(0.38, 0.45, r) * (1 - smooth(0.92, 1.0, r));
      const val = clamp((ring * 0.55 + star * 0.85) * mask, 0, 1);
      const idx = 4 * (j * fallbackSize + i);
      pixels[idx] = Math.round(clamp(val * 0.74, 0, 1) * 255);
      pixels[idx + 1] = Math.round(clamp(val * 0.92, 0, 1) * 255);
      pixels[idx + 2] = Math.round(clamp(val * 1.00, 0, 1) * 255);
      pixels[idx + 3] = Math.round(val * 255);
    }
  }
  const tex = new THREE.DataTexture(pixels, fallbackSize, fallbackSize);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildFloorFrostMandala() {
  const geo = new THREE.PlaneGeometry(MANDALA_R * 2, MANDALA_R * 2);
  geo.rotateX(-PI * 0.5);
  geo.translate(EGG_X, MANDALA_Y, EGG_Z);

  const mandalaTex = makeFloorMandalaTexture();
  const uniforms = {
    uMap: { value: mandalaTex },
    uStrength: { value: 0 },
    uExpand: { value: 0 },
    uTime: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uStrength;
      uniform float uExpand;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0 || r < 0.34) discard;

        float ang = uTime * 0.06;
        float ca = cos(ang), sa = sin(ang);
        vec2 rotUv = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca) * 0.5 + 0.5;
        vec4 texA = texture2D(uMap, rotUv);

        float radialMask = smoothstep(0.36, 0.45, r) * (1.0 - smoothstep(0.90, 1.0, r));
        float waveReveal = 1.0 - smoothstep(uExpand - 0.14, uExpand + 0.04, r);
        float frontPulse = exp(-pow((uExpand - r) / 0.08, 2.0)) * smoothstep(0.05, 0.25, uExpand) * (1.0 - smoothstep(0.96, 1.15, uExpand));
        float shimmer = 0.86 + 0.14 * sin(r * 18.0 - uTime * 3.4);

        vec3 iceTint = texA.rgb * vec3(1.06, 1.38, 1.82) * shimmer;
        iceTint += vec3(1.24, 1.68, 1.98) * frontPulse * 0.48;

        float alpha = (texA.a * 0.72 + frontPulse * 0.22) * radialMask * waveReveal * uStrength;
        alpha = clamp(alpha, 0.0, 0.80);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(clamp(iceTint, vec3(0.0), vec3(1.98)), alpha);
      }`,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'FloorFrostMandala';
  mesh.renderOrder = 2;
  return { mesh, uniforms };
}

// ---------------------------------------------------------------------------
// Main Export: buildTreasuryFrostPalace(parentGroup)
// ---------------------------------------------------------------------------
export function buildTreasuryFrostPalace(parentGroup) {
  const frostGroup = new THREE.Group();
  frostGroup.name = 'TreasuryFrostPalaceSpectacle';
  frostGroup.visible = false; // Zero draw calls at rest and strictly invisible outdoors!

  const branches = buildFrostBranches();
  const facade = buildCrystalPalaceFacade();
  const windows = buildCrystalPalaceWindows();
  const mandala = buildFloorFrostMandala();

  frostGroup.add(branches.mesh, facade.mesh, windows.mesh, mandala.mesh);
  if (parentGroup) parentGroup.add(frostGroup);

  const layerNames = ['FrostBranches', 'CrystalPalaceFacade', 'CrystalPalaceWindows', 'FloorFrostMandala'];
  const layerCount = 4;

  const api = {
    group: frostGroup,
    layers: layerNames,
    maxDrawCalls: layerCount,
    visible: false,
    frostPalaceVisible: false,
    drawCalls: 0,
    age: -1,
    strength: 0,
    phase: 'idle',

    update(activeAge, strength, t = 0) {
      const safeTime = Number.isFinite(t) ? t : 0;
      const safeStr = Number.isFinite(strength) ? clamp(strength, 0, 1) : 0;
      const active = Number.isFinite(activeAge) && activeAge >= 0 && activeAge < CEREMONY_DUR && safeStr > 0.0005;

      frostGroup.visible = active;
      api.visible = active;
      api.frostPalaceVisible = active;
      api.drawCalls = active ? layerCount : 0;
      api.age = active ? activeAge : -1;
      api.strength = active ? safeStr : 0;

      if (!active) {
        api.phase = 'idle';
        branches.uniforms.uAge.value = 0;
        branches.uniforms.uGrow.value = 0;
        branches.uniforms.uFade.value = 0;
        facade.uniforms.uReveal.value = 0;
        facade.uniforms.uFade.value = 0;
        facade.uniforms.uWindowGlow.value = 0;
        windows.uniforms.uLitWave.value = 0;
        windows.uniforms.uFade.value = 0;
        mandala.uniforms.uStrength.value = 0;
        mandala.uniforms.uExpand.value = 0;
        return;
      }

      if (activeAge < 0.55) api.phase = 'buildup';
      else if (activeAge < 1.35) api.phase = 'bloom';
      else if (activeAge < 2.10) api.phase = 'rise';
      else if (activeAge < 4.60) api.phase = 'climax';
      else api.phase = 'closing';

      // 1. North-Wall Organic Ice-Fern Frost Filigree:
      const branchGrow = smooth(1.15, 2.85, activeAge) * 1.18;
      const branchFade = (1.0 - smooth(4.60, 5.95, activeAge)) * smooth(1.05, 1.35, activeAge);
      branches.uniforms.uAge.value = activeAge;
      branches.uniforms.uGrow.value = branchGrow;
      branches.uniforms.uFade.value = branchFade;
      branches.uniforms.uTime.value = safeTime;

      // 2. 8.0m Translucent Sapphire-Ice Crystal Winter Palace Bas-Relief:
      const facadeReveal = smooth(1.45, 2.75, activeAge) * 1.18;
      const facadeFade = (1.0 - smooth(4.60, 5.90, activeAge)) * smooth(1.38, 1.72, activeAge);
      const winChorus = smooth(2.10, 3.20, activeAge) * (1.0 - smooth(4.60, 5.75, activeAge));
      facade.uniforms.uReveal.value = facadeReveal;
      facade.uniforms.uFade.value = facadeFade;
      facade.uniforms.uTime.value = safeTime;
      facade.uniforms.uWindowGlow.value = winChorus;

      // 3. Miniature Saturated Amber-Gold Palace Arched Windows (t = 2.10s -> 3.20s):
      const litWave = smooth(2.10, 3.20, activeAge) * 1.12;
      const winFade = (1.0 - smooth(4.60, 5.75, activeAge)) * smooth(2.05, 2.22, activeAge);
      windows.uniforms.uLitWave.value = litWave;
      windows.uniforms.uFade.value = winFade;
      windows.uniforms.uTime.value = safeTime;

      // 4. Floor Radial Snowflake Frost Mandala:
      const mandalaExpand = smooth(0.70, 2.25, activeAge) * 1.14;
      const mandalaStr = smooth(0.50, 1.20, activeAge) * (1.0 - smooth(4.60, 5.90, activeAge)) * safeStr;
      mandala.uniforms.uStrength.value = mandalaStr;
      mandala.uniforms.uExpand.value = mandalaExpand;
      mandala.uniforms.uTime.value = safeTime;
    },

    getState() {
      return {
        visible: api.visible,
        frostPalaceVisible: api.frostPalaceVisible,
        drawCalls: api.drawCalls,
        maxDrawCalls: api.maxDrawCalls,
        age: api.age,
        strength: api.strength,
        phase: api.phase,
        layers: api.layers,
      };
    },
  };

  return api;
}
