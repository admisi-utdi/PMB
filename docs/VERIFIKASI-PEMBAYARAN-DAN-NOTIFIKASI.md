# Verifikasi pembayaran dan pemberitahuan PMB

## Pembayaran sementara sebelum API VA tersedia

- Keuangan UTDI tetap menerbitkan/mengelola VA dan menerima uang. PMB hanya mencatat nomor VA atau referensi tagihan yang diberikan Keuangan.
- Jika status pembayaran VA belum masuk otomatis, admin atau operator mencocokkan konfirmasi dari Keuangan. Formulir **Tagihan dan verifikasi Keuangan** meminta referensi, nama petugas Keuangan yang mengonfirmasi, dan tanggal pembayaran. Nominal harus sama dengan tagihan.
- Perubahan menjadi **lunas** serta pembatalannya dicatat di `riwayat_verifikasi_pembayaran_pmb` bersama identitas petugas PMB dan waktunya. Hanya admin dapat membatalkan verifikasi manual dengan alasan; pembatalan ditolak sesudah NIM terbit.
- Tahap 3 dan penerbitan NIM menunggu tagihan `kuliah_pertama` yang bernilai lebih dari Rp0 dan dibayar calon berstatus **lunas**. Tagihan Rp0 atau yang ditanggung program/mitra tidak meminta konfirmasi manual dari calon.
- Setelah API VA tersedia, webhook Keuangan harus memverifikasi tanda tangan, jumlah, ID tagihan, dan idempotensi sebelum mengubah status. Jangan menganggap nomor VA yang sudah tercatat sebagai bukti pembayaran.

## Tiga titik komunikasi WhatsApp

1. **Aktivasi akun:** kode OTP yang harus dimasukkan calon. Saat ini email tetap kanal yang berfungsi; WhatsApp menunggu API dan templat Meta.
2. **Pendaftaran dinyatakan diterima:** pemberitahuan tanpa OTP, berisi nomor pendaftaran dan ajakan membuka akun PMB untuk surat serta tagihan.
3. **NIM terbit:** pemberitahuan tanpa OTP, berisi informasi bahwa bukti NIM dapat diunduh dari akun PMB. Jangan menyertakan tautan Drive privat atau data sensitif di pesan.

Simpan nama/ID templat Meta, bahasa, kategori, dan daftar variabel setelah UTDI menyediakannya. Pengiriman baru diaktifkan setelah API, status persetujuan templat, biaya, pembatasan pengiriman, dan penanganan kegagalan telah diuji. Keputusan diterima dan penerbitan NIM tidak boleh dibatalkan hanya karena pesan WhatsApp gagal terkirim.
