import { mulai } from './lib_uji.mjs';
const g = await mulai(process.argv[2]);
const S = async (t) => { const s = await g.state(); console.log(t.padEnd(16), JSON.stringify(s)); return s; };
// Terbang dari tebing sabana ke barat.
await g.tp(-985, 10, null, -1.57); await g.run(0.4);
await g.keys('KeyW'); await g.run(0.5); await g.hit('jump'); await g.run(0.2); await g.hit('jump'); await g.run(2.2);
await S('terbang'); await g.shot('10_terbang');
await g.run(3); await S('terbang+3');
// Memanjat lereng curam.
await g.tp(-985, -60, 1.5, 1.57); await g.run(0.4);
await g.keys('KeyW'); await g.run(2.4); await S('panjat'); await g.shot('11_panjat'); await g.run(4); await S('panjat+4');
// Berenang.
await g.tp(-250, 770, 0.5, 0); await g.run(1); await g.keys('KeyW'); await g.run(1.5); await S('renang'); await g.shot('12_renang');
// Kuda.
const kuda = await g.ev(() => { const { game } = nusa; game.core.x.teleport(-760, game.core.height(-760, 20) + 0.2, 20, 0); return 1; }); await g.run(0.8);
const k = await g.ev(() => { const { game } = nusa; const v = [...game.crew.views.values()].find((v) => v.kind === 13); if (!v) return null; game.core.x.teleport(v.pos.x + 1.4, v.pos.y + 0.2, v.pos.z, 0); return v.id; });
await g.run(0.4); console.log('kuda', k, await g.prompt()); await g.hit('interact'); await g.run(0.3); await g.keys('KeyW', 'ShiftLeft'); await g.run(2.6); await S('kuda'); await g.shot('13_kuda');
await g.keys(); await g.run(0.8); await g.hit('interact'); await g.run(0.7); await S('turun');
// Perahu.
const b = await g.ev(() => { const { game } = nusa; const [x, z] = game.eng.layout.boats[0]; game.core.x.teleport(x + 1.5, 1, z, 0); return [x, z]; });
await g.run(0.6); console.log('perahu', b, await g.prompt()); await g.hit('interact'); await g.run(0.4); await g.ev(() => { nusa.game.cam.yaw = 3.4; }); await g.keys('KeyW'); await g.run(4); await S('perahu'); await g.shot('14_perahu');
await g.done();
