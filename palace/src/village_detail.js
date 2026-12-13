// Grounded winter snow integration, firewood shelters, spruce planters, snow-dusted stone bollards,
// and festive evergreen corner wreaths (strictly <= 6 merged draw calls).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, mix } from './util.js';

const DEFAULT_CATHEDRAL = { x: -18.5, y: 0, z: -21.5, yaw: 0.60 };
const DEFAULT_ENTRANCE = { x: 0, y: 0, z: -31.8, yaw: 0, royalSentinels: true };

// 8 verified unobstructed plaza-edge bollard positions (r ~ 12.0..13.8, >= 1.8m clear of all landmarks/props/NE pocket)
const PLAZA_BOLLARDS = [
  [-4.15, 11.35],
  [4.15, 11.35],
  [10.65, 6.25],
  [11.70, -2.90],
  [4.65, -11.20],
  [-3.45, -11.75],
  [-11.45, -5.60],
  [-11.15, 8.20],
];

// Bench positions matching architecture.js for organic edge snowdrift integration
const BENCH_SITES = [
  { x: -10.91, z: 10.72, yaw: 0.80 },
  { x: 9.25, z: 12.06, yaw: -0.40 },
];

/**
 * Builds organic sculpted snowdrifts around village architecture, firewood shelters, spruce planters,
 * snow-dusted carved stone bollards, and festive evergreen corner wreaths.
 * @param {THREE.Scene} scene
 * @param {{ chaletSites?: Array, cathedralPos?: object, stalls?: Array, entrancePos?: object }} [archMeta]
 * @returns {{ group: THREE.Group, contactStatic: Array }}
 */
