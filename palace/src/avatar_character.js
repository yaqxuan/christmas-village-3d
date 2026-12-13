// Storybook "Winter Palace Little Traveler" playable avatar for palace_v21.
// Height ~1.68m, boot soles planted cleanly at local y = 0, facing local -Z (yaw = 0 -> -Z).
// Budget: <= 12 draw calls (12 total: 11 meshes + 1 Points batch), <= 4,000 tris,
// zero dynamic scene lights (zero shader recompilation; ground warm pool driven via env.pools),
// standard/basic/shader materials only.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, damp, mix, mulberry32, smooth } from './util.js';

const TAU = Math.PI * 2;
const EYE_OFFSET = 1.52;
const HIP_Y = 0.64;
const MAX_HEAD_PITCH = (22 * Math.PI) / 180; // +/- 22 deg

// Palette harmonized with the Winter Palace courtyard, sapphire ice, and golden halls.
const PAL = {
  coat: 0x9b1b3b,       // royal burgundy-crimson velvet
  coatDeep: 0x69112a,   // shaded wine pleats & belt
  coatLight: 0xb72448,  // warm velvet shoulder/beret highlight
  fur: 0xf7f0e2,        // plush ivory cream trim
  furShade: 0xe6dac4,   // soft fur underside
  scarf: 0x1e4c9a,      // royal winter sapphire knit
  scarfDark: 0x14336d,  // indigo ribbed knit shadow
  goldTrim: 0xf0c25e,   // embroidered warm gold stripe
  skin: 0xffddc4,       // warm porcelain-peach skin
  nose: 0xf6b99c,       // gentle button nose
  cheek: 0xf48a8d,      // winter rosy blush
  lip: 0xb84357,        // warm smile
  eye: 0x1b1528,        // deep espresso-indigo iris
  brow: 0x3b1f19,       // chestnut lash/brow
  catchlight: 0xffffff, // crisp eye sparkle
  hair: 0x4f2a1d,       // warm chestnut waves
  hairDark: 0x361b12,   // under-curl depth
  trouser: 0x222744,    // cozy winter indigo leggings
  boot: 0x5c2e22,       // polished mahogany winter leather
  sole: 0x23191b,       // dark boot sole
  mitten: 0x5e1932,     // wine winter mittens
};

const _tmpColor = new THREE.Color();

function paintGeometry(geo, hex) {
  const g = geo.index ? geo : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  if (!g.attributes.normal) g.computeVertexNormals();
  const count = g.attributes.position.count;
  const arr = new Float32Array(count * 3);
  _tmpColor.setHex(hex);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = _tmpColor.r;
    arr[i * 3 + 1] = _tmpColor.g;
    arr[i * 3 + 2] = _tmpColor.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

function mergePainted(parts) {
  const normalized = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p.clone();
    if (g.attributes.uv) g.deleteAttribute('uv');
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.color) paintGeometry(g, 0xffffff);
    p.dispose();
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) throw new Error('avatar_character: mergeGeometries failed');
  merged.computeBoundingSphere();
  return merged;
}

function mergePlain(parts) {
  const normalized = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p.clone();
    if (g.attributes.uv) g.deleteAttribute('uv');
    if (!g.attributes.normal) g.computeVertexNormals();
    p.dispose();
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) throw new Error('avatar_character: mergePlain failed');
  merged.computeBoundingSphere();
  return merged;
}

function spherePart(hex, x, y, z, sx, sy, sz, ws = 8, hs = 6, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.SphereGeometry(1, ws, hs);
  g.scale(sx, sy, sz);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return paintGeometry(g, hex);
}

function lathePart(hex, profile, seg = 14, sx = 1, sy = 1, sz = 1, tx = 0, ty = 0, tz = 0) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y));
  const g = new THREE.LatheGeometry(pts, seg);
  if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
  if (tx || ty || tz) g.translate(tx, ty, tz);
  g.computeVertexNormals();
  return paintGeometry(g, hex);
}

function torusPart(hex, r, tube, radialSeg, tubSeg, x, y, z, rx = Math.PI * 0.5, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const g = new THREE.TorusGeometry(r, tube, radialSeg, tubSeg);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return paintGeometry(g, hex);
}

function boxPart(hex, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return paintGeometry(g, hex);
}

function tubePart(hex, pts, radius, tubSeg = 6, radSeg = 4) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const g = new THREE.TubeGeometry(curve, tubSeg, radius, radSeg, false);
  return paintGeometry(g, hex);
}

function buildTorsoGeometry() {
  const parts = [];
  // Tailored flared A-line royal winter coat (local y=0 is hip/pelvis at world y=0.64)
  // Hem sits at local y=-0.16 (world y=0.48), shoulders at y=+0.54 (world y=1.18)
  const coatProfile = [
    [0.0, -0.155],
    [0.242, -0.155],
    [0.250, -0.11],
    [0.205, 0.04],
    [0.152, 0.225],  // nipped waist
    [0.184, 0.375],  // chest
    [0.202, 0.495],  // shoulders
    [0.145, 0.545],  // collar slope
    [0.0, 0.57],
  ];
  parts.push(lathePart(PAL.coat, coatProfile, 12, 1.0, 1.0, 0.84));

  // Layered winter shoulder mantle / capelet (covers upper shoulders y=0.405..0.57, keeping chest buttons & belt crisp)
  const capeProfile = [
    [0.214, 0.405],
    [0.214, 0.475],
    [0.198, 0.525],
    [0.112, 0.568],
  ];
  parts.push(lathePart(PAL.coatLight, capeProfile, 12, 1.02, 1.0, 0.88));

  // Plush ivory cream fur trim on capelet edge, coat hem, and collar
  parts.push(torusPart(PAL.fur, 0.214, 0.020, 4, 12, 0, 0.405, 0, Math.PI * 0.5, 0, 0, 1.02, 1.0, 0.88));
  parts.push(torusPart(PAL.fur, 0.248, 0.031, 4, 12, 0, -0.148, 0, Math.PI * 0.5, 0, 0, 1.0, 1.0, 0.84));
  parts.push(torusPart(PAL.furShade, 0.182, 0.032, 4, 10, 0, 0.550, 0, Math.PI * 0.5, 0, 0, 1.0, 0.85, 0.90));

  // Front ivory fur placket strip along lower coat skirt (-Z, cleanly flush with A-line flare)
  parts.push(boxPart(PAL.fur, 0.044, 0.36, 0.026, 0, 0.035, -0.178, -0.215, 0, 0));
  // Upper chest placket strip between waist belt and capelet edge
  parts.push(boxPart(PAL.fur, 0.038, 0.165, 0.024, 0, 0.318, -0.148, 0.14, 0, 0));

  // Deep burgundy-wine cinch belt around waist (local y = 0.225)
  parts.push(lathePart(PAL.coatDeep, [[0.158, 0.194], [0.163, 0.225], [0.160, 0.256]], 12, 1.02, 1.0, 0.86));

  // Cozy knitted royal sapphire neck scarf collar + gold stripe
  parts.push(torusPart(PAL.scarf, 0.125, 0.045, 4, 12, 0, 0.585, 0, Math.PI * 0.5, 0, 0, 1.05, 0.92, 1.02));
  parts.push(torusPart(PAL.goldTrim, 0.132, 0.011, 3, 12, 0, 0.562, 0, Math.PI * 0.5, 0, 0, 1.05, 1.0, 1.02));

  return mergePainted(parts);
}

