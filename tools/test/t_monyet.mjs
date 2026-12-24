// Bot monyet: masukan acak di seluruh dunia. Mencari galat, posisi rusak, tembus tanah, dan keadaan macet.
// node t_monyet.mjs <keluaran> <benih> <menit permainan>
import { mulai } from './lib_uji.mjs';
const [out, seed = '1', menit = '8'] = process.argv.slice(2);
const all = ['pesisir', 'sabana', 'danau', 'rimba', 'mercu', 'kabut'];
const g = await mulai(out, { shrines: all, horse: true, hpMax: 160, staMax: 145, kepeng: 400, items: { mangga: 9, nasi: 5, jamu: 3 }, towers: [0, 1, 2, 3, 4, 5], hour: +seed * 5 % 24 }, { q: 'hemat', w: 480, h: 270 });
const r = await g.ev(async ([seed, menit]) => {
  let s = seed * 7919 + 13; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); const pick = (a) => a[Math.floor(rnd() * a.length)];
  const { game, inp } = nusa; const log = [], st = {}; let macet = 0, mati = 0, bawah = 0, dialog = 0;
  const K = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'Space', 'KeyC', 'ControlLeft']; const A = ['jump', 'jump', 'jump', 'attack', 'attack', 'dodge', 'interact', 'interact', 'skill', 'skillNext', 'lock', 'mount', 'eat'];
  const catat = (t) => { if (log.length < 12) log.push(`${t} | ${game.pos.toArray().map((v) => v.toFixed(1))} st ${game.pl[7]} mode ${game.mode} t ${(T / 60).toFixed(1)}m`); };
  let T = 0, adegan = 0; const mem0 = performance.memory?.usedJSHeapSize ?? 0; const geo0 = nusa.eng.r.info.memory.geometries;
  const tempat = [...Object.values(game.eng.layout.shrines).map(([x, , z]) => [x + 14, z + 6]), ...game.eng.layout.camps.map(([x, , z]) => [x + 9, z]), ...game.eng.layout.towers.map(([x, , z]) => [x + 5, z]), [-172, 622], [250, 180], [-178, 800], [-240, 900], [180, -280], [-345, 150], [596, 150]];
  while (T < menit * 60) {
    if (rnd() < 0.035) { const [x, z] = pick(tempat); const up = rnd() < 0.3 ? 40 + rnd() * 60 : 0.4; if (game.mode === 'main' && !game.ui.open && !game.trials.busy) { game.core.x.unmount(); game.core.x.teleport(x + rnd() * 16 - 8, Math.max(0, game.core.height(x, z)) + up, z + rnd() * 16 - 8, rnd() * 6); } }
    inp.keys.clear(); for (const k of K) if (rnd() < (k === 'KeyW' ? 0.7 : 0.17)) inp.keys.add(k);
    inp.mouse.x = (rnd() - 0.5) * 500; inp.mouse.y = (rnd() - 0.5) * 160;
    const d = 0.25 + rnd() * 0.8; for (let i = 0; i < 3; i++) if (rnd() < 0.6) inp.press(pick(A));
    if (game.ui.open) { dialog++; const b = [...document.querySelectorAll('#panels button:not([disabled])')].filter((e) => e.offsetParent && !/Muat ulang|keluar|Simpan|Unduh/.test(e.textContent)); (rnd() < 0.5 ? b.at(-1) : pick(b))?.click(); if (rnd() < 0.3) inp.press('back'); }
    await nusa.run(d); T += d;
    const p = game.pos; const c = game.pl[7]; st[c] = (st[c] ?? 0) + 1;
    if (![p.x, p.y, p.z, game.pl[10], game.pl[12], game.cam.yaw, nusa.eng.cam.position.x].every(Number.isFinite)) { catat('NILAI RUSAK'); break; }
    const h = game.core.height(p.x, p.z);
    if (p.y < h - 1.2) { bawah++; catat(`TEMBUS TANAH ${(h - p.y).toFixed(1)} m`); game.core.x.teleport(p.x, h + 1, p.z, 0); }
    if (Math.abs(p.x) > 1700 || Math.abs(p.z) > 1700) catat('DI LUAR DUNIA');
    if (c === 8) mati++;
    adegan = game.mode === 'adegan' ? adegan + d : 0; if (adegan > 45) { macet++; catat('ADEGAN MACET'); break; }
    if (game.mode === 'judul') { catat('kembali ke judul'); break; }
  }
  inp.keys.clear();
  return { menit: +(T / 60).toFixed(1), log, st, macet, mati, bawah, dialog, lentera: game.save.shrines.length, bulu: game.save.feathers.length, peti: game.save.chests.length + game.save.campChests.length, kemah: game.save.camps.length, kepeng: game.save.kepeng, heapMB: [mem0, performance.memory?.usedJSHeapSize ?? 0].map((v) => +(v / 1048576).toFixed(0)), ent: game.core.x.num_ents(), geo: [geo0, nusa.eng.r.info.memory.geometries], tanya: !!game.ask };
}, [+seed, +menit]);
console.log(JSON.stringify(r, null, 0)); await g.done();
