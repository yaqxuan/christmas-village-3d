// Gothic Cathedral stained-glass rose window ground projection, lead-mullion mosaic & golden-prism light motes.
import * as THREE from 'three';
import { GLSL_COMMON, clamp, mulberry32 } from './util.js';

const DEFAULT_CATHEDRAL_POS = { x: -18.5, y: 0, z: -21.5, yaw: 0.60 };

// Project the camera ray through the mist back to the oak portal. The soft
// exclusion follows the doorway at oblique views as well as head-on.
const PORTAL_CLEARANCE = /* glsl */`
  float portalClear(vec3 eye, vec3 point) {
    vec3 ray = point-eye;
    if (ray.z>=-0.001 || point.z<=3.84) return 1.0;
    vec2 p = point.xy + ray.xy*((3.84-point.z)/ray.z);
    float arch = 3.49-0.76*p.x*p.x;
    return smoothstep(0.02,0.32,max(abs(p.x)-0.99,p.y-arch));
  }
`;

/**
 * Builds the cathedral stained-glass rose light projection on the plaza snow, angled light veil,
 * and slowly drifting golden-prism light motes floating inside the rose-window beam.
 * @param {THREE.Scene} scene
 * @param {{ rose: THREE.Texture }} textures
 * @param {{ x?: number, y?: number, z?: number, yaw?: number }} [cathedralPos]
 */
