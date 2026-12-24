// Ponsel kecil: tidak ada tombol yang keluar layar, kekecilan, atau saling menutupi, saat bermain maupun di tiap tab jeda.
import { mulai } from './lib_uji.mjs';
const [w, h] = (process.argv[3] ?? '640x360').split('x').map(Number);
const g = await mulai(process.argv[2], { shrines: ['pesisir', 'sabana', 'rimba', 'danau'], horse: true, quests: { utama: { step: 1, n: 0, done: false } } }, { w, h, touch: true, dpr: 1 });
await g.ev(() => { nusa.inp.use('touch'); nusa.game.refreshTouch(); }); await g.run(0.8);
const cek = async (label) => {
  const cacat = await g.p.evaluate(([W, H]) => {
    // Yang berada di dalam daerah gulir atau peta geser boleh keluar batas, karena bisa digulir sampai terlihat.
    const gulir = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return true; return !!e.closest('.peta'); };
    const tampak = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !e.closest('[hidden]'); };
    const B = [...document.querySelectorAll('button')].filter((e) => tampak(e) && !e.closest('.peta')).map((e) => ({ e, r: e.getBoundingClientRect(), n: (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30), g: gulir(e) }));
    const out = [];
    for (const { r, n, g } of B) {
      if (!g && (r.x < -1 || r.y < -1 || r.right > W + 1 || r.bottom > H + 1)) out.push(`keluar layar: ${n}`);
      if (Math.min(r.width, r.height) < 43.5) out.push(`terlalu kecil: ${n} ${r.width.toFixed(0)}x${r.height.toFixed(0)}`);
    }
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const [a, b] = [B[i], B[j]];
      if (a.g || b.g || a.e.contains(b.e) || b.e.contains(a.e)) continue;
      const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.x, b.r.x), y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.y, b.r.y);
      if (x > 3 && y > 3) out.push(`bertumpuk: ${a.n} dan ${b.n}`);
    }
    if (document.documentElement.scrollWidth > W + 1) out.push('halaman melebar');
    return out;
  }, [w, h]);
  console.log(cacat.length ? 'GAGAL' : 'LULUS', label, cacat.join('; '));
};
const tab = (n) => g.p.getByRole('tab', { name: n, exact: true }).or(g.p.getByRole('button', { name: n, exact: true })).first();
await cek('bermain'); await g.shot(`95_${w}_main`);
await g.ev(() => nusa.menu.pause('misi')); await g.run(0.2);
for (const t of ['Misi', 'Peta', 'Bekal dan jurus', 'Pengaturan', 'Cara bermain']) { await tab(t).click(); await g.run(0.2); await cek(t); }
await g.shot(`96_${w}_jeda`);
// Tab terakhir harus bisa dicapai dengan menggulir.
await tab('Mode foto').click(); await g.run(0.4); await cek('Mode foto'); await g.shot(`97_${w}_foto`);
await g.done();
