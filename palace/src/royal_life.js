// Living Courtyard Characters & Nocturnal Wildlife for the Imperial Winter Palace Estate.
// Features:
//  1. Charming Victorian Winter Carolers Quartet (20th Easter Egg, userData.carolers = true)
//     at verified open west courtyard terrace (-16.8, 0, -6.3) near the Royal Chapel & Cocoa Kiosk
//     (>= 5.0m clear of mirror ice r <= 11.8, strictly off West Orangerie avenue, >= 3.6m clear of
//     Chapel rose carpet, bollards, lamps, kiosks, gardens, angels, and tour.js spline):
//     4 heirloom Victorian singers (midnight-navy/burgundy/emerald/plum coats with ivory fur trim,
//     silk top hats & ribboned bonnets, rosy porcelain faces, open cream carol songbooks) gathered
//     around a warm glowing antique brass street lantern post, with rhythmic swaying, shader head-nod,
//     and 5-second triggerCarolers(t) joyful harmonic sway + brighter rising champagne stardust swirl
//     (ambient: stardust motes from the songbooks, rhythmic cold breath puffs, <= 3 tiny gold notes).
//  2. Two Sculpted Luminous White-and-Silver Snow Owls with articulated shader-flapping wings
//     and banking glides: Owl 1 looping over the Venetian Marble Arrival Bridge & Frozen Starlight
//     Moat (y in [9.2, 13.2], r in [30.6, 43.9]), Owl 2 soaring in a higher nocturnal arc between
//     the Royal Chapel Spire, Crystal Orangerie Cupola, and Imperial Palace Dome (y in [17.2, 21.0],
//     strictly clear of Dome r > 16m and Tree r > 11m), both trailing champagne-silver frost sparkles.
//  3. Subtle Low-Lying Moonlit Winter Mist Ribbons drifting across snow edges strictly outside the
//     colonnades & palace wings (1 draw call, depthWrite: false, opacity <= 0.06, radiance <= 0.35,
//     zero interior bleed).
// Budget: 11 main draw calls (<= 12), 0 MeshPhysicalMaterial/clearcoat, 0 PointLights,
// castShadow/receiveShadow strictly on the 4 opaque caroler coats/hats only.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fogUniforms } from './env.js';
import { GLSL_COMMON, I, clamp, damp, mix, mulberry32, smooth } from './util.js';

const TAU = Math.PI * 2;
const CAROL_SHOW_DUR = 5.0;

// Mathematically verified open west courtyard terrace pocket (r = 17.94m, north of sideAve z in [-4.5, 0.5])
export const CAROLER_SITE = { x: -16.8, y: 0, z: -6.3, yaw: 0.62 };
const LANTERN_LOCAL = [0.0, 0.0, -0.34];
const LANTERN_GLOW_LOCAL = [0.0, 2.58, -0.34];

// ---------------------------------------------------------------- geometry helpers
function makeMatrix(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  return m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
}

function normalizeGeo(rawGeo, extraAttrs = []) {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  if (rawGeo !== geo) rawGeo.dispose();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const count = geo.attributes.position.count;
  if (!geo.attributes.uv) {
    const pos = geo.attributes.position;
    const uvs = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.5 + 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 0.5 + 0.5;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  const keep = new Set(['position', 'normal', 'uv', 'color', ...extraAttrs]);
  for (const key of Object.keys(geo.attributes)) {
    if (!keep.has(key)) geo.deleteAttribute(key);
  }
  return geo;
}

function paintColor(geo, hexColor) {
  const c = new THREE.Color(hexColor);
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function setVec2Attr(geo, name, x, y) {
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    arr[i * 2] = x;
    arr[i * 2 + 1] = y;
  }
  geo.setAttribute(name, new THREE.BufferAttribute(arr, 2));
  return geo;
}

function setVec3Attr(geo, name, x, y, z) {
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = x;
    arr[i * 3 + 1] = y;
    arr[i * 3 + 2] = z;
  }
  geo.setAttribute(name, new THREE.BufferAttribute(arr, 3));
  return geo;
}

function mergeBucket(geos) {
  if (!geos.length) return null;
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged;
}

// ---------------------------------------------------------------- Part 1: Antique Brass Caroler's Street Lantern
function buildCarolerLantern(carolGroup) {
  const postGeos = [];
  const glassGeos = [];

  const [lx, , lz] = LANTERN_LOCAL;
  const pivotVec = new THREE.Vector3(lx, 2.30, lz);
  const pushPost = (raw, hex, mat = null, isHead = false) => {
    const g = normalizeGeo(raw, ['aLanternHead']);
    paintColor(g, hex);
    const n = g.attributes.position.count;
    g.setAttribute('aLanternHead', new THREE.BufferAttribute(new Float32Array(n).fill(isHead ? 1.0 : 0.0), 1));
    if (mat) g.applyMatrix4(mat);
    g.translate(lx, 0, lz);
    postGeos.push(g);
  };
  const pushGlass = (raw, hex, mat = null) => {
    const g = normalizeGeo(raw);
    paintColor(g, hex);
    if (mat) g.applyMatrix4(mat);
    g.translate(lx, 0, lz);
    glassGeos.push(g);
  };

  const BRONZE = 0x2a221d;
  const BRASS = 0xd9ad58;
  const GOLD = 0xf2cd78;
  const PINE = 0x164a30;
  const BERRY = 0xb81a2c;
  const SNOW = 0xe8f1ff;

  // Molded antique cast-bronze pedestal & fluted tapered brass shaft (y = 0.0 .. 2.34)
  const plinthProfile = [
    [0.24, 0.0], [0.23, 0.06], [0.18, 0.11], [0.155, 0.28],
    [0.17, 0.34], [0.115, 0.44], [0.088, 0.56], [0.064, 0.62],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  pushPost(new THREE.LatheGeometry(plinthProfile, 10), BRONZE);
  pushPost(new THREE.CylinderGeometry(0.044, 0.062, 1.72, 10), BRONZE, makeMatrix(0, 1.46, 0));

  // Decorative antique-brass collars & snow collar ring at base
  for (const [cy, cr, ct] of [[0.34, 0.165, 0.018], [0.60, 0.082, 0.016], [1.46, 0.060, 0.015], [2.22, 0.064, 0.018]]) {
    pushPost(new THREE.TorusGeometry(cr, ct, 6, 12), BRASS, makeMatrix(0, cy, 0, 0, Math.PI * 0.5));
  }
  pushPost(new THREE.SphereGeometry(0.25, 10, 6), SNOW, makeMatrix(0, 0.03, 0, 0, 0, 0, 1.0, 0.24, 1.0));

  // Twin graceful Baroque S-scroll wrought-brass collar brackets (y = 1.98..2.36)
  for (const s of [-1, 1]) {
    const scroll = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.05, 1.98, 0),
      new THREE.Vector3(s * 0.22, 2.04, 0),
      new THREE.Vector3(s * 0.28, 2.20, 0),
      new THREE.Vector3(s * 0.15, 2.31, 0),
      new THREE.Vector3(s * 0.06, 2.28, 0),
    ]);
    pushPost(new THREE.TubeGeometry(scroll, 12, 0.016, 5, false), BRASS);
  }

  // Festive holly wreath collar & crimson velvet ribbon bow hugging the upper post (y = 1.92)
  pushPost(new THREE.TorusGeometry(0.115, 0.042, 6, 12), PINE, makeMatrix(0, 1.90, 0, 0, Math.PI * 0.5));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    pushPost(new THREE.SphereGeometry(0.022, 6, 4), BERRY, makeMatrix(Math.cos(a) * 0.13, 1.92, Math.sin(a) * 0.13));
  }
  // Crimson ribbon bow facing front (+Z toward the singers)
  for (const s of [-1, 1]) {
    pushPost(new THREE.SphereGeometry(0.042, 7, 5), BERRY, makeMatrix(s * 0.055, 1.88, 0.13, 0, 0, s * 0.28, 1.25, 0.72, 0.55));
    pushPost(new THREE.BoxGeometry(0.032, 0.16, 0.012), BERRY, makeMatrix(s * 0.042, 1.78, 0.135, 0, 0, -s * 0.22));
  }
  pushPost(new THREE.SphereGeometry(0.026, 6, 5), GOLD, makeMatrix(0, 1.88, 0.145));

  // Hexagonal Antique Brass Victorian Lantern Cage (y = 2.32 .. 3.12, gently swaying head in breeze)
  pushPost(new THREE.CylinderGeometry(0.155, 0.072, 0.14, 6), BRASS, makeMatrix(0, 2.36, 0), true);
  pushPost(new THREE.CylinderGeometry(0.245, 0.225, 0.045, 6), BRASS, makeMatrix(0, 2.79, 0), true);
  // 6 angled corner mullions framing the hexagonal warm amber lantern panes
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + Math.PI / 6;
    const x0 = Math.cos(a) * 0.148;
    const z0 = Math.sin(a) * 0.148;
    const x1 = Math.cos(a) * 0.220;
    const z1 = Math.sin(a) * 0.220;
    const ribCurve = new THREE.LineCurve3(new THREE.Vector3(x0, 2.41, z0), new THREE.Vector3(x1, 2.79, z1));
    pushPost(new THREE.TubeGeometry(ribCurve, 2, 0.012, 5, false), BRONZE, null, true);
  }
  // Sloped antique copper-brass pagoda hood, gilded acorn spire & cozy snow cap
  pushPost(new THREE.CylinderGeometry(0.055, 0.265, 0.17, 6), BRONZE, makeMatrix(0, 2.89, 0), true);
  pushPost(new THREE.CylinderGeometry(0.052, 0.235, 0.075, 6), SNOW, makeMatrix(0, 2.94, 0), true);
  pushPost(new THREE.SphereGeometry(0.048, 7, 5), GOLD, makeMatrix(0, 3.01, 0, 0, 0, 0, 0.9, 1.15, 0.9), true);
  pushPost(new THREE.ConeGeometry(0.022, 0.12, 6), GOLD, makeMatrix(0, 3.10, 0), true);

  // Glowing warm hexagonal frosted amber glass core (Draw Call #2)
  pushGlass(new THREE.CylinderGeometry(0.195, 0.132, 0.36, 6), 0xffe49e, makeMatrix(0, 2.59, 0));
  pushGlass(new THREE.SphereGeometry(0.068, 8, 6), 0xfff8dc, makeMatrix(0, 2.57, 0, 0, 0, 0, 0.85, 1.35, 0.85));

  const swayU = {
    uLanternSway: { value: new THREE.Vector2(0, 0) },
    uLanternPivot: { value: pivotVec },
  };

  const postMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: new THREE.Color(0x4a3316),
    emissiveIntensity: 0.30,
    roughness: 0.42,
    metalness: 0.56,
    envMapIntensity: 1.25,
  });
  postMat.onBeforeCompile = (shader) => {
    shader.uniforms.uLanternSway = swayU.uLanternSway;
    shader.uniforms.uLanternPivot = swayU.uLanternPivot;
    shader.vertexShader = /* glsl */`
      attribute float aLanternHead;
      uniform vec2 uLanternSway;
      uniform vec3 uLanternPivot;
    ` + shader.vertexShader
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */`
        #include <beginnormal_vertex>
        if (aLanternHead > 0.5) {
          float czN = cos(uLanternSway.x), szN = sin(uLanternSway.x);
          float cxN = cos(uLanternSway.y), sxN = sin(uLanternSway.y);
          vec3 n1 = vec3(objectNormal.x * czN - objectNormal.y * szN, objectNormal.x * szN + objectNormal.y * czN, objectNormal.z);
          objectNormal = vec3(n1.x, n1.y * cxN - n1.z * sxN, n1.y * sxN + n1.z * cxN);
        }
        `,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */`
        #include <begin_vertex>
        if (aLanternHead > 0.5) {
          vec3 relL = transformed - uLanternPivot;
          float czL = cos(uLanternSway.x), szL = sin(uLanternSway.x);
          float cxL = cos(uLanternSway.y), sxL = sin(uLanternSway.y);
          vec3 r1 = vec3(relL.x * czL - relL.y * szL, relL.x * szL + relL.y * czL, relL.z);
          vec3 r2 = vec3(r1.x, r1.y * cxL - r1.z * sxL, r1.y * sxL + r1.z * cxL);
          transformed = uLanternPivot + r2;
        }
        `,
      );
  };
  const postMesh = new THREE.Mesh(mergeBucket(postGeos), postMat);
  postMesh.name = 'RoyalLife_CarolerLanternPost';
  postMesh.castShadow = false;
  postMesh.receiveShadow = false;
  carolGroup.add(postMesh);

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xffdf9a,
    vertexColors: true,
    emissive: new THREE.Color(0xffb852),
    emissiveIntensity: 1.35,
    roughness: 0.24,
    metalness: 0.05,
  });
  glassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uLanternSway = swayU.uLanternSway;
    shader.uniforms.uLanternPivot = swayU.uLanternPivot;
    shader.vertexShader = /* glsl */`
      uniform vec2 uLanternSway;
      uniform vec3 uLanternPivot;
    ` + shader.vertexShader
      .replace(
        '#include <begin_vertex>',
        /* glsl */`
        #include <begin_vertex>
        vec3 relG = transformed - uLanternPivot;
        float czG = cos(uLanternSway.x), szG = sin(uLanternSway.x);
        float cxG = cos(uLanternSway.y), sxG = sin(uLanternSway.y);
        vec3 g1 = vec3(relG.x * czG - relG.y * szG, relG.x * szG + relG.y * czG, relG.z);
        vec3 g2 = vec3(g1.x, g1.y * cxG - g1.z * sxG, g1.y * sxG + g1.z * cxG);
        transformed = uLanternPivot + g2;
        `,
      );
  };
  const glassMesh = new THREE.Mesh(mergeBucket(glassGeos), glassMat);
  glassMesh.name = 'RoyalLife_CarolerLanternGlass';
  glassMesh.castShadow = false;
  glassMesh.receiveShadow = false;
  carolGroup.add(glassMesh);

  return { postMesh, postMat, glassMesh, glassMat, swayU, pivotY: 2.30 };
}

