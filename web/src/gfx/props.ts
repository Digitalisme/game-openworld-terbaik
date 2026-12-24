import * as THREE from 'three';
import type { Core, Layout } from '../core';
import { U } from './common';
import { makeMaterial } from './material';
import type { Shadows } from './shadow';

interface Slot {
  name: string;
  geo: THREE.InstancedBufferGeometry;
  mesh: THREE.Mesh;
  all: Float32Array;
  buf: THREE.InstancedInterleavedBuffer;
  radius: number;
  height: number;
  max: number;
  n: number;
}

/** Semua bangunan statis: satu draw call per model, disaring per instans. */
export class Props {
  readonly group = new THREE.Group();
  readonly glow = { value: 0.2 };
  private slots: Slot[] = [];
  /** Posisi titik cahaya hangat (lentera, obor) untuk lampu dinamis. */
  readonly lamps: THREE.Vector4[] = [];

  constructor(geos: Map<string, THREE.BufferGeometry>, l: Layout, core: Core, shapeNames: string[], shadows: Shadows, dist: number) {
    const mat = makeMaterial({ inst: true, moss: true, glow: this.glow });
    const by = new Map<string, number[]>();
    for (const [name, x, y, z, yaw, s] of l.items) {
      if (!by.has(name)) by.set(name, []);
      by.get(name)!.push(x, y, z, yaw, s, 0);
      const k = shapeNames.indexOf(name);
      if (k >= 0) core.x.add_collider(k, x, y, z, yaw, s);
      const at = (dx: number, dy: number, dz: number, r: number) => {
        const c = Math.cos(yaw);
        const n = Math.sin(yaw);
        this.lamps.push(new THREE.Vector4(x + (c * dx + n * dz) * s, y + dy * s, z + (-n * dx + c * dz) * s, r));
      };
      if (name === 'obor') at(0, 2.35, 0, 9);
      if (name === 'tiang_lentera') at(0.66, 2.1, 0, 8);
      if (name === 'api_unggun') at(0, 0.9, 0, 11);
      if (name === 'bale') at(0, 2.8, 0, 11);
      if (name === 'rumah_gadang') at(0, 3.4, 6.6, 11);
      if (name === 'rumah_joglo') at(0, 2.2, 3.6, 8);
      if (name === 'warung') at(0, 2.2, 1.6, 7);
    }
    for (const [name, list] of by) {
      const src = geos.get(name);
      if (!src) {
        console.warn('model hilang:', name);
        continue;
      }
      src.computeBoundingBox();
      const b = src.boundingBox!;
      const size = b.getSize(new THREE.Vector3());
      const geo = new THREE.InstancedBufferGeometry();
      for (const k of ['position', 'normal', 'color']) geo.setAttribute(k, src.attributes[k]);
      geo.setIndex(src.index);
      const all = new Float32Array(list);
      const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(all.length), 6);
      buf.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('iPos', new THREE.InterleavedBufferAttribute(buf, 4, 0));
      geo.setAttribute('iVar', new THREE.InterleavedBufferAttribute(buf, 2, 4));
      const mesh = new THREE.Mesh(geo, mat.main);
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      shadows.add(mesh, mat.depth);
      const radius = Math.hypot(Math.max(Math.abs(b.min.x), b.max.x), Math.max(Math.abs(b.min.z), b.max.z), size.y * 0.5);
      this.slots.push({ name, geo, mesh, all, buf, radius, height: size.y, max: Math.min(2600, (60 + Math.max(size.x, size.y, size.z) * 95) * dist), n: all.length / 6 });
    }
  }

  update(cam: THREE.Vector3, planes: Float32Array): void {
    for (const s of this.slots) {
      const out = s.buf.array as Float32Array;
      let n = 0;
      for (let i = 0; i < s.n; i++) {
        const o = i * 6;
        const x = s.all[o];
        const y = s.all[o + 1] + s.height * 0.5 * s.all[o + 4];
        const z = s.all[o + 2];
        const r = s.radius * s.all[o + 4];
        const d = Math.hypot(x - cam.x, y - cam.y, z - cam.z) - r;
        if (d > s.max) continue;
        if (d > 45) {
          let ok = true;
          for (let p = 0; p < 24 && ok; p += 4) ok = planes[p] * x + planes[p + 1] * y + planes[p + 2] * z + planes[p + 3] > -r;
          if (!ok) continue;
        }
        for (let k = 0; k < 6; k++) out[n * 6 + k] = s.all[o + k];
        n++;
      }
      s.mesh.visible = n > 0;
      s.geo.instanceCount = n;
      s.buf.needsUpdate = n > 0;
    }
    this.glow.value = 0.12 + 0.88 * U.uNight.value;
  }
}
