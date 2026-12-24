// Celah medan: gambar medan saja di atas latar magenta, lalu cari magenta di bawah garis cakrawala.
// Medan adalah peta tinggi, jadi di setiap kolom piksel ia harus utuh dari puncak siluet sampai bawah.
import { mulai } from './lib_uji.mjs';
const q = process.argv[3] ?? 'tinggi';
const g = await mulai(process.argv[2], {}, { q, w: 640, h: 360 });
const L = [];
const pos = [[250, 236, 0.0], [-600, -360, -2.4], [-172, 622, 0.1], [180, -280, 2.6], [600, 130, 2.2], [-900, 40, 1.2], [-300, 330, -0.6], [420, -420, 1.0], [-1000, -700, 0.4], [990, 880, 0.2], [1060, -640, 3.0], [110, -430, 0.6], [330, -150, 0.9], [-120, -120, -0.4], [60, 60, 0.2]];
for (const [x, z, a] of pos) for (const [h, k] of [[1.8, 0], [14, 1.3], [90, 2.9]]) L.push([x, z, a + k, h]);
const r = await g.ev((L) => {
  const { eng, game } = nusa; const gl = eng.r.getContext();
  for (const c of eng.scene.children) if (c !== eng.terrain.mesh) c.visible = false;
  const w = eng.canvas.width, h = eng.canvas.height, px = new Uint8Array(w * h * 4), out = [];
  const old = eng.r.getClearColor(new eng.terrain.mesh.material.uniforms.uSunCol.value.constructor());
  for (const [x, z, a, dy] of L) {
    const y = Math.max(game.core.height(x, z), 0) + dy;
    eng.cam.fov = 60; eng.cam.updateProjectionMatrix(); eng.cam.position.set(x, y, z); eng.cam.lookAt(x - Math.sin(a) * 10, y + (dy > 50 ? -1.5 : 0.6), z - Math.cos(a) * 10); eng.cam.updateMatrixWorld();
    for (let i = 0; i < 70; i++) eng.terrain.update(eng.core, eng.cam, nusa.planes(eng.cam), true);
    eng.r.setRenderTarget(null); eng.r.setClearColor(0xff00ff, 1); eng.r.clear(); eng.r.render(eng.scene, eng.cam);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let n = 0, at = null;
    for (let i = 0; i < w; i++) { let land = false; for (let j = h - 1; j >= 0; j--) { const o = (j * w + i) * 4; const m = px[o] === 255 && px[o + 1] === 0 && px[o + 2] === 255; if (!m) land = true; else if (land) { n++; at ??= [i, h - j]; } } }
    out.push([n, x, z, dy, at]);
  }
  void old;
  return { out, w, h };
}, L);
const bad = r.out.filter((o) => o[0] > 0);
console.log(`${q}: ${r.w}x${r.h}, ${bad.length} dari ${r.out.length} sudut bercelah, total ${bad.reduce((a, o) => a + o[0], 0)} piksel`);
for (const o of bad.sort((a, b) => b[0] - a[0]).slice(0, 5)) console.log('  ', JSON.stringify(o));
await g.done();
