# Layang Nusa

![Layang Nusa: kepulauan dengan gunung berapi, kampung di tepi pantai, dan langit penuh layangan](docs/media/sampul.jpg)

Game petualangan dunia terbuka yang berjalan di peramban. Kamu anak pembuat layangan di Kampung Muara. Buto Kala menelan cahaya tujuh lentera, dan orang-orang mulai lupa jalan pulang. Terbanglah dengan layangan berangka bulu Garuda dan nyalakan semuanya lagi.

![Kepulauan Nusa saat matahari baru terbit: kampung, sawah teras, dan Gunung Kala](docs/media/nusa.webp)

Dunianya disimulasikan dengan **Rust** (WebAssembly), digambar dengan **Three.js**, dan semua model serta animasinya dibuat dengan skrip **Blender**. Bisa dimainkan dengan **stik**, **layar sentuh**, atau keyboard dan mouse. Selain huruf, tidak ada aset unduhan: tekstur, model, animasi, peta, efek suara, dan musiknya dibuat oleh kode di repo ini.

[![Cuplikan: terbang di atas sawah, menyalakan lentera, dan menunggangi Garuda](docs/media/cuplikan.webp)](docs/media/cuplikan.mp4)

Tekan gambar di atas untuk [video 38 detik dengan musiknya](docs/media/cuplikan.mp4).

## Unduh

