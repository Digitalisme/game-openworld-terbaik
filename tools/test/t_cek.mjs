import { mulai } from './lib_uji.mjs';
const g = await mulai(process.argv[2], { shrines: ['pesisir', 'danau'], kepeng: 77 });
// 1. Beban CPU pemilihan LOD di WASM saat kamera berputar.
console.log('LOD medan+tumbuhan+properti (ms/frame):', await g.ev(() => { const { eng, game } = nusa; const c = eng.cam; const t = performance.now(); let n = 0; for (let i = 0; i < 120; i++) { c.rotateY(0.052); c.updateMatrixWorld(); const pl = nusa.planes(c); eng.terrain.update(eng.core, c, pl, false); eng.flora.update(eng.core, c, pl); eng.props.update(c.position, pl); n += eng.flora.count; } return ((performance.now() - t) / 120).toFixed(2) + ', rata-rata tumbuhan ' + Math.round(n / 120); }).catch((e) => e.message.slice(0, 80)));
// 2. Simpan, muat ulang, lanjutkan.
await g.ev(() => { nusa.game.core.x.teleport(66, 10.2, 455, 1); }); await g.run(1.5);
const a = await g.ev(() => { nusa.game.persist(); return nusa.game.save.pos; });
await g.p.reload(); await g.p.waitForFunction(() => window.ready); await g.run(0.2);
console.log('tombol:', await g.p.locator('.judul nav button').allTextContents());
await g.p.getByRole('button', { name: /Lanjutkan/ }).click(); await g.run(0.5);
console.log('simpan', a.map((v) => +v.toFixed(1)), '-> lanjut', JSON.stringify(await g.state()), await g.ev(() => [nusa.game.save.kepeng, nusa.game.save.shrines.length]));
// 3. Suara: ukur keluaran tiap suasana.
await g.p.mouse.click(400, 300);
await g.ev(() => { const s = nusa.snd; s.start(); const a = s.ctx.createAnalyser(); a.fftSize = 32768; s.master.connect(a); window.__an = a; });
for (const m of ['title', 'siang', 'malam', 'kampung', 'candi', 'tempur', 'bos', 'kabut', 'terbang']) {
  const r = await g.ev(async (m) => { const s = nusa.snd; s.mood = 'hening'; s.setMood(m); s.step = 0; s.next = 0; let peak = 0, sum = 0, n = 0; const b = new Float32Array(32768); const t0 = performance.now(); while (performance.now() - t0 < 3200) { s.update(); await new Promise((r) => setTimeout(r, 60)); __an.getFloatTimeDomainData(b); for (let i = 0; i < b.length; i += 7) { const v = Math.abs(b[i]); if (v > peak) peak = v; sum += v * v; n++; } } return { keadaan: s.ctx.state, puncak: +peak.toFixed(2), rms: +Math.sqrt(sum / n).toFixed(3) }; }, m);
  console.log('musik', m.padEnd(8), JSON.stringify(r));
}
await g.done();
