# Telegram Notification Center PMB

## Hasil audit dan sumber angka

Pembuatan akun dapat melalui API akun atau Supabase Auth. Keduanya menghasilkan profil di public.pengguna. Pemicu bekerja pada INSERT profil calon. Login dan verifikasi ulang tidak membuat pekerjaan baru. Pengguna yang mendaftar sebagai calon lalu ditugaskan menjadi petugas bisa memicu pesan saat profil awalnya dibuat. Sekolah dan domisili belum tersedia pada formulir akun.

TA akun mengikuti konfigurasi terakhir yang sudah terbit saat akun dibuat. Akumulasi akun menghitung profil calon yang masuk cakupan tersebut. Akun yang mendahului riwayat periode terbit tidak dipaksakan masuk ke TA tertentu. TA pendaftaran, registrasi, dan NIM mengikuti konfigurasi pendaftaran.

Sumber pelunasan adalah tagihan awal aktif, penerimaan dan hasil pembiayaan. Kondisi mengikuti registrasiTerverifikasi di src/lib/pembayaran-pmb.ts, termasuk angsuran pertama IPI dan KIP ditanggung. Riwayat verifikasi menyuplai nominal konfirmasi. Jika riwayat manual tidak tersedia, nominal tagihan lunas dikurangi kredit pengalihan. KIP yang sah dengan tanggungan penuh ditampilkan Rp0. Satu notifikasi registrasi per pendaftaran.

Rekap memakai Asia/Jakarta, sejak tengah malam hingga waktu snapshot. NIM aktif memakai waktu aktivasi, status berlaku, dan pengecualian pengunduran diri/penolakan seperti dashboard. Target tahunan berasal dari pmb_private.target_pmb. Rekap membagi pengajuan aktif pada tahap pemeriksaan, serah terima, asesmen dan pengisian/tanggapan calon menurut status di Kelola RPL. Tahap sebelum masuk Kelola RPL dan tahap setelah persetujuan yang sudah masuk penagihan/NIM tidak ditampilkan sebagai antrean asesmen.

## Konfigurasi dan aktivasi

1. Terapkan migrasi `20270103090000_telegram_notification_center.sql`. Sakelar database awalnya mati.
2. Siapkan channel privat yang anggotanya berwenang dan bot dengan izin mengirim pesan. ID tujuan harus sama pada konfigurasi server dan pengaturan Admin. Username publik aktif menyebabkan pengiriman ditolak.
3. Atur TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID dan TELEGRAM_NOTIFICATION_ENABLED pada environment server. Gunakan nilai true hanya sesudah bot dan channel siap. Setelan ini tidak memakai prefix NEXT_PUBLIC. URL tombol menggunakan NEXT_PUBLIC_SITE_URL yang sudah dipakai PMB.
4. Buka Pengaturan PMB → Notifikasi Telegram. Simpan pilihan jenis pesan, jam WIB, channel, dan sakelar utama. Tes saat integrasi belum siap hanya menghasilkan simulasi di halaman. Jika token, ID channel, dan sakelar environment sudah siap, tombol tes mengirim data dummy ke channel privat yang disimpan meskipun sakelar utama database masih mati. Aktifkan sakelar utama database setelah pengujian channel privat berhasil. Keanggotaan channel diperiksa oleh pengelola Telegram.
5. Saat migrasi ke server kampus, arahkan URL pekerja PMB di Vault ke host baru. Penjadwal pg_cron berjalan di Supabase per menit dan memakai endpoint privat /api/internal/telegram pada host pekerja Drive. Token pengenal pekerja berasal dari Vault; token Telegram hanya ada di server aplikasi. Bila cron tidak berjalan pada menit snapshot, tidak ada rekonstruksi antrean RPL historis untuk menit yang terlewat.

## Antrean dan penanganan gangguan

Setiap event memiliki kunci unik dan snapshot data. Pemicu mengisolasi galat notifikasi dari transaksi bisnis. Pekerja mengklaim satu baris secara atomik, memeriksa izin channel, lalu mengirim melalui sendMessage atau sendPhoto. Respons sukses mencatat ID pesan. Rate limit mengikuti retry_after. Kegagalan sebelum pengiriman dicoba ulang secara terbatas. Timeout atau proses terputus setelah klaim ditandai tidak_pasti dan perlu dicocokkan dengan channel sebelum tindakan manual. Status pengiriman terdapat di public.antrean_telegram_pmb dan terbatas untuk akses backend. Tidak ada email, token, atau isi respons Telegram dalam catatan galat antrean.

## Verifikasi lokal

Jalankan `node scripts/check-telegram-pmb.mjs` untuk menguji migrasi di PGlite dengan tabel simulasi, pengiriman berbasis fetch tiruan dan rendering PNG asli. Tetapkan TELEGRAM_DUMMY_PNG ke path lokal bila ingin menyimpan gambar hasil uji. Jalankan `npm run build` untuk memeriksa kompilasi aplikasi. Pengujian tidak memerlukan token asli.
