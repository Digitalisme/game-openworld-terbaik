import * as THREE from 'three';
import { ENDING, SHRINES, SHRINE_ORDER, SKILLS, type ShrineId } from '../data/story';
import { makeMaterial } from '../gfx/material';
import { KIND } from './crew';
import type { Game, Spot } from './game';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

interface Race {
  id: string;
  rings: { p: THREE.Vector3; m: THREE.Mesh; mat: ReturnType<typeof makeMaterial>; yaw: number }[];
  i: number;
  left: number;
  prev: THREE.Vector3;
}

/** Tujuh ujian lentera, lomba layangan, dan pertarungan Buto Kala. */
export class Trials {
  passed = new Set<ShrineId>();
  boss = false;
  freezeTime = false;
  private race: Race | null = null;
  private ringMesh: { m: THREE.Mesh; mat: ReturnType<typeof makeMaterial> }[] = [];
  private guards = new Set<number>();
  private guardSpawned = false;
  private wave = 0;
  private foes = new Set<number>();
  private gongs: { p: THREE.Vector3; t: number }[] = [];
  private song: { seq: number[]; at: number; play: number; t: number; round: number } | null = null;
  private flies: { p: THREE.Vector3; got: boolean }[] = [];
  private flyT = 0;
  private wavesT = 0;
  private lighting = false;

  constructor(private g: Game) {
    for (const [n, x, y, z] of g.eng.layout.items) if (n === 'gong') this.gongs.push({ p: V(x, y, z), t: 0 });
  }
  get busy(): boolean {
    return !!this.race || !!this.song || this.flies.length > 0 || this.wave > 0 || this.boss;
  }

  reset(): void {
    this.cancel();
    this.passed = new Set(this.g.save?.passed ?? []);
    for (const id of this.guards) this.g.core.x.despawn(id);
    this.guards.clear();
    this.guardSpawned = false;
    this.freezeTime = false;
    if (this.g.bossId >= 0) this.g.core.x.despawn(this.g.bossId);
    this.g.bossId = -1;
  }
  /** Batalkan ujian yang sedang berjalan, misalnya saat pemain tumbang. */
  cancel(): void {
    this.endRace();
    this.song = null;
    this.flies = [];
    this.wave = 0;
    for (const id of this.foes) this.g.core.x.despawn(id);
    this.foes.clear();
    this.g.hud.timer(null);
    if (this.boss) {
      this.boss = false;
      this.freezeTime = false;
      this.g.eclipseWant = 0;
    }
  }

  private pos(id: ShrineId): THREE.Vector3 {
    return this.g.lantern.get(id)!.p;
  }
  private six(): boolean {
    return SHRINE_ORDER.every((x) => x === 'kawah' || this.g.lit(x));
  }

  /** Petunjuk singkat untuk HUD menurut keadaan ujian. */
  hint(id: ShrineId | 'dimas'): string {
    if (id === 'dimas') return this.race?.id === 'dimas' ? 'Lewati semua gelang' : '';
    const g = this.g;
    if (g.lit(id)) return '';
    const near = this.pos(id).distanceTo(g.pos) < 150;
    if (!near && id !== 'mercu') return '';
    if (this.passed.has(id)) return `Nyalakan ${SHRINES[id].name}`;
    if (id === 'pesisir') return this.guardSpawned && this.guards.size ? 'Usir topeng yang mengepung sanggar' : 'Naiki sanggar dan nyalakan lenteranya';
    if (id === 'kabut' && this.wave) return `Gelombang ${this.wave} dari 3`;
    if (id === 'kawah') return this.boss ? 'Kalahkan Buto Kala' : this.six() ? 'Turun ke kawah Gunung Kala' : '';
    return near ? SHRINES[id].hint : '';
  }

  markers(): THREE.Vector3[] {
    if (this.race) return [this.race.rings[this.race.i].p];
    return this.flies.filter((f) => !f.got).map((f) => f.p);
  }

