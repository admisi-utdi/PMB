# Perbaikan keamanan PMB UTDI — 28 Desember 2026

## Perubahan

- F01: helper sesi API memverifikasi token, profil aktif dan keamanan sesi petugas. Akun nonaktif ditolak sebelum pemanggilan service-role/Drive, termasuk PUT/DELETE unggahan. Cookie HTTPS diberi Secure dan SameSite=Lax; cookie tetap dapat dibaca SDK JS, tidak diklaim HttpOnly.
- F02: TOTP Supabase tersedia di Akun saya untuk Admin/Operator. Setelah faktor pertama terverifikasi, trigger privat menyimpan kewajiban MFA. Helper admin/petugas dan API mensyaratkan AAL2; menghapus faktor tidak menghapus kewajiban. Gerbang UI meminta kode sebelum merender ruang kerja ketika faktor telah terdaftar. Admin lama belum di-enroll otomatis dan tetap dapat mengakses akun agar tidak terkunci.
- F03: trigger pembuatan pengguna tidak lagi mempercayai sumber_akun dari user_metadata untuk melewati validasi. Semua signup biasa wajib nama/kontak/persetujuan dan tantangan sekali pakai. Pengecualian admin memakai app_metadata yang hanya disetel layanan server. Kuota global/nomor dan batas pembuatan tantangan ditambahkan. Tantangan matematika adalah friksi/kuota, bukan pengganti CAPTCHA provider profesional.
- F04: dashboard Supabase dikonfigurasi minimum 8 karakter, Secure password change aktif, konfirmasi email tetap aktif, OTP tetap 8 digit/600 detik. Form reset mendukung kode reauthentication. Breached-password protection bawaan tidak diaktifkan: dashboard menyatakan fitur khusus Pro, proyek masih Free. Tidak ada upgrade berbayar dilakukan.
- F05: CSP baseline enforce: blokir plugin/object, base-uri asing, frame-ancestors, form lintas-origin, script eksternal dan koneksi yang tidak diizinkan; sumber peta/CMS/Supabase dipertahankan. CSP ketat tanpa inline-script berjalan Report-Only dengan collector terbatas dan log tanpa query/path. Enforce masih menggunakan unsafe-inline untuk kompatibilitas inline script statis Next. Ini belum CSP nonce/hash ketat; perlu migrasi rendering/nonce dan evaluasi laporan sebelum unsafe-inline dihapus.
- F06: kuota server 60 upaya unggah/jam serta sekitar 100 MiB/hari per akun pengunggah, termasuk reservasi gagal. Gambar didecode/reencode dengan sharp (batas pixel); PDF diparse, dibatasi 200 halaman dan ditolak bila memuat skrip, aksi otomatis, file embedded atau fitur aktif berisiko. PDF sah tidak ditulis ulang agar tanda tangan dokumen tetap utuh. Validasi juga berjalan setelah unggah bertahap dan pada koreksi KIP/memo Drive. Upload client langsung ke bucket berkas-pmb diblokir dengan restrictive policy; fallback Storage melewati endpoint server. Dokumen lama tetap bisa dibaca. Pemeriksaan ini bukan antivirus dan tidak menyatakan semua malware dapat dideteksi.
- F07: baseline-browser-mapping, browserslist dan postcss-selector-parser diperbarui melalui lockfile. npm audit lengkap maupun produksi: 0 vulnerability pada pemeriksaan terakhir. sharp dijadikan dependensi eksplisit dengan versi tetap.
- F08: pembacaan stream body diberi batas ukuran dan 15 detik; Google Drive diberi timeout 25 detik dan larangan redirect. Status email aktivasi NIM dapat diklaim ulang setelah 5 menit bila proses terputus; WA NIM dapat dicoba ulang petugas setelah cooldown. Klaim yang belum tercatat terkirim tetap bisa berisiko mengirim ulang bila provider menerima pesan tepat sebelum server terputus; tidak mengklaim exactly-once lintas-provider.
- F09: galat eksternal dipisahkan dari pesan publik dengan kode insiden. Log PMB_SECURITY mencatat penolakan sesi/MFA/kuota tanpa sandi/token; PMB_CSP hanya mencatat directive dan hostname/kategori sumber. Galat domain PostgreSQL P0001 tetap dapat ditampilkan untuk tindakan koreksi. Pengiriman alert eksternal belum dikonfigurasi; log harus dihubungkan ke mekanisme alert operasional milik kampus/Vercel.
- Hak EXECUTE client pada fungsi trigger dicabut; RPC publik untuk simulasi yang diperlukan tetap tersedia.

