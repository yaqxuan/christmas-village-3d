// Effects: idle star seed + intro leader spiral + burst ring, multi-stage golden brocade & dual-ring
// chrysanthemum fireworks, royal willow, peony and heart finale, sparkle bursts, shooting stars,
// Santa's sleigh fly-by, and sculpted hexagonal brass-capped rising wish lanterns (许愿灯).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { I, ORB_Y, spiralPoint, leaderU, clamp, smooth, mulberry32, mix, GLSL_COMMON } from './util.js';
import { buildSantaSleigh } from './santa.js';

const TAU = Math.PI * 2;
const RUBY = [1.0, 0.042, 0.105];
const SAPPHIRE = [0.10, 0.32, 1.0];
const CHAMPAGNE = [1.0, 0.76, 0.36];
const ROSE = [1.0, .28, .31];
const PEONY = 3, HEART = 4, WILLOW = 5;
const SIG_HEART = 6, SIG_CROWN = 7, SIG_CHRYS = 8, SIG_STAR = 9;
const ROSE_GOLD = [1.0, 0.56, 0.58];
const RUBY_PINK = [1.0, 0.19, 0.42];
const ROSE_RUBY = [1.0, 0.04, 0.14];
const PEACH_ROSE = [1.0, 0.18, 0.22];
const CHAMP_GOLD = [1.0, 0.50, 0.12];
const SAPPHIRE_CROWN = [0.075, 0.32, 1.0];
const CHAMP_WHITE = [1.0, 0.92, 0.78];
const ICE_BLUE = [0.38, 0.80, 1.0];
const WARM_IVORY = [1.0, 0.95, 0.80];
const ROYAL_GOLD = [1.0, 0.80, 0.38];
const SILVER_CRACKLE = [0.90, 0.95, 1.0];
const DEFAULT_PALETTE = [RUBY, SAPPHIRE, CHAMPAGNE];
const STYLE_NAME_MAP = {
  heart: SIG_HEART,
  crown: SIG_CROWN,
  chrysanthemum: SIG_CHRYS,
  starburst: SIG_STAR,
  peony: PEONY,
  willow: WILLOW,
};

function resolveStyle(style) {
  if (typeof style === 'number' && Number.isFinite(style)) return style;
  if (typeof style === 'string') {
    const key = style.trim().toLowerCase();
    if (!key || key === 'auto' || key === 'random') return -1;
    if (key in STYLE_NAME_MAP) return STYLE_NAME_MAP[key];
  }
  return -1;
}

function toVec3(pos) {
  if (pos instanceof THREE.Vector3) return pos.clone();
  if (Array.isArray(pos)) return new THREE.Vector3(+pos[0] || 0, +pos[1] || 0, +pos[2] || 0);
  if (pos && typeof pos === 'object') return new THREE.Vector3(+pos.x || 0, +pos.y || 0, +pos.z || 0);
  return new THREE.Vector3(0, 24, -26);
}

function hdrColor(col, mult = 1, max = 2.18) {
  const c0 = Number.isFinite(col?.[0]) ? col[0] : 1;
  const c1 = Number.isFinite(col?.[1]) ? col[1] : 0.8;
  const c2 = Number.isFinite(col?.[2]) ? col[2] : 0.5;
  return [
    clamp(c0 * mult, 0, max),
    clamp(c1 * mult, 0, max),
    clamp(c2 * mult, 0, max),
  ];
}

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

function buildLanternAssets() {
  // 1) Sculpted hexagonal Kongming / European paper shade (6 radial facets, gently swelling silhouette)
  const profile = [
    new THREE.Vector2(0.105, 0.00),
    new THREE.Vector2(0.145, 0.08),
    new THREE.Vector2(0.195, 0.20),
    new THREE.Vector2(0.205, 0.31),
    new THREE.Vector2(0.172, 0.39),
    new THREE.Vector2(0.118, 0.43),
  ];
  const shadeGeo = new THREE.LatheGeometry(profile, 6);
  shadeGeo.translate(0, -0.20, 0);

  const lanternU = { uTime: { value: 0 } };
  const shadeMat = new THREE.ShaderMaterial({
    uniforms: lanternU,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    vertexShader: /* glsl */`
      attribute float aPhase;
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        vUv = uv;
        vPhase = aPhase;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform float uTime;
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        float drift = sin(uTime*1.8+vPhase);
        float pulse = 0.94+0.044*sin(uTime*5.2+vPhase+drift)+0.022*sin(uTime*11.7+vPhase*3.0);
        vec2 panel = vec2(fract(vUv.x*6.0)-0.5,vUv.y-0.51);
        float rib = 0.84+0.16*cos(panel.x*3.14159);
        // A pressed lozenge on each silk panel, with the lower edge in relief.
        float relief = abs(panel.x)*0.54+abs(panel.y)*0.94;
        float aa = max(0.009,fwidth(relief));
        float stamp = invSmooth(0.0,aa,abs(relief-0.21))*invSmooth(0.025,0.16,aa);
        float fibre = 0.97+0.03*sin(vUv.y*44.0)*invSmooth(0.015,0.09,fwidth(vUv.y));
        float falloff = vUv.y-0.13-0.026*drift;
        float heat = exp(-3.9*falloff*falloff);
        vec3 col = mix(vec3(0.86,0.16,0.032),vec3(2.32,1.29,0.36),heat);
        col += vec3(0.14,0.55,0.46)*exp(-36.0*falloff*falloff);
        col *= rib*fibre*pulse*(1.0+0.18*stamp*tanh(24.0*panel.y));
        gl_FragColor = vec4(clamp(col,0.0,2.3),0.93);
      }
    `,
  });

  // 2) Single merged antique-brass cap, bottom wire collar, corner ribs & tiny finial ring
  const hwParts = [];
  const normGeo = (g) => {
    const out = g.index ? g.toNonIndexed() : g;
    if (!out.attributes.normal) out.computeVertexNormals();
    if (!out.attributes.uv) {
      out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
    }
    return out;
  };
  // Hexagonal stepped antique-brass crown cap + finial knob
  const capLower = new THREE.CylinderGeometry(0.128, 0.175, 0.036, 6);
  capLower.translate(0, 0.235, 0);
  hwParts.push(normGeo(capLower));

  const capDome = new THREE.ConeGeometry(0.132, 0.075, 6);
  capDome.translate(0, 0.285, 0);
  hwParts.push(normGeo(capDome));

  const finial = new THREE.TorusGeometry(0.026, 0.007, 5, 10);
  finial.translate(0, 0.335, 0);
  hwParts.push(normGeo(finial));

  // Bottom hexagonal brass rim collar & burner cross-wires
  const botRim = new THREE.CylinderGeometry(0.114, 0.108, 0.028, 6, 1, true);
  botRim.translate(0, -0.20, 0);
  hwParts.push(normGeo(botRim));

  for (let i = 0; i < 3; i++) {
    const wire = new THREE.BoxGeometry(0.21, 0.008, 0.008);
    wire.rotateY((i * Math.PI) / 3);
    wire.translate(0, -0.20, 0);
    hwParts.push(normGeo(wire));
  }
  // 6 fine vertical brass corner ribs hugging the hexagonal shade
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    const seam = profile.map(({ x, y }) => new THREE.Vector3(Math.sin(a) * x, y - 0.20, Math.cos(a) * x));
    const rib = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(seam), 8, 0.006, 4);
    hwParts.push(normGeo(rib));
  }

  const hardwareGeo = mergeGeometries(hwParts, false);
  for (const p of hwParts) p.dispose();
  const hardwareMat = new THREE.MeshStandardMaterial({
    color: 0xd9a74f,
    emissive: new THREE.Color(0x3a2008),
    emissiveIntensity: 0.45,
    metalness: 0.86,
    roughness: 0.28,
  });

  // Tiny glowing internal wick ember bead visible at the base opening
  const flameGeo = new THREE.SphereGeometry(0.036, 6, 5);
  flameGeo.scale(0.85, 1.45, 0.85);
  flameGeo.translate(0, -0.15, 0);
  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.3, 1.94, 0.93) });

  return { shadeGeo, shadeMat, hardwareGeo, hardwareMat, flameGeo, flameMat, lanternU };
}

