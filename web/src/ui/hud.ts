import type { Action, Input } from '../game/input';
import { icon, iconPath, logo } from './icons';

export const $ = <T extends HTMLElement>(s: string, r: ParentNode = document): T => r.querySelector<T>(s)!;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

/** Nama tombol menurut perangkat yang sedang dipakai. */
export function glyph(inp: Input, a: Action | 'move' | 'look' | 'sprint' | 'dive'): string {
  const kb: Record<string, string> = { jump: 'Spasi', attack: 'Klik kiri', dodge: 'C', interact: 'E', skill: 'Q', skillNext: 'R', lock: 'Tab', mount: 'H', map: 'M', pause: 'Esc', eat: 'X', photo: 'P', move: 'WASD', look: 'Mouse', sprint: 'Shift', dive: 'Ctrl', ok: 'Enter', back: 'Esc' };
  const x: Record<string, string> = { jump: 'A', attack: 'X', dodge: 'B', interact: 'Y', skill: 'RB', skillNext: '▶', lock: 'R3', mount: 'LB', map: 'View', pause: 'Menu', eat: '▲', photo: '▼', move: 'Stik kiri', look: 'Stik kanan', sprint: 'RT', dive: 'LT', ok: 'A', back: 'B' };
  const p: Record<string, string> = { ...x, jump: '✕', attack: '□', dodge: '○', interact: '△', skill: 'R1', lock: 'R3', mount: 'L1', map: 'Create', pause: 'Options', sprint: 'R2', dive: 'L2', ok: '✕', back: '○' };
  const n: Record<string, string> = { ...x, jump: 'B', attack: 'Y', dodge: 'A', interact: 'X', skill: 'R', mount: 'L', map: '−', pause: '+', sprint: 'ZR', dive: 'ZL', ok: 'B', back: 'A' };
  return (inp.device === 'pad' ? { ps: p, ns: n, xbox: x }[inp.padKind] : kb)[a] ?? '';
}
export const keycap = (inp: Input, a: Parameters<typeof glyph>[1]): string => `<span class="kunci${inp.device === 'pad' && glyph(inp, a).length < 2 ? ' pad' : ''}">${glyph(inp, a)}</span>`;

export interface Marker {
  x: number;
  y: number;
  kind: 'misi' | 'titipan' | 'tanda' | 'musuh' | 'waspada' | 'kunci' | 'teks';
  text?: string;
  v?: number;
  off?: boolean;
  ang?: number;
}

export class Hud {
  readonly root = $('#hud');
  private refs: Record<string, HTMLElement> = {};
  private over = $<HTMLCanvasElement>('#over');
  private cx = this.over.getContext('2d')!;
  private cache: Record<string, string> = {};
  private papanT = 0;
  readonly mini: HTMLCanvasElement;

  constructor(private inp: Input) {
    this.root.innerHTML = `
      <div class="pita a"></div><div class="pita b"></div>
      <div class="kiri">
        <div class="nyawa" role="img" aria-label="Nyawa"></div>
        <div class="harta"><span title="Kepeng">${icon('kepeng', 20)}<b class="uang">0</b></span><span title="Bulu Garuda">${icon('bulu', 20)}<b class="bulu">0</b></span></div>
        <div class="misi" aria-live="polite"><h2></h2><p></p><p class="jarak"></p></div>
      </div>
      <div class="kanan"><div class="mini"><canvas width="200" height="200" role="img" aria-label="Peta kecil"></canvas></div><div class="waktu"></div></div>
      <div class="toast" aria-live="polite"></div>
      <div class="papan" aria-live="polite"><strong></strong><span></span></div>
      <div class="bos" hidden><b></b><div class="garis"><i></i></div></div>
      <div class="hitung" hidden></div>
      <div class="stamina" aria-hidden="true">${Array.from({ length: 6 }, (_, i) => `<i style="top:${i * 14.5}px;margin-left:${Math.round(Math.sin(i * 0.9) * 5)}px"></i>`).join('')}</div>
      <div class="kemampuan">
        <div class="label-slot bekal"><div class="slot kecil">${icon('mangga', 22)}<b>0</b></div><span></span></div>
        <div class="label-slot jurus"><div class="slot"><span class="ik"></span><span class="dingin"></span><span class="angka"></span></div><span></span></div>
      </div>
      <div class="petunjuk" aria-live="polite" hidden></div><div class="prompt" hidden></div><div class="fps" hidden></div>`;
    for (const k of ['nyawa', 'uang', 'bulu', 'misi', 'waktu', 'toast', 'papan', 'bos', 'hitung', 'stamina', 'bekal', 'jurus', 'prompt', 'petunjuk', 'fps', 'kanan', 'mini']) this.refs[k] = $(`.${k}`, this.root);
    this.mini = $<HTMLCanvasElement>('.mini canvas', this.root);
    document.querySelectorAll('.logo').forEach((e) => (e.innerHTML = logo()));
  }

