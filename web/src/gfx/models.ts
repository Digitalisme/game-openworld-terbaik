import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

export async function loadGlb(data: ArrayBuffer): Promise<GLTF> {
  return loader.parseAsync(data, '');
}

/** Atribut terkuantisasi menjadi float biasa supaya bisa dipanggang ke transformasi simpul. */
function plain(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): THREE.BufferAttribute {
  const n = a.itemSize;
  const o = new Float32Array(a.count * n);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) o[i * n + k] = a.getComponent(i, k);
  return new THREE.BufferAttribute(o, n);
}

/** Ambil geometri statis menurut nama simpul, sudah dalam ruang model. */
export function geometries(g: GLTF): Map<string, THREE.BufferGeometry> {
  const out = new Map<string, THREE.BufferGeometry>();
  g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const src = m.geometry;
    const geo = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(src.attributes)) geo.setAttribute(k, plain(a as THREE.BufferAttribute));
    geo.setIndex(src.index);
    geo.applyMatrix4(m.matrixWorld);
    // Normal cukup 8 bit, hemat memori GPU.
    const nm = geo.attributes.normal;
    if (nm) {
      const b = new Int8Array(nm.count * 4);
      for (let i = 0; i < nm.count; i++) {
        b[i * 4] = nm.getX(i) * 127;
        b[i * 4 + 1] = nm.getY(i) * 127;
        b[i * 4 + 2] = nm.getZ(i) * 127;
      }
      geo.setAttribute('normal', new THREE.BufferAttribute(b, 4, true));
    }
    const c = geo.attributes.color;
    if (c) {
      const b = new Uint8Array(c.count * 4);
      for (let i = 0; i < c.count; i++) for (let k = 0; k < 4; k++) b[i * 4 + k] = Math.round(Math.min(1, Math.max(0, k < 3 ? Math.sqrt(c.getComponent(i, k)) : c.itemSize > 3 ? c.getW(i) : 1)) * 255);
      geo.setAttribute('color', new THREE.BufferAttribute(b, 4, true));
    }
    out.set(m.name || o.parent?.name || 'mesh', geo);
  });
  return out;
}
