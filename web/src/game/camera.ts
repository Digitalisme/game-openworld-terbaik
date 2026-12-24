import * as THREE from 'three';
import type { Core } from '../core';
import type { Input } from './input';

const damp = (a: number, b: number, r: number, dt: number) => b + (a - b) * Math.exp(-r * dt);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** Kamera orang ketiga: orbit, hindari tembok, kunci target, guncangan. */
export class FollowCamera {
  yaw = 0;
  pitch = 0.22;
  dist = 5.2;
  private cur = 5.2;
  private focus = new THREE.Vector3();
  private shake = 0;
  private idle = 0;
  private lift = 0;
  fov = 55;
  lock: THREE.Vector3 | null = null;
  /** Kamera sinematik mengambil alih bila diisi. */
  cine: { pos: THREE.Vector3; look: THREE.Vector3; k: number } | null = null;
  private cinePos = new THREE.Vector3();
  private cineLook = new THREE.Vector3();
  private cineK = 0;

  constructor(readonly cam: THREE.PerspectiveCamera) {}

  kick(a: number): void {
    // Hormati pilihan "kurangi gerakan": tanpa guncangan dan tanpa tarikan lensa saat cepat.
    if (calm.matches) return;
    this.shake = Math.min(1.4, this.shake + a);
  }
  snap(p: THREE.Vector3, yaw: number): void {
    this.focus.copy(p).y += 1.35;
    this.yaw = yaw;
    this.pitch = 0.2;
  }

