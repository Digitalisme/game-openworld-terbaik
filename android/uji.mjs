// Jalankan game di emulator atau ponsel yang tersambung lewat adb, memakai APK yang sudah dibangun.
//   node android/uji.mjs <folder hasil>
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const out = process.argv[2] ?? 'uji/android';
const PAKET = 'id.digitalisme.layangnusa';
const APK = (j) => new URL(`build/outputs/apk/${j}/layang-nusa-${j}.apk`, import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 28 });
const sh = (c) => adb('shell', c);
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const layar = (n) => writeFileSync(`${out}/${n}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }));
const gagal = [];
const cek = (n, v, x = '') => {
  console.log(v ? 'LULUS' : 'GAGAL', n, x);
  if (!v) gagal.push(n);
};
/** Berhenti dengan bahan yang cukup untuk mencari sebabnya. */
function menyerah(sebab) {
  console.log(`GAGAL ${sebab}`);
  try {
    console.log(adb('devices'));
    layar('0-gagal');
    console.log(sh('logcat -d -t 4000').split('\n').filter((l) => /LayangNusa|chromium|cr_|DEBUG|AndroidRuntime|lowmemory|lmkd|ActivityManager.*(died|kill)|libEGL|GLES|Fatal/i.test(l)).slice(-90).join('\n'));
  } catch (e) {
    console.log('perangkat tidak menjawab:', String(e.message).slice(0, 300));
  }
  if (existsSync('emulator.log')) console.log('--- emulator.log ---\n' + readFileSync('emulator.log', 'utf8').slice(-4000));
  process.exit(1);
}
process.on('unhandledRejection', (e) => menyerah(String(e?.stack ?? e)));
process.on('uncaughtException', (e) => menyerah(String(e?.stack ?? e)));
/** Tunggu sampai `f` benar, paling lama `detik`. */
async function sampai(detik, f) {
  for (const batas = Date.now() + detik * 1000; Date.now() < batas; await tidur(500)) {
    const v = await f();
    if (v) return v;
  }
  return null;
}

// ---- APK debug: permainan digerakkan dari dalam halamannya ----
adb('install', '-r', APK('debug'));
sh('logcat -c');
sh(`am start -W -n ${PAKET}/.Main --es uji 'uji=1&q=hemat'`);
const alamat = await sampai(90, async () => {
  const s = sh('cat /proc/net/unix').match(/webview_devtools_remote_\d+/)?.[0];
  if (!s) return null;
  adb('forward', 'tcp:9333', `localabstract:${s}`);
  const t = await fetch('http://127.0.0.1:9333/json').then((r) => r.json()).catch(() => []);
  return t.find((x) => x.url.includes('index.html'))?.webSocketDebuggerUrl;
});
if (!alamat) menyerah('halaman game tidak ditemukan di dalam WebView');
const ws = new WebSocket(alamat);
await new Promise((ok, no) => Object.assign(ws, { onopen: ok, onerror: no }));
let nomor = 0;
const jawab = new Map();
let selesai = false;
ws.onclose = () => {
  if (!selesai) menyerah('sambungan ke halaman terputus');
};
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  jawab.get(d.id)?.(d);
  jawab.delete(d.id);
};
const js = (expression) => new Promise((ok, no) => {
  const id = ++nomor;
  setTimeout(() => jawab.delete(id) && no(new Error(`tidak dijawab dalam satu menit: ${expression.slice(0, 120)}`)), 60000).unref();
  jawab.set(id, (d) => (d.error || d.result.exceptionDetails ? no(new Error(JSON.stringify(d.error ?? d.result.exceptionDetails).slice(0, 800))) : ok(d.result.result.value)));
  ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
});
/** Gambar satu bingkai dan tunggu sampai benar-benar tampil; penggambar emulator lambat. */
const digambar = async () => {
  await js('nusa.run(0.034, 0.034, true).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => r(true), 2500)))))');
};
const mulai = Date.now();
const siap = await sampai(300, () => js('window.failed ? String(window.failed) : !!window.ready').catch(() => null));
cek('dunia termuat', siap === true, `${((Date.now() - mulai) / 1000).toFixed(0)} detik ${siap === true ? '' : siap}`);
console.log('WebView:', await js('navigator.userAgent'), '| grafis:', await js("(() => { const g = nusa.eng.r.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); })()"));
await tidur(1500);
layar('1-judul');
cek('layar penuh', await js('Math.abs(innerWidth * devicePixelRatio - screen.width * devicePixelRatio) < 3 && innerHeight >= screen.height - 2'), await js('`${innerWidth}x${innerHeight} dari ${screen.width}x${screen.height}`'));

// Mulai dari sini permainannya diputar terus, tanpa digambar, supaya masukan dibaca seperti saat dimainkan.
await js('(setInterval(() => nusa.run(0.034), 34), true)');
sh('input gamepad keyevent KEYCODE_BUTTON_A');
cek('tombol A membuka pilihan tokoh', !!(await sampai(10, () => js("!!document.querySelector('.pilih')"))));
sh('input keyevent KEYCODE_BACK');
cek('tombol kembali menutup pilihan', !!(await sampai(10, () => js("!document.querySelector('.pilih') && !!document.querySelector('.judul')"))));

await js(`(async () => {
  nusa.menu.start({ v: 1, hero: 'sekar', pos: [-172, 0, 621, Math.PI], hour: 8, shrines: ['pesisir'], passed: [], towers: [], chests: [], campChests: [], camps: [], feathers: [], offered: 0, kepeng: 0, items: {}, fish: {}, hp: 100, hpMax: 100, staMax: 100, asah: 0, quests: {}, tracked: 'utama', horse: false, regions: ['Kampung Muara'], finale: false, play: 0, skill: 0, lessons: [], treasure: false, jid: 'uji', at: 1 }, true);
  await nusa.run(1.2);
})()`);
// Stik Xbox virtual lewat uinput: sumbu dan pemicunya melewati jalur yang sama dengan stik sungguhan.
const sumbu = (code, minimum, maximum) => ({ code, info: { value: 0, minimum, maximum, fuzz: 0, flat: 0, resolution: 0 } });
const daftar = {
  id: 1, command: 'register', name: 'Xbox Wireless Controller', vid: 0x045e, pid: 0x0b13, bus: 'bluetooth',
  configuration: [{ type: 100, data: [1, 3] }, { type: 101, data: [304, 305, 307, 308, 310, 311, 314, 315, 317, 318, 316] }, { type: 103, data: [0, 1, 2, 5, 9, 10, 16, 17] }],
  abs_info: [...[0, 1, 2, 5].map((c) => sumbu(c, -32768, 32767)), ...[9, 10].map((c) => sumbu(c, 0, 1023)), ...[16, 17].map((c) => sumbu(c, -1, 1))],
};
const u = spawn('adb', ['shell', 'uinput', '-'], { stdio: ['pipe', 'inherit', 'inherit'] });
const kirim = (o) => u.stdin.write(`${JSON.stringify(o)}\n`);
const gerak = (...events) => kirim({ id: 1, command: 'inject', events: [...events, 0, 0, 0] });
kirim(daftar);
await tidur(2500);
const awal = await js('nusa.game.pos.toArray()');
gerak(3, 1, -32768, 3, 2, 16000, 3, 9, 1023);
await sampai(10, () => js("navigator.getGamepads()[0]?.axes[1] < -0.5"));
const pad = await js('(() => { const p = navigator.getGamepads()[0]; return p && { id: p.id, axes: p.axes, rt: p.buttons[7].value }; })()');
console.log('stik terbaca:', JSON.stringify(pad));
cek('sumbu stik terbaca', !!pad && /045e/.test(pad.id) && pad.axes[1] < -0.95 && pad.axes[2] > 0.4 && pad.rt > 0.95);
const jarak = () => js(`Math.hypot(nusa.game.pos.x - ${awal[0]}, nusa.game.pos.z - ${awal[2]})`);
cek('stik menggerakkan tokoh', !!(await sampai(15, async () => (await jarak()) > 3)), `${(await jarak()).toFixed(1)} m`);
gerak(3, 1, 0, 3, 2, 0, 3, 9, 0);
await tidur(300);
await digambar();
layar('2-kampung');
u.stdin.end();
cek('stik dicabut menjeda permainan', !!(await sampai(12, () => js('navigator.getGamepads()[0] === null && nusa.game.ui.open'))));
await js('(nusa.game.ui.clear(), true)');
// Ponsel dimiringkan lewat sensornya, dengan putar otomatis terkunci: permainannya tetap ikut, tanpa dimuat ulang.
sh('settings put system accelerometer_rotation 0');
adb('emu', 'sensor', 'set', 'acceleration', '9.81:0.2:0.3');
cek('ikut berputar mendatar', !!(await sampai(20, () => js('innerWidth > innerHeight && !!window.nusa'))), await js('`${innerWidth}x${innerHeight}`'));
await js('(nusa.inp.use("touch"), nusa.game.refreshTouch(), true)');
await digambar();
layar('2-mendatar');

cek('foto tersimpan', await js("nusaAndroid.foto('uji-foto.jpg', btoa('\\xff\\xd8\\xff\\xd9'))"));
cek('foto ada di galeri', sh('ls "/sdcard/Pictures/Layang Nusa"').includes('uji-foto.jpg'));
await js('nusa.game.persist(true)');
await tidur(6000);
const log = sh('logcat -d -s LayangNusa:E AndroidRuntime:E').split('\n').filter((l) => l && !l.startsWith('---'));
cek('tanpa galat', !log.length, log.slice(0, 6).join('\n'));
selesai = true;
ws.close();

// ---- APK rilis: dipasang menimpa versi debug, berjalan apa adanya ----
adb('install', '-r', APK('release'));
sh('logcat -c');
sh(`am start -W -n ${PAKET}/.Main`);
cek('versi rilis termuat', !!(await sampai(300, () => sh('logcat -d -s LayangNusa:I').includes('Layang Nusa siap'))));
await tidur(8000);
layar('3-rilis');
sh('input keyevent KEYCODE_BACK');
cek('kembali di judul menutup aplikasi', !!(await sampai(15, () => !sh('dumpsys activity activities').match(/ResumedActivity.*layangnusa/))));
const log2 = sh('logcat -d -s LayangNusa:E AndroidRuntime:E').split('\n').filter((l) => l && !l.startsWith('---'));
cek('versi rilis tanpa galat', !log2.length, log2.slice(0, 6).join('\n'));

writeFileSync(`${out}/hasil.json`, JSON.stringify({ gagal, android: sh('getprop ro.build.version.release').trim() }, null, 2));
console.log(gagal.length ? `GAGAL: ${gagal.join(', ')}` : 'semua lulus');
process.exit(gagal.length ? 1 : 0);
