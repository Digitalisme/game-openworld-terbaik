import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Tulis sw.js berisi daftar seluruh berkas hasil bangun, supaya permainan bisa dibuka tanpa internet.
 * Nama simpanannya memuat sidik isi berkas: versi baru selalu memakai simpanan baru yang utuh.
 */
function luring(): Plugin {
  let out = 'dist';
  return {
    name: 'luring',
    apply: 'build',
    configResolved: (c) => void (out = path.resolve(c.root, c.build.outDir)),
    closeBundle() {
      const files: string[] = [];
      const walk = (d: string) => {
        for (const f of readdirSync(d)) {
          const p = path.join(d, f);
          if (statSync(p).isDirectory()) walk(p);
          else if (f !== 'sw.js' && !/\.woff$|cyrillic|vietnamese/.test(f)) files.push(p);
        }
      };
      walk(out);
      const h = createHash('sha256');
      for (const f of files.sort()) h.update(f).update(readFileSync(f));
      const list = files.map((f) => './' + path.relative(out, f).split(path.sep).join('/')).map((f) => (f === './index.html' ? './' : f));
      const js = readFileSync(path.resolve(import.meta.dirname, 'src/sw.js'), 'utf8');
      writeFileSync(path.join(out, 'sw.js'), js.replaceAll('__VERSI__', h.digest('hex').slice(0, 12)).replace("['__DAFTAR__']", JSON.stringify(list)));
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [luring()],
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200, sourcemap: false },
  server: { host: true, port: 5173 },
});
