// Creative Village Wonders: Heirloom 4.4m 3-Tier German Weihnachtspyramide (Candle-Driven Christmas Pyramid)
// Placed cleanly in the unobstructed NE cobblestone plaza pocket at (8.8, 0, -13.8).
import * as THREE from 'three';
import { I, clamp, mix, smooth, mulberry32, GLSL_COMMON } from './util.js';
import { PAL, createModelKit, glowMaterial } from './architecture.js';

const TAU = Math.PI * 2;
const PYRAMID_POS = [8.8, 0, -13.8];
const PYRAMID_YAW = -0.42;

function carvedStar(kit, parent, material, x, y, z, radius, depth = 0.025, points = 6) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points + Math.PI / 2;
    const r = i % 2 === 0 ? radius : radius * 0.42;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth * 0.5);
  return kit.mesh(parent, geo, material, x, y, z);
}

function buildMiniFigure(kit, parent, m, x, y, z, yaw, robeMat, hasStaff = true) {
  const fg = kit.group(parent, x, y, z, yaw);
  // Carved conical wooden cloak + sash + sculpted head + golden crown
  kit.cylinder(fg, robeMat, 0, 0.21, 0, 0.042, 0.115, 0.42, 8);
  kit.cylinder(fg, m.gold, 0, 0.04, 0, 0.112, 0.118, 0.04, 8, true);
  kit.cylinder(fg, m.brass, 0, 0.36, 0, 0.068, 0.078, 0.055, 8);
  kit.ball(fg, m.ivory, 0, 0.478, 0, 0.063, 0.067, 0.063);
  kit.ball(fg, m.hair, 0, 0.507, -0.018, 0.066, 0.053, 0.061);
  kit.cylinder(fg, m.gold, 0, 0.553, 0, 0.066, 0.052, 0.042, 8);
  kit.ball(fg, robeMat, 0,0.575,0, 0.046,0.029,0.046);
  for (const s of [-1,1]) {
    kit.ball(fg,m.hair,s*0.024,0.478,0.055,0.006,0.009,0.006);
    const palm = [s*(hasStaff ? 0.088 : 0.059),0.307,hasStaff ? 0.048 : 0.117];
    kit.rod(fg,robeMat,[s*0.05,0.36,0],palm,0.034,0.022,6);
    kit.ball(fg,m.ivory,...palm,0.023);
    if (!hasStaff) {
      kit.box(fg,m.walnutDark,s*0.047,0.334,0.129,0.098,0.109,0.018).rotation.y = s*0.31;
      kit.box(fg,m.ivory,s*0.046,0.334,0.141,0.09,0.098,0.009).rotation.y = s*0.31;
      kit.box(fg,m.gold,s*0.042,0.336,0.15,0.052,0.009,0.006).rotation.y = s*0.31;
    }
  }
  kit.ball(fg,m.hair,0,0.451,0.057,0.009,0.011,0.006);
  if (hasStaff) {
    kit.rod(fg, m.brass, [0.09, 0.02, 0.03], [0.09, 0.58, 0.03], 0.008, 0.007, 4);
    carvedStar(kit, fg, m.gold, 0.09, 0.62, 0.03, 0.048, 0.012, 5);
  }
  return fg;
}

function buildMiniPine(kit, parent, m, x, y, z) {
  const tg = kit.group(parent, x, y, z);
  kit.cylinder(tg, m.walnut, 0, 0.06, 0, 0.024, 0.034, 0.12, 6);
  for (let i = 0; i < 3; i++) {
    const r = 0.135 - i * 0.032;
    const yy = 0.18 + i * 0.13;
    kit.cylinder(tg, i % 2 ? m.pineLight : m.pine, 0, yy, 0, i === 2 ? 0.006 : r * 0.24, r, 0.19, 7);
    kit.torus(tg, m.snow, 0, yy - 0.075, 0, r * 0.88, 0.014, 7, 3).rotation.x = Math.PI / 2;
  }
  carvedStar(kit, tg, m.gold, 0, 0.56, 0, 0.042, 0.010, 5);
  return tg;
}

function buildMiniReindeer(kit, parent, m, x, y, z, yaw, idx) {
  const rg = kit.group(parent, x, y, z, yaw);
  const bodyMat = idx % 2 === 0 ? m.gold : m.brass;
  // Prancing tilt
  rg.rotation.x = (idx % 2 === 0 ? 1 : -1) * 0.06;
  // Base dowel support into turntable
  kit.rod(rg, m.brass, [0, 0, 0], [0, 0.23, 0], 0.009, 0.009, 4);
  // Sculpted stylized Erzgebirge reindeer silhouette (+Z forward along tangent)
  const torso = kit.cylinder(rg, bodyMat, 0, 0.27, 0, 0.052, 0.058, 0.24, 7);
  torso.rotation.x = Math.PI / 2;
  kit.ball(rg, bodyMat, 0, 0.27, 0.11, 0.056, 0.058, 0.062, 6, 4);
  kit.ball(rg, bodyMat, 0, 0.27, -0.11, 0.052, 0.054, 0.058, 6, 4);
  // Arched neck & head
  kit.rod(rg, bodyMat, [0, 0.29, 0.09], [0, 0.44, 0.17], 0.034, 0.024, 5);
  kit.ball(rg, bodyMat, 0, 0.46, 0.19, 0.032, 0.030, 0.052, 6, 4);
  // Antlers
  for (const s of [-1, 1]) {
    kit.rod(rg, m.gold, [s * 0.012, 0.48, 0.17], [s * 0.068, 0.60, 0.13], 0.007, 0.004, 4);
    kit.rod(rg, m.gold, [s * 0.044, 0.54, 0.15], [s * 0.082, 0.57, 0.19], 0.005, 0.003, 3);
    // Prancing legs
    kit.rod(rg, bodyMat, [s * 0.032, 0.24, 0.09], [s * 0.036, 0.10, 0.17], 0.012, 0.008, 4);
    kit.rod(rg, bodyMat, [s * 0.032, 0.24, -0.09], [s * 0.036, 0.07, -0.15], 0.012, 0.008, 4);
  }
  return rg;
}

