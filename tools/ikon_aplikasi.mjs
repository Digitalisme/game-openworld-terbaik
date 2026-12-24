// Gambar ikon aplikasi komputer dan sisi pemasang Windows dari ikon.svg. Butuh Playwright.
//   node tools/ikon_aplikasi.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const akar = new URL('..', import.meta.url).pathname;
const isi = readFileSync(`${akar}web/public/ikon/ikon.svg`, 'utf8').replace(/<\/?svg[^>]*>/g, '');
const b = await chromium.launch();
const p = await b.newPage();
async function gambar(w, h, svg, tembus = true) {
  await p.setViewportSize({ width: w, height: h });
  await p.setContent(`<style>*{margin:0}body{overflow:hidden}svg{display:block}</style>${svg}`);
  return p.screenshot({ omitBackground: tembus });
}
/** Ikon bersudut lengkung: `m` jarak tepi dan `r` jari-jari sudut, dalam ukuran 1024. */
const petak = (n, m, r) => `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 1024 1024"><defs><clipPath id="s"><rect x="${m}" y="${m}" width="${1024 - 2 * m}" height="${1024 - 2 * m}" rx="${r}"/></clipPath></defs><g clip-path="url(#s)"><g transform="translate(${m} ${m}) scale(${(1024 - 2 * m) / 512})">${isi}</g></g></svg>`;
mkdirSync(`${akar}desktop/build`, { recursive: true });
writeFileSync(`${akar}desktop/build/icon.png`, await gambar(1024, 1024, petak(1024, 24, 196)));
writeFileSync(`${akar}desktop/build/icon-mac.png`, await gambar(1024, 1024, petak(1024, 100, 185)));
writeFileSync(`${akar}desktop/ikon.png`, await gambar(256, 256, petak(256, 24, 196)));
// Sisi pemasang Windows: 164 x 314, BMP 24 bit.
const [W, H] = [164, 314];
const kite = isi.slice(isi.indexOf('<g transform="rotate(-13'));
const png = await gambar(W, H, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 512 980"><rect width="512" height="980" fill="#14212b"/><circle cx="300" cy="760" r="170" fill="#e3ad45"/><path d="M0 850 120 740l70 48 104-150 60 74 40-30 118 128v270H0Z" fill="#21394a"/><path d="M0 930q130-46 260-10t252-20v80H0Z" fill="#0f1a22"/><path d="M300 452c70 60-70 110-6 190" fill="none" stroke="#f3e7cd" stroke-width="9" stroke-linecap="round"/><g transform="translate(20 70)">${kite}</svg>`, false);
/** PNG menjadi BMP 24 bit, satu-satunya bentuk yang dibaca pemasang Windows. */
async function bmp(url, W, H) {
  await p.setContent('<canvas></canvas>');
  const rgba = await p.evaluate(async ([u, W, H]) => {
    const i = new Image(); i.src = u; await i.decode();
    const c = document.querySelector('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, W, H);
    return [...x.getImageData(0, 0, W, H).data];
  }, [url, W, H]);
  const baris = Math.ceil((W * 3) / 4) * 4;
  const o = Buffer.alloc(54 + baris * H);
  o.write('BM'); o.writeUInt32LE(o.length, 2); o.writeUInt32LE(54, 10); o.writeUInt32LE(40, 14); o.writeInt32LE(W, 18); o.writeInt32LE(H, 22); o.writeUInt16LE(1, 26); o.writeUInt16LE(24, 28); o.writeUInt32LE(baris * H, 34);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = (y * W + x) * 4, d = 54 + (H - 1 - y) * baris + x * 3; o[d] = rgba[s + 2]; o[d + 1] = rgba[s + 1]; o[d + 2] = rgba[s]; }
  return o;
}
const sisi = await bmp(`data:image/png;base64,${png.toString('base64')}`, W, H);
writeFileSync(`${akar}desktop/build/installerSidebar.bmp`, sisi);
writeFileSync(`${akar}desktop/build/uninstallerSidebar.bmp`, sisi);
// Tampil sebentar saat versi portabel membuka dirinya.
writeFileSync(`${akar}desktop/build/splash.bmp`, await bmp(`data:image/jpeg;base64,${readFileSync(`${akar}docs/media/sampul.jpg`).toString('base64')}`, 600, 315));
await b.close();
console.log('ikon selesai');
