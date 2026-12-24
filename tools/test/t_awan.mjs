// Simpanan akun: tiru penampil Claude (db, user, downloads) lalu mainkan semua urutan yang mungkin.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.env.URL ?? 'http://localhost:5173/';
const ok = (n, v, x = '') => console.log(v ? 'LULUS' : 'GAGAL', n, x);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const save = (o) => ({ v: 1, hero: 'sekar', pos: [-196, 4.6, 596, 2.4], hour: 9, shrines: ['pesisir', 'sabana', 'danau'], towers: [], chests: [], campChests: [], camps: [], feathers: [], offered: 0, kepeng: 777, items: { mangga: 2 }, hp: 100, hpMax: 120, staMax: 100, asah: 1, quests: { utama: { step: 2, n: 0, done: false } }, tracked: 'utama', horse: false, regions: ['Kampung Muara'], finale: false, play: 7800, skill: 0, lessons: ['gerak', 'kamera', 'lari', 'tempur', 'terbang', 'jurus'], treasure: false, jid: 'jauh', at: Date.now() - 60000, ...o });
/** delay = kapan penampil menjawab; remote = isi simpanan akun; local = simpanan perangkat. */
async function buka({ delay = 0, remote = null, local = null }) {
  const p = await (await b.newContext({ viewport: { width: 640, height: 360 } })).newPage();
  p.setDefaultTimeout(5000);
  const err = []; p.on('pageerror', (e) => { err.push(e.message); semuaGalat.push(e.message); });
  await p.addInitScript(([delay, remote, local]) => {
    if (local) localStorage.setItem('layang-nusa:save', JSON.stringify(local));
    const w = (window.__awan = { tulis: [], unduh: [], isi: remote, buka: null, dini: 0, terjawab: false });
    const jawab = delay === 'nanti' ? new Promise((r) => (w.buka = r)) : new Promise((r) => setTimeout(r, delay));
    window.claude = { use: async (n) => {
      if (n === 'user') return { id: async () => 'u_uji' };
      if (n === 'downloads') return { save: async (r) => { w.unduh.push([r.filename, r.data.size]); return { status: 'saved' }; } };
      if (n === 'db') return { doc: (path) => ({
        onSnapshot: (f) => { f({ exists: false, data: () => undefined, metadata: { fromCache: true } }); jawab.then(() => { w.terjawab = true; f({ exists: !!w.isi, data: () => w.isi ?? undefined, metadata: { fromCache: false } }); }); return () => {}; },
        set: async (d) => { if (!w.terjawab) w.dini++; w.tulis.push([path, JSON.parse(JSON.stringify(d))]); w.isi = d; },
      }) };
      return null;
    } };
  }, [delay, remote, local]);
  await p.goto(`${url}?uji=1&q=hemat`);
  await p.waitForFunction(() => window.ready || window.failed, null, { timeout: 40000 });
  await p.waitForTimeout(150);
  const run = (s) => p.evaluate((s) => nusa.run(s), s);
  const w = () => p.evaluate(() => ({ n: __awan.tulis.length, akhir: __awan.tulis.at(-1)?.[1], path: __awan.tulis[0]?.[0], dini: __awan.dini, unduh: __awan.unduh }));
  const menu = () => p.locator('.judul nav > button').allTextContents();
  const klik = (t) => p.getByRole('button', { name: t }).first().click();
  return { p, run, w, menu, klik, err, tutup: () => p.context().close() };
}
const [out = '/tmp', bagian = '123456'] = process.argv.slice(2);
const semuaGalat = [];
if (bagian.includes('1')) {
  const g = await buka({ remote: save({}) });
  const m = await g.menu(); ok('perangkat baru melihat simpanan akun', /Lanjutkan \(3 dari 7/.test(m[0]), m.join(' | '));
  await g.klik(/^Lanjutkan \(3/); await g.run(0.5);
  ok('simpanan akun dimainkan', await g.p.evaluate(() => nusa.game.save.kepeng === 777 && nusa.game.save.jid === 'jauh'));
  await g.p.evaluate(async () => { nusa.game.gain('kepeng', 5); nusa.game.persist(); await new Promise((r) => setTimeout(r, 50)); });
  const w = await g.w(); ok('kemajuan diteruskan ke akun', w.n === 1 && w.akhir.kepeng === 782 && w.path === 'data/users/u_uji/simpanan', `${w.n} tulisan`);
  await g.p.evaluate(async () => { for (let i = 0; i < 5; i++) { nusa.game.gain('kepeng', 1); nusa.game.persist(); } await new Promise((r) => setTimeout(r, 50)); });
  ok('tulisan beruntun ditahan', (await g.w()).n === 1);
  await g.p.evaluate(async () => { nusa.game.persist(true); await new Promise((r) => setTimeout(r, 50)); });
  const v = await g.w(); ok('halaman ditinggalkan: langsung ditulis', v.n === 2 && v.akhir.kepeng === 787); ok('tanpa galat', !g.err.length, g.err.join()); await g.tutup();
}
if (bagian.includes('2')) {
  const g = await buka({ remote: save({ jid: 'jauh' }), local: save({ jid: 'dekat', shrines: ['pesisir'], kepeng: 5 }) });
  const m = await g.menu(); ok('dua perjalanan berbeda ditawarkan', m.some((t) => /^Lanjutkan \(1 dari/.test(t)) && m.some((t) => /perangkat lain \(3 dari/.test(t)), m.join(' | '));
  await g.p.screenshot({ path: out + '/60_judul_awan.png' });
  await g.tutup();
}
if (bagian.includes('3')) {
  const g = await buka({ delay: 'nanti', remote: save({}) });
  const m = await g.menu(); ok('sebelum terjawab: menu biasa', /Mulai petualangan/.test(m[0]), m[0]);
  await g.klik('Mulai petualangan'); await g.run(0.2); await g.klik('Raka'); for (let i = 0; i < 9 && (await g.p.locator('.cerita button').count()); i++) { await g.p.locator('.cerita button').click(); await g.run(0.1); }
  await g.run(0.6); await g.p.evaluate(() => nusa.game.persist()); ok('tidak menulis sebelum terjawab', (await g.w()).n === 0);
  await g.p.evaluate(async () => { __awan.buka(); await new Promise((r) => setTimeout(r, 60)); }); await g.run(0.3);
  ok('pemain ditanya', await g.p.getByRole('alertdialog').count() === 1, (await g.p.locator('[role=alertdialog] p').textContent().catch(() => '')) ?? ''); ok('belum ada yang tertimpa', (await g.w()).n === 0);
  await g.p.screenshot({ path: out + '/61_tanya_awan.png' });
  await g.klik('Teruskan yang itu'); await g.run(0.4); ok('beralih ke simpanan akun', await g.p.evaluate(() => nusa.game.save.jid === 'jauh' && !nusa.game.ui.open && !nusa.game.ask)); ok('tanpa galat', !g.err.length, g.err.join()); await g.tutup();
}
if (bagian.includes('4')) {
  const g = await buka({ delay: 'nanti', remote: save({}), local: save({ jid: 'dekat', kepeng: 9 }) });
  await g.klik(/^Lanjutkan/); await g.run(0.3); await g.p.evaluate(async () => { __awan.buka(); await new Promise((r) => setTimeout(r, 60)); }); await g.run(0.3);
  await g.klik('Tetap di sini'); await g.run(0.2); await g.p.evaluate(async () => { nusa.game.gain('kepeng', 1); nusa.game.persist(); await new Promise((r) => setTimeout(r, 50)); });
  const w = await g.w(); ok('tetap di sini: perjalanan ini diteruskan', w.n === 1 && w.akhir.jid === 'dekat' && w.akhir.kepeng === 10); await g.tutup();
}
if (bagian.includes('5')) {
  const g = await buka({ remote: save({ jid: 'sama', at: 1000, kepeng: 1 }), local: save({ jid: 'sama', kepeng: 50 }) });
  const m = await g.menu(); ok('perangkat ini lebih baru: tidak ada pilihan ganda', !m.some((t) => /perangkat lain/.test(t)));
  await g.klik(/^Lanjutkan/); await g.run(0.3); ok('memakai yang terbaru', await g.p.evaluate(() => nusa.game.save.kepeng === 50)); await g.tutup();
}
if (bagian.includes('6')) {
  const g = await buka({ local: save({}) }); await g.klik(/^Lanjutkan/); await g.run(0.3); await g.p.evaluate(() => nusa.game.startPhoto()); await g.run(0.1);
  await g.klik('Ambil foto'); await g.p.evaluate(() => nusa.run(0.034, 0.034, true)); await g.p.waitForSelector('.jepretan img'); await g.klik('Simpan foto'); await g.p.waitForTimeout(100);
  const w = await g.w(); ok('foto disimpan lewat penampil', w.unduh.length === 1 && w.unduh[0][1] > 5000, JSON.stringify(w.unduh)); ok('tombol berubah', await g.p.getByRole('button', { name: 'Tersimpan' }).count() === 1); await g.tutup();
}
console.log('galat:', semuaGalat.length ? semuaGalat : 'tidak ada');
await b.close();
