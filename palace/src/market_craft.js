// Counter coordinates are local to the top of the oak slab, facing +Z.
import * as THREE from 'three';
import { createModelKit } from './architecture.js';
import { I, mulberry32, smooth } from './util.js';

const TAU = 2 * Math.PI;
const COUNTER = 1.14;
const TABLE = 1.09;
const CLINK = 0.34;
const STEAM_COUNT = 12;
const SITES = [
  { x: -15.0, z: 5.5, yaw: 0.76 },
  { x: 15.2, z: 3.5, yaw: -1.02 },
  { x: -7.8, z: -16.5, yaw: 0.34 },
];
const DEFAULT_PALACE_CHIMNEYS = [
  [-13.8, 18.75, -49.2],
  [13.8, 18.75, -49.2],
  [45.0, 14.32, -2.0],
];

function local(site, x, y, z) {
  const c = Math.cos(site.yaw), s = Math.sin(site.yaw);
  return new THREE.Vector3(site.x + c*x + s*z, (site.y ?? 0) + y, site.z - s*x + c*z);
}

// One instanced, camera-facing sheet for all translucent effects. No point-size
// cap at close range. The envelope reaches zero before the billboard boundary.
function makeMist(group) {
  const origins = [], params = [], seeds = [];
  const rand = mulberry32(8043);
  const uniforms = {
    clock: { value: 0 }, warmth: { value: 1 },
    toast: { value: new THREE.Vector2(-10, -10) },
  };
  function emit(p, kind, count, size, table = -1) {
    const first = origins.length / 3;
    const phase = rand();
    for (let i = 0; i < count; i++) {
      origins.push(p.x, p.y, p.z);
      params.push(kind, i / count, size, table);
      seeds.push(phase, rand());
    }
    return first;
  }
  function finish() {
    const geo = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(2, 2);
    geo.setIndex(plane.index);
    geo.setAttribute('position', plane.attributes.position);
    geo.instanceCount = origins.length / 3;
    const source = new THREE.InstancedBufferAttribute(new Float32Array(origins), 3);
    source.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('source', source);
    geo.setAttribute('dataP', new THREE.InstancedBufferAttribute(new Float32Array(params), 4));
    geo.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 2));
    const mat = new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        attribute vec3 source;
        attribute vec4 dataP;
        attribute vec2 seed;
        uniform float clock, warmth;
        uniform vec2 toast;
        varying vec2 vPos;
        varying vec4 vTint;
        varying float vStar;
        void main() {
          float kind = dataP.x, offset = dataP.y, size = dataP.z;
          float phase = seed.x * 6.283185;
          float age = dataP.w < 0.5 ? toast.x : toast.y;
          vec3 p = source;
          vec2 span = vec2(size);
          vPos = position.xy;
          vStar = 0.0;
          if (kind < 1.5) {
            bool hearth = kind < 0.5;
            bool cinnamon = kind > 1.1;
            float life = hearth ? 6.5 + seed.x * 1.7 : (cinnamon ? 1.45 : 1.9) + seed.x * 0.65;
            float f = fract(clock / life + offset + seed.x);
            float a = phase + 9.8*f - clock*0.76 + seed.y*0.48;
            float w = f * ((cinnamon ? 0.115 : 0.047) + seed.y*0.036);
            float gust = hearth ? 0.68 + 0.085*sin(clock*0.52) : 0.14;
            p += size * vec3(gust*f*f + w*sin(a), f, w*cos(a) + f*0.028);
            span = size * vec2(1.0, 1.22) * (0.056 + 0.18*f) * (0.84 + seed.y*0.35);
            vec3 tint = mix(vec3(1.04,0.55,0.24),vec3(0.66,0.69,0.78),smoothstep(0.0,0.38,f));
            float fade = smoothstep(0.0,0.09,f) * (1.0-smoothstep(0.25,1.0,f));
            if (hearth) {
              p.z += f*f*0.31*sin(5.0*f-clock*0.7+phase);
              tint = mix(tint,vec3(0.51,0.63,0.86),smoothstep(0.16,0.75,f));
            } else if (cinnamon) span *= vec2(0.66,0.87);
            vec3 steam = cinnamon ? vec3(1.0,0.68,0.38) : vec3(1.0,0.83,0.64);
            vTint = vec4(hearth ? tint : steam, fade*(hearth ? 0.068 : 0.145));
          } else if (kind < 2.5) {
            float flutter = 0.93 + 0.055*sin(8.2*clock+phase) + 0.035*sin(17.1*clock+phase);
            vTint = vec4(2.32,1.02,0.19,0.37*flutter*warmth);
          } else if (kind > 4.5) {
            float a = phase + offset*6.283185 + clock*(0.49+0.23*seed.y);
            float sparkle = smoothstep(0.58,1.0,sin(2.7*clock+a*3.0));
            p += vec3(0.106*cos(a),0.081*sin(2.0*a+phase),0.106*sin(a));
            vStar = 1.0;
            vTint = vec4(mix(vec3(0.79,1.55,2.2),vec3(2.31,1.57,0.58),seed.y),0.76*sparkle);
          } else {
            bool spice = kind < 3.5;
            float f = clamp((age-offset*0.64)/(0.92+seed.y*0.5),0.0,1.0);
            float a = 10.4*f + 5.6*offset + phase + 1.8*seed.y;
            float r = 0.025 + f*(0.12+seed.y*0.29);
            p += vec3(r*cos(a), f*(0.78+seed.y*0.65), r*sin(a));
            float fade = smoothstep(0.0,0.08,f)*(1.0-smoothstep(0.36,1.0,f));
            span *= spice ? 0.65+0.72*seed.y : 0.38+f;
            vStar = spice ? 1.0 : 0.0;
            vec3 gold = mix(vec3(1.77,0.47,0.085),vec3(2.39,1.77,0.79),seed.y);
            vTint = vec4(gold, fade*(spice ? 1.0 : 0.065));
          }
          vec4 mv = modelViewMatrix * vec4(p,1.0);
          mv.xy += vPos*span;
          gl_Position = vTint.a < 0.0001 ? vec4(2.0,2.0,2.0,1.0) : projectionMatrix*mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vPos;
        varying vec4 vTint;
        varying float vStar;
        void main() {
          float d = dot(vPos,vPos);
          if (d >= 1.0) discard;
          float edge = 1.0-smoothstep(0.46,1.0,d);
          float soft = exp(-3.65*d);
          if (vStar > 0.5) soft = exp(-17.0*d) + 0.68*exp(-32.0*abs(vPos.x*vPos.y)-2.8*d);
          gl_FragColor = vec4(clamp(vTint.rgb,0.0,2.4),clamp(soft*edge*vTint.a,0.0,1.0));
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'Hearth curls, steam and cinnamon';
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    group.add(mesh);
    return source;
  }
  return {
    uniforms, finish,
    hearth: p => emit(p, 0, 19, 4.4 + rand()*0.8),
    cinnamon: p => emit(p, 1.25, STEAM_COUNT, 0.56),
    jewel: p => emit(p, 5, 9, 0.036),
    steam: (p, h) => emit(p, 1, STEAM_COUNT, h),
    halo: (p, r) => emit(p, 2, 1, r),
    swirl(p, i) { emit(p, 3, 32, 0.055, i); emit(p, 4, 12, 0.21, i); },
  };
}

