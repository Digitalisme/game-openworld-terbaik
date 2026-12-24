// Sistem dunia: gelombang Pulau Kabut, tumbang dan bangkit, mode foto, menyelam, balapan Dimas.
import { mulai } from './lib_uji.mjs';
const g = await mulai(process.argv[2], { shrines: ['pesisir', 'sabana', 'danau'], hpMax: 100 });
const bagian = process.argv[3] ?? 'abc';
const ok = (n, v, x = '') => console.log(v ? 'LULUS' : 'GAGAL', n, x);
const near = (id, dx = 2.6, dz = 1.4) => g.ev(([id, dx, dz]) => { const { game } = nusa; const l = game.lantern.get(id).p; game.core.x.teleport(l.x + dx, l.y - 1.3, l.z + dz, 0); }, [id, dx, dz]);
if (bagian.includes('a')) {
  await near('kabut'); await g.run(0.6);
  ok('ajakan gelombang', /Tantang/.test((await g.prompt()) ?? ''), await g.prompt());
  await g.hit('interact'); await g.run(0.3); await g.shot('30_kabut');
  let w = 0;
  for (let i = 0; i < 40; i++) {
    const s = await g.ev(() => { const t = nusa.game.trials; return { w: t.wave, n: t.foes.size, lolos: t.passed.has('kabut'), hp: nusa.game.pl[10] }; });
    if (s.w !== w) { w = s.w; console.log('gelombang', JSON.stringify(s)); }
    if (s.lolos) break;
    // Pemain bertarung sungguhan: dekati musuh terdekat lalu tebas.
    await g.ev(async () => {
      const { game, inp } = nusa;
      let b = null, d = 1e9;
      for (const id of game.trials.foes) { const v = game.crew.views.get(id); if (v && v.st !== 9 && v.pos.distanceTo(game.pos) < d) { d = v.pos.distanceTo(game.pos); b = v; } }
      if (!b) { await nusa.run(1); return; }
      game.core.x.set_stats(100, -1, -1, -1, -1, -1);
      const a = Math.atan2(game.pos.x - b.pos.x, game.pos.z - b.pos.z);
      game.core.x.teleport(b.pos.x + Math.sin(a) * 1.6, b.pos.y + 0.1, b.pos.z + Math.cos(a) * 1.6, a + Math.PI);
      for (let k = 0; k < 6; k++) { inp.press('attack'); await nusa.run(0.33); }
    });
  }
  ok('gelombang kabut', await g.ev(() => nusa.game.trials.passed.has('kabut')));
  await near('kabut'); await g.run(0.6); await g.hit('interact'); await g.run(9);
  ok('lentera kabut menyala', await g.ev(() => nusa.game.lit('kabut')));
}
if (bagian.includes('b')) {
  await g.tp(-196, 596); await g.run(0.4);
  const k0 = await g.ev(() => nusa.game.save.kepeng);
  // Tumbang karena serangan sungguhan: nyawa satu, dikepung topeng.
  await g.ev(() => { const { game } = nusa; game.core.x.set_stats(1, -1, -1, -1, -1, -1); for (const [x, z] of [[-194, 594], [-198, 597]]) game.spawnFoe(1, x, z, 900, 2); });
  for (let i = 0; i < 24 && (await g.state()).st !== 8; i++) await g.run(0.5);
  ok('tumbang', (await g.state()).st === 8); await g.ev(() => { for (const v of nusa.game.crew.views.values()) if (v.kind === 1) nusa.game.core.x.despawn(v.id); }); await g.run(1); await g.shot('31_tumbang'); await g.run(5);
  const s = await g.state();
  ok('bangkit di lentera', s.mode === 'main' && s.hp === 100 && s.st === 0, JSON.stringify(s) + ` kepeng ${k0} -> ${await g.ev(() => nusa.game.save.kepeng)}`);
  await g.hit('photo'); await g.run(0.2); await g.ev(() => { nusa.game.photo.d = 3.4; nusa.game.photo.p = 0.1; nusa.game.photo.y = 2.6; }); await g.shot('32_foto');
  ok('mode foto', await g.ev(() => !!nusa.game.photo && !document.querySelector('.foto').hidden));
  await g.p.mouse.move(500, 200); await g.p.mouse.down(); await g.p.mouse.move(620, 210, { steps: 4 }); await g.p.mouse.up();
  const y0 = await g.ev(() => nusa.game.photo.y); await g.run(0.1); ok('geser memutar kamera', Math.abs((await g.ev(() => nusa.game.photo.y)) - y0) > 0.1);
  await g.p.getByRole('button', { name: 'Ambil foto' }).click(); await g.ev(() => nusa.run(0.034, 0.034, true)); await g.p.waitForSelector('.jepretan img'); await g.p.waitForTimeout(700); await g.shot('34_jepretan');
  ok('hasil jepretan', await g.ev(() => { const i = document.querySelector('.jepretan img'); return i.naturalWidth > 600; }));
  await g.p.getByRole('button', { name: 'Kembali memotret' }).click(); await g.p.getByRole('button', { name: 'Selesai' }).click(); await g.run(0.2);
  ok('mode foto tertutup', await g.ev(() => !nusa.game.photo && document.querySelector('.foto').hidden && !document.querySelector('#hud').classList.contains('sembunyi')));
  await g.ev(() => nusa.game.core.x.teleport(-240, 0.2, 860, 0)); await g.run(1);
  const a = await g.state(); await g.keys('KeyC'); await g.run(2.2); const b = await g.state(); await g.shot('33_selam'); await g.keys(); await g.run(3); const c = await g.state();
  ok('menyelam', a.st === 4 && b.pos[1] < a.pos[1] - 1.5, `${a.pos[1]} -> ${b.pos[1]} -> ${c.pos[1]}`);
}
if (bagian.includes('c')) {
  await g.ev(() => { nusa.game.save.quests.layang = { step: 0, n: 0, done: false }; const [x, y, z] = nusa.eng.layout.towers[0]; nusa.game.core.x.teleport(x, y + 11.4, z, 0); }); await g.run(0.6);
  ok('ajakan balapan', /Dimas/.test((await g.prompt()) ?? ''), await g.prompt());
  await g.hit('interact'); await g.run(0.5);
  const R = await g.ev(() => nusa.game.trials.race?.rings.map((r) => r.p.toArray()) ?? []);
  for (const [x, y, z] of R) { await g.ev(([x, y, z]) => nusa.game.core.x.teleport(x, y - 1.1, z, 0), [x, y, z]); await g.run(0.1); }
  await g.run(1); ok('balapan Dimas', await g.ev(() => nusa.game.save.quests.layang.step === 1), `${R.length} gelang`);
}
await g.done();