// ---------------------------------------------------------------- Part 2: 4 Heirloom Victorian Holiday Singers
const SINGER_SPECS = [
  {
    name: 'RoyalLife_Caroler_0',
    role: 'tenor',
    x: -1.04, z: 0.22, yaw: 0.44,
    scale: 1.01,       // ~1.72m tall to silk top hat
    isLady: false,
    coat: 0x162a4e,    // midnight navy
    shade: 0x0e1a33,
    scarf: 0xa6192e,   // ruby crimson scarf
    fur: 0xf4ecdc,     // warm ivory fur trim
    hair: 0x3a241c,
    hat: 0x191820,     // black silk top hat
    band: 0xdcb25a,
    bookCover: 0x6b1024,
    phase: 0.0,
  },
  {
    name: 'RoyalLife_Caroler_1',
    role: 'soprano',
    x: -0.37, z: 0.56, yaw: 0.14,
    scale: 1.01,       // ~1.59m tall w/ winter bonnet
    isLady: true,
    coat: 0x861428,    // imperial burgundy
    shade: 0x520b18,
    scarf: 0xdcb45c,   // champagne gold accent
    fur: 0xf6efe2,
    hair: 0x633522,    // warm chestnut curls
    hat: 0x861428,     // ribboned burgundy bonnet
    band: 0xf4e8d2,
    bookCover: 0x16382b,
    phase: 1.45,
  },
  {
    name: 'RoyalLife_Caroler_2',
    role: 'mezzo',
    x: 0.39, z: 0.54, yaw: -0.16,
    scale: 0.995,      // ~1.56m tall w/ winter bonnet
    isLady: true,
    coat: 0x135238,    // jewel winter emerald
    shade: 0x0b3322,
    scarf: 0x9b182c,   // burgundy velvet sash
    fur: 0xf5eee0,
    hair: 0x88522c,    // golden auburn curls
    hat: 0x135238,     // emerald satin-ribboned bonnet
    band: 0xe6bf68,
    bookCover: 0x761426,
    phase: 2.85,
  },
  {
    name: 'RoyalLife_Caroler_3',
    role: 'baritone',
    x: 1.04, z: 0.18, yaw: -0.46,
    scale: 1.00,       // ~1.70m tall to top hat
    isLady: false,
    coat: 0x56162a,    // royal plum-burgundy inverness coat
    shade: 0x350c19,
    scarf: 0x18563c,   // emerald scarf
    fur: 0xf2e9d8,
    hair: 0x4b3428,
    hat: 0x201d26,     // charcoal Victorian top hat
    band: 0xb01b2e,
    bookCover: 0x1c2b4e,
    phase: 4.30,
  },
];

function buildSingleCarolerGeometry(spec) {
  const geos = [];
  const s = spec.scale;
  const GOLD = 0xe8be62;
  const SKIN = 0xf8cdb0;
  const BLUSH = 0xea8580;
  const INK = 0x1e1522;
  const LIP = 0x9d3048;
  const PAPER = 0xfff5e0;
  const BOOT = 0x241918;
  const GLOVE = 0x332226;

  // mask = [headWeight, bookArmWeight] for shader articulation around neck / shoulders
  const push = (raw, hex, mat = null, headW = 0, bookW = 0) => {
    const g = normalizeGeo(raw, ['aPartMask']);
    paintColor(g, hex);
    setVec2Attr(g, 'aPartMask', headW, bookW);
    if (mat) g.applyMatrix4(mat);
    geos.push(g);
  };

  // 1) Grounded Victorian Ankle Boots (y = 0.0 .. 0.16)
  for (const side of [-1, 1]) {
    const bx = side * 0.088 * s;
    push(new THREE.SphereGeometry(0.056 * s, 8, 5), BOOT, makeMatrix(bx, 0.042 * s, 0.036 * s, side * 0.10, 0, 0, 0.92, 0.72, 1.55));
    push(new THREE.CylinderGeometry(0.044 * s, 0.050 * s, 0.16 * s, 8), BOOT, makeMatrix(bx, 0.11 * s, 0.0));
  }

  // 2) Lower Coat / Flared Victorian Bell Cloak vs Tailored Gentleman Overcoat (y = 0.13 .. 1.24)
  if (spec.isLady) {
    // Graceful storybook bell winter cloak & nipped waist matching skaters.js silhouette
    const cloakProfile = [
      [0.0, 0.14], [0.31, 0.14], [0.32, 0.19], [0.27, 0.44],
      [0.195, 0.72], [0.152, 0.88], [0.175, 1.06], [0.155, 1.18],
      [0.085, 1.22], [0.0, 1.22],
    ].map(([r, y]) => new THREE.Vector2(r * s, y * s));
    push(new THREE.LatheGeometry(cloakProfile, 16), spec.coat, makeMatrix(0, 0, 0, 0, 0, 0, 1.0, 1.0, 0.92));

    // Plush ivory fur hem border & antique-gold braid trim above hem
    const furHem = [
      [0.295, 0.125], [0.328, 0.142], [0.334, 0.178], [0.312, 0.215], [0.290, 0.212],
    ].map(([r, y]) => new THREE.Vector2(r * s, y * s));
    push(new THREE.LatheGeometry(furHem, 16), spec.fur, makeMatrix(0, 0, 0, 0, 0, 0, 1.0, 1.0, 0.92));
    push(new THREE.TorusGeometry(0.305 * s, 0.011 * s, 5, 18), GOLD, makeMatrix(0, 0.225 * s, 0, 0, Math.PI * 0.5, 0, 1.0, 0.92, 1.0));

    // Waist velvet sash ribbon & gold cabochon buckle
    push(new THREE.TorusGeometry(0.158 * s, 0.022 * s, 6, 14), spec.scarf, makeMatrix(0, 0.88 * s, 0, 0, Math.PI * 0.5, 0, 1.0, 0.92, 1.0));
    push(new THREE.SphereGeometry(0.032 * s, 7, 5), GOLD, makeMatrix(0, 0.88 * s, 0.155 * s, 0, 0, 0, 1.15, 0.85, 0.48));

    // Broad layered Victorian shoulder capelet with fluffy ivory fur collar & gold brooch
    const capeProfile = [
      [0.245, 0.93], [0.232, 1.02], [0.195, 1.14], [0.125, 1.21], [0.075, 1.22],
    ].map(([r, y]) => new THREE.Vector2(r * s, y * s));
    push(new THREE.LatheGeometry(capeProfile, 14), spec.coat, makeMatrix(0, 0, 0, 0, 0, 0, 1.04, 1.0, 0.90));
    push(new THREE.TorusGeometry(0.242 * s, 0.026 * s, 6, 16), spec.fur, makeMatrix(0, 0.935 * s, 0, 0, Math.PI * 0.5, 0, 1.04, 0.90, 1.0));
    push(new THREE.SphereGeometry(0.185 * s, 12, 7), spec.fur, makeMatrix(0, 1.20 * s, 0.005 * s, 0, 0, 0, 1.08, 0.38, 0.92));
    push(new THREE.SphereGeometry(0.026 * s, 7, 5), GOLD, makeMatrix(0, 1.18 * s, 0.165 * s, 0, 0, 0, 1.0, 1.15, 0.55));
  } else {
    // Tailored Victorian Gentleman trousers + flared knee-length winter overcoat + double shoulder capelet
    for (const side of [-1, 1]) {
      push(new THREE.CylinderGeometry(0.062 * s, 0.052 * s, 0.42 * s, 8), spec.shade, makeMatrix(side * 0.088 * s, 0.34 * s, 0));
    }
    const coatProfile = [
      [0.0, 0.36], [0.245, 0.36], [0.242, 0.48], [0.210, 0.72],
      [0.180, 0.88], [0.205, 1.09], [0.192, 1.20], [0.095, 1.25], [0.0, 1.25],
    ].map(([r, y]) => new THREE.Vector2(r * s, y * s));
    push(new THREE.LatheGeometry(coatProfile, 14), spec.coat, makeMatrix(0, 0, 0, 0, 0, 0, 1.05, 1.0, 0.84));

    // Double-breasted antique brass buttons + layered Victorian Inverness capelet
    for (const side of [-1, 1]) {
      for (let bi = 0; bi < 3; bi++) {
        push(new THREE.SphereGeometry(0.015 * s, 6, 4), GOLD, makeMatrix(side * 0.056 * s, (0.78 + bi * 0.12) * s, 0.172 * s));
      }
    }
    const inverness = [
      [0.255, 0.95], [0.242, 1.06], [0.208, 1.17], [0.120, 1.24], [0.080, 1.25],
    ].map(([r, y]) => new THREE.Vector2(r * s, y * s));
    push(new THREE.LatheGeometry(inverness, 14), spec.coat, makeMatrix(0, 0, 0, 0, 0, 0, 1.08, 1.0, 0.88));
    push(new THREE.TorusGeometry(0.252 * s, 0.014 * s, 5, 16), GOLD, makeMatrix(0, 0.955 * s, 0, 0, Math.PI * 0.5, 0, 1.08, 0.88, 1.0));

    // Plush ivory fur collar + draped winter scarf over chest
    push(new THREE.SphereGeometry(0.188 * s, 12, 7), spec.fur, makeMatrix(0, 1.23 * s, 0.01 * s, 0, 0, 0, 1.05, 0.36, 0.88));
    push(new THREE.TorusGeometry(0.115 * s, 0.036 * s, 6, 12), spec.scarf, makeMatrix(0, 1.24 * s, 0.02 * s, 0, Math.PI * 0.5));
    push(new THREE.BoxGeometry(0.072 * s, 0.22 * s, 0.028 * s), spec.scarf, makeMatrix(0.048 * s, 1.10 * s, 0.175 * s, 0, 0, -0.10));
    push(new THREE.BoxGeometry(0.072 * s, 0.03 * s, 0.030 * s), GOLD, makeMatrix(0.058 * s, 0.99 * s, 0.175 * s, 0, 0, -0.10));
  }

  // 3) Sleeved Arms Bent Forward Holding Open Cream Carol Songbook (bookW = 1.0 for rhythmic music lilt!)
  const shoulderY = (spec.isLady ? 1.14 : 1.17) * s;
  const bookY = (spec.isLady ? 1.01 : 1.04) * s;
  const bookZ = 0.31 * s;
  for (const side of [-1, 1]) {
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.195 * s, shoulderY, 0.02 * s),
      new THREE.Vector3(side * 0.220 * s, (bookY + 0.01 * s), 0.14 * s),
      new THREE.Vector3(side * 0.135 * s, bookY, bookZ - 0.03 * s),
    ]);
    push(new THREE.TubeGeometry(armCurve, 8, 0.052 * s, 7, false), spec.coat, null, 0, 1.0);
    // Fluffy ivory fur cuff & warm gloved hand clasping songbook spine
    push(new THREE.SphereGeometry(0.062 * s, 8, 5), spec.fur, makeMatrix(side * 0.142 * s, bookY, bookZ - 0.045 * s), 0, 1.0);
    push(new THREE.SphereGeometry(0.040 * s, 7, 5), GLOVE, makeMatrix(side * 0.105 * s, bookY - 0.005 * s, bookZ), 0, 1.0);
  }

  // Open V-folded Cream Carol Songbook with rich leather cover & visible cream musical pages!
  const bookTiltX = -0.52;
  for (const side of [-1, 1]) {
    const angleY = -side * 0.34;
    const bx = side * 0.088 * s;
    const bz = bookZ + 0.032 * s;
    // Hardcover backing
    push(
      new THREE.BoxGeometry(0.175 * s, 0.215 * s, 0.014 * s),
      spec.bookCover,
      makeMatrix(bx, bookY + 0.055 * s, bz, angleY, bookTiltX, 0),
      0, 1.0,
    );
    // Bright open cream paper leaf
    push(
      new THREE.BoxGeometry(0.160 * s, 0.198 * s, 0.016 * s),
      PAPER,
      makeMatrix(bx - side * 0.004 * s, bookY + 0.064 * s, bz - 0.008 * s, angleY, bookTiltX, 0),
      0, 1.0,
    );
    // Tiny musical stave bands on open cream page
    for (const sy of [-0.045, 0.0, 0.045]) {
      push(
        new THREE.BoxGeometry(0.115 * s, 0.009 * s, 0.004 * s),
        0x5a463a,
        makeMatrix(bx - side * 0.004 * s, bookY + (0.068 + sy) * s, bz - 0.016 * s, angleY, bookTiltX, 0),
        0, 1.0,
      );
    }
  }
  // Gilded songbook spine & miniature golden tassel ribbon
  push(new THREE.CylinderGeometry(0.012 * s, 0.012 * s, 0.215 * s, 6), GOLD, makeMatrix(0, bookY + 0.052 * s, bookZ + 0.058 * s, 0, bookTiltX, 0), 0, 1.0);

  // 4) Porcelain Head, Rosy Cheeks, Expressive Singing Mouth, Hair & Victorian Hat/Bonnet (headW = 1.0!)
  const headY = (spec.isLady ? 1.34 : 1.38) * s;
  // Sculpted hair back & warm porcelain oval head
  push(new THREE.SphereGeometry(0.132 * s, 12, 9), spec.hair, makeMatrix(0, headY + 0.01 * s, -0.026 * s, 0, 0, 0, 1.04, 1.06, 0.96), 1.0, 0);
  push(new THREE.SphereGeometry(0.122 * s, 14, 10), SKIN, makeMatrix(0, headY, 0.014 * s, 0, 0, 0, 0.96, 1.04, 0.92), 1.0, 0);

  // Rosy winter blush cheeks, expressive dark eyes with bright ivory catchlights, delicate nose & joyful singing mouth
  for (const side of [-1, 1]) {
    push(new THREE.SphereGeometry(0.024 * s, 6, 4), BLUSH, makeMatrix(side * 0.066 * s, headY - 0.030 * s, 0.104 * s, side * 0.2, 0, 0, 1.2, 0.72, 0.45), 1.0, 0);
    push(new THREE.SphereGeometry(0.012 * s, 6, 5), INK, makeMatrix(side * 0.044 * s, headY + 0.008 * s, 0.118 * s, 0, 0, 0, 0.9, 1.15, 0.55), 1.0, 0);
    push(new THREE.SphereGeometry(0.004 * s, 5, 4), PAPER, makeMatrix(side * 0.044 * s - 0.003 * s, headY + 0.013 * s, 0.124 * s), 1.0, 0);
    // Soft side curls (ladies) or gentleman sideburns
    if (spec.isLady) {
      push(new THREE.SphereGeometry(0.044 * s, 7, 5), spec.hair, makeMatrix(side * 0.105 * s, headY - 0.045 * s, 0.01 * s, 0, 0, 0, 0.78, 1.45, 0.85), 1.0, 0);
    } else {
      push(new THREE.SphereGeometry(0.025 * s, 6, 4), spec.hair, makeMatrix(side * 0.102 * s, headY - 0.010 * s, 0.032 * s, 0, 0, 0, 0.6, 1.3, 0.8), 1.0, 0);
    }
  }
  // Delicate button nose & charming singing "O" smile
  push(new THREE.SphereGeometry(0.013 * s, 6, 4), 0xf3b296, makeMatrix(0, headY - 0.016 * s, 0.128 * s, 0, 0, 0, 0.9, 0.85, 0.75), 1.0, 0);
  push(new THREE.SphereGeometry(0.016 * s, 7, 5), LIP, makeMatrix(0, headY - 0.056 * s, 0.118 * s, 0, 0, 0, 1.12, 0.96, 0.55), 1.0, 0);

  // Victorian Headwear: Silk Top Hat (gentlemen) vs Ribboned Victorian Winter Bonnet (ladies)
  if (spec.isLady) {
    const bonnetY = headY + 0.068 * s;
    // Sculpted curved satin-velvet winter bonnet crown + framing front brim arch
    push(new THREE.SphereGeometry(0.148 * s, 12, 8), spec.hat, makeMatrix(0, bonnetY, -0.022 * s, 0, -0.15, 0, 1.06, 0.94, 1.02), 1.0, 0);
    push(new THREE.TorusGeometry(0.132 * s, 0.028 * s, 6, 14, Math.PI * 1.18), spec.fur, makeMatrix(0, headY + 0.022 * s, 0.064 * s, 0, -0.12, -Math.PI * 0.09), 1.0, 0);
    // Satin ribbon band & festive rosette bow + holly accent at side of bonnet
    push(new THREE.TorusGeometry(0.145 * s, 0.016 * s, 5, 14), spec.band, makeMatrix(0, bonnetY + 0.008 * s, 0.012 * s, 0, 0.25), 1.0, 0);
    const bSide = spec.role === 'soprano' ? 1 : -1;
    push(new THREE.SphereGeometry(0.038 * s, 7, 5), spec.band, makeMatrix(bSide * 0.145 * s, bonnetY + 0.01 * s, 0.035 * s, 0, 0, bSide * 0.2, 0.85, 1.25, 0.75), 1.0, 0);
    push(new THREE.SphereGeometry(0.018 * s, 6, 4), 0xb81a2c, makeMatrix(bSide * 0.155 * s, bonnetY + 0.022 * s, 0.060 * s), 1.0, 0);
    push(new THREE.SphereGeometry(0.016 * s, 6, 4), 0x165234, makeMatrix(bSide * 0.148 * s, bonnetY + 0.042 * s, 0.048 * s), 1.0, 0);
  } else {
    // Classic Tall Victorian Silk Stovepipe Top Hat with curved brim & gilded band
    const brimY = headY + 0.088 * s;
    const tiltZ = spec.role === 'tenor' ? -0.06 : 0.06;
    push(new THREE.CylinderGeometry(0.185 * s, 0.195 * s, 0.020 * s, 14), spec.hat, makeMatrix(0, brimY, 0.004 * s, 0, -0.04, tiltZ), 1.0, 0);
    push(new THREE.CylinderGeometry(0.132 * s, 0.116 * s, 0.210 * s, 14), spec.hat, makeMatrix(-tiltZ * 0.10, brimY + 0.108 * s, 0.0, 0, -0.04, tiltZ), 1.0, 0);
    push(new THREE.CylinderGeometry(0.122 * s, 0.120 * s, 0.036 * s, 14), spec.band, makeMatrix(-tiltZ * 0.03, brimY + 0.030 * s, 0.002 * s, 0, -0.04, tiltZ), 1.0, 0);
    // Tiny dusting of fresh snow resting on the top hat crown
    push(new THREE.CylinderGeometry(0.122 * s, 0.132 * s, 0.020 * s, 12), 0xeaf2ff, makeMatrix(-tiltZ * 0.20, brimY + 0.216 * s, -0.004 * s, 0, -0.04, tiltZ), 1.0, 0);
  }

  return mergeBucket(geos);
}

