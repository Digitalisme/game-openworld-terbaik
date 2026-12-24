import * as THREE from 'three';
import type { Sound, Mood } from '../audio';
import type { Core } from '../core';
import { CHESTS, FEATHERS, NPCS, QUESTS, REGIONS, SHRINES, SHRINE_ORDER, SKILLS, type NpcInfo, type Quest, type ShrineId } from '../data/story';
import { SCHOOLS } from '../data/ikan';
import { U } from '../gfx/common';
import type { Engine } from '../gfx/engine';
import type { Beam } from '../gfx/fx';
import { makeMaterial } from '../gfx/material';
import { Foto } from '../ui/foto';
import { Hud, keycap, type Marker } from '../ui/hud';
import { Panels } from '../ui/panels';
import type { Touch } from '../ui/touch';
import { FollowCamera } from './camera';
import { Crew, KIND, isFoe, type View } from './crew';
import { Hero } from './hero';
import type { Input } from './input';
import { Angling } from './mancing';
import { Trials } from './shrines';
import { awan } from './awan';
import { freshSave, storeSave, type Save, type Settings } from './state';

export interface Spot {
  x: number;
  y: number;
  z: number;
  r: number;
  text: string;
  icon: string;
  run: () => void;
  bias?: number;
}
interface Pickup {
  kind: 'kepeng' | 'mangga' | 'nasi' | 'jamu';
  n: number;
  p: THREE.Vector3;
  v: THREE.Vector3;
  t: number;
  mesh: THREE.Mesh;
  still?: boolean;
  id?: number;
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Game {
  save: Save = freshSave('raka');
  hero!: Hero;
  readonly crew: Crew;
  readonly cam: FollowCamera;
  readonly core: Core;
  readonly trials: Trials;
  readonly angling: Angling;
  /** Keadaan pemain terakhir dari Rust. */
  pl = new Float32Array(32);
  readonly pos = V();
  readonly vel = V();
  mode: 'judul' | 'pilih' | 'main' | 'adegan' = 'judul';
  hour = 7.4;
  storm = 0;
  private stormWant = 0;
  cloud = 0.5;
  private weatherT = 60;
  private weatherName = 'cerah';
  eclipse = 0;
  eclipseWant = 0;
  private slowT = 0;
  private slowK = 1;
  private cool = [0, 0, 0, 0];
  private lock = -1;
  private spot: Spot | null = null;
  readonly npc = new Map<string, number>();
  private npcOf = new Map<number, NpcInfo>();
  campIds: Set<number>[] = [];
  private goats = new Set<number>();
  horseId = -1;
  garudaId = -1;
  bossId = -1;
  readonly boats: number[] = [];
  private feather: { i: number; p: THREE.Vector3; m: THREE.Mesh }[] = [];
  private chest: { key: string; p: THREE.Vector3; yaw: number; base: THREE.Mesh; lid: THREE.Mesh; open: number; kepeng: number; item?: string; camp: number }[] = [];
  private pick: Pickup[] = [];
  private mango: { p: THREE.Vector3; taken: number }[] = [];
  lantern = new Map<ShrineId, { p: THREE.Vector3; mesh: THREE.Mesh; glow: { value: number }; beam: Beam; want: number }>();
  private flag: THREE.Mesh[] = [];
  private region = '';
  private saveT = 0;
  private battle = 0;
  buff = { atk: 0, sta: 0 };
  private nightSpawn = 20;
  private wild: number[] = [];
  waypoint: { x: number; z: number } | null = null;
  /** Peta harta dari Bu Sari atau Dimas; ikut tersimpan. */
  get treasure(): boolean {
    return !!this.save?.treasure;
  }
  set treasure(v: boolean) {
    this.save.treasure = v;
  }
  photo: { d: number; y: number; p: number; hour: number } | null = null;
  private foto: Foto;
  onPhoto: (b: Blob) => void = () => {};
  private tut: Record<string, boolean> = {};
  onPause: (tab: string) => void = () => {};
  onShop: () => void = () => {};
  onAltar: () => void = () => {};
  onRest: (at: string) => void = () => {};
  onTitle: () => void = () => {};
  private quake = 0;
  private hurt = 0;
  fade = 0;
  fadeWant = 0;
  private flight = 0;
  private itemMat: ReturnType<typeof makeMaterial>;
  private stepK = 0;

  constructor(
    readonly eng: Engine,
    readonly inp: Input,
    readonly snd: Sound,
    readonly hud: Hud,
    readonly ui: Panels,
    readonly touch: Touch,
    readonly set: Settings,
  ) {
    this.core = eng.core;
    this.crew = new Crew(eng.tpl, eng.items, eng.sh);
    this.cam = new FollowCamera(eng.cam);
    eng.scene.add(this.crew.group);
    this.itemMat = makeMaterial({ texK: 2, rim: 0.7, side: THREE.DoubleSide });
    this.trials = new Trials(this);
    this.angling = new Angling(this, SCHOOLS);
    this.foto = new Foto(inp);
    this.foto.onShot = () => this.shoot();
    this.foto.onClose = () => this.endPhoto();
    this.foto.onTime = (h) => this.photo && (this.photo.hour = h % 24);
    this.statics();
    this.populate();
    this.setHero('raka');
  }

  // ------------------------------------------------------------ persiapan
  mesh(name: string, shadow = true, mat = this.itemMat): THREE.Mesh {
    const m = new THREE.Mesh(this.eng.items.get(name)!, mat.main);
    if (shadow) this.eng.sh.add(m, mat.depth);
    this.eng.scene.add(m);
    return m;
  }
  setHero(h: 'raka' | 'sekar'): void {
    if (this.hero) {
      this.hero.group.removeFromParent();
      this.hero.actor.dispose();
    }
    this.hero = new Hero(this.eng.tpl.get(h)!, this.eng.items, this.eng.sh);
    this.eng.scene.add(this.hero.group);
  }

  private statics(): void {
    const { layout, items } = this.eng;
    for (const id of SHRINE_ORDER) {
      const [x, y, z] = layout.shrines[id];
      const s = id === 'kawah' ? 0.8 : 1;
      const p = V(x, y + 2.85 * s, z);
      const glow = { value: 0 };
      const mat = makeMaterial({ texK: 1, glow });
      const mesh = new THREE.Mesh(items.get('lentera')!, mat.main);
      mesh.position.copy(p);
      mesh.scale.setScalar(s);
      this.eng.sh.add(mesh, mat.depth);
      this.eng.scene.add(mesh);
      const beam = this.eng.beam(p.clone().setY(p.y + 3), new THREE.Color(1.5, 0.92, 0.42));
      this.lantern.set(id, { p, mesh, glow, beam, want: 0 });
    }
    FEATHERS.forEach(([x, z, h], i) => {
      const lift = h > 4 ? h : 0;
      const g = Math.max(this.core.height(x, z), this.core.water(x, z));
      // Pulau melayang: cari permukaan pijak dari atas.
      const sky = layout.items.find((q) => q[0] === 'pulau_langit' && Math.hypot(q[1] - x, q[3] - z) < 13 * q[5]);
      const p = V(x, sky ? sky[2] + (h > 4 ? h : 1.2 * sky[5] + h) : g + (lift || h), z);
      const m = this.mesh('bulu', false);
      m.position.copy(p);
      m.scale.setScalar(1.5);
      this.feather.push({ i, p, m });
    });
    const chest = (key: string, x: number, z: number, kepeng: number, item: string | undefined, camp: number) => {
      const sky = layout.items.find((q) => q[0] === 'pulau_langit' && Math.hypot(q[1] - x, q[3] - z) < 13 * q[5]);
      const y = sky ? this.core.x.floor_y(x, sky[2] + 4, z) : this.core.x.floor_y(x, this.core.height(x, z) + 1.2, z);
      const base = this.mesh('peti');
      const lid = this.mesh('peti_tutup');
      const yaw = (x * 7 + z * 3) % 6.28;
      base.position.set(x, y, z);
      base.rotation.y = yaw;
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      lid.position.set(x - s * 0.36, y + 0.55, z - c * 0.36);
      lid.rotation.set(0, yaw, 0, 'YXZ');
      this.chest.push({ key, p: V(x, y, z), yaw, base, lid, open: 0, kepeng, item, camp });
    };
    CHESTS.forEach(([x, z, k, it], i) => chest(`p${i}`, x, z, k, it, -1));
    layout.camps.forEach(([x, , z, lv], i) => chest(`k${i}`, x - 5.5, z - 4.5, 25 + lv * 20, lv >= 3 ? 'jamu' : lv === 2 ? 'nasi' : undefined, i));
    // Mangga jatuh di sekitar kampung, sawah, dan rimba.
    let seed = 77;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const zones: [number, number, number, number][] = [[-172, 590, 135, 14], [-330, 330, 130, 8], [90, 380, 120, 7], [470, 190, 190, 12], [-700, 60, 220, 6], [960, 780, 110, 4], [250, 230, 90, 4]];
    for (const [x, z, rad, n] of zones)
      for (let k = 0, t = 0; k < n && t < 200; t++) {
        const a = r() * 6.283;
        const d = Math.sqrt(r()) * rad;
        const [px, pz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
        const y = this.core.height(px, pz);
        if (y < 1.2 || this.core.x.normal_y(px, pz) < 0.86 || y < this.core.water(px, pz) + 0.3) continue;
        this.mango.push({ p: V(px, y + 0.2, pz), taken: -1 });
        k++;
      }
    for (const [x, y, z] of layout.towers) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.itemMat.main);
      m.visible = false;
      m.position.set(x, y, z);
      this.flag.push(m);
    }
    // Kolom angin permanen: kawah, tebing barat, menara kampung, dan pulau langit.
    const d = this.core.x.add_draft;
    d(130, 316, -452, 4.5, 105, -1);
    d(-1096, 0, -78, 11, 78, -1);
    d(-338, 0, 604, 10, 46, -1);
    d(452, 200, -372, 12, 130, -1);
    d(540, 230, -520, 12, 135, -1);
    d(330, 95, -196, 5, 55, -1);
  }

  private foes(i: number): [number, number][] {
    const [, , , lv, kind] = this.eng.layout.camps[i];
    const T = KIND.TOPENG;
    if (kind === 'komodo') return [[KIND.KOMODO, lv], [KIND.KOMODO, lv], [KIND.KOMODO, lv]];
    if (kind === 'api') return lv >= 3 ? [[KIND.API, lv], [KIND.API, lv], [T, lv], [T, lv]] : [[KIND.API, lv], [T, lv], [T, lv]];
    if (kind === 'buto') return lv >= 4 ? [[KIND.BUTO, lv], [KIND.BUTO, lv], [KIND.API, lv], [T, lv]] : [[KIND.BUTO, lv], [T, lv], [T, lv]];
    return Array.from({ length: Math.min(4, lv + 1) }, () => [T, lv] as [number, number]);
  }
  spawnFoe(kind: number, x: number, z: number, group: number, lv: number, y?: number): number {
    const gy = y ?? this.core.height(x, z);
    return this.core.x.spawn(kind, x, gy, z, Math.random() * 6.28, group, lv);
  }

  private populate(): void {
    const { layout } = this.eng;
    const c = this.core;
    const pier = layout.items.find((q) => q[0] === 'dermaga')!;
    for (const n of NPCS) {
      let [x, z] = n.abs ? n.at : [layout.village[0] + n.at[0], layout.village[1] + n.at[1]];
      if (n.id === 'umar') [x, z] = [pier[1] + 0.9, pier[3] + 14];
      if (n.id === 'sari') x = layout.village[0] - 13.2;
      // Mulai rendah: dari terlalu tinggi, pijakan yang ditemukan adalah atap lapak, bukan lantainya.
      const y = c.x.floor_y(x, Math.max(c.height(x, z), 0) + 0.6, z);
      const id = c.x.spawn(KIND.WARGA, x, y, z, n.yaw, 0, 0);
      c.x.set_roam(id, n.roam ?? 0);
      this.npc.set(n.id, id);
      this.npcOf.set(id, n);
      this.crew.skins.set(id, n.model);
    }
    const herd = (k: number, x: number, z: number, n: number, r: number) => {
      for (let i = 0; i < n; i++) {
        const a = i * 2.4 + x;
        const px = x + Math.cos(a) * r * Math.sqrt(Math.random());
        const pz = z + Math.sin(a) * r * Math.sqrt(Math.random());
        const y = c.height(px, pz);
        if (y > c.water(px, pz) + 0.2 || k === KIND.PENYU) c.x.spawn(k, px, y, pz, a, 0, 0);
      }
    };
    herd(KIND.AYAM, -160, 575, 5, 22);
    herd(KIND.AYAM, -200, 560, 4, 16);
    herd(KIND.KAMBING, -120, 610, 4, 14);
    herd(KIND.KAMBING, -420, 300, 3, 22);
    herd(KIND.KERBAU, -300, 210, 3, 40);
    herd(KIND.KERBAU, -380, 120, 3, 40);
    herd(KIND.KUDA, -760, 20, 4, 60);
    herd(KIND.KUDA, -620, -60, 3, 50);
    herd(KIND.RUSA, -560, -620, 5, 60);
    herd(KIND.RUSA, 420, 200, 4, 60);
    herd(KIND.RUSA, 640, 300, 3, 50);
    herd(KIND.MONYET, 596, 110, 7, 26);
    herd(KIND.MONYET, 480, 330, 4, 24);
    herd(KIND.PENYU, -230, 700, 3, 12);
    herd(KIND.PENYU, 1000, 700, 3, 14);
    layout.boats.forEach(([x, z, yaw]) => this.boats.push(c.x.spawn(KIND.PERAHU, x, 0, z, yaw, 0, 0)));
  }

