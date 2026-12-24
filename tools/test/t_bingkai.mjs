// Di dalam bingkai yang membatasi banyak hal: stik, penyimpanan, kunci kursor, layar penuh, dan suara ditolak.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const ok = (n, v, x = '') => console.log(v ? 'LULUS' : 'GAGAL', n, x);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 480, height: 270 } })).newPage();
const err = []; p.on('pageerror', (e) => err.push(e.message));
await p.addInitScript(() => {
  const tolak = () => { throw new DOMException('ditolak', 'SecurityError'); };
  navigator.getGamepads = tolak;
  Object.defineProperty(window, 'localStorage', { get: tolak });
  Element.prototype.requestPointerLock = () => Promise.reject(new DOMException('ditolak', 'NotAllowedError'));
  Element.prototype.requestFullscreen = () => Promise.reject(new DOMException('ditolak', 'NotAllowedError'));
  window.AudioContext = function () { tolak(); };
  navigator.vibrate = tolak;
});
await p.goto(`${process.env.URL ?? 'http://localhost:5173/'}?uji=1&q=hemat`);
await p.waitForFunction(() => window.ready || window.failed, null, { timeout: 60000 });
ok('memuat', await p.evaluate(() => !window.failed));
const run = (s) => p.evaluate((s) => nusa.run(s), s);
await p.getByRole('button', { name: 'Mulai petualangan' }).click(); await run(0.3); await p.getByRole('button', { name: 'Raka' }).click(); await run(0.1);
for (let i = 0; i < 9 && (await p.locator('.cerita button').count()); i++) { await p.locator('.cerita button').click(); await run(0.1); }
await p.evaluate(() => nusa.inp.keys.add('KeyW')); await run(2); await p.evaluate(() => { nusa.inp.keys.clear(); nusa.inp.press('attack'); }); await run(0.5);
ok('bisa bermain', await p.evaluate(() => nusa.game.mode === 'main' && Math.hypot(nusa.game.pos.x + 172, nusa.game.pos.z - 621) > 4));
await p.evaluate(() => { nusa.game.save.kepeng = 88; nusa.game.onPause('misi'); }); await run(0.1); await p.getByRole('button', { name: 'Simpan dan keluar' }).click(); await run(0.2);
await p.getByRole('button', { name: /^Lanjutkan/ }).click(); await run(0.3); ok('kemajuan bertahan di memori', await p.evaluate(() => nusa.game.save.kepeng === 88));
await p.evaluate(() => { nusa.inp.use('touch'); nusa.inp.rumble(1, 1, 100); }).catch((e) => ok('getar ditolak dengan tenang', false, e.message.slice(0, 80)));
console.log('galat:', err.length ? err.slice(0, 4) : 'tidak ada'); await b.close();
