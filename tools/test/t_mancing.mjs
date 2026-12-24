// Memancing di semua kawanan ikan: lempar, tunggu, terlambat, tarik, batal, dan catatannya.
import { mulai } from './lib_uji.mjs';
const ok = (n, v, x = '') => console.log(v ? 'LULUS' : 'GAGAL', n, x);
const g = await mulai(process.argv[2], { shrines: ['pesisir'], kepeng: 0, hp: 60, items: { mangga: 0, nasi: 0, jamu: 0 } });
const ke = (i) => g.ev(async (i) => {
  const { game, inp } = nusa; const c = game.core; const s = game.angling.schools[i];
  // Tempat berdiri yang kering dan terjangkau di sekitar kawanan, termasuk papan dermaga.
  let best = null;
  for (let r = 4; r < 12; r += 0.5) for (let a = 0; a < 6.28; a += 0.2) {
    const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r; const y = c.x.floor_y(x, 3 + Math.max(0, c.water(x, z)), z);
    const q = y - c.water(x, z); if (q > -0.35 && q < 3 && (!best || r < best.r)) best = { x, y, z, r };
  }
  if (!best) return null;
  inp.keys.clear(); c.x.teleport(best.x, best.y + 0.15, best.z, 0); game.cam.yaw = Math.atan2(best.x - s.x, best.z - s.z) + 0.5; game.cam.pitch = 0.2; await nusa.run(0.8);
  return +best.r.toFixed(1);
}, i);
const fase = () => g.ev(() => nusa.game.angling.phase);
const sampai = async (f, max = 14) => { for (let t = 0; t < max; t += 0.1) { if ((await fase()) === f) return true; await g.run(0.1); } return false; };
const n = await g.ev(() => nusa.game.angling.schools.length);
let dapat = 0;
for (let i = 0; i < n; i++) {
  const r = await ke(i);
  const p = await g.prompt();
  if (!p?.includes('Pancing ikan')) { ok(`kawanan ${i}`, false, `jarak ${r}, tombol ${p}`); continue; }
  await g.hit('interact'); await g.run(0.2);
  const t = await sampai('tunggu', 3);
  if (i === 0) await g.shot('90_menunggu');
  const b = await sampai('gigit');
  if (i === 0) await g.shot('91_gigit');
  await g.run(0.15);
  const q = await g.prompt();
  await g.hit('interact'); await g.run(0.9);
  if (i === 0 || i === 3) await g.shot(i ? '93_danau' : '92_dapat');
  const s = await g.ev(() => nusa.game.save.items.ikan ?? 0);
  ok(`kawanan ${i}`, t && b && q?.includes('Tarik') && s === dapat + 1, `berdiri ${r} m, ikan ${s}`);
  dapat = s; await g.run(1.8);
  if ((await fase()) !== 'diam') ok('selesai sendiri', false, await fase());
}
const log = await g.ev(() => nusa.game.save.fish);
ok('catatan', Object.keys(log).length > 1, JSON.stringify(log));
ok('kepeng jenis baru', await g.ev(() => nusa.game.save.kepeng > 0), await g.ev(() => nusa.game.save.kepeng));
// Terlambat menarik: ikan lepas, pancing tetap di air.
await ke(0); await g.hit('interact'); await sampai('gigit'); await g.run(1.6);
ok('terlambat, menunggu lagi', (await fase()) === 'tunggu');
// Bergerak membatalkan dan tokoh langsung bisa berjalan.
await g.ev(() => nusa.inp.keys.add('KeyW')); await g.run(0.8); await g.ev(() => nusa.inp.keys.clear());
ok('bergerak membatalkan', (await fase()) === 'diam', JSON.stringify((await g.state()).pos));
// Angkat kail dengan tombol yang sama.
await ke(1); await g.hit('interact'); await sampai('tunggu', 3); await g.run(0.2);
ok('tombol angkat', (await g.prompt())?.includes('Angkat kail')); await g.hit('interact'); await g.run(0.2);
ok('diangkat', (await fase()) === 'diam');
// Dimakan, lalu tercatat di panel bekal.
const h = await g.ev(() => nusa.game.pl[10]); await g.hit('eat'); await g.run(0.2);
ok('ikan bakar dimakan', (await g.ev(() => nusa.game.pl[10])) > h, `${h} -> ${await g.ev(() => nusa.game.pl[10])}`);
await g.ev(() => nusa.menu.pause('tas')); await g.run(0.2);
await g.p.getByText('Catatan ikan').scrollIntoViewIfNeeded(); await g.shot('94_catatan');
ok('panel', (await g.p.getByText(/jenis tertangkap/).textContent()).startsWith(`${Object.keys(log).length} dari 10`));
await g.done();