function workshop() {
  const k = createModelKit();
  const paint = color => k.mat(color, 'paint');
  const brass = k.mat(0xf6b64b, 'metal'), copper = k.mat(0xd96c36, 'metal');
  const iron = k.mat(0x362529, 'metal'), oak = k.mat(0x884222), walnut = k.mat(0x502619);
  const red = paint(0xc31830), pine = paint(0x16705b), ivory = paint(0xffebc5);
  const sugar = k.mat(0xfff1db), crust = k.mat(0xd88335), velvet = k.mat(0x6f1131);
  const coal = paint(0x221927);
  const glass = new THREE.MeshStandardMaterial({
    color: 0xb5ebff, transparent: true, opacity: 0.21, depthWrite: false,
    roughness: 0.11, metalness: 0.15, envMapIntensity: 2.1,
  });
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.26, 1.29, 0.37) });
  const { box, ball, cylinder, lathe, rod, torus, group, mesh } = k;
  function ring(g, m, x, y, z, r, t) {
    torus(g, m, x, y, z, r, t, 16, 4).rotation.x = Math.PI/2;
  }
  function curve(g, m, points, r, steps = 14) {
    k.tube(g, m, new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), r, steps, 5);
  }
  function star(g, x, y, z, r) {
    const shape = new THREE.Shape();
    for (let j = 0; j < 10; j++) {
      const a = j*TAU/10, d = j%2 ? r*0.43 : r;
      const u = d*Math.sin(a), v = d*Math.cos(a);
      if (j) shape.lineTo(u,v); else shape.moveTo(u,v);
    }
    shape.closePath();
    mesh(g, new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false }), brass, x,y,z);
    ball(g, glow, x,y,z+0.014,r*0.16);
  }
  function mug(g, body) {
    // All pieces share the paint finish so a moving cup bakes to a single mesh.
    const trim = paint(0xffbd50);
    lathe(g, body, 0,0,0, [[0,0],[0.056,0],[0.065,0.018],[0.073,0.135],[0.064,0.138],[0.063,0.12]], 14);
    torus(g, body, 0.078,0.073,0,0.044,0.012,12,5);
    ring(g, trim, 0,0.133,0,0.071,0.005);
    ring(g, trim, 0,0.026,0,0.065,0.004);
    cylinder(g, paint(0x512517),0,0.123,0,0.065,0.064,0.007,14);
    for (let i=0;i<3;i++) ball(g, ivory, 0.007*i,0.137+i*0.019,0,0.056-i*0.015,0.022,0.052-i*0.014);
    rod(g, paint(0x9f4622), [-0.032,0.13,0],[-0.057,0.217,0],0.009);
    for (const s of [-1,1]) ball(g,trim,0,0.079,s*0.069,0.013,0.019,0.005);
  }

  function cocoa(g, mist) {
    counterBell(g,1.15);
    const pot = group(g,-0.50,0,0.757);
    cylinder(pot,iron,0,0.023,0,0.155,0.17,0.046,16);
    cylinder(pot,glow,0,0.059,0,0.115,0.13,0.026,14);
    const bowl = lathe(pot,copper,0,0,0,[[0,0.069],[0.125,0.068],[0.177,0.113],
      [0.193,0.145],[0.202,0.18],[0.206,0.215],[0.203,0.25],[0.196,0.282],
      [0.187,0.313],[0.202,0.34],[0.183,0.34],[0.176,0.296]],40);
    // Dimple the normals only, keeping the turned rim and lathe seam continuous.
    const normals = bowl.geometry.attributes.normal, pos = bowl.geometry.attributes.position;
    const n = new THREE.Vector3();
    for (let i=0;i<normals.count;i++) {
      const h = pos.getY(i);
      if (h < 0.11 || h > 0.315) continue;
      n.fromBufferAttribute(normals,i);
      const a = Math.atan2(pos.getX(i),pos.getZ(i));
      const strike = Math.sin(17*a+h*104)*Math.cos(12*a-h*36);
      n.y += 0.16*strike;
      n.x += 0.09*Math.cos(a)*strike;
      n.z -= 0.09*Math.sin(a)*strike;
      n.normalize().toArray(normals.array,i*3);
    }
    ring(pot,brass,0,0.339,0,0.196,0.012);
    ring(pot,brass,0,0.123,0,0.183,0.006);
    cylinder(pot,paint(0x651c12),0,0.314,0,0.179,0.178,0.01,20);
    for (const s of [-1,1]) torus(pot,brass,s*0.203,0.252,0,0.046,0.011,10,4);
    ball(pot,brass,0.064,0.317,0.016,0.055,0.022,0.05);
    rod(pot,brass,[0.087,0.326,0.016],[0.235,0.55,0.04],0.009,0.014);
    torus(pot,brass,0.244,0.563,0.04,0.018,0.006,8,4);
    for (let j=0;j<12;j++) {
      const a = TAU*j/12;
      ball(pot,brass,0.203*Math.sin(a),0.246,0.203*Math.cos(a),0.009);
    }
    for (const s of [-1,1]) {
      rod(pot,oak,[-0.094,0.304,-0.045+s*0.014],[-0.154,0.427,-0.061+s*0.023],0.012);
      const citrus = group(pot,0.065*s,0.323,0.093);
      cylinder(citrus,crust,0,0,0,0.047,0.047,0.009,12);
      ring(citrus,ivory,0,0.005,0,0.042,0.003);
      for (let j=0;j<6;j++) rod(citrus,ivory,[0,0.006,0],
        [0.04*Math.cos(j*TAU/6),0.006,0.04*Math.sin(j*TAU/6)],0.002,0.002,3);
    }
    for (const x of [-0.08,0,0.077]) mist.cinnamon(pot.localToWorld(new THREE.Vector3(x,0.324,0)));
    for (const [i,x] of [-0.14,0.044,0.228].entries()) {
      const cup = group(g,x,0,0.886,-0.1);
      mug(cup,i===1 ? ivory : red);
      mist.steam(cup.localToWorld(new THREE.Vector3(0,0.18,0)),0.32);
    }
    const sticks = group(g,-0.93,0.049,0.83,-0.15);
    for (let j=0;j<6;j++) {
      const y = Math.sin(j*TAU/6)*0.031, z = Math.cos(j*TAU/6)*0.031;
      rod(sticks,j%2 ? oak : crust,[-0.135,y,z],[0.13+j*0.006,y,z],0.016);
    }
    for (const x of [-0.064,0.064]) torus(sticks,brass,x,0,0,0.048,0.006,10,4).rotation.y = Math.PI/2;
  }

  function bakery(g, mist) {
    counterBell(g,-0.525);
    const hut = group(g,0.68,0,-0.03);
    box(hut,crust,0,0.147,0,0.40,0.294,0.31);
    box(hut,crust,0,0.29,0,0.276,0.276,0.307).rotation.z = Math.PI/4;
    box(hut,oak,0,0.099,0.16,0.088,0.198,0.018);
    for (const s of [-1,1]) {
      box(hut,sugar,0.12*s,0.396,0,0.36,0.046,0.39).rotation.z = -s*Math.PI/4;
      box(hut,glow,s*0.123,0.15,0.159,0.084,0.108,0.015);
      box(hut,oak,s*0.123,0.15,0.168,0.01,0.108,0.006);
      box(hut,oak,s*0.123,0.15,0.168,0.084,0.01,0.006);
      for (let j=1;j<=6;j++) ball(hut,j%2 ? red : pine,s*j*0.037,0.518-j*0.037,0.197,0.018);
    }
    // Twin iced turrets, sugar pilasters and a candied cupola.
    for (const s of [-1,1]) {
      const tower = group(hut,s*0.254,0,0.032);
      cylinder(tower,crust,0,0.182,0,0.09,0.095,0.364,8);
      box(tower,glow,0,0.226,0.089,0.049,0.109,0.013);
      box(tower,sugar,0,0.226,0.099,0.007,0.11,0.008);
      ring(tower,sugar,0,0.355,0,0.096,0.014);
      cylinder(tower,red,0,0.439,0,0.011,0.101,0.158,8);
      ball(tower,sugar,0,0.518,0,0.029);
      for (const x of [0.066,0.174]) rod(hut,sugar,[s*x,0.01,0.161],[s*x,0.286,0.161],0.009);
    }
    cylinder(hut,crust,0,0.489,0,0.079,0.086,0.128,10);
    ball(hut,sugar,0,0.552,0,0.09,0.072,0.09);
    star(hut,0,0.645,0,0.039);
    star(hut,0,0.315,0.156,0.063);
    mist.halo(hut.localToWorld(new THREE.Vector3(0,0.26,0.214)),0.26);

    const rack = group(g,0.024,0,-0.028);
    cylinder(rack,brass,0,0.018,0,0.083,0.113,0.036,10);
    rod(rack,brass,[0,0,0],[0,0.639,0],0.016,0.011);
    star(rack,0,0.66,0,0.059);
    for (const y of [0.332,0.573]) {
      rod(rack,brass,[-0.26,y,0],[0.26,y,0],0.009);
      for (const s of [-1,1]) {
        const p = group(rack,0.14*s,y-0.087,0.018);
        curve(p,crust,[[-0.081,-0.055,0],[0,0.009,0.02],[0.077,0.07,0],[0.1,0,0],
          [0.06,-0.067,0],[0,-0.08,0],[-0.06,-0.067,0],[-0.1,0,0],[-0.077,0.07,0],
          [0,0.009,-0.017],[0.081,-0.055,0]],0.018,30);
        for (const x of [-0.068,-0.026,0.044,0.08]) ball(p,sugar,x,-0.081+Math.abs(x)*0.37,0.016,0.006);
      }
    }
    const stand = group(g,1.05,0,0.82);
    lathe(stand,oak,0,0,0,[[0,0],[0.117,0],[0.114,0.025],[0.039,0.05],[0.021,0.32],[0,0.32]]);
    for (const [y,r] of [[0.115,0.162],[0.307,0.133]]) {
      cylinder(stand,oak,0,y,0,r,r-0.018,0.033,16);
      ring(stand,brass,0,y+0.012,0,r,0.006);
    }
    for (let i=0;i<7;i++) {
      const x = 0.107*Math.cos(i*TAU/7), z = 0.107*Math.sin(i*TAU/7);
      const shell = [paint(0xef9a97),paint(0xa1c782),crust][i%3];
      for (const s of [-1,1]) ball(stand,shell,x,0.164+s*0.015,z,0.043,0.018,0.043);
      cylinder(stand,sugar,x,0.164,z,0.041,0.041,0.013);
    }
    ball(stand,crust,0,0.368,0,0.121,0.055,0.081);
    ball(stand,sugar,0,0.393,0,0.116,0.038,0.078);
    for (let j=-1;j<=1;j++) ball(stand,red,0.038*j,0.429,0,0.014);
  }

  function ornaments(g, mist) {
    const jewels = [red,pine,brass,k.mat(0x3160a7,'metal'),k.mat(0xb42263,'metal')];
    for (let row=0;row<2;row++) {
      const z = 0.935-row*0.112, h = 0.04+row*0.079;
      box(g,velvet,0.438,h/2,z,0.546,h,0.108);
      box(g,brass,0.438,h-0.013,z+0.054,0.543,0.009,0.006);
      for (let i=0;i<5;i++) {
        const x = 0.222+i*0.108;
        mesh(g,new THREE.SphereGeometry(0.05,10,6),jewels[(i+2*row)%5],x,h+0.05,z);
        cylinder(g,brass,x,h+0.103,z,0.016,0.019,0.014,6);
        torus(g,brass,x,h+0.119,z,0.011,0.003,7,3);
        ball(g,glow,x-0.018,h+0.07,z+0.042,0.006);
      }
    }
    const rack = group(g,0.84,0,0.01);
    for (const s of [-1,1]) {
      rod(rack,brass,[s*0.445,0,-0.15],[s*0.445,0.765,-0.15],0.011);
      const dome = group(rack,s*0.194,0,0.028);
      box(dome,velvet,0,0.082,0,0.34,0.164,0.32);
      lathe(dome,brass,0,0,0,[[0,0.164],[0.135,0.164],[0.102,0.20],[0.118,0.245],[0,0.245]]);
      ball(dome,sugar,0,0.259,0,0.115,0.043,0.115);
      for (let j=0;j<3;j++) cylinder(dome,pine,0,0.327+j*0.041,0,0.002,0.08-0.014*j,0.107,8);
      ball(dome,glow,0,0.456,0,0.017);
      for (let j=0;j<10;j++) ball(dome,sugar,0.10*Math.cos(j*2.4),0.31+j*0.014,0.1*Math.sin(j*2.4),0.007);
      mesh(dome,new THREE.SphereGeometry(0.155,16,10),glass,0,0.357,0);
      ring(dome,brass,0,0.245,0,0.118,0.009);
      for (let j=0;j<8;j++) {
        const a = TAU*j/8;
        mesh(dome,new THREE.OctahedronGeometry(0.017),jewels[s<0 ? 3 : 4],
          0.112*Math.sin(a),0.207,0.112*Math.cos(a));
      }
      mist.jewel(dome.localToWorld(new THREE.Vector3(0,0.357,0)));
      mist.halo(dome.localToWorld(new THREE.Vector3(0,0.406,0.107)),0.123);
    }
    rod(rack,brass,[-0.445,0.756,-0.15],[0.445,0.756,-0.15],0.012);
    for (let j=-2;j<=2;j++) {
      const x = j*0.176, y = j%2 ? 0.563 : 0.635;
      rod(rack,brass,[x,0.756,-0.15],[x,y+0.06,-0.15],0.004);
      star(rack,x,y,-0.15,0.08);
    }
  }

  function gifts(g) {
    function parcel(x,y,z,w,h,paper,ribbon) {
      const b = group(g,x,y,z);
      box(b,paper,0,h/2,0,w,h,w*0.8);
      box(b,paper,0,h-0.019,0,w+0.017,0.043,w*0.8+0.017);
      box(b,ribbon,0,h/2+0.005,0,w*0.16,h+0.011,w*0.8+0.025);
      box(b,ribbon,0,h/2+0.006,0,w+0.024,h+0.012,w*0.16);
      return b;
    }
    function bow(b,h,w,m) {
      const top = group(b,0,h+0.023,0);
      top.scale.setScalar(w);
      for (const s of [-1,1]) {
        curve(top,m,[[0,0,0],[s*0.26,0.22,0],[s*0.355,0.09,0.04],[s*0.22,0.01,0.08],[0,0,0]],0.046);
        box(top,m,s*0.101,0,0.19,0.108,0.022,0.4).rotation.y = s*0.38;
      }
      ball(top,m,0,0.064,0.032,0.095,0.085,0.088);
    }
    parcel(-0.821,0,-0.147,0.61,0.29,pine,brass);
    bow(parcel(-0.864,0.302,-0.135,0.43,0.246,red,brass),0.246,0.43,brass);
    bow(parcel(-0.33,0,-0.118,0.293,0.362,ivory,red),0.362,0.293,red);
    bow(parcel(-1.132,0,0.813,0.295,0.235,velvet,brass),0.235,0.295,brass);
    counterBell(g,0.016);
    for (const [i,x] of [-0.669,-0.39].entries()) {
      const toy = group(g,x,0,0.855,i ? -0.16 : 0.12);
      const coat = i ? pine : red;
      cylinder(toy,brass,0,0.017,0,0.105,0.115,0.034,12);
      for (const s of [-1,1]) {
        box(toy,coal,s*0.036,0.089,0.013,0.061,0.12,0.096);
        cylinder(toy,coat,s*0.095,0.238,0,0.026,0.023,0.145);
        ball(toy,brass,s*0.095,0.314,0,0.032,0.015,0.032);
        ball(toy,ivory,s*0.095,0.157,0,0.024);
        ball(toy,coal,s*0.031,0.414,0.064,0.009);
        ball(toy,coal,s*0.023,0.38,0.075,0.03,0.01,0.009);
      }
      cylinder(toy,coat,0,0.236,0,0.077,0.066,0.191,10);
      cylinder(toy,coal,0,0.186,0,0.072,0.072,0.034,10);
      for (let j=0;j<3;j++) box(toy,brass,0,0.233+0.032*j,0.073,0.096,0.009,0.009);
      cylinder(toy,paint(0xffbf8a),0,0.397,0,0.076,0.07,0.138,12);
      box(toy,ivory,0,0.34,0.072,0.057,0.057,0.017);
      ball(toy,crust,0,0.397,0.08,0.012,0.016,0.015);
      cylinder(toy,coal,0,0.525,0,0.087,0.081,0.14,12);
      ring(toy,brass,0,0.464,0,0.083,0.009);
      star(toy,0,0.534,0.084,0.038);
      ball(toy,red,0,0.611,0,0.027);
    }
  }

  function counterBell(g,x) {
    const bell = group(g,x,0,0.843);
    cylinder(bell,walnut,0,0.025,0,0.111,0.125,0.05,16);
    ring(bell,brass,0,0.019,0,0.123,0.005);
    lathe(bell,brass,0,0,0,[[0,0.046],[0.108,0.046],[0.109,0.062],[0.095,0.07],
      [0.081,0.119],[0.058,0.141],[0.03,0.153],[0,0.154]],16);
    ring(bell,iron,0,0.074,0,0.095,0.003);
    cylinder(bell,iron,0,0.165,0,0.011,0.013,0.037);
    ball(bell,brass,0,0.19,0,0.034,0.013,0.034);
  }

  function barrel(g) {
    lathe(g,walnut,0,0,0,[[0,0],[0.313,0],[0.368,0.35],[0.37,0.61],[0.315,0.989],[0,0.989]],18);
    for (let j=0;j<18;j++) {
      const a = j*TAU/18;
      const stave = group(g,0,0,0,a);
      for (const s of [-1,1]) {
        box(stave,j%3 ? walnut : oak,0,0.492+s*0.236,0.346,0.11,0.477,0.038).rotation.x = -s*0.12;
      }
      ball(stave,brass,0,0.34,0.39,0.011);
    }
    for (const [y,r] of [[0.08,0.349],[0.34,0.391],[0.68,0.387],[0.92,0.354]]) {
      cylinder(g,iron,0,y,0,r,r,0.056,18,true);
      ring(g,brass,0,y+0.027,0,r,0.005);
    }
    lathe(g,oak,0,0,0,[[0,0.966],[0.415,0.966],[0.475,1.009],[0.50,1.028],[0.50,TABLE],[0,TABLE]],32);
    ring(g,brass,0,1.023,0,0.496,0.008);
    // Five strips follow the circular edge and turn down into two fringed ends.
    for (let i=-2;i<=2;i++) {
      const x = i*0.075, end = Math.sqrt(Math.max(0,0.502**2-x*x));
      const check = j => (i+j)%2 ? red : i%2 ? velvet : ivory;
      for (let j=-6;j<=6;j++) box(g,check(j),x,TABLE+0.005,j*0.076,0.075,0.01,0.076);
      for (const s of [-1,1]) {
        for (let j=0;j<4;j++) box(g,check(j+7),x,TABLE-0.03-j*0.075,s*end,0.075,0.075,0.013);
        box(g,ivory,x,TABLE-0.309,s*end,0.059,0.034,0.012);
      }
    }
    const lamp = group(g,0,TABLE+0.01,-0.164);
    lathe(lamp,brass,0,0,0,[[0,0],[0.107,0],[0.119,0.026],[0.091,0.057],[0,0.057]]);
    lathe(lamp,glass,0,0,0,[[0.087,0.052],[0.106,0.113],[0.104,0.202],[0.074,0.303]],16);
    for (const [y,r] of [[0.059,0.091],[0.299,0.078],[0.344,0.056]]) ring(lamp,brass,0,y,0,r,0.006);
    for (const d of [-1,1]) curve(lamp,brass,[[-0.104,0.082,0],[-0.071,0.13,d*0.081],
      [0,0.198,d*0.106],[0.061,0.25,d*0.068],[0.082,0.3,0]],0.004,10);
    cylinder(lamp,ivory,0,0.117,0,0.047,0.049,0.129,12);
    cylinder(lamp,iron,0,0.194,0,0.006,0.006,0.032,5);
    for (const s of [-1,1]) rod(lamp,brass,[s*0.109,0.032,0],[s*0.094,0.319,0],0.009);
    cylinder(lamp,brass,0,0.32,0,0.046,0.111,0.055,12);
    torus(lamp,iron,0,0.365,0,0.045,0.009,12,4);
  }
  return { k, red, ivory, glow, mug, barrel, gifts, ornaments, cocoa, bakery };
}

