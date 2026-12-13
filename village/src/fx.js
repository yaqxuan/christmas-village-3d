// Effects: idle star seed + intro leader spiral + burst ring, clickable fireworks, sparkle bursts,
// shooting stars, Santa's sleigh fly-by, and rising glowing wish lanterns (许愿灯).
import * as THREE from 'three';
import { I, ORB_Y, spiralPoint, leaderU, clamp, smooth, mulberry32, mix, GLSL_COMMON } from './util.js';
import { buildSantaSleigh } from './santa.js';

export function leaderState(intro, t, out) {
  const p = [0, 0, 0]; let k = 0;
  if (intro < 0) {
    // Idle pulsing star seed waiting to be lit
    p[0] = 0; p[1] = 4.6 + Math.sin(t * 1.8) * 0.22; p[2] = 0;
    k = 0.85 + 0.25 * Math.sin(t * 2.8);
  } else if (intro < I.burst) {
    const e = smooth(0, I.burst, intro);
    p[0] = 0; p[1] = mix(4.6, 6.4, e); p[2] = 0; k = 1.0 + e * 0.4;
  } else if (intro < I.climb0) {
    const e = smooth(I.burst + 0.12, I.climb0, intro);
    const s = spiralPoint(0, [0, 0, 0]);
    p[0] = s[0] * e; p[1] = mix(6.4, s[1], e); p[2] = s[2] * e; k = 0.5 + 0.5 * e;
  } else if (intro < I.climb1 + 0.4) {
    spiralPoint(leaderU(intro), p); k = 1;
  } else {
    spiralPoint(1, p); k = 1 - smooth(I.climb1 + 0.3, I.climb1 + 0.7, intro);
  }
  if (intro >= I.climb1 - 0.3 && intro < 1e8) {
    const e = smooth(I.climb1 - 0.3, I.climb1, intro);
    p[0] *= 1 - e; p[2] *= 1 - e; p[1] = mix(p[1], ORB_Y, e);
  }
  out[0] = p[0]; out[1] = p[1]; out[2] = p[2]; out[3] = k; return out;
}

