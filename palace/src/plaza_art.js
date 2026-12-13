// South terrace. Local +Z faces the rink at the pavilion. The team travels along local -X.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createModelKit, ribbonBow, wrappedGift } from './architecture.js';
import { I, clamp, mulberry32, smooth } from './util.js';

const TAU = Math.PI * 2;
const SIDES = [-1, 1];
const path = points => new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));

// Vary the section along a continuous spine so the carved necks have no joint seams.
function taper(kit, g, mat, points, radii, segments, sides = 8, quill = 0) {
  const spine = path(points);
  const geo = new THREE.TubeGeometry(spine, segments, 1, sides);
  const pos = geo.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const center = spine.getPointAt(u);
    const f = u * (radii.length - 1);
    const k = Math.min(Math.floor(f), radii.length - 2);
    const r = THREE.MathUtils.lerp(radii[k], radii[k + 1], f - k);
    for (let j = 0; j <= sides; j++) {
      const idx = i * (sides + 1) + j;
      p.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(r).add(center);
      pos.setXYZ(idx, p.x, p.y, p.z);
    }
  }
  // The untextured ice uses U for distance along each quill and V for its row.
  if (quill) {
    const uv = geo.attributes.uv;
    for (let i=0; i<uv.count; i++) uv.setY(i,1+quill);
  }
  kit.mesh(g, geo, mat);
}

