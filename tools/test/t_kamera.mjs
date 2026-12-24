// Kamera adegan: berangkat dari tempatnya sekarang tanpa melesat, dan tidak menembus pilar sanggar.
import { mulai } from './lib_uji.mjs';
const g = await mulai(process.argv[2], { shrines: ['sabana'], quests: { utama: { step: 0, n: 0, done: false } } }, { q: 'hemat', w: 480, h: 270 });
await g.ev(() => {
  // Langkah kamera terbesar antarbingkai, setelah dikurangi langkah tokohnya.
  window.ukur = async (sec, tiap) => {
    const { game } = nusa; const c = game.cam.cam; let q = c.position.clone(), r = game.pos.clone(), max = 0;
    for (let i = 0; i < sec * 30; i++) { await nusa.run(1 / 30, 1 / 30, false); max = Math.max(max, c.position.distanceTo(q) - game.pos.distanceTo(r)); q = c.position.clone(); r = game.pos.clone(); tiap?.(q); }
    return max;
  };
});
const ok = (n, v, x) => console.log(v ? 'LULUS' : 'GAGAL', n, x);
// Percakapan, dimulai dan diakhiri.
const p = await g.ev(async () => { const { game } = nusa; const k = game.npcAt('kakek'); game.core.x.teleport(k.x + 1.6, k.y + 0.1, k.z + 1.2, 0); game.cam.snap(game.pos, 1.1); await nusa.run(1.6, 1 / 30, false); return !!game.spot && game.spot.text; });
await g.hit('interact');
const a = await g.ev(() => ukur(1.6)); ok('kamera percakapan', a < 0.9, `${p}: ${a.toFixed(2)} m per bingkai`);
await g.shot('98_bicara');
// Menyalakan lentera dari berbagai arah berdiri.
for (const [i, sudut] of [0.2, 0.95, 1.7, 2.45, 3.2, 3.95].entries()) {
  const h = await mulai(process.argv[2], { shrines: ['sabana'], quests: { utama: { step: 0, n: 0, done: false } } }, { q: 'hemat', w: 320, h: 180 });
  const r = await h.ev(async (a) => {
    const { game } = nusa; const c = game.cam.cam; const l = game.lantern.get('pesisir').p; game.trials.guardSpawned = true; game.trials.passed.add('pesisir');
    game.core.x.teleport(l.x + Math.sin(a) * 3.1, l.y - 0.9, l.z + Math.cos(a) * 3.1, a + Math.PI); game.cam.snap(game.pos, a); await nusa.run(1.6, 1 / 30, false);
    const s = game.eng.layout.items.find((x) => x[0] === 'sanggar' && Math.hypot(x[1] - l.x, x[3] - l.z) < 4);
    game.inp.press('interact'); let max = 0, pilar = 99, q = c.position.clone();
    for (let i = 0; i < 90; i++) {
      await nusa.run(1 / 30, 1 / 30, false); max = Math.max(max, c.position.distanceTo(q)); q = c.position.clone();
      if (i > 24 && q.y < s[2] + 6) for (let k = 0; k < 4; k++) { const b = s[4] + Math.PI / 4 + (k * Math.PI) / 2; pilar = Math.min(pilar, Math.hypot(q.x - s[1] - Math.sin(b) * 6, q.z - s[3] - Math.cos(b) * 6)); }
    }
    return { max, pilar, mode: game.mode };
  }, sudut);
  ok(`lentera dari arah ${sudut}`, r.mode === 'adegan' && r.max < 0.9 && r.pilar > 1.2, `${r.max.toFixed(2)} m per bingkai, ${r.pilar.toFixed(1)} m dari pilar`);
  await h.done();
}
await g.done();