export function buildVillageDetail(scene, archMeta = {}) {
  const chaletSites = archMeta.chaletSites || [];
  const stalls = archMeta.stalls || [];
  const cathedralPos = { ...DEFAULT_CATHEDRAL, ...(archMeta.cathedralPos || {}) };
  const entrancePos = { ...DEFAULT_ENTRANCE, ...(archMeta.entrancePos || {}) };

  const group = new THREE.Group();
  group.name = 'Village winter detail';
  scene.add(group);

  const contactStatic = [];
  const snowGeos = [];
  const woodGeos = [];
  const logEndGeos = [];
  const pineGeos = [];
  const stoneGeos = [];
  const accentGeos = [];

  // 1) Organic snowdrifts around every chalet perimeter (leaving front doorway open)
  for (const site of chaletSites) {
    const idx = site.index ?? 0;
    const hw = site.w * 0.5 + 0.13;
    const hd = site.d * 0.5 + 0.13;
    const mSite = makeLocalMatrix(site.x, site.y ?? 0, site.z, site.yaw);

    // Side walls & rear wall
    pushGeo(snowGeos, buildSnowDriftStrip(-hw, -hd * 0.94, -hw, hd * 0.94, -1, 0, 0.72, 0.30, idx * 17 + 1), mSite);
    pushGeo(snowGeos, buildSnowDriftStrip(hw, hd * 0.94, hw, -hd * 0.94, 1, 0, 0.72, 0.30, idx * 17 + 2), mSite);
    pushGeo(snowGeos, buildSnowDriftStrip(hw * 0.94, -hd, -hw * 0.94, -hd, 0, -1, 0.78, 0.34, idx * 17 + 3), mSite);

    // Rear corner pillows
    for (const s of [-1, 1]) {
      pushGeo(snowGeos, buildSnowMound(s * hw, -hd, 0.85, 0.85, 0.34, idx * 23 + s), mSite);
    }

    // Front flanking drifts (never block center doorway)
    const doorClear = Math.max(0.84, site.w * 0.25);
    if (hw - doorClear > 0.42) {
      pushGeo(snowGeos, buildSnowDriftStrip(-hw * 0.96, hd, -doorClear, hd, 0, 1, 0.60, 0.24, idx * 17 + 4), mSite);
      pushGeo(snowGeos, buildSnowDriftStrip(doorClear, hd, hw * 0.96, hd, 0, 1, 0.60, 0.24, idx * 17 + 5), mSite);
    }
  }

  // 2) Cathedral snowdrifts flanking side buttresses, outer flying-buttress piers, rear apse, bell tower, and portal flanks
  {
    const mCath = makeLocalMatrix(cathedralPos.x, cathedralPos.y ?? 0, cathedralPos.z, cathedralPos.yaw);
    // Left nave wall, buttresses & outer flying-buttress piers
    pushGeo(snowGeos, buildSnowDriftStrip(-3.36, -4.75, -3.36, 3.55, -1, 0, 0.95, 0.38, 301), mCath);
    for (const bz of [-4.18, -1.98, 0.82, 3.32]) {
      pushGeo(snowGeos, buildSnowMound(-3.82, bz, 0.76, 0.68, 0.36, 400 + bz * 10), mCath);
    }
    for (const bz of [-4.18, -1.98, 0.82]) {
      pushGeo(snowGeos, buildSnowMound(-4.42, bz, 0.68, 0.64, 0.28, 460 + bz * 10), mCath);
    }
    // Rear apse
    pushGeo(snowGeos, buildSnowDriftStrip(3.25, -4.88, -3.25, -4.88, 0, -1, 0.92, 0.36, 302), mCath);
    // Right nave rear, buttresses & outer flying-buttress piers
    pushGeo(snowGeos, buildSnowDriftStrip(3.36, -4.75, 3.36, -0.60, 1, 0, 0.90, 0.34, 303), mCath);
    for (const bz of [-4.18, -1.98]) {
      pushGeo(snowGeos, buildSnowMound(3.82, bz, 0.74, 0.68, 0.34, 500 + bz * 10), mCath);
      pushGeo(snowGeos, buildSnowMound(4.42, bz, 0.66, 0.62, 0.26, 560 + bz * 10), mCath);
    }
    // Bell tower outer east & south flanks
    pushGeo(snowGeos, buildSnowDriftStrip(5.56, -0.52, 5.56, 2.38, 1, 0, 0.88, 0.36, 304), mCath);
    pushGeo(snowGeos, buildSnowDriftStrip(2.68, 2.44, 5.48, 2.44, 0, 1, 0.82, 0.32, 305), mCath);
    // Front facade corners flanking portal steps (keep steps & stained-glass carpet at z >= 5.3 clear)
    for (const s of [-1, 1]) {
      pushGeo(snowGeos, buildSnowMound(s * 2.55, 3.85, 0.82, 0.64, 0.28, 310 + s), mCath);
      pushGeo(snowGeos, buildSnowMound(s * 1.68, 4.35, 0.48, 0.62, 0.22, 320 + s), mCath);
    }
  }

  // 3) Entrance / Royal Lantern Obelisk snow mounds + festive evergreen wreaths
  {
    const mEnt = makeLocalMatrix(entrancePos.x, entrancePos.y ?? 0, entrancePos.z, entrancePos.yaw);
    if (entrancePos.royalSentinels) {
      for (const s of [-1, 1]) {
        pushGeo(snowGeos, buildSnowMound(s * 11.6, 0.0, 0.84, 0.84, 0.24, 600 + s), mEnt);
        addCornerWreath(pineGeos, snowGeos, accentGeos, mEnt, s * 11.6, 1.92, 0.44, 0, 0.34, 910 + s);
      }
    } else {
      for (const s of [-1, 1]) {
        pushGeo(snowGeos, buildSnowMound(s * 1.88, 0.0, 0.68, 0.72, 0.24, 600 + s), mEnt);
        addCornerWreath(pineGeos, snowGeos, accentGeos, mEnt, s * 2.02, 2.28, -0.10, s * Math.PI * 0.5, 0.29, 910 + s);
      }
    }
  }

  // 4) Soft snowdrifts integrating Royal Winter Kiosk rears, festive side wreaths & bench plaza edges
  for (let i = 0; i < stalls.length; i++) {
    const st = stalls[i];
    const mStall = makeLocalMatrix(st.x, 0, st.z, st.yaw);
    pushGeo(snowGeos, buildSnowDriftStrip(1.42, -0.92, -1.42, -0.92, 0, -1, 0.66, 0.23, 710 + i * 11), mStall);
    for (const s of [-1, 1]) {
      pushGeo(snowGeos, buildSnowMound(s * 1.56, -0.82, 0.62, 0.56, 0.22, 740 + i * 7 + s), mStall);
      addCornerWreath(pineGeos, snowGeos, accentGeos, mStall, s * 1.50, 1.82, 0.06, s * Math.PI * 0.5, 0.27, 755 + i * 13 + s);
    }
  }
  for (let i = 0; i < BENCH_SITES.length; i++) {
    const b = BENCH_SITES[i];
    const mBench = makeLocalMatrix(b.x, 0, b.z, b.yaw);
    pushGeo(snowGeos, buildSnowDriftStrip(0.95, -0.58, -0.95, -0.58, 0, -1, 0.58, 0.19, 770 + i * 9), mBench);
    for (const s of [-1, 1]) {
      pushGeo(snowGeos, buildSnowMound(s * 1.10, -0.36, 0.48, 0.44, 0.16, 790 + i * 5 + s), mBench);
    }
  }

  // 4b) Crisp sculpted exterior snowdrifts anchoring the Imperial Palace pavilions & East/West Wing flanks
  //     (strictly exterior to all 3 hollow shells and clear of every doorway/walkway!)
  {
    const idMat = new THREE.Matrix4();
    for (const s of [-1, 1]) {
      // Main Palace corner pavilion outer flanks (|x| = 24.05, z in [-51.8, -35.6])
      pushGeo(snowGeos, buildSnowDriftStrip(s * 24.06, -51.6, s * 24.06, -35.8, s, 0, 0.96, 0.36, 950 + s), idMat);
      pushGeo(snowGeos, buildSnowMound(s * 24.15, -35.55, 0.85, 0.78, 0.30, 960 + s), idMat);
      // Main Palace portico outer step flank drifts (hugging cheek wall x = ±8.7, cleanly clear of ±10.15 Nutcrackers!)
      pushGeo(snowGeos, buildSnowMound(s * 9.12, -32.65, 0.56, 0.78, 0.22, 970 + s), idMat);
      pushGeo(snowGeos, buildSnowMound(s * 9.18, -34.85, 0.64, 0.78, 0.24, 975 + s), idMat);
    }
    // West Crystal Orangerie outer West, North & South base drifts (strictly outside x in [-45,-30], z in [-12,+8])
    pushGeo(snowGeos, buildSnowDriftStrip(-45.06, -11.6, -45.06, 7.6, -1, 0, 0.92, 0.34, 981), idMat);
    pushGeo(snowGeos, buildSnowDriftStrip(-44.6, -12.06, -31.2, -12.06, 0, -1, 0.82, 0.30, 982), idMat);
    pushGeo(snowGeos, buildSnowDriftStrip(-31.2, 8.06, -44.6, 8.06, 0, 1, 0.82, 0.30, 983), idMat);
    // East Royal Salon outer East (split around chimney at z = -2), North & South base drifts
    pushGeo(snowGeos, buildSnowDriftStrip(45.06, -11.6, 45.06, -4.1, 1, 0, 0.88, 0.32, 984), idMat);
    pushGeo(snowGeos, buildSnowDriftStrip(45.06, 0.1, 45.06, 7.6, 1, 0, 0.88, 0.32, 985), idMat);
    pushGeo(snowGeos, buildSnowDriftStrip(44.6, -12.06, 31.2, -12.06, 0, -1, 0.82, 0.30, 986), idMat);
    pushGeo(snowGeos, buildSnowDriftStrip(31.2, 8.06, 44.6, 8.06, 0, 1, 0.82, 0.30, 987), idMat);
  }

  // 5) Stacked firewood shelters tucked beside 5 alternating chalets
  const firewoodSites = chaletSites.filter((_, i) => i % 2 === 0).slice(0, 5);
  for (let k = 0; k < firewoodSites.length; k++) {
    const site = firewoodSites[k];
    const side = k % 2 === 0 ? 1 : -1;
    const lx = side * (site.w * 0.5 + 0.44);
    const lz = -site.d * 0.12;
    const mWood = makeLocalMatrix(site.x, site.y ?? 0, site.z, site.yaw);

    addFirewoodShelter(snowGeos, woodGeos, logEndGeos, mWood, lx, lz, side, (site.index ?? k) * 31 + 7);

    const wp = toWorldXZ(site.x, site.z, site.yaw, lx, lz);
    contactStatic.push({
      type: 'roundedBox',
      x: wp.x,
      z: wp.z,
      rx: 0.30,
      rz: 0.66,
      yaw: site.yaw,
      strength: 0.56,
      softness: 0.24,
      height: 0,
      visible: true,
    });
  }

  // 6) 4 snow-flocked spruce shrubs in carved stone urns / planters flanking Royal Chapel & Palace Guard Obelisks
  const planterSpecs = entrancePos.royalSentinels
    ? [
        { origin: entrancePos, lx: -13.15, lz: 0.24, seed: 801, royalUrn: true },
        { origin: entrancePos, lx: 13.15, lz: 0.24, seed: 802, royalUrn: true },
      ]
    : [
        { origin: entrancePos, lx: -3.26, lz: 0.22, seed: 801, royalUrn: false },
        { origin: entrancePos, lx: 3.26, lz: 0.22, seed: 802, royalUrn: false },
      ];
  if (chaletSites.length >= 2) {
    const cA = chaletSites[1];
    planterSpecs.push({ origin: cA, lx: -(cA.w * 0.5 + 0.38), lz: cA.d * 0.5 + 0.28, seed: 803, royalUrn: false });
    const cB = chaletSites[Math.min(7, chaletSites.length - 1)];
    planterSpecs.push({ origin: cB, lx: cB.w * 0.5 + 0.38, lz: cB.d * 0.5 + 0.28, seed: 804, royalUrn: false });
  } else {
    planterSpecs.push(
      { origin: cathedralPos, lx: -3.45, lz: 4.15, seed: 803, royalUrn: true },
      { origin: cathedralPos, lx: 3.45, lz: 4.15, seed: 804, royalUrn: true },
    );
  }

  for (const spec of planterSpecs.slice(0, 4)) {
    const ox = spec.origin.x;
    const oy = spec.origin.y ?? 0;
    const oz = spec.origin.z;
    const yaw = spec.origin.yaw ?? 0;
    const mPlanter = makeLocalMatrix(ox, oy, oz, yaw);

    if (spec.royalUrn) {
      addRoyalUrnPlanter(snowGeos, stoneGeos, accentGeos, pineGeos, mPlanter, spec.lx, spec.lz, spec.seed);
    } else {
      addSprucePlanter(snowGeos, woodGeos, pineGeos, mPlanter, spec.lx, spec.lz, spec.seed);
    }

    const wp = toWorldXZ(ox, oz, yaw, spec.lx, spec.lz);
    contactStatic.push({
      type: 'roundedBox',
      x: wp.x,
      z: wp.z,
      rx: 0.34,
      rz: 0.34,
      yaw,
      strength: 0.52,
      softness: 0.22,
      height: 0,
      visible: true,
    });
  }

  // 7) 8 sculpted snow-dusted carved stone plaza bollards ringing the cobblestone threshold
  for (let i = 0; i < PLAZA_BOLLARDS.length; i++) {
    const [bx, bz] = PLAZA_BOLLARDS[i];
    const yaw = Math.atan2(-bx, -bz);
    const mBollard = makeLocalMatrix(bx, 0, bz, yaw);
    addStoneBollard(stoneGeos, snowGeos, accentGeos, mBollard, 1000 + i * 17);
    contactStatic.push({
      type: 'ellipse',
      x: bx,
      z: bz,
      rx: 0.34,
      rz: 0.34,
      yaw: 0,
      strength: 0.50,
      softness: 0.26,
      height: 0,
      visible: true,
    });
  }

  // 8) 8 festive snow-flocked evergreen corner wreaths on chalet plaza-facing corner posts
  //    (placed on opposite side from chalet wrought-iron guild signs on indices 0,1,4,7,8)
  const guildChaletSet = new Set([0, 1, 4, 7, 8]);
  const wreathChaletIndices = [0, 1, 2, 4, 6, 7, 8, 9];
  for (const idx of wreathChaletIndices) {
    const site = chaletSites[idx];
    if (!site) continue;
    const side = guildChaletSet.has(idx) ? -1 : 1;
    const mSite = makeLocalMatrix(site.x, site.y ?? 0, site.z, site.yaw);
    const lx = side * (site.w * 0.50 + 0.04);
    const ly = Math.min(2.25, site.h * 0.44);
    const lz = site.d * 0.50 + 0.14;
    addCornerWreath(pineGeos, snowGeos, accentGeos, mSite, lx, ly, lz, side * 0.28, 0.33, 1200 + idx * 19);
  }

  // Build procedural 128x128 micro-sparkle/grain snow texture so close-up drifts look crisp and fluffy
  const snowGrainTex = createSnowGrainTexture();
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xe6effc,
    emissive: new THREE.Color(0x2c4268),
    emissiveIntensity: 0.32,
    roughness: 0.86,
    metalness: 0.02,
    bumpMap: snowGrainTex,
    bumpScale: 0.036,
    roughnessMap: snowGrainTex,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x3b251c,
    roughness: 0.88,
    metalness: 0.04,
  });
  const logEndMat = new THREE.MeshStandardMaterial({
    color: 0xc2935b,
    roughness: 0.82,
    metalness: 0.02,
  });
  const pineMat = new THREE.MeshStandardMaterial({
    color: 0x154028,
    emissive: new THREE.Color(0x06160d),
    emissiveIntensity: 0.25,
    roughness: 0.84,
    metalness: 0.02,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xd6c7b0,
    emissive: new THREE.Color(0x46331f),
    emissiveIntensity: 0.30,
    roughness: 0.78,
    metalness: 0.04,
    bumpMap: snowGrainTex,
    bumpScale: 0.024,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0x3a2610),
    emissiveIntensity: 0.24,
    roughness: 0.30,
    metalness: 0.54,
    vertexColors: true,
    envMapIntensity: 1.45,
  });

  // Merge cleanly into at most 6 meshes total by material (<= 6 draw calls!)
  const buckets = [
    { name: 'VillageSnowDrifts', geos: snowGeos, mat: snowMat },
    { name: 'VillageWeatheredWood', geos: woodGeos, mat: woodMat },
    { name: 'VillageSplitLogEnds', geos: logEndGeos, mat: logEndMat },
    { name: 'VillagePineShrubs', geos: pineGeos, mat: pineMat },
    { name: 'VillageCarvedStone', geos: stoneGeos, mat: stoneMat },
    { name: 'VillageFestiveAccents', geos: accentGeos, mat: accentMat },
  ];
  for (const b of buckets) {
    if (!b.geos.length) continue;
    const merged = mergeGeometries(b.geos, false);
    for (const g of b.geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, b.mat);
    mesh.name = b.name;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return { group, contactStatic };
}

