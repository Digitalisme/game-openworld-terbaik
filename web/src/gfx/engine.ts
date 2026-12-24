import * as THREE from 'three';
import { Core, type Layout } from '../core';
import type { Quality } from '../quality';
import { ClipBank, makeTemplate, type Template } from './actor';
import { DEFS, U, frustumPlanes } from './common';
import { Flora } from './flora';
import { Beam, Flashes, Flock, Particles, Plume, Rain, KiteSky } from './fx';
import { Grass } from './grass';
import { bahanTex, makeMaterial } from './material';
import { geometries, loadGlb } from './models';
import { Post } from './post';
import { Props } from './props';
import { Shadows } from './shadow';
import { Sky, setSky } from './sky';
import { Terrain } from './terrain';
import { Water } from './water';

/** Berkas yang dimuat beserta ukuran kira-kira (KB) untuk bilah kemajuan. */
const FILES: [string, number][] = [
  ['nusa_core.wasm', 230], ['world/world.bin', 2950], ['world/layout.json', 34], ['world/map.webp', 165],
  ['tex/noise.png', 103], ['tex/clouds.webp', 54], ['tex/water.webp', 65], ['tex/detail.webp', 480], ['tex/bahan.webp', 242], ['tex/leaf.png', 870],
  ['models/flora.glb', 541], ['models/items.glb', 191], ['models/props_0.glb', 175], ['models/props_1.glb', 303], ['models/props_2.glb', 816], ['models/props_3.glb', 167], ['models/colliders.bin', 162], ['models/colliders.json', 1],
  ...(['raka', 'sekar', 'kakek', 'ibu', 'petani', 'nelayan', 'gadis', 'bocah', 'topeng', 'api', 'buto', 'kala', 'kuda', 'kambing', 'kerbau', 'rusa', 'monyet', 'komodo', 'ayam', 'penyu', 'garuda'] as const).map((n) => [`models/${n}.glb`, n === 'raka' ? 730 : n === 'kala' ? 338 : 150] as [string, number]),
];
const HUMAN = new Set(['raka', 'sekar', 'kakek', 'ibu', 'petani', 'nelayan', 'gadis', 'bocah', 'topeng', 'api', 'buto', 'kala']);

/**
 * Peta berkas biner ke paket JSON base64. Hanya diisi oleh build khusus untuk
 * hosting yang tidak melayani .glb, .bin, dan .wasm (lihat tools/pack_artifact.mjs).
 */
const paket = (window as unknown as { __PAKET__?: Record<string, string> }).__PAKET__ ?? {};
const packs = new Map<string, Promise<Record<string, string>>>();

async function ambil(url: string): Promise<Response> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r;
}
async function berkas(name: string): Promise<ArrayBuffer> {
  const p = paket[name];
  if (!p) return (await ambil(`./${name}`)).arrayBuffer();
  if (!packs.has(p)) packs.set(p, ambil(`./${p}`).then((r) => r.json()));
  let b64: string;
  try {
    b64 = (await packs.get(p)!)[name];
  } catch (e) {
    packs.delete(p);
    throw e;
  }
  const native = (Uint8Array as unknown as { fromBase64?: (s: string) => Uint8Array<ArrayBuffer> }).fromBase64;
  if (native) return native.call(Uint8Array, b64).buffer;
  const s = atob(b64);
  const o = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i);
  return o.buffer;
}

async function bitmap(b: Blob): Promise<ImageBitmap> {
  return createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}