export function buildStainedLight(scene, textures, cathedralPos = {}) {
  const pos = { ...DEFAULT_CATHEDRAL_POS, ...cathedralPos };
  const group = new THREE.Group();
  group.name = 'Cathedral stained light';
  group.position.set(pos.x, pos.y ?? 0, pos.z);
  group.rotation.y = pos.yaw;
  scene.add(group);

  const getHalfHeight = () => {
    if (typeof window === 'undefined') return 420;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    return Math.max(240, (window.innerHeight || 720) * dpr * 0.5);
  };

  const uniforms = {
    uRose: { value: textures?.rose || null },
    uTime: { value: 0 },
    uDrift: { value: 0 },
    uBoost: { value: 0 },
    uGain: { value: 1.0 },
    uHalfHeight: { value: getHalfHeight() },
  };

  // 1) Ground stained-glass carpet in front of the cathedral portal (local z = 5.3..14.6, width 6.0, y = 0.014)
  // Keep projected triangles small when a close porch view clips the carpet.
  const carpetGeo = new THREE.PlaneGeometry(6.0, 9.3, 6, 8);
  carpetGeo.rotateX(-Math.PI / 2);
  const carpetMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader: /* glsl */`
      varying vec2 vLocalXZ;
      varying vec3 vWorldPos;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldPos = world.xyz;
        // Mesh is placed at local (0, 0.014, 9.95), so local XZ in cathedral space is position.xz + (0, 9.95)
        vLocalXZ = vec2(position.x, position.z + 9.95);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform sampler2D uRose;
      uniform float uTime, uBoost, uGain;
      varying vec2 vLocalXZ;
      varying vec3 vWorldPos;

      void main() {
        float tDist = clamp((vLocalXZ.y - 5.3) / 9.3, 0.0, 1.0);
        // Perspective fan expansion away from the rose window
        float spread = mix(0.74, 1.26, tDist);
        float rx = vLocalXZ.x / (2.35 * spread);
        float ry = (tDist - 0.46) * 2.08 / mix(0.86, 1.16, tDist);
        vec2 dPos = vec2(rx, ry);
        float r = length(dPos);

        float boost = clamp(uBoost, 0.0, 1.5);
        float haloR = r / (1.0 + 0.16 * boost);

        vec2 roseUv = clamp(dPos * 0.46 + 0.5, 0.004, 0.996);
        vec2 haloUv = clamp(dPos * 0.39 + 0.5, 0.004, 0.996);
        vec3 texCore = texture2D(uRose, roseUv).rgb;
        vec3 texHalo = texture2D(uRose, haloUv).rgb;

        // Separate the pigments in linear space. Keep the actual dark lead
        // seams from the source, even where the wider halo crosses them.
        float peak = max(max(texCore.r,texCore.g),texCore.b);
        float lead = smoothstep(0.018,0.18,peak);
        float neutral = min(min(texCore.r,texCore.g),texCore.b);
        vec3 pigment = max(texCore-neutral,vec3(0.0));
        float amber = min(pigment.r,pigment.g);
        vec3 jewel = vec3(1.36,0.012,0.049)*(pigment.r-amber)
                   + vec3(0.018,1.19,0.23)*(pigment.g-amber)
                   + vec3(0.046,0.24,1.50)*pigment.b
                   + vec3(1.47,1.03,0.12)*amber
                   + vec3(1.08,0.94,0.68)*neutral;
        vec3 jewelHalo = texHalo*vec3(1.06,0.86,0.68);

        // Soft circular mask & quad-edge feathering (zero inverted smoothstep)
        float coreMask = 1.0 - smoothstep(0.79, 1.025, r);
        float haloMask = (1.0 - smoothstep(0.66, 1.28, haloR)) * (0.10 + 0.22 * boost);
        float edgeX = 1.0 - smoothstep(2.15, 2.95, abs(vLocalXZ.x));
        float edgeZ = smoothstep(0.0, 0.14, tDist) * (1.0 - smoothstep(0.84, 1.0, tDist));

        // Eight lobes match rose.jpg. Feather the hairlines as the paving recedes.
        float ang = atan(dPos.y,dPos.x+(r<0.00001 ? 0.00001 : 0.0));
        float aa = max(0.002,fwidth(r));
        float spoke = abs(cos(4.0*ang))*r*0.25;
        float rim = abs(r-(0.91+0.028*cos(8.0*ang)));
        float seam = min(rim,spoke+0.12*invSmooth(0.40,0.56,r));
        float tracery = invSmooth(0.003,0.011+aa,seam)*invSmooth(0.014,0.075,aa);
        float transmission = (0.14+0.86*lead)*(1.0-0.65*tracery);
        float flow = sin(8.0*ang+r*9.0-uTime*0.86);
        float glint = smoothstep(0.84,1.0,flow)*smoothstep(0.20,0.92,peak);
        jewel += vec3(0.29,0.19,0.048)*glint*(0.42+amber);

        // Gentle cobblestone / snow micro-dapple breakup
        float dapple = 0.72 + 0.28 * vnoise(vWorldPos.xz * 2.7 + vec2(0.0, uTime * 0.03))
          * (0.76 + 0.24 * vnoise(vWorldPos.xz * 8.4));
        float shimmer = 0.94 + 0.06 * sin(uTime * 1.35 + vWorldPos.x * 1.7 - vWorldPos.z * 1.2);

        float breath = 0.91 + 0.09 * sin(uTime * 1.15);
        float strength = (0.53 * breath + 0.42 * boost) * max(uGain, 0.0);

        vec3 col = (jewel * coreMask + jewelHalo * haloMask * 0.58) * transmission
          * edgeX * edgeZ * dapple * shimmer * strength;
        if (dot(col, vec3(1.0)) < 0.0001) discard;
        gl_FragColor = vec4(clamp(col,0.0,2.4), 1.0);
      }
    `,
  });
  const carpet = new THREE.Mesh(carpetGeo, carpetMat);
  carpet.position.set(0, 0.014, 9.95);
  carpet.renderOrder = 2;
  group.add(carpet);

  // 2) Subtle angled stained-glass light veil starting right at the real rose window center (0, 6.03, 3.84)
  const veilTop = new THREE.Vector3(0, 6.03, 3.84);
  const veilBot = new THREE.Vector3(0, 0.18, 10.1);
  const veilGeo = buildCrossedVeilGeometry(veilTop, veilBot, 1.28, 2.42);
  const veilMat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalW, vLocal, vEye;
      void main() {
        vUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldPos = world.xyz;
        vNormalW = mat3(modelMatrix) * normal;
        vLocal = position;
        vEye = (cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform float uTime, uBoost, uGain;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormalW, vLocal, vEye;
      ${PORTAL_CLEARANCE}

      void main() {
        vec3 V = safeNormalize3(cameraPosition - vWorldPos);
        float graz = smoothstep(0.10, 0.58, abs(dot(safeNormalize3(vNormalW), V)));

        // Recover width after interpolation so the two triangles have the same gradient.
        float t = vUv.y;
        float r = vUv.x / mix(1.28, 2.42, t);
        float radial = exp(-2.6 * r * r) * (1.0 - smoothstep(0.48, 0.99, abs(r)));
        float vertical = smoothstep(0.0, 0.31, t) * (1.0 - smoothstep(0.55, 1.0, t));
        // Only the carpet resolves glass cells. Scattered light has no lead lines.
        float cloud = vnoise(vec2(r * 1.45, t * 2.8 - uTime * 0.08));
        vec3 haze = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.54, 0.51), cloud);
        float boost = clamp(uBoost, 0.0, 1.5);
        float breath = 0.92 + 0.08 * sin(uTime * 1.15);
        float strength = (0.040 * breath + 0.054 * boost) * max(uGain, 0.0);
        float alpha = radial * vertical * graz * (0.76 + 0.18 * cloud) * strength;
        gl_FragColor = vec4(clamp(haze,0.0,2.4), clamp(alpha*portalClear(vEye,vLocal),0.0,1.0));
      }
    `,
  });
  const veil = new THREE.Mesh(veilGeo, veilMat);
  veil.renderOrder = 3;
  group.add(veil);

  // 3) Delicate slowly drifting golden-prism light motes floating inside the angled stained-glass light veil
  const motes = buildPrismMotes(veilTop, veilBot, uniforms);
  motes.renderOrder = 4;
  group.add(motes);

  let lastT = null;
  let driftPhase = 0;

  function update(t, waveBoost = 0, themeState = null) {
    const safeT = Number.isFinite(t) ? t : 0;
    const boost = clamp(waveBoost, 0, 1.5);
    if (lastT === null || safeT < lastT || safeT - lastT > 1.0) {
      driftPhase = safeT * 0.065;
    } else {
      driftPhase += (safeT - lastT) * (0.065 + 0.32 * boost);
    }
    lastT = safeT;
    uniforms.uTime.value = safeT;
    uniforms.uDrift.value = driftPhase;
    uniforms.uBoost.value = boost;
    uniforms.uGain.value = themeState?.windowGain ?? 1.0;
    uniforms.uHalfHeight.value = getHalfHeight();
  }

  return { group, update };
}

/**
 * Builds delicate golden-prism dust motes drifting softly within the rose-window light cone.
 * Accelerates & sparkles gracefully when uBoost rises on cathedral bell toll.
 */
function buildPrismMotes(topA, botB, sharedUniforms) {
  const count = 148;
  const rng = mulberry32(9473);
  const beamDir = botB.clone().sub(topA).normalize();
  const beamSide = new THREE.Vector3(1, 0, 0);
  const beamUp = new THREE.Vector3().crossVectors(beamDir, beamSide).normalize();

  const positions = new Float32Array(count * 3);
  const params = new Float32Array(count * 4); // [u0, radFrac, angle, phase]
  const sizes = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  // Warm cathedral stained-glass prism palette (linear HDR friendly)
  const prismPalette = [
    [1.35, 0.98, 0.44], // warm gilded gold
    [1.42, 1.24, 0.86], // champagne ivory
    [1.30, 0.56, 0.62], // cathedral rose-ruby
    [0.38, 0.72, 1.35], // sapphire
    [0.28, 1.14, 0.70], // emerald
    [1.38, 0.82, 0.38], // honey amber
  ];

  for (let i = 0; i < count; i++) {
    const u0 = rng();
    const radFrac = Math.pow(rng(), 0.62);
    const angle = rng() * Math.PI * 2;
    const phase = rng();
    params.set([u0, radFrac, angle, phase], i * 4);
    // Initial static placeholder bounds for frustum culling
    const p = topA.clone().lerp(botB, u0);
    positions.set([p.x, p.y, p.z], i * 3);
    sizes[i] = i%4 ? 0.016+rng()*0.035 : 0.052+rng()*0.042;
    const pal = prismPalette[i % prismPalette.length];
    colors.set(pal, i * 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aParam', new THREE.BufferAttribute(params, 4));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uDrift: sharedUniforms.uDrift,
      uBoost: sharedUniforms.uBoost,
      uGain: sharedUniforms.uGain,
      uHalfHeight: sharedUniforms.uHalfHeight,
      uTopA: { value: topA.clone() },
      uBotB: { value: botB.clone() },
      uSide: { value: beamSide },
      uUp: { value: beamUp },
    },
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      ${PORTAL_CLEARANCE}
      attribute vec4 aParam;
      attribute float aSize;
      uniform float uTime, uDrift, uBoost, uGain, uHalfHeight;
      uniform vec3 uTopA, uBotB, uSide, uUp;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vSparkle;

      void main() {
        float speedScale = 0.34 + 0.66 * aParam.w;
        float u = fract(aParam.x + uDrift * speedScale);
        vec3 axisPos = mix(uTopA, uBotB, u);
        float coneR = mix(0.88, 1.92, u) * aParam.y;
        float swirl = aParam.z + uTime * (0.18 + 0.14 * aParam.w) + uDrift * 1.4;
        float sway = 0.12 * sin(uTime * 0.75 + aParam.w * 25.0);
        vec3 localPos = axisPos
          + uSide * (cos(swirl) * coneR + sway)
          + uUp * (sin(swirl) * coneR * 0.68 + 0.14 * cos(uTime * 0.62 + aParam.z));

        vec4 mv = modelViewMatrix * vec4(localPos, 1.0);
        float boost = clamp(uBoost, 0.0, 1.5);
        float endFade = smoothstep(0.03, 0.18, u) * (1.0 - smoothstep(0.76, 0.98, u));
        float twFreq = 1.9 + aParam.w * 3.2;
        float tw = 0.54 + 0.46 * sin(uTime * twFreq + uDrift * 6.0 + aParam.w * 41.0);
        float glint = safePow(0.5 + 0.5 * sin(uTime * (3.1 + aParam.w * 4.5) + aParam.z * 3.0), 4.0);

        vColor = color;
        vSparkle = glint * (0.45 + 0.95 * boost);
        vec3 eye = (cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix);
        float clearance = portalClear(eye,localPos)*smoothstep(0.06,0.45,localPos.y);
        float velvet = mix(0.28,0.82,smoothstep(0.026,0.082,aSize));
        vAlpha = endFade*clearance*velvet*(0.34+0.66*tw)*(0.78+0.88*boost)*max(uGain,0.0);

        float worldSize = aSize * (1.0 + 0.42 * boost + 0.25 * glint);
        float ptSize = worldSize * projectionMatrix[1][1] * uHalfHeight / max(-mv.z, 0.35);
        gl_PointSize = clamp(ptSize, 1.8, 22.0);
        gl_Position = vAlpha < 0.005 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      varying float vAlpha;
      varying float vSparkle;

      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r = length(q);
        if (r >= 1.0) discard;

        float core = 1.0 - smoothstep(0.04, 0.34, r);
        float halo = exp(-4.8 * r * r) * (1.0 - smoothstep(0.56, 1.0, r));
        // Delicate 4-point prism star glint
        float crossRays = exp(-14.0 * abs(q.x)) * exp(-3.4 * abs(q.y))
                        + exp(-14.0 * abs(q.y)) * exp(-3.4 * abs(q.x));
        float star = crossRays * (1.0 - smoothstep(0.25, 0.95, r)) * (0.28 + 0.55 * vSparkle);

        vec3 prismCol = mix(vColor, vec3(1.0, 0.97, 0.90), 0.35 * core);
        vec3 col = prismCol * (1.45 * core + 0.42 * halo + star) * vAlpha;
        if (dot(col, vec3(1.0)) < 0.0005) discard;
        gl_FragColor = vec4(clamp(col,0.0,2.4), 1.0);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'Rose prism light motes';
  points.frustumCulled = false;
  return points;
}

/**
 * Builds 2 crossed tapered light-veil quads merged into one geometry.
 * uv.x stores signed lateral distance in metres, uv.y spans [0, 1] from topA to botB.
 */
function buildCrossedVeilGeometry(topA, botB, topHalfW, botHalfW) {
  const dir = botB.clone().sub(topA).normalize();
  const baseSide = new THREE.Vector3(1, 0, 0);
  const baseUp = new THREE.Vector3().crossVectors(dir, baseSide).normalize();
  const rolls = [-0.46, 0.46];

  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  for (let p = 0; p < rolls.length; p++) {
    const c = Math.cos(rolls[p]);
    const s = Math.sin(rolls[p]);
    const side = baseSide.clone().multiplyScalar(c).addScaledVector(baseUp, s).normalize();
    const norm = new THREE.Vector3().crossVectors(side, dir).normalize();

    const tl = topA.clone().addScaledVector(side, -topHalfW);
    const tr = topA.clone().addScaledVector(side, topHalfW);
    const bl = botB.clone().addScaledVector(side, -botHalfW);
    const br = botB.clone().addScaledVector(side, botHalfW);

    const baseIdx = p * 4;
    positions.push(
      tl.x, tl.y, tl.z,
      tr.x, tr.y, tr.z,
      bl.x, bl.y, bl.z,
      br.x, br.y, br.z,
    );
    for (let k = 0; k < 4; k++) normals.push(norm.x, norm.y, norm.z);
    uvs.push(-topHalfW, 0, topHalfW, 0, -botHalfW, 1, botHalfW, 1);
    indices.push(baseIdx, baseIdx + 2, baseIdx + 1, baseIdx + 1, baseIdx + 2, baseIdx + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}
