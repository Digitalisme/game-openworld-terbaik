import { mulai } from './lib_uji.mjs';
const g = await mulai(process.argv[2], { shrines: ['pesisir', 'sabana', 'danau'] }, { q: process.argv[4] ?? 'tinggi' });
await g.ev(() => { nusa.game.hud.dim(true); document.querySelector('#over').style.display = 'none'; });
for (const [n, x, y, z, tx, ty, tz, h, s = 0] of JSON.parse(process.argv[3])) {
  await g.ev(([x, y, z, tx, ty, tz, h, s]) => { const { game, eng } = nusa; game.hour = h; game.storm = game.stormWant = s; eng.scale = 1; const gy = Math.max(game.core.height(x, z), y < 0 ? -99 : 0); game.core.x.teleport(x, gy + 0.2, z, 0); window.__cam = [x, y < 0 ? y : gy + y, z, tx, ty, tz]; }, [x, y, z, tx, ty, tz, h, s]);
  await g.run(0.5);
  await g.ev(() => { const { game, eng } = nusa; const [x, y, z, tx, ty, tz] = __cam; const r = eng.render; eng.render = () => {}; game.frame(0.03); eng.render = r; if (game.storm > 0.3) { eng.rain.set(0.8); } eng.cam.position.set(x, y, z); eng.cam.lookAt(tx, ty, tz); eng.cam.updateMatrixWorld(); eng.under = y < 0 ? 1 : 0; game.pos.set(x, y - 1, z); game.hero.group.visible = false; r.call(eng, 0.03, game.pos, game.hour, game.storm, 0, false); });
  await g.p.screenshot({ path: `${g.out}/${n}.png` });
}
await g.done();