  /** Terapkan simpanan ke dunia. */
  begin(s: Save, fresh: boolean): void {
    this.save = s;
    this.setHero(s.hero);
    const c = this.core.x;
    for (const set of this.campIds) for (const id of set) c.despawn(id);
    this.campIds = this.eng.layout.camps.map(([x, , z], i) => {
      const ids = new Set<number>();
      if (!s.camps.includes(i))
        this.foes(i).forEach(([k, lv], j, a) => {
          const an = (j / a.length) * 6.28 + 0.7;
          ids.add(this.spawnFoe(k, x + Math.cos(an) * 4.6, z + Math.sin(an) * 4.6, 10 + i, lv));
        });
      return ids;
    });
    for (const id of SHRINE_ORDER) {
      const l = this.lantern.get(id)!;
      l.want = l.glow.value = s.shrines.includes(id) ? 1 : 0;
    }
    for (const f of this.feather) f.m.visible = false;
    for (const k of this.chest) k.open = this.opened(k.key) ? 1 : 0;
    this.trials.reset();
    this.angling.stop();
    this.hour = s.hour;
    this.eclipse = this.eclipseWant = 0;
    this.eng.kites.up.value = s.finale ? 1 : 0.03 + s.shrines.length * 0.05;
    this.stats();
    c.set_stats(s.hp > 0 ? s.hp : s.hpMax, s.hpMax, s.staMax, -1, -1, -1);
    c.refill();
    const [x, y, z, yaw] = s.pos;
    const gy = fresh ? c.floor_y(x, this.core.height(x, z) + 1.5, z) : y;
    c.teleport(x, Math.max(gy, this.core.height(x, z)) + 0.05, z, yaw);
    this.goatSync();
    if (s.finale) this.spawnGaruda(x + 7, z + 5);
    this.readPlayer(0);
    this.cam.snap(this.pos, yaw + Math.PI);
    this.region = '';
    this.mode = 'main';
    this.hud.show(true);
    this.hud.bars(false);
    this.refreshTouch();
  }
  /** Kirim statistik gabungan (asah keris, ramuan) ke Rust. */
  stats(): void {
    const s = this.save;
    const p = (1 + s.asah * 0.2) * (this.buff.atk > 0 ? 1.35 : 1);
    this.core.x.set_stats(-1, s.hpMax, s.staMax, p, 1, s.shrines.includes('pesisir') ? 1 : 0);
    this.hero.hasSword = !!s.quests.utama;
    this.hero.hasKite = !!s.quests.utama;
  }
  opened(key: string): boolean {
    const n = +key.slice(1);
    return key[0] === 'p' ? this.save.chests.includes(n) : this.save.campChests.includes(n);
  }
  lit(id: ShrineId): boolean {
    return this.save.shrines.includes(id);
  }
  persist(leaving = false): void {
    if (this.mode !== 'main' || this.pl[7] === 8) return;
    const s = this.save;
    if (this.pl[23] < 0) s.pos = [this.pos.x, this.pos.y, this.pos.z, this.pl[3]];
    s.hp = this.pl[10];
    s.hour = this.hour;
    storeSave(s);
    this.awan.push(s, leaving);
  }
  readonly awan = awan;
  /** Pertanyaan yang menunggu sampai pemain sedang bebas. */
  ask: (() => void) | null = null;

  // ------------------------------------------------------------ putaran utama
  private readPlayer(dt: number): void {
    const p = this.core.f32(this.core.x.ptr_player(), 32);
    this.pl.set(p);
    this.pos.set(p[0], p[1], p[2]);
    this.vel.set(p[4], p[5], p[6]);
    void dt;
  }
  slowmo(k: number, t: number): void {
    this.slowK = k;
    this.slowT = t;
  }
  get lockTarget(): View | null {
    return this.crew.views.get(this.lock) ?? null;
  }

  update(dt: number): void {
    const inp = this.inp;
    const paused = this.ui.open;
    if (this.mode === 'judul' || this.mode === 'pilih') {
      this.titleScene(dt);
      return;
    }
    if (this.photo) {
      this.photoMode(dt);
      return;
    }
    this.fade += (this.fadeWant - this.fade) * (1 - Math.exp(-7 * dt));
    if (!paused && this.mode === 'main') {
      if (inp.hit('pause')) return this.onPause('misi');
      if (inp.hit('map')) return this.onPause('peta');
      if (inp.hit('photo') && this.pl[7] !== 8) {
        this.startPhoto();
        return;
      }
    }
    const cut = this.mode === 'adegan';
    const talk = paused || cut;
    this.slowT = Math.max(0, this.slowT - dt);
    const sdt = dt * (this.slowT > 0 ? this.slowK : 1);

    // Masukan relatif terhadap kamera.
    const yaw = this.cam.yaw;
    const { x: mx, y: my } = inp.move;
    const wx = Math.cos(yaw) * mx - Math.sin(yaw) * my;
    const wz = -Math.sin(yaw) * mx - Math.cos(yaw) * my;
    let btn = 0;
    if (!talk) {
      if (inp.hit('jump')) btn |= 1;
      if (inp.jumpHeld) btn |= 2;
      if (inp.sprint) btn |= 4;
      if (inp.hit('dodge')) btn |= 8;
      if (inp.hit('attack') && this.hero.hasSword) btn |= 16;
      if (inp.attackHeld && this.hero.hasSword) btn |= 32;
      if (inp.drop) btn |= 64;
      if (inp.dive) btn |= 128;
      this.actions();
    }
    // Serangan otomatis menghadap musuh terdekat supaya enak di layar sentuh.
    let lk = 0;
    let tx = 0;
    let tz = 0;
    const lt = this.lockTarget;
    if (lt) {
      lk = 1;
      tx = lt.pos.x;
      tz = lt.pos.z;
    } else if (btn & 16) {
      const f = this.nearFoe(5.2);
      if (f) {
        lk = 1;
        tx = f.pos.x;
        tz = f.pos.z;
      }
    }
    if (talk) this.core.x.input(0, 0, 0, 0, yaw, this.cam.pitch, 0, 0, 0, 0);
    else this.core.x.input(wx, wz, mx, my, yaw, this.cam.pitch, btn, lk, tx, tz);
    const chat = this.chat && paused;
    if (!paused || cut || chat) {
      if (chat) this.core.x.freeze(1);
      this.core.x.step(sdt);
      if (chat) this.core.x.freeze(0);
      this.events();
      this.readPlayer(sdt);
      this.hero.update(sdt, this.pl);
      this.crew.update(this.core, sdt, this.eng.cam.position, U.uNight.value);
      this.world(sdt, cut || chat);
      this.save.play += dt;
    }
    this.look(dt, talk);
    if (chat) this.hud.overlay([]);
    else if (!cut) this.hudUpdate(dt);
    this.lesson(dt);
    this.atmosphere(sdt);
    this.music(dt);
    this.saveT += dt;
    if (this.saveT > 20 && this.mode === 'main' && !paused) {
      this.saveT = 0;
      this.persist();
    }
  }

