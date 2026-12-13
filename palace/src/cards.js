// Greeting cards / photo cards: 6 GPT-painted fairytale Christmas illustrations + 4 classic / photo-upload
// cards. Hang directly on the tree (clickable!), float in star-sea, arrange into a 3D heart wall,
// zoom & flip, and persist custom photos, multi-line blessings & signatures in IndexedDB!
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GOLDEN, mulberry32, treeRadius, smooth, damp, I } from './util.js';
import { boughRadius } from './tree.js';
import { heartJS } from './deco.js';

const W = 600, Hc = 810;
const BACK_W = 512, BACK_H = 690;
const MAX_CARDS = 24;
const DEFAULT_SIG = '— christmas.js';
const CARD_DB = 'xmas-village-cards-v1';
const CARD_STORE = 'cards';

function standardCardMat(params) {
  const mat = new THREE.MeshStandardMaterial(params);
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'outgoingLight = clamp(outgoingLight, 0.0, 2.15);\n#include <opaque_fragment>'
    );
  };
  return mat;
}

function velvetCardMat(params, tintHex) {
  const mat = new THREE.MeshStandardMaterial(params);
  const fibres = new THREE.Color(tintHex);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCardFibres = { value: fibres };
    shader.fragmentShader = 'uniform vec3 uCardFibres;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
        float napVal = 1.0 - clamp(abs(dot(normal, geometryViewDir)), 0.0, 1.0);
        outgoingLight = clamp(outgoingLight + uCardFibres * (0.16 * napVal * napVal), 0.0, 2.15);
        #include <opaque_fragment>`);
  };
  return mat;
}

function mergeNormalized(geos, keepUv = true) {
  const list = [];
  for (const raw of geos) {
    if (!raw) continue;
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (keepUv && !g.attributes.uv) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    } else if (!keepUv && g.attributes.uv) {
      g.deleteAttribute('uv');
    }
    list.push(g);
  }
  const merged = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  return merged;
}

function remapUvToGoldStrip(geo) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, 0.012 + uv.getX(i) * 0.026, 0.22 + uv.getY(i) * 0.56);
  }
  uv.needsUpdate = true;
  return geo;
}

function drawBaroqueScrollCorner(g, isBump) {
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const strokeMain = isBump ? '#d4d4d4' : '#f2ce78';
  const strokeSoft = isBump ? '#a6a6a6' : '#c9963c';
  const strokeDark = isBump ? '#262626' : 'rgba(22,12,4,0.62)';

  const traceVolutes = (ox, oy) => {
    g.beginPath();
    g.moveTo(ox + 56, oy + 126);
    g.bezierCurveTo(ox + 56, oy + 76, ox + 78, oy + 56, ox + 128, oy + 56);
    g.stroke();

    g.beginPath();
    g.moveTo(ox + 64, oy + 104);
    g.bezierCurveTo(ox + 88, oy + 104, ox + 98, oy + 86, ox + 86, oy + 74);
    g.bezierCurveTo(ox + 76, oy + 66, ox + 66, oy + 78, ox + 74, oy + 86);
    g.stroke();

    g.beginPath();
    g.moveTo(ox + 106, oy + 64);
    g.bezierCurveTo(ox + 106, oy + 86, ox + 124, oy + 92, ox + 134, oy + 80);
    g.bezierCurveTo(ox + 140, oy + 72, ox + 129, oy + 64, ox + 122, oy + 72);
    g.stroke();

    g.beginPath();
    g.moveTo(ox + 54, oy + 54);
    g.quadraticCurveTo(ox + 74, oy + 64, ox + 82, oy + 82);
    g.stroke();
  };

  g.lineWidth = 4.2;
  g.strokeStyle = strokeDark;
  traceVolutes(2, 2);
  g.lineWidth = 3.6;
  g.strokeStyle = strokeMain;
  traceVolutes(0, 0);

  g.lineWidth = 1.9;
  g.strokeStyle = strokeSoft;
  g.beginPath();
  g.moveTo(58, 148);
  g.quadraticCurveTo(72, 130, 62, 114);
  g.moveTo(150, 58);
  g.quadraticCurveTo(132, 72, 116, 62);
  g.stroke();

  // Corner embossed diamond fleuron stud
  g.fillStyle = isBump ? '#f2f2f2' : '#fae2a0';
  g.beginPath();
  g.moveTo(64, 52); g.lineTo(74, 64); g.lineTo(64, 76); g.lineTo(54, 64); g.closePath();
  g.fill();
  g.restore();
}

