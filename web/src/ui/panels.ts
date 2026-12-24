import { aplikasi } from '../aplikasi';
import type { Input } from '../game/input';
import type { Sound } from '../audio';
import { $, el, keycap } from './hud';
import { icon } from './icons';

/** Panel, dialog, dan navigasi fokus untuk keyboard serta stik. */
export class Panels {
  readonly root = $('#panels');
  private stack: { e: HTMLElement; back: (() => void) | null; prev: Element | null }[] = [];
  /** Kursor sedang terkunci sebelum panel pertama dibuka. */
  private relock = false;

  constructor(
    private inp: Input,
    private snd: Sound,
  ) {
    this.root.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button')) this.snd.play(37, 0.6);
    });
    this.root.addEventListener('focusin', () => this.snd.play(36, 0.22, 1, 0, 0.06));
  }
  get open(): boolean {
    return this.stack.length > 0;
  }
  get top(): HTMLElement | null {
    return this.stack.at(-1)?.e ?? null;
  }

  push(e: HTMLElement, back: (() => void) | null): HTMLElement {
    this.stack.push({ e, back, prev: document.activeElement });
    this.root.append(e);
    this.inp.menu = true;
    this.inp.clear();
    this.relock ||= !!document.pointerLockElement;
    this.inp.free();
    const f = e.querySelector<HTMLElement>('[autofocus]') ?? this.items(e)[0];
    f?.focus({ preventScroll: true });
    return e;
  }
  pop(e?: HTMLElement): void {
    const i = e ? this.stack.findIndex((s) => s.e === e) : this.stack.length - 1;
    if (i < 0) return;
    const [s] = this.stack.splice(i, 1);
    s.e.remove();
    this.inp.menu = this.stack.length > 0;
    this.inp.clear();
    if (this.stack.length) (s.prev as HTMLElement | null)?.focus?.({ preventScroll: true });
    else if (this.relock) {
      // Tunggu sebentar: panel lain (misalnya layar judul) bisa langsung menggantikan yang ini.
      setTimeout(() => {
        if (this.stack.length) return;
        this.relock = false;
        if (this.inp.device === 'kb') this.inp.grab();
      }, 0);
    }
  }
  clear(): void {
    while (this.stack.length) this.pop();
  }

  private items(r: HTMLElement): HTMLElement[] {
    return [...r.querySelectorAll<HTMLElement>('button:not([disabled]), select, input, summary, a[href]')].filter((e) => e.offsetParent !== null);
  }

  /** Terjemahkan tombol arah dan stik menjadi perpindahan fokus. */
  update(): void {
    const t = this.stack.at(-1);
    if (!t) return;
    const i = this.inp;
    if (i.hit('back') && t.back) {
      this.snd.play(38, 0.6);
      t.back();
      return;
    }
    const cur = document.activeElement as HTMLElement;
    const list = this.items(t.e);
    if (!list.length) return;
    if (i.hit('ok')) {
      if (list.includes(cur)) cur.click();
      else list[0].focus();
    }
    const range = cur instanceof HTMLInputElement && cur.type === 'range';
    if ((range || cur instanceof HTMLSelectElement) && (i.hit('left') || i.hit('right')) && i.device === 'pad') {
      const d = i.hit('right') ? 1 : -1;
      if (range) (cur as HTMLInputElement).value = String(+(cur as HTMLInputElement).value + d * +((cur as HTMLInputElement).step || 1));
      else (cur as HTMLSelectElement).selectedIndex = Math.max(0, Math.min((cur as HTMLSelectElement).options.length - 1, (cur as HTMLSelectElement).selectedIndex + d));
      cur.dispatchEvent(new Event('input', { bubbles: true }));
      cur.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    if (i.hit('tabL') || i.hit('tabR')) {
      const tabs = [...t.e.querySelectorAll<HTMLElement>('[role="tab"]')];
      const k = tabs.findIndex((x) => x.getAttribute('aria-selected') === 'true');
      if (k >= 0) tabs[(k + (i.hit('tabR') ? 1 : tabs.length - 1)) % tabs.length].click();
      return;
    }
    const dir = i.hit('down') ? [0, 1] : i.hit('up') ? [0, -1] : i.hit('right') ? [1, 0] : i.hit('left') ? [-1, 0] : null;
    if (!dir || (range && dir[0] !== 0)) return;
    if (cur instanceof HTMLSelectElement && dir[1] !== 0 && i.device === 'kb') return;
    if (!list.includes(cur)) {
      list[0].focus();
      return;
    }
    // Pilih elemen terdekat ke arah tombol.
    const a = cur.getBoundingClientRect();
    const [ax, ay] = [a.left + a.width / 2, a.top + a.height / 2];
    let best: HTMLElement | null = null;
    let score = 1e9;
    for (const e of list) {
      if (e === cur) continue;
      const b = e.getBoundingClientRect();
      const dx = b.left + b.width / 2 - ax;
      const dy = b.top + b.height / 2 - ay;
      const along = dx * dir[0] + dy * dir[1];
      if (along < 4) continue;
      const side = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]);
      const s = along + side * 2.2;
      if (s < score) {
        score = s;
        best = e;
      }
    }
    if (best) {
      best.focus({ preventScroll: true });
      best.scrollIntoView({ block: 'nearest' });
    } else if (dir[1]) t.e.querySelector('.isi-menu')?.scrollBy({ top: dir[1] * 90 });
  }

  /** Percakapan baris demi baris; hasilnya indeks pilihan terakhir. */
  dialog(lines: { who?: string; t: string }[], name: string, choices: string[] = [], onLine?: () => void): Promise<number> {
    return new Promise((res) => {
      const e = el('div', 'dialog', '<h2></h2><p></p><div class="kaki"></div>');
      e.setAttribute('role', 'dialog');
      e.setAttribute('aria-label', `Percakapan dengan ${name}`);
      let i = 0;
      let full = '';
      let shown = 0;
      let timer = 0;
      const p = $('p', e);
      const kaki = $('.kaki', e);
      const finish = (r: number) => {
        clearInterval(timer);
        this.pop(e);
        res(r);
      };
      const next = () => {
        if (shown < full.length) {
          shown = full.length;
          p.textContent = full;
          return;
        }
        i++;
        if (i >= lines.length) finish(0);
        else line();
      };
      const line = () => {
        const l = lines[i];
        $('h2', e).textContent = l.who ?? name;
        full = l.t;
        shown = matchMedia('(prefers-reduced-motion: reduce)').matches ? full.length : 0;
        p.textContent = full.slice(0, shown);
        onLine?.();
        clearInterval(timer);
        timer = window.setInterval(() => {
          if (shown >= full.length) return clearInterval(timer);
          shown += 2;
          p.textContent = full.slice(0, shown);
          if (shown % 6 === 0) this.snd.play(36, 0.10, 0.62 + Math.random() * 0.2, 0, 0.05);
        }, 26);
        kaki.innerHTML = '';
        if (i === lines.length - 1 && choices.length) {
          choices.forEach((c, k) => {
            const b = el('button', `tbl${k === 0 ? ' utama' : ''}`);
            b.type = 'button';
            b.textContent = c;
            b.onclick = () => finish(k);
            kaki.append(b);
          });
        } else {
          const b = el('button', 'tbl utama');
          b.type = 'button';
          b.textContent = i === lines.length - 1 ? 'Selesai' : 'Lanjut';
          b.onclick = next;
          kaki.append(b);
        }
        (kaki.firstElementChild as HTMLElement).focus({ preventScroll: true });
      };
      e.addEventListener('click', (ev) => {
        if (!(ev.target as HTMLElement).closest('button') && !(i === lines.length - 1 && choices.length)) next();
      });
      this.push(e, () => (choices.length ? finish(choices.length - 1) : next()));
      line();
    });
  }

  gift(title: string, text: string, ic: string): Promise<void> {
    return new Promise((res) => {
      const e = el('div', 'layar-penuh hadiah', `<div role="dialog" aria-label="Hadiah lentera"><div class="ik">${icon(ic, 44)}</div><h2></h2><p></p><button type="button" class="tbl utama">Terima</button></div>`);
      $('h2', e).textContent = title;
      $('p', e).textContent = text;
      const done = () => {
        this.pop(e);
        res();
      };
      $('button', e).onclick = done;
      this.push(e, done);
    });
  }

  /** Layar cerita penuh, satu kalimat per halaman. */
  story(pages: string[], last: string): Promise<void> {
    return new Promise((res) => {
      let i = 0;
      const e = el('div', 'layar-penuh cerita', '<p></p><button type="button" class="tbl utama"></button>');
      const show = () => {
        const p = $('p', e);
        const n = p.cloneNode() as HTMLElement;
        n.textContent = pages[i];
        p.replaceWith(n);
        $('button', e).textContent = i === pages.length - 1 ? last : 'Lanjut';
      };
      const next = () => {
        i++;
        if (i < pages.length) show();
        else {
          this.pop(e);
          res();
        }
      };
      $('button', e).onclick = next;
      show();
      this.push(e, next);
    });
  }

  controls(): string {
    const k = (a: Parameters<typeof keycap>[1]) => keycap(this.inp, a);
    const rows: [string, string][] = this.inp.device === 'touch'
      ? [['Bergerak', 'Geser di sisi kiri layar. Dorong sampai tepi lingkaran untuk berlari kencang.'], ['Kamera', 'Geser di sisi kanan layar.'], ['Lompat dan terbang', 'Tombol panah. Tekan lagi di udara untuk membuka layangan.'], ['Menyerang', 'Tombol keris. Tahan setelah tebasan untuk serangan berputar.'], ['Menghindar', 'Tombol lingkar.'], ['Jurus', 'Tombol di atas keris. Tombol kecil di sebelahnya mengganti jurus.'], ['Memanjat', 'Dorong stik ke arah tebing atau dinding.'], ['Menyelam dan turun', 'Tombol selam yang muncul saat berenang atau memanjat.'], ['Makan dan tunggangan', 'Tombol mangga dan kuda di bagian atas.'], ['Peta dan jeda', 'Ketuk peta kecil, atau tombol jeda di sebelahnya.'], ['Mode foto', 'Buka jeda, lalu pilih Mode foto.']]
      : [[`Bergerak`, k('move')], ['Kamera', `${k('look')} dan ${k('lock')} untuk mengunci musuh`], ['Lari kencang', k('sprint')], ['Lompat dan terbang', `${k('jump')}, lalu ${k('jump')} lagi di udara`], ['Menyerang', `${k('attack')}, tahan untuk serangan berputar`], ['Menghindar', k('dodge')], ['Bicara, ambil, naik', k('interact')], ['Jurus', `${k('skill')}, ganti dengan ${k('skillNext')}`], ['Makan bekal', k('eat')], ['Panggil tunggangan', k('mount')], ['Menyelam dan turun', k('dive')], ['Memanjat', `Dorong ${k('move')} ke arah tebing`], ['Peta dan jeda', `${k('map')} dan ${k('pause')}`], ['Mode foto', k('photo')]];
    // Di Mac tombol F11 milik sistem, jadi aplikasinya memakai pintasan baku macOS.
    if (aplikasi?.komputer) rows.push(['Layar penuh', `<span class="kunci">${/Mac/.test(navigator.platform) ? 'Control Command F' : 'F11'}</span>, atau lewat Pengaturan`]);
    return `<table class="tombol-tabel"><tbody>${rows.map(([a, b]) => `<tr><th scope="row">${a}</th><td>${b}</td></tr>`).join('')}</tbody></table>`;
  }
}
