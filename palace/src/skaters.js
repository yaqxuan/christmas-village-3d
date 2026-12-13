import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, mix, mulberry32, smooth } from './util.js';

const TAU = 2 * Math.PI, SHOW = 2.8, ICE = 0.01;
const V = THREE.Vector3;
const ivory = 0xffefda, gold = 0xffbf54, silver = 0xcceaff, ink = 0x23172a;
const down = new V(0, -1, 0);

// The outer oval bends around the railway and turns inside the gap between
// the west stags and the snowman's lantern. Arc length keeps the turns fluid.
function makeLane(outer) {
  const points = [];
  for (let i = 0; i < 64; i++) {
    const u = TAU * i / 64;
    const a = outer ? -0.115 + 0.505 * Math.sin(u) : 0.54 - u;
    const r = outer ? 9.335 + 0.58 * Math.tanh(3.9 * Math.cos(u))
      : 6.015 + .118 * Math.tanh(3*Math.cos(a));
    points.push(new V(r * Math.sin(a), 0, r * Math.cos(a)));
  }
  const lane = new THREE.CatmullRomCurve3(points, true);
  lane.arcLengthDivisions = 512;
  return lane;
}

// One palette-driven surface per doll. Finish runs from velvet through
// glazed china to polished metal. The lantern panes carry their own light.
function porcelain() {
  return new THREE.ShaderMaterial({
    vertexColors: true,
    uniforms: { uLamp: { value: new V() }, uTime: { value: 0 } },
    vertexShader: /* glsl */`
      #include <skinning_pars_vertex>
      attribute float finish;
      varying vec3 vN, vP, vColorBody;
      varying float vFinish;
      void main() {
        vec3 transformed = position;
        vec3 objectNormal = normal;
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        vec4 p = modelMatrix * vec4(transformed, 1.);
        vN = mat3(modelMatrix) * objectNormal;
        vP = p.xyz;
        vColorBody = color;
        vFinish = finish;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uLamp;
      uniform float uTime;
      varying vec3 vN, vP, vColorBody;
      varying float vFinish;
      vec3 unitVec(vec3 v) {
        float l2 = dot(v, v);
        return l2 > 1e-8 ? v * inversesqrt(l2) : vec3(0.0, 1.0, 0.0);
      }
      void main() {
        vec3 n = unitVec(vN), eye = unitVec(cameraPosition - vP);
        vec3 lamp = uLamp - vP;
        vec3 key = unitVec(vec3(-.48, .64, .6));
        float rim = clamp(1.0 - clamp(dot(n, eye), 0.0, 1.0), 0.0, 1.0);
        float shine = clamp(vFinish, 0.0, 1.0);
        float ndh = clamp(dot(n, unitVec(key + eye)), 0.0, 1.0);
        float glint = pow(ndh, mix(10.0, 64.0, shine));
        float local = (0.24 + 0.76 * clamp(dot(n, unitVec(lamp)), 0.0, 1.0)) / (0.18 + dot(lamp, lamp) * 7.0);
        vec3 lighting = vec3(0.21, 0.24, 0.37) + vec3(0.67, 0.58, 0.49) * clamp(dot(n, key), 0.0, 1.0)
                      + vec3(1.0, 0.48, 0.14) * min(local, 2.15);
        float nap = (1.0 - smoothstep(0.05, 0.26, shine)) * smoothstep(0.12, 0.35, abs(vColorBody.r-vColorBody.b));
        vec3 rimVelvet = mix(vec3(0.25,0.39,0.61)*(0.27+shine), vec3(0.15,0.085,0.058)+vColorBody*0.19, nap);
        vec3 c = vColorBody * lighting + rimVelvet * rim * rim;
        c += mix(vec3(1.0), vColorBody, shine * shine) * glint * (0.025 + shine * shine * 1.45);
        if (vFinish > 1.1 && vFinish < 1.5) {
          float flash = smoothstep(0.88,1.0,sin(3.7*uTime+vP.x*15.0+vP.z*9.0));
          c += vec3(1.0,0.84,0.51)*(0.24+flash*0.94);
        }
        if (vFinish > 1.5) {
          float flame = exp(-340.0 * lamp.y * lamp.y) * (1.0 - 0.8 * rim);
          c = mix(vec3(1.18, 0.34, 0.06), vec3(2.18, 1.49, 0.63), clamp(flame, 0.0, 1.0));
        }
        c = clamp(c, 0.0, 2.5);
        gl_FragColor = vec4(min(c, vec3(2.3)), 1.0);
      }`,
  });
}

