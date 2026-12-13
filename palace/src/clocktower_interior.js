// Sixth palace interior, in world metres. The entry camera faces +Z, so west is screen right.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, mulberry32, smooth } from './util.js';

const PI = Math.PI, TAU = 2 * PI;
const FLOOR = 12.60, DIAL_Y = 14.55, DIAL_Z = -37.48, TRAIN_Z = -39.22;
const YOKE_Z = -40.80;
const camPos = [0, 14.35, -44.2], camTarget = [0, 14.45, -38.0];

export const CLOCKTOWER_ROOM = {
  id: 'clocktower', name: '皇家天文钟楼机械室', icon: '🕰️', shortName: '钟楼',
  camPos, camTarget, insidePos: camPos, insideTarget: camTarget,
  outsidePos: [0, 14.35, -30], doorPos: [0, FLOOR, -37.35],
  walkBounds: { minX: -5.4, maxX: 5.4, minZ: -44.8, maxZ: -38.6, minY: 13.8, maxY: 15.6 },
};

const GOLD = 0xffce69, BRASS = 0xc68639, BRONZE = 0x995326, IRON = 0x394055;
const INK = 0x111a2b, LAPIS = 0x18508c, RUBY = 0xb31c36, OAK = 0x754329;

function paint(width, height, fallback, draw) {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas')
    : typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, height) : null;
  if (canvas) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas?.getContext('2d');
  let tex;
  if (ctx) {
    draw(ctx);
    tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
  } else {
    tex = new THREE.DataTexture(new Uint8Array([...fallback, 255]), 1, 1);
  }
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function circle(ctx, x, y, r, fill, stroke, width = 1) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}

function dialGlass() {
  const hours = 'XXIV I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII XIX XX XXI XXII XXIII'.split(' ');
  const signs = '♈♉♊♋♌♍♎♏♐♑♒♓';
  return paint(512, 512, [255, 213, 128], ctx => {
    const navy = '#102349', gilt = '#ffc862', lead = '#75411d';
    ctx.translate(256, 256);
    const glow = ctx.createRadialGradient(0, 0, 12, 0, 0, 255);
    for (const [r, col] of [[0, '#fffdef'], [.44, '#fff1b0'], [.75, '#ffb444'], [1, '#ffea97']]) {
      glow.addColorStop(r, col);
    }
    circle(ctx, 0, 0, 256, glow);
    circle(ctx, 0, 0, 242, navy, lead, 3);
    circle(ctx, 0, 0, 238, null, gilt, 1.5);
    circle(ctx, 0, 0, 199, glow, gilt, 3);
    circle(ctx, 0, 0, 190, null, lead, 2);
    const rng = mulberry32(1692);
    for (let i = 0; i < 3500; i++) {
      ctx.fillStyle = rng() < .5 ? '#fff9d432' : '#ac411011';
      ctx.fillRect(rng() * 512 - 256, rng() * 512 - 256, 1.5, 1.5);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = i % 5 ? lead : navy;
      ctx.fillRect(-1, -253, 2, i % 5 ? 6 : 11);
      if (i % 5 === 0) {
        ctx.font = 'bold 19px Georgia, serif';
        ctx.fillStyle = '#fff1aa';
        ctx.fillText(hours[i / 5], 0, -218, 47);
        ctx.fillStyle = lead;
        ctx.fillRect(-1.2, -198, 2.4, 158);
        // Two interlaced ogees per hour form the gilded tracery.
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(0, -42);
          ctx.bezierCurveTo(side * 49, -98, -side * 5, -144, 0, -190);
          ctx.strokeStyle = lead; ctx.lineWidth = 3; ctx.stroke();
          ctx.strokeStyle = gilt; ctx.lineWidth = 1.5; ctx.stroke();
        }
        circle(ctx, 0, -182, 4, navy, gilt);
      }
      ctx.rotate(TAU / 120);
    }
    circle(ctx, 0, 0, 151, null, lead, 4);
    circle(ctx, 0, 0, 122, null, lead, 3);
    for (const sign of signs) {
      circle(ctx, 0, -136, 20, navy, lead, 3);
      circle(ctx, 0, -136, 18, null, gilt);
      ctx.fillStyle = '#ffdc85';
      ctx.font = '23px "Apple Symbols", "Segoe UI Symbol", serif';
      ctx.fillText(sign + '\uFE0E', 0, -135);
      ctx.rotate(TAU / 12);
    }
    circle(ctx, 0, 0, 58, navy, gilt, 4);
    for (let i = 0; i < 24; i++) {
      ctx.beginPath();
      ctx.moveTo(-5, -28); ctx.lineTo(0, i % 2 ? -49 : -79); ctx.lineTo(5, -28);
      ctx.fillStyle = gilt; ctx.fill();
      ctx.rotate(TAU / 24);
    }
    circle(ctx, 0, 0, 30, glow, lead, 2);
  });
}

function blueprint() {
  return paint(512, 320, [29, 64, 96], ctx => {
    ctx.fillStyle = '#123657'; ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = '#76d8ff29';
    for (let i = 0; i < 512; i += 16) {
      ctx.fillRect(i, 0, 1, 320); ctx.fillRect(0, i, 512, 1);
    }
    ctx.strokeStyle = '#ffdf9a'; ctx.lineWidth = 2;
    ctx.strokeRect(9, 9, 494, 302);
    ctx.fillStyle = '#ffe4ac'; ctx.font = '16px Georgia, serif';
    ctx.fillText('HORLOGE ROYALE     /     ÉCHAPPEMENT     •     PL. VI', 24, 34);
    for (const [x, y, r, n] of [[154, 168, 109, 48], [317, 186, 55, 24], [406, 112, 61, 27]]) {
      ctx.save(); ctx.translate(x, y);
      for (const s of [.12, .23, .78, .94, 1]) circle(ctx, 0, 0, r * s, null, '#c6ebff', 1.5);
      for (let i = 0; i < n; i++) {
        ctx.strokeRect(-3, -r - 6, 6, 6);
        if (i % 4 === 0) ctx.strokeRect(-2, -.78 * r, 4, .55 * r);
        ctx.rotate(TAU / n);
      }
      ctx.restore();
    }
    ctx.fillText('1 : 12     •     24 h', 348, 286);
    ctx.fillRect(44, 291, 220, 1);
  });
}

