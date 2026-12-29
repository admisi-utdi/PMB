# Koreksi setelah diterima dan pengalihan pembayaran

## Penggunaan

1. Admin membuka **Proses PMB → detail calon → Koreksi setelah diterima → Koreksi penerimaan**.
2. Ubah nama, kontak, asal pendidikan, prodi, jalur atau kelas yang tersedia. Pilihan tujuan tetap mengikuti ketersediaan paket dan jenjang. Untuk RPL, isi SKS hasil asesmen.
3. Isi alasan. Jika pilihan berubah, konfirmasikan pemeriksaan kelayakan, berkas dan hasil seleksi tujuan.
4. Klik **Pratinjau koreksi**. Pratinjau menghitung ulang biaya tanpa menyimpan perubahan, mengirim pesan atau membuat PDF.
5. Periksa pengalihan pembayaran, kekurangan, kelebihan saldo dan perubahan NIM. Konfirmasikan rekonsiliasi dengan Keuangan dan penutupan nomor pembayaran lama jika ada.
6. Klik **Simpan koreksi dan terbitkan ulang**. Apabila data atau tarif berubah sejak pratinjau, sistem meminta pratinjau baru.

Operator dan Calon tidak dapat menjalankan koreksi setelah diterima, termasuk melalui RPC langsung. Koreksi sebelum diterima tetap mengikuti hak akses sebelumnya.

## Pembayaran

- Transaksi pembayaran asli dan tagihan sebelumnya tetap tersimpan. Tagihan lama diarsipkan sebagai tidak aktif dan dapat diperiksa dalam **Riwayat koreksi dan pengalihan pembayaran**.
- Pembayaran dialihkan sebagai kredit pada tagihan baru, dengan prioritas biaya daftar lalu registrasi. Nominal tagihan, kredit pengalihan dan sisa pembayaran dicatat terpisah.
- Kekurangan tetap ditagihkan. Verifikasi manual hanya menerima sisa pembayaran tersebut.
- Kelebihan menjadi saldo untuk keputusan Keuangan. Sistem tidak membuat transaksi refund atau transfer bank fiktif.
- Koreksi berulang memakai kredit dan saldo yang tersisa sehingga pembayaran tidak dihitung dua kali.
- Perubahan nama atau kontak saja tidak mengganti tagihan.
- Ketetapan biaya individual yang sudah disetujui tetap dipertahankan; koreksi ini tidak membuka kembali penetapan Biaya khusus.

Contoh: pembayaran sebelumnya Rp4.350.000, tagihan tujuan Rp6.100.000. Kredit dialihkan Rp4.350.000 dan sisa bayar Rp1.750.000. Referensi pembayaran sebelumnya tidak diubah.

## Surat dan NIM

Surat diterbitkan ulang melalui antrean Drive yang memiliki percobaan ulang. PDF baru memakai nama, prodi dan token verifikasi terbaru. Saat revisi belum selesai, unduhan versi lama diblokir. PDF lama tetap tersimpan, tetapi QR lamanya tidak berlaku. Email penerimaan yang sebelumnya sudah terkirim tidak dikirim ulang otomatis.

Jika prodi atau kelas mengubah format NIM, sistem mengalokasikan NIM tujuan dan menyimpan nomor lama agar tidak dipakai ulang. Aktivasi ulang diperlukan jika NIM berubah atau ada kekurangan pembayaran. Koreksi nama saja mempertahankan NIM yang sama dan memperbarui buktinya.

Pembuatan surat tetap mensyaratkan biaya daftar lunas. Jika koreksi menambah biaya daftar, antrean menunggu pelunasan. Pembayaran lunas memicu antrean pemeriksaan dokumen kembali.

## Implementasi dan validasi

Migrasi: `20261229000731_koreksi_penerimaan_dan_pengalihan_pembayaran.sql`.

- Tagihan lama disimpan dengan `aktif=false`; aplikasi dan fungsi lama membaca versi aktif.
- Jurnal rekonsiliasi menyimpan snapshot sebelum/sesudah dan transaksi asli. Akses baca jurnal dibatasi Admin.
- Koreksi dan verifikasi pembayaran memakai penguncian pendaftaran sebelum tagihan. Pratinjau dijalankan dalam subtransaksi yang dibatalkan; penyimpanan harus cocok dengan sidik pratinjau.
- Publikasi PDF memakai pemeriksaan token dan revisi agar pekerja lama tidak menggantikan revisi terbaru.
- Uji lokal memakai data simulasi: pengalihan, kekurangan, kelebihan, koreksi berulang, NIM, hak akses, PDF, serta tampilan HP/desktop. Tidak ada pembayaran calon produksi yang diubah untuk pengujian.

Pengujian: `scripts/check-accepted-correction.mjs`, `scripts/check-correction-documents.cjs`, `scripts/check-drive-worker.cjs`, `scripts/check-accepted-correction-ui.cjs`, dan `scripts/check-accepted-display.cjs`.
