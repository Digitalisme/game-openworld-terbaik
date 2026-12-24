import * as THREE from 'three';
import { FISH, type Fish } from '../data/ikan';
import { U } from '../gfx/common';
import { makeMaterial } from '../gfx/material';
import type { Game, Spot } from './game';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const UP = V(0, 1, 0);
/** Jarak lempar terjauh dari tempat duduk ke kawanan ikan. */
const REACH = 13;

/** Beri warna rata, atau menurut fungsi tinggi, pada bentuk dasar Three.js. */
function paint(g: THREE.BufferGeometry, f: (y: number) => [number, number, number]): THREE.BufferGeometry {
  const p = g.attributes.position;
  const c = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) c.set([...f(p.getY(i)), 0], i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(c, 4));
  return g;
}

type Phase = 'diam' | 'lempar' | 'tunggu' | 'gigit' | 'dapat';

/**
 * Memancing di riak kawanan ikan: duduk, tunggu pelampung tenggelam, lalu tarik.
 * Bergerak, melompat, atau diserang langsung menghentikannya, jadi pemain tidak pernah terkunci.
 */
export class Angling {
  phase: Phase = 'diam';
  private school = -1;
  private t = 0;
  private wait = 0;
  private nibble = 0;
  private from = V();
  private bob = V();
  private hand = V();
  private tip = V();
  private got: { f: Fish; cm: number } | null = null;
  private rod: THREE.Mesh;
  private line: THREE.Mesh;
  private float: THREE.Mesh;
  private fish: THREE.Mesh;
  private tint = new THREE.Color(1, 1, 1);
  private ripple = 0;
  private leap = 3;
  private arc: { a: THREE.Vector3; b: THREE.Vector3; t: number } | null = null;

  constructor(private g: Game, readonly schools: { x: number; z: number; water: Fish['water'] }[]) {
    const mat = makeMaterial({ texK: 2.2, rim: 0.6, side: THREE.DoubleSide });
    const scale = makeMaterial({ texK: 2.2, rim: 0.6, side: THREE.DoubleSide, tint: this.tint });
    const add = (geo: THREE.BufferGeometry, m = mat) => {
      const x = new THREE.Mesh(geo, m.main);
      x.frustumCulled = false;
      x.visible = false;
      g.eng.scene.add(x);
      return x;
    };
    this.rod = add(paint(new THREE.CylinderGeometry(0.007, 0.020, 2.3, 6).translate(0, 1.15, 0), (y) => (Math.floor(y * 4) % 2 ? [0.42, 0.26, 0.09] : [0.55, 0.37, 0.13])));
    this.line = add(paint(new THREE.CylinderGeometry(0.0055, 0.0055, 1, 4).translate(0, 0.5, 0), () => [0.85, 0.82, 0.74]));
    // Pelampungnya layangan kecil: merah di bawah, krem di atas.
    this.float = add(paint(new THREE.OctahedronGeometry(0.15).scale(0.75, 1.35, 0.75), (y) => (y > 0 ? [0.86, 0.76, 0.55] : [0.60, 0.05, 0.04])));
    this.fish = add(g.eng.items.get('ikan')!, scale);
  }