  nearFoe(r: number): View | null {
    let best: View | null = null;
    let bd = r;
    for (const v of this.crew.views.values()) {
      if (!isFoe(v.kind) || v.st === 9) continue;
      const d = v.pos.distanceTo(this.pos) - (v.kind === KIND.KALA ? 3 : 0);
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }

  private actions(): void {
    const inp = this.inp;
    if (inp.hit('interact') && this.spot) {
      this.snd.play(37, 0.4);
      this.spot.run();
      return;
    }
    if (inp.hit('lock')) {
      if (this.lock >= 0) this.lock = -1;
      else {
        const f = this.nearFoe(26);
        this.lock = f ? f.id : -1;
        if (!f) this.cam.yaw = this.pl[3] + Math.PI;
      }
    }
    const own = SKILLS.filter((s) => this.lit(s.from));
    if (own.length) {
      const cur = Math.max(0, own.findIndex((s) => s.id === this.save.skill));
      const go = (d: number) => {
        this.save.skill = own[(cur + d + own.length) % own.length].id;
        this.snd.play(36, 0.5);
      };
      if (inp.hit('skillNext')) go(1);
      if (inp.hit('skillPrev')) go(-1);
      (['sk1', 'sk2', 'sk3', 'sk4'] as const).forEach((k, i) => {
        if (inp.hit(k) && own[i]) {
          this.save.skill = own[i].id;
          this.useSkill();
        }
      });
      if (inp.hit('skill')) this.useSkill();
    }
    if (inp.hit('eat')) this.eat();
    if (inp.hit('mount')) this.callMount();
  }
  private useSkill(): void {
    const s = SKILLS[this.save.skill];
    if (!s || !this.lit(s.from) || this.cool[s.id] > 0) {
      this.snd.play(38, 0.4);
      return;
    }
    const st = this.pl[7];
    const ok = s.id === 0 ? st <= 2 : s.id === 1 ? st <= 2 || st === 6 : st === 0 || st === 1 || st === 6;
    if (!ok || (s.id > 0 && st === 2)) return;
    this.cool[s.id] = s.cool;
    this.core.x.cast(s.id);
  }
  eat(): void {
    const it = this.save.items;
    const miss = this.save.hpMax - this.pl[10];
    if (miss < 1 && this.buff.atk > 0) return this.hud.toast('Kamu masih kenyang');
    const use = miss > 55 && it.nasi ? 'nasi' : miss > 35 && it.ikan ? 'ikan' : it.mangga && miss > 1 ? 'mangga' : it.ikan && miss > 1 ? 'ikan' : it.nasi ? 'nasi' : null;
    if (!use) return this.hud.toast(miss < 1 ? 'Nyawamu masih penuh' : 'Bekalmu habis');
    this.consume(use);
  }
  consume(use: string): void {
    const it = this.save.items;
    if (!it[use]) return;
    it[use]--;
    if (use === 'jamu') {
      this.buff.sta = 60;
      this.core.x.refill();
      this.hud.toast('Stamina tidak berkurang selama satu menit', 'hembus');
    } else {
      this.core.x.set_stats(Math.min(this.save.hpMax, this.pl[10] + (use === 'nasi' ? 70 : use === 'ikan' ? 50 : 30)), -1, -1, -1, -1, -1);
      if (use === 'nasi') {
        this.buff.atk = 120;
        this.stats();
        this.hud.toast('Seranganmu menguat selama dua menit', 'keris');
      } else if (use === 'ikan') this.hud.toast('Ikan bakar: nyawa pulih 50', 'ikan');
      else this.hud.toast('Mangga: nyawa pulih 30', 'mangga');
    }
    this.snd.play(34, 0.6);
    this.eng.parts.emit(16, { p: this.hero.center(V()), v: [0, 1.4, 0], spread: 0.9, size: 0.09, life: 1, color: [0.6, 1.6, 0.5], add: 1, shape: 0 });
  }
  callMount(): void {
    const st = this.pl[7];
    if (st >= 10 && st <= 12) return void this.core.x.unmount();
    if (this.save.finale && this.garudaId >= 0) {
      const a = this.pl[3] + 0.9;
      const [x, z] = [this.pos.x + Math.sin(a) * 6, this.pos.z + Math.cos(a) * 6];
      this.core.x.move_ent(this.garudaId, x, this.core.height(x, z), z, a + Math.PI);
      this.snd.play(61, 0.8);
      this.snd.play(62, 0.5);
      this.eng.parts.emit(40, { p: V(x, this.core.height(x, z) + 1.5, z), v: [0, 2, 0], spread: 4, size: 0.22, life: 1.3, color: [1.6, 1, 0.3], add: 1, shape: 3 });
      return;
    }
    if (this.horseId < 0) return this.hud.toast('Kamu belum punya tunggangan. Cari kuda di Padang Sabana.');
    this.snd.play(61, 0.8);
    this.core.x.call_mount(this.horseId, Math.sin(this.cam.yaw), Math.cos(this.cam.yaw));
  }
  spawnGaruda(x: number, z: number): void {
    if (this.garudaId >= 0) return;
    this.garudaId = this.core.x.spawn(KIND.GARUDA, x, this.core.height(x, z), z, 0, 0, 0);
  }

  // ------------------------------------------------------------ kejadian dari Rust
  private events(): void {
    const n = this.core.x.num_events();
    if (!n) return;
    const e = new Float32Array(this.core.f32(this.core.x.ptr_events(), n * 6));
    const P = this.eng.parts;
    const cx = this.eng.cam;
    const right = V(1, 0, 0).applyQuaternion(cx.quaternion);
    const at = V();
    for (let i = 0; i < n; i++) {
      const [code, x, y, z, a, b] = e.subarray(i * 6, i * 6 + 6);
      at.set(x, y, z);
      const d = at.distanceTo(this.pos);
      const vol = 1 / (1 + (d / 9) ** 2);
      const pan = d < 1 ? 0 : at.clone().sub(this.pos).normalize().dot(right) * 0.7;
      switch (code) {
        case 1: this.footstep(at, a, b); break;
        case 2: this.snd.play(25, 0.35); break;
        case 3: {
          this.snd.play(26, Math.min(0.9, 0.18 + a * 0.03));
          if (a > 8) this.dust(at, Math.min(16, a));
          if (a > 15) this.cam.kick(0.35);
          this.inp.rumble(Math.min(0.8, a * 0.03), 0.2, 90);
          break;
        }
        case 4:
          this.snd.play(27, 0.7);
          this.inp.rumble(0.15, 0.4, 120);
          this.flight = 0;
          break;
        case 5: this.snd.play(27, 0.3, 1.4); break;
        case 6:
          this.snd.play(b ? 24 : 45, Math.min(0.9, 0.2 + a * 0.06) * vol, b ? 0.8 : 1, pan);
          P.emit(b ? 9 : 14 + a * 2, { p: at.setY(this.core.water(x, z)), v: [0, 2.4 + a * 0.16, 0], spread: 1.5 + a * 0.07, size: 0.12, grow: 0.1, life: 0.7, grav: 9, color: [0.85, 0.95, 1], alpha: 0.7 });
          if (!b) this.eng.flash.add(1, at.clone().setY(this.core.water(x, z) + 0.05), 0, 0, 0.6, 0x9fc8d0, 0.9, 3.6);
          break;
        case 7: this.snd.play(60, 0.5); this.dust(at, 5); break;
        case 8: this.swing(at, a, vol, pan); break;
        case 9: {
          this.snd.play(29, 0.75 * vol, rnd(0.9, 1.1), pan);
          this.cam.kick(0.16);
          this.slowmo(0.06, 0.05);
          this.inp.rumble(0.45, 0.3, 80);
          P.emit(12, { p: at, spread: 5.5, size: 0.085, life: 0.28, color: [2.6, 1.5, 0.45], color2: [1.4, 0.3, 0.05], add: 1, shape: 1, drag: 5 });
          P.emit(2, { p: at, spread: 0.5, size: 0.26, grow: 1.2, life: 0.13, color: [1.1, 0.60, 0.20], add: 1 });
          break;
        }
        case 10:
          this.snd.play(43, 0.7);
          this.snd.play(29, 0.5, 0.8);
          this.hurt = 1;
          this.cam.kick(0.42);
          this.inp.rumble(0.8, 0.6, 180);
          break;
        case 11: void this.died(); break;
        case 13:
        case 23: {
          const big = code === 13 ? 0.7 : a;
          this.snd.play(30, Math.min(1, 0.7 + big * 0.2) * Math.max(0.35, vol), code === 13 ? 1.1 : 0.9, pan);
          this.cam.kick(0.45 + big * 0.3);
          this.inp.rumble(0.9, 0.6, 220);
          this.eng.flash.add(1, at.clone().setY(y + 0.12), 0, 0, 1, 0xffc27a, 0.6, 10);
          this.dust(at, 26);
          break;
        }
        case 14: this.foeDied(at, a, b); break;
        case 15: this.snd.play(39, 0.6 * vol, rnd(0.9, 1.15), pan, 0.2); break;
        case 16: this.snd.play(b || a ? 55 : 41, (a ? 0.8 : 0.5) * Math.max(0.3, vol), a ? 1.1 : 1, pan); break;
        case 17:
          this.snd.play(42, 0.7 * Math.max(0.2, vol), a === 2 ? 0.8 : 1.1, pan);
          this.boom(at, a === 2 ? 1.8 : 0.8);
          break;
        case 18:
          this.slowmo(0.32, 0.95);
          this.snd.play(32, 0.5, 1.4);
          this.hud.banner('Hindaran tepat', '', 900);
          break;
        case 19: this.hud.toast('Kehabisan tenaga', 'guling'); break;
        case 20: this.snd.play(44, Math.min(0.55, 0.18 + a * 0.03) * vol, rnd(0.9, 1.1), pan); if (a > 6) this.dust(at, 2); break;
        case 21:
          this.hud.toast('Kamu terseret arus ke daratan', 'perahu');
          this.fade = 1;
          this.cam.snap(this.pos, this.cam.yaw);
          break;
        case 22: if (a === 5) this.snd.play(b === 2 ? 55 : 28, 0.6, 0.6); else this.snd.play(28, 0.25 * vol, 0.55, pan); break;
        case 24:
          this.snd.play(55, 1);
          this.cam.kick(1);
          this.inp.rumble(1, 1, 700);
          this.eng.flash.add(1, at.clone().setY(y + 0.4), 0, 0, 2, 0xff6a2a, 1.4, 16);
          if (a > 0) this.hud.banner(a === 1 ? 'Buto Kala murka' : 'Tubuh Buto Kala retak', '', 2200);
          break;
        case 25: {
          const m: Record<number, number> = { 10: 47, 11: 48, 12: 49, 13: 50, 15: 51 };
          if (m[a]) this.snd.play(m[a], 0.42 * vol, rnd(0.9, 1.12), pan, 1.2);
          break;
        }
        case 26: this.castFx(at, a); break;
      }
    }
  }
  private dust(p: THREE.Vector3, n: number): void {
    const k = this.core.x.ground_kind(p.x, p.z);
    const c: [number, number, number] = k === 1 ? [0.75, 0.62, 0.42] : k === 4 ? [0.16, 0.14, 0.14] : k === 3 ? [0.46, 0.33, 0.2] : [0.42, 0.42, 0.26];
    this.eng.parts.emit(n, { p: p.clone().setY(p.y + 0.12), v: [0, 0.7, 0], spread: 1.1 + n * 0.09, size: 0.18, grow: 0.85, life: 0.75, color: c, shape: 2, drag: 2.6, alpha: 0.34 });
  }
  boom(p: THREE.Vector3, s: number): void {
    this.eng.parts.emit(16 * s, { p, v: [0, 1.5, 0], spread: 4.4 * s, size: 0.32 * s, grow: 0.5, life: 0.40, color: [0.92, 0.32, 0.07], color2: [0.42, 0.04, 0.01], add: 1, drag: 3.2 });
    this.eng.parts.emit(9 * s, { p, v: [0, 1.8, 0], spread: 1.6 * s, size: 0.5 * s, grow: 1.1, life: 1.3, color: [0.12, 0.10, 0.10], shape: 2, drag: 1.5, alpha: 0.5 });
    if (p.distanceTo(this.pos) < 16) this.cam.kick(0.3 * s);
  }
  private footstep(p: THREE.Vector3, sp: number, on: number): void {
    const v = Math.min(0.5, 0.12 + sp * 0.035);
    if (on === -2) return this.snd.play(24, 0.35, rnd(0.8, 1.1));
    if (this.pl[22] > 0.12) {
      this.eng.parts.emit(5, { p: p.clone().setY(this.core.water(p.x, p.z)), v: [0, 1.6, 0], spread: 0.9, size: 0.07, life: 0.4, grav: 8, color: [0.85, 0.95, 1], alpha: 0.6 });
      return this.snd.play(24, v * 1.3, rnd(0.85, 1.2));
    }
    let id: number;
    if (on >= 0) {
      const n = this.eng.shapes[on] ?? '';
      id = n === 'pulau_langit' ? 20 : /candi|gapura|arca|tembok|pilar|altar|sanggar|batu|mercu|sumur/.test(n) ? 22 : 23;
    } else {
      const k = this.core.x.ground_kind(p.x, p.z);
      id = [20, 21, 22, 21, 21, 24][k];
      if (sp > 7) this.dust(p, 2);
    }
    this.snd.play(id, v, rnd(0.88, 1.14));
  }
  private swing(p: THREE.Vector3, k: number, vol: number, pan: number): void {
    if (k <= 3) {
      this.snd.play(28, 0.5, [1, 1.12, 0.8, 0.7][k]);
      const yaw = this.pl[3];
      const y = p.y + [1.05, 1.0, 0.95, 0.9][k];
      const tilt = [0.42, -0.38, 1.35, 0][k];
      const c = this.buff.atk > 0 ? 0xff9a4a : 0xfff0d0;
      this.eng.flash.add(0, V(p.x, y, p.z), yaw, tilt, k === 2 ? 1.25 : 1.05, c, k === 3 ? 0.36 : 0.24);
      if (k === 3) {
        this.eng.flash.add(0, V(p.x, y, p.z), yaw + 2.1, 0, 1.45, c, 0.4);
        this.eng.flash.add(0, V(p.x, y, p.z), yaw + 4.2, 0, 1.45, c, 0.44);
      }
    } else this.snd.play(28, 0.55 * vol, k === 6 ? 0.45 : 0.75, pan);
  }
  private castFx(p: THREE.Vector3, k: number): void {
    const P = this.eng.parts;
    const c = p.clone().setY(p.y + 0.6);
    if (k === 0) {
      this.snd.play(62, 0.9);
      P.emit(46, { p: c, v: [0, 9, 0], spread: 2.6, size: 0.16, life: 1.1, color: [1.1, 1.5, 1.4], add: 1, shape: 1, jitter: 1.4 });
      this.eng.flash.add(1, p.clone().setY(p.y + 0.2), 0, 0, 1.2, 0xbdf0e0, 0.8, 7);
      this.cam.kick(0.3);
    } else if (k === 1) {
      this.snd.play(34, 0.9);
      P.emit(44, { p: c, v: [0, 1.8, 0], spread: 1.5, size: 0.13, life: 1.5, color: [0.5, 1.7, 1.5], add: 1, jitter: 1 });
      this.eng.flash.add(1, p.clone().setY(p.y + 0.15), 0, 0, 0.8, 0x7fe0d0, 1, 3.4);
    } else if (k === 2) {
      this.snd.play(41, 0.95, 0.8);
      this.snd.play(28, 0.7, 0.6);
      this.cam.kick(0.25);
    } else {
      this.snd.play(30, 1);
      this.eng.flash.add(1, p.clone().setY(p.y + 0.15), 0, 0, 1.4, 0xe8b465, 0.75, 13);
      this.eng.flash.add(1, p.clone().setY(p.y + 0.2), 0, 0, 0.6, 0xfff0c0, 0.6, 9);
      this.dust(p, 34);
      this.cam.kick(0.8);
    }
    this.inp.rumble(0.7, 0.5, 260);
  }
  private foeDied(p: THREE.Vector3, kind: number, id: number): void {
    this.snd.play(40, 0.8);
    this.eng.parts.emit(26, { p: p.clone().setY(p.y + 0.8), v: [0, 1.5, 0], spread: 2.4, size: 0.24, grow: 0.5, life: 1.1, color: [0.30, 0.18, 0.36], shape: 2, drag: 2, alpha: 0.55 });
    this.eng.parts.emit(14, { p: p.clone().setY(p.y + 0.9), v: [0, 2.6, 0], spread: 2.2, size: 0.11, life: 1.2, color: [2, 1.2, 0.4], add: 1, shape: 3, grav: 1.5 });
    if (this.lock === id) this.lock = -1;
    this.wild = this.wild.filter((w) => w !== id);
    if (kind === KIND.KALA) return this.trials.bossDead(p);
    const n = kind === KIND.BUTO ? 9 : kind === KIND.API ? 4 : 3;
    this.drop('kepeng', 3 + Math.round(Math.random() * n), p, Math.min(6, n));
    if (Math.random() < (kind === KIND.BUTO ? 0.9 : 0.28)) this.drop('mangga', 1, p, 1);
    this.campIds.forEach((s, i) => {
      if (s.delete(id) && s.size === 0) {
        this.save.camps.push(i);
        this.snd.play(57, 0.7);
        this.hud.banner('Kemah dibersihkan', 'Peti mereka tidak terkunci lagi');
        this.questEvent('camp', i);
        this.persist();
      }
    });
    this.trials.foeDead(id);
  }
  drop(kind: Pickup['kind'], total: number, p: THREE.Vector3, pieces = 1): void {
    for (let i = 0; i < pieces; i++) {
      const m = this.mesh(kind === 'kepeng' ? 'kepeng' : 'buah', false);
      const a = Math.random() * 6.28;
      this.pick.push({ kind, n: Math.max(1, Math.round(total / pieces)), p: p.clone().setY(p.y + 0.8), v: V(Math.cos(a) * rnd(1, 3), rnd(4, 6.5), Math.sin(a) * rnd(1, 3)), t: 0, mesh: m });
    }
  }
  private async died(): Promise<void> {
    if (this.mode !== 'main') return;
    this.mode = 'adegan';
    this.lock = -1;
    this.snd.play(38, 0.9, 0.5);
    this.slowmo(0.35, 1.6);
    this.trials.cancel();
    this.angling.stop();
    await this.wait(1.7);
    this.fadeWant = 1;
    this.hud.banner('Kabut menelanmu', 'Cahaya lentera terdekat memanggilmu kembali', 2600);
    await this.wait(1.5);
    // Bangun di sanggar menyala terdekat, atau di kampung.
    let best: [number, number, number] = [-190, 0, 598];
    let bd = Math.hypot(this.pos.x + 190, this.pos.z - 598);
    for (const id of this.save.shrines) {
      if (id === 'kawah') continue;
      const [x, y, z] = this.eng.layout.shrines[id];
      const d = Math.hypot(this.pos.x - x, this.pos.z - z);
      if (d < bd) {
        bd = d;
        best = [x + 11, y, z + 3];
      }
    }
    this.save.kepeng = Math.floor(this.save.kepeng * 0.9);
    // Pengepung liar bubar, supaya pemain tidak bangun di tengah serangan.
    for (const id of this.wild) this.core.x.despawn(id);
    this.wild = [];
    this.nightSpawn = 60;
    this.core.x.revive();
    this.core.x.teleport(best[0], this.core.x.floor_y(best[0], this.core.height(best[0], best[2]) + 1.5, best[2]) + 0.1, best[2], 0);
    this.eclipseWant = 0;
    await this.wait(0.35);
    this.readPlayer(0);
    this.cam.snap(this.pos, 0.6);
    this.fadeWant = 0;
    this.mode = 'main';
    this.persist();
  }

  /** Jeda berbasis waktu permainan nyata. */
  wait(sec: number): Promise<void> {
    return new Promise((r) => this.waits.push({ t: sec, r }));
  }
  private waits: { t: number; r: () => void }[] = [];
  tickWaits(dt: number): void {
    for (const w of [...this.waits]) {
      w.t -= dt;
      if (w.t <= 0) {
        this.waits.splice(this.waits.indexOf(w), 1);
        w.r();
      }
    }
  }

  // ------------------------------------------------------------ dunia
  private world(dt: number, cut: boolean): void {
    const p = this.pos;
    const t = U.uTime.value;
    const st = this.pl[7];
    this.quake = Math.max(0, this.quake - dt);
    for (let i = 0; i < 4; i++) this.cool[i] = Math.max(0, this.cool[i] - dt);
    if (this.buff.atk > 0 && (this.buff.atk -= dt) <= 0) this.stats();
    if (this.buff.sta > 0) {
      this.buff.sta -= dt;
      this.core.x.refill();
    }
    if (st === 4 && this.lit('mercu')) this.core.x.refill();

    // Bulu Garuda.
    for (const f of this.feather) {
      const got = this.save.feathers.includes(f.i);
      const d = f.p.distanceTo(p);
      f.m.visible = !got && d < 190;
      if (!f.m.visible) continue;
      f.m.position.y = f.p.y + 0.55 + Math.sin(t * 1.8 + f.i) * 0.14;
      f.m.rotation.set(0.25, t * 1.5 + f.i, 0);
      if (Math.random() < dt * 5 && d < 60) this.eng.parts.emit(1, { p: f.m.position, jitter: 0.5, v: [0, 0.4, 0], size: 0.07, life: 1.1, color: [2.4, 1.6, 0.5], add: 1 });
      if (d < 1.9 && !cut) {
        this.save.feathers.push(f.i);
        this.snd.play(32, 0.95);
        this.inp.rumble(0.2, 0.5, 160);
        this.eng.parts.emit(30, { p: f.m.position, spread: 2.6, size: 0.10, life: 1, color: [2.4, 1.5, 0.4], add: 1, shape: 3, drag: 2 });
        const n = this.save.feathers.length - this.save.offered;
        this.hud.toast(`Bulu Garuda (${this.save.feathers.length} dari ${FEATHERS.length})`, 'bulu');
        if (n >= 3 && !this.tut.altar) {
          this.tut.altar = true;
          this.hud.banner('Tiga bulu terkumpul', 'Persembahkan di altar Candi Purnama untuk menguatkan tubuhmu', 5200);
        }
      }
    }
    // Peti.
    for (const c of this.chest) {
      const vis = c.p.distanceTo(p) < 120;
      c.base.visible = c.lid.visible = vis;
      const open = this.opened(c.key);
      c.open += ((open ? 1 : 0) - c.open) * (1 - Math.exp(-6 * dt));
      c.lid.rotation.x = -1.75 * c.open;
    }
    // Lentera.
    for (const [id, l] of this.lantern) {
      l.want = this.lit(id) ? 1 : 0;
      l.glow.value += (l.want * 1.0 - l.glow.value) * (1 - Math.exp(-1.6 * dt));
      l.beam.k.value = l.glow.value * 0.62;
      if (l.glow.value > 0.05 && l.p.distanceTo(p) < 90) {
        this.eng.lamps.push({ p: V(l.p.x, l.p.y + 1.6, l.p.z), r: 20, c: new THREE.Color(3.2, 1.7, 0.6), k: l.glow.value });
        if (Math.random() < dt * 9) this.eng.parts.emit(1, { p: V(l.p.x, l.p.y + 2, l.p.z), jitter: 1.4, v: [0, 1.1, 0], spread: 0.3, size: 0.09, life: 2, color: [2.6, 1.3, 0.4], add: 1 });
      }
    }
    this.pickups(dt);
    this.shots(dt);
    this.fires(dt);
    this.ambient(dt);
    this.findSpot(cut);
    this.trials.update(dt);
    this.angling.update(dt);
    this.regionCheck();
    this.night(dt);
    this.questTick();
    if (st === 2) {
      this.flight += dt;
      if (this.flight > 1.2 && this.vel.length() > 13 && Math.random() < dt * 26) this.eng.parts.emit(1, { p: V(p.x, p.y + 1.6, p.z), jitter: 2.6, v: [this.vel.x * 0.2, 0, this.vel.z * 0.2], size: 0.12, life: 0.5, color: [0.9, 1.1, 1.2], add: 1, shape: 1, alpha: 0.5 });
    }
  }

  private pickups(dt: number): void {
    const p = this.pos;
    this.pick = this.pick.filter((q) => {
      q.t += dt;
      if (!q.still) {
        q.v.y -= 16 * dt;
        q.p.addScaledVector(q.v, dt);
        const g = this.core.x.floor_y(q.p.x, q.p.y + 0.4, q.p.z) + 0.24;
        if (q.p.y < g) {
          q.p.y = g;
          q.v.set(q.v.x * 0.5, Math.abs(q.v.y) * 0.32, q.v.z * 0.5);
        }
      }
      const c = V(p.x, p.y + 0.8, p.z);
      const d = q.p.distanceTo(c);
      if (q.t > 0.55 && d < 5.2) {
        q.p.lerp(c, 1 - Math.exp(-(9 - d) * dt));
        if (d < 0.9) {
          this.gain(q.kind, q.n);
          q.mesh.removeFromParent();
          return false;
        }
      }
      if (q.t > 90) {
        q.mesh.removeFromParent();
        return false;
      }
      q.mesh.position.copy(q.p);
      q.mesh.rotation.y += dt * 3.2;
      return true;
    });
    // Mangga matang di tanah, tumbuh lagi setelah satu hari permainan.
    for (const m of this.mango) {
      if (m.taken > 0) {
        m.taken -= dt;
        continue;
      }
      const d = m.p.distanceTo(p);
      if (d < 70 && Math.random() < dt * 0.6) this.eng.parts.emit(1, { p: m.p, jitter: 0.3, v: [0, 0.5, 0], size: 0.06, life: 0.9, color: [1.8, 1.4, 0.4], add: 1 });
      const vis = d < 75;
      let mesh = this.mangoMesh.get(m);
      if (vis && !mesh) {
        mesh = this.mangoPool.pop() ?? this.mesh('buah', false);
        mesh.visible = true;
        mesh.scale.setScalar(1.35);
        mesh.position.copy(m.p);
        this.mangoMesh.set(m, mesh);
      } else if (!vis && mesh) this.dropMango(m, mesh);
      if (d < 1.35 && mesh) {
        m.taken = 1440;
        this.dropMango(m, mesh);
        this.gain('mangga', 1);
      }
    }
  }
  private mangoMesh = new Map<object, THREE.Mesh>();
  private mangoPool: THREE.Mesh[] = [];
  private dropMango(m: object, mesh: THREE.Mesh): void {
    mesh.visible = false;
    this.mangoMesh.delete(m);
    this.mangoPool.push(mesh);
  }
  gain(kind: string, n: number): void {
    const s = this.save;
    if (kind === 'kepeng') {
      s.kepeng += n;
      this.snd.play(33, 0.6, rnd(0.95, 1.1));
    } else {
      s.items[kind] = (s.items[kind] ?? 0) + n;
      const nm: Record<string, string> = { mangga: 'Mangga', nasi: 'Nasi goreng', jamu: 'Jamu kuat', ikan: 'Ikan bakar' };
      this.hud.toast(`${nm[kind]}${n > 1 ? ` ×${n}` : ''}`, kind === 'ikan' ? 'ikan' : 'mangga');
      this.snd.play(37, 0.6);
      this.questEvent('collect', kind);
    }
  }

  /** Proyektil: bola api, sabit api, penanda meteor, cincin kejut. */
  private shotSeen = new Set<string>();
  private shots(dt: number): void {
    const n = this.core.x.num_shots();
    const d = n ? new Float32Array(this.core.f32(this.core.x.ptr_shots(), n * 10)) : null;
    const now = new Set<string>();
    for (let i = 0; i < n; i++) {
      const [k, x, y, z, vx, vy, vz, t, life, r] = d!.subarray(i * 10, i * 10 + 10);
      const p = V(x, y, z);
      if (k === 0) {
        this.eng.parts.emit(2, { p, jitter: 0.12, v: [-vx * 0.05, 0.3 - vy * 0.05, -vz * 0.05], spread: 0.5, size: 0.40, grow: -0.6, life: 0.34, color: [1.5, 0.58, 0.14], color2: [0.7, 0.08, 0.01], add: 1 });
        this.eng.lamps.push({ p, r: 9, c: FIRE, k: 1 });
      } else if (k === 1) {
        this.eng.parts.emit(7, { p, jitter: 0.95, v: [vx * 0.1, 0.5, vz * 0.1], spread: 0.9, size: 0.44, grow: -0.5, life: 0.36, color: [1.15, 0.38, 0.08], color2: [0.6, 0.06, 0.01], add: 1 });
        this.eng.flash.add(0, p, Math.atan2(vx, vz), 0.15, 1.15, 0xb8501c, 0.09);
        this.eng.lamps.push({ p, r: 13, c: FIRE, k: 1.5 });
      } else if (k === 2) {
        const key = `${x.toFixed(1)},${z.toFixed(1)}`;
        now.add(key);
        if (!this.shotSeen.has(key)) this.eng.flash.add(2, p.setY(y + 0.18), 0, 0, r, 0xff4a1e, life);
        const left = life - t;
        if (left < 0.6) this.eng.parts.emit(3, { p: V(x, y + left * 46, z), jitter: 0.4, v: [0, 6, 0], spread: 0.8, size: 0.55, grow: -0.6, life: 0.32, color: [1.2, 0.42, 0.09], color2: [0.6, 0.06, 0.01], add: 1 });
      } else if (t > 0) {
        for (let q = 0; q < 9; q++) {
          const a = Math.random() * 6.28;
          this.eng.parts.emit(1, { p: V(x + Math.cos(a) * r, y + 0.2, z + Math.sin(a) * r), v: [0, 2.6, 0], spread: 0.4, size: 0.34, life: 0.3, color: [1.1, 0.36, 0.08], add: 1 });
        }
        const key = `c${x.toFixed(1)}${z.toFixed(1)}${Math.round((t - (r - 1) / 13) * 10)}`;
        now.add(key);
        if (!this.shotSeen.has(key)) this.eng.flash.add(1, V(x, y + 0.25, z), 0, 0, Math.max(0.5, r), 0xff8a3a, 2.4, 14.6);
      }
    }
    this.shotSeen = now;
    void dt;
  }

  /** Nyala obor dan api unggun di sekitar pemain. */
  private fires(dt: number): void {
    let n = 0;
    const p = this.pos;
    for (const l of this.eng.props.lamps) {
      if (l.w !== 9 && l.w !== 11) continue;
      const d = Math.hypot(l.x - p.x, l.z - p.z);
      if (d > 58 || n > 9) continue;
      n++;
      const camp = l.w === 11 && l.y - this.core.height(l.x, l.z) < 1.5;
      if (!camp && l.w === 11) continue;
      if (Math.random() < dt * (camp ? 28 : 20)) {
        this.eng.parts.emit(1, { p: V(l.x, l.y - (camp ? 0.55 : 0.15), l.z), jitter: camp ? 0.30 : 0.07, v: [0, camp ? 1.8 : 1.2, 0], spread: 0.22, size: camp ? 0.36 : 0.21, grow: -0.3, life: 0.55, color: [0.74, 0.27, 0.055], color2: [0.42, 0.05, 0.004], add: 1 });
        if (camp && Math.random() < 0.18) this.eng.parts.emit(1, { p: V(l.x, l.y + 0.8, l.z), v: [0.3, 1.7, 0.1], spread: 0.2, size: 0.4, grow: 0.6, life: 2.4, color: [0.22, 0.21, 0.21], shape: 2, alpha: 0.32 });
      }
      if (camp) this.snd.bed('api', d < 16 ? 0.16 * (1 - d / 16) : 0);
    }
    if (!n) this.snd.bed('api', 0);
  }

  private ambient(dt: number): void {
    const p = this.pos;
    const night = U.uNight.value;
    const h = this.core.height(p.x, p.z);
    const c = this.core.x;
    const jungle = c.region(0, p.x, p.z);
    const ash = c.region(2, p.x, p.z);
    const wl = this.core.water(p.x, p.z);
    const P = this.eng.parts;
    if (night > 0.5 && ash < 0.4 && h > 1 && this.storm < 0.3 && Math.random() < dt * 7) {
      const a = Math.random() * 6.28;
      const r = rnd(3, 17);
      const [x, z] = [p.x + Math.cos(a) * r, p.z + Math.sin(a) * r];
      P.emit(1, { p: V(x, this.core.height(x, z) + rnd(0.3, 1.8), z), v: [0, 0.12, 0], spread: 0.35, size: 0.075, life: 3.2, color: [1.5, 2.2, 0.5], add: 1 });
    }
    if (night < 0.5 && Math.random() < dt * (jungle > 0.4 ? 5 : 2)) {
      const a = Math.random() * 6.28;
      const r = rnd(4, 18);
      P.emit(1, { p: V(p.x + Math.cos(a) * r, Math.max(p.y, h) + rnd(2, 7), p.z + Math.sin(a) * r), v: [U.uWind.value.x * 1.1, -0.55, U.uWind.value.y * 1.1], spread: 0.4, size: 0.075, life: 5, color: ash > 0.4 ? [0.2, 0.19, 0.19] : jungle > 0.4 ? [0.2, 0.42, 0.1] : [0.75, 0.6, 0.28], shape: 3 });
    }
    if (ash > 0.5 && Math.random() < dt * 9) {
      const a = Math.random() * 6.28;
      P.emit(1, { p: V(p.x + Math.cos(a) * rnd(2, 15), p.y + rnd(0, 5), p.z + Math.sin(a) * rnd(2, 15)), v: [0.4, 0.9, 0.2], spread: 0.5, size: 0.05, life: 2.6, color: [3, 0.9, 0.2], add: 1 });
    }
    if (this.storm > 0.25 && Math.random() < dt * 40 * this.storm) {
      const a = Math.random() * 6.28;
      const r = rnd(1, 11);
      const [x, z] = [p.x + Math.cos(a) * r, p.z + Math.sin(a) * r];
      P.emit(1, { p: V(x, Math.max(this.core.height(x, z), this.core.water(x, z)) + 0.05, z), v: [0, 1.4, 0], spread: 0.4, size: 0.05, life: 0.25, grav: 8, color: [0.85, 0.95, 1], alpha: 0.55 });
    }
    // Suara alam mengikuti tempat.
    const high = Math.min(1, Math.max(0, (p.y - 40) / 160));
    this.snd.bed('angin', 0.05 + high * 0.16 + this.storm * 0.2);
    const sea = Math.abs(h) < 9 && wl < 0.8 ? 1 - Math.min(1, Math.abs(h) / 9) : 0;
    this.snd.bed('laut', h < 0 ? 0.3 : sea * 0.32);
    this.snd.bed('hujan', this.storm * 0.42);
    const st = this.pl[7];
    this.snd.bed('terbang', st === 2 || st === 12 ? Math.min(0.4, this.vel.length() * 0.018) : 0);
    this.snd.bed('air', this.riverNear());
    if (Math.random() < dt * (night > 0.5 ? 0.5 : jungle > 0.4 ? 0.55 : 0.2) && this.storm < 0.4 && h > 0) this.snd.play(night > 0.5 ? 54 : Math.random() < 0.5 ? 52 : 53, rnd(0.08, 0.3), rnd(0.85, 1.25), rnd(-0.9, 0.9));

    // Burung melingkar, ikan karang, kupu-kupu.
    const t = U.uTime.value;
    const B = this.eng.birds;
    B.items.forEach((b, i) => {
      const g = i % 2;
      const cx = g ? p.x + 120 : p.x - 90;
      const cz = g ? p.z - 90 : p.z + 130;
      const r = 34 + (i % 7) * 7 + g * 16;
      const w = (0.16 + (i % 3) * 0.018) * (g ? 1 : -1);
      const a = t * w + i * 0.33 + g * 2;
      b.x += (cx + Math.cos(a) * r - b.x) * (b.y < -50 ? 1 : 0.02);
      b.z += (cz + Math.sin(a) * r - b.z) * (b.y < -50 ? 1 : 0.02);
      b.y = Math.max(h, 0) + 30 + Math.sin(t * 0.3 + i) * 4 + (i % 5) * 2.4;
      b.yaw = Math.atan2(-Math.sin(a) * w, Math.cos(a) * w);
      b.s = 1.6;
    });
    B.commit(night > 0.6 || this.storm > 0.6 ? 0 : B.items.length);
    const F = this.eng.fish;
    if (h < 3) {
      for (const f of F.items) {
        const d = Math.hypot(f.x - p.x, f.z - p.z);
        if (d > 26 || f.y < -90) {
          const a = Math.random() * 6.28;
          const r = rnd(6, 24);
          f.x = p.x + Math.cos(a) * r;
          f.z = p.z + Math.sin(a) * r;
          const g = this.core.height(f.x, f.z);
          f.y = g < -1.4 ? rnd(g + 0.4, -0.7) : -95;
          f.s = rnd(0.7, 1.6);
          f.yaw = a;
          continue;
        }
        f.yaw += Math.sin(t * 0.7 + f.ph) * dt * 1.4 + (d < 2.6 ? dt * 6 : 0);
        const sp = d < 3 ? 3.4 : 0.9;
        f.x += Math.sin(f.yaw) * sp * dt;
        f.z += Math.cos(f.yaw) * sp * dt;
        if (this.core.height(f.x, f.z) > f.y - 0.25) f.yaw += dt * 5;
      }
      F.commit();
    } else F.commit(0);
    const K = this.eng.butterflies;
    if (night < 0.4 && h > 1.5 && ash < 0.4 && this.storm < 0.3) {
      for (const f of K.items) {
        const d = Math.hypot(f.x - p.x, f.z - p.z);
        if (d > 22 || f.y < -50) {
          const a = Math.random() * 6.28;
          f.x = p.x + Math.cos(a) * 14;
          f.z = p.z + Math.sin(a) * 14;
        }
        f.yaw += Math.sin(t * 1.3 + f.ph) * dt * 3;
        f.x += Math.sin(f.yaw) * dt * 1.2;
        f.z += Math.cos(f.yaw) * dt * 1.2;
        f.y = this.core.height(f.x, f.z) + 0.8 + Math.sin(t * 2.1 + f.ph) * 0.35;
        f.s = 1.2;
      }
      K.commit();
    } else K.commit(0);
  }
  private riverNear(): number {
    const r = this.eng.layout.river;
    const p = this.pos;
    let best = 1e9;
    for (let i = this.stepK % 8; i < r.length; i += 32) best = Math.min(best, (r[i - (i % 4)] - p.x) ** 2 + (r[i - (i % 4) + 1] - p.z) ** 2);
    this.stepK += 4;
    const d = Math.sqrt(best);
    return d < 46 ? 0.24 * (1 - d / 46) : 0;
  }

  // ------------------------------------------------------------ interaksi
  private findSpot(cut: boolean): void {
    const p = this.pos;
    const st = this.pl[7];
    let best: Spot | null = null;
    let bd = 1e9;
    const add = (s: Spot) => {
      const d = Math.hypot(s.x - p.x, (s.y - p.y) * 0.7, s.z - p.z);
      if (d < s.r && d - (s.bias ?? 0) < bd) {
        bd = d - (s.bias ?? 0);
        best = s;
      }
    };
    if (!cut && st !== 8 && !this.ui.open) {
      if (st >= 10 && st <= 12) {
        best = { x: p.x, y: p.y, z: p.z, r: 1, text: 'Turun', icon: 'lompat', run: () => this.core.x.unmount() };
      } else if (st === 0 || st === 1 || st === 4) {
        for (const v of this.crew.views.values()) {
          const q = v.pos;
          if (v.kind === KIND.WARGA) {
            const n = this.npcOf.get(v.id);
            if (n) add({ x: q.x, y: q.y, z: q.z, r: 2.9, text: `Bicara dengan ${n.name}`, icon: 'bicara', bias: 0.6, run: () => void this.talk(n) });
          } else if (v.kind === KIND.KUDA) add({ x: q.x, y: q.y, z: q.z, r: 3, text: 'Tunggangi kuda', icon: 'kuda', run: () => this.rideHorse(v.id) });
          else if (v.kind === KIND.PERAHU) add({ x: q.x, y: p.y, z: q.z, r: 5, text: 'Naik perahu', icon: 'perahu', run: () => this.core.x.mount(v.id) });
          else if (v.kind === KIND.GARUDA) add({ x: q.x, y: q.y, z: q.z, r: 6, text: 'Terbang bersama Garuda', icon: 'garuda', run: () => this.rideGaruda(v.id) });
          else if (v.kind === KIND.KAMBING && this.goats.has(v.id)) add({ x: q.x, y: q.y, z: q.z, r: 2.7, text: 'Tangkap kambing', icon: 'tangan', bias: 2, run: () => this.catchGoat(v) });
        }
        for (const c of this.chest) {
          if (this.opened(c.key)) continue;
          const locked = c.camp >= 0 && !this.save.camps.includes(c.camp);
          add({ x: c.p.x, y: c.p.y, z: c.p.z, r: 2.1, text: locked ? 'Peti terkunci. Kalahkan penjaganya' : 'Buka peti', icon: 'peti', run: () => (locked ? this.snd.play(38, 0.6) : this.openChest(c)) });
        }
        this.eng.layout.towers.forEach(([x, y, z], i) => {
          if (!this.save.towers.includes(i)) add({ x, y: y + 11.2, z, r: 3.4, text: 'Kibarkan panji menara', icon: 'menara', run: () => this.raise(i) });
        });
        const [cx, cz] = this.eng.layout.candi;
        add({ x: cx, y: this.core.height(cx, cz + 40), z: cz + 40, r: 4.2, text: 'Persembahkan bulu Garuda', icon: 'bulu', run: () => this.onAltar() });
        this.eng.layout.camps.forEach(([x, y, z], i) => {
          if (this.save.camps.includes(i)) add({ x, y, z, r: 2.8, text: 'Beristirahat di api unggun', icon: 'api', run: () => this.onRest('api unggun') });
        });
        for (const s of this.trials.spots()) add(s);
        for (const s of this.angling.spots()) add(s);
      }
    }
    this.spot = best;
  }
  private rideHorse(id: number): void {
    this.core.x.mount(id);
    this.snd.play(50, 0.5);
    if (this.horseId !== id) {
      this.horseId = id;
      if (!this.save.horse) {
        this.save.horse = true;
        this.hud.banner('Kuda sabana mau ikut denganmu', 'Bersiul untuk memanggilnya kapan saja', 4200);
        this.refreshTouch();
      }
    }
  }
  private rideGaruda(id: number): void {
    this.core.x.mount(id);
    this.snd.play(62, 0.9);
    this.snd.play(27, 0.7, 0.7);
  }
  private catchGoat(v: View): void {
    this.goats.delete(v.id);
    this.eng.parts.emit(18, { p: v.pos.clone().setY(v.pos.y + 0.5), spread: 1.4, size: 0.24, grow: 0.5, life: 0.8, color: [0.95, 0.9, 0.8], shape: 2, alpha: 0.6 });
    this.core.x.despawn(v.id);
    this.snd.play(47, 0.6);
    this.questEvent('goats', 0);
  }
  private goatSync(): void {
    const q = this.save.quests.kambing;
    const want = q && !q.done && q.step === 0 ? 3 - q.n : 0;
    const at = [[-706, 96], [-836, -22], [-900, 92]];
    for (let i = this.goats.size; i < want; i++) {
      const [x, z] = at[i];
      this.goats.add(this.core.x.spawn(KIND.KAMBING, x, this.core.height(x, z), z, i, 0, 0));
    }
  }
  private openChest(c: (typeof this.chest)[number]): void {
    const n = +c.key.slice(1);
    (c.key[0] === 'p' ? this.save.chests : this.save.campChests).push(n);
    this.snd.play(58, 0.8);
    setTimeout(() => {
      this.snd.play(32, 0.6, 0.8);
      const p = c.p.clone().setY(c.p.y + 0.5);
      this.eng.parts.emit(26, { p, v: [0, 3, 0], spread: 1.3, size: 0.10, life: 1.1, color: [2.4, 1.6, 0.5], add: 1 });
      this.drop('kepeng', c.kepeng, p, 7);
      if (c.item) this.gain(c.item, 1);
      this.persist();
    }, 420);
  }
  private raise(i: number): void {
    this.save.towers.push(i);
    this.snd.play(57, 0.8);
    this.snd.play(27, 0.6);
    const [x, , z] = this.eng.layout.towers[i];
    this.eng.parts.emit(40, { p: this.hero.center(V()), v: [0, 3, 0], spread: 2.5, size: 0.12, life: 1.4, color: [2, 0.7, 0.4], add: 1, shape: 3 });
    this.hud.banner('Panji menara berkibar', 'Tempat di sekitarnya kini tercatat di peta', 4000);
    void x;
    void z;
    this.persist();
  }

  /** Pelajaran awal: satu petunjuk tampil sampai pemain melakukannya. */
  private lesson(dt: number): void {
    const s = this.save;
    const st = this.pl[7];
    const t = this.inp.device === 'touch';
    const k = (a: Parameters<typeof keycap>[1]) => keycap(this.inp, a);
    const L: { id: string; when: boolean; text: string; done: boolean }[] = [
      { id: 'gerak', when: true, text: t ? 'Geser sisi kiri layar untuk berjalan' : `${k('move')} untuk berjalan`, done: this.vel.length() > 3 },
      { id: 'kamera', when: true, text: t ? 'Geser sisi kanan layar untuk melihat sekeliling' : `${k('look')} untuk melihat sekeliling`, done: Math.abs(this.inp.look.x) > 0.004 },
      { id: 'lari', when: true, text: t ? 'Dorong stik sampai keluar lingkaran untuk berlari kencang' : `Tahan ${k('sprint')} untuk berlari kencang`, done: this.pl[15] > 7.4 },
      { id: 'tempur', when: !!s.quests.utama && this.battle > 0, text: t ? 'Tombol keris menyerang, tombol lingkar menghindar' : `${k('attack')} menyerang, ${k('dodge')} menghindar`, done: st === 6 },
      { id: 'terbang', when: this.lit('pesisir') && this.mode === 'main', text: t ? 'Lompat dari tempat tinggi, lalu tekan lompat lagi untuk terbang' : `Lompat dari tempat tinggi, lalu tekan ${k('jump')} lagi untuk terbang`, done: st === 2 && this.flight > 1.5 },
      { id: 'jurus', when: this.lit('pesisir') && SKILLS.some((x) => this.lit(x.from)), text: t ? 'Tombol di atas keris memakai jurus barumu' : `${k('skill')} memakai jurus, ${k('skillNext')} menggantinya`, done: this.cool.some((c) => c > 0) },
      { id: 'pancing', when: this.lit('pesisir') && (this.angling.busy || this.angling.near() >= 0), text: 'Riak yang berputar menandai kawanan ikan. Kamu bisa memancing dari tepinya', done: this.angling.busy },
    ];
    const cur = L.find((l) => l.when && !s.lessons.includes(l.id));
    if (cur && this.mode === 'main' && !this.ui.open) {
      this.lessonT += dt;
      if (cur.done || this.lessonT > 26) {
        if (this.lessonT > 0.7) {
          s.lessons.push(cur.id);
          this.lessonT = 0;
          if (cur.done) this.snd.play(37, 0.4, 1.2);
        }
      }
      this.hud.hint(this.lessonT > 0.5 ? cur.text : null);
    } else this.hud.hint(null);
  }
  private lessonT = 0;

  // ------------------------------------------------------------ warga dan misi
  npcAt(id: string): THREE.Vector3 {
    const e = this.npc.get(id)!;
    this.core.x.locate(e);
    const r = this.core.f32(this.core.x.ptr_ray(), 4);
    return V(r[0], r[1], r[2]);
  }
  private view(id: string): View | null {
    return this.crew.views.get(this.npc.get(id)!) ?? null;
  }
  /** Percakapan: kamera menyorot lawan bicara dari balik bahu, dan dunia tetap berjalan bila tidak ada bahaya. */
  private async talk(n: NpcInfo): Promise<void> {
    const p = this.npcAt(n.id);
    const to = p.clone().sub(this.pos).setY(0).normalize();
    this.chat = !this.nearFoe(30);
    this.core.x.teleport(this.pos.x, this.pos.y, this.pos.z, Math.atan2(to.x, to.z));
    this.frameTalk(p, to, n.model === 'bocah' ? 1.0 : 1.42);
    this.hud.bars(true);
    this.touch.show(false);
    try {
      await this.converse(n);
    } finally {
      this.chat = false;
      this.cam.cine = null;
      this.hud.bars(false);
      this.refreshTouch();
    }
  }
  private chat = false;
  private frameTalk(p: THREE.Vector3, to: THREE.Vector3, h: number): void {
    const side = V(to.z, 0, -to.x);
    const head = V(p.x, p.y + h, p.z);
    const out = this.eng.cam.aspect < 1 ? 0.6 : 1.05;
    for (const s of [1, -1]) {
      const c = this.pos.clone().addScaledVector(to, -1.25).addScaledVector(side, s * out).add(V(0, 1.7, 0));
      const d = c.clone().sub(head);
      const l = d.length();
      d.normalize();
      // Sisi yang terhalang dinding atau tiang dilewati; bila keduanya terhalang, kamera biasa tetap dipakai.
      if (this.core.ray(head.x + d.x * 0.4, head.y + d.y * 0.4, head.z + d.z * 0.4, d.x, d.y, d.z, l - 0.4) !== null) continue;
      this.cam.cine = { pos: c, look: head.clone().addScaledVector(to, -0.3).add(V(0, -0.40, 0)), k: 6 };
      return;
    }
  }
  private async converse(n: NpcInfo): Promise<void> {
    const S = this.save.quests;
    const v = this.view(n.id);
    const hum = () => {
      if (v) v.talk = 2.4;
      this.snd.play(37, 0.18, n.model === 'kakek' ? 0.6 : n.model === 'bocah' ? 1.6 : 1);
    };
    this.persist();
    // Langkah misi yang menunggu percakapan dengan warga ini.
    for (const q of QUESTS) {
      const s = S[q.id];
      const step = s && !s.done ? q.steps[s.step] : null;
      if (step?.k === 'talk' && step.npc === n.id) {
        await this.ui.dialog(step.lines, n.name, [], hum);
        if (q.id === 'mangga') this.save.items.mangga = Math.max(0, this.save.items.mangga - 5);
        this.advance(q);
        return;
      }
    }
    const offer = QUESTS.find((q) => q.giver === n.id && !S[q.id] && (!q.need || this.lit(q.need as ShrineId)));
    if (offer) {
      const r = await this.ui.dialog(offer.offer, n.name, offer.main ? ['Aku siap'] : ['Baik, aku bantu', 'Nanti dulu'], hum);
      if (r === 0) this.accept(offer);
      return;
    }
    const line = n.chat[Math.floor(Math.random() * n.chat.length)];
    if (n.id === 'sari') {
      const r = await this.ui.dialog(line.map((t) => ({ t })), n.name, ['Lihat dagangan', 'Tidak dulu'], hum);
      if (r === 0) this.onShop();
      return;
    }
    await this.ui.dialog(line.map((t) => ({ t })), n.name, [], hum);
  }
  accept(q: Quest): void {
    this.save.quests[q.id] = { step: 0, n: 0, done: false };
    this.save.tracked = q.id;
    this.snd.play(57, 0.55);
    this.hud.banner(q.title, q.steps[0].text, 3600);
    this.stats();
    this.goatSync();
    if (q.id === 'utama') this.hud.toast('Keris Kakek Wira', 'keris');
    if (q.id === 'mangga') this.save.quests.mangga.n = Math.min(5, this.save.items.mangga);
    this.questTick();
    this.persist();
  }
  advance(q: Quest): void {
    const s = this.save.quests[q.id];
    s.step++;
    s.n = 0;
    if (s.step >= q.steps.length) {
      s.done = true;
      const r = q.reward;
      if (r.kepeng) this.save.kepeng += r.kepeng;
      if (r.item) this.gain(r.item, 1);
      if (r.hp) this.save.hpMax += r.hp;
      if (r.sta) this.save.staMax += r.sta;
      this.stats();
      this.snd.play(59, 0.8);
      const gain = [r.kepeng ? `${r.kepeng} kepeng` : '', r.hp ? `nyawa bertambah ${r.hp}` : '', r.sta ? `stamina bertambah ${r.sta}` : ''].filter(Boolean).join(', ');
      this.hud.banner('Misi selesai', `${q.title}${gain ? `: ${gain}` : ''}`, 4200);
      const next = QUESTS.find((x) => this.save.quests[x.id] && !this.save.quests[x.id].done);
      this.save.tracked = next?.id ?? '';
      if (q.id === 'layang') this.treasure = true;
    } else {
      this.snd.play(57, 0.4);
      this.hud.toast(q.steps[s.step].text, 'misi');
    }
    this.persist();
  }
  questEvent(k: 'camp' | 'collect' | 'goats' | 'race' | 'shrine', v: number | string): void {
    for (const q of QUESTS) {
      const s = this.save.quests[q.id];
      if (!s || s.done) continue;
      const st = q.steps[s.step];
      if (st.k === 'camp' && k === 'camp' && st.i === v) this.advance(q);
      else if (st.k === 'collect' && k === 'collect' && st.item === v) {
        s.n = Math.min(st.n, this.save.items[st.item] ?? 0);
        if (s.n >= st.n) this.advance(q);
      } else if (st.k === 'goats' && k === 'goats') {
        if (++s.n >= st.n) this.advance(q);
      } else if (st.k === 'race' && k === 'race' && st.id === v) this.advance(q);
      else if (st.k === 'shrine' && k === 'shrine' && st.id === v) this.advance(q);
    }
  }
  /** Pemeriksaan pasif: kemah yang sudah bersih, tempat yang dicapai, jumlah lentera. */
  private questTick(): void {
    for (const q of QUESTS) {
      const s = this.save.quests[q.id];
      if (!s || s.done) continue;
      const st = q.steps[s.step];
      if (st.k === 'camp' && this.save.camps.includes(st.i)) this.advance(q);
      else if (st.k === 'shrine' && this.lit(st.id)) this.advance(q);
      else if (st.k === 'shrines' && this.save.shrines.filter((x) => x !== 'kawah').length >= st.n) this.advance(q);
      else if (st.k === 'collect' && (this.save.items[st.item] ?? 0) >= st.n) this.advance(q);
      else if (st.k === 'reach' && Math.hypot(this.pos.x - st.at[0], this.pos.z - st.at[1]) < st.r && (this.pl[7] === 0 || this.pl[7] === 1)) {
        this.snd.play(32, 0.7);
        this.advance(q);
      }
    }
  }
  /** Teks dan sasaran misi yang sedang dilacak. */
  objective(): { title: string; text: string; at: THREE.Vector3 | null; main: boolean } {
    const S = this.save;
    if (!S.quests.utama) return { title: 'Pagi di Kampung Muara', text: 'Temui Kakek Wira di dekat rak layangan', at: this.npcAt('kakek').add(V(0, 2, 0)), main: true };
    let q = QUESTS.find((x) => x.id === S.tracked && S.quests[x.id] && !S.quests[x.id].done);
    if (!q) q = QUESTS.find((x) => S.quests[x.id] && !S.quests[x.id].done);
    if (!q) return { title: 'Kepulauan Nusa', text: `Bulu Garuda ${S.feathers.length} dari ${FEATHERS.length}`, at: null, main: false };
    const s = S.quests[q.id];
    const st = q.steps[s.step];
    const L = this.eng.layout;
    let at: THREE.Vector3 | null = null;
    let text = st.text;
    const sh = (id: ShrineId) => {
      const l = this.lantern.get(id)!.p;
      return V(l.x, l.y + 4.6, l.z);
    };
    if (st.k === 'talk') at = this.npcAt(st.npc).add(V(0, 2.1, 0));
    else if (st.k === 'shrine') {
      at = sh(st.id);
      const extra = this.trials.hint(st.id);
      if (extra) text = extra;
    } else if (st.k === 'shrines') {
      const left = SHRINE_ORDER.filter((x) => x !== 'kawah' && !this.lit(x));
      let bd = 1e9;
      let near: ShrineId | null = null;
      for (const x of left) {
        const d = sh(x).distanceTo(this.pos);
        if (d < bd) {
          bd = d;
          near = x;
        }
      }
      if (near) at = sh(near);
      text = `${st.text} (${st.n - left.length} dari ${st.n})`;
      if (near && bd < 130) text = this.trials.hint(near) || SHRINES[near].trial;
    } else if (st.k === 'collect') text = `${st.text} (${Math.min(st.n, S.items[st.item] ?? 0)} dari ${st.n})`;
    else if (st.k === 'camp') at = V(L.camps[st.i][0], L.camps[st.i][1] + 3, L.camps[st.i][2]);
    else if (st.k === 'goats') {
      text = `${st.text} (${s.n} dari ${st.n})`;
      let bd = 1e9;
      for (const g of this.goats) {
        this.core.x.locate(g);
        const r = this.core.f32(this.core.x.ptr_ray(), 4);
        const v = V(r[0], r[1] + 1.4, r[2]);
        const d = v.distanceTo(this.pos);
        if (d < bd) {
          bd = d;
          at = v;
        }
      }
    } else if (st.k === 'reach') at = V(st.at[0], this.core.height(...st.at) + 3, st.at[1]);
    else if (st.k === 'race') {
      const [x, y, z] = L.towers[0];
      at = V(x, y + 13, z);
      const h = this.trials.hint('dimas');
      if (h) text = h;
    }
    return { title: q.title, text, at, main: !!q.main };
  }

  // ------------------------------------------------------------ suasana
  private regionCheck(): void {
    const p = this.pos;
    let name = '';
    for (const r of REGIONS)
      if (Math.hypot(p.x - r.x, p.z - r.z) < r.r) {
        name = r.name;
        break;
      }
    if (name && name !== this.region && this.mode === 'main') {
      const first = !this.save.regions.includes(name);
      if (first) {
        this.save.regions.push(name);
        this.hud.banner(name, 'Tempat baru ditemukan');
        this.snd.play(32, 0.35, 0.7);
      } else if (this.saveT > 3) this.hud.banner(name, '', 2000);
    }
    if (name || Math.random() < 0.01) this.region = name || this.region;
    if (!name) this.region = '';
  }
  private night(dt: number): void {
    // Topeng liar berkeliaran di malam hari, jauh dari kampung dan lentera menyala.
    this.nightSpawn -= dt;
    const p = this.pos;
    const isNight = U.uNight.value > 0.7;
    if (!isNight && this.wild.length) {
      for (const id of this.wild) this.core.x.despawn(id);
      this.wild = [];
    }
    if (this.nightSpawn > 0 || !isNight || !this.lit('pesisir') || this.mode !== 'main' || this.trials.busy) return;
    this.nightSpawn = rnd(50, 95);
    if (this.pl[7] !== 0 || p.y < 2 || this.wild.length > 3 || this.region === 'Kampung Muara' || this.region === 'Candi Purnama') return;
    if (this.save.shrines.some((s) => this.lantern.get(s)!.p.distanceTo(p) < 90)) return;
    const n = 1 + Math.floor(Math.random() * 3);
    const lv = 1 + Math.floor(this.save.shrines.length / 2);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      const [x, z] = [p.x + Math.cos(a) * 30, p.z + Math.sin(a) * 30];
      const y = this.core.height(x, z);
      if (y < 1 || y < this.core.water(x, z) + 0.2 || this.core.x.normal_y(x, z) < 0.8) continue;
      this.wild.push(this.spawnFoe(Math.random() < 0.25 ? KIND.API : KIND.TOPENG, x, z, 900, lv));
    }
  }
  setWeather(k: number, name: string): void {
    this.stormWant = k;
    this.weatherName = name;
  }
  private atmosphere(dt: number): void {
    if (!this.trials.freezeTime) this.hour = (this.hour + dt / 58) % 24;
    this.weatherT -= dt;
    if (this.weatherT <= 0) {
      this.weatherT = rnd(110, 260);
      const r = Math.random();
      if (r < 0.60) this.setWeather(0, 'cerah');
      else if (r < 0.80) this.setWeather(0.12, 'berawan');
      else if (r < 0.94) this.setWeather(0.55, 'hujan');
      else this.setWeather(1, 'badai');
    }
    this.storm += (this.stormWant - this.storm) * (1 - Math.exp(-0.12 * dt));
    const s = this.eclipseWant > 0 ? 0 : this.storm;
    this.eclipse += (this.eclipseWant - this.eclipse) * (1 - Math.exp(-0.9 * dt));
    if (this.eclipse < 0.004 && this.eclipseWant === 0) this.eclipse = 0;
    this.applyAir(s, dt);
    if (s > 0.8 && Math.random() < dt * 0.09) {
      U.uFlash.value = 1;
      setTimeout(() => this.snd.play(46, 0.8, rnd(0.8, 1.1)), rnd(300, 1700));
    }
    U.uFlash.value *= Math.exp(-7 * dt);
    const f = this.eng.post.final.uniforms;
    this.hurt = Math.max(0, this.hurt - dt * 2.2);
    const low = this.pl[10] / this.save.hpMax < 0.27 && this.pl[7] !== 8 ? 0.35 + 0.15 * Math.sin(U.uTime.value * 5) : 0;
    f.uHurt.value = Math.max(this.hurt * 0.8, low);
    f.uFade.value = this.fade;
    f.uDream.value = this.pl[7] === 8 ? 1 : 0;
  }
  /** Kabut, angin, ombak, dan awan sesuai cuaca serta jumlah lentera. */
  applyAir(s: number, dt: number): void {
    const lit = this.save.shrines.length;
    const lali = 1 - lit / 7;
    U.uFog.value.x = 0.00034 + 0.00034 * lali + s * 0.0011;
    U.uFog.value.y = 0.0052;
    U.uFog.value.z += ((this.lit('kabut') ? 0 : 2.3) - U.uFog.value.z) * (1 - Math.exp(-0.8 * dt));
    const cl = 0.46 + Math.sin(this.hour * 0.9) * 0.05 + s * 0.52;
    U.uCloud.value.x += (cl - U.uCloud.value.x) * (1 - Math.exp(-0.25 * dt));
    U.uCloud.value.w = 1 - U.uNight.value * 0.7;
    U.uWind.value.z += (0.8 + s * 1.9 - U.uWind.value.z) * (1 - Math.exp(-0.4 * dt));
    U.uWet.value += ((s > 0.3 ? 1 : 0) - U.uWet.value) * (1 - Math.exp(-(s > 0.3 ? 0.12 : 0.035) * dt));
    U.uSea.value = 0.85 + s * 1.15;
    this.core.x.set_env(U.uSea.value);
    this.eng.rain.set(Math.max(0, (s - 0.22) * 1.25));
    U.uPlayer.value.copy(this.pos);
    this.eng.plume.amount.value = this.lit('kawah') ? 0.25 : 1;
    // Langit kampung makin ramai layangan setiap kali lentera menyala; setelah tamat ratusan naik bersama.
    const kites = (this.mode === 'judul' || this.mode === 'pilih' ? 0.3 : this.save.finale ? 1 : 0.03 + lit * 0.05) * Math.min(1, Math.max(0, 1 - (s - 0.35) * 2.6));
    const K = this.eng.kites.up;
    K.value = this.mode === 'judul' ? kites : K.value + Math.max(-0.05 * dt, Math.min(0.022 * dt, kites - K.value));
  }
  private music(dt: number): void {
    let foe = false;
    for (const v of this.crew.views.values()) if (isFoe(v.kind) && v.st >= 2 && v.st <= 8 && v.pos.distanceTo(this.pos) < 24) foe = true;
    this.battle = foe ? 4 : Math.max(0, this.battle - dt);
    const st = this.pl[7];
    const n = U.uNight.value > 0.6;
    const m: Mood = this.trials.boss ? 'bos' : this.battle > 0 ? 'tempur' : this.region === 'Pulau Kabut' && !this.lit('kabut') ? 'kabut' : st === 2 || st === 12 ? 'terbang' : this.region === 'Kampung Muara' ? (n ? 'malam' : 'kampung') : this.region === 'Candi Purnama' ? 'candi' : n ? 'malam' : 'siang';
    this.snd.setMood(m);
    this.snd.update();
  }