function makeLocalMatrix(x, y, z, yaw) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  return m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
}

function toWorldXZ(originX, originZ, yaw, lx, lz) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return {
    x: originX + lx * c + lz * s,
    z: originZ - lx * s + lz * c,
  };
}

function pushGeo(bucket, geo, matrix) {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (nonIdx !== geo) geo.dispose();
  if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
  if (!nonIdx.attributes.uv) {
    const count = nonIdx.attributes.position.count;
    const uvs = new Float32Array(count * 2);
    const pos = nonIdx.attributes.position;
    for (let i = 0; i < count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.65;
      uvs[i * 2 + 1] = pos.getZ(i) * 0.65;
    }
    nonIdx.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  nonIdx.applyMatrix4(matrix);
  bucket.push(nonIdx);
}

/**
 * Sculpts an organic snowdrift strip along a wall segment (x0,z0)->(x1,z1), tapering down to y = -0.025.
 */
function buildSnowDriftStrip(x0, z0, x1, z1, nx, nz, reach, height, seed) {
  const segL = 12;
  const segW = 5;
  const positions = [];
  const uvs = [];
  const indices = [];

  const crossY = (z1 - z0) * nx - (x1 - x0) * nz;
  const flip = crossY < 0;
  for (let i = 0; i <= segL; i++) {
    const u = i / segL;
    const endEnv = Math.pow(Math.sin(u * Math.PI), 0.58);
    const wave = 0.84 + 0.16 * Math.sin(u * Math.PI * 3.2 + seed) + 0.08 * Math.cos(u * Math.PI * 5.7 + seed * 1.7);
    const bx = mix(x0, x1, u);
    const bz = mix(z0, z1, u);

    for (let j = 0; j <= segW; j++) {
      const v = j / segW;
      const outScale = v === 0 ? -0.10 : mix(0.02, reach * (0.86 + 0.14 * wave), v) * (0.42 + 0.58 * endEnv);
      const px = bx + nx * outScale;
      const pz = bz + nz * outScale;

      let py;
      if (v === 0) {
        py = mix(-0.025, 0.06, endEnv);
      } else if (v <= 0.25) {
        const k = v / 0.25;
        py = mix(-0.025, height * endEnv * wave, Math.sin(k * Math.PI * 0.5));
      } else {
        const k = (v - 0.25) / 0.75;
        py = mix(height * endEnv * wave, -0.025, Math.pow(k, 0.68));
      }

      positions.push(px, py, pz);
      uvs.push(px * 0.72, pz * 0.72);

      if (i < segL && j < segW) {
        const a = i * (segW + 1) + j;
        const b = a + segW + 1;
        const c = a + 1;
        const d = b + 1;
        if (flip) indices.push(a, c, b, c, d, b);
        else indices.push(a, b, c, c, b, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpts an organic snow mound tapering smoothly to y = -0.025 around its skirt.
 */
function buildSnowMound(cx, cz, rx, rz, height, seed) {
  const segA = 14;
  const segR = 5;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let ir = 0; ir <= segR; ir++) {
    const fr = ir / segR;
    for (let ia = 0; ia <= segA; ia++) {
      const ang = (ia / segA) * Math.PI * 2;
      const lobe = 1.0 + 0.14 * Math.sin(ang * 3.0 + seed) + 0.08 * Math.cos(ang * 5.0 - seed * 1.4);
      const px = cx + Math.cos(ang) * rx * fr * lobe;
      const pz = cz + Math.sin(ang) * rz * fr * lobe;
      const dome = Math.cos(fr * Math.PI * 0.5);
      const py = mix(-0.025, height * (0.92 + 0.08 * lobe), Math.pow(Math.max(0, dome), 0.75));
      positions.push(px, py, pz);
      uvs.push(px * 0.72, pz * 0.72);

      if (ir < segR && ia < segA) {
        const a = ir * (segA + 1) + ia;
        const b = a + segA + 1;
        const c = a + 1;
        const d = b + 1;
        indices.push(a, c, b, c, d, b);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function addFirewoodShelter(snowGeos, woodGeos, logEndGeos, parentMat, lx, lz, side, seed) {
  const rng = mulberry32(seed);
  const localMat = new THREE.Matrix4().makeTranslation(lx, 0, lz);
  const fullMat = new THREE.Matrix4().multiplyMatrices(parentMat, localMat);

  const shelterW = 0.44;
  const shelterD = 1.18;
  const shelterH = 0.88;

  // Bottom skids & vertical posts
  for (const sz of [-0.52, 0.52]) {
    const skid = new THREE.BoxGeometry(shelterW + 0.04, 0.055, 0.07);
    skid.translate(0, 0.028, sz);
    pushGeo(woodGeos, skid, fullMat);

    for (const sx of [-0.18, 0.18]) {
      const postH = sx * side < 0 ? shelterH + 0.04 : shelterH - 0.04;
      const post = new THREE.BoxGeometry(0.065, postH, 0.065);
      post.translate(sx, postH * 0.5, sz);
      pushGeo(woodGeos, post, fullMat);
    }
  }

  // Sloped timber roof plank shedding away from chalet wall
  const roof = new THREE.BoxGeometry(shelterW + 0.14, 0.05, shelterD + 0.12);
  roof.rotateZ(-side * 0.16);
  roof.translate(0, shelterH + 0.02, 0);
  pushGeo(woodGeos, roof, fullMat);

  // Sculpted snow cap resting on top of the firewood shelter roof
  const snowCap = new THREE.BoxGeometry(shelterW + 0.18, 0.11, shelterD + 0.16, 4, 2, 6);
  const sp = snowCap.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i);
    const y = sp.getY(i);
    const z = sp.getZ(i);
    if (y > 0) {
      const edge = Math.max(Math.abs(x) / ((shelterW + 0.18) * 0.5), Math.abs(z) / ((shelterD + 0.16) * 0.5));
      const pillow = (1 - Math.pow(Math.min(1, edge), 2.2)) * 0.055 + Math.sin(z * 4.5 + seed) * 0.014;
      sp.setY(i, y + pillow);
    }
  }
  snowCap.computeVertexNormals();
  snowCap.rotateZ(-side * 0.16);
  snowCap.translate(0, shelterH + 0.095, 0);
  pushGeo(snowGeos, snowCap, fullMat);

  // 3 rows of stacked split logs oriented along X (cut ends facing outward from wall)
  const rows = 3;
  const cols = 6;
  for (let r = 0; r < rows; r++) {
    const y = 0.125 + r * 0.145;
    const rowCols = cols - (r % 2);
    for (let c = 0; c < rowCols; c++) {
      const z = mix(-0.41, 0.41, rowCols === 1 ? 0.5 : c / (rowCols - 1)) + (rng() - 0.5) * 0.015;
      const rad = 0.062 + rng() * 0.014;
      const len = 0.36 + rng() * 0.05;
      const xOff = (rng() - 0.5) * 0.025;

      const bark = new THREE.CylinderGeometry(rad, rad * 1.03, len, 7, 1, true);
      bark.rotateZ(Math.PI / 2);
      bark.translate(xOff, y, z);
      pushGeo(woodGeos, bark, fullMat);

      for (const endSign of [-1, 1]) {
        const cap = new THREE.CircleGeometry(rad * 0.98, 7);
        cap.rotateY(endSign > 0 ? Math.PI / 2 : -Math.PI / 2);
        cap.translate(xOff + endSign * len * 0.5, y, z);
        pushGeo(logEndGeos, cap, fullMat);
      }
    }
  }
}

function addSprucePlanter(snowGeos, woodGeos, pineGeos, parentMat, lx, lz, seed) {
  const rng = mulberry32(seed);
  const localMat = new THREE.Matrix4().makeTranslation(lx, 0, lz);
  const fullMat = new THREE.Matrix4().multiplyMatrices(parentMat, localMat);

  // Dark timber planter box + rim collar
  const box = new THREE.BoxGeometry(0.48, 0.36, 0.48);
  box.translate(0, 0.18, 0);
  pushGeo(woodGeos, box, fullMat);

  const rim = new THREE.BoxGeometry(0.55, 0.065, 0.55);
  rim.translate(0, 0.365, 0);
  pushGeo(woodGeos, rim, fullMat);

  // Soil-level snow cushion inside planter
  const soilSnow = new THREE.CylinderGeometry(0.21, 0.24, 0.07, 8);
  soilSnow.translate(0, 0.39, 0);
  pushGeo(snowGeos, soilSnow, fullMat);

  // Short trunk stem
  const stem = new THREE.CylinderGeometry(0.032, 0.045, 0.22, 6);
  stem.translate(0, 0.46, 0);
  pushGeo(woodGeos, stem, fullMat);

  // 3 stacked pine needle cone tiers + subtle snow flocking caps
  const tiers = [
    { y: 0.64, r: 0.30, h: 0.34 },
    { y: 0.85, r: 0.23, h: 0.29 },
    { y: 1.03, r: 0.15, h: 0.24 },
  ];
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    const rot = rng() * Math.PI * 2;
    const pine = new THREE.ConeGeometry(t.r, t.h, 9, 1);
    pine.rotateY(rot);
    pine.translate(0, t.y, 0);
    pushGeo(pineGeos, pine, fullMat);

    // Light snow flocking perched cleanly on upper slope of each bough tier
    const snowCap = new THREE.ConeGeometry(t.r * 0.84, t.h * 0.52, 9, 1);
    snowCap.rotateY(rot + 0.2);
    snowCap.translate(0, t.y + t.h * 0.24, 0);
    pushGeo(snowGeos, snowCap, fullMat);
  }
}

function addRoyalUrnPlanter(snowGeos, stoneGeos, accentGeos, pineGeos, parentMat, lx, lz, seed) {
  const rng = mulberry32(seed);
  const localMat = new THREE.Matrix4().makeTranslation(lx, 0, lz);
  const fullMat = new THREE.Matrix4().multiplyMatrices(parentMat, localMat);

  // Carved stone classical pedestal urn with gilded neck band & winter spruce topiary
  const urnProfile = [
    [0, 0], [0.29, 0], [0.29, 0.12], [0.19, 0.20], [0.15, 0.34],
    [0.31, 0.50], [0.34, 0.64], [0.28, 0.72], [0.32, 0.76], [0.22, 0.76], [0, 0.70],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  pushGeo(stoneGeos, new THREE.LatheGeometry(urnProfile, 10), fullMat);

  const band = new THREE.TorusGeometry(0.325, 0.020, 5, 12);
  band.rotateX(Math.PI / 2);
  band.translate(0, 0.62, 0);
  pushColoredGeo(accentGeos, band, fullMat, 0xe4ba5e);

  const soilSnow = new THREE.CylinderGeometry(0.24, 0.27, 0.08, 8);
  soilSnow.translate(0, 0.74, 0);
  pushGeo(snowGeos, soilSnow, fullMat);

  const tiers = [
    { y: 0.98, r: 0.34, h: 0.40 },
    { y: 1.24, r: 0.26, h: 0.34 },
    { y: 1.46, r: 0.17, h: 0.28 },
  ];
  for (const t of tiers) {
    const rot = rng() * Math.PI * 2;
    const pine = new THREE.ConeGeometry(t.r, t.h, 9, 1);
    pine.rotateY(rot);
    pine.translate(0, t.y, 0);
    pushGeo(pineGeos, pine, fullMat);

    const snowCap = new THREE.ConeGeometry(t.r * 0.84, t.h * 0.50, 9, 1);
    snowCap.rotateY(rot + 0.2);
    snowCap.translate(0, t.y + t.h * 0.25, 0);
    pushGeo(snowGeos, snowCap, fullMat);
  }
}

function pushColoredGeo(bucket, geo, matrix, hexColor) {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (nonIdx !== geo) geo.dispose();
  if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
  const count = nonIdx.attributes.position.count;
  if (!nonIdx.attributes.uv) {
    const uvs = new Float32Array(count * 2);
    const pos = nonIdx.attributes.position;
    for (let i = 0; i < count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.65;
      uvs[i * 2 + 1] = pos.getZ(i) * 0.65;
    }
    nonIdx.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  const col = new THREE.Color(hexColor);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  nonIdx.applyMatrix4(matrix);
  bucket.push(nonIdx);
}

/**
 * Sculpts a classic European carved octagonal stone plaza bollard with brass collar ring, finial & snow cap.
 */
function addStoneBollard(stoneGeos, snowGeos, accentGeos, parentMat, seed) {
  // Ground snow collar settling bollard naturally onto the cobblestones
  pushGeo(snowGeos, buildSnowMound(0, 0, 0.34, 0.34, 0.095, seed), parentMat);

  // Carved octagonal stone profile (plinth -> chamfer -> tapered shaft -> stone collar -> dome crown)
  const profile = [
    [0, 0],
    [0.215, 0],
    [0.215, 0.11],
    [0.175, 0.17],
    [0.155, 0.19],
    [0.132, 0.61],
    [0.168, 0.65],
    [0.168, 0.70],
    [0.138, 0.74],
    [0.105, 0.805],
    [0.052, 0.848],
    [0, 0.862],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const shaft = new THREE.LatheGeometry(profile, 8);
  pushGeo(stoneGeos, shaft, parentMat);

  // Ornate gilded brass neck band & tiny finial bead
  const ring = new THREE.TorusGeometry(0.154, 0.016, 5, 12);
  ring.rotateX(Math.PI / 2);
  ring.translate(0, 0.625, 0);
  pushColoredGeo(accentGeos, ring, parentMat, 0xd8a84a);

  const finial = new THREE.SphereGeometry(0.038, 7, 5);
  finial.scale(1, 1.18, 1);
  finial.translate(0, 0.888, 0);
  pushColoredGeo(accentGeos, finial, parentMat, 0xe8bc5e);

  // Soft snow cap cushion perched on the dome shoulder (leaving top brass finial peeking out!)
  const cap = new THREE.SphereGeometry(0.145, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.56);
  cap.scale(1.06, 0.52, 1.04);
  cap.translate(0, 0.805, 0);
  pushGeo(snowGeos, cap, parentMat);
}

/**
 * Sculpts a festive snow-flocked evergreen corner wreath with crimson velvet ribbon bow & gold baubles.
 */
function addCornerWreath(pineGeos, snowGeos, accentGeos, parentMat, lx, ly, lz, localYaw, radius, seed) {
  const rng = mulberry32(seed);
  const localMat = makeLocalMatrix(lx, ly, lz, localYaw);
  const fullMat = new THREE.Matrix4().multiplyMatrices(parentMat, localMat);

  // Lush evergreen ring base + angled spruce tuft sprigs around perimeter
  const baseRing = new THREE.TorusGeometry(radius, radius * 0.24, 6, 16);
  pushGeo(pineGeos, baseRing, fullMat);

  const tufts = 12;
  for (let i = 0; i < tufts; i++) {
    const a = (i / tufts) * Math.PI * 2;
    const cone = new THREE.ConeGeometry(radius * 0.21, radius * 0.44, 5);
    cone.rotateZ(a - Math.PI * 0.18);
    cone.rotateX(0.32 + (rng() - 0.5) * 0.2);
    cone.translate(Math.cos(a) * radius * 0.96, Math.sin(a) * radius * 0.96, radius * 0.06);
    pushGeo(pineGeos, cone, fullMat);

    // Subtle snow dusting along upper arc of wreath
    if (Math.sin(a) > 0.15) {
      const snowFlock = new THREE.SphereGeometry(radius * 0.17, 6, 4);
      snowFlock.scale(1.15, 0.58, 0.82);
      snowFlock.translate(Math.cos(a) * radius * 0.98, Math.sin(a) * radius * 1.04, radius * 0.12);
      pushGeo(snowGeos, snowFlock, fullMat);
    }

    // Alternating gold & crimson ornaments tucked around the greenery
    if (i % 2 === 0) {
      const orb = new THREE.SphereGeometry(radius * 0.115, 6, 4);
      orb.translate(Math.cos(a + 0.16) * radius * 0.92, Math.sin(a + 0.16) * radius * 0.92, radius * 0.22);
      pushColoredGeo(accentGeos, orb, fullMat, i % 4 === 0 ? 0xe5b855 : 0xb81a2c);
    }
  }

  // Sculpted crimson velvet bow + trailing tails + gold knot at the base of the wreath
  const bowY = -radius * 0.96;
  const bowZ = radius * 0.24;
  for (const s of [-1, 1]) {
    const loop = new THREE.SphereGeometry(radius * 0.19, 7, 5);
    loop.scale(1.35, 0.72, 0.52);
    loop.rotateZ(s * 0.34);
    loop.translate(s * radius * 0.22, bowY + radius * 0.05, bowZ);
    pushColoredGeo(accentGeos, loop, fullMat, 0xb2192c);

    const tail = new THREE.BoxGeometry(radius * 0.15, radius * 0.44, radius * 0.06);
    tail.rotateZ(s * 0.26);
    tail.translate(s * radius * 0.15, bowY - radius * 0.22, bowZ - radius * 0.03);
    pushColoredGeo(accentGeos, tail, fullMat, 0x9b1424);
  }
  const knot = new THREE.SphereGeometry(radius * 0.11, 6, 4);
  knot.translate(0, bowY, bowZ + radius * 0.06);
  pushColoredGeo(accentGeos, knot, fullMat, 0xe8bc5e);
}

function createSnowGrainTexture() {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const rng = mulberry32(4207);
  for (let i = 0; i < size * size; i++) {
    const base = 185 + Math.floor(rng() * 55);
    const sparkle = rng() > 0.965 ? 255 : base;
    const idx = i * 4;
    data[idx] = sparkle;
    data[idx + 1] = sparkle;
    data[idx + 2] = sparkle;
    data[idx + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
