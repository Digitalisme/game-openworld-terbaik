// Pengatur beban diuji dengan tiruan GPU: kuat, sedang, lemah, dan layar yang dikunci 30 gambar per detik.
import { mulai } from './lib_uji.mjs';
const g = await mulai(process.argv[2] ?? '/tmp', {}, { q: 'hemat', w: 480, h: 270 });
g.p.setDefaultTimeout(30000);
const ok = (n, v, x = '') => console.log(v ? 'LULUS' : 'GAGAL', n, x);
// beban(skala, ringan) -> ms: tiruan GPU untuk menguji pengatur beban tanpa perangkat sungguhan.
const coba = (jenis, detik) => g.ev(([jenis, detik]) => { const e = nusa.eng; Object.assign(e, { scale: 1, slow: 0, acc: 0, n: 0, goal: 16.7, capped: 0, heavy: 0 }); e.lighten(0); const f = { kuat: () => 16.7, sedang: (s) => Math.max(16.7, 25 * s * s), lemah: (s, r) => Math.max(16.7, 6 + 60 * s * s * [1, 0.75, 0.55, 0.42][r] + 14 * [1, 0.8, 0.6, 0.45][r]), kunci30: () => 33.4 }[jenis]; let t = 0; while (t < detik) { const ms = f(e.scale, e.light); e.adapt(ms / 1000); t += ms / 1000; } return { skala: +e.scale.toFixed(2), ringan: e.light, ms: +f(e.scale, e.light).toFixed(1), rumput: e.grass[0].blades, tujuan: e.goal }; }, [jenis, detik]);
const a = await coba('kuat', 30); ok('perangkat kuat tetap penuh', a.skala === 1 && a.ringan === 0, JSON.stringify(a));
const b = await coba('sedang', 60); ok('perangkat sedang turun resolusi saja', b.skala < 1 && b.skala > 0.6 && b.ringan === 0 && b.ms < 20, JSON.stringify(b));
const c = await coba('lemah', 60); ok('perangkat lemah ikut diringankan', c.skala <= 0.51 && c.ringan >= 1, JSON.stringify(c));
const d = await coba('kunci30', 60); ok('layar 30 Hz dikenali, resolusi pulih', d.skala === 1 && d.ringan === 0 && d.tujuan > 30, JSON.stringify(d));
await g.done();