// Back-project a floor circle into the spot's texture plane. Without this correction the
// oblique projection stretches the far end of the chapter ring almost beyond recognition.
function dialCookie(spot) {
  const size = 512, pixels = new Uint8Array(size * size * 4);
  const aim = spot.target.position;
  const axis = aim.clone().sub(spot.position).normalize();
  const right = axis.clone().cross(spot.up).normalize();
  const up = right.clone().cross(axis), ray = new THREE.Vector3();
  const half = Math.tan(spot.angle);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    ray.copy(axis).addScaledVector(right, ((i + .5) / size * 2 - 1) * half)
      .addScaledVector(up, ((j + .5) / size * 2 - 1) * half);
    const d = (FLOOR - spot.position.y) / Math.min(-.001, ray.y);
    const x = spot.position.x + d * ray.x - aim.x, z = spot.position.z + d * ray.z - aim.z;
    const r = Math.hypot(x, z) / 2.4, a = Math.atan2(z, x);
    const lead = r < .09 || Math.abs(r - .22) < .018 || Math.abs(r - .79) < .016
      || Math.abs(r - .94) < .012 || r * Math.abs(Math.sin(a * 12)) < .17
      || (r > .84 && r < .92 && Math.abs(Math.sin(a * 60)) < .5);
    const k = 4 * (j * size + i);
    pixels[k] = pixels[k + 1] = pixels[k + 2] = (lead ? 6 : 255) * (1 - smooth(.97, 1, r));
    pixels[k + 3] = 255;
  }
  const tex = new THREE.DataTexture(pixels, size, size);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// Use indexed primitives throughout. Each bucket becomes a single material draw.
// Rigid moving parts share one bone apiece, including all teeth, trim and rivets.
function batch() {
  const pieces = [], bones = [];
  let joint = null;
  function pivot(name, x, y, z) {
    joint = new THREE.Bone();
    joint.name = name;
    joint.position.set(x, y, z);
    bones.push(joint);
    return joint;
  }
  function add(g, color, x, y, z, rz = 0, rx = 0, ry = 0) {
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const n = g.attributes.position.count, tint = new THREE.Color(color);
    const rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) tint.toArray(rgb, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    if (joint) {
      g.translate(...joint.position.toArray());
      const ids = new Uint16Array(n * 4), weights = new Uint8Array(n * 4);
      for (let i = 0; i < n * 4; i += 4) {
        ids[i] = bones.length - 1;
        weights[i] = 255;
      }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(ids, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
    }
    pieces.push(g);
  }
  function box(c, x, y, z, w, h, d, rz = 0, rx = 0, ry = 0) {
    add(new THREE.BoxGeometry(w, h, d), c, x, y, z, rz, rx, ry);
  }
  function rod(c, x, y, z, top, base, h, rx = 0, rz = 0, seg = 16) {
    add(new THREE.CylinderGeometry(top, base, h, seg), c, x, y, z, rz, rx);
  }
  function ring(c, x, y, z, r, wire, rx = 0, arc = TAU, seg = 40) {
    add(new THREE.TorusGeometry(r, wire, 6, seg, arc), c, x, y, z, 0, rx);
  }
  function gem(c, x, y, z, w, h = w, d = w) {
    add(new THREE.SphereGeometry(1, 10, 6).scale(w, h, d), c, x, y, z);
  }
  function finish(group, name, mat) {
    const geo = mergeGeometries(pieces, false);
    for (const part of pieces) part.dispose();
    pieces.length = 0;
    const mesh = bones.length ? new THREE.SkinnedMesh(geo, mat) : new THREE.Mesh(geo, mat);
    mesh.name = name;
    if (bones.length) {
      mesh.add(...bones);
      mesh.bind(new THREE.Skeleton(bones));
      geo.computeBoundingSphere();
      mesh.boundingSphere = geo.boundingSphere.clone();
      mesh.boundingSphere.radius += .65;
    }
    group.add(mesh);
    return mesh;
  }
  return { add, box, rod, ring, gem, pivot, finish };
}

function standard(options) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, ...options });
  // Limit grazing highlights before the palace's HDR bloom pass.
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(2.15));\n#include <opaque_fragment>');
  };
  return mat;
}

