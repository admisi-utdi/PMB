# Badge menu petugas dan detail pelunasan

- Menu **Ringkasan proses** menampilkan jumlah pendaftar baru yang belum dibuka. Menu **Pembayaran** menampilkan pembayaran baru yang tercatat lunas. Grup **Proses PMB** menjumlahkan keduanya.
- Berlaku bagi Admin dan Operator. Penanda dibaca tersimpan per akun di database; membuka menu oleh satu petugas tidak menghapus badge milik petugas lain. Aktivitas yang dilakukan sendiri tidak dihitung sebagai aktivitas baru untuk akun pelakunya.
- Badge diperbarui setiap 30 detik saat halaman terlihat, saat jendela kembali aktif, dan setelah verifikasi manual. Klik menu yang sedang dibuka menandai dibaca sekaligus memuat ulang data. Menu HP ditutup setelah klik.
- Badge mulai mencatat kejadian baru sejak migrasi fitur ini diterapkan. Pendaftar dan pembayaran lama tidak dianggap notifikasi baru.
- Kejadian dicatat dalam transaksi yang sama dengan data sumber. Pembatalan transaksi membatalkan kejadian. Catatan dibaca menunjuk kejadian individual, sehingga kejadian yang baru terlihat setelah transaksi lain selesai tidak terlewat karena nomor urut lebih kecil.
- Transfer bank belum diketahui sampai tercatat/terkonfirmasi pada sistem. Fitur ini tidak mengaktifkan integrasi VA.

Detail lunas menampilkan metode dan tanggal/jam **validasi** dalam WIB. Metode Manual berasal dari riwayat verifikasi manual; VA hanya tampil jika sumber data menetapkan metode VA, bukan karena tagihan mempunyai nomor VA. Pengalihan pembayaran ditampilkan terpisah dan tidak dihitung sebagai uang masuk baru. Metode/waktu lama yang tidak memiliki sumber data ditampilkan belum tercatat, bukan ditebak.

Tombol tagihan berada di samping rincian pada desktop dan HP. Di layar menengah tombol dapat turun dalam satu baris agar isi tetap terbaca. Tabel HP menjadi kartu per calon. Alasan serta referensi manual tersedia di **Detail konfirmasi**.

Migrasi: `20261229011537_badge_petugas_dan_detail_pelunasan.sql`.

Uji: `scripts/check-badge-pelunasan.mjs` dan `scripts/check-badge-tagihan-ui.cjs`.

## Tindak lanjut ke NIM

Verifikasi manual tagihan registrasi pertama (`kuliah_pertama`, atau IPI urutan 1 pada alur lama) mengarahkan petugas ke `/{area}/nim?pendaftaran_id=...`. Panel calon tujuan dibuka otomatis jika seluruh persyaratan sudah terpenuhi. Biaya daftar tidak diarahkan ke NIM. Proses ini tidak menetapkan NIM otomatis; pemeriksaan dan konfirmasi petugas tetap wajib.

Badge **NIM** menghitung calon yang sudah memenuhi syarat pembayaran tetapi NIM/PDF belum selesai diterbitkan. Berbeda dari badge aktivitas belum dibuka, angka ini tetap tampil sampai pekerjaan selesai. Ini juga menjadi pengingat bagi pembayaran VA yang tercatat tanpa verifikasi manual. Integrasi VA tetap mengikuti konfigurasi Keuangan yang ada.

Preview kandidat NIM menampilkan angka besar, nama, nomor pendaftaran, prodi dan kelas. Nomor akhir tetap dihitung ulang di database saat penerbitan untuk mencegah benturan.

Migrasi tambahan: `20261229013039_badge_nim_siap_diterbitkan.sql`. Uji alur: `scripts/check-verifikasi-ke-nim-ui.cjs`.

## Pembaruan halaman Penerbitan NIM

Tombol **Muat ulang** membaca data terbaru tanpa memuat ulang halaman. Pembaruan otomatis berjalan setiap 30 detik selama halaman terlihat, saat jendela kembali fokus, dan saat membuka kembali menu NIM. Label waktu menunjukkan pembaruan terakhir dalam WIB.

Filter, pagination, panel terbuka dan isian pemeriksaan tidak direset. Pembaruan otomatis ditunda ketika permintaan baca atau tindakan penerbitan/pelepasan sedang berjalan. Respons baca yang sudah kedaluwarsa diabaikan. Jika pembacaan gagal, data sebelumnya tetap tampil disertai pesan; tombol dapat dipakai untuk mencoba kembali.

Uji: `scripts/check-nim-refresh-ui.cjs`, mencakup perubahan status aktivasi melalui tombol, fokus jendela dan interval, pemulihan setelah kegagalan, serta pemeliharaan filter/isian panel pada HP dan desktop.
