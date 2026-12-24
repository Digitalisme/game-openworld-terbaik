// Susun web/dist menjadi web/dist-artifact: berkas biner dibungkus JSON base64
// supaya bisa dimainkan di hosting yang hanya melayani jenis berkas web umum.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../web');
const src = path.join(root, 'dist');
const dst = path.join(root, 'dist-artifact');
rmSync(dst, { recursive: true, force: true });
mkdirSync(path.join(dst, 'paket'), { recursive: true });

const files = [];
const walk = (d) => readdirSync(d).forEach((f) => {
  const p = path.join(d, f);
  if (statSync(p).isDirectory()) walk(p);
  else files.push(path.relative(src, p).split(path.sep).join('/'));
});
walk(src);

const map = {};
let pack = {};
let size = 0;
let n = 0;
const flush = () => {
  if (!size) return;
  const name = `paket/${n++}.json`;
  writeFileSync(path.join(dst, name), JSON.stringify(pack));
  for (const k of Object.keys(pack)) map[k] = name;
  pack = {};
  size = 0;
};
for (const f of files.sort()) {
  // Pemasangan ke layar utama hanya berlaku untuk situs mandiri.
  if (/^(ikon\/|sw\.js|manifest\.webmanifest)/.test(f)) continue;
  if (/\.(glb|bin|wasm)$/.test(f)) {
    const b = readFileSync(path.join(src, f)).toString('base64');
    if (size + b.length > 4.2e6) flush();
    pack[f] = b;
    size += b.length;
  } else if (f !== 'index.html' && !/\.woff$|cyrillic|vietnamese/.test(f)) {
    mkdirSync(path.dirname(path.join(dst, f)), { recursive: true });
    cpSync(path.join(src, f), path.join(dst, f));
  }
}
flush();
const html = readFileSync(path.join(src, 'index.html'), 'utf8').replace(/\s*<link rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, '');
cpSync(path.resolve(root, '../docs/media/sampul.jpg'), path.join(dst, 'thumb.jpg'));
writeFileSync(path.join(dst, 'index.html'), html.replace('</title>', '</title>\n<link rel="artifact-thumbnail" href="thumb.jpg">').replace(/\s*<script type="module"/, `\n  <script>window.__PAKET__=${JSON.stringify(map)}</script>\n  <script type="module"`));
const out = [];
const list = (d) => readdirSync(d).forEach((f) => {
  const p = path.join(d, f);
  if (statSync(p).isDirectory()) list(p);
  else out.push({ as: path.relative(dst, p).split(path.sep).join('/'), path: p });
});
list(dst);
writeFileSync(path.join(root, 'dist-artifact.files.json'), JSON.stringify(out));
console.log(`${out.length} berkas, ${n} paket, ${(out.reduce((a, f) => a + statSync(f.path).size, 0) / 1048576).toFixed(1)} MB`);
