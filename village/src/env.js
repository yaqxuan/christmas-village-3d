// Sky (stars, milky way, moon, aurora), high-contrast snowy ground with cobblestone outer plaza & mirror-ice
// skating rink, fractal ridged-noise Alpine mountain range, snow-flocked multi-tier pine forest, snowfall, bokeh.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, GLSL_COMMON } from './util.js';

export const MOON_DIR = new THREE.Vector3(0.24, 0.35, -1).normalize();
export const FOG = /* glsl */`
uniform vec3 uFogCol; uniform float uFogDen;
vec3 applyFog(vec3 col, float dist) { float f = 1.0 - exp(-safePow(dist * uFogDen, 1.48)); return mix(col, uFogCol, clamp(f, 0.0, 1.0)); }
`;
export const fogUniforms = { uFogCol: { value: new THREE.Color(0.005, 0.010, 0.024) }, uFogDen: { value: 0.0086 } };
export const MAX_POOLS = 32;

export function buildEnv(scene, textures) {
  const out = {};
  // ---------------------------------------------------------------- sky
  const skyU = { uMoonDir: { value: MOON_DIR }, uTime: { value: 0 }, uAurora: { value: 0.22 }, uMoonPulse: { value: 0 }, uSky: { value: new THREE.Color(0.002, 0.005, 0.016) } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(520, 64, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: skyU,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform vec3 uMoonDir, uSky; uniform float uTime, uAurora, uMoonPulse; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 top = uSky, hor = uSky * 2.8 + vec3(0.009, 0.014, 0.032);
        vec3 col = mix(hor, top, smoothstep(-0.05, 0.58, h));
        // Diagonal Milky Way band
        vec3 mwN = normalize(vec3(0.55, 0.56, 0.62));
        float dm = dot(d, mwN) * 5.0;
        float band = exp(-(dm * dm));
        float mw = band * (0.55 + 0.45 * vnoise(d.xz * 9.0 + d.y * 4.0)) * (1.0 - 0.6 * smoothstep(0.55, 0.8, vnoise(d.xy * 14.0)));
        col += vec3(0.032, 0.042, 0.082) * mw * smoothstep(0.0, 0.22, h);
        // Subtle shimmering emerald-violet northern lights
        if (uAurora > 0.001 && h > 0.0) {
          float az = atan(d.x, -d.z + 1e-6);
          float wave = sin(az * 3.0 + uTime * 0.14) * 0.055 + sin(az * 7.0 - uTime * 0.21) * 0.026;
          float y0 = 0.20 + wave;
          float curtain = smoothstep(y0 - 0.02, y0 + 0.03, h) * exp(-max(0.0, h - y0) * 5.5);
          float rays = 0.56 + 0.44 * vnoise(vec2(az * 26.0, uTime * 0.32));
          vec3 ac = mix(vec3(0.08, 0.95, 0.62), vec3(0.52, 0.28, 1.0), smoothstep(0.0, 0.25, h - y0));
          col += ac * curtain * rays * 0.34 * uAurora * smoothstep(-0.6, 0.2, -d.z);
        }
        // Luminous Moon with subtle lunar maria + soft atmospheric halo
        float md = dot(d, uMoonDir); float ang = acos(clamp(md, -0.9999, 0.9999)); float R = 0.031;
        float disc = smoothstep(R + 0.0012, R - 0.0012, ang);
        vec3 tang = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0))); vec3 bit = cross(tang, uMoonDir);
        vec2 mp = vec2(dot(d, tang), dot(d, bit)) / R;
        float maria = vnoise(mp * 2.3 + 3.0) * 0.6 + vnoise(mp * 5.0) * 0.4;
        float limb = sqrt(max(0.0, 1.0 - dot(mp, mp)));
        vec3 moon = vec3(1.0, 0.96, 0.88) * (0.72 + 0.28 * limb) * (1.0 - 0.34 * smoothstep(0.45, 0.75, maria));
        float ha = (ang - 0.11) * 38.0;
        float mpulse = clamp(uMoonPulse, 0.0, 1.5);
        float ha2 = (ang - (0.06 + mpulse * 0.09)) * 42.0;
        col += vec3(0.22, 0.30, 0.55) * exp(-ang * 6.5) * (0.05 + mpulse * 0.10) + vec3(0.5, 0.56, 0.75) * exp(-ang * 28.0) * (0.075 + mpulse * 0.12);
        col += vec3(0.55, 0.62, 0.82) * exp(-(ha * ha)) * (0.022 + mpulse * 0.06);
        col += vec3(0.95, 0.84, 0.58) * exp(-(ha2 * ha2)) * mpulse * 0.14;
        col = mix(col, moon * (1.15 + mpulse * 0.22), disc);
        // Crisp multi-colored starfield
        if (h > -0.02) {
          vec3 sd = d * 280.0; vec3 c = floor(sd); float hs = hash31(c);
          float th = 0.9920 - band * 0.0065;
          if (hs > th) {
            vec3 f = fract(sd) - 0.5; float r = length(f.xy + f.z * 0.3);
            float tw = 0.6 + 0.4 * sin(uTime * (1.0 + hs * 7.0) + hs * 50.0);
            float b = smoothstep(0.22, 0.0, r) * (hs - th) / (1.0 - th) * tw;
            vec3 sc = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.86, 0.68), step(0.5, fract(hs * 97.0)));
            col += sc * b * 1.75 * smoothstep(-0.02, 0.15, h) * (1.0 - disc);
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  out.skyU = skyU;

  // ---------------------------------------------------------------- ground: mirror-ice rink + cobblestone plaza + snow hills
  const pools = []; for (let i = 0; i < MAX_POOLS; i++) pools.push(new THREE.Vector4(0, -100, 0, 0));
  const poolCols = []; for (let i = 0; i < MAX_POOLS; i++) poolCols.push(new THREE.Vector3(1, 0.6, 0.3));
  const groundU = {
    ...fogUniforms,
    uMoonDir: { value: MOON_DIR },
    uPools: { value: pools },
    uPoolCols: { value: poolCols },
    uTime: { value: 0 },
    uTreeGlow: { value: 0 },
    uBulbA: { value: new THREE.Color(1, 0.62, 0.24) },
    uCobble: { value: textures.cobble },
  };
  const gGeo = new THREE.PlaneGeometry(420, 420, 340, 340); gGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(gGeo, new THREE.ShaderMaterial({
    uniforms: groundU,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      varying vec3 vW; varying vec3 vN;
      float hgt(vec2 p){ float r = length(p); float flat0 = smoothstep(14.5, 36.0, r);
        return (vnoise(p * 0.055) * 2.9 + vnoise(p * 0.19) * 0.55) * flat0 + vnoise(p * 0.9) * 0.035 * smoothstep(12.0, 14.0, r); }
      void main(){
        vec3 p = position; p.y = hgt(p.xz) - 0.02;
        float e = 0.15;
        vN = normalize(vec3(hgt(p.xz - vec2(e,0)) - hgt(p.xz + vec2(e,0)), 2.0 * e, hgt(p.xz - vec2(0,e)) - hgt(p.xz + vec2(0,e))));
        vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      ${FOG}
      uniform vec3 uMoonDir, uBulbA; uniform vec4 uPools[${MAX_POOLS}]; uniform vec3 uPoolCols[${MAX_POOLS}];
      uniform float uTime, uTreeGlow; uniform sampler2D uCobble;
      varying vec3 vW; varying vec3 vN;
      void main(){
        vec3 V = normalize(cameraPosition - vW);
        float ndl = max(dot(vN, uMoonDir), 0.0);
        // Deep velvet midnight snow base
        vec3 snowCol = vec3(0.011, 0.017, 0.038) + vec3(0.058, 0.080, 0.145) * ndl;
        float r = length(vW.xz);

        // Snow-dusted cobblestone outer plaza (r = 10.6..20.5) using GPT cobblestone texture
        float cobMask = smoothstep(10.4, 11.4, r) * smoothstep(23.0, 16.5, r);
        vec3 cobTex = texture2D(uCobble, vW.xz * 0.30).rgb;
        vec3 cobCol = cobTex * (vec3(0.045, 0.060, 0.105) + vec3(0.10, 0.12, 0.19) * ndl);
        vec3 col = mix(snowCol, cobCol, cobMask * 0.88);

        // Mirror-ice skating rink ring around tree & train (r = 4.6..11.4): deep glossy sapphire ice reflecting gold
        float iceRing = smoothstep(4.4, 5.2, r) * smoothstep(11.6, 10.6, r);
        float scratch = vnoise(vW.xz * 2.6) * 0.45 + vnoise(vW.xz * 12.0) * 0.35 + abs(sin(r * 5.2 + vnoise(vW.xz * 1.4) * 3.0)) * 0.2;
        float fres = safePow(1.0 - clamp(V.y, 0.0, 1.0), 2.1);
        vec3 iceBase = vec3(0.007, 0.017, 0.044) + vec3(0.045, 0.088, 0.175) * fres * (0.65 + 0.45 * scratch);

        // Crisp vertical shimmer reflections of the golden Christmas tree & ornaments on dark polished ice
        vec2 toCam = normalize(cameraPosition.xz + vec2(1e-5));
        vec2 dirP = normalize(vW.xz + vec2(1e-5));
        float align = max(dot(dirP, toCam), 0.0);
        float wideGlow = safePow(align, 2.0) * exp(-((r - 7.8) * (r - 7.8)) * 0.09);
        float streak1 = safePow(align, 6.0) * exp(-((r - 8.4) * (r - 8.4)) * 0.13);
        float glitterLine = 0.48 + 0.52 * sin(r * 9.0 - uTime * 0.9) * sin(vW.x * 5.4 + vW.z * 4.2 + uTime * 1.5);
        float frostBreak = 0.62 + 0.48 * scratch;
        vec3 treeRefl = uBulbA * (wideGlow * 0.38 + streak1 * 0.62 * glitterLine) * uTreeGlow * (0.60 + 0.70 * fres) * frostBreak;
        float ornHint = safePow(align, 4.5) * safePow(0.5 + 0.5 * sin(vW.x * 2.4 - vW.z * 2.7 + uTime * 0.6), 3.5) * wideGlow;
        treeRefl += vec3(0.95, 0.18, 0.14) * ornHint * uTreeGlow * 0.24;
        // Cool silvery moon reflection across the ice
        vec2 moonHor = normalize(uMoonDir.xz + vec2(1e-5));
        float mAlign = max(dot(-dirP, moonHor), 0.0);
        vec3 moonRefl = vec3(0.28, 0.38, 0.62) * safePow(mAlign, 7.0) * fres * 0.42;

        col = mix(col, iceBase + treeRefl + moonRefl, iceRing * 0.92);

        // Carved stone/gold rim dividing ice rink from cobblestone walkway
        float re = (r - 11.2) * 3.2;
        col += vec3(0.95, 0.72, 0.38) * 0.055 * exp(-(re * re));

        // Warm light pools (keep ice ring dark & glossy so golden reflections pop with strong contrast!)
        vec3 pl = vec3(0.0);
        for (int i = 0; i < ${MAX_POOLS}; i++) {
          vec4 P = uPools[i]; if (P.w <= 0.0) continue;
          vec3 dv = vW - P.xyz; float d2 = dot(dv, dv);
          pl += uPoolCols[i] * P.w / (1.0 + d2 * 0.54);
        }
        float cobSpec = mix(1.0, 0.75 + 0.65 * dot(cobTex, vec3(0.333)), cobMask);
        float iceDarken = mix(1.0, 0.48 + 0.52 * fres * frostBreak, iceRing);
        col += min(pl, vec3(0.96)) * (0.56 + 0.30 * ndl) * cobSpec * iceDarken;

        // Sparkling ice/snow diamond dust
        vec2 cell = floor(vW.xz * 24.0); float hs = hash21(cell);
        float view = floor(dot(V, vec3(17.0, 11.0, 13.0)) * 2.0);
        float g = step(0.9960, hash21(cell + view * 0.37)) * step(0.45, hs);
        float dist = length(cameraPosition - vW);
        col += (vec3(0.68, 0.78, 1.0) * 0.72 + pl * 3.0) * g * smoothstep(44.0, 5.0, dist);
        col = applyFog(col, dist);
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  scene.add(ground); out.groundU = groundU; out.pools = pools; out.poolCols = poolCols;

  // ---------------------------------------------------------------- sculpted fractal ridged-noise Alpine mountain range
  {
    const fbmRidge = (x, z) => {
      const n2 = (px, pz) => {
        const ix = Math.floor(px), iz = Math.floor(pz);
        const fx = px - ix, fz = pz - iz;
        const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
        const h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
        const a = h(ix, iz), b = h(ix + 1, iz), c = h(ix, iz + 1), d = h(ix + 1, iz + 1);
        return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
      };
      let v = 0, amp = 0.55, freq = 1.0;
      for (let o = 0; o < 5; o++) {
        const n = 1.0 - Math.abs(n2(x * freq, z * freq) * 2.0 - 1.0);
        v += n * n * amp; freq *= 2.08; amp *= 0.48;
      }
      return v;
    };
    const buildRidgeRing = (rIn, rOut, maxH, segA, segR, seedOff) => {
      const geo = new THREE.PlaneGeometry(1, 1, segA, segR);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i) + 0.5; // 0..1 around angle
        const v = pos.getY(i) + 0.5; // 0..1 radial
        const a = u * Math.PI * 2;
        const r = rIn + (rOut - rIn) * v;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const envR = Math.sin(v * Math.PI); // 0 at inner & outer skirt, peak in middle
        const ridge = fbmRidge(x * 0.015 + seedOff, z * 0.015 - seedOff * 0.7);
        // Dramatic alpine peaks framing the sky, slightly lower directly behind tree top so orb shines clear
        const backOpen = 1.0 - 0.34 * Math.exp(-Math.pow(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2)) * 2.4, 2));
        const y = -2.5 + Math.pow(Math.max(0, ridge), 1.35) * maxH * Math.pow(envR, 0.85) * backOpen;
        pos.setXYZ(i, x, y, z);
      }
      geo.computeVertexNormals();
      return geo;
    };
    const mGeo = mergeGeometries([
      buildRidgeRing(64, 138, 42, 160, 14, 1.3),
      buildRidgeRing(115, 225, 78, 180, 16, 7.9),
    ]);
    const mountains = new THREE.Mesh(mGeo, new THREE.ShaderMaterial({
      uniforms: { ...fogUniforms, uMoonDir: { value: MOON_DIR } },
      vertexShader: `varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */`${GLSL_COMMON}${FOG} uniform vec3 uMoonDir; varying vec3 vW; varying vec3 vN;
        void main(){
          vec3 N = normalize(vN);
          float ndl = max(dot(N, uMoonDir), 0.0);
          float slope = clamp(N.y, 0.0, 1.0);
          float detail = vnoise(vW.xz * 0.09) * 0.6 + vnoise(vW.xz * 0.24) * 0.4;
          // Snow settles on ridges, flatter ledges, and higher elevations; steep cliffs show dark blue alpine slate
          float snowMask = smoothstep(0.46, 0.78, slope + (vW.y / 65.0) * 0.38 + (detail - 0.5) * 0.28);
          vec3 rock = vec3(0.010, 0.016, 0.036) + vec3(0.026, 0.038, 0.072) * ndl;
          vec3 snow = vec3(0.055, 0.080, 0.145) + vec3(0.18, 0.23, 0.36) * ndl;
          vec3 c = mix(rock, snow, snowMask);
          // Soft misty blue alpine valley haze clinging near the base of the mountains
          float mist = exp(-max(0.0, vW.y - 3.0) * 0.09) * 0.32;
          c = mix(c, vec3(0.035, 0.055, 0.105), mist);
          float f = 1.0 - exp(-length(cameraPosition - vW) * 0.0042);
          gl_FragColor = vec4(mix(c, uFogCol * 1.55, f * 0.72), 1.0);
        }`,
    }));
    scene.add(mountains);
  }

  // ---------------------------------------------------------------- lush snow-flocked multi-tier pine forest
  const rnd = mulberry32(77);
  const parts = [];
  for (let i = 0; i < 7; i++) {
    const f = i / 6;
    const r = (1.0 - f * 0.78) * 0.50;
    const hh = 0.30 - f * 0.06;
    const c = new THREE.ConeGeometry(r, hh, 11, 2, true);
    // Gently ruffle the lower skirt vertices so pine boughs look natural & drooping
    const p = c.attributes.position;
    for (let k = 0; k < p.count; k++) {
      if (p.getY(k) < 0) {
        const ang = Math.atan2(p.getZ(k), p.getX(k));
        const ruffle = 1.0 + 0.16 * Math.sin(ang * 5.0 + i * 2.1);
        p.setX(k, p.getX(k) * ruffle); p.setZ(k, p.getZ(k) * ruffle);
        p.setY(k, p.getY(k) - 0.025 * Math.cos(ang * 5.0 + i * 1.7));
      }
    }
    c.computeVertexNormals();
    c.translate(0, 0.18 + i * 0.125 + hh / 2, 0);
    parts.push(c.toNonIndexed());
  }
  const trunkG = new THREE.CylinderGeometry(0.035, 0.055, 0.25, 6); trunkG.translate(0, 0.12, 0); parts.push(trunkG.toNonIndexed());
  const firGeo = mergeGeometries(parts);
  const N = 600;
  const forest = new THREE.InstancedMesh(firGeo, new THREE.ShaderMaterial({
    uniforms: { ...fogUniforms, uMoonDir: { value: MOON_DIR } },
    vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`${GLSL_COMMON}${FOG} uniform vec3 uMoonDir; varying vec3 vN; varying vec3 vW;
      void main(){ float ndl = max(dot(vN, uMoonDir), 0.0);
        vec3 col = vec3(0.004, 0.014, 0.016) + vec3(0.012, 0.036, 0.044) * ndl;
        float snow = smoothstep(0.18, 0.66, vN.y + sin(vW.x * 2.9 + vW.y * 5.1) * sin(vW.z * 2.5 - vW.y * 3.9) * 0.22);
        col = mix(col, vec3(0.085, 0.115, 0.195) * (0.42 + ndl), snow * 0.85);
        gl_FragColor = vec4(applyFog(col, length(cameraPosition - vW)), 1.0); }`,
  }), N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pv = new THREE.Vector3();
  let placed = 0;
  while (placed < N) {
    const a = rnd() * Math.PI * 2; const r = 32 + Math.pow(rnd(), 0.72) * 86;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    // Keep clear of Ferris wheel & hilltop castle ridge sightline
    if (Math.hypot(x - 20.5, z + 23.5) < 9.5) continue;
    const sc = (4.5 + rnd() * 8.5) * (0.7 + r / 120);
    pv.set(x, -0.3, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28); s.set(sc * (0.8 + rnd() * 0.35), sc, sc * (0.8 + rnd() * 0.35));
    m.compose(pv, q, s); forest.setMatrixAt(placed++, m);
  }
  forest.frustumCulled = false; scene.add(forest);

  // ---------------------------------------------------------------- snowfall + foreground bokeh
  const NS = 14000; const sp = new Float32Array(NS * 3), sa = new Float32Array(NS * 4);
  for (let i = 0; i < NS; i++) { sp.set([(rnd() - 0.5) * 85, rnd() * 36, (rnd() - 0.5) * 85], i * 3); sa.set([0.5 + rnd() * 0.8, rnd() * 6.28, rnd(), 0.5 + rnd()], i * 4); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('aS', new THREE.BufferAttribute(sa, 4));
  const snowU = { uTime: { value: 0 }, uPixel: { value: 0.001 }, uAmt: { value: 0.58 }, uWind: { value: 0.25 }, uFall: { value: 0 } };
  const snow = new THREE.Points(sg, new THREE.ShaderMaterial({
    uniforms: snowU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aS; uniform float uTime, uPixel, uAmt, uWind, uFall; varying float vA;
      void main(){ vec3 p = position;
        p.y = mod(p.y - uFall * aS.x * 0.9, 36.0) - 1.0;
        p.x += sin(uTime * 0.5 * aS.w + aS.y) * 0.6 + uFall * uWind; p.x = mod(p.x + 42.5, 85.0) - 42.5;
        p.z += cos(uTime * 0.4 * aS.w + aS.y) * 0.5;
        vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        float d = max(-mv.z, 0.1); gl_PointSize = clamp(0.07 * aS.w / (d * uPixel), 1.0, 14.0);
        vA = smoothstep(70.0, 8.0, d) * smoothstep(0.5, 2.0, d) * (0.5 + 0.5 * aS.z) * step(aS.z, uAmt); }`,
    fragmentShader: `varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.2, r) * vA; if (a < 0.004) discard; gl_FragColor = vec4(vec3(0.66, 0.74, 0.90) * a, 1.0); }`,
  }));
  snow.frustumCulled = false; scene.add(snow); out.snowU = snowU;

  const NB = 56; const bkp = new Float32Array(NB * 3), bka = new Float32Array(NB * 4);
  for (let i = 0; i < NB; i++) { bkp.set([(rnd() - 0.5) * 7, rnd() * 6, -1.8 - rnd() * 5], i * 3); bka.set([0.15 + rnd() * 0.28, rnd() * 6.28, rnd(), 0], i * 4); }
  const bkg = new THREE.BufferGeometry(); bkg.setAttribute('position', new THREE.BufferAttribute(bkp, 3)); bkg.setAttribute('aS', new THREE.BufferAttribute(bka, 4));
  const bokeh = new THREE.Points(bkg, new THREE.ShaderMaterial({
    uniforms: snowU, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aS; uniform float uFall, uTime, uPixel, uAmt; varying float vA;
      void main(){ vec3 p = position; p.y = mod(p.y - uFall * aS.x, 6.0) - 3.0; p.x += sin(uTime * 0.6 + aS.y) * 0.25;
        p.x *= -p.z * 0.45; p.y *= -p.z * 0.3;
        gl_Position = projectionMatrix * vec4(p, 1.0); gl_PointSize = clamp(0.095 / (max(-p.z, 0.2) * uPixel), 4.0, 115.0); vA = (0.045 + 0.065 * aS.z) * min(1.0, uAmt * 1.5); }`,
    fragmentShader: `varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = (smoothstep(1.0, 0.75, r) * 0.7 + 0.3 * smoothstep(1.0, 0.0, r)) * vA; if (a < 0.003) discard; gl_FragColor = vec4(vec3(0.92, 0.84, 0.74) * a, 1.0); }`,
  }));
  bokeh.frustumCulled = false; bokeh.renderOrder = 10; scene.add(bokeh);

  out.update = (t, dt, pixel, glow, bulbA) => {
    skyU.uTime.value = t; groundU.uTime.value = t; snowU.uTime.value = t; snowU.uPixel.value = pixel;
    groundU.uTreeGlow.value = glow; groundU.uBulbA.value.setRGB(...bulbA);
    snowU.uFall.value += dt * (0.8 + snowU.uAmt.value * 0.8);
  };
  return out;
}