function crystalFinish(age, time) {
  // Keep reflections from the village PMREM without a full-scene transmission pass.
  const mat = new THREE.MeshStandardMaterial({
    color: 0xbceaff, roughness: 0.14, metalness: 0.08,
    flatShading: true, transparent: true, depthWrite: false, opacity: 0.46,
  });
  mat.onBeforeCompile = shader => {
    shader.uniforms.uFrostAge = age;
    shader.uniforms.uIceTime = time;
    shader.vertexShader = 'varying vec3 vCut; varying vec2 vQuill;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vCut = position; vQuill = uv;');
    shader.fragmentShader = 'varying vec3 vCut; varying vec2 vQuill; uniform float uFrostAge, uIceTime;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
        float edge = 1.0 - clamp(abs(dot(normal, geometryViewDir)), 0.0, 1.0);
        float rim = edge * edge;
        float h = vCut.y + 0.26 * vCut.x;
        float wave = 1.0 - smoothstep(0.0, 0.55, abs(h - 1.66 * uFrostAge));
        vec3 prism = 0.65 + 0.35 * cos(vec3(0.1, 2.2, 4.3) + 5.0*h - 8.0*uFrostAge);
        vec3 uplight = mix(vec3(0.12,0.36,0.55),vec3(0.60,0.40,0.21),
                           smoothstep(0.35,1.24,abs(vCut.x)));
        outgoingLight += uplight * (0.30 + 0.74*exp(-1.8*max(0.0,vCut.y-0.48)))
                       + rim * vec3(0.62,0.89,1.06) + prism * wave * 0.88;
        if (vQuill.y > 1.5) {
          float phase = 1.44*uIceTime - 4.7*vQuill.x - 0.58*vQuill.y;
          float ribbon = smoothstep(0.84,1.0,cos(phase)) * smoothstep(0.1,0.6,vQuill.x);
          vec3 sapphire = mix(vec3(0.06,0.25,1.0),vec3(0.16,0.92,1.0),0.5+0.5*sin(phase+3.0*edge));
          outgoingLight += sapphire * (0.08+0.43*ribbon) * (0.48+0.52*edge);
        }
        // Roll off all channels together so the caustic retains its hue.
        float peak = max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
        float shoulder = max(0.0,peak-0.94);
        outgoingLight *= (0.94 + 0.91*shoulder/(0.91+shoulder))/max(0.94,peak);
        outgoingLight = clamp(outgoingLight,0.0,1.85);
        diffuseColor.a = min(0.93, diffuseColor.a + 0.38*rim + 0.09*wave);
        #include <opaque_fragment>
      `);
  };
  return mat;
}

function pavilion(kit, g, m, age, time) {
  const ice = crystalFinish(age,time);
  const stone = kit.mat(0xe4ceb2), snow = kit.mat(0xe1efff);
  const blue = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.43, 1.08, 1.42) });
  const honey = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 0.94, 0.48) });
  const oct = (mat, y, top, bottom, height) => {
    kit.cylinder(g, mat, 0, y, 0, top, bottom, height, 8).rotation.y = Math.PI / 8;
  };
  oct(stone, 0.06, 1.49, 1.55, 0.12);
  oct(m.gold, 0.135, 1.43, 1.49, 0.03);
  oct(stone, 0.248, 1.39, 1.42, 0.196);
  oct(blue, 0.36, 1.4, 1.39, 0.028);
  oct(stone, 0.403, 1.51, 1.41, 0.058);
  oct(m.gold, 0.431, 1.522, 1.508, 0.018);
  oct(snow, 0.458, 1.48, 1.52, 0.052);
  oct(ice, 0.498, 1.30, 1.33, 0.042);
  const gem = new THREE.OctahedronGeometry(1);
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    const x = Math.sin(a), z = Math.cos(a);
    const diamond = kit.mesh(g, gem, m.gold, x * 1.30, 0.246, z * 1.30);
    diamond.scale.set(0.098, 0.081, 0.044);
    diamond.rotation.y = a;
    for (const s of SIDES) {
      // A spray of cut marquise petals over the snowy ledge on each octagonal face.
      for (let j=0; j<3; j++) {
        const offset = s*(0.092+0.137*j);
        const petal = kit.mesh(g,gem,ice,1.312*x+offset*z,0.493,1.312*z-offset*x);
        petal.scale.set(0.066,0.053,0.126-0.012*j);
        petal.rotation.set(0.20,a+s*(0.32+0.28*j),0,'YXZ');
        kit.ball(g,snow,1.359*x+offset*z,0.509,1.359*z-offset*x,0.036,0.028,0.039);
      }
      kit.box(g, m.brass, 1.30*x + s*0.29*z, 0.246, 1.30*z - s*0.29*x,
        0.34, 0.016, 0.018).rotation.y = a;
    }
    kit.cylinder(g, i % 2 ? honey : blue, 0.93*x, 0.49, 0.93*z, 0.09, 0.12, 0.02);
  }

  for (const s of SIDES) {
    // Reflected S-curves meet below the bills. Layer the wing quills on both faces.
    kit.ball(g, ice, s*0.62, 0.78, 0, 0.57, 0.285, 0.325, 14, 8).rotation.z = s*0.11;
    taper(kit, g, ice, [[s*0.49,0.74,0],[s*0.14,0.97,0],[s*0.17,1.18,0],
      [s*0.43,1.54,0],[s*0.43,1.78,0],[s*0.325,1.88,0],[s*0.20,1.85,0]],
    [0.23,0.16,0.093,0.071,0.077,0.099], 26);
    kit.ball(g, ice, s*0.23, 1.837, 0, 0.164, 0.121, 0.112, 10, 6).rotation.z = s*0.41;
    kit.rod(g, honey, [s*0.139,1.804,0], [s*0.008,1.676,0], 0.066, 0.014);
    for (const face of SIDES) {
      kit.ball(g, m.onyx, s*0.19, 1.864, face*0.104, 0.022);
      for (let i = 0; i < 6; i++) {
        const z = face * (0.156 + 0.029*i);
        taper(kit, g, ice, [[s*0.39,0.81,z],[s*(0.63+i*0.047),0.99-i*0.028,z],
          [s*(0.81+i*0.085),1.46-i*0.089,z*0.65]], [0.036,0.109,0.077,0.002], 8, 5, i+1);
      }
      // Short coverts overlap the long primaries. Each quill lifts clear of
      // the next at its tip to keep a scalloped silhouette from either side.
      for (let i=0;i<5;i++) {
        const z = face*(0.31+0.012*i);
        taper(kit,g,ice,[[s*0.38,0.755,z*0.76],[s*(0.52+i*0.045),0.905-i*0.021,z],
          [s*(0.71+i*0.083),1.218-i*0.081,z*0.84]],[0.023,0.069,0.048,0.003],8,5,i+2);
      }
      const x = s*0.94, z = face*0.86;
      kit.cylinder(g, m.brass, x, 0.51, z, 0.105, 0.135, 0.067);
      kit.cylinder(g, ice, x, 0.68, z, 0.067, 0.102, 0.31, 6);
      kit.cylinder(g, honey, x, 0.825, z, 0.08, 0.08, 0.028);
      kit.mesh(g, gem, ice, x, 0.924, z).scale.set(0.10, 0.141, 0.10);
    }
  }
  const arc = Array.from({ length: 23 }, (_, i) => {
    const a = i*Math.PI/22;
    return [1.278*Math.cos(a), 0.49 + 2.06*Math.sin(a), -0.46];
  });
  kit.tube(g, ice, path(arc), 0.067, 36, 6);
  for (let i = 2; i <= 20; i += 2) {
    const [x,y,z] = arc[i];
    kit.mesh(g, gem, ice, x, y, z).scale.set(0.09, 0.14, 0.09);
    kit.ball(g, blue, x, y, z, 0.028);
  }
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6;
    const tip = (r, offset = 0) => [r*Math.sin(a)+offset*Math.cos(a),
      2.56 + r*Math.cos(a)-offset*Math.sin(a), -0.46];
    kit.rod(g, ice, tip(0), tip(0.338), 0.042, 0.012, 5);
    for (const s of SIDES) kit.rod(g, ice, tip(0.155), tip(0.254,s*0.096), 0.023, 0.012, 4);
  }
  for (const s of SIDES) {
    const flourish = [[0.065,2.54],[0.255,2.685],[0.51,2.68],[0.682,2.515],
      [0.575,2.407],[0.448,2.49],[0.52,2.58],[0.564,2.52]];
    kit.tube(g,ice,path(flourish.map(([x,y])=>[s*x,y,-0.46])),0.026,26,5);
    kit.tube(g,ice,path([[s*0.42,2.69,-0.46],[s*0.73,2.61,-0.46],
      [s*0.87,2.32,-0.46],[s*0.746,2.187,-0.46]]),0.017,15,5);
    kit.mesh(g,gem,ice,s*0.56,2.314,-0.46).scale.set(0.05,0.11,0.05);
    kit.ball(g,blue,s*0.565,2.52,-0.46,0.023);
  }
  kit.mesh(g, gem, honey, 0, 2.56, -0.46).scale.set(0.093,0.127,0.084);
  kit.bake(g);
  return { blue, honey };
}

// One skin for all four legs. Each diagonal pair trots together, folding at the knee/hock.
function rigLegs(kit, legs, joints) {
  kit.bake(legs);
  const batch = legs.children[0];
  const geo = batch.geometry, pos = geo.attributes.position;
  const indices = [], weights = [];
  for (let i = 0; i < pos.count; i++) {
    const hip = (pos.getZ(i) > 0 ? 4 : 0) + (pos.getX(i) > -3.23 ? 2 : 0);
    const w = smooth(0.44, 0.58, pos.getY(i));
    indices.push(hip, hip + 1, 0, 0);
    weights.push(w, 1-w, 0, 0);
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  const skin = new THREE.SkinnedMesh(geo, batch.material);
  legs.remove(batch);
  legs.add(skin);
  const bones = [];
  for (const {x, z, knee} of joints) {
    const hip = new THREE.Bone(), joint = new THREE.Bone();
    hip.position.set(x, 0.935, z);
    joint.position.set(knee-x, 0.51-0.935, 0);
    skin.add(hip);
    hip.add(joint);
    bones.push(hip, joint);
  }
  skin.bind(new THREE.Skeleton(bones));
  skin.computeBoundingSphere();
  skin.boundingSphere.radius += 0.5;
  return (phase, stride) => {
    joints.forEach(({hind, z, x, knee, foot}, i) => {
      const beat = phase + ((z > 0) === hind ? 0 : Math.PI);
      const swing = Math.sin(beat) * stride;
      const lift = Math.max(0, -Math.cos(beat)) ** 2 * stride;
      const bend = (hind ? -0.61 : 0.81) * lift;
      const upper = 0.35*swing - 0.48*bend, lower = upper+bend;
      // Offset both rotated segments and the lowest edge of the tilted hoof.
      const reach = 0.425*Math.cos(upper) - (knee-x)*Math.sin(upper)
        + 0.51*Math.cos(lower) - (foot-knee)*Math.sin(lower);
      bones[2*i].rotation.z = upper;
      bones[2*i].position.y = reach + 0.114*Math.abs(Math.sin(lower)) + 0.15*lift;
      bones[2*i+1].rotation.z = bend;
    });
  };
}

// A flaxen chestnut at rest, one hind foot advanced.
function horse(kit, g, m) {
  const coat = kit.mat(0xb76c40), mane = kit.mat(0xffdfa3), boot = kit.mat(0x3b2521);
  const legs = kit.group(g), joints = [], ears = [];
  const poll = kit.group(g,-4.04,1.86,0);
  poll.name = 'Bridled head';
  const head = kit.group(poll,4.04,-1.86,0);
  const reins = kit.group(g);
  kit.ball(g, coat, -3.22, 1.08, 0, 0.83, 0.394, 0.362, 16, 10);
  kit.ball(g, coat, -2.72, 1.13, 0, 0.39, 0.412, 0.354, 12, 8);
  kit.ball(g, coat, -3.69, 1.116, 0, 0.365, 0.451, 0.345, 12, 8);
  taper(kit, g, coat, [[-3.57,1.16,0],[-3.76,1.50,0],[-3.90,1.80,0],[-4.07,1.86,0]],
    [0.34,0.29,0.203,0.146], 13, 12);
  kit.ball(head, coat, -4.133, 1.802, 0, 0.244, 0.217, 0.176, 12, 8);
  kit.rod(head, coat, [-4.16,1.82,0], [-4.457,1.50,0], 0.17, 0.111, 12);
  kit.ball(head, boot, -4.46, 1.504, 0, 0.145, 0.117, 0.133);
  kit.rod(head, mane, [-4.32,1.885,0], [-4.538,1.59,0], 0.042, 0.018);
  for (let i = 0; i < 5; i++) {
    const z = (i-2)*0.053;
    taper(kit, g, mane, [[-2.49,1.33,z],[-2.30,1.17,z],[-2.27,0.68,z*1.2],
      [-2.14+0.025*i,0.25+0.024*i,z*1.42]], [0.043,0.079,0.065,0.002], 10, 6);
    const x = -3.98+0.107*i, y = 2.0 - 0.027*i*i;
    taper(kit, g, mane, [[x-0.09,y-0.05,0],[x,y,0],[x+0.11,y-0.12,-0.132],
      [x+0.13,y-0.38,-0.241]], [0.046,0.109,0.085,0.003], 9, 6);
  }
  for (const s of SIDES) {
    const ear = kit.group(head,-4.04,1.94,s*0.096);
    kit.rod(ear,coat,[0,0,0],[-0.054,0.232,s*0.063],0.076,0.009);
    kit.rod(ear,boot,[-0.063,0.037,0],[-0.069,0.188,s*0.054],0.029,0.004);
    ears.push(ear);
    kit.ball(head, m.onyx, -4.24, 1.836, s*0.159, 0.037, 0.032, 0.02);
    kit.ball(head, mane, -4.251, 1.846, s*0.175, 0.01);
    kit.ball(head, m.onyx, -4.55, 1.526, s*0.096, 0.03, 0.021, 0.015);
    for (const hind of [false,true]) {
      const z = s*0.207, x = hind ? -2.73 : -3.73;
      const knee = x + (hind ? 0.152 : -0.021) + s*0.04;
      const foot = x + (hind ? -0.043 : -0.012) + s*(hind ? 0.16 : -0.058);
      const joint = [knee,0.51,z], ankle = [foot+0.053,0.186,z];
      kit.ball(legs, coat, x, 0.96, z, 0.204, 0.334, 0.149, 10, 7);
      kit.rod(legs, coat, [x,0.935,z], joint, 0.159, 0.078);
      kit.ball(legs, coat, ...joint, 0.092);
      kit.rod(legs, coat, joint, ankle, 0.071, 0.055);
      kit.ball(legs, mane, ...ankle, 0.079, 0.102, 0.076);
      kit.cylinder(legs, boot, foot, 0.061, z, 0.084, 0.114, 0.122);
      joints.push({x, z, knee, foot, hind});
    }
    const strap = [[-4.07,1.97,s*0.124],[-4.126,1.74,s*0.186],[-4.407,1.51,s*0.136]];
    kit.tube(head, boot, path(strap), 0.022, 8);
    kit.torus(head, m.gold, -4.403, 1.51, s*0.14, 0.055, 0.012, 10);
    kit.tube(reins, boot, path([strap[2],[-3.60,1.33,s*0.403],[-2.30,1.14,s*0.451],
      [-1.214,1.382,s*0.414]]), 0.014, 18, 4);
    kit.tube(g, m.wine, path([[-3.528,1.573,0],[-3.688,1.37,s*0.34],
      [-3.89,1.042,s*0.296],[-4.014,0.989,0]]), 0.064, 14);
    for (let i = 0; i < 4; i++) {
      const x = -3.73-i*0.072, y = 1.376-i*0.106, z = s*(0.397-0.012*i*i);
      kit.lathe(g,m.gold,x,y,z,[[0.018,-0.049],[0.05,-0.038],[0.039,-0.018],
        [0.034,0.018],[0.019,0.033],[0,0.034]],9);
      kit.ball(g,m.brass,x,y-0.05,z,0.017);
      kit.torus(g,m.brass,x,y+0.042,z,0.016,0.006,8,3);
    }
    kit.tube(g, m.brass, path([[-3.781,1.146,s*0.378],[-3.54,1.016,s*0.468],
      [-2.48,0.868,s*0.52],[-0.763,0.309,s*0.532]]), 0.034, 14);
    kit.ball(g, m.gold, -0.763,0.309,s*0.532,0.062);
  }
  kit.rod(head, boot, [-4.365,1.611,0], [-4.403,1.566,0], 0.155, 0.15, 12);
  return { trot: rigLegs(kit, legs, joints), poll, head, ears, reins };
}

// Flex the reins near the bit only.
function animateHorse({poll, ears, reins, trot}) {
  const pos = reins.children[0].geometry.attributes.position;
  const rest = pos.clone();
  pos.setUsage(THREE.DynamicDrawUsage);
  const point = new THREE.Vector3();
  return (t, phase, stride) => {
    trot(phase, stride);
    const exhale = TAU*(t-0.31)/2.73;
    poll.rotation.z = 0.047*Math.cos(exhale)+0.019*Math.sin(t*1.21)+0.04*stride*Math.sin(2*phase);
    for (let i=0; i<ears.length; i++) {
      const flick = smooth(0.943,1,Math.cos(exhale*0.5-0.48-i*0.19));
      ears[i].rotation.z = 0.046*Math.sin(t*2+i)-0.51*flick;
      ears[i].rotation.x = (i ? 1 : -1)*0.17*flick;
    }
    for (let i=0; i<pos.count; i++) {
      point.fromBufferAttribute(rest,i);
      const weight = smooth(3.60,4.36,-point.x);
      if (!weight) continue;
      point.sub(poll.position).applyQuaternion(poll.quaternion).add(poll.position);
      pos.setXYZ(i,THREE.MathUtils.lerp(rest.getX(i),point.x,weight),
        THREE.MathUtils.lerp(rest.getY(i),point.y,weight),point.z);
    }
    pos.needsUpdate = true;
  };
}

// Both nostrils share a batch. The muzzle stays with the horse when the seat rocks.
function winterBreath(head) {
  const source = [], phases = [];
  for (const s of SIDES) for (let i=0;i<10;i++) {
    source.push(-4.55,1.526,s*0.096);
    phases.push(i*0.078,s);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(source,3));
  geo.setAttribute('aPuff',new THREE.Float32BufferAttribute(phases,2));
  geo.computeBoundingSphere();
  geo.boundingSphere.radius += 1.5;
  const uniforms = { uTime:{value:0}, uPixel:{value:0.001} };
  const vapor = new THREE.Points(geo,new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false,
    vertexShader: /* glsl */`
      attribute vec2 aPuff;
      uniform float uTime,uPixel;
      varying float vAlpha;
      void main(){
        float age = mod(uTime-aPuff.x+0.16,2.73);
        float u = clamp(age/1.49,0.0,1.0);
        float curl = aPuff.y*0.53+aPuff.x*3.5+6.0*u;
        vec3 p = position + vec3(-u*(0.99-0.28*u),u*(0.56*u-0.29+0.08*sin(curl)),
                                  u*(0.11*aPuff.y+0.09*cos(curl)));
        vAlpha = 0.18*smoothstep(0.0,0.1,u)*(1.0-smoothstep(0.25,1.0,u));
        vec4 mv = modelViewMatrix*vec4(p,1.0);
        gl_PointSize = clamp((0.072+0.43*u)/max(0.00001,-mv.z*uPixel),1.0,132.0);
        gl_Position = vAlpha<0.001 ? vec4(2.0,2.0,2.0,1.0) : projectionMatrix*mv;
      }`,
    fragmentShader: /* glsl */`
      varying float vAlpha;
      void main(){
        vec2 p = gl_PointCoord*2.0-1.0;
        float d = dot(p,p);
        float mist = exp(-3.8*d)*(1.0-smoothstep(0.45,1.0,d));
        gl_FragColor = vec4(vec3(0.82,0.81,0.79),clamp(mist*vAlpha,0.0,1.0));
      }`,
  }));
  head.add(vapor);
  return uniforms;
}

function runners(kit, g, m) {
  for (const s of SIDES) {
    const z = 0.53*s;
    kit.box(g, m.brass, 0, 0.046, z, 2.4, 0.092, 0.104);
    kit.box(g, m.gold, 0, 0.082, z, 2.4, 0.026, 0.11);
    for (const d of SIDES) {
      const curl = [[1.19,0.05],[1.43,0.109],[1.66,0.314],[1.627,0.502],
        [1.48,0.551],[1.396,0.444],[1.462,0.388]];
      const p = curl.map(([x,y]) => [d*x,y*(d<0 ? 1.28 : 1),z]);
      kit.tube(g, m.gold, path(p), 0.05, 20, 7);
      kit.ball(g, m.gold, ...p.at(-1), 0.071);
      kit.tube(g, m.brass, path([[d*1.2,0.092,z],[d*0.842,0.21,z],
        [d*0.698,0.47,z],[d*0.56,0.55,z]]), 0.051, 12);
      kit.tube(g, m.gold, path([[d*0.88,0.202,z],[d*0.645,0.13,z],
        [d*0.466,0.244,z],[d*0.525,0.338,z],[d*0.587,0.302,z]]), 0.024, 12);
    }
    kit.bar(g, m.brass, [s*0.704,0.418,-0.565], [s*0.704,0.418,0.565], 0.094);
  }
}

function tartan() {
  const data = new Uint8Array(64*64*4);
  const stripe = i => i === 6 || i === 42 ? [250,197,108] : i < 12 || i > 56 ? [22,51,46] :
    i < 16 || (i > 34 && i < 39) ? [42,17,30] : [164,26,43];
  for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
    const thread = stripe((i+j)%4 < 2 ? i : j);
    data.set([...thread,255], (j*64+i)*4);
  }
  const map = new THREE.DataTexture(data, 64, 64);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 4);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.96 });
}

function coach(kit, body, m) {
  const glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1,1.08,0.35) });
  const wool = tartan();
  const padded = (mat,x,y,z,w,h,d,r) =>
    kit.mesh(body, new RoundedBoxGeometry(w,h,d,2,r), mat, x,y,z);
  padded(m.green, 0,0.577,0,2.246,0.235,1.35,0.107);
  padded(m.gold, 0,0.55,0,2.28,0.061,1.368,0.03);
  padded(m.green, 1.119,1.126,0,0.148,1.11,1.37,0.069).rotation.z = -0.248;
  padded(m.green, -1.116,1.021,0,0.134,0.948,1.34,0.062).rotation.z = 0.253;
  padded(m.wine, 0.56,0.889,0,0.817,0.393,1.238,0.126);
  for (const s of SIDES) {
    padded(m.velvet,0.505,1.069,s*0.297,0.682,0.092,0.572,0.043);
    kit.tube(body,m.wine,path([[0.31,1.085,s*0.574],[0.194,1.085,s*0.56],
      [0.165,1.085,s*0.471],[0.165,1.085,s*0.057],[0.201,1.085,s*0.016]]),0.009,16,4);
  }
  padded(m.wine, 0.95,1.281,0,0.184,0.769,1.211,0.09).rotation.z = -0.248;
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    const y = 1.121+j*0.194, z = (i-2)*0.211 + (j%2)*0.075;
    const x = 0.866+(y-1.28)*0.25;
    kit.ball(body, m.velvet, x,y,z,0.071,0.124,0.139);
    kit.ball(body, m.gold, x-0.043,y+0.085,z-0.082,0.018);
  }
  for (let i = 0; i < 2; i++) {
    padded(wool, 0.435+i*0.019,1.15+i*0.068,0.263,0.482,0.072,0.536,0.033).rotation.y = i*0.064;
  }
  for (let i = 0; i < 16; i++) kit.rod(body, m.gold, [0.199,1.158,i*0.031],
    [0.17,1.089,i*0.031],0.006);
  wrappedGift(kit, body, -0.63,0.694,0.25,0.541,0.621,0.487,m.red,m.gold);
  wrappedGift(kit, body, -0.468,0.694,-0.275,0.617,0.46,0.493,m.ivory,m.red);

  // Two parcels on the bare cushion and a third on the folded tartan.
  for (const [x,y,z,w,h,d] of [[0.43,1.115,-0.39,0.39,0.38,0.273],
    [0.49,1.115,-0.096,0.274,0.241,0.204],[0.436,1.254,0.268,0.345,0.285,0.33]]) {
    wrappedGift(kit,body,x,y,z,w,h,d,m.velvet,m.gold);
    kit.torus(body,m.gold,x,y+h+0.013,z,0.041,0.008,10,4).rotation.x = Math.PI/2;
  }

  // Wall sconce on the inner rail, clear of the parcel ribbons.
  kit.tube(body,m.brass,path([[-0.143,1.022,-0.655],[-0.143,1.115,-0.508],
    [-0.143,1.268,-0.484]]),0.018,9);
  kit.lathe(body,m.gold,-0.143,1.25,-0.484,[[0,0],[0.084,0.025],[0.076,0.045],[0,0.045]],10);
  kit.ball(body,glass,-0.143,1.37,-0.484,0.061,0.098,0.061);
  kit.cylinder(body,m.gold,-0.143,1.464,-0.484,0.031,0.077,0.037,10);
  const outline = new THREE.Shape();
  outline.moveTo(-0.96,0.557);
  outline.lineTo(-1.274,1.506);
  outline.bezierCurveTo(-0.82,1.491,-0.85,1.075,-0.32,1.075);
  outline.bezierCurveTo(0.561,1.075,0.562,1.714,1.31,1.714);
  outline.lineTo(1.029,0.557);
  outline.closePath();
  const panel = new THREE.ExtrudeGeometry(outline, {
    depth: 0.065, bevelThickness: 0.018, bevelSize: 0.016, bevelSegments: 2, curveSegments: 12,
  });
  for (const s of SIDES) {
    kit.mesh(body, panel, m.green, 0,0,s*0.665-0.0325);
    const edge = outline.getPoints(14).map(p => new THREE.Vector3(p.x,p.y,s*0.698));
    kit.tube(body, m.gold, new THREE.CatmullRomCurve3(edge.slice(0,-1),true), 0.025, 84);
    const z = s*0.722;
    for (const d of SIDES) {
      const scroll = [[0.24,0.724],[0.581,0.671],[0.833,0.818],[0.837,1.014],
        [0.693,1.08],[0.582,0.975],[0.671,0.899],[0.704,0.96]];
      kit.tube(body, m.gold, path(scroll.map(([x,y]) => [x*d,y,z])),0.016,24);
      const vine = [[0.29,0.765],[0.41,0.842],[0.519,0.812],[0.53,0.732],[0.465,0.736],[0.478,0.768]];
      kit.tube(body,m.gold,path(vine.map(([x,y])=>[x*d,y,z])),0.01,16,4);
      for (let j=0;j<3;j++) {
        kit.ball(body,m.gold,d*(0.84+0.04*j),0.913+0.055*j,z,0.022,0.073,0.011).rotation.z = -d*(1.08-j*0.29);
      }
      kit.box(body, m.brass, d*0.32,0.832,z,0.019,0.46,0.022);
    }
    kit.ball(body, m.gold, 0.257,1.012,z,0.048,0.022,0.03);
    kit.torus(body, m.pine, 0,0.856,z,0.185,0.04);
    for (let i = 0; i < 20; i++) {
      const a = TAU*i/20, x = Math.sin(a)*0.186, y = 0.856+Math.cos(a)*0.186;
      kit.ball(body, i%2 ? m.pine : m.leaf, x,y,z+s*0.028,0.041,0.088,0.024).rotation.z = 0.89-a;
      if (i%3 === 0) kit.ball(body, m.red, x,y,z+s*0.054,0.025);
    }
    // The bow's relief faces +Z. Bake a half-turn for the opposite door.
    const bow = new THREE.Group();
    ribbonBow(kit, bow, 0,1.048,0.801,0.25,m.gold,m.red);
    for (const part of [...bow.children]) {
      if (s < 0) { part.rotateY(Math.PI); part.position.z *= -1; }
      body.add(part);
    }
    const x = -1.03, lz = 0.767*s;
    kit.rod(body, m.brass, [x,1.265,s*0.662], [x,1.499,lz],0.041);
    kit.cylinder(body, glass, x,1.639,lz,0.134,0.095,0.264,6);
    kit.cylinder(body, m.gold, x,1.484,lz,0.112,0.077,0.056,6);
    kit.cylinder(body, m.brass, x,1.842,lz,0.042,0.178,0.141,6);
    kit.ball(body, m.gold, x,1.941,lz,0.039);
    for (let i = 0; i < 6; i++) {
      const dx = Math.sin(i*TAU/6), dz = Math.cos(i*TAU/6);
      kit.rod(body, m.gold, [x+dx*0.098,1.503,lz+dz*0.098],
        [x+dx*0.14,1.784,lz+dz*0.14],0.011,0.011,4);
    }
  }
  kit.bake(body);
  return glass;
}

// Local warm bounce in the lacquer, wool and harness without adding lights to the whole village.
function lampBounce(east, gain) {
  const finishes = new Map();
  east.traverse(mesh => {
    if (!mesh.isMesh || !mesh.material.isMeshStandardMaterial) return;
    // The model kit shares the original finishes with the west terrace.
    if (!finishes.has(mesh.material)) {
      const lit = mesh.material.clone();
      lit.onBeforeCompile = shader => {
        shader.uniforms.uCoachLight = gain;
        shader.vertexShader = 'varying vec3 vCoach;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\n vCoach = position;');
        shader.fragmentShader = 'varying vec3 vCoach; uniform float uCoachLight;\n' +
          shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */`
            #include <emissivemap_fragment>
            vec3 deltaLamp = vec3(vCoach.xy, abs(vCoach.z)) - vec3(-1.03,1.639,0.767);
            float fill = 0.056 + 0.38/(1.0 + 1.9*dot(deltaLamp,deltaLamp));
            vec3 reading = vCoach - vec3(-0.143,1.37,-0.484);
            fill += 0.27/(1.0+5.0*dot(reading,reading));
            totalEmissiveRadiance += diffuseColor.rgb*vec3(1.0,0.69,0.43)*fill*uCoachLight;
          `).replace('#include <opaque_fragment>', /* glsl */`
            outgoingLight = clamp(outgoingLight,0.0,2.3);
            #include <opaque_fragment>
          `);
      };
      finishes.set(mesh.material,lit);
    }
    mesh.material = finishes.get(mesh.material);
  });
}

// One point batch per location for fixed glints, soft haloes and a time-seekable burst.
function sparkles(g, frost, age) {
  const rnd = mulberry32(frost ? 1718 : 1841);
  const vertices = [], params = [];
  function point(x,y,z,size,kind) {
    vertices.push(x,y,z);
    params.push(size,kind,rnd(),rnd());
  }
  for (const s of SIDES) {
    if (frost) {
      point(0.86*s,0.54,0,0.89,0);
      point(0.25*s,1.869,0,0.11,1);
      point(0.53*s,2.579,-0.435,0.135,1);
      for (let i=0;i<6;i++) point(s*(0.81+i*0.085),1.46-i*0.089,0.105+i*0.019,0.095,1);
      for (let i = 0; i < 18; i++) point(s*(0.32+rnd()*0.70),0.69+rnd()*0.36,
        (rnd()-0.5)*0.47,0.056+rnd()*0.069,1);
    } else point(-1.03,1.639,s*0.767,0.971,0);
    for (let i = 0; i < 48; i++) {
      const a = rnd()*TAU;
      if (frost) point(1.17*Math.cos(a),0.543+rnd()*0.58,0.85*Math.sin(a),0.056+0.105*rnd(),2);
      else point(-1.03,1.639,s*0.767,0.058+0.10*rnd(),2);
    }
  }
  if (frost) point(0,2.56,-0.46,0.53,0);
  else point(-0.143,1.37,-0.484,0.43,0);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('aSpec', new THREE.Float32BufferAttribute(params,4));
  geo.computeBoundingSphere();
  geo.boundingSphere.radius += 2.7;
  const uniforms = {
    uAge: age, uFrost: { value: frost ? 1 : 0 }, uPixel: { value: 0.001 },
    uTime: { value: 0 }, uGain: { value: 1 },
  };
  const particles = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 aSpec;
      uniform float uAge, uFrost, uPixel, uTime, uGain;
      varying vec3 vLight;
      varying float vHalo;
      void main() {
        vec3 p = position;
        float phase = 6.283185*aSpec.z;
        float flash = 0.5 + 0.5*sin(phase+uTime*(2.3+aSpec.w));
        float gain = uGain;
        vHalo = 1.0 - step(0.5,aSpec.y);
        if (aSpec.y > 1.5) {
          float u = clamp((uAge - 0.82*aSpec.z)/(0.96+0.68*aSpec.w),0.0,1.0);
          float drift = mix(0.31+0.53*aSpec.w,0.17,uFrost);
          p.xz += drift*u*vec2(cos(phase*7.0+u),sin(phase*7.0+u));
          p.y += mix(1.42*u - 2.93*u*u, (1.37+0.91*aSpec.w)*u, uFrost);
          gain *= smoothstep(0.0,0.13,u)*(1.0-smoothstep(0.55,1.0,u))*(0.64+flash);
        } else if (vHalo < 0.5) {
          float f = flash*flash;
          gain *= f*f*f*f;
        } else gain *= 0.58+0.09*flash;
        vec3 spectrum = mix(vec3(0.52,0.82,1.0),vec3(0.94,0.74,1.0),aSpec.w);
        spectrum = mix(spectrum,0.78+0.22*cos(phase+uTime*1.8+vec3(0.0,2.1,4.2)),0.52*(1.0-vHalo));
        vLight = gain * mix(vec3(1.0,0.49,0.14),spectrum,uFrost);
        vec4 mv = modelViewMatrix*vec4(p,1.0);
        mv.z += vHalo*0.165;
        gl_Position = gain < 0.001 ? vec4(2.0,2.0,2.0,1.0) : projectionMatrix*mv;
        gl_PointSize = clamp(aSpec.x/max(0.0001,-mv.z*uPixel),2.5,128.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vLight;
      varying float vHalo;
      void main() {
        vec2 p = abs(gl_PointCoord*2.0-1.0);
        float r2 = dot(p,p);
        float star = exp(-16.0*(p.x*p.y*7.0 + 0.16*r2));
        float halo = exp(-5.6*r2)*(1.0-smoothstep(0.56,1.0,r2));
        vec3 color = vLight*mix(star+halo*0.58,halo*0.48,vHalo);
        gl_FragColor = vec4(clamp(color,0.0,1.85),1.0);
      }`,
  }));
  particles.renderOrder = 4;
  g.add(particles);
  return (t,pixel,gain) => {
    uniforms.uTime.value = t;
    uniforms.uPixel.value = pixel;
    uniforms.uGain.value = gain;
  };
}