// Open, front-facing shells approximate the illuminated volume. The smooth
// facing term feathers the silhouette, even from the overhead tour camera.
function buildMoonShafts(scene, dustU) {
  const axis = new THREE.Vector3(0.42, 1, -0.55);
  const tilt = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0), axis.clone().normalize()
  );
  // Foot, height, width and optical density. Leave the central sightline clear.
  const shafts = [
    [-19, 4, -23, 36, 5.2, 0.064],
    [ -3, 8, -28, 34, 3.6, 0.053],
    [-10, 0,   3, 23, 3.8, 0.068],
    [  3, 0,  -2, 25, 2.7, 0.056],
  ].map(([x, y, z, height, radius, opacity]) => {
    const length = height * axis.length();
    const g = new THREE.CylinderGeometry(radius * 0.64, radius, length, 24, 1, true);
    g.translate(0, length * 0.5, 0).applyQuaternion(tilt).translate(x, y, z);
    g.setAttribute('aOpacity', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(opacity), 1));
    return g;
  });
  const geometry = mergeGeometries(shafts, false);
  for (const g of shafts) g.dispose();
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { uTime: dustU.uTime, uLit: dustU.uLit },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aOpacity;
      varying vec3 vNormal, vEye;
      varying vec2 vBeam;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vEye = -mv.xyz;
        vNormal = normalMatrix * normal;
        vBeam = vec2(uv.y, aOpacity);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uTime, uLit;
      varying vec3 vNormal, vEye;
      varying vec2 vBeam;
      void main() {
        float facing = clamp(dot(vNormal, vEye) *
          inversesqrt(max(dot(vNormal, vNormal) * dot(vEye, vEye), 1e-8)), 0.0, 1.0);
        float edge = facing * facing;
        float h = vBeam.x;
        float ends = smoothstep(0.0, 0.32, h) * (1.0 - smoothstep(0.48, 1.0, h));
        float haze = 0.93 + 0.07 * sin(11.0 * h + 320.0 * vBeam.y - 0.37 * uTime);
        float alpha = vBeam.y * uLit * ends * edge * edge * smoothstep(1.5, 7.0, vEye.z);
        vec3 light = vec3(0.17, 0.225, 0.32) * haze;
        gl_FragColor = vec4(clamp(light, 0.0, 0.42), clamp(alpha, 0.0, 0.08));
      }`,
  }));
  mesh.name = 'Courtyard moonlight shafts';
  scene.add(mesh);
  return mesh;
}

export function buildFx(scene, textures) {
  const rnd = mulberry32(8080);
  // ---------------------------------------------------------------- leader + trail
  const NT = 150; const lpos = new Float32Array((NT + 1) * 3), lk = new Float32Array(NT + 1);
  for (let i = 0; i <= NT; i++) lk[i] = i / NT;
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lpos, 3)); lg.setAttribute('aK', new THREE.BufferAttribute(lk, 1));
  const LU = { uI: { value: 0 }, uPixel: { value: 0.001 }, uC: { value: new THREE.Color(1, 0.82, 0.48) } };
  const leader = new THREE.Points(lg, new THREE.ShaderMaterial({
    uniforms: LU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aK; uniform float uPixel; varying float vK; void main(){ vK = aK; vec4 mv = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
      float s = aK < 0.001 ? 2.1 : mix(0.20, 0.03, aK); gl_PointSize = clamp(s / (max(-mv.z, 0.1) * max(uPixel, 0.00001)), 2.0, 320.0); }`,
    fragmentShader: `${GLSL_COMMON} uniform float uI; uniform vec3 uC; varying float vK; void main(){ vec2 p = (gl_PointCoord - 0.5) * 2.0; float r = length(p);
      float rays = vK < 0.001 ? (exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 2.6) + exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 2.6)) * 1.4 : 0.0;
      float a = vK < 0.001 ? (exp(-r * r * 30.0) * 4.0 + exp(-r * r * 5.0) * 0.65 + exp(-r * 2.5) * 0.16 + rays) : (1.0 - smoothstep(0.0, 1.0, r)) * safePow(1.0 - vK, 1.6) * 1.4;
      gl_FragColor = vec4(clamp(mix(vec3(1.0, 0.96, 0.86), uC, vK) * a * uI, 0.0, 2.3), 1.0); }`,
  }));
  leader.frustumCulled = false; scene.add(leader);

  // Slow suspended flakes of gold leaf, confined to the open forecourt.
  // Separate seed stream keeps fireworks and lantern cues deterministic.
  const motes = new THREE.BufferGeometry(), dustSeed = mulberry32(6417);
  const air = [];
  for (let i=0; i<80; ++i) {
    const a = (i + dustSeed()) * TAU/80;
    const r = 6.6 + 9.7*dustSeed();
    air.push(r*Math.cos(a), dustSeed(), r*Math.sin(a));
  }
  motes.setAttribute('position', new THREE.Float32BufferAttribute(air,3));
  const dustU = { uPixel: LU.uPixel, uTime: { value: 0 }, uLit: { value: 0 } };
  const dust = new THREE.Points(motes, new THREE.ShaderMaterial({
    uniforms: dustU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uPixel, uTime, uLit;
      varying float vGlow;
      void main() {
        float phase = position.x*3.1 + position.z*1.7;
        float h = fract(position.y + (.012+.004*sin(phase))*uTime);
        vec3 p = vec3(position.x, .48 + 5.8*h, position.z);
        p.xz += vec2(.54*sin(phase+.33*uTime),.38*cos(phase+.23*uTime));
        vec4 mv = modelViewMatrix*vec4(p,1.);
        gl_Position = projectionMatrix*mv;
        gl_PointSize = clamp(.082/max(.001,-mv.z*uPixel),1.6,4.5);
        float twinkle = .5+.5*sin(phase+uTime*(1.05+.4*position.y));
        vGlow = uLit * smoothstep(1.,4.,-mv.z) * smoothstep(0.,.17,h)
          * (1.-smoothstep(.72,1.,h)) * (.065+.47*twinkle*twinkle);
      }`,
    fragmentShader: `
      varying float vGlow;
      void main(){
        vec2 q = 2.*gl_PointCoord-1.;
        float r2 = dot(q,q);
        gl_FragColor = vec4(clamp(vec3(1.,.69,.28)*vGlow*exp(-4.6*r2),0.,2.3),1.);
      }`,
  }));
  dust.name = 'Forecourt gold dust';
  dust.frustumCulled = false;
  scene.add(dust);
  const moonShafts = buildMoonShafts(scene, dustU);

  // ---------------------------------------------------------------- particle pool (multi-stage fireworks, willow brocade, sparkles, embers)
  const NP = 15000;
  const P = new Float32Array(NP * 3), V = new Float32Array(NP * 3), C = new Float32Array(NP * 3), A = new Float32Array(NP * 4);
  const splitAge = new Float32Array(NP), fall = new Float32Array(NP);
  const splitTone = new Uint8Array(NP);
  const pg = new THREE.BufferGeometry();
  const shellFlags = new THREE.BufferAttribute(new Uint8Array(NP), 1).setUsage(THREE.DynamicDrawUsage);
  pg.setAttribute('aShell', shellFlags);
  pg.setAttribute('position', new THREE.BufferAttribute(P, 3));
  pg.setAttribute('color', new THREE.BufferAttribute(C, 3));
  pg.setAttribute('aA', new THREE.BufferAttribute(A, 4));
  const PU = { uPixel: LU.uPixel, uTime: { value: 0 }, uTopper: { value: new THREE.Vector2() } };
  const parts = new THREE.Points(pg, new THREE.ShaderMaterial({
    uniforms: PU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec4 aA;
      attribute float aShell;
      uniform vec2 uTopper;
      uniform float uPixel, uTime;
      varying vec3 vC;
      varying float vA;
      varying float vKind;
      float clearance(vec3 mv, vec3 landmark, vec2 radius) {
        vec3 c = (viewMatrix * vec4(landmark,1.0)).xyz;
        if (c.z >= -0.1 || mv.z >= -0.1) return 1.0;
        float ratio = isOrthographic ? 1.0 : c.z/mv.z;
        vec2 offset = mv.xy*ratio-c.xy;
        // Include the projected sprite, including the near-field launch ember.
        return smoothstep(1.0,1.42,length(offset/(radius+0.55*aA.z*ratio)));
      }
      void main() {
        float k = clamp(aA.x / max(aA.y, 0.001), 0.0, 1.0);
        vec4 mv = viewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float kind = aA.w;
        float live = step(0.0, aA.x) * step(aA.x, aA.y);
        // Kind 2: high-frequency glittering crackle tips; Kind 3: brocade weeping-willow with late crackle strobe
        float tw = 1.0;
        if (kind > 2.5) {
          // Brocade willow stays luminous while drooping, then glitters crisply near the tips
          float strobe = 0.62 + 0.38 * sin(uTime * 23.0 + aA.y * 67.0);
          tw = mix(0.92 + 0.08 * sin(uTime * 11.0 + position.z * 17.0), strobe * 1.45, smoothstep(0.56, 0.82, k));
        } else if (kind > 1.5) {
          tw = 0.56 + 0.44 * sin(uTime * 29.0 + aA.y * 81.0);
        }
        float sizeCurve = aShell > 1.5
          ? mix(1.08, 0.44, smoothstep(0.38, 1.0, k))
          : (kind > 2.5 ? mix(1.08, 0.34, safePow(k, 0.85)) : (0.4 + 0.6 * (1.0 - k)));
        gl_PointSize = clamp(aA.z / (max(-mv.z, 0.1) * max(uPixel, 0.00001)), 1.0, 68.0) * sizeCurve;
        float fade = aShell > 1.5
          ? safePow(1.0 - smoothstep(0.36, 1.0, k), 0.90)
          : (kind > 2.5 ? safePow(1.0 - k, 0.78) : (1.0 - k));
        vA = fade * live * tw;
        if (aShell > 0.5 && live > 0.0) {
          // Let the petals separate before they brighten in the additive pass.
          if (kind > 0.5) vA *= smoothstep(0.02,kind>1.5 && kind<2.5 ? 0.16 : 0.24,aA.x);
          if (aShell < 1.5) {
            vA *= clearance(mv.xyz,vec3(0.0,uTopper.x,0.0),vec2(2.10,2.28)*uTopper.y);
            vA *= clearance(mv.xyz,vec3(0.0,23.45,-44.0),vec2(7.25,7.45));
          } else {
            // Signature sculptural shells keep crisp full silhouettes while softly protecting the star core.
            vA *= mix(0.42,1.0,clearance(mv.xyz,vec3(0.0,uTopper.x,0.0),vec2(0.92,1.02)*uTopper.y));
          }
        }
        // Willow brocade cools gently from champagne white-gold toward warm ember amber
        vC = kind > 2.5 ? mix(color, color * vec3(1.08, 0.68, 0.34), smoothstep(0.35, 0.95, k)) : color;
        vKind = kind;
        if (vA <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vC;
      varying float vA;
      varying float vKind;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 >= 1.0) discard;
        float core = exp(-28.0 * r2);
        float flame = exp(-7.2 * r2);
        float halo = exp(-3.2 * r2);
        float crossStar = vKind > 1.5
          ? (exp(-abs(q.x) * 18.0) * exp(-abs(q.y) * 3.5) + exp(-abs(q.y) * 18.0) * exp(-abs(q.x) * 3.5)) * 0.34
          : 0.0;
        float intensity = max(vC.r, max(vC.g, vC.b));
        vec3 tint = vC / max(intensity, 0.001);
        vec3 hot = mix(tint, vec3(1.0, 0.88, 0.76), 0.12);
        float gain = intensity * vA;
        vec3 radiance = (hot * core * 1.32 + tint * (flame * 1.04 + halo * 0.42 + crossStar * 0.45)) * gain;
        float peak = max(radiance.r, max(radiance.g, radiance.b));
        if (peak < 0.006) discard;
        radiance *= min(1.0, 2.2 / max(peak, 0.001));
        gl_FragColor = vec4(radiance, 1.0);
      }
    `,
  }));
  parts.frustumCulled = false; scene.add(parts);
  for (let i = 0; i < NP; i++) { A[i * 4 + 1] = 1; A[i * 4] = 2; }
  let head = 0;
  function emit(x, y, z, vx, vy, vz, col, life, size, kind = 0, shell = 0) {
    const i = head; head = (head + 1) % NP;
    splitAge[i] = 0;
    splitTone[i] = 0;
    fall[i] = kind === 0 ? 0.2 : kind > 2.5 ? 1.23 : 1;
    shellFlags.setX(i, shell);
    P.set([x, y, z], i * 3); V.set([vx, vy, vz], i * 3); C.set(col, i * 3); A.set([0, life, size, kind], i * 4);
  }

  // A split rides its actual parent particle until ignition, even under variable dt.
  function emitShell(x, y, z, vx, vy, vz, col, life, size, kind, split = 0, shellFlag = 1, tone = 0) {
    const slot = head;
    emit(x, y, z, vx, vy, vz, col, life, size, kind, shellFlag);
    splitAge[slot] = split;
    splitTone[slot] = tone;
    return slot;
  }

  const shells = [];
  const subBursts = [];
  const finaleQueue = [];
  const secondBreaks = [];
  const wishEmbers = [];
  let simTime = 0;

  // Camera tracking for frozen view-aligned 'crown' diadem explosions (default fallback = confession camera)
  const camPos = new THREE.Vector3(0, 5.5, 30);
  let hasExplicitCamPos = false;
  function setCameraPos(v) {
    if (!v) return;
    if (v instanceof THREE.Vector3) camPos.copy(v);
    else if (Array.isArray(v)) camPos.set(+v[0] || 0, +v[1] || 0, +v[2] || 0);
    else if (typeof v === 'object') camPos.set(+v.x || 0, +v.y || 0, +v.z || 0);
    hasExplicitCamPos = true;
  }

  // Zero-light ambient firework burst flash telemetry for sky clouds & ice reflections
  const flashState = {
    pos: new THREE.Vector3(0, 32, -30),
    color: new THREE.Color(1.0, 0.28, 0.36),
    t0: -100,
    peakEnergy: 0,
  };
  const flashOut = {
    pos: new THREE.Vector3(0, 32, -30),
    color: new THREE.Color(1.0, 0.28, 0.36),
    energy: 0,
  };
  function computeFlashEnergy(age, peak) {
    if (age < 0 || age > 2.4 || peak <= 0) return 0;
    const rise = 1.0 - Math.exp(-(age + 0.008) * 55.0);
    const decay = Math.exp(-age * 4.8);
    const e = peak * rise * decay;
    return e < 0.002 ? 0 : e;
  }
  function recordBurstFlash(pos, colRgb, scale = 1.0, boost = 1.0, allowOverride = true) {
    const newPeak = clamp(0.92 * scale * boost, 0.42, 1.35);
    if (!allowOverride) {
      const curE = computeFlashEnergy(simTime - flashState.t0, flashState.peakEnergy);
      if (newPeak < curE * 0.72) return;
    }
    flashState.pos.copy(pos);
    const r = Number.isFinite(colRgb?.[0]) ? colRgb[0] : 1.0;
    const g = Number.isFinite(colRgb?.[1]) ? colRgb[1] : 0.62;
    const b = Number.isFinite(colRgb?.[2]) ? colRgb[2] : 0.52;
    const mx = Math.max(r, g, b, 0.001);
    flashState.color.setRGB(clamp(r / mx, 0, 1), clamp(g / mx, 0, 1), clamp(b / mx, 0, 1));
    flashState.t0 = simTime;
    flashState.peakEnergy = newPeak;
  }
  function getBurstFlash(now = simTime) {
    const t = Number.isFinite(now) ? now : simTime;
    flashOut.pos.copy(flashState.pos);
    flashOut.color.copy(flashState.color);
    flashOut.energy = computeFlashEnergy(t - flashState.t0, flashState.peakEnergy);
    return flashOut;
  }

  function resolveWishWorldPos(target) {
    if (!target) return null;
    const raw = target.worldPos || target.pos || target.dir || target;
    let v = null;
    if (raw instanceof THREE.Vector3) v = raw.clone();
    else if (Array.isArray(raw) && raw.length >= 3) v = new THREE.Vector3(+raw[0] || 0, +raw[1] || 0, +raw[2] || 0);
    else if (raw && typeof raw === 'object' && ('x' in raw || 'y' in raw || 'z' in raw)) {
      v = new THREE.Vector3(+raw.x || 0, +raw.y || 0, +raw.z || 0);
    }
    if (!v || v.lengthSq() < 1e-6) return null;
    // Unit direction vector -> project onto sky dome distance for parallax-clean visual arrival
    if (v.length() <= 2.5) v.normalize().multiplyScalar(185);
    else if (v.length() > 240) v.normalize().multiplyScalar(210);
    return v;
  }

  // Delicate champagne-rose-gold shooting ember streaming toward a user's personal wish star
  function launchWishEmber(fromPos, targetWorldPos) {
    const to = resolveWishWorldPos(targetWorldPos);
    if (!to) return null;
    const from = fromPos ? toVec3(fromPos) : new THREE.Vector3(0, 34.5, -30);
    const mid = from.clone().lerp(to, 0.5);
    mid.y += Math.max(6.5, from.distanceTo(to) * 0.09);
    const dur = 1.55;
    wishEmbers.push({
      from,
      mid,
      to,
      pos: from.clone(),
      prev: from.clone(),
      t: 0,
      dur,
    });
    return { from: from.clone(), to: to.clone(), dur };
  }

  function clearQueueGroup(group) {
    for (let i = finaleQueue.length - 1; i >= 0; i--) {
      if (finaleQueue[i].group === group) finaleQueue.splice(i, 1);
    }
  }

  function firework(target, palette = DEFAULT_PALETTE, styleOverride = -1, scale = 1.0, fromPos = null, durationOverride = null) {
    const dst = toVec3(target);
    const from = fromPos ? toVec3(fromPos) : new THREE.Vector3((rnd() - 0.5) * 8, 0.5, (rnd() - 0.5) * 8)
      .add(new THREE.Vector3(dst.x, 0, dst.z).multiplyScalar(0.25));
    const resolved = resolveStyle(styleOverride);
    const sc = typeof scale === 'number' && Number.isFinite(scale) && scale > 0 ? scale : 1.0;
    launchShell(from, dst, palette, resolved, sc, durationOverride);
  }

  function launchShell(from, target, palette, styleOverride, scale, duration, ringColor) {
    const pal = palette?.length ? palette : DEFAULT_PALETTE;
    const col = pal[Math.floor(rnd() * pal.length)];
    const col2 = ringColor ?? pal[Math.floor(rnd() * pal.length)];
    const resolved = resolveStyle(styleOverride);
    const dur = (typeof duration === 'number' && Number.isFinite(duration) && duration > 0)
      ? duration
      : (0.92 + rnd() * 0.28);
    shells.push({
      p: from.clone(),
      from: from.clone(),
      to: target.clone(),
      t: 0,
      dur,
      col,
      col2,
      type: resolved >= 0 ? resolved : Math.floor(rnd() * 3),
      scale: typeof scale === 'number' && Number.isFinite(scale) && scale > 0 ? scale : 1.0,
    });
  }

  // Uniform spacing avoids a bright knot at either cusp. Keep the heart
  // in a near-frontal plane, with a little depth and equal fall on all tips.
  const heartCurve = new THREE.CatmullRomCurve3(Array.from({length:128}, (_,i) => {
    const a = i*TAU/128;
    return new THREE.Vector3(Math.sin(a)**3,
      (13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a)+2.5)/16,
      .064*Math.sin(3*a));
  }),true);
  const heartPetals = heartCurve.getSpacedPoints(108).slice(0,-1);
  const sigHeartOuter = heartCurve.getSpacedPoints(124).slice(0,-1);
  const sigHeartInner = heartCurve.getSpacedPoints(76).slice(0,-1);

  function detonateShell(pos, colA, colB, type, scale = 1.0) {
    const pairedWillow = type === WILLOW;
    const willow = type === 0 || pairedWillow;
    const sp = (pairedWillow ? 9.55 : 8.2 + rnd() * 3.8) * scale;
    const goldBrocade = [1.0, 0.82, 0.42];
    const champWhite = [1.0, 0.89, 0.62];
    const jewel = rnd() < 0.5 ? RUBY : SAPPHIRE;
    // Keep the caller's palette in the blossom, with a contrasting royal heart.
    if (willow || type === 1) {
      secondBreaks.push({
        at: simTime + (willow ? 0.49 : 0.36), pos: new THREE.Vector3().copy(pos), scale,
        color: willow ? colA : jewel, speed: sp * (willow ? 0.58 : 0.48),
      });
    }

    if (type === SIG_HEART) {
      // Signature 'heart': 告白玫瑰红/玫瑰金爱心 — deep saturated linear RGB with AgX-safe hue-preserving HDR,
      // prolonged plateau hold (co-peaking with crown at t=2.6–3.0s) & 3-level lagged ballistic ember trails
      recordBurstFlash(pos, [1.0, 0.12, 0.20], scale, 1.22, true);
      const speed = 8.4 * scale;
      const lift = 0.72 * scale;
      const trailLags = [0.06, 0.13, 0.22];
      const trailMults = [1.28, 0.94, 0.66];
      const trailSizes = [0.50, 0.39, 0.29];
      const trailLives = [3.65, 3.25, 2.90];
      const trailFalls = [0.15, 0.16, 0.18];

      for (const [i, p] of sigHeartOuter.entries()) {
        const mod = i % 6;
        const base = mod === 0 ? CHAMP_GOLD : (mod === 2 || mod === 4 ? PEACH_ROSE : ROSE_RUBY);
        const mult = mod === 0 ? 1.62 : (mod === 2 || mod === 4 ? 1.66 : 1.78);
        const col = hdrColor(base, mult, 1.85);
        const vx = p.x * speed;
        const vy = p.y * speed + lift;
        const vz = p.z * speed * 1.15;
        const slot = emitShell(
          pos.x, pos.y, pos.z,
          vx, vy, vz,
          col, 4.45 + 0.35 * rnd(), 0.68 * scale, 1, 0, 2,
        );
        fall[slot] = 0.15;

        // 3-stage soft ballistic ember wake lagging behind every 2nd outer spark along its exact damped trajectory
        if (i % 2 === 0) {
          const emberBase = mod === 0 ? PEACH_ROSE : ROSE_RUBY;
          for (let lv = 0; lv < 3; lv++) {
            const jScale = (0.14 + lv * 0.08) * scale;
            const eCol = hdrColor(lv === 2 ? ROSE_RUBY : emberBase, trailMults[lv], 1.55);
            const eSlot = emitShell(
              pos.x, pos.y, pos.z,
              vx + (rnd() - 0.5) * jScale,
              vy + (rnd() - 0.5) * jScale,
              vz + (rnd() - 0.5) * jScale,
              eCol, trailLives[lv] + 0.30 * rnd(), trailSizes[lv] * scale, 2, 0, 2,
            );
            fall[eSlot] = trailFalls[lv];
            A[eSlot * 4] = -trailLags[lv];
          }
        }
      }
      // Lush rose-ruby inner ribbon close to outer contour for glowing volumetric heart silhouette
      for (const [i, p] of sigHeartInner.entries()) {
        const base = i % 6 === 0 ? CHAMP_GOLD : (i % 3 === 0 ? PEACH_ROSE : ROSE_RUBY);
        const mult = i % 6 === 0 ? 1.50 : (i % 3 === 0 ? 1.54 : 1.64);
        const radVar = 0.87 + 0.05 * rnd();
        const slot = emitShell(
          pos.x, pos.y, pos.z,
          p.x * speed * radVar, p.y * speed * radVar + lift, p.z * speed * radVar * 1.1,
          hdrColor(base, mult, 1.72), 3.85 + 0.35 * rnd(), 0.48 * scale, 2, 0, 2,
        );
        fall[slot] = 0.15;
      }
      // Delicate rose-champagne stardust mist floating gently inside the heart
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + rnd() * 0.3;
        const rad = (0.18 + 0.28 * rnd()) * speed;
        const slot = emitShell(
          pos.x, pos.y, pos.z,
          Math.cos(a) * rad, Math.sin(a) * rad * 0.85 + lift, (rnd() - 0.5) * rad * 0.35,
          hdrColor(i % 2 === 0 ? PEACH_ROSE : ROSE_RUBY, 1.32, 1.48),
          2.65 + 0.45 * rnd(), 0.30 * scale, 2, 0, 2,
        );
        fall[slot] = 0.15;
      }
      emitShell(pos.x, pos.y, pos.z, 0, 0.38, 0, [1.65, 0.24, 0.28], 0.25, 0.78 * scale, 0, 0, 2);
      return;
    } else if (type === SIG_CROWN) {
      // Signature 'crown': 相机正交基冻结皇家星冠 — frozen camera-orthonormal (R, U, V) basis at detonation,
      // guaranteed 0.38–0.48 projected ellipse aspect ratio & authentic 3D depth from any camera viewpoint.
      recordBurstFlash(pos, [1.0, 0.72, 0.36], scale, 1.12, true);
      const speed = 7.9 * scale;
      const lift = 0.45 * scale;
      const Vview = camPos.clone().sub(pos);
      if (Vview.lengthSq() < 1e-6) Vview.set(0, 0, 1);
      else Vview.normalize();
      const worldUp = Math.abs(Vview.y) > 0.98
        ? new THREE.Vector3(0, 0, 1)
        : new THREE.Vector3(0, 1, 0);
      const R0 = new THREE.Vector3().crossVectors(worldUp, Vview).normalize();
      const U0 = new THREE.Vector3().crossVectors(Vview, R0).normalize();
      // Subtle -10° royal inclination in camera plane, frozen into world-space velocities
      const roll = -10 * Math.PI / 180;
      const cr = Math.cos(roll), sr = Math.sin(roll);
      const R = R0.clone().multiplyScalar(cr).addScaledVector(U0, sr).normalize();
      const U = U0.clone().multiplyScalar(cr).addScaledVector(R0, -sr).normalize();
      const q = 0.43;
      const T = U.clone().multiplyScalar(q).addScaledVector(Vview, Math.sqrt(1 - q * q)).normalize();

      const crownEmit = (lx, ly, lz, col, life, size, kind, split = 0, fVal = 0.18) => {
        const vx = (R.x * lx + T.x * lz + U.x * ly) * speed;
        const vy = (R.y * lx + T.y * lz + U.y * ly) * speed + lift;
        const vz = (R.z * lx + T.z * lz + U.z * ly) * speed;
        const slot = emitShell(pos.x, pos.y, pos.z, vx, vy, vz, col, life, size, kind, split, 2, 1);
        fall[slot] = fVal;
      };
      // Outer champagne-gold diadem band
      const outerN = 96;
      for (let i = 0; i < outerN; i++) {
        const th = (i / outerN) * TAU;
        const r = 1.08;
        const base = i % 5 === 0 ? ROYAL_GOLD : CHAMP_GOLD;
        crownEmit(Math.cos(th) * r, -0.10, Math.sin(th) * r,
          hdrColor(base, i % 5 === 0 ? 1.56 : 1.48, 1.72), 3.45 + 0.30 * rnd(), 0.48 * scale, 1, 0, 0.18);
      }
      // Inner low-luminance deep royal sapphire velvet band
      const innerN = 80;
      for (let i = 0; i < innerN; i++) {
        const th = (i / innerN) * TAU;
        const r = 0.86;
        const base = i % 6 === 0 ? ICE_BLUE : SAPPHIRE_CROWN;
        crownEmit(Math.cos(th) * r, 0.12, Math.sin(th) * r,
          hdrColor(base, i % 6 === 0 ? 1.24 : 1.18, 1.38), 3.30 + 0.32 * rnd(), 0.45 * scale, 2, 0, 0.18);
      }
      // 8 scalloped champagne-gold crown arches + 8 dazzling jewel apex points
      for (let k = 0; k < 8; k++) {
        const apexA = (k + 0.5) * (TAU / 8);
        const halfSpan = TAU / 16;
        for (let s = 1; s <= 9; s++) {
          const u = s / 10;
          const arch = Math.sin(u * Math.PI);
          const th = apexA - halfSpan + u * halfSpan * 2;
          const r = 1.08 + 0.08 * arch;
          const ly = 0.08 + 0.64 * arch * arch;
          crownEmit(Math.cos(th) * r, ly, Math.sin(th) * r,
            hdrColor(s === 5 ? ROYAL_GOLD : CHAMP_GOLD, s === 5 ? 1.48 : 1.34, 1.56),
            3.02 + 0.28 * rnd(), 0.38 * scale, 1, 0, 0.18);
        }
        // Bright jewel apex cluster at each of the 8 peaks (sequential sparkle cadence)
        const ax = Math.cos(apexA) * 1.16;
        const ay = 0.78;
        const az = Math.sin(apexA) * 1.16;
        const jewelCol = k % 2 === 0 ? [1.0, 0.76, 0.34] : [0.22, 0.58, 1.0];
        crownEmit(ax, ay, az, hdrColor(jewelCol, 1.52, 1.65),
          3.25 + 0.28 * rnd(), 0.58 * scale, 2, 0.72 + k * 0.045, 0.17);
        for (let j = 0; j < 4; j++) {
          const ja = (j / 4) * TAU;
          const jr = 0.072;
          crownEmit(
            ax + Math.cos(ja) * jr,
            ay + Math.sin(ja) * jr * 0.85,
            az + Math.sin(ja + 1.1) * jr,
            hdrColor(j % 2 === 0 ? CHAMP_GOLD : jewelCol, 1.36, 1.50),
            2.80 + 0.32 * rnd(), 0.35 * scale, 2, 0, 0.18,
          );
        }
      }
      // Delicate champagne starlight inner ring (stray interior stardust halved -50%: 32 -> 16)
      for (let i = 0; i < 16; i++) {
        const th = (i / 16) * TAU;
        crownEmit(Math.cos(th) * 0.42, 0.0, Math.sin(th) * 0.42,
          hdrColor(CHAMP_GOLD, 0.92, 1.12), 2.10 + 0.36 * rnd(), 0.22 * scale, 2, 0, 0.20);
      }
      emitShell(pos.x, pos.y, pos.z, 0, 0.40, 0, [1.38, 0.92, 0.42], 0.22, 0.66 * scale, 0, 0, 2);
      return;
    } else if (type === SIG_CHRYS) {
      recordBurstFlash(pos, ROYAL_GOLD, scale, 1.0, true);
      // Signature 'chrysanthemum': 鎏金垂柳菊花 — dense double-layer golden chrysanthemum with shimmering silver crackle tips
      const speed = 9.4 * scale;
      const rays = Math.round(72 * clamp(scale, 0.75, 1.35));
      const trailSteps = 4;
      for (let k = 0; k < rays; k++) {
        const u = (2 * (k + 0.5)) / rays - 1;
        const th = k * 2.39996;
        const r = Math.sqrt(Math.max(0, 1 - u * u));
        const dx = r * Math.cos(th), dy = u, dz = r * Math.sin(th);
        const raySpeed = speed * (0.95 + 0.10 * rnd());
        const baseTint = k % 5 === 0 ? CHAMP_WHITE : ROYAL_GOLD;
        for (let b = 0; b < trailSteps; b++) {
          const f = 1 - b / trailSteps; // 1.0 at tip -> 0.25 near tail
          const v = raySpeed * (0.64 + 0.36 * f);
          const isTip = b === 0;
          const col = hdrColor(baseTint, isTip ? 2.12 : 0.82 + 1.12 * f, 2.18);
          const splitAt = isTip && k % 2 === 0 ? 0.76 + rnd() * 0.36 : 0;
          const slot = emitShell(
            pos.x, pos.y, pos.z,
            dx * v, dy * v + 1.05 * scale, dz * v,
            col, 2.25 + 0.95 * f + 0.32 * rnd(),
            (0.22 + 0.20 * f) * scale, 3, splitAt, 2, 1,
          );
          fall[slot] = 0.62 + 0.52 * f * f;
        }
      }
      // Dense contrasting inner golden-ivory chrysanthemum core
      const innerN = Math.round(92 * clamp(scale, 0.75, 1.35));
      for (let k = 0; k < innerN; k++) {
        const u = (2 * (k + 0.5)) / innerN - 1;
        const th = k * 2.39996 + 0.5;
        const r = Math.sqrt(Math.max(0, 1 - u * u));
        const v = speed * (0.52 + 0.08 * rnd());
        const base = k % 3 === 0 ? WARM_IVORY : ROYAL_GOLD;
        const slot = emitShell(
          pos.x, pos.y, pos.z,
          r * Math.cos(th) * v, u * v + 0.65 * scale, r * Math.sin(th) * v,
          hdrColor(base, 1.98, 2.18), 1.95 + 0.42 * rnd(), 0.34 * scale, 1, 0, 2,
        );
        fall[slot] = 0.58;
      }
      // Delayed shimmering silver crackle halo blooming around outer tips
      secondBreaks.push({
        at: simTime + 0.52,
        pos: pos.clone(),
        scale,
        count: 56,
        shell: 2,
        color: SILVER_CRACKLE,
        accent: WARM_IVORY,
        gain: 2.08,
        speed: speed * 0.80,
      });
      emitShell(pos.x, pos.y, pos.z, 0, 0.48, 0, [1.85, 1.42, 0.58], 0.26, 0.72 * scale, 0, 0, 2);
      return;
    } else if (type === SIG_STAR) {
      recordBurstFlash(pos, ICE_BLUE, scale, 1.0, true);
      // Signature 'starburst': 八芒雪晶星爆 — crisp 8-pointed crystalline snowflake star in ice-blue & warm ivory
      const speed = 8.8 * scale;
      const lift = 0.62 * scale;
      for (let arm = 0; arm < 8; arm++) {
        const a = (arm / 8) * TAU;
        const dirX = Math.cos(a), dirY = Math.sin(a);
        const zTilt = 0.08 * (arm % 2 === 0 ? 1 : -1);
        // 18 graduated sparks tracing each crisp crystalline arm
        for (let s = 1; s <= 18; s++) {
          const f = s / 18; // 0.05..1.0
          const v = speed * (0.16 + 0.90 * f);
          const colBase = [
            mix(WARM_IVORY[0], ICE_BLUE[0], smooth(0.28, 0.88, f)),
            mix(WARM_IVORY[1], ICE_BLUE[1], smooth(0.28, 0.88, f)),
            mix(WARM_IVORY[2], ICE_BLUE[2], smooth(0.28, 0.88, f)),
          ];
          const isOuter = f > 0.55;
          const slot = emitShell(
            pos.x, pos.y, pos.z,
            dirX * v, dirY * v + lift, zTilt * v,
            hdrColor(colBase, isOuter ? 2.12 : 1.98, 2.18),
            2.42 + 0.35 * rnd(), (0.24 + 0.22 * f) * scale, isOuter ? 2 : 1, 0, 2,
          );
          fall[slot] = 0.28;
        }
        // Two pairs of snowflake crystalline chevron barbs per primary arm
        for (const anchor of [0.56, 0.78]) {
          for (const side of [-1, 1]) {
            const ba = a + side * 0.66;
            const bx = Math.cos(ba), by = Math.sin(ba);
            for (let b = 1; b <= 4; b++) {
              const bf = b / 4;
              const len = speed * (anchor === 0.56 ? 0.22 : 0.15) * bf;
              const vx = dirX * speed * anchor + bx * len;
              const vy = dirY * speed * anchor + by * len + lift;
              const vz = zTilt * speed * anchor + side * 0.04 * len;
              const slot = emitShell(
                pos.x, pos.y, pos.z,
                vx, vy, vz,
                hdrColor(b === 4 ? CHAMP_WHITE : ICE_BLUE, 2.08, 2.18),
                2.22 + 0.34 * rnd(), (0.25 + 0.08 * bf) * scale, 2, 0, 2,
              );
              fall[slot] = 0.28;
            }
          }
        }
        // Secondary mid-spike at +22.5° offset in warm luminous ivory
        const ma = a + TAU / 16;
        const mx = Math.cos(ma), my = Math.sin(ma);
        for (let s = 1; s <= 9; s++) {
          const f = s / 9;
          const v = speed * (0.14 + 0.44 * f);
          const slot = emitShell(
            pos.x, pos.y, pos.z,
            mx * v, my * v + lift, -zTilt * v * 0.6,
            hdrColor(WARM_IVORY, 2.08, 2.18),
            2.20 + 0.34 * rnd(), (0.22 + 0.14 * f) * scale, s >= 7 ? 2 : 1, 0, 2,
          );
          fall[slot] = 0.30;
        }
      }
      // Subtle 3D crystalline depth halo so side/aerial angles also sparkle in full volume
      for (let i = 0; i < 48; i++) {
        const u = (2 * (i + 0.5)) / 48 - 1;
        const th = i * 2.39996;
        const r = Math.sqrt(Math.max(0, 1 - u * u));
        const v = speed * (0.42 + 0.10 * rnd());
        const slot = emitShell(
          pos.x, pos.y, pos.z,
          r * Math.cos(th) * v, u * v * 0.85 + lift, r * Math.sin(th) * v * 0.85,
          hdrColor(i % 2 === 0 ? ICE_BLUE : WARM_IVORY, 1.88, 2.14),
          1.90 + 0.42 * rnd(), 0.26 * scale, 2, 0, 2,
        );
        fall[slot] = 0.30;
      }
      emitShell(pos.x, pos.y, pos.z, 0, 0.42, 0, [1.72, 1.98, 2.14], 0.25, 0.72 * scale, 0, 0, 2);
      return;
    }

    if (type === HEART) {
      recordBurstFlash(pos, colA, scale, 1.0, true);
      const speed = 6.5*scale;
      for (const [i,p] of heartPetals.entries()) {
        const tint = i%4 ? colA : CHAMPAGNE;
        const slot = emitShell(pos.x,pos.y,pos.z, p.x*speed,p.y*speed+.66,p.z*speed,
          tint.map(c=>c*1.58), 2.84+.35*rnd(), .35*scale, 1);
        fall[slot] = .35;
        if (i%3===0) {
          const echo = emitShell(pos.x,pos.y,pos.z, p.x*speed*.83,p.y*speed*.83+.66,p.z*speed,
            colB, 1.72+.4*rnd(), .20*scale, 2);
          fall[echo] = .35;
        }
      }
    } else if (type === PEONY) {
      recordBurstFlash(pos, colA, scale, 1.0, true);
      // A dense, round jewel shell opens first. The second colour ignites
      // in the same centre after a clear interval, behind the first petals.
      const count = Math.round(224*scale);
      const speed = 9.2*scale;
      for (let i=0; i<count; ++i) {
        const u = 2*(i+.5)/count-1, a = i*2.39996;
        const v = speed*(.94+.12*rnd()), r = Math.sqrt(Math.max(0,1-u*u));
        const tint = i%11 ? colA : CHAMPAGNE;
        emitShell(pos.x,pos.y,pos.z, v*r*Math.cos(a),v*u+.52,v*r*Math.sin(a),
          tint.map(c=>c*1.86), 2.15+.42*rnd(), .40*scale, 1);
      }
      secondBreaks.push({at:simTime+.53, pos:pos.clone(),scale,color:colB,speed:speed*.57});
    } else if (willow) {
      recordBurstFlash(pos, goldBrocade, scale, 1.0, true);
      // STYLE 0: Multi-Stage Golden Weeping-Willow / Brocade Crown with glittering crackle tips
      const strands = Math.round(68 * scale);
      // Mirror the main ribs; their smaller falling sparks remain independent.
      const steps = pairedWillow ? 10 : 6;
      for (let k = 0; k < strands; k++) {
        const u = pairedWillow ? 1.65*(k+.5)/strands-.67 : rnd() * 2 - 1;
        const th = pairedWillow ? k*2.39996 : rnd()*TAU;
        const r = Math.sqrt(Math.max(0, 1 - u * u));
        const dx = r * Math.cos(th) * (pairedWillow && pos.x<0 ? -1 : 1);
        const dy = u, dz = r * Math.sin(th);
        const speed = sp * (pairedWillow ? 1+.055*Math.cos(3.2*k) : .86+rnd()*.26);
        const baseTint = k % 5 === 0 ? champWhite : goldBrocade;
        // Heavy tips fall ahead of the finer, slower embers, bending each strand.
        for (let b = 0; b <= steps; b++) {
          const f = 1 - b / steps;
          const v = speed * (0.62 + 0.38 * f);
          const slot = emitShell(pos.x, pos.y, pos.z, dx*v, dy*v + 1.1*scale, dz*v,
            baseTint.map(c => c * (0.58 + 1.32*f)), 2.28 + rnd()*0.38 + 1.18*f,
            (0.22 + 0.21*f)*scale, 3, b === 0 && k % 4 === 0 ? 0.94 + rnd()*0.94 : 0);
          fall[slot] = 0.58 + 1.16*f*f;
        }
      }
    } else if (type === 1) {
      recordBurstFlash(pos, colA, scale, 1.0, true);
      // STYLE 1: Dual-Ring Chrysanthemum (crisp outer blossom + tilted contrasting Saturn halo + sparkle core)
      const outerN = Math.round(230 * scale);
      for (let k = 0; k < outerN; k++) {
        const u = rnd() * 2 - 1, th = rnd() * TAU, r = Math.sqrt(Math.max(0, 1 - u * u));
        const dx = r * Math.cos(th), dy = u, dz = r * Math.sin(th);
        const v = sp * (0.94 + rnd() * 0.12);
        const col = k % 5 === 0 ? CHAMPAGNE : colA;
        emitShell(pos.x, pos.y, pos.z, dx * v, dy * v, dz * v, col.map((c) => c * 2.45), 2.1 + rnd() * 0.75, 0.42 * scale, 1, k % 14 === 0 ? 0.72+rnd()*0.68 : 0);
        if (k % 2 === 0) {
          // Trailing golden comet echo just behind the petal tip
          emitShell(pos.x, pos.y, pos.z, dx * v * 0.80, dy * v * 0.80, dz * v * 0.80, goldBrocade.map((c) => c * 1.7), 1.75 + rnd() * 0.55, 0.28 * scale, 3);
        }
      }
      // Tilted equatorial dual ring (Saturn halo)
      const tiltX = (rnd() - 0.5) * 1.15;
      const tiltZ = (rnd() - 0.5) * 1.15;
      const cx = Math.cos(tiltX), sx = Math.sin(tiltX), cz = Math.cos(tiltZ), sz = Math.sin(tiltZ);
      const ringN = Math.round(108 * scale);
      for (let k = 0; k < ringN; k++) {
        const th = (k / ringN) * TAU + rnd() * 0.04;
        const vr = sp * (0.86 + rnd() * 0.06);
        let vx = Math.cos(th) * vr;
        let vy = (rnd() - 0.5) * 0.35;
        let vz = Math.sin(th) * vr;
        // Rotate ring by tiltX then tiltZ
        const y1 = vy * cx - vz * sx, z1 = vy * sx + vz * cx;
        const x2 = vx * cz - y1 * sz, y2 = vx * sz + y1 * cz;
        emitShell(pos.x, pos.y, pos.z, x2, y2, z1, colB.map((c) => c * 2.75), 2.0 + rnd() * 0.65, 0.46 * scale, 2);
      }
    } else {
      // STYLE 2: Royal Crossette Peony-to-Crackle (theme crown splitting into glittering sub-clusters)
      recordBurstFlash(pos, colA, scale, 1.0, true);
      const n = Math.round(250 * scale);
      for (let k = 0; k < n; k++) {
        const u = rnd() * 2 - 1, th = rnd() * TAU, r = Math.sqrt(Math.max(0, 1 - u * u));
        const v = sp * (k % 2 === 0 ? (0.85 + rnd() * 0.20) : (0.50 + rnd() * 0.14));
        const col = k % 3 === 0 ? colB : colA;
        emitShell(pos.x, pos.y, pos.z, r * Math.cos(th) * v, u * v, r * Math.sin(th) * v, col.map((c) => c * 2.4), 2.0 + rnd() * 0.85, 0.38 * scale, k % 2 === 0 ? 3 : 2);
      }
      // 10 crisp cardinal crossette sub-bursts
      for (let k = 0; k < 10; k++) {
        const u = ((k + 0.5) / 10) * 1.6 - 0.8;
        const th = k * 2.39996 + rnd() * 0.3;
        const r = Math.sqrt(Math.max(0, 1 - u * u));
        const dist = sp * 0.38;
        subBursts.push({
          at: simTime + 0.42 + rnd() * 0.16,
          x: pos.x + r * Math.cos(th) * dist,
          y: pos.y + u * dist,
          z: pos.z + r * Math.sin(th) * dist,
          col: k % 2 === 0 ? goldBrocade : colB,
          scale: scale * 0.82,
        });
      }
    }
    // One amber kernel instead of dozens of coincident white sprites.
    emitShell(pos.x,pos.y,pos.z, 0,0.45,0, [1.5,0.74,0.19],0.26,0.72*scale,0);
  }

  function explode(s) {
    detonateShell(s.p, s.col, s.col2, s.type, s.scale || 1.0);
  }

  function fireworkAt(pos, palette = DEFAULT_PALETTE, styleOrScale = 1.0, styleOrScale2 = -1, durationOverride = null) {
    const dst = toVec3(pos);
    const pal = palette && palette.length ? palette : DEFAULT_PALETTE;
    const colA = pal[Math.floor(rnd() * pal.length)];
    const colB = pal[Math.floor(rnd() * pal.length)];
    let scale = 1.0;
    let style = -1;
    if (typeof styleOrScale === 'string') {
      style = resolveStyle(styleOrScale);
      if (typeof styleOrScale2 === 'number' && Number.isFinite(styleOrScale2) && styleOrScale2 > 0) {
        scale = styleOrScale2;
      }
    } else {
      if (typeof styleOrScale === 'number' && Number.isFinite(styleOrScale) && styleOrScale > 0) {
        scale = styleOrScale;
      }
      style = resolveStyle(styleOrScale2);
    }
    const finalStyle = style >= 0 ? style : Math.floor(rnd() * 3);
    if (typeof durationOverride === 'number' && Number.isFinite(durationOverride) && durationOverride > 0) {
      const from = new THREE.Vector3(dst.x * 0.72, 0.8, dst.z * 0.65);
      launchShell(from, dst, pal, finalStyle, scale, durationOverride);
      return;
    }
    detonateShell(dst, colA, colB, finalStyle, scale);
  }

  function sparkle(pos, col, n = 160, speed = 3) {
    for (let k = 0; k < n; k++) {
      const u = rnd() * 2 - 1, th = rnd() * TAU, r = Math.sqrt(Math.max(0, 1 - u * u)), v = speed * (0.3 + rnd());
      emit(pos.x, pos.y, pos.z, r * Math.cos(th) * v, Math.abs(u) * v + 1, r * Math.sin(th) * v, col.map((c) => c * 2), 0.9 + rnd() * 0.8, 0.13, 2);
    }
  }
  function ring(pos, col) {
    for (let k = 0; k < 900; k++) {
      const th = rnd() * TAU, v = 9.5 + rnd() * 3.5;
      emit(pos.x, pos.y, pos.z, Math.cos(th) * v, (rnd() - 0.5) * 0.6, Math.sin(th) * v, col.map((c) => c * 2.4), 1.1 + rnd() * 0.4, 0.21, 1);
    }
  }

  // ---------------------------------------------------------------- sculpted hexagonal brass-capped wish lanterns (许愿灯)
  const lanternAssets = buildLanternAssets();
  const lanterns = [];
  // One instance batch each for paper, brass and flame, even at full celebration density.
  const maxLanterns = 46;
  const phases = new THREE.InstancedBufferAttribute(new Float32Array(maxLanterns), 1);
  lanternAssets.shadeGeo.setAttribute('aPhase', phases);
  const lanternBatches = ['shade', 'hardware', 'flame'].map((part) => {
    const batch = new THREE.InstancedMesh(lanternAssets[part + 'Geo'], lanternAssets[part + 'Mat'], maxLanterns);
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    batch.frustumCulled = false;
    batch.count = 0;
    scene.add(batch);
    return batch;
  });

  function launchLanterns(count = 16) {
    for (let i = 0; i < count; i++) {
      if (lanterns.length >= maxLanterns) lanterns.shift();
      const m = new THREE.Object3D();
      const side = i % 2 ? 1 : -1;
      const x = side * (7.6 + rnd() * 8.8);
      const z = -14 + 20 * (Math.floor(i / 2) + rnd()) / Math.ceil(count / 2);
      m.position.set(x, 0.9 + rnd() * 1.7, z);
      m.rotation.y = rnd() * TAU;
      lanterns.push({
        m, x, z, side,
        sc: 0.82 + rnd() * 0.48,
        vy: 0.72 + rnd() * 0.52,
        ph: rnd() * TAU,
        sway: 0.34 + rnd() * 0.42,
        spin: (rnd() - 0.5) * 0.35,
        age: 0,
        max: 22 + rnd() * 10,
        nextEmber: 0.4 + rnd() * 0.8,
      });
    }
  }

  // Let the two wings take turns framing the single rose in the west.
  function grandFinale(theme) {
    const gold = [CHAMPAGNE, [1,.90,.64]];
    function wings(delay,x,y,z,style,scale,duration) {
      finaleQueue.push({at:simTime+delay,fn:()=>{
        for (const side of [-1,1]) {
          const from = new THREE.Vector3(side*(x*.78+2),.5,-14);
          const target = new THREE.Vector3(side*x,y,z);
          const rubyFirst = (side<0) === (delay<3);
          const outer = rubyFirst ? RUBY : SAPPHIRE;
          const inner = rubyFirst ? SAPPHIRE : RUBY;
          launchShell(from,target,style===PEONY ? [outer] : gold,style,scale,duration,inner);
        }
      }});
    }

    // At 42 degrees the top of the hero frame is just under y=30
    // at z=-26. Leave room for the upper petals as well as the tails.
    wings(0,    24.0,24.1,-26.0,WILLOW,.93,1.20);
    wings(.89,  12.8,24.3,-25.8,PEONY, .83,1.08);
    wings(2.08, 18.4,24.6,-26.0,WILLOW,.86,1.18);
    wings(3.28, 27.0,24.0,-25.1,PEONY, .76,1.04);
    finaleQueue.push({at:simTime+3.4,fn:()=>launchLanterns(12)});
    finaleQueue.push({at:simTime+4.45,fn:()=>{
      launchShell(new THREE.Vector3(-11,.5,-15),new THREE.Vector3(-15.6,25.65,-26),
        [ROSE],HEART,1,1.26,theme?.spark ?? CHAMPAGNE);
    }});
  }

  // Romantic choreographed coronation triad elevated cleanly above the Tree Star & Palace Dome
  function heartConfessionVolley(theme, opts = {}) {
    clearQueueGroup('heartConfession');
    const rosePal = [ROSE_RUBY, PEACH_ROSE, CHAMP_GOLD];
    const crownPal = [CHAMP_GOLD, SAPPHIRE_CROWN, ROYAL_GOLD];
    const accent = theme?.spark ?? CHAMP_GOLD;
    // 0.00s: Twin rising golden trails -> left heart bursts at 0.95s, right heart bursts at 1.18s
    launchShell(new THREE.Vector3(-10.5, 0.8, -16), new THREE.Vector3(-13.5, 24.8, -26),
      rosePal, SIG_HEART, 0.88, 0.95, accent);
    launchShell(new THREE.Vector3(10.5, 0.8, -16), new THREE.Vector3(13.5, 24.8, -26),
      rosePal, SIG_HEART, 0.88, 1.18, accent);
    // 0.60s -> bursts at 1.65s: grand central rose-gold heart cleanly above tree topper star
    finaleQueue.push({
      at: simTime + 0.60,
      group: 'heartConfession',
      fn: () => {
        launchShell(new THREE.Vector3(0, 1.0, -22), new THREE.Vector3(0, 32.8, -30),
          rosePal, SIG_HEART, 1.04, 1.05, accent);
      },
    });
    // 1.10s -> bursts at 2.20s (+0.55s after main heart): floating royal blue-gold diadem above heart
    finaleQueue.push({
      at: simTime + 1.10,
      group: 'heartConfession',
      fn: () => {
        launchShell(new THREE.Vector3(0, 2.0, -24), new THREE.Vector3(0, 37.8, -30),
          crownPal, SIG_CROWN, 0.86, 1.10, CHAMP_GOLD);
      },
    });
    const wishTarget = opts?.wishStarDir || opts?.wishStar;
    if (wishTarget) {
      finaleQueue.push({
        at: simTime + 4.80,
        group: 'heartConfession',
        fn: () => {
          launchWishEmber(new THREE.Vector3(0, 34.5, -30), wishTarget);
        },
      });
    }
  }

  // Symmetrical 5-point Versailles golden brocade fan salvo rising right behind the Palace Mansard roofline
  function palaceRooftopBarrage(theme) {
    clearQueueGroup('rooftopBarrage');
    const goldPal = [ROYAL_GOLD, CHAMP_WHITE, theme?.spark ?? CHAMPAGNE];
    const crownPal = [ROYAL_GOLD, SAPPHIRE, CHAMP_WHITE];
    // Wave 1 (immediate): outer palace wings x = -22, +22
    for (const x of [-22, 22]) {
      launchShell(new THREE.Vector3(x, 13.8, -46), new THREE.Vector3(x, 24.5, -46),
        goldPal, SIG_CHRYS, 0.96, 0.86, SILVER_CRACKLE);
    }
    // Wave 2 (+0.40s): inner palace pavilions x = -11, +11
    finaleQueue.push({
      at: simTime + 0.40,
      group: 'rooftopBarrage',
      fn: () => {
        for (const x of [-11, 11]) {
          launchShell(new THREE.Vector3(x, 14.8, -46), new THREE.Vector3(x, 27.5, -46),
            goldPal, SIG_CHRYS, 1.02, 0.90, SILVER_CRACKLE);
        }
      },
    });
    // Wave 3 (+0.82s): central dome pinnacle x = 0 (grand golden chrysanthemum + royal crown halo)
    finaleQueue.push({
      at: simTime + 0.82,
      group: 'rooftopBarrage',
      fn: () => {
        launchShell(new THREE.Vector3(0, 15.8, -46), new THREE.Vector3(0, 31.2, -46),
          goldPal, SIG_CHRYS, 1.14, 0.96, SILVER_CRACKLE);
        launchShell(new THREE.Vector3(0, 15.8, -46), new THREE.Vector3(0, 31.2, -46),
          crownPal, SIG_CROWN, 1.02, 0.98, ROYAL_GOLD);
      },
    });
  }

  // Legacy auto shooting stars retired — sky_magic.js owns all night-sky meteors (no-op stub kept for compatibility)
  function triggerShootingStar() {}
  let ambientLanternT = 9;

  // ---------------------------------------------------------------- 3D animated Santa's sleigh
  const santaSleigh = buildSantaSleigh(scene, textures);

  const st = [0, 0, 0, 0], p3 = [0, 0, 0], tmp = new THREE.Vector3();
  let burstDone = false;
  function update(t, dt, S, camera, pixel, theme) {
    simTime = t;
    if (!hasExplicitCamPos && camera?.position) camPos.copy(camera.position);
    LU.uPixel.value = pixel; PU.uTime.value = t;
    const morph = clamp((S.gal || 0) + (S.heart || 0));
    PU.uTopper.value.set(mix(ORB_Y + 0.38, 14.8, morph), 1 + 0.32 * morph);
    dustU.uTime.value = t;
    dustU.uLit.value = smooth(I.ignite, I.full+1, S.intro);
    dust.visible = dustU.uLit.value > .001;
    moonShafts.visible = dust.visible;
    lanternAssets.lanternU.uTime.value = t;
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

    // Scheduled grandFinale waves
    for (let i = finaleQueue.length - 1; i >= 0; i--) {
      if (t >= finaleQueue[i].at) {
        const fn = finaleQueue[i].fn;
        finaleQueue.splice(i, 1);
        fn();
      }
    }

    for (let i = secondBreaks.length-1; i >= 0; i--) {
      const b = secondBreaks[i];
      if (t < b.at) continue;
      secondBreaks.splice(i,1);
      recordBurstFlash(b.pos, b.color, b.scale, 0.58, false);
      const count = Math.round((b.count ?? 96)*b.scale);
      const sFlag = b.shell ?? 1;
      for (let j=0; j<count; j++) {
        const u = (j+0.5)*2/count-1, a = j*2.39996;
        const radius = Math.sqrt(Math.max(0,1-u*u));
        const v = b.speed*(0.91+0.16*rnd());
        const tint = j%6 ? b.color : (b.accent ?? CHAMPAGNE);
        emitShell(b.pos.x,b.pos.y+0.35*b.scale,b.pos.z,
          radius*Math.cos(a)*v,u*v+0.48,radius*Math.sin(a)*v,
          hdrColor(tint, b.gain ?? 2.08, 2.18), 1.72+rnd()*0.55,0.34*b.scale,2, 0, sFlag);
      }
    }

    // Delayed multi-stage firework crackle sub-bursts
    for (let i = subBursts.length - 1; i >= 0; i--) {
      const sb = subBursts[i];
      if (t >= sb.at) {
        subBursts.splice(i, 1);
        const cnt = Math.round(24 * sb.scale);
        for (let k = 0; k < cnt; k++) {
          const uu = rnd() * 2 - 1, th = rnd() * TAU, rr = Math.sqrt(Math.max(0, 1 - uu * uu));
          const v = (2.4 + rnd() * 2.8) * sb.scale;
          emitShell(sb.x, sb.y, sb.z, rr * Math.cos(th) * v, uu * v, rr * Math.sin(th) * v, sb.col.map((c) => c * 2.65), 0.72 + rnd() * 0.48, 0.24 * sb.scale, 2);
        }
      }
    }

    // Rising firework shells
    for (let k = shells.length - 1; k >= 0; k--) {
      const s = shells[k]; s.t += dt; const e = clamp(s.t / s.dur); const ee = e * (2 - e);
      s.p.lerpVectors(s.from, s.to, ee);
      const trailShell = s.type >= SIG_HEART ? 2 : 1;
      const trailCol = s.type >= SIG_HEART ? [1.65, 1.15, 0.52] : [2.0, 1.38, 0.65];
      emitShell(s.p.x, s.p.y, s.p.z, (rnd() - 0.5) * 0.35, -0.55, (rnd() - 0.5) * 0.35, trailCol, 0.52, 0.19, 0, 0, trailShell);
      if (e >= 1) { explode(s); shells.splice(k, 1); }
    }

    // Wish-star epilogue champagne-rose shooting embers
    for (let k = wishEmbers.length - 1; k >= 0; k--) {
      const w = wishEmbers[k];
      w.t += dt;
      const u = clamp(w.t / w.dur);
      const e = u * u * (3 - 2 * u);
      const inv = 1 - e;
      w.prev.copy(w.pos);
      w.pos.set(
        inv * inv * w.from.x + 2 * inv * e * w.mid.x + e * e * w.to.x,
        inv * inv * w.from.y + 2 * inv * e * w.mid.y + e * e * w.to.y,
        inv * inv * w.from.z + 2 * inv * e * w.mid.z + e * e * w.to.z,
      );
      const distScale = clamp(w.pos.distanceTo(camPos) / 65, 0.9, 2.8);
      for (let s = 0; s < 3; s++) {
        const f = s / 3;
        const px = mix(w.prev.x, w.pos.x, f);
        const py = mix(w.prev.y, w.pos.y, f);
        const pz = mix(w.prev.z, w.pos.z, f);
        const col = s === 0 ? hdrColor(CHAMP_GOLD, 1.48, 1.6) : hdrColor(s === 1 ? PEACH_ROSE : ROSE_RUBY, 1.24, 1.4);
        const slot = emitShell(
          px, py, pz,
          (rnd() - 0.5) * 0.45, (rnd() - 0.5) * 0.35 - 0.15, (rnd() - 0.5) * 0.45,
          col, 0.58 + 0.28 * rnd(), (0.44 - s * 0.08) * distScale, 2, 0, 2,
        );
        fall[slot] = 0.05;
      }
      if (u >= 1) {
        // Gentle champagne-rose starlight bloom upon reaching the personal wish star
        for (let b = 0; b < 28; b++) {
          const uu = rnd() * 2 - 1, th = rnd() * TAU, rr = Math.sqrt(Math.max(0, 1 - uu * uu));
          const v = (2.6 + rnd() * 3.2) * distScale * 0.55;
          const bCol = b % 3 === 0 ? hdrColor(CHAMP_GOLD, 1.42, 1.55) : hdrColor(PEACH_ROSE, 1.24, 1.42);
          const slot = emitShell(w.to.x, w.to.y, w.to.z, rr * Math.cos(th) * v, uu * v, rr * Math.sin(th) * v, bCol, 0.95 + rnd() * 0.55, 0.38 * distScale, 2, 0, 2);
          fall[slot] = 0.06;
        }
        wishEmbers.splice(k, 1);
      }
    }

    // Particle integration (graceful weeping-willow droop for kind === 3; supports negative start-age ballistic trails)
    const g = 3.2;
    const dragStd = Math.exp(-dt * 1.4);
    const dragWillow = Math.exp(-dt * 1.58);
    for (let i = 0; i < NP; i++) {
      const o = i * 4; if (A[o] > A[o + 1]) continue;
      const prevAge = A[o];
      A[o] += dt;
      if (A[o] < 0) continue;
      const stepDt = prevAge < 0 ? A[o] : dt;
      const j = i * 3;
      if (splitAge[i] > 0 && A[o] >= splitAge[i]) {
        splitAge[i] = 0;
        // A falling spray peels away from the tip: honey-to-ember (tone 0) or shimmering silver crackle (tone 1).
        const size = A[o+2];
        const silver = splitTone[i] === 1;
        const sFlag = shellFlags.getX(i) || 1;
        const nSplit = silver ? 7 : 9;
        for (let b=0; b<nSplit; b++) {
          const a = b*2.39996, v = (silver ? 0.54 : 0.42)+rnd()*(silver ? 1.24 : 1.16);
          const cSplit = silver
            ? (b%3 ? [1.38, 1.46, 1.62] : [1.36, 1.05, 0.52])
            : (b%3 ? [1.44, 0.72, 0.18] : [1.55, 1.25, 0.68]);
          const slot = emitShell(P[j],P[j+1],P[j+2], V[j]*0.44+Math.cos(a)*v,
            V[j+1]*0.36+rnd()*1.75-0.85, V[j+2]*0.44+Math.sin(a)*v,
            cSplit, (silver ? 0.68 : 0.74)+rnd()*0.80, size*(silver ? 0.54 : 0.58), 2, 0, sFlag);
          if (silver) fall[slot] = 0.52;
        }
      }
      const kind = A[o + 3];
      const drag = stepDt === dt
        ? (kind > 2.5 ? dragWillow : dragStd)
        : Math.exp(-stepDt * (kind > 2.5 ? 1.58 : 1.4));
      V[j] *= drag;
      V[j + 1] = V[j + 1] * drag - g * stepDt * fall[i];
      V[j + 2] *= drag;
      P[j] += V[j] * stepDt; P[j + 1] += V[j + 1] * stepDt; P[j + 2] += V[j + 2] * stepDt;
    }
    shellFlags.needsUpdate = true;
    pg.attributes.position.needsUpdate = true; pg.attributes.aA.needsUpdate = true; pg.attributes.color.needsUpdate = true;

    // Ambient + triggered sculpted sky lanterns with delicate rising ember wisps
    if (S.intro > I.full + 1.2 && t > ambientLanternT) { ambientLanternT = t + 3.8 + rnd() * 2.5; launchLanterns(2); }
    for (let i = lanterns.length - 1; i >= 0; i--) {
      const l = lanterns[i]; l.age += dt;
      l.m.position.y += l.vy * dt;
      l.m.position.x = l.x + Math.sin(t * 0.63 + l.ph) * l.sway + l.side * 0.085 * l.age;
      l.m.position.z = l.z + Math.cos(t * 0.50 + l.ph) * l.sway;
      l.m.rotation.z = Math.sin(t * 1.2 + l.ph) * 0.08;
      l.m.rotation.y += l.spin * dt;
      const fade = smooth(0, 1.5, l.age) * (1 - smooth(l.max - 4, l.max, l.age));
      l.m.scale.setScalar(Math.max(0.001, l.sc * fade));
      if (fade > 0.35 && l.age >= l.nextEmber) {
        l.nextEmber = l.age + 0.55 + rnd() * 0.65;
        emit(
          l.m.position.x + (rnd() - 0.5) * 0.08,
          l.m.position.y - 0.14 * l.sc,
          l.m.position.z + (rnd() - 0.5) * 0.08,
          (rnd() - 0.5) * 0.22 + 0.12,
          0.35 + rnd() * 0.35,
          (rnd() - 0.5) * 0.22,
          [2.4, 1.35, 0.42],
          1.15 + rnd() * 0.7,
          0.075 + rnd() * 0.045,
          2,
        );
      }
      if (l.age >= l.max) lanterns.splice(i, 1);
    }
    for (let i = 0; i < lanterns.length; i++) {
      const { m, ph } = lanterns[i];
      m.updateMatrix();
      phases.setX(i, ph);
      for (const batch of lanternBatches) batch.setMatrixAt(i, m.matrix);
    }
    phases.needsUpdate = true;
    for (const batch of lanternBatches) {
      batch.count = lanterns.length;
      batch.instanceMatrix.needsUpdate = true;
    }

    // Night-sky meteors are exclusively driven by sky_magic.js (legacy fx shooting stars retired).

    // 3D animated Santa sleigh & reindeer team
    santaSleigh.update(t, dt, emit, theme);
  }

  return {
    update,
    emit,
    setCameraPos,
    getBurstFlash,
    launchWishEmber,
    triggerShootingStar,
    firework,
    fireworkAt,
    grandFinale,
    heartConfessionVolley,
    palaceRooftopBarrage,
    sparkle,
    ring,
    launchLanterns,
    santa: (t, dur = 9.0) => { santaSleigh.launch(t, dur); },
    santaSleigh,
    leaderUniforms: LU,
  };
}
