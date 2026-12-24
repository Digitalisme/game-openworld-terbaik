'use strict';
// Pembungkus komputer untuk Layang Nusa: satu jendela, berkas game dari dalam aplikasi, tanpa internet.
const { app, BrowserWindow, Menu, ipcMain, powerSaveBlocker, protocol, screen, session, shell } = require('electron');
const { mkdirSync, promises: fs, readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');

/** `--uji=<folder>`: jalankan game sungguhan sebentar, simpan gambar dan hasilnya, lalu keluar. Dipakai di Actions. */
const UJI = process.argv.find((a) => a.startsWith('--uji='))?.slice(6);
const WEB = path.join(__dirname, 'web');
const ASAL = 'nusa://game';
const JENIS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
};

app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Komputer tanpa kartu grafis tetap bisa bermain lewat penggambar perangkat lunak. Isinya hanya berkas game sendiri.
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
// Game ini tidak memerlukan internet. Semua nama alamat dianggap tidak ada, supaya layanan latar Chromium
// (kamus ejaan, pembaruan komponen) juga tidak pernah menyambung keluar.
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
for (const s of ['no-proxy-server', 'disable-background-networking', 'disable-component-update', 'disable-domain-reliability', 'no-pings']) app.commandLine.appendSwitch(s);
if (UJI) {
  app.setPath('userData', path.join(UJI, 'data'));
  if (process.platform !== 'darwin') app.commandLine.appendSwitch('use-angle', 'swiftshader');
}
protocol.registerSchemesAsPrivileged([{ scheme: 'nusa', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);

/** @type {BrowserWindow | null} */
let win = null;
/** macOS memakai layar penuh sederhana: langsung, tanpa animasi pindah ruang. */
const MAC = process.platform === 'darwin';
const sedangPenuh = () => (MAC ? win.isSimpleFullScreen() : win.isFullScreen());
const aturPenuh = (on) => (MAC ? win.setSimpleFullScreen(on) : win.setFullScreen(on));
const berkasJendela = () => path.join(app.getPath('userData'), 'jendela.json');
function bacaJendela() {
  try {
    return { penuh: true, ...JSON.parse(readFileSync(berkasJendela(), 'utf8')) };
  } catch {
    return { penuh: true };
  }
}
function simpanJendela() {
  if (!win || UJI) return;
  try {
    writeFileSync(berkasJendela(), JSON.stringify({ penuh: sedangPenuh(), maks: win.isMaximized(), ...win.getNormalBounds() }));
  } catch {
    // Tidak apa-apa: lain kali jendela terbuka dengan ukuran bawaan.
  }
}

async function berkas(req) {
  const u = new URL(req.url);
  const p = path.join(WEB, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
  if (u.host !== 'game' || !p.startsWith(WEB + path.sep)) return new Response('', { status: 404 });
  try {
    return new Response(await fs.readFile(p), { headers: { 'content-type': JENIS[path.extname(p)] ?? 'application/octet-stream' } });
  } catch {
    return new Response('', { status: 404 });
  }
}

function buka() {
  const j = UJI ? { penuh: false } : bacaJendela();
  win = new BrowserWindow({
    width: UJI ? 1280 : Math.max(640, j.width ?? 1280), height: UJI ? 720 : Math.max(360, j.height ?? 720), x: j.x, y: j.y,
    minWidth: 640, minHeight: 360, useContentSize: !!UJI,
    title: 'Layang Nusa', backgroundColor: '#14212b', show: false, autoHideMenuBar: true,
    fullscreen: j.penuh && !MAC, simpleFullscreen: MAC,
    ...(process.platform === 'linux' ? { icon: path.join(__dirname, 'ikon.png') } : {}),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  const isi = win.webContents;
  win.once('ready-to-show', () => {
    if (j.maks && !j.penuh) win.maximize();
    win.show();
    if (j.penuh && MAC) aturPenuh(true);
  });
  win.on('close', simpanJendela);
  win.on('closed', () => (win = null));
  // Judul jendela mengikuti aplikasi, dan tautan keluar dibuka di peramban.
  win.on('page-title-updated', (e) => e.preventDefault());
  isi.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  isi.on('will-navigate', (e, url) => {
    if (!url.startsWith(`${ASAL}/`)) e.preventDefault();
  });
  isi.on('before-input-event', (e, k) => {
    if (k.type !== 'keyDown' || !(k.key === 'F11' || (k.key === 'Enter' && k.alt))) return;
    e.preventDefault();
    aturPenuh(!sedangPenuh());
  });
  // Bermain dengan stik tidak dihitung sebagai kegiatan oleh sistem, jadi layar dijaga tetap menyala.
  let jaga = -1;
  win.on('focus', () => {
    if (jaga < 0) jaga = powerSaveBlocker.start('prevent-display-sleep');
  });
  win.on('blur', () => {
    if (jaga >= 0) powerSaveBlocker.stop(jaga);
    jaga = -1;
  });
  isi.on('render-process-gone', (_, d) => {
    if (UJI) selesai({ siap: false, galat: [`proses gambar berhenti: ${d.reason}`] });
    else if (d.reason !== 'clean-exit') isi.reload();
  });
  void win.loadURL(`${ASAL}/index.html${UJI ? '?uji=1&q=hemat' : ''}`);
  if (UJI) void uji(win).catch((e) => selesai({ siap: false, galat: [String(e?.stack ?? e)] }));
}

const sah = (e) => e.senderFrame?.url.startsWith(`${ASAL}/`);
ipcMain.on('nusa:keluar', (e) => {
  if (sah(e)) app.quit();
});
ipcMain.handle('nusa:penuh', (e, on) => {
  if (!sah(e) || !win) return false;
  if (typeof on !== 'boolean') return sedangPenuh();
  aturPenuh(on);
  return on;
});
ipcMain.handle('nusa:foto', async (e, nama, data) => {
  if (!sah(e) || !/^[\w-]+\.jpg$/.test(nama) || !(data instanceof ArrayBuffer)) return false;
  const tujuan = UJI ?? path.join(app.getPath('pictures'), 'Layang Nusa');
  try {
    await fs.mkdir(tujuan, { recursive: true });
    await fs.writeFile(path.join(tujuan, nama), Buffer.from(data));
    return true;
  } catch {
    return false;
  }
});

function selesai(h) {
  mkdirSync(UJI, { recursive: true });
  writeFileSync(path.join(UJI, 'hasil.json'), JSON.stringify(h, null, 2));
  console.log(JSON.stringify(h, null, 2));
  app.exit(h.siap && !h.galat.length ? 0 : 1);
}
async function uji(win) {
  mkdirSync(UJI, { recursive: true });
  const isi = win.webContents;
  const galat = [];
  isi.on('console-message', (e) => {
    if (e.level === 'error') galat.push(e.message.slice(0, 400));
  });
  const js = (s) => isi.executeJavaScript(s, true);
  const mulai = Date.now();
  const jepret = async (n) => {
    // Beri waktu layar muat memudar dan bingkai terakhir sampai ke layar.
    await new Promise((r) => setTimeout(r, 1300));
    await js('nusa.run(0.034, 0.034, true).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 400)))))');
    const g = await isi.capturePage();
    await fs.writeFile(path.join(UJI, `${n}.png`), g.toPNG());
    await fs.writeFile(path.join(UJI, `${n}-kecil.jpg`), g.resize({ width: 720 }).toJPEG(62));
  };
  setTimeout(() => selesai({ siap: false, galat: ['uji melewati lima menit', ...galat] }), 300000);
  let siap = false;
  while (!siap && Date.now() - mulai < 240000) {
    await new Promise((r) => setTimeout(r, 500));
    siap = await js('!!window.ready').catch(() => false);
    const gagal = await js('window.failed ?? null').catch(() => null);
    if (gagal) throw new Error(gagal);
  }
  if (!siap) throw new Error('dunia tidak selesai dimuat dalam 240 detik');
  const detik = (Date.now() - mulai) / 1000;
  await jepret('1-judul');
  const menu = await js("[...document.querySelectorAll('.judul nav > button')].map((b) => b.textContent)");
  const gpu = await js("(() => { const g = nusa.eng.r.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); })()");
  // Permainan baru, berjalan sebentar, lalu simpan.
  const jalan = await js(`(async () => {
    const { game, menu, inp } = nusa;
    menu.start({ v: 1, hero: 'sekar', pos: [-172, 0, 621, Math.PI], hour: 8, shrines: ['pesisir'], passed: [], towers: [], chests: [], campChests: [], camps: [], feathers: [], offered: 0, kepeng: 0, items: {}, fish: {}, hp: 100, hpMax: 100, staMax: 100, asah: 0, quests: {}, tracked: 'utama', horse: false, regions: ['Kampung Muara'], finale: false, play: 0, skill: 0, lessons: [], treasure: false, jid: 'uji', at: 1 }, true);
    await nusa.run(1.2); const a = game.pos.clone(); inp.keys.add('KeyW'); await nusa.run(2); inp.keys.clear(); game.persist(true); await nusa.run(0.034, 0.034, true);
    return { jarak: +a.distanceTo(game.pos).toFixed(1), tersimpan: !!localStorage.getItem('layang-nusa:save'), suara: !!nusa.snd.ctx };
  })()`);
  await jepret('2-kampung');
  const foto = await js("nusaKomputer.foto('uji-foto.jpg', new Uint8Array([255, 216, 255, 217]).buffer)");
  // Layar penuh dianggap berhasil hanya bila halamannya benar-benar selebar dan setinggi layar.
  app.focus({ steal: true });
  win.focus();
  await js('nusaKomputer.penuh(true)');
  for (let i = 0; i < 40 && !sedangPenuh(); i++) await new Promise((r) => setTimeout(r, 250));
  await new Promise((r) => setTimeout(r, 1000));
  const layar = screen.getPrimaryDisplay().size;
  const isiLayar = await js('({ width: innerWidth, height: innerHeight })');
  const penuh = sedangPenuh() && isiLayar.width === layar.width && isiLayar.height === layar.height;
  if (jalan.jarak < 1) galat.push(`tokoh tidak berjalan: ${jalan.jarak} m`);
  if (!jalan.tersimpan) galat.push('simpanan tidak tertulis');
  if (!jalan.suara) galat.push('suara tidak menyala');
  if (!foto) galat.push('foto tidak tersimpan');
  if (!penuh) galat.push('layar penuh tidak aktif');
  if (!menu.includes('Keluar dari permainan')) galat.push('tombol keluar tidak ada');
  selesai({ siap, detik, sistem: `${process.platform} ${process.arch}`, chrome: process.versions.chrome, electron: process.versions.electron, versi: app.getVersion(), gpu, menu, jalan, foto, penuh, layar, isiLayar, galat });
}

if (!UJI && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  void app.whenReady().then(() => {
    protocol.handle('nusa', berkas);
    session.defaultSession.setSpellCheckerEnabled(false);
    session.defaultSession.setPermissionRequestHandler((_, izin, jawab) => jawab(['pointerLock', 'fullscreen', 'keyboardLock'].includes(izin)));
    Menu.setApplicationMenu(MAC ? Menu.buildFromTemplate([{ role: 'appMenu' }, { label: 'Jendela', submenu: [{ label: 'Layar penuh', accelerator: 'Ctrl+Command+F', click: () => win && aturPenuh(!sedangPenuh()) }, { role: 'minimize' }, { role: 'close' }] }]) : null);
    buka();
  });
}
