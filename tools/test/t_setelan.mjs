// Setiap kontrol di Pengaturan, Cara bermain, Misi, Bekal, dan layar judul benar-benar berpengaruh.
import { open } from './play.mjs';
const ok = (n, v, x = '') => console.log(v ? 'LULUS' : 'GAGAL', n, x);
const g = await open({ out: process.argv[2] ?? '/tmp', q: 'hemat', w: 640, h: 400 });
const baca = () => g.ev(() => { const { game, inp, snd, eng } = nusa; return { ...game.set, inpSens: inp.sens, inv: inp.invertY, vib: inp.vibrate, mus: snd.vol.music, sfx: snd.vol.sfx, skala: eng.userScale }; });
const isi = (id, v) => g.ev(([id, v]) => { const e = document.querySelector('#s-' + id); if (e.type === 'checkbox') e.click(); else { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } }, [id, v]);
await g.click('Cara bermain'); await g.run(0.1); ok('judul: cara bermain', (await g.p.locator('.tombol-tabel tr').count()) > 8); await g.click('Kembali'); await g.run(0.1);
await g.click('Pengaturan'); await g.run(0.1);
const a = await baca();
for (const [id, v] of [['skala', 0.7], ['sens', 1.8], ['balik', 1], ['musik', 0.2], ['suara', 0.35], ['getar', 0], ['mini', 0], ['fps', 1]]) await isi(id, v);
const b = await baca();
ok('ketajaman gambar', b.scale === 0.7 && b.skala === 0.7); ok('kepekaan kamera', b.sens === 1.8 && b.inpSens === 1.8); ok('balik arah kamera', b.invertY !== a.invertY && b.inv === b.invertY); ok('musik', b.mus === 0.2); ok('suara', b.sfx === 0.35); ok('getaran', b.vibrate !== a.vibrate && b.vib === b.vibrate); ok('peta kecil', b.minimap !== a.minimap); ok('laju gambar', b.fps !== a.fps);
ok('label terikat ke setiap isian', await g.ev(() => [...document.querySelectorAll('.setel input, .setel select')].every((e) => e.labels.length === 1)));
await isi('kualitas', 'sedang'); ok('ganti kualitas menawarkan muat ulang', (await g.p.getByRole('button', { name: /Muat ulang/ }).count()) === 1);
ok('pengaturan tersimpan', await g.ev(() => JSON.parse(localStorage.getItem('layang-nusa:setelan')).quality === 'sedang'));
await g.click('Kembali'); await g.run(0.1);
await g.ev(() => { nusa.menu.start({ v: 1, hero: 'raka', pos: [-172, 4.5, 621, 3.14], hour: 9, shrines: ['pesisir'], towers: [], chests: [], campChests: [], camps: [], feathers: [], offered: 0, kepeng: 50, items: { mangga: 2 }, hp: 60, hpMax: 100, staMax: 100, asah: 0, quests: { utama: { step: 2, n: 0, done: false }, mangga: { step: 0, n: 0, done: false } }, tracked: 'utama', horse: false, regions: [], finale: false, play: 0, skill: 0, lessons: ['gerak', 'kamera', 'lari', 'tempur', 'terbang', 'jurus'], treasure: false, jid: 'x', at: 1 }, false); });
await g.run(0.4); ok('peta kecil tersembunyi', await g.ev(() => document.querySelector('.mini').hidden)); ok('laju gambar tampil', await g.ev(() => !document.querySelector('.fps').hidden));
await g.ev(() => nusa.game.onPause('misi')); await g.run(0.1); await g.click('Ikuti misi ini'); await g.run(0.1); ok('ikuti misi', await g.ev(() => nusa.game.save.tracked === 'mangga'));
await g.p.getByRole('tab', { name: 'Bekal dan jurus' }).click(); await g.run(0.1); await g.p.getByRole('button', { name: 'Pakai' }).first().click(); await g.run(0.1); ok('pakai bekal', await g.ev(() => nusa.game.save.items.mangga === 1)); ok('bekal kosong terkunci', await g.p.getByRole('button', { name: 'Pakai' }).nth(1).isDisabled());
// Tombol yang terlihat harus bernama dan bertanda kursor.
ok('semua tombol bernama', await g.ev(() => [...document.querySelectorAll('button')].filter((e) => e.offsetParent).every((e) => (e.textContent.trim() || e.getAttribute('aria-label') || '').length > 0)));
ok('kursor tombol', await g.ev(() => [...document.querySelectorAll('#panels button:not([disabled])')].filter((e) => e.offsetParent).every((e) => getComputedStyle(e).cursor === 'pointer')));
// Papan ketik saja: Tab berputar di dalam panel, fokus terlihat, Escape menutup.
await g.p.keyboard.press('Tab'); ok('fokus terlihat', await g.ev(() => { const s = getComputedStyle(document.activeElement); return document.activeElement !== document.body && (s.outlineStyle !== 'none' || s.boxShadow !== 'none'); }));
await g.p.keyboard.press('Escape'); await g.run(0.2); ok('Escape menutup jeda', await g.ev(() => !nusa.game.ui.open));
await g.ev(() => nusa.game.onPause('misi')); await g.run(0.1); await g.click('Simpan dan keluar'); await g.run(0.2); ok('simpan dan keluar', await g.ev(() => nusa.game.mode === 'judul' && !!localStorage.getItem('layang-nusa:save')));
await g.click('Petualangan baru'); await g.run(0.1); ok('mulai ulang minta persetujuan', (await g.p.getByRole('alertdialog').count()) === 1); await g.click('Batal'); await g.run(0.1); ok('batal', (await g.p.getByRole('alertdialog').count()) === 0);
await g.click('Petualangan baru'); await g.click('Mulai dari awal'); await g.run(0.2); await g.click('Kembali'); await g.run(0.2); ok('pilih tokoh lalu kembali', await g.ev(() => nusa.game.mode === 'judul'));
await g.done();
