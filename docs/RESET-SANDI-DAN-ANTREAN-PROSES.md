# Bantuan reset sandi dan antrean Proses PMB

## Reset sandi calon oleh Admin

Lokasi: **Pengaturan PMB → Pengguna & Hak Akses → Atur akses** pada akun Calon mahasiswa. Bagian **Reset sandi calon** tersedia di bawah pengaturan akses.

1. Konfirmasikan identitas dan permintaan pemilik akun.
2. Isi alasan (5–500 karakter), lalu centang konfirmasi pemeriksaan identitas.
3. Pilih **Kirim email reset** atau **Buat tautan reset**.
4. Untuk pengiriman manual, gunakan **Salin tautan reset** dan kirim hanya kepada pemilik akun. Jangan membuka tautan dalam sesi Admin. Tombol **Sembunyikan tautan** menghapus tampilan tautan dari layar.

Sandi baru ditentukan calon. Tidak ada penggantian sandi secara langsung oleh Admin. Pengiriman email memakai bingkai email PMB yang sama dengan email pendaftaran. Pembuatan tautan tidak mengirim email otomatis.

Endpoint `POST /api/admin/reset-sandi` memeriksa sesi valid, status Admin aktif, dan persyaratan MFA yang telah berlaku. Target harus akun Calon aktif dengan email terkonfirmasi. Email tujuan dibaca dari akun Auth berdasarkan ID, bukan dari input alamat bebas. Admin tidak dapat menggunakan fitur ini untuk mengambil tautan akun petugas.

Tautan pemulihan dibuat oleh Supabase Auth. Token dibawa pada fragment URL agar tidak terkirim sebagai query ke server, kemudian diverifikasi dengan `verifyOtp` bertipe `recovery` pada halaman pengaturan sandi. Fragment segera dibersihkan dari URL. Token yang salah/kedaluwarsa tidak boleh membuka formulir berdasarkan sesi login lain yang kebetulan masih ada. Mekanisme pemulihan email mandiri sebelumnya tetap tersedia.

Tautan hanya ditampilkan pada respons mode manual, disimpan sementara dalam state komponen, dan tidak dicatat dalam riwayat. Respons API menggunakan `no-store` dan `no-referrer`. Tidak ada token, sandi, atau OTP dalam tabel audit. Masa berlaku mengikuti konfigurasi Auth; tautan dapat digunakan sekali selama masih berlaku. Membuat ulang tautan dapat menggantikan tautan pemulihan sebelumnya.

Riwayat mencatat calon, Admin, metode, alasan, waktu WIB, dan hasil diproses/terkirim/dibuat/gagal. Riwayat hanya dapat dibaca Admin aktif. Pembatasan tersimpan di database: jeda 60 detik per calon dan maksimal 10 permintaan per jam per Admin, termasuk permintaan gagal. Kunci transaksi mencegah klik atau permintaan bersamaan melewati batas.

## Ringkasan proses

Tampilan awal **Belum selesai** mencakup calon yang masih menunggu pembayaran, pemeriksaan, penerbitan NIM, atau aktivasi NIM. Calon dengan NIM terbit tetapi belum aktif tetap berada dalam antrean.

- **Selesai**: NIM sudah diaktifkan calon.
- **Ditolak / mundur**: calon ditolak, mengundurkan diri, atau NIM dilepas; dipisahkan dari antrean.
- **Semua**: seluruh kelompok.

Masing-masing kelompok menampilkan jumlah. Pilihan kelompok mengembalikan filter tahap ke Semua; memilih tahap atau kartu ringkasan mengarahkan ke kelompok yang sesuai. Pencarian nama/nomor/kontak/prodi tetap bekerja dalam kelompok yang dipilih. Berlaku di sisi Admin dan Operator.

Status pembayaran hanya membaca tagihan aktif. Tagihan lama yang dinonaktifkan setelah koreksi tidak ikut menentukan status. Tombol **Proses NIM** dan **Pantau aktivasi** menuju panel NIM calon terkait. Batas ringkasan tetap 500 pendaftaran terbaru, seperti sebelumnya.

## Verifikasi

- `scripts/check-reset-sandi-admin.cjs`: otorisasi API, akun aktif/terkonfirmasi, input, alamat tujuan resmi, email/tautan, kuota, respons gagal, kerahasiaan token, klasifikasi proses.
- `scripts/check-reset-sandi-db.mjs`: RLS, hak eksekusi, cooldown/kuota, validasi target, tidak ada kolom token/sandi.
- `scripts/check-reset-proses-ui.cjs`: Admin/Operator pada 390 dan 1440 px, kelompok/filter/rute, salin/email simulasi/riwayat, pemulihan lintas browser, token kedaluwarsa pada browser yang sudah login, tidak ada overflow.

Pengujian memakai data simulasi, tanpa mengirim email nyata atau mereset sandi akun pengguna yang ada.
