import { mulai } from './lib_uji.mjs';
const g = await mulai(process.argv[2], { shrines: ['pesisir'] });
const S = async (t) => console.log(t.padEnd(16), JSON.stringify(await g.state()), await g.ev(() => JSON.stringify({ lolos: [...nusa.game.trials.passed], lit: nusa.game.save.shrines })));
const near = (id, dx = 2.6, dz = 1.4) => g.ev(([id, dx, dz]) => { const { game } = nusa; const l = game.lantern.get(id).p; game.core.x.teleport(l.x + dx, l.y - 1.3, l.z + dz, 0); }, [id, dx, dz]);
// Rimba: mainkan urutan gong yang benar.
await near('rimba'); await g.run(0.6); console.log(await g.prompt()); await g.hit('interact');
for (let r = 0; r < 3; r++) {
  await g.run(5.5 + r);
  if (r === 0) await g.shot('15_gong');
  const seq = await g.ev(() => nusa.game.trials.song?.seq ?? null);
  if (!seq) { console.log('lagu berhenti'); break; }
  for (const i of seq) { await g.ev((i) => { const { game } = nusa; const q = game.trials.gongs[i].p; game.core.x.teleport(q.x + 0.4, q.y + 0.2, q.z + 1.4, 0); }, i); await g.run(0.35); await g.hit('interact'); await g.run(0.2); }
}
await g.run(0.5); await S('rimba');
// Danau: datangi tiap kunang-kunang.
await near('danau'); await g.run(0.6); console.log(await g.prompt()); await g.hit('interact'); await g.run(0.6); await g.shot('16_danau');
for (let i = 0; i < 7; i++) { await g.ev((i) => { const { game } = nusa; const f = game.trials.flies[i]; if (f) game.core.x.teleport(f.p.x, f.p.y - 0.8, f.p.z, 0); }, i); await g.run(0.35); }
await S('danau');
// Sabana: lewati gelang.
await near('sabana'); await g.run(0.6); console.log(await g.prompt()); await g.hit('interact'); await g.run(0.4);
await g.ev(() => { const { game } = nusa; game.core.x.teleport(-985, game.core.height(-985, 8) + 0.2, 8, -1.57); game.cam.yaw = 1.57; }); await g.run(0.5); await g.shot('17_gelang');
const rings = await g.ev(() => nusa.game.trials.race.rings.map((r) => r.p.toArray().map((v) => +v.toFixed(0))));
console.log('gelang', JSON.stringify(rings));
for (const [x, y, z] of rings) { await g.ev(([x, y, z]) => { nusa.game.core.x.teleport(x, y - 1.1, z, 0); }, [x, y, z]); await g.run(0.1); }
await S('sabana');
// Mercusuar.
await g.ev(() => { const { game } = nusa; const m = game.eng.layout.items.find((q) => q[0] === 'mercusuar'); game.core.x.teleport(m[1] + 1.8, m[2] + 21.5, m[3] + 0.4, 0); }); await g.run(0.7); console.log(await g.prompt()); await g.hit('interact'); await g.run(0.4); await g.shot('18_mercu'); await S('mercu');
await g.done();
