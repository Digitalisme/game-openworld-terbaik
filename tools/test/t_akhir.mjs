import { mulai } from './lib_uji.mjs';
const g = await mulai(process.argv[2], { shrines: ['pesisir', 'sabana', 'rimba', 'danau', 'mercu', 'kabut'], hpMax: 200, hp: 200, quests: { utama: { step: 3, n: 0, done: false } } });
const S = async (t) => console.log(t.padEnd(14), JSON.stringify(await g.state()), await g.ev(() => JSON.stringify({ lit: nusa.game.save.shrines.length, tamat: nusa.game.save.finale, misi: nusa.game.save.quests.utama, gerhana: +nusa.game.eclipse.toFixed(2) })));
await g.ev(() => { const { game } = nusa; game.trials.passed.add('kawah'); const l = game.lantern.get('kawah').p; game.core.x.teleport(l.x + 2.3, l.y - 0.9, l.z + 1.6, 0); });
await g.run(0.8); console.log(await g.prompt()); await g.hit('interact'); await g.run(2.4); await g.shot('50_lentera7'); await g.run(5);
for (let i = 0; i < 4; i++) { const t = await g.p.locator('.cerita p').textContent(); console.log('cerita:', t); await g.p.locator('.cerita button').click(); await g.run(0.2); }
await g.run(0.3); await g.p.locator('.hadiah button').click(); await g.run(0.6); await S('tamat');
await g.ev(() => { const { game } = nusa; const v = [...game.crew.views.values()].find((v) => v.kind === 21); console.log('garuda', v?.pos.toArray()); game.core.x.teleport(v.pos.x + 2.5, v.pos.y + 0.3, v.pos.z, 0); });
await g.run(0.6); await g.shot('51_garuda'); console.log(await g.prompt()); await g.hit('interact'); await g.run(1.5); await g.keys('ShiftLeft'); await g.run(6); await S('terbang'); await g.shot('52_garuda_terbang');
await g.ev(() => { nusa.inp.keys.clear(); const k = nusa.game.npcAt('kakek'); nusa.game.core.x.unmount(); nusa.game.core.x.teleport(k.x + 1.9, k.y + 0.3, k.z + 0.5, 0); }); await g.run(1);
await g.hit('interact'); await g.run(0.3); for (let i = 0; i < 9 && (await g.state()).ui; i++) { await g.p.locator('.dialog .tbl').first().click(); await g.run(0.1); }
await S('pulang'); await g.done();