  private set(k: string, v: string, f: () => void): void {
    if (this.cache[k] !== v) {
      this.cache[k] = v;
      f();
    }
  }

  show(on: boolean): void {
    this.root.hidden = !on;
    if (!on) this.cx.clearRect(0, 0, this.over.width, this.over.height);
  }
  dim(on: boolean): void {
    this.root.classList.toggle('sembunyi', on);
  }
  bars(on: boolean): void {
    this.root.classList.toggle('layar', on);
  }

  stats(hp: number, max: number, uang: number, bulu: number): void {
    const n = Math.ceil(max / 20);
    this.set('hp', `${Math.round(hp)}/${max}`, () => {
      const crit = hp / max < 0.27;
      this.refs.nyawa.classList.toggle('kritis', crit);
      this.refs.nyawa.setAttribute('aria-label', `Nyawa ${Math.round(hp)} dari ${max}`);
      // Nyawa digambar sebagai deretan lentera kecil yang padam satu per satu.
      this.refs.nyawa.innerHTML = Array.from({ length: n }, (_, i) => {
        const f = Math.max(0, Math.min(1, (hp - i * 20) / 20));
        const y = 23 - 15 * f;
        return `<svg viewBox="0 0 24 29"><path class="kosong" d="M7 7h10l2.500 7.500L16.500 23h-9L4.500 14.500z"/><clipPath id="n${i}"><rect x="0" y="${y}" width="24" height="30"/></clipPath><path class="isi" clip-path="url(#n${i})" d="M7 7h10l2.500 7.500L16.500 23h-9L4.500 14.500z"/><path class="rangka" d="M7 7h10l2.500 7.500L16.500 23h-9L4.500 14.500zM9 3.500h6M9 26h6"/></svg>`;
      }).join('');
    });
    this.set('uang', String(uang), () => (this.refs.uang.textContent = String(uang)));
    this.set('bulu', String(bulu), () => (this.refs.bulu.textContent = String(bulu)));
  }

  stamina(k: number, tired: boolean, x: number, y: number, show: boolean): void {
    const e = this.refs.stamina;
    e.classList.toggle('ada', show);
    if (!show) return;
    e.classList.toggle('lelah', tired);
    e.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    const seg = e.children;
    for (let i = 0; i < 6; i++) (seg[i] as HTMLElement).style.setProperty('--k', String(Math.max(0, Math.min(1, k * 6 - (5 - i)))));
  }

  skill(name: string | null, ic: string, cool: number, max: number): void {
    const e = this.refs.jurus;
    e.hidden = !name;
    if (!name) return;
    this.set('jurus', name + this.inp.device, () => {
      $('.ik', e).innerHTML = icon(ic, 32);
      (e.lastElementChild as HTMLElement).innerHTML = `${keycap(this.inp, 'skill')} ${name}`;
    });
    $('.dingin', e).style.transform = `scaleY(${Math.max(0, cool / max)})`;
    const t = cool > 0 ? String(Math.ceil(cool)) : '';
    this.set('jcd', t, () => ($('.angka', e).textContent = t));
  }
  food(n: number): void {
    this.set('bekal', n + this.inp.device, () => {
      const e = this.refs.bekal;
      e.hidden = n <= 0;
      $('b', e).textContent = String(n);
      (e.lastElementChild as HTMLElement).innerHTML = `${keycap(this.inp, 'eat')} Makan`;
    });
  }

