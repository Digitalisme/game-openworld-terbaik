/* Penyimpan luring. Versi dan daftar berkasnya diisi vite.config.ts saat membangun. */
const NAMA = 'layang-nusa-__VERSI__';
const DAFTAR = ['__DAFTAR__'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(NAMA).then((c) => c.addAll(DAFTAR)));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((k) => Promise.all(k.filter((n) => n.startsWith('layang-nusa-') && n !== NAMA).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});
// Satu versi utuh dilayani dari simpanan. Versi baru mengambil alih setelah semua tab lama ditutup,
// jadi kode baru tidak pernah bertemu berkas dunia yang lama.
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(
    caches.open(NAMA)
      .then((c) => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreVary: true, ignoreSearch: e.request.mode === 'navigate' }))
      .then((r) => r ?? fetch(e.request)),
  );
});