function chamber(group, tex, metal, glow) {
  const floor = batch(), stone = batch(), timber = batch(), panels = batch();
  const rng = mulberry32(1784);
  // Continuous parquet UVs across the floor, individual staggered boards without the atlas.
  const cols = tex?.parquetMap ? 1 : 44;
  for (let i = 0; i < cols; i++) {
    const width = 13.18 / cols;
    const cuts = cols === 1 ? [0, 8.08] : [0, 1 + (i % 3) * .9, 4.5 + (i % 3) * .9, 8.08];
    for (let j = 1; j < cuts.length; j++) {
      const len = cuts[j] - cuts[j - 1];
      const plane = new THREE.PlaneGeometry(width, len);
      const uv = plane.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * width / 3, uv.getY(k) * len / 3);
      floor.add(plane,
        cols === 1 ? 0xead3c1 : new THREE.Color(OAK).multiplyScalar(.55 + rng() * .45),
        -6.59 + (i + .5) * width, FLOOR, -45.44 + cuts[j - 1] + len / 2, 0, -PI / 2);
    }
  }
  floor.finish(group, 'Walnut parquet', standard({
    map: tex?.parquetMap ?? null, bumpMap: tex?.parquetBump ?? null, bumpScale: .032,
    roughnessMap: tex?.parquetRough ?? null, roughness: tex?.parquetRough ? 1 : .41,
  }));
  const block = tex?.limestoneMap ? 0xdcc8ad : 0xac9073;
  const panel = tex?.salonWoodMap ? 0xffecda : 0x61301e;
  // Walls, ashlar courses and recessed wainscot. Wall tangent is X or Z.
  for (const side of [-1, 1]) for (const long of [true, false]) {
    const span = long ? 13.16 : 8.04, bays = long ? 10 : 6, pitch = span / bays;
    function wall(b, c, s, y, inset, w, h, d) {
      if (long) b.box(c, s, y, -41.40 + side * (4 - inset), w, h, d);
      else b.box(c, side * (6.54 - inset), y, -41.40 + s, d, h, w);
    }
    wall(stone, block, 0, 14.55, 0, span, 3.89, .09);
    for (let i = 0; i < bays; i++) {
      const s = (i + .5) * pitch - span / 2;
      // The face of the south wall remains behind the translucent glass.
      const recess = long && side === 1 && Math.abs(s) < 2.1;
      if (recess) continue;
      wall(panels, panel, s, 13.22, .087, pitch - .02, 1.23, .075);
      for (const sign of [-1, 1]) {
        wall(metal, BRASS, s + sign * (pitch / 2 - .095), 13.22, .13, .023, .94, .032);
        wall(metal, BRASS, s, 13.22 + sign * .46, .13, pitch - .17, .022, .032);
      }
      wall(timber, OAK, s, 13.83, .119, pitch, .10, .14);
      wall(metal, GOLD, s, 13.87, .192, pitch, .018, .014);
      for (let row = 0; row < 6; row++) {
        const shift = row % 2 ? .23 : 0;
        wall(stone, new THREE.Color(block).multiplyScalar(.82 + .18 * rng()), s + shift,
          14.08 + row * .415, .061, pitch - .016 - shift * 2, .405, .046);
        if (shift) wall(stone, block, s - pitch / 2 + shift, 14.08 + row * .415, .061, .445, .405, .046);
      }
    }
  }
  for (let i = 0; i < 30; i++) {
    timber.box(i % 3 ? 0x542d20 : 0x482418, (i - 14.5) * .438, 16.45, -41.4, .436, .088, 8.06);
  }
  for (const z of [-37.86, -40.58, -42.74, -45.03]) {
    for (const s of [-1, 1]) {
      timber.box(OAK, s * 6.20, 14.51, z, .31, 3.79, .32);
      timber.box(0x603924, s * 5.32, 15.52, z, .19, 2.22, .22, s * .86);
      stone.rod(block, s * 6.04, 13.78, z, .16, .20, 2.34);
      for (const y of [12.76, 14.72, 14.90]) {
        stone.box(block, s * 6.03, y, z, .49, .18, .50);
        metal.box(BRASS, s * 6.03, y + .094, z, .5, .034, .51);
      }
      metal.box(BRASS, s * 5.78, 12.605, z, .035, .009, .55);
    }
    // Elliptical ribs keep the centre clear under the low mansard.
    const rib = (b, c, rx, ry, width, depth) => {
      b.add(new THREE.TorusGeometry(1, width, 8, 56, PI).scale(rx, ry, depth / width),
        c, 0, 14.81, z);
    };
    rib(stone, block, 6.02, 1.47, .033, .14);
    rib(timber, OAK, 5.98, 1.397, .029, .125);
    rib(metal, BRASS, 5.94, 1.345, .008, .10);
  }
  // Oil chimneys, brass reflectors and swan-neck brackets.
  function lamp(x, z, dx, dz) {
    const y = 14.95;
    metal.gem(BRONZE, x, y, z, dx ? .07 : .19, .36, dz ? .07 : .19);
    metal.box(BRASS, x + dx * .5, y - .23, z + dz * .5, Math.abs(dx) + .055, .045, Math.abs(dz) + .055);
    x += dx; z += dz;
    metal.rod(BRASS, x, y - .19, z, .15, .065, .13);
    glow.gem(0xffbf6c, x, y + .015, z, .105, .21, .105);
    metal.rod(GOLD, x, y + .20, z, .06, .135, .087);
    metal.gem(BRASS, x, y + .275, z, .048);
    for (const side of [-1, 1]) metal.rod(BRONZE, x + side * .105, y, z, .009, .009, .38);
  }
  for (const s of [-1, 1]) {
    for (const z of [-39.18, -41.71, -43.88]) lamp(6.39 * s, z, -.31 * s, 0);
    for (const x of [2.94, 5.18]) lamp(s * x, -37.59, 0, -.27);
    lamp(s * 2.78, -45.22, 0, .26);
    metal.box(BRASS, 5.62 * s, 12.604, -41.4, .033, .006, 7.9);
    metal.box(BRASS, 0, 12.604, -41.4 + s * 3.57, 11.26, .006, .036);
  }
  // Raised central mortise leaves the anchor visible below the beam.
  for (const s of [-1, 1]) {
    timber.box(0x5e301c, 2.20 * s, 15.85, YOKE_Z, 3.16, .22, .24);
    for (const y of [15.76, 15.94]) metal.box(BRASS, 2.20 * s, y, YOKE_Z - .13, 3.16, .023, .024);
    for (let i = 0; i < 15; i++) {
      metal.box(i % 3 ? BRASS : GOLD, s * (.77 + i * .2), 15.85, YOKE_Z - .135, .068, .068, .025, PI / 4);
    }
    timber.box(OAK, 1.87 * s, 16.1, YOKE_Z + .06, .14, .51, .28);
    metal.ring(BRASS, 1.87 * s, 15.99, YOKE_Z - .14, .106, .018);
  }
  timber.add(new THREE.TorusGeometry(.64, .098, 8, 40, PI).scale(1, .56, 1.2), OAK, 0, 15.85, YOKE_Z);
  metal.add(new THREE.TorusGeometry(.64, .026, 6, 40, PI).scale(1, .56, 1), GOLD, 0, 15.85, YOKE_Z - .115);
  stone.finish(group, 'Carved limestone vault', standard({
    map: tex?.limestoneMap ?? null, bumpMap: tex?.limestoneBump ?? null, bumpScale: .052, roughness: .83,
  }));
  panels.finish(group, 'Boiserie', standard({
    map: tex?.salonWoodMap ?? null, bumpMap: tex?.salonWoodBump ?? null, bumpScale: .04, roughness: .48,
  }));
  return timber;
}

