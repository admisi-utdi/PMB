# Potongan SPA PMB

Potongan mengurangi IPI/SPA sebelum dibagi menjadi angsuran. Biaya pendaftaran dan SPP tidak ikut dipotong. Hanya satu potongan yang berlaku untuk satu pendaftar.

## Pengaturan admin

Di **Pengaturan PMB → 4. Potongan SPA**, admin dapat mengatur:

- Potongan umum per prodi sebagai pilihan dasar.
- Aturan per prodi untuk Rapor, UTBK, TKA, Prestasi, Tes/seleksi, dan Alumni. Setiap aturan memiliki nominal atau persentase, syarat, masa berlaku, dan status aktif.
- Potongan khusus per calon sebagai pengecualian. Potongan khusus menggantikan aturan maupun potongan umum.

Perubahan tarif umum dan aturan dilakukan pada rancangan PMB, kemudian diterbitkan. Rancangan baru menyalin aturan dari versi yang sedang terbit. Potongan khusus dan keputusan admin per calon dicatat sebagai perubahan pada pendaftaran, bukan perubahan tarif publik.

## Alur calon dan operator

Simulasi calon memilih prodi, dasar seleksi, dan klaim alumni. Sistem membandingkan nilai rupiah dari semua aturan yang cocok serta potongan umum, lalu menyarankan yang terbesar. Simulasi aturan tampil sebagai estimasi bersyarat. Calon alumni mengisi identitas alumni saat mendaftar.

Pendaftaran menyimpan biaya dasar dan estimasi terpisah. Operator memeriksa dokumen seleksi dan identitas alumni, lalu menyimpan hasil serta catatan. Setelah itu, sistem menerapkan rekomendasi terverifikasi. Pendaftar S1 belum dapat dinyatakan diterima sebelum verifikasi tersimpan.

Admin dapat memilih potongan umum atau aturan lain yang telah terverifikasi dengan alasan yang tercatat. Keputusan admin tetap berlaku ketika operator mengulangi verifikasi. Tagihan kuliah pertama yang belum dibayar disesuaikan; tagihan dalam proses atau sudah lunas perlu rekonsiliasi dan tidak diubah otomatis. Tagihan biaya pendaftaran tidak berubah.

Pemeriksaan dokumen pada versi ini dilakukan operator berdasarkan dokumen atau data yang tersedia di luar aplikasi. Unggah berkas bukti belum menjadi bagian dari alur ini.
