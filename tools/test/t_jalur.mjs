import { mulai } from './lib_uji.mjs';
const g = await mulai(process.argv[2], { shrines: ['pesisir'], staMax: 300 });
const L = await g.ev(() => ({ road: nusa.eng.layout.roads, items: nusa.eng.layout.items, towers: nusa.eng.layout.towers }));
/** Jalankan bot melewati titik-titik [x, z] atau [x, y, z]; kembalikan titik terakhir yang dicapai. */
async function jalan(nama, pts, start, opt = {}) {
  const r = await g.ev(async ([pts, start, opt]) => {
    const { game, inp } = nusa; inp.keys.clear();
    game.core.x.teleport(start[0], start[1], start[2], 0); game.core.x.set_stats(400, 400, -1, -1, -1, -1);
    await nusa.run(0.4);
    let t = 0, i = 0, stuck = 0, last = game.pos.clone();
    while (i < pts.length && t < (opt.max ?? 60)) {
      const q = pts[i]; const dx = q[0] - game.pos.x, dz = q[q.length - 1] - game.pos.z;
      if (Math.hypot(dx, dz) < (opt.r ?? 1.3)) { i++; continue; }
      game.cam.yaw = Math.atan2(-dx, -dz); inp.keys.clear(); inp.keys.add('KeyW');
      if (opt.lari) inp.keys.add('ShiftLeft');
      await nusa.run(0.1); t += 0.1;
      stuck = game.pos.distanceTo(last) < 0.05 ? stuck + 1 : 0; last.copy(game.pos);
      if (stuck > 14) break;
    }
    inp.keys.clear();
    return { sampai: i, dari: pts.length, detik: +t.toFixed(1), pos: game.pos.toArray().map((v) => +v.toFixed(1)), st: game.pl[7] };
  }, [pts, start, opt]);
  console.log(`${r.sampai === r.dari ? 'OK  ' : 'GAGAL'} ${nama.padEnd(26)}`, JSON.stringify(r));
}
const it = (n) => L.items.find((q) => q[0] === n);
const loc = (o, x, z) => { const c = Math.cos(o[4]), s = Math.sin(o[4]); return [o[1] + (c * x + s * z) * o[5], o[3] + (-s * x + c * z) * o[5]]; };
const h = (x, z) => g.ev(([x, z]) => nusa.game.core.height(x, z), [x, z]);
const road = (i) => { const r = L.road[i], o = []; for (let k = 0; k < r.length; k += 2) o.push([r[k], r[k + 1]]); return o; };
const mode = process.argv[3] ?? 'a';
if (mode === 'a') {
  const r0 = [...road(0), ...road(1)]; await jalan('kampung -> pesisir', r0, [r0[0][0], (await h(...r0[0])) + 0.2, r0[0][1]], { max: 70, r: 2.2 });
  const r2 = road(2); await jalan('pesisir -> candi', r2, [r2[0][0], (await h(...r2[0])) + 1.4, r2[0][1]], { max: 80, r: 2.5, lari: 1 });
  const m = L.towers[0], M = L.items.find((q) => q[0] === 'menara'); const p = []; const H = 11;
  for (let i = 0; i < 4; i++) { const s = i % 2 === 0 ? 1 : -1, l = i % 2 === 0 ? 2.75 : 4.0; p.push(loc(M, s * -2.8, l), loc(M, s * 3.0, l)); }
  p.push(loc(M, -2.9, 2.4), loc(M, -1.6, 1.9), loc(M, 0, 0.4));
  const a = loc(M, -5, 2.75); await jalan('naik menara bambu', p, [a[0], (await h(...a)) + 0.3, a[1]], { max: 45, r: 0.7 });
  console.log('   tinggi lantai menara seharusnya', (M[2] + H).toFixed(1));
  const j = it('gapura'); void j;
}
if (mode === 'b') {
  const K = it('mercusuar'); const p = []; for (let i = 2; i <= 148; i++) { const t = i / 148, an = t * Math.PI * 6, sm = Math.min(1, Math.max(0, (t - 0.8) / 0.1)), r = 2.85 - 1.25 * t + 1.1 * sm * sm * (3 - 2 * sm) + 0.62; p.push(loc(K, Math.sin(an) * r, Math.cos(an) * r)); } p.push(loc(K, 0, 2.1));
  const a = loc(K, Math.sin(0.1) * 4.1, Math.cos(0.1) * 4.1); await jalan('naik mercusuar', p, [a[0], K[2] + 1.2, a[1]], { max: 60, r: 0.75 });
  const C = it('candi_utama'); const q = [24, 20, 15, 11, 9.5].map((z) => loc(C, 0, z)); await jalan('tangga candi', q, [...loc(C, 0, 26).slice(0, 1), C[2] + 0.3, loc(C, 0, 26)[1]], { max: 25, r: 1 });
  const S = it('sanggar'); const s = [11, 8, 5, 4.2].map((z) => loc(S, 0, z)); await jalan('tangga sanggar', s, [loc(S, 0, 13)[0], S[2] + 0.5, loc(S, 0, 13)[1]], { max: 14, r: 0.8 });
  for (const [n, z0, zs] of [['rumah_joglo', 8, [6, 4.6, 2.6]], ['rumah_panggung', 7.4, [5.6, 3.6, 2.4]], ['bale', 8, [6.2, 4.6, 0]], ['rumah_gadang', 11, [9.3, 7, 5, 1.5]]]) { const o = it(n); const b = loc(o, 0, z0); await jalan(`masuk ${n}`, zs.map((z) => loc(o, 0, z)), [b[0], (await h(...b)) + 0.4, b[1]], { max: 14, r: 0.7 }); }
  const D = L.items.filter((q) => q[0] === 'dermaga'); await jalan('dermaga', D.slice(0, 11).map((d) => [d[1], d[3]]), [D[0][1], D[0][2] + 1, D[0][3] - 6], { max: 30, r: 1.5 });
  const J = L.items.filter((q) => q[0] === 'jembatan')[1]; await jalan('jembatan sawah', [-14, -6, 0, 6, 14, 19].map((x) => loc(J, x, 0)), [loc(J, -20, 0)[0], J[2] + 1, loc(J, -20, 0)[1]], { max: 20, r: 1.3 });
}
if (mode === 'c') {
  const s = road(10); await jalan('spiral gunung', s, [s[0][0], (await h(...s[0])) + 0.3, s[0][1]], { max: 240, r: 4, lari: 1 });
}
await g.done();
