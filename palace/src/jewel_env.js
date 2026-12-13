// High-contrast studio-jewelry offline PMREM environment for glossy ornaments, filigree gold, brass, and steel rails.
import * as THREE from 'three';
import { GLSL_COMMON, mulberry32, mix } from './util.js';

/**
 * Builds a high-contrast night jewelry reflection studio PMREM texture.
 * @param {THREE.WebGLRenderer} renderer
 * @param {THREE.Vector3} [moonDir]
 * @returns {THREE.Texture}
 */
export function buildJewelEnv(renderer, moonDir) {
  const mDir = (moonDir ? moonDir.clone() : new THREE.Vector3(0.24, 0.35, -1)).normalize();
  const es = new THREE.Scene();
  const geometries = [];
  const materials = [];
  const track = (geo, mat) => {
    geometries.push(geo);
    materials.push(mat);
    return new THREE.Mesh(geo, mat);
  };

  // Background dome: deep midnight zenith, cool slate-indigo mid-sky, moonlit horizon band, dark blue-gray snow bounce
  const domeGeo = new THREE.SphereGeometry(50, 32, 18);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uMoonDir: { value: mDir },
    },
    vertexShader: /* glsl */`
      varying vec3 vD;
      void main() {
        vD = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform vec3 uMoonDir;
      varying vec3 vD;
      void main() {
        vec3 d = safeNormalize3(vD);
        float h = d.y;

        vec3 zenith = vec3(0.0016, 0.004, 0.021);
        vec3 midSky = vec3(0.010, 0.020, 0.064);
        vec3 horizon = vec3(0.032, 0.052, 0.106);
        vec3 snowBounce = vec3(0.028, 0.036, 0.060);

        vec3 skyCol = mix(midSky, zenith, smoothstep(0.14, 0.72, h));
        float horBand = exp(-((h - 0.03) * 6.5) * ((h - 0.03) * 6.5));
        vec2 axis = safeNormalize2(uMoonDir.xz);
        float moonAz = 0.68 + 0.52 * max(dot(safeNormalize2(d.xz), axis), 0.0);
        skyCol = mix(skyCol, horizon * moonAz, horBand * 0.85);

        // Lower hemisphere snow bounce (smoothly blended without washing out dark contrast)
        float groundT = 1.0 - smoothstep(-0.26, 0.05, h);
        vec3 col = mix(skyCol, snowBounce, groundT);
        // A split champagne softbox opposite the moon, baked directly into the dome.
        vec2 key = mat2(-0.8, 0.6, -0.6, -0.8) * axis;
        float across = dot(d.xz, vec2(-key.y, key.x));
        float panel = invSmooth(0.053, 0.064, abs(across))
                    * smoothstep(0.006, 0.014, abs(across + 0.023))
                    * invSmooth(0.18, 0.21, abs(h - 0.51))
                    * smoothstep(0.5, 0.65, dot(d.xz, key));
        col += vec3(2.30, 1.71, 0.87) * panel;
        gl_FragColor = vec4(clamp(col, 0.0, 2.4), 1.0);
      }
    `,
  });
  es.add(track(domeGeo, domeMat));

  // 8 warm architectural window-shaped rectangular panels spaced unevenly around the horizon (y = -3..6, r = 22)
  const rng = mulberry32(9187);
  const baseAzimuths = [0.16, 0.88, 1.74, 2.38, 3.24, 4.02, 4.82, 5.58];
  const winGeo = new THREE.PlaneGeometry(1, 1);
  geometries.push(winGeo);

  for (let i = 0; i < 8; i++) {
    const az = baseAzimuths[i] + (rng() - 0.5) * 0.22;
    const y = mix(-3.0, 6.0, rng());
    const r = 22.0;
    const w = mix(1.45, 2.25, rng());
    const h = mix(2.35, 3.75, rng());
    const warmA = new THREE.Vector3(
      mix(1.82, 2.12, rng()),
      mix(1.04, 1.31, rng()),
      mix(0.38, 0.48, rng()),
    );
    const warmB = new THREE.Vector3(
      mix(2.26, 2.4, rng()),
      mix(1.53, 1.73, rng()),
      mix(0.65, 0.84, rng()),
    );

    const winMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uColA: { value: warmA },
        uColB: { value: warmB },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform vec3 uColA, uColB;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - 0.5;
          // Crisp architectural mullion crossbars so glossy bauble reflections read as warm village windows
          float barX = 1.0 - smoothstep(0.022, 0.042, abs(p.x));
          float barY = 1.0 - smoothstep(0.018, 0.036, abs(p.y - 0.06));
          float frame = smoothstep(0.45, 0.49, max(abs(p.x), abs(p.y)));
          float mullion = clamp(max(max(barX, barY), frame), 0.0, 1.0);

          float grad = smoothstep(-0.45, 0.45, p.y);
          float centerGlow = 1.0 - 0.22 * dot(p, p);
          vec3 col = mix(uColA, uColB, grad) * centerGlow;
          col = mix(col, vec3(0.03, 0.02, 0.015), mullion * 0.88);
          gl_FragColor = vec4(clamp(col, 0.0, 2.4), 1.0);
        }
      `,
    });
    materials.push(winMat);
    const panel = new THREE.Mesh(winGeo, winMat);
    panel.position.set(Math.cos(az) * r, y, Math.sin(az) * r);
    panel.scale.set(w, h, 1);
    panel.lookAt(0, y * 0.35, 0);
    es.add(panel);
  }

  // 20 crisp pinpoint golden accent sparks at varied heights
  const sparkGeo = new THREE.SphereGeometry(1, 10, 8);
  const sparkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.65, 0.72) });
  geometries.push(sparkGeo);
  materials.push(sparkMat);
  for (let i = 0; i < 20; i++) {
    const az = (i / 20) * Math.PI * 2 + (rng() - 0.5) * 0.28;
    const rad = mix(17.5, 24.5, rng());
    const y = mix(-7.5, 19.5, rng());
    const sr = mix(0.18, 0.34, rng());
    const spark = new THREE.Mesh(sparkGeo, sparkMat);
    spark.position.set(Math.cos(az) * rad, y, Math.sin(az) * rad);
    spark.scale.setScalar(sr);
    es.add(spark);
  }

  // 2 sleek cool-white/silver rim light strips high on opposing upper flanks
  const rimGeo = new THREE.BoxGeometry(0.62, 11.2, 0.92);
  const rimMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.79, 2.02, 2.4) });
  geometries.push(rimGeo);
  materials.push(rimMat);
  const flankAz = Math.atan2(mDir.z, mDir.x) + Math.PI * 0.5;
  for (const s of [-1, 1]) {
    const a = flankAz + (s > 0 ? 0.14 : Math.PI - 0.14);
    const strip = new THREE.Mesh(rimGeo, rimMat);
    strip.position.set(Math.cos(a) * 20.5, s > 0 ? 13.8 : 12.2, Math.sin(a) * 20.5);
    strip.lookAt(0, 1.5, 0);
    strip.rotateZ(s * 0.24);
    es.add(strip);
  }

  // 1 moon specular disc positioned along moonDir
  const moonGeo = new THREE.CircleGeometry(2.4, 24);
  const moonMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.02, 2.12, 2.4),
    side: THREE.DoubleSide,
  });
  const moon = track(moonGeo, moonMat);
  moon.position.copy(mDir).multiplyScalar(40);
  moon.lookAt(0, 0, 0);
  es.add(moon);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(es, 0.010);

  // Dispose temporary generator, geometries, and materials without touching rt.texture
  pmrem.dispose();
  for (const g of geometries) g.dispose();
  for (const m of materials) m.dispose();

  return rt.texture;
}
