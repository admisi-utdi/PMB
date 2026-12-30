# Email akun PMB UTDI

## Pengiriman dan tampilan

Aplikasi menggunakan `src/lib/server/email-layout.ts` untuk menyusun versi HTML dan teks biasa. Kepala dan kaki email sama untuk verifikasi akun, konfirmasi pendaftaran, penerimaan, permintaan perbaikan berkas, aktivasi NIM, dan pemulihan sandi oleh Admin. Tiga contoh email RPL di `email-rpl.ts` masih nonaktif. Tidak ada pengiriman yang berasal dari templat RPL.

Saat `/api/akun/daftar` menyediakan pendaftaran melalui server, kode verifikasi akun dikirim melalui SMTP aplikasi. Pendaftaran lewat `auth.signUp` dan kirim ulang kode dari `/verifikasi-akun` menggunakan Supabase Auth. Formulir `/lupa-kata-sandi` juga menggunakan Supabase Auth. Supabase menyimpan salinan HTML tersendiri. Deploy aplikasi saja tidak memperbarui salinan tersebut.

## Sinkronisasi templat Supabase Auth

1. Jalankan `node scripts/check-gaya-email.cjs --sinkronkan-templat` setelah mengubah bingkai, verifikasi, atau pemulihan sandi. Perintah ini hanya menulis berkas lokal dan menggunakan SMTP simulasi.
2. Periksa hasilnya dengan `node scripts/check-gaya-email.cjs`. Untuk melihat pratinjau tanpa mengirim email, gunakan `node scripts/check-gaya-email.cjs --contoh ../contoh-email-pmb.html`.
3. Buka [Email Templates](https://supabase.com/dashboard/project/_/auth/templates) pada proyek PMB yang dituju. Pastikan alamat **Site URL** mengarah ke portal PMB yang benar, dan tujuan `/atur-ulang-sandi` diizinkan dalam pengaturan pengalihan.
4. Salin subjek dan isi HTML berikut ke templat yang sesuai, lalu simpan. Pertahankan variabel templat Supabase.

| Templat | Subjek | Sumber HTML |
|---|---|---|
| Confirm sign up | Kode verifikasi akun PMB UTDI | `emails/konfirmasi-akun.html` |
| Reset password | Atur ulang kata sandi — PMB UTDI | `emails/pemulihan-sandi.html` |

`{{ .Token }}` menampilkan kode verifikasi. `{{ .ConfirmationURL }}` merupakan tautan pemulihan yang diterbitkan Supabase. `{{ .SiteURL }}` menjadi alamat dasar untuk logo dan halaman verifikasi. Berkas `supabase/email/konfirmasi-akun.html` adalah salinan untuk integrasi lama. [Dokumentasi templat Supabase Auth](https://supabase.com/docs/guides/auth/auth-email-templates) menjelaskan variabel tersebut.

Aktifkan konfirmasi email. Sesuaikan masa berlaku OTP Supabase dengan petunjuk aplikasi, yaitu 10 menit, dan gunakan 8 digit. Formulir `/verifikasi-akun` menggunakan OTP secara bawaan jika `NEXT_PUBLIC_EMAIL_OTP_ENABLED` tidak diatur ke `false`. Saat pengiriman uji diizinkan, periksa pembuatan akun, pengiriman ulang kode, dan pemulihan sandi pada akun uji.

## Pengiriman SMTP

Pengiriman aplikasi menggunakan `PMB_SMTP_HOST`, `PMB_SMTP_PORT`, `PMB_SMTP_USER`, dan `PMB_SMTP_APP_PASSWORD` di lingkungan server. Atur `NEXT_PUBLIC_SITE_URL` ke alamat portal PMB.

Untuk email yang dikirim Supabase Auth, buka **Authentication → Emails → SMTP Settings**, aktifkan *Enable custom SMTP*, dan gunakan pengirim `PMB UTDI` dengan alamat `admisi@utdi.ac.id`. Ikuti konfigurasi layanan email kampus. Konfigurasi Google Workspace sebelumnya memakai `smtp.gmail.com`, port `465`, dan App Password. Jangan menyimpan kredensial SMTP di repositori atau pesan chat.

WhatsApp mengikuti sakelar terpisah. Pilihan negara pada `/buat-akun` berasal dari `public.kode_negara_whatsapp`. Admin mengubah daftar pada `/admin/kode-negara`. Nomor tersimpan lengkap sebagai `+<kode negara><nomor nasional>` dalam `public.pengguna.whatsapp`.
