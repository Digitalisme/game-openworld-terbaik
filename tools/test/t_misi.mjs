// Semua misi sampingan dari tawaran sampai selesai, lewat percakapan dan tempat aslinya.
import { mulai } from './lib_uji.mjs';
const g = await mulai(process.argv[2], { shrines: ['pesisir'] }, { q: 'hemat' });
const ok = (n, v, x = '') => console.log(v ? 'LULUS' : 'GAGAL', n, x);
const S = (id) => g.ev((id) => JSON.stringify(nusa.game.save.quests[id] ?? null), id);
// Dekati warga, buka percakapan, lalu tekan tombol sampai habis (pilihan pertama).
const bicara = async (id) => {
  await g.ev((id) => { const { game } = nusa; const p = game.npcAt(id); const a = 0.6; game.core.x.teleport(p.x + Math.sin(a) * 1.5, p.y + 0.15, p.z + Math.cos(a) * 1.5, a + Math.PI); }, id);
  await g.run(0.3);
  const t = await g.prompt();
  await g.hit('interact'); await g.run(0.2);
  for (let i = 0; i < 16 && (await g.ev(() => nusa.game.ui.open)); i++) { await g.hit('ok'); await g.run(0.12); await g.ev(() => document.querySelector('.dialog .kaki button')?.click()); await g.run(0.12); }
  return t;
};
const bagian = process.argv[3] ?? 'mangga,kambing,topeng,naga,layang';
for (const [id, giver] of [['mangga', 'sari'], ['kambing', 'joko'], ['topeng', 'laras'], ['naga', 'umar'], ['layang', 'dimas']]) {
  if (!bagian.includes(id)) continue;
  const t = await bicara(giver); const a = await S(id);
  if (a === 'null') { ok(`${id}: tawaran`, false, t); continue; }
  if (id === 'mangga') {
    // Mangga jatuh sungguhan di sekitar kampung: hitung yang tersedia dekat pemain.
    const n = await g.ev(async () => { const { game } = nusa; const L = [...game.mango].map((m) => ({ m, d: m.p.distanceTo(game.pos) })).sort((a, b) => a.d - b.d); let n = 0; for (const { m } of L) { if (game.save.quests.mangga.step) break; game.core.x.teleport(m.p.x + 0.4, m.p.y + 0.3, m.p.z, 0); await nusa.run(0.25); n++; } return `${n} titik, terjauh ${L[n - 1].d.toFixed(0)} m, total ${L.length}`; });
    console.log('  percobaan mangga', n, await S(id));
  } else if (id === 'kambing') {
    for (let i = 0; i < 3; i++) { await g.ev(async () => { const { game } = nusa; const id = [...game.goats][0]; game.core.x.locate(id); const r = game.core.f32(game.core.x.ptr_ray(), 4); game.core.x.teleport(r[0] + 1.1, r[1] + 0.2, r[2], 0); await nusa.run(0.2); }); const p = await g.prompt(); if (!i) console.log('  ', p); await g.hit('interact'); await g.run(0.2); }
  } else if (id === 'topeng') {
    await g.ev(async () => { const { game } = nusa; const [x, y, z] = game.eng.layout.camps[4]; game.core.x.teleport(x + 5, y + 0.4, z, 0); await nusa.run(1); });
    for (let k = 0; k < 60 && !(await g.ev(() => nusa.game.save.camps.includes(4))); k++) await g.ev(async () => { const { game, inp } = nusa; const [cx, , cz] = game.eng.layout.camps[4]; let b = null, d = 40; for (const v of game.crew.views.values()) if (v.kind <= 2 && v.st !== 9 && Math.hypot(v.pos.x - cx, v.pos.z - cz) < d) { d = Math.hypot(v.pos.x - cx, v.pos.z - cz); b = v; } if (!b) { await nusa.run(0.6); return; } game.core.x.set_stats(100, -1, -1, -1, -1, -1); const a = Math.atan2(game.pos.x - b.pos.x, game.pos.z - b.pos.z); game.core.x.teleport(b.pos.x + Math.sin(a) * 1.5, b.pos.y + 0.1, b.pos.z + Math.cos(a) * 1.5, a + Math.PI); for (let i = 0; i < 4; i++) { inp.press('attack'); await nusa.run(0.33); } });
  } else if (id === 'naga') {
    await g.ev(async () => { const { game } = nusa; game.core.x.teleport(-1040, game.core.height(-1040, 780) + 0.3, 780, 0); await nusa.run(0.6); });
  } else {
    await g.ev(async () => { const { game } = nusa; const [x, y, z] = game.eng.layout.towers[0]; game.core.x.teleport(x, y + 11.4, z, 0); await nusa.run(0.5); game.inp.press('interact'); await nusa.run(0.4); for (const r of game.trials.race?.rings ?? []) { const p = r.p.clone(); game.core.x.teleport(p.x, p.y - 1.1, p.z, 0); await nusa.run(0.1); } await nusa.run(0.6); });
  }
  const b = JSON.parse(await S(id));
  ok(`${id}: tugas`, b.step === 1, `${t} -> ${JSON.stringify(b)}`);
  await bicara(giver); const c = JSON.parse(await S(id));
  ok(`${id}: selesai`, c.done, await g.ev(() => `${nusa.game.save.kepeng} kepeng, nyawa ${nusa.game.save.hpMax}, stamina ${nusa.game.save.staMax}`));
}
await g.done();