function workbench(group, wood, metal, glow) {
  const x = 3.07, z = -40.94;
  wood.box(OAK, x, 13.52, z, 1.38, .13, 2.80);
  wood.box(0x452318, x, 13.32, z, 1.20, .28, 2.61);
  metal.box(BRASS, x, 13.477, z, 1.40, .021, 2.82);
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) {
      const lx = x + s * .52, lz = z + k * 1.14;
      wood.rod(OAK, lx, 12.93, lz, .094, .052, .65);
      for (const y of [12.69, 13.11]) metal.rod(BRASS, lx, y, lz, .09, .076, .052);
    }
    for (let i = -1; i <= 1; i++) {
      wood.box(0x79432a, x + s * .612, 13.31, z + i * .85, .04, .22, .79);
      metal.gem(GOLD, x + s * .66, 13.32, z + i * .85, .05, .032, .032);
    }
  }
  const page = new THREE.Mesh(new THREE.PlaneGeometry(1.16, .73),
    standard({ vertexColors: false, map: blueprint(), emissive: 0x091829, roughness: .72 }));
  page.name = 'Clockmaker — escapement drawings';
  page.rotation.set(-PI / 2, .0, PI / 2 + .12);
  page.position.set(x - .17, 13.591, z);
  group.add(page);
  // Open hinged gilded hunter-case pocket watch, ruby crown, looped fob & disassembled small brass clockwork gears.
  const wx = x - .41, wz = z + .83;
  metal.rod(BRASS, wx, 13.62, wz, .15, .145, .061, 0, 0, 32);
  metal.rod(0xffedbf, wx, 13.654, wz, .131, .131, .012, 0, 0, 32);
  metal.ring(GOLD, wx, 13.661, wz, .14, .012, PI / 2);
  metal.ring(GOLD, wx + .18, 13.628, wz, .036, .009, PI / 2);
  // Raised hinged golden hunter-case lid propped open at ~108 deg so inner gilded case reflects the lamp!
  metal.rod(GOLD, wx - .148, 13.648, wz, .012, .012, .042, PI / 2);
  metal.add(new THREE.CylinderGeometry(.144, .144, .014, 24), GOLD, wx - .205, 13.782, wz, 1.24, 0, 0);
  metal.add(new THREE.TorusGeometry(.134, .011, 8, 24), BRASS, wx - .198, 13.780, wz, 1.24, PI / 2, 0);
  for (let i = 0; i < 12; i++) {
    const a = i * PI / 6;
    metal.gem(i % 3 ? INK : RUBY, wx + .111 * Math.cos(a), 13.664, wz + .111 * Math.sin(a), .009);
  }
  metal.box(INK, wx + .036, 13.663, wz, .091, .007, .009);
  metal.box(INK, wx, 13.665, wz - .034, .009, .007, .082);
  metal.gem(RUBY, wx, 13.673, wz, .019);
  for (let i = 0; i < 21; i++) {
    metal.ring(GOLD, wx + .23 + i * .023, 13.604, wz - .055 * Math.sin(i * .32), .016, .004, i % 2 ? PI / 2 : .6, TAU, 10);
  }
  // Two disassembled small watchmaker's brass & antique-bronze gears resting beside the open pocket watch (0 extra calls!)
  const benchGears = [
    { gx: x - .10, gz: z + .54, gy: 13.596, r: .092, teeth: 14, col: BRASS, hubCol: GOLD, tilt: 0 },
    { gx: x + .04, gz: z + .44, gy: 13.604, r: .066, teeth: 10, col: BRONZE, hubCol: BRASS, tilt: .12 },
  ];
  for (const bg of benchGears) {
    metal.ring(bg.col, bg.gx, bg.gy, bg.gz, bg.r, .013, PI / 2 + bg.tilt, TAU, 24);
    metal.rod(bg.hubCol, bg.gx, bg.gy + .004, bg.gz, bg.r * .28, bg.r * .28, .024, bg.tilt, 0, 12);
    for (let k = 0; k < 4; k++) {
      const a = k * PI / 2 + .35;
      metal.box(bg.col, bg.gx, bg.gy, bg.gz, bg.r * 1.85, .010, .014, bg.tilt, 0, a);
    }
    for (let t = 0; t < bg.teeth; t++) {
      const a = t * TAU / bg.teeth;
      metal.box(GOLD, bg.gx + (bg.r + .014) * Math.cos(a), bg.gy, bg.gz + (bg.r + .014) * Math.sin(a),
        .020, .011, .013, 0, bg.tilt, -a);
    }
  }
  // Miniature brass watchmaker's loupe resting beside the loose gears
  metal.rod(BRONZE, x + .17, 13.628, z + .64, .036, .048, .072, 0, 0, 14);
  metal.ring(GOLD, x + .17, 13.662, z + .64, .037, .006, PI / 2, TAU, 14);
  for (const s of [-1, 1]) {
    metal.box(GOLD, x - .04, 13.607, z - .84 + s * .068, .57, .021, .024, 0, 0, s * .24);
    metal.box(IRON, x - .33, 13.606, z - .84 + s * .109, .092, .019, .017, 0, 0, -s * .64);
  }
  metal.rod(BRASS, x + .24, 13.619, z - .84, .048, .048, .055);
  metal.rod(BRONZE, x + .35, 13.64, z + 1.04, .08, .205, .11);
  metal.rod(GOLD, x + .35, 13.94, z + 1.04, .024, .037, .53);
  metal.ring(BRASS, x + .35, 14.19, z + 1.04, .196, .016);
  glow.gem(0xffad42, x + .30, 14.19, z + 1.04, .19, .111, .305);
  metal.gem(BRASS, x + .30, 14.272, z + 1.04, .178, .066, .301);
}

function clock(group, metal, alloy) {
  const glass = new THREE.Mesh(new THREE.CircleGeometry(1.75, 128), new THREE.MeshBasicMaterial({
    map: dialGlass(), color: new THREE.Color(1.67, 1.54, 1.31), transparent: true, opacity: .96,
  }));
  glass.name = 'XXIV • Zodiac glass';
  glass.rotation.y = PI;
  glass.position.set(0, DIAL_Y, DIAL_Z);
  glass.renderOrder = -2;
  group.add(glass);
  for (const [r, w, c] of [[1.818, .061, BRONZE], [1.765, .034, GOLD], [1.707, .014, BRASS]]) {
    metal.ring(c, 0, DIAL_Y, -37.55, r, w, 0, TAU, 112);
  }
  for (let i = 0; i < 48; i++) {
    const a = i * TAU / 48;
    metal.gem(i % 2 ? GOLD : LAPIS, 1.813 * Math.cos(a), DIAL_Y + 1.813 * Math.sin(a),
      -37.607, i % 2 ? .019 : .041);
  }
  function hand(name, len, w, z) {
    const h = batch();
    h.box(INK, 0, len * .36, 0, w, len * 1.14, .035);
    h.box(GOLD, 0, len * .34, -.021, w * .18, len * .98, .011);
    h.ring(INK, 0, len * .67, 0, w * 1.28, .023);
    h.ring(BRASS, 0, len * .67, -.019, w * 1.28, .006);
    h.rod(INK, 0, len * .90, 0, .001, w * 1.14, len * .25, 0, 0, 6);
    h.gem(INK, 0, -len * .194, 0, w * 1.4, w * 1.4, .026);
    h.gem(GOLD, 0, -len * .194, -.027, w * .86, w * .86, .012);
    const mesh = h.finish(group, name, alloy);
    mesh.position.set(0, DIAL_Y, z);
    return mesh;
  }
  metal.rod(BRONZE, 0, DIAL_Y, -37.655, .135, .135, .292, PI / 2);
  metal.ring(GOLD, 0, DIAL_Y, -37.807, .116, .019);
  metal.gem(RUBY, 0, DIAL_Y, -37.816, .086, .086, .047);
  return [hand('24-hour fleur', .99, .077, -37.585), hand('Minute lance', 1.554, .045, -37.695)];
}

