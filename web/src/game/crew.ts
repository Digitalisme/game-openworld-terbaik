import * as THREE from 'three';
import type { Core } from '../core';
import { Actor, type Template } from '../gfx/actor';
import { makeMaterial } from '../gfx/material';
import type { Shadows } from '../gfx/shadow';

export const KIND = { TOPENG: 1, API: 2, BUTO: 3, KOMODO: 4, KALA: 5, KAMBING: 10, AYAM: 11, KERBAU: 12, KUDA: 13, RUSA: 14, MONYET: 15, PENYU: 16, PERAHU: 20, GARUDA: 21, WARGA: 30 } as const;
const MODEL: Record<number, string> = { 1: 'topeng', 2: 'api', 3: 'buto', 4: 'komodo', 5: 'kala', 10: 'kambing', 11: 'ayam', 12: 'kerbau', 13: 'kuda', 14: 'rusa', 15: 'monyet', 16: 'penyu', 21: 'garuda' };
export const isFoe = (k: number) => k >= 1 && k <= 5;

export interface View {
  id: number;
  kind: number;
  model: string;
  actor: Actor | null;
  root: THREE.Object3D;
  sail?: THREE.Object3D;
  seen: number;
  pos: THREE.Vector3;
  hp: number;
  hpShow: number;
  st: number;
  t: number;
  speed: number;
  talk: number;
  phase: number;
  dying: number;
}

/** Menghubungkan entitas di Rust dengan model beranimasi. */
export class Crew {
  readonly group = new THREE.Group();
  readonly views = new Map<number, View>();
  /** Model khusus untuk entitas warga: id -> nama model. */
  readonly skins = new Map<number, string>();
  private pool = new Map<string, View[]>();
  private frame = 0;
  private boatMat: ReturnType<typeof makeMaterial>;

  constructor(
    private tpl: Map<string, Template>,
    private items: Map<string, THREE.BufferGeometry>,
    private shadows: Shadows,
  ) {
    this.boatMat = makeMaterial({ texK: 1.2, side: THREE.DoubleSide });
  }

  private make(id: number, kind: number, model: string): View {
    const old = this.pool.get(model)?.pop();
    if (old) {
      old.id = id;
      old.kind = kind;
      old.root.visible = true;
      old.dying = 0;
      if (old.actor) old.actor.uniforms.uDissolve.value = 0;
      old.hpShow = 0;
      old.talk = 0;
      return old;
    }
    let actor: Actor | null = null;
    let root: THREE.Object3D;
    let sail: THREE.Object3D | undefined;
    if (kind === KIND.PERAHU) {
      root = new THREE.Group();
      for (const n of ['perahu', 'perahu_layar']) {
        const m = new THREE.Mesh(this.items.get(n)!, this.boatMat.main);
        m.frustumCulled = false;
        this.shadows.add(m, this.boatMat.depth);
        root.add(m);
        if (n === 'perahu_layar') sail = m;
      }
    } else {
      const t = this.tpl.get(model);
      if (!t) {
        root = new THREE.Group();
      } else {
        actor = new Actor(t, this.shadows);
        root = actor.root;
      }
    }
    this.group.add(root);
    return { id, kind, model, actor, root, sail, seen: 0, pos: new THREE.Vector3(), hp: 1, hpShow: 0, st: 0, t: 0, speed: 0, talk: 0, phase: 0, dying: 0 };
  }

  update(core: Core, dt: number, cam: THREE.Vector3, night: number): void {
    this.frame++;
    const n = core.x.num_ents();
    const d = core.f32(core.x.ptr_ents(), n * 16);
    for (let i = 0; i < n; i++) {
      const o = i * 16;
      const id = d[o];
      const kind = d[o + 1];
      let v = this.views.get(id);
      if (!v) {
        const model = kind === KIND.WARGA ? this.skins.get(id) ?? 'petani' : MODEL[kind] ?? 'perahu';
        if (!this.tpl.has(model) && kind !== KIND.PERAHU) continue;
        v = this.make(id, kind, model);
        this.views.set(id, v);
      }
      v.seen = this.frame;
      const st = d[o + 6];
      const t = d[o + 7];
      v.pos.set(d[o + 2], d[o + 3], d[o + 4]);
      v.root.position.copy(v.pos);
      v.root.rotation.set(-d[o + 10], d[o + 5], -d[o + 11], 'YXZ');
      if (d[o + 8] < v.hp) v.hpShow = 4;
      v.hpShow = Math.max(0, v.hpShow - dt);
      v.hp = d[o + 8];
      v.speed = d[o + 9];
      const fresh = st !== v.st || t < v.t - 0.02;
      v.st = st;
      v.t = t;
      v.phase = d[o + 15];
      if (v.actor) {
        this.animate(v, d[o + 13], fresh, night);
        const dist = v.pos.distanceTo(cam);
        // Tokoh jauh cukup diperbarui separuh laju.
        if (dist < 55 || (this.frame + id) % 2 === 0) v.actor.update(dist < 55 ? dt : dt * 2);
        v.actor.uniforms.uFlashHit.value = d[o + 14] * (v.kind === KIND.KALA ? 0.5 : 1);
        if (st === 9) v.actor.uniforms.uDissolve.value = Math.max(0, (t - 1.0) / 1.35) * 0.95;
      }
      if (v.sail) v.sail.rotation.y = Math.sin(performance.now() * 0.0006 + id) * 0.12 + 0.35;
    }
    for (const [id, v] of this.views) {
      if (v.seen !== this.frame) {
        v.root.visible = false;
        this.views.delete(id);
        if (!this.pool.has(v.model)) this.pool.set(v.model, []);
        this.pool.get(v.model)!.push(v);
      }
    }
  }