export function buildFx(scene, textures) {
  const rnd = mulberry32(8080);
  // ---------------------------------------------------------------- leader + trail
  const NT = 150; const lpos = new Float32Array((NT + 1) * 3), lk = new Float32Array(NT + 1);
  for (let i = 0; i <= NT; i++) lk[i] = i / NT;
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lpos, 3)); lg.setAttribute('aK', new THREE.BufferAttribute(lk, 1));
  const LU = { uI: { value: 0 }, uPixel: { value: 0.001 }, uC: { value: new THREE.Color(1, 0.82, 0.48) } };
  const leader = new THREE.Points(lg, new THREE.ShaderMaterial({ uniforms: LU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aK; uniform float uPixel; varying float vK; void main(){ vK = aK; vec4 mv = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
      float s = aK < 0.001 ? 2.1 : mix(0.20, 0.03, aK); gl_PointSize = clamp(s / (max(-mv.z, 0.1) * uPixel), 2.0, 320.0); }`,
    fragmentShader: `${GLSL_COMMON} uniform float uI; uniform vec3 uC; varying float vK; void main(){ vec2 p = (gl_PointCoord - 0.5) * 2.0; float r = length(p);
      float rays = vK < 0.001 ? (exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 2.6) + exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 2.6)) * 1.4 : 0.0;
      float a = vK < 0.001 ? (exp(-r * r * 30.0) * 4.0 + exp(-r * r * 5.0) * 0.65 + exp(-r * 2.5) * 0.16 + rays) : smoothstep(1.0, 0.0, r) * safePow(1.0 - vK, 1.6) * 1.4;
      gl_FragColor = vec4(mix(vec3(1.0, 0.96, 0.86), uC, vK) * a * uI, 1.0); }` }));
  leader.frustumCulled = false; scene.add(leader);

  // ---------------------------------------------------------------- particle pool (fireworks, sparkles, burst rings)
  const NP = 10000;
  const P = new Float32Array(NP * 3), V = new Float32Array(NP * 3), C = new Float32Array(NP * 3), A = new Float32Array(NP * 4);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(P, 3)); pg.setAttribute('color', new THREE.BufferAttribute(C, 3)); pg.setAttribute('aA', new THREE.BufferAttribute(A, 4));
  const PU = { uPixel: LU.uPixel, uTime: { value: 0 } };
  const parts = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: PU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: `attribute vec4 aA; uniform float uPixel, uTime; varying vec3 vC; varying float vA;
      void main(){ float k = aA.x / max(aA.y, 0.001); vec4 mv = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        float tw = aA.w > 1.5 ? (0.5 + 0.5 * sin(uTime * 30.0 + position.x * 40.0)) : 1.0;
        gl_PointSize = clamp(aA.z / (max(-mv.z, 0.1) * uPixel), 1.0, 64.0) * (0.4 + 0.6 * (1.0 - k));
        vA = (1.0 - k) * step(0.0, aA.x) * step(aA.x, aA.y) * tw; vC = color; if (vA <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = (smoothstep(0.5, 0.0, r) * 2.5 + exp(-r * r * 4.0) * 0.4) * vA; if (a < 0.01) discard; gl_FragColor = vec4(vC * a, 1.0); }` }));
  parts.frustumCulled = false; scene.add(parts);
  for (let i = 0; i < NP; i++) { A[i * 4 + 1] = 1; A[i * 4] = 2; }
  let head = 0;
  function emit(x, y, z, vx, vy, vz, col, life, size, kind = 0) {
    const i = head; head = (head + 1) % NP;
    P.set([x, y, z], i * 3); V.set([vx, vy, vz], i * 3); C.set(col, i * 3); A.set([0, life, size, kind], i * 4);
  }
  const shells = [];
  function firework(target, palette) {
    const from = new THREE.Vector3((rnd() - 0.5) * 8, 0.5, (rnd() - 0.5) * 8).add(new THREE.Vector3(target.x, 0, target.z).multiplyScalar(0.25));
    shells.push({ p: from.clone(), from, to: target.clone(), t: 0, dur: 0.95 + rnd() * 0.3, col: palette[Math.floor(rnd() * palette.length)], col2: palette[Math.floor(rnd() * palette.length)], type: Math.floor(rnd() * 3) });
  }
  function explode(s) {
    const n = 440; const sp = 7.5 + rnd() * 4.5;
    for (let k = 0; k < n; k++) {
      const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - u * u));
      let v = sp * (s.type === 1 ? 1 : 0.75 + rnd() * 0.25);
      if (s.type === 2 && k % 2) v *= 0.55;
      const col = k % 3 === 0 ? s.col2 : s.col;
      emit(s.p.x, s.p.y, s.p.z, r * Math.cos(th) * v, u * v, r * Math.sin(th) * v, col.map((c) => c * 2.3), 1.9 + rnd() * 0.9, 0.36, s.type === 2 ? 2 : 1);
    }
    for (let k = 0; k < 60; k++) emit(s.p.x, s.p.y, s.p.z, (rnd() - 0.5) * 3, (rnd() - 0.5) * 3, (rnd() - 0.5) * 3, [3, 2.6, 2.2], 0.35, 1.2, 0);
  }
  function fireworkAt(pos, palette, scale = 1.0) {
    const colA = palette[Math.floor(rnd() * palette.length)];
    const colB = palette[Math.floor(rnd() * palette.length)];
    const n = Math.round(320 * scale);
    for (let k = 0; k < n; k++) {
      const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - u * u));
      const v = (8.5 + rnd() * 5.2) * scale;
      const col = k % 3 === 0 ? colB : colA;
      emit(pos.x, pos.y, pos.z, r * Math.cos(th) * v, u * v, r * Math.sin(th) * v, col.map((c) => c * 2.5), 2.1 + rnd() * 0.9, 0.45 * scale, 1);
    }
    for (let k = 0; k < 50; k++) emit(pos.x, pos.y, pos.z, (rnd() - 0.5) * 4 * scale, (rnd() - 0.5) * 4 * scale, (rnd() - 0.5) * 4 * scale, [3.0, 2.7, 2.2], 0.4, 1.3 * scale, 0);
  }
  function sparkle(pos, col, n = 160, speed = 3) {
    for (let k = 0; k < n; k++) { const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - u * u)), v = speed * (0.3 + rnd()); emit(pos.x, pos.y, pos.z, r * Math.cos(th) * v, Math.abs(u) * v + 1, r * Math.sin(th) * v, col.map((c) => c * 2), 0.9 + rnd() * 0.8, 0.13, 2); }
  }
  function ring(pos, col) {
    for (let k = 0; k < 900; k++) { const th = rnd() * Math.PI * 2, v = 9.5 + rnd() * 3.5; emit(pos.x, pos.y, pos.z, Math.cos(th) * v, (rnd() - 0.5) * 0.6, Math.sin(th) * v, col.map((c) => c * 2.4), 1.1 + rnd() * 0.4, 0.21, 1); }
  }

  // ---------------------------------------------------------------- glowing wish sky lanterns (许愿灯)
  const lanternGeo = new THREE.CylinderGeometry(0.18, 0.12, 0.34, 12, 1, false);
  const lanternMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vUv; varying vec3 vN; void main(){ vUv = uv; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; void main(){
      float flame = smoothstep(0.95, 0.0, vUv.y);
      vec3 c = mix(vec3(1.1, 0.35, 0.10), vec3(2.8, 1.55, 0.55), flame);
      gl_FragColor = vec4(c, 0.92);
    }`,
  });
  const lanterns = [];
  function launchLanterns(count = 16) {
    for (let i = 0; i < count; i++) {
      if (lanterns.length > 48) { const old = lanterns.shift(); scene.remove(old.m); }
      const m = new THREE.Mesh(lanternGeo, lanternMat);
      const a = rnd() * Math.PI * 2, r = 6.5 + rnd() * 11;
      m.position.set(Math.cos(a) * r, 0.8 + rnd() * 1.6, Math.sin(a) * r);
      const sc = 0.85 + rnd() * 0.55; m.scale.setScalar(sc);
      scene.add(m);
      lanterns.push({ m, vy: 0.75 + rnd() * 0.55, ph: rnd() * 6.28, sway: 0.35 + rnd() * 0.45, age: 0, max: 22 + rnd() * 10 });
    }
  }

  // ---------------------------------------------------------------- shooting stars
  const NSS = 50; const ssp = new Float32Array(NSS * 3), ssa = new Float32Array(NSS);
  for (let i = 0; i < NSS; i++) ssa[i] = i / (NSS - 1);
  const ssg = new THREE.BufferGeometry(); ssg.setAttribute('position', new THREE.BufferAttribute(ssp, 3)); ssg.setAttribute('aK', new THREE.BufferAttribute(ssa, 1));
  const ssU = { uHead: { value: 0 }, uA: { value: new THREE.Vector3(0, 1, -1).normalize() }, uB: { value: new THREE.Vector3(0.3, 0.8, -1).normalize() }, uOn: { value: 0 } };
  const shoot = new THREE.Points(ssg, new THREE.ShaderMaterial({ uniforms: ssU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `${GLSL_COMMON} attribute float aK; uniform float uHead; uniform vec3 uA, uB; varying float vA; void main(){ float s = uHead - aK * 0.12;
      vec3 mv = mix(uA, uB, s); vec3 d = dot(mv, mv) > 1e-6 ? normalize(mv) : vec3(0.0, 1.0, -1.0);
      gl_Position = projectionMatrix * viewMatrix * vec4(d * 380.0, 1.0); gl_PointSize = mix(5.0, 1.0, aK); vA = safePow(1.0 - aK, 2.0) * step(0.0, s); }`,
    fragmentShader: `uniform float uOn; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.92, 0.8) * smoothstep(1.0, 0.0, r) * vA * uOn * 3.0, 1.0); }` }));
  shoot.frustumCulled = false; scene.add(shoot);
  let shootT = -10, nextShoot = 4, ambientLanternT = 9;

  // ---------------------------------------------------------------- 3D animated Santa's sleigh
  const santaSleigh = buildSantaSleigh(scene, textures);

  const st = [0, 0, 0, 0], p3 = [0, 0, 0], tmp = new THREE.Vector3();
  let burstDone = false;
  function update(t, dt, S, camera, pixel, theme) {
    LU.uPixel.value = pixel; PU.uTime.value = t;
    LU.uC.value.setRGB(...theme.spark);
    leaderState(S.intro, t, st);
    LU.uI.value = S.intro > 1e8 ? 0 : st[3];
    const u = S.intro > I.climb0 ? leaderU(Math.min(S.intro, I.climb1)) : 0;
    const climbing = S.intro > I.climb0 && S.intro < I.climb1 + 0.5;
    for (let i = 0; i <= NT; i++) {
      if (i === 0 || !climbing) {
        if (i === 0) { lpos.set([st[0], st[1], st[2]], 0); continue; }
        const a = t * 4.5 + i * 2.4, r = (S.intro < 0 ? 0.25 : 0.14) + (i % 7) * 0.05;
        lpos.set([st[0] + Math.cos(a) * r, st[1] + Math.sin(a * 0.7) * r * 0.6, st[2] + Math.sin(a) * r], i * 3); continue;
      }
      const uu = u - (i / NT) * 0.095;
      if (uu < 0) { lpos.set([st[0], st[1], st[2]], i * 3); continue; }
      spiralPoint(uu, p3); const k = smooth(I.climb1 - 0.3, I.climb1, S.intro);
      lpos.set([p3[0] * (1 - k), mix(p3[1], ORB_Y, k), p3[2] * (1 - k)], i * 3);
    }
    lg.attributes.position.needsUpdate = true;
    if (S.intro >= I.burst && S.intro < I.burst + 0.5 && !burstDone) { burstDone = true; ring(tmp.set(0, 6.4, 0), theme.spark); sparkle(tmp, [1, 1, 1], 320, 6.5); }
    if (S.intro < I.burst) burstDone = false;
    // fireworks shells
    for (let k = shells.length - 1; k >= 0; k--) {
      const s = shells[k]; s.t += dt; const e = clamp(s.t / s.dur); const ee = 1 - Math.pow(1 - e, 2);
      s.p.lerpVectors(s.from, s.to, ee);
      emit(s.p.x, s.p.y, s.p.z, (rnd() - 0.5) * 0.3, -0.5, (rnd() - 0.5) * 0.3, [2.4, 1.6, 0.8], 0.5, 0.18, 0);
      if (e >= 1) { explode(s); shells.splice(k, 1); }
    }
    // particles
    const g = 3.2, drag = Math.exp(-dt * 1.4);
    for (let i = 0; i < NP; i++) {
      const o = i * 4; if (A[o] > A[o + 1]) continue;
      A[o] += dt; const j = i * 3;
      V[j] *= drag; V[j + 1] = V[j + 1] * drag - g * dt * (A[o + 3] === 0 ? 0.2 : 1); V[j + 2] *= drag;
      P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
    }
    pg.attributes.position.needsUpdate = true; pg.attributes.aA.needsUpdate = true; pg.attributes.color.needsUpdate = true;
    // ambient + triggered sky lanterns
    if (S.intro > I.full + 1.2 && t > ambientLanternT) { ambientLanternT = t + 3.8 + rnd() * 2.5; launchLanterns(2); }
    for (let i = lanterns.length - 1; i >= 0; i--) {
      const l = lanterns[i]; l.age += dt;
      l.m.position.y += l.vy * dt;
      l.m.position.x += Math.sin(t * 0.7 + l.ph) * l.sway * dt + 0.15 * dt;
      l.m.position.z += Math.cos(t * 0.6 + l.ph) * l.sway * dt;
      l.m.rotation.z = Math.sin(t * 1.2 + l.ph) * 0.08;
      const fade = smooth(0, 1.5, l.age) * (1 - smooth(l.max - 4, l.max, l.age));
      l.m.scale.setScalar(Math.max(0.001, fade));
      if (l.age >= l.max) { scene.remove(l.m); lanterns.splice(i, 1); }
    }
    // shooting stars
    if (t > nextShoot && S.intro > I.full) {
      shootT = t; nextShoot = t + 5.5 + rnd() * 7;
      ssU.uA.value.set(-0.9 + rnd() * 1.2, 0.35 + rnd() * 0.25, -1).normalize();
      ssU.uB.value.copy(ssU.uA.value).add(new THREE.Vector3(0.35 + rnd() * 0.3, -0.18, 0)).normalize();
    }
    const sk = clamp((t - shootT) / 0.9); ssU.uOn.value = sk > 0 && sk < 1 ? Math.sin(sk * Math.PI) : 0; ssU.uHead.value = sk * 1.1;
    // 3D animated Santa sleigh & reindeer team
    santaSleigh.update(t, dt, emit, theme);
  }
  return { update, emit, firework, fireworkAt, sparkle, ring, launchLanterns, santa: (t, dur = 9.0) => { santaSleigh.launch(t, dur); }, santaSleigh, leaderUniforms: LU };
}