  get busy(): boolean {
    return this.phase !== 'diam';
  }
  /** Kawanan terdekat yang terjangkau dari tempat berdiri, atau -1. */
  near(): number {
    const { pos: p, core } = this.g;
    if (p.y < core.water(p.x, p.z) - 0.75) return -1;
    let best = -1;
    let bd = REACH;
    this.schools.forEach((s, i) => {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d > 2.5 && d < bd && p.y - core.water(s.x, s.z) < 5) {
        bd = d;
        best = i;
      }
    });
    return best;
  }
  spots(): Spot[] {
    const g = this.g;
    const p = g.pos;
    const here = { x: p.x, y: p.y, z: p.z, r: 1, icon: 'kail' };
    if (this.phase === 'gigit') return [{ ...here, text: 'Tarik!', bias: 9, run: () => this.pull() }];
    if (this.phase === 'tunggu') return [{ ...here, text: 'Angkat kail', bias: 9, run: () => this.early() }];
    if (this.busy || g.trials.busy || g.nearFoe(16)) return [];
    const i = this.near();
    // Bias negatif: warga, peti, dan perahu yang dekat tetap didahulukan.
    return i < 0 ? [] : [{ ...here, text: 'Pancing ikan', bias: -1.7, run: () => this.cast(i) }];
  }

  private ring(p: THREE.Vector3, grow: number, life = 1.1): void {
    // Riak memantulkan langit, jadi ikut meredup saat senja dan malam.
    const [a, s] = [U.uAmbSky.value, U.uSunCol.value];
    const c = this.sky.setRGB(0.10 + a.r * 0.62 + s.r * 0.05, 0.13 + a.g * 0.72 + s.g * 0.05, 0.14 + a.b * 0.60 + s.b * 0.05).multiplyScalar(0.72);
    this.g.eng.flash.add(1, V(p.x, this.g.core.water(p.x, p.z) + 0.05, p.z), 0, 0, 0.25, c.getHex(), life, grow);
  }
  private sky = new THREE.Color();
  private splash(p: THREE.Vector3, n: number): void {
    this.g.eng.parts.emit(n, { p: V(p.x, this.g.core.water(p.x, p.z), p.z), v: [0, 1.8, 0], spread: 0.9, size: 0.08, grow: 0.1, life: 0.6, grav: 9, color: [0.85, 0.95, 1], alpha: 0.7 });
  }

  private cast(i: number): void {
    const g = this.g;
    const s = this.schools[i];
    const p = g.pos;
    this.school = i;
    this.phase = 'lempar';
    this.t = 0;
    this.from.copy(p);
    this.arc = null;
    this.fish.visible = false;
    g.core.x.teleport(p.x, p.y, p.z, Math.atan2(s.x - p.x, s.z - p.z));
    g.snd.play(28, 0.5, 0.8);
  }
  private settle(): void {
    this.phase = 'tunggu';
    this.t = 0;
    this.wait = rnd(2.4, 6.5);
    this.nibble = Math.random() < 0.6 ? rnd(1.1, Math.max(1.2, this.wait - 0.9)) : 99;
  }
  /** Kail diangkat sebelum ada yang menyambar; bila tertipu cicipan, jelaskan sebabnya. */
  private early(): void {
    // Tombol ditekan tepat pada bingkai ikan menyambar: tetap dihitung tarikan.
    if (this.phase === 'gigit') return this.pull();
    const n = this.t - this.nibble;
    if (n > 0 && n < 0.9) this.g.hud.toast('Terlalu cepat. Tunggu sampai pelampungnya tenggelam', 'kail');
    this.stop();
  }
  /** Berhenti tanpa hasil, atau setelah tangkapan ditunjukkan. */
  stop(): void {
    if (!this.busy) return;
    this.phase = 'diam';
    this.school = -1;
    this.got = null;
    this.g.hero.act = null;
    this.rod.visible = this.line.visible = this.float.visible = this.fish.visible = false;
  }
  private pull(): void {
    const g = this.g;
    const night = g.hour > 17.8 || g.hour < 6;
    const water = this.schools[this.school].water;
    const list = FISH.filter((f) => f.water === water && (!f.night || night));
    let k = Math.random() * list.reduce((a, f) => a + f.odds, 0);
    const f = list.find((x) => (k -= x.odds) <= 0) ?? list[0];
    // Pangkat 1,7: ikan besar tetap jarang.
    const cm = Math.round(f.cm[0] + (f.cm[1] - f.cm[0]) * Math.random() ** 1.7);
    this.got = { f, cm };
    this.phase = 'dapat';
    this.t = 0;
    this.tint.setHex(f.tint);
    this.splash(this.bob, 22);
    this.ring(this.bob, 5);
    g.snd.play(45, 0.55, 1.2);
    g.inp.rumble(0.5, 0.7, 220);
  }
  private land(): void {
    const g = this.g;
    const { f, cm } = this.got!;
    const log = (g.save.fish ??= {});
    const old = log[f.id] ?? 0;
    log[f.id] = Math.max(old, cm);
    g.hud.banner(f.name, `${cm} cm${old ? (cm > old ? ', rekor barumu' : '') : ', jenis baru'}`, 2800);
    g.snd.play(old ? 32 : 57, 0.7);
    g.gain('ikan', 1);
    if (!old) g.gain('kepeng', f.kepeng);
    g.persist();
  }

  update(dt: number): void {
    this.life(dt);
    if (!this.busy) return;
    const g = this.g;
    const p = g.pos;
    this.t += dt;
    const st = g.pl[7];
    if ((this.phase !== 'lempar' && st !== 0) || p.distanceTo(this.from) > 0.7 || g.mode !== 'main' || st > 1) return this.stop();
    const s = this.schools[this.school];
    const w = g.core.water(s.x, s.z);
    const time = performance.now() * 0.001;
    const wet = p.y < g.core.water(p.x, p.z) + 0.04;
    g.hero.act = this.phase === 'dapat' ? ['cast', 0.32] : wet ? null : ['sit', 1];

    g.hero.actor.bone('handR').getWorldPosition(this.hand);
    const flat = V(s.x - this.hand.x, 0, s.z - this.hand.z).normalize();
    let lift = 0.62;
    let dip = Math.sin(time * 1.7) * 0.02;
    if (this.phase === 'lempar') {
      const k = Math.min(1, Math.max(0, (this.t - 0.28) / 0.55));
      lift = this.t < 0.28 ? 0.62 + this.t * 3.4 : 1.57 - k * 0.95;
      this.bob.lerpVectors(this.tip, V(s.x, w, s.z), k * k * (3 - 2 * k)).y += Math.sin(k * Math.PI) * 1.6;
      if (k >= 1) {
        this.splash(this.bob, 9);
        this.ring(this.bob, 2.6);
        g.snd.play(24, 0.5, 1.1);
        if (!Object.keys(g.save.fish ?? {}).length) g.hud.toast('Tunggu pelampungnya tenggelam, lalu tarik', 'kail');
        this.settle();
      }
    } else if (this.phase === 'tunggu') {
      // Ikan mencicip dulu: pelampung bergoyang sebentar, belum saatnya ditarik.
      const n = this.t - this.nibble;
      if (n > 0 && n < 0.35) dip = -0.09 * Math.sin((n / 0.35) * Math.PI);
      if (n > 0 && n - dt <= 0) this.ring(this.bob, 1.3, 0.7);
      if (this.t > this.wait) {
        this.phase = 'gigit';
        this.t = 0;
        this.splash(this.bob, 12);
        this.ring(this.bob, 3.6);
        g.snd.play(45, 0.4, 1.35);
        g.snd.play(37, 0.5, 1.25);
        g.inp.rumble(0.6, 0.8, 260);
      }
      this.bob.set(s.x, w + dip, s.z);
    } else if (this.phase === 'gigit') {
      lift = 0.34 + Math.sin(time * 34) * 0.035;
      this.bob.set(s.x + Math.sin(time * 21) * 0.10, w - 0.20 + Math.sin(time * 27) * 0.05, s.z + Math.cos(time * 17) * 0.10);
      if (this.t > 1.25) {
        g.hud.toast('Ikannya lepas. Tarik begitu pelampung tenggelam', 'kail');
        this.settle();
      }
    } else if (this.got) {
      // Ikan melompat dari air ke atas tangan, lalu ditunjukkan sebentar.
      const k = Math.min(1, this.t / 0.62);
      const top = V(p.x, p.y + 2.0, p.z).addScaledVector(flat, 0.24);
      this.fish.position.lerpVectors(this.bob, top, k * k * (3 - 2 * k)).y += Math.sin(k * Math.PI) * 1.5;
      this.fish.scale.setScalar(0.75 + this.got.cm * 0.014);
      const yaw = Math.atan2(flat.x, flat.z);
      this.fish.rotation.set(k < 1 ? this.t * 11 : 0, yaw + Math.PI / 2 + (k < 1 ? 0 : Math.sin(time * 9) * 0.12), 0, 'YXZ');
      this.fish.visible = true;
      if (this.t >= 0.62 && this.t - dt < 0.62) {
        this.land();
        g.eng.parts.emit(16, { p: top, spread: 1.2, size: 0.08, life: 0.8, color: [2.4, 1.7, 0.6], add: 1, shape: 0 });
      }
      if (this.t > 2.1) return this.stop();
    }

    const out = this.phase !== 'dapat';
    this.rod.visible = this.line.visible = this.float.visible = out;
    if (!out) return;
    const dir = flat.multiplyScalar(Math.cos(lift)).addScaledVector(UP, Math.sin(lift));
    this.rod.position.copy(this.hand);
    this.rod.quaternion.setFromUnitVectors(UP, dir);
    this.tip.copy(this.hand).addScaledVector(dir, 2.3);
    if (this.phase === 'lempar' && this.t < 0.28) this.bob.copy(this.tip).y -= 0.35;
    this.float.position.copy(this.bob);
    const to = this.bob.clone().sub(this.tip);
    const len = to.length();
    this.line.position.copy(this.tip);
    this.line.scale.set(1, len, 1);
    this.line.quaternion.setFromUnitVectors(UP, to.divideScalar(len || 1));
  }

  /** Riak berputar dan ikan yang sesekali melompat menandai kawanan dari jauh. */
  private life(dt: number): void {
    const g = this.g;
    const p = g.pos;
    const near = this.schools.filter((s) => Math.hypot(s.x - p.x, s.z - p.z) < 65);
    if (!near.length || g.mode === 'judul') return;
    this.ripple -= dt;
    if (this.ripple < 0) {
      this.ripple = 0.55;
      for (const s of near) {
        const a = performance.now() * 0.0011 + s.x;
        this.ring(V(s.x + Math.cos(a) * 1.5, 0, s.z + Math.sin(a) * 1.5), 1.9, 1.5);
      }
    }
    if (this.phase !== 'diam') return;
    this.leap -= dt;
    if (this.leap < 0 && !this.arc) {
      const s = near[Math.floor(Math.random() * near.length)];
      const a = rnd(0, 6.28);
      const q = (k: number) => V(s.x + Math.cos(a) * k, g.core.water(s.x, s.z) - 0.25, s.z + Math.sin(a) * k);
      this.arc = { a: q(-0.9), b: q(0.9), t: 0 };
      this.leap = rnd(4, 9);
      const f = FISH.filter((x) => x.water === s.water && !x.night);
      this.tint.setHex(f[Math.floor(Math.random() * f.length)].tint);
      this.fish.scale.setScalar(1.15);
      this.splash(this.arc.a, 7);
    }
    const c = this.arc;
    this.fish.visible = !!c;
    if (!c) return;
    c.t += dt / 0.75;
    this.fish.position.lerpVectors(c.a, c.b, c.t).y += Math.sin(Math.min(1, c.t) * Math.PI) * 1.05;
    this.fish.rotation.set(-Math.cos(Math.min(1, c.t) * Math.PI) * 1.05, Math.atan2(c.b.x - c.a.x, c.b.z - c.a.z), 0, 'YXZ');
    if (c.t >= 1) {
      this.splash(c.b, 9);
      this.ring(c.b, 2.8);
      const d = c.b.distanceTo(p);
      g.snd.play(24, 0.5 / (1 + (d / 12) ** 2), 1.2);
      this.arc = null;
      this.fish.visible = false;
    }
  }
}