  // ------------------------------------------------------------ kamera dan HUD
  private look(dt: number, talk: boolean): void {
    const lt = this.lockTarget;
    if (this.lock >= 0 && (!lt || lt.st === 9 || lt.pos.distanceTo(this.pos) > 38)) this.lock = -1;
    this.cam.lock = lt && lt.st !== 9 ? lt.pos : null;
    const st = this.pl[7];
    const mode = this.trials.boss ? 'boss' : st === 2 ? 'glide' : st === 3 ? 'climb' : st === 4 ? 'swim' : st === 10 ? 'ride' : st === 11 ? 'sail' : st === 12 ? 'fly' : 'walk';
    this.cam.update(this.core, this.inp, this.pos, this.vel, mode, dt, !talk);
  }
  private project(p: THREE.Vector3): { x: number; y: number; off: boolean; ang: number } {
    const v = p.clone().project(this.eng.cam);
    const behind = v.z > 1;
    let nx = behind ? -v.x : v.x;
    let ny = behind ? -v.y : v.y;
    const w = innerWidth;
    const h = innerHeight;
    const mx = 1 - 64 / w;
    const my = 1 - 84 / h;
    const off = behind || Math.abs(nx) > mx || Math.abs(ny) > my;
    if (off) {
      const k = Math.max(Math.abs(nx) / mx, Math.abs(ny) / my, 1e-3);
      nx /= k;
      ny /= k;
    }
    const x = (nx * 0.5 + 0.5) * w;
    let y = (-ny * 0.5 + 0.5) * h;
    // Jangan menimpa HUD di pojok kiri atas dan kanan bawah.
    if (off && x < 330 && y < 200) y = 206;
    if (off && x > w - 240 && y > h - 170) y = h - 178;
    return { x, y, off, ang: Math.atan2(-nx, -ny) };
  }

