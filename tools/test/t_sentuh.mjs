import { mulai } from './lib_uji.mjs';
const tegak = process.argv[3] === 'tegak';
const g = await mulai(process.argv[2], { shrines: ['pesisir', 'sabana', 'rimba'], horse: true }, tegak ? { w: 390, h: 844, touch: true, dpr: 1 } : { w: 844, h: 390, touch: true, dpr: 1 });
const n = tegak ? 't' : 'd';
await g.ev(() => { nusa.inp.use('touch'); nusa.game.refreshTouch(); });
await g.run(0.6);
await g.shot(`30${n}_main`);
// Sentuhan sungguhan lewat CDP: stik kiri didorong, lalu tombol.
const c = await g.p.context().newCDPSession(g.p);
const W = tegak ? 390 : 844, H = tegak ? 844 : 390;
const touch = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
const a = await g.state();
await touch('touchStart', [[110, H - 110, 1]]);
await touch('touchMove', [[110, H - 150, 1]]);
await touch('touchMove', [[112, H - 195, 1]]);
await new Promise((r) => setTimeout(r, 150)); await g.run(1.4);
const b = await g.state();
console.log('stik:', Math.hypot(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]).toFixed(1), 'm, laju', b.sp, 'lari:', await g.ev(() => nusa.inp.sprint));
await g.shot(`31${n}_stik`);
// Jari kedua menekan lompat sambil stik ditahan.
const box = async (s) => { const r = await g.p.locator(s).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
const [jx, jy] = await box('.t-lompat');
await touch('touchStart', [[112, H - 195, 1], [jx, jy, 2]]);
await g.run(0.12);
console.log('lompat:', (await g.state()).st);
await touch('touchEnd', [[112, H - 195, 1]]);
await touch('touchEnd', []);
await g.run(0.8);
// Geser kamera.
const y0 = await g.ev(() => nusa.game.cam.yaw);
await touch('touchStart', [[W * 0.7, H * 0.4, 3]]); await touch('touchMove', [[W * 0.7 + 80, H * 0.4, 3]]); await g.run(0.1); await touch('touchEnd', []);
console.log('kamera berputar:', ((await g.ev(() => nusa.game.cam.yaw)) - y0).toFixed(2));
const [sx, sy] = await box('.t-serang');
await touch('touchStart', [[sx, sy, 4]]); await g.run(0.1); await touch('touchEnd', []);
console.log('serang:', (await g.state()).st);
await g.run(0.6);
await g.p.locator('.t-jeda').tap(); await g.run(0.2);
await g.shot(`32${n}_jeda`);
for (const t of ['Peta', 'Bekal dan jurus', 'Pengaturan']) { await g.p.getByRole('tab', { name: t }).tap(); await g.run(0.1); await g.shot(`33${n}_${t.split(' ')[0].toLowerCase()}`); }
const of = await g.ev(() => { const w = innerWidth; return [...document.querySelectorAll('#panels *, #hud *, #touch *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > w + 1 || r.left < -1) && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.peta, .pita, .mini, .gulir'); }).slice(0, 6).map((e) => e.className + ' ' + Math.round(e.getBoundingClientRect().right)); });
console.log('meluber:', of.length ? of : 'tidak ada');
await g.p.getByRole('button', { name: 'Kembali bermain' }).tap(); await g.run(0.2);
console.log(await g.state());
await g.done();
