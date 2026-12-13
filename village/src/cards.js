// Greeting cards / photo cards: 6 GPT-painted fairytale Christmas illustrations + 4 classic / photo-upload
// cards. Hang directly on the tree (clickable!), float in star-sea, arrange into a 3D heart wall,
// zoom & flip, and persist custom photos, multi-line blessings & signatures in IndexedDB!
import * as THREE from 'three';
import { GOLDEN, mulberry32, treeRadius, smooth, damp, I } from './util.js';
import { heartJS } from './deco.js';

const W = 600, Hc = 810;
const DEFAULT_SIG = '— christmas.js';
const CARD_DB = 'xmas-village-cards-v1';
const CARD_STORE = 'cards';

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
  const rnd = mulberry32(555);

  function defaultFrontCanvas(i) {
    return i < 6 ? drawIllustratedCard(textures.cardImgs[i], CARD_CAPTIONS[i]) : drawClassicFront(i);
  }

  function makeCard(i, frontCanvas) {
    const defaultBlessing = BLESSINGS[i % BLESSINGS.length];
    const front = new THREE.CanvasTexture(frontCanvas); front.colorSpace = THREE.SRGBColorSpace; front.anisotropy = 8;
    const back = new THREE.CanvasTexture(drawBack(defaultBlessing, DEFAULT_SIG)); back.colorSpace = THREE.SRGBColorSpace; back.anisotropy = 8;
    const g = new THREE.Group();
    const fm = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: front, transparent: true })); fm.position.z = 0.004;
    const bm = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: back, transparent: true })); bm.rotation.y = Math.PI; bm.position.z = -0.004;
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 1.41), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, 0.85, 0.42), transparent: true, opacity: 0.0, side: THREE.DoubleSide }));
    edge.position.z = 0; g.add(edge); g.add(fm); g.add(bm);
    g.visible = false; scene.add(g);
    const y = 1.9 + ((i * 0.618) % 1) * 7.6; const a = i * GOLDEN * 1.7 + 0.9; const r = treeRadius(y) * 0.98 + 0.16;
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
  function update(t, dt, S, camera, focused) {
    const appear = smooth(I.full - 0.4, I.full + 0.8, S.intro);
    const n = cards.length;
    cards.forEach((c, k) => {
      let sc;
      if (focused === c) {
        camera.getWorldDirection(fwd);
        tgtP.copy(camera.position).addScaledVector(fwd, 4.0);
        tgtQ.copy(camera.quaternion);
        sc = 2.0 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * 4.0 * 0.72 / 1.35;
      } else if (S.heart > 0.5) {
        heartJS((k + 0.5) / n, 0.1, 0.5, S, H3);
        tgtP.set(H3[0], H3[1], H3[2]); tgtP.add(new THREE.Vector3(Math.sin(-S.viewRot), 0, Math.cos(-S.viewRot)).multiplyScalar(1.05));
        e.set(0, -S.viewRot, 0); tgtQ.setFromEuler(e); sc = 1.24;
      } else if (S.gal > 0.5) {
        const a = (k / n) * Math.PI * 2 + t * 0.12 + c.seed;
        const r = 9.0 + Math.sin(c.seed * 20) * 1.6;
        tgtP.set(Math.cos(a) * r, 5.6 + Math.sin(a * 2 + c.seed * 9) * 1.9 + (c.seed - 0.5) * 2.2, Math.sin(a) * r);
        tgtQ.copy(camera.quaternion); sc = 1.38;
      } else {
        tgtP.copy(c.slot); tgtP.y += Math.sin(t * 1.3 + c.seed * 9) * 0.025;
        e.set(0, c.slotYaw, Math.sin(t * 1.1 + c.seed * 7) * 0.06); tgtQ.setFromEuler(e); sc = 0.64;
      }
      c.flip = damp(c.flip, focused === c && c.flipped ? 1 : 0, 7, dt);
      flipQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.flip * Math.PI);
      tgtQ.multiply(flipQ);
      if (!c.init) { c.pos.copy(tgtP); c.quat.copy(tgtQ); c.init = true; }
      const lam = focused === c ? 6 : 3.2;
      c.pos.lerp(tgtP, 1 - Math.exp(-lam * dt)); c.quat.slerp(tgtQ, 1 - Math.exp(-lam * dt));
      c.hover = damp(c.hover, c.hovered ? 1 : 0, 10, dt);
      c.scale = damp(c.scale, sc * appear * (1 + c.hover * 0.22), lam, dt);
      c.g.position.copy(c.pos); c.g.quaternion.copy(c.quat); c.g.scale.setScalar(Math.max(0.0001, c.scale));
      c.g.visible = c.scale > 0.01;
      c.edge.material.opacity = 0.28 + c.hover * 0.68 + (focused === c ? 0.3 : 0);
    });
  }
  return { cards, pickables, update, addPhotos, setBlessing, setAllSignatures, setCardPhoto, resetCard, resetAllCards };
}
