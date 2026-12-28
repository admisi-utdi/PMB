# Audit keamanan PMB UTDI — 28 Desember 2026

Baseline kode: b61614f (landing scroll progress). Mode: audit, tanpa perubahan kode aplikasi atau deploy.

## Kesimpulan

Login menggunakan Supabase Auth, bukan pemeriksaan sandi buatan sendiri. PmbLogin memanggil `auth.signInWithPassword`; API memverifikasi bearer token menggunakan `auth.getUser(token)`. Pemeriksaan agregat auth.users menemukan 1 akun, 1 format bcrypt, 0 sandi kosong, dan 0 format lain. Tidak ada sandi atau nilai hash diambil atau ditulis ke laporan. Supabase mendokumentasikan hashing dan salt bcrypt. Ini membuktikan format penyimpanan saat audit, bukan sertifikasi bahwa seluruh sistem aman.

Belum layak disebut bebas celah. Prioritasnya konsistensi penonaktifan akun di unggahan dan MFA untuk petugas, kemudian penguatan pembuatan akun, CSP, pembatasan unggahan, dan dependensi.

OWASP menerbitkan Top 10, bukan satu daftar universal “16 celah”. Laporan ini membagi audit menjadi 16 area, mengacu pada Top 10:2025 dan Cheat Sheet/ASVS. Status “kontrol ditemukan” berarti bukti terbatas pada pemeriksaan ini, bukan lulus seluruh persyaratan ASVS.

## Cakupan dan batas audit

- Inventaris/pencarian statis 197 file TS/TSX, sekitar 9.685 baris; penelaahan mendalam pada jalur autentikasi, 16 file route API, helper server, CMS, dan fungsi/policy database terkait. Tidak mengklaim setiap baris semua aset/vendor telah diaudit manual.
- Pemeriksaan metadata fungsi publik live, RLS/policy, hak schema private, index unik, bucket, dan konfigurasi Auth yang dapat dibaca.
- Permintaan HTTP ringan ke versi produksi tanpa kredensial, pemeriksaan header, npm audit, serta tes lokal terisolasi. Tidak melakukan brute-force, pengiriman email/WA percobaan, malware upload, load test, atau pengubahan akun nyata.
- Tidak tersedia sesi nyata calon/operator untuk pengujian silang penuh antar dua pemilik data; pengujian role lokal dan guard database bukan pengganti pengujian tersebut.
- Setting Auth terperinci (minimum sandi server, CAPTCHA provider, rate limit login/OTP, JWT lifetime, refresh rotation, session timeout, secure password change/reauthentication), ACL Drive aktual, backup/PITR/restore, firewall, log Vercel lengkap, dan proteksi branch belum terverifikasi.
- Satu percobaan SQL guard dibungkus transaksi dan rollback. Tidak ada pengaturan produksi, data pengguna, jadwal, maupun hak akses yang diubah.

## Matriks 16 area