const BERTH_YAW = 1.21;
const PROCESSION_SECONDS = 18;

function procession(east, hitch) {
  const curve = new THREE.CatmullRomCurve3([
    [16,11.7], [13.8,14.6], [10,17.35], [5,18.7], [0,18.05],
    [-3.2,19.62], [-5.15,19.28], [-6.05,17.8], [-5.5,16.4], [-3.9,15.9],
    [0,15.95], [5.85,16.5], [9.5,16.5], [12.7,14.85], [13.48,12],
    [13.67,10.05], [14.94,9.15], [16.32,10],
  ].map(([x,z]) => new THREE.Vector3(x,0,z)), true);
  curve.arcLengthDivisions = 2048;
  const length = curve.getLength();
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  function heading(from, to) {
    curve.getPointAt((from+length)%length/length, a);
    curve.getPointAt((to+length)%length/length, b);
    return Math.atan2(b.z-a.z, a.x-b.x);
  }
  const angle = x => Math.atan2(Math.sin(x), Math.cos(x));
  function pose(distance) {
    curve.getPointAt(distance/length, east.position);
    // Smooth the runners over their wheelbase. The team steers into the next bend first.
    const yaw = heading(distance-1.3, distance+1.3);
    const lead = heading(distance+0.6, distance+3.85);
    const steer = smooth(0,2.7,Math.min(distance,length-distance));
    east.rotation.y = BERTH_YAW + steer*angle(yaw-BERTH_YAW);
    hitch.rotation.y = steer*clamp(angle(lead-yaw),-1.07,1.07);
  }

  // Integrate travel time and actual horse travel at equal arc intervals. This also
  // keeps hoof phase deterministic when the director advances by several frames.
  const times = [0], tracks = [0,0], last = new THREE.Vector3();
  let salute = 0, hooves = 0;
  for (let i = 0; i <= 360; i++) {
    const distance = length*i/360;
    pose(distance);
    const yaw = east.rotation.y, lead = yaw + hitch.rotation.y;
    a.set(-Math.cos(yaw)-2.22*Math.cos(lead),0,Math.sin(yaw)+2.22*Math.sin(lead)).add(east.position);
    if (i) {
      const step = a.distanceTo(last);
      hooves += step;
      const front = distance < length*0.42 ? 1-smooth(0,3.2,Math.abs(east.position.x)) : 0;
      times.push(times[i-1] + (0.55*length/360 + 0.45*step)*(1+1.65*front));
      tracks.push(distance,hooves);
      if (!salute && east.position.x <= 0) salute = times[i];
    }
    last.copy(a);
  }
  pose(0);
  const travel = new THREE.LinearInterpolant(times, tracks, 2, new Float64Array(2));
  function advance(age) {
    // One second of acceleration/deceleration at each end.
    const t = clamp(age,0,PROCESSION_SECONDS);
    const remaining = PROCESSION_SECONDS-t;
    const clock = t < 1 ? t*t/2 : remaining < 1 ? 17-remaining*remaining/2 : t-0.5;
    const [distance, hoofDistance] = travel.evaluate(clock/17*times.at(-1));
    pose(distance);
    return hoofDistance*TAU/2.25;
  }
  return { curve, advance, salute: 0.5+17*salute/times.at(-1) };
}

