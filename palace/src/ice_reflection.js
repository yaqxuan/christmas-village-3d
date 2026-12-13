import * as THREE from 'three';
import { GLSL_COMMON, MOON_DIR, THEMES } from './util.js';
import { FOG, fogUniforms, SKY_FRAGMENT } from './env.js';

const LEVEL = -0.02;
const EPS = 1e-8;
const BASE_LONG_EDGE = 1280;
const MIN_RT_SIDE = 96;
const CAM_MOVE_THRESHOLD_SQ = 0.35 * 0.35;
const CAM_DIR_DOT_THRESHOLD = 0.990;
const COLOR_DELTA_THRESHOLD = 0.04;
const AURORA_DELTA_THRESHOLD = 0.08;
const MORPH_DELTA_THRESHOLD = 0.03;

function clampScale(s) {
  const v = Number(s);
  if (!Number.isFinite(v)) return 0.5;
  return Math.max(0.15, Math.min(1.0, v));
}

function clampStride(n) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v) || v < 1) return 1;
  return Math.min(8, v);
}

function computeRtSize(w, h, s) {
  const longEdge = Math.max(w, h, 1);
  const refRatio = Math.min(1, BASE_LONG_EDGE / longEdge);
  const rawW = Math.round(w * refRatio * s);
  const rawH = Math.round(h * refRatio * s);
  const rtW = Math.max(MIN_RT_SIDE, rawW + (rawW & 1));
  const rtH = Math.max(MIN_RT_SIDE, rawH + (rawH & 1));
  return [rtW, rtH];
}

function invertible(m) {
  const d = m.determinant();
  return Number.isFinite(d) && Math.abs(d) > 1e-14;
}

function reflectionSky() {
  const th = THEMES[0];
  const uniforms = {
    uTime: { value: 0 }, uAurora: { value: th.aurora }, uMoonDir: { value: MOON_DIR.clone() },
    uSky: { value: new THREE.Color(...th.sky) }, uSkyHor: { value: new THREE.Color(...th.skyHor) },
    uMoonPulse: { value: 0 }, uMoonHalo: { value: th.moonHalo },
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 12), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, toneMapped: false,
    vertexShader: `varying vec3 vDir;
      void main(){
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0);
        gl_Position = p.xyww;
      }`,
    defines: { ICE_MIRROR: 1 },
    // 2.1484375 is the largest half-float below 2.15.
    fragmentShader: SKY_FRAGMENT.replace('clamp(col, 0.0, 2.2)', 'clamp(col, 0.0, 2.1484375)'),
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}

