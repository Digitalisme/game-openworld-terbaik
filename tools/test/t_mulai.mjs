import { open } from './play.mjs';
const g = await open({ out: process.argv[2] });
await g.run(1.5);
await g.shot('01_judul');
await g.click('Mulai petualangan');
await g.run(0.6);
await g.shot('02_pilih');
await g.p.getByRole('button', { name: 'Sekar' }).click();
await g.run(0.3);
for (let i = 0; i < 4; i++) { await g.p.locator('.cerita button').click(); await g.run(0.1); }
await g.run(1.2);
await g.shot('03_kampung');
console.log(await g.state());
await g.ev(() => { const n = window.nusa; n.inp.keys.add('KeyW'); });
await g.run(1.4);
await g.shot('04_jalan');
console.log(await g.state());
await g.done();