function makeDoll(outer) {
  const coat = outer ? 0xb51238 : 0x164ca5, shade = outer ? 0x600d31 : 0x12234f;
  const silk = outer ? 0xff4561 : 0x50cce3, hair = outer ? 0x50202a : 0x803d21;
  const bones = [], parts = [], silhouettes = [];
  const root = new THREE.Group();
  root.name = outer ? 'Cranberry • plaza waltz' : 'Sapphire • lantern glide';
  function joint(parent, x = 0, y = 0, z = 0) {
    const b = new THREE.Bone();
    b.position.set(x, y, z);
    parent.add(b);
    bones.push(b);
    return b;
  }
  // Shapes are authored in joint-local coordinates, hence identity bind poses.
  function part(b, geometry, tint, finish = 0) {
    const n = geometry.attributes.position.count, id = bones.indexOf(b);
    const colors = new Float32Array(3 * n), indices = new Uint16Array(4 * n);
    const weights = new Float32Array(4 * n), c = new THREE.Color(tint);
    for (let i = 0; i < n; i++) {
      c.toArray(colors, 3 * i);
      indices[4 * i] = id;
      weights[4 * i] = 1;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('finish', new THREE.BufferAttribute(new Float32Array(n).fill(finish), 1));
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    parts.push(geometry);
    return geometry;
  }
  function oval(b, c, x, y, z, w, h, d, f = 0, seg = 10) {
    return part(b, new THREE.SphereGeometry(1, seg, Math.max(5, Math.floor(seg * .66)))
      .scale(w, h, d).translate(x, y, z), c, f);
  }
  function profile(b, c, rows, depth = 1, f = 0, seg = 18) {
    return part(b, new THREE.LatheGeometry(rows.map(([r, y]) => new THREE.Vector2(r, y)), seg)
      .scale(1, 1, depth), c, f);
  }
  function tube(b, c, r, path, f = 0) {
    part(b, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.map(p => new V(...p))),
      8, r, 5, false), c, f);
  }
  function hull(b, tint, y, w, h, d, z = 0) {
    const local = new THREE.Matrix4().makeScale(w, h, d).setPosition(0, y, z);
    silhouettes.push({ b, local, color: new THREE.Color(tint).multiplyScalar(.45) });
  }

  const body = joint(root), head = joint(body, 0, .63, .015);
  // Bell skirt, nipped waist, gilded piping and double rows of cabochons.
  const hem = outer ? .282 : .261;
  // Flare forward over the knees, keeping the bodice fitted at the waist.
  function skirt(c, rows, f = 0) {
    const g = profile(body,c,rows,.77,f);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const flare = clamp((.13-p.getY(i))/.28);
      p.setZ(i,p.getZ(i)*(1+.26*flare)+.042*flare);
    }
    g.computeVertexNormals();
  }
  skirt(coat, [[0,-.175],[hem,-.175],[hem,-.15],[.193,.026],[.151,.15],
    [.19,.322],[.198,.367],[.146,.414],[.078,.432],[0,.43]]);
  skirt(ivory, [[hem-.04,-.193],[hem,-.196],[hem+.01,-.174],[hem,-.143],[hem-.02,-.139]]);
  for (let i=0; i<30; i++) {
    const a = TAU*i/30;
    oval(body,ivory,0,-.177+.003*Math.sin(7*a),0,.036,.025,.019,0,6)
      .rotateY(a).translate(hem*Math.sin(a),0,.97*hem*Math.cos(a)+.042);
  }
  skirt(gold, [[hem-.004,-.136],[hem-.01,-.122]], 1);
  // Scalloped braid follows the skirt flare and stays bound to the same bone.
  function lace(bone, loops, radius, y, drop, depth, offset) {
    const points = [];
    for (let i=0; i<loops*6; i++) {
      const a = TAU*i/(loops*6), dip = drop*(.5-.5*Math.cos(loops*a));
      const r = radius + dip*.28;
      points.push(new V(r*Math.sin(a),y-dip,r*depth*Math.cos(a)+offset));
    }
    part(bone, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points,true),
      points.length,.0045,4,true),gold,.86);
  }
  lace(body,16,hem-.004,-.128,.027,.966,.04);
  profile(body, shade, [[.168,.113],[.163,.154]], .8);
  oval(body, gold, 0,.135,.13, .049,.034,.014, 1);
  oval(body, coat, 0,.135,.145, .026,.018,.009, .6);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) oval(body, gold, s*(.042+.009*i),.205+.06*i,.126+.008*i,
      .014,.014,.014, 1, 7);
    tube(body, gold, .005, [[s*.063,.11,.124],[s*.093,0,.181],[s*.15,-.13,hem*.91]], 1);
  }
  oval(body, ivory, 0,.408,0, .224,.084,.176, 0, 16);
  oval(body, silk, 0,.456,.008, .187,.061,.159, .12, 16);
  oval(body, gold, -.096,.431,.149, .036,.036,.018, 1);
  oval(body, coat, -.096,.431,.165, .021,.022,.011, .7);
  hull(body, coat, .12, .21,.33,.16);
  hull(body, ivory, -.16, hem,.047,.25,.042);
  hull(body, ivory, .419, .219,.064,.16);

  // Painted eyes and cheeks, soft curls beneath a ribbed, tilted beret.
  oval(head, hair, 0,.02,-.04, .18,.19,.164, .18, 16);
  oval(head, 0xffc8a8, 0,0,.019, .164,.172,.154, .36, 22);
  for (const s of [-1, 1]) {
    oval(head, hair, s*.147,.025,.049, .034,.086,.051, .2);
    oval(head, gold, s*.159,-.049,.06, .014,.021,.014, 1);
    oval(head, 0xf88782, s*.088,-.048,.141, .032,.019,.009, .16).rotateY(s*.13);
    oval(head, ink, s*.059,.002,.163, .014,.021,.008, .55);
    oval(head, ivory, s*.059-.003,.01,.171, .004,.005,.003, .5, 6);
  }
  oval(head, 0xffb69a, 0,-.032,.17, .016,.015,.011, .3);
  tube(head, 0xa12d46, .004, [[-.029,-.064,.159],[0,-.073,.16],[.029,-.064,.159]]);
  const hat = joint(head, 0,.108,-.01);
  hat.rotation.z = outer ? -.17 : .105;
  oval(hat, coat, -.014,.048,-.015, .204,.107,.196, .05, 18);
  profile(hat, shade, [[.17,-.035],[.191,-.028],[.19,.022],[.173,.033]], 1);
  for (let i = 0; i < 30; i++) {
    const a = TAU*i/30;
    oval(hat, coat, .188*Math.sin(a),-.003,.188*Math.cos(a), .009,.026,.009, 0, 6);
  }
  profile(hat, gold, [[.193,-.031],[.193,-.022]], 1, 1, 30);
  oval(hat, ivory, -.048,.158,-.053, .063,.063,.063);
  // Five gold arches pinned to the beret. Only their pearl tips catch the moving glint.
  const band = (a,y) => [.198*Math.sin(a),y,.198*Math.cos(a)];
  for (let i=-2; i<=2; i++) {
    const a = .285*i, h = .127-.031*Math.abs(i);
    tube(hat,gold,.007,[band(a-.145,.003),band(a-.104,h*.57),band(a,h),
      band(a+.104,h*.57),band(a+.145,.003)],1);
    oval(hat,ivory,...band(a,h),.013,.017,.013,1.25,7);
  }
  oval(hat,silk,0,.048,.201,.023,.033,.013,.86);
  const bowSide = outer ? 1 : -1;
  for (const d of [-1,1]) {
    oval(hat,shade,0,0,0,.025,.038,.056,.03,8).rotateX(d*.43)
      .translate(.182*bowSide,.049,.009+d*.047);
    tube(hat,coat,.013,[[.196*bowSide,.044,.01],[.201*bowSide,.001,d*.033],
      [.207*bowSide,-.061,d*.062]],.04);
  }
  oval(hat,gold,.208*bowSide,.046,.008,.017,.019,.019,1.25);
  hull(head, 0xffc8a8, .004, .171,.174,.16);
  hull(hat, coat, .045, .201,.119,.195);
  hull(hat, ivory, .159, .059,.059,.059,-.053);

  // Continuous silk tail. Adjacent cross sections share a bone at each seam.
  const scarf = [];
  for (let i = 0; i <= 8; i++) scarf.push(joint(body));
  for (let i = 1; i <= 7; i += 2) hull(scarf[i], silk,0,.058,.022,.089);
  const cloth = part(scarf[0], new THREE.BoxGeometry(.108,.016,.49, 8,1,8), silk);
  const attr = cloth.attributes;
  for (let i = 0; i < attr.position.count; i++) {
    const x = attr.position.getX(i), row = Math.round((.245-attr.position.getZ(i))*8/.49);
    attr.skinIndex.setX(i, bones.indexOf(scarf[row]));
    attr.position.setZ(i, row === 8 ? .032*(1-Math.abs(x)/.054) : 0);
    if (Math.abs(x) > .048 || row === 7) {
      new THREE.Color(gold).toArray(attr.color.array, i*3);
      attr.finish.setX(i,.68);
    }
  }

  const limbs = [];
  let lamp;
  for (const side of [-1, 1]) {
    const arm = joint(body, side*.17,.348,0);
    oval(arm, coat, 0,-.028,0, .093,.105,.095);
    profile(arm, coat, [[.067,-.22],[.081,-.092],[.079,0]], 1, 0, 12);
    const elbow = joint(arm,0,-.22,0);
    oval(elbow,coat,0,0,0,.067,.067,.067);
    profile(elbow, coat, [[.077,-.157],[.067,0]], 1, 0, 12);
    profile(elbow, gold, [[.079,-.11],[.079,-.095]], 1, 1, 12);
    lace(elbow,8,.077,-.068,.027,1,0);
    const muff = side === (outer ? 1 : -1);
    const cuff = muff ? .108 : .086;
    oval(elbow, ivory, 0,-.155,0, cuff,muff ? .082 : .053,cuff);
    for (let i=0; i<11; i++) {
      const a = TAU*i/11;
      oval(elbow,ivory,.84*cuff*Math.sin(a),-.16+.006*Math.sin(4*a),.84*cuff*Math.cos(a),
        .031,muff ? .064 : .039,.031,0,6);
    }
    const hand = joint(elbow,0,-.228,.016);
    hand.name = muff ? 'Waltz mitten' : 'Lantern mitten';
    oval(hand, shade, 0,0,0, .055,.075,.068, .18);
    oval(hand, shade, -side*.042,.003,.029, .029,.04,.031, .18);
    hull(arm, coat, -.11,.08,.15,.081);
    hull(elbow, coat, -.084,.08,.136,.081);
    hull(elbow, ivory, -.157,.08,.054,.08);
    hull(hand, shade, 0,.055,.075,.068);
    if (side === (outer ? -1 : 1)) lamp = joint(arm, 0,-.484,.037);

    const thigh = joint(root), shin = joint(root), boot = joint(root);
    profile(thigh, shade, [[.055,-.333],[.067,-.24],[.08,-.095],[.075,0]],1.06,.05,12);
    oval(shin, shade, 0,0,0, .056,.057,.059);
    profile(shin, shade, [[.045,-.318],[.054,-.194],[.061,-.105],[.055,0]],1.04,.05,12);
    hull(thigh, shade, -.16,.073,.198,.071);
    hull(shin, shade, -.16,.062,.198,.064);
    const leather = outer ? ivory : ink;
    profile(shin, leather, [[.055,-.365],[.062,-.327],[.063,-.236],[.054,-.222]], 1.12,.32,12);
    oval(boot, leather, 0,-.026,.045, .066,.062,.139, .38, 14);
    oval(boot, ink, 0,-.071,.04, .068,.021,.141, .28);
    oval(shin, ivory, 0,-.229,0, .071,.032,.076);
    for (const z of [-.046,.116]) part(boot, new THREE.BoxGeometry(.022,.045,.034).translate(0,-.096,z),gold,1);
    part(boot, new THREE.BoxGeometry(.012,.019,.266).translate(0,-.1205,.027),silver,1);
    tube(boot, silver, .009, [[0,-.121,.15],[0,-.114,.18],[0,-.084,.203]],1);
    hull(boot, leather, -.022,.068,.091,.14,.035);
    limbs.push({ side, arm, elbow, hand, thigh, shin, boot, blade: new V(), previous: new V() });
  }
  // Hinged handle with six brass mullions, chimney and amber panes.
  part(lamp, new THREE.TorusGeometry(.054,.008,5,16).translate(0,-.045,0),gold,1);
  profile(lamp, gold, [[.088,-.146],[.092,-.126],[.032,-.085],[.022,-.072],[0,-.07]],1,1,6);
  profile(lamp, gold, [[0,-.327],[.09,-.303],[.09,-.283],[.075,-.277]],1,1,6);
  part(lamp, new THREE.CylinderGeometry(.074,.074,.15,6).translate(0,-.214,0),ivory,2);
  for (let i = 0; i < 6; i++) {
    const a = i*TAU/6;
    part(lamp, new THREE.CylinderGeometry(.007,.008,.16,5)
      .translate(.076*Math.sin(a),-.214,.076*Math.cos(a)),gold,1);
  }
  hull(lamp, new THREE.Color(2.18, 1.49, 0.63), -.214,.083,.105,.083);
  const mesh = new THREE.SkinnedMesh(mergeGeometries(parts), porcelain());
  mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  mesh.frustumCulled = false;
  root.add(mesh);
  return { root, body, head, lamp, limbs, scarf, silhouettes, time: mesh.material.uniforms.uTime, light: mesh.material.uniforms.uLamp.value };
}

