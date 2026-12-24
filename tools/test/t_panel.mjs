// Panel: warung, altar, istirahat, peta dan perjalanan cepat, jeda, serta petunjuk awal pemain baru.
import { mulai } from './lib_uji.mjs';
const ok = (n, v, x = '') => console.log(v ? 'LULUS' : 'GAGAL', n, x);
const bagian = process.argv[3] ?? 'ab';
if (bagian.includes('a')) {
  const g = await mulai(process.argv[2], { shrines: ['pesisir', 'sabana'], towers: [0], kepeng: 500, feathers: ['b0', 'b1', 'b2', 'b3'].map((_, i) => i), offered: 0 });
  const teks = () => g.p.evaluate(() => [...document.querySelectorAll('.panel h3, .layar h3, h3')].map((e) => e.textContent).join(' | '));
  const tutup = async () => { await g.p.locator('nav > .tbl').last().click(); await g.run(0.3); };
  await g.ev(() => nusa.game.onShop()); await g.run(0.1);
  await g.shot('40_warung');
  await g.p.getByRole('button', { name: /^Beli/ }).first().click(); await g.run(0.1);
  ok('belanja', await g.ev(() => nusa.game.save.kepeng < 500), await g.ev(() => `${nusa.game.save.kepeng} kepeng, ${JSON.stringify(nusa.game.save.items)}`)); await tutup();
  await g.ev(() => { nusa.game.onAltar(); }); await g.run(0.1); await g.shot('41_altar');
  await g.p.getByRole('button', { name: /Persembahkan 3/ }).first().click(); await g.run(0.2);
  ok('altar', await g.ev(() => nusa.game.save.offered === 3 && nusa.game.save.hpMax > 100), await g.ev(() => `nyawa ${nusa.game.save.hpMax}`)); await tutup();
  await g.ev(() => nusa.game.onRest('Lentera Pesisir')); await g.run(0.1); await g.shot('42_istirahat');
  const h0 = await g.ev(() => nusa.game.hour); console.log('pilihan istirahat:', (await g.p.locator('.isi button, main button, section button').allTextContents()).join(' / '));
  await g.p.getByRole('button', { name: /Malam|malam/ }).first().click().catch(() => {}); await g.run(3);
  const h1 = await g.ev(() => nusa.game.hour); ok('istirahat mengubah waktu', Math.abs(h1 - h0) > 1, `${h0.toFixed(1)} -> ${h1.toFixed(1)}`);
  if (await g.ev(() => nusa.game.ui.open)) await tutup();
  await g.ev(() => nusa.game.onPause('peta')); await g.run(0.2); await g.shot('43_peta');
  await g.p.getByRole('button', { name: 'Lentera Sabana' }).focus(); await g.run(0.1); await g.p.getByRole('button', { name: 'Lentera Sabana' }).click(); await g.run(0.1); await g.shot('44_peta_pilih');
  await g.p.getByRole('button', { name: 'Pergi ke sini' }).click(); await g.run(2);
  const d = await g.ev(() => nusa.game.lantern.get('sabana').p.distanceTo(nusa.game.pos)); ok('perjalanan cepat', d < 16 && (await g.state()).mode === 'main', `${d.toFixed(1)} m dari lentera`);
  for (const t of ['misi', 'tas', 'cara', 'setelan']) { await g.ev((t) => nusa.game.onPause(t), t); await g.run(0.1); await g.shot(`45_${t}`); await tutup(); }
  await g.done();
}
if (bagian.includes('b')) {
  const g = await mulai(process.argv[2], { lessons: [], shrines: [], quests: {} });
  const h = () => g.p.evaluate(() => { const e = document.querySelector('.petunjuk'); return e.hidden ? null : e.textContent; });
  await g.run(1); console.log(await g.ev(() => JSON.stringify({ mode: nusa.game.mode, spot: nusa.game.spot?.text, t: nusa.game.lessonT, l: nusa.game.save.lessons, ui: nusa.game.ui.open }))); ok('petunjuk jalan', /berjalan/.test((await h()) ?? ''), await h()); await g.shot('46_petunjuk');
  await g.keys('KeyW'); await g.run(1.2); await g.keys(); await g.run(1); ok('petunjuk kamera', /melihat/.test((await h()) ?? ''), await h());
  await g.ev(() => { nusa.inp.look.x = 0.1; nusa.game.lesson; }); await g.run(0.034); await g.run(0.9);
  if (/melihat/.test((await h()) ?? '')) { await g.p.mouse.move(400, 300); await g.p.mouse.down(); await g.p.mouse.move(520, 300, { steps: 6 }); await g.run(0.2); await g.p.mouse.up(); await g.run(1); }
  console.log('sesudah kamera:', await h(), await g.ev(() => JSON.stringify(nusa.game.save.lessons)));
  await g.keys('KeyW', 'ShiftLeft'); await g.run(2); await g.keys(); await g.run(1); console.log('sesudah lari:', await h(), await g.ev(() => JSON.stringify(nusa.game.save.lessons)));
  await g.done();
}
