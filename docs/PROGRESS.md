# Status pengerjaan (untuk melanjutkan bila sesi terputus)

- Game sudah bisa dimainkan dan ditamatkan dari awal sampai akhir (01:30 WITA).
- Artifact: slug `0ad5c12b-21dc-4586-b0b4-b468d65fc840`. Terbitkan ulang: `npm run build` di `web/`, `node tools/pack_artifact.mjs`, lalu publish_files mode replace memakai `web/dist-artifact.files.json`.
- Uji: jalankan `npx vite` di `web/`, lalu skrip `tools/test/t_*.mjs <folder keluaran>`.
- Sisa: poles visual, cek audio, README, video cuplikan.