function buildMiniAngel(kit, parent, m, x, y, z, yaw) {
  const ag = kit.group(parent, x, y, z, yaw);
  kit.cylinder(ag, m.ivory, 0, 0.17, 0, 0.036, 0.092, 0.34, 8);
  kit.cylinder(ag, m.gold, 0, 0.03, 0, 0.090, 0.095, 0.032, 8, true);
  kit.ball(ag, m.ivory, 0, 0.39, 0, 0.044, 0.046, 0.044, 6, 4);
  const halo = kit.torus(ag, m.gold, 0, 0.445, -0.005, 0.038, 0.007, 10, 3);
  halo.rotation.x = Math.PI / 2 - 0.18;
  // Spread gilded wings
  for (const s of [-1, 1]) {
    kit.ball(ag,m.hair,s*0.016,0.392,0.039,0.005,0.006,0.005);
    for (let j=0;j<3;j++) {
      const feather = kit.ball(ag,j===1 ? m.ivory : m.gold,s*(0.054+j*0.026),
        0.282+j*0.023,-0.046,0.028,0.079,0.016);
      feather.rotation.z = -s*(0.31+j*0.19);
    }
  }
  // Golden trumpet pointing outward
  const tr = kit.cylinder(ag, m.gold, 0, 0.37, 0.11, 0.033, 0.006, 0.16, 6);
  tr.rotation.x = Math.PI / 2 - 0.22;
  return ag;
}

function buildTierArchFrame(kit, parent, m, yBase, yTop, rBase, rTop, hasSnow = true) {
  const h = yTop - yBase;
  // Hexagonal floor slab + gilded molding lip
  kit.cylinder(parent, m.walnut, 0, yBase, 0, rBase, rBase * 1.03, 0.068, 6);
  kit.cylinder(parent, m.gold, 0, yBase + 0.036, 0, rBase * 1.02, rBase * 1.02, 0.022, 6, true);
  // Carved hexagonal cornice ceiling
  kit.cylinder(parent, m.walnutDark, 0, yTop - 0.02, 0, rTop * 1.12, rTop * 1.04, 0.076, 6);
  kit.cylinder(parent, m.gold, 0, yTop - 0.058, 0, rTop * 1.06, rTop * 1.06, 0.024, 6, true);
  if (hasSnow) {
    kit.cylinder(parent, m.snow, 0, yTop + 0.028, 0, rTop * 1.03, rTop * 1.12, 0.032, 6);
  }

  for (let i = 0; i < 6; i++) {
    const a0 = (i * TAU) / 6;
    const a1 = ((i + 1) * TAU) / 6;
    const am = (a0 + a1) * 0.5;
    const p0 = [Math.cos(a0) * rBase * 0.92, yBase + 0.03, Math.sin(a0) * rBase * 0.92];
    const p1 = [Math.cos(a0) * rTop * 0.96, yTop - 0.04, Math.sin(a0) * rTop * 0.96];
    if (hasSnow) {
      // Uneven lips of snow lap over each corner without covering the gold band.
      const r = rTop*1.086;
      const cap = (a,k,y) => new THREE.Vector3(r*(Math.cos(a0)*(1-k)+Math.cos(a)*k),
        yTop+y,r*(Math.sin(a0)*(1-k)+Math.sin(a)*k));
      const ridge = new THREE.QuadraticBezierCurve3(cap(a1,0,0.014),cap(a1,0.26,0.041),
        cap(a1,0.43+0.18*Math.sin(i*2.7+yTop),0.016));
      kit.tube(parent,m.snow,ridge,0.027,6,5);
      kit.ball(parent,m.snow,r*Math.cos(a0),yTop+0.006,r*Math.sin(a0),0.069,0.045,0.069);
    }
    // Carved corner pillar + brass ferrules
    kit.rod(parent, m.walnut, p0, p1, 0.040, 0.034, 6);
    kit.ball(parent, m.brass, p0[0], p0[1] + 0.06, p0[2], 0.048, 0.038, 0.048, 6, 4);
    kit.ball(parent, m.brass, p1[0], p1[1] - 0.05, p1[2], 0.044, 0.034, 0.044, 6, 4);
    // Corner balustrade drop finial
    kit.ball(parent, m.gold, Math.cos(a0) * rTop * 1.08, yTop - 0.088, Math.sin(a0) * rTop * 1.08, 0.028, 0.042, 0.028, 5, 4);

    // Twin lancet mouldings spring directly from each sloping post.
    const apex = new THREE.Vector3(Math.cos(am)*rTop*0.88,yTop-0.085,Math.sin(am)*rTop*0.88);
    const out = new THREE.Vector3(Math.cos(am),0,Math.sin(am));
    for (const a of [a0,a1]) {
      const radius = mix(rBase*0.92,rTop*0.96,0.63);
      const foot = new THREE.Vector3(Math.cos(a)*radius,yBase+h*0.63,Math.sin(a)*radius);
      const ctrl = foot.clone().lerp(apex,0.19);
      ctrl.y = yTop - 0.15*h;
      kit.tube(parent,m.walnut,new THREE.QuadraticBezierCurve3(foot,ctrl,apex),0.031,7,5);
      const leaf = v => v.clone().addScaledVector(out,0.03);
      kit.tube(parent,m.gold,new THREE.QuadraticBezierCurve3(leaf(foot),leaf(ctrl),leaf(apex)),0.012,7,4);
    }
    kit.ball(parent,m.gold,apex.x,apex.y-0.017,apex.z,0.035,0.058,0.035);
    kit.ball(parent,m.crimson,apex.x+out.x*0.032,apex.y-0.017,apex.z+out.z*0.032,0.019);
    // Lower scalloped railing bar along each face
    const rb0 = [Math.cos(a0) * rBase * 0.93, yBase + 0.14, Math.sin(a0) * rBase * 0.93];
    const rb1 = [Math.cos(a1) * rBase * 0.93, yBase + 0.14, Math.sin(a1) * rBase * 0.93];
    kit.rod(parent, m.brass, rb0, rb1, 0.015, 0.015, 4);
    // Mid vertical baluster jewel
    const midX = (rb0[0] + rb1[0]) * 0.5;
    const midZ = (rb0[2] + rb1[2]) * 0.5;
    kit.rod(parent, m.gold, [midX, yBase + 0.03, midZ], [midX, yBase + 0.14, midZ], 0.014, 0.012, 4);
  }
}

