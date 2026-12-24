import type { Input } from '../game/input';
import { $, el } from './hud';
import { icon } from './icons';

/** Kontrol layar sentuh: stik mengambang, geser kamera, dan tombol aksi. */
export class Touch {
  readonly root = $('#touch');
  private stik: HTMLElement;
  private sid = -1;
  private lid = -1;
  private ox = 0;
  private oy = 0;
  private lx = 0;
  private ly = 0;
  private btn: Record<string, HTMLButtonElement> = {};
  onMenu: () => void = () => {};
  onMap: () => void = () => {};
  /** Dipanggil pada setiap sentuhan pertama; dipakai untuk menyalakan suara. */
  onTouch: () => void = () => {};

  constructor(private inp: Input) {
    this.root.innerHTML = '<div class="lihat"></div><div class="zona"></div><div class="stik"><i></i></div><div class="t-atas"></div>';
    this.stik = $('.stik', this.root);
    const zona = $('.zona', this.root);
    const lihat = $('.lihat', this.root);
    zona.addEventListener('pointerdown', (e) => {
      if (this.sid >= 0) return;
      this.onTouch();
      this.sid = e.pointerId;
      zona.setPointerCapture(e.pointerId);
      this.ox = e.clientX;
      this.oy = e.clientY;
      this.stik.style.left = `${e.clientX}px`;
      this.stik.style.top = `${e.clientY}px`;
      this.stik.classList.add('aktif');
      e.preventDefault();
    });
    zona.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.sid) return;
      const R = 54;
      let dx = e.clientX - this.ox;
      let dy = e.clientY - this.oy;
      const d = Math.hypot(dx, dy);
      const t = this.inp.touch;
      t.sprint = d > R * 1.42;
      this.stik.classList.toggle('lari', t.sprint);
      if (d > R) {
        dx *= R / d;
        dy *= R / d;
      }
      // Ikuti jempol bila bergeser jauh supaya stik tidak lepas.
      if (d > R * 2.1) {
        this.ox = e.clientX - dx * 2.1;
        this.oy = e.clientY - dy * 2.1;
        this.stik.style.left = `${this.ox}px`;
        this.stik.style.top = `${this.oy}px`;
      }
      const m = Math.min(1, Math.max(0, (d - 7) / (R - 9)));
      t.mx = d > 7 ? (dx / Math.min(d, R)) * m : 0;
      t.my = d > 7 ? (-dy / Math.min(d, R)) * m : 0;
      this.stik.style.setProperty('--x', `${dx}px`);
      this.stik.style.setProperty('--y', `${dy}px`);
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.sid) return;
      this.sid = -1;
      Object.assign(this.inp.touch, { mx: 0, my: 0, sprint: false });
      this.stik.classList.remove('aktif', 'lari');
      this.stik.removeAttribute('style');
    };
    zona.addEventListener('pointerup', end);
    zona.addEventListener('pointercancel', end);

    lihat.addEventListener('pointerdown', (e) => {
      if (this.lid >= 0) return;
      this.onTouch();
      this.lid = e.pointerId;
      lihat.setPointerCapture(e.pointerId);
      this.lx = e.clientX;
      this.ly = e.clientY;
    });
    lihat.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lid) return;
      this.inp.touch.lx += e.clientX - this.lx;
      this.inp.touch.ly += e.clientY - this.ly;
      this.lx = e.clientX;
      this.ly = e.clientY;
    });
    const lend = (e: PointerEvent) => {
      if (e.pointerId === this.lid) this.lid = -1;
    };
    lihat.addEventListener('pointerup', lend);
    lihat.addEventListener('pointercancel', lend);

    const t = inp.touch;
    this.add('serang', 'keris', 'Serang', 40, () => ((t.attack = true), inp.press('attack')), () => (t.attack = false));
    this.add('lompat', 'lompat', 'Lompat atau terbang', 34, () => ((t.jump = true), inp.press('jump')), () => (t.jump = false));
    this.add('guling', 'guling', 'Menghindar', 28, () => inp.press('dodge'));
    this.add('jurus', 'hembus', 'Pakai jurus', 32, () => inp.press('skill'));
    this.add('ganti', '', 'Ganti jurus', 0, () => inp.press('skillNext'));
    this.btn.ganti.textContent = '1';
    this.add('selam', 'selam', 'Menyelam atau turun', 30, () => ((t.dive = true), (inp.drop = true)), () => (t.dive = false));
    this.add('aksi', '', 'Aksi', 0, () => inp.press('interact'));
    this.btn.selam.hidden = true;
    this.btn.aksi.hidden = true;
    const atas = $('.t-atas', this.root);
    const up = (n: string, ic: string, label: string, f: () => void) => {
      const b = el('button', `tbt t-${n}`, icon(ic, 24));
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.onclick = () => (this.onTouch(), f());
      atas.append(b);
      this.btn[n] = b;
    };
    up('makan', 'mangga', 'Makan bekal', () => inp.press('eat'));
    up('tunggang', 'kuda', 'Panggil tunggangan', () => inp.press('mount'));
    up('kunci-t', 'kunci', 'Kunci musuh', () => inp.press('lock'));
    up('jeda', 'jeda', 'Jeda', () => this.onMenu());
    this.btn.makan.append(el('small'));
    $('.mini').addEventListener('click', () => this.onMap());
  }

  private add(n: string, ic: string, label: string, size: number, down: () => void, up?: () => void): void {
    const b = el('button', `tbt t-${n}`, ic ? icon(ic, size) : '');
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.onTouch();
      b.setPointerCapture(e.pointerId);
      b.classList.add('tekan');
      down();
    });
    const off = () => {
      b.classList.remove('tekan');
      up?.();
    };
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    this.root.append(b);
    this.btn[n] = b;
  }

  show(on: boolean): void {
    this.root.hidden = !on;
    if (!on) Object.assign(this.inp.touch, { mx: 0, my: 0, sprint: false, jump: false, attack: false, dive: false });
  }
  action(text: string | null, ic = 'tangan'): void {
    const b = this.btn.aksi;
    const k = (text ?? '') + ic;
    if (b.dataset.k === k) return;
    b.dataset.k = k;
    b.hidden = !text;
    if (text) {
      b.innerHTML = icon(ic, 24);
      b.append(text);
      b.setAttribute('aria-label', text);
    }
  }
  state(s: { skill: string | null; icon: string; n: number; cool: number; food: number; mount: boolean; mountIcon: string; dive: boolean; lock: boolean }): void {
    const j = this.btn.jurus;
    j.hidden = !s.skill;
    this.btn.ganti.hidden = s.n < 2;
    if (s.skill && j.dataset.i !== s.icon) {
      j.dataset.i = s.icon;
      j.innerHTML = `${icon(s.icon, 32)}<span class="dingin"></span>`;
      j.setAttribute('aria-label', `Pakai jurus ${s.skill}`);
      this.btn.ganti.innerHTML = icon('guling', 20);
    }
    j.querySelector<HTMLElement>('.dingin')?.style.setProperty('--d', `${Math.round(s.cool * 100)}%`);
    this.btn.makan.hidden = s.food <= 0;
    this.btn.makan.querySelector('small')!.textContent = String(s.food);
    this.btn.tunggang.hidden = !s.mount;
    if (this.btn.tunggang.dataset.i !== s.mountIcon) {
      this.btn.tunggang.dataset.i = s.mountIcon;
      this.btn.tunggang.innerHTML = icon(s.mountIcon, 26);
    }
    this.btn.selam.hidden = !s.dive;
    this.btn['kunci-t'].hidden = !s.lock;
    this.btn.aksi.classList.toggle('geser', s.dive);
  }
}