// Plant each blade first and solve a two-link knee toward the direction of travel.
const hip = new V(), knee = new V(), axis = new V(), bend = new V();
function stride(leg, height, sway, beat, spin, lift) {
  const { side, thigh, shin, boot } = leg;
  const push = Math.max(0, side*beat), free = push*push;
  const fold = side > 0 ? spin : 0;
  const rise = mix(.138*free, .168*fold, spin) + lift*(side > 0 ? .19 : .035);
  boot.position.set(side*mix(.087+.097*free, .042, spin), .13+rise,
    mix(.005-.03*side*beat-.29*free, -.255*fold, spin) + side*lift*-.073);
  boot.rotation.set(.54*rise, side*(.062+.23*free)*(1-spin), 0);
  hip.set(sway+side*.083,height,-.033);
  axis.subVectors(boot.position,hip);
  const length = axis.length();
  axis.divideScalar(length);
  bend.set(0,0,1).addScaledVector(axis,-axis.z).normalize();
  const reach = Math.sqrt(Math.max(0, .333**2 - .25*length*length));
  knee.lerpVectors(hip,boot.position,.5).addScaledVector(bend,reach);
  thigh.position.copy(hip);
  thigh.quaternion.setFromUnitVectors(down,axis.subVectors(knee,hip).normalize());
  shin.position.copy(knee);
  shin.quaternion.setFromUnitVectors(down,axis.subVectors(boot.position,knee).normalize());
}

