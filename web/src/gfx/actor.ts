import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { makeMaterial, type MatOptions } from './material';
import type { Shadows } from './shadow';

/** Hanya rotasi dan pergeseran akar; panjang tulang tetap milik kerangka masing-masing. */
const slim = (t: THREE.KeyframeTrack[]) => t.filter((k) => k.name.endsWith('.quaternion') || k.name === 'hips.position');

/** Klip bersama humanoid, diambil dari raka.glb. */
export class ClipBank {
  readonly clips = new Map<string, THREE.AnimationClip>();
  readonly hips = new THREE.Vector3();
  constructor(g: GLTF) {
    for (const c of g.animations) this.clips.set(c.name, c);
    this.hips.copy(g.scene.getObjectByName('hips')!.position);
  }
  /** Sesuaikan pergeseran pinggul ke kerangka dengan ukuran lain. */
  fit(root: THREE.Object3D): Map<string, THREE.AnimationClip> {
    const h = root.getObjectByName('hips')!.position;
    const k = h.y / this.hips.y;
    const out = new Map<string, THREE.AnimationClip>();
    const eyes = !!root.getObjectByName('mata');
    for (const [name, c] of this.clips) {
      const tracks = slim(c.tracks).filter((t) => eyes || !t.name.startsWith('mata')).map((t) => {
        if (t.name !== 'hips.position') return t;
        const v = new Float32Array(t.values);
        for (let i = 0; i < v.length; i += 3) {
          v[i] = h.x + (v[i] - this.hips.x) * k;
          v[i + 1] = h.y + (v[i + 1] - this.hips.y) * k;
          v[i + 2] = h.z + (v[i + 2] - this.hips.z) * k;
        }
        return new THREE.VectorKeyframeTrack(t.name, t.times, v);
      });
      out.set(name, new THREE.AnimationClip(name, c.duration, tracks));
    }
    return out;
  }
}

export interface Template {
  gltf: GLTF;
  clips: Map<string, THREE.AnimationClip>;
  opt: MatOptions;
}

export function makeTemplate(g: GLTF, bank: ClipBank | null, opt: MatOptions): Template {
  const own = new Map(g.animations.map((c) => [c.name, new THREE.AnimationClip(c.name, c.duration, slim(c.tracks))] as const));
  return { gltf: g, clips: bank ? bank.fit(g.scene) : own, opt };
}

const ONCE = new Set(['jump', 'land', 'roll', 'atk1', 'atk2', 'atk3', 'spin', 'hit', 'dead', 'mantle', 'cast', 'wave', 't_alert', 't_windup', 't_strike', 't_cast', 't_throw', 'b_slam_up', 'b_slam', 'b_sweep_up', 'b_sweep', 'b_roar', 'windup', 'strike']);

/** Satu tokoh beranimasi dengan peleburan klip. */
export class Actor {
  readonly root = new THREE.Group();
  readonly mesh: THREE.SkinnedMesh;
  readonly uniforms: ReturnType<typeof makeMaterial>['uniforms'];
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private cur: THREE.AnimationAction | null = null;
  current = '';
  private eyes: THREE.Object3D | null;
  private blink = 1 + Math.random() * 3;

  constructor(
    readonly tpl: Template,
    private shadows: Shadows,
  ) {
    const scene = cloneSkinned(tpl.gltf.scene);
    let mesh!: THREE.SkinnedMesh;
    scene.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh;
    });
    const m = makeMaterial({ ...tpl.opt, side: THREE.DoubleSide });
    mesh.material = m.main;
    mesh.frustumCulled = false;
    this.mesh = mesh;
    this.uniforms = m.uniforms;
    // Matriks dari posisi terkuantisasi ke ruang model pada pose diam.
    scene.updateMatrixWorld(true);
    (m.uniforms.uRest.value as THREE.Matrix4).multiplyMatrices(mesh.skeleton.bones[0].matrixWorld, mesh.skeleton.boneInverses[0]);
    this.root.add(scene);
    shadows.add(mesh, m.depth);
    this.mixer = new THREE.AnimationMixer(scene);
    for (const [n, c] of tpl.clips) {
      const a = this.mixer.clipAction(c);
      if (ONCE.has(n)) {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      this.actions.set(n, a);
    }
    this.eyes = scene.getObjectByName('mata') ?? null;
  }

  has(n: string): boolean {
    return this.actions.has(n);
  }
  bone(n: string): THREE.Object3D {
    return this.root.getObjectByName(n)!;
  }

  play(name: string, fade = 0.16, rate = 1, restart = false): void {
    const a = this.actions.get(name);
    if (!a) return;
    a.timeScale = rate;
    if (this.current === name && !restart) return;
    const prev = this.cur;
    a.reset();
    a.timeScale = rate;
    a.enabled = true;
    a.setEffectiveWeight(1);
    a.play();
    if (prev && prev !== a) {
      if (fade > 0) a.crossFadeFrom(prev, fade, false);
      else prev.stop();
    }
    this.cur = a;
    this.current = name;
  }
  get time(): number {
    return this.cur?.time ?? 0;
  }

  update(dt: number): void {
    this.mixer.update(dt);
    if (this.eyes) {
      this.blink -= dt;
      const k = this.blink < 0.12 && this.blink > 0 ? 0.12 : 1;
      this.eyes.scale.set(1, k, 1);
      if (this.blink < 0) this.blink = 1.6 + Math.random() * 3.6;
    }
  }
  dispose(): void {
    this.shadows.remove(this.mesh);
    this.root.removeFromParent();
  }
}
