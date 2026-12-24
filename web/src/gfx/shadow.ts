import * as THREE from 'three';
import { U } from './common';

export const SHADOW_LAYER = 1;

interface Caster {
  mesh: THREE.Mesh;
  depth: THREE.Material;
  main: THREE.Material | THREE.Material[];
}

/** Dua kaskade bayangan: dekat (tajam) dan jauh (diperbarui bergantian). */
export class Shadows {
  private rt: THREE.WebGLRenderTarget[] = [];
  private cam: THREE.OrthographicCamera[] = [];
  private casters: Caster[] = [];
  private frame = 0;
  /** Kaskade jauh digambar sekali tiap sekian bingkai. */
  every = 3;
  private bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  constructor(
    size: number,
    private half: number[],
  ) {
    half.forEach((h, i) => {
      const d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
      d.compareFunction = THREE.LessEqualCompare;
      d.magFilter = d.minFilter = THREE.LinearFilter;
      const rt = new THREE.WebGLRenderTarget(size, size, { depthTexture: d, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, generateMipmaps: false });
      this.rt.push(rt);
      const c = new THREE.OrthographicCamera(-h, h, h, -h, 1, 520);
      c.layers.set(SHADOW_LAYER);
      this.cam.push(c);
      (i === 0 ? U.tShadow0 : U.tShadow1).value = d;
    });
    if (half.length === 1) U.tShadow1.value = U.tShadow0.value;
  }

  add(mesh: THREE.Mesh, depth: THREE.Material): void {
    mesh.layers.enable(SHADOW_LAYER);
    this.casters.push({ mesh, depth, main: mesh.material });
  }
  remove(mesh: THREE.Mesh): void {
    this.casters = this.casters.filter((c) => c.mesh !== mesh);
  }

  /** Kompilasi material kedalaman semua pelempar bayangan. */
  warm(r: THREE.WebGLRenderer, scene: THREE.Scene): Promise<unknown> {
    for (const c of this.casters) {
      c.main = c.mesh.material;
      c.mesh.material = c.depth;
    }
    const p = r.compileAsync(scene, this.cam[0]);
    for (const c of this.casters) c.mesh.material = c.main;
    return p;
  }

  render(r: THREE.WebGLRenderer, scene: THREE.Scene, focus: THREE.Vector3, forward: THREE.Vector3): void {
    this.frame++;
    for (const c of this.casters) {
      c.main = c.mesh.material;
      c.mesh.material = c.depth;
    }
    const dir = U.uSunDir.value;
    for (let i = 0; i < this.half.length; i++) {
      if (i === 1 && this.frame > 3 && this.frame % this.every !== 0) continue;
      const h = this.half[i];
      const cam = this.cam[i];
      const size = this.rt[i].width;
      cam.position.set(0, 0, 0);
      cam.lookAt(-dir.x, -dir.y, -dir.z);
      cam.updateMatrixWorld();
      // Kunci ke kisi texel supaya bayangan tidak berkedip saat kamera bergerak.
      const f = focus.clone().addScaledVector(forward, h * (i === 0 ? 0.42 : 0.55));
      const inv = cam.matrixWorld.clone().invert();
      const l = f.applyMatrix4(inv);
      const tx = (h * 2) / size;
      l.x = Math.round(l.x / tx) * tx;
      l.y = Math.round(l.y / tx) * tx;
      l.z += 260;
      cam.position.copy(l.applyMatrix4(cam.matrixWorld));
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      r.setRenderTarget(this.rt[i]);
      r.clear(true, true, false);
      r.render(scene, cam);
      const m = (i === 0 ? U.uShadowM0 : U.uShadowM1).value;
      m.multiplyMatrices(this.bias, cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    }
    for (const c of this.casters) c.mesh.material = c.main;
    r.setRenderTarget(null);
  }
}