const ahead = new V(), behind = new V(), turn = new V();
const inverseBody = new THREE.Quaternion();
const shoulderQ = new THREE.Quaternion(), elbowQ = new THREE.Quaternion();
const target = new V(), upper = new V(), lower = new V();
const forearm = new V(0,-.228,.016).normalize();

// Solve the actual mitten centre in torso space. Each glove stops 3.5 cm
// short of the shared centre, with the elbows bent down and slightly back.
function reachHand(leg, body, height, weight) {
  const { arm, elbow, hand, side } = leg;
  target.set(side*.585,height,0).sub(body.position).applyQuaternion(inverseBody).sub(arm.position);
  const d = Math.max(.001,target.length());
  axis.copy(target).divideScalar(d);
  bend.set(0,-1,-.35);
  bend.addScaledVector(axis,-bend.dot(axis)).normalize();
  const along = clamp((d*d + elbow.position.lengthSq() - hand.position.lengthSq())/(2*d),0,.22);
  upper.copy(axis).multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,.22**2-along**2)));
  lower.subVectors(target,upper).normalize();
  shoulderQ.setFromUnitVectors(down,upper.normalize());
  arm.quaternion.slerp(shoulderQ,weight);
  lower.applyQuaternion(shoulderQ.invert());
  elbowQ.setFromUnitVectors(forearm,lower);
  elbow.quaternion.slerp(elbowQ,weight);
}

// Eight 3/4 bars at 120 bpm. Ease through the first and last beat of
// the hold, with a turn every two bars and a rise on beats two and three.
function orbit(age) {
  const t = clamp(age-2.5,0,6.5);
  const time = t < .5 ? t*t : t > 6 ? 6-(6.5-t)**2 : t-.25;
  return TAU*time/3;
}
function dancePoint(phase, side, out) {
  return out.set(1.45*Math.sin(phase*.5) - side*.62*Math.cos(phase), ICE,
    9.24+.10*Math.sin(phase) + side*.62*Math.sin(phase));
}

function joinDance(s, age, clock, yaw) {
  const p = s.root.position, side = s.outer ? 1 : -1;
  const entry = age < 2.5;
  const approach = entry ? smooth(0,1.97,age) : 1-smooth(9.98,12,age);
  const close = smooth(1.97,2.5,age)*(1-smooth(9,9.65,age));
  const phase = orbit(age);
  dancePoint(phase,side,ahead);
  if (close === 1) {
    s.soloYaw = null;
    p.copy(ahead);
    s.root.rotation.y = phase;
    return 0;
  }

  // Approach on separate radii until both dancers face the plaza. Unwrap
  // the inner lane once per transition so the back seam can't flip the path.
  let theta = Math.atan2(p.x,p.z);
  if (!s.outer) {
    const raw = .54 - TAU*s.speed*clock;
    const anchor = raw + TAU*s.speed*(age - (entry ? 0 : 12));
    theta += TAU*(Math.round((raw-theta)/TAU)-Math.round(anchor/TAU));
  }
  theta = mix(theta,-side*.116,approach);
  const cross = entry ? smooth(.68,1.94,age) : 1-smooth(10.06,11.32,age);
  const r = mix(Math.hypot(p.x,p.z),s.outer ? 9.78 : 8.68,s.outer ? approach : cross);
  // Blue's solo loop is inside the railway. Vault the whole swept volume
  // of the train (r=7.4, half width .34, stack 1.24), in either direction.
  // Take off before moving radially so even the hanging lantern clears.
  const air = entry ? smooth(.5,2.12,age) : smooth(9.88,11.50,age);
  const vault = s.outer ? 0 : 4*air*(1-air);
  p.set(r*Math.sin(theta),p.y+2.24*vault,r*Math.cos(theta)).lerp(ahead,close);
  const facing = side*.78*(1-close);
  // Keep the solo tangent on one branch through the +/-pi seam of a turn.
  const previous = s.soloYaw ?? facing;
  s.soloYaw = yaw + TAU*Math.round((previous-yaw)/TAU);
  s.root.rotation.y = mix(s.soloYaw,facing,approach);
  return vault;
}