function regulator(group, metal, alloy) {
  const z = -38.67;
  // Graduated brass arc directly below the moving sun.
  for (const r of [.78, .85]) metal.ring(BRASS, 0, FLOOR + .012, z, r, .009, -PI / 2, PI, 60);
  for (let i = -12; i <= 12; i++) {
    const angle = i * PI / 24;
    metal.box(i % 3 ? BRASS : GOLD, .815 * Math.sin(angle), FLOOR + .012, z - .815 * Math.cos(angle),
      .018, .012, i % 3 ? .05 : .119, 0, 0, -angle);
  }
  for (const [r, wire, c] of [[1.52, .075, BRONZE], [1.43, .022, GOLD]]) {
    metal.ring(c, 0, 14.81, z + .18, r, wire, 0, PI, 64);
    for (const s of [-1, 1]) {
      metal.rod(c, s * r, 13.71, z + .18, wire, wire, 2.20);
      metal.rod(BRASS, s * r, 12.74, z + .18, .12, .16, .26);
    }
  }
  metal.rod(BRASS, 0, 16.15, -38.93, .074, .074, .98, PI / 2);
  const bob = batch();
  for (const i of [-1, 0, 1]) bob.rod(i ? GOLD : INK, i * .052, -1.47, 0, .014, .018, 2.94);
  for (const y of [-.29, -1.01, -2.47]) bob.box(BRASS, 0, y, 0, .17, .064, .065);
  bob.rod(BRASS, 0, 0, 0, .128, .128, .135, PI / 2);
  bob.gem(LAPIS, 0, 0, -.064, .083);
  for (let i = 0; i < 32; i++) {
    const a = i * TAU / 32, h = i % 2 ? .105 : .177, r = .197 + h / 2;
    bob.rod(i % 2 ? BRASS : GOLD, -r * Math.sin(a), -3 + r * Math.cos(a), 0, .002, .037, h, 0, a, 5);
  }
  bob.gem(BRASS, 0, -3, 0, .234, .234, .092);
  bob.ring(GOLD, 0, -3, -.044, .222, .022);
  bob.ring(BRONZE, 0, -3, -.079, .15, .012);
  bob.gem(GOLD, 0, -3, -.078, .138, .138, .047);
  bob.gem(LAPIS, 0, -3, -.119, .061, .061, .034);
  const pendulum = bob.finish(group, 'Sunburst pendulum • 3 m', alloy);
  pendulum.position.set(0, 16.15, z);
  return pendulum;
}