  spots(): Spot[] {
    const g = this.g;
    const out: Spot[] = [];
    const p = g.pos;
    for (const id of SHRINE_ORDER) {
      const l = this.pos(id);
      if (l.distanceTo(p) > 9) continue;
      const base = { x: l.x, y: l.y - 1, z: l.z, r: 4.6, icon: 'lentera' };
      if (g.lit(id)) {
        if (!this.busy) out.push({ ...base, text: 'Beristirahat di lentera', run: () => g.onRest(SHRINES[id].name) });
      } else if (this.passed.has(id) || (id === 'pesisir' && this.guardSpawned && !this.guards.size && !!g.save.quests.utama)) out.push({ ...base, text: `Nyalakan ${SHRINES[id].name}`, run: () => void this.light(id) });
      else if (id === 'sabana' && !this.race) out.push({ ...base, text: 'Mulai lomba gelang angin', run: () => this.startRace('sabana') });
      else if (id === 'rimba' && !this.song) out.push({ ...base, text: 'Dengarkan nada gong', run: () => this.startSong() });
      else if (id === 'danau' && !this.flies.length) out.push({ ...base, text: 'Panggil kunang-kunang', run: () => this.startFlies() });
      else if (id === 'kabut' && !this.wave) out.push({ ...base, text: 'Tantang barisan topeng', run: () => this.startWaves() });
      else if (id === 'mercu') out.push({ ...base, text: 'Lentera ini menunggu api mercusuar', run: () => g.hud.toast('Naiki tangga mercusuar di atas bukit, lalu nyalakan apinya', 'menara') });
      else if (id === 'kawah' && !this.boss) out.push({ ...base, text: 'Lentera kawah masih padam', run: () => g.hud.toast(this.six() ? 'Buto Kala belum tumbang' : 'Nyalakan enam lentera lainnya lebih dulu', 'lentera') });
    }
    if (!g.lit('mercu') && !this.passed.has('mercu')) {
      const m = g.eng.layout.items.find((q) => q[0] === 'mercusuar')!;
      out.push({ x: m[1], y: m[2] + 21.4, z: m[3], r: 3.4, text: 'Nyalakan api mercusuar', icon: 'api', run: () => this.lighthouse(V(m[1], m[2] + 22.4, m[3])) });
    }
    if (this.song && this.song.play < 0)
      this.gongs.forEach((q, i) => out.push({ x: q.p.x, y: q.p.y, z: q.p.z, r: 2.5, text: 'Pukul gong', icon: 'lentera', bias: 1, run: () => this.strike(i) }));
    const q = g.save.quests.layang;
    if (q && !q.done && q.step === 0 && !this.race) {
      const [x, y, z] = g.eng.layout.towers[0];
      out.push({ x, y: y + 11.2, z, r: 3.4, text: 'Mulai balapan Dimas', icon: 'menara', bias: 3, run: () => this.startRace('dimas') });
    }
    return out;
  }

  foeDead(id: number): void {
    this.guards.delete(id);
    this.foes.delete(id);
  }

  update(dt: number): void {
    const g = this.g;
    const p = g.pos;
    // Penjaga Lentera Pesisir muncul saat pemain mendekat.
    if (!this.guardSpawned && !g.lit('pesisir') && g.save.quests.utama && this.pos('pesisir').distanceTo(p) < 85) {
      this.guardSpawned = true;
      const l = this.pos('pesisir');
      for (const [dx, dz] of [[9.5, 4], [-8.5, 7]]) this.guards.add(g.spawnFoe(KIND.TOPENG, l.x + dx, l.z + dz, 700, 0));
    }
    this.runRace(dt);
    this.runSong(dt);
    this.runFlies(dt);
    this.runWaves(dt);
    this.runBoss(dt);
    for (const q of this.gongs) q.t = Math.max(0, q.t - dt);
  }

