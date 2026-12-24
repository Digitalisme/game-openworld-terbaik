import { mulai } from './lib_uji.mjs';
const q = process.argv[3] ?? 'sedang';
const g = await mulai(process.argv[2], { shrines: ['pesisir', 'sabana', 'danau'], hour: 20.5 }, { q });
const info = async (t) => console.log(t.padEnd(10), await g.ev(() => { const i = nusa.eng.r.info; return JSON.stringify({ segitiga: i.render.triangles, panggilan: i.render.calls, tumbuhan: nusa.eng.flora.count, tekstur: i.memory.textures, geo: i.memory.geometries }); }));
const at = (x, z, cam, hour, storm = 0) => g.ev(([x, z, cam, hour, storm]) => { const { game } = nusa; game.core.x.teleport(x, game.core.x.floor_y(x, game.core.height(x, z) + 1.4, z) + 0.1, z, cam + Math.PI); game.cam.yaw = cam; game.cam.pitch = 0.12; game.hour = hour; game.storm = game.stormWant = storm; nusa.eng.scale = 1; }, [x, z, cam, hour, storm]);
const L = JSON.parse(process.argv[4] ?? '[["22_malam",-172,622,0.1,20.6,0],["23_hujan",-300,330,0.7,10,0.75],["24_hutan",600,130,2.2,9.5,0],["25_senja",-900,40,1.2,17.6,0]]');
for (const [n, x, z, c, h, s] of L) { await at(x, z, c, h, s); await g.run(1.6); await g.ev((s) => { const { game } = nusa; if (s > 0.3) { nusa.eng.rain.set(0.7); } }, s); await g.shot(n); await info(n); }
await g.done();
