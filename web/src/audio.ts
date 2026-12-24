import type { Core } from './core';

/** Mood musik; komposer memilih pola dan laras berdasarkan ini. */
export type Mood = 'title' | 'siang' | 'malam' | 'kampung' | 'candi' | 'tempur' | 'bos' | 'kabut' | 'terbang' | 'hening';

// Pelog dan slendro mendekati laras gamelan, bukan tangga nada Barat.
const PELOG = [0, 1.35, 2.7, 5.4, 6.75, 7.95, 9.7].map((s) => Math.pow(2, s / 12));
const SLENDRO = [0, 2.4, 4.8, 7.2, 9.6].map((s) => Math.pow(2, s / 12));

export class Sound {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private mus!: GainNode;
  private amb!: GainNode;
  private rev!: ConvolverNode;
  private bank = new Map<number, AudioBuffer>();
  private inst = new Map<string, { buf: AudioBuffer; f: number }>();
  private beds: Record<string, { gain: GainNode; filt: BiquadFilterNode; want: number }> = {};
  private mood: Mood = 'hening';
  private step = 0;
  private next = 0;
  private seed = 5;
  private contour = 2;
  vol = { master: 0.9, music: 0.55, sfx: 0.9 };
  private last = new Map<number, number>();

  constructor(private core: Core) {}

  /** Harus dipanggil dari gerakan pengguna. */
  start(): void {
    if (this.ctx) {
      // iOS memakai keadaan tambahan "interrupted" sesudah telepon atau berpindah aplikasi.
      if (this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume().catch(() => {});
      return;
    }
    try {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
    } catch {
      return;
    }
    const c = this.ctx;
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3.5;
    this.master.connect(comp).connect(c.destination);
    this.sfx = c.createGain();
    this.mus = c.createGain();
    this.amb = c.createGain();
    this.rev = c.createConvolver();
    this.rev.buffer = this.hall(2.6);
    const wet = c.createGain();
    wet.gain.value = 0.32;
    this.mus.connect(this.master);
    this.mus.connect(this.rev);
    this.sfx.connect(this.master);
    const s2 = c.createGain();
    s2.gain.value = 0.22;
    this.sfx.connect(s2).connect(this.rev);
    this.rev.connect(wet).connect(this.master);
    this.amb.connect(this.master);
    this.setVolume();
    // Alas suasana dari derau yang disaring: angin, laut, hujan, api, air terjun.
    const noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
    const d = noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      b = b * 0.97 + w * 0.03;
      d[i] = w * 0.35 + b * 4.2;
    }
    for (let i = 0; i < 4000; i++) {
      const k = i / 4000;
      d[i] = d[i] * k + d[d.length - 4000 + i] * (1 - k);
    }
    const bed = (name: string, type: BiquadFilterType, f: number, q: number, lfo: number, depth: number) => {
      const s = c.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      s.loopEnd = 4 - 4000 / c.sampleRate;
      s.playbackRate.value = 0.8 + Math.random() * 0.4;
      const filt = c.createBiquadFilter();
      filt.type = type;
      filt.frequency.value = f;
      filt.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      const o = c.createOscillator();
      const og = c.createGain();
      o.frequency.value = lfo;
      og.gain.value = f * depth;
      o.connect(og).connect(filt.frequency);
      o.start();
      s.connect(filt).connect(g).connect(this.amb);
      s.start(0, Math.random() * 3);
      this.beds[name] = { gain: g, filt, want: 0 };
    };
    bed('angin', 'bandpass', 420, 0.7, 0.11, 0.5);
    bed('laut', 'lowpass', 620, 0.4, 0.13, 0.55);
    bed('hujan', 'highpass', 1500, 0.3, 0.3, 0.1);
    bed('api', 'bandpass', 900, 0.5, 6.7, 0.35);
    bed('air', 'bandpass', 760, 0.4, 0.7, 0.15);
    bed('terbang', 'bandpass', 700, 0.8, 0.5, 0.4);
    // Instrumen gamelan disintesis Rust, beberapa oktaf saja lalu digeser.
    const mk = (n: string, id: number, f: number) => this.inst.set(n, { buf: this.toBuffer(id, f), f });
    mk('saron', 0, 587);
    mk('gender', 1, 293);
    mk('bonang', 2, 440);
    mk('gong', 3, 69);
    mk('kempul', 4, 147);
    mk('dung', 5, 100);
    mk('tak', 6, 100);
    mk('dah', 7, 100);
    mk('suling', 8, 587);
    mk('rebab', 9, 293);
  }

