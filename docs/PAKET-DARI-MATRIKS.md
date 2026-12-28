# Biaya paket dari Matriks

1. Pada rancangan PMB, centang kombinasi di **Matriks pilihan**, lalu Simpan.
2. Buka **Paket Jalur**, pilih gelombang dan prodi. Kombinasi yang dicentang muncul otomatis, termasuk yang belum memiliki tarif.
3. **Isi biaya** membuka formulir dengan identitas dari Matriks. Prodi, jalur, kelas, pembiayaan, asal RPL, skema bayar, dan gelombang tidak perlu dipilih ulang.
4. Isi nominal. Centang **Biaya siap digunakan** setelah diperiksa. Biaya yang belum siap tetap dapat disimpan tanpa membukanya untuk calon.
5. Setelah disimpan, formulir terkunci. Gunakan **Edit biaya** untuk koreksi dan **Batal** untuk kembali ke nilai tersimpan.
6. Buka **Pratinjau Biaya → Paket dari Matriks**, periksa perhitungan, lalu Terbitkan rancangan.

## Aturan yang dipertahankan

- Kombinasi yang sudah memakai **Tarif Prodi** merujuk tarif dan potongan tersebut. Tombol Lihat biaya mengarah ke Tarif Prodi; paket duplikat tidak dibuat.
- Paket lama digunakan kembali jika identitasnya cocok. Paket lama yang berlaku untuk semua gelombang diberi keterangan jelas di editor.
- KIP memiliki biaya pengajuan, lolos, dan tarif subsidi setelah verifikasi ulang. Pilih hasil KIP di detail untuk melengkapi masing-masing biaya. Mandiri normal tetap mengikuti alur verifikasi KIP yang tersedia.
- Paket RPL, kelas malam, dan S2 tetap tanpa IPI. Pilihan Semesteran dan Sekaligus mengikuti kombinasi Matriks; tarif diisi admin, tidak dikonversi dengan asumsi durasi studi.
- Pembayaran Sekaligus mencakup total SPP sampai lulus dan tidak menghasilkan tagihan SPP berkala berikutnya.
- Jika ada IPI, dana kemahasiswaan sudah termasuk IPI dan tidak ditambahkan lagi. Tanpa IPI, dana kemahasiswaan opsional masuk tagihan registrasi pertama.
- Simpan biaya hanya berlaku pada rancangan. Pembuatan paket dilindungi dari duplikasi; penyimpanan atas versi lama ditolak jika petugas lain telah mengubah biaya.
- Migrasi ini tidak menghapus paket, mengubah centang Matriks, menerbitkan rancangan milik admin, maupun mengubah tagihan pendaftar yang telah tersimpan.

## Pengujian

- `node scripts/check-paket-matriks.mjs`: PostgreSQL lokal dengan PGlite, perhitungan dan aturan penyimpanan paket.
- `node scripts/check-paket-matriks-ui.cjs`: browser dengan API simulasi, HP 390 px dan desktop 1440 px. Set `PMB_QA_URL`, `PLAYWRIGHT_MODULE`, dan `CHROME_PATH` sesuai lingkungan.
- Pemeriksaan transaksi pada Supabase menggunakan rollback; tidak meninggalkan data simulasi.