function pose(s, t, age) {
  const { root, body, head, lamp, scarf, lane, outer, limbs } = s;
  const u = Number.isFinite(s.start) ? clamp((t-s.start)/SHOW) : 0;
  const dancing = age >= 0 && age < 12;
  const pair = dancing ? smooth(0,2.5,age)*(1-smooth(9.6,12,age)) : 0;
  const reach = dancing ? smooth(2.02,2.5,age)*(1-smooth(9,9.54,age)) : 0;
  const bow = dancing ? smooth(9.06,9.64,age)*(1-smooth(9.64,10.22,age)) : 0;
  const spin = smooth(.01,.28,u) * (1-smooth(.72,1,u)) * (1-pair);
  const jump = clamp((u-.34)/.23);
  const lift = 4*jump*(1-jump)*(1-pair);
  const crouch = (Math.sin(Math.PI*clamp((u-.21)/.13)) + Math.sin(Math.PI*clamp((u-.57)/.14)))*(1-pair);
  // Integrate a sin² braking envelope so entering and leaving the spin
  // never teleports the skater back to an unperturbed position.
  const delay = dancing && age < 2.5 ? s.entryDelay : s.delay;
  const clock = t - delay - .46*SHOW*(u-Math.sin(TAU*u)/TAU);
  const strideT = clock*(outer ? 4.05 : 3.71) + (outer ? .2 : 1.8);
  const bar = dancing ? TAU*age/1.5 : 0;
  const rise = .5-.5*Math.cos(bar);
  const beat = mix(Math.sin(strideT),.55*Math.sin(bar),pair);
  const f = THREE.MathUtils.euclideanModulo(clock*s.speed + (outer ? .952 : 0),1);
  lane.getPointAt(f,root.position);
  lane.getPointAt((f+1-s.look)%1,behind);
  lane.getPointAt((f+1+s.look)%1,ahead);
  turn.subVectors(ahead,root.position);
  behind.subVectors(root.position,behind);
  const yaw = Math.atan2(turn.x+behind.x,turn.z+behind.z);
  const bendAngle = Math.atan2(behind.z*turn.x-behind.x*turn.z,behind.dot(turn));
  const direction = outer ? 1 : -1;
  root.position.y = ICE + .49*lift;
  root.rotation.y = yaw + direction*TAU*2*smooth(.055,.913,u);
  const vault = dancing ? joinDance(s,age,clock,root.rotation.y) : 0;
  const sway = mix(mix(-.046*beat,-.035,spin),direction*.009,pair);
  const height = mix(.736 + .023*beat*beat + .026*spin - .09*crouch,.702+.048*rise,pair)
    - bow*(outer ? .105 : .055) - .067*vault;
  body.position.set(sway,height,0);
  body.rotation.set(mix(.124-.086*spin+.09*crouch,.035,pair)+bow*(outer ? .19 : .43),
    mix(.106*Math.cos(strideT)*(1-spin),direction*.29,pair),
    mix((-clamp(bendAngle*.44,-.205,.205)+.047*beat)*(1-spin),direction*(.046+.022*rise),pair));
  head.rotation.set(-.10-.16*lift+.24*bow, mix(.26*Math.sin(clock*1.4)+.4*bendAngle,
    direction*(.57+.21*reach),pair),-body.rotation.z*.52);
  inverseBody.copy(body.quaternion).invert();
  for (const leg of limbs) {
    stride(leg,height,sway,beat,spin,lift+vault);
    const carrying = lamp.parent === leg.arm;
    const swing = leg.side*Math.sin(strideT-.23);
    const spread = carrying ? .72+.12*Math.cos(strideT) : (outer ? 1.045 : 1.44)+.14*Math.cos(strideT);
    leg.arm.rotation.set(mix((carrying ? -.57 : -.12)-.48*swing,carrying ? -.62 : -.79,spin),
      0,leg.side*mix(spread,carrying ? .41+.89*lift : .26+1.92*lift,spin),'ZXY');
    leg.elbow.quaternion.identity();
    if (pair) {
      leg.arm.rotation.x = mix(leg.arm.rotation.x,-.26,pair);
      leg.arm.rotation.z = mix(leg.arm.rotation.z,leg.side*(1.18+.26*rise-.48*bow),pair);
      if (!carrying && reach) reachHand(leg,body,1.06+.08*rise,reach);
    }
  }
  // The handle hangs under the mitten, independent of the shoulder's bank.
  lamp.quaternion.copy(lamp.parent.quaternion).invert().multiply(inverseBody);
  lamp.rotateX(.11*mix(Math.cos(strideT),Math.cos(bar),pair)+.22*spin);
  lamp.rotateZ(.08*beat-.23*direction*spin);
  for (let i = 0; i < scarf.length; i++) {
    const v = i/(scarf.length-1), wave = 5.9*t-6*v;
    const b = scarf[i];
    b.position.set(-.068+v*(.066*Math.cos(wave)-.17*direction*spin),
      .464+v*(.058*Math.sin(wave)-.123+.184*spin),-.11-.49*v*(1-.22*spin));
    b.rotation.z = .34*Math.sin(wave)+.32*spin;
  }
  root.updateMatrixWorld(true);
  s.time.value = t;
  s.light.set(0,-.214,0).applyMatrix4(lamp.matrixWorld);
  for (const l of limbs) l.blade.set(0,-.13,-.066).applyMatrix4(l.boot.matrixWorld);
  const a = limbs[0].blade, b = limbs[1].blade;
  const k = smooth(-.032,.032,a.y-b.y);
  const foot = s.foot;
  foot.x = mix(a.x,b.x,k);
  foot.z = mix(a.z,b.z,k);
  foot.yaw = root.rotation.y;
  foot.strength = .52*(1-smooth(0,.28,lift+vault));
  s.clock = clock;
  s.pool.pos[0] = s.light.x;
  s.pool.pos[2] = s.light.z;
  s.pool.k = .105/(.58+s.light.y*s.light.y);
  return u;
}