function buildTorsoGoldGeometry() {
  const parts = [];
  // Double-breasted royal gold buttons on chest & upper skirt (-Z, outside coat surface)
  const btnRows = [
    { y: 0.135, x: 0.052, z: -0.160 },
    { y: 0.290, x: 0.046, z: -0.150 },
    { y: 0.355, x: 0.052, z: -0.162 },
  ];
  for (const s of [-1, 1]) {
    for (const r of btnRows) {
      const g = new THREE.SphereGeometry(0.014, 5, 3);
      g.scale(1, 1, 0.55);
      g.translate(s * r.x, r.y, r.z);
      parts.push(g);
    }
  }
  // Ornate front waist belt buckle (-Z)
  const buckle = new THREE.TorusGeometry(0.033, 0.008, 3, 8);
  buckle.scale(1.18, 0.86, 0.65);
  buckle.translate(0, 0.225, -0.146);
  parts.push(buckle);

  // Regal back half-belt golden clasp (+Z, catches warm light in 3rd-back view)
  const backBar = new THREE.BoxGeometry(0.115, 0.022, 0.016);
  backBar.translate(0, 0.225, 0.146);
  parts.push(backBar);
  for (const s of [-1, 1]) {
    const stud = new THREE.SphereGeometry(0.014, 5, 3);
    stud.translate(s * 0.056, 0.225, 0.148);
    parts.push(stud);
  }

  // Front cloak medallion clasp at capelet throat (-Z)
  const clasp = new THREE.SphereGeometry(0.024, 5, 3);
  clasp.scale(1.0, 1.0, 0.52);
  clasp.translate(0, 0.505, -0.186);
  parts.push(clasp);

  // Embroidered gold hem braid just above fur trim
  const braid = new THREE.TorusGeometry(0.242, 0.0085, 3, 12);
  braid.rotateX(Math.PI * 0.5);
  braid.scale(1.0, 1.0, 0.84);
  braid.translate(0, -0.106, 0);
  parts.push(braid);

  return mergePlain(parts);
}

function buildHeadGeometry() {
  const parts = [];
  // Local y=0 is neck pivot (world y=1.26). Face center at local y=0.17 (world y=1.43).
  // Warm neck stub
  parts.push(lathePart(PAL.skin, [[0.056, -0.02], [0.054, 0.065]], 6));

  // Sculpted storybook head (smooth rounded porcelain silhouette)
  parts.push(spherePart(PAL.skin, 0, 0.172, -0.006, 0.144, 0.152, 0.142, 14, 9));

  // Cozy chestnut hair dome covering back (+Z), crown, and framing the face gracefully
  parts.push(spherePart(PAL.hair, 0, 0.184, 0.024, 0.154, 0.158, 0.144, 12, 7));
  // Lower hair waves at nape of neck (+Z) so back view is soft & cute
  parts.push(spherePart(PAL.hairDark, 0, 0.088, 0.068, 0.132, 0.084, 0.095, 8, 5));
  // Side framing cheek locks
  for (const s of [-1, 1]) {
    parts.push(spherePart(PAL.hair, s * 0.128, 0.136, -0.022, 0.042, 0.096, 0.062, 6, 4, 0.12, 0, -s * 0.15));
    // Tiny rounded ears peeking near side locks
    parts.push(spherePart(PAL.skin, s * 0.138, 0.156, -0.008, 0.022, 0.028, 0.018, 4, 3));
  }
  // Soft parted front bangs above eyebrows (-Z)
  parts.push(spherePart(PAL.hair, -0.062, 0.252, -0.106, 0.068, 0.036, 0.042, 5, 3, 0.25, 0.28, 0.24));
  parts.push(spherePart(PAL.hair, 0.058, 0.254, -0.108, 0.072, 0.036, 0.042, 5, 3, 0.25, -0.26, -0.22));
  parts.push(spherePart(PAL.hairDark, 0.002, 0.268, -0.114, 0.052, 0.028, 0.032, 5, 3));

  // Expressive storybook face on -Z side
  for (const s of [-1, 1]) {
    // Dark glossy iris ovals
    parts.push(spherePart(PAL.eye, s * 0.052, 0.172, -0.135, 0.018, 0.024, 0.011, 7, 4, 0, -s * 0.28, 0));
    // Primary bright white catchlight + secondary tiny sparkle dot
    parts.push(spherePart(PAL.catchlight, s * 0.052 - 0.006, 0.181, -0.145, 0.0068, 0.0076, 0.0045, 4, 3));
    parts.push(spherePart(PAL.catchlight, s * 0.052 + 0.006, 0.164, -0.144, 0.0036, 0.0038, 0.003, 4, 2));
    // Delicate expressive upper brow / lash curve
    parts.push(boxPart(PAL.brow, 0.042, 0.0085, 0.009, s * 0.054, 0.207, -0.132, 0.10, -s * 0.26, -s * 0.14));
    // Soft winter rosy cheeks
    parts.push(spherePart(PAL.cheek, s * 0.082, 0.128, -0.124, 0.028, 0.016, 0.009, 5, 3, 0, -s * 0.42, 0));
  }
  // Gentle little button nose & warm smile
  parts.push(spherePart(PAL.nose, 0, 0.144, -0.148, 0.013, 0.011, 0.011, 4, 3));
  parts.push(tubePart(PAL.lip, [
    [-0.026, 0.114, -0.136],
    [0, 0.105, -0.142],
    [0.026, 0.114, -0.136],
  ], 0.0048, 4, 3));

  // Jaunty European winter knitted beret + ribbed sapphire band + fluffy ivory pom-pom
  // Tilted gently so the silhouette is lively from every angle; pom-pom top reaches world ~1.68m!
  const tilt = new THREE.Matrix4()
    .makeTranslation(0, 0.240, 0.014)
    .multiply(new THREE.Matrix4().makeRotationZ(-0.14))
    .multiply(new THREE.Matrix4().makeRotationX(0.11));

  const hatParts = [
    // Ribbed royal sapphire headband cuff
    torusPart(PAL.scarfDark, 0.148, 0.026, 4, 12, 0, 0.006, 0, Math.PI * 0.5, 0, 0, 1.0, 1.0, 1.02),
    // Thin golden trim piping on cuff
    torusPart(PAL.goldTrim, 0.155, 0.007, 3, 12, 0, -0.008, 0, Math.PI * 0.5, 0, 0, 1.0, 1.0, 1.02),
    // Soft sculpted beret dome
    spherePart(PAL.coatLight, -0.012, 0.066, 0.008, 0.184, 0.090, 0.180, 12, 6),
    // Fluffy ivory cream pom-pom atop crown (world ~1.685m)
    spherePart(PAL.fur, -0.022, 0.146, 0.012, 0.045, 0.043, 0.045, 7, 5),
    // Charming little golden star brooch pinned to front-left of beret (-Z)
    spherePart(PAL.goldTrim, -0.072, 0.034, -0.155, 0.022, 0.022, 0.010, 5, 3, 0, 0.38, 0),
  ];
  for (const hp of hatParts) {
    hp.applyMatrix4(tilt);
    parts.push(hp);
  }

  return mergePainted(parts);
}

function buildArmGeometry(side) {
  // Pivot at shoulder (0, 0, 0); hangs down -Y to wrist at -0.35 and mitten tip at -0.44
  const parts = [];
  // Puffy coat shoulder cap
  parts.push(spherePart(PAL.coat, 0, -0.02, 0, 0.072, 0.078, 0.072, 7, 4));
  // Tapered winter coat sleeve
  parts.push(lathePart(PAL.coat, [
    [0.052, -0.335],
    [0.058, -0.18],
    [0.066, -0.03],
  ], 8));
  // Gold embroidered cuff band
  parts.push(torusPart(PAL.goldTrim, 0.056, 0.007, 3, 8, 0, -0.295, 0));
  // Plush ivory fur cuff at wrist
  parts.push(torusPart(PAL.fur, 0.058, 0.022, 4, 8, 0, -0.34, 0));
  // Warm winter mitten + inner thumb
  parts.push(spherePart(PAL.mitten, 0, -0.402, -0.012, 0.045, 0.056, 0.048, 7, 4));
  parts.push(spherePart(PAL.mitten, -side * 0.036, -0.388, -0.034, 0.020, 0.028, 0.022, 4, 3, 0.25, 0, side * 0.35));
  return mergePainted(parts);
}

function buildLegGeometry(side) {
  // Pivot at hip (0, 0, 0) located at world y = HIP_Y (0.64).
  // Boot outsole bottom sits EXACTLY at local y = -HIP_Y (-0.64) -> world y = 0.000!
  const parts = [];
  // Upper warm winter trouser leg
  parts.push(lathePart(PAL.trouser, [
    [0.050, -0.34],
    [0.058, -0.18],
    [0.066, -0.02],
  ], 8));
  // Plush ivory fur boot collar cuff
  parts.push(torusPart(PAL.fur, 0.058, 0.022, 4, 8, 0, -0.345, 0));
  // Mahogany leather boot shaft
  parts.push(lathePart(PAL.boot, [
    [0.054, -0.575],
    [0.052, -0.46],
    [0.058, -0.355],
  ], 8));
  // Rounded winter boot vamp & toe pointing toward -Z
  parts.push(spherePart(PAL.boot, 0, -0.585, -0.038, 0.058, 0.046, 0.104, 7, 4));
  // Flat sturdy boot outsole resting precisely at y = -0.640 (half-height 0.014 centered at -0.626)
  parts.push(boxPart(PAL.sole, 0.114, 0.028, 0.205, 0, -0.626, -0.036));
  // Tiny golden ankle buckle on outer side
  parts.push(boxPart(PAL.goldTrim, 0.014, 0.022, 0.028, side * 0.058, -0.415, -0.005));
  return mergePainted(parts);
}