  private pass(id: ShrineId, msg: string): void {
    this.passed.add(id);
    this.g.save.passed = [...this.passed];
    this.g.persist();
    this.g.snd.play(57, 0.9);
    this.g.hud.timer(null);
    this.g.hud.banner(msg, `Kembali ke sanggar dan nyalakan ${SHRINES[id].name}`, 4200);
  }
  private fail(msg: string): void {
    this.g.snd.play(38, 0.9, 0.7);
    this.g.hud.timer(null);
    this.g.hud.banner('Belum berhasil', msg, 3200);
  }

  // ---- lomba gelang ----
  private startRace(id: 'sabana' | 'dimas'): void {
    const g = this.g;
    const L = g.eng.layout;
    let pts: [number, number, number][];
    if (id === 'sabana') {
      const [, y] = L.shrines.sabana;
      pts = [[-998, y + 6, 8], [-1044, y + 0.5, -14], [-1088, y - 8, -52], [-1098, y + 16, -108], [-1064, y + 11, -152], [-1006, y + 7, -140], [-962, y + 7, -84], [-934, y + 8.5, -30]];
    } else {
      const [tx, ty, tz] = L.towers[0];
      const y = ty + 11;
      pts = [[tx - 12, y + 0.5, tz + 26], [tx - 20, y - 5, tz + 62], [-338, y - 10, 604], [-318, y + 10, 652], [-262, y + 2, 700], [-212, y - 6, 726], [-172, 7, 742]];
    }
    const rings = pts.map((q, i) => {
      while (this.ringMesh.length <= i) {
        const mat = makeMaterial({ texK: 1, glow: { value: 1 }, side: THREE.DoubleSide, tint: new THREE.Color(1, 1, 1) });
        const m = new THREE.Mesh(g.eng.items.get('cincin')!, mat.main);
        m.visible = false;
        g.eng.scene.add(m);
        this.ringMesh.push({ m, mat });
      }
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const yaw = Math.atan2(b[0] - a[0], b[2] - a[2]);
      const { m, mat } = this.ringMesh[i];
      const y = Math.max(q[1], Math.max(0, g.core.height(q[0], q[2])) + 4.6);
      m.position.set(q[0], y, q[2]);
      m.rotation.set(0, yaw, 0);
      m.visible = true;
      return { p: m.position.clone(), m, mat, yaw };
    });
    this.race = { id, rings, i: 0, left: id === 'sabana' ? 78 : 62, prev: g.pos.clone() };
    g.snd.play(57, 0.6);
    g.hud.banner(id === 'sabana' ? 'Lomba gelang angin' : 'Balapan Dimas', id === 'sabana' ? 'Lompat dari tebing dan buka layanganmu' : 'Lompat ke barat daya dan buka layanganmu', 3000);
  }
  private endRace(): void {
    if (!this.race) return;
    for (const r of this.race.rings) r.m.visible = false;
    this.race = null;
  }
  private runRace(dt: number): void {
    const r = this.race;
    if (!r) return;
    const g = this.g;
    r.left -= dt;
    const t = performance.now() * 0.001;
    r.rings.forEach((q, i) => {
      q.m.visible = i >= r.i && i < r.i + 3;
      const s = i === r.i ? 1 + 0.045 * Math.sin(t * 5) : 0.82;
      q.m.scale.setScalar(s);
      q.m.rotation.z = t * 0.35;
      (q.mat.uniforms.uTint.value as THREE.Color).setScalar(i === r.i ? 1 : 0.35);
    });
    const c = V(g.pos.x, g.pos.y + 1.2, g.pos.z);
    const q = r.rings[r.i];
    // Lewat bila lintasan antara dua frame menembus bidang gelang.
    const n = V(Math.sin(q.yaw), 0, Math.cos(q.yaw));
    const a = r.prev.clone().sub(q.p).dot(n);
    const b = c.clone().sub(q.p).dot(n);
    if ((c.distanceTo(q.p) < 3.6 && a * b <= 0) || c.distanceTo(q.p) < 2.4) {
      g.snd.play(32, 0.75, 0.85 + r.i * 0.07);
      g.inp.rumble(0.2, 0.5, 120);
      g.eng.parts.emit(36, { p: q.p, jitter: 2, spread: 5, size: 0.14, life: 0.9, color: [2.4, 1.5, 0.5], add: 1, drag: 2 });
      r.i++;
      if (r.i >= r.rings.length) {
        const id = r.id;
        this.endRace();
        g.hud.timer(null);
        if (id === 'sabana') this.pass('sabana', 'Angin sabana menerimamu');
        else {
          g.snd.play(57, 0.8);
          g.questEvent('race', 'dimas');
        }
        return;
      }
    }
    r.prev.copy(c);
    g.hud.timer(`${Math.max(0, r.left).toFixed(1).replace('.', ',')}`, `Gelang ${r.i + 1} dari ${r.rings.length}`);
    if (r.left <= 0) {
      const id = r.id;
      this.endRace();
      this.fail(id === 'sabana' ? 'Kembali ke sanggar untuk mencoba lagi' : 'Naik lagi ke menara untuk mencoba lagi');
    }
  }