## Pemakaian MFA dan pencegahan lockout

1. Petugas masuk seperti biasa, lalu buka Akun → Siapkan autentikator.
2. Pindai QR dengan Google/Microsoft Authenticator atau aplikasi TOTP lain. Simpan cadangan/kunci penyiapan secara pribadi; jangan kirim ke chat atau log.
3. Masukkan kode pertama. Kewajiban MFA baru dicatat setelah verifikasi berhasil.
4. Pada login berikutnya, sandi dan kode autentikator diperlukan. Calon tidak diwajibkan MFA dalam perubahan ini.
5. Setup yang belum diverifikasi atau kode salah tidak mengaktifkan kewajiban baru dan tidak menonaktifkan akun.

Sampai pemilik akun menyelesaikan langkah 1–3, akun lama masih berada pada masa transisi. Ini keputusan eksplisit untuk menghindari admin terkunci, bukan klaim bahwa MFA seluruh petugas sudah aktif.

## Pemulihan oleh pemilik proyek (bukan fitur client)

- Utamakan restore cadangan aplikasi autentikator/kunci pribadi. Jangan memberikan kode pemulihan kepada orang lain.
- Jika hilang, verifikasi identitas petugas melalui prosedur kampus. Pemilik proyek Supabase dapat menghapus faktor pada halaman Auth pengguna.
- Sesudah faktor dihapus, kewajiban MFA sengaja tetap aktif. Pemilik proyek yang berwenang, melalui SQL Editor, dapat menghapus hanya baris `pmb_private.keamanan_petugas` untuk UUID pengguna yang identitasnya sudah diverifikasi. Jangan mengubah peran/aktif, jangan membuka seluruh policy, dan jangan menghapus tabel.
- Catat siapa/alasan/waktu pemulihan di tiket internal, cabut sesi pengguna lewat fasilitas Auth, lalu minta pengguna login dan enroll ulang. Reset sandi saja tidak menghapus kewajiban MFA.
- SDK tidak membuat recovery code otomatis dalam implementasi TOTP ini. Jangan menyatakan ada recovery code yang belum dibuat. Rekrut admin cadangan melalui prosedur resmi kampus agar pemilik tunggal tidak menjadi satu titik kegagalan.

## Pengujian

- check-security-hardening.mjs (PGlite): admin/operator sebelum enrollment tetap masuk; sesudah verified AAL1 ditolak/AAL2 diterima; penghapusan faktor tidak membypass kewajiban; nonaktif ditolak; kuota unggah dan tantangan; signup biasa tanpa metadata wajib ditolak; replay tantangan ditolak; signup admin sah tetap bekerja; insert Storage client ditolak.
- check-security-api.cjs: token/profil/MFA, POST/PUT/DELETE upload nonaktif, stream/body limit, PDF biasa diterima, PDF OpenAction ditolak, gambar valid direencode, gambar rusak ditolak.
- check-access-v2.mjs, check-wa-otp-quota.mjs, check-koreksi-jalur.mjs, check-registrasi-s1.mjs dan check-memo-drive.cjs: lulus pada pengujian regresi.
- scripts/check-security-ui.cjs — Browser otomatis fixture di 390 dan 1440 piksel: Calon/Admin/Operator login dan redirect, profil aktif/nonaktif, challenge MFA, kode salah, QR setup, serta verifikasi kode sukses. Fixture tidak membuat akun produksi, tidak mengirim email/WA nyata dan tidak enroll faktor pemilik akun.
- Pemilik admin produksi diperiksa melalui helper database dalam transaksi rollback: akses sebelum enrollment tetap tersedia. Tidak ada sandi/faktor akun nyata yang diubah.
- Build produksi dan typecheck dijalankan. Header CSP dan akses anonim diuji lagi setelah deploy.

## Operasional yang belum ditutup otomatis

1. Pemilik/petugas perlu enroll MFA di perangkat pribadinya.
2. Proteksi sandi bocor native Supabase membutuhkan Pro; keputusan upgrade ada pada pemilik.
3. CSP nonce/hash ketat masih Report-Only untuk kompatibilitas script statis.
4. Scanner antivirus penuh, alert operasional eksternal, audit seluruh ACL Drive, retensi/orphan cleanup terjadwal, serta latihan restore backup memerlukan layanan/kebijakan operasional yang belum tersedia dalam repo. Tidak ada klaim pengujian nyata untuk hal-hal tersebut.