function buildFlowingScarfSkinned(material) {
  // Two graceful overlapping knitted scarf tails (long main tail + shorter companion tail)
  // driven by a 7-bone skeleton inside ONE single SkinnedMesh draw call!
  const rootBone = new THREE.Bone();
  rootBone.position.set(0, 0.565, 0.155); // back of neck scarf on torsoGroup

  // Main tail chain (left-center back, 4 segments totaling ~0.56m, curving outside capelet)
  const mainBones = [rootBone];
  const mainOffsets = [
    [-0.045, -0.025, 0.045],
    [0, -0.14, 0.032],
    [0, -0.14, 0.008],
    [0, -0.14, 0.006],
  ];
  for (let i = 0; i < mainOffsets.length; i++) {
    const b = new THREE.Bone();
    b.position.set(...mainOffsets[i]);
    mainBones[i].add(b);
    mainBones.push(b);
  }

  // Companion shorter tail chain (right-center back, 2 segments totaling ~0.34m)
  const sideBones = [rootBone];
  const sideOffsets = [
    [0.048, -0.028, 0.048],
    [0.008, -0.155, 0.026],
  ];
  for (let i = 0; i < sideOffsets.length; i++) {
    const b = new THREE.Bone();
    b.position.set(...sideOffsets[i]);
    sideBones[i].add(b);
    sideBones.push(b);
  }

  const bones = [...mainBones, sideBones[1], sideBones[2]];
  // Bone indices: 0=root, 1..4=main1..4, 5=side1, 6=side2

  const parts = [];
  function addSkinnedRibbon(chainIndices, width, length, thickness, xOff, yOff, zStart, zClear, segs) {
    const g = new THREE.BoxGeometry(width, length, thickness, 2, segs, 1);
    g.translate(xOff, yOff - length * 0.5, zStart);
    if (g.attributes.uv) g.deleteAttribute('uv');
    const pos = g.attributes.position;
    const n = pos.count;
    const colors = new Float32Array(n * 3);
    const skinIdx = new Uint16Array(n * 4);
    const skinWgt = new Float32Array(n * 4);
    const colMain = new THREE.Color(PAL.scarf);
    const colDark = new THREE.Color(PAL.scarfDark);
    const colGold = new THREE.Color(PAL.goldTrim);
    const colFur = new THREE.Color(PAL.fur);

    const lastStep = chainIndices.length - 1;
    for (let i = 0; i < n; i++) {
      const py = pos.getY(i);
      const px = pos.getX(i);
      const pz = pos.getZ(i);
      const v = clamp((yOff - py) / length, 0, 1); // 0 at top, 1 at bottom tip

      // Gentle flare wider toward bottom tip + smooth curve over the capelet back (+Z)
      const flare = 1 + 0.24 * v;
      pos.setX(i, xOff + (px - xOff) * flare);
      const drapeZ = zClear * smooth(0.0, 0.36, v) + 0.015 * v;
      pos.setZ(i, pz + drapeZ);

      // Color stripes near tip: golden band + cream knitted border
      let c = colMain;
      if (v > 0.78 && v < 0.90) c = colGold;
      else if (v >= 0.90) c = colFur;
      else if (Math.abs(px - xOff) > width * 0.42) c = colDark;
      c.toArray(colors, i * 3);

      // Smooth linear blend between consecutive chain bones
      const f = v * lastStep;
      const k0 = Math.min(lastStep, Math.floor(f));
      const k1 = Math.min(lastStep, k0 + 1);
      const w1 = f - k0;
      const w0 = 1 - w1;
      skinIdx[i * 4] = chainIndices[k0];
      skinIdx[i * 4 + 1] = chainIndices[k1];
      skinWgt[i * 4] = w0;
      skinWgt[i * 4 + 1] = w1;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(skinIdx, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(skinWgt, 4));
    g.computeVertexNormals();
    parts.push(g);
  }

  addSkinnedRibbon([0, 1, 2, 3, 4], 0.092, 0.56, 0.018, -0.045, 0.555, 0.168, 0.068, 6);
  addSkinnedRibbon([0, 5, 6], 0.076, 0.34, 0.016, 0.048, 0.550, 0.165, 0.066, 4);

  const nonIdx = parts.map((p) => {
    const ni = p.index ? p.toNonIndexed() : p;
    if (ni !== p) p.dispose();
    return ni;
  });
  const geo = mergeGeometries(nonIdx, false);
  for (const g of nonIdx) g.dispose();

  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.name = 'AvatarScarfTail';
  mesh.frustumCulled = false;

  // Bind skeleton at rest pose using temporary hierarchy update
  const bindHost = new THREE.Group();
  bindHost.add(rootBone);
  bindHost.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  mesh.add(rootBone);
  mesh.bind(skeleton);

  return { mesh, rootBone, mainBones, sideBones };
}

function buildLanternParts() {
  // Pivot (0, 0, 0) = top handle ring gripped by right mitten; hangs down to y = -0.265
  const frameParts = [];
  // Top hanging ring
  const ring = new THREE.TorusGeometry(0.025, 0.0052, 4, 8);
  ring.translate(0, -0.018, 0);
  frameParts.push(ring);

  // Hexagonal domed brass cap & chimney
  const cap = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, -0.040),
    new THREE.Vector2(0.022, -0.046),
    new THREE.Vector2(0.032, -0.062),
    new THREE.Vector2(0.072, -0.088),
    new THREE.Vector2(0.074, -0.098),
    new THREE.Vector2(0.056, -0.098),
  ], 6);
  frameParts.push(cap);

  // Hexagonal brass base + ornamental finial tip
  const base = new THREE.LatheGeometry([
    new THREE.Vector2(0.056, -0.214),
    new THREE.Vector2(0.072, -0.218),
    new THREE.Vector2(0.068, -0.236),
    new THREE.Vector2(0.022, -0.252),
    new THREE.Vector2(0.0, -0.264),
  ], 6);
  frameParts.push(base);

  // Six slender brass corner mullions (open-ended so hidden caps cost 0 tris)
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    const post = new THREE.CylinderGeometry(0.0048, 0.0052, 0.122, 4, 1, true);
    post.translate(Math.sin(a) * 0.061, -0.156, Math.cos(a) * 0.061);
    frameParts.push(post);
  }
  const frameGeo = mergePlain(frameParts);

  // Glowing warm glass panes (6-sided softly tapered lantern chamber)
  const glassGeo = new THREE.CylinderGeometry(0.053, 0.049, 0.114, 6, 1, false);
  glassGeo.translate(0, -0.156, 0);

  return { frameGeo, glassGeo };
}

function createLanternGlowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vLocalPos;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vLocalPos = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform float uIntensity;
      varying vec3 vLocalPos;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        float h = clamp((vLocalPos.y + 0.213) / 0.114, 0.0, 1.0);
        float flicker = 0.93 + 0.045 * sin(uTime * 7.3) + 0.025 * sin(uTime * 13.7 + 1.4);
        float flameBand = exp(-pow((h - 0.44) * 3.1, 2.0));
        float facing = clamp(abs(dot(normalize(vNormalV), normalize(vViewDir))), 0.0, 1.0);
        vec3 outerHoney = vec3(1.15, 0.56, 0.16);
        vec3 warmGold = vec3(1.65, 1.12, 0.46);
        vec3 ivoryCore = vec3(2.15, 1.82, 1.22);
        vec3 col = mix(outerHoney, warmGold, 0.35 + 0.65 * flameBand);
        col = mix(col, ivoryCore, flameBand * pow(facing, 1.35) * 0.78);
        col *= flicker * uIntensity;
        gl_FragColor = vec4(clamp(col, 0.0, 2.2), 1.0);
      }
    `,
  });
}

// Soft radial candlelight aura around the brass lantern (zero scene lights, zero shader recompile).
function createLanternHaloMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGain: { value: 0.40 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform float uGain;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        float ndv = clamp(dot(normalize(vNormalV), normalize(vViewDir)), 0.0, 1.0);
        float radial = pow(ndv, 2.65);
        float flicker = 0.94 + 0.04 * sin(uTime * 7.3) + 0.02 * sin(uTime * 13.7 + 1.4);
        vec3 col = mix(vec3(1.0, 0.54, 0.14), vec3(1.0, 0.86, 0.52), ndv);
        vec3 rgb = col * radial * uGain * flicker;
        if (max(rgb.r, max(rgb.g, rgb.b)) < 0.004) discard;
        gl_FragColor = vec4(clamp(rgb, 0.0, 1.25), 1.0);
      }
    `,
  });
}