  private animate(v: View, atk: number, fresh: boolean, _night: number): void {
    const a = v.actor!;
    const s = v.st;
    const sp = v.speed;
    const k = v.kind;
    if (k === KIND.TOPENG || k === KIND.API) {
      const api = k === KIND.API;
      if (s === 9) a.play('dead', 0.08, 1.2, fresh);
      else if (s === 8) a.play('hit', 0.05, 1, fresh);
      else if (s === 2) a.play('t_alert', 0.1, 1, fresh);
      else if (s === 5) a.play(api ? 't_cast' : 't_windup', 0.08, 1, fresh);
      else if (s === 6) a.play(api ? 't_throw' : 't_strike', 0.04, 1, fresh);
      else if (sp > 2.6) a.play('t_run', 0.14, sp / 5);
      else if (sp > 0.4) a.play('walk', 0.18, sp / 1.2);
      else a.play('t_idle', 0.2);
    } else if (k === KIND.BUTO) {
      if (s === 9) a.play('dead', 0.1, 0.8, fresh);
      else if (s === 8) a.play('hit', 0.08, 0.5, fresh);
      else if (s === 2) a.play('b_roar', 0.12, 2.2, fresh);
      else if (s === 5) a.play('b_slam_up', 0.12, 1.05, fresh);
      else if (s === 6) a.play('b_slam', 0.05, 1.1, fresh);
      else if (s === 7) a.play('b_weak', 0.2);
      else if (sp > 0.4) a.play('b_walk', 0.2, sp / 1.9);
      else a.play('b_idle', 0.25);
    } else if (k === KIND.KALA) {
      if (s === 9) a.play('dead', 0.2, 0.42, fresh);
      else if (s === 14) a.play('b_roar', 0.2, 1, fresh);
      else if (s === 5) a.play(atk === 0 ? 'b_slam_up' : atk === 1 ? 'b_sweep_up' : 'b_roar', 0.15, atk === 2 ? 1.6 : 1, fresh);
      else if (s === 6) a.play(atk === 0 ? 'b_slam' : atk === 1 ? 'b_sweep' : 'b_roar', 0.05, 1, fresh && atk !== 2);
      else if (s === 7) a.play(atk === 0 ? 'b_weak' : 'b_idle', 0.25);
      else if (sp > 0.4) a.play('b_walk', 0.25, sp / 3.4);
      else a.play('b_idle', 0.3);
    } else if (k === KIND.KOMODO) {
      if (s === 9) a.play('dead', 0.1, 1, fresh);
      else if (s === 5) a.play('windup', 0.08, 1, fresh);
      else if (s === 6) a.play('strike', 0.04, 1, fresh);
      else if (sp > 0.3) a.play('walk', 0.15, Math.max(0.5, sp / 1.9));
      else a.play('idle', 0.2);
    } else if (k === KIND.GARUDA) {
      if (s === 13) a.play(v.root.rotation.x < -0.12 || sp > 34 ? 'flap' : 'glide', 0.5, sp > 34 ? 1.25 : 1);
      else a.play('idle', 0.6);
    } else if (k === KIND.WARGA) {
      v.talk = Math.max(0, v.talk - 0.016);
      if (sp > 0.3) a.play('walk', 0.2, sp / 1.2);
      else a.play(v.talk > 0 ? 'talk' : 'idle', 0.3);
    } else {
      if (s === 12) a.play('eat', 0.3);
      else if (k === KIND.KUDA && sp > 10.5) a.play('run', 0.2, sp / 13);
      else if (k === KIND.KUDA && sp > 2.6) a.play('trot', 0.2, sp / 6.5);
      else if (sp > 2.6 && a.has('run')) a.play('run', 0.15, sp / (k === KIND.AYAM ? 3.4 : 6));
      else if (sp > 0.15) a.play('walk', 0.2, Math.max(0.5, sp / (k === KIND.AYAM ? 0.8 : k === KIND.PENYU ? 0.3 : 1.2)));
      else a.play('idle', 0.3);
    }
  }
}
