import * as THREE from 'three';

const TAU = 2 * Math.PI;
const DEPTH = 6.5;
const CAPACITY = 420;
const GOLD = [1, .72, .32], ICE = [.80, .93, 1], BLUE = [.29, .69, 1];
const ROSE = [1, .42, .32], RUBY = [1, .055, .16], AMBER = [1, .34, .045];
const { sin, cos, exp, PI } = Math;
const { clamp, smoothstep } = THREE.MathUtils;
const finite = Number.isFinite;
const ndc = x => clamp(x, -1, 1);
const validPoint = p => finite(p.x) && finite(p.y) && finite(p.z) && p.lengthSq() < 1e20;
const fade = (u, start) => 1 - smoothstep(u, start, 1);
const jitter = () => Math.random() - .5;

function makeDust() {
  const geometry = new THREE.BufferGeometry();
  for (const name of ['position', 'aTint', 'aStyle']) {
    geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(CAPACITY * 3), 3)
      .setUsage(THREE.DynamicDrawUsage));
  }
  geometry.setDrawRange(0, 0);
  const material = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
    uniforms: { uHeight: { value: 1080 } },
    vertexShader: /* glsl */`
      uniform float uHeight;
      attribute vec3 aTint, aStyle;
      varying vec3 vGlow;
      varying float vStar;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * eye;
        float d = max(0.1, gl_Position.w);
        float px = 0.5 * uHeight * abs(projectionMatrix[1][1]) / d;
        gl_PointSize = clamp(aStyle.x * px, 2.0, 88.0);
        // Keep the central sightline and near-camera passes translucent.
        vec2 screenPos = gl_Position.xy / d;
        float veil = mix(0.60, 1.0, smoothstep(0.08, 0.62, length(screenPos)));
        vGlow = aTint * (aStyle.y * veil * smoothstep(0.4, 2.5, -eye.z));
        vStar = aStyle.z;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vGlow;
      varying float vStar;
      void main() {
        vec2 q = abs(2.0 * gl_PointCoord - 1.0);
        float r2 = dot(q, q);
        if (r2 >= 1.0) discard;
        float core = exp(-31.0 * r2);
        float flame = exp(-7.6 * r2) + 0.30 * exp(-3.6 * r2);
        float rays = exp(-34.0 * min(q.x, q.y) - 2.6 * max(q.x, q.y));
        float glow = 1.56 * core + 0.52 * flame + vStar * (1.30 * rays - 0.42 * flame);
        vec3 radiance = vGlow * (glow * (1.0 - smoothstep(0.64, 1.0, r2)));
        float peak = max(radiance.r, max(radiance.g, radiance.b));
        if (peak < 0.003) discard;
        radiance *= min(1.0, 2.2 / max(peak, 0.001));
        gl_FragColor = vec4(radiance, 1.0);
      }
    `,
  });
  const dust = new THREE.Points(geometry, material);
  dust.frustumCulled = false;
  dust.renderOrder = 100;
  const viewport = new THREE.Vector4();
  dust.onBeforeRender = renderer => {
    const h = renderer.getCurrentViewport(viewport).w;
    material.uniforms.uHeight.value = finite(h) && h > 0 ? h : 1080;
  };
  return dust;
}