  quest(title: string, text: string, dist: number | null): void {
    this.set('misi', title + text, () => {
      $('h2', this.refs.misi).textContent = title;
      $('p', this.refs.misi).textContent = text;
    });
    const d = dist === null ? '' : dist < 1000 ? `${Math.round(dist / 5) * 5} meter lagi` : `${(dist / 1000).toFixed(1).replace('.', ',')} kilometer lagi`;
    this.set('jarak', d, () => ($('.jarak', this.refs.misi).textContent = d));
  }
  time(t: string): void {
    this.set('waktu', t, () => (this.refs.waktu.textContent = t));
  }
  prompt(text: string | null, a: Action = 'interact'): void {
    this.set('prompt', text ? text + this.inp.device : '', () => {
      this.refs.prompt.hidden = !text;
      if (text) {
        this.refs.prompt.innerHTML = keycap(this.inp, a);
        this.refs.prompt.append(text);
      }
    });
  }
  /** Petunjuk belajar: potongan teks dan tombol yang boleh berisi keycap. */
  hint(html: string | null): void {
    this.set('petunjuk', html ?? '', () => {
      this.refs.petunjuk.hidden = !html;
      if (html) this.refs.petunjuk.innerHTML = html;
    });
  }
  toast(text: string, ic?: string): void {
    const d = el('div', '', ic ? icon(ic, 20) : '');
    d.append(text);
    this.refs.toast.append(d);
    while (this.refs.toast.children.length > 4) this.refs.toast.firstElementChild!.remove();
    setTimeout(() => d.remove(), 3600);
  }
  banner(title: string, sub = '', ms = 3400): void {
    const e = this.refs.papan;
    $('strong', e).textContent = title;
    $('span', e).textContent = sub;
    e.classList.add('ada');
    clearTimeout(this.papanT);
    this.papanT = window.setTimeout(() => e.classList.remove('ada'), ms);
  }
  boss(name: string | null, k = 1): void {
    this.refs.bos.hidden = !name;
    if (!name) return;
    this.set('bosn', name, () => ($('b', this.refs.bos).textContent = name));
    $('i', this.refs.bos).style.transform = `scaleX(${Math.max(0, k)})`;
  }
  timer(t: string | null, sub = ''): void {
    this.set('hitung', (t ?? '') + sub, () => {
      this.refs.hitung.hidden = t === null;
      if (t !== null) this.refs.hitung.innerHTML = `${t}<small>${sub}</small>`;
    });
  }
  fps(t: string | null): void {
    this.refs.fps.hidden = t === null;
    if (t) this.refs.fps.textContent = t;
  }