Semua paket ada di [halaman rilis](https://github.com/Digitalisme/game-openworld-terbaik/releases/latest): Windows (`.exe`), macOS (`.dmg`), Linux (`.AppImage` dan `.deb`), serta Android (`.apk`). Game-nya sudah lengkap di dalamnya dan berjalan tanpa internet. Cara melewati peringatan saat pertama dibuka ditulis di catatan rilisnya.

## Mainkan

Butuh Node 22.12 atau lebih baru.

```bash
cd web
npm ci
npm run dev
```

Buka alamat `Local` yang muncul. Untuk main di ponsel, sambungkan ke WiFi yang sama lalu buka alamat `Network`.

`npm run build` menghasilkan situs statis di `web/dist` yang bisa ditaruh di hosting mana pun. Lewat HTTPS, permainan bisa dipasang ke layar utama ponsel dan dibuka tanpa internet.

Di repo ini juga ada alur kerja **Terbitkan ke GitHub Pages**. Ia hanya jalan kalau kamu menekannya sendiri: gabungkan cabang ini ke cabang utama, pilih `GitHub Actions` di Settings, Pages, lalu jalankan dari tab Actions.

## Kontrol

Petunjuk tombol di layar mengikuti perangkat yang terakhir disentuh, jadi kamu bisa berganti dari stik ke layar sentuh di tengah permainan.

| Aksi | Stik (Xbox / PlayStation) | Layar sentuh | Keyboard dan mouse |
| --- | --- | --- | --- |
| Bergerak | Stik kiri | Geser sisi kiri layar | WASD |
| Kamera | Stik kanan | Geser sisi kanan layar | Mouse |
| Lari kencang | RT / R2, atau tekan stik kiri | Dorong stik keluar lingkaran | Shift |
| Lompat, lalu terbang | A / ✕, sekali lagi di udara | Tombol panah, sekali lagi di udara | Spasi, sekali lagi di udara |
| Menyerang, tahan untuk berputar | X / □ | Tombol keris | Klik kiri |
| Menghindar | B / ○ | Tombol lingkar | C |
| Bicara, ambil, tunggangi | Y / △ | Tombol yang muncul di tengah | E |
| Jurus, ganti jurus | RB / R1, kiri dan kanan | Tombol di atas keris | Q, R |
| Kunci musuh | Tekan stik kanan | Tombol gembok | Tab |
| Panggil tunggangan | LB / L1 | Tombol kuda | H |
| Makan bekal | Atas | Tombol mangga | X |
| Menyelam, turun | LT / L2 | Tombol selam | Ctrl |
| Peta, jeda | View dan Menu / Create dan Options | Peta kecil, tombol jeda | M, Esc |
| Mode foto | Bawah | Menu jeda | P |

Memanjat tidak butuh tombol: dorong saja ke arah tebing.

## Isi kepulauan

![Gapura Candi Purnama dengan Gunung Kala di belakangnya](docs/media/candi.webp)

- Dunia tiga kali tiga kilometer tanpa layar muat: kampung, sawah teras, sabana, rimba, danau, gunung berapi berkawah, terumbu, karst, dan pulau melayang.
- Terbang, memanjat, berenang, menyelam, berkuda, berlayar, dan pada akhirnya menunggangi Garuda.
- Tujuh lentera dengan tujuh ujian berbeda, lalu Buto Kala di tengah gerhana. Urutannya bebas.
- Lima misi warga, 17 kemah topeng, 48 bulu Garuda, 37 peti, dan enam menara bambu.
- Memancing di dua belas kawanan ikan. Ada sepuluh jenis, dan yang terbesar tercatat di Bekal.
- Siang, malam, hujan, dan badai. Ombak, angin, dan musik gamelan ikut berubah.
- Langit Kampung Muara makin ramai layangan setiap kali satu lentera menyala.
- Mode foto yang bisa mengatur waktu dan menyimpan gambar.

| | |
| --- | --- |
| ![Danau Wening dan sanggar lentera di tengahnya](docs/media/danau.webp) | ![Memancing di ujung dermaga saat senja](docs/media/mancing.webp) |
| ![Sawah teras di kaki bukit](docs/media/sawah.webp) | ![Kampung Muara pada malam hari](docs/media/malam.webp) |
| ![Menyelam di atas terumbu karang](docs/media/terumbu.webp) | ![Menunggangi Garuda di atas laut saat matahari terbit](docs/media/garuda.webp) |
| ![Jalan masuk Kampung Muara berhias penjor](docs/media/kampung.webp) | ![Berkuda di Padang Sabana](docs/media/sabana.webp) |
| ![Lentera Pesisir menyala kembali](docs/media/lentera.webp) | ![Melawan pasukan topeng di tepi rimba](docs/media/kemah.webp) |
| ![Candi Purnama di kaki Gunung Kala](docs/media/candi.webp) | ![Berhadapan dengan Buto Kala di kawah](docs/media/bos.webp) |

## Cara kerjanya

| Bagian | Isi |
| --- | --- |
| `crates/nusa-core` | Rust tanpa pustaka luar, dikompilasi ke WASM. Fisika, gerak tokoh, kecerdasan musuh, ombak, pemilihan tingkat detail medan dan tumbuhan, serta sintesis semua suara. Berjalan tetap 60 langkah per detik. |
| `crates/nusa-bake` | Pembangun dunia: bentuk pulau, erosi hidrolik, sungai, teras sawah, jalan, tata letak, dan bayangan gunung sepanjang hari. Hasilnya dipadatkan ke `world.bin` sebesar 3 MB. |
| `tools/blender` | Skrip `bpy` untuk semua tokoh, hewan, bangunan, dan tumbuhan, termasuk rangka dan animasinya. |
| `web/src/gfx` | Penggambar Three.js dengan shader sendiri: medan CDLOD, rumput instansi, laut, langit, bayangan bertingkat, dan pascaproses HDR. |
| `web/src/game`, `web/src/ui` | Kamera, masukan, misi, ujian lentera, HUD, menu, dan peta. |
| `desktop`, `android` | Pembungkus untuk aplikasi komputer dan Android. |

Keputusan rupa dan alasannya dicatat di [DESIGN.md](DESIGN.md).

### Membangun ulang aset

Hasil jadinya sudah ada di `web/public`, jadi langkah ini hanya perlu kalau kamu mengubah dunia atau modelnya. Butuh Rust dengan target `wasm32-unknown-unknown`, serta Python 3.13 dengan `bpy`, `numpy`, `scikit-image`, dan `pillow`.

```bash
tools/build_assets.sh
```

### Membangun aplikasinya

```bash
cd web && npm ci && npm run build      # selalu dulu: isi semua aplikasi berasal dari web/dist
cd ../desktop && npm ci && npm start   # jalankan versi komputer
npm run paket                          # buat pemasang untuk sistem yang sedang dipakai
cd ../android && ./gradlew assembleRelease   # butuh Android SDK
```

`desktop/` memakai Electron supaya mesin perambannya sama di Windows, macOS, dan Linux. `android/` adalah satu WebView tanpa izin internet yang juga membaca stik. Keduanya berbicara dengan game lewat `web/src/aplikasi.ts`.

Untuk merilis versi baru: ganti `version` di `desktop/package.json`, tulis catatannya di `docs/rilis/<versi>.md`, lalu gabungkan ke `main`. GitHub Actions membangun semua paket, menjalankannya di Windows, macOS, Linux, dan emulator Android, dan menyiapkan rilisnya sebagai draf kalau semua lulus. Periksa drafnya di halaman Releases, lalu tekan **Publish release**. APK-nya memakai kunci uji yang ikut di repo; untuk Play Store buat kunci sendiri.

### Uji

```bash
cargo test --release        # codec, 53 suara, dan sambungan tingkat detail medan
cd web && npx vite          # biarkan menyala, lalu di terminal lain:
tools/test/semua.sh         # butuh Playwright; hasil dan gambarnya masuk /tmp/uji
```

Skrip `tools/test/t_*.mjs` menggerakkan permainan sungguhan lewat Playwright: cerita dari judul sampai tamat, semua ujian dan misi, memancing, stik, layar sentuh, setiap kontrol di panel, simpanan antar perangkat, mode luring, bot yang menekan tombol acak, dan pencarian celah medan piksel demi piksel.

## Yang perlu diketahui

- Kualitas grafis dipilih otomatis dari perangkat dan resolusinya menyesuaikan saat berat. Kalau masih tersendat, turunkan di Pengaturan.
- Semua pengujian dilakukan di Chromium tanpa GPU. Laju gambar di ponsel dan kartu grafis sungguhan belum pernah diukur.
- Di situs mandiri, kemajuan tersimpan di peramban tempat kamu bermain. Saat dibuka sebagai artifact Claude, kemajuan ikut akunmu dan bisa dilanjutkan di perangkat lain.

## Pustaka dan huruf

Three.js (MIT), Plus Jakarta Sans dan Noto Sans Javanese (SIL Open Font License 1.1).
