import './ui/style.css';
import { aplikasi } from './aplikasi';
import { Sound } from './audio';
import { LOADTIPS } from './data/story';
import { Game } from './game/game';
import { Input } from './game/input';
import { loadSettings } from './game/state';
import { frustumPlanes } from './gfx/common';
import { Engine } from './gfx/engine';
import { QUALITY, guessQuality } from './quality';
import { $, Hud, el } from './ui/hud';
import { logo } from './ui/icons';
import { Menu } from './ui/menu';
import { Panels } from './ui/panels';
import { Touch } from './ui/touch';

const load = $('#load');
$('.logo', load).innerHTML = logo();
const tip = $('#load-tip');
const msg = $('#load-msg');
const bar = $('.bar', load);
tip.textContent = LOADTIPS[Math.floor(Math.random() * LOADTIPS.length)];

function fail(title: string, text: string): void {
  load.classList.remove('off');
  load.classList.add('err');
  tip.textContent = title;
  msg.textContent = text;
  const b = el('button', 'tbl utama');
  b.type = 'button';
  b.textContent = 'Muat ulang';
  b.onclick = () => location.reload();
  if (!$('.tbl', load)) $('.load-in', load).append(b);
}

async function boot(): Promise<void> {
  const canvas = $<HTMLCanvasElement>('#c');
  const probe = document.createElement('canvas').getContext('webgl2');
  if (!probe) return fail('Perangkat ini belum bisa menjalankan Layang Nusa.', 'Game ini membutuhkan WebGL 2. Coba peramban versi terbaru, atau aktifkan akselerasi grafis di pengaturannya.');
  const set = loadSettings();
  const url = new URLSearchParams(location.search);
  const pick = url.get('q') ?? set.quality;
  const quality = QUALITY[pick] ? pick : guessQuality(probe);
  probe.getExtension('WEBGL_lose_context')?.loseContext();

  const eng = new Engine(canvas, QUALITY[quality]);
  eng.userScale = set.scale;
  await eng.load((k, m) => {
    $('i', bar).style.width = `${Math.round(k * 100)}%`;
    bar.setAttribute('aria-valuenow', String(Math.round(k * 100)));
    msg.textContent = m;
  });

  const inp = new Input(canvas);
  Object.assign(inp, { sens: set.sens, invertY: set.invertY, vibrate: set.vibrate });
  const snd = new Sound(eng.core);
  Object.assign(snd.vol, { music: set.music, sfx: set.sfx });
  const hud = new Hud(inp);
  const ui = new Panels(inp, snd);
  const touch = new Touch(inp);
  const game = new Game(eng, inp, snd, hud, ui, touch, set);
  const menu = new Menu(game);

  touch.onTouch = () => {
    snd.start();
    inp.use('touch');
  };
  inp.onDevice = () => game.refreshTouch();
  addEventListener('pointerdown', (e) => {
    snd.start();
    if (e.pointerType === 'touch') inp.use('touch');
  }, { capture: true });
  // iOS hanya memberi izin suara pada akhir sentuhan, bukan pada awalnya. Panggilan ulang tidak berbiaya.
  for (const t of ['touchend', 'pointerup', 'click', 'keydown']) addEventListener(t, () => snd.start(), { capture: true, passive: true });
  if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) inp.use('touch');
  addEventListener('resize', () => eng.resize());
  document.addEventListener('visibilitychange', () => {
    snd.suspend(document.hidden);
    if (document.hidden && game.mode === 'main') {
      game.persist(true);
      if (!ui.open) menu.pause('misi');
    }
  });
  addEventListener('pagehide', () => game.persist(true));
  // Tombol kembali Android: tutup panel atau jeda dulu; baru di layar judul aplikasinya boleh ditutup (false).
  Object.assign(window, {
    nusaKembali: () => {
      if (ui.top?.classList.contains('judul')) return false;
      inp.press(ui.open ? 'back' : 'pause');
      return true;
    },
  });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    game.persist();
    fail('Grafis perangkat terputus.', 'Perjalananmu sudah tersimpan. Muat ulang untuk melanjutkan, dan pertimbangkan kualitas grafis yang lebih rendah.');
  });

  menu.title();
  // Peramban menunggu sentuhan pertama sebelum mengizinkan suara; aplikasi tidak perlu.
  if (aplikasi) snd.start();
  msg.textContent = 'Menyalakan lentera';
  await eng.warm();
  let last = performance.now();
  let stop = false;
  const manual = url.has('uji');
  const tick = (now: number): void => {
    if (stop) return;
    const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000));
    last = now;
    game.frame(dt);
    requestAnimationFrame(tick);
  };
  if (!manual) requestAnimationFrame(tick);
  game.frame(0.016);
  load.classList.add('off');
  setTimeout(() => load.remove(), 900);
  // Kait untuk uji otomatis dan rekaman.
  (window as unknown as Record<string, unknown>).nusa = {
    game, eng, menu, inp, snd,
    async run(sec: number, dt = 1 / 30, draw = false) {
      for (let t = 0; t < sec; t += dt) {
        const r = eng.render.bind(eng);
        if (!draw) eng.render = () => {};
        game.frame(dt);
        eng.render = r;
        for (let i = 0; i < 4; i++) await null;
      }
    },
    halt: () => (stop = true),
    planes: frustumPlanes,
  };
  (window as unknown as Record<string, unknown>).ready = true;
  // Terbaca di catatan sistem Android; dipakai uji aplikasi untuk tahu kapan dunia selesai dimuat.
  if (aplikasi) console.info('Layang Nusa siap');
}

// Situs mandiri bisa dipasang ke layar utama dan dibuka tanpa internet.
if (import.meta.env.PROD && 'serviceWorker' in navigator && !aplikasi && !('__PAKET__' in window)) {
  addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

boot().catch((e: Error) => {
  console.error(e);
  (window as unknown as Record<string, unknown>).failed = String(e?.stack ?? e);
  fail('Dunia gagal dimuat.', e.message);
});