// Reuse the five existing palace batches. The unlit proxy omits the column washes
// and the sixteen gold meridians. Resolve both directly on its low-poly surfaces.
function palaceMirrorMaterial(base, glow) {
  return new THREE.ShaderMaterial({
    uniforms: { ...fogUniforms, uBase: { value: base }, uGlass: { value: glow } },
    vertexShader: `varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position,1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `${GLSL_COMMON}
      ${FOG}
      uniform vec3 uBase, uGlass;
      varying vec3 vWorld;
      void main() {
        vec3 col = uBase;
        vec2 dome = vWorld.xz - vec2(0.0,-43.6);
        float radius = length(dome);
        float y = vWorld.y;
        if (abs(vWorld.z+32.35)<0.39 && abs(vWorld.x)<8.2 && y<8.45) {
          float wash = smoothstep(0.05,0.62,y)*invSmooth(0.72,8.35,y);
          col += uGlass * vec3(0.64,0.66,0.60)*wash;
        }
        if (y>20.79 && y<25.75 && radius>0.08 && radius<5.8) {
          float seam = abs(sin(8.0*atan(dome.x,dome.y)))*radius*0.125;
          float ribs = invSmooth(0.035,0.20,seam);
          col += uGlass * vec3(0.85,0.69,0.38)*(0.12+0.78*ribs);
        }
        // The ground pass already fogs the leg from ice to eye.
        float dist = length(vWorld-cameraPosition)*max(y+0.02,0.0)/max(y-cameraPosition.y,0.001);
        gl_FragColor = vec4(clamp(applyFog(col,dist),0.0,2.1484375),1.0);
      }`,
  });
}

function setRGB(dest, src) {
  if (src?.isColor) dest.copy(src);
  else if (src) dest.fromArray(src);
}

// Keep every market stall and spinning wheel cabin in the reflection. The builders
// still animate the source nodes. Only repeated, opaque, untextured primitives batch.
function batchPrimitives(root, scene) {
  const sets = new Map();
  root.traverse(obj => {
    const mat = obj.material;
    if (!obj.isMesh || obj.isInstancedMesh || !mat.isMeshBasicMaterial || mat.transparent ||
        mat.map || mat.vertexColors || mat.side !== THREE.FrontSide || obj.children.length) return;
    const geo = obj.geometry;
    if (geo.type !== 'BoxGeometry' && geo.type !== 'CylinderGeometry' && geo.type !== 'ConeGeometry') return;
    const key = geo.type === 'BoxGeometry' ? 'box' : geo;
    if (!sets.has(key)) sets.set(key, []);
    sets.get(key).push(obj);
  });
  const batches = [];
  for (const [key, sources] of sets) {
    if (sources.length < 8) continue;
    const unitBox = key === 'box';
    const mesh = new THREE.InstancedMesh(unitBox ? new THREE.BoxGeometry() : key,
      new THREE.MeshBasicMaterial(), sources.length);
    mesh.name = 'Mirror_' + mesh.geometry.type;
    const parts = sources.map(obj => {
      const layerMask = obj.layers.mask;
      obj.layers.disable(0); // Mirror camera only. Leave transforms and visibility under builder control.
      const { width, height, depth } = obj.geometry.parameters ?? {};
      return { obj, layerMask, size: unitBox ? new THREE.Vector3(width, height, depth) : null };
    });
    scene.add(mesh);
    const matrix = new THREE.Matrix4();
    batches.push({
      sync() {
        mesh.count = 0;
        for (const { obj, size, layerMask } of parts) {
          let node = obj;
          while (node && node.visible) node = node.parent;
          if (node || !(layerMask & 1) || !obj.material.visible) continue;
          matrix.copy(obj.matrixWorld);
          if (size) matrix.scale(size);
          mesh.setMatrixAt(mesh.count, matrix);
          mesh.setColorAt(mesh.count++, obj.material.color);
        }
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) return;
        mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere();
      },
      dispose() {
        for (const { obj, layerMask } of parts) obj.layers.mask = layerMask;
        mesh.removeFromParent();
        mesh.dispose();
        mesh.material.dispose();
        if (unitBox) mesh.geometry.dispose();
      },
    });
  }
  return batches;
}

export function createIceReflection(renderer, options = {}) {
  const scene = new THREE.Scene();
  const batches = new Map();
  const sky = reflectionSky(), skyU = sky.material.uniforms;
  scene.add(sky);

  let scale = clampScale(options.scale ?? 0.5);
  let stride = clampStride(options.stride ?? 1);
  let baseW = options.width > 0 && Number.isFinite(options.width) ? options.width : 1280;
  let baseH = options.height > 0 && Number.isFinite(options.height) ? options.height : 720;
  const [initW, initH] = computeRtSize(baseW, baseH, scale);

  const rt = new THREE.WebGLRenderTarget(initW, initH, {
    type: THREE.HalfFloatType, samples: 0, colorSpace: THREE.LinearSRGBColorSpace,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
  });
  const uniforms = {
    uReflTex: { value: rt.texture }, uReflMat: { value: new THREE.Matrix4() },
    uReflValid: { value: 0 }, uReflTexel: { value: new THREE.Vector2(1 / rt.width, 1 / rt.height) },
  };
  let calls = 0, triangles = 0;
  let framesSinceRender = 0;
  let forceRefresh = true;
  let skippedLastFrame = false;

  function invalidate() {
    uniforms.uReflValid.value = 0;
    calls = triangles = 0;
    framesSinceRender = 0;
    forceRefresh = true;
    skippedLastFrame = false;
  }

  function applyRtSize() {
    const [newW, newH] = computeRtSize(baseW, baseH, scale);
    if (newW !== rt.width || newH !== rt.height) {
      rt.setSize(newW, newH);
      uniforms.uReflTexel.value.set(1 / rt.width, 1 / rt.height);
      forceRefresh = true;
    }
  }

  function resize(widthPx, heightPx) {
    if (!(widthPx > 0 && heightPx > 0 && Number.isFinite(widthPx + heightPx))) {
      invalidate();
      return;
    }
    baseW = widthPx;
    baseH = heightPx;
    applyRtSize();
  }

  function setScale(nextScale) {
    const clamped = clampScale(nextScale);
    if (Math.abs(clamped - scale) > 1e-4) {
      scale = clamped;
      applyRtSize();
    }
    return scale;
  }

  function setStride(nextStride) {
    const clamped = clampStride(nextStride);
    if (clamped !== stride) {
      stride = clamped;
      if (stride <= 1 || framesSinceRender + 1 >= stride) {
        forceRefresh = true;
      }
    }
    return stride;
  }

  function markDirty() {
    forceRefresh = true;
  }

  const perspective = new THREE.PerspectiveCamera(), orthographic = new THREE.OrthographicCamera();
  const normal = new THREE.Vector3(0, 1, 0), origin = new THREE.Vector3(0, LEVEL, 0);
  const eye = new THREE.Vector3(), target = new THREE.Vector3(), viewport = new THREE.Vector4();
  const camDir = new THREE.Vector3();
  const lastCamPos = new THREE.Vector3(Infinity, Infinity, Infinity);
  const lastCamDir = new THREE.Vector3(0, 0, -1);
  let lastWasOrtho = false, lastFov = 0, lastAspect = 1;
  const nextSkyCol = new THREE.Color(), nextSkyHorCol = new THREE.Color();
  const lastSkyCol = new THREE.Color(), lastSkyHorCol = new THREE.Color();
  let lastAurora = THEMES[0].aurora, lastGal = 0, lastHeart = 0, lastIntro = -1;
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  const bias = new THREE.Matrix4().set(0.5,0,0,0.5, 0,0.5,0,0.5, 0,0,0.5,0.5, 0,0,0,1);
  const texMatrix = new THREE.Matrix4();
  const clipBias = options.clipBias ?? 0.0003;

  // Three r187 Reflector / Lengyel oblique near plane, with world-space input for the ice.
  function prepare(camera, mirror) {
    camera.updateWorldMatrix(true, false);
    eye.setFromMatrixPosition(camera.matrixWorld);
    if (eye.y <= -0.01 ||
        !invertible(camera.matrixWorld) || !invertible(camera.projectionMatrix)) return false;
    mirror.position.copy(eye);
    mirror.position.y = 2 * LEVEL - eye.y;
    target.set(0,0,-1).transformDirection(camera.matrixWorld).reflect(normal).add(mirror.position);
    mirror.up.set(0,1,0).transformDirection(camera.matrixWorld).reflect(normal);
    mirror.lookAt(target);
    mirror.near = camera.near;
    mirror.far = Math.max(260, camera.far);
    mirror.updateMatrixWorld();
    const proj = mirror.projectionMatrix.copy(camera.projectionMatrix), e = proj.elements;
    const ortho = mirror.isOrthographicCamera;
    if (mirror.far !== camera.far) {
      // Extend depth only, preserving lens shift, zoom and view offsets.
      const n = mirror.near, f = mirror.far;
      e[10] = -(ortho ? 2 : f+n)/(f-n);
      e[14] = -(ortho ? f+n : 2*f*n)/(f-n);
    }
    e[8] *= -1; e[12] *= -1;
    texMatrix.copy(bias).multiply(proj).multiply(mirror.matrixWorldInverse);
    if (!texMatrix.elements.every(Number.isFinite)) return false;
    plane.setFromNormalAndCoplanarPoint(normal, origin).applyMatrix4(mirror.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    if (Math.abs(e[0]) < EPS || Math.abs(e[5]) < EPS || (!ortho && Math.abs(e[14]) < EPS)) return false;
    // Retain the full camera field for both the rink and the southern canal.
    // Orthographic lens shifts live in the translation column, including for tiled views.
    q.set((Math.sign(clip.x) + (ortho ? -e[12] : e[8])) / e[0],
      (Math.sign(clip.y) + (ortho ? -e[13] : e[9])) / e[5],
      ortho ? -mirror.far : -1, ortho ? 1 : (1 + e[10]) / e[14]);
    const divisor = clip.dot(q);
    if (!Number.isFinite(divisor) || divisor <= EPS) return false;
    clip.multiplyScalar(2 / divisor);
    e[2] = clip.x; e[6] = clip.y;
    e[10] = clip.z + (ortho ? 0 : 1) - clipBias;
    e[14] = clip.w - (ortho ? 1 : 0);
    if (!invertible(proj)) return false;
    mirror.projectionMatrixInverse.copy(proj).invert();
    uniforms.uReflMat.value.copy(texMatrix);
    return true;
  }

  function update(camera, state = {}) {
    camera.updateWorldMatrix(true, false);
    eye.setFromMatrixPosition(camera.matrixWorld);
    if (eye.y <= -0.01 ||
        !invertible(camera.matrixWorld) || !invertible(camera.projectionMatrix)) {
      invalidate();
      return;
    }
    camDir.set(0, 0, -1).transformDirection(camera.matrixWorld);

    const u = state.skyU, th = state.themeState, S = state.S;
    const nextAurora = u?.uAurora?.value ?? th?.aurora ?? THEMES[0].aurora;
    setRGB(nextSkyCol, u?.uSky?.value ?? th?.sky ?? THEMES[0].sky);
    setRGB(nextSkyHorCol, u?.uSkyHor?.value ?? th?.skyHor ?? THEMES[0].skyHor);
    const nextGal = Number.isFinite(S?.gal) ? S.gal : 0;
    const nextHeart = Number.isFinite(S?.heart) ? S.heart : 0;
    const nextIntro = Number.isFinite(S?.intro) ? S.intro : -1;

    const isOrtho = Boolean(camera.isOrthographicCamera);
    const fov = isOrtho ? 0 : (camera.fov ?? 0);
    const aspect = camera.aspect ?? 1;
    const camMovedFar = eye.distanceToSquared(lastCamPos) > CAM_MOVE_THRESHOLD_SQ;
    const camTurnedFar = camDir.dot(lastCamDir) < CAM_DIR_DOT_THRESHOLD;
    const camProjChanged =
      isOrtho !== lastWasOrtho ||
      Math.abs(fov - lastFov) > 0.5 ||
      Math.abs(aspect - lastAspect) > 0.01;
    const skyDelta =
      Math.abs(nextSkyCol.r - lastSkyCol.r) +
      Math.abs(nextSkyCol.g - lastSkyCol.g) +
      Math.abs(nextSkyCol.b - lastSkyCol.b);
    const skyHorDelta =
      Math.abs(nextSkyHorCol.r - lastSkyHorCol.r) +
      Math.abs(nextSkyHorCol.g - lastSkyHorCol.g) +
      Math.abs(nextSkyHorCol.b - lastSkyHorCol.b);
    const themeOrSceneChanged =
      Boolean(state.forceRefresh) ||
      skyDelta > COLOR_DELTA_THRESHOLD ||
      skyHorDelta > COLOR_DELTA_THRESHOLD ||
      Math.abs(nextAurora - lastAurora) > AURORA_DELTA_THRESHOLD ||
      Math.abs(nextGal - lastGal) > MORPH_DELTA_THRESHOLD ||
      Math.abs(nextHeart - lastHeart) > MORPH_DELTA_THRESHOLD ||
      ((lastIntro < 0) !== (nextIntro < 0)) ||
      (nextIntro >= 0 && Math.abs(nextIntro - lastIntro) > 0.25 && nextIntro <= 7.5);

    if (
      stride > 1 &&
      !forceRefresh &&
      uniforms.uReflValid.value === 1 &&
      framesSinceRender + 1 < stride &&
      !camMovedFar &&
      !camTurnedFar &&
      !camProjChanged &&
      !themeOrSceneChanged
    ) {
      framesSinceRender += 1;
      calls = 0;
      triangles = 0;
      skippedLastFrame = true;
      return;
    }

    invalidate();
    const mirror = isOrtho ? orthographic : perspective;
    if (!prepare(camera, mirror)) return;
    for (const [root, list] of batches) {
      root.updateWorldMatrix(true, true);
      for (const batch of list) batch.sync();
    }
    sky.position.copy(mirror.position);
    skyU.uTime.value = u?.uTime?.value ?? state.t ?? state.time ?? th?.time ?? 0;
    skyU.uAurora.value = nextAurora;
    skyU.uMoonPulse.value = u?.uMoonPulse?.value ?? th?.moonPulse ?? 0;
    skyU.uMoonHalo.value = u?.uMoonHalo?.value ?? th?.moonHalo ?? 1;
    skyU.uMoonDir.value.copy(u?.uMoonDir?.value ?? th?.moonDir ?? MOON_DIR);
    skyU.uSky.value.copy(nextSkyCol);
    skyU.uSkyHor.value.copy(nextSkyHorCol);

    const oldTarget = renderer.getRenderTarget(), face = renderer.getActiveCubeFace?.() ?? 0;
    const mip = renderer.getActiveMipmapLevel?.() ?? 0, xr = renderer.xr.enabled;
    const shadows = renderer.shadowMap?.autoUpdate, tone = renderer.toneMapping;
    const auto = renderer.autoClear, info = renderer.info, reset = info.autoReset;
    const stats = info.render, beforeCalls = stats.calls, beforeTriangles = stats.triangles;
    const beforePoints = stats.points, beforeLines = stats.lines;
    renderer.getCurrentViewport?.(viewport);
    try {
      renderer.xr.enabled = false;
      if (renderer.shadowMap) renderer.shadowMap.autoUpdate = false;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.autoClear = false;
      info.autoReset = false;
      renderer.setRenderTarget(rt);
      renderer.state?.buffers?.depth?.setMask(true);
      renderer.clear(true, true, false);
      renderer.render(scene, mirror);
      calls = stats.calls - beforeCalls;
      triangles = stats.triangles - beforeTriangles;
      uniforms.uReflValid.value = 1;
      framesSinceRender = 0;
      forceRefresh = false;
      skippedLastFrame = false;
      lastCamPos.copy(eye);
      lastCamDir.copy(camDir);
      lastWasOrtho = isOrtho;
      lastFov = fov;
      lastAspect = aspect;
      lastSkyCol.copy(nextSkyCol);
      lastSkyHorCol.copy(nextSkyHorCol);
      lastAurora = nextAurora;
      lastGal = nextGal;
      lastHeart = nextHeart;
      lastIntro = nextIntro;
    } finally {
      info.autoReset = reset;
      stats.calls = beforeCalls; stats.triangles = beforeTriangles;
      stats.points = beforePoints; stats.lines = beforeLines;
      renderer.xr.enabled = xr;
      if (renderer.shadowMap) renderer.shadowMap.autoUpdate = shadows;
      renderer.toneMapping = tone;
      renderer.autoClear = auto;
      renderer.setRenderTarget(oldTarget, face, mip);
      if (renderer.getCurrentViewport) renderer.state?.viewport?.(viewport);
    }
  }

  const originalMaterials = new Map();
  function restore(mesh, original) {
    mesh.material.dispose();
    mesh.material = original;
    originalMaterials.delete(mesh);
  }
  return {
    scene, uniforms, update, resize, setScale, setStride, markDirty,
    getScale() { return scale; },
    getStride() { return stride; },
    addProxy(obj) {
      if (obj.parent === scene) return;
      const glow = obj.getObjectByName('PalaceRefl_glow')?.material.color;
      if (glow) for (const mesh of obj.children) {
        if (!mesh.name.startsWith('PalaceRefl_') || !mesh.material?.isMeshBasicMaterial) continue;
        originalMaterials.set(mesh, mesh.material);
        mesh.material = palaceMirrorMaterial(mesh.material.color, glow);
      }
      scene.add(obj);
      const list = batchPrimitives(obj, scene);
      if (list.length) batches.set(obj, list);
      forceRefresh = true;
    },
    removeProxy(obj) {
      for (const batch of batches.get(obj) ?? []) batch.dispose();
      batches.delete(obj);
      for (const mesh of obj.children) if (originalMaterials.has(mesh)) restore(mesh, originalMaterials.get(mesh));
      scene.remove(obj);
      forceRefresh = true;
    },
    getStats() {
      return {
        width: rt.width,
        height: rt.height,
        calls,
        triangles,
        valid: uniforms.uReflValid.value,
        scale,
        stride,
        skipped: skippedLastFrame,
      };
    },
    dispose() {
      invalidate();
      for (const list of batches.values()) for (const batch of list) batch.dispose();
      batches.clear();
      for (const [mesh, original] of originalMaterials) restore(mesh, original);
      rt.dispose(); sky.geometry.dispose(); sky.material.dispose();
      scene.clear(); // Proxy resources belong to their builders.
    },
  };
}
