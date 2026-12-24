# Potongan SPA PMB

Potongan mengurangi IPI/SPA sebelum dibagi menjadi angsuran. Biaya pendaftaran dan SPP tidak ikut dipotong. Hanya satu potongan yang berlaku untuk satu pendaftar.

## Pengaturan admin

Di **Pengaturan PMB → 5. Potongan SPA**, admin dapat mengatur:

- Potongan gelombang sebagai pilihan dasar Reguler S1. Aturan per prodi dapat menggantikan persentase gelombang.
- Aturan per prodi untuk Rapor, UTBK, TKA, Prestasi, Tes/seleksi, dan Alumni. Setiap aturan memiliki nominal atau persentase, syarat, masa berlaku, dan status aktif.
- Skema pengecualian manual berupa persentase atau nominal rupiah.

Perubahan tarif umum dan aturan dilakukan pada rancangan PMB, kemudian diterbitkan. Rancangan baru menyalin aturan dari versi yang sedang terbit. Potongan khusus dan keputusan admin per calon dicatat sebagai perubahan pada pendaftaran, bukan perubahan tarif publik.

## Alur calon dan operator

Simulasi calon memilih prodi, dasar seleksi, dan klaim alumni. Sistem membandingkan nilai rupiah dari semua aturan yang cocok serta potongan umum, lalu menyarankan yang terbesar. Simulasi aturan tampil sebagai estimasi bersyarat. Calon alumni mengisi identitas alumni saat mendaftar.

Pendaftaran menyimpan biaya dasar dan estimasi terpisah. Operator memeriksa dokumen seleksi dan identitas alumni, lalu menyimpan hasil serta catatan. Setelah itu, sistem menerapkan rekomendasi terverifikasi. Pendaftar S1 belum dapat dinyatakan diterima sebelum verifikasi tersimpan.

Admin **tidak perlu memutuskan potongan satu per satu**. Setelah operator memverifikasi dasar seleksi atau alumni, sistem menerapkan rekomendasi terbesar secara otomatis. Jika diperlukan, admin membuka menu terpisah **Keputusan potongan**, memilih pendaftar yang sudah diverifikasi, lalu memilih potongan bawaan, aturan yang layak, atau pengecualian manual. Skema pengecualian dibuat di **Pengaturan PMB → Potongan SPA**. Pilihan admin wajib disertai alasan dan tercatat dalam riwayat. Keputusan admin tetap berlaku ketika operator mengulangi verifikasi. Tagihan kuliah pertama yang belum dibayar disesuaikan; tagihan dalam proses atau sudah lunas perlu rekonsiliasi dan tidak diubah otomatis. Tagihan biaya pendaftaran tidak berubah.

Pemeriksaan dokumen pada versi ini dilakukan operator berdasarkan dokumen atau data yang tersedia di luar aplikasi. Unggah berkas bukti belum menjadi bagian dari alur ini.

