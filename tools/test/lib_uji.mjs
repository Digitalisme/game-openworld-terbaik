import { open } from './play.mjs';
/** Mulai permainan baru dengan kemajuan tertentu, tanpa melewati menu. */
export async function mulai(out, save = {}, opt = {}) {
  const g = await open({ out, ...opt });
  await g.ev((s) => {
    const { game, menu } = nusa;
    game.ui.clear();
    const f = { v: 1, hero: 'raka', pos: [-196, 0, 596, 2.4], hour: 9, shrines: ['pesisir'], towers: [], chests: [], campChests: [], camps: [], feathers: [], offered: 0, kepeng: 50, items: { mangga: 2, nasi: 1, jamu: 1 }, hp: 100, hpMax: 100, staMax: 100, asah: 0, quests: { utama: { step: 2, n: 0, done: false } }, tracked: 'utama', horse: false, regions: [], finale: false, play: 0, skill: 0, lessons: ['gerak', 'kamera', 'lari', 'tempur', 'terbang', 'jurus'] };
    menu.start({ ...f, ...s }, true);
  }, save);
  await g.run(0.4);
  g.tp = (x, z, y = null, yaw = 0, cam = null) => g.ev(([x, z, y, yaw, cam]) => { const { game, inp } = nusa; inp.keys.clear(); game.core.x.teleport(x, y ?? game.core.height(x, z) + 0.2, z, yaw); game.cam.yaw = cam ?? yaw + Math.PI; game.cam.snap({ copy() {}, x, y: y ?? game.core.height(x, z), z, clone() { return this; } }, cam ?? yaw + Math.PI); }, [x, z, y, yaw, cam]).catch(() => g.ev(([x, z, y, yaw, cam]) => { const { game } = nusa; game.core.x.teleport(x, y ?? game.core.height(x, z) + 0.2, z, yaw); game.cam.yaw = cam ?? yaw + Math.PI; }, [x, z, y, yaw, cam]));
  g.keys = (...k) => g.ev((k) => { nusa.inp.keys.clear(); k.forEach((x) => nusa.inp.keys.add(x)); }, k);
  g.hit = (a) => g.ev((a) => nusa.inp.press(a), a);
  g.prompt = () => g.p.evaluate(() => { const e = document.querySelector('.prompt'); return e.hidden ? null : e.textContent; });
  return g;
}
