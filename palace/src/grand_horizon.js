// Grand inhabited Alpine horizon:
// - Authentic jagged multi-ridged snow-crested Swiss/Dolomite Alpine massifs (r ~ 175..225, 1 draw call)
// - Curved snow-dusted masonry Alpine viaduct spanning the misty northern valley gorge
//   (anchored into western mountain flank & eastern snow crag, clear of Castle/Tree/Ferris)
//   with glowing bridge lanterns & a slow-gliding miniature illuminated Alpine Express
// - Warm micro-windows & crisp mid-slope alpine village glints snapped to valley-facing slopes
// - Subtle atmospheric low-altitude valley moonlight & warm village horizon glow haze
// Strict total draw-call budget: <= 9 draw calls (actual: 8).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MOON_DIR, THEMES, mulberry32, GLSL_COMMON } from './util.js';
import {
  FOG,
  fogUniforms as defaultFogUniforms,
  alpineFoothillVertex,
  sampleAlpineHeight,
  viaductPoint,
  VIADUCT_DECK_Y,
} from './env.js';

function pushPart(list, geo, matrix, matType, warmBounce = 0, accent = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv');
  if (matrix) g.applyMatrix4(matrix);
  if (!g.attributes.normal) g.computeVertexNormals();
  const count = g.attributes.position.count;
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    col[i * 3] = matType;
    col[i * 3 + 1] = warmBounce;
    col[i * 3 + 2] = accent;
  }
  g.setAttribute('aAttr', new THREE.BufferAttribute(col, 3));
  list.push(g);
}

function viaductFrame(s) {
  const p = viaductPoint(s);
  const p0 = viaductPoint(s - 0.004);
  const p1 = viaductPoint(s + 0.004);
  const tx = p1.x - p0.x, tz = p1.z - p0.z;
  const tl = Math.hypot(tx, tz) || 1;
  const tang = new THREE.Vector3(tx / tl, 0, tz / tl);
  // Outward normal facing south/valley (+Z side of northern arc)
  const out = new THREE.Vector3(-tang.z, 0, tang.x);
  if (out.x * p.x + out.z * p.z > 0) out.negate();
  return { pos: new THREE.Vector3(p.x, VIADUCT_DECK_Y, p.z), tang, out, deg: p.deg, r: p.r };
}

function basisMatrix(origin, tang, up, out) {
  return new THREE.Matrix4().makeBasis(tang, up, out).setPosition(origin);
}