  private toBuffer(id: number, f: number): AudioBuffer {
    const s = this.core.synth(id, f);
    const b = this.ctx!.createBuffer(1, s.length, 32000);
    b.copyToChannel(s, 0);
    return b;
  }
  private hall(sec: number): AudioBuffer {
    const c = this.ctx!;
    const n = (sec * c.sampleRate) | 0;
    const b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        lp += (Math.random() * 2 - 1 - lp) * (0.75 - 0.6 * t);
        d[i] = lp * Math.pow(1 - t, 2.6);
      }
    }
    return b;
  }
  setVolume(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.05);
    this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
    this.amb.gain.setTargetAtTime(this.vol.sfx * 0.8, t, 0.05);
    this.mus.gain.setTargetAtTime(this.vol.music, t, 0.05);
  }
  suspend(on: boolean): void {
    if (!this.ctx) return;
    void (on ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
  }

  /** Bunyikan efek. `pan` -1..1, `gap` jarak minimum antar bunyi sejenis. */
  play(id: number, vol = 1, rate = 1, pan = 0, gap = 0.03): void {
    const c = this.ctx;
    if (!c || c.state !== 'running' || vol < 0.01) return;
    if (c.currentTime - (this.last.get(id) ?? -1) < gap) return;
    this.last.set(id, c.currentTime);
    let b = this.bank.get(id);
    if (!b) this.bank.set(id, (b = this.toBuffer(id, 440)));
    const s = c.createBufferSource();
    s.buffer = b;
    s.playbackRate.value = rate;
    const g = c.createGain();
    g.gain.value = vol;
    const p = c.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    s.connect(g).connect(p).connect(this.sfx);
    s.start();
  }
  /** Nada gong untuk teka-teki rimba. */
  gong(i: number): void {
    if (this.ctx) this.note('kempul', 174 * PELOG[[0, 1, 2, 4, 5][i]], 0, 0.95, this.sfx);
  }
  bed(name: string, v: number): void {
    const b = this.beds[name];
    if (!b || !this.ctx || Math.abs(b.want - v) < 0.004) return;
    b.want = v;
    b.gain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.5);
  }

  private note(ins: string, f: number, when: number, vol: number, out: AudioNode = this.mus, pan = 0): void {
    const c = this.ctx;
    const i = this.inst.get(ins);
    if (!c || !i || c.state !== 'running') return;
    const s = c.createBufferSource();
    s.buffer = i.buf;
    s.playbackRate.value = f / i.f;
    const g = c.createGain();
    g.gain.value = vol;
    if (pan) {
      const p = c.createStereoPanner();
      p.pan.value = pan;
      s.connect(g).connect(p).connect(out);
    } else s.connect(g).connect(out);
    s.start(c.currentTime + Math.max(0, when));
  }
  private rnd(): number {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return this.seed / 0x7fffffff;
  }
  setMood(m: Mood): void {
    if (this.mood === m) return;
    const hard = m === 'tempur' || m === 'bos' || this.mood === 'tempur' || this.mood === 'bos';
    this.mood = m;
    if (this.ctx && hard) {
      this.next = Math.min(this.next, this.ctx.currentTime + 0.1);
      this.step = 0;
    }
  }

  /** Komposer: menjadwalkan ketukan sedikit di depan waktu. */
  update(): void {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.mood === 'hening') return;
    if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.25) {
      this.beat(this.next - c.currentTime);
      const bpm = { title: 58, siang: 66, malam: 50, kampung: 88, candi: 54, tempur: 132, bos: 146, kabut: 44, terbang: 78, hening: 60 }[this.mood];
      this.next += 60 / bpm / 2;
      this.step++;
    }
  }

  private beat(t: number): void {
    const m = this.mood;
    const s = this.step % 32;
    const slen = m === 'kampung' || m === 'terbang' || m === 'siang';
    const sc = slen ? SLENDRO : PELOG;
    const root = { title: 146.8, siang: 146.8, malam: 130.8, kampung: 164.8, candi: 138.6, tempur: 138.6, bos: 123.5, kabut: 116.5, terbang: 164.8, hening: 146.8 }[m];
    const deg = (i: number) => {
      const n = sc.length;
      const o = Math.floor(i / n);
      return root * sc[((i % n) + n) % n] * Math.pow(2, o);
    };
    // Balungan: garis dasar yang merambat, dipakai semua instrumen lain.
    if (s % 4 === 0) {
      const r = this.rnd();
      this.contour += r < 0.4 ? -1 : r < 0.8 ? 1 : r < 0.9 ? 2 : -2;
      if (this.contour < 0 || this.contour > 6) this.contour = 2 + Math.floor(this.rnd() * 3);
      if (s === 0) this.contour = [0, 2, 4][Math.floor(this.rnd() * 3)];
    }
    const b = this.contour;
    if (m === 'tempur' || m === 'bos') {
      const boss = m === 'bos';
      const k = ['dung', '', 'tak', 'tak', 'dung', 'dah', 'tak', ''][s % 8];
      if (k) this.note(k, 100 * (boss ? 0.86 : 1), t, k === 'tak' ? 0.42 : 0.85);
      if (boss && s % 2 === 1) this.note('tak', 125, t, 0.2);
      // Kotekan: dua bagian yang saling mengunci.
      const pat = [2, 3, 0, 2, 3, 4, 2, 3][s % 8];
      this.note('bonang', deg(b + pat + 7), t, s % 2 ? 0.17 : 0.25, this.mus, s % 2 ? 0.35 : -0.35);
      if (s % 4 === 0) this.note('saron', deg(b + 7), t, 0.36);
      if (s % 8 === 0) this.note('kempul', deg(b), t, 0.75);
      if (s === 0) this.note('gong', root / 2, t, boss ? 1.1 : 0.85);
      if (boss && s % 16 === 12) this.note('rebab', deg(b + 1), t, 0.3);
      return;
    }
    if (m === 'kampung') {
      const k = ['dung', '', '', 'tak', '', 'dah', 'tak', ''][s % 8];
      if (k) this.note(k, 104, t, k === 'tak' ? 0.16 : 0.3);
      if (s % 2 === 0) this.note('saron', deg(b + 5 + (s % 8 === 4 ? 1 : 0)), t, 0.2, this.mus, 0.2);
      if (this.rnd() < 0.5) this.note('bonang', deg(b + 5 + [0, 2, 1, 3][s % 4]), t, 0.13, this.mus, -0.3);
      if (s % 16 === 8) this.note('kempul', deg(b), t, 0.4);
      if (s === 0) this.note('gong', root / 2, t, 0.45);
      if (s % 16 === 2 && this.rnd() < 0.7) this.phrase(t, deg, b + 5, 0.24);
      return;
    }
    // Suasana tenang: gender beralun, suling jarang, gong penanda siklus.
    const sparse = m === 'malam' || m === 'kabut' ? 0.42 : 0.62;
    if (s % 2 === 0 && this.rnd() < sparse) this.note('gender', deg(b + 4 + [0, 2, 1, 3][(s / 2) % 4]), t, 0.2 + this.rnd() * 0.1, this.mus, this.rnd() - 0.5);
    if (s % 8 === 0) this.note('gender', deg(b), t, 0.34);
    if (m === 'terbang' && s % 2 === 1 && this.rnd() < 0.6) this.note('bonang', deg(b + 7 + (s % 5)), t, 0.11, this.mus, 0.4);
    if (s === 16 && m !== 'kabut') this.note('kempul', deg(0), t, 0.3);
    if (s === 0) this.note('gong', (root / 2) * (m === 'kabut' ? 0.94 : 1), t, m === 'title' ? 0.75 : 0.5);
    if (s % 16 === 4 && this.rnd() < (m === 'title' ? 0.95 : 0.6)) {
      if (m === 'malam' || m === 'kabut') this.note('rebab', deg(b + 2), t, 0.17);
      else this.phrase(t, deg, b + 5, m === 'title' ? 0.3 : 0.2);
    }
  }
  /** Kalimat suling pendek. */
  private phrase(t: number, deg: (i: number) => number, from: number, v: number): void {
    const n = 2 + Math.floor(this.rnd() * 3);
    let d = from + Math.floor(this.rnd() * 3);
    let at = t;
    for (let i = 0; i < n; i++) {
      this.note('suling', deg(d), at, v * (i === n - 1 ? 1 : 0.75));
      at += [0.42, 0.62, 0.85][Math.floor(this.rnd() * 3)];
      d += this.rnd() < 0.6 ? -1 : 1;
    }
  }
}
