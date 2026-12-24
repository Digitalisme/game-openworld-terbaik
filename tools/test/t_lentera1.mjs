import { open } from './play.mjs';
const g = await open({ out: process.argv[2] });
await g.click('Mulai petualangan'); await g.run(0.2);
await g.p.getByRole('button', { name: 'Raka' }).click();
for (let i = 0; i < 4; i++) { await g.p.locator('.cerita button').click(); }
await g.run(0.5);
// Dekati Kakek lalu bicara.
await g.ev(() => { const { game } = nusa; const k = game.npcAt('kakek'); game.core.x.teleport(k.x + 1.9, k.y + 0.2, k.z + 0.6, -1.5); });
await g.run(0.8);
await g.ev(() => { nusa.game.cam.yaw = 1.0; });
await g.run(0.6);
console.log('prompt:', await g.p.locator('.prompt').textContent());
await g.ev(() => nusa.inp.press('interact'));
await g.run(1.2);
await g.shot('05_dialog');
for (let i = 0; i < 9; i++) { const b = g.p.locator('.dialog .tbl.utama'); if (!(await b.count())) break; await b.first().click(); await g.run(0.15); }
console.log('misi:', await g.ev(() => JSON.stringify(nusa.game.save.quests)), await g.state());
// Ke Lentera Pesisir.
await g.ev(() => { const { game } = nusa; game.core.x.teleport(74, game.core.height(74, 474) + 0.2, 474, 3.6); game.cam.yaw = 0.6; });
await g.run(0.9);
await g.shot('06_sanggar');
let log = [];
for (let i = 0; i < 90; i++) {
  await g.ev(() => {
    const { game, inp } = nusa; const f = game.nearFoe(30);
    inp.keys.clear();
    if (f) {
      const dx = f.pos.x - game.pos.x, dz = f.pos.z - game.pos.z; const d = Math.hypot(dx, dz);
      game.cam.yaw = Math.atan2(-dx, -dz);
      if (d > 2.1) inp.keys.add('KeyW'); else inp.press('attack');
    }
  });
  await g.run(0.2);
  if (i === 6 || i === 9) await g.shot('07_tempur' + i);
  const n = await g.ev(() => nusa.game.trials.guards.size);
  if (n === 0 && i > 3) { log.push(`penjaga habis di langkah ${i}`); break; }
}
console.log(log, await g.state());
await g.ev(() => { const { game, inp } = nusa; inp.keys.clear(); const l = game.lantern.get('pesisir').p; game.core.x.teleport(l.x + 2.6, l.y - 1.2, l.z + 1.4, 0); });
await g.run(0.8);
console.log('prompt:', await g.p.locator('.prompt').textContent());
await g.ev(() => nusa.inp.press('interact'));
await g.run(2.6);
await g.shot('08_menyala');
await g.run(3.2);
await g.shot('09_hadiah');
await g.p.locator('.hadiah button').click();
await g.run(1.0);
console.log(await g.ev(() => JSON.stringify([nusa.game.save.shrines, nusa.game.save.quests, nusa.game.save.kepeng])), await g.state());
await g.done();