  private hudUpdate(dt: number): void {
    const s = this.save;
    const hud = this.hud;
    hud.stats(this.pl[10], s.hpMax, s.kepeng, s.feathers.length - s.offered);
    const o = this.objective();
    const dist = o.at ? Math.hypot(o.at.x - this.pos.x, o.at.z - this.pos.z) : null;
    hud.quest(o.title, o.text, dist !== null && dist > 12 ? dist : null);
    const h = Math.floor(this.hour);
    const part = h < 4 ? 'Dini hari' : h < 10 ? 'Pagi' : h < 15 ? 'Siang' : h < 18 ? 'Sore' : 'Malam';
    hud.time(this.eclipse > 0.5 ? 'Gerhana' : `${part}, ${this.weatherName}`);
    const own = SKILLS.filter((k) => this.lit(k.from));
    if (own.length && !own.some((k) => k.id === s.skill)) s.skill = own[0].id;
    const sk = own.length ? SKILLS[s.skill] : null;
    hud.skill(sk?.name ?? null, sk?.icon ?? '', sk ? this.cool[sk.id] : 0, sk?.cool ?? 1);
    const food = (s.items.mangga ?? 0) + (s.items.nasi ?? 0) + (s.items.ikan ?? 0);
    hud.food(food);
    const sp = this.spot;
    hud.prompt(sp?.text ?? null);
    const tch = this.inp.device === 'touch';
    const st = this.pl[7];
    if (tch) {
      this.touch.action(sp?.text ?? null, sp?.icon);
      this.touch.state({ skill: sk?.name ?? null, icon: sk?.icon ?? '', n: own.length, cool: sk ? this.cool[sk.id] / sk.cool : 0, food, mount: s.horse || s.finale, mountIcon: s.finale ? 'garuda' : 'kuda', dive: st === 4 || st === 3, lock: !!this.nearFoe(24) || this.lock >= 0 });
    }

    const M: Marker[] = [];
    const head = this.project(V(this.pos.x, this.pos.y + 1.2, this.pos.z));
    const k = this.pl[12] / this.pl[13];
    hud.stamina(k, this.pl[14] > 0.5, head.x + Math.min(74, innerWidth * 0.08), head.y - 60, k < 0.995 && st !== 8 && st < 10);
    if (o.at) {
      const q = this.project(o.at);
      if (dist! > 9 || q.off) M.push({ x: q.x, y: q.y, kind: o.main ? 'misi' : 'titipan', off: q.off, ang: q.ang, text: dist! > 12 ? `${Math.round(dist!)} m` : '' });
    }
    // Tanda dari peta: berdiri sendiri di samping tujuan misi, hilang saat dicapai.
    const wp = this.waypoint;
    if (wp) {
      const d = Math.hypot(wp.x - this.pos.x, wp.z - this.pos.z);
      if (d < 12) {
        this.waypoint = null;
        this.hud.toast('Kamu sampai di tanda petamu', 'misi');
      } else {
        const q = this.project(V(wp.x, Math.max(0, this.core.height(wp.x, wp.z)) + 3, wp.z));
        M.push({ x: q.x, y: q.y, kind: 'tanda', off: q.off, ang: q.ang, text: `${Math.round(d)} m` });
      }
    }
    for (const v of this.crew.views.values()) {
      const d = v.pos.distanceTo(this.pos);
      if (v.kind === KIND.WARGA) {
        const n = this.npcOf.get(v.id);
        if (!n || d > 34) continue;
        const has = QUESTS.some((q) => q.giver === n.id && !s.quests[q.id] && (!q.need || this.lit(q.need as ShrineId)));
        const q = this.project(V(v.pos.x, v.pos.y + (n.model === 'bocah' ? 1.55 : 2.0), v.pos.z));
        if (!q.off) {
          if (has && !(o.at && o.main && n.id === 'kakek')) M.push({ x: q.x, y: q.y - 12, kind: 'titipan' });
          else if (d < 9) M.push({ x: q.x, y: q.y, kind: 'teks', text: n.name });
        }
      } else if (isFoe(v.kind) && v.kind !== KIND.KALA && v.st !== 9 && d < 40) {
        const top = v.kind === KIND.BUTO ? 3.3 : v.kind === KIND.KOMODO ? 1.1 : 1.9;
        const q = this.project(V(v.pos.x, v.pos.y + top, v.pos.z));
        if (q.off) continue;
        if (v.st === 2) M.push({ x: q.x, y: q.y - 8, kind: 'waspada' });
        else if (v.hpShow > 0 || v.id === this.lock) M.push({ x: q.x, y: q.y, kind: 'musuh', v: v.hp });
      }
    }
    const lt = this.lockTarget;
    if (lt) {
      const q = this.project(V(lt.pos.x, lt.pos.y + (lt.kind === KIND.KALA ? 3.6 : lt.kind === KIND.BUTO ? 1.5 : 0.9), lt.pos.z));
      if (!q.off) M.push({ x: q.x, y: q.y, kind: 'kunci' });
    }
    for (const m of this.trials.markers()) {
      const q = this.project(m);
      M.push({ x: q.x, y: q.y, kind: 'titipan', off: q.off, ang: q.ang });
    }
    hud.overlay(M);

    this.miniT -= dt;
    const mini = document.querySelector<HTMLElement>('.mini')!;
    mini.hidden = !this.set.minimap;
    if (this.set.minimap && this.miniT <= 0 && this.eng.mapImg.complete) {
      this.miniT = 0.033;
      const pins: Parameters<Hud['minimap']>[5] = [];
      for (const id of SHRINE_ORDER) {
        const l = this.lantern.get(id)!.p;
        pins.push({ x: l.x, z: l.z, c: this.lit(id) ? '#e3ad45' : '#f3e7cd', i: 'lentera' });
      }
      this.eng.layout.towers.forEach(([x, , z], i) => pins.push({ x, z, c: s.towers.includes(i) ? '#e3ad45' : '#c9bd9f', i: 'menara' }));
      for (const v of this.crew.views.values()) if (isFoe(v.kind) && v.st !== 9) pins.push({ x: v.pos.x, z: v.pos.z, c: '#e0523a' });
      for (const b of this.boats) {
        this.core.x.locate(b);
        const r = this.core.f32(this.core.x.ptr_ray(), 4);
        pins.push({ x: r[0], z: r[2], c: '#7fc4cf', i: 'perahu' });
      }
      if (this.treasure) for (const p of this.treasures()) pins.push({ ...p, c: '#e3ad45' });
      if (o.at) pins.push({ x: o.at.x, z: o.at.z, c: o.main ? '#d8523f' : '#e3ad45', i: 'misi', edge: true });
      if (this.waypoint) pins.push({ ...this.waypoint, c: '#9fdbe4', i: 'misi', edge: true });
      const range = st === 12 ? 420 : st === 2 || st >= 10 ? 230 : 135;
      hud.minimap(this.eng.mapImg, this.pos.x, this.pos.z, this.cam.yaw, this.pl[3], pins, range);
    }
    hud.boss(this.trials.boss ? 'Buto Kala' : null, this.pl[26]);
    hud.fps(this.set.fps ? `${Math.round(this.eng.fpsNow)} fps, resolusi ${Math.round(this.eng.scale * 100)}%` : null);
  }
  private miniT = 0;
  treasures(): { x: number; z: number }[] {
    const out: { x: number; z: number; d: number }[] = [];
    for (const f of this.feather) if (!this.save.feathers.includes(f.i)) out.push({ x: f.p.x, z: f.p.z, d: f.p.distanceTo(this.pos) });
    for (const c of this.chest) if (!this.opened(c.key)) out.push({ x: c.p.x, z: c.p.z, d: c.p.distanceTo(this.pos) });
    return out.sort((a, b) => a.d - b.d).slice(0, 14);
  }
  refreshTouch(): void {
    const on = this.inp.device === 'touch' && this.mode === 'main' && !this.ui.open;
    this.touch.show(on);
    document.body.classList.toggle('sentuh', this.inp.device === 'touch');
  }

