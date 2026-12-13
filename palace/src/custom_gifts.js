// Custom Santa Airdrop Gift Manager:
// Lets users upload multiple AI-modeled .glb/.gltf 3D models (Tripo3D, Meshy, Rodin, Hunyuan3D, Blender)
// or .png/.jpg/.webp images so every Santa drop cycles through their custom gifts rising out of the velvet box!
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createCrystalRose } from './crystal_rose.js';

const DB_NAME = 'xmas-village-custom-gifts-v1';
const STORE = 'gifts';

function openDB() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') { resolve(null); return; }
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function dbGetAll() {
  const db = await openDB();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => a.createdAt - b.createdAt));
      req.onerror = () => resolve([]);
    } catch { resolve([]); }
  });
}

async function dbPut(item) {
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch { resolve(); }
  });
}

async function dbDelete(id) {
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch { resolve(); }
  });
}

async function dbClear() {
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch { resolve(); }
  });
}

export function createCustomGiftStore(onChange) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  let items = [];
  let cursor = 0;
  let includeDefaultRose = false;

  const notify = () => { if (onChange) onChange(getState()); };

  function getState() {
    return {
      items: items.map(({ id, name, kind, size }) => ({ id, name, kind, size })),
      includeDefaultRose,
      cursor,
    };
  }

  // Hydrate persisted custom gifts asynchronously (never blocks WebGL boot)
  dbGetAll().then((saved) => {
    if (saved.length) {
      items = saved;
      notify();
    }
  });

  async function addFiles(fileList) {
    const added = [];
    for (const file of [...fileList]) {
      const lower = (file.name || '').toLowerCase();
      const isGlb = lower.endsWith('.glb') || lower.endsWith('.gltf');
      const isImg = file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(lower);
      if (!isGlb && !isImg) continue;
      const buffer = await file.arrayBuffer();
      const item = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        kind: isGlb ? 'glb' : 'image',
        mime: file.type || (isGlb ? 'model/gltf-binary' : 'image/png'),
        size: buffer.byteLength,
        buffer,
        createdAt: Date.now() + added.length,
      };
      // Quick validation for GLB before saving so broken files report cleanly
      if (isGlb) {
        await new Promise((resolve, reject) => {
          loader.parse(buffer.slice(0), '', () => resolve(), (err) => reject(err || new Error('GLB 解析失败')));
        });
      }
      items.push(item);
      await dbPut(item);
      added.push(item);
    }
    if (added.length) notify();
    return added;
  }

  async function remove(id) {
    items = items.filter((it) => it.id !== id);
    if (cursor >= items.length) cursor = 0;
    await dbDelete(id);
    notify();
  }

  async function clearAll() {
    items = [];
    cursor = 0;
    await dbClear();
    notify();
  }

  function setIncludeDefaultRose(val) {
    includeDefaultRose = !!val;
    notify();
  }

  function pickNext(specificId = null) {
    if (specificId === '__rose__') return { id: '__rose__', kind: 'rose', name: '香槟水晶永生玫瑰' };
    if (specificId) {
      const found = items.find((it) => it.id === specificId);
      if (found) return found;
    }
    const pool = [...items];
    if (includeDefaultRose || pool.length === 0) {
      pool.push({ id: '__rose__', kind: 'rose', name: '香槟水晶永生玫瑰' });
    }
    const chosen = pool[cursor % pool.length];
    cursor = (cursor + 1) % pool.length;
    return chosen;
  }

  function instantiate(spec) {
    if (!spec || spec.kind === 'rose') {
      const rose = createCrystalRose();
      return Promise.resolve({
        g: rose.g,
        isRose: true,
        label: '香槟水晶永生玫瑰',
        update: (age, dt) => rose.update(age, dt),
      });
    }

    if (spec.kind === 'glb') {
      return new Promise((resolve, reject) => {
        loader.parse(spec.buffer.slice(0), '', (gltf) => {
          const g = new THREE.Group();
          const model = gltf.scene;
          model.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const maxDim = Math.max(size.x, size.y, size.z, 1e-4);
          const normScale = 1.18 / maxDim;
          model.scale.setScalar(normScale);
          // Center horizontally and rest cleanly right above the velvet cushion
          model.position.set(-center.x * normScale, -box.min.y * normScale - 0.48, -center.z * normScale);
          model.traverse((obj) => {
            if (!obj.isMesh || !obj.material) return;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of mats) {
              if ('envMapIntensity' in mat) mat.envMapIntensity = Math.max(mat.envMapIntensity || 1.0, 1.6);
              if (mat.isMeshStandardMaterial) {
                mat.needsUpdate = true;
              }
            }
          });
          g.add(model);
          // Balanced soft gallery spotlight so custom AI 3D models gleam cleanly at night
          const key = new THREE.PointLight(0xfff1e2, 2.2, 5.2, 2);
          key.position.set(0.35, 0.75, 0.95);
          g.add(key);

          let mixer = null;
          if (gltf.animations && gltf.animations.length > 0) {
            mixer = new THREE.AnimationMixer(model);
            mixer.clipAction(gltf.animations[0]).play();
          }
          resolve({
            g,
            isRose: false,
            label: spec.name.replace(/\.(glb|gltf)$/i, ''),
            update: (_age, dt) => { if (mixer && dt > 0) mixer.update(dt); },
          });
        }, (err) => reject(err || new Error('GLB 加载失败')));
      });
    }

    // Image gift -> floating luxury framed crystal keepsake card / transparent standee
    return new Promise((resolve) => {
      const blob = new Blob([spec.buffer], { type: spec.mime || 'image/png' });
      const url = URL.createObjectURL(blob);
      const im = new Image();
      im.onload = () => {
        const tex = new THREE.Texture(im);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        const aspect = clampAspect(im.naturalWidth / Math.max(1, im.naturalHeight));
        const h = 1.06;
        const w = h * aspect;
        const g = new THREE.Group();
        const planeGeo = new THREE.PlaneGeometry(w, h);
        const frontMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide });
        const mesh = new THREE.Mesh(planeGeo, frontMat);
        mesh.position.y = 0.14;
        g.add(mesh);
        // Slim champagne-gold luxury halo frame around the keepsake
        const frameMat = new THREE.MeshStandardMaterial({ color: 0xebd1ba, metalness: 0.95, roughness: 0.13, envMapIntensity: 2.2 });
        const t = 0.022;
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(w + t * 2, t, t), frameMat); topBar.position.set(0, 0.14 + h / 2 + t / 2, 0);
        const botBar = new THREE.Mesh(new THREE.BoxGeometry(w + t * 2, t, t), frameMat); botBar.position.set(0, 0.14 - h / 2 - t / 2, 0);
        const lBar = new THREE.Mesh(new THREE.BoxGeometry(t, h + t * 2, t), frameMat); lBar.position.set(-w / 2 - t / 2, 0.14, 0);
        const rBar = new THREE.Mesh(new THREE.BoxGeometry(t, h + t * 2, t), frameMat); rBar.position.set(w / 2 + t / 2, 0.14, 0);
        g.add(topBar, botBar, lBar, rBar);
        const glow = new THREE.PointLight(0xffdfca, 1.6, 4.5, 2);
        glow.position.set(0, 0.25, 0.65);
        g.add(glow);
        URL.revokeObjectURL(url);
        resolve({
          g,
          isRose: false,
          label: spec.name.replace(/\.\w+$/, ''),
          update: () => {},
        });
      };
      im.onerror = () => {
        URL.revokeObjectURL(url);
        const rose = createCrystalRose();
        resolve({ g: rose.g, isRose: true, label: '香槟水晶永生玫瑰', update: (age, dt) => rose.update(age, dt) });
      };
      im.src = url;
    });
  }

  return { addFiles, remove, clearAll, setIncludeDefaultRose, pickNext, instantiate, getState };
}

function clampAspect(a) { return Math.min(1.45, Math.max(0.65, a)); }
