// Render musik cuplikan dari komposer permainan lewat OfflineAudioContext, lalu simpan WAV.
import { writeFileSync } from 'node:fs';
import { open } from './play.mjs';
const [out, jadwal] = process.argv.slice(2);
const J = JSON.parse(jadwal); // { total, mood: [[t, nama]], sfx: [[t, id, vol, rate]], bed: [[t, nama, v]], gong: [[t, i]] }
const g = await open({ out: '/tmp', w: 320, h: 180, q: 'hemat' });
g.p.setDefaultTimeout(240000);
const b64 = await g.ev(async (J) => {
  const sr = 48000; const off = new OfflineAudioContext(2, Math.ceil(J.total * sr), sr);
  Object.defineProperty(off, 'state', { get: () => 'running' });
  const asli = window.AudioContext; window.AudioContext = function () { return off; };
  const s = nusa.snd; s.ctx = null; s.vol.music = 0.95; s.vol.sfx = 0.75; s.start(); window.AudioContext = asli;
  const antre = [...J.mood.map((x) => [x[0], () => s.setMood(x[1])]), ...J.sfx.map((x) => [x[0], () => s.play(x[1], x[2], x[3] ?? 1)]), ...J.bed.map((x) => [x[0], () => s.bed(x[1], x[2])]), ...J.gong.map((x) => [x[0], () => s.gong(x[1])])].sort((a, b) => a[0] - b[0]);
  const tik = () => { const t = off.currentTime; while (antre.length && antre[0][0] <= t + 0.03) antre.shift()[1](); s.update(); };
  tik();
  for (let t = 0.05; t < J.total - 0.1; t += 0.05) off.suspend(t).then(() => { tik(); OfflineAudioContext.prototype.resume.call(off); });
  const buf = await off.startRendering();
  const n = buf.length, v = new DataView(new ArrayBuffer(44 + n * 4)); const w = (o, x) => [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 4, true);
  const L = buf.getChannelData(0), R = buf.getChannelData(1); let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  const k = 0.89 / Math.max(pk, 0.05); for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, Math.round(L[i] * k * 32767), true); v.setInt16(46 + i * 4, Math.round(R[i] * k * 32767), true); }
  const u = new Uint8Array(v.buffer); let o = ''; for (let i = 0; i < u.length; i += 32768) o += String.fromCharCode(...u.subarray(i, i + 32768)); return pk.toFixed(3) + '|' + btoa(o);
}, J);
const [pk, d] = b64.split('|'); writeFileSync(out, Buffer.from(d, 'base64')); console.log('puncak asli', pk, 'tersimpan', out); await g.done();
