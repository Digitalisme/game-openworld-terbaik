import * as THREE from 'three';
import { Core, type Layout } from './core';
import { DEFS, U, frustumPlanes } from './gfx/common';
import { Flora } from './gfx/flora';
import { Grass } from './gfx/grass';
import { geometries, loadGlb } from './gfx/models';
import { Post } from './gfx/post';
import { Shadows } from './gfx/shadow';
import { Sky, setSky } from './gfx/sky';
import { Terrain } from './gfx/terrain';
import { Water } from './gfx/water';
import { QUALITY } from './quality';

async function tex(url: string, srgb = false, repeat = true): Promise<THREE.Texture> {
  const t = await new THREE.TextureLoader().loadAsync(url);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.flipY = false;
  return t;
}
async function atlas(url: string, layers: number): Promise<THREE.DataArrayTexture> {
  const bmp = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const n = bmp.width;
  const cv = new OffscreenCanvas(n, n * layers);
  const cx = cv.getContext('2d', { willReadFrequently: true })!;
  cx.drawImage(bmp, 0, 0);
  const d = cx.getImageData(0, 0, n, n * layers).data;
  const t = new THREE.DataArrayTexture(new Uint8Array(d.buffer), n, n, layers);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

async function boot() {
  const q = QUALITY[new URLSearchParams(location.search).get('q') ?? 'tinggi'];
  DEFS.CASCADES = q.cascades.length;
  DEFS.PCF = q.pcf;
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  r.info.autoReset = false;
  const [wasm, world, layout] = await Promise.all([fetch('./nusa_core.wasm').then((x) => x.arrayBuffer()), fetch('./world/world.bin').then((x) => x.arrayBuffer()), fetch('./world/layout.json').then((x) => x.json() as Promise<Layout>)]);
  const core = await Core.create(wasm);
  const t0 = performance.now();
  core.loadWorld(world, layout);
  const t1 = performance.now();
  const veg = core.buildVeg(layout.clear);
  console.log('world', t1 - t0, 'veg', performance.now() - t1, veg);
  const [noise, clouds, water, detail] = await Promise.all([tex('./tex/noise.png'), tex('./tex/clouds.webp'), tex('./tex/water.webp'), atlas('./tex/detail.webp', 6)]);
  U.tNoise.value = noise;
  U.tClouds.value = clouds;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.15, 9000);
  const terrain = new Terrain(core, q.grid, q.range, detail, water);
  const sky = new Sky();
  const sea = new Water(layout, ...q.sea);
  const grass = q.grass.map((g) => new Grass(...g));
  const sh = new Shadows(q.shadow, q.cascades);
  const leaf = await tex('./tex/leaf.png', false, false);
  leaf.anisotropy = 4;
  const florag = geometries(await loadGlb(await (await fetch('./models/flora.glb')).arrayBuffer()));
  const flora = new Flora(florag, leaf, q.vegDist, q.vegDetail, sh, q.samples > 0);
  scene.add(terrain.mesh, sky.mesh, sea.group, ...grass.map((g) => g.mesh), flora.group);
  const post = new Post(q.samples, q.bloom, q.rays, q.sharpen);
  const W = window as unknown as Record<string, unknown>;
  W.shot = (x: number, y: number, z: number, tx: number, ty: number, tz: number, hour: number, w: number, h: number, storm = 0, time = 10) => {
    r.setPixelRatio(1);
    r.setSize(w, h, false);
    post.resize(w, h);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    const gy = Math.max(core.height(x, z), core.water(x, z));
    cam.position.set(x, y + gy, z);
    cam.lookAt(tx, ty, tz);
    cam.updateMatrixWorld();
    U.uTime.value = time;
    U.uPlayer.value.set(x, gy, z);
    U.uCloud.value.set(0.52 + storm * 0.5, 0.1, 0.2, 1);
    setSky(sky, hour, storm, 0);
    const pl = frustumPlanes(cam);
    terrain.update(core, cam, pl, false);
    sea.update(cam);
    flora.update(core, cam, pl);
    grass.forEach((g) => g.update(x, z));
    sh.render(r, scene, U.uPlayer.value, cam.getWorldDirection(new THREE.Vector3()).setY(0).normalize());
    r.info.reset();
    r.setRenderTarget(post.scene);
    r.clear();
    r.render(scene, cam);
    const info = { tris: r.info.render.triangles, calls: r.info.render.calls, nodes: terrain.tris, veg: flora.count };
    post.render(r, cam);
    return info;
  };
  W.ready = true;
}
boot().catch((e) => {
  console.error(e);
  (window as unknown as Record<string, unknown>).failed = String(e?.stack ?? e);
});