function train(group, metal, alloy) {
  const wheels = batch(), gears = [];
  const pitch = .020; // pitch radius per tooth, common module 40 mm
  function wheel(x, y, teeth, sign, phase) {
    const r = teeth * pitch, root = r - .044, inner = root - .106;
    const bone = wheels.pivot('Cog ' + (gears.length + 1) + ' • ' + teeth + 'T', x, y, TRAIN_Z);
    const idx = gears.length;
    const gear = { bone, teeth, sign, phase, x, y };
    gears.push(gear);
    // Rich horological metal contrast: burnished bright teeth, warm brass/iron rims, deeper patinated inner spokes
    const rim = sign > 0 ? BRASS : IRON;
    const spokeCol = sign > 0 ? 0x8f5929 : 0x2b3244;
    const toothCol = sign > 0 ? 0xe8b856 : 0x626e88;
    const face = sign > 0 ? GOLD : BRASS;
    // Open annulus with turned lips on both faces. Taper the flanks for tip clearance.
    const profile = [[inner, -.06], [inner, .06], [root, .06], [root, -.06], [inner, -.06]];
    wheels.add(new THREE.LatheGeometry(profile.reverse().map(p => new THREE.Vector2(...p)), 56),
      rim, 0, 0, 0, 0, PI / 2);
    for (const side of [-1, 1]) {
      wheels.ring(face, 0, 0, side * .061, inner + .012, .012);
      wheels.ring(BRASS, 0, 0, side * .061, root - .015, .009);
    }
    for (let i = 0; i < teeth; i++) {
      const a = TAU * i / teeth;
      const tooth = new THREE.BoxGeometry(.084, .085, .106);
      const pos = tooth.attributes.position;
      for (let j = 0; j < pos.count; j++) {
        if (pos.getX(j) > 0) pos.setY(j, pos.getY(j) * .48);
      }
      tooth.computeVertexNormals();
      wheels.add(tooth, toothCol, (r - .009) * Math.cos(a), (r - .009) * Math.sin(a), 0, a);
      if (i % 2 === 0) {
        wheels.gem(face, (root - .055) * Math.cos(a), (root - .055) * Math.sin(a), -.061, .013);
      }
    }
    const spokes = teeth >= 32 ? 8 : 6;
    for (let i = 0; i < spokes; i++) {
      const a = TAU * i / spokes;
      const sx = inner * .5 * Math.cos(a), sy = inner * .5 * Math.sin(a);
      wheels.box(spokeCol, sx, sy, 0, inner + .029, .059 + .04 * r, .078, a);
      wheels.box(face, sx, sy, -.041, inner, .017, .012, a);
    }
    const hub = .077 + .092 * r;
    wheels.rod(rim, 0, 0, 0, hub, hub, .199, PI / 2, 0, 20);
    wheels.ring(GOLD, 0, 0, -.101, hub * .84, .018);
    wheels.rod(face, 0, 0, -.116, hub * .59, hub * .59, .048, PI / 2, 0, 8);
    wheels.gem(sign > 0 ? RUBY : LAPIS, 0, 0, -.146, hub * .36);

    // 3-Layer Coaxial Mechanical Depth: staggered front (-0.21) & rear (+0.21) coaxial auxiliary pinions on larger shafts!
    if (teeth >= 20 && idx > 0) {
      const zOff = idx % 2 === 1 ? -.21 : .21;
      const auxR = Math.min(.28, r * .44);
      const auxTeeth = teeth >= 36 ? 12 : 10;
      const auxCol = sign > 0 ? BRONZE : BRASS;
      const auxTip = sign > 0 ? GOLD : 0x76829e;
      wheels.ring(auxCol, 0, 0, zOff, auxR, .036, 0, TAU, 24);
      wheels.rod(IRON, 0, 0, zOff * .5, .054, .054, Math.abs(zOff) + .08, PI / 2, 0, 10);
      wheels.rod(auxCol, 0, 0, zOff, hub * .72, hub * .72, .085, PI / 2, 0, 12);
      for (let k = 0; k < 4; k++) {
        const ka = k * PI / 2 + .2;
        wheels.box(spokeCol, 0, 0, zOff, auxR * 1.9, .032, .036, ka);
      }
      for (let t = 0; t < auxTeeth; t++) {
        const ta = TAU * t / auxTeeth;
        wheels.box(auxTip, (auxR + .034) * Math.cos(ta), (auxR + .034) * Math.sin(ta), zOff, .052, .038, .058, ta);
      }
    }

    // Continuous through-going steel arbor spanning front bearing plane to rear bridge + brass retaining collar
    metal.rod(IRON, x, y, TRAIN_Z + .08, .054, .054, .76, PI / 2, 0, 12);
    metal.rod(BRASS, x, y, TRAIN_Z - .31, .088, .096, .062, PI / 2, 0, 12);
    metal.gem(GOLD, x, y, TRAIN_Z - .348, .044);
    return gear;
  }
  const master = wheel(0, 15.81, 16, 1, 0);
  for (const s of [-1, 1]) {
    let prev = master;
    const chain = [];
    for (const [teeth, slope] of [[24, 0], [30, -.73], [40, -1.01], [20, -.28], [42, 1.05]]) {
      const a = s === 1 ? slope : PI - slope;
      const dist = (prev.teeth + teeth) * pitch;
      const x = prev.x + dist * Math.cos(a), y = prev.y + dist * Math.sin(a);
      // At the contact line the two tooth phases must sum to half a turn in tooth space.
      const phase = (a + PI + (prev.teeth * (a - prev.phase) - PI) / teeth) % (TAU / teeth);
      metal.box(IRON, (x + prev.x) / 2, (y + prev.y) / 2, TRAIN_Z + .39, dist + .14, .116, .095, a);
      metal.rod(BRASS, x, y, TRAIN_Z + .39, .116, .116, .16, PI / 2);
      // Front auxiliary bearing clamp strap on alternating spans for crisp 3-plane cage depth!
      if (chain.length === 0 || chain.length === 2 || chain.length === 4) {
        metal.box(0x2d3345, (x + prev.x) / 2, (y + prev.y) / 2, TRAIN_Z - .315, dist + .10, .072, .052, a);
        metal.box(BRASS, (x + prev.x) / 2, (y + prev.y) / 2, TRAIN_Z - .345, dist * .42, .032, .022, a);
      }
      prev = wheel(x, y, teeth, -prev.sign, phase);
      chain.push(prev);
    }
    for (const x of [2.35, 4.12]) {
      metal.rod(IRON, s * x, 14.50, TRAIN_Z + .39, .073, .10, 3.78);
      for (const y of [12.72, 16.24]) metal.rod(BRASS, s * x, y, TRAIN_Z + .39, .14, .20, .214);
    }
    // Front cast-iron frame stanchion & cross tie-bar anchoring the front bearing plane to the rear main frame
    metal.rod(IRON, s * 2.35, 14.50, TRAIN_Z - .32, .052, .068, 3.74, 0, 0, 12);
    for (const y of [12.74, 16.22]) {
      metal.rod(BRASS, s * 2.35, y, TRAIN_Z - .32, .105, .135, .16, 0, 0, 12);
      metal.rod(IRON, s * 2.35, y, TRAIN_Z + .035, .042, .042, .72, PI / 2, 0, 10);
    }
  }
  const anchor = wheels.pivot('Anchor escapement', 0, 16.15, TRAIN_Z - .21);
  for (const s of [-1, 1]) {
    wheels.box(GOLD, s * .181, -.039, 0, .398, .055, .072, -s * .24);
    wheels.box(BRASS, s * .334, -.149, .046, .058, .185, .163, -s * .34);
    wheels.box(RUBY, s * .296, -.226, .125, .076, .063, .072, -s * .45);
  }
  wheels.gem(GOLD, 0, 0, -.045, .071);
  wheels.finish(group, 'Twin trains • 11 meshed wheels and anchor', alloy);
  return { gears, anchor };
}