// Single lightweight world-space Points batch mounted under avatar.root
// (transforms world positions with viewMatrix directly so particles remain in world space
//  while root.visible automatically gates rendering!).
// Types: 0 = cold breath mist, 1 = snow/stone landing splash, 2 = ice crystal wake, 3 = flight stardust.
function createAvatarParticles(root) {
  const COUNT = 128;
  const rnd = mulberry32(21077);

  const posArr = new Float32Array(COUNT * 3);
  const velArr = new Float32Array(COUNT * 3);
  const metaArr = new Float32Array(COUNT * 4); // [birthT, dur, size, type]
  const seedArr = new Float32Array(COUNT * 2); // [seed, gain]

  for (let i = 0; i < COUNT; i++) {
    metaArr[i * 4] = -999;
    metaArr[i * 4 + 1] = 1.0;
    metaArr[i * 4 + 2] = 0.08;
    metaArr[i * 4 + 3] = 0;
    seedArr[i * 2] = rnd();
    seedArr[i * 2 + 1] = 1.0;
  }

  const posAttr = new THREE.BufferAttribute(posArr, 3).setUsage(THREE.DynamicDrawUsage);
  const velAttr = new THREE.BufferAttribute(velArr, 3).setUsage(THREE.DynamicDrawUsage);
  const metaAttr = new THREE.BufferAttribute(metaArr, 4).setUsage(THREE.DynamicDrawUsage);
  const seedAttr = new THREE.BufferAttribute(seedArr, 2).setUsage(THREE.DynamicDrawUsage);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', posAttr);
  geo.setAttribute('aVel', velAttr);
  geo.setAttribute('aMeta', metaAttr);
  geo.setAttribute('aSeed', seedAttr);

  const uniforms = {
    uTime: { value: 0 },
    uPointScale: { value: 380.0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec3 aVel;
      attribute vec4 aMeta;
      attribute vec2 aSeed;
      uniform float uTime;
      uniform float uPointScale;
      varying float vAlpha;
      varying float vType;
      varying float vSeed;
      varying float vU;

      void main() {
        float age = uTime - aMeta.x;
        float dur = max(aMeta.y, 0.08);
        float alive = step(0.0, age) * step(age, dur);
        float u = clamp(age / dur, 0.0, 1.0);
        float type = aMeta.w;

        // Soft drag displacement + type-specific vertical motion
        float drag = 1.0 - exp(-2.4 * age);
        vec3 p = position + aVel * (drag * 0.42);
        if (type < 0.5) {
          // Cold breath gently expands & rises
          p.y += age * 0.24;
          p.x += sin(uTime * 2.2 + aSeed.x * 19.0) * 0.04 * u;
        } else if (type < 1.5) {
          // Snow/land splash gentle gravity arc
          p.y += aVel.y * age - 1.35 * age * age;
        } else if (type < 2.5) {
          // Ice crystals float low and sparkle
          p.y += aVel.y * age * 0.55 - 0.35 * age * age;
        } else {
          // Flight stardust drifts softly downward & swirls
          float swirl = uTime * 3.2 + aSeed.x * 24.0;
          p.x += cos(swirl) * 0.06 * u;
          p.z += sin(swirl) * 0.06 * u;
          p.y -= age * 0.18;
        }

        // Transform world-space particle directly via viewMatrix (independent of avatar root transform!)
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float dist = max(-mv.z, 0.3);

        float env = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.32, 1.0, u));
        float twinkle = type > 1.5
          ? (0.65 + 0.35 * sin(uTime * (8.0 + 6.0 * aSeed.x) + aSeed.x * 37.0))
          : 1.0;

        vAlpha = alive * env * twinkle * aSeed.y;
        vType = type;
        vSeed = aSeed.x;
        vU = u;

        float sizeGrow = type < 0.5 ? mix(0.65, 2.1, u) : mix(1.0, 0.35, u);
        float px = clamp((aMeta.z * sizeGrow * uPointScale) / dist, 1.5, 26.0);
        gl_PointSize = px;
        gl_Position = vAlpha < 0.005 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      varying float vAlpha;
      varying float vType;
      varying float vSeed;
      varying float vU;

      void main() {
        if (vAlpha < 0.005) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;

        vec2 aq = abs(q);
        vec3 col;
        float shape;
        if (vType < 0.5) {
          // Frosty alpine breath mist: soft cloud puff
          shape = exp(-r2 * 3.1) * (1.0 - smoothstep(0.35, 1.0, r2)) * 0.55;
          col = vec3(0.76, 0.87, 1.0);
        } else if (vType < 1.5) {
          // Snow / marble landing puff
          shape = exp(-r2 * 5.2) * 0.85 + exp(-r2 * 14.0) * 0.35;
          col = mix(vec3(0.84, 0.92, 1.0), vec3(1.0, 0.90, 0.68), step(0.62, vSeed) * 0.35);
        } else if (vType < 2.5) {
          // Ice skating diamond frost sparkle
          float star = (exp(-14.0 * aq.x) * exp(-3.5 * aq.y) + exp(-14.0 * aq.y) * exp(-3.5 * aq.x)) * 0.55;
          shape = exp(-r2 * 11.0) * 0.95 + star * (1.0 - r2);
          col = mix(vec3(0.62, 0.88, 1.0), vec3(0.95, 0.98, 1.0), vSeed);
        } else {
          // Creative flight golden stardust
          float star = (exp(-13.0 * aq.x) * exp(-3.2 * aq.y) + exp(-13.0 * aq.y) * exp(-3.2 * aq.x)) * 0.72;
          shape = exp(-r2 * 10.0) + star * (1.0 - r2);
          col = mix(vec3(1.0, 0.80, 0.38), vec3(1.0, 0.96, 0.76), vSeed);
        }

        vec3 rgb = col * shape * vAlpha;
        if (max(rgb.r, max(rgb.g, rgb.b)) < 0.004) discard;
        gl_FragColor = vec4(clamp(rgb, 0.0, 1.6), 1.0);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'AvatarParticles';
  points.frustumCulled = false;
  points.renderOrder = 4;
  root.add(points);

  let slot = 0;
  let dirty = false;

  function emit(x, y, z, vx, vy, vz, birthT, dur, size, type, gain = 0.85) {
    posAttr.setXYZ(slot, x, y, z);
    velAttr.setXYZ(slot, vx, vy, vz);
    metaAttr.setXYZW(slot, birthT, dur, size, type);
    seedAttr.setXY(slot, rnd(), gain);
    slot = (slot + 1) % COUNT;
    dirty = true;
  }

  function clear() {
    for (let i = 0; i < COUNT; i++) metaArr[i * 4] = -999;
    metaAttr.needsUpdate = true;
    dirty = false;
  }

  function flush(t) {
    uniforms.uTime.value = t;
    if (typeof window !== 'undefined' && window.innerHeight > 0) {
      uniforms.uPointScale.value = clamp(window.innerHeight * 0.42, 220, 620);
    }
    if (!dirty) return;
    posAttr.needsUpdate = true;
    velAttr.needsUpdate = true;
    metaAttr.needsUpdate = true;
    seedAttr.needsUpdate = true;
    dirty = false;
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
  }

  return { points, emit, clear, flush, dispose, rnd };
}

function wrapAngle(a) {
  let r = a;
  while (r > Math.PI) r -= TAU;
  while (r < -Math.PI) r += TAU;
  return r;
}

export function createAvatarCharacter(scene) {
  const root = new THREE.Group();
  root.name = 'WinterPalaceAvatar';
  root.visible = false; // Zero draw/light cost until walker mode activates
  if (scene) scene.add(root);

  // Materials: strictly MeshStandardMaterial + ShaderMaterial (warm candlelight bounce baked in emissive)
  const fabricMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.76,
    metalness: 0.04,
    envMapIntensity: 1.15,
    emissive: new THREE.Color(0x341c13),
    emissiveIntensity: 0.24,
  });

  const headMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.54,
    metalness: 0.02,
    envMapIntensity: 1.12,
    emissive: new THREE.Color(0x2a1811),
    emissiveIntensity: 0.20,
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf5c762,
    roughness: 0.24,
    metalness: 0.84,
    envMapIntensity: 1.30,
    emissive: new THREE.Color(0x452a06),
    emissiveIntensity: 0.30,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xf0be59,
    roughness: 0.23,
    metalness: 0.86,
    envMapIntensity: 1.35,
    emissive: new THREE.Color(0x523007),
    emissiveIntensity: 0.44,
  });

  const lanternGlowMat = createLanternGlowMaterial();
  const lanternHaloMat = createLanternHaloMaterial();

  // Body visual subtree (hidden automatically in 'first' viewMode to prevent any clipping)
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'AvatarBody';
  root.add(bodyGroup);

  // Torso group sits at hip height (0.64m)
  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'AvatarTorso';
  torsoGroup.position.set(0, HIP_Y, 0);
  bodyGroup.add(torsoGroup);

  const torsoGeo = buildTorsoGeometry();
  const torsoMesh = new THREE.Mesh(torsoGeo, fabricMat);
  torsoMesh.name = 'AvatarCoat';
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoGroup.add(torsoMesh);

  const torsoGoldGeo = buildTorsoGoldGeometry();
  const torsoGoldMesh = new THREE.Mesh(torsoGoldGeo, goldMat);
  torsoGoldMesh.name = 'AvatarGoldTrim';
  torsoGroup.add(torsoGoldMesh);

  // Flowing 2-tail knitted scarf (1 SkinnedMesh draw call)
  const scarf = buildFlowingScarfSkinned(fabricMat);
  torsoGroup.add(scarf.mesh);

  // Head group pivoted at neck (world y = 1.26, eyes ~ 1.43, pom-pom top ~ 1.685)
  const headGroup = new THREE.Group();
  headGroup.name = 'AvatarHead';
  headGroup.position.set(0, 0.62, -0.008);
  torsoGroup.add(headGroup);

  const headGeo = buildHeadGeometry();
  const headMesh = new THREE.Mesh(headGeo, headMat);
  headMesh.name = 'AvatarHeadMesh';
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  // Left & Right Arms pivoted at shoulders on torsoGroup
  const leftArmGroup = new THREE.Group();
  leftArmGroup.name = 'AvatarLeftArm';
  leftArmGroup.position.set(-0.205, 0.495, -0.008);
  torsoGroup.add(leftArmGroup);

  const leftArmGeo = buildArmGeometry(-1);
  const leftArmMesh = new THREE.Mesh(leftArmGeo, fabricMat);
  leftArmMesh.name = 'AvatarLeftArmMesh';
  leftArmMesh.castShadow = true;
  leftArmGroup.add(leftArmMesh);

  const rightArmGroup = new THREE.Group();
  rightArmGroup.name = 'AvatarRightArm';
  rightArmGroup.position.set(0.205, 0.495, -0.008);
  torsoGroup.add(rightArmGroup);

  const rightArmGeo = buildArmGeometry(1);
  const rightArmMesh = new THREE.Mesh(rightArmGeo, fabricMat);
  rightArmMesh.name = 'AvatarRightArmMesh';
  rightArmMesh.castShadow = true;
  rightArmGroup.add(rightArmMesh);

  // Anchor at right mitten grip for third-person lantern
  const rightHandAnchor = new THREE.Group();
  rightHandAnchor.name = 'AvatarRightHandAnchor';
  rightHandAnchor.position.set(0.012, -0.412, -0.032);
  rightArmGroup.add(rightHandAnchor);

  // Left & Right Legs pivoted at hips on bodyGroup (world y = 0.64 -> boot soles y = 0.000)
  const leftLegGroup = new THREE.Group();
  leftLegGroup.name = 'AvatarLeftLeg';
  leftLegGroup.position.set(-0.092, HIP_Y, 0);
  bodyGroup.add(leftLegGroup);

  const leftLegGeo = buildLegGeometry(-1);
  const leftLegMesh = new THREE.Mesh(leftLegGeo, fabricMat);
  leftLegMesh.name = 'AvatarLeftLegMesh';
  leftLegMesh.castShadow = true;
  leftLegGroup.add(leftLegMesh);

  const rightLegGroup = new THREE.Group();
  rightLegGroup.name = 'AvatarRightLeg';
  rightLegGroup.position.set(0.092, HIP_Y, 0);
  bodyGroup.add(rightLegGroup);

  const rightLegGeo = buildLegGeometry(1);
  const rightLegMesh = new THREE.Mesh(rightLegGeo, fabricMat);
  rightLegMesh.name = 'AvatarRightLegMesh';
  rightLegMesh.castShadow = true;
  rightLegGroup.add(rightLegMesh);

  // First-person camera-pitched lantern pivot (sits at eye height inside root)
  const fpPivot = new THREE.Group();
  fpPivot.name = 'AvatarFirstPersonPivot';
  fpPivot.position.set(0, EYE_OFFSET, 0);
  root.add(fpPivot);

  const fpLanternAnchor = new THREE.Group();
  fpLanternAnchor.name = 'AvatarFirstPersonLanternAnchor';
  fpLanternAnchor.position.set(0.255, -0.105, -0.56);
  fpPivot.add(fpLanternAnchor);

  // Warm antique brass hand lantern (reparented between rightHandAnchor and fpLanternAnchor)
  const lanternGroup = new THREE.Group();
  lanternGroup.name = 'AvatarBrassLantern';
  rightHandAnchor.add(lanternGroup);

  const { frameGeo: lanternFrameGeo, glassGeo: lanternGlassGeo } = buildLanternParts();
  const lanternFrameMesh = new THREE.Mesh(lanternFrameGeo, brassMat);
  lanternFrameMesh.name = 'AvatarLanternFrame';
  lanternGroup.add(lanternFrameMesh);

  const lanternCoreMesh = new THREE.Mesh(lanternGlassGeo, lanternGlowMat);
  lanternCoreMesh.name = 'AvatarLanternCore';
  lanternGroup.add(lanternCoreMesh);

  // Zero-light warm aura around lantern (avoids mutating Three.js global NUM_POINT_LIGHTS macro;
  // ground warm glow is driven via env.pools in main.js at 0 shader recompile cost).
  const lanternHaloGeo = new THREE.SphereGeometry(0.165, 8, 6);
  const lanternHaloMesh = new THREE.Mesh(lanternHaloGeo, lanternHaloMat);
  lanternHaloMesh.name = 'AvatarLanternHalo';
  lanternHaloMesh.position.set(0, -0.156, 0);
  lanternHaloMesh.castShadow = false;
  lanternHaloMesh.receiveShadow = false;
  lanternHaloMesh.renderOrder = 3;
  lanternGroup.add(lanternHaloMesh);

  // Single lightweight world-space Points batch for breath / snow splash / ice wake / flight stardust
  const particles = createAvatarParticles(root);

  // Internal runtime animation state
  let isVisible = false;
  let currentViewMode = 'third-back';
  let fpLanternEnabled = true;

  let lastTime = 0;
  let lastYaw = 0;
  let yawRateSmooth = 0;
  let pitchSmooth = 0;
  let walkPhase = 0;
  let skatePhase = 0;
  let moveWeight = 0;
  let sprintWeight = 0;
  let airWeight = 0;
  let skateWeight = 0;
  let flyWeight = 0;
  let landSquash = 0;
  let landVel = 0;
  let prevOnGround = true;
  let nextBreathAt = 1.4;
  let skateEmitAccum = 0;
  let flyEmitAccum = 0;
  let lastWorldX = 0;
  let lastWorldY = 0;
  let lastWorldZ = 0;
  let lastIndoor = false;

  const _tmpV = new THREE.Vector3();
  const _tmpQ = new THREE.Quaternion();
  const _invRightArmQ = new THREE.Quaternion();
  const _invTorsoQ = new THREE.Quaternion();

  function syncLanternAttachment() {
    if (currentViewMode === 'first') {
      bodyGroup.visible = false;
      if (lanternGroup.parent !== fpLanternAnchor) fpLanternAnchor.add(lanternGroup);
      lanternGroup.visible = fpLanternEnabled;
      lanternGroup.position.set(0, 0, 0);
      lanternGroup.scale.setScalar(0.76);
      lanternGroup.rotation.set(0, 0, 0);
    } else {
      bodyGroup.visible = true;
      if (lanternGroup.parent !== rightHandAnchor) rightHandAnchor.add(lanternGroup);
      lanternGroup.visible = true;
      lanternGroup.position.set(0, 0, 0);
      lanternGroup.scale.setScalar(1.0);
    }
  }

  function setVisible(v) {
    const next = !!v;
    isVisible = next;
    root.visible = next;
    particles.points.visible = next;
    if (!next) {
      particles.clear();
    } else {
      syncLanternAttachment();
    }
    return isVisible;
  }

  function setViewMode(mode) {
    const normalized = mode === 'first' || mode === 'third-front' ? mode : 'third-back';
    if (normalized !== currentViewMode) {
      currentViewMode = normalized;
      syncLanternAttachment();
    }
    return currentViewMode;
  }

  function setFirstPersonLantern(enabled) {
    fpLanternEnabled = !!enabled;
    if (currentViewMode === 'first') lanternGroup.visible = fpLanternEnabled;
    return fpLanternEnabled;
  }

  function triggerLandPuff(surface = 'snow', strength = 1.0) {
    if (!isVisible) return;
    const amp = clamp(Number.isFinite(strength) ? strength : 1.0, 0.35, 1.6);
    landSquash = Math.min(1.0, Math.max(landSquash, 0.65 * amp));
    landVel = 0;

    const count = surface === 'snow' ? 18 : surface === 'ice' ? 14 : 10;
    const pType = surface === 'ice' ? 2 : 1;
    const rnd = particles.rnd;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * TAU + (rnd() - 0.5) * 0.45;
      const spd = (0.75 + rnd() * 1.15) * amp;
      const rOff = 0.08 + rnd() * 0.14;
      particles.emit(
        lastWorldX + Math.cos(ang) * rOff,
        lastWorldY + 0.04 + rnd() * 0.05,
        lastWorldZ + Math.sin(ang) * rOff,
        Math.cos(ang) * spd,
        (0.55 + rnd() * 0.65) * amp,
        Math.sin(ang) * spd,
        lastTime,
        0.55 + rnd() * 0.38,
        surface === 'snow' ? 0.068 + rnd() * 0.042 : 0.048 + rnd() * 0.032,
        pType,
        surface === 'snow' ? 0.92 : 0.78,
      );
    }
  }

  function update(t = 0, dt = 0.016, state = null) {
    const safeT = Number.isFinite(t) ? t : 0;
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    lastTime = safeT;

    if (!isVisible || !root.visible) {
      particles.points.visible = false;
      return;
    }
    particles.points.visible = true;

    const s = state || {};
    const x = Number.isFinite(s.x) ? s.x : root.position.x;
    const y = Number.isFinite(s.y) ? s.y : root.position.y;
    const z = Number.isFinite(s.z) ? s.z : root.position.z;
    const yaw = Number.isFinite(s.yaw) ? s.yaw : root.rotation.y;
    const pitch = Number.isFinite(s.pitch) ? clamp(s.pitch, -1.45, 1.45) : 0;
    const maxSpeed = Number.isFinite(s.maxSpeed) && s.maxSpeed > 0.1 ? s.maxSpeed : 4.4;
    const vx = Number.isFinite(s.vx) ? s.vx : 0;
    const vy = Number.isFinite(s.vy) ? s.vy : 0;
    const vz = Number.isFinite(s.vz) ? s.vz : 0;
    const speed = Number.isFinite(s.speed) ? Math.max(0, s.speed) : Math.hypot(vx, vz);
    const onGround = s.onGround !== undefined ? !!s.onGround : true;
    const surface = typeof s.surface === 'string' ? s.surface : 'snow';
    const isSprinting = !!s.isSprinting;
    const isFlying = !!s.isFlying;
    const isSkating = s.isSkating !== undefined
      ? !!s.isSkating
      : (surface === 'ice' && onGround && !isFlying && speed > 0.32);
    const landedImpulse = Number.isFinite(s.landedImpulse) ? Math.max(0, s.landedImpulse) : 0;
    const isIndoor = !!s.isIndoor;
    lastIndoor = isIndoor;

    if (s.viewMode && s.viewMode !== currentViewMode) setViewMode(s.viewMode);

    // Detect landing event from state impulse or airborne->grounded transition
    if (landedImpulse > 0.05) {
      triggerLandPuff(surface, clamp(landedImpulse / 4.5, 0.5, 1.45));
    } else if (!prevOnGround && onGround && !isFlying) {
      triggerLandPuff(surface, 0.85);
    }
    prevOnGround = onGround;

    // Update root transform (avatar faces -Z when yaw=0)
    root.position.set(x, y, z);
    root.rotation.set(0, yaw, 0);
    lastWorldX = x;
    lastWorldY = y;
    lastWorldZ = z;

    // Smooth turn angular velocity & head pitch
    const rawYawRate = safeDt > 1e-4 ? clamp(wrapAngle(yaw - lastYaw) / safeDt, -7, 7) : 0;
    lastYaw = yaw;
    yawRateSmooth = damp(yawRateSmooth, rawYawRate, 10, safeDt);
    pitchSmooth = damp(pitchSmooth, pitch, 14, safeDt);

    // Blend state weights cleanly
    const speedNorm = clamp(speed / maxSpeed, 0, 1.5);
    const targetMove = (!isFlying && onGround && speed > 0.08) ? clamp(speed / 3.8, 0, 1.25) : 0;
    const targetSprint = (isSprinting && targetMove > 0.35 && !isSkating && !isFlying) ? 1 : 0;
    const targetAir = (!onGround && !isFlying) ? 1 : 0;
    const targetSkate = (isSkating && onGround && !isFlying && speed > 0.25) ? 1 : 0;
    const targetFly = isFlying ? 1 : 0;

    moveWeight = damp(moveWeight, targetMove, 11, safeDt);
    sprintWeight = damp(sprintWeight, targetSprint, 9, safeDt);
    airWeight = damp(airWeight, targetAir, 12, safeDt);
    skateWeight = damp(skateWeight, targetSkate, 7.5, safeDt);
    flyWeight = damp(flyWeight, targetFly, 8.5, safeDt);

    // Landing squash-and-rebound spring
    if (landSquash > 0.0005 || Math.abs(landVel) > 0.0005) {
      const k = 155;
      const d = 18;
      landVel += (-k * landSquash - d * landVel) * safeDt;
      landSquash = clamp(landSquash + landVel * safeDt, -0.25, 1.1);
      if (Math.abs(landSquash) < 0.001 && Math.abs(landVel) < 0.001) {
        landSquash = 0;
        landVel = 0;
      }
    }

    // Advance gait clocks
    const walkFreq = 2.8 + clamp(speed, 0, 9.0) * 1.12;
    walkPhase = (walkPhase + safeDt * walkFreq * (0.12 + 0.88 * Math.min(moveWeight, 1.25))) % TAU;
    const skateFreq = 2.4 + clamp(speed, 0, 7.0) * 0.42;
    skatePhase = (skatePhase + safeDt * skateFreq * (0.15 + 0.85 * skateWeight)) % TAU;

    const idleBreath = Math.sin(safeT * 2.15);
    const walkSin = Math.sin(walkPhase);
    const walkCos = Math.cos(walkPhase);
    const skateSin = Math.sin(skatePhase);
    const skateCos = Math.cos(skatePhase);
    const groundWalk = clamp(moveWeight * (1 - skateWeight) * (1 - airWeight) * (1 - flyWeight), 0, 1.25);

    // Squash/stretch around feet (y = 0)
    const sq = Math.max(0, landSquash);
    bodyGroup.scale.set(1 + sq * 0.055, 1 - sq * 0.095, 1 + sq * 0.055);

    // Torso bob, hover float, forward lean & banking
    const walkBob = Math.abs(walkSin) * 0.032 * groundWalk;
    const breathBob = idleBreath * 0.009 * (1 - clamp(groundWalk, 0, 1));
    const skateBob = (0.5 + 0.5 * Math.cos(skatePhase * 2)) * 0.022 * skateWeight;
    const flyHover = Math.sin(safeT * 3.1) * 0.055 * flyWeight;
    const squashDrop = sq * 0.058;

    torsoGroup.position.set(
      -skateSin * 0.038 * skateWeight,
      HIP_Y + walkBob + breathBob + skateBob + flyHover - squashDrop,
      0,
    );

    const leanForward =
      -(0.055 * groundWalk + 0.115 * sprintWeight + 0.165 * skateWeight)
      - clamp(speedNorm, 0, 1.3) * 0.24 * flyWeight
      + clamp(vy * 0.022, -0.13, 0.14) * (airWeight + flyWeight * 0.7);
    const turnBank = clamp(yawRateSmooth * 0.085, -0.22, 0.22) * (0.35 + 0.65 * clamp(speedNorm + flyWeight, 0, 1));
    const skateBank = -skateSin * 0.13 * skateWeight;
    const torsoTwist = walkCos * 0.075 * groundWalk + skateCos * 0.12 * skateWeight;

    torsoGroup.rotation.set(leanForward, torsoTwist, turnBank + skateBank);

    // Head: subtle idle life + smooth pitch tracking (+/- 22 deg) + counter-bank
    const headPitch = clamp(pitchSmooth * 0.72, -MAX_HEAD_PITCH, MAX_HEAD_PITCH);
    const headIdleYaw = Math.sin(safeT * 0.85) * 0.045 * (1 - clamp(moveWeight + flyWeight, 0, 1));
    const headLookTurn = clamp(yawRateSmooth * 0.09, -0.24, 0.24);
    headGroup.rotation.set(
      headPitch - leanForward * 0.45 + idleBreath * 0.018,
      headIdleYaw + headLookTurn - torsoTwist * 0.55,
      -(turnBank + skateBank) * 0.45,
    );

    // Legs: grounded stride / graceful single-leg skating glide / jump tuck / flight hover
    const legSwingAmp = 0.48 * Math.min(groundWalk, 1.0) + 0.28 * sprintWeight;
    let leftLegX = walkSin * legSwingAmp;
    let rightLegX = -walkSin * legSwingAmp;
    let leftLegZ = 0;
    let rightLegZ = 0;

    if (skateWeight > 0.01) {
      const pushL = Math.max(0, skateSin);
      const pushR = Math.max(0, -skateSin);
      leftLegX = mix(leftLegX, -0.52 * pushL + 0.12 * pushR, skateWeight);
      rightLegX = mix(rightLegX, -0.52 * pushR + 0.12 * pushL, skateWeight);
      leftLegZ = mix(leftLegZ, -0.22 * pushL, skateWeight);
      rightLegZ = mix(rightLegZ, 0.22 * pushR, skateWeight);
    }
    if (airWeight > 0.01) {
      leftLegX = mix(leftLegX, 0.34, airWeight);
      rightLegX = mix(rightLegX, -0.28, airWeight);
      leftLegZ = mix(leftLegZ, -0.06, airWeight);
      rightLegZ = mix(rightLegZ, 0.06, airWeight);
    }
    if (flyWeight > 0.01) {
      const flutter = Math.sin(safeT * 3.8) * 0.09;
      leftLegX = mix(leftLegX, -0.24 + flutter, flyWeight);
      rightLegX = mix(rightLegX, -0.36 - flutter, flyWeight);
      leftLegZ = mix(leftLegZ, -0.07, flyWeight);
      rightLegZ = mix(rightLegZ, 0.07, flyWeight);
    }

    const legYBase = HIP_Y + flyHover - squashDrop * 0.55;
    leftLegGroup.position.set(-0.092, legYBase + Math.max(0, leftLegX) * 0.04 * groundWalk, 0);
    rightLegGroup.position.set(0.092, legYBase + Math.max(0, rightLegX) * 0.04 * groundWalk, 0);
    leftLegGroup.rotation.set(leftLegX, 0, leftLegZ);
    rightLegGroup.rotation.set(rightLegX, 0, rightLegZ);

    // Arms: left swings freely / opens for skating & flight; right carries warm brass lantern gracefully
    const armSwingAmp = 0.44 * Math.min(groundWalk, 1.0) + 0.30 * sprintWeight;
    let leftArmX = -walkSin * armSwingAmp;
    let leftArmZ = -0.08 - 0.03 * idleBreath;
    let rightArmX = 0.44 + walkSin * (0.14 * Math.min(groundWalk, 1.0) + 0.12 * sprintWeight) + idleBreath * 0.02;
    let rightArmZ = 0.12 + 0.02 * idleBreath;

    if (skateWeight > 0.01) {
      leftArmX = mix(leftArmX, -0.14 + skateCos * 0.18, skateWeight);
      leftArmZ = mix(leftArmZ, -0.68 - 0.12 * Math.abs(skateSin), skateWeight);
      rightArmX = mix(rightArmX, 0.52 - skateCos * 0.08, skateWeight);
      rightArmZ = mix(rightArmZ, 0.28 + 0.08 * Math.abs(skateSin), skateWeight);
    }
    if (airWeight > 0.01) {
      leftArmX = mix(leftArmX, 0.32, airWeight);
      leftArmZ = mix(leftArmZ, -0.44, airWeight);
      rightArmX = mix(rightArmX, 0.62, airWeight);
      rightArmZ = mix(rightArmZ, 0.28, airWeight);
    }
    if (flyWeight > 0.01) {
      const wingWave = Math.sin(safeT * 3.1 + 0.5) * 0.08;
      leftArmX = mix(leftArmX, -0.10, flyWeight);
      leftArmZ = mix(leftArmZ, -0.66 + wingWave, flyWeight);
      rightArmX = mix(rightArmX, 0.46, flyWeight);
      rightArmZ = mix(rightArmZ, 0.46 - wingWave, flyWeight);
    }

    leftArmGroup.rotation.set(leftArmX, 0, leftArmZ);
    rightArmGroup.rotation.set(rightArmX, 0, rightArmZ);

    // Scarf dynamic multi-segment wave & velocity stream (+Z behind avatar!)
    const windSpeed = clamp(speed / 6.5, 0, 1.35) + flyWeight * 0.45;
    const waveFreq = 3.4 + windSpeed * 4.2;
    const liftBase = 0.14 + windSpeed * 0.78 + airWeight * 0.22;
    const sideSwing = clamp(-yawRateSmooth * 0.14, -0.38, 0.38);

    // Note: hanging down (-Y), rotating by NEGATIVE X swings tail BACKWARD toward +Z!
    // Wait: let's verify! R_x(-a) * (0, -1, 0) = (0, -cos(a), +sin(a)) -> BACKWARD toward +Z!
    for (let i = 1; i < scarf.mainBones.length; i++) {
      const u = i / (scarf.mainBones.length - 1);
      const wave = Math.sin(safeT * waveFreq - i * 1.18);
      const b = scarf.mainBones[i];
      b.rotation.set(
        -(liftBase * (0.28 + 0.18 * u) + wave * (0.06 + 0.11 * windSpeed) * u),
        sideSwing * 0.35 + Math.cos(safeT * (waveFreq * 0.7) - i * 0.9) * 0.07 * u,
        sideSwing * (0.22 + 0.25 * u) + wave * (0.05 + 0.08 * windSpeed) * u,
      );
    }
    for (let i = 1; i < scarf.sideBones.length; i++) {
      const u = i / (scarf.sideBones.length - 1);
      const wave = Math.sin(safeT * waveFreq - i * 1.25 + 1.35);
      const b = scarf.sideBones[i];
      b.rotation.set(
        -(liftBase * (0.34 + 0.22 * u) + wave * (0.07 + 0.12 * windSpeed) * u),
        sideSwing * 0.28,
        sideSwing * (0.25 + 0.20 * u) + wave * (0.06 + 0.08 * windSpeed) * u,
      );
    }

    // Lantern pendulum hang (third-person) or cozy bobbing handheld pose (first-person)
    const flicker = 0.94 + 0.04 * Math.sin(safeT * 7.3) + 0.02 * Math.sin(safeT * 13.7 + 1.4);
    lanternGlowMat.uniforms.uTime.value = safeT;
    lanternGlowMat.uniforms.uIntensity.value = 1.0;
    lanternHaloMat.uniforms.uTime.value = safeT;
    lanternHaloMat.uniforms.uGain.value = currentViewMode === 'first'
      ? 0.24
      : (isIndoor ? 0.34 : 0.44);

    // Subtle zero-cost candlelight warmth modulation on the avatar & brass lantern
    fabricMat.emissiveIntensity = (isIndoor ? 0.20 : 0.25) * flicker;
    goldMat.emissiveIntensity = 0.30 * flicker;
    brassMat.emissiveIntensity = 0.44 * flicker;

    if (currentViewMode === 'first') {
      fpPivot.rotation.set(pitchSmooth, 0, 0);
      const bobX = Math.cos(walkPhase) * 0.015 * groundWalk;
      const bobY = Math.abs(Math.sin(walkPhase)) * 0.016 * groundWalk + Math.sin(safeT * 2.1) * 0.004;
      const jumpDip = clamp(-vy * 0.007, -0.045, 0.045) * (airWeight + flyWeight * 0.5);
      const turnLag = clamp(-yawRateSmooth * 0.018, -0.055, 0.055);
      fpLanternAnchor.position.set(0.255 + bobX + turnLag, -0.105 - bobY + jumpDip, -0.56);
      lanternGroup.rotation.set(
        0.04 + clamp(speedNorm * 0.06, 0, 0.12) - pitchSmooth * 0.22,
        -0.14 + turnLag * 1.4,
        -0.06 - bobX * 1.8 - turnLag * 1.6,
      );
    } else {
      // Counter-rotate right arm & torso so lantern hangs naturally downward with gentle pendulum swing
      _invRightArmQ.copy(rightArmGroup.quaternion).invert();
      _invTorsoQ.copy(torsoGroup.quaternion).invert();
      lanternGroup.quaternion.copy(_invRightArmQ).multiply(_invTorsoQ);
      const pendX = -0.10 * walkCos * groundWalk - clamp(speedNorm * 0.16, 0, 0.26) - clamp(vy * 0.02, -0.12, 0.12);
      const pendZ = clamp(-yawRateSmooth * 0.10, -0.25, 0.25) + 0.07 * skateSin * skateWeight;
      _tmpQ.setFromEuler(new THREE.Euler(pendX, 0, pendZ, 'XYZ'));
      lanternGroup.quaternion.multiply(_tmpQ);
    }

    // Update world matrices once so particles & world-pos queries are exact
    root.updateMatrixWorld(true);

    // Emit contextual world-space particles
    const rnd = particles.rnd;

    // 1) Outdoor cold-air breath mist (third-person only so first-person lens stays crystal clear)
    if (!isIndoor && currentViewMode !== 'first' && safeT >= nextBreathAt) {
      nextBreathAt = safeT + 2.8 + rnd() * 1.6;
      _tmpV.set(0, 0.115, -0.165).applyMatrix4(headGroup.matrixWorld);
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      for (let i = 0; i < 4; i++) {
        particles.emit(
          _tmpV.x + (rnd() - 0.5) * 0.03,
          _tmpV.y + (rnd() - 0.5) * 0.02,
          _tmpV.z + (rnd() - 0.5) * 0.03,
          fwdX * (0.36 + rnd() * 0.22) + (rnd() - 0.5) * 0.14 + vx * 0.25,
          0.12 + rnd() * 0.10,
          fwdZ * (0.36 + rnd() * 0.22) + (rnd() - 0.5) * 0.14 + vz * 0.25,
          safeT + i * 0.055,
          1.15 + rnd() * 0.45,
          0.055 + rnd() * 0.032,
          0,
          0.52 + rnd() * 0.18,
        );
      }
    }

    // 2) Sapphire ice skating frost wake behind gliding boots
    if (skateWeight > 0.25 && speed > 0.35 && onGround) {
      skateEmitAccum += safeDt;
      while (skateEmitAccum >= 0.055) {
        skateEmitAccum -= 0.055;
        const side = rnd() < 0.5 ? -1 : 1;
        const rx = Math.cos(yaw) * side * 0.10;
        const rz = -Math.sin(yaw) * side * 0.10;
        particles.emit(
          x + rx + (rnd() - 0.5) * 0.06,
          y + 0.035 + rnd() * 0.02,
          z + rz + (rnd() - 0.5) * 0.06,
          -vx * 0.22 + (rnd() - 0.5) * 0.42,
          0.22 + rnd() * 0.28,
          -vz * 0.22 + (rnd() - 0.5) * 0.42,
          safeT,
          0.75 + rnd() * 0.45,
          0.052 + rnd() * 0.034,
          2,
          0.88,
        );
      }
    } else {
      skateEmitAccum = 0;
    }

    // 3) Creative flight golden stardust trail beneath boots
    if (flyWeight > 0.25) {
      flyEmitAccum += safeDt;
      while (flyEmitAccum >= 0.048) {
        flyEmitAccum -= 0.048;
        const ang = rnd() * TAU;
        const rad = 0.06 + rnd() * 0.16;
        particles.emit(
          x + Math.cos(ang) * rad,
          y + 0.06 + rnd() * 0.12,
          z + Math.sin(ang) * rad,
          -vx * 0.16 + (rnd() - 0.5) * 0.30,
          -0.18 + (rnd() - 0.5) * 0.22,
          -vz * 0.16 + (rnd() - 0.5) * 0.30,
          safeT,
          0.85 + rnd() * 0.55,
          0.062 + rnd() * 0.042,
          3,
          0.95,
        );
      }
    } else {
      flyEmitAccum = 0;
    }

    particles.flush(safeT);
  }

  function getEyeOffset() {
    return EYE_OFFSET;
  }

  function getHeadWorldPos(out = new THREE.Vector3()) {
    root.updateMatrixWorld(true);
    return out.set(0, 0.172, 0).applyMatrix4(headGroup.matrixWorld);
  }

  function getLanternWorldPos(out = new THREE.Vector3()) {
    root.updateMatrixWorld(true);
    return out.set(0, -0.155, 0).applyMatrix4(lanternGroup.matrixWorld);
  }

  function getMetrics() {
    let meshCount = 0;
    let pointsCount = 0;
    let lightCount = 0;
    let triangles = 0;
    root.traverse((obj) => {
      if (obj.isMesh) {
        meshCount++;
        const geo = obj.geometry;
        if (geo) {
          triangles += geo.index
            ? Math.floor(geo.index.count / 3)
            : Math.floor((geo.attributes.position?.count || 0) / 3);
        }
      } else if (obj.isPoints) {
        pointsCount++;
      } else if (obj.isLight) {
        lightCount++;
      }
    });
    return {
      drawCalls: meshCount + pointsCount,
      triangles,
      meshCount,
      pointsCount,
      lightCount,
      height: 1.685,
      eyeOffset: EYE_OFFSET,
      forwardAxis: '-Z',
      visible: isVisible,
      viewMode: currentViewMode,
      isIndoor: lastIndoor,
    };
  }

  function dispose() {
    setVisible(false);
    torsoGeo.dispose();
    torsoGoldGeo.dispose();
    headGeo.dispose();
    leftArmGeo.dispose();
    rightArmGeo.dispose();
    leftLegGeo.dispose();
    rightLegGeo.dispose();
    scarf.mesh.geometry.dispose();
    lanternFrameGeo.dispose();
    lanternGlassGeo.dispose();
    lanternHaloGeo.dispose();
    fabricMat.dispose();
    headMat.dispose();
    goldMat.dispose();
    brassMat.dispose();
    lanternGlowMat.dispose();
    lanternHaloMat.dispose();
    particles.dispose();
    if (root.parent) root.parent.remove(root);
  }

  // Initialize neutral pose once
  syncLanternAttachment();
  root.updateMatrixWorld(true);

  return {
    root,
    forwardAxis: '-Z',
    setVisible,
    setViewMode,
    setFirstPersonLantern,
    update,
    triggerLandPuff,
    getEyeOffset,
    getHeadWorldPos,
    getLanternWorldPos,
    getLanternLight: () => null,
    getMetrics,
    dispose,
  };
}
