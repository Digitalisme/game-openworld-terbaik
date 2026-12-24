import * as THREE from 'three';
import { Actor, type Template } from '../gfx/actor';
import { makeMaterial } from '../gfx/material';
import type { Shadows } from '../gfx/shadow';

const CLIP = ['idle', 'walk', 'run', 'sprint', 'jump', 'fall', 'land', 'glide', 'climb', 'swim', 'tread', 'roll', 'atk1', 'atk2', 'atk3', 'spin', 'plunge', 'hit', 'dead', 'mantle', 'ride', 'sail', 'cast', 'sit'];
const FADE = [0.2, 0.18, 0.14, 0.12, 0.08, 0.22, 0.06, 0.22, 0.14, 0.2, 0.25, 0.05, 0.05, 0.05, 0.06, 0.06, 0.1, 0.05, 0.12, 0.06, 0.2, 0.25, 0.08, 0.25];

/** Tempel benda ke tulang; posisi dan rotasi diberikan dalam pose diam. */
export function socket(a: Actor, bone: string, o: THREE.Object3D, pos: THREE.Vector3, rot: THREE.Euler, scale = 1): void {
  const b = a.bone(bone);
  a.root.updateMatrixWorld(true);
  const m = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(rot), new THREE.Vector3(scale, scale, scale));
  o.matrixAutoUpdate = false;
  o.matrix.copy(b.matrixWorld).invert().multiply(m);
  b.add(o);
}

/** Wujud pemain: tubuh, keris, layangan, dan pita ekor. */
export class Hero {
  readonly group = new THREE.Group();
  readonly actor: Actor;
  private kite: THREE.Group;
  private back: THREE.Mesh;
  private hand: THREE.Mesh;
  private hip: THREE.Group;
  private drawn = 0;
  private lastT = 0;
  private open = 0;
  /** Gerakan khusus saat berdiri diam, misalnya duduk memancing: nama klip dan lajunya. */
  act: [string, number] | null = null;
  hasSword = false;
  hasKite = false;
  readonly blade = new THREE.Vector3();

  constructor(tpl: Template, items: Map<string, THREE.BufferGeometry>, shadows: Shadows) {
    this.actor = new Actor(tpl, shadows);
    const solid = makeMaterial({ texK: 2.2, rim: 0.6, side: THREE.DoubleSide });
    const mesh = (n: string, m = solid) => {
      const x = new THREE.Mesh(items.get(n)!, m.main);
      x.frustumCulled = false;
      shadows.add(x, m.depth);
      return x;
    };
    this.kite = new THREE.Group();
    this.kite.add(mesh('layangan'));
    const wave = makeMaterial({ texK: 1, rim: 0.4, side: THREE.DoubleSide, wave: 0.55 });
    this.kite.add(mesh('layangan_pita', wave));
    this.kite.visible = false;
    this.back = mesh('layangan');
    socket(this.actor, 'chest', this.back, new THREE.Vector3(0, 1.10, -0.17), new THREE.Euler(-Math.PI / 2 + 0.12, 0, 0.5), 0.26);
    this.hand = mesh('pedang');
    socket(this.actor, 'hand.R'.replace('.', ''), this.hand, new THREE.Vector3(-0.535, 0.835, 0.03), new THREE.Euler(1.35, 0, 0));
    this.hip = new THREE.Group();
    this.hip.add(mesh('sarung'), mesh('pedang'));
    socket(this.actor, 'hips', this.hip, new THREE.Vector3(0.175, 0.90, 0.05), new THREE.Euler(-2.25, 0, 0.10), 0.62);
    (this.hip.children[1] as THREE.Mesh).scale.setScalar(0.98);
    this.hand.visible = this.hip.visible = this.back.visible = false;
    this.group.add(this.actor.root, this.kite);
  }

  /** @param pl larik keadaan pemain dari Rust */
  update(dt: number, pl: Float32Array): void {
    const st = pl[7];
    const anim = pl[8];
    const at = pl[9];
    const sp = pl[15];
    const g = this.group;
    g.position.set(pl[0], pl[1], pl[2]);
    g.rotation.set(0, pl[3], 0, 'YXZ');
    const body = this.actor.root;
    body.position.set(0, 0, 0);
    body.rotation.set(0, 0, 0);
    let clip = CLIP[anim] ?? 'idle';
    let rate = 1;
    if (anim === 1) rate = Math.max(0.5, sp / 1.7);
    else if (anim === 2) rate = Math.max(0.7, sp / 5.3);
    else if (anim === 3) rate = Math.max(0.8, sp / 8.5);
    else if (anim === 8) rate = Math.min(2.4, Math.hypot(pl[4], pl[5], pl[6]) / 2.0);
    else if (anim === 9) rate = 0.7 + sp * 0.12;
    if (this.act && anim === 0) [clip, rate] = this.act;
    if (st === 10) {
      body.position.set(0, 0.70, 0.02);
      rate = 0.6 + sp * 0.11;
      if (sp < 1) rate = 0.4;
    } else if (st === 11) body.position.set(0, 0.02, -1.35);
    else if (st === 12) {
      body.position.set(0, 1.42, 0.05);
      rate = 0.5;
    } else if (st === 2) {
      body.rotation.set(pl[17], 0, -pl[16], 'YXZ');
    } else if (st === 4) body.position.y = -0.02;
    const again = at < this.lastT - 0.02;
    this.lastT = at;
    this.actor.play(clip, FADE[anim] ?? 0.15, rate, again && [4, 11, 12, 13, 14, 15, 17, 19, 22].includes(anim));

    this.open += ((st === 2 ? 1 : 0) - this.open) * (1 - Math.exp(-14 * dt));
    this.kite.visible = this.open > 0.03;
    this.kite.position.set(0, 2.18, 0.42);
    this.kite.rotation.set(pl[17] * 0.8 - 0.10, 0, -pl[16] * 1.15, 'YXZ');
    this.kite.scale.setScalar(Math.max(0.02, this.open));
    this.back.visible = this.hasKite && this.open < 0.4;

    const fight = anim >= 12 && anim <= 16;
    this.drawn = fight ? 2.6 : Math.max(0, this.drawn - dt);
    const inHand = this.hasSword && this.drawn > 0 && st !== 2 && st !== 3 && st !== 4 && st < 10;
    this.hand.visible = inHand;
    this.hip.visible = this.hasSword;
    this.hip.children[1].visible = !inHand;
    this.actor.update(dt);
    if (inHand) this.blade.set(0, 0.7, 0).applyMatrix4(this.hand.matrixWorld);
  }
  /** Tampilkan perlengkapan tanpa simulasi (layar pemilihan). */
  pose(): void {
    this.hip.visible = this.back.visible = true;
    this.hand.visible = false;
  }
  /** Titik di tengah badan untuk efek. */
  center(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.group.position).setY(this.group.position.y + 0.95);
  }
}
