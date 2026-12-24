// Pengendali uji: menjalankan skenario di game sungguhan dan menyimpan tangkapan layar.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
export async function open(opt = {}) {
  const out = opt.out ?? process.env.SHOTS ?? '/tmp/shots';
  mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: opt.w ?? 960, height: opt.h ?? 540 }, hasTouch: !!opt.touch, isMobile: !!opt.touch, deviceScaleFactor: opt.dpr ?? 1 });
  const p = await ctx.newPage();
  if (opt.init) await p.addInitScript(opt.init);
  let n = 0;
  const errors = [];
  p.on('console', (m) => {
    const t = m.text();
    if (/GPU stall|GL Driver|vite\]|useProgram|AudioContext/.test(t)) return;
    if (m.type() === 'error' || /ERROR/.test(t)) errors.push(t.slice(0, 300));
    if (n++ < 12) console.log(`[${m.type()}]`, t.split('\n').filter((l, i) => i < 2 || /ERROR|^>/.test(l)).join('\n').slice(0, 600));
  });
  p.setDefaultTimeout(6000);
  p.on('crash', () => console.log('[HALAMAN CRASH]'));
  p.on('pageerror', (e) => { errors.push(e.message); console.log('[pageerror]', (e.stack ?? e.message).slice(0, 900)); });
  const url = opt.url ?? process.env.URL ?? 'http://localhost:5173/';
  await p.goto(`${url}?uji=1&q=${opt.q ?? 'sedang'}`);
  await p.waitForFunction(() => window.ready || window.failed, null, { timeout: 90000 });
  const f = await p.evaluate(() => window.failed);
  if (f) { console.log('GAGAL', f); await b.close(); process.exit(1); }
  const api = {
    b, p, errors, out,
    ev: (f, a) => p.evaluate(f, a),
    run: (s, dt = 1 / 30) => p.evaluate(([s, dt]) => window.nusa.run(s, dt), [s, dt]),
    shot: async (name) => { await p.evaluate(() => window.nusa.run(0.034, 0.034, true)); await p.screenshot({ path: `${out}/${name}.png`, timeout: 45000 }); },
    click: async (text) => { await p.getByRole('button', { name: text }).first().click(); },
    state: () => p.evaluate(() => { const g = window.nusa.game; return { mode: g.mode, pos: g.pos.toArray().map((v) => +v.toFixed(1)), st: g.pl[7], anim: g.pl[8], hp: +g.pl[10].toFixed(0), sta: +g.pl[12].toFixed(0), sp: +g.pl[15].toFixed(1), ui: g.ui.open }; }),
    done: async () => { console.log('galat:', errors.length ? errors.slice(0, 5) : 'tidak ada'); await b.close(); },
  };
  return api;
}