  // ---- nada gong ----
  private startSong(): void {
    const r = () => Math.floor(Math.random() * 5);
    this.song = { seq: [r(), r(), r()], at: 0, play: 0, t: -0.9, round: 1 };
    this.g.hud.banner('Dengarkan', 'Perhatikan gong mana yang berbunyi', 2400);
  }
  private ring(i: number): void {
    const q = this.gongs[i];
    q.t = 0.6;
    this.g.snd.gong(i);
    this.g.eng.flash.add(1, V(q.p.x, q.p.y + 0.2, q.p.z), 0, 0, 0.6, 0xffc255, 0.7, 4.2);
    this.g.eng.parts.emit(18, { p: V(q.p.x, q.p.y + 1.4, q.p.z), spread: 1.9, size: 0.12, life: 0.8, color: [2.6, 1.5, 0.4], add: 1, drag: 2 });
  }
  private runSong(dt: number): void {
    const s = this.song;
    if (!s) return;
    const g = this.g;
    if (this.pos('rimba').distanceTo(g.pos) > 46) {
      this.song = null;
      g.hud.timer(null);
      return;
    }
    for (const q of this.gongs) if (q.t > 0) g.eng.lamps.push({ p: V(q.p.x, q.p.y + 1.4, q.p.z), r: 8, c: new THREE.Color(3, 1.7, 0.5), k: q.t * 1.7 });
    if (s.play >= 0) {
      s.t += dt;
      if (s.t > 0.82) {
        s.t = 0;
        if (s.play < s.seq.length) this.ring(s.seq[s.play++]);
        else {
          s.play = -1;
          s.at = 0;
          g.hud.toast('Giliranmu. Pukul gong dengan urutan yang sama', 'lentera');
        }
      }
    }
    g.hud.timer(s.play >= 0 ? 'Dengarkan' : `${s.at} dari ${s.seq.length} nada`, `Babak ${s.round} dari 3`);
  }
  private strike(i: number): void {
    const s = this.song;
    if (!s || s.play >= 0) return;
    const g = this.g;
    this.ring(i);
    if (s.seq[s.at] !== i) {
      this.song = null;
      this.fail('Nadanya keliru. Dengarkan lagi di lentera');
      return;
    }
    s.at++;
    if (s.at < s.seq.length) return;
    if (s.round >= 3) {
      this.song = null;
      this.pass('rimba', 'Rimba mengingat lagunya');
      return;
    }
    s.round++;
    s.seq.push(Math.floor(Math.random() * 5));
    s.play = 0;
    s.t = -1.1;
    g.snd.play(37, 0.7);
  }

