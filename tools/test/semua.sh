#!/usr/bin/env bash
# Jalankan semua uji permainan, dua sekaligus. Nyalakan dulu "npx vite" di web/, atau setel URL ke situs lain.
#   tools/test/semua.sh [folder keluaran] [pola nama]
cd "$(dirname "$0")" || exit 1
export OUT="${1:-/tmp/uji}"
mkdir -p "$OUT"
satu() {
  read -r -a a <<< "$1"
  local log="$OUT/$(tr ' ,/' '___' <<< "$1").txt"
  if node "${a[0]}.mjs" "$OUT" "${a[@]:1}" > "$log" 2>&1 && grep -q 'galat: tidak ada' "$log" && ! grep -q '^GAGAL\|pageerror\|HALAMAN CRASH' "$log"; then
    echo "lulus  $1"
  else
    echo "GAGAL  $1  (lihat $log)"
  fi
}
export -f satu
grep -E "${2:-.}" <<'DAFTAR' | xargs -d '\n' -P "${JOBS:-2}" -I{} bash -c 'satu "$1"' _ {}
t_mulai
t_lentera1
t_gerak
t_panjat
t_ujian
t_ujian2
t_sistem a
t_sistem b
t_sistem c
t_panel a
t_panel b
t_peta
t_mancing
t_misi mangga,kambing
t_misi topeng
t_misi naga,layang
t_kamera
t_bos
t_akhir
t_sentuh datar
t_sentuh tegak
t_kecil 640x360
t_kecil 360x640
t_stik
t_aplikasi
t_setelan
t_awan 123
t_awan 456
t_beban
t_bingkai
t_retak hemat
t_retak sedang
t_retak tinggi
t_monyet 11 6
t_monyet 12 6
t_jalur a
t_jalur b
DAFTAR