function buildCandleFlames(parent, candlePositions) {
  // Single batched shader mesh for all 6 animated candle flames (outer amber sheath + bright core)
  const positions = [];
  const uvs = [];
  const seeds = [];
  const indices = [];

  const profile = [
    [0.000, 0.00],
    [0.032, 0.03],
    [0.044, 0.08],
    [0.036, 0.14],
    [0.018, 0.20],
    [0.000, 0.25],
  ];
  const radialSegs = 8;

  candlePositions.forEach(([cx, cy, cz], idx) => {
    const baseVert = positions.length / 3;
    for (let r = 0; r < profile.length; r++) {
      const [rad, yy] = profile[r];
      const v = r / (profile.length - 1);
      for (let s = 0; s <= radialSegs; s++) {
        const a = (s / radialSegs) * TAU;
        positions.push(cx + Math.cos(a) * rad, cy + yy, cz + Math.sin(a) * rad);
        uvs.push(s / radialSegs, v);
        seeds.push(idx * 1.37 + 0.4, cx, cy, cz);
      }
    }
    const stride = radialSegs + 1;
    for (let r = 0; r < profile.length - 1; r++) {
      for (let s = 0; s < radialSegs; s++) {
        const a = baseVert + r * stride + s;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 4));
  geo.setIndex(indices);

  const flameU = {
    uTime: { value: 0 },
    uBloom: { value: 0 },
    uGain: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: flameU,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    vertexShader: /* glsl */`
      attribute vec4 aSeed;
      uniform float uTime, uBloom;
      varying vec2 vUv;
      varying float vSeed;
      void main() {
        vUv = uv;
        vSeed = aSeed.x;
        vec3 base = aSeed.yzw;
        vec3 rel = position - base;
        float flick = sin(uTime * 11.5 + aSeed.x * 7.0) * 0.08 + sin(uTime * 19.3 + aSeed.x * 13.0) * 0.04;
        float stretch = 1.0 + flick + uBloom * 0.62;
        rel.y *= stretch;
        rel.xz *= 1.0 + uBloom * 0.24 - uv.y * 0.08 * flick;
        // Subtle rising thermal draft sway toward tip
        float sway = uv.y * uv.y * 0.022;
        rel.x += sin(uTime * 7.8 + aSeed.x * 5.0) * sway;
        rel.z += cos(uTime * 6.9 + aSeed.x * 9.0) * sway;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(base + rel, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform float uTime, uBloom, uGain;
      varying vec2 vUv;
      varying float vSeed;
      void main() {
        float h = clamp(vUv.y, 0.0, 1.0);
        float pulse = 0.90 + 0.10 * sin(uTime * 14.0 + vSeed * 9.0);
        float core = (1.0 - smoothstep(0.08, 0.62, h)) * smoothstep(0.0, 0.14, h);
        float tipFade = 1.0 - smoothstep(0.58, 1.0, h);
        vec3 col = mix(vec3(1.45, 0.48, 0.08), vec3(2.24, 1.58, 0.66), core);
        col = mix(col, vec3(2.4, 1.83, 0.89), clamp(uBloom * 0.45, 0.0, 0.5));
        float alpha = (0.35 + 0.65 * tipFade) * smoothstep(0.0, 0.08, h);
        gl_FragColor = vec4(clamp(col * alpha * pulse * uGain * (1.0 + uBloom * 0.32), 0.0, 2.3), 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Pyramid candle flames';
  parent.add(mesh);
  return { mesh, uniforms: flameU };
}

function buildPyramidStardust(parent, candles) {
  const N = 220;
  const rnd = mulberry32(4409);
  const pos = new Float32Array(N * 3);
  const data = new Float32Array(N * 4); // [phase, radiusFactor, speedFactor, kind(0=idle,1=burst)]
  for (let i = 0; i < N; i++) {
    const isBurst = i >= 48 ? 1 : 0;
    const ph = rnd();
    const rf = 0.55 + rnd() * 0.75;
    const sf = 0.75 + rnd() * 0.65;
    data.set([ph, rf, sf, isBurst], i * 4);
    pos.set(candles[i % candles.length], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aD', new THREE.BufferAttribute(data, 4));

  const dustU = {
    uTime: { value: 0 },
    uPixel: { value: 0.001 },
    uBurstAge: { value: 99 },
    uActive: { value: 1 },
    uTintA: { value: new THREE.Color(1.0, 0.80, 0.42) },
    uTintB: { value: new THREE.Color(1.0, 0.95, 0.78) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: dustU,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec4 aD;
      uniform float uTime, uPixel, uBurstAge, uActive;
      varying float vA, vMix, vSpark;
      void main() {
        float ph = aD.x, rf = aD.y, sf = aD.z, isBurst = aD.w;
        vec3 p = vec3(0.0);
        float alpha = 0.0;
        float sz = 0.11;
        vMix = fract(ph * 7.3);
        vSpark = isBurst;

        if (isBurst < 0.5) {
          // Gentle continuous warm thermal motes rising from the 6 candles through the propeller
          float u = fract(uTime * 0.17 * sf + ph);
          float ang = ph * 6.2831853 + u * 5.2 + uTime * 0.55;
          float swirl = smoothstep(0.06,0.94,u);
          p = position;
          p.xz *= 1.0 - 0.58*swirl;
          p.xz += vec2(cos(ang),sin(ang)) * (0.045 + 0.38*swirl) * rf;
          p.y += 0.24 + u * 3.84;
          alpha = smoothstep(0.0,0.07,u) * (1.0 - smoothstep(0.58,1.0,u)) * 0.54 * uActive;
          sz = mix(0.046, 0.088, sin(u * 3.14159));
        } else {
          // Celebratory double-helix golden stardust vortex shooting upward through the blades!
          float delay = ph * 1.15;
          float age = uBurstAge - delay;
          float dur = 2.65 / sf;
          float u = clamp(age / dur, 0.0, 1.0);
          float live = step(0.0, age) * step(age, dur);
          float strand = step(0.5, fract(ph * 13.7)) * 3.1415926;
          float ang = strand + u * 13.5 * sf + ph * 2.4;
          // Tight golden spiral inside tower, then blooms wide above the propeller (y > 4.2)!
          float waist = mix(1.08, 0.36, smoothstep(0.0, 0.46, u));
          float flare = smoothstep(0.46, 1.0, u) * (1.65 * rf);
          float rad = waist * (0.72 + 0.35 * rf) + flare;
          float y = 1.05 + u * 6.95 + sin(u * 6.2831853 + ph * 9.0) * 0.14;
          p = vec3(cos(ang) * rad, y, sin(ang) * rad);
          float tw = 0.55 + 0.45 * sin(uTime * 22.0 + ph * 80.0);
          alpha = live * smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.55, 1.0, u)) * tw * 1.35;
          sz = mix(0.11, 0.24, sin(u * 3.14159)) * (0.8 + 0.4 * rf);
        }

        vA = alpha;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(sz / (max(-mv.z, 0.1) * max(uPixel, 0.00001)), 1.4, 34.0);
        gl_Position = alpha < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uTintA, uTintB;
      varying float vA, vMix, vSpark;
      void main() {
        vec2 q = (gl_PointCoord - 0.5) * 2.0;
        float r = length(q);
        if (r >= 1.0) discard;
        float core = 1.0 - smoothstep(0.05, 0.38, r);
        float halo = exp(-4.5 * r * r) * 0.55;
        float star = vSpark * (exp(-abs(q.x) * 14.0) * exp(-abs(q.y) * 3.2) + exp(-abs(q.y) * 14.0) * exp(-abs(q.x) * 3.2)) * 0.45;
        vec3 col = mix(uTintA, uTintB, vMix) * (1.95 * core + halo + star);
        gl_FragColor = vec4(clamp(col * vA, 0.0, 2.3), 1.0);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.name = 'Pyramid stardust vortex';
  parent.add(points);
  return { points, uniforms: dustU };
}

function buildPyramidReflectionProxy(candlePositions, blades) {
  const root = new THREE.Group();
  root.position.set(...PYRAMID_POS);
  root.rotation.y = PYRAMID_YAW;

  // One turned silhouette with shadows between tiers instead of a solid tower.
  const darkFrame = new THREE.MeshBasicMaterial({ color: 0x281913 });
  const profile = [
    [1.26, 0], [1.08, 0.68], [0.42, 0.71], [0.30, 1.61],
    [0.93, 1.66], [0.94, 1.74], [0.36, 1.76], [0.26, 2.60],
    [0.78, 2.64], [0.79, 2.72], [0.28, 2.74], [0.20, 3.45],
    [0.62, 3.50], [0.59, 3.65], [0.10, 4.04], [0, 4.22],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const frame = new THREE.Mesh(new THREE.LatheGeometry(profile, 6), darkFrame);
  frame.rotation.y = Math.PI / 6;
  root.add(frame);

  // Reuse the baked paddle silhouette, without the bright metal edging.
  const fanProxy = new THREE.Mesh(blades, darkFrame);
  fanProxy.position.y = 4.06;
  root.add(fanProxy);

  // Discrete warm golden star & cornice pearls for crisp reflection glints
  const dotU = { uPixel: { value: 0.002 }, uGain: { value: 1.0 } };
  const dotMat = new THREE.ShaderMaterial({
    uniforms: dotU,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute float aSize;
      uniform float uPixel;
      varying vec3 vCol;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize / (max(-mv.z, 0.1) * max(uPixel, 0.0001)), 1.4, 14.0);
        vCol = color;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uGain;
      varying vec3 vCol;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        if (r >= 1.0) discard;
        float core = 1.0 - smoothstep(0.08, 0.48, r);
        float halo = exp(-4.8 * r * r) * 0.42;
        gl_FragColor = vec4(clamp(vCol * (core * 1.4 + halo) * uGain, 0.0, 2.3), 1.0);
      }
    `,
  });
  const pts = [];
  const cols = [];
  const sz = [];
  for (const [x, y, z] of candlePositions) {
    pts.push(x, y + 0.11, z);
    cols.push(1.18, 0.72, 0.25);
    sz.push(0.31);
  }
  for (const [ry, rad, n] of [[1.68, 0.90, 12], [2.66, 0.74, 12], [3.54, 0.58, 12]]) {
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n;
      pts.push(Math.cos(a) * rad, ry, Math.sin(a) * rad);
      cols.push(1.0, i % 3 === 0 ? 0.92 : 0.74, i % 3 === 0 ? 0.72 : 0.36);
      sz.push(0.12);
    }
  }
  // Top star glint
  pts.push(0, 4.27, 0);
  cols.push(1.0, 0.90, 0.58);
  sz.push(0.24);
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  pGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  pGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(sz, 1));
  root.add(new THREE.Points(pGeo, dotMat));

  return { root, fanProxy, dotU };
}