  // ---- kunang-kunang ----
  private startFlies(): void {
    const g = this.g;
    const [lx, lz, , lh] = g.eng.layout.lake;
    this.flies = [];
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + 0.4;
      const r = 30 + ((i * 37) % 48);
      const [x, z] = [lx + Math.cos(a) * r, lz + Math.sin(a) * r];
      this.flies.push({ p: V(x, Math.max(lh, g.core.height(x, z)) + 0.9, z), got: false });
    }
    this.flyT = 120;
    g.snd.play(32, 0.7, 0.8);
    g.hud.banner('Tujuh kunang-kunang', 'Setiap kunang-kunang memulihkan tenagamu', 3200);
  }
  private runFlies(dt: number): void {
    if (!this.flies.length) return;
    const g = this.g;
    this.flyT -= dt;
    const t = performance.now() * 0.001;
    let left = 0;
    for (const f of this.flies) {
      if (f.got) continue;
      const q = V(f.p.x + Math.sin(t * 1.3 + f.p.x) * 0.5, f.p.y + Math.sin(t * 2.1 + f.p.z) * 0.3, f.p.z + Math.cos(t * 1.1 + f.p.x) * 0.5);
      if (Math.random() < dt * 40) g.eng.parts.emit(2, { p: q, jitter: 0.16, spread: 0.25, size: 0.30, grow: -0.2, life: 0.6, color: [1.9, 2.8, 0.7], add: 1 });
      if (q.distanceTo(g.pos) < 60) g.eng.lamps.push({ p: q, r: 9, c: new THREE.Color(1.1, 1.7, 0.4), k: 1 });
      if (Math.hypot(q.x - g.pos.x, q.z - g.pos.z) < 2.3 && Math.abs(q.y - g.pos.y - 0.9) < 3) {
        f.got = true;
        g.core.x.refill();
        g.snd.play(32, 0.8, 0.9 + this.flies.filter((x) => x.got).length * 0.06);
        g.eng.parts.emit(30, { p: q, spread: 3, size: 0.12, life: 0.9, color: [1.9, 2.8, 0.7], add: 1, drag: 2 });
      } else left++;
    }
    if (!left) {
      this.flies = [];
      this.pass('danau', 'Danau kembali bercahaya');
      return;
    }
    g.hud.timer(`${Math.ceil(this.flyT)}`, `${7 - left} dari 7 kunang-kunang`);
    if (this.flyT <= 0) {
      this.flies = [];
      this.fail('Kunang-kunangnya pergi. Panggil lagi di sanggar');
    }
  }

  // ---- mercusuar ----
  private lighthouse(p: THREE.Vector3): void {
    const g = this.g;
    g.snd.play(35, 1);
    g.cam.kick(0.3);
    g.eng.parts.emit(60, { p, v: [0, 3, 0], spread: 3, size: 0.4, grow: -0.2, life: 1.2, color: [4, 1.8, 0.5], color2: [1.6, 0.3, 0.03], add: 1 });
    this.pass('mercu', 'Api mercusuar menyala');
  }

  // ---- gelombang topeng ----
  private startWaves(): void {
    this.wave = 1;
    this.wavesT = 1.6;
    this.g.hud.banner('Barisan topeng datang', 'Bertahan dari tiga gelombang', 2800);
    this.g.snd.play(39, 0.9, 0.8);
  }
  private runWaves(dt: number): void {
    if (!this.wave) return;
    const g = this.g;
    const c = this.pos('kabut');
    if (c.distanceTo(g.pos) > 62) {
      this.cancel();
      this.fail('Kamu terlalu jauh dari sanggar');
      return;
    }
    if (this.wavesT > 0) {
      this.wavesT -= dt;
      if (this.wavesT <= 0) {
        const T = KIND.TOPENG;
        const set = [[T, T, T], [T, T, KIND.API, KIND.API], [KIND.BUTO, T, KIND.API, T]][this.wave - 1];
        set.forEach((k, i) => {
          const a = (i / set.length) * 6.28 + this.wave;
          const [x, z] = [c.x + Math.cos(a) * 14.5, c.z + Math.sin(a) * 14.5];
          this.foes.add(g.spawnFoe(k, x, z, 800, 2));
          g.eng.parts.emit(22, { p: V(x, g.core.height(x, z) + 0.8, z), spread: 1.9, size: 0.4, grow: 0.7, life: 1.2, color: [0.25, 0.16, 0.32], shape: 2, alpha: 0.6 });
        });
        g.snd.play(40, 0.7, 0.7);
      }
      return;
    }
    if (!this.foes.size) {
      if (this.wave >= 3) {
        this.wave = 0;
        this.pass('kabut', 'Barisan topeng bubar');
      } else {
        this.wave++;
        this.wavesT = 2.6;
        g.hud.banner(`Gelombang ${this.wave}`, '', 1800);
        g.drop('mangga', 1, V(c.x + 10, c.y, c.z), 1);
      }
    }
  }

  // ---- Buto Kala ----
  private runBoss(dt: number): void {
    const g = this.g;
    void dt;
    if (g.lit('kawah') || this.passed.has('kawah')) return;
    const [vx, vz] = g.eng.layout.volcano;
    const floor = g.eng.layout.shrines.kawah[1];
    const d = Math.hypot(g.pos.x - vx, g.pos.z - vz);
    if (!this.boss) {
      if (d < 29 && g.pos.y < floor + 26 && g.mode === 'main') {
        if (this.six()) void this.startBoss();
        else if (!this.warned) {
          this.warned = true;
          g.hud.banner('Buto Kala masih tertidur', 'Nyalakan enam lentera lain untuk membangunkannya. Kolom angin di tepi kawah akan mengangkatmu keluar', 6500);
        }
      } else if (d > 60) this.warned = false;
    } else if (d > 75 || g.pos.y > floor + 95) {
      this.cancel();
      if (g.bossId >= 0) g.core.x.despawn(g.bossId);
      g.bossId = -1;
      g.hud.banner('Buto Kala kembali ke kawah', '', 2200);
    }
  }
  private warned = false;
  private async startBoss(): Promise<void> {
    const g = this.g;
    this.boss = true;
    this.freezeTime = true;
    g.setWeather(0, 'cerah');
    g.eclipseWant = 1;
    const [vx, vz] = g.eng.layout.volcano;
    const y = g.eng.layout.shrines.kawah[1];
    if (g.bossId >= 0) g.core.x.despawn(g.bossId);
    g.bossId = g.spawnFoe(KIND.KALA, vx, vz + 2, 666, 1, y);
    g.mode = 'adegan';
    g.hud.bars(true);
    g.snd.play(55, 1, 0.8);
    g.cam.cine = { pos: V(vx + 7, y + 3.2, vz + 21), look: V(vx, y + 5.2, vz + 2), k: 1.6 };
    await g.wait(2.2);
    g.hud.banner('Buto Kala', 'Penelan cahaya, penjaga yang lupa namanya', 3400);
    g.snd.play(55, 1);
    g.cam.kick(1.2);
    await g.wait(2.6);
    g.cam.cine = null;
    g.hud.bars(false);
    if (g.mode === 'adegan') g.mode = 'main';
  }
  bossDead(p: THREE.Vector3): void {
    const g = this.g;
    this.boss = false;
    g.bossId = -1;
    this.passed.add('kawah');
    this.g.save.passed = [...this.passed];
    g.slowmo(0.22, 2.4);
    g.cam.kick(1.4);
    g.snd.play(55, 1, 0.7);
    g.snd.play(30, 1, 0.6);
    for (let i = 0; i < 5; i++)
      setTimeout(() => {
        g.boom(V(p.x + (Math.random() - 0.5) * 5, p.y + 1 + Math.random() * 5, p.z + (Math.random() - 0.5) * 5), 2);
        g.snd.play(42, 0.9, 0.7 + Math.random() * 0.4, 0, 0);
      }, i * 380);
    setTimeout(() => {
      g.snd.play(57, 1);
      g.hud.banner('Buto Kala tertunduk', 'Nyalakan lentera terakhir', 5000);
    }, 2600);
  }

  // ---- menyalakan lentera ----
  private async light(id: ShrineId): Promise<void> {
    if (this.lighting) return;
    this.lighting = true;
    const g = this.g;
    const info = SHRINES[id];
    const l = this.pos(id);
    g.mode = 'adegan';
    g.hud.bars(true);
    g.hud.prompt(null);
    g.touch.show(false);
    // Kamera keluar lewat celah tangga terdekat, supaya tidak pernah menembus pilar sanggar.
    const turn = g.eng.layout.items.find((q) => q[0] === 'sanggar' && Math.hypot(q[1] - l.x, q[3] - l.z) < 4)?.[4] ?? 0;
    const quarter = Math.PI / 2;
    const gap = turn + Math.round((Math.atan2(g.pos.x - l.x, g.pos.z - l.z) - turn) / quarter) * quarter;
    const away = V(Math.sin(gap), 0, Math.cos(gap));
    const side = V(-away.z, 0, away.x);
    g.cam.cine = { pos: l.clone().addScaledVector(away, 7.4).addScaledVector(side, 3.4).add(V(0, 0.1, 0)), look: l.clone().addScaledVector(away, 0.8).add(V(0, 0.9, 0)), k: 2.4 };
    await g.wait(0.9);
    g.snd.play(35, 1);
    g.save.shrines.push(id);
    await g.wait(0.45);
    g.cam.kick(0.5);
    g.inp.rumble(0.6, 0.8, 500);
    g.eng.flash.add(1, V(l.x, l.y - 1.2, l.z), 0, 0, 2, 0xffc868, 1.8, 15);
    g.eng.parts.emit(90, { p: V(l.x, l.y + 1.6, l.z), v: [0, 3.4, 0], spread: 4.6, size: 0.18, life: 2.2, color: [3, 1.6, 0.5], add: 1, drag: 1 });
    g.cam.cine = { pos: l.clone().addScaledVector(away, 17).addScaledVector(side, -6).add(V(0, 0.6, 0)), look: l.clone().add(V(0, 5.6, 0)), k: 0.8 };
    g.hud.banner(info.name, 'Cahayanya kembali menyala', 3600);
    const last = id === 'kawah';
    if (last) {
      g.eclipseWant = 0;
      g.hour = 8.4;
    }
    await g.wait(last ? 5.5 : 3.8);
    g.stats();
    if (last) {
      await g.ui.story(ENDING, 'Lihat dunia');
      g.save.finale = true;
      this.freezeTime = false;
      // Bangun di bibir kawah saat matahari terbit, Garuda menunggu di samping.
      const [vx, vz] = g.eng.layout.volcano;
      const [rx, rz] = [vx + 63, vz + 58];
      g.hour = 6.45;
      g.setWeather(0, 'cerah');
      g.storm = 0;
      g.core.x.teleport(rx, g.core.height(rx, rz) + 0.2, rz, 1.2);
      g.spawnGaruda(rx + 5.5, rz - 3.5);
      await g.wait(0.1);
      g.cam.cine = null;
      g.cam.snap(g.pos, 1.2 + Math.PI);
      g.cam.pitch = 0.12;
    }
    const sk = SKILLS.find((s) => s.from === id);
    if (sk) g.save.skill = sk.id;
    await g.ui.gift(info.gift, info.giftText, sk?.icon ?? (id === 'pesisir' ? 'hembus' : id === 'mercu' ? 'perahu' : 'garuda'));
    g.cam.cine = null;
    g.hud.bars(false);
    g.mode = 'main';
    this.lighting = false;
    this.passed.delete(id);
    g.save.passed = [...this.passed];
    g.core.x.set_stats(g.save.hpMax, -1, -1, -1, -1, -1);
    g.core.x.refill();
    g.questEvent('shrine', id);
    // Langit kampung ikut berubah; beri tahu supaya pemain sempat menengok ke sana.
    g.hud.toast(last ? 'Ratusan layangan naik di atas Kampung Muara' : 'Layangan baru naik di atas Kampung Muara', 'misi');
    g.refreshTouch();
    g.persist();
  }
}