function carillon(group, metal, alloy) {
  const casting = batch(), bells = [];
  // Inner and outer sections share a rolled lip, with the mouth left open.
  const section = [[0, -.165], [.075, -.18], [.114, -.245], [.139, -.388], [.207, -.51],
    [.236, -.514], [.237, -.484], [.203, -.45], [.164, -.37], [.14, -.22], [.115, -.163],
    [.068, -.131], [.053, -.092], [0, -.092]];
  // Rich antique oxidized-bronze color-temperature variation across the 6 bells (aged patinated bass -> burnished treble)
  const bellTones = [0x6c482b, 0x855532, 0x9e6638, 0x765031, 0xb4743c, 0xc88440];
  for (let i = 0; i < 6; i++) {
    const x = (i < 3 ? -1 : 1) * (1.10 + (i < 3 ? 2 - i : i - 3) * .84);
    const z = YOKE_Z, y = 15.746, scale = 1.18 - i * .066;
    metal.box(BRONZE, x, 15.85, z, .129, .26, .29);
    metal.rod(GOLD, x, y, z, .045, .045, .34, PI / 2);
    const body = casting.pivot('Carillon ' + (i + 1), x, y, z);
    casting.ring(GOLD, 0, -.061, 0, .065, .019);
    casting.add(new THREE.LatheGeometry(section.map(([r, h]) => new THREE.Vector2(r * scale, h * scale)), 40),
      bellTones[i], 0, 0, 0);
    // Subtle aged verdigris-patina collar fillet on the two deepest antique bass bells for metallic contrast
    if (i < 2) {
      casting.ring(0x4a6254, 0, -.175 * scale, 0, .126 * scale, .011, PI / 2);
    }
    for (const [h, r] of [[.215, .14], [.435, .197], [.486, .236]]) {
      casting.ring(i < 2 ? BRASS : GOLD, 0, -h * scale, 0, r * scale, .010, PI / 2);
    }
    for (let j = 0; j < 8; j++) {
      const a = j * TAU / 8;
      casting.gem(j % 2 ? BRASS : GOLD, .156 * scale * Math.sin(a), -.322 * scale,
        .156 * scale * Math.cos(a), .019, .045, .019);
    }
    const tongue = casting.pivot('Clapper ' + (i + 1), x, y, z);
    casting.rod(IRON, 0, -.348 * scale, 0, .014, .018, .376 * scale);
    casting.gem(BRASS, 0, -.535 * scale, 0, .053 * scale);
    bells.push({ body, tongue });
  }
  casting.finish(group, 'Royal bronze carillon', alloy);
  return bells;
}

// Feathered slices through the shaft, tapering vertically as it reaches the floor.
function sunlight(group) {
  const layers = [];
  for (let i = -4; i <= 4; i++) {
    const f = i / 5, w = Math.sqrt(1 - f * f);
    const g = new THREE.PlaneGeometry(1, 1);
    g.attributes.position.set([
      -1.62 * w, DIAL_Y + f * 1.64, -37.53, 1.62 * w, DIAL_Y + f * 1.64, -37.53,
      -1.1 - 2.04 * w, 12.74 + .13 * f, -42.52 - f, -1.1 + 2.04 * w, 12.74 + .13 * f, -42.52 - f,
    ]);
    layers.push(g);
  }
  const beam = new THREE.Mesh(mergeGeometries(layers), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `
      varying vec2 vBeam;
      void main() {
        vBeam = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vBeam;
      void main() {
        float across = vBeam.x * 2.0 - 1.0;
        float veil = (1.0 - smoothstep(0.32, 1.0, abs(across))) * smoothstep(0.0, 0.88, vBeam.y);
        float ribs = 0.72 + 0.18 * sin(across * 23.0) + 0.10 * cos(across * 51.0);
        gl_FragColor = vec4(1.74, 0.95, 0.33, 0.018 * veil * ribs);
      }`,
  }));
  beam.name = 'Amber shafts through the tracery';
  group.add(beam);
  for (const part of layers) part.dispose();
}