// Shared ring-buffered luminous blade frost arc trail hugging the ice at y = 0.025.
// 1 lightweight Points draw call (~220 particles, AdditiveBlending, depthWrite: false)
// mounted on skaters.group so indoor culling hides it automatically.
function makeBladeTrails(group) {
  const COUNT = 220;
  const TRAIL_Y = 0.025;
  const EMIT_INTERVAL = 0.052; // max ~19.2 Hz/blade -> <= 184 active over 2.4s across 4 blades
  const rnd = mulberry32(4189);

  const posArr = new Float32Array(COUNT * 3);
  const metaArr = new Float32Array(COUNT * 4);  // [birthT, dur, size, warmth]
  const driftArr = new Float32Array(COUNT * 4); // [vx, vz, seed, gain]
  for (let i = 0; i < COUNT; i++) {
    metaArr[i * 4] = -999;
    metaArr[i * 4 + 1] = 2.4;
    metaArr[i * 4 + 2] = 0.07;
    metaArr[i * 4 + 3] = 0.25;
    driftArr[i * 4 + 2] = rnd();
  }

  const posAttr = new THREE.BufferAttribute(posArr, 3).setUsage(THREE.DynamicDrawUsage);
  const metaAttr = new THREE.BufferAttribute(metaArr, 4).setUsage(THREE.DynamicDrawUsage);
  const driftAttr = new THREE.BufferAttribute(driftArr, 4).setUsage(THREE.DynamicDrawUsage);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', posAttr);
  geo.setAttribute('aMeta', metaAttr);
  geo.setAttribute('aDrift', driftAttr);

  const trailU = {
    uTime: { value: 0 },
    uPixel: { value: 0.001 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms: trailU,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 aMeta;
      attribute vec4 aDrift;
      uniform float uTime, uPixel;
      varying float vAlpha, vWarm, vSeed;

      void main() {
        float age = uTime - aMeta.x;
        float dur = max(aMeta.y, 0.1);
        float alive = step(0.0, age) * step(age, dur);
        float u = clamp(age / dur, 0.0, 1.0);
        float ease = 1.0 - (1.0 - u) * (1.0 - u);

        vec3 p = position + vec3(
          aDrift.x * ease * 0.65,
          0.014 * ease * (0.4 + 0.6 * aDrift.z),
          aDrift.y * ease * 0.65
        );

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(-mv.z, 0.25);
        float env = smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(0.18, 1.0, u)) * (1.0 - 0.45 * u);
        float twinkle = 0.72 + 0.28 * sin(uTime * (4.6 + 3.2 * aDrift.z) + aDrift.z * 41.0);
        float distFade = 1.0 - smoothstep(46.0, 88.0, dist);

        vAlpha = alive * env * twinkle * distFade * aDrift.w;
        vWarm = aMeta.w;
        vSeed = aDrift.z;

        float sz = aMeta.z * mix(1.0, 0.42, u);
        gl_PointSize = clamp(sz / (dist * max(uPixel, 1e-5)), 1.5, 9.5);
        gl_Position = vAlpha < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying float vAlpha, vWarm, vSeed;

      void main() {
        if (vAlpha < 0.004) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;

        vec2 aq = abs(q);
        float core = exp(-r2 * 16.0);
        float halo = exp(-r2 * 3.8) * 0.34 * (1.0 - smoothstep(0.35, 1.0, r2));
        float star = (exp(-15.0 * aq.x) * exp(-3.4 * aq.y) + exp(-15.0 * aq.y) * exp(-3.4 * aq.x))
                   * (1.0 - smoothstep(0.25, 0.95, r2)) * 0.38;

        vec3 frostCol = vec3(0.76, 0.90, 1.0);
        vec3 champCol = vec3(1.0, 0.84, 0.54);
        vec3 baseCol = mix(frostCol, champCol, clamp(vWarm, 0.0, 1.0));
        vec3 outRgb = baseCol * (core * 1.15 + halo + star) * vAlpha;
        if (max(outRgb.r, max(outRgb.g, outRgb.b)) < 0.003) discard;
        gl_FragColor = vec4(clamp(outRgb, 0.0, 1.65), 1.0);
      }`,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'SkaterBladeTrails';
  points.frustumCulled = false;
  points.renderOrder = 3;
  group.add(points);

  let slot = 0;
  let lastT = -Infinity;
  let dirty = false;
  const emitAccum = [0, 0, 0, 0];
  const prevBlades = Array.from({ length: 4 }, () => new V());
  const tmpP = new V();
  const tmpNext = new V();

  function emit(wx, wz, vx, vz, birthT, dur, size, warmth, gain) {
    posAttr.setXYZ(slot, wx, TRAIL_Y, wz);
    metaAttr.setXYZW(slot, birthT, dur, size, warmth);
    driftAttr.setXYZW(slot, vx, vz, rnd(), gain);
    slot = (slot + 1) % COUNT;
    dirty = true;
  }

  function flush() {
    if (!dirty) return;
    posAttr.needsUpdate = true;
    metaAttr.needsUpdate = true;
    driftAttr.needsUpdate = true;
    dirty = false;
  }

  function preseed(skaters, safeT, waltzAge) {
    for (let i = 0; i < COUNT; i++) metaArr[i * 4] = -999;
    slot = 0;
    emitAccum.fill(0);
    dirty = true;

    const steps = 22;
    for (let si = 0; si < skaters.length; si++) {
      const s = skaters[si];
      const sideSign = s.outer ? 1 : -1;
      const baseClock = Number.isFinite(s.clock) ? s.clock : safeT;
      for (let k = steps; k >= 1; k--) {
        const back = k * 0.098;
        const pastAge = waltzAge - back;
        const inWaltz = pastAge >= 2.5 && pastAge <= 9.4;
        if (inWaltz) {
          const ph = orbit(pastAge);
          dancePoint(ph, sideSign, tmpP);
          dancePoint(ph + 0.02, sideSign, tmpNext);
        } else {
          const u0 = clamp(THREE.MathUtils.euclideanModulo((baseClock - back) * s.speed + (s.outer ? 0.952 : 0), 1), 0, 0.999999);
          const u1 = clamp(THREE.MathUtils.euclideanModulo(u0 + 0.003, 1), 0, 0.999999);
          s.lane.getPointAt(u0, tmpP);
          s.lane.getPointAt(u1, tmpNext);
        }
        const dx = tmpNext.x - tmpP.x;
        const dz = tmpNext.z - tmpP.z;
        const invLen = 1 / Math.max(0.001, Math.hypot(dx, dz));
        const nx = -dz * invLen;
        const nz = dx * invLen;
        for (let j = 0; j < 2; j++) {
          const lat = (j === 0 ? -0.088 : 0.088) + (rnd() - 0.5) * 0.022;
          const spray = (j === 0 ? -1 : 1) * (0.025 + rnd() * 0.032);
          const warmth = inWaltz
            ? 0.58 + 0.36 * rnd()
            : (j ? 0.38 : 0.14) + 0.24 * rnd();
          emit(
            tmpP.x + nx * lat,
            tmpP.z + nz * lat,
            nx * spray,
            nz * spray,
            safeT - back,
            2.25 + rnd() * 0.30,
            (0.056 + rnd() * 0.034) * (inWaltz ? 1.15 : 1.0),
            warmth,
            (0.66 + rnd() * 0.30) * (inWaltz ? 1.18 : 1.0),
          );
        }
      }
      for (let j = 0; j < 2; j++) prevBlades[si * 2 + j].copy(s.limbs[j].blade);
    }
    flush();
  }

  function update(skaters, safeT, safeDt, safePixel, waltzAge) {
    trailU.uTime.value = safeT;
    trailU.uPixel.value = safePixel;

    if (!Number.isFinite(lastT) || safeT < lastT || safeT - lastT > 0.35) {
      preseed(skaters, safeT, waltzAge);
      lastT = safeT;
      return;
    }

    const dancing = waltzAge >= 0 && waltzAge < 12;
    const goldWake = dancing ? smooth(2.2, 2.9, waltzAge) * (1 - smooth(9.3, 11.4, waltzAge)) : 0;

    if (safeDt > 0) {
      for (let si = 0; si < skaters.length; si++) {
        const s = skaters[si];
        for (let j = 0; j < 2; j++) {
          const idx = si * 2 + j;
          const blade = s.limbs[j].blade;
          const prev = prevBlades[idx];
          const contact = 1 - smooth(ICE + 0.002, ICE + 0.028, blade.y);
          emitAccum[idx] += safeDt;

          let emittedCount = 0;
          while (emitAccum[idx] >= EMIT_INTERVAL && emittedCount < 2) {
            emitAccum[idx] -= EMIT_INTERVAL;
            emittedCount++;
            if (contact > 0.14) {
              const dx = blade.x - prev.x;
              const dz = blade.z - prev.z;
              const stepDist = Math.hypot(dx, dz);
              if (stepDist > 0.004 || goldWake > 0.05) {
                const invLen = 1 / Math.max(0.001, stepDist);
                const nx = stepDist > 0.004 ? -dz * invLen : Math.cos(s.root.rotation.y);
                const nz = stepDist > 0.004 ? dx * invLen : -Math.sin(s.root.rotation.y);
                const spray = (j === 0 ? -1 : 1) * (0.024 + rnd() * 0.036);
                const jit = (rnd() - 0.5) * 0.024;
                const warmth = mix((j ? 0.38 : 0.12) + rnd() * 0.26, 0.62 + rnd() * 0.34, goldWake);
                const size = (0.056 + rnd() * 0.036) * (1 + goldWake * 0.18);
                const gain = contact * (0.68 + rnd() * 0.30) * (1 + goldWake * 0.24);
                emit(
                  blade.x + nx * jit,
                  blade.z + nz * jit,
                  nx * spray,
                  nz * spray,
                  safeT,
                  2.25 + rnd() * 0.30,
                  size,
                  warmth,
                  gain,
                );
              }
            }
          }
          if (emitAccum[idx] > EMIT_INTERVAL * 2) emitAccum[idx] = 0;
          prev.copy(blade);
        }
      }
      flush();
    }
    lastT = safeT;
  }

  return { points, update };
}

// Two blade tracks and two tapered strands for the pirouette share a draw.
// Sample at 36 Hz even on a high-refresh display. Store contacts in world
// space so old marks stay put and a lifted skate leaves a real gap.
function makeWake(group, seed) {
  const count = 48, rate = 36, random = mulberry32(seed);
  const tracks = Array.from({ length: 2 }, () => Array.from({ length: count }, () => new V(0,1,0)));
  const ribbons = new THREE.BufferGeometry(), points = new THREE.BufferGeometry();
  function attribute(geo, name, n, dim = 3) {
    const a = new THREE.BufferAttribute(new Float32Array(n*dim),dim).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name,a);
    return a;
  }
  const pos = attribute(ribbons,'position',count*12), rgb = attribute(ribbons,'color',count*12);
  const faces = [];
  for (let j = 0; j < 4; j++) for (let i = 1; i < count; i++) {
    // A narrow core and two zero-intensity edges in the same additive draw.
    const n = (j*count+i)*3;
    faces.push(n-3,n-2,n, n,n-2,n+1, n-2,n-1,n+1, n+1,n-1,n+2);
  }
  ribbons.setIndex(faces);
  const strip = new THREE.Mesh(ribbons,new THREE.MeshBasicMaterial({
    vertexColors:true, blending:THREE.AdditiveBlending, transparent:true, depthWrite:false,
    side:THREE.DoubleSide, forceSinglePass:true,
  }));
  const total = count*4;
  const dot = attribute(points,'position',total);
  const color = attribute(points,'aTint',total), size = attribute(points,'aSize',total,1);
  const seeds = Array.from({length:total}, () => [random(),random(),random()]);
  const pixelSize = { value:.001 };
  const sparks = new THREE.Points(points,new THREE.ShaderMaterial({
    uniforms:{ uPixel:pixelSize }, blending:THREE.AdditiveBlending, transparent:true, depthWrite:false,
    vertexShader: `
      attribute vec3 aTint;
      attribute float aSize;
      uniform float uPixel;
      varying vec3 vTint;
      void main() {
        vec4 mv = modelViewMatrix*vec4(position,1.);
        gl_Position = projectionMatrix*mv;
        gl_PointSize = clamp(aSize/max(1e-5,-mv.z*uPixel),1.,6.);
        vTint = aTint;
      }`,
    fragmentShader: `
      varying vec3 vTint;
      void main() {
        vec2 p = abs(gl_PointCoord*2.-1.);
        float ray = 1.-smoothstep(.01,.15,p.x*p.y);
        float pin = 1.-smoothstep(.0,.26,dot(p,p));
        float alpha = clamp(pin + 0.42 * ray * (1.0 - smoothstep(0.16, 1.0, dot(p, p))), 0.0, 1.0);
        gl_FragColor = vec4(clamp(vTint, 0.0, 1.85), alpha);
      }`,
  }));
  strip.frustumCulled = sparks.frustumCulled = false;
  group.add(strip,sparks);
  const frost = new THREE.Color(.69,.86,1), champagne = new THREE.Color(1,.78,.47);
  function tint(buffer, i, c, gain) {
    gain = clamp(gain,0,1.85);
    buffer.setXYZ(i,c.r*gain,c.g*gain,c.b*gain);
  }
  let last = -Infinity, tick = 0;
  const trail = new V(), tangent = new V(), amber = new THREE.Color(1,.49,.09);
  function update(s,t,u,pixel,age) {
    pixelSize.value = pixel;
    const now = Math.floor(t*rate), burst = smooth(.025,.25,u)*(1-smooth(.68,1,u));
    const goldWake = smooth(2.5,2.94,age)*(1-smooth(9.3,11.6,age));
    if (t < last || t-last > .15) {
      // Even transparent endpoints must be local: triangles interpolate
      // the last visible contact all the way to the next sample.
      tick = now;
      for (let j = 0; j < 2; j++) {
        const blade = s.limbs[j].blade;
        for (const p of tracks[j]) p.set(blade.x,1,blade.z);
        tracks[j][tick%count].copy(blade);
      }
    }
    for (; tick < now; tick++) {
      const w = clamp(((tick+1)/rate-last)/(t-last));
      for (let j = 0; j < 2; j++) {
        const leg = s.limbs[j];
        tracks[j][(tick+1)%count].lerpVectors(leg.previous,leg.blade,w);
      }
    }
    for (let j = 0; j < 2; j++) {
      const track = tracks[j], leg = s.limbs[j];
      leg.previous.copy(leg.blade);
      for (let i = 0; i < count; i++) {
        const slot = (tick+count-i)%count, id = j*count+slot;
        const p = track[slot], prev = i ? track[(slot+1)%count] : leg.blade;
        const next = i === count-1 ? p : track[(slot+count-1)%count];
        const dx = prev.x-next.x, dz = prev.z-next.z;
        const v = i/(count-1), w = (.029-.019*v)/Math.max(.001,Math.hypot(dx,dz));
        const strength = 1-smooth(ICE+.001,ICE+.024,p.y);
        const n = 3*(j*count+i);
        pos.setXYZ(n,p.x-w*dz,ICE+.002,p.z+w*dx);
        pos.setXYZ(n+1,p.x,ICE+.002,p.z);
        pos.setXYZ(n+2,p.x+w*dz,ICE+.002,p.z-w*dx);
        const shimmer = .5+.5*Math.sin(9*t-TAU*2*v+j*Math.PI);
        const gain = strength*(1-v)**2*(.23+.11*shimmer);
        tint(rgb,n+1,j ? champagne : frost,gain);
        const [a,b,c] = seeds[id];
        const age = clamp((i+t*rate-tick)/(12+14*b));
        const spray = (j ? 1 : -1)*w*age*(2+4*a);
        dot.setXYZ(id,p.x-spray*dz, ICE+.009+age*(1-age)*(.19+.46*c),p.z+spray*dx);
        tint(color,id,c>.55 ? champagne : frost,strength*(1-age)**2*(.48+1.9*a));
        size.setX(id,.027+.044*c);

        // Reuse the two pirouette strips as a fine core and a broad halo.
        // Resample the last two bars in world space so the spiral stays on ice.
        if (goldWake) {
          const sample = Math.max(2.5,age-3*v), side = s.outer ? 1 : -1;
          const phase = orbit(sample);
          dancePoint(phase,side,trail);
          dancePoint(phase+.01,side,tangent).sub(trail).normalize();
          const width = (j ? .12 : .038)*(1-.65*v);
          const x = trail.x, z = trail.z, y = ICE+.008;
          const k = n+count*6, l = id+count*2;
          const glow = (1-v)*goldWake*smooth(2.5,2.7,sample)*(1-smooth(8.96,9.05,sample));
          pos.setXYZ(k,x-width*tangent.z,y,z+width*tangent.x);
          pos.setXYZ(k+1,x,y,z);
          pos.setXYZ(k+2,x+width*tangent.z,y,z-width*tangent.x);
          tint(rgb,k+1,j ? amber : champagne,glow*(j ? .62 : 1.38));
          const [h,m,q] = seeds[l];
          dot.setXYZ(l,x+.15*(h-.5),y+.32*m*v,z+.15*(q-.5));
          tint(color,l,champagne,glow*(.35+1.5*shimmer));
          size.setX(l,.04+.069*q);
          continue;
        }
        if (!burst) continue;
        const center = s.root.position;
        const angle = (s.outer ? 1 : -1)*(u*TAU*2.4-v*TAU*1.16)+j*Math.PI;
        const radius = .335+.223*v+.049*Math.sin(v*TAU);
        const x = center.x+radius*Math.cos(angle), z = center.z+radius*Math.sin(angle);
        const y = center.y+.09+1.59*(1-v)+.076*Math.sin(angle*2);
        const twist = angle*1.5+u*TAU;
        const width = (.018+.009*shimmer)*Math.sin(v*Math.PI), k = n+count*6, l = id+count*2;
        const radial = width*Math.cos(twist), dy = width*Math.sin(twist);
        const rx = radial*Math.cos(angle), rz = radial*Math.sin(angle);
        const hue = j ? champagne : frost;
        pos.setXYZ(k,x-rx,y-dy,z-rz);
        pos.setXYZ(k+1,x,y,z);
        pos.setXYZ(k+2,x+rx,y+dy,z+rz);
        tint(rgb,k+1,hue,(.78+.55*shimmer)*burst*(1-v));
        const [h,m,q] = seeds[l];
        const drift = .12*h*burst;
        dot.setXYZ(l,x+drift*Math.cos(angle),y+.48*(m-.35)*burst,z+drift*Math.sin(angle));
        tint(color,l,hue,burst*(.3+2.4*q)*(.58+.42*Math.sin(11*t+37*m)));
        size.setX(l,.027+.063*q);
      }
    }
    ribbons.setDrawRange(0,(burst || goldWake ? 4 : 2)*(count-1)*12);
    points.setDrawRange(0,(burst || goldWake ? 4 : 2)*count);
    pos.needsUpdate = rgb.needsUpdate = dot.needsUpdate = color.needsUpdate = size.needsUpdate = true;
    last = t;
  }
  return update;
}

// Each low-poly oval follows its own joint. The reflection camera already
// performs the mirror transform, so proxy matrices stay in world space.
function mirror(skaters) {
  const pieces = skaters.flatMap(s => s.silhouettes);
  const proxy = new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,5),
    new THREE.MeshBasicMaterial(),pieces.length);
  proxy.frustumCulled = false;
  proxy.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  pieces.forEach((piece,i) => proxy.setColorAt(i,piece.color));
  const mat = new THREE.Matrix4();
  function updateReflection(reflState) {
    for (let i = 0; i < pieces.length; i++) {
      const { b, local } = pieces[i];
      proxy.setMatrixAt(i,mat.multiplyMatrices(b.matrixWorld,local));
    }
    proxy.instanceMatrix.needsUpdate = true;
  }
  return { reflectionProxies:[proxy], updateReflection };
}

export function buildSkaters(scene) {
  const group = new THREE.Group();
  group.name = 'Sapphire ice • lantern skaters';
  scene.add(group);
  const skaters = [], pickables = [], pools = [], contactDynamic = [];
  const cylinder = new THREE.CylinderGeometry(.53,.53,1.82,14);
  const invisible = new THREE.MeshBasicMaterial({ visible:false });
  for (const outer of [true,false]) {
    const lane = makeLane(outer), length = lane.getLength();
    const foot = { x:0, z:0, r:.16, strength:.52, type:'ellipse', rx:.114, rz:.19,
      yaw:0, softness:.13, height:0, visible:true };
    const pool = { pos:[0,0,0], k:.1, col:[1,.54,.19], always:true };
    const s = { ...makeDoll(outer), outer, lane, speed:(outer ? 1.83 : 1.64)/length,
      look:.32/length, start:-Infinity, delay:0, foot, pool, wake:makeWake(group,outer ? 1224 : 1225) };
    const hit = new THREE.Mesh(cylinder,invisible);
    hit.position.y = .875;
    hit.userData.skater = s;
    s.root.add(hit);
    group.add(s.root);
    skaters.push(s);
    pickables.push(hit);
    pools.push(pool);
    contactDynamic.push(foot);
  }
  const bladeTrails = makeBladeTrails(group);
  let waltzStart = -Infinity;
  function triggerSkater(skater,t) {
    if (t-waltzStart < 12) return;
    if (!skaters.includes(skater) || t-skater.start < SHOW) return;
    if (Number.isFinite(skater.start)) skater.delay += .46*SHOW;
    skater.start = t;
  }
  function triggerWaltz(t) {
    if (t-waltzStart < 12) return;
    waltzStart = t;
    for (const s of skaters) {
      s.soloYaw = null;
      s.entryDelay = s.delay;
      // Rejoin at the south end, tangent to each original loop. Chasing the
      // blue skater's old clock could send them halfway around the lake in 2 s.
      s.delay = t + 12 - (s.outer ? 0 : .062)/s.speed - (Number.isFinite(s.start) ? .46*SHOW : 0);
    }
  }
  function update(t,dt,S,pixel=.001,cur) {
    const safeT = Number.isFinite(t) ? t : 0;
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0;
    const safePixel = Number.isFinite(pixel) && pixel > 0 ? pixel : 0.001;
    const age = safeT-waltzStart;
    for (const s of skaters) {
      const u = pose(s,safeT,age);
      s.wake(s,safeT,u,safePixel,age);
    }
    bladeTrails.update(skaters, safeT, safeDt, safePixel, age);
  }
  const reflection = mirror(skaters);
  update(0,0);
  reflection.updateReflection();
  return { group, skaters, pickables, pools, contactDynamic, ...reflection,
    triggerSkater, triggerAll: triggerWaltz, triggerWaltz, update };
}