export class Engine {
  readonly r: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(55, 1, 0.15, 9500);
  core!: Core;
  layout!: Layout;
  readonly tpl = new Map<string, Template>();
  items!: Map<string, THREE.BufferGeometry>;
  shapes: string[] = [];
  mapImg = new Image();
  terrain!: Terrain;
  sky!: Sky;
  sea!: Water;
  grass: Grass[] = [];
  flora!: Flora;
  props!: Props;
  sh!: Shadows;
  post!: Post;
  parts!: Particles;
  rain!: Rain;
  kites!: KiteSky;
  plume!: Plume;
  flash = new Flashes();
  birds!: Flock;
  fish!: Flock;
  butterflies!: Flock;
  /** Faktor resolusi adaptif. */
  scale = 1;
  userScale = 1;
  lamps: { p: THREE.Vector3; r: number; c: THREE.Color; k: number }[] = [];
  private slow = 0;
  private acc = 0;
  private n = 0;
  fpsNow = 60;
  under = 0;
  private frame = 0;

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly q: Quality,
  ) {
    DEFS.CASCADES = q.cascades.length;
    DEFS.PCF = q.pcf;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    this.r.info.autoReset = false;
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.r.sortObjects = true;
  }

  async load(progress: (k: number, msg: string) => void): Promise<void> {
    const total = FILES.reduce((a, f) => a + f[1], 0);
    let got = 0;
    const data = new Map<string, ArrayBuffer>();
    let i = 0;
    const one = async (): Promise<void> => {
      while (i < FILES.length) {
        const [name, kb] = FILES[i++];
        let buf: ArrayBuffer | null = null;
        for (let t = 0; t < 3 && !buf; t++) {
          try {
            buf = await berkas(name);
          } catch (e) {
            if (t === 2) throw new Error(`Berkas ${name} gagal diunduh (${(e as Error).message}).`);
            await new Promise((r) => setTimeout(r, 600 * (t + 1)));
          }
        }
        data.set(name, buf!);
        got += kb;
        progress((got / total) * 0.72, 'Mengunduh kepulauan');
      }
    };
    await Promise.all(Array.from({ length: 6 }, one));
    const breathe = () => new Promise((r) => setTimeout(r, 0));
    const json = <T>(n: string) => JSON.parse(new TextDecoder().decode(data.get(n)!)) as T;
    const blob = (n: string, t: string) => new Blob([data.get(n)!], { type: t });

    progress(0.74, 'Memahat gunung dan pantai');
    await breathe();
    this.layout = json<Layout>('world/layout.json');
    this.core = await Core.create(data.get('nusa_core.wasm')!);
    this.core.loadWorld(data.get('world/world.bin')!, this.layout);
    await breathe();
    progress(0.8, 'Menanam hutan');
    this.core.buildVeg(this.layout.clear);
    this.core.loadShapes(new Float32Array(data.get('models/colliders.bin')!));
    this.shapes = json<string[]>('models/colliders.json');
    await breathe();

    const tex = async (n: string, t: string, repeat = true) => {
      const x = new THREE.Texture(await bitmap(blob(n, t)));
      x.colorSpace = THREE.NoColorSpace;
      if (repeat) x.wrapS = x.wrapT = THREE.RepeatWrapping;
      x.minFilter = THREE.LinearMipmapLinearFilter;
      x.anisotropy = 4;
      x.flipY = false;
      x.premultiplyAlpha = false;
      x.needsUpdate = true;
      return x;
    };
    const atlas = async (n: string, layers: number) => {
      const b = await bitmap(blob(n, 'image/webp'));
      const w = b.width;
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = w * layers;
      const cx = cv.getContext('2d', { willReadFrequently: true })!;
      cx.drawImage(b, 0, 0);
      const px = cx.getImageData(0, 0, w, w * layers).data;
      const t = new THREE.DataArrayTexture(new Uint8Array(px.buffer), w, w, layers);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
      t.anisotropy = 4;
      t.needsUpdate = true;
      return t;
    };
    const [noise, clouds, water, leaf, detail, bahan] = await Promise.all([tex('tex/noise.png', 'image/png'), tex('tex/clouds.webp', 'image/webp'), tex('tex/water.webp', 'image/webp'), tex('tex/leaf.png', 'image/png', false), atlas('tex/detail.webp', 6), atlas('tex/bahan.webp', 6)]);
    U.tNoise.value = noise;
    U.tClouds.value = clouds;
    bahanTex.value = bahan;
    this.mapImg.src = URL.createObjectURL(blob('world/map.webp', 'image/webp'));
    progress(0.86, 'Mendirikan kampung');
    await breathe();

    const q = this.q;
    this.sh = new Shadows(q.shadow, q.cascades);
    this.terrain = new Terrain(this.core, q.grid, q.range, detail, water);
    this.sky = new Sky();
    this.sea = new Water(this.layout, ...q.sea);
    this.grass = q.grass.map((g) => new Grass(...g));
    const propGeo = new Map<string, THREE.BufferGeometry>();
    for (const k of [0, 1, 2, 3]) for (const [n, g] of geometries(await loadGlb(data.get(`models/props_${k}.glb`)!))) propGeo.set(n, g);
    this.items = geometries(await loadGlb(data.get('models/items.glb')!));
    this.flora = new Flora(geometries(await loadGlb(data.get('models/flora.glb')!)), leaf, q.vegDist, q.vegDetail, this.sh, q.samples > 0);
    this.props = new Props(propGeo, this.layout, this.core, this.shapes, this.sh, q.vegDist);
    progress(0.92, 'Membangunkan warga');
    await breathe();
    const raka = await loadGlb(data.get('models/raka.glb')!);
    const bank = new ClipBank(raka);
    for (const [n] of FILES) {
      const m = /^models\/([a-z]+)\.glb$/.exec(n);
      if (!m || m[1] === 'flora' || m[1] === 'items') continue;
      const g = m[1] === 'raka' ? raka : await loadGlb(data.get(n)!);
      this.tpl.set(m[1], makeTemplate(g, HUMAN.has(m[1]) ? bank : null, { texK: m[1] === 'kala' || m[1] === 'garuda' ? 1 : 4, rim: 1 }));
    }
    const low = q.vegDist < 0.5;
    this.parts = new Particles(low ? 0.5 : 1);
    this.rain = new Rain(low ? 1100 : 3600);
    const [kx, kz] = this.layout.village;
    this.kites = new KiteSky(kx, 0, kz, low ? 110 : 170);
    this.plume = new Plume(this.layout.volcano[0], 372, this.layout.volcano[1]);
    const fm = (f: [number, number], c: number) => makeMaterial({ inst: true, flap: f, side: THREE.DoubleSide, tint: new THREE.Color(c), rim: 0.4 }).main;
    this.birds = new Flock(this.items.get('burung')!, fm([8.5, 0.32], 0xffffff), 26);
    this.fish = new Flock(this.items.get('ikan')!, fm([9, 0.02], 0xffb060), low ? 18 : 42);
    this.butterflies = new Flock(this.items.get('kupu')!, fm([16, 0.07], 0xf0b24a), low ? 6 : 14);
    this.scene.add(this.terrain.mesh, this.sky.mesh, this.sea.group, ...this.grass.map((g) => g.mesh), this.flora.group, this.props.group, this.parts.mesh, this.rain.mesh, this.kites.mesh, this.plume.mesh, this.flash.group, this.birds.mesh, this.fish.mesh, this.butterflies.mesh);
    this.beringin(propGeo);
    this.flash.prime();
    const ex = this.r.extensions;
    this.post = new Post(q.samples, q.bloom, q.rays, q.sharpen, ex.has('EXT_color_buffer_float') || ex.has('EXT_color_buffer_half_float'));
    this.resize();
    progress(0.96, 'Menyalakan matahari');
    await breathe();
  }

  /**
   * Kirim semua shader ke pengompilasi sekaligus sebelum bingkai pertama. Peramban mengerjakannya
   * paralel, dan tidak ada sentakan saat hujan, tebasan, atau ikan pertama kali terlihat.
   */
  async warm(): Promise<void> {
    const r = this.r;
    r.setRenderTarget(this.post.scene);
    const jobs = [r.compileAsync(this.scene, this.cam), this.sh.warm(r, this.scene), ...this.post.warm(r)];
    r.setRenderTarget(null);
    await Promise.race([Promise.all(jobs), new Promise((f) => setTimeout(f, 20000))]);
  }

  /** Tajuk beringin raksasa: rumpun trembesi besar di atas batang dari props. */
  private beringin(props: Map<string, THREE.BufferGeometry>): void {
    if (!props.has('beringin')) return;
    for (const [n, x, y, z, yaw, s] of this.layout.items) {
      if (n !== 'beringin') continue;
      for (let i = 0; i < 9; i++) {
        const a = yaw + (i / 8) * Math.PI * 2;
        const r = i === 8 ? 0 : 7.4;
        this.flora.extra(1, x + Math.cos(a) * r * s, y + (i === 8 ? 7.0 : 4.2 + (i % 3) * 0.8) * s, z + Math.sin(a) * r * s, a, 1.28 * s, 0.35);
      }
    }
    this.flora.sealExtra();
  }

  beam(p: THREE.Vector3, c: THREE.Color): Beam {
    const b = new Beam(p, c);
    this.scene.add(b.mesh);
    return b;
  }

  resize(): void {
    const w = innerWidth;
    const h = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, this.q.pixel);
    const k = dpr * this.scale * this.userScale;
    const pw = Math.max(320, Math.round(w * k));
    const ph = Math.max(180, Math.round(h * k));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.r.setPixelRatio(1);
      this.r.setSize(pw, ph, false);
      this.post?.resize(pw, ph);
    }
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }

  /** Turunkan resolusi bila lambat, naikkan lagi bila longgar. */
  private adapt(dt: number): void {
    this.acc += dt;
    this.n++;
    if (this.acc < 0.9) return;
    const ms = (this.acc / this.n) * 1000;
    this.fpsNow = 1000 / ms;
    this.acc = this.n = 0;
    if (document.hidden) return;
    const min = this.q.minScale;
    // Mode hemat daya dan sebagian layar mengunci 30 gambar per detik. Tandanya: waktu bingkai tetap
    // sekitar 33 ms walau resolusi sudah turun jauh. Bukan GPU yang lambat, jadi pulihkan resolusinya.
    if (this.goal < 20 && ms > 31.5 && ms < 35.5) {
      this.capped ||= this.scale;
      if (this.scale < this.capped * 0.74) {
        this.goal = 33.3;
        this.scale = this.capped;
        this.capped = 0;
        this.resize();
        return;
      }
    } else this.capped = 0;
    if (this.goal > 20 && ms < 24) this.goal = 16.7;
    if (ms > this.goal * 1.17 && this.scale > min) {
      this.scale = Math.max(min, this.scale * (ms > this.goal * 1.8 ? 0.82 : 0.92));
      this.slow = this.heavy = 0;
      this.resize();
    } else if (ms > this.goal * 1.5 && this.light < 3) {
      if (++this.heavy > 2) {
        this.heavy = 0;
        this.lighten(this.light + 1);
      }
    } else if (ms < this.goal * 1.04 && this.scale < 1) {
      if (++this.slow > 5) {
        this.scale = Math.min(1, this.scale + 0.05);
        this.slow = 2;
        this.resize();
      }
    } else this.slow = this.heavy = 0;
  }
  private goal = 16.7;
  private capped = 0;
  private heavy = 0;
  private light = 0;
  /** Resolusi sudah di batas terendah tetapi masih berat: ringankan isi dunianya, bertahap sampai tiga kali. */
  private lighten(k: number): void {
    this.light = k;
    for (const g of this.grass) g.density([1, 0.6, 0.35, 0.18][k]);
    this.flora.reach([1, 0.85, 0.7, 0.58][k]);
    this.sh.every = [3, 5, 7, 9][k];
  }

  render(dt: number, focus: THREE.Vector3, hour: number, storm: number, eclipse: number, adapt = true): void {
    this.frame++;
    if (adapt) this.adapt(dt);
    const c = this.cam;
    U.uTime.value += dt;
    setSky(this.sky, hour, storm, eclipse);
    const w = U.uWind.value;
    U.uCloud.value.y += w.x * dt * 0.0011 * w.z;
    U.uCloud.value.z += w.y * dt * 0.0011 * w.z;
    const pl = frustumPlanes(c);
    const p = c.position;
    const sea = this.core.water(p.x, p.z);
    const under = p.y < sea - 0.05 && this.core.height(p.x, p.z) < sea;
    this.under += ((under ? 1 : 0) - this.under) * (1 - Math.exp(-9 * dt));
    this.post.final.uniforms.uUnder.value = this.under;
    this.terrain.update(this.core, c, pl, under);
    this.flora.update(this.core, c, pl);
    this.props.update(p, pl);
    this.sea.update(c);
    for (const g of this.grass) g.update(focus.x, focus.z);
    const outer = this.q.grass.at(-1);
    this.terrain.lush.value.set(focus.x, focus.z, outer ? outer[2] : 1, outer ? [1, 0.75, 0.5, 0.3][this.light] * (this.q.grass.length > 1 ? 1 : 0.6) : 0);
    this.flash.update(dt);
    this.parts.update(dt);
    this.lampPass(focus);
    this.sh.render(this.r, this.scene, focus, c.getWorldDirection(new THREE.Vector3()).setY(0).normalize());
    this.r.info.reset();
    this.r.setRenderTarget(this.post.scene);
    this.r.clear();
    this.r.render(this.scene, c);
    this.post.render(this.r, c);
    const f = this.after;
    this.after = null;
    f?.();
  }
  /** Dijalankan sekali sesudah bingkai selesai, saat isi kanvas masih utuh. */
  after: (() => void) | null = null;

  /** Pilih enam lampu terdekat untuk shader. */
  private lampPass(focus: THREE.Vector3): void {
    const night = U.uNight.value;
    const list: { p: { x: number; y: number; z: number }; r: number; c: THREE.Color; k: number; d: number }[] = [];
    if (night > 0.02) {
      for (const v of this.props.lamps) {
        const d = (v.x - focus.x) ** 2 + (v.z - focus.z) ** 2;
        if (d < 3000) list.push({ p: v, r: v.w, c: WARM, k: night, d });
      }
    }
    for (const l of this.lamps) list.push({ ...l, d: l.p.distanceToSquared(focus) * 0.4 });
    list.sort((a, b) => a.d - b.d);
    const t = U.uTime.value;
    for (let i = 0; i < 6; i++) {
      const l = list[i];
      const P = U.uLampPos.value[i];
      const C = U.uLampCol.value[i];
      if (!l) {
        P.set(0, -999, 0, 1);
        C.setRGB(0, 0, 0);
      } else {
        P.set(l.p.x, l.p.y, l.p.z, l.r);
        const f = 0.9 + 0.1 * Math.sin(t * 9 + l.p.x) * Math.sin(t * 13.7 + l.p.z);
        C.copy(l.c).multiplyScalar(l.k * f);
      }
    }
    this.lamps.length = 0;
  }
}
const WARM = new THREE.Color(2.3, 1.05, 0.34);