  // ------------------------------------------------------------ judul, foto, adegan
  titleT = 0;
  private titleScene(dt: number): void {
    this.titleT += dt;
    const t = this.titleT;
    this.hour = this.mode === 'pilih' ? 8.2 : 17.05 + Math.sin(t * 0.02) * 0.25;
    this.fade += (0 - this.fade) * (1 - Math.exp(-2 * dt));
    this.eng.post.final.uniforms.uFade.value = this.fade;
    const c = this.eng.cam;
    if (this.mode === 'judul') {
      // Kamera melayang pelan di atas pantai menghadap kampung dan gunung.
      const a = t * 0.018;
      const x = -330 + Math.sin(a) * 60;
      const z = 742 - Math.cos(a) * 18;
      c.position.set(x, 21 + Math.sin(t * 0.13) * 1.6, z);
      c.lookAt(-70, 62, 60);
      this.pos.set(x, 5, z - 40);
    }
    c.fov = c.aspect < 1.2 ? 66 : 48;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    this.core.x.freeze(1);
    this.core.x.step(dt);
    this.core.x.freeze(0);
    this.crew.update(this.core, dt, c.position, 0);
    this.applyAir(0, dt);
    U.uFog.value.x = 0.00042;
    this.snd.setMood('title');
    this.snd.update();
    this.snd.bed('laut', 0.2);
    for (const l of this.lantern.values()) l.beam.k.value = 0;
    this.ambient(dt);
  }
  /** Mode foto: dunia berhenti, kamera mengorbit, waktu bisa digeser. */
  startPhoto(): void {
    this.photo = { d: 5, y: this.cam.yaw, p: 0.15, hour: this.hour };
    this.hud.dim(true);
    this.touch.show(false);
    this.inp.still = true;
    this.inp.free();
    this.foto.show(true);
  }
  endPhoto(): void {
    if (!this.photo) return;
    this.photo = null;
    this.inp.still = false;
    this.foto.show(false);
    this.hud.dim(false);
    this.refreshTouch();
    if (this.inp.device === 'kb' && !this.ui.open) this.inp.grab();
  }
  /** Gambar diambil tepat setelah bingkai berikutnya selesai dilukis. */
  private shoot(): void {
    if (this.eng.after) return;
    this.snd.play(37, 0.9, 1.6);
    this.eng.after = () => {
      this.foto.flash();
      this.eng.canvas.toBlob((b) => b && this.onPhoto(b), 'image/jpeg', 0.93);
    };
  }
  private photoMode(dt: number): void {
    const f = this.photo!;
    const i = this.inp;
    f.y -= i.look.x;
    f.p = Math.max(-0.5, Math.min(1.4, f.p + i.look.y));
    f.d = Math.max(1.2, Math.min(40, f.d * (1 + i.zoom * 0.09 - i.move.y * dt * 1.4)));
    i.zoom = 0;
    f.hour = (f.hour + i.move.x * dt * 2.2 + 24) % 24;
    const cp = Math.cos(f.p);
    const o = V(this.pos.x, this.pos.y + 1.15, this.pos.z);
    const c = this.eng.cam;
    const q = V(o.x + Math.sin(f.y) * cp * f.d, o.y + Math.sin(f.p) * f.d, o.z + Math.cos(f.y) * cp * f.d);
    q.y = Math.max(q.y, this.core.height(q.x, q.z) + 0.25);
    c.position.copy(q);
    c.lookAt(o);
    c.updateMatrixWorld();
    this.hurt = 0;
    this.eng.post.final.uniforms.uHurt.value = 0;
    this.hud.overlay([]);
    this.foto.sync(f.hour);
    if (this.ui.open) return;
    if (i.hit('jump') || i.hit('attack') || i.hit('ok')) this.shoot();
    else if (i.hit('photo') || i.hit('pause') || i.hit('back') || i.hit('dodge')) this.endPhoto();
  }

