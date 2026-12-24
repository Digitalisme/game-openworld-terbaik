// Rekam cuplikan dari permainan sungguhan, bingkai demi bingkai.
// node cuplikan.mjs <folder> <adegan,...> [lebar] [tinggi] [langkah bingkai]
import { mkdirSync } from 'node:fs';
import { mulai } from './lib_uji.mjs';
const [out, daftar, W = '1280', H = '720', langkah = '1', q = 'sedang'] = process.argv.slice(2);
const FPS = 24;
const all = ['pesisir', 'sabana', 'danau', 'rimba', 'mercu', 'kabut'];
const kosong = { shrines: all, horse: true, hpMax: 200, hp: 200, staMax: 200, asah: 1, towers: [0, 1, 2, 3, 4, 5], regions: ['Kampung Muara'] };
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const halus = (t) => t * t * (3 - 2 * t);
const A = {
  udara: { s: 4, hour: 6.75, save: {}, awal: (g) => g.ev(() => nusa.game.core.x.teleport(-420, 1, 840, 0)), kam: (t) => [lerp([-640, 150, 1010], [-400, 84, 850], halus(t)), lerp([-60, 60, 60], [-90, 52, 120], t)] },
  jalan: { s: 3, hour: 7.6, save: { pos: [-172, 0, 640, Math.PI] }, awal: async (g) => { await g.ev(() => { nusa.game.cam.pitch = 0.13; }); await g.keys('KeyW', 'ShiftLeft'); await g.run(0.5); } },
  terbang: { s: 4, hour: 8.1, save: {}, awal: async (g) => { await g.ev(() => { const { game } = nusa; game.core.x.teleport(-250, game.core.height(-250, 392) + 62, 392, 2.55 + 1.5708 * 0); game.cam.yaw = 0.55; }); await g.keys('KeyW'); await g.run(0.25); await g.hit('jump'); await g.run(1.5); await g.ev(() => { nusa.game.cam.pitch = 0.24; }); }, tiap: (g, t) => g.ev((t) => { nusa.game.cam.yaw = 0.55 + t * 0.35; }, t) },
  kuda: { s: 3, hour: 16.6, save: {}, awal: async (g) => { await g.ev(async () => { const { game } = nusa; game.core.x.teleport(-760, game.core.height(-760, 20) + 0.2, 20, 0); await nusa.run(0.8); const v = [...game.crew.views.values()].find((v) => v.kind === 13); game.core.x.teleport(v.pos.x + 1.4, v.pos.y + 0.2, v.pos.z, 0); await nusa.run(0.4); game.inp.press('interact'); await nusa.run(0.4); game.cam.yaw = 0.9; }); await g.keys('KeyW', 'ShiftLeft'); await g.run(1.4); await g.ev(() => { nusa.game.cam.pitch = 0.08; }); }, tiap: (g, t) => g.ev((t) => { nusa.game.cam.yaw = 0.9 + t * 0.5; }, t) },
  tempur: { s: 3.4, hour: 10, save: {}, awal: async (g) => { await g.ev(async () => { const { game } = nusa; const [x, , z] = game.eng.layout.camps[4]; game.core.x.teleport(x + 6, game.core.height(x + 6, z) + 0.3, z, -1.57); game.cam.yaw = 1.9; await nusa.run(1.4); game.lock = -1; }); }, tiap: (g, t, i) => g.ev(async ([i]) => { const { game, inp } = nusa; let b = null, d = 1e9; for (const v of game.crew.views.values()) if (v.kind <= 2 && v.st !== 9) { const q = v.pos.distanceTo(game.pos); if (q < d) { d = q; b = v; } } inp.keys.clear(); if (b) { const a = Math.atan2(b.pos.x - game.pos.x, b.pos.z - game.pos.z); game.cam.yaw += Math.atan2(Math.sin(a + Math.PI + 0.7 - game.cam.yaw), Math.cos(a + Math.PI + 0.7 - game.cam.yaw)) * 0.06; if (d > 2) { inp.keys.add('KeyW'); const y = game.cam.yaw; void y; } if (i % 8 === 0) inp.press('attack'); } }, [i]) },
  tebing: { s: 2.6, hour: 9.2, save: {}, awal: async (g) => { await g.ev(async () => { const { game } = nusa; const x = -1125, z = -809; game.core.x.teleport(x, game.core.height(x, z) + 0.2, z, 0); let best = 0, dir = 0; for (let k = 0; k < 16; k++) { const t = k * 0.3927; const h = game.core.height(x + Math.sin(t) * 6, z + Math.cos(t) * 6) - game.core.height(x, z); if (h > best) { best = h; dir = t; } } window.__dir = dir; game.cam.yaw = dir + Math.PI; game.inp.keys.add('KeyW'); await nusa.run(2.6); game.cam.yaw = dir + Math.PI + 0.7; game.cam.pitch = -0.1; }); }, tiap: (g, t) => g.ev((t) => { nusa.game.cam.yaw = __dir + Math.PI + 0.55 - t * 0.5; }, t) },
  laut: { s: 3, hour: 11, save: {}, awal: async (g) => { await g.ev(async () => { const { game } = nusa; game.core.x.teleport(-391, 0.2, 806, 0.8 + Math.PI); game.cam.yaw = 0.8; game.inp.keys.add('KeyC'); await nusa.run(1.5); game.inp.keys.add('KeyW'); await nusa.run(0.8); game.cam.pitch = 0.1; }); }, tiap: (g, t) => g.ev((t) => { const { game, inp } = nusa; const d = game.pos.y - game.core.height(game.pos.x, game.pos.z); if (d < 1.3) inp.keys.delete('KeyC'); else inp.keys.add('KeyC'); game.cam.yaw = 0.8 + t * 0.35; }, t) },
  mancing: { s: 3.4, hour: 17.4, save: {}, tokoh: true, awal: async (g) => { await g.ev(async () => { const { game } = nusa; game.core.x.teleport(-171.2, 1.75, 760.2, 0); await nusa.run(0.7); game.inp.press('interact'); await nusa.run(1.9); game.angling.wait = 99; }); }, tiap: (g, t) => g.ev((t) => { const { game } = nusa; const a = game.angling; if (t > 0.26 && a.phase === 'tunggu') a.wait = 0; if (t > 0.37 && a.phase === 'gigit') game.inp.press('interact'); }, t), kam: (t) => [lerp([-166.9, 2.3, 765.2], [-167.6, 2.9, 766.2], halus(t)), lerp([-170.2, 2.0, 760.6], [-170.4, 2.65, 760.4], halus(t))] },
  lentera: { s: 3.6, hour: 18.35, save: { shrines: ['sabana', 'danau'], quests: { utama: { step: 0, n: 0, done: false } } }, awal: async (g) => { await g.ev(async () => { const { game } = nusa; game.trials.guardSpawned = true; game.trials.passed.add('pesisir'); const l = game.lantern.get('pesisir').p; game.core.x.teleport(l.x - 2.2, l.y - 0.9, l.z + 2.2, 2.4); game.cam.yaw = -0.8; await nusa.run(0.1); game.cam.snap(game.pos, -0.8); await nusa.run(0.8); game.inp.press('interact'); await nusa.run(0.45); }); } },
  bos: { s: 4, hour: 12, save: { quests: { utama: { step: 3, n: 0, done: false } } }, awal: async (g) => { await g.ev(async () => { const { game } = nusa; const [vx, vz] = game.eng.layout.volcano; game.core.x.teleport(vx + 5, 316.5, vz + 20, 3.14); await nusa.run(7.4); game.cam.yaw = 0.25; game.cam.pitch = 0.02; }); }, tiap: (g, t, i) => g.ev(async ([i]) => { const { game, inp } = nusa; inp.keys.clear(); inp.keys.add('KeyW'); if (i > 40) { inp.keys.clear(); if (i % 9 === 0) inp.press('attack'); } game.core.x.set_stats(200, -1, -1, -1, -1, -1); }, [i]) },
  garuda: { s: 5, hour: 6.5, save: { shrines: [...all, 'kawah'], finale: true, quests: { utama: { step: 4, n: 0, done: false } } }, awal: async (g) => { await g.ev(async () => { const { game } = nusa; const v = [...game.crew.views.values()].find((v) => v.kind === 21); game.core.x.teleport(v.pos.x + 2.4, v.pos.y + 0.3, v.pos.z, 0); await nusa.run(0.5); game.inp.press('interact'); await nusa.run(0.6); const id = v.id; game.core.x.move_ent(id, -520, 74, 930, 2.0); await nusa.run(0.3); game.cam.yaw = 2.0 + Math.PI; game.inp.keys.add('KeyW'); game.inp.keys.add('ShiftLeft'); await nusa.run(1.6); game.cam.pitch = 0.03; }); }, tiap: (g, t) => g.ev((t) => { nusa.game.cam.pitch = 0.05 - t * 0.05; nusa.game.cam.yaw = 2.0 + Math.PI + t * 0.25; }, t) },
};
for (const n of daftar.split(',')) {
  const a = A[n];
  const dir = `${out}/${n}`; mkdirSync(dir, { recursive: true });
  const g = await mulai(out, { ...kosong, hour: a.hour, ...a.save }, { q, w: +W, h: +H });
  g.p.setDefaultTimeout(60000);
  await g.ev(() => { nusa.game.hud.dim(true); document.querySelector('#over').style.display = 'none'; document.querySelectorAll('#hud .papan, #hud .toast').forEach((e) => (e.style.display = 'none')); nusa.eng.q.minScale = 1; nusa.eng.scale = 1; nusa.eng.resize(); });
  await a.awal(g);
  const N = Math.round(a.s * FPS);
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    if (a.tiap) await a.tiap(g, t, i);
    const draw = i % +langkah === 0;
    if (a.kam) {
      const [p, l] = a.kam(t);
      await g.ev(([p, l, dt, draw, tokoh]) => { const { game, eng } = nusa; const r = eng.render; eng.render = () => {}; game.frame(dt); eng.render = r; eng.cam.position.set(...p); eng.cam.fov = 48; eng.cam.updateProjectionMatrix(); eng.cam.lookAt(...l); eng.cam.updateMatrixWorld(); game.hero.group.visible = tokoh; if (draw) { const o = game.pos.clone(); game.pos.set(p[0], p[1], p[2]); eng.scale = 1; r.call(eng, dt, game.pos, game.hour, game.storm, 0, false); game.pos.copy(o); } }, [p, l, 1 / FPS, draw, !!a.tokoh]);
    } else await g.ev(([dt, draw]) => { nusa.eng.scale = 1; return nusa.run(dt, dt, draw); }, [1 / FPS, draw]);
    if (draw) await g.p.screenshot({ path: `${dir}/${String(i / +langkah).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 93, timeout: 60000 });
  }
  console.log(n, N, 'bingkai', JSON.stringify(await g.state()));
  await g.done();
}
