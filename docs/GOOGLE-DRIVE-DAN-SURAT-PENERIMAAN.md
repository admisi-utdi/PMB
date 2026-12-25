# Google Drive privat dan surat penerimaan PMB

## Status implementasi

- Migrasi berkas, surat penerimaan, nomor TA/semester, dan dokumen NIM (`20261225190000`–`20261225190400`) sudah diterapkan di proyek Supabase PMB. Berkas lama di Supabase Storage tetap dapat diunduh.
- Formulir memakai Drive untuk **berkas baru** setelah `NEXT_PUBLIC_DRIVE_UPLOAD_ENABLED=true` dan seluruh kredensial server tersedia. Sebelum itu, formulir tetap memakai Supabase Storage.
- Ketika operator/admin menetapkan status **diterima**, tagihan terbit melalui fungsi database yang sudah ada. Aplikasi lalu membuat PDF di Drive dan mengirim email HTML. Jika langkah PDF/email gagal, keputusan diterima dan tagihan tetap tersimpan; petugas dapat memakai tombol **Proses surat dan email penerimaan** untuk mengulang.
- Calon yang sudah diterima dapat mengunduh PDF dari akun. Unduhan melewati server PMB dan pemeriksaan hak akses, bukan tautan Drive publik.
- Penerimaan yang terjadi *sebelum* migrasi tidak otomatis dikirimi surat lama.
- Nomor baru memakai `YYNNNNN`: TA 2027/2028 mulai `2700001`; urutan berikutnya berlaku bersama untuk seluruh jalur dalam TA itu, termasuk semester ganjil dan genap. Enam nomor lama berbasis UUID tidak diubah. Reguler S1 hanya dapat diajukan pada semester ganjil; S2 dan paket yang diaktifkan admin dapat dibuka pada semester genap.
- Folder calon berada di bawah folder induk Drive dengan nama `NO_DAFTAR - NAMA_LENGKAP`. Berkas persyaratan bernama `NO_DAFTAR - NAMA_SYARAT.ext`. Berkas diunggah sementara terlebih dahulu, lalu dipindahkan setelah transaksi pendaftaran berhasil dan nomor terbit. Jika pemindahan tertunda, proses surat penerimaan akan mencoba lagi.
- Surat penerimaan memakai nama `NO_DAFTAR - Surat Pemberitahuan Diterima.pdf`. Petugas memasukkan NIM secara manual setelah memeriksa data Tahap 3 dan pembayaran di Keuangan UTDI; bukti `NO_DAFTAR - Bukti Registrasi dan NIM.pdf` disimpan di folder yang sama. Calon mengunduhnya dari menu **Bukti NIM**. Sistem tidak otomatis menyatakan tagihan lunas.

## Membuat OAuth Client Google