function drawSleigh() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 328; const g = c.getContext('2d');
  g.fillStyle = '#04060b'; g.strokeStyle = '#04060b'; g.lineCap = 'round'; g.lineJoin = 'round';
  const deer = (x, y, s, ph) => {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.beginPath(); g.ellipse(0, 0, 34, 13, -0.08, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(-26, -6); g.quadraticCurveTo(-40, -22, -44, -34); g.lineWidth = 10; g.stroke();
    g.beginPath(); g.ellipse(-50, -36, 11, 6, -0.4, 0, Math.PI * 2); g.fill();
    g.lineWidth = 3; g.beginPath(); g.moveTo(-44, -42); g.lineTo(-40, -60); g.lineTo(-30, -66); g.moveTo(-40, -60); g.lineTo(-46, -70); g.moveTo(-41, -52); g.lineTo(-33, -55); g.stroke();
    g.lineWidth = 4.5; const l = (bx, a) => { g.beginPath(); g.moveTo(bx, 6); g.lineTo(bx + Math.sin(a) * 16, 22); g.lineTo(bx + Math.sin(a) * 16 + Math.cos(a) * 6, 34); g.stroke(); };
    l(-22, -1.0 + ph); l(-16, -0.6 + ph); l(20, 1.1 - ph); l(26, 0.7 - ph);
    g.restore();
  };
  deer(110, 120, 1.0, 0.0); deer(205, 135, 1.0, 0.4); deer(300, 150, 1.0, 0.1); deer(395, 165, 1.0, 0.5);
  g.fillStyle = '#ff3b2f'; g.beginPath(); g.arc(58, 86, 6, 0, Math.PI * 2); g.fill(); g.fillStyle = '#04060b';
  g.lineWidth = 2; g.beginPath(); g.moveTo(70, 90); g.quadraticCurveTo(400, 150, 640, 180); g.stroke();
  g.beginPath(); g.moveTo(600, 200); g.quadraticCurveTo(640, 250, 760, 248); g.lineTo(880, 248); g.quadraticCurveTo(930, 240, 940, 170); g.quadraticCurveTo(944, 130, 905, 140); g.lineTo(880, 190); g.lineTo(690, 196); g.quadraticCurveTo(640, 190, 600, 200); g.fill();
  g.lineWidth = 6; g.beginPath(); g.moveTo(610, 268); g.quadraticCurveTo(640, 286, 780, 284); g.lineTo(930, 284); g.quadraticCurveTo(965, 280, 970, 255); g.stroke();
  g.lineWidth = 4; for (const x of [690, 800, 900]) { g.beginPath(); g.moveTo(x, 246); g.lineTo(x, 284); g.stroke(); }
  g.beginPath(); g.ellipse(800, 165, 34, 38, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(790, 115, 18, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(774, 108); g.quadraticCurveTo(796, 70, 830, 92); g.lineTo(812, 104); g.fill(); g.beginPath(); g.arc(834, 94, 6, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(770, 150); g.lineTo(700, 178); g.lineWidth = 9; g.stroke();
  g.beginPath(); g.ellipse(880, 160, 36, 42, 0.3, 0, Math.PI * 2); g.fill();
  return c;
}