// Two feathered contact patches share one draw. Their centres follow the runners and shaft.
function movingShadow(east, hitch) {
  const shadow = new THREE.InstancedMesh(new THREE.PlaneGeometry(2,2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 xy;
      void main() {
        xy = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 xy;
      void main() {
        float falloff = 1.0-smoothstep(0.04,1.0,dot(xy,xy));
        gl_FragColor = vec4(0.016,0.018,0.036,0.38*falloff);
      }`,
  }), 2);
  shadow.renderOrder = 1;
  shadow.frustumCulled = false;
  const foot = new THREE.Object3D();
  foot.rotation.x = -Math.PI/2;
  foot.position.y = -0.006;
  foot.scale.set(1.98,1.12,1);
  foot.updateMatrix();
  shadow.setMatrixAt(0,foot.matrix);
  foot.position.x = -2.22;
  foot.scale.set(1.46,0.65,1);
  foot.updateMatrix();
  east.add(shadow);
  const matrix = new THREE.Matrix4();
  return () => {
    hitch.updateMatrix();
    shadow.setMatrixAt(1,matrix.multiplyMatrices(hitch.matrix,foot.matrix));
    shadow.instanceMatrix.needsUpdate = true;
  };
}

// Separate low-poly silhouettes for the reflected scene. One vertex-colour batch per rigid part.
function reflections(kit, west, east) {
  const copies = [west,east].map(site => {
    const root = new THREE.Group();
    root.position.copy(site.position);
    root.rotation.copy(site.rotation);
    return root;
  });
  const [ice, sleigh] = copies;
  const hitch = kit.group(sleigh,-1);
  const horse = kit.group(hitch,1);
  const coach = kit.group(sleigh);
  const dark = kit.mat(0x192436), silver = kit.mat(0x86bbce), umber = kit.mat(0x613625);
  const lamp = kit.mat(0xffb552);
  kit.cylinder(ice,dark,0,0.236,0,1.47,1.55,0.472);
  kit.tube(ice,silver,path([[-1.28,0.47,-0.46],[-0.92,1.94,-0.46],[0,2.56,-0.46],
    [0.92,1.94,-0.46],[1.28,0.47,-0.46]]),0.067,16,4);
  kit.ball(horse,umber,-3.22,1.1,0,0.88,0.395,0.341);
  kit.rod(horse,umber,[-3.71,1.17,0],[-4.079,1.89,0],0.292,0.16);
  kit.rod(horse,umber,[-4.07,1.87,0],[-4.48,1.49,0],0.178,0.116);
  kit.box(coach,dark,0,0.814,0,2.28,0.67,1.32);
  kit.box(coach,kit.mat(0x621233),1.019,1.36,0,0.313,0.531,1.32);
  for (const s of SIDES) {
    kit.ball(ice,silver,s*0.63,0.826,0,0.592,0.345,0.324);
    kit.tube(ice,silver,path([[s*0.34,0.772,0],[s*0.123,1.093,0],[s*0.44,1.69,0],
      [s*0.29,1.87,0],[s*0.061,1.721,0]]),0.093,12,4);
    for (const x of [-3.72,-2.72]) kit.cylinder(horse,dark,x,0.49,s*0.205,0.119,0.067,0.98,5);
    kit.box(coach,umber,0,0.092,s*0.53,2.76,0.133,0.09);
    kit.cylinder(coach,lamp,-1.03,1.639,s*0.767,0.139,0.11,0.271,6);
  }
  kit.bake(ice);
  kit.bake(horse);
  kit.bake(coach);
  for (const root of [ice,horse,coach]) {
    const mesh = root.children.find(o => o.isMesh);
    mesh.material = new THREE.MeshBasicMaterial({ vertexColors: true });
  }
  return { copies, coach, hitch, iceTint: ice.children[0].material.color,
    coachTint: coach.children[0].material.color };
}

export function buildPlazaArt(scene) {
  const kit = createModelKit();
  const group = kit.group(scene);
  group.name = 'South terrace • Winter court';
  // Beyond the two benches. Allow a 1.55 m disk west and a rotated
  // [-4.8, 1.85] × [-1.05, 1.05] m envelope east, including the horse.
  const west = kit.group(group,-12.35,0,16.65,2.505);
  const east = kit.group(group,16,0,11.7,BERTH_YAW);
  west.name = 'Coeur de glace';
  east.name = 'Alpine sleigh';
  const m = {
    brass: kit.mat(0xb27937,'metal'), gold: kit.mat(0xffcc68,'metal'),
    onyx: kit.mat(0x120d17), green: kit.mat(0x08604b,'paint'), wine: kit.mat(0x70132e),
    velvet: kit.mat(0x8e1637),
    red: kit.mat(0xd4282c,'paint'), ivory: kit.mat(0xffe7bd,'paint'),
    pine: kit.mat(0x06402c), leaf: kit.mat(0x21814c),
  };
  const frost = { value: 4 }, bells = { value: 4 };
  const iceTime = { value: 0 };
  const { blue, honey } = pavilion(kit, west, m, frost, iceTime);
  const hitch = kit.group(east,-1);
  hitch.name = 'Steering shaft';
  const rig = horse(kit, kit.group(hitch,1), m);
  const route = procession(east,hitch);
  runners(kit, east, m);
  const breath = winterBreath(rig.head);
  kit.bake(east);
  const nod = animateHorse(rig);
  const body = kit.group(east);
  body.name = 'Sprung coach body';
  const glass = coach(kit, body, m);
  const bounce = { value: 1 };
  lampBounce(east, bounce);
  const iceDust = sparkles(west,true,frost), jingle = sparkles(body,false,bells);
  const refl = reflections(kit,west,east);
  let now = 0, iceStart = -10, bellStart = -10, departure = -Infinity;
  function triggerIceArt(t = now) { iceStart = t; }
  function triggerCarriage(t = now) {
    if (!Number.isFinite(t)) t = now;
    if (t < departure || t-departure >= PROCESSION_SECONDS) departure = t;
    bellStart = t;
  }
  const iceSculpture = { g: west, pos: west.position.clone().setY(1.32), trigger: triggerIceArt };
  const carriage = { g: east, pos: east.position.clone().setY(1.12), trigger: triggerCarriage,
    curve: route.curve, moving: false, bellGain: 0, chimeAt: -Infinity };
  const pickables = [];
  kit.pick(west,'iceArt',iceSculpture,pickables);
  kit.pick(east,'carriage',carriage,pickables);
  const shadow = movingShadow(east,hitch);
  shadow();
  const pools = [
    { pos: west.position.toArray(), k: 0.31, col: [0.42,0.78,1], always: true },
    { pos: east.localToWorld(new THREE.Vector3(-1.03,0,0)).toArray(),
      k: 0.27, col: [1,0.52,0.18], always: true },
  ];
  const contactStatic = [{ type:'ellipse', x:west.position.x, z:west.position.z, rx:1.48, rz:1.48,
    yaw:west.rotation.y, strength:0.66, softness:0.37, height:0, visible:true }];
  const lamp = new THREE.Vector3();

  function update(t, dt, S, pixel = 0.001, cur) {
    now = t;
    iceTime.value = t;
    const age = t-departure;
    const moving = age >= 0 && age < PROCESSION_SECONDS;
    const phase = moving || carriage.moving ? route.advance(age) : 0;
    const stride = smooth(0,0.85,age)*(1-smooth(PROCESSION_SECONDS-0.85,PROCESSION_SECONDS,age));
    carriage.moving = moving;
    east.updateWorldMatrix(true,false);
    carriage.pos.setFromMatrixPosition(east.matrixWorld).y += 1.12;
    lamp.set(-1.03,0,0).applyMatrix4(east.matrixWorld).toArray(pools[1].pos);
    shadow();
    nod(t,phase,stride);
    breath.uTime.value = t;
    breath.uPixel.value = pixel;
    frost.value = clamp(t-iceStart,-4,4);
    const saluteAge = age-route.salute;
    carriage.chimeAt = saluteAge >= 0 ? Math.max(bellStart,departure+route.salute) : bellStart;
    bells.value = clamp(t-carriage.chimeAt,-4,4);
    const night = 0.62 + 0.38*smooth(I.village,I.village+1.5,S?.intro ?? 8);
    const pulse = Math.sin(Math.PI*clamp(frost.value/2.32));
    const u = clamp(bells.value/2.42);
    const flare = smooth(0,0.08,u)*(1-smooth(0.12,0.91,u));
    const sway = Math.sin(Math.PI*u)*(1-u);
    carriage.bellGain = moving ? (0.32+0.68*flare)*(1-smooth(17.5,18,age)) : 0;
    body.rotation.z = 0.061*sway*Math.sin(TAU*2.5*u) + 0.009*stride*Math.sin(phase);
    body.position.y = 0.047*sway*Math.sin(TAU*3*u) + 0.012*stride*Math.sin(2*phase);
    blue.color.setRGB(0.43,1.08,1.42).multiplyScalar(night+0.30*pulse);
    honey.color.setRGB(1.45,0.94,0.48).multiplyScalar(night+0.27*pulse);
    const warmth = night*(cur?.windowGain ?? 1);
    bounce.value = warmth+0.62*flare;
    glass.color.setRGB(2.1,1.08,0.35).multiplyScalar(clamp(warmth+0.31*flare,0,1.09));
    pools[0].k = 0.31+0.19*pulse;
    pools[1].k = 0.27+0.27*flare;
    iceDust(t,pixel,night+0.53*pulse);
    jingle(t,pixel,warmth+1.12*flare);
    updateReflection();
  }

  function updateReflection() {
    east.matrixWorld.decompose(refl.copies[1].position,refl.copies[1].quaternion,refl.copies[1].scale);
    refl.hitch.rotation.copy(hitch.rotation);
    refl.coach.position.copy(body.position);
    refl.coach.rotation.copy(body.rotation);
    refl.iceTint.setScalar(0.47*blue.color.g);
    refl.coachTint.setScalar(0.69*glass.color.g);
  }
  return {
    group, iceSculpture, carriage, pickables, pools, contactStatic,
    reflectionProxies: refl.copies, triggerIceArt, triggerCarriage, update, updateReflection,
  };
}
