# Antrean penataan berkas Drive PMB

Pendaftaran tetap menunggu seluruh unggahan selesai dan transaksi database berhasil. Setelah itu, pesan berhasil muncul tanpa menunggu pemindahan/nama berkas di Drive atau pemuatan ulang rincian. Tombol kirim dikunci setelah transaksi berhasil.

## Cara kerja

- Trigger pada pendaftaran/berkas menyimpan pekerjaan ke `antrean_penataan_drive_pmb` dalam transaksi yang sama. Transaksi yang dibatalkan tidak meninggalkan antrean.
- API menggunakan `after()` untuk memulai pekerjaan setelah respons dikirim. Jika pemicu browser gagal atau tab ditutup, `pg_cron` memeriksa pekerjaan setiap menit dan memanggil pekerja melalui `pg_net`.
- Token pekerja disimpan di Supabase Vault, bukan pada browser. Akses antrean dan RPC pekerja hanya untuk server.
- Pekerjaan diambil dengan `FOR UPDATE SKIP LOCKED` dan lease 8 menit. Pekerja yang terputus dapat diambil ulang setelah lease berakhir. Respons pekerja lama tidak dapat menyelesaikan lease baru.
- Percobaan ulang memakai jeda 1, 2, 4, 8, 16, 32, lalu maksimal 60 menit. Tidak ada penghapusan pekerjaan gagal; pekerjaan tetap menunggu pemulihan Drive.
- Penataan memakai ID file yang sama. Tidak menghapus, mengunggah ulang, atau mengganti referensi unduhan. Jika baru sebagian file tertata, percobaan berikutnya aman mengulang pekerjaan.
- Versi pekerjaan mencegah unggahan baru yang masuk saat pekerja berjalan terlewat.

## Pemeriksaan operasional

```sql
select status, count(*) as jumlah, min(coba_pada) as jadwal_terdekat
from public.antrean_penataan_drive_pmb group by status;
select jobname, schedule, active from cron.job where jobname='pmb-penataan-drive';
```

Saat pindah server kampus, pastikan `pg_cron`, `pg_net`, dan Vault tersedia, lalu perbarui secret `pmb_drive_worker_url` ke alamat API baru. Jangan menampilkan token Vault di log atau browser. Kegagalan penataan tidak membatalkan pendaftaran yang sudah tersimpan.

## Tanggal pembayaran

UI dan fungsi verifikasi database menggunakan hari kalender `Asia/Jakarta`. Tanggal hari ini diterima sebelum pukul 07.00 WIB meskipun hari UTC masih kemarin. Tanggal masa depan tetap ditolak.

## Validasi

- `node scripts/check-drive-queue.mjs`: transaksi/rollback, lease, percobaan ulang, pemulihan pekerja terputus, versi unggahan, akses peran, jadwal/token pekerja, dan pembayaran WIB.
- `node scripts/check-drive-worker.cjs`: respons API sebelum pekerjaan latar, penolakan akses, kegagalan sebagian Drive, ID file tetap, dan batas pergantian tanggal.
- Browser pada 390 dan 1440 piksel: unggah dan simpan pendaftaran dengan Drive 503 atau respons ditahan; pesan berhasil tetap tampil, tombol kirim terkunci, tidak ada permintaan hapus. Verifikasi pembayaran Admin/Operator menerima hari WIB dan menolak hari berikutnya.
