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
