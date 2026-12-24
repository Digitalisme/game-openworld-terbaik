// Sisi game dari aplikasi komputer dan Android, dengan jembatan tiruan: menu, layar penuh, foto, stik, dan tombol kembali.
import { open } from './play.mjs';
const ok = (n, v, x = '') => console.log(v ? 'LULUS' : 'GAGAL', n, x);
const save = { v: 1, hero: 'raka', pos: [-196, 0, 596, 2.4], hour: 9, shrines: ['pesisir'], towers: [], chests: [], campChests: [], camps: [], feathers: [], offered: 0, kepeng: 50, items: {}, fish: {}, hp: 100, hpMax: 100, staMax: 100, asah: 0, quests: {}, tracked: 'utama', horse: false, regions: [], finale: false, play: 0, skill: 0, lessons: ['gerak', 'kamera', 'lari', 'terbang', 'jurus'] };
const foto = async (g) => {
  await g.ev((s) => { nusa.game.ui.clear(); nusa.menu.start(s, true); }, save); await g.run(0.4);
  await g.ev(() => nusa.game.startPhoto()); await g.run(0.3);
  await g.ev(async () => { nusa.game.shoot(); await nusa.run(0.1, 1 / 30, true); }); await g.p.locator('.jepretan').waitFor();
  const teks = await g.p.locator('.jepretan p').textContent();
  await g.p.getByRole('button', { name: 'Simpan foto' }).click(); await g.p.getByRole('button', { name: 'Tersimpan' }).waitFor();
  return teks;
};
{
  const g = await open({ out: process.argv[2], init: () => { window.catat = []; let p = false; window.nusaKomputer = { keluar: () => catat.push('keluar'), penuh: async (on) => (on === undefined ? p : (catat.push(`penuh ${on}`), (p = on))), foto: async (n, d) => (catat.push(`${n} ${d.byteLength}`), true) }; } });
  await g.p.getByRole('button', { name: 'Pengaturan' }).click(); await g.run(0.1);
  await g.p.locator('#s-penuh').check(); ok('layar penuh lewat aplikasi', (await g.ev(() => catat.at(-1))) === 'penuh true');
  await g.p.getByRole('button', { name: 'Kembali' }).click(); await g.run(0.1);
  await g.p.getByRole('button', { name: 'Cara bermain' }).click(); await g.run(0.1); ok('pintasan layar penuh tertulis', await g.p.getByRole('row', { name: /Layar penuh F11/ }).count() === 1);
  await g.p.getByRole('button', { name: 'Kembali' }).click(); await g.run(0.1);
  await g.p.getByRole('button', { name: 'Keluar dari permainan' }).click(); ok('tombol keluar', (await g.ev(() => catat.at(-1))) === 'keluar');
  const t = await foto(g); const c = await g.ev(() => catat.at(-1));
  ok('foto ke folder Gambar', /^layang-nusa-\d{8}-\d{6}\.jpg \d{4,}$/.test(c) && t.includes('folder Gambar'), c);
  await g.done();
}
{
  const g = await open({ out: process.argv[2], w: 844, h: 390, touch: true, dpr: 1, init: () => { window.catat = []; window.nusaAndroid = { foto: (n, b) => (catat.push(`${n} ${b.slice(0, 4)} ${b.length}`), true), getar: (...a) => catat.push(`getar ${a}`) }; } });
  ok('tanpa tombol keluar dan layar penuh', !(await g.p.getByText(/Keluar dari permainan|Layar penuh/).count()));
  ok('kembali di judul menutup aplikasi', (await g.ev(() => nusaKembali())) === false);
  const stik = (axes, tekan = {}) => g.ev(([axes, tekan]) => nusaStik('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', axes, Array.from({ length: 17 }, (_, i) => tekan[i] ?? 0)), [axes, tekan]);
  // Tekan dan lepas sebelum permainan sempat membaca: tetap terhitung.
  await stik([0, 0, 0, 0], { 0: 1 }); await stik([0, 0, 0, 0]); await g.run(0.1);
  ok('tombol A singkat memilih menu', await g.p.getByText('Siapa yang akan menerbangkan layangan ini?').count() === 1);
  ok('kembali menutup panel', (await g.ev(() => nusaKembali())) === true); await g.run(0.2); await g.shot('99_android_judul');
  const t = await foto(g); const c = await g.ev(() => catat.find((x) => x.startsWith('layang')));
  ok('foto ke galeri', /^layang-nusa-\d{8}-\d{6}\.jpg \/9j\/ \d{4,}$/.test(c) && t.includes('galeri'), c);
  await g.ev(() => { nusa.game.endPhoto(); nusa.game.ui.clear(); }); await g.run(0.3);
  const a = (await g.state()).pos; await stik([0, -1, 0, 0]); await g.run(1.2); const b = (await g.state()).pos;
  ok('stik menggerakkan tokoh', Math.hypot(b[0] - a[0], b[2] - a[2]) > 3, `${Math.hypot(b[0] - a[0], b[2] - a[2]).toFixed(1)} m`);
  await g.ev(() => nusa.inp.rumble(0.5, 0.5, 120)); ok('getaran stik', (await g.ev(() => catat.at(-1))) === 'getar 120,0.5,0.5', await g.ev(() => catat.at(-1)));
  await stik([0, 0, 0, 0]); await g.ev(() => nusaKembali()); await g.run(0.2); ok('kembali menjeda', await g.ev(() => nusa.game.ui.open));
  await g.ev(() => nusaKembali()); await g.run(0.2); ok('kembali lagi meneruskan', !(await g.ev(() => nusa.game.ui.open)));
  await g.ev(() => nusaStik(null, [], [])); await g.run(0.2); ok('stik terputus menjeda', await g.ev(() => nusa.game.ui.open && nusa.inp.device === 'touch'));
  await g.done();
}