1. Masuk ke [Google Cloud Console](https://console.cloud.google.com/) dengan akun Google Workspace UTDI. Buat atau pilih proyek untuk PMB.
2. Aktifkan **Google Drive API** di **APIs & Services → Library**.
3. Di **Google Auth Platform**, isi branding dan audience. Pilih **Internal** jika seluruh pengelola memakai akun Workspace UTDI. Tambahkan scope `https://www.googleapis.com/auth/drive` dan `openid email`. Scope Drive diperlukan karena folder tujuan sudah ada sebelum aplikasi dibuat. Jika aplikasi memakai mode External/Testing, tambahkan `admisi@utdi.ac.id` sebagai test user; token mode Testing dapat kedaluwarsa, jadi gunakan konfigurasi produksi yang disetujui admin Workspace.
4. Buat OAuth Client **Web application**. Tambahkan redirect URI persis `http://localhost:8787/callback`. Salin Client ID dan Client Secret ke file lokal `.env.drive.setup.local` di folder `PMB-app`:

   ```dotenv
   GOOGLE_DRIVE_CLIENT_ID=...
   GOOGLE_DRIVE_CLIENT_SECRET=...
   ```

5. Jalankan dari komputer Pak Kuindra:

   ```powershell
   cd 'D:\CLAUDE\SIM PMB\PMB-app'
   node --env-file=.env.drive.setup.local scripts/authorize-google-drive.mjs
   ```

6. Buka URL yang tercetak, masuk sebagai **admisi@utdi.ac.id**, dan setujui akses. Refresh token disimpan di `.env.drive.local`. Jangan kirim Client Secret, refresh token, atau App Password melalui chat.
7. Di Vercel → project PMB → **Settings → Environment Variables**, isi variabel berikut untuk Production:

   | Variabel | Nilai |
   | --- | --- |
   | `GOOGLE_DRIVE_CLIENT_ID` | Dari Google Cloud |
   | `GOOGLE_DRIVE_CLIENT_SECRET` | Dari Google Cloud |
   | `GOOGLE_DRIVE_REFRESH_TOKEN` | Dari `.env.drive.local` |
   | `GOOGLE_DRIVE_FOLDER_ID` | `1ZVEGfs9qH6wr-StN20Sdx5vRpSkhwF5_` |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → service_role/secret key; **server only** |
   | `PMB_SMTP_HOST` | `smtp.gmail.com` |
   | `PMB_SMTP_PORT` | `465` |
   | `PMB_SMTP_USER` | `admisi@utdi.ac.id` |
   | `PMB_SMTP_APP_PASSWORD` | App Password akun admisi yang juga dipakai Supabase SMTP |
   | `NEXT_PUBLIC_SITE_URL` | `https://pmb-xi.vercel.app` |
   | `NEXT_PUBLIC_DRIVE_UPLOAD_ENABLED` | `true` setelah uji integrasi lulus |

8. Deploy ulang setelah mengisi variabel. Uji dengan akun calon dan berkas **uji khusus**: unggah → kirim pendaftaran → periksa nomor dan subfolder → unduh berkas sebagai calon/petugas → putuskan diterima di akun petugas → pastikan PDF dapat diunduh dan email masuk → isi data Tahap 3 → tetapkan NIM uji secara manual → unduh bukti PDF. Periksa bahwa tautan Drive tidak bisa diakses publik.

Folder Drive tetap privat dan **tidak perlu** dibagikan ke “Siapa saja yang memiliki link”. Akun `admisi@utdi.ac.id` adalah pemilik folder sekaligus pemberi izin OAuth. Pengguna web hanya menerima berkas lewat API PMB setelah sesi dan kepemilikan data diperiksa.

## Catatan operasional

- File dibatasi 6 MB sesuai aturan unggah yang sudah berlaku. File di atas 3 MB dikirim bertahap dalam potongan 1 MB agar tidak melewati batas permintaan Vercel 4,5 MB. Selama unggah, nama sementara memakai ID akun dan jenis berkas; setelah pendaftaran tersimpan, file dipindah dan dinamai menurut nomor pendaftaran dan nama syarat. Nama asli tetap dicatat di database.
- Berkas Drive baru tidak disalin lagi ke Supabase Storage. Baris metadata di database hanya menyimpan ID file dan lokasi logis.
- Surat otomatis berisi keputusan, program studi, nomor pendaftaran, nominal dan batas tagihan pertama. Surat tidak memuat tanda tangan pejabat; bila dibutuhkan surat dengan nomor resmi/tanda tangan, template dan otorisasinya perlu ditetapkan kampus.
- Sebelum aktivasi, pastikan kuota dan kebijakan Drive/Workspace kampus mengizinkan akses API dan penyimpanan dokumen pendaftar.

Rujukan teknis: [OAuth server dan refresh token](https://developers.google.com/identity/protocols/oauth2/web-server), [unggah Drive](https://developers.google.com/workspace/drive/api/guides/manage-uploads), [batas permintaan Vercel](https://vercel.com/docs/functions/limitations), [App Password Google](https://support.google.com/mail/answer/185833).