  update(core: Core, inp: Input, target: THREE.Vector3, vel: THREE.Vector3, mode: 'walk' | 'glide' | 'ride' | 'sail' | 'fly' | 'climb' | 'swim' | 'boss', dt: number, allowLook: boolean): void {
    if (allowLook) {
      this.yaw -= inp.look.x;
      this.pitch = Math.min(1.35, Math.max(-0.95, this.pitch + inp.look.y));
      if (Math.abs(inp.look.x) + Math.abs(inp.look.y) > 0.0008) this.idle = 0;
      else this.idle += dt;
      this.dist = Math.min(9, Math.max(2.6, this.dist + inp.zoom * 0.5));
    }
    inp.zoom = 0;
    const sp = Math.hypot(vel.x, vel.z);
    const base = { walk: 1, glide: 1.38, ride: 1.32, sail: 1.7, fly: 2.5, climb: 1.05, swim: 1.1, boss: 1.75 }[mode];
    const h = { walk: 1.38, glide: 1.25, ride: 2.15, sail: 1.7, fly: 2.4, climb: 1.2, swim: 1.35, boss: 2.2 }[mode];

    if (this.lock) {
      const want = Math.atan2(target.x - this.lock.x, target.z - this.lock.z);
      this.yaw += wrap(want - this.yaw) * (1 - Math.exp(-5.5 * dt));
      this.pitch = damp(this.pitch, mode === 'boss' ? 0.02 : 0.24, 2.5, dt);
    } else if (allowLook && sp > 3 && this.idle > 1.1) {
      // Kamera pelan-pelan mengikuti arah gerak bila pemain tidak menyentuhnya.
      const want = Math.atan2(-vel.x, -vel.z);
      const d = wrap(want - this.yaw);
      const k = mode === 'glide' || mode === 'fly' || mode === 'sail' ? 1.5 : 0.75;
      if (Math.abs(d) < 2.4) this.yaw += d * (1 - Math.exp(-k * dt)) * Math.min(1, (this.idle - 1.1) * 0.8);
      if (mode === 'glide' || mode === 'fly') this.pitch = damp(this.pitch, 0.3 - Math.max(-0.35, Math.min(0.3, vel.y * 0.02)), 0.8, dt);
    }

    const fx = target.x + vel.x * 0.05;
    const fz = target.z + vel.z * 0.05;
    this.focus.x = damp(this.focus.x, fx, 16, dt);
    this.focus.z = damp(this.focus.z, fz, 16, dt);
    this.focus.y = damp(this.focus.y, target.y + h, mode === 'walk' ? 9 : 13, dt);
    if (this.focus.distanceTo(target) > 14) this.focus.set(target.x, target.y + h, target.z);

    const want = this.dist * base + Math.min(1.4, sp * 0.05);
    // Tanah menanjak di belakang: angkat kamera, jangan rapatkan ke punggung pemain.
    const slope = (l: number) => {
      const a = Math.min(1.4, this.pitch + l);
      for (const k of [0.45, 0.75, 1]) {
        const d = want * k;
        const x = this.focus.x + Math.sin(this.yaw) * Math.cos(a) * d;
        const z = this.focus.z + Math.cos(this.yaw) * Math.cos(a) * d;
        if (this.focus.y + Math.sin(a) * d < core.height(x, z) + 0.55) return false;
      }
      return true;
    };
    let need = 0;
    while (need < 0.9 && !slope(need)) need += 0.1;
    this.lift = damp(this.lift, need, need > this.lift ? 9 : 2.5, dt);
    const pitch = Math.min(1.4, this.pitch + this.lift);
    const cp = Math.cos(pitch);
    const dir = new THREE.Vector3(Math.sin(this.yaw) * cp, Math.sin(pitch), Math.cos(this.yaw) * cp);
    // Dorong kamera ke depan bila ada tembok atau tanah di belakang.
    let lim = want;
    for (const [a, b] of [[0, 0], [0.22, 0], [-0.22, 0], [0, 0.2]]) {
      const ox = this.focus.x + Math.cos(this.yaw) * a;
      const oz = this.focus.z - Math.sin(this.yaw) * a;
      const t = core.ray(ox, this.focus.y + b, oz, dir.x, dir.y, dir.z, want + 0.35);
      if (t !== null) lim = Math.min(lim, Math.max(0.55, t - 0.32));
    }
    this.cur = lim < this.cur ? damp(this.cur, lim, 26, dt) : damp(this.cur, lim, 4, dt);
    const p = this.focus.clone().addScaledVector(dir, this.cur);
    const ground = core.height(p.x, p.z) + 0.45;
    if (p.y < ground) p.y = ground;

    this.shake = Math.max(0, this.shake - dt * 2.6);
    const s = this.shake * this.shake * 0.24;
    const t = performance.now() * 0.001;
    const jitter = new THREE.Vector3(Math.sin(t * 47) * s, Math.sin(t * 61 + 1) * s, Math.sin(t * 53 + 2) * s);

    // Adegan berangkat dari tempat kamera sekarang. Diperiksa sebelum bobotnya naik, karena satu
    // bingkai saja sudah melewati ambang ini.
    const start = this.cineK < 0.02;
    this.cineK = damp(this.cineK, this.cine ? 1 : 0, 3.2, dt);
    if (this.cine) {
      if (start) {
        this.cinePos.copy(p);
        this.cineLook.copy(this.focus);
      }
      this.cinePos.lerp(this.cine.pos, 1 - Math.exp(-this.cine.k * dt));
      this.cineLook.lerp(this.cine.look, 1 - Math.exp(-this.cine.k * 1.3 * dt));
    }
    const k = this.cineK * this.cineK * (3 - 2 * this.cineK);
    this.cam.position.copy(p).lerp(this.cinePos, k).add(jitter);
    if (k > 0.001) this.cam.position.y = Math.max(this.cam.position.y, core.height(this.cam.position.x, this.cam.position.z) + 0.5);
    const look = this.focus.clone();
    if (this.lock && mode === 'boss') look.lerp(new THREE.Vector3(this.lock.x, this.lock.y + 3, this.lock.z), 0.35);
    look.lerp(this.cineLook, k).add(jitter);
    this.cam.lookAt(look);
    const fast = calm.matches ? 0 : Math.max(0, Math.min(1, (sp - 7) / 22));
    this.fov = damp(this.fov, 55 + fast * 13 + (this.cam.aspect < 1.2 ? 14 : 0), 3, dt);
    if (Math.abs(this.cam.fov - this.fov) > 0.02) {
      this.cam.fov = this.fov;
      this.cam.updateProjectionMatrix();
    }
    this.cam.updateMatrixWorld();
  }
}