| No | Area | Hasil dan bukti | Tindak lanjut |
|---|---|---|---|
| 1 | Login/autentikasi | Kontrol ditemukan: Supabase Auth; email confirmation aktif. Belum ada MFA terverifikasi (0 faktor). Tidak ditemukan enforcement AAL2 di aplikasi. | Wajibkan MFA petugas dan enforcement server/RLS, bukan hanya layar login. |
| 2 | Penyimpanan sandi | Format bcrypt terkonfirmasi secara agregat. UI signup/reset menerapkan minimal 8 karakter dan kombinasi karakter. | Verifikasi aturan server Auth; aktifkan breached-password protection, pertimbangkan passphrase lebih panjang. |
| 3 | Signup, OTP, reset akun | OTP dari Supabase; kuota endpoint signup dan tantangan sekali pakai ada. Validasi trigger tergantung metadata `sumber_akun`. Signup Auth publik aktif. | Pastikan semua pintu pembuatan akun memenuhi validasi dan proteksi abuse yang sama, termasuk jalur admin yang sah. Verifikasi reauthentication dan pencabutan sesi saat reset. |
| 4 | Sesi dan penonaktifan | API memanggil getUser, helper petugas mengecek aktif. Kontrol aktif pada upload tidak konsisten. Browser memakai createBrowserClient; token tersedia ke kode JS sesuai arsitektur SDK. | Perbaiki seluruh jalur unggahan, evaluasi TTL/idle timeout, Secure/SameSite, revokasi; jangan menganggap cookie HttpOnly sudah dipakai. |
| 5 | Otorisasi, IDOR, eskalasi hak | RLS aktif pada 46 tabel publik. Policy dokumen/data mengikat pemilik atau petugas aktif; schema private tidak dapat digunakan anon/authenticated. | Uji dua calon dan operator nyata di staging, serta matriks setiap RPC. |
| 6 | Injection SQL/perintah/path | API memakai Supabase parameter/filter; fungsi yang ditelaah menggunakan parameter, search_path definer dikunci. Tidak ditemukan penggunaan shell/exec aplikasi pada jalur server yang diperiksa. | Pertahankan allowlist identifier dan parameterisasi; hasil pencarian bukan bukti seluruh input aman. |
| 7 | XSS, HTML, CMS | React escaping; structured JSON-LD mengganti karakter `<`. Raw HTML bootstrap berasal dari konfigurasi. CSP produksi tidak ada. | Terapkan CSP bertahap (Report-Only lalu enforce), termasuk script inline, image, frame peta, koneksi Supabase. |
| 8 | CSRF/CORS/origin | API sensitif menggunakan Authorization bearer eksplisit, bukan cookie sebagai otorisasi API. Signup dan hapus calon memeriksa Origin. | Pertahankan model bearer dan larangan CORS wildcard berkredensial; evaluasi ulang bila auth API dialihkan ke cookie. |
| 9 | Unggah/unduh berkas | PDF/JPG/PNG, pemeriksaan signature, batas 6 MiB (memo 2 MiB), unduhan lewat pemeriksaan akses. Belum ada kuota per akun/total dan scanning/CDR. | Batasi sesi/byte/berkas per akun dan waktu; lengkapi pemeriksaan akun aktif, cleanup orphan, scanning/CDR sesuai risiko. |
| 10 | SSRF/integrasi keluar | Google Drive/Meta memakai domain tetap; URL resumable diperiksa HTTPS dan hostname. URL CMS dipakai browser dengan pemeriksaan skema. | Audit redirect/timeout; jangan menambahkan fetch server URL CMS tanpa allowlist. |
| 11 | Security configuration/TLS | HSTS produksi, nosniff, DENY frame, Referrer-Policy, Permissions-Policy ditemukan. CSP belum ada. | Tambah CSP; audit konfigurasi produksi/Auth secara lengkap. |
| 12 | Rahasia dan data sensitif | .env di-ignore. 56 file JS/map/json bundle klien diperiksa terhadap 1 secret server yang tersedia di env lokal: 0 kecocokan. Bucket berkas-pmb privat. | Scan seluruh secret produksi dan riwayat Git melalui secret scanner. ACL Drive, retensi dan backup perlu diverifikasi. |
| 13 | Supply chain/dependensi | npm audit --omit=dev: 1 moderate, 0 high, 0 critical. baseline-browser-mapping 2.10.40 masuk range advisory. | Update ke versi perbaikan >=2.11.0 lalu build/regresi; jangan npm audit fix --force tanpa tinjauan. |
| 14 | Integritas transaksi/race/business logic | Lock baris dan index unik ditemukan: nomor daftar; pemilik/periode; NIM yang masih berlaku; satu tagihan per siklus. Harga dihitung ulang di server. | Uji konkurensi terisolasi dan seluruh status keuangan; klaim kirim notifikasi memerlukan recovery jika proses putus. |
| 15 | Logging/monitoring/privacy | Ada riwayat perubahan akses, pendaftaran, verifikasi pembayaran. WA webhook log membatasi nomor ke 4 digit terakhir. | Tambah monitoring login gagal, perubahan MFA/akses, rate limit, error upload; tetapkan retensi dan redaksi log. Hindari raw error ke klien. |
| 16 | Resource abuse, exception, pemulihan | Kuota OTP custom ada, sejumlah validasi ukuran ada. Beberapa body dibaca penuh sebelum pemeriksaan ukuran; request Drive tanpa timeout eksplisit. | Streaming body limit/kuota, timeout/backoff, pembatasan biaya integrasi; uji pemulihan dan backup. |

## Temuan yang diprioritaskan

### F01 — Pemeriksaan akun aktif pada unggahan tidak konsisten — Tinggi