export function buildWonders(scene, ledSys) {
  const kit = createModelKit();
  const group = kit.group(scene);
  group.name = 'Village creative wonders';

  const m = {
    stone: kit.mat(0x3a3d4a),
    walnut: kit.mat(0x75422a),
    walnutDark: kit.mat(0x341a12),
    crimson: kit.mat(0x981626, 'paint'),
    sapphire: kit.mat(0x1f3f6c, 'paint'),
    pine: kit.mat(0x18482f),
    pineLight: kit.mat(0x275f3c),
    ivory: kit.mat(0xf2e6cc, 'paint'),
    hair: kit.mat(0x47251b, 'paint'),
    chimney: new THREE.MeshStandardMaterial({
      color: 0xffeaca, roughness: 0.38, transparent: true, opacity: 0.24,
      depthWrite: false, emissive: 0xd58138, emissiveIntensity: 0.32,
    }),
    wax: kit.mat(0xf6edd8, 'paint'),
    gold: new THREE.MeshStandardMaterial({
      color: 0xffd278, metalness: 0.74, roughness: 0.29, emissive: 0x613307, emissiveIntensity: 0.38,
    }),
    candleBrass: new THREE.MeshStandardMaterial({
      color: 0xd29a45, metalness: 0.72, roughness: 0.32, emissive: 0xd56313, emissiveIntensity: 0.34,
    }),
    brass: kit.mat(0xc09145, 'metal'),
    copper: kit.mat(0xb86d39, 'metal'),
    snow: new THREE.MeshStandardMaterial({
      color: 0xe3ecf9, emissive: new THREE.Color(0x0c1628), emissiveIntensity: 0.22, roughness: 0.88, metalness: 0.02,
    }),
    starGlow: glowMaterial(0xffcf70, 0.85),
  };

  // =========================================================================
  // GERMAN WEIHNACHTSPYRAMIDE (4.4m Tall 3-Tier Candle-Driven Tower)
  // =========================================================================
  const tower = kit.group(group, PYRAMID_POS[0], PYRAMID_POS[1], PYRAMID_POS[2], PYRAMID_YAW);
  tower.name = 'German Weihnachtspyramide';

  const staticFrame = kit.group(tower);
  staticFrame.name = 'Pyramid carved frame';

  // 1) Stepped carved stone & walnut hexagonal plinth (y = 0.0 .. 0.68)
  // The octagonal snow lip rolls over the stone foot and sinks below plaza level.
  kit.lathe(staticFrame, m.snow, 0, 0, 0, [
    [1.47, -0.055], [1.46, 0.004], [1.41, 0.042], [1.35, 0.064],
    [1.27, 0.079], [1.16, 0.088], [1.02, 0.074],
  ], 8);
  kit.cylinder(staticFrame, m.stone, 0, 0.11, 0, 1.22, 1.28, 0.14, 6);
  kit.cylinder(staticFrame, m.walnutDark, 0, 0.21, 0, 1.15, 1.19, 0.08, 6);
  kit.cylinder(staticFrame, m.walnut, 0, 0.43, 0, 1.04, 1.12, 0.38, 6);
  kit.cylinder(staticFrame, m.gold, 0, 0.25, 0, 1.15, 1.15, 0.026, 6, true);
  kit.cylinder(staticFrame, m.gold, 0, 0.62, 0, 1.07, 1.07, 0.028, 6, true);
  kit.cylinder(staticFrame, m.walnutDark, 0, 0.66, 0, 1.08, 1.05, 0.055, 6);

  // Recessed crimson-gold heraldic panels on the 6 base faces
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * TAU) / 6;
    const panel = kit.group(staticFrame, Math.cos(a) * 0.94, 0.43, Math.sin(a) * 0.94, Math.PI / 2 - a);
    kit.box(panel, m.crimson, 0, 0, 0, 0.66, 0.26, 0.035);
    kit.box(panel, m.gold, 0, 0.135, 0.012, 0.70, 0.022, 0.028);
    kit.box(panel, m.gold, 0, -0.135, 0.012, 0.70, 0.022, 0.028);
    carvedStar(kit, panel, m.gold, 0, 0, 0.024, 0.095, 0.018, 6);
  }

  // 2) 6 Ornate Brass Candle Sconces around the hexagonal pedestal corners
  const candlePositions = [];
  const leds = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const sconceR = 1.24;
    const sx = ca * sconceR;
    const sz = sa * sconceR;
    // Brass bracket arm
    kit.rod(staticFrame, m.brass, [ca * 1.02, 0.52, sa * 1.02], [sx, 0.61, sz], 0.024, 0.018, 5);
    kit.rod(staticFrame, m.gold, [ca * 1.04, 0.38, sa * 1.04], [ca * 1.18, 0.58, sa * 1.18], 0.016, 0.014, 4);
    // Scalloped brass drip dish (Lathe)
    kit.lathe(staticFrame, m.candleBrass, sx, 0.59, sz, [
      [0.02, 0.0], [0.06, 0.01], [0.125, 0.045], [0.140, 0.062], [0.115, 0.068], [0.052, 0.042],
    ], 10);
    // Ivory beeswax taper candle
    kit.cylinder(staticFrame, m.wax, sx, 0.81, sz, 0.040, 0.046, 0.34, 8);
    kit.cylinder(staticFrame, m.candleBrass, sx, 0.65, sz, 0.056, 0.058, 0.036, 8);
    kit.lathe(staticFrame,m.chimney,sx,0.65,sz,[[0.084,0],[0.098,0.06],
      [0.102,0.31],[0.094,0.46],[0.077,0.55],[0.085,0.60]],12);
    kit.torus(staticFrame,m.candleBrass,sx,1.25,sz,0.085,0.006,12,4).rotation.x = Math.PI/2;
    // Tiny dark wick
    kit.cylinder(staticFrame, m.walnutDark, sx, 0.99, sz, 0.005, 0.006, 0.028, 4);
    candlePositions.push([sx, 0.99, sz]);
    leds.push({ p: [sx, 1.10, sz], c: PAL.warm, size: 0.24, ph: i / 6 });
  }

  // 3) 3-Tier Open Carved Hexagonal Gothic Frame (y = 0.68 .. 3.56)
  buildTierArchFrame(kit, staticFrame, m, 0.69, 1.72, 0.98, 0.86, true);
  buildTierArchFrame(kit, staticFrame, m, 1.72, 2.70, 0.82, 0.72, true);
  buildTierArchFrame(kit, staticFrame, m, 2.70, 3.56, 0.68, 0.56, true);

  // Crown cupola, gallery fence & brass spindle sleeve (y = 3.56 .. 4.02)
  kit.cylinder(staticFrame, m.walnut, 0, 3.63, 0, 0.52, 0.58, 0.12, 6);
  kit.cylinder(staticFrame, m.gold, 0, 3.69, 0, 0.55, 0.55, 0.025, 6, true);
  kit.lathe(staticFrame, m.brass, 0, 3.68, 0, [
    [0.52, 0.0], [0.46, 0.08], [0.28, 0.19], [0.14, 0.28], [0.10, 0.34],
  ], 12);
  kit.lathe(staticFrame, m.snow, 0, 3.70, 0, [
    [0.49, 0.02], [0.42, 0.08], [0.26, 0.17], [0.15, 0.23],
  ], 12);
  // 6 tiny decorative gold spirelets around crown gallery
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    kit.cylinder(staticFrame, m.gold, Math.cos(a) * 0.55, 3.74, Math.sin(a) * 0.55, 0.006, 0.026, 0.14, 5);
  }

  // Three.js cylinders start on +Z. Align their corners with the +X pillars and sconces.
  for (const mesh of staticFrame.children) {
    const shape = mesh.geometry;
    if (shape?.type === 'CylinderGeometry' && shape.parameters.radialSegments === 6 &&
        mesh.position.x === 0 && mesh.position.z === 0) mesh.rotation.y = Math.PI / 6;
  }

  // Warm cornice LED pearls along all 3 tiers so the Pyramid shimmers like a lantern from afar
  for (const [ty, tr, n] of [[1.66, 0.90, 18], [2.64, 0.75, 18], [3.50, 0.60, 12]]) {
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n;
      leds.push({
        p: [Math.cos(a) * tr, ty, Math.sin(a) * tr],
        c: i % 3 === 0 ? PAL.white : PAL.gold,
        size: 0.135,
        ph: i / n + ty * 0.17,
        mode: 1,
      });
    }
  }
  leds.push({ p: [0, 4.27, 0], c: PAL.gold, size: 0.30, ph: 0.25 });

  // 4) Three Counter-Rotating Miniature Carousels + Central Spindle
  // Tier 1 Carousel (CCW): Carved Magi / Winter Figures & Snow-Dusted Mini Pines
  const tier1 = kit.group(tower, 0, 0.72, 0);
  tier1.name = 'Pyramid tier 1 carousel';
  kit.cylinder(tier1, m.walnut, 0, 0.025, 0, 0.78, 0.78, 0.042, 18);
  kit.torus(tier1, m.gold, 0, 0.045, 0, 0.77, 0.016, 18, 4).rotation.x = Math.PI / 2;
  // Central spindle lower shaft + carved Bethlehem manger arch
  kit.cylinder(tier1, m.brass, 0, 0.48, 0, 0.068, 0.082, 0.96, 8);
  kit.torus(tier1, m.gold, 0, 0.48, 0, 0.14, 0.018, 12, 4).rotation.x = Math.PI / 2;
  const robeMats = [m.crimson, m.sapphire, m.ivory];
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    const rx = Math.cos(a) * 0.52;
    const rz = Math.sin(a) * 0.52;
    if (i % 2 === 0) {
      buildMiniFigure(kit, tier1, m, rx, 0.045, rz, Math.atan2(rx, rz), robeMats[(i / 2) % 3], true);
    } else {
      buildMiniPine(kit, tier1, m, rx, 0.045, rz);
    }
  }

  // Tier 2 Carousel (CW): singing choristers alternate with prancing deer.
  const tier2 = kit.group(tower, 0, 1.75, 0);
  tier2.name = 'Pyramid tier 2 carousel';
  kit.cylinder(tier2, m.walnut, 0, 0.022, 0, 0.65, 0.65, 0.038, 16);
  kit.torus(tier2, m.gold, 0, 0.040, 0, 0.64, 0.014, 16, 4).rotation.x = Math.PI / 2;
  kit.cylinder(tier2, m.brass, 0, 0.46, 0, 0.056, 0.066, 0.92, 8);
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6 + 0.25;
    const rx = Math.cos(a) * 0.43;
    const rz = Math.sin(a) * 0.43;
    if (i%2) buildMiniReindeer(kit, tier2, m, rx, 0.038, rz, -a, i);
    else buildMiniFigure(kit,tier2,m,rx,0.041,rz,Math.atan2(rx,rz),robeMats[i/2],false).scale.setScalar(0.91);
  }

  // Tier 3 Carousel (CCW): Winged Golden Herald Angels & Carved Moravian Stars
  const tier3 = kit.group(tower, 0, 2.73, 0);
  tier3.name = 'Pyramid tier 3 carousel';
  kit.cylinder(tier3, m.walnut, 0, 0.020, 0, 0.51, 0.51, 0.034, 14);
  kit.torus(tier3, m.gold, 0, 0.036, 0, 0.50, 0.013, 14, 4).rotation.x = Math.PI / 2;
  kit.cylinder(tier3, m.brass, 0, 0.40, 0, 0.046, 0.054, 0.80, 8);
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    const rx = Math.cos(a) * 0.33;
    const rz = Math.sin(a) * 0.33;
    if (i % 2 === 0) {
      buildMiniAngel(kit, tier3, m, rx, 0.034, rz, Math.atan2(rx, rz));
    } else {
      kit.rod(tier3, m.brass, [rx, 0.034, rz], [rx, 0.32, rz], 0.010, 0.008, 4);
      const st = carvedStar(kit, tier3, m.starGlow, rx, 0.40, rz, 0.115, 0.022, 8);
      st.rotation.y = Math.atan2(rx, rz);
    }
  }

  // 5) Crowning Sculpted Wooden-and-Gold Horizontal Propeller Fan (y = 4.02 .. 4.40)
  const propeller = kit.group(tower, 0, 4.06, 0);
  propeller.name = 'Pyramid thermal propeller fan';
  // Turned gilded hub + Bethlehem star crown finial (total height = 4.40m)
  kit.lathe(propeller, m.gold, 0, -0.06, 0, [
    [0.095, 0.0], [0.165, 0.04], [0.18, 0.10], [0.145, 0.138], [0.065, 0.176], [0.025, 0.205],
  ], 12);
  carvedStar(kit, propeller, m.starGlow, 0, 0.21, 0, 0.13, 0.022, 8);
  carvedStar(kit, propeller, m.gold, 0, 0.21, 0, 0.13, 0.022, 8).rotation.y = Math.PI / 2;

  // 12 sculpted pitched wooden-and-gold horizontal paddles (outer tip radius ~1.48m)
  const bladeCount = 12;
  const paddleWood = new THREE.MeshStandardMaterial({ color: m.walnut.color, roughness: 0.54 });
  const outline = new THREE.Shape();
  outline.moveTo(-0.47, -0.055);
  for (const [x, z] of [[0.32, -0.133], [0.47, -0.085], [0.47, 0.085], [0.32, 0.133], [-0.47, 0.055]]) {
    outline.lineTo(x, z);
  }
  outline.closePath();
  // A rolled gilded rim around a raised wood panel, visible from both sides.
  const blade = new THREE.ExtrudeGeometry(outline, {
    depth: 0.014, bevelEnabled: true, bevelSize: 0.009, bevelThickness: 0.006, bevelSegments: 2,
  });
  blade.translate(0, 0, -0.007);
  blade.rotateX(Math.PI / 2);
  for (let i = 0; i < bladeCount; i++) {
    const arm = kit.group(propeller, 0, 0.04, 0, i * TAU / bladeCount);
    kit.rod(arm, m.brass, [0.14, 0, 0], [0.54, 0.01, 0], 0.017, 0.014, 5);
    const paddle = kit.group(arm, 0.98, 0.015, 0);
    paddle.rotation.x = 0.51;
    kit.mesh(paddle, blade, m.gold);
    kit.mesh(paddle, blade, paddleWood).scale.set(0.944, 1.32, 0.80);
    for (const s of [-1,1]) {
      kit.rod(paddle,m.gold,[-0.34,s*0.017,0],[0.261,s*0.017,0],0.003,0.009,4);
      kit.box(paddle,m.gold,0.31,s*0.018,0,0.081,0.007,0.081).rotation.y = Math.PI/4;
    }
    kit.ball(paddle, m.gold, 0.31, 0, 0, 0.038, 0.024, 0.038, 6, 3);
  }

  // Collapse static sub-groups into each rigid moving stage before batching by finish
  const flattenSubgroups = (root) => {
    root.updateMatrixWorld(true);
    const invRoot = root.matrixWorld.clone().invert();
    const rel = new THREE.Matrix4();
    const meshes = [];
    root.traverse((obj) => {
      if (obj !== root && obj.isMesh) meshes.push(obj);
    });
    for (const msh of meshes) {
      if (msh.parent === root) continue;
      rel.copy(invRoot).multiply(msh.matrixWorld);
      rel.decompose(msh.position, msh.quaternion, msh.scale);
      root.add(msh);
    }
    for (let i = root.children.length - 1; i >= 0; i--) {
      if (root.children[i].isGroup) root.remove(root.children[i]);
    }
  };
  for (const stage of [staticFrame, tier1, tier2, tier3, propeller]) {
    flattenSubgroups(stage);
    kit.bake(stage);
  }

  // Baked tier vertices are in stage space. Rotate them into the fixed candle
  // ring to let each little face catch the glow as it passes a sconce.
  const candleGain = {value:1};
  const tiers = [tier1,tier2,tier3];
  for (const tier of tiers) {
    const turn = {value:new THREE.Vector2(1,0)};
    tier.userData.candleTurn = turn;
    for (const mesh of tier.children) {
      if (!mesh.isMesh || !mesh.material.vertexColors) continue;
      const lit = mesh.material.clone();
      lit.onBeforeCompile = shader => {
        shader.uniforms.uCandleTurn = turn;
        shader.uniforms.uCandleGain = candleGain;
        shader.vertexShader = 'uniform vec2 uCandleTurn; varying float vCandle;\n' +
          shader.vertexShader.replace('#include <begin_vertex>', /* glsl */`
            #include <begin_vertex>
            vec2 p = abs(vec2(dot(position.xz,uCandleTurn),
                              dot(position.xz,vec2(-uCandleTurn.y,uCandleTurn.x))));
            float facing = max(p.x,dot(p,vec2(0.5,0.8660254)));
            float d2 = max(0.0, dot(p,p)+1.5376-2.48*facing);
            float h = position.y-0.38;
            vCandle = smoothstep(0.03,0.27,position.y)/(0.49+1.35*d2+4.2*h*h);
          `);
        shader.fragmentShader = 'uniform float uCandleGain; varying float vCandle;\n' +
          shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
            outgoingLight += (diffuseColor.rgb+0.041)*vec3(0.46,0.237,0.077)*vCandle*uCandleGain;
            outgoingLight = clamp(outgoingLight,0.0,2.3);
            #include <opaque_fragment>
          `);
      };
      mesh.material = lit;
    }
  }

  // Add LEDs, animated candle flames, and stardust vortex after baking
  ledSys.leds(leds, tower, Math.hypot(PYRAMID_POS[0], PYRAMID_POS[2]) * 0.86);
  const flames = buildCandleFlames(tower, candlePositions);
  const stardust = buildPyramidStardust(tower, candlePositions);

  // Subtle warm interior candle fill light so the 3 rotating stages & gold stars gleam richly
  const candleLight = new THREE.PointLight(0xffb456, 2.2, 8.2, 2);
  candleLight.position.set(0, 2.05, 0);
  tower.add(candleLight);

  // Generous clickable hit cylinder for Easter egg
  const hitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1.42, 1.48, 4.45, 12),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.set(0, 2.22, 0);
  tower.add(hitMesh);

  // State & trigger callbacks
  let spinBoost = 0;
  let candleBloom = 0;
  let burstStart = -99;
  let lastTime = 0;

  function triggerPyramid(t = lastTime) {
    spinBoost = Math.max(spinBoost, 3.15);
    candleBloom = 1.0;
    burstStart = t;
  }

  function triggerGrandShow(t = lastTime) {
    spinBoost = Math.max(spinBoost, 3.85);
    candleBloom = 1.35;
    burstStart = t;
  }

  const pyramidWorldCenter = new THREE.Vector3(PYRAMID_POS[0], 2.35, PYRAMID_POS[2]);
  const pyramid = { g: tower, pos: pyramidWorldCenter, trigger: triggerPyramid };
  hitMesh.userData.pyramid = pyramid;
  const pickables = [hitMesh];

  // Static ground contact shadow footprint & warm candle ground pool
  const contactStatic = [
    {
      type: 'ellipse',
      x: PYRAMID_POS[0],
      z: PYRAMID_POS[2],
      rx: 1.46,
      rz: 1.46,
      yaw: 0,
      strength: 0.64,
      softness: 0.44,
      height: 0,
      visible: true,
    },
  ];
  const pyramidPool = {
    pos: [PYRAMID_POS[0], 0, PYRAMID_POS[2]],
    k: 0.34,
    col: [1.0, 0.68, 0.30],
    dist: 15.8,
  };
  const pools = [pyramidPool];

  // Clean reflection proxy for the mirror skating rink
  const blades = propeller.children.find((child) => child.material === paddleWood).geometry;
  const reflProxy = buildPyramidReflectionProxy(candlePositions, blades);
  const reflectionProxies = [reflProxy.root];

  function update(t, dt, S, pixel, themeState) {
    lastTime = t;
    const intro = S?.intro ?? I.full + 3;
    const running = smooth(I.village, I.village + 1.5, intro);
    const winGain = themeState?.windowGain ?? 1.0;

    spinBoost *= Math.exp(-0.58 * dt);
    candleBloom *= Math.exp(-0.72 * dt);

    const baseOmega = 0.64 * mix(0.28, 1.0, running);
    const omega = baseOmega + spinBoost;
    propeller.rotation.y += dt * omega;
    tier1.rotation.y += dt * omega * 0.92;
    tier2.rotation.y -= dt * omega * 1.24;
    tier3.rotation.y += dt * omega * 1.56;

    // Animated flames & warm candlelight flicker
    const flicker = 0.92 + 0.08 * Math.sin(t * 9.8) + 0.04 * Math.sin(t * 17.4);
    flames.uniforms.uTime.value = t;
    flames.uniforms.uBloom.value = candleBloom;
    flames.uniforms.uGain.value = mix(0.55, 1.0, running) * mix(0.78, 1.05, winGain);

    candleGain.value = (flicker+0.33*candleBloom)*flames.uniforms.uGain.value;
    for (const tier of tiers) {
      tier.userData.candleTurn.value.set(Math.cos(tier.rotation.y),Math.sin(tier.rotation.y));
    }
    m.chimney.emissiveIntensity = (0.36*flicker + 0.14*candleBloom)*flames.uniforms.uGain.value;
    m.candleBrass.emissiveIntensity = (0.34 * flicker + candleBloom * 0.16) * flames.uniforms.uGain.value;
    candleLight.intensity = mix(0.95, 2.35, running) * flicker * mix(0.72, 1.08, winGain) + candleBloom * 2.4;
    pyramidPool.k = 0.32 * mix(0.75, 1.05, winGain) + candleBloom * 0.24;
    m.starGlow.emissiveIntensity = mix(0.55, 0.92, running) + candleBloom * 0.55;

    // Rising thermal motes & celebratory stardust spiral
    stardust.uniforms.uTime.value = t;
    if (Number.isFinite(pixel) && pixel > 0) stardust.uniforms.uPixel.value = pixel;
    stardust.uniforms.uBurstAge.value = t - burstStart;
    stardust.uniforms.uActive.value = running;
    if (themeState?.spark) {
      stardust.uniforms.uTintA.value.setRGB(
        mix(1.0, themeState.spark[0], 0.55),
        mix(0.80, themeState.spark[1], 0.55),
        mix(0.42, themeState.spark[2], 0.55),
      );
    }
  }

  function updateReflection(state) {
    const intro = state?.S?.intro ?? I.full + 3;
    const running = smooth(I.village, I.village + 1.5, intro);
    const winGain = state?.themeState?.windowGain ?? 1.0;
    reflProxy.fanProxy.rotation.y = propeller.rotation.y;
    const flicker = 0.96 + 0.04 * Math.sin((state?.t ?? lastTime) * 9.8);
    reflProxy.dotU.uPixel.value = state?.reflPixel || 0.002;
    reflProxy.dotU.uGain.value = mix(0.38, 0.76, running) * winGain * (flicker + 0.18 * candleBloom);
  }

  return {
    group,
    pyramid,
    pickables,
    pools,
    reflectionProxies,
    contactStatic,
    update,
    updateReflection,
    triggerPyramid,
    triggerGrandShow,
  };
}
