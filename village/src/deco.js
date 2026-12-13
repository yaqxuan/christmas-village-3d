// Decorations: filigree hand-painted glass baubles, 5 tiers of golden bead swags, glowing wax tree candles,
// clickable 3-ring astrolabe nebula glass-orb topper, and clickable gift boxes + warm gift lanterns.
import * as THREE from 'three';
import { H, I, ORB_Y, GOLDEN, mulberry32, treeRadius, timeAtU, uAtY, clamp, smooth, easeOut, mix, GLSL_COMMON } from './util.js';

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
  const ki = clamp((S.intro - tA) / 0.95); const ci = 1 - ki * ki * (3 - 2 * ki);
  let chaos = Math.max(ci, S.gal);
  galaxyJS(s1, s2, s3, S, _g);
  out[0] = mix(tx, _g[0], chaos); out[1] = mix(ty, _g[1], chaos); out[2] = mix(tz, _g[2], chaos);
  out[1] -= 6; rotY(out, chaos * (1 - chaos) * 2.4); out[1] += 6;
  heartJS((s1 * 3.7 + s2) % 1, s2, s3, S, _h);
  let hk = clamp(S.heart * 1.25 - s3 * 0.25); hk = hk * hk * (3 - 2 * hk);
  out[0] = mix(out[0], _h[0], hk); out[1] = mix(out[1], _h[1], hk); out[2] = mix(out[2], _h[2], hk);
  return Math.max(chaos, hk);
}

const pop = (t, t0, d = 0.45) => { const k = clamp((t - t0) / d); if (k <= 0) return 0; return 1 + Math.sin(k * Math.PI) * 0.35 * (1 - k) + (easeOut(k) - 1); };