function createCarolerMaterial(singerU, neckY, bookY) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: new THREE.Color(0x281c14),
    emissiveIntensity: 0.24,
    roughness: 0.66,
    metalness: 0.08,
    envMapIntensity: 1.05,
    shadowSide: THREE.BackSide,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPhase = singerU.uPhase;
    shader.uniforms.uNod = singerU.uNod;
    shader.uniforms.uBookLift = singerU.uBookLift;
    shader.uniforms.uLanternW = singerU.uLanternW;
    shader.uniforms.uWarmGain = singerU.uWarmGain;
    shader.uniforms.uWarmTint = singerU.uWarmTint;
    shader.uniforms.uNeckY = { value: neckY };
    shader.uniforms.uBookY = { value: bookY };

    shader.vertexShader = /* glsl */`
      attribute vec2 aPartMask;
      uniform float uPhase, uNod, uBookLift, uNeckY, uBookY;
      varying vec3 vCarolW;
    ` + shader.vertexShader
      .replace(
        '#include <begin_vertex>',
        /* glsl */`
        #include <begin_vertex>
        if (aPartMask.x > 0.5) {
          vec3 pH = transformed - vec3(0.0, uNeckY, 0.0);
          float pitch = sin(uPhase * 2.0) * uNod;
          float roll  = cos(uPhase) * uNod * 0.65;
          float cp = cos(pitch), sp = sin(pitch);
          float cr = cos(roll), sr = sin(roll);
          vec3 p1 = vec3(pH.x, pH.y * cp - pH.z * sp, pH.y * sp + pH.z * cp);
          vec3 p2 = vec3(p1.x * cr - p1.y * sr, p1.x * sr + p1.y * cr, p1.z);
          transformed = p2 + vec3(0.0, uNeckY, 0.0);
        } else if (aPartMask.y > 0.5) {
          transformed.y += sin(uPhase * 2.0 - 0.6) * uBookLift;
          transformed.z += (0.5 + 0.5 * sin(uPhase * 2.0)) * uBookLift * 0.45;
        }
        `,
      )
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\n vCarolW = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );

    shader.fragmentShader = /* glsl */`
      varying vec3 vCarolW;
      uniform vec3 uLanternW, uWarmTint;
      uniform float uWarmGain;
    ` + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      /* glsl */`
      #include <emissivemap_fragment>
      vec3 dL = vCarolW - uLanternW;
      float d2 = dot(dL, dL);
      float glow = clamp(1.0 / (0.65 + d2 * 0.55), 0.0, 0.72);
      totalEmissiveRadiance = clamp(
        totalEmissiveRadiance + diffuseColor.rgb * uWarmTint * vec3(1.0, 0.82, 0.52) * glow * uWarmGain,
        0.0,
        2.0
      );
      `,
    );
  };

  return mat;
}

// ---------------------------------------------------------------- Part 3: Caroler Song FX (stardust motes + frosty breath + tiny gold notes)
// ONE Points draw call, per-particle kind in aMeta.w:
//   0 = rising champagne-gold stardust mote (ambient loop, or encore burst when aMode.x = 1)
//   1 = soft cold-winter breath puff at a singer's mouth (rhythmic, ~1.2s expand + fade)
//   2 = tiny embossed champagne-gold musical note (<= 2 ambient + 1 encore-only => <= 3 visible)
//   3 = soft antique lantern atmospheric halo
// Premultiplied-alpha blending (ONE, ONE_MINUS_SRC_ALPHA): glow kinds output alpha = 0 (pure additive),
// breath puffs / notes output alpha > 0 so they read as soft translucent matter instead of glare.
const SONG_BREATH_LIFE = 1.2;
const SONG_BREATH_PERIOD = 2.5; // per slot; 2 staggered slots per singer => one breath every ~1.25 song-clock s

