import { mulai } from './lib_uji.mjs';
const g = await mulai(process.argv[2], { shrines: ['pesisir'] });
const S = async (t) => console.log(t.padEnd(16), JSON.stringify(await g.state()), await g.ev(() => JSON.stringify({ lolos: [...nusa.game.trials.passed], lit: nusa.game.save.shrines })));
const near = (id, dx = 2.6, dz = 1.4) => g.ev(([id, dx, dz]) => { const { game } = nusa; const l = game.lantern.get(id).p; game.core.x.teleport(l.x + dx, l.y - 1.3, l.z + dz, 0); }, [id, dx, dz]);
console.log('biaya CPU per frame tanpa gambar (ms):', await g.ev(async () => { const t = performance.now(); await nusa.run(3); return ((performance.now() - t) / 90).toFixed(2); }));
await near('sabana'); await g.run(0.6); console.log(await g.prompt()); await g.hit('interact'); await g.run(0.4);
await g.ev(() => { const { game } = nusa; game.core.x.teleport(-985, game.core.height(-985, 8) + 0.2, 8, -1.57); game.cam.yaw = 1.57; }); await g.run(0.5); await g.shot('17_gelang');
const rings = await g.ev(() => nusa.game.trials.race.rings.map((r) => r.p.toArray().map((v) => +v.toFixed(0))));
console.log('gelang', JSON.stringify(rings));
for (const [x, y, z] of rings) { await g.ev(([x, y, z]) => { nusa.game.core.x.teleport(x, y - 1.1, z, 0); }, [x, y, z]); await g.run(0.1); }
await S('sabana');
await g.ev(() => { const { game } = nusa; const m = game.eng.layout.items.find((q) => q[0] === 'mercusuar'); game.core.x.teleport(m[1] + 1.8, m[2] + 21.5, m[3] + 0.4, 0); }); await g.run(0.7); console.log(await g.prompt()); await g.hit('interact'); await g.run(0.4); await g.shot('18_mercu'); await S('mercu');
await g.done();
