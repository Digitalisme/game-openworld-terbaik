// Memanjat: cari tebing sungguhan di beberapa wilayah, dorong tokoh ke arahnya, lalu pastikan ia naik sampai puncak atau stamina habis.
import { mulai } from './lib_uji.mjs';
const g = await mulai(process.argv[2], { staMax: 200 }, { q: 'hemat' });
const r = await g.ev(async () => {
  const { game, inp } = nusa; const c = game.core; const out = [];
  const N = (x, z) => c.x.normal_y(x, z), H = (x, z) => c.height(x, z);
  const wilayah = { karst: [-1090, -850, 260], sabana: [-930, 20, 160], gunung: [110, -470, 330], kabut: [1090, -720, 260], mercu: [980, 830, 200] };
  for (const [n, [cx, cz, R]] of Object.entries(wilayah)) {
    const cand = [];
    for (let k = 0; k < 6000 && cand.length < 6; k++) {
      const a = k * 2.399, q = R * Math.sqrt((k % 6000) / 6000); const x = cx + Math.cos(a) * q, z = cz + Math.sin(a) * q;
      if (H(x, z) < 1.5 || H(x, z) < c.water(x, z) + 0.3 || N(x, z) < 0.85) continue;
      for (let d = 0; d < 8; d++) { const t = d * 0.785, sx = Math.sin(t), sz = Math.cos(t); if (H(x + sx * 4, z + sz * 4) - H(x + sx * 1.5, z + sz * 1.5) > 5 && H(x + sx * 7, z + sz * 7) - H(x, z) > 7) { cand.push([x, z, t]); break; } }
    }
    for (const [x, z, t] of cand.slice(0, 3)) {
      const y0 = H(x, z); c.x.set_stats(200, 200, 200, -1, -1, -1); c.x.refill(); inp.keys.clear(); c.x.teleport(x, y0 + 0.2, z, t); game.cam.yaw = t + Math.PI; await nusa.run(0.3);
      game.cam.yaw = t + Math.PI; inp.keys.add('KeyW'); let naik = 0, puncak = -99; const st = {};
      for (let i = 0; i < 40; i++) { game.cam.yaw = t + Math.PI; await nusa.run(0.25); st[game.pl[7]] = (st[game.pl[7]] ?? 0) + 1; naik = Math.max(naik, game.pos.y - y0); if (game.pl[7] === 0 && naik > 5) { puncak = 1; break; } }
      out.push(`${n} (${x.toFixed(0)},${z.toFixed(0)}) naik ${naik.toFixed(1)} m, keadaan ${JSON.stringify(st)}${puncak > 0 ? ', sampai di atas' : ''}`);
    }
    if (!cand.length) out.push(`${n}: tidak ada tebing yang cocok`);
  }
  inp.keys.clear(); return out;
});
r.forEach((l) => console.log(l)); await g.done();