function drawBaroqueBackplateCanvas(isBump = false) {
  const c = document.createElement('canvas');
  c.width = BACK_W;
  c.height = BACK_H;
  const g = c.getContext('2d');
  const cx = BACK_W * 0.5, cy = BACK_H * 0.485;

  // 1. Dark burnished antique brass base (outer 4.5% edge kept rich lustrous gold for 3D bezel UVs)
  if (isBump) {
    g.fillStyle = '#484848';
    g.fillRect(0, 0, BACK_W, BACK_H);
  } else {
    const outerGold = g.createLinearGradient(0, 0, BACK_W, BACK_H);
    outerGold.addColorStop(0, '#e8c166');
    outerGold.addColorStop(0.5, '#c69236');
    outerGold.addColorStop(1, '#ecc770');
    g.fillStyle = outerGold;
    g.fillRect(0, 0, BACK_W, BACK_H);

    const panelGrad = g.createRadialGradient(cx, cy - 30, 18, cx, cy, BACK_H * 0.62);
    panelGrad.addColorStop(0, '#62461c');
    panelGrad.addColorStop(0.42, '#412c0f');
    panelGrad.addColorStop(0.82, '#291a08');
    panelGrad.addColorStop(1, '#1d1205');
    g.fillStyle = panelGrad;
    g.fillRect(22, 22, BACK_W - 44, BACK_H - 44);

    // Soft diagonal antique metallic luster across burnished brass plate
    const luster = g.createLinearGradient(0, 0, BACK_W, BACK_H * 0.85);
    luster.addColorStop(0, 'rgba(255,226,154,0.02)');
    luster.addColorStop(0.35, 'rgba(255,226,154,0.14)');
    luster.addColorStop(0.5, 'rgba(255,240,192,0.05)');
    luster.addColorStop(0.72, 'rgba(245,204,116,0.12)');
    luster.addColorStop(1, 'rgba(255,220,140,0.02)');
    g.fillStyle = luster;
    g.fillRect(24, 24, BACK_W - 48, BACK_H - 48);

    // Fine horizontal antique brushed brass patina grain
    const rnd = mulberry32(9217);
    g.lineWidth = 1;
    for (let y = 26; y < BACK_H - 26; y += 3) {
      g.strokeStyle = rnd() > 0.5 ? 'rgba(255,224,150,0.038)' : 'rgba(12,7,2,0.065)';
      g.beginPath(); g.moveTo(26, y); g.lineTo(BACK_W - 26, y); g.stroke();
    }
  }

  // 2. Gilded double-line Baroque border + beaded pearl channel
  const goldGrad = isBump ? '#d6d6d6' : (() => {
    const gr = g.createLinearGradient(28, 28, BACK_W - 28, BACK_H - 28);
    gr.addColorStop(0, '#fbe4a2');
    gr.addColorStop(0.35, '#d5a142');
    gr.addColorStop(0.65, '#f6d584');
    gr.addColorStop(1, '#c48d30');
    return gr;
  })();

  // Embossed shadow under outer border
  g.strokeStyle = isBump ? '#222222' : 'rgba(14,8,2,0.72)';
  g.lineWidth = 6.5;
  g.strokeRect(30, 30, BACK_W - 56, BACK_H - 56);
  g.strokeStyle = goldGrad;
  g.lineWidth = 5.5;
  g.strokeRect(28, 28, BACK_W - 56, BACK_H - 56);

  // Inner delicate double line
  g.strokeStyle = isBump ? '#2a2a2a' : 'rgba(14,8,2,0.58)';
  g.lineWidth = 2.6;
  g.strokeRect(48, 48, BACK_W - 92, BACK_H - 92);
  g.strokeStyle = isBump ? '#c2c2c2' : '#e6bc66';
  g.lineWidth = 2.4;
  g.strokeRect(46, 46, BACK_W - 92, BACK_H - 92);

  // Micro pearl beading running between outer & inner border lines
  g.fillStyle = isBump ? '#dcdcdc' : '#f4d382';
  for (let x = 58; x <= BACK_W - 58; x += 16) {
    for (const y of [37, BACK_H - 37]) {
      g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill();
    }
  }
  for (let y = 58; y <= BACK_H - 58; y += 16) {
    for (const x of [37, BACK_W - 37]) {
      g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill();
    }
  }

  // 3. Four symmetric Baroque acanthus scrollwork corners
  const cornerTransforms = [
    [1, 1, 0, 0],
    [-1, 1, BACK_W, 0],
    [1, -1, 0, BACK_H],
    [-1, -1, BACK_W, BACK_H],
  ];
  for (const [sx, sy, tx, ty] of cornerTransforms) {
    g.save();
    g.translate(tx, ty);
    g.scale(sx, sy);
    drawBaroqueScrollCorner(g, isBump);
    g.restore();
  }

  // Top & bottom Baroque scroll crests
  for (const dir of [-1, 1]) {
    g.save();
    g.translate(cx, dir < 0 ? 78 : BACK_H - 78);
    g.scale(1, dir < 0 ? 1 : -1);
    g.lineCap = 'round';
    g.strokeStyle = isBump ? '#d0d0d0' : '#f0c86d';
    g.lineWidth = 3.0;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(side * 12, 0);
      g.bezierCurveTo(side * 42, -16, side * 78, 14, side * 102, -4);
      g.bezierCurveTo(side * 112, -12, side * 98, -22, side * 88, -14);
      g.stroke();
    }
    g.fillStyle = isBump ? '#f4f4f4' : '#fbe6ab';
    g.beginPath();
    g.moveTo(0, -11); g.lineTo(9, 0); g.lineTo(0, 11); g.lineTo(-9, 0); g.closePath();
    g.fill();
    g.restore();
  }

  // 4. Prominent Embossed 8-Pointed Snowflake Medallion Emblem (center)
  // Recessed medallion well + double halo rings
  g.save();
  g.translate(cx, cy);
  if (isBump) {
    g.fillStyle = '#2d2d2d';
  } else {
    const well = g.createRadialGradient(0, -16, 12, 0, 0, 174);
    well.addColorStop(0, '#5a3f17');
    well.addColorStop(0.55, '#36230a');
    well.addColorStop(1, '#1f1305');
    g.fillStyle = well;
  }
  g.beginPath(); g.arc(0, 0, 168, 0, Math.PI * 2); g.fill();

  // Outer & inner embossed halo rings
  g.strokeStyle = isBump ? '#1e1e1e' : 'rgba(14,7,2,0.72)';
  g.lineWidth = 6;
  g.beginPath(); g.arc(2, 2, 168, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = goldGrad;
  g.lineWidth = 4.6;
  g.beginPath(); g.arc(0, 0, 168, 0, Math.PI * 2); g.stroke();

  g.strokeStyle = isBump ? '#c6c6c6' : '#e6bc66';
  g.lineWidth = 2.2;
  g.beginPath(); g.arc(0, 0, 152, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(0, 0, 68, 0, Math.PI * 2); g.stroke();

  // 24 beaded pearls around medallion ring
  g.fillStyle = isBump ? '#e2e2e2' : '#fae09c';
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    g.beginPath(); g.arc(Math.cos(a) * 160, Math.sin(a) * 160, 2.6, 0, Math.PI * 2); g.fill();
  }

  // 8 secondary short filigree darts (22.5 deg offsets)
  for (let k = 0; k < 8; k++) {
    const a = (k + 0.5) * (Math.PI / 4);
    g.save();
    g.rotate(a);
    g.fillStyle = isBump ? '#bdbdbd' : '#d6a446';
    g.beginPath();
    g.moveTo(0, -18); g.lineTo(5.5, -42); g.lineTo(0, -64); g.lineTo(-5.5, -42); g.closePath();
    g.fill();
    g.restore();
  }

  // 8 primary faceted snowflake rays (4 grand cardinal + 4 diagonal with chevron barbs)
  for (let k = 0; k < 8; k++) {
    const a = k * (Math.PI / 4);
    const cardinal = k % 2 === 0;
    const len = cardinal ? 142 : 118;
    const halfW = cardinal ? 13.5 : 10.5;
    g.save();
    g.rotate(a);

    // Embossed drop shadow behind ray
    g.fillStyle = isBump ? '#202020' : 'rgba(12,6,2,0.68)';
    g.beginPath();
    g.moveTo(2, -10); g.lineTo(halfW + 3, -len * 0.34); g.lineTo(2, -len - 3); g.lineTo(-halfW + 1, -len * 0.34); g.closePath();
    g.fill();

    // Left bright bevel facet
    g.fillStyle = isBump ? '#f2f2f2' : '#fff1bd';
    g.beginPath();
    g.moveTo(0, -12); g.lineTo(-halfW, -len * 0.34); g.lineTo(0, -len); g.closePath();
    g.fill();

    // Right warm antique-gold bevel facet
    g.fillStyle = isBump ? '#cfcfcf' : '#cf9634';
    g.beginPath();
    g.moveTo(0, -12); g.lineTo(halfW, -len * 0.34); g.lineTo(0, -len); g.closePath();
    g.fill();

    // Paired crystalline chevron barbs along each snowflake ray
    const barbLevels = cardinal ? [0.46, 0.72] : [0.56];
    for (const lv of barbLevels) {
      const by = -len * lv;
      const bSpan = cardinal ? (lv < 0.6 ? 32 : 22) : 23;
      const bRise = cardinal ? (lv < 0.6 ? 24 : 17) : 18;
      g.strokeStyle = isBump ? '#222222' : 'rgba(14,7,2,0.55)';
      g.lineWidth = 5.4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-bSpan + 1, by - bRise + 2); g.lineTo(1, by + 2); g.lineTo(bSpan + 1, by - bRise + 2);
      g.stroke();

      g.strokeStyle = isBump ? '#e6e6e6' : '#f7dc8d';
      g.lineWidth = 4.2;
      g.beginPath();
      g.moveTo(-bSpan, by - bRise); g.lineTo(0, by); g.lineTo(bSpan, by - bRise);
      g.stroke();
    }

    // Diamond crystal finial tip
    g.fillStyle = isBump ? '#ffffff' : '#fff5ce';
    g.beginPath();
    g.moveTo(0, -len - 8); g.lineTo(6.5, -len + 1); g.lineTo(0, -len + 9); g.lineTo(-6.5, -len + 1); g.closePath();
    g.fill();
    g.restore();
  }

  // Center embossed 8-pointed compass star boss + central jewel pearl
  g.fillStyle = isBump ? '#242424' : 'rgba(14,7,2,0.65)';
  g.beginPath(); g.arc(2, 2, 29, 0, Math.PI * 2); g.fill();
  g.fillStyle = isBump ? '#e8e8e8' : '#f2ca6e';
  g.beginPath(); g.arc(0, 0, 27, 0, Math.PI * 2); g.fill();
  g.fillStyle = isBump ? '#ffffff' : '#fff6d4';
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const rr = i % 2 === 0 ? 22 : 9.5;
    const ang = i * (Math.PI / 8);
    if (i === 0) g.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    else g.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
  }
  g.closePath();
  g.fill();
  g.restore();

  // Subtle embossed lower cartouche inscription
  g.save();
  g.font = `600 18px ${SERIF}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = isBump ? '#262626' : 'rgba(14,8,2,0.62)';
  g.fillText('N O Ë L  ·  M M X X V I', cx + 1.5, BACK_H - 118 + 1.5);
  g.fillStyle = isBump ? '#d4d4d4' : '#f0ca74';
  g.fillText('N O Ë L  ·  M M X X V I', cx, BACK_H - 118);
  g.restore();

  // Four delicate accent micro-stars in the open quadrants
  const starSpots = [
    [118, 178, 7], [BACK_W - 118, 178, 7],
    [118, BACK_H - 186, 7], [BACK_W - 118, BACK_H - 186, 7],
  ];
  g.fillStyle = isBump ? '#e0e0e0' : '#f6d98c';
  for (const [sx, sy, sr] of starSpots) {
    g.beginPath();
    g.moveTo(sx, sy - sr); g.lineTo(sx + sr * 0.32, sy - sr * 0.32);
    g.lineTo(sx + sr, sy); g.lineTo(sx + sr * 0.32, sy + sr * 0.32);
    g.lineTo(sx, sy + sr); g.lineTo(sx - sr * 0.32, sy + sr * 0.32);
    g.lineTo(sx - sr, sy); g.lineTo(sx - sr * 0.32, sy - sr * 0.32);
    g.closePath();
    g.fill();
  }
  return c;
}

function buildBaroqueBackplateTextures() {
  if (typeof document === 'undefined') {
    const px = new Uint8Array([198, 152, 68, 255]);
    const colorTex = new THREE.DataTexture(px, 1, 1);
    colorTex.colorSpace = THREE.SRGBColorSpace;
    colorTex.needsUpdate = true;
    const bumpTex = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
    bumpTex.needsUpdate = true;
    return { colorTex, bumpTex };
  }
  const colorTex = new THREE.CanvasTexture(drawBaroqueBackplateCanvas(false));
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = 8;
  colorTex.needsUpdate = true;
  const bumpTex = new THREE.CanvasTexture(drawBaroqueBackplateCanvas(true));
  bumpTex.anisotropy = 4;
  bumpTex.needsUpdate = true;
  return { colorTex, bumpTex };
}

// Solid 3D Baroque dark-gold brass casing: embossed backplate (-Z), recessed front pocket (+Z),
// sculpted perimeter molding rails, corner bosses, and top gilt suspension bail eyelet.
function buildBaroqueCardCasingGeometry() {
  const parts = [];
  // 1) Main embossed backplate panel at z = -0.018 (outward normal strictly (0, 0, -1), upright full UV [0..1])
  const backPanel = new THREE.PlaneGeometry(1.01, 1.36);
  backPanel.rotateY(Math.PI);
  backPanel.translate(0, 0, -0.018);
  parts.push(backPanel);

  // 2) Solid front interior pocket behind photo plane (z = +0.014, normal (0, 0, +1))
  const frontBacking = remapUvToGoldStrip(new THREE.PlaneGeometry(1.01, 1.36).translate(0, 0, 0.014));
  parts.push(frontBacking);

  // 3) Four sculpted outer Baroque brass frame rails forming a raised bezel lip on BOTH front (+0.024) and back (-0.022)
  const railD = 0.046;
  const railZ = 0.001;
  parts.push(
    remapUvToGoldStrip(new THREE.BoxGeometry(1.09, 0.052, railD).translate(0, 0.694, railZ)),
    remapUvToGoldStrip(new THREE.BoxGeometry(1.09, 0.052, railD).translate(0, -0.694, railZ)),
    remapUvToGoldStrip(new THREE.BoxGeometry(0.052, 1.34, railD).translate(-0.519, 0, railZ)),
    remapUvToGoldStrip(new THREE.BoxGeometry(0.052, 1.34, railD).translate(0.519, 0, railZ)),
  );

  // 4) Four ornate raised Baroque corner cabochon finials (visible front & back)
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const boss = new THREE.OctahedronGeometry(0.040, 0);
      boss.scale(1.05, 1.05, 0.72);
      boss.translate(sx * 0.522, sy * 0.696, railZ);
      parts.push(remapUvToGoldStrip(boss));
    }
  }

  // 5) Top Baroque crown clasp + suspension eyelet bail
  const claspBase = new THREE.CylinderGeometry(0.056, 0.092, 0.054, 10);
  claspBase.scale(1.18, 1.0, 0.58);
  claspBase.translate(0, 0.742, railZ);
  parts.push(remapUvToGoldStrip(claspBase));

  const bailRing = new THREE.TorusGeometry(0.044, 0.013, 8, 18);
  bailRing.translate(0, 0.798, railZ);
  parts.push(remapUvToGoldStrip(bailRing));

  const claspGem = new THREE.OctahedronGeometry(0.028, 0);
  claspGem.scale(1.0, 1.25, 0.78);
  claspGem.translate(0, 0.744, railZ);
  parts.push(remapUvToGoldStrip(claspGem));

  return mergeNormalized(parts, true);
}

// Solid closed 3D deep burgundy velvet ribbon hanging loop + pinched couture knot + mini ears + rear tails
function buildVelvetRibbonLoopGeometry() {
  const parts = [];

  // 1) Closed 4-sided 3D swept velvet hanging loop arching smoothly from front of bail (+Z) over top (+Y) to rear (-Z)
  const steps = 24;
  const pts = [], hws = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const th = u * Math.PI; // 0 = front bail (+Z), PI/2 = apex (+Y), PI = rear bail (-Z)
    const y = 0.785 + Math.sin(th) * 0.265;
    const z = Math.cos(th) * 0.064;
    pts.push(new THREE.Vector3(0, y, z));
    hws.push(0.026 + 0.018 * Math.sin(th));
  }
  const B = new THREE.Vector3(1, 0, 0);
  const T = new THREE.Vector3(), N = new THREE.Vector3();
  const vPos = [], vIdx = [];
  const ringSegs = 8;
  for (let i = 0; i <= steps; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(steps, i + 1)];
    T.subVectors(p1, p0).normalize();
    N.crossVectors(B, T).normalize(); // Strictly outward radial normal in YZ plane (+Z -> +Y -> -Z)
    const hw = hws[i], thk = 0.0055;
    const p = pts[i];
    for (let k = 0; k < ringSegs; k++) {
      const ang = (k / ringSegs) * Math.PI * 2;
      const cb = Math.cos(ang) * hw, cn = Math.sin(ang) * thk;
      vPos.push(p.x + B.x * cb + N.x * cn, p.y + B.y * cb + N.y * cn, p.z + B.z * cb + N.z * cn);
    }
  }
  for (let i = 0; i < steps; i++) {
    const a = i * ringSegs, c = (i + 1) * ringSegs;
    for (let k = 0; k < ringSegs; k++) {
      const k2 = (k + 1) % ringSegs;
      vIdx.push(a + k, c + k, c + k2, a + k, c + k2, a + k2);
    }
  }
  const loopGeo = new THREE.BufferGeometry();
  loopGeo.setAttribute('position', new THREE.Float32BufferAttribute(vPos, 3));
  loopGeo.setIndex(vIdx);
  loopGeo.computeVertexNormals();
  parts.push(loopGeo);

  // 2) Plump cinched velvet knot hugging the brass eyelet
  const knot = new THREE.SphereGeometry(0.036, 10, 8);
  knot.scale(1.22, 0.86, 1.12);
  knot.translate(0, 0.798, 0.001);
  parts.push(knot);

  // 3) Twin sculpted petite burgundy velvet bow ears + twin draped rear tails
  for (const side of [-1, 1]) {
    const ear = new THREE.TorusGeometry(0.054, 0.018, 7, 14);
    ear.scale(1.22, 0.78, 0.72);
    ear.rotateZ(side * 0.28);
    ear.translate(side * 0.076, 0.812, 0.002);
    parts.push(ear);

    const tail = new THREE.BoxGeometry(0.042, 0.215, 0.014);
    tail.rotateZ(side * 0.26);
    tail.rotateX(0.08);
    tail.translate(side * 0.068, 0.692, -0.030);
    parts.push(tail);
  }

  return mergeNormalized(parts, false);
}

export const BLESSINGS = [
  '愿你的冬天，\n有光，有暖，\n有人等你回家。',
  '圣诞的烟火很美，\n但我最想看的，\n是你笑起来的样子。',
  '把这一年的好运，\n都挂在这棵树上，\n送给你。',
  '愿你所求皆如愿，\n所行化坦途。',
  '雪落下的声音，\n是我在说：\n想你了。',
  '平安喜乐，\n万事胜意。',
  '愿新的一年，\n眼里有光，\n心中有爱。',
  '谢谢你，\n出现在我的\n这一年里。',
  '愿你被这个世界\n温柔以待。',
  'Merry Christmas\n& Happy New Year!',
];
const CARD_CAPTIONS = ['Winter Cottage', 'Northern Lights', 'Christmas Market', 'Fireside Warmth', 'Crystal Snowglobe', 'Midnight Sleigh'];
const SCRIPT = '"Savoye LET", "Snell Roundhand", cursive';
const SERIF = '"Didot", "Bodoni 72", serif';
const SONG = '"Songti SC", "STSong", serif';
const KAI = '"Kaiti SC", "STKaiti", "Songti SC", serif';

function openCardDB() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') { resolve(null); return; }
    try {
      const req = indexedDB.open(CARD_DB, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(CARD_STORE)) req.result.createObjectStore(CARD_STORE, { keyPath: 'i' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}
async function dbLoadCards() {
  const db = await openCardDB();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(CARD_STORE, 'readonly');
      const req = tx.objectStore(CARD_STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    } catch { resolve([]); }
  });
}
async function dbSaveCard(record) {
  const db = await openCardDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(CARD_STORE, 'readwrite');
      tx.objectStore(CARD_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch { resolve(); }
  });
}
async function dbDeleteCard(i) {
  const db = await openCardDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(CARD_STORE, 'readwrite');
      tx.objectStore(CARD_STORE).delete(i);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch { resolve(); }
  });
}
async function dbClearCards() {
  const db = await openCardDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(CARD_STORE, 'readwrite');
      tx.objectStore(CARD_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch { resolve(); }
  });
}

function frame(g, col = '#d8b26a') {
  g.strokeStyle = col; g.lineWidth = 6; g.strokeRect(20, 20, W - 40, Hc - 40);
  g.lineWidth = 1.5; g.strokeRect(32, 32, W - 64, Hc - 64);
}
function star5(g, x, y, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.42 : r; const a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); }
function centerText(g, text, y, font, color, glow = 0) { g.font = font; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; if (glow) { g.shadowColor = color; g.shadowBlur = glow; } g.fillText(text, W / 2, y); g.shadowBlur = 0; }

function drawIllustratedCard(img, caption) {
  const c = document.createElement('canvas'); c.width = W; c.height = Hc; const g = c.getContext('2d');
  g.fillStyle = '#12100e'; g.fillRect(0, 0, W, Hc);
  if (img && img.naturalWidth) {
    const pad = 26, bw = W - pad * 2, bh = Hc - pad * 2 - 78;
    const s = Math.max(bw / img.naturalWidth, bh / img.naturalHeight);
    const iw = img.naturalWidth * s, ih = img.naturalHeight * s;
    g.save(); g.beginPath(); g.rect(pad, pad, bw, bh); g.clip();
    g.drawImage(img, pad + (bw - iw) / 2, pad + (bh - ih) / 2, iw, ih);
    const vg = g.createLinearGradient(0, pad + bh - 120, 0, pad + bh);
    vg.addColorStop(0, 'rgba(18,14,10,0)'); vg.addColorStop(1, 'rgba(18,14,10,0.72)');
    g.fillStyle = vg; g.fillRect(pad, pad + bh - 120, bw, 120);
    g.restore();
    g.strokeStyle = 'rgba(232,194,122,0.85)'; g.lineWidth = 2; g.strokeRect(pad, pad, bw, bh);
  }
  g.strokeStyle = '#d8b26a'; g.lineWidth = 4; g.strokeRect(12, 12, W - 24, Hc - 24);
  centerText(g, 'Merry Christmas', Hc - 64, `48px ${SCRIPT}`, '#f5dca4', 8);
  centerText(g, (caption || 'Christmas Memory').toUpperCase(), Hc - 28, `15px ${SERIF}`, 'rgba(232,194,122,0.78)');
  return c;
}

function drawClassicFront(i) {
  const c = document.createElement('canvas'); c.width = W; c.height = Hc; const g = c.getContext('2d');
  const rnd = mulberry32(100 + i);
  const grad = (stops) => { const gr = g.createRadialGradient(W / 2, Hc * 0.4, 20, W / 2, Hc * 0.5, Hc * 0.75); stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, W, Hc); };
  switch (i) {
    case 6: grad([[0, '#b3141c'], [1, '#3d0508']]); g.fillStyle = '#e8c27a'; star5(g, W / 2, 210, 70); centerText(g, 'Merry', 420, `110px ${SCRIPT}`, '#f3d9a4', 12); centerText(g, 'Christmas', 520, `110px ${SCRIPT}`, '#f3d9a4', 12); centerText(g, '2 0 2 6', 650, `28px ${SERIF}`, '#e8c27a'); frame(g); break;
    case 7: g.fillStyle = '#f5f0e6'; g.fillRect(0, 0, W, Hc); g.fillStyle = '#141722'; g.fillRect(48, 48, W - 96, 560); g.setLineDash([14, 10]); g.strokeStyle = '#d8b26a'; g.lineWidth = 3; g.strokeRect(78, 78, W - 156, 500); g.setLineDash([]);
      centerText(g, '把你的照片挂在这里', 295, `38px ${SONG}`, '#f3d9a4'); centerText(g, '点击底部「照片」或直接拖入', 368, `24px ${SONG}`, 'rgba(243,217,164,0.76)'); centerText(g, 'Merry Christmas', 702, `62px ${SCRIPT}`, '#7d0f17'); break;
    case 8: grad([[0, '#14563a'], [1, '#04180f']]); g.fillStyle = '#e8c27a'; for (let r = 0; r < 12; r++) for (let k = 0; k <= r; k++) { g.beginPath(); g.arc(W / 2 + (k - r / 2) * 26, 150 + r * 30, 6 + rnd() * 3, 0, 6.28); g.fill(); } star5(g, W / 2, 120, 26); centerText(g, '圣诞快乐', 600, `86px ${SONG}`, '#f3d9a4', 10); frame(g); break;
    default: grad([[0, '#1a1a1a'], [1, '#000000']]); g.fillStyle = '#d8b26a'; for (let k = 0; k < 30; k++) { g.globalAlpha = 0.3 + rnd() * 0.7; star5(g, rnd() * W, rnd() * Hc, 3 + rnd() * 9); } g.globalAlpha = 1; centerText(g, 'Noël', 400, `160px ${SERIF}`, '#e8c27a', 18); centerText(g, 'CHRISTMAS · MMXXVI', 540, `22px ${SERIF}`, '#d8b26a'); frame(g); break;
  }
  return c;
}

function drawBack(text, signature = DEFAULT_SIG) {
  const c = document.createElement('canvas'); c.width = W; c.height = Hc; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, W, Hc); gr.addColorStop(0, '#e8dbc2'); gr.addColorStop(1, '#d7c3a0'); g.fillStyle = gr; g.fillRect(0, 0, W, Hc);
  g.strokeStyle = '#9e7224'; g.lineWidth = 4; g.strokeRect(30, 30, W - 60, Hc - 60);
  g.strokeStyle = 'rgba(158,114,36,0.4)'; g.lineWidth = 1.5; g.strokeRect(44, 44, W - 88, Hc - 88);
  g.fillStyle = '#9c1219'; star5(g, W / 2, 115, 24);
  const lines = String(text || '').split('\n').filter((_, idx, arr) => arr.length <= 7 || idx < 7);
  const maxLen = Math.max(1, ...lines.map((l) => l.length));
  const fontSize = lines.length >= 6 || maxLen >= 13 ? 38 : lines.length >= 5 || maxLen >= 11 ? 43 : 50;
  const lineGap = Math.round(fontSize * 1.68);
  g.font = `bold ${fontSize}px ${KAI}`; g.fillStyle = '#2a180d'; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, k) => g.fillText(l, W / 2, 345 + (k - (lines.length - 1) / 2) * lineGap));
  g.font = `56px ${SCRIPT}`; g.fillStyle = '#7d0f17'; g.fillText('Merry Christmas', W / 2, Hc - 148);
  if (signature && signature.trim()) {
    g.font = `22px ${KAI}`; g.fillStyle = 'rgba(42,24,13,0.68)'; g.fillText(signature.trim(), W / 2, Hc - 85);
  }
  return c;
}

function drawPhoto(img, idx, caption) {
  const c = document.createElement('canvas'); c.width = W; c.height = Hc; const g = c.getContext('2d');
  g.fillStyle = '#f5f0e6'; g.fillRect(0, 0, W, Hc);
  const bx = 40, by = 40, bw = W - 80, bh = 600;
  const iw0 = img.naturalWidth || img.width || 1, ih0 = img.naturalHeight || img.height || 1;
  const s = Math.max(bw / iw0, bh / ih0); const iw = iw0 * s, ih = ih0 * s;
  g.save(); g.beginPath(); g.rect(bx, by, bw, bh); g.clip(); g.drawImage(img, bx + (bw - iw) / 2, by + (bh - ih) / 2, iw, ih); g.restore();
  g.font = `60px ${SCRIPT}`; g.fillStyle = '#7d0f17'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Merry Christmas', W / 2, 700);
  const sub = caption && caption.trim() ? caption.trim() : `No.${String(idx + 1).padStart(2, '0')} · 2026.12.25`;
  g.font = `21px ${KAI}`; g.fillStyle = 'rgba(58,42,26,0.62)'; g.fillText(sub, W / 2, 765);
  return c;
}

function imageToCompressedDataUrl(img, maxSide = 1200) {
  const c = document.createElement('canvas');
  const w0 = img.naturalWidth || img.width || 600;
  const h0 = img.naturalHeight || img.height || 800;
  const sc = Math.min(1, maxSide / Math.max(w0, h0));
  c.width = Math.max(1, Math.round(w0 * sc));
  c.height = Math.max(1, Math.round(h0 * sc));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.88);
}

function loadImgFromSrc(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = reject;
    im.src = src;
  });
}

export function buildCards(scene, textures, disablePersist = false) {
  const cards = []; const pickables = [];
  const geo = new THREE.PlaneGeometry(1, 1.35);
  const edgeGeo = new THREE.PlaneGeometry(1.13, 1.48);
  const rnd = mulberry32(555);

  // Shared 3D Baroque dark-gold brass frame + embossed 8-pointed snowflake backplate (+1 draw call for all cards)
  const { colorTex: backplateTexture, bumpTex: backplateBump } = buildBaroqueBackplateTextures();
  const cardBackingGeo = buildBaroqueCardCasingGeometry();
  const cardBackingMat = standardCardMat({
    color: 0xffffff,
    map: backplateTexture,
    bumpMap: backplateBump,
    bumpScale: 0.022,
    metalness: 0.72,
    roughness: 0.28,
    envMapIntensity: 2.0,
    emissive: new THREE.Color(0x6e5220),
    emissiveMap: backplateTexture,
    emissiveIntensity: 0.36,
  });
  const cardBackingMesh = new THREE.InstancedMesh(cardBackingGeo, cardBackingMat, MAX_CARDS);
  cardBackingMesh.name = 'PhotoCardBaroqueBackplates';
  cardBackingMesh.count = 0;
  cardBackingMesh.visible = false;
  cardBackingMesh.frustumCulled = false;
  scene.add(cardBackingMesh);

  // Shared top deep wine-red velvet ribbon hanging loop + mini bow (+1 draw call for all cards)
  const cardRibbonGeo = buildVelvetRibbonLoopGeometry();
  const cardRibbonMat = velvetCardMat({
    color: 0x6e0c1d,
    roughness: 0.76,
    metalness: 0.04,
    envMapIntensity: 1.05,
    emissive: new THREE.Color(0x28040b),
    emissiveIntensity: 0.28,
  }, 0xd63a52);
  const cardRibbonMesh = new THREE.InstancedMesh(cardRibbonGeo, cardRibbonMat, MAX_CARDS);
  cardRibbonMesh.name = 'PhotoCardVelvetLoops';
  cardRibbonMesh.count = 0;
  cardRibbonMesh.visible = false;
  cardRibbonMesh.frustumCulled = false;
  scene.add(cardRibbonMesh);

  function defaultFrontCanvas(i) {
    return i < 6 ? drawIllustratedCard(textures.cardImgs[i], CARD_CAPTIONS[i]) : drawClassicFront(i);
  }

  function makeCard(i, frontCanvas) {
    const defaultBlessing = BLESSINGS[i % BLESSINGS.length];
    const front = new THREE.CanvasTexture(frontCanvas); front.colorSpace = THREE.SRGBColorSpace; front.anisotropy = 8;
    const back = new THREE.CanvasTexture(drawBack(defaultBlessing, DEFAULT_SIG)); back.colorSpace = THREE.SRGBColorSpace; back.anisotropy = 8;
    const g = new THREE.Group();
    const fm = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: front, transparent: true })); fm.position.z = 0.0205;
    const bm = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: back, transparent: true, opacity: 0.0 }));
    bm.rotation.y = Math.PI; bm.position.z = -0.0205; bm.scale.set(0.968, 0.968, 1); bm.visible = false;
    const edge = new THREE.Mesh(edgeGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, 0.85, 0.42), transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false }));
    edge.position.z = 0; edge.visible = false; g.add(edge); g.add(fm); g.add(bm);
    g.visible = false; scene.add(g);
    const y = 1.9 + ((i * 0.618) % 1) * 7.6; const a = i * GOLDEN * 1.7 + 0.9;
    const r = Math.max(treeRadius(y) * 0.98 + 0.16, boughRadius(y, a) * 1.02 + 0.16);
    const card = {
      i, g, fm, bm, edge, front,
      slot: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r),
      slotYaw: Math.atan2(Math.cos(a), Math.sin(a)),
      seed: rnd(), flipped: false, flip: 0, hover: 0, scale: 0,
      pos: new THREE.Vector3(), quat: new THREE.Quaternion(), init: false,
      blessing: defaultBlessing,
      signature: DEFAULT_SIG,
      photoDataUrl: null,
      photoCaption: '',
    };
    [fm, bm].forEach((m) => { m.userData.card = card; pickables.push(m); });
    cards.push(card); return card;
  }

  for (let i = 0; i < 10; i++) makeCard(i, defaultFrontCanvas(i));

  function persistCard(card) {
    if (disablePersist) return;
    dbSaveCard({
      i: card.i,
      blessing: card.blessing,
      signature: card.signature,
      photoDataUrl: card.photoDataUrl,
      photoCaption: card.photoCaption,
    });
  }

  function setBlessing(card, text, signature = card.signature, save = true) {
    card.blessing = text;
    card.signature = signature;
    card.bm.material.map.image = drawBack(card.blessing, card.signature);
    card.bm.material.map.needsUpdate = true;
    if (save) persistCard(card);
  }

  function setAllSignatures(signature) {
    cards.forEach((c) => setBlessing(c, c.blessing, signature, true));
  }

  function setCardPhoto(card, img, caption = card.photoCaption, save = true) {
    card.photoCaption = caption || '';
    card.photoDataUrl = save ? imageToCompressedDataUrl(img) : card.photoDataUrl;
    card.front.image = drawPhoto(img, card.i, card.photoCaption);
    card.front.needsUpdate = true;
    if (save) persistCard(card);
  }

  function resetCard(card) {
    card.blessing = BLESSINGS[card.i % BLESSINGS.length];
    card.signature = DEFAULT_SIG;
    card.photoDataUrl = null;
    card.photoCaption = '';
    card.front.image = defaultFrontCanvas(card.i);
    card.front.needsUpdate = true;
    card.bm.material.map.image = drawBack(card.blessing, card.signature);
    card.bm.material.map.needsUpdate = true;
    if (!disablePersist) dbDeleteCard(card.i);
  }

  function resetAllCards() {
    cards.forEach((c) => resetCard(c));
    if (!disablePersist) dbClearCards();
  }

  // Refresh the 6 illustrated cards once textures decode, then hydrate any user-saved edits from IndexedDB
  textures.ready.then(async () => {
    for (let i = 0; i < 6; i++) {
      if (!cards[i].photoDataUrl) {
        cards[i].front.image = drawIllustratedCard(textures.cardImgs[i], CARD_CAPTIONS[i]);
        cards[i].front.needsUpdate = true;
      }
    }
    if (disablePersist) return;
    const saved = await dbLoadCards();
    for (const rec of saved) {
      while (rec.i >= cards.length && cards.length < 24) makeCard(cards.length, defaultFrontCanvas(cards.length));
      const card = cards[rec.i];
      if (!card) continue;
      if (typeof rec.blessing === 'string') {
        setBlessing(card, rec.blessing, typeof rec.signature === 'string' ? rec.signature : DEFAULT_SIG, false);
      }
      if (rec.photoDataUrl) {
        card.photoDataUrl = rec.photoDataUrl;
        card.photoCaption = rec.photoCaption || '';
        loadImgFromSrc(rec.photoDataUrl).then((im) => setCardPhoto(card, im, card.photoCaption, false)).catch(() => {});
      }
    }
  });

  let photoCount = 0;
  function addPhotos(images) {
    const order = [7, 6, 8, 9, 0, 1, 2, 3, 4, 5];
    images.forEach((img) => {
      const idx = photoCount < order.length ? order[photoCount] : null;
      if (idx !== null && idx < cards.length) {
        setCardPhoto(cards[idx], img, '', true);
      } else if (cards.length < 24) {
        const c = makeCard(cards.length, drawPhoto(img, cards.length, ''));
        c.photoDataUrl = imageToCompressedDataUrl(img);
        persistCard(c);
      }
      photoCount++;
    });
  }

  const tgtP = new THREE.Vector3(), tgtQ = new THREE.Quaternion(), e = new THREE.Euler(), H3 = [0, 0, 0], fwd = new THREE.Vector3(), flipQ = new THREE.Quaternion();
  const yAxis = new THREE.Vector3(0, 1, 0), tmpHeartOff = new THREE.Vector3(), instMat = new THREE.Matrix4(), instScale = new THREE.Vector3();
  function update(t, dt, S, camera, focused) {
    const appear = smooth(I.full - 0.4, I.full + 0.8, S.intro);
    const n = cards.length;
    let backIdx = 0;
    let ribbonIdx = 0;
    cards.forEach((c, k) => {
      let sc;
      if (focused === c) {
        camera.getWorldDirection(fwd);
        tgtP.copy(camera.position).addScaledVector(fwd, 4.0);
        tgtQ.copy(camera.quaternion);
        sc = 2.0 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * 4.0 * 0.72 / 1.35;
      } else if (S.heart > 0.5) {
        heartJS((k + 0.5) / n, 0.1, 0.5, S, H3);
        tmpHeartOff.set(Math.sin(-S.viewRot), 0, Math.cos(-S.viewRot)).multiplyScalar(1.05);
        tgtP.set(H3[0], H3[1], H3[2]).add(tmpHeartOff);
        e.set(0, -S.viewRot, 0); tgtQ.setFromEuler(e); sc = 1.24;
      } else if (S.gal > 0.5) {
        const a = (k / n) * Math.PI * 2 + t * 0.12 + c.seed;
        const r = 9.0 + Math.sin(c.seed * 20) * 1.6;
        tgtP.set(Math.cos(a) * r, 5.6 + Math.sin(a * 2 + c.seed * 9) * 1.9 + (c.seed - 0.5) * 2.2, Math.sin(a) * r);
        tgtQ.copy(camera.quaternion); sc = 1.38;
      } else {
        tgtP.copy(c.slot); tgtP.y += Math.sin(t * 1.3 + c.seed * 9) * 0.025;
        const breezeYaw = Math.sin(t * (0.48 + c.seed * 0.22) + c.seed * 13) * 0.16;
        e.set(0, c.slotYaw + breezeYaw, Math.sin(t * 1.1 + c.seed * 7) * 0.06); tgtQ.setFromEuler(e); sc = 0.64;
      }
      c.flip = damp(c.flip, focused === c && c.flipped ? 1 : 0, 7, dt);
      flipQ.setFromAxisAngle(yAxis, c.flip * Math.PI);
      tgtQ.multiply(flipQ);
      if (!c.init) { c.pos.copy(tgtP); c.quat.copy(tgtQ); c.init = true; }
      const lam = focused === c ? 6 : 3.2;
      c.pos.lerp(tgtP, 1 - Math.exp(-lam * dt)); c.quat.slerp(tgtQ, 1 - Math.exp(-lam * dt));
      c.hover = damp(c.hover, c.hovered ? 1 : 0, 10, dt);
      c.scale = damp(c.scale, sc * appear * (1 + c.hover * 0.22), lam, dt);
      const safeScale = Math.max(0.0001, c.scale);
      c.g.position.copy(c.pos); c.g.quaternion.copy(c.quat); c.g.scale.setScalar(safeScale);
      c.g.visible = c.scale > 0.01;
      const showBlessing = focused === c && c.flip > 0.05;
      c.bm.visible = showBlessing;
      c.bm.material.opacity = showBlessing ? smooth(0.05, 0.28, c.flip) : 0.0;
      const edgeAlpha = c.hover * 0.52 + (focused === c ? 0.24 : 0);
      c.edge.visible = edgeAlpha > 0.01;
      c.edge.material.opacity = edgeAlpha;
      if (c.g.visible && backIdx < MAX_CARDS) {
        instScale.setScalar(safeScale);
        instMat.compose(c.pos, c.quat, instScale);
        cardBackingMesh.setMatrixAt(backIdx++, instMat);
        if (focused !== c && ribbonIdx < MAX_CARDS) {
          cardRibbonMesh.setMatrixAt(ribbonIdx++, instMat);
        }
      }
    });
    cardBackingMesh.count = backIdx;
    cardBackingMesh.visible = backIdx > 0;
    cardBackingMesh.instanceMatrix.needsUpdate = true;
    cardRibbonMesh.count = ribbonIdx;
    cardRibbonMesh.visible = ribbonIdx > 0;
    cardRibbonMesh.instanceMatrix.needsUpdate = true;
  }
  return {
    cards, pickables, update, addPhotos, setBlessing, setAllSignatures, setCardPhoto, resetCard, resetAllCards,
    backplateMesh: cardBackingMesh, ribbonMesh: cardRibbonMesh, backplateTexture,
  };
}