  /** Dua tokoh berdampingan di layar pemilihan. */
  private pair: { h: string; hero: Hero; x: number }[] = [];
  setHeroPair(x: number, y: number, z: number): void {
    this.clearPair();
    this.hero.group.visible = false;
    (['raka', 'sekar'] as const).forEach((h, i) => {
      const hero = new Hero(this.eng.tpl.get(h)!, this.eng.items, this.eng.sh);
      hero.pose();
      this.eng.scene.add(hero.group);
      const px = x + (i ? 0.62 : -0.62);
      this.pair.push({ h, hero, x: px });
      hero.group.position.set(px, y, z);
    });
    this.pickPair('raka');
  }
  pickPair(h: string): void {
    for (const p of this.pair) p.hero.actor.play(p.h === h ? 'wave' : 'idle', 0.25, 1, p.h === h && p.hero.actor.current !== 'wave');
  }
  clearPair(): void {
    for (const p of this.pair) {
      p.hero.group.removeFromParent();
      p.hero.actor.dispose();
    }
    this.pair = [];
    this.hero.group.visible = true;
  }

  frame(dt: number): void {
    this.tickWaits(dt);
    for (const p of this.pair) p.hero.actor.update(dt);
    this.inp.poll(dt);
    if (this.ui.open) this.ui.update();
    else if (this.ask && this.mode === 'main' && !this.photo && this.battle <= 0) {
      const f = this.ask;
      this.ask = null;
      f();
    }
    this.update(dt);
    this.inp.clear();
    this.eng.render(dt, this.pos, this.photo?.hour ?? this.hour, this.eclipseWant > 0 ? 0 : this.storm, this.eclipse);
  }
}
const FIRE = new THREE.Color(2.4, 0.85, 0.18);
