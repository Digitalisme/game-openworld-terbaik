import type { Input } from '../game/input';
import { $, el, keycap } from './hud';

/** Bilah mode foto: geser untuk memutar, cubit atau gulir untuk mendekat, lalu potret. */
export class Foto {
  readonly root = el('div', 'foto');
  onShot: () => void = () => {};
  onClose: () => void = () => {};
  onTime: (h: number) => void = () => {};
  private jam: HTMLInputElement;
  private pts = new Map<number, { x: number; y: number }>();
  private dev = '';

  constructor(private inp: Input) {
    this.root.hidden = true;
    this.root.innerHTML = `<div class="geser"></div><div class="kilat"></div><div class="bilah" role="toolbar" aria-label="Mode foto"><p></p><label for="foto-jam">Waktu</label><input id="foto-jam" type="range" min="0" max="24" step="0.1"><button type="button" class="tbl utama">Ambil foto</button><button type="button" class="tbl terang">Selesai</button></div>`;
    $('#touch').after(this.root);
    this.jam = $<HTMLInputElement>('input', this.root);
    this.jam.oninput = () => this.onTime(+this.jam.value);
    $('.utama', this.root).onclick = () => this.onShot();
    $('.terang', this.root).onclick = () => this.onClose();
    const g = $('.geser', this.root);
    g.addEventListener('pointerdown', (e) => {
      this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      g.setPointerCapture(e.pointerId);
    });
    g.addEventListener('pointermove', (e) => {
      const p = this.pts.get(e.pointerId);
      if (!p) return;
      if (this.pts.size === 2) {
        const o = [...this.pts].find(([k]) => k !== e.pointerId)![1];
        const a = Math.hypot(p.x - o.x, p.y - o.y);
        const b = Math.hypot(e.clientX - o.x, e.clientY - o.y);
        if (b > 10) this.inp.zoom += Math.log(a / b) * 11;
      } else {
        // Tetikus tanpa kunci kursor memakai jalur yang sama dengan jari.
        const t = this.inp.device === 'touch' ? this.inp.touch : null;
        if (t) {
          t.lx += e.clientX - p.x;
          t.ly += e.clientY - p.y;
        } else {
          this.inp.mouse.x += e.clientX - p.x;
          this.inp.mouse.y += e.clientY - p.y;
        }
      }
      this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    const up = (e: PointerEvent) => {
      this.pts.delete(e.pointerId);
      if (g.hasPointerCapture(e.pointerId)) g.releasePointerCapture(e.pointerId);
    };
    g.addEventListener('pointerup', up);
    g.addEventListener('pointercancel', up);
  }

  show(on: boolean): void {
    this.root.hidden = !on;
    this.pts.clear();
    this.dev = '';
  }
  /** Selaraskan bilah waktu dan petunjuk tombol dengan perangkat. */
  sync(hour: number): void {
    if (document.activeElement !== this.jam) this.jam.value = hour.toFixed(1);
    if (this.dev === this.inp.device) return;
    this.dev = this.inp.device;
    const k = (a: Parameters<typeof keycap>[1]) => keycap(this.inp, a);
    $('p', this.root).innerHTML = this.dev === 'touch' ? 'Geser untuk memutar, cubit untuk mendekat' : `${this.dev === 'pad' ? k('look') : 'Geser mouse untuk'} memutar, ${k('move')} mendekat dan menggeser waktu, ${k('jump')} memotret, ${k(this.dev === 'pad' ? 'back' : 'photo')} selesai`;
  }
  flash(): void {
    const f = $('.kilat', this.root);
    f.classList.remove('nyala');
    void f.offsetWidth;
    f.classList.add('nyala');
  }
}