export function buildDeco(scene, textures) {
  const rnd = mulberry32(31);
  // ---------------------------------------------------------------- filigree & mirror baubles
  const mats = [
    // Hand-painted royal crimson + raised metallic gold snowflake filigree (GPT texture)
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: textures.bauble, bumpMap: textures.baubleBump, bumpScale: 0.045, metalness: 0.42, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 2.1 }),
    new THREE.MeshPhysicalMaterial({ color: 0xe6b24c, bumpMap: textures.baubleBump, bumpScale: 0.03, metalness: 1.0, roughness: 0.14, envMapIntensity: 2.3 }),
    new THREE.MeshPhysicalMaterial({ color: 0xf4ead8, metalness: 0.92, roughness: 0.30, envMapIntensity: 1.9, iridescence: 0.8, iridescenceIOR: 1.65 }),
    new THREE.MeshPhysicalMaterial({ color: 0x7d0e28, metalness: 0.55, roughness: 0.16, clearcoat: 1, envMapIntensity: 1.9 }),
  ];
  const weights = [0.42, 0.32, 0.16, 0.10];
  const sph = new THREE.SphereGeometry(1, 36, 24);
  const capGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.28, 16); capGeo.translate(0, 1.05, 0);
  const capMat = new THREE.MeshStandardMaterial({ color: 0xdfb460, metalness: 1, roughness: 0.26 });
  const NB = 104; const placed = [];
  // 14 prominent hero filigree baubles on lower/mid tiers
  for (let i = 0; i < 14; i++) {
    const h = 0.14 + (i / 14) * 0.62; const y = h * H;
    const a = i * GOLDEN * 1.4 + 0.3; const r = treeRadius(y) * 0.93;
    const size = 0.34 + (1 - h) * 0.12;
    placed.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, s: size, kind: i % 3 === 1 ? 1 : 0, seed: rnd(), s2: rnd(), s3: rnd(), yaw: rnd() * 6.28, tA: timeAtU(uAtY(y)) + 0.24 });
  }
  for (let i = 0, tries = 0; placed.length < NB && tries < 9000; i++, tries++) {
    const h = 1 - Math.sqrt(rnd()); const y = 1.0 + h * (H - 2.2);
    const a = i * GOLDEN + rnd() * 0.4; const R = treeRadius(y); const r = R * (0.86 + 0.08 * rnd());
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const size = (0.19 + 0.14 * (1 - y / H)) * (0.8 + 0.4 * rnd());
    if (placed.some((p) => Math.hypot(p.x - x, p.y - y, p.z - z) < (p.s + size) * 2.05)) continue;
    let u = rnd(), kind = 0; for (let k = 0, acc = 0; k < 4; k++) { acc += weights[k]; if (u <= acc) { kind = k; break; } }
    placed.push({ x, y, z, s: size, kind, seed: rnd(), s2: rnd(), s3: rnd(), yaw: rnd() * 6.28, tA: timeAtU(uAtY(y)) + 0.28 });
  }
  const groups = mats.map((m) => { const g = new THREE.InstancedMesh(sph, m, NB); g.count = 0; g.frustumCulled = false; scene.add(g); return g; });
  const caps = new THREE.InstancedMesh(capGeo, capMat, NB); caps.frustumCulled = false; scene.add(caps);

  // ---------------------------------------------------------------- classic European wax tree candles (36)
  const candles = [];
  for (let i = 0; i < 36; i++) {
    const h = 0.10 + (i / 36) * 0.78; const y = h * H;
    const a = i * GOLDEN * 2.1 + 1.1; const r = treeRadius(y) * 0.96 + 0.08;
    candles.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, seed: rnd(), s2: rnd(), s3: rnd(), tA: timeAtU(uAtY(y)) + 0.55 });
  }
  const candleGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.26, 8); candleGeo.translate(0, 0.13, 0);
  const candleMesh = new THREE.InstancedMesh(candleGeo, new THREE.MeshStandardMaterial({ color: 0xfff4dd, emissive: new THREE.Color(0.35, 0.22, 0.08), roughness: 0.6 }), candles.length);
  candleMesh.frustumCulled = false; scene.add(candleMesh);
  const flameGeo = new THREE.BufferGeometry();
  const flamePos = new Float32Array(candles.length * 3), flameSeed = new Float32Array(candles.length);
  candles.forEach((c, i) => { flamePos.set([c.x, c.y + 0.30, c.z], i * 3); flameSeed[i] = c.seed; });
  flameGeo.setAttribute('position', new THREE.BufferAttribute(flamePos, 3));
  flameGeo.setAttribute('aS', new THREE.BufferAttribute(flameSeed, 1));
  const flameU = { uTime: { value: 0 }, uPixel: { value: 0.001 }, uOn: { value: 0 } };
  const flames = new THREE.Points(flameGeo, new THREE.ShaderMaterial({
    uniforms: flameU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aS; uniform float uTime, uPixel, uOn; varying float vF;
      void main(){ vec4 mv = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        float fl = 0.82 + 0.18 * sin(uTime * 11.0 + aS * 40.0) * sin(uTime * 7.3 + aS * 17.0);
        gl_PointSize = clamp(0.24 * fl / (max(-mv.z, 0.1) * uPixel), 3.0, 48.0);
        vF = fl * uOn; if (vF < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: `varying float vF; void main(){ vec2 p = (gl_PointCoord - 0.5) * 2.0; p.x *= 1.55; p.y -= 0.15;
      float r = length(p); float core = smoothstep(0.45, 0.0, r) * 3.2; float halo = exp(-r * r * 5.0) * 0.7;
      float a = (core + halo) * vF; if (a < 0.01) discard;
      gl_FragColor = vec4(mix(vec3(1.0, 0.55, 0.15), vec3(1.0, 0.96, 0.80), smoothstep(0.5, 0.0, r)) * a, 1.0); }`,
  }));
  flames.frustumCulled = false; scene.add(flames);

  // ---------------------------------------------------------------- gold bead swags (5 tiers)
  const beads = [];
  [2.1, 4.1, 6.1, 8.0, 9.6].forEach((y0, li) => {
    const n = Math.max(4, 8 - li); const off = li * 0.72;
    for (let s = 0; s < n; s++) {
      const a0 = off + s * Math.PI * 2 / n, a1 = off + (s + 1) * Math.PI * 2 / n;
      for (let k = 0; k <= 26; k++) {
        const f = k / 26, a = a0 + (a1 - a0) * f;
        const y = y0 - Math.sin(f * Math.PI) * 0.62 - (a - a0) * 0.12;
        const r = treeRadius(y) * 0.99 + 0.03;
        beads.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, seed: rnd(), s2: rnd(), s3: rnd(), tA: timeAtU(uAtY(y)) + 0.45 });
      }
    }
  });
  const beadMat = new THREE.MeshStandardMaterial({ color: 0xf2cb7c, metalness: 1, roughness: 0.20, envMapIntensity: 2.0 });
  const beadMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.052, 10, 8), beadMat, beads.length);
  beadMesh.frustumCulled = false; scene.add(beadMesh);

  // ---------------------------------------------------------------- 3-ring astrolabe nebula glass-orb topper
  const pickables = [];
  const orbGroup = new THREE.Group();
  orbGroup.position.set(0, ORB_Y, 0); scene.add(orbGroup);

  const orbU = { uTime: { value: 0 }, uI: { value: 0 }, uA: { value: new THREE.Color(1, 0.76, 0.38) }, uB: { value: new THREE.Color(0.55, 0.38, 1.0) } };
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.72, 64, 40), new THREE.ShaderMaterial({
    uniforms: orbU, transparent: true,
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vL; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); vL = position; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform float uTime, uI; uniform vec3 uA, uB; varying vec3 vN; varying vec3 vV; varying vec3 vL;
      void main(){
        float ndv = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
        float f = safePow(1.0 - ndv, 2.4);
        vec3 d = normalize(vL);
        float a = atan(d.z, d.x + 1e-6) + uTime * 0.65;
        float r = acos(clamp(d.y, -0.999, 0.999));
        vec2 q = vec2(a * 1.25, r * 2.0);
        float n1 = vnoise(q * 2.0 + uTime * 0.2) * 0.6 + vnoise(q * 5.2 - uTime * 0.3) * 0.4;
        float swirl = safePow(0.5 + 0.5 * sin(a * 3.0 + r * 6.0 - uTime * 1.3), 3.0);
        vec3 neb = mix(uB * 0.80, uA * 1.15, n1) * (0.28 + swirl * 0.78);
        vec2 c2 = vec2(vN.x, vN.y);
        float core = exp(-dot(c2, c2) * 5.2);
        float stars = step(0.976, hash21(floor(q * 18.0))) * 1.7;
        vec3 col = neb * (1.0 - f * 0.35) + vec3(1.0, 0.94, 0.78) * f * 1.48 + uA * core * 0.52 + vec3(1.0) * stars;
        gl_FragColor = vec4(col * uI, clamp(0.94 * uI + f * 0.06, 0.0, 1.0));
      }`,
  }));
  orb.userData.orb = true; pickables.push(orb); orbGroup.add(orb);

  // Three golden celestial astrolabe rings + top star finial + dangling star drops
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xf7d68a, metalness: 1.0, roughness: 0.14, emissive: new THREE.Color(1.0, 0.72, 0.30), emissiveIntensity: 0.65, envMapIntensity: 2.2 });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.026, 12, 72), ringMat);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.020, 12, 72), ringMat);
  const ring3 = new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.015, 10, 72), ringMat);
  orbGroup.add(ring1, ring2, ring3);
  const crownRod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.028, 0.68, 8), ringMat); crownRod.position.y = 1.42; orbGroup.add(crownRod);
  const crownStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 1.0) }));
  crownStar.position.y = 1.82; crownStar.scale.set(0.65, 1.35, 0.65); orbGroup.add(crownStar);
  for (const ang of [-0.7, 0, 0.7]) {
    const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), ringMat);
    drop.position.set(Math.sin(ang) * 1.15, -Math.cos(ang) * 1.18 - 0.22, 0); drop.scale.y = 1.5; orbGroup.add(drop);
  }

  const flareU = { uI: { value: 0 }, uRot: { value: 0 }, uC: { value: new THREE.Color(1, 0.80, 0.45) } };
  const flare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: flareU, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv - 0.5; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform float uI, uRot; uniform vec3 uC; varying vec2 vUv;
      void main(){
        vec2 p = vUv * 2.0; float r = length(p);
        float a = (r > 0.0001 ? atan(p.y, p.x) : 0.0) + uRot;
        float core = exp(-r * r * 12.0) * 0.16 + exp(-r * 3.8) * 0.07;
        float rays = safePow(abs(cos(a * 4.0)), 90.0) * exp(-r * 4.0) * 0.85 + safePow(abs(cos(a * 8.0 + 0.4)), 150.0) * exp(-r * 5.8) * 0.36;
        float dr = (r - 0.42) * 30.0;
        float ring = exp(-(dr * dr)) * 0.09;
        float streak = exp(-abs(p.y) * 130.0) * exp(-abs(p.x) * 3.2) * 0.34;
        vec3 c = uC * (core + rays + ring) + vec3(0.75, 0.85, 1.0) * streak;
        gl_FragColor = vec4(c * uI, 1.0);
      }`,
  }));
  flare.renderOrder = 20; scene.add(flare);

  // ---------------------------------------------------------------- gifts (14 clickable boxes) + 4 glowing base lanterns
  const gifts = [];
  const palette = [[0x8f111a, 0xe8bc64], [0x0f4732, 0xe0b45e], [0xf0e4cc, 0xb81a24], [0x14264a, 0xe0b45e], [0x9e1622, 0xf5ebd6], [0xdec288, 0x8f111a], [0x1c523a, 0xe8bc64], [0x6b0d30, 0xf0c97a], [0xf5f1e8, 0xc8922f], [0xa81c24, 0x1c523a], [0x243666, 0xf0c97a], [0xd49c34, 0x8f111a], [0x7a1228, 0xf5ebd6], [0x123e2e, 0xd49c34]];
  const spots = [[2.3, 2.7, 1.15, 0.88, 1.0], [-2.5, 2.0, 0.92, 0.78, 0.92], [0.4, 3.6, 0.72, 0.58, 0.72], [-1.1, 3.4, 0.65, 1.0, 0.65], [3.5, 0.5, 0.82, 0.65, 1.0], [-3.6, -0.4, 1.0, 0.70, 0.80], [1.6, 4.0, 0.55, 0.48, 0.55], [-2.0, 4.0, 0.62, 0.42, 0.82], [3.0, -2.2, 0.90, 0.78, 0.72], [-2.9, -2.6, 0.72, 0.90, 0.72], [0.5, -3.6, 1.0, 0.58, 0.82], [3.8, 1.9, 0.60, 0.52, 0.60], [-3.7, 1.8, 0.70, 0.55, 0.70], [-0.4, 4.3, 0.52, 0.38, 0.65]];
  spots.forEach(([x, z, w, h, d], i) => {
    const [cb, cr] = palette[i % palette.length];
    const g = new THREE.Group();
    const boxM = new THREE.MeshStandardMaterial({ color: cb, roughness: 0.48, metalness: 0.06, envMapIntensity: 0.8 });
    const ribM = new THREE.MeshStandardMaterial({ color: cr, roughness: 0.28, metalness: 0.65, envMapIntensity: 1.4 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.86, d), boxM); body.position.y = h * 0.43; g.add(body);
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.01, h * 0.87, d * 0.16), ribM); r1.position.y = h * 0.43; g.add(r1);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, h * 0.87, d * 1.01), ribM); r2.position.y = h * 0.43; g.add(r2);
    const lid = new THREE.Group();
    const lb = new THREE.Mesh(new THREE.BoxGeometry(w * 1.06, h * 0.16, d * 1.06), boxM); lid.add(lb);
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.07, h * 0.17, d * 0.16), ribM); lid.add(l1);
    const l2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, h * 0.17, d * 1.07), ribM); lid.add(l2);
    for (const s of [-1, 1]) {
      const bow = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.16, Math.min(w, d) * 0.045, 8, 20), ribM);
      bow.position.set(s * Math.min(w, d) * 0.14, h * 0.08 + Math.min(w, d) * 0.1, 0); bow.rotation.set(0, Math.PI / 2, s * 0.6); bow.scale.set(1, 0.75, 1); lid.add(bow);
    }
    lid.position.y = h * 0.92; g.add(lid);
    g.position.set(x, 0, z); g.rotation.y = rnd() * 1.2 - 0.6;
    scene.add(g);
    const gift = { g, lid, h, x, z, t0: I.ignite + 0.5 + i * 0.08, open: -10, seed: rnd(), s2: rnd(), s3: rnd(), id: i };
    g.traverse((m) => { if (m.isMesh) { m.userData.gift = gift; pickables.push(m); } });
    gifts.push(gift);
  });
  // Warm antique glass lanterns tucked among the gifts
  const baseLanterns = [];
  const lantFrameM = new THREE.MeshStandardMaterial({ color: 0x3b2a18, metalness: 0.85, roughness: 0.3 });
  const lantGlassM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.15, 0.45) });
  [[-1.8, 4.55], [1.2, 4.65], [-3.8, 2.9], [3.7, 3.0]].forEach(([x, z]) => {
    const lg = new THREE.Group(); lg.position.set(x, 0, z);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.56, 0.34), lantGlassM); glass.position.y = 0.32; lg.add(glass);
    const bot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.42), lantFrameM); bot.position.y = 0.04; lg.add(bot);
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.24, 4), lantFrameM); top.position.y = 0.70; top.rotation.y = Math.PI / 4; lg.add(top);
    scene.add(lg); baseLanterns.push(lg);
  });

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qY = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3(), P = [0, 0, 0];
  const counts = [0, 0, 0, 0];
  function setTheme(th, k) {
    // Keep bauble[0] tinted cleanly so filigree crimson texture stays rich in warm theme and frost-tinted in ice theme
    const c0 = th.name === '暖金冬夜' ? new THREE.Color(0xffffff) : new THREE.Color(th.baubles[0]).lerp(new THREE.Color(0xffffff), 0.35);
    mats[0].color.lerp(c0, k);
    for (let i = 1; i < 4; i++) mats[i].color.lerp(new THREE.Color(th.baubles[i]), k);
    orbU.uA.value.lerp(new THREE.Color(...th.spark), k); orbU.uB.value.lerp(new THREE.Color(...th.accent).multiplyScalar(0.85), k);
    flareU.uC.value.lerp(new THREE.Color(...th.spark), k);
    ringMat.emissive.lerp(new THREE.Color(...th.spark), k);
  }
  function update(t, S, pixel) {
    counts.fill(0); let ci = 0;
    for (const b of placed) {
      let s = pop(S.intro, b.tA) * b.s; if (s <= 0) continue;
      const chaos = morphJS(b.x, b.y, b.z, b.tA, b.seed, b.s2, b.s3, S, P);
      s *= mix(1, 1.45, chaos);
      pv.set(P[0] + Math.sin(t * 1.2 + b.seed * 20) * 0.02, P[1], P[2]);
      qY.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.yaw + t * 0.12 * chaos);
      sc.setScalar(s); m4.compose(pv, qY, sc);
      groups[b.kind].setMatrixAt(counts[b.kind]++, m4);
      q.identity(); m4.compose(pv, q, sc); caps.setMatrixAt(ci++, m4);
    }
    groups.forEach((g, k) => { g.count = counts[k]; g.instanceMatrix.needsUpdate = true; });
    caps.count = ci; caps.instanceMatrix.needsUpdate = true;

    // wax candles (appear with tree, hide gracefully during galaxy/heart morph)
    const chaosAll = Math.max(S.gal, S.heart);
    let ki = 0;
    for (const c of candles) {
      const s = pop(S.intro, c.tA, 0.35) * (1 - chaosAll);
      if (s <= 0.01) continue;
      pv.set(c.x, c.y, c.z); q.identity(); sc.setScalar(s); m4.compose(pv, q, sc);
      candleMesh.setMatrixAt(ki++, m4);
    }
    candleMesh.count = ki; candleMesh.instanceMatrix.needsUpdate = true;
    flameU.uTime.value = t; flameU.uPixel.value = pixel || 0.001;
    flameU.uOn.value = smooth(I.ignite + 0.3, I.full + 0.3, S.intro) * (1 - chaosAll);

    // beads
    let bi = 0;
    for (const b of beads) {
      const s = pop(S.intro, b.tA, 0.3); if (s <= 0) continue;
      morphJS(b.x, b.y, b.z, b.tA, b.seed, b.s2, b.s3, S, P);
      pv.set(P[0], P[1], P[2]); q.identity(); sc.setScalar(s); m4.compose(pv, q, sc); beadMesh.setMatrixAt(bi++, m4);
    }
    beadMesh.count = bi; beadMesh.instanceMatrix.needsUpdate = true;

    // orb + 3 astrolabe rings + crown star
    const ig = smooth(I.ignite - 0.15, I.ignite + 0.2, S.intro);
    orbU.uTime.value = t; orbU.uI.value = ig;
    orbGroup.scale.setScalar(Math.max(0.0001, pop(S.intro, I.ignite - 0.1, 0.6)) * mix(1, 1.32, chaosAll));
    orbGroup.visible = ig > 0.001;
    orbGroup.position.set(0, mix(ORB_Y, 14.3, chaosAll), 0);
    ring1.rotation.set(0.75 + t * 0.35, t * 0.52, 0.2);
    ring2.rotation.set(-0.55 - t * 0.28, -t * 0.40, 0.6);
    ring3.rotation.set(0.25 + t * 0.18, t * 0.25, -0.45);
    crownStar.rotation.y = t * 1.1;
    const burst = Math.exp(-Math.max(0, S.intro - I.ignite) * 2.2) * smooth(I.ignite - 0.1, I.ignite + 0.05, S.intro);
    flareU.uI.value = (ig * (0.56 + 0.08 * Math.sin(t * 3.1)) + burst * 2.2) * (1 - (S.focusK || 0) * 0.85);
    flareU.uRot.value = t * 0.05;
    flare.position.copy(orbGroup.position); flare.scale.setScalar(5.2 + burst * 7.5);

    // gifts & base lanterns
    for (const gf of gifts) {
      const k = clamp((S.intro - gf.t0) / 0.5);
      gf.g.visible = k > 0;
      const drop = (1 - easeOut(k)) * 2.4;
      galaxyJS(gf.seed, 0.15 + gf.s2 * 0.5, gf.s3, S, P);
      const ch = S.gal;
      gf.g.position.set(mix(gf.x, P[0], ch), drop + Math.abs(Math.sin(k * Math.PI * 2)) * 0.12 * (1 - k) + mix(0, P[1] - 0.3, ch), mix(gf.z, P[2], ch));
      gf.g.rotation.x = ch * Math.sin(t * 0.7 + gf.seed * 10) * 0.6;
      gf.g.rotation.z = ch * Math.cos(t * 0.5 + gf.seed * 7) * 0.5;
      const ok = t - gf.open;
      const lift = ok >= 0 && ok < 2.2 ? Math.sin(Math.min(1, ok / 1.6) * Math.PI) : 0;
      gf.lid.position.y = gf.h * 0.92 + lift * 1.4;
      gf.lid.rotation.z = lift * 0.9; gf.lid.rotation.y = lift * 2.0;
    }
    const lanVis = S.intro > I.ignite + 0.6 && chaosAll < 0.7;
    baseLanterns.forEach((lg) => { lg.visible = lanVis; });
  }
  return { update, setTheme, gifts, pickables, orb, orbGroup, counts: { baubles: placed.length, candles: candles.length, beads: beads.length, gifts: gifts.length } };
}
