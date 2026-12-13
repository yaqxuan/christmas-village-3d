import * as THREE from 'three';
import { clamp, smooth, DYNAMIC_CONTACT_LIMIT as LIMIT } from './util.js';

const slots = () => Array.from({ length: LIMIT }, () => new THREE.Vector4());

// XZ in world space. Metadata is (yaw, shape, attenuated strength, feather in metres).
function pack(f, pos, meta) {
  if (!f || f.visible === false) return false;
  const { x, z, rx, rz, yaw = 0, strength = 0.55, softness = 0.35, height = 0 } = f;
  const shape = f.type === 'ellipse' ? 0 : f.type === 'roundedBox' ? 1 : f.type === 'capsule' ? 2 : -1;
  if (shape < 0 || !(rx > 0 && rz > 0) || (shape === 2 && rx < rz) ||
      !Number.isFinite(x + z + rx + rz + yaw + strength + softness + height)) return false;
  const lift = Math.max(0, height);
  const gain = clamp(strength) * Math.exp(-lift / (0.12 + 0.36 * Math.min(rx, rz)));
  if (gain < 1 / 255) return false;
  pos.set(x, z, rx, rz);
  meta.set(yaw, shape, gain, Math.max(0.001, softness) + lift * 0.35);
  return true;
}

// Match the distance functions in ice_surface.js, including the inverse Three.js Y rotation.
function distance(x, z, rx, rz, shape) {
  if (shape === 0) return (Math.sqrt((x / rx) ** 2 + (z / rz) ** 2) - 1) * Math.min(rx, rz);
  const radius = shape === 2 ? rz : Math.min(rx, rz) * 0.22;
  const a = Math.abs(x) - rx + radius, b = Math.abs(z) - rz + radius;
  return Math.sqrt(Math.max(a, 0) ** 2 + Math.max(b, 0) ** 2) + Math.min(Math.max(a, b), 0) - radius;
}

export function createGroundContact(options = {}) {
  const size = options.size ?? 1024;
  const extent = options.extent ?? 58;
  const bounds = new THREE.Vector4(-extent, -extent, extent, extent);
  if (options.bounds) {
    if (options.bounds.isVector4) bounds.copy(options.bounds);
    else bounds.fromArray(options.bounds);
  }
  const dx = (bounds.z - bounds.x) / size, dz = (bounds.w - bounds.y) / size;
  if (!Number.isInteger(size) || size < 1 || !(dx > 0 && dz > 0) || !Number.isFinite(dx + dz))
    throw new RangeError('Invalid ground contact bounds or texture size');
  const data = new Uint8Array(size * size);
  const tex = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  const pos = slots(), meta = slots();
  const uniforms = {
    uContactTex: { value: tex }, uContactBounds: { value: bounds },
    uDynCount: { value: 0 }, uDynPos: { value: pos }, uDynMeta: { value: meta },
  };
  const footprints = [];
  function addStatic(list) {
    for (const f of list) footprints.push(f);
  }
  function bake() {
    data.fill(0);
    const p = new THREE.Vector4(), m = new THREE.Vector4();
    for (const f of footprints) {
      if (!pack(f, p, m)) continue;
      const c = Math.cos(m.x), s = Math.sin(m.x);
      const scale = m.y === 0 ? 1 + m.w / Math.min(p.z, p.w) : 1;
      const ex = (Math.abs(c) * p.z + Math.abs(s) * p.w) * scale + m.w;
      const ez = (Math.abs(s) * p.z + Math.abs(c) * p.w) * scale + m.w;
      const x0 = Math.max(0, Math.floor((p.x - ex - bounds.x) / dx));
      const x1 = Math.min(size, Math.ceil((p.x + ex - bounds.x) / dx));
      const z0 = Math.max(0, Math.floor((p.y - ez - bounds.y) / dz));
      const z1 = Math.min(size, Math.ceil((p.y + ez - bounds.y) / dz));
      for (let j = z0; j < z1; j++) {
        const z = bounds.y + (j + 0.5) * dz - p.y;
        for (let i = x0; i < x1; i++) {
          const x = bounds.x + (i + 0.5) * dx - p.x;
          const d = distance(c * x - s * z, s * x + c * z, p.z, p.w, m.y);
          const ao = m.z * (1 - smooth(-0.5 * m.w, m.w, d));
          const index = j * size + i;
          data[index] = Math.max(data[index], Math.round(255 * ao));
        }
      }
    }
    tex.needsUpdate = true;
  }
  function updateDynamic(list) {
    let n = 0;
    for (let i = 0; i < list.length && n < LIMIT; i++) {
      if (pack(list[i], pos[n], meta[n])) n++;
    }
    uniforms.uDynCount.value = n;
  }
  return { addStatic, bake, updateDynamic, uniforms, dispose() { tex.dispose(); footprints.length = 0; } };
}