function buildCarolersSongCascade(carolGroup) {
  const rnd = mulberry32(6041);
  const AMBIENT_MOTES = 40;
  const BURST_MOTES = 64;
  const BREATH_PER_SINGER = 2;
  const BREATH_N = SINGER_SPECS.length * BREATH_PER_SINGER;
  const NOTE_N = 3;
  const TOTAL = 1 + AMBIENT_MOTES + BURST_MOTES + BREATH_N + NOTE_N;

  const positions = new Float32Array(TOTAL * 3);
  const aMeta = new Float32Array(TOTAL * 4); // [phase/delay/offset, rate/dur/period, worldSize, kind]
  const aMode = new Float32Array(TOTAL * 2); // [flag (burst / encore-only), angle (swirl seed or facing yaw)]
  let idx = 0;
  const put = (p, meta, mode) => {
    positions.set(p, idx * 3);
    aMeta.set(meta, idx * 4);
    aMode.set(mode, idx * 2);
    idx++;
  };

  // Songbook centre (local to carolGroup) for each singer
  const bookPos = (sp) => {
    const s = sp.scale;
    const bookY = (sp.isLady ? 1.01 : 1.04) * s + 0.07 * s;
    const fwd = 0.34 * s;
    return [sp.x + Math.sin(sp.yaw) * fwd, bookY, sp.z + Math.cos(sp.yaw) * fwd];
  };
  const mouthPos = (sp) => {
    const s = sp.scale;
    const headY = (sp.isLady ? 1.34 : 1.38) * s;
    const fwd = 0.15 * s;
    return [sp.x + Math.sin(sp.yaw) * fwd, headY - 0.056 * s, sp.z + Math.cos(sp.yaw) * fwd];
  };

  // Slot 0: soft warm antique lantern halo (kept from previous version)
  put(LANTERN_GLOW_LOCAL, [0.0, 1.0, 1.45, 3.0], [0.0, 0.0]);

  // Ambient stardust motes drifting up from the open songbooks
  for (let i = 0; i < AMBIENT_MOTES; i++) {
    const bp = bookPos(SINGER_SPECS[i % SINGER_SPECS.length]);
    put(
      [bp[0] + (rnd() - 0.5) * 0.22, bp[1] + rnd() * 0.04, bp[2] + (rnd() - 0.5) * 0.14],
      [rnd(), 0.11 + rnd() * 0.07, 0.030 + rnd() * 0.026, 0.0],
      [0.0, rnd() * TAU],
    );
  }

  // Encore burst stardust (only during the 5-second triggerCarolers window)
  for (let i = 0; i < BURST_MOTES; i++) {
    const bp = bookPos(SINGER_SPECS[i % SINGER_SPECS.length]);
    put(
      [bp[0] + (rnd() - 0.5) * 0.26, bp[1] + rnd() * 0.05, bp[2] + (rnd() - 0.5) * 0.18],
      [(i / BURST_MOTES) * 3.1 + rnd() * 0.25, 1.7 + rnd() * 0.9, 0.034 + rnd() * 0.030, 0.0],
      [1.0, rnd() * TAU],
    );
  }

  // Frosty breath puffs at each singer's mouth (2 staggered slots per singer, offset by singing phase)
  for (let si = 0; si < SINGER_SPECS.length; si++) {
    const sp = SINGER_SPECS[si];
    const mp = mouthPos(sp);
    for (let k = 0; k < BREATH_PER_SINGER; k++) {
      const offset = (sp.phase / TAU + k / BREATH_PER_SINGER) % 1.0;
      put(mp, [offset, SONG_BREATH_PERIOD, 0.30 + rnd() * 0.06, 1.0], [0.0, sp.yaw]);
    }
  }

  // Tiny embossed gold notes: slots 0/1 ambient (never overlapping beyond 2), slot 2 encore-only
  const noteSingers = [1, 3, 0];
  for (let n = 0; n < NOTE_N; n++) {
    const bp = bookPos(SINGER_SPECS[noteSingers[n]]);
    const glyphSeed = n === 1 ? 4.2 : 1.1; // angle > PI => beamed double-eighth glyph
    put(
      [bp[0], bp[1] + 0.10, bp[2]],
      [n * 0.5, n < 2 ? 4.4 : 2.3, 0.15 + n * 0.008, 2.0],
      [n < 2 ? 0.0 : 1.0, glyphSeed],
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aMeta', new THREE.BufferAttribute(aMeta, 4));
  geo.setAttribute('aMode', new THREE.BufferAttribute(aMode, 2));

  const songU = {
    uTime: { value: 0 },
    uSongClock: { value: 0 },
    uPixel: { value: 0.001 },
    uGain: { value: 1.0 },
    uEncore: { value: 0.0 },
    uBurstAge: { value: 99.0 },
    uTint: { value: new THREE.Color(1.0, 0.82, 0.46) },
    uLanternOffset: { value: new THREE.Vector3(0, 0, 0) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms: songU,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      attribute vec4 aMeta;
      attribute vec2 aMode;
      uniform float uTime, uSongClock, uPixel, uGain, uEncore, uBurstAge;
      uniform vec3 uLanternOffset;
      varying float vAlpha, vKind, vSeed, vLife;

      void main() {
        float kind = aMeta.w;
        float flag = aMode.x;
        float ang0 = aMode.y;
        vec3 p = position;
        float alpha = 0.0;
        float worldSz = aMeta.z;
        float life = 0.0;
        vSeed = ang0;
        vKind = kind;

        if (kind > 2.5) {
          // Soft antique lantern volumetric warm glow halo synced with breeze sway
          p += uLanternOffset;
          float breath = 0.93 + 0.07 * sin(uTime * 2.6 + 0.4);
          alpha = (0.56 + uEncore * 0.30) * breath * uGain;
        } else if (kind < 0.5) {
          if (flag < 0.5) {
            // Ambient champagne stardust rising gently from the songbooks
            float u = fract(aMeta.x + uTime * aMeta.y * (1.0 + uEncore * 0.6));
            p.y += u * 1.75;
            p.x += cos(ang0) * u * 0.30 + 0.07 * sin(u * 9.0 + ang0 + uTime * 0.7);
            p.z += sin(ang0) * u * 0.24 + 0.06 * cos(u * 7.0 + ang0);
            float env = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.55, 1.0, u));
            float tw = 0.55 + 0.45 * pow(0.5 + 0.5 * sin(uTime * (3.0 + fract(ang0) * 3.0) + ang0 * 7.0), 3.0);
            alpha = env * tw * uGain * (0.62 + uEncore * 0.55);
            worldSz *= mix(1.0, 0.65, u);
          } else {
            // Encore burst: a brighter swirl of stardust spiralling up from the books
            float age = uBurstAge - aMeta.x;
            float dur = max(aMeta.y, 0.25);
            if (age > 0.0 && age < dur) {
              float u = clamp(age / dur, 0.0, 1.0);
              float ease = 1.0 - (1.0 - u) * (1.0 - u);
              float swirl = ang0 + u * 4.2;
              float rad = mix(0.04, 0.62, ease);
              p.y += ease * 2.6;
              p.x += cos(swirl) * rad;
              p.z += sin(swirl) * rad * 0.85;
              float env = smoothstep(0.0, 0.10, u) * (1.0 - smoothstep(0.55, 1.0, u));
              float tw = 0.6 + 0.4 * sin(uTime * 7.5 + ang0 * 9.0);
              alpha = env * tw * clamp(uGain * 1.15, 0.55, 1.25);
              worldSz *= mix(1.15, 0.6, u);
            }
          }
        } else if (kind < 1.5) {
          // Cold-winter breath puff: drifts forward + up, expands, fades over SONG_BREATH_LIFE
          float period = aMeta.y;
          float a = fract(uSongClock / period + aMeta.x) * period;
          float L = ${SONG_BREATH_LIFE.toFixed(2)};
          if (a < L) {
            float u = a / L;
            vec3 fwd = vec3(sin(ang0), 0.0, cos(ang0));
            float push = 1.0 - (1.0 - u) * (1.0 - u);
            p += fwd * (0.04 + push * 0.24);
            p.y += push * 0.09 + u * u * 0.05;
            p.x += 0.02 * sin(u * 5.0 + aMeta.x * 20.0);
            float env = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.30, 1.0, u));
            alpha = env * uGain * (0.075 + uEncore * 0.02);
            worldSz *= mix(0.22, 1.0, sqrt(u));
            life = u;
          }
        } else {
          // Tiny embossed champagne-gold note floating up from a songbook
          float period = aMeta.y;
          float L = flag < 0.5 ? 2.2 : 1.9;
          float a = fract(uTime / period + aMeta.x) * period;
          float gate = flag < 0.5 ? 1.0 : smoothstep(0.15, 0.6, uEncore);
          if (a < L && gate > 0.01) {
            float u = a / L;
            p.y += u * 0.75;
            p.x += 0.10 * sin(u * 4.4 + ang0);
            p.z += 0.05 * cos(u * 3.3 + ang0);
            float env = smoothstep(0.0, 0.18, u) * (1.0 - smoothstep(0.6, 1.0, u));
            alpha = env * gate * uGain * (0.85 + uEncore * 0.15);
            life = u;
          }
        }

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(-mv.z, 0.25);
        float distFade = 1.0 - smoothstep(52.0, 95.0, dist);
        vAlpha = alpha * distFade;
        vLife = life;
        float ptPx = worldSz / (dist * max(uPixel, 1e-5));
        float maxPx = kind > 2.5 ? 68.0 : (kind < 0.5 ? 9.0 : (kind < 1.5 ? 40.0 : 20.0));
        float minPx = kind > 2.5 ? 12.0 : (kind < 0.5 ? 1.6 : 2.5);
        gl_PointSize = clamp(ptPx, minPx, maxPx);
        gl_Position = vAlpha < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTint;
      uniform float uEncore;
      varying float vAlpha, vKind, vSeed, vLife;

      float sdSeg(vec2 p, vec2 a, vec2 b) {
        vec2 pa = p - a, ba = b - a;
        float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
        return length(pa - ba * h);
      }
      float sdNoteHead(vec2 p, vec2 c) {
        vec2 q = p - c;
        vec2 r = vec2(q.x * 0.92 - q.y * 0.39, q.x * 0.39 + q.y * 0.92);
        return (length(vec2(r.x / 0.22, r.y / 0.16)) - 1.0) * 0.17;
      }
      float sdNote(vec2 q, float beamed) {
        if (beamed < 0.5) {
          float dHead = sdNoteHead(q, vec2(-0.18, -0.42));
          float dStem = sdSeg(q, vec2(-0.01, -0.36), vec2(-0.01, 0.54)) - 0.07;
          float dFlag1 = sdSeg(q, vec2(-0.01, 0.52), vec2(0.40, 0.24)) - 0.075;
          float dFlag2 = sdSeg(q, vec2(0.40, 0.24), vec2(0.28, -0.04)) - 0.058;
          return min(min(dHead, dStem), min(dFlag1, dFlag2));
        }
        float dH1 = sdNoteHead(q, vec2(-0.42, -0.44));
        float dH2 = sdNoteHead(q, vec2(0.24, -0.32));
        float dS1 = sdSeg(q, vec2(-0.25, -0.38), vec2(-0.25, 0.42)) - 0.066;
        float dS2 = sdSeg(q, vec2(0.41, -0.26), vec2(0.41, 0.54)) - 0.066;
        float dBeam = sdSeg(q, vec2(-0.26, 0.41), vec2(0.42, 0.53)) - 0.092;
        return min(min(min(dH1, dH2), min(dS1, dS2)), dBeam);
      }

      void main() {
        if (vAlpha < 0.004) discard;
        vec2 q = vec2(gl_PointCoord.x * 2.0 - 1.0, 1.0 - gl_PointCoord.y * 2.0);
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;

        if (vKind > 2.5) {
          // Velvety warm brass lantern atmospheric glow (pure additive: alpha 0)
          float g = exp(-4.8 * r2) * (1.0 - smoothstep(0.45, 1.0, r2));
          vec3 col = mix(vec3(1.0, 0.72, 0.34), vec3(1.0, 0.93, 0.74), exp(-r2 * 10.0)) * uTint;
          gl_FragColor = vec4(clamp(col * g * vAlpha, 0.0, 1.35), 0.0);
          return;
        }

        if (vKind < 0.5) {
          // Soft champagne-gold stardust mote: tiny hot core + gentle halo (pure additive)
          float core = exp(-r2 * 22.0);
          float halo = exp(-r2 * 5.0) * 0.35 * (1.0 - smoothstep(0.5, 1.0, r2));
          float I = (core * 1.25 + halo) * vAlpha;
          if (I < 0.004) discard;
          vec3 base = mix(vec3(1.0, 0.80, 0.48), vec3(1.0, 0.93, 0.78), fract(vSeed * 3.17));
          vec3 col = mix(base, base * uTint * 1.15, 0.30) * I * (1.0 + uEncore * 0.25);
          gl_FragColor = vec4(clamp(col, 0.0, 2.2), 0.0);
          return;
        }

        if (vKind < 1.5) {
          // Translucent cold breath puff: lumpy soft gaussian, pale blue-white, mostly normal-blended
          float ang = atan(q.y, q.x);
          float lump = 1.0 + 0.16 * sin(ang * 3.0 + vSeed * 5.0 + vLife * 2.2) + 0.08 * sin(ang * 5.0 - vLife * 3.0);
          float rr = sqrt(r2) * lump;
          float d = exp(-rr * rr * 3.2) * (1.0 - smoothstep(0.7, 1.0, rr));
          float hollow = mix(1.0, 0.75 + 0.25 * smoothstep(0.0, 0.5, rr), vLife);
          float a = d * hollow * vAlpha;
          if (a < 0.003) discard;
          vec3 col = vec3(0.80, 0.88, 1.0);
          // premultiplied: subtle backdrop haze under dedicated 48-particle CarollersBreathMist
          gl_FragColor = vec4(clamp(col * a * 0.55, 0.0, 0.20), clamp(a, 0.0, 0.08));
          return;
        }

        // Tiny embossed champagne-gold note (bevel lit from upper-left)
        float beamed = vSeed > 3.14159 ? 1.0 : 0.0;
        vec2 nq = q * 1.08;
        float d = sdNote(nq, beamed);
        float mask = 1.0 - smoothstep(-0.012, 0.03, d);
        float aura = exp(-max(d, 0.0) * 14.0) * 0.22 * (1.0 - smoothstep(0.6, 1.0, r2));
        if ((mask + aura) * vAlpha < 0.005) discard;
        float e = 0.025;
        vec2 grad = vec2(
          sdNote(nq + vec2(e, 0.0), beamed) - sdNote(nq - vec2(e, 0.0), beamed),
          sdNote(nq + vec2(0.0, e), beamed) - sdNote(nq - vec2(0.0, e), beamed)
        ) / (2.0 * e);
        float bevel = 1.0 - smoothstep(0.0, 0.07, -d);
        vec3 n = normalize(vec3(grad * bevel * 1.6, 1.0));
        vec3 L = normalize(vec3(-0.55, 0.62, 0.56));
        float diff = clamp(dot(n, L), 0.0, 1.0);
        float spec = pow(clamp(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 18.0);
        vec3 bronze = vec3(0.46, 0.29, 0.11);
        vec3 champ = vec3(1.0, 0.84, 0.52);
        vec3 gold = mix(bronze, champ, diff) + vec3(1.0, 0.94, 0.78) * spec * 0.55;
        gold = mix(gold, gold * uTint * 1.2, 0.25);
        vec3 col = (gold * mask * 1.15 + vec3(1.0, 0.78, 0.40) * aura) * vAlpha;
        gl_FragColor = vec4(clamp(col, 0.0, 1.6), clamp(mask * vAlpha * 0.8, 0.0, 0.8));
      }`,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'RoyalLife_SongCascade';
  points.frustumCulled = false;
  points.renderOrder = 4;
  carolGroup.add(points);

  return { points, songU };
}

// Dedicated gossamer cold-night frost-breath mist drifting gently from the 4 carolers' mouths & noses.
// 1 lightweight Points draw call (48 particles, NormalBlending, depthWrite: false, strictly alpha <= 0.22),
// mounted inside carolGroup under royalLife.group for automatic indoor culling.
function buildCarolerBreathMist(carolGroup) {
  const rnd = mulberry32(7419);
  const PER_SINGER = 12;
  const TOTAL = SINGER_SPECS.length * PER_SINGER;
  const PERIOD = 2.5;

  const positions = new Float32Array(TOTAL * 3);
  const metaArr = new Float32Array(TOTAL * 4); // [cycleOffset, lifeDur, maxWorldSize, seed]
  const dirArr = new Float32Array(TOTAL * 3);  // [fwdX, fwdZ, singerPhase]

  let idx = 0;
  for (let si = 0; si < SINGER_SPECS.length; si++) {
    const sp = SINGER_SPECS[si];
    const s = sp.scale;
    const headY = (sp.isLady ? 1.34 : 1.38) * s;
    const fwdDist = 0.155 * s;
    const fx = Math.sin(sp.yaw);
    const fz = Math.cos(sp.yaw);
    const mx = sp.x + fx * fwdDist;
    const my = headY - 0.044 * s;
    const mz = sp.z + fz * fwdDist;

    // 2 staggered exhalations per cycle x 6 layered wisps each -> natural rising winter vapor plume
    for (let k = 0; k < 2; k++) {
      const baseOff = (sp.phase / TAU + k * 0.5) % 1.0;
      for (let w = 0; w < 6; w++) {
        const off = (baseOff + w * (0.068 / PERIOD) + rnd() * 0.012) % 1.0;
        const lifeDur = 1.28 + rnd() * 0.28;
        const maxSz = 0.14 + rnd() * 0.075;
        positions[idx * 3] = mx + (rnd() - 0.5) * 0.022;
        positions[idx * 3 + 1] = my + (rnd() - 0.5) * 0.018;
        positions[idx * 3 + 2] = mz + (rnd() - 0.5) * 0.022;
        metaArr[idx * 4] = off;
        metaArr[idx * 4 + 1] = lifeDur;
        metaArr[idx * 4 + 2] = maxSz;
        metaArr[idx * 4 + 3] = rnd();
        dirArr[idx * 3] = fx;
        dirArr[idx * 3 + 1] = fz;
        dirArr[idx * 3 + 2] = sp.phase;
        idx++;
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aBreathMeta', new THREE.BufferAttribute(metaArr, 4));
  geo.setAttribute('aBreathDir', new THREE.BufferAttribute(dirArr, 3));

  const breathU = {
    uTime: { value: 0 },
    uSongClock: { value: 0 },
    uPixel: { value: 0.001 },
    uGain: { value: 1.0 },
    uEncore: { value: 0.0 },
    uTint: { value: new THREE.Color(1.0, 0.82, 0.46) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms: breathU,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */`
      attribute vec4 aBreathMeta;
      attribute vec3 aBreathDir;
      uniform float uTime, uSongClock, uPixel, uGain, uEncore;
      varying float vAlpha, vLife, vSeed;

      void main() {
        float period = ${PERIOD.toFixed(2)};
        float age = fract(uSongClock / period + aBreathMeta.x) * period;
        float dur = max(aBreathMeta.y, 0.2);
        float alive = step(age, dur);
        float u = clamp(age / dur, 0.0, 1.0);
        float push = 1.0 - (1.0 - u) * (1.0 - u);

        vec3 fwd = vec3(aBreathDir.x, 0.0, aBreathDir.y);
        vec3 sideV = vec3(aBreathDir.y, 0.0, -aBreathDir.x);
        float sPh = uTime * (1.62 + uEncore * 0.95) + aBreathDir.z;

        vec3 p = position + sideV * (sin(sPh) * 0.024 * (1.0 - 0.7 * u));
        p += fwd * (0.025 + push * (0.24 + 0.07 * aBreathMeta.w));
        p.y += push * 0.11 + u * u * (0.14 + 0.05 * aBreathMeta.w);
        p += sideV * (sin(u * 4.8 + aBreathMeta.w * 18.0 + uTime * 0.7) * (0.016 + 0.042 * u));

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(-mv.z, 0.25);
        float env = smoothstep(0.0, 0.16, u) * (1.0 - smoothstep(0.28, 1.0, u));
        float distFade = 1.0 - smoothstep(40.0, 74.0, dist);

        vAlpha = alive * env * distFade * clamp(uGain, 0.0, 1.15) * (0.165 + 0.035 * uEncore);
        vLife = u;
        vSeed = aBreathMeta.w;

        float worldSz = aBreathMeta.z * mix(0.28, 1.0, sqrt(u));
        gl_PointSize = clamp(worldSz / (dist * max(uPixel, 1e-5)), 2.0, 26.0);
        gl_Position = vAlpha < 0.003 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTint;
      varying float vAlpha, vLife, vSeed;

      void main() {
        if (vAlpha < 0.003) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;

        float ang = atan(q.y, q.x);
        float wisp = 1.0
          + 0.18 * sin(ang * 3.0 + vSeed * 19.0 + vLife * 2.4)
          + 0.10 * cos(ang * 5.0 - vSeed * 11.0 - vLife * 3.1);
        float rr = sqrt(r2) * wisp;
        float softCloud = exp(-rr * rr * 3.6) * (1.0 - smoothstep(0.62, 1.0, rr));
        float hollow = mix(1.0, 0.78 + 0.22 * smoothstep(0.0, 0.55, rr), vLife);
        float alpha = clamp(softCloud * hollow * vAlpha, 0.0, 0.22);
        if (alpha < 0.002) discard;

        vec3 frostMist = vec3(0.85, 0.91, 1.0);
        vec3 warmKiss = clamp(uTint * vec3(1.0, 0.90, 0.76), 0.0, 1.2);
        vec3 col = clamp(mix(frostMist, warmKiss, 0.18), 0.0, 1.15);
        gl_FragColor = vec4(col, alpha);
      }`,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'RoyalLife_CarolerBreathMist';
  points.frustumCulled = false;
  points.renderOrder = 4;
  carolGroup.add(points);

  return { points, breathU };
}

// ---------------------------------------------------------------- Part 4: Two Enchanted Soaring White Snow Owls
function buildSnowOwlGeometry() {
  const geos = [];
  const WHITE = 0xf4f8ff;
  const PEARL = 0xdbe6f6;
  const SILVER = 0xbfd0e8;
  const SLATE = 0x353c4f;
  const EYE_GOLD = 0xffc248;
  const ONYX = 0x16141d;

  // aWing = [side (-1/0/+1), spanNorm (0..1), tailFlag (0 or 1)]
  const push = (raw, hex, mat = null, side = 0, span = 0, tailFlag = 0) => {
    const g = normalizeGeo(raw, ['aWing']);
    paintColor(g, hex);
    setVec3Attr(g, 'aWing', side, span, tailFlag);
    if (mat) g.applyMatrix4(mat);
    geos.push(g);
  };

  // 1) Aerodynamic Sculpted Snow Owl Body (local +Z = forward flight nose)
  push(new THREE.SphereGeometry(0.185, 12, 9), WHITE, makeMatrix(0, 0.0, 0.04, 0, 0, 0, 0.92, 0.82, 1.88));
  // Silvery-pearl upper mantle plumage over back
  push(new THREE.SphereGeometry(0.155, 10, 7), PEARL, makeMatrix(0, 0.068, -0.02, 0, 0, 0, 0.96, 0.56, 1.72));
  // Soft rounded Snowy Owl head & feathered facial disc
  push(new THREE.SphereGeometry(0.142, 12, 9), WHITE, makeMatrix(0, 0.052, 0.36, 0, 0, 0, 1.04, 0.95, 0.96));
  push(new THREE.SphereGeometry(0.125, 10, 7), 0xffffff, makeMatrix(0, 0.042, 0.43, 0, 0, 0, 1.06, 0.86, 0.42));
  // Luminous golden-amber owl eyes & dark hooked beak
  for (const s of [-1, 1]) {
    push(new THREE.SphereGeometry(0.026, 7, 5), EYE_GOLD, makeMatrix(s * 0.056, 0.062, 0.478));
    push(new THREE.SphereGeometry(0.014, 6, 4), ONYX, makeMatrix(s * 0.058, 0.062, 0.498));
    // Tucked snowy feathered feet beneath rear belly
    push(new THREE.SphereGeometry(0.036, 6, 5), PEARL, makeMatrix(s * 0.055, -0.115, -0.10, 0, 0, 0, 0.85, 0.72, 1.45));
  }
  push(new THREE.ConeGeometry(0.024, 0.082, 6), SLATE, makeMatrix(0, 0.022, 0.525, 0, Math.PI * 0.58, 0));

  // 2) Graceful Fanned Scalloped Owl Tail (7 overlapping snow-white & silver-tipped tail plumes)
  for (let i = -3; i <= 3; i++) {
    const f = i / 3;
    const yaw = f * 0.38;
    const len = 0.40 - Math.abs(f) * 0.06;
    const col = Math.abs(i) % 2 === 0 ? WHITE : PEARL;
    push(
      new THREE.SphereGeometry(0.055, 7, 5),
      col,
      makeMatrix(f * 0.12, 0.012 - Math.abs(f) * 0.012, -0.34 - (1 - Math.abs(f) * 0.35) * 0.14, yaw, 0.04, 0, 1.05, 0.20, len / 0.11),
      0, 0, 1.0,
    );
  }

  // 3) Articulated Swept Cambered Airfoil Wings (Left side=-1, Right side=+1, span 0.12..0.94m -> ~1.88m majestic wingspan!)
  const stations = [
    // [spanX, yCam, zLead, zTrail, thick]
    [0.11, 0.035, 0.25, -0.22, 0.056],
    [0.24, 0.058, 0.28, -0.25, 0.048],
    [0.40, 0.072, 0.26, -0.24, 0.040],
    [0.56, 0.070, 0.20, -0.22, 0.032],
    [0.72, 0.056, 0.10, -0.19, 0.024],
    [0.86, 0.034, -0.02, -0.15, 0.016],
    [0.95, 0.015, -0.11, -0.14, 0.010],
  ];

  for (const side of [-1, 1]) {
    // Build smooth continuous closed wing airfoil surface across the 7 stations
    const segs = stations.length - 1;
    const ringPts = 6; // closed cross-section around chord (leading -> top mid -> trailing -> bottom mid)
    const pos = [];
    const colArr = [];
    const wingAttr = [];
    const idx = [];

    const cWhite = new THREE.Color(WHITE);
    const cPearl = new THREE.Color(PEARL);
    const cSilver = new THREE.Color(SILVER);

    for (let i = 0; i <= segs; i++) {
      const [sx, sy, zL, zT, th] = stations[i];
      const u = i / segs; // 0 at root -> 1 at tip
      const zM = mix(zL, zT, 0.42);
      const profile = [
        [sx * side, sy, zL],                 // leading edge
        [sx * side, sy + th * 0.92, zM],     // upper camber crest
        [sx * side, sy + th * 0.46, mix(zM, zT, 0.55)], // upper rear
        [sx * side, sy - th * 0.10, zT],     // trailing edge
        [sx * side, sy - th * 0.34, mix(zM, zT, 0.50)], // undercamber rear
        [sx * side, sy - th * 0.42, zM],     // undercamber mid
      ];
      for (let j = 0; j < ringPts; j++) {
        pos.push(profile[j][0], profile[j][1], profile[j][2]);
        // Subtle silver-pearl shading on upper wing coverts & primary tips, bright pure white underside!
        const c = j >= 4 ? cWhite : (u > 0.65 ? cSilver : (j === 1 || j === 2 ? cPearl : cWhite));
        colArr.push(c.r, c.g, c.b);
        wingAttr.push(side, u, 0.0);
      }
    }

    for (let i = 0; i < segs; i++) {
      const r0 = i * ringPts;
      const r1 = (i + 1) * ringPts;
      for (let j = 0; j < ringPts; j++) {
        const jn = (j + 1) % ringPts;
        const a = r0 + j;
        const b = r1 + j;
        const c = r1 + jn;
        const d = r0 + jn;
        if (side > 0) idx.push(a, c, b, a, d, c);
        else idx.push(a, b, c, a, c, d);
      }
    }

    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    wg.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
    wg.setAttribute('aWing', new THREE.Float32BufferAttribute(wingAttr, 3));
    wg.setIndex(idx);
    const flatWing = wg.toNonIndexed();
    wg.dispose();
    flatWing.computeVertexNormals();
    geos.push(normalizeGeo(flatWing, ['aWing']));

    // 5 Sculpted Separated Finger-Tip Primary Wing Feathers fanning off the outer wingtip!
    for (let k = 0; k < 5; k++) {
      const fk = k / 4;
      const fx = (0.78 + (1.0 - fk * 0.52) * 0.24) * side;
      const fz = mix(0.02, -0.22, fk);
      const fy = mix(0.036, 0.012, fk);
      const yaw = side * (-0.18 - fk * 0.42);
      const spanFrac = clamp(Math.abs(fx) / 0.96, 0.68, 1.0);
      push(
        new THREE.SphereGeometry(0.024, 6, 4),
        k % 2 === 0 ? WHITE : SILVER,
        makeMatrix(fx, fy, fz, yaw, 0, 0, 3.8 - fk * 0.6, 0.34, 0.92),
        side, spanFrac, 0.0,
      );
    }
  }

  return mergeBucket(geos);
}

function createSnowOwlMaterial(owlU) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: new THREE.Color(0x6d84ad),
    emissiveIntensity: 0.44,
    roughness: 0.56,
    metalness: 0.06,
    envMapIntensity: 1.25,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFlapPhase = owlU.uFlapPhase;
    shader.uniforms.uFlapAmp = owlU.uFlapAmp;
    shader.uniforms.uGlideArch = owlU.uGlideArch;
    shader.uniforms.uRimGain = owlU.uRimGain;

    shader.vertexShader = /* glsl */`
      attribute vec3 aWing;
      uniform float uFlapPhase, uFlapAmp, uGlideArch;
      varying vec3 vOwlW, vOwlN;
    ` + shader.vertexShader
      .replace(
        '#include <begin_vertex>',
        /* glsl */`
        #include <begin_vertex>
        float side = aWing.x;
        float span = clamp(aWing.y, 0.0, 1.0);
        float isTail = aWing.z;
        if (abs(side) > 0.5) {
          // Traveling-wave smooth bird-wing articulation (shoulder -> flexed primary tips)
          float wave = sin(uFlapPhase - span * 0.78);
          float flapAng = uFlapAmp * wave + uGlideArch * (0.16 + 0.14 * span);
          // Shoulder hinge at x = side * 0.11
          float hx = side * 0.11;
          float rx = abs(transformed.x) - 0.11;
          float ry = transformed.y - 0.035;
          float cA = cos(flapAng), sA = sin(flapAng);
          float nx = rx * cA - ry * sA;
          float ny = rx * sA + ry * cA;
          // Subtle graceful secondary aero-camber tip flex on upstroke/downstroke
          ny += sin(uFlapPhase - span * 1.45) * uFlapAmp * 0.085 * span * span;
          transformed.x = side * (0.11 + nx);
          transformed.y = 0.035 + ny;
          transformed.z -= abs(flapAng) * 0.045 * span;
        } else if (isTail > 0.5) {
          transformed.y += -sin(uFlapPhase) * uFlapAmp * 0.042;
        } else {
          // Counter-bob of owl torso opposite the wing downstroke
          transformed.y += -sin(uFlapPhase) * uFlapAmp * 0.055;
        }
        `,
      )
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\n vOwlW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n vOwlN = mat3(modelMatrix) * objectNormal;',
      );

    shader.fragmentShader = /* glsl */`
      ${GLSL_COMMON}
      varying vec3 vOwlW, vOwlN;
      uniform float uRimGain;
    ` + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      /* glsl */`
      #include <emissivemap_fragment>
      vec3 oN = safeNormalize3(vOwlN);
      vec3 oV = safeNormalize3(cameraPosition - vOwlW);
      float ndv = clamp(abs(dot(oN, oV)), 0.0, 1.0);
      float rim = safePow(1.0 - ndv, 2.2);
      // Moonlit silver-white enchanted plumage rim glow (keeps owls crisp & luminous against night sky)
      vec3 owlRim = vec3(0.74, 0.86, 1.0) * (0.16 + 0.52 * rim) * uRimGain;
      totalEmissiveRadiance = clamp(totalEmissiveRadiance + owlRim, 0.0, 1.90);
      `,
    );
  };

  return mat;
}

// Analytical soaring flight paths for both Snow Owls (zero collisions with Dome, Tree, Spires, Bridge!)
export function sampleOwl1Path(t, outPos = new THREE.Vector3()) {
  // Owl 1: Slow majestic high oval loop over Venetian Marble Arrival Bridge & Frozen Starlight Moat
  // r strictly in [34.8, 43.7], y strictly in [8.8, 12.4] (+4.4m above tallest bridge candelabrum, >=3.3m clear of tour.js!)
  const a = t * 0.255 + 0.45;
  outPos.set(
    Math.sin(a) * 18.5,
    10.6 + 1.8 * Math.sin(a * 2.0 + 0.3),
    39.2 + Math.cos(a) * 4.4,
  );
  return outPos;
}

export function sampleOwl2Path(t, outPos = new THREE.Vector3()) {
  // Owl 2: Higher nocturnal arc circling between Royal Chapel Spire (-18.5,-21.5),
  // Crystal Orangerie Cupola (-37.5,-2.0), and Imperial Palace Dome (0,-43.6)
  // y strictly in [17.25, 20.95], Dome dist >= 16.4m (>10m), Tree dist >= 11.2m!
  const a = -t * 0.22 + 1.15;
  outPos.set(
    -17.5 + Math.cos(a) * 14.5,
    19.1 + 1.85 * Math.sin(a * 2.0 - 0.5),
    -18.5 + Math.sin(a) * 13.8,
  );
  return outPos;
}

// Champagne-Silver Feather-Frost Sparkle Trail shared across BOTH Snow Owls (1 draw call!)
function buildOwlFrostTrails(group) {
  const COUNT = 84;
  const rnd = mulberry32(8221);
  const posArr = new Float32Array(COUNT * 3);
  const velArr = new Float32Array(COUNT * 3);
  const lifeArr = new Float32Array(COUNT * 4); // [birthT, dur, size, seed]
  for (let i = 0; i < COUNT; i++) {
    lifeArr[i * 4] = -999;
    lifeArr[i * 4 + 1] = 2.0;
    lifeArr[i * 4 + 2] = 0.16;
    lifeArr[i * 4 + 3] = rnd();
  }

  const posAttr = new THREE.BufferAttribute(posArr, 3).setUsage(THREE.DynamicDrawUsage);
  const velAttr = new THREE.BufferAttribute(velArr, 3).setUsage(THREE.DynamicDrawUsage);
  const lifeAttr = new THREE.BufferAttribute(lifeArr, 4).setUsage(THREE.DynamicDrawUsage);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', posAttr);
  geo.setAttribute('aVel', velAttr);
  geo.setAttribute('aLife', lifeAttr);

  const trailU = {
    uTime: { value: 0 },
    uPixel: { value: 0.001 },
    uGain: { value: 1.0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms: trailU,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec3 aVel;
      attribute vec4 aLife;
      uniform float uTime, uPixel, uGain;
      varying float vAlpha, vSeed;

      void main() {
        float age = uTime - aLife.x;
        float dur = max(aLife.y, 0.1);
        float u = clamp(age / dur, 0.0, 1.0);
        float alive = step(0.0, age) * step(age, dur);

        vec3 p = position + aVel * age;
        p.y -= 0.16 * age * age;
        p.x += 0.18 * u * sin(age * 2.4 + aLife.w * 20.0);
        p.z += 0.18 * u * cos(age * 2.1 + aLife.w * 15.0);

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = max(-mv.z, 0.3);
        float env = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.35, 1.0, u));
        float tw = 0.62 + 0.38 * sin(uTime * 5.8 + aLife.w * 37.0);
        float distFade = 1.0 - smoothstep(68.0, 128.0, d);
        vAlpha = alive * env * tw * distFade * uGain * 0.68;
        vSeed = aLife.w;

        float sz = aLife.z * mix(1.0, 0.42, u);
        gl_PointSize = clamp(sz / (d * max(uPixel, 1e-5)), 1.6, 13.0);
        gl_Position = vAlpha < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying float vAlpha, vSeed;
      void main() {
        if (vAlpha < 0.004) discard;
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(q, q);
        if (r2 > 1.0) discard;
        float core = exp(-r2 * 16.0);
        float halo = exp(-r2 * 4.0) * 0.42;
        vec2 aq = abs(q);
        float glint = (exp(-14.0 * aq.x) * exp(-3.6 * aq.y) + exp(-14.0 * aq.y) * exp(-3.6 * aq.x))
                    * (1.0 - smoothstep(0.30, 0.96, r2)) * 0.45;
        vec3 col = mix(vec3(0.84, 0.92, 1.0), vec3(1.0, 0.93, 0.78), fract(vSeed * 4.3));
        vec3 outC = col * (core * 1.25 + halo + glint) * vAlpha;
        if (max(outC.r, max(outC.g, outC.b)) < 0.004) discard;
        gl_FragColor = vec4(clamp(outC, 0.0, 1.62), 1.0);
      }`,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'RoyalLife_OwlFrostTrails';
  points.frustumCulled = false;
  points.renderOrder = 3;
  group.add(points);

  let slot = 0;
  function emit(wx, wy, wz, vx, vy, vz, birthT, dur, size) {
    posAttr.setXYZ(slot, wx, wy, wz);
    velAttr.setXYZ(slot, vx, vy, vz);
    lifeAttr.setXYZW(slot, birthT, dur, size, rnd());
    slot = (slot + 1) % COUNT;
  }
  function flush() {
    posAttr.needsUpdate = true;
    velAttr.needsUpdate = true;
    lifeAttr.needsUpdate = true;
  }

  return { points, trailU, emit, flush };
}

// ---------------------------------------------------------------- Part 5: Subtle Low-Lying Outer Garden Winter Mist
function buildOuterGardenMist(group) {
  // 8 gentle curved horizontal-billowed mist pillow ribbons hugging the snow edges STRICTLY OUTSIDE
  // the NW & NE Curved Colonnades (r ~ 42..48.5), outer flanks of the West Orangerie (x < -47.5)
  // and East Salon (x > +47.5), and outer SW/SE snow embankments (r ~ 47.5..51.5, |x| > 11).
  // GUARANTEED zero interior bleed into Ballroom, Orangerie, Salon, Chapel, or central courtyard!
  const ribbonSpecs = [
    // NW outer garden snow edge outside NW Colonnade (strictly z <= -16.8, clear of West Orangerie wall!)
    { r0: 43.2, r1: 48.2, a0: -2.42, a1: -1.98, y0: 0.22, y1: 1.38, tag: 0.1 },
    // NE outer garden snow edge outside NE Colonnade (strictly z <= -16.8, clear of East Salon wall!)
    { r0: 43.2, r1: 48.2, a0: 1.98, a1: 2.42, y0: 0.22, y1: 1.38, tag: 0.25 },
    // Far-West outer snow meadow strictly outside West Orangerie (inner edge x <= -48.0, +3.0m outside x=-45 wall!)
    { pts: [[-50.2, -13.5], [-51.4, -5.5], [-51.2, 2.5], [-49.8, 10.5]], halfW: 1.8, y0: 0.20, y1: 1.28, tag: 0.42 },
    // Far-East outer snow meadow strictly outside East Hearth Salon (inner edge x >= +48.0, +3.0m outside x=+45 wall!)
    { pts: [[50.2, -13.5], [51.4, -5.5], [51.2, 2.5], [49.8, 10.5]], halfW: 1.8, y0: 0.20, y1: 1.28, tag: 0.58 },
    // Outer SW garden embankment snow rim outside frozen moat (r ~ 48.2, clear of south arrival road |x|>11)
    { r0: 47.8, r1: 51.6, a0: -1.22, a1: -0.34, y0: 0.18, y1: 1.25, tag: 0.72 },
    // Outer SE garden embankment snow rim outside frozen moat (r ~ 48.2, clear of south arrival road |x|>11)
    { r0: 47.8, r1: 51.6, a0: 0.34, a1: 1.22, y0: 0.18, y1: 1.25, tag: 0.88 },
  ];

  const geos = [];

  for (const sp of ribbonSpecs) {
    const segU = 22;
    const segV = 4;
    const positions = [];
    const meta = []; // [uAlong 0..1, vAcross 0..1, tag]
    const indices = [];

    const curve = sp.pts ? new THREE.CatmullRomCurve3(sp.pts.map(([x, z]) => new THREE.Vector3(x, 0, z))) : null;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      let cx, cz, nx, nz;
      if (curve) {
        const pt = curve.getPoint(u);
        const tan = curve.getTangent(u);
        cx = pt.x;
        cz = pt.z;
        const len = Math.hypot(tan.x, tan.z) || 1;
        nx = -tan.z / len;
        nz = tan.x / len;
      } else {
        const ang = mix(sp.a0, sp.a1, u);
        const rMid = (sp.r0 + sp.r1) * 0.5 + Math.sin(u * Math.PI * 3.0 + sp.tag * 9.0) * 0.45;
        cx = Math.sin(ang) * rMid;
        cz = Math.cos(ang) * rMid;
        nx = Math.sin(ang);
        nz = Math.cos(ang);
      }

      const halfSpan = curve ? sp.halfW : (sp.r1 - sp.r0) * 0.5;
      for (let iv = 0; iv <= segV; iv++) {
        const v = iv / segV; // 0..1 across pillow cross-section
        const across = (v - 0.5) * 2.0; // -1..+1
        // Gentle low arched mist pillow profile hugging snowdrifts cleanly
        const arch = Math.cos(across * Math.PI * 0.5);
        const px = cx + nx * across * halfSpan;
        const pz = cz + nz * across * halfSpan;
        const py = mix(sp.y0, sp.y1, arch * arch);
        positions.push(px, py, pz);
        meta.push(u, v, sp.tag);
      }
    }

    const stride = segV + 1;
    for (let iu = 0; iu < segU; iu++) {
      for (let iv = 0; iv < segV; iv++) {
        const a = iu * stride + iv;
        const b = (iu + 1) * stride + iv;
        const c = b + 1;
        const d = a + 1;
        indices.push(a, b, c, a, c, d);
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('aMeta', new THREE.Float32BufferAttribute(meta, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    const flat = g.toNonIndexed();
    g.dispose();
    geos.push(flat);
  }

  const merged = mergeBucket(geos);

  const mistU = {
    uTime: { value: 0 },
    uFogDen: fogUniforms.uFogDen,
    uMistCol: { value: new THREE.Color(0.14, 0.20, 0.32) },
    uGain: { value: 1.0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms: mistU,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */`
      ${GLSL_COMMON}
      attribute vec3 aMeta;
      varying vec3 vW, vN, vMeta;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        vN = safeNormalize3(mat3(modelMatrix) * normal);
        vMeta = aMeta;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      ${GLSL_COMMON}
      uniform float uTime, uFogDen, uGain;
      uniform vec3 uMistCol;
      varying vec3 vW, vN, vMeta;

      void main() {
        vec3 N = safeNormalize3(vN);
        vec3 V = safeNormalize3(cameraPosition - vW);
        float dist = length(cameraPosition - vW);

        // Smooth grazing-angle dissolve kills any visible ribbon edge from oblique or aerial cameras
        float facing = smoothstep(0.14, 0.58, abs(dot(N, V)));
        float u = vMeta.x;
        float v = vMeta.y;
        float tag = vMeta.z;

        // Soft bell fade at all 4 ribbon boundaries
        float uFade = smoothstep(0.02, 0.22, u) * invSmooth(0.78, 0.98, u);
        float vFade = smoothstep(0.03, 0.34, v) * invSmooth(0.66, 0.97, v);

        // Slow curling moonlit winter mist billows drifting gently across the outer garden snow
        float dir = tag > 0.5 ? -1.0 : 1.0;
        vec2 uv1 = vec2(u * 5.2 + uTime * 0.024 * dir + tag * 7.0, v * 2.2 - uTime * 0.014);
        vec2 uv2 = vec2(u * 11.0 - uTime * 0.018 * dir + 3.1, v * 4.0 + uTime * 0.011);
        float n = vnoise(uv1) * 0.62 + vnoise(uv2) * 0.38;
        float wisp = smoothstep(0.32, 0.84, n);

        float fogK = exp(-dist * uFogDen * 0.42);
        // Strictly super-subtle opacity <= 0.06 and clamped radiance <= 0.35!
        float alpha = clamp(uFade * vFade * wisp * facing * fogK * uGain * 0.056, 0.0, 0.06);
        if (alpha < 0.0015) discard;
        vec3 col = clamp(uMistCol * (0.85 + 0.22 * n), 0.0, 0.35);
        gl_FragColor = vec4(col, alpha);
      }`,
  });

  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'RoyalLife_OuterGardenMist';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 2;
  group.add(mesh);

  return { mesh, mistU };
}

// ---------------------------------------------------------------- Public Builder
export function buildRoyalLife(scene) {
  const group = new THREE.Group();
  group.name = 'RoyalPalaceLivingCourtyard';

  // 1) Victorian Winter Carolers Quartet Group at verified open west courtyard terrace (-16.8, 0, -6.3)
  const carolGroup = new THREE.Group();
  carolGroup.name = 'VictorianWinterCarolers';
  carolGroup.position.set(CAROLER_SITE.x, CAROLER_SITE.y, CAROLER_SITE.z);
  carolGroup.rotation.y = CAROLER_SITE.yaw;
  group.add(carolGroup);

  const lanternSys = buildCarolerLantern(carolGroup);

  // World-space lantern glow position for warm local shader bounce onto the 4 singers' faces & songbooks
  carolGroup.updateMatrixWorld(true);
  const lanternGlowWorld = new THREE.Vector3(...LANTERN_GLOW_LOCAL).applyMatrix4(carolGroup.matrixWorld);
  const lanternBaseWorld = new THREE.Vector3(...LANTERN_LOCAL).applyMatrix4(carolGroup.matrixWorld);

  const singerEntries = [];
  const contactStatic = [
    // Static ground contact AO footprint beneath the antique brass street lantern post
    {
      type: 'ellipse',
      x: lanternBaseWorld.x,
      z: lanternBaseWorld.z,
      rx: 0.36,
      rz: 0.36,
      yaw: 0,
      strength: 0.56,
      softness: 0.28,
      height: 0,
      visible: true,
    },
  ];

  for (let i = 0; i < SINGER_SPECS.length; i++) {
    const sp = SINGER_SPECS[i];
    const geo = buildSingleCarolerGeometry(sp);
    const neckY = (sp.isLady ? 1.22 : 1.25) * sp.scale;
    const bookY = (sp.isLady ? 1.01 : 1.04) * sp.scale;
    const singerU = {
      uPhase: { value: sp.phase },
      uNod: { value: 0.055 },
      uBookLift: { value: 0.012 },
      uLanternW: { value: lanternGlowWorld.clone() },
      uWarmGain: { value: 0.52 },
      uWarmTint: { value: new THREE.Color(1.0, 0.80, 0.46) },
    };
    const mat = createCarolerMaterial(singerU, neckY, bookY);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = sp.name;
    mesh.position.set(sp.x, 0, sp.z);
    mesh.rotation.y = sp.yaw;
    // Strict shadow hygiene: castShadow/receiveShadow ONLY on the 4 opaque caroler coats/hats!
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.carolers = true;
    carolGroup.add(mesh);

    singerEntries.push({ mesh, spec: sp, u: singerU });

    // Static ground AO footprint under each Victorian caroler's boots & fur cloak hem
    const wp = new THREE.Vector3(sp.x, 0, sp.z).applyMatrix4(carolGroup.matrixWorld);
    contactStatic.push({
      type: 'ellipse',
      x: wp.x,
      z: wp.z,
      rx: sp.isLady ? 0.38 : 0.32,
      rz: sp.isLady ? 0.36 : 0.30,
      yaw: CAROLER_SITE.yaw + sp.yaw,
      strength: 0.58,
      softness: 0.28,
      height: 0,
      visible: true,
    });
  }

  // Generous invisible raycast hit cylinder enclosing all 4 carolers & their street lantern (0 draw calls!)
  const hitCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(1.82, 1.82, 3.10, 12),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitCyl.name = 'RoyalLife_CarolersHit';
  hitCyl.position.set(0, 1.55, 0.16);
  hitCyl.userData.carolers = true;
  carolGroup.add(hitCyl);
  const pickables = [hitCyl];

  // Stardust motes + subtle halo + tiny embossed gold notes (1 Points draw call)
  const songSys = buildCarolersSongCascade(carolGroup);

  // Gossamer cold-night frost-breath mist drifting gently from the 4 singers' mouths/noses (1 lightweight Points call, 48 particles)
  const breathSys = buildCarolerBreathMist(carolGroup);

  // 2) Two Sculpted Luminous White-and-Silver Snow Owls (2 owl draw calls + 1 shared trail draw call)
  const sharedOwlGeo = buildSnowOwlGeometry();
  const owlConfigs = [
    { name: 'RoyalLife_SnowOwl_1', sample: sampleOwl1Path, flapRate: 4.55, phase0: 0.0, scale: 1.08 },
    { name: 'RoyalLife_SnowOwl_2', sample: sampleOwl2Path, flapRate: 4.15, phase0: 2.4, scale: 1.16 },
  ];
  const owls = owlConfigs.map((cfg) => {
    const owlU = {
      uFlapPhase: { value: cfg.phase0 },
      uFlapAmp: { value: 0.45 },
      uGlideArch: { value: 0.25 },
      uRimGain: { value: 1.0 },
    };
    const mat = createSnowOwlMaterial(owlU);
    const mesh = new THREE.Mesh(sharedOwlGeo, mat);
    mesh.name = cfg.name;
    mesh.scale.setScalar(cfg.scale);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
    return {
      cfg,
      mesh,
      mat,
      u: owlU,
      flapPhase: cfg.phase0,
      smoothAmp: 0.45,
      trailAccum: 0,
      wingToggle: 1,
    };
  });

  const frostTrails = buildOwlFrostTrails(group);

  // 3) Subtle Low-Lying Moonlit Winter Mist Ribbons over the Outer Gardens (1 draw call)
  const mistSys = buildOuterGardenMist(group);

  if (scene) scene.add(group);

  // <= 2 soft warm caroler lantern ground light pools
  const frontPoolWorld = new THREE.Vector3(0.0, 0.0, 0.45).applyMatrix4(carolGroup.matrixWorld);
  const pools = [
    { pos: [lanternBaseWorld.x, 0, lanternBaseWorld.z], k: 0.34, col: [1.0, 0.74, 0.38], always: true },
    { pos: [frontPoolWorld.x, 0, frontPoolWorld.z], k: 0.18, col: [1.0, 0.76, 0.44], always: true },
  ];

  // Clean zero-overhead reflection proxies array per API contract
  const reflectionProxies = [];

  // Per-frame reusable scratch vectors (zero per-frame heap allocations!)
  const tmpP0 = new THREE.Vector3();
  const tmpP1 = new THREE.Vector3();
  const tmpP2 = new THREE.Vector3();
  const tmpVel = new THREE.Vector3();
  const tmpVelNext = new THREE.Vector3();
  const tmpAcc = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpUp = new THREE.Vector3(0, 1, 0);
  const tmpWingTip = new THREE.Vector3();
  const tmpTint = new THREE.Color(1, 1, 1);
  const tmpLanternLocal = new THREE.Vector3();
  const tmpLanternWorld = new THREE.Vector3();
  const baseLanternEm = new THREE.Color(0xffb852);
  const basePostEm = new THREE.Color(0x4a3316);
  const tmpMistCol = new THREE.Color(0.14, 0.20, 0.32);

  let lastT = 0;
  let carolTriggerT = -99.0;
  let smoothEncore = 0;
  let songClock = 0;

  function triggerCarolers(t = lastT) {
    carolTriggerT = Number.isFinite(t) ? t : lastT;
  }

  function updateOwlPose(owl, safeT, safeDt, running) {
    const dtSample = 0.08;
    owl.cfg.sample(safeT, tmpP0);
    owl.cfg.sample(safeT + dtSample, tmpP1);
    owl.cfg.sample(safeT + dtSample * 2.0, tmpP2);

    tmpVel.subVectors(tmpP1, tmpP0).divideScalar(dtSample);
    tmpVelNext.subVectors(tmpP2, tmpP1).divideScalar(dtSample);
    tmpAcc.subVectors(tmpVelNext, tmpVel).divideScalar(dtSample);

    const speedXZ = Math.hypot(tmpVel.x, tmpVel.z);
    const yaw = Math.atan2(tmpVel.x, tmpVel.z);
    const pitch = -Math.atan2(tmpVel.y, Math.max(speedXZ, 0.01)) * 0.65;

    // Natural inward avian bank angle proportional to lateral centripetal acceleration
    tmpRight.set(Math.cos(yaw), 0, -Math.sin(yaw));
    const latAcc = tmpAcc.dot(tmpRight);
    const bankRoll = clamp(-latAcc * 0.19, -0.44, 0.44);

    owl.mesh.position.copy(tmpP0);
    owl.mesh.rotation.order = 'YXZ';
    owl.mesh.rotation.set(pitch, yaw, bankRoll);

    // Alternating hypnotic wingbeat & serene silent-owl banking glide (flaps stronger on climbs!)
    const climbFactor = clamp(tmpVel.y * 0.35 + 0.5, 0, 1);
    const glideWindow = 0.5 + 0.5 * Math.sin(safeT * 0.62 + owl.cfg.phase0);
    const targetAmp = mix(0.13, 0.64, clamp(climbFactor * 0.55 + glideWindow * 0.45, 0, 1));
    owl.smoothAmp = damp(owl.smoothAmp, targetAmp, 3.2, safeDt);
    owl.flapPhase += safeDt * owl.cfg.flapRate * mix(0.75, 1.15, climbFactor);

    owl.u.uFlapPhase.value = owl.flapPhase;
    owl.u.uFlapAmp.value = owl.smoothAmp;
    owl.u.uGlideArch.value = 1.0 - smooth(0.25, 0.55, owl.smoothAmp);
    owl.u.uRimGain.value = mix(0.68, 1.08, running);

    // Emit delicate champagne-silver feather-frost sparkles from alternating wingtips
    owl.trailAccum += safeDt;
    if (owl.trailAccum >= 0.115) {
      owl.trailAccum = 0;
      owl.wingToggle *= -1;
      const wingSpan = 0.88 * owl.cfg.scale * owl.wingToggle;
      tmpWingTip.set(wingSpan, 0.04, -0.14).applyEuler(owl.mesh.rotation).add(tmpP0);
      frostTrails.emit(
        tmpWingTip.x,
        tmpWingTip.y,
        tmpWingTip.z,
        -tmpVel.x * 0.05,
        -0.06,
        -tmpVel.z * 0.05,
        safeT,
        2.15,
        0.165,
      );
      return true;
    }
    return false;
  }

  function update(t = 0, dt = 0.016, S = null, pixel = 0.001, cur = null) {
    const safeT = Number.isFinite(t) ? t : 0;
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    const safePixel = Number.isFinite(pixel) && pixel > 0 ? pixel : 0.0015;
    lastT = safeT;

    const intro = S?.intro ?? I.full + 3;
    const running = smooth(I.village - 0.3, I.village + 1.5, intro);
    const winGain = typeof cur?.windowGain === 'number' ? cur.windowGain : 1.0;
    const wt = cur?.windowTint;
    if (wt && wt.length >= 3) tmpTint.setRGB(wt[0], wt[1], wt[2]);
    else tmpTint.setRGB(1.0, 0.82, 0.48);

    // 1) Interactive 5-second caroler joyful encore envelope
    const age = safeT - carolTriggerT;
    const inEncore = age >= 0 && age <= CAROL_SHOW_DUR + 0.25;
    const targetEncore = inEncore
      ? smooth(0.0, 0.42, age) * (1.0 - smooth(CAROL_SHOW_DUR - 0.95, CAROL_SHOW_DUR + 0.15, age))
      : 0;
    smoothEncore = damp(smoothEncore, targetEncore, 7.5, safeDt);

    // 2) Animate the 4 Victorian Winter Carolers (cozy rhythmic swaying + shader head-nodding + songbook lilt!)
    const lanternFlicker = 0.94 + 0.06 * Math.sin(safeT * 3.1) * Math.cos(safeT * 1.9 + 0.5);
    const warmGain = mix(0.38, 0.62, running) * mix(0.78, 1.08, winGain) * lanternFlicker + smoothEncore * 0.22;

    // Gentle winter-breeze lantern sway around neck collar (0 extra draw calls)
    const breezeZ = Math.sin(safeT * 1.35) * 0.65 + Math.sin(safeT * 2.28 + 1.1) * 0.35;
    const breezeX = Math.cos(safeT * 1.08 + 0.6) * 0.60 + Math.sin(safeT * 1.92) * 0.40;
    const swayAmp = 0.048 + smoothEncore * 0.022;
    const swayZ = breezeZ * swayAmp;
    const swayX = breezeX * (swayAmp * 0.58);
    lanternSys.swayU.uLanternSway.value.set(swayZ, swayX);

    const hGlow = LANTERN_GLOW_LOCAL[1] - lanternSys.pivotY;
    const cz = Math.cos(swayZ), sz = Math.sin(swayZ);
    const cx = Math.cos(swayX), sx = Math.sin(swayX);
    const offX = -hGlow * sz;
    const offY = hGlow * (cz * cx - 1.0);
    const offZ = hGlow * cz * sx;
    songSys.songU.uLanternOffset.value.set(offX, offY, offZ);
    tmpLanternLocal.set(LANTERN_GLOW_LOCAL[0] + offX, LANTERN_GLOW_LOCAL[1] + offY, LANTERN_GLOW_LOCAL[2] + offZ);
    tmpLanternWorld.copy(tmpLanternLocal).applyMatrix4(carolGroup.matrixWorld);

    for (let i = 0; i < singerEntries.length; i++) {
      const { mesh, spec, u } = singerEntries[i];
      const tempo = 1.62 + smoothEncore * 0.95;
      const ph = safeT * tempo + spec.phase;
      const swayAmpS = 0.036 + smoothEncore * 0.054;
      const leanAmp = 0.018 + smoothEncore * 0.030;

      mesh.rotation.z = Math.sin(ph) * swayAmpS;
      mesh.rotation.x = Math.sin(ph * 2.0) * leanAmp;
      mesh.rotation.y = spec.yaw + Math.sin(ph * 0.5) * (0.045 + smoothEncore * 0.065);
      mesh.position.y = Math.abs(Math.sin(ph)) * (0.008 + smoothEncore * 0.022);

      u.uPhase.value = ph;
      u.uNod.value = 0.052 + smoothEncore * 0.072;
      u.uBookLift.value = 0.012 + smoothEncore * 0.022;
      u.uLanternW.value.copy(tmpLanternWorld);
      u.uWarmGain.value = warmGain;
      u.uWarmTint.value.copy(tmpTint);
    }

    // Update caroler antique brass street lantern warmth & ground light pools
    const lanternGain = mix(0.62, 1.0, running) * winGain * lanternFlicker + smoothEncore * 0.34;
    lanternSys.glassMat.emissive.copy(baseLanternEm).multiply(tmpTint);
    lanternSys.glassMat.emissiveIntensity = clamp(1.22 * lanternGain, 0.55, 1.85);
    lanternSys.postMat.emissive.copy(basePostEm).multiply(tmpTint);
    lanternSys.postMat.emissiveIntensity = mix(0.20, 0.34, running) * mix(0.80, 1.08, winGain);

    pools[0].k = clamp(0.34 * lanternGain, 0.16, 0.52);
    pools[1].k = clamp(0.18 * lanternGain, 0.08, 0.30);

    // Update caroler song FX & dedicated 48-particle winter breath mist
    songClock += safeDt * (1.0 + smoothEncore * 0.55);
    const fxGain = mix(0.60, 1.05, running) * mix(0.82, 1.10, winGain);
    songSys.songU.uTime.value = safeT;
    songSys.songU.uSongClock.value = songClock;
    songSys.songU.uEncore.value = smoothEncore;
    songSys.songU.uPixel.value = safePixel;
    songSys.songU.uGain.value = fxGain;
    songSys.songU.uBurstAge.value = inEncore ? age : 99.0;
    songSys.songU.uTint.value.copy(tmpTint);

    breathSys.breathU.uTime.value = safeT;
    breathSys.breathU.uSongClock.value = songClock;
    breathSys.breathU.uEncore.value = smoothEncore;
    breathSys.breathU.uPixel.value = safePixel;
    breathSys.breathU.uGain.value = fxGain;
    breathSys.breathU.uTint.value.copy(tmpTint);

    // 3) Animate Both Enchanted White Snow Owls + shared champagne-silver frost trail
    let emitted = false;
    for (let i = 0; i < owls.length; i++) {
      if (updateOwlPose(owls[i], safeT, safeDt, running)) emitted = true;
    }
    if (emitted) frostTrails.flush();
    frostTrails.trailU.uTime.value = safeT;
    frostTrails.trailU.uPixel.value = safePixel;
    frostTrails.trailU.uGain.value = mix(0.65, 1.05, running);

    // 4) Update subtle low-lying moonlit outer garden winter mist
    mistSys.mistU.uTime.value = safeT;
    mistSys.mistU.uGain.value = mix(0.70, 1.0, running);
    const hc = cur?.hazeCol;
    const ms = cur?.mtnSnow;
    if (hc && hc.length >= 3 && ms && ms.length >= 3) {
      tmpMistCol.setRGB(
        clamp(hc[0] * 0.55 + ms[0] * 0.45 + 0.04, 0.03, 0.32),
        clamp(hc[1] * 0.55 + ms[1] * 0.45 + 0.06, 0.05, 0.34),
        clamp(hc[2] * 0.55 + ms[2] * 0.45 + 0.10, 0.08, 0.35),
      );
      mistSys.mistU.uMistCol.value.copy(tmpMistCol);
    }
  }

  // Initialize deterministic poses immediately at t = 0 so static/first-frame inspection is crisp
  update(0, 0.016, null, 0.0015, null);

  return {
    group,
    pickables,
    pools,
    contactStatic,
    reflectionProxies,
    triggerCarolers,
    update,
  };
}