function stardust(group) {
  const rng = mulberry32(2406), dust = 248, count = dust + 354;
  const seeds = Array.from({ length: count }, () => [rng(), rng(), rng(), rng()]);
  const geo = new THREE.BufferGeometry();
  const points = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  for (let i = dust; i < count; i++) points.setXYZ(i, 0, 15.89, TRAIN_Z - .32);
  const sparkle = new THREE.BufferAttribute(new Float32Array(count * 2), 2).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', points);
  geo.setAttribute('aSpark', sparkle);
  const stars = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec2 aSpark;
      varying vec2 vSpark;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp((10.0 + 24.0 * aSpark.y) / max(0.2, -eye.z), 1.0, 18.0);
        vSpark = aSpark;
      }`,
    fragmentShader: `
      varying vec2 vSpark;
      void main() {
        vec2 p = abs(gl_PointCoord * 2.0 - 1.0);
        float d = dot(p,p);
        float glow = exp(-5.0 * d) + vSpark.y * 0.48 * exp(-14.0 * min(p.x, p.y));
        float fade = (1.0 - smoothstep(0.36, 1.0, d)) * min(glow, 1.0);
        gl_FragColor = vec4(1.68 + 0.39 * vSpark.y, 1.07, 0.41, fade * vSpark.x);
      }`,
  }));
  stars.name = 'Sun dust • carillon cascade';
  stars.frustumCulled = false;
  stars.renderOrder = 1;
  group.add(stars);
  return (time, age, strength) => {
    const n = strength > 0 ? count : dust;
    geo.setDrawRange(0, n);
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = seeds[i];
      if (i < dust) {
        const u = .06 + .84 * a;
        const r = Math.sqrt(b), theta = TAU * c + .11 * time;
        points.setXYZ(i, -1.1 * u + 1.58 * r * Math.cos(theta),
          DIAL_Y - 1.78 * u + (1 - u) * 1.53 * r * Math.sin(theta), -37.56 - 4.95 * u);
        sparkle.setXY(i, .27 + .23 * Math.sin(3 * time + d * TAU), 0);
      } else {
        const cycle = age * (.55 + .39 * b) + a, u = cycle % 1;
        const phi = TAU * c + Math.floor(cycle) * 2.4;
        const radius = .12 + (.39 + d) * u;
        points.setXYZ(i, radius * Math.cos(phi) + .12 * Math.sin(9 * u + phi),
          15.89 + .27 * u - 3.46 * u * u, TRAIN_Z - .32 - u * (1.18 + Math.sin(phi)));
        const fade = cycle < 1 ? 0 : smooth(0, .08, u) * (1 - smooth(.73, 1, u));
        sparkle.setXY(i, strength * fade, .45 + .55 * d);
      }
    }
    points.needsUpdate = sparkle.needsUpdate = true;
  };
}

// Integral of a raised-cosine ramp, plateau, and mirrored release. Evaluating from time
// keeps meshing and final phase exact even across dropped frames and camera cuts.
const ENCORE = 6, RAMP = .86;
function surgeTime(age) {
  const a = clamp(age, 0, ENCORE);
  const ramp = u => .5 * (u - RAMP / PI * Math.sin(PI * u / RAMP));
  if (a < RAMP) return ramp(a);
  if (a > ENCORE - RAMP) return ENCORE - RAMP - ramp(ENCORE - a);
  return a - .5 * RAMP;
}

export function buildClocktowerInterior(scene, palaceTextures = null) {
  const group = new THREE.Group();
  group.name = 'Royal Astronomical Clocktower';
  const metal = batch(), glow = batch();
  const alloy = standard({ metalness: .73, roughness: .30, envMapIntensity: .92, emissive: 0x100904 });
  const wood = chamber(group, palaceTextures, metal, glow);
  workbench(group, wood, metal, glow);
  const [hour, minute] = clock(group, metal, alloy);
  const pendulum = regulator(group, metal, alloy);
  const { gears, anchor } = train(group, metal, alloy);
  const bells = carillon(group, metal, alloy);
  wood.finish(group, 'Oak braces, yoke and watchmaker’s bench', standard({ roughness: .52 }));
  metal.finish(group, 'Chased brass, steel and cabochons', alloy);
  glow.finish(group, 'Oil lamp glass', new THREE.MeshBasicMaterial({
    vertexColors: true, color: new THREE.Color(1.84, 1.61, 1.29),
  }));
  sunlight(group);
  const animateDust = stardust(group);

  const clocktowerLight = new THREE.PointLight(0xffc882, 0, 10.2, 1.65);
  clocktowerLight.position.set(.84, 14.72, -41.30);
  const clocktowerGoboSpot = new THREE.SpotLight(0xffcf82, 0, 9.8, .68, .16, 1.46);
  clocktowerGoboSpot.position.set(-1.03, 15.94, -37.62);
  clocktowerGoboSpot.target.position.set(-1.08, FLOOR, -41.52);
  clocktowerGoboSpot.castShadow = false;
  clocktowerGoboSpot.map = dialCookie(clocktowerGoboSpot);
  group.add(clocktowerLight, clocktowerGoboSpot, clocktowerGoboSpot.target);
  const lights = { clocktowerLight, clocktowerGoboSpot };

  const hitTargets = [];
  const prop = { room: 'clocktower', kind: 'carillon' };
  const hidden = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
  function target(name, x, y, z, w, h, d) {
    const hit = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hidden);
    hit.name = name;
    hit.position.set(x, y, z);
    hit.userData.palaceProp = hit.userData.indoorProp = prop;
    group.add(hit);
    hitTargets.push(hit);
  }
  target('Master escapement', 0, 15.81, -39.31, 1.06, .96, .65);
  target('Regulator', 0, 14.36, -38.68, .42, 2.16, .26);
  for (const s of [-1, 1]) target('Bell bank', 1.94 * s, 15.44, YOKE_Z, 2.46, .90, .73);

  let time = 0, started = Infinity, accumulated = 0;
  let roomId = null;
  function setActiveRoom(id) {
    roomId = id;
    const inside = id === CLOCKTOWER_ROOM.id;
    group.visible = clocktowerLight.visible = clocktowerGoboSpot.visible = inside;
    clocktowerLight.intensity = inside ? 11.4 : 0;
    clocktowerGoboSpot.intensity = inside ? 122 : 0;
  }

  function triggerProp(which = 'carillon', now = time) {
    const kind = typeof which === 'string' ? which : which?.kind;
    if (which?.room && which.room !== CLOCKTOWER_ROOM.id) return false;
    if (kind !== 'carillon' && kind !== 'clocktower:carillon') return false;
    const when = Number.isFinite(now) ? now : time;
    accumulated += surgeTime(when - started);
    started = when;
    return true;
  }

  function update(t, dt, intro, activeRoomId) {
    // The original palace loop calls update(t, dt, roomId, cameraState, pixel).
    const id = typeof activeRoomId === 'string' ? activeRoomId
      : typeof intro === 'string' ? intro
      : arguments.length >= 4 || intro === null ? null : roomId;
    if (id !== roomId) setActiveRoom(id);
    if (Number.isFinite(t)) time = t;
    const age = time - started;
    const strength = age >= 0 && age < ENCORE
      ? smooth(0, RAMP, age) * (1 - smooth(ENCORE - RAMP, ENCORE, age)) : 0;
    const drive = time + 1.6 * (accumulated + surgeTime(age));
    const natural = Math.sqrt(9.81 / 3);
    const swing = time * natural;
    // A tooth passes each half-period. Adjacent wheels share the same signed pitch travel.
    const rotation = 2 * natural * drive;
    for (const g of gears) g.bone.rotation.z = g.phase + g.sign * rotation / g.teeth;
    anchor.rotation.z = .138 * Math.tanh(5.3 * Math.sin(natural * drive));
    pendulum.rotation.z = 11 * PI / 180 * Math.sin(swing);
    const seconds = 20 * 3600 + 10 * 60 + time;
    hour.rotation.z = TAU * seconds / 86400;
    minute.rotation.z = TAU * seconds / 3600;
    for (let i = 0; i < bells.length; i++) {
      const local = age - i * .245;
      const u = local > 0 ? local % 1.84 : 0;
      const pulse = smooth(0, .16, u) * (1 - smooth(.58, 1.84, u)) * (1 - smooth(5.16, ENCORE, age));
      const arc = pulse * Math.sin(u * TAU * 1.24);
      const { body, tongue } = bells[i];
      body.rotation.z = .39 * arc;
      body.rotation.x = .23 * arc;
      tongue.rotation.z = .32 * pulse * Math.sin(u * TAU * 1.24 - .65);
      tongue.rotation.x = .15 * arc;
    }
    if (roomId === CLOCKTOWER_ROOM.id) {
      clocktowerLight.intensity = 11.4 + .24 * Math.sin(6.3 * time) + 2.6 * strength;
      clocktowerGoboSpot.intensity = 122 + 18 * strength;
    }
    animateDust(time, age, strength);
  }

  setActiveRoom(null);
  update(0, 0, 0, null);
  scene.add(group);
  group.updateMatrixWorld(true);
  const stats = { drawCalls: 0, triangles: 0, gears: gears.length, bells: bells.length };
  group.traverse(obj => {
    if (!obj.material?.visible) return;
    if (obj.isMesh || obj.isPoints) stats.drawCalls++;
    if (obj.isMesh) stats.triangles += (obj.geometry.index?.count ?? obj.geometry.attributes.position.count) / 3;
  });
  return {
    group, room: CLOCKTOWER_ROOM, hitTargets, pickables: hitTargets, lights,
    setActiveRoom, triggerProp, update, stats,
  };
}
