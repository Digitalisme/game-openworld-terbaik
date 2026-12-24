# Arah desain Layang Nusa

Pemilik proyek menyerahkan arah kreatif sepenuhnya ("terserah kamu, pokoknya terbaik"). Dokumen ini mencatat keputusan yang diambil atas mandat itu.

> Dibaca sebagai: game petualangan open world untuk pemain Indonesia di HP dan komputer, bergaya ilustrasi hangat yang dipotong dari kertas layangan, dial ENERGY 3 / RHYTHM 2 / MOTION 2.

## Jiwa

Layangan adalah benda yang paling dekat dengan langit di masa kecil banyak orang Indonesia. Seluruh game bertumpu pada satu perasaan: melepas kaki dari tebing dan mendadak melihat seluruh kepulauan. Antarmuka tidak boleh menyaingi pemandangan itu.

## Keputusan dan alasannya

| Keputusan | Alasan |
| --- | --- |
| Motif layangan (belah ketupat) untuk penanda misi, slot jurus, pin peta, tab aktif | Satu bentuk yang sama berarti "tujuanmu" di mana pun ia muncul |
| Stamina berupa ekor layangan di samping tokoh | Terbaca di sudut mata saat terbang, tanpa harus melirik ke pojok layar |
| Nyawa berupa deretan lentera kecil yang padam | Tema cerita (lentera padam) langsung menjadi bahasa HUD |
| Warna inti: tinta `#14212b`, kertas `#f3e7cd`, merah `#b23325`; aksen emas `#e3ad45` | Warna layangan dan kain batik. Emas hanya untuk yang bernilai: harta, lentera menyala, fokus |
| Plus Jakarta Sans | Huruf karya studio Indonesia (Tokotype) untuk kota Jakarta, dan jelas pada ukuran kecil |
| Logo potongan kertas bersudut, digambar sendiri | Meniru guntingan kertas layangan, tidak memakai font jadi |
| Aksara Jawa hanya pada judul | Penanda identitas satu kali, tidak dijadikan tempelan di setiap layar |
| Panel krem polos bergaris merah tebal di atas | Kertas layangan dengan bilah bambu. Tanpa blur dan tanpa kilau |
| Bangunan: joglo, rumah gadang, rumah panggung, lumbung Sasak, candi bentar, dwarapala, penjor | Kepulauan khayalan yang jujur menyebut sumbernya, bukan "Asia" yang generik |
| Musuh bertopeng dan buto | Tokoh cerita rakyat. Sosok suci seperti Barong dan Rangda sengaja tidak dijadikan musuh |
| Langit kampung makin ramai layangan setiap lentera menyala | Kemajuan cerita terlihat di dunia, bukan hanya di angka |
| Bunga padang berbentuk layangan kecil dan sewarna dalam satu kelompok | Motif yang sama dibawa sampai ke rumput; kelompok sewarna terbaca sebagai hamparan, bukan taburan acak |
| Senja lebih terang daripada malam | Peralihan tidak boleh menjadi saat paling gelap, supaya medan tetap terbaca |
| Tumbuhan di antara kamera dan tokoh menipis | Rimba boleh rapat tanpa pernah menyembunyikan tokohmu |
| Pendaran hanya pada benda yang memang bercahaya: lentera, api, matahari, jurus | Cahaya adalah inti cerita, jadi tidak boleh dipakai sebagai hiasan antarmuka |
| Ikon digambar sendiri dengan garis tegas | Bentuknya mengikuti benda di dunia: keris, mangga, gong, layangan, perahu cadik |
| Musik pelog dan slendro yang disusun saat bermain | Gamelan berubah mengikuti tempat, waktu, dan bahaya |

## Gerak

Gerak antarmuka hanya dipakai untuk memberi tahu: benda masuk, tempat baru, bahaya. Semua transisi berhenti bila perangkat meminta gerak dikurangi. Yang banyak bergerak adalah dunianya: angin, ombak, rumput, asap gunung.

## Kontras

Teks panel: tinta di atas kertas. Teks di atas dunia: krem dengan bayangan tinta. Tombol utama: krem `#fff6e4` di atas merah `#b23325`.

## Gerbang akhir

Pemeriksaan sebelum diserahkan. Semua baris harus LULUS, dan setiap LULUS menyebut buktinya.

| Pemeriksaan | Hasil | Bukti |
| --- | --- | --- |
| Teks | LULUS | Tidak ada tanda pisah panjang, emoji, atau kata promosi; ajakan utama berbunyi "Mulai petualangan" |
| Ponsel | LULUS | `t_sentuh` di 844×390 dan 390×844 dengan sentuhan ganda sungguhan; `t_kecil` di 640×360 dan 360×640 memastikan tidak ada tombol yang keluar layar, bertumpuk, atau lebih kecil dari 44 px |
| Angka dan klaim | LULUS | Angka di README dihitung dari data dunia; laju gambar perangkat sungguhan ditulis apa adanya: belum diukur |
| Kontras | LULUS | 15 pasangan warna dihitung; terendah 4,76:1 (teks tombol utama saat disorot) |
| Setiap kontrol bekerja | LULUS | `t_setelan`, `t_panel`, `t_peta`, `t_stik`, dan `t_sentuh` menekan semua tombol, isian, dan pin |
| Keadaan kosong, memuat, dan gagal | LULUS | Daftar misi kosong, layar muat berprogres, pesan tanpa WebGL 2, berkas gagal diunduh, dan grafis terputus |
| Papan ketik dan stik | LULUS | Fokus selalu terlihat, Escape atau B menutup panel, seluruh menu bisa dilalui tanpa mouse |
| Gerak | LULUS | `prefers-reduced-motion` mematikan animasi panel, guncangan kamera, dan tarikan lensa; permainan bisa dijeda kapan saja |
| Halaman | LULUS | `lang="id"`, judul, dan `main` ada; perbesaran halaman tidak dikunci |
| Aset | LULUS | Pemilik proyek menyerahkan semua keputusan; seluruh logo, tokoh, dan suara dibuat sendiri |
| Pendaran, bayangan, gradasi | LULUS | Hanya pada benda bercahaya di dunia dan peneduh teks di layar judul; panel polos |
| Kehidupan | LULUS | ENERGY 3, RHYTHM 2, MOTION 2; motif layangan muncul di logo, penanda, slot jurus, pin, dan langit kampung |
| Uji logo ditukar | LULUS | Penjor, joglo, rumah gadang, topeng, dan gamelan tetap menunjuk ke tempat ini, bukan ke game lain |