function buildViaduct(horizonU) {
  const group = new THREE.Group();
  group.name = 'Alpine Stone Viaduct';
  const parts = [];
  const up = new THREE.Vector3(0, 1, 0);
  const deckY = VIADUCT_DECK_Y;
  const springY = deckY - 2.55;
  const spans = 3;
  const lanternCoords = [];
  const boxUnit = new THREE.BoxGeometry(1, 1, 1);
  const tmpM = new THREE.Matrix4();
  const tmpS = new THREE.Matrix4();
  const tmpP = new THREE.Vector3();

  const addBox = (frame, lx, ly, lz, sx, sy, sz, matType, warm = 0, accent = 0) => {
    tmpP.copy(frame.pos)
      .addScaledVector(frame.tang, lx)
      .addScaledVector(up, ly - deckY)
      .addScaledVector(frame.out, lz);
    tmpM.copy(basisMatrix(tmpP, frame.tang, up, frame.out));
    tmpS.makeScale(sx, sy, sz);
    tmpM.multiply(tmpS);
    pushPart(parts, boxUnit, tmpM, matType, warm, accent);
  };

  // The track curves between two snow spurs. Sweep the walls and vaults along
  // that same curve so the arch silhouettes have no steps or open seams.
  function band(s0, s1, lower0, lower1, upper0, upper1, depth, tag, warmth, accent) {
    const verts = [];
    for (const [s, lo, hi] of [[s0, lower0, upper0], [s1, lower1, upper1]]) {
      const { pos, out } = viaductFrame(s);
      for (const side of [1, -1]) {
        const x = pos.x + side * depth * out.x, z = pos.z + side * depth * out.z;
        verts.push(x, lo, z, x, hi, z);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setIndex([0,4,5, 0,5,1, 6,2,3, 6,3,7, 1,5,7, 1,7,3, 2,6,4, 2,4,0]);
    pushPart(parts, g, null, tag, warmth, accent);
    g.dispose();
  }

  for (let i = 0; i <= spans; i++) {
    const fr = viaductFrame(i / spans);
    addBox(fr, 0, springY / 2, 0, 0.72, springY, 1.24, 0, 0.025, 0.2);
    addBox(fr, 0, 6.2, 0, 0.96, 12.4, 1.44, 0, 0, 0.15);
    addBox(fr, 0, springY, 0, 0.92, 0.22, 1.40, 0, 0.36, 0.45);
    addBox(fr, 0, (springY + deckY) / 2, 0, 0.70, deckY - springY, 1.16, 0, 0.12, 0.2);
    addBox(fr, 0, deckY + 0.52, 0.58, 0.068, 0.68, 0.068, 0.5);
    const pos = fr.pos.clone().addScaledVector(fr.out, 0.60);
    pos.y += 0.92;
    lanternCoords.push({ pos, size: 0.84, phase: i * 1.17 });
    if (i === spans) break;

    const steps = 16;
    const edge = k => {
      const angle = Math.PI * k / steps;
      return [(i + 0.5 - 0.42 * Math.cos(angle)) / spans, springY + 1.72 * Math.sin(angle)];
    };
    for (let k = 0; k < steps; k++) {
      const [a, ya] = edge(k), [b, yb] = edge(k + 1);
      band(a, b, ya, yb, deckY, deckY, 0.54, 0, 0.12, 0.18);
      band(a, b, ya - 0.05, yb - 0.05, ya + 0.22, yb + 0.22, 0.60, 0, 0.94, 0.5);
    }
  }
  for (let i = 0; i < 32; i++) {
    const a = i / 32, b = (i + 1) / 32;
    band(a, b, deckY - 0.16, deckY - 0.16, deckY, deckY, 0.70, 0, 0.26, 0.4);
    for (const side of [-1, 1]) {
      const fr = viaductFrame((a + b) / 2);
      addBox(fr, 0, deckY + 0.085, side * 0.58, 0.42, 0.17, 0.14, 0, 0.1, 0.35);
      addBox(fr, 0, deckY + 0.23, side * 0.58, 0.42, 0.14, 0.18, 1, 0, 1);
    }
  }

  // Merge entire viaduct masonry + snow + abutments into 1 draw call!
  const viaductGeo = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  boxUnit.dispose();

  const viaductMat = new THREE.ShaderMaterial({
    uniforms: horizonU,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec3 aAttr;
      varying vec3 vW, vN, vAttr;
      void main() {
        vW = (modelMatrix * vec4(position, 1.0)).xyz;
        vN = safeNormalize3(mat3(modelMatrix) * normal);
        vAttr = aAttr;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform vec3 uMoonDir, uMtnSnow, uMtnRock, uHazeCol, uWindowTint;
      uniform float uHazeAmt, uWindowGain;
      varying vec3 vW, vN, vAttr;
      void main() {
        vec3 N = safeNormalize3(vN);
        vec3 V = safeNormalize3(cameraPosition - vW);
        float dist = length(cameraPosition - vW);
        float lit = max(0.0, dot(N, uMoonDir));
        float rim = safePow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.8) * (0.28 + 0.72 * smoothstep(0.0, 0.65, lit));

        // Subtle ashlar masonry courses & alpine weather patina
        float block = vnoise(vec2(vW.x * 0.85 + vW.z * 0.85, vW.y * 1.45));
        float grain = vnoise(vW.xz * 0.42 + vW.y * 0.35);
        float snowCap = smoothstep(0.55, 0.85, N.y + (grain - 0.5) * 0.24);

        // Alpine limestone masonry base (cooler silver-slate in moonlight so it reads clearly against dark forest)
        vec3 stoneBase = (uMtnRock * 1.85 + uMtnSnow * 0.16) * (0.68 + 0.42 * block + 0.88 * lit)
                       + uMtnSnow * (0.12 * vAttr.b + rim * 0.42);
        vec3 darkRecess = uMtnRock * (0.26 + 0.22 * lit);
        vec3 snowCol = uMtnSnow * (1.60 + 0.72 * lit + 0.18 * grain + rim * 0.68);

        // Material tag selection: 0=stone, 0.5=dark iron/tunnel, 1=snow
        float isSnow = smoothstep(0.65, 0.90, vAttr.r);
        float isDark = smoothstep(0.28, 0.48, vAttr.r) * invSmooth(0.52, 0.72, vAttr.r);
        vec3 col = mix(stoneBase, darkRecess, isDark);
        col = mix(col, snowCol, max(isSnow, snowCap * (1.0 - isDark) * 0.72));

        // Warm golden lantern bounce along upper arch cornices & pier capitals
        vec3 vaultGlow = uWindowTint * vec3(1.0, 0.66, 0.40);
        col += vaultGlow * vAttr.g * uWindowGain * (0.23 + 0.14 * max(0.0, -N.y));

        // Exact luminous Alpine aerial perspective & valley mist matching env.js mountains
        float mist = exp(-max(0.0, vW.y - 2.2) * 0.115) * uHazeAmt;
        col = mix(col, uHazeCol, mist);
        vec3 viewDir = safeNormalize3(vW - cameraPosition);
        vec3 horizonFog = fogHorizonColor(viewDir);
        col = applyValleyMist(col, dist, vW, horizonFog);
        float attenuation = 1.0 - exp(-dist * uFogDen * 0.52);
        gl_FragColor = vec4(clamp(mix(col, horizonFog, attenuation), 0.0, 2.2), 1.0);
      }`,
  });
  const viaductMesh = new THREE.Mesh(viaductGeo, viaductMat);
  viaductMesh.name = 'Alpine Viaduct Masonry';
  group.add(viaductMesh);

  // 4. Glowing warm bridge lanterns (1 Points draw call)
  const lPos = new Float32Array(lanternCoords.length * 3);
  const lMeta = new Float32Array(lanternCoords.length * 2);
  lanternCoords.forEach((l, i) => {
    lPos.set([l.pos.x, l.pos.y, l.pos.z], i * 3);
    lMeta.set([l.size, l.phase], i * 2);
  });
  const lGeo = new THREE.BufferGeometry();
  lGeo.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
  lGeo.setAttribute('aMeta', new THREE.BufferAttribute(lMeta, 2));
  const lanternPts = new THREE.Points(lGeo, new THREE.ShaderMaterial({
    uniforms: horizonU,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec2 aMeta;
      uniform float uPixel;
      varying float vDist, vPhase;
      void main() {
        vec4 mv = viewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = max(-mv.z, 1.0);
        vDist = d; vPhase = aMeta.y;
        gl_PointSize = clamp((0.88 * aMeta.x) / (d * max(uPixel, 1e-5)), 3.2, 16.0);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform vec3 uWindowTint;
      uniform float uTime, uWindowGain, uFogDen;
      varying float vDist, vPhase;
      void main() {
        vec2 q = (gl_PointCoord - 0.5) * 2.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float core = exp(-r2 * 14.0);
        float halo = exp(-r2 * 3.4) * 0.42;
        float shimmer = 0.88 + 0.12 * sin(uTime * 2.1 + vPhase * 5.0);
        float fogK = exp(-vDist * uFogDen * 0.42);
        vec3 col = mix(uWindowTint, vec3(1.0, 0.95, 0.82), core * 0.65);
        float a = (core * 1.35 + halo) * shimmer * uWindowGain * fogK;
        if (a < 0.004) discard;
        gl_FragColor = vec4(clamp(col * a, 0.0, 2.08), 1.0);
      }`,
  }));
  lanternPts.name = 'Viaduct Bridge Lanterns';
  group.add(lanternPts);

  // 5. Miniature slow-gliding illuminated Alpine Express (2 tiny draw calls: InstancedMesh cars + glowing windows/headlamp Points)
  const CAR_COUNT = 5;
  const carGeo = new THREE.BoxGeometry(1.02, 0.62, 0.50);
  const carMat = new THREE.ShaderMaterial({
    uniforms: horizonU,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      varying vec3 vW, vN;
      void main() {
        mat4 m = modelMatrix * instanceMatrix;
        vW = (m * vec4(position, 1.0)).xyz;
        vN = safeNormalize3(mat3(m) * normal);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform vec3 uMoonDir, uMtnSnow;
      varying vec3 vW, vN;
      void main() {
        vec3 N = safeNormalize3(vN);
        float lit = max(0.0, dot(N, uMoonDir));
        // Classic Alpine crimson-burgundy express body with snowy roof
        vec3 body = vec3(0.09, 0.022, 0.028) * (0.6 + 0.7 * lit);
        vec3 roof = uMtnSnow * (0.45 + 0.55 * lit);
        vec3 col = mix(body, roof, smoothstep(0.6, 0.9, N.y));
        float dist = length(cameraPosition - vW);
        vec3 viewDir = safeNormalize3(vW - cameraPosition);
        vec3 horizonFog = fogHorizonColor(viewDir);
        col = applyValleyMist(col, dist, vW, horizonFog);
        float att = 1.0 - exp(-dist * uFogDen * 0.52);
        gl_FragColor = vec4(clamp(mix(col, horizonFog, att), 0.0, 2.2), 1.0);
      }`,
  });
  const expressCars = new THREE.InstancedMesh(carGeo, carMat, CAR_COUNT);
  expressCars.name = 'Alpine Express Silhouette';
  expressCars.frustumCulled = false;
  group.add(expressCars);

  // Express glowing windows (3 windows per coach x 4 coaches = 12) + 1 warm golden headlamp + 1 trailing red tail lantern = 14 lights
  const EXPRESS_PTS = 14;
  const exPos = new Float32Array(EXPRESS_PTS * 3);
  const exMeta = new Float32Array(EXPRESS_PTS * 4); // size, warmKind(0=window,1=headlamp,2=tail), alpha, phase
  const exGeo = new THREE.BufferGeometry();
  exGeo.setAttribute('position', new THREE.BufferAttribute(exPos, 3));
  exGeo.setAttribute('aMeta', new THREE.BufferAttribute(exMeta, 4));
  const expressLights = new THREE.Points(exGeo, new THREE.ShaderMaterial({
    uniforms: horizonU,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 aMeta;
      uniform float uPixel;
      varying float vDist, vKind, vAlpha, vPhase;
      void main() {
        vec4 mv = viewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = max(-mv.z, 1.0);
        vDist = d; vKind = aMeta.y; vAlpha = aMeta.z; vPhase = aMeta.w;
        gl_PointSize = clamp(aMeta.x / (d * max(uPixel, 1e-5)), 2.5, 22.0);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform vec3 uWindowTint;
      uniform float uTime, uWindowGain, uFogDen;
      varying float vDist, vKind, vAlpha, vPhase;
      void main() {
        if (vAlpha <= 0.005) discard;
        vec2 q = (gl_PointCoord - 0.5) * 2.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float fogK = exp(-vDist * uFogDen * 0.38);
        vec3 col;
        float shape;
        if (vKind > 1.5) {
          // Ruby tail light
          col = vec3(1.15, 0.22, 0.14);
          shape = exp(-r2 * 14.0) + exp(-r2 * 3.8) * 0.32;
        } else if (vKind > 0.5) {
          // Warm glowing locomotive headlamp with subtle horizontal gleam
          col = mix(vec3(1.0, 0.88, 0.62), vec3(1.0, 0.98, 0.90), exp(-r2 * 16.0));
          float gleam = exp(-abs(q.y) * 9.0 - abs(q.x) * 2.2) * 0.35;
          shape = exp(-r2 * 12.0) * 1.45 + exp(-r2 * 2.8) * 0.42 + gleam;
        } else {
          // Warm miniature alpine coach windows (soft horizontal rectangle glow)
          float rect = invSmooth(0.32, 0.68, abs(q.x)) * invSmooth(0.22, 0.54, abs(q.y));
          float glow = exp(-r2 * 3.8) * 0.36;
          col = mix(uWindowTint, vec3(1.0, 0.92, 0.72), 0.35);
          shape = rect * 1.15 + glow;
        }
        float a = shape * vAlpha * fogK * mix(0.75, 1.1, clamp(uWindowGain, 0.0, 1.2));
        if (a < 0.004) discard;
        gl_FragColor = vec4(clamp(col * a, 0.0, 2.08), 1.0);
      }`,
  }));
  expressLights.name = 'Alpine Express Lights';
  expressLights.frustumCulled = false;
  group.add(expressLights);

  const carMatTmp = new THREE.Matrix4();
  const carScaleTmp = new THREE.Matrix4();
  const carPosTmp = new THREE.Vector3();
  const carZero = new THREE.Matrix4().makeScale(0, 0, 0);

  function updateExpress(t) {
    // Graceful slow glide across the valley gorge (12.5s cycle, hidden in the snowy banks at both ends)
    const period = 12.5;
    const raw = ((t + 0.8) % period) / period; // 0..1
    const sHead = -0.08 + 1.56 * raw;
    const dsCar = 0.094; // ~1.15m on the expanded 12.2m curved span
    let ptIdx = 0;

    for (let c = 0; c < CAR_COUNT; c++) {
      const sc = sHead - c * dsCar;
      const vis = sc > 0.005 && sc < 0.995
        ? Math.min(1, Math.min((sc - 0.005) / 0.032, (0.995 - sc) / 0.032))
        : 0;
      const fr = viaductFrame(Math.min(0.995, Math.max(0.005, sc)));
      if (vis <= 0.001) {
        expressCars.setMatrixAt(c, carZero);
      } else {
        carPosTmp.copy(fr.pos);
        carPosTmp.y = deckY + 0.34;
        carMatTmp.copy(basisMatrix(carPosTmp, fr.tang, up, fr.out));
        const sx = c === 0 ? 1.05 : 1.0;
        const sy = c === 0 ? 1.08 : 0.96;
        carScaleTmp.makeScale(sx * vis, sy * vis, vis);
        carMatTmp.multiply(carScaleTmp);
        expressCars.setMatrixAt(c, carMatTmp);
      }

      if (c === 0) {
        // Locomotive headlamp
        const headP = fr.pos.clone().addScaledVector(fr.tang, 0.54).addScaledVector(fr.out, 0.28);
        headP.y = deckY + 0.49;
        exPos.set([headP.x, headP.y, headP.z], ptIdx * 3);
        exMeta.set([1.18, 1.0, vis, 0.0], ptIdx * 4);
        ptIdx++;
      } else {
        // 3 cozy warm coach windows per passenger carriage
        for (let w = -1; w <= 1; w++) {
          const wp = fr.pos.clone().addScaledVector(fr.tang, w * 0.30).addScaledVector(fr.out, 0.28);
          wp.y = deckY + 0.46;
          exPos.set([wp.x, wp.y, wp.z], ptIdx * 3);
          exMeta.set([0.40, 0.0, vis * 0.88, c * 1.7 + w], ptIdx * 4);
          ptIdx++;
        }
        if (c === CAR_COUNT - 1) {
          const tailP = fr.pos.clone().addScaledVector(fr.tang, -0.52).addScaledVector(fr.out, 0.28);
          tailP.y = deckY + 0.44;
          exPos.set([tailP.x, tailP.y, tailP.z], ptIdx * 3);
          exMeta.set([0.58, 2.0, vis * 0.86, 9.0], ptIdx * 4);
          ptIdx++;
        }
      }
    }
    expressCars.instanceMatrix.needsUpdate = true;
    exGeo.attributes.position.needsUpdate = true;
    exGeo.attributes.aMeta.needsUpdate = true;
  }
  updateExpress(0);

  return { group, updateExpress };
}

function buildAlpineHamlets(horizonU) {
  const group = new THREE.Group();
  group.name = 'Distant Alpine Hillside Hamlets';
  const rnd = mulberry32(202612);

  // Pre-sample viaduct & gondola corridors so hamlets never overlap landmarks
  const vPts = Array.from({ length: 24 }, (_, i) => viaductPoint(-0.05 + 1.10 * (i / 23)));
  const clearOfLandmarks = (x, z) => {
    if (Math.hypot(x - 36, z + 96) < 19.5) return false; // Keep relocated Castle peak clean
    for (let i = 0; i <= 8; i++) {
      const gx = -85 + 12 * (i / 8), gz = -62 - 22 * (i / 8);
      if ((x - gx) ** 2 + (z - gz) ** 2 < 100.0) return false; // >10m clear of Western Gondola
    }
    for (let i = 0; i < vPts.length; i++) {
      const dx = x - vPts[i].x, dz = z - vPts[i].z;
      if (dx * dx + dz * dz < 92.0) return false; // >9.6m clear of viaduct
    }
    return true;
  };

  // Curated 360° hillside hamlet terraces perched on expanded valley-facing snow slopes (innerRadius=108..188)
  // including crisp mid-slope alpine chalet terrace glints (r=132..146, y up to 32m) on the north skyline
  const clusterDefs = [
    // Scenic North / NW / NE foothill amphitheater framing the Imperial Palace skyline
    { deg: -54, r: 120, count: 14, spreadDeg: 7.5, spreadR: 6.5, maxY: 17.5 },
    { deg: -41, r: 122, count: 11, spreadDeg: 5.0, spreadR: 5.5, maxY: 17.5 },
    { deg: -21, r: 122, count: 12, spreadDeg: 6.5, spreadR: 5.5, maxY: 17.5 },
    { deg: -6,  r: 123, count: 12, spreadDeg: 7.0, spreadR: 5.5, maxY: 17.5 },
    { deg: 9,   r: 124, count: 12, spreadDeg: 6.5, spreadR: 6.0, maxY: 17.5 },
    { deg: 36,  r: 122, count: 15, spreadDeg: 8.0, spreadR: 6.5, maxY: 17.5 },
    { deg: 52,  r: 123, count: 13, spreadDeg: 6.5, spreadR: 5.5, maxY: 17.5 },
    // Crisp high mid-slope alpine village clusters nestled along moonlit northern snow benches
    { deg: -56, r: 136, count: 10, spreadDeg: 6.5, spreadR: 8.5, minY: 12.0, maxY: 29.0 },
    { deg: -36, r: 140, count: 9,  spreadDeg: 5.5, spreadR: 8.0, minY: 12.5, maxY: 31.0 },
    { deg: -15, r: 140, count: 10, spreadDeg: 6.5, spreadR: 8.5, minY: 12.0, maxY: 30.0 },
    { deg: 6,   r: 141, count: 9,  spreadDeg: 6.0, spreadR: 8.0, minY: 12.0, maxY: 30.0 },
    { deg: 44,  r: 138, count: 11, spreadDeg: 7.0, spreadR: 8.5, minY: 12.0, maxY: 31.0 },
    { deg: 64,  r: 135, count: 9,  spreadDeg: 6.5, spreadR: 8.0, minY: 11.5, maxY: 28.0 },
    // East, South & West valley flanks for rich 360° orbit grandeur
    { deg: 78,  r: 122, count: 13, spreadDeg: 8.5, spreadR: 6.5, maxY: 18.0 },
    { deg: 122, r: 122, count: 12, spreadDeg: 8.0, spreadR: 5.5, maxY: 18.0 },
    { deg: 170, r: 124, count: 13, spreadDeg: 9.0, spreadR: 7.0, maxY: 18.0 },
    { deg: -130, r: 123, count: 12, spreadDeg: 8.5, spreadR: 6.5, maxY: 18.0 },
    { deg: -82, r: 122, count: 13, spreadDeg: 7.5, spreadR: 5.5, maxY: 18.0 },
  ];

  const windows = [];
  const winPositions = [], winMeta = [];
  for (const cl of clusterDefs) {
    const minY = cl.minY ?? 4.2;
    const maxY = cl.maxY ?? 18.5;
    let placed = 0;
    for (let attempt = 0; attempt < cl.count * 8 && placed < cl.count; attempt++) {
      const deg = cl.deg + (rnd() - 0.5) * 2 * cl.spreadDeg;
      const r = cl.r + (rnd() - 0.5) * 2 * cl.spreadR;
      const { x, y, z, onFront } = alpineFoothillVertex(deg, r);
      // Stay on valley-facing snow slopes within each terrace's altitude band.
      if (!onFront || y < minY || y > maxY || !clearOfLandmarks(x, z)) continue;
      if (windows.some(w => (w.x - x) ** 2 + (w.z - z) ** 2 < 5.6)) continue;
      windows.push({ x, z });
      const isMidSlope = minY > 10.0;
      winPositions.push(x, y + (isMidSlope ? 0.18 : 0.12), z);
      winMeta.push(
        (isMidSlope ? 0.66 : 0.76) + 0.34 * rnd(),
        isMidSlope ? (0.45 + 0.55 * rnd()) : rnd(),
        rnd() * 6.28318,
        (isMidSlope ? 0.72 : 0.60) + 0.36 * rnd(),
      );
      placed++;
    }
  }

  // Micro-window glow clusters (1 Points draw call)
  const wGeo = new THREE.BufferGeometry();
  wGeo.setAttribute('position', new THREE.Float32BufferAttribute(winPositions, 3));
  wGeo.setAttribute('aMeta', new THREE.Float32BufferAttribute(winMeta, 4));
  const windowPts = new THREE.Points(wGeo, new THREE.ShaderMaterial({
    uniforms: horizonU,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 aMeta;
      uniform float uPixel;
      varying float vDist, vWarm, vPhase, vBright;
      void main() {
        vec4 mv = viewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = max(-mv.z, 1.0);
        vDist = d; vWarm = aMeta.y; vPhase = aMeta.z; vBright = aMeta.w;
        gl_PointSize = clamp((0.68 * aMeta.x) / (d * max(uPixel, 1e-5)), 3.0, 7.0);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform vec3 uWindowTint;
      uniform float uTime, uWindowGain, uFogDen, uDawnFactor;
      varying float vDist, vWarm, vPhase, vBright;
      void main() {
        vec2 q = (gl_PointCoord - 0.5) * 2.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float core = exp(-r2 * 16.0);
        float halo = exp(-r2 * 4.2) * 0.23;
        // Gentle mountain-air atmospheric scintillation
        float tw = 0.84 + 0.16 * sin(uTime * (1.1 + vWarm * 1.4) + vPhase);
        float fogK = exp(-vDist * uFogDen * 0.52) * smoothstep(32.0, 52.0, vDist);
        float dawnDim = mix(1.0, 0.12, clamp(uDawnFactor, 0.0, 1.0));
        vec3 hearth = mix(vec3(1.0, 0.40, 0.08), vec3(1.0, 0.64, 0.24), vWarm);
        vec3 col = mix(hearth, uWindowTint, 0.28);
        float a = (core * 1.32 + halo) * vBright * tw * uWindowGain * fogK * dawnDim * 0.92;
        if (a < 0.004) discard;
        gl_FragColor = vec4(clamp(col * a, 0.0, 2.05), 1.0);
      }`,
  }));
  windowPts.name = 'Hillside Hamlet Window Clusters';
  group.add(windowPts);

  return group;
}

function buildValleyHorizonHaze(horizonU) {
  // Dual concentric atmospheric veil cylinders merged into 1 draw call:
  // - Layer 0 (r=68, y=-0.5..14.5): subtle warm palace hearth-bounce mist cleanly outside the r=56 estate
  // - Layer 1 (r=102, y=-0.5..28.5): cool moonlit Alpine valley mist separating forest & mountain peaks
  const makeSkirt = (radius, yMin, yMax, segs, layerTag) => {
    const geo = new THREE.CylinderGeometry(radius, radius, yMax - yMin, segs, 6, true);
    geo.translate(0, (yMin + yMax) * 0.5, 0);
    const g = geo.index ? geo.toNonIndexed() : geo;
    const pos = g.attributes.position;
    const meta = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const ny = Math.min(1, Math.max(0, (pos.getY(i) - yMin) / (yMax - yMin)));
      meta[i * 2] = ny;
      meta[i * 2 + 1] = layerTag;
    }
    g.setAttribute('aLayer', new THREE.BufferAttribute(meta, 2));
    g.deleteAttribute('uv');
    return g;
  };

  const inner = makeSkirt(68, -0.5, 14.5, 96, 0.0);
  const outer = makeSkirt(108, -0.5, 26.5, 96, 1.0);
  const merged = mergeGeometries([inner, outer], false);
  inner.dispose(); outer.dispose();

  const mesh = new THREE.Mesh(merged, new THREE.ShaderMaterial({
    uniforms: horizonU,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec2 aLayer;
      varying vec3 vW, vN; varying vec2 vLayer;
      void main() {
        vW = (modelMatrix * vec4(position, 1.0)).xyz;
        vN = safeNormalize3(mat3(modelMatrix) * normal);
        vLayer = aLayer;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform vec3 uMoonDir, uHazeCol, uBulbA;
      uniform float uTime, uHazeAmt, uWindowGain, uAurora, uMoonHalo;
      varying vec3 vW, vN; varying vec2 vLayer;
      void main() {
        vec3 N = safeNormalize3(vN);
        vec3 V = safeNormalize3(cameraPosition - vW);
        // Smooth grazing-angle dissolve prevents any visible cylinder-silhouette edge from aerial views
        float facing = smoothstep(0.10, 0.52, abs(dot(N, V)));
        float h = vLayer.x;
        float isOuter = vLayer.y;
        // Soft vertical mist profile: zero at ground seam and zero at top edge
        float vBell = smoothstep(0.02, 0.24, h) * invSmooth(0.28, 0.98, h);
        float az = atan(vW.x, -vW.z + (abs(vW.x) + abs(vW.z) < 1e-5 ? 1e-5 : 0.0));
        float wisp = 0.68 + 0.32 * (
          0.65 * vnoise(vec2(az * 5.2 + uTime * 0.018 * (isOuter > 0.5 ? -1.0 : 1.0), h * 3.5))
        + 0.35 * vnoise(vec2(az * 11.0 - uTime * 0.025, h * 6.0 + 4.1))
        );

        vec3 col;
        if (isOuter < 0.5) {
          // Subtle warm village hearth glow floating softly along the low valley rim behind chalets
          float hearthScale = mix(0.26, 1.0, smoothstep(0.06, 0.28, uHazeAmt));
          col = uBulbA * uWindowGain * 0.014 * hearthScale;
        } else {
          // Moonlit Alpine valley mist with faint directional moon scatter & aurora veil reflection
          vec2 dirXZ = safeNormalize2(vW.xz);
          vec2 moonXZ = safeNormalize2(uMoonDir.xz);
          float moonForward = 0.55 + 0.45 * safePow(0.5 + 0.5 * dot(dirXZ, moonXZ), 2.0);
          float northBoost = 0.72 + 0.28 * smoothstep(-0.3, 0.7, -dirXZ.y);
          vec3 moonTint = uHazeCol * (0.52 + 0.38 * moonForward * clamp(uMoonHalo, 0.2, 1.2));
          vec3 auroraMist = vec3(0.014, 0.048, 0.056) * uAurora * smoothstep(-0.1, 0.75, -dirXZ.y);
          col = (moonTint * uHazeAmt * 0.68 + auroraMist * 0.52) * northBoost;
        }

        vec3 outCol = col * vBell * wisp * facing;
        if (max(outCol.r, max(outCol.g, outCol.b)) < 0.0005) discard;
        gl_FragColor = vec4(clamp(outCol, 0.0, 2.2), 1.0);
      }`,
  }));
  mesh.name = 'Alpine Valley Horizon Mist';
  mesh.renderOrder = -1;
  return mesh;
}

// Deterministic multi-octave ridged Alpine terrain noise helpers (zero smooth cone artifacts)
function alpineHash2(ix, iz) {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function alpineNoise2(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = alpineHash2(ix, iz);
  const b = alpineHash2(ix + 1, iz);
  const c = alpineHash2(ix, iz + 1);
  const d = alpineHash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function alpineRidgedFbm(x, z, octaves = 5) {
  let sum = 0;
  let amp = 0.54;
  let weight = 1.0;
  let px = x;
  let pz = z;
  for (let o = 0; o < octaves; o++) {
    let n = 1.0 - Math.abs(alpineNoise2(px, pz) * 2.0 - 1.0);
    n = n * n * weight;
    weight = Math.min(1.0, Math.max(0.18, n * 1.65));
    sum += n * amp;
    // Rotate & scale between octaves to break axis alignment and form authentic jagged alpine arêtes
    const nx = (px * 0.80 - pz * 0.60) * 2.07 + 13.7;
    const nz = (px * 0.60 + pz * 0.80) * 2.07 - 9.3;
    px = nx;
    pz = nz;
    amp *= 0.49;
  }
  return sum;
}

function alpineFbm(x, z, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let px = x;
  let pz = z;
  for (let o = 0; o < octaves; o++) {
    sum += alpineNoise2(px, pz) * amp;
    const nx = (px * 0.80 - pz * 0.60) * 2.03 + 7.1;
    const nz = (px * 0.60 + pz * 0.80) * 2.03 - 5.4;
    px = nx;
    pz = nz;
    amp *= 0.5;
  }
  return sum;
}

function smoothstepJS(lo, hi, x) {
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}

// Smooth broad asymmetrical ridge-massif kernel (natural 32-46 deg alpine slopes, ZERO skinny needle spikes!)
function broadRidgePeak(u, center, wLeft, wRight, h, shoulderPower = 1.35) {
  const d = u - center;
  const w = d < 0 ? wLeft : wRight;
  const ad = Math.abs(d) / Math.max(1e-4, w);
  if (ad >= 1.0) return 0;
  // Cosine-bell blended with gentle ridge crown -> broad muscular base (width ~ 2.4-3.2x height) & authentic ridge crest
  const cosBell = 0.5 + 0.5 * Math.cos(ad * Math.PI);
  const ridgeCone = 1.0 - ad;
  return h * (0.52 * Math.pow(cosBell, shoulderPower * 0.72) + 0.48 * Math.pow(ridgeCone, shoulderPower));
}

// Shared exact Swiss/Dolomite Alpine Hero Massif specs & deterministic surface evaluator
// (reused verbatim by both buildAlpineHeroPeaks and buildAlpineVillageLights so distant village lights
// snap directly onto real rendered mountain slopes with ZERO floating points!)
const HERO_MASSIF_SPECS = [
  {
    // Grand NW Bernese-Alpine Massif (sweeps broadly behind Chapel, Viaduct & NW Palace shoulder; faces SSE)
    cx: -86, cz: -194, yaw: -0.28, spanW: 268, spanD: 164, curveZ: 22,
    segW: 96, segD: 36, seed: 11.4, maxH: 94,
    peaks: [
      // Broad overlapping glaciated Alpine summits & wide serrated shoulders (base width ~ 2.6-3.2x height!)
      { u: -0.58, wL: 0.44, wR: 0.44, h: 74, s: 1.24 },
      { u: -0.24, wL: 0.42, wR: 0.40, h: 78, s: 1.28 },
      { u: 0.06,  wL: 0.44, wR: 0.42, h: 90, s: 1.32 },
      { u: 0.30,  wL: 0.38, wR: 0.44, h: 74, s: 1.26 },
      { u: 0.54,  wL: 0.36, wR: 0.40, h: 56, s: 1.22 },
    ],
  },
  {
    // Grand NE Dolomite-Engadin Massif (sweeps broadly behind Castle, Ferris Wheel & NE skyline; below Full Moon!)
    cx: 104, cz: -194, yaw: 0.30, spanW: 268, spanD: 164, curveZ: 22,
    segW: 96, segD: 36, seed: 29.7, maxH: 94,
    peaks: [
      // Lower broad snow-draped col cleanly below Full Moon (u ~ -0.54) rising at 36-44 deg into broad NE massif
      { u: -0.58, wL: 0.38, wR: 0.38, h: 52, s: 1.22 },
      { u: -0.28, wL: 0.38, wR: 0.38, h: 64, s: 1.26 },
      { u: 0.02,  wL: 0.44, wR: 0.44, h: 89, s: 1.32 },
      { u: 0.30,  wL: 0.40, wR: 0.44, h: 81, s: 1.28 },
      { u: 0.58,  wL: 0.40, wR: 0.44, h: 68, s: 1.24 },
    ],
  },
  {
    // Distant High-Glacier Central Saddle linking NW & NE massifs cleanly behind the Palace Dome
    cx: 6, cz: -222, yaw: -0.02, spanW: 196, spanD: 120, curveZ: 14,
    segW: 64, segD: 24, seed: 47.3, maxH: 54,
    peaks: [
      { u: -0.50, wL: 0.46, wR: 0.46, h: 52, s: 1.22 },
      { u: -0.10, wL: 0.44, wR: 0.44, h: 43, s: 1.20 },
      { u: 0.28,  wL: 0.44, wR: 0.44, h: 48, s: 1.22 },
      { u: 0.58,  wL: 0.42, wR: 0.46, h: 52, s: 1.24 },
    ],
  },
];

function evalHeroMassifPoint(ms, u, v) {
  const cy = Math.cos(ms.yaw);
  const sy = Math.sin(ms.yaw);

  // Broad natural tectonic concave arc embracing the valley
  const localX = u * (ms.spanW * 0.5);
  const localZ = -v * (ms.spanD * 0.5) - (1.0 - u * u) * ms.curveZ;

  // Smooth outer perimeter taper so the massif merges seamlessly into the alpine floor
  const edgeU = 1.0 - smoothstepJS(0.76, 1.0, Math.abs(u));
  const edgeV = 1.0 - smoothstepJS(0.80, 1.0, Math.abs(v));
  const skirtMask = edgeU * edgeV;

  // Gently meandering tectonic ridge axis (keeps ridge line organic & interlocking)
  const crestBend = (alpineFbm(u * 1.8 + ms.seed, ms.seed * 0.37, 3) - 0.5) * 0.34
                  + Math.sin(u * 3.1 + ms.seed) * 0.06;
  const dv = v - crestBend;

  // Multi-summit interlocking Alpine skyline envelope (broad muscular ridges & cols)
  let crestH = 0;
  for (let k = 0; k < ms.peaks.length; k++) {
    const pk = ms.peaks[k];
    const ph = broadRidgePeak(u, pk.u, pk.wL, pk.wR, pk.h, pk.s);
    // Smooth union preserving crisp alpine cols between broad interlocking peaks
    const hi = Math.max(crestH, ph);
    const lo = Math.min(crestH, ph);
    crestH = hi + Math.max(0, 10.0 - (hi - lo)) * 0.16;
  }

  // Low-frequency coherent geologic coordinates (matches env.js mountain scale so NO needle spikes ever form!)
  const nx = localX * 0.0135 + ms.seed;
  const nz = localZ * 0.0135 - ms.seed * 0.63;

  // Subtle broad rocky ridge serration along skyline (+-12% natural alpine crags, never vertical needles!)
  const macroRidge = alpineFbm(nx * 1.25, ms.seed * 0.7 + u * 0.4, 4);
  const cragTooth = alpineRidgedFbm(nx * 2.15 + 3.1, nz * 1.65 - 1.9, 4);
  const cragMod = 0.88 + 0.18 * (macroRidge - 0.42) + 0.11 * (cragTooth - 0.38);

  // Broad natural 34-44 deg glaciated mountain cross-section (NO pinched vertical walls!)
  const slopeDist = dv < 0 ? Math.abs(dv) / (1.02 + Math.max(0, crestBend)) : Math.abs(dv) / (1.08 - Math.min(0, crestBend));
  const clampedDist = Math.min(1.0, slopeDist);
  const crossEnv = dv < 0
    ? Math.pow(1.0 - clampedDist, 1.18) // muscular glaciated courtyard-facing alpine slope
    : Math.pow(1.0 - clampedDist, 1.05);

  // Sweeping diagonal rocky buttress spurs & concave snow-filled glacial couloirs on valley flanks
  const spurPhase = nx * 1.65 + Math.abs(dv) * 1.25 * (alpineFbm(nx * 0.75, nz * 0.75, 2) - 0.45);
  const buttress = alpineRidgedFbm(spurPhase, nz * 1.45 + 2.8, 4);
  const couloirRaw = 1.0 - Math.min(1.0, buttress * 1.22);
  const couloirMask = Math.pow(Math.max(0, couloirRaw), 1.55)
    * smoothstepJS(0.14, 0.46, Math.abs(dv))
    * (1.0 - smoothstepJS(0.48, 0.96, clampedDist));

  // Combine broad massif volume, gentle muscular flank buttresses, and sculpted glacial couloirs
  let hVal = crestH * cragMod * crossEnv;
  // Add broad flanking rock spurs strictly along mid-to-lower slopes (never spiking the summit!)
  const flankWeight = smoothstepJS(0.08, 0.38, Math.abs(dv)) * Math.pow(1.0 - clampedDist, 0.85) * edgeU;
  hVal += (buttress - 0.35) * 11.5 * flankWeight * smoothstepJS(0.10, 0.50, crestH / ms.maxH);
  // Carve realistic glacial chutes/couloirs down the flanks
  hVal -= couloirMask * 6.8 * smoothstepJS(16.0, 62.0, crestH);

  // Subtle geological rock strata benches (Dolomite / Bernese stepped limestone-granite ledges)
  const strataWave = Math.sin(hVal * 0.36 + alpineFbm(nx * 2.2, nz * 2.2, 2) * 3.2);
  hVal += strataWave * 0.75 * smoothstepJS(14.0, 50.0, hVal);

  // Blend cleanly below alpine valley floor (-8m) at outer skirt
  const wy = -8.0 + Math.max(0, hVal + 6.5) * skirtMask;

  // Transform local massif coordinates into world space
  const wx = ms.cx + localX * cy - localZ * sy;
  const wz = ms.cz + localX * sy + localZ * cy;

  const normH = Math.min(1, Math.max(0, (wy + 4.0) / (ms.maxH + 4.0)));
  const ridgeExp = Math.min(1, Math.max(0, (1.0 - smoothstepJS(0.0, 0.26, Math.abs(dv))) * 0.68 + Math.max(0, buttress - 0.46) * 0.78));

  return { x: wx, y: wy, z: wz, normH, ridgeExp, couloir: Math.min(1, couloirMask * 1.45), dv, skirtMask };
}

function evalHeroMassifNormal(ms, u, v) {
  const du = 2.0 / ms.segW;
  const dvStep = 2.0 / ms.segD;
  const pL = evalHeroMassifPoint(ms, Math.max(-1, u - du), v);
  const pR = evalHeroMassifPoint(ms, Math.min(1, u + du), v);
  const pD = evalHeroMassifPoint(ms, u, Math.max(-1, v - dvStep));
  const pU = evalHeroMassifPoint(ms, u, Math.min(1, v + dvStep));
  // Tangent along +u and tangent along +v; cross(+u, +v) points upward/courtyard-facing (+Y/+Z)
  const ux = pR.x - pL.x, uy = pR.y - pL.y, uz = pR.z - pL.z;
  const vx = pU.x - pD.x, vy = pU.y - pD.y, vz = pU.z - pD.z;
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}

function buildAlpineHeroPeaks(horizonU) {
  // Broad, muscular Swiss/Dolomite Alpine massifs with authentic 32-46 deg glaciated slopes,
  // wide interlocking ridges/shoulders, terraced granite cliff faces, and snow-filled couloirs.
  // Base width is ~2.4-3.2x peak height (ZERO skinny vertical spikes / cones!).
  // Open alpine col behind Palace Dome (x~0) and below Full Moon (x~+46, y~+76). 1 single merged draw call!
  const parts = [];

  for (const ms of HERO_MASSIF_SPECS) {
    const geo = new THREE.PlaneGeometry(1, 1, ms.segW, ms.segD);
    const pos = geo.attributes.position;

    // Precompute per-vertex world positions + geological ridge/couloir metadata
    const vertMeta = new Float32Array(pos.count * 3); // [normH, ridgeExposure, couloirDepth]

    for (let i = 0; i < pos.count; i++) {
      // PlaneGeometry has +X right and +Y up -> map localZ = -v * spanD/2 so (+X) x (-Z) = +Y upward front-facing!
      // v = -1 -> localZ = +spanD/2 (south courtyard-facing foot); v = +1 -> localZ = -spanD/2 (far northern backslope)
      const u = pos.getX(i) * 2.0;
      const v = pos.getY(i) * 2.0;
      const pt = evalHeroMassifPoint(ms, u, v);
      pos.setXYZ(i, pt.x, pt.y, pt.z);
      vertMeta[i * 3] = pt.normH;
      vertMeta[i * 3 + 1] = pt.ridgeExp;
      vertMeta[i * 3 + 2] = pt.couloir;
    }

    geo.setAttribute('aPeak', new THREE.BufferAttribute(vertMeta, 3));
    geo.computeVertexNormals();
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    g.deleteAttribute('uv');
    parts.push(g);
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());

  const mat = new THREE.ShaderMaterial({
    uniforms: horizonU,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec3 aPeak;
      varying vec3 vW, vN, vPeak;
      void main() {
        vW = (modelMatrix * vec4(position, 1.0)).xyz;
        vN = safeNormalize3(mat3(modelMatrix) * normal);
        vPeak = aPeak;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform vec3 uMoonDir, uMtnSnow, uMtnRock, uHazeCol;
      uniform float uHazeAmt, uMoonHalo;
      varying vec3 vW, vN, vPeak;
      void main() {
        vec3 N = safeNormalize3(vN);
        vec3 V = safeNormalize3(cameraPosition - vW);
        float dist = length(cameraPosition - vW);
        float h = clamp(vPeak.x, 0.0, 1.0);
        float ridge = clamp(vPeak.y, 0.0, 1.0);
        float couloir = clamp(vPeak.z, 0.0, 1.0);

        // Multi-scale procedural rock crags, glacial fissures & inclined alpine strata
        float dCoarse = vnoise(vW.xz * 0.085 + vW.y * 0.065);
        float dFine = vnoise(vW.xz * 0.28 + vW.y * 0.24);
        vec2 downhill = safeNormalize2(N.xz);
        float fold = dot(vW.xz, downhill) * 0.055 + vW.y * 0.52;
        float strata = vnoise(vec2(fold + dCoarse * 1.65, (vW.x - vW.z) * 0.075));
        float fissure = 1.0 - abs(vnoise(vec2(vW.x * 0.22 + vW.z * 0.14, vW.y * 0.16 + dFine * 0.9)) * 2.0 - 1.0);
        fissure = safePow(fissure, 2.2);

        // Perturb shading normal subtly along rock strata & vertical cliff ribs for crisp chiseled Alpine facets
        vec3 cragN = safeNormalize3(N + vec3((dFine - 0.5) * 0.24, (strata - 0.5) * 0.20, (fissure - 0.4) * 0.22));
        float lit = max(0.0, dot(cragN, uMoonDir));
        float macroLit = max(0.0, dot(N, uMoonDir));

        // Crisp snow-vs-dark-granite slope shading:
        // Steep granite cliffs expose dark striated rock; wind-packed snow clings to ledges, couloirs & high cornices
        float snowLine = smoothstep(0.18, 0.72, h + (dCoarse - 0.5) * 0.22);
        float strataShelf = smoothstep(0.56, 0.86, strata) * smoothstep(0.32, 0.78, h) * 0.28;
        float slopeSnow = N.y * 1.08 + snowLine * 0.34 + couloir * 0.42 + ridge * 0.16 + strataShelf
                        + (dFine - 0.5) * 0.30 - fissure * 0.24;
        float snowCover = smoothstep(0.52, 0.76, slopeSnow);

        // Chiseled dark alpine granite with cool moonlit facet bounce & deep crag shadows
        vec3 cliffRock = uMtnRock * (0.48 + 0.72 * strata + 0.35 * dFine + lit * 1.38) * (0.80 + 0.28 * (1.0 - fissure))
                       + vec3(0.006, 0.012, 0.026) * (1.0 - macroLit);

        // Synced alpenglow / moonlit glacial snow matching env.js mountains (cool indigo shadows in Blue Hour!)
        float dusk = smoothstep(0.0, 0.28, uMtnSnow.r - uMtnSnow.b);
        vec3 shadeSnow = mix(uMtnSnow, vec3(0.114, 0.158, 0.326), dusk);
        vec3 glacierSnow = (shadeSnow * 0.34 + uMtnSnow * (0.78 * lit + 0.12 * macroLit)) * (0.84 + 0.20 * dFine);

        // Crisp wind-swept silver moonlit rim strictly on high jagged arêtes (never washing out cliff darks)
        float fres = safePow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
        float silverEdge = fres * smoothstep(0.04, 0.62, macroLit) * smoothstep(0.26, 0.86, h);
        float corniceGlint = ridge * snowCover * smoothstep(0.42, 0.90, h) * (0.24 + 0.76 * lit) * clamp(uMoonHalo, 0.35, 1.15);

        vec3 col = mix(cliffRock, glacierSnow, snowCover);
        col += (uMtnSnow * 0.98 + vec3(0.04, 0.06, 0.11)) * (silverEdge * 0.74 + corniceGlint * 0.28);

        // Subtle dark-sky silhouette edge rim in low-haze themes matching env.js
        float silverHaze = invSmooth(0.085, 0.30, uHazeAmt);
        float silRim = smoothstep(0.44, 0.94, 1.0 - abs(dot(N, V))) * smoothstep(14.0, 42.0, vW.y);
        col += vec3(0.020, 0.023, 0.028) * silverHaze * silRim;

        // True luminous Alpine aerial perspective & valley floor mist matching env.js seamlessly
        vec3 viewDir = safeNormalize3(vW - cameraPosition);
        vec3 horizonFog = fogHorizonColor(viewDir);
        float baseMist = exp(-max(0.0, vW.y - 3.0) * 0.072) * clamp(uHazeAmt * 1.15 + 0.10, 0.10, 0.72);
        vec3 alpineMist = mix(uHazeCol, max(horizonFog * 1.12, uHazeCol), 0.45);
        col = mix(col, alpineMist, clamp(baseMist, 0.0, 0.78));
        col = applyValleyMist(col, dist, vW, horizonFog);

        float attenuation = 1.0 - exp(-dist * uFogDen * 0.48);
        gl_FragColor = vec4(clamp(mix(col, horizonFog, attenuation), 0.0, 2.2), 1.0);
      }`,
  });

  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'Swiss Dolomite Alpine Hero Massifs';
  return mesh;
}

// Hallstatt-style distant Alpine Christmas village candlelight clusters (~128 terraced chalet windows
// snapped verbatim to rendered Hero Massif slopes & Near Alpine foothill benches; 1 lightweight Points draw call).
function buildAlpineVillageLights(horizonU) {
  const rnd = mulberry32(1701225);
  const vPts = Array.from({ length: 24 }, (_, i) => viaductPoint(-0.05 + 1.10 * (i / 23)));
  const clearOfLandmarks = (x, z) => {
    if (Math.hypot(x - 36, z + 96) < 20.5) return false; // Keep Hilltop Castle spire clean
    for (let i = 0; i <= 8; i++) {
      const gx = -85 + 12 * (i / 8), gz = -62 - 22 * (i / 8);
      if ((x - gx) ** 2 + (z - gz) ** 2 < 110.0) return false; // >10.5m clear of Western Gondola
    }
    for (let i = 0; i < vPts.length; i++) {
      const dx = x - vPts[i].x, dz = z - vPts[i].z;
      if (dx * dx + dz * dz < 100.0) return false; // >10m clear of Stone Viaduct
    }
    return true;
  };

  // Warm 3-tone Alpine hearth candlelight palette: warm amber, honey gold, candle ivory
  const PALETTE = [
    [1.00, 0.56, 0.18], // warm amber hearth
    [1.00, 0.76, 0.34], // honey gold chalet window
    [1.00, 0.92, 0.72], // candle ivory pane
  ];

  const placed = [];
  const positions = [];
  const colors = [];
  const meta = []; // [sizeScale, tempKind, phase, bright]

  const tooClose = (x, y, z, minDistSq) => {
    for (let i = 0; i < placed.length; i++) {
      const p = placed[i];
      const dx = p.x - x, dy = p.y - y, dz = p.z - z;
      if (dx * dx + dy * dy + dz * dz < minDistSq) return true;
    }
    return false;
  };

  const pushLight = (x, y, z, sizeScale, isHearthCenter = false) => {
    const tPick = isHearthCenter ? 2 : (rnd() < 0.42 ? 0 : rnd() < 0.80 ? 1 : 2);
    const base = PALETTE[tPick];
    const jitter = 0.94 + 0.12 * rnd();
    positions.push(x, y, z);
    colors.push(
      Math.min(1.0, base[0] * jitter),
      Math.min(1.0, base[1] * (0.94 + 0.10 * rnd())),
      Math.min(1.0, base[2] * (0.92 + 0.12 * rnd())),
    );
    meta.push(
      sizeScale * (isHearthCenter ? 1.24 : 0.86 + 0.30 * rnd()),
      tPick * 0.5,
      rnd() * Math.PI * 2,
      (isHearthCenter ? 1.02 : 0.72 + 0.30 * rnd()),
    );
    placed.push({ x, y, z });
  };

  // Helper: check Hero-camera (0, 2.35, 25.8) line-of-sight clears the near alpine ridge
  const clearsNearRidgeFromHero = (tx, ty, tz) => {
    const hx = 0.0, hy = 2.35, hz = 25.8;
    for (const frac of [0.58, 0.66, 0.74, 0.82]) {
      const sx = hx + (tx - hx) * frac;
      const sy = hy + (ty - hy) * frac;
      const sz = hz + (tz - hz) * frac;
      const r = Math.hypot(sx, sz);
      if (r > 106 && r < 186) {
        const eh = sampleAlpineHeight(sx, sz);
        if (eh.nearY > sy + 1.8) return false;
      }
    }
    return true;
  };

  // A) Grand Alpine Hero Massif Mid-Slope & High Snow-Bench Hamlets (exact rendered massif grid vertices!)
  // Snaps directly to evalHeroMassifPoint(ms, u, v) + 0.24m along exact outward surface normal N,
  // strictly proud of both nearRidge and farRidge so ZERO lights are buried or floating!
  const heroTerraceClusters = [
    // NW Bernese-Alpine Massif exposed courtyard-facing snow benches & mid-slope chalets
    { msIdx: 0, u0: -0.52, uSpan: 0.20, v0: -0.22, vSpan: 0.28, target: 6,  minY: 22, maxY: 62 },
    { msIdx: 0, u0: -0.18, uSpan: 0.22, v0: -0.20, vSpan: 0.28, target: 7,  minY: 24, maxY: 64 },
    { msIdx: 0, u0:  0.18, uSpan: 0.22, v0: -0.20, vSpan: 0.28, target: 7,  minY: 24, maxY: 64 },
    { msIdx: 0, u0:  0.48, uSpan: 0.20, v0: -0.22, vSpan: 0.28, target: 5,  minY: 20, maxY: 56 },
    // NE Dolomite-Engadin Massif exposed courtyard-facing benches framing Castle & NE skyline
    { msIdx: 1, u0: -0.44, uSpan: 0.20, v0: -0.22, vSpan: 0.28, target: 5,  minY: 20, maxY: 54 },
    { msIdx: 1, u0: -0.08, uSpan: 0.22, v0: -0.20, vSpan: 0.28, target: 7,  minY: 24, maxY: 64 },
    { msIdx: 1, u0:  0.26, uSpan: 0.22, v0: -0.20, vSpan: 0.28, target: 7,  minY: 24, maxY: 64 },
    { msIdx: 1, u0:  0.54, uSpan: 0.20, v0: -0.22, vSpan: 0.28, target: 5,  minY: 20, maxY: 58 },
    // Central High-Glacier Saddle Refuge Village (glinting in the alpine pass behind Palace Dome)
    { msIdx: 2, u0: -0.32, uSpan: 0.24, v0: -0.20, vSpan: 0.28, target: 5,  minY: 20, maxY: 50 },
    { msIdx: 2, u0:  0.28, uSpan: 0.24, v0: -0.20, vSpan: 0.28, target: 5,  minY: 20, maxY: 50 },
  ];

  for (const cl of heroTerraceClusters) {
    const ms = HERO_MASSIF_SPECS[cl.msIdx];
    let count = 0;
    for (let attempt = 0; attempt < cl.target * 50 && count < cl.target; attempt++) {
      // Snap (u, v) to exact PlaneGeometry vertex grid so point sits on an actual massif mesh vertex
      const rawU = cl.u0 + (rnd() - 0.5) * 2.0 * cl.uSpan;
      const rawV = cl.v0 + (rnd() - 0.5) * 2.0 * cl.vSpan;
      const iu = Math.round(((rawU * 0.5) + 0.5) * ms.segW);
      const iv = Math.round(((rawV * 0.5) + 0.5) * ms.segD);
      if (iu <= 2 || iu >= ms.segW - 2 || iv <= 2 || iv >= ms.segD - 2) continue;
      const u = (iu / ms.segW) * 2.0 - 1.0;
      const v = (iv / ms.segD) * 2.0 - 1.0;

      const pt = evalHeroMassifPoint(ms, u, v);
      // Strictly on courtyard-facing front slope, inside alpine village altitude band
      if (pt.dv >= -0.04 || pt.skirtMask < 0.25 || pt.y < cl.minY || pt.y > cl.maxY) continue;

      const envH = sampleAlpineHeight(pt.x, pt.z);
      if (pt.y <= Math.max(envH.groundY, envH.nearY, envH.farY) + 1.5) continue;

      const nrm = evalHeroMassifNormal(ms, u, v);
      const rXZ = Math.hypot(pt.x, pt.z) || 1;
      const faceCourtyard = (nrm.x * (-pt.x) + nrm.z * (-pt.z)) / rXZ;
      if (nrm.y < 0.24 || faceCourtyard < 0.14) continue;
      if (!clearsNearRidgeFromHero(pt.x, pt.y, pt.z)) continue;

      const px = pt.x + nrm.x * 0.24;
      const py = pt.y + nrm.y * 0.24;
      const pz = pt.z + nrm.z * 0.24;
      if (tooClose(px, py, pz, 11.5)) continue;

      pushLight(px, py, pz, 1.22, count === 0);
      count++;
    }
  }

  // B) Hallstatt Valley-Foot & Mid-Bench Tiered Chalet Hamlets on the Near Alpine Ridge
  // Snapped verbatim to exact rendered near-ridge grid vertices via alpineFoothillVertex(deg, r).
  const foothillVillages = [
    // Prominent Hero-visible NW & NE Hallstatt hillside chalet terraces flanking the Palace vista
    { deg: -52, r: 129, spreadDeg: 5.5, spreadR: 9.0, target: 8,  minY: 6.5, maxY: 27.0 },
    { deg: -38, r: 132, spreadDeg: 5.2, spreadR: 9.0, target: 9,  minY: 7.5, maxY: 28.0 },
    { deg: -25, r: 129, spreadDeg: 4.8, spreadR: 8.0, target: 7,  minY: 6.0, maxY: 24.0 },
    { deg: -12, r: 128, spreadDeg: 4.5, spreadR: 7.5, target: 5,  minY: 6.0, maxY: 22.0 },
    { deg:  24, r: 134, spreadDeg: 4.8, spreadR: 8.0, target: 7,  minY: 7.5, maxY: 24.0 },
    { deg:  38, r: 132, spreadDeg: 5.5, spreadR: 9.0, target: 9,  minY: 7.5, maxY: 27.0 },
    { deg:  52, r: 129, spreadDeg: 5.5, spreadR: 9.0, target: 8,  minY: 6.5, maxY: 26.5 },
    // Scenic East, West & South alpine amphitheater hamlets for 360° orbit depth
    { deg:  74, r: 127, spreadDeg: 6.5, spreadR: 7.5, target: 5,  minY: 6.0, maxY: 23.0 },
    { deg: 132, r: 126, spreadDeg: 6.5, spreadR: 7.0, target: 4,  minY: 6.5, maxY: 21.0 },
    { deg: -132, r: 126, spreadDeg: 6.5, spreadR: 7.0, target: 4, minY: 6.5, maxY: 21.0 },
    { deg: -74, r: 126, spreadDeg: 6.0, spreadR: 7.0, target: 5,  minY: 6.5, maxY: 22.0 },
  ];

  for (const fv of foothillVillages) {
    let count = 0;
    for (let attempt = 0; attempt < fv.target * 18 && count < fv.target; attempt++) {
      // Arrange chalet windows along cozy terraced contour strips
      const rowT = (count % 3) - 1;
      const deg = fv.deg + (rnd() - 0.5) * 2.0 * fv.spreadDeg;
      const r = fv.r + rowT * 3.4 + (rnd() - 0.5) * fv.spreadR;
      const v = alpineFoothillVertex(deg, r);
      if (!v.onFront || v.y < fv.minY || v.y > fv.maxY) continue;
      if (!clearOfLandmarks(v.x, v.z)) continue;
      const envH = sampleAlpineHeight(v.x, v.z);
      if (v.y <= envH.groundY + 0.55) continue;

      const px = v.x;
      const py = v.y + 0.16; // 16cm proud of exact mountain vertex -> zero z-fight, zero float
      const pz = v.z;
      if (tooClose(px, py, pz, 7.5)) continue;

      pushLight(px, py, pz, 0.96, count === 0);
      count++;
    }
  }

  const lightCount = placed.length;
  const vGeo = new THREE.BufferGeometry();
  vGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  vGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  vGeo.setAttribute('aVillage', new THREE.Float32BufferAttribute(meta, 4));

  const vMat = new THREE.ShaderMaterial({
    uniforms: horizonU,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 aVillage;
      uniform float uPixel;
      varying vec3 vTintCol;
      varying float vDist, vTemp, vPhase, vBright;
      void main() {
        vec4 mv = viewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = max(-mv.z, 1.0);
        vDist = d;
        vTintCol = color;
        vTemp = aVillage.y;
        vPhase = aVillage.z;
        vBright = aVillage.w;
        gl_PointSize = clamp((1.08 * aVillage.x) / (d * max(uPixel, 1e-5)), 3.2, 11.2);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform vec3 uWindowTint;
      uniform float uTime, uWindowGain, uFogDen, uDawnFactor;
      varying vec3 vTintCol;
      varying float vDist, vTemp, vPhase, vBright;
      void main() {
        vec2 q = (gl_PointCoord - 0.5) * 2.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        // Cozy chalet candlelight window silhouette: soft rounded warm core + gentle mountain-air halo
        float pane = invSmooth(0.24, 0.58, abs(q.x)) * invSmooth(0.20, 0.54, abs(q.y));
        float core = exp(-r2 * 13.5);
        float halo = exp(-r2 * 3.4) * 0.34;
        // Gentle asynchronous candle hearth shimmer (tranquil Hallstatt Christmas Eve glow)
        float flick = 0.85
          + 0.10 * sin(uTime * (1.15 + vTemp * 0.95) + vPhase)
          + 0.05 * sin(uTime * (2.55 + vTemp * 1.25) + vPhase * 2.13);
        float fogK = exp(-vDist * uFogDen * 0.36) * smoothstep(38.0, 62.0, vDist);
        // Smoothly fades to near-invisible whisper in Dawn theme while glowing serenely across all 4 night themes
        float dawnFade = mix(1.0, 0.06, clamp(uDawnFactor, 0.0, 1.0));
        float nightGain = mix(0.84, 1.12, clamp(uWindowGain, 0.5, 1.25));
        vec3 warmBase = mix(vTintCol, uWindowTint, 0.20);
        vec3 col = mix(warmBase, vec3(1.0, 0.96, 0.84), core * 0.48);
        float alpha = (core * 1.18 + pane * 0.34 + halo) * vBright * flick * nightGain * fogK * dawnFade;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(clamp(col * alpha, 0.0, 2.05), 1.0);
      }`,
  });

  const points = new THREE.Points(vGeo, vMat);
  points.name = 'Alpine Village Candlelight Clusters';
  points.frustumCulled = false;

  return { points, count: lightCount };
}

export function buildGrandHorizon(scene, fogUniforms = defaultFogUniforms) {
  const th = THEMES[0];
  const fog = fogUniforms ?? defaultFogUniforms;
  const group = new THREE.Group();
  group.name = 'Grand Inhabited Alpine Horizon';

  const horizonU = {
    ...fog,
    uTime: { value: 0 },
    uPixel: { value: 0.001 },
    uMoonDir: { value: MOON_DIR },
    uMtnSnow: { value: new THREE.Color(...th.mtnSnow) },
    uMtnRock: { value: new THREE.Color(...th.mtnRock) },
    uHazeCol: { value: new THREE.Color(...th.hazeCol) },
    uHazeAmt: { value: th.hazeAmt },
    uWindowTint: { value: new THREE.Color(...th.windowTint) },
    uWindowGain: { value: th.windowGain },
    uBulbA: { value: new THREE.Color(...th.bulbA) },
    uAurora: { value: th.aurora },
    uMoonHalo: { value: th.moonHalo },
    uDawnFactor: { value: 0.0 },
  };

  const heroPeaks = buildAlpineHeroPeaks(horizonU);
  const viaduct = buildViaduct(horizonU);
  const hamlets = buildAlpineHamlets(horizonU);
  const alpineVillage = buildAlpineVillageLights(horizonU);
  const valleyHaze = buildValleyHorizonHaze(horizonU);
  group.add(heroPeaks, viaduct.group, hamlets, alpineVillage.points, valleyHaze);
  if (scene) scene.add(group);

  const colorMap = {
    mtnSnow: horizonU.uMtnSnow,
    mtnRock: horizonU.uMtnRock,
    hazeCol: horizonU.uHazeCol,
    windowTint: horizonU.uWindowTint,
    bulbA: horizonU.uBulbA,
  };
  const colorKeys = Object.keys(colorMap);

  let manualDawn = null;
  function setDawnFactor(f) {
    if (typeof f === 'number' && Number.isFinite(f)) {
      const clamped = Math.min(1, Math.max(0, f));
      manualDawn = clamped;
      horizonU.uDawnFactor.value = clamped;
    } else if (f === null || f === undefined) {
      manualDawn = null;
    }
  }

  function update(t = 0, dt = 0.016, themeState = null, pixel = 0.001) {
    horizonU.uTime.value = t;
    if (pixel > 0 && Number.isFinite(pixel)) horizonU.uPixel.value = pixel;
    if (themeState) {
      for (const key of colorKeys) {
        const rgb = themeState[key];
        if (rgb) colorMap[key].value.fromArray(rgb);
      }
      if (typeof themeState.hazeAmt === 'number') horizonU.uHazeAmt.value = themeState.hazeAmt;
      if (typeof themeState.windowGain === 'number') horizonU.uWindowGain.value = themeState.windowGain;
      if (typeof themeState.aurora === 'number') horizonU.uAurora.value = themeState.aurora;
      if (typeof themeState.moonHalo === 'number') horizonU.uMoonHalo.value = themeState.moonHalo;
      if (manualDawn === null) {
        if (typeof themeState.dawnFactor === 'number' && Number.isFinite(themeState.dawnFactor)) {
          horizonU.uDawnFactor.value = Math.min(1, Math.max(0, themeState.dawnFactor));
        } else {
          const isDawn = themeState.name === '晨曦雪霁'
            || (typeof themeState.moonHalo === 'number' && themeState.moonHalo <= 0.15
              && Array.isArray(themeState.mtnSnow) && themeState.mtnSnow[0] > 0.72);
          horizonU.uDawnFactor.value = isDawn ? 1.0 : 0.0;
        }
      }
    }
    if (manualDawn !== null) horizonU.uDawnFactor.value = manualDawn;
    viaduct.updateExpress(t);
  }

  return {
    group,
    update,
    setDawnFactor,
    getDawnFactor: () => horizonU.uDawnFactor.value,
    alpineLightsCount: alpineVillage.count,
    alpineVillageLights: alpineVillage.points,
    reflectionProxies: [],
  };
}
