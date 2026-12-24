// Tangkapan layar uji. Pakai: node shot.mjs <url> <keluaran> <json daftar shot>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [url, out, spec] = process.argv.slice(2);
let n = 0;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
p.on('console', (m) => { const t = m.text(); if (!/GPU stall|GL Driver/.test(t)) if (!/vite|useProgram/.test(t) && n++ < 6) console.log('[log]', t.split('\n').filter((l, i) => i < 2 || /ERROR|^>/.test(l)).join('\n').slice(0, 700)); });
p.on('pageerror', (e) => console.log('[error]', e.message.slice(0, 1500)));
await p.goto(url);
await p.waitForFunction(() => window.ready || window.failed, null, { timeout: 60000 });
const f = await p.evaluate(() => window.failed);
if (f) { console.log('FAILED', f); process.exit(1); }
for (const [name, ...a] of JSON.parse(spec)) {
  const t = Date.now();
  if (name === 'line') { await p.evaluate((a) => window.line(...a), a); continue; }
  const r = await p.evaluate((a) => window.shot(...a), a);
  await p.screenshot({ path: `${out}/${name}.png` });
  console.log(name, JSON.stringify(r), Date.now() - t, 'ms');
}
await b.close();