Bukti: `src/app/api/berkas/route.ts:14` hanya membaca peran; POST menerima peran calon tanpa memeriksa aktif. `src/app/api/berkas/sesi/route.ts:19` mengecek aktif untuk admin, tetapi cabang calon hanya mengecek peran. Pada PUT pemeriksaan aktif hanya berada di cabang target admin. Helper session hanya memvalidasi user/token. Pengguna nonaktif masih dapat memiliki token Auth valid. Pemanggilan adminDb setelah pemeriksaan ini melewati RLS.

Dampak: akun yang dinonaktifkan pada tabel pengguna berpotensi tetap membuat/melanjutkan unggahan dan memakai penyimpanan melalui API tersebut. Unduhan yang memakai RLS memiliki lapisan berbeda dan tidak otomatis ikut bocor. Bukti berasal dari alur kode; tidak dilakukan unggahan nyata sebagai akun nonaktif.

Perbaikan: pemeriksaan peran+aktif terpusat pada semua POST/PUT/DELETE upload; periksa kembali status saat melanjutkan sesi. Tambah regresi akun calon nonaktif dan operator/admin nonaktif.

### F02 — Belum ada MFA terverifikasi/enforcement petugas — Tinggi (kesenjangan kontrol)

Database auth.mfa_factors menunjukkan 0 faktor verified. Kode login dan helper otorisasi tidak mensyaratkan AAL2. Ini bukan bukti pembobolan, tetapi sandi petugas yang diambil alih dapat memberi akses luas ke data PMB.

Perbaikan: enrollment TOTP petugas, alur recovery, lalu enforcement AAL2 pada API dan fungsi/RLS sensitif dengan masa transisi agar admin tidak terkunci.

### F03 — Proteksi signup custom bukan gerbang wajib — Sedang

Public Auth settings: disable_signup=false, mailer_autoconfirm=false. Trigger buat_pengguna_pmb menjalankan validasi data/persetujuan/tantangan hanya bila raw_user_meta_data.sumber_akun='pmb-web'. Metadata ini berasal dari client. UI juga menyediakan fallback auth.signUp. Dengan demikian validasi dan kuota custom /api/akun/daftar tidak dapat dianggap melindungi semua signup. Tidak ada pengujian pembuatan akun baru dalam audit ini; ini inferensi kuat dari kode trigger dan konfigurasi yang terbaca. Rate limit Supabase bawaan tetap mungkin berlaku dan tidak dinilai tidak ada.

Perbaikan: satu kebijakan signup server yang tidak mengandalkan metadata user untuk menentukan pengecualian; jalur admin memakai app_metadata/otorisasi server yang dipercaya. Validasi kontak/persetujuan dan anti-bot perlu konsisten.

### F04 — Perlindungan sandi bocor belum aktif — Sedang

Supabase issue auth_leaked_password_protection terkonfirmasi. Kebijakan panjang sandi server belum diverifikasi; regex UI tidak cukup sebagai pengamanan API Auth langsung. Aktifkan pemeriksaan breached passwords jika paket mendukung dan periksa konfigurasi server. Tidak perlu mengganti algoritma hashing Supabase secara mandiri.

### F05 — CSP belum ada — Sedang (defense in depth)

Header produksi tidak mengirim Content-Security-Policy. Proteksi lain telah ada. Ini tidak membuktikan XSS aktif, tetapi mengurangi lapisan pembatas bila ada injeksi. Terapkan Report-Only dahulu agar script Next, bootstrap tema, font, peta dan koneksi aplikasi tidak rusak.

### F06 — Kuota unggah/scan dokumen belum tersedia — Sedang

Batas per berkas dan magic bytes bukan batas total pemakaian maupun pemindaian isi berbahaya. Endpoint sesi unggah dapat membuat sesi baru tanpa kuota akun/waktu yang ditemukan di kode. Risiko biaya/storage serta dokumen berbahaya bagi petugas tetap ada. Kuota OTP tidak mencakup unggahan.

### F07 — Dependensi dengan advisory — Sedang menurut npm

baseline-browser-mapping 2.10.40; GHSA-w5vr-8v7q-w6rv. Dipakai melalui browserslist/Next, bukan endpoint bisnis yang terlihat menerima parameter tersebut. Eksploitabilitas HTTP langsung belum terbukti. Prioritas patch sesudah kontrol akses; versi perbaikan >=2.11.0.