export function createHandMagicVfx(scene) {
  const group = new THREE.Group();
  group.name = 'HandMagicVfx';
  group.visible = false;
  const dust = makeDust();
  const { geometry, material } = dust;
  const { position, aTint, aStyle } = geometry.attributes;
  group.add(dust);
  scene.add(group);

  // One packed draw, even with both tips, the bridge and all five bursts overlapping.
  const trailCapacity = CAPACITY - 2 - 88 - (64 + 56 + 41 + 64 + 36);
  const trail = Array.from({ length: trailCapacity }, () => ({
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), age: 0, life: 0,
  }));
  let head = 0, count = 0, time = 0, enabled = false, disposed = false;
  const local = new THREE.Vector3();
  const facing = new THREE.Quaternion();
  let planeZ = 0;

  function put(p, tint, size, gain, star = 0) {
    if (gain < .003 || !finite(gain) || !finite(size) || !validPoint(p)) return;
    position.setXYZ(count, p.x, p.y, p.z);
    aTint.setXYZ(count, ...tint);
    aStyle.setXYZ(count++, size, gain, star);
  }

  function place(p, x, y, camera) {
    return p.set(x, y, planeZ).unproject(camera);
  }

  function hand() {
    return { goal: new THREE.Vector2(), xy: new THREE.Vector2(), pos: new THREE.Vector3(),
      prev: new THREE.Vector3(), fresh: true, carry: 0 };
  }
  const first = hand(), second = hand();
  let hands = 0, gap = 0, pinching = false;

  function setCursor(x, y, opts) {
    if (!enabled || disposed) return;
    const other = opts?.secondaryNdc;
    const pair = finite(other?.[0]) && finite(other?.[1]);
    const n = opts?.handCount ?? (pair ? 2 : 1);
    hands = finite(x) && finite(y) && finite(n) && n >= 1 ? (n >= 2 && pair ? 2 : 1) : 0;
    if (!hands) first.fresh = true;
    if (hands < 2) second.fresh = true;
    if (hands) first.goal.set(ndc(x), ndc(y));
    if (hands === 2) second.goal.set(ndc(other[0]), ndc(other[1]));
    pinching = opts?.pinching === true || opts?.gesture === 'pinch';
    gap = 0;
  }

  function follow(h, dt, camera, tint) {
    // Linear on a fixed camera plane. Smooth there so orbiting never drags the tip off the hand.
    h.prev.copy(h.pos);
    h.xy.lerp(h.goal, h.fresh ? 1 : 1 - exp(-24 * dt));
    place(h.pos, h.xy.x, h.xy.y, camera);
    if (!validPoint(h.pos)) { h.fresh = true; return; }
    if (h.fresh || h.prev.distanceToSquared(h.pos) > 4) {
      h.prev.copy(h.pos);
      h.carry = 0;
      h.fresh = false;
    }
    put(h.pos, tint, .145 + .013 * sin(time * 6), .91, 1);
    // Fill the swept segment, including the gaps between landmark detections.
    const distance = h.prev.distanceTo(h.pos);
    const sweep = smoothstep(distance / Math.max(.001, dt), .3, 2.6);
    h.carry += 19 * dt + 31 * distance;
    const n = Math.min(12, Math.floor(h.carry));
    h.carry %= 1;
    for (let i = 0; i < n; i++) {
      const p = trail[head];
      head = (head + 1) % trail.length;
      p.pos.lerpVectors(h.prev, h.pos, (i + Math.random()) / n);
      // Keep a fine spine of light among the looser, snow-like motes.
      const strand = head % 3 === 0 ? sweep : 0;
      p.vel.set(jitter() * .31, jitter() * .25 + .04, jitter() * .22)
        .multiplyScalar(1 - .78 * strand);
      p.pos.addScaledVector(p.vel, .14);
      p.age = 0;
      p.life = .42 + .49 * Math.random() - .18 * strand;
      p.phase = TAU * Math.random();
      p.size = .032 + .042 * Math.random() + .017 * sweep;
      p.gain = .42 + .18 * sweep + .22 * strand;
      p.tint = p.phase < 1.6 ? ICE : p.phase < 3.3 ? ROSE : tint;
      p.star = p.size > .071 ? 1 : 0;
    }
  }

  function drift(dt) {
    for (const p of trail) {
      if (p.age >= p.life) continue;
      p.age += dt;
      const u = p.age / p.life;
      p.vel.y -= .41 * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.pos.x += .072 * dt * sin(p.phase + 5 * p.age);
      const flicker = .71 + .29 * cos(p.phase + 14 * p.age);
      put(p.pos, p.tint, p.size * (1 - .44 * u), p.gain * flicker * fade(u, .08), p.star);
    }
  }

  // Each signature keeps its own world-space origin and camera basis at ignition.
  function wave(duration, draw) {
    return { duration, draw, age: duration, pending: false,
      pos: new THREE.Vector3(), rotation: new THREE.Quaternion() };
  }
  function spark(w, x, y, z, tint, size, gain, star) {
    local.set(x, y, z).applyQuaternion(w.rotation).add(w.pos);
    put(local, tint, size, gain, star);
  }

  function openPalm(w, u) {
    const r = .09 + .89 * (1 - (1 - u) ** 3);
    for (let i = 0; i < 64; i++) {
      const a = TAU * i / 64 + .36 * u;
      const inner = i % 4 === 1;
      const d = r * (inner ? .74 : 1) + .018 * sin(9 * a + u * 6);
      const gem = i % 8 === 0;
      const light = (.44 + .2 * cos(5 * a - u * 10)) * fade(u, .29) * smoothstep(r, 0, .32);
      spark(w, d * cos(a), d * sin(a) - .08 * u * u, .13 * sin(3 * a) * r,
        inner ? AMBER : GOLD, gem ? .124 : .056, light, gem ? 1 : 0);
    }
  }

  function closedFist(w, u) {
    for (let i = 0; i < 56; i++) {
      const f = Math.floor(i / 4) / 14;
      const a = i % 4 * PI / 2 + 3.7 * f + 5.4 * u * u;
      const r = (.94 - .58 * f) * (1 - u ** 1.55);
      const gain = (.32 + .23 * f) * fade(u, .68) * smoothstep(r, .015, .16);
      spark(w, r * cos(a), r * sin(a), .34 * r * sin(a + u * 4),
        i % 2 ? BLUE : GOLD, .045 + .046 * f, gain, i % 12 < 4 ? 1 : 0);
    }
  }

  function pinch(w, u) {
    const flash = exp(-5 * u);
    spark(w, 0, 0, 0, ROSE, .24 + .22 * flash, (1 + flash) * fade(u, .08), 1);
    const r = .12 + .23 * (1 - exp(-7 * u));
    for (let i = 0; i < 40; i++) {
      const a = TAU * i / 40;
      const cut = i % 10 === 0;
      const d = r / (Math.abs(cos(a)) + Math.abs(sin(a)));
      spark(w, d * cos(a), d * sin(a), .065 * sin(2 * a + 5 * u),
        cut ? ICE : ROSE, cut ? .105 : .044, (.46 + .22 * cos(4 * a - 10 * u)) * fade(u, .24), cut ? 1 : 0);
    }
  }

  function victory(w, u) {
    for (let i = 0; i < 64; i++) {
      const f = Math.floor(i / 2) / 31;
      const v = (.12 + .88 * u) * (.18 + .82 * f);
      const a = v * TAU * 1.65 + (i % 2) * PI + u * 2;
      const r = .052 + .24 * sin(PI * v * .87);
      const tip = i >= 62;
      spark(w, r * cos(a), v * 1.54, r * sin(a), i % 2 ? RUBY : GOLD,
        tip ? .138 : .038 + .03 * f, (.1 + .62 * f * f) * fade(u, .6), tip ? 1 : 0);
    }
  }

  function pointUp(w, u) {
    for (let i = 0; i < 36; i++) {
      const f = i / 36;
      const a = i * 2.4 + u * 4;
      const h = (.23 + 1.30 * u) * (.24 + .76 * f);
      const r = (.026 + .115 * h) * (.68 + .32 * cos(i * 7));
      spark(w, r * cos(a) + .085 * sin(h * 4), h, r * sin(a), i % 5 ? AMBER : GOLD,
        .042 + .033 * f, (.27 + .16 * sin(i + u * 12)) * fade(u, .46 + f * .31), i % 6 ? 0 : 1);
    }
  }

  const end = new THREE.Vector3();
  let linked = false;
  function twoHand(w, u) {
    const span = w.pos.distanceTo(end);
    if (span < .025) return;
    const n = Math.min(88, Math.ceil(26 * span));
    const bow = Math.min(.28, .105 * span);
    for (let i = 0; i < n; i++) {
      const f = THREE.MathUtils.euclideanModulo(i / n + time * .19, 1);
      const a = TAU * (3 * f - time * .64);
      const arc = bow * sin(PI * f);
      local.set(0, arc * (.21 * sin(a) - 1), arc * .45 * cos(a))
        .applyQuaternion(w.rotation).addScaledVector(w.pos, 1 - f).addScaledVector(end, f);
      const pulse = exp(-110 * (f - u) ** 2);
      const gain = (.24 + .13 * sin(a + i) + .54 * pulse) * (linked ? 1 : fade(u, .68));
      put(local, i % 3 ? BLUE : GOLD, .053 + .056 * pulse, gain, i % 9 ? 0 : 1);
    }
  }

  const bridge = wave(.92, twoHand);
  const waves = new Map([
    ['openPalm', wave(1.03, openPalm)], ['closedFist', wave(.87, closedFist)],
    ['pinch', wave(.72, pinch)], ['victory', wave(1.43, victory)],
    ['pointUp', wave(2.05, pointUp)], ['twoHand', bridge],
  ]);

  function burstGesture(kind, x, y) {
    if (!enabled || disposed) return;
    const w = waves.get(kind === 'twoHandZoom' ? 'twoHand' : kind);
    if (!w) return;
    w.pending = true;
    w.x = finite(x) ? ndc(x) : null;
    w.y = finite(y) ? ndc(y) : null;
  }

  function setActive(value) {
    enabled = !disposed && !!value;
    if (enabled) return;
    hands = 0;
    first.fresh = second.fresh = true;
    for (const w of waves.values()) w.pending = false;
  }

  function update(t, dt, camera) {
    if (disposed || (!enabled && !group.visible)) return;
    dt = finite(dt) ? clamp(dt, 0, .1) : 1 / 60;
    time = finite(t) ? t % 1e6 : time + dt;
    count = 0;
    gap += dt;
    if (gap > .45) {
      hands = 0;
      first.fresh = second.fresh = true;
    }
    if (enabled && camera) {
      camera.getWorldQuaternion(facing);
      planeZ = local.set(0, 0, -DEPTH).applyMatrix4(camera.projectionMatrix).z;
    }
    const ready = enabled && camera && finite(planeZ) && finite(facing.lengthSq()) &&
      validPoint(place(local, 0, 0, camera));
    if (ready && hands) {
      follow(first, dt, camera, pinching ? ROSE : GOLD);
      if (hands === 2) follow(second, dt, camera, BLUE);
    }
    drift(dt);
    const pair = !!ready && hands === 2 && !first.fresh && !second.fresh;
    if (linked && !pair) bridge.age = .68 * bridge.duration;
    if (!linked && pair) bridge.age = 0;
    linked = pair;
    for (const w of waves.values()) {
      w.age += dt;
      if (ready && w.pending) {
        const x = w.x ?? (hands ? first.xy.x : 0);
        const y = w.y ?? (hands ? first.xy.y : 0);
        place(w.pos, x, y, camera);
        w.rotation.copy(facing);
        if (w === bridge && hands < 2) {
          // A short self-contained pulse for a simulator event without a second landmark.
          place(end, ndc(x + (x > 0 ? -.56 : .56)), y, camera);
        }
        w.pending = false;
        w.age = 0;
      }
      if (w === bridge && linked) {
        w.pos.copy(first.pos);
        end.copy(second.pos);
        w.rotation.copy(facing);
        w.age %= w.duration;
      }
      if (w.age < w.duration) w.draw(w, w.age / w.duration);
    }

    geometry.setDrawRange(0, count);
    group.visible = count > 0;
    if (count) position.needsUpdate = aTint.needsUpdate = aStyle.needsUpdate = true;
  }

  function getStats() {
    return { drawCalls: group.visible ? 1 : 0, activeParticles: count, visible: group.visible };
  }

  function dispose() {
    if (disposed) return;
    setActive(false);
    disposed = true;
    count = 0;
    group.visible = false;
    group.removeFromParent();
    geometry.dispose();
    material.dispose();
  }

  return { group, setActive, setCursor, burstGesture, update, getStats, dispose };
}
