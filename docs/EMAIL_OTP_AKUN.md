# Email verifikasi akun PMB

Subjek: `Kode verifikasi akun PMB UTDI`

Isi templat **Authentication → Email Templates → Confirm sign up** di Supabase menggunakan `emails/konfirmasi-akun.html`. Templat memakai `{{ .Token }}` sehingga calon menerima kode delapan digit dan mengisinya di `/verifikasi-akun`. Konfirmasi email harus aktif. Jangan memakai templat bawaan yang hanya berisi tautan konfirmasi saat formulir OTP sudah diterbitkan.

SMTP Google Workspace telah dikonfigurasi di Supabase dan pengiriman konfirmasi berhasil pada 25 Desember 2026. Templat HTML kode OTP kini tersimpan. OTP aktif secara bawaan. Set variabel build `NEXT_PUBLIC_EMAIL_OTP_ENABLED=true` untuk mengarahkan akun baru ke formulir `/verifikasi-akun`; verifikasi email tetap bergantung pada penerimaan kode di kotak masuk calon.

Pengaturan produksi: buka **Authentication → Emails → SMTP Settings**, aktifkan *Enable custom SMTP*, isi **Sender email address** `admisi@utdi.ac.id` dan **Sender name** `PMB UTDI`. Isi **Host**, **Port**, **Username**, dan **Password** sesuai spesifikasi layanan email kampus, lalu simpan. Username SMTP dapat berbeda dari alamat pengirim; ikuti ketentuan server UTDI. Kata sandi SMTP hanya dimasukkan di dashboard Supabase, tidak di repositori atau pesan chat. Setelah layanan aktif, edit templat **Confirm sign up** dengan HTML di atas dan uji pengiriman ke akun percobaan.

Email ini dikirim oleh Supabase Auth setelah `signUp`, bukan oleh aplikasi Next.js. Karena itu tampilan HTML harus disimpan pada templat Auth proyek produksi. OTP WhatsApp masih nonaktif sampai API kampus, mekanisme verifikasi nomor, dan pembatasan pengiriman tersedia.

Untuk Google Workspace `admisi@utdi.ac.id`, konfigurasi SMTP yang dapat dicoba ialah `smtp.gmail.com`, port `465`, username alamat email lengkap, dan **App Password** Google sebagai password SMTP. Pembuatan App Password memerlukan verifikasi dua langkah dan mungkin dibatasi kebijakan Google Workspace kampus. Jika Google meminta kode dari ponsel saat aktivasi atau pengiriman awal, pemilik akun menyelesaikan langkah itu langsung di Google. Jangan salin kode maupun App Password ke chat atau repositori.

Pilihan negara WhatsApp di `/buat-akun` berasal dari tabel `public.kode_negara_whatsapp`. Admin mengubah daftar pada `/admin/kode-negara`; nomor disimpan lengkap sebagai `+<kode negara><nomor nasional>` dalam `public.pengguna.whatsapp`.