### F08 — Batas resource dan recovery belum seragam — Sedang

request.text/formData/arrayBuffer pada beberapa endpoint membaca body sebelum penolakan ukuran; batas platform Vercel dapat membantu tetapi bukan pembatasan aplikasi terverifikasi. Helper Drive belum memberi AbortSignal timeout. Klaim email/WA berstatus mengirim memerlukan prosedur retry jika proses terhenti. Tambahkan limit streaming, timeout, kuota dan recovery yang idempoten.

### F09 — Logging keamanan dan pesan galat perlu diperkuat — Rendah–Sedang

Audit perubahan bisnis ada. Belum ditemukan pipeline alert untuk login gagal, pola penyalahgunaan atau perubahan MFA. Sejumlah route mengembalikan e.message dari dependency ke client. Batasi galat publik dengan kode insiden dan detail di log internal yang disanitasi.

## Interpretasi peringatan database

Supabase melaporkan 15 fungsi SECURITY DEFINER callable anon dan 67 callable authenticated, serta 7 tabel RLS tanpa policy. Angka ini bukan jumlah celah terbukti. Fungsi helper publik dan simulasi biaya memang dibutuhkan; sebagian bernilai return trigger dan tidak dapat dipanggil seperti RPC biasa. Mutasi admin yang diperiksa memiliki guard internal. Semua definer publik yang diinventaris memiliki search_path eksplisit. Tabel private/server-only tanpa policy sengaja menolak akses client. Tetap disarankan mencabut EXECUTE yang tidak dibutuhkan pada fungsi trigger dan memelihara daftar RPC yang diizinkan, tanpa mencabut massal dan merusak aplikasi.

## Verifikasi yang dijalankan

1. HTTP produksi: POST tanpa token ke 12 endpoint sensitif semuanya 401/403; webhook tanpa signature 403. Tidak ada pembuatan data/email/WA.
2. Pemeriksaan header produksi: HSTS, X-Frame-Options DENY, nosniff, Referrer/Permissions Policy ada; CSP tidak ada.
3. SQL guard produksi dalam transaksi rollback: identitas authenticated tanpa profil ditolak pada atur_akses_pengguna, proses_pendaftaran, tetapkan_biaya_khusus_calon. Tidak menguji seluruh 67 RPC secara dinamis.
4. `node scripts/check-access-v2.mjs`: lulus. Ini fixture lokal/PGlite baseline, bukan seluruh migrasi produksi.
5. `node scripts/check-wa-otp-quota.mjs`: lulus.
6. `node scripts/check-memo-drive.cjs`: lulus, termasuk auth/admin, nama/folder, retry stabil dan kegagalan Drive.
7. `npm audit --omit=dev --json`: 1 moderate, 0 high/critical; bukan bukti tidak ada kerentanan yang belum dilaporkan.
8. Pemeriksaan kedua: mencocokkan temuan statis dengan policy/ACL live, public settings Auth, index unik, dan helper yang mendelegasikan otorisasi. Tidak menemukan bukti sandi plaintext atau endpoint admin tanpa pemeriksaan peran pada jalur yang ditelaah.

## Urutan pekerjaan perbaikan

1. Tutup celah akun nonaktif pada seluruh jalur unggahan; tambah tes role dan kepemilikan.
2. Tegakkan kebijakan signup konsisten dan kuota unggah.
3. Patch dependensi lalu regresi/build.
4. Terapkan CSP Report-Only, kemudian enforce setelah evaluasi.
5. Siapkan MFA petugas, recovery dan enforcement tanpa lockout.
6. Aktifkan proteksi sandi bocor dan verifikasi setting Auth, sesi, rate limit dan CAPTCHA provider.
7. Timeout/recovery integrasi, redaksi error, alert keamanan dan tata kelola file/backup.

Audit ini tidak mengubah kode bisnis, pengaturan Auth, atau melakukan deploy. Perbaikan belum dikerjakan dalam permintaan audit ini.

## Referensi

- OWASP Top 10:2025: https://owasp.org/projects/top-ten
- Supabase password security/bcrypt: https://supabase.com/docs/guides/auth/password-security
- OWASP Password Storage: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- OWASP CSP: https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html
- Supabase linter SECURITY DEFINER: https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable
- Dependensi: https://github.com/advisories/GHSA-w5vr-8v7q-w6rv
