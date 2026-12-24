import { mulai } from './lib_uji.mjs';
const g = await mulai(process.argv[2], { shrines: ['pesisir', 'sabana', 'rimba', 'danau', 'mercu', 'kabut'], hpMax: 200, hp: 200, staMax: 160, asah: 3, quests: { utama: { step: 3, n: 0, done: false } } });
const S = async (t) => console.log(t.padEnd(12), JSON.stringify(await g.state()), await g.ev(() => JSON.stringify({ bos: +nusa.game.pl[26].toFixed(2), gerhana: +nusa.game.eclipse.toFixed(2), aktif: nusa.game.trials.boss })));
await g.ev(() => { const { game } = nusa; game.core.x.teleport(118, 316.3, -452, 3.14); game.cam.yaw = 0; });
await g.run(1.2); await S('masuk');
await g.run(2.4); await g.shot('19_bos_muncul');
await g.run(2.6); await S('mulai');
let shots = 0;
for (let i = 0; i < 190; i++) {
  const s = await g.ev((i) => {
    const { game, inp } = nusa; const f = [...game.crew.views.values()].find((v) => v.kind === 5);
    inp.keys.clear();
    if (!f) return { hilang: true };
    const dx = f.pos.x - game.pos.x, dz = f.pos.z - game.pos.z; const d = Math.hypot(dx, dz);
    game.cam.yaw = Math.atan2(-dx, -dz);
    if (f.st === 5 && f.t > 0.7) { inp.keys.add('KeyS'); if (d < 9) inp.press('dodge'); }
    else if (d > 3.6) inp.keys.add('KeyW'); else inp.press('attack');
    if (game.pl[10] < 90) inp.press('eat');
    game.save.items.mangga = 9;
    if (i % 9 === 0) { game.save.skill = i % 18 ? 2 : 3; inp.press('skill'); }
    return { st: f.st, hp: f.hp };
  }, i);
  if (s.hilang) { console.log('bos hilang di langkah', i); break; }
  await g.run(0.34);
  if ([30, 60].includes(i) || (s.st === 6 && shots++ < 1)) await g.shot(`20_bos_${i}`);
  const m = await g.ev(() => [nusa.game.trials.passed.has('kawah'), nusa.game.pl[7]]);
  if (m[0]) { console.log('MENANG di langkah', i); break; }
  if (m[1] === 8) { console.log('KALAH di langkah', i, JSON.stringify(s)); break; }
}
await S('akhir');
await g.run(3.2); await g.shot('21_bos_tumbang');
await g.done();
