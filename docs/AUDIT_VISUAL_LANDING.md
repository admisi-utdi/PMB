# Audit visual landing PMB UTDI

## Temuan dan koreksi

| Area | Temuan | Koreksi |
| --- | --- | --- |
| Ritme halaman | Jarak antarbagian dan isi kartu tidak seragam | Skala isi 16 px, sela grid 16 px, dan padding bagian utama 40 px desktop / 32 px ponsel |
| Kontak | Bidang peta kosong 300 px dan sela antarkolom 48 px membuat penutup terasa renggang | Bidang peta 190 px, sela kolom 32 px, serta jarak teks dan pembatas diperkecil |
| Kontak ke footer | Ada celah 68 px dari padding dan margin pembungkus lama | Padding dan margin bawah pembungkus landing dihapus |
| Hero | Ilustrasi huruf UTDI kurang mewakili pengalaman kampus | Foto transparan DITA-01.png dari folder assets dipasang pada bidang warna tema |
| Warna | Palet Nordic lama masih dipakai | Enam palet dari PALET-TEMA-UTDI.md diterapkan dengan token lengkap; ID lama Nordic dibaca sebagai nordic-blue |

## Rasio terukur

Pada lebar 1365 px, tinggi bagian kontak turun dari sekitar 701 px menjadi 641 px. Pada lebar 375 px, turun dari sekitar 1379 px menjadi 1222 px. Bidang peta sekarang mengikuti kebutuhan informasi, tanpa kotak kosong yang mendominasi. Hero, tombol, teks, dan kartu diperiksa pada enam tema di desktop dan ponsel; tidak ditemukan limpahan horizontal pada lebar 375 px.

## Pemeriksaan

- `npm run build`: lulus.
- `npm run test:landing`: lulus, 154 pasangan warna tanpa kegagalan kontras dan JavaScript modern 172,7 KiB gzip dari batas 180 KiB.
- Nilai oranye teks kecil Dies Natalis disesuaikan dari `#C2690D` menjadi `#A9570C` agar tetap terbaca pada latar terang.

Foto hero bersifat dekoratif. Teks utama tetap berupa HTML sehingga tersedia untuk pembaca layar dan mesin pencari.