// Flatten only the newly made stationary pieces. The architecture's meshes and
// the cups' pivots stay in their own hierarchies.
function bakeStatic(k, parts, group) {
  const batch = new THREE.Group();
  parts.updateMatrixWorld(true);
  const pieces = [];
  parts.traverse(o => { if (o.isMesh) pieces.push(o); });
  for (const o of pieces) {
    o.matrixWorld.decompose(o.position,o.quaternion,o.scale);
    batch.add(o);
  }
  k.bake(batch);
  group.add(batch);
}

export function buildMarketCraft(scene, { chaletSites = [], stalls = [], chimneyPositions = [] } = {}) {
  const group = new THREE.Group();
  group.name = 'Christmas market artisans';
  const parts = new THREE.Group(), mist = makeMist(group);
  const { k, red, ivory, glow, mug, barrel, gifts, ornaments, cocoa, bakery } = workshop();
  const pickables = [], contactStatic = [], tables = [];
  if (chaletSites.length) {
    for (const site of chaletSites.slice(0, 10)) {
      const { w, d, h, tall } = site;
      // chaletA/B place the flue on opposite roof slopes. Keep the original
      // smoke's eastward drift and let the thinner warm layer curl through it.
      const rise = w * (tall ? 0.63 : 0.43);
      mist.hearth(local(site, w * (tall ? 0.29 : -0.28), h + rise * (tall ? 0.49 : 0.51) + 1.42, -d * 0.16));
    }
  } else {
    const flues = chimneyPositions.length ? chimneyPositions : DEFAULT_PALACE_CHIMNEYS;
    for (const pos of flues) {
      const vec = Array.isArray(pos) ? new THREE.Vector3(pos[0], pos[1], pos[2]) : pos;
      mist.hearth(vec);
    }
  }

  function bistroAt(site, side) {
    const i = tables.length;
    // Bring the west table forward so the cocoa stall's post doesn't hide
    // either cup along the sightline from the tree.
    const pos = local(site,side*2.62,0,side < 0 ? 1.52 : 0.70);
    const yaw = Math.atan2(-pos.x,-pos.z);
    const frame = k.group(group,pos.x,0,pos.z,yaw);
    barrel(k.group(parts,pos.x,0,pos.z,yaw));
    const light = k.ball(frame,glow.clone(),0,TABLE+0.25,-0.164,0.028,0.056,0.028);
    mist.halo(frame.localToWorld(light.position.clone()),0.314);
    mist.swirl(frame.localToWorld(new THREE.Vector3(0,TABLE+0.34,0.133)),i);
    const cups = [-1,1].map(s => {
      const pivot = k.group(frame,s*0.245,TABLE,0.133);
      const cup = k.group(pivot,0,0,0,s<0 ? Math.PI : 0);
      mug(cup,s<0 ? red : ivory);
      k.bake(cup);
      const first = mist.steam(pivot.localToWorld(new THREE.Vector3(0,0.18,0)),0.48);
      return { pivot, s, first };
    });
    const bistro = { x: pos.x, z: pos.z, index: i };
    const hit = k.cylinder(frame,new THREE.MeshBasicMaterial({ visible: false }),0,0.724,0,0.51,0.39,1.448,14);
    hit.userData.bistro = bistro;
    pickables.push(hit);
    contactStatic.push({ type:'ellipse', x:pos.x, z:pos.z, rx:0.39, rz:0.39, rot:yaw, yaw,
      strength:0.56, softness:0.24, height:0, visible:true });
    tables.push({ bistro, light, cups, start:-Infinity, sounded:false });
  }

  const sites = stalls.length ? stalls : SITES;
  // The current stallsMeta has three counters. Share the Gifts slab (left and
  // right) until a dedicated craft counter is supplied in either order.
  const extras = sites.slice(2);
  const gift = extras.find(s => /gift|礼物/i.test(s.kind ?? s.name)) ??
    extras.find(s => s.x === SITES[2].x && s.z === SITES[2].z) ??
    extras.find(s => !/ornament|craft|饰品|工艺/i.test(s.kind ?? s.name));
  const craft = extras.find(s => s !== gift) ?? gift;
  sites.forEach((site,i) => {
    const counter = k.group(parts,site.x,COUNTER,site.z,site.yaw);
    if (i === 0) { cocoa(counter,mist); bistroAt(site,-1); }
    if (i === 1) { bakery(counter,mist); bistroAt(site,1); }
    if (site === gift) gifts(counter);
    if (site === craft) ornaments(counter,mist);
  });
  bakeStatic(k,parts,group);
  const source = mist.finish();
  scene.add(group);

  function triggerBistro(bistro,t = mist.uniforms.clock.value) {
    const table = tables[bistro?.index];
    if (!table || table.bistro !== bistro || (t >= table.start && t-table.start < 0.93)) return;
    table.start = t;
    table.sounded = false;
    table.atRest = false;
  }

  const lip = new THREE.Vector3();
  function update(t,dt,S,pixel,cur) {
    const u = mist.uniforms;
    u.clock.value = t;
    u.warmth.value = (0.54+0.46*smooth(I.village,I.village+1.5,S?.intro ?? 9))*(cur?.windowGain ?? 1);
    for (const table of tables) {
      const { bistro, light, cups, start } = table;
      const i = bistro.index, age = t-start;
      const flicker = 0.92+0.09*Math.sin(t*8.1+i*2)+0.063*Math.sin(t*17.7+i);
      light.scale.y = 0.056*flicker;
      light.rotation.z = 0.105*Math.sin(5.8*t+i)+0.052*Math.cos(13*t);
      light.material.color.setRGB(2.32,1.32,0.39).multiplyScalar(Math.min(1.03,flicker*u.warmth.value));
      u.toast.value.setComponent(i,age < 2.5 ? age-CLINK : -10);
      if (start === -Infinity) continue;
      if (age >= CLINK && !table.sounded) {
        table.sounded = true;
        group.dispatchEvent({ type:'clink', bistro });
      }
      if (age >= 2.5) table.start = -Infinity;
      if (table.atRest) continue;
      const lift = smooth(0,0.23,age)*(1-smooth(0.55,0.93,age));
      const meet = smooth(0.09,CLINK,age)*(1-smooth(CLINK,0.65,age));
      for (const { pivot, s, first } of cups) {
        pivot.position.set(s*(0.245-0.155*meet),TABLE+0.01*meet+0.194*lift,0.133);
        pivot.rotation.z = s*0.105*meet;
        pivot.updateMatrix();
        lip.set(0,0.18,0).applyMatrix4(pivot.matrix).applyMatrix4(pivot.parent.matrix);
        for (let j=0;j<STEAM_COUNT;j++) source.setXYZ(first+j,lip.x,lip.y,lip.z);
      }
      source.needsUpdate = true;
      table.atRest = age >= 0.93;
    }
  }
  return { group, pickables, contactStatic, reflectionProxies: [], triggerBistro, update };
}
