// Salin hasil bangun web ke dalam aplikasi. Jalankan setelah "npm run build" di web/.
import { cpSync, existsSync, rmSync } from 'node:fs';
const dari = new URL('../web/dist/', import.meta.url);
const ke = new URL('./web/', import.meta.url);
if (!existsSync(new URL('index.html', dari))) {
  console.error('web/dist belum ada. Jalankan "npm run build" di folder web dulu.');
  process.exit(1);
}
rmSync(ke, { recursive: true, force: true });
cpSync(dari, ke, { recursive: true });
console.log('berkas game disalin');
