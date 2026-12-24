// Peta: ketuk titik bebas, pasang tanda, lihat penandanya, lalu hapus dan capai.
import { mulai } from './lib_uji.mjs';
const g = await mulai(process.argv[2], { shrines: ['pesisir'] }, { q: 'hemat' });
const ok = (n, v, x = '') => console.log(v ? 'LULUS' : 'GAGAL', n, x);
await g.ev(() => nusa.game.onPause('peta')); await g.run(0.2); await g.p.waitForTimeout(400);
ok('peta terpusat pada pemain', await g.ev(() => { const a = document.querySelector('.pin.aku').getBoundingClientRect(), b = document.querySelector('.peta').getBoundingClientRect(); return Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) < 80; }));
await g.p.mouse.click(520, 200); await g.run(0.1); await g.shot('47_titik');
await g.p.getByRole('button', { name: 'Pasang tanda' }).click(); await g.run(0.4); await g.shot('48_tanda');
ok('tanda terpasang', await g.ev(() => !!nusa.game.waypoint), await g.ev(() => JSON.stringify(nusa.game.waypoint)));
await g.ev(() => nusa.game.onPause('peta')); await g.run(0.2);
await g.p.getByRole('button', { name: 'Tanda petamu' }).focus(); await g.p.getByRole('button', { name: 'Tanda petamu' }).click(); await g.p.getByRole('button', { name: 'Hapus tanda' }).click(); await g.run(0.1);
ok('tanda dihapus', await g.ev(() => !nusa.game.waypoint)); await g.p.locator('nav > .tbl').last().click(); await g.run(0.2);
await g.ev(async () => { const { game } = nusa; game.waypoint = { x: game.pos.x + 60, z: game.pos.z }; await nusa.run(0.2); game.core.x.teleport(game.pos.x + 56, game.core.height(game.pos.x + 56, game.pos.z) + 0.3, game.pos.z, 0); await nusa.run(0.3); });
ok('tanda hilang saat dicapai', await g.ev(() => !nusa.game.waypoint));
await g.done();