  /** Penanda di atas dunia: tujuan misi, nyawa musuh, bidikan. */
  overlay(list: Marker[]): void {
    const c = this.cx;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = innerWidth;
    const h = innerHeight;
    if (this.over.width !== Math.round(w * dpr) || this.over.height !== Math.round(h * dpr)) {
      this.over.width = Math.round(w * dpr);
      this.over.height = Math.round(h * dpr);
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    c.textAlign = 'center';
    for (const m of list) {
      c.save();
      c.translate(m.x, m.y);
      if (m.kind === 'misi' || m.kind === 'titipan' || m.kind === 'tanda') {
        // Layangan kecil sebagai penunjuk tujuan.
        if (m.off) c.rotate(m.ang ?? 0);
        c.beginPath();
        c.moveTo(0, 15);
        c.lineTo(10, -3);
        c.lineTo(0, -13);
        c.lineTo(-10, -3);
        c.closePath();
        c.fillStyle = m.kind === 'misi' ? '#b23325' : m.kind === 'tanda' ? '#9fdbe4' : '#e3ad45';
        c.strokeStyle = m.kind === 'tanda' ? '#14212b' : '#f3e7cd';
        c.lineWidth = 2.5;
        c.fill();
        c.stroke();
        if (m.off) c.rotate(-(m.ang ?? 0));
        if (m.text) this.label(m.text, 0, m.off ? 32 : -22, 14);
      } else if (m.kind === 'musuh') {
        c.fillStyle = '#0d171ed9';
        c.fillRect(-27, -4, 54, 7);
        c.fillStyle = '#d8523f';
        c.fillRect(-25.5, -2.5, 51 * Math.max(0, m.v ?? 0), 4);
      } else if (m.kind === 'waspada') {
        c.fillStyle = '#e3ad45';
        c.strokeStyle = '#14212b';
        c.lineWidth = 5;
        c.font = '800 34px "Plus Jakarta Sans Variable", sans-serif';
        c.strokeText('!', 0, 0);
        c.fillText('!', 0, 0);
      } else if (m.kind === 'kunci') {
        const r = 17;
        c.strokeStyle = '#f3e7cd';
        c.lineWidth = 3;
        for (let i = 0; i < 4; i++) {
          c.rotate(Math.PI / 2);
          c.beginPath();
          c.moveTo(r, -6);
          c.lineTo(r - 7, 0);
          c.lineTo(r, 6);
          c.stroke();
        }
      } else if (m.text) this.label(m.text, 0, 0, 15);
      c.restore();
    }
  }
  private label(t: string, x: number, y: number, size: number): void {
    const c = this.cx;
    c.font = `700 ${size}px "Plus Jakarta Sans Variable", sans-serif`;
    c.lineWidth = 4;
    c.lineJoin = 'round';
    c.strokeStyle = '#0d171ee0';
    c.fillStyle = '#f3e7cd';
    c.strokeText(t, x, y);
    c.fillText(t, x, y);
  }

  /** Peta kecil berputar mengikuti kamera. */
  minimap(img: HTMLImageElement, x: number, z: number, camYaw: number, yaw: number, pins: { x: number; z: number; c: string; i?: string; edge?: boolean }[], range: number): void {
    const c = this.mini.getContext('2d')!;
    const S = 200;
    const k = S / 2 / range;
    c.save();
    c.fillStyle = '#1d4656';
    c.fillRect(0, 0, S, S);
    c.translate(S / 2, S / 2);
    c.rotate(camYaw);
    const s = 3 * k;
    c.drawImage(img, -((x + 1536) * k), -((z + 1536) * k), 1024 * s, 1024 * s);
    for (const p of pins) {
      let dx = (p.x - x) * k;
      let dz = (p.z - z) * k;
      const d = Math.hypot(dx, dz);
      const lim = S / 2 - 15;
      if (d > lim) {
        if (!p.edge) continue;
        dx *= lim / d;
        dz *= lim / d;
      }
      c.save();
      c.translate(dx, dz);
      c.rotate(-camYaw);
      c.fillStyle = p.c;
      c.strokeStyle = '#14212b';
      c.lineWidth = 2.5;
      c.beginPath();
      if (p.i) {
        c.rotate(Math.PI / 4);
        c.rect(-9, -9, 18, 18);
        c.fill();
        c.stroke();
        c.rotate(-Math.PI / 4);
        c.scale(0.66, 0.66);
        c.translate(-12, -12);
        c.lineWidth = 2.6;
        c.strokeStyle = '#14212b';
        c.stroke(new Path2D(iconPath(p.i)));
      } else {
        c.arc(0, 0, 4.500, 0, 7);
        c.fill();
        c.stroke();
      }
      c.restore();
    }
    c.rotate(-yaw + Math.PI);
    c.fillStyle = '#fff6e4';
    c.strokeStyle = '#b23325';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, -13);
    c.lineTo(9, 9);
    c.lineTo(0, 4);
    c.lineTo(-9, 9);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
    c.save();
    c.translate(S / 2 - Math.sin(-camYaw) * -86, S / 2 - Math.cos(-camYaw) * 86);
    c.fillStyle = '#fff6e4';
    c.strokeStyle = '#14212b';
    c.lineWidth = 5;
    c.font = '800 21px "Plus Jakarta Sans Variable", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.strokeText('U', 0, 0);
    c.fillText('U', 0, 0);
    c.restore();
  }
}
