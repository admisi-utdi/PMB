# WhatsApp Cloud API PMB UTDI

## Sakelar pengiriman

Admin dapat membuka **Pengaturan PMB → WhatsApp otomatis**. Nilai awal setelah migrasi `20261230113014_sakelar_whatsapp_pmb.sql` adalah **OFF**. Perubahan berlaku untuk semua jalur dan tahun akademik tanpa deploy ulang.

- **OFF** menghentikan OTP dan pemberitahuan NIM lewat Meta, termasuk kirim ulang. Kode email dan proses pembuatan NIM serta PDF tetap berjalan. Tautan Chat Admisi dan grup KIP tetap tersedia.
- **ON** meminta konfirmasi karena Meta dapat mengenakan biaya. Setiap kanal tetap membutuhkan konfigurasi server di bawah. Pengiriman NIM lama memerlukan tindakan eksplisit dari petugas.
- Server memeriksa status dan revisi sakelar sebelum menghubungi Meta. Jika status belum dapat dibaca, pesan WA dilewati. Pesan yang sudah diterima Meta tidak bisa dibatalkan dengan sakelar ini.

Jalankan `node scripts/check-sakelar-whatsapp.cjs` untuk menguji hak akses, OTP, NIM, dan pemblokiran kirim ulang memakai PGlite dan simulasi tanpa koneksi ke Meta.

## Status dan konfigurasi

Pengirim server `src/lib/server/whatsapp-cloud.ts` sudah memakai endpoint Meta `POST https://graph.facebook.com/v21.0/1271520226041255/messages`, Bearer token, dan nomor tujuan internasional tanpa awalan `+` pada payload. Modul hanya dapat dipanggil dari server; token tidak boleh memakai awalan variabel `NEXT_PUBLIC_`.

Di Vercel → Project PMB → Settings → Environments → Production, isi `PMB_WA_ACCESS_TOKEN` sebagai **Secret**. Nama lain ada di `.env.example`. Simpan token hanya di pengaturan server, jangan di Git, chat, atau kode sumber. Setelah mengubah variabel, terbitkan ulang deployment.

Templat aktivasi yang benar adalah `pendaftaran_pmb_26` (bahasa Indonesia), menggantikan nama lama. Body mempunyai lima parameter berurutan: kode OTP delapan angka, `akun PMB UTDI`, `10 menit`, `6281575521046`, dan `6281575521046`. Tombol URL `index: 0` memakai kode OTP yang sama. Masa berlaku OTP Supabase telah disetel menjadi 600 detik di produksi pada 26 Desember 2026. Nama serta struktur templat pemberitahuan diterima dan NIM terbit dibahas kemudian.

## Diagnosis status pengiriman

Respons HTTP 200 dengan `messages[0].id` (`wamid`) berarti Meta menerima permintaan, belum berarti pesan sampai. Status akhir datang terpisah melalui webhook `messages`. Endpoint PMB `/api/webhook/whatsapp` menerima verifikasi GET dari Meta dan POST status setelah memeriksa tanda tangan `X-Hub-Signature-256`. Hanya ID pesan, status, empat angka terakhir penerima, dan kode/rincian galat yang dicatat ke log server; kode OTP dan token tidak dicatat.

Sebelum menghubungkan callback, pasang dua rahasia **Production** di Vercel: `PMB_WA_WEBHOOK_VERIFY_TOKEN` (string acak yang dibuat sendiri) dan `PMB_WA_APP_SECRET` (App Secret dari Meta for Developers → App settings → Basic). Terbitkan ulang deployment. Di Meta for Developers → aplikasi PMB → WhatsApp → Configuration/Webhooks, isi Callback URL `https://pmb-xi.vercel.app/api/webhook/whatsapp` dan Verify Token dengan nilai `PMB_WA_WEBHOOK_VERIFY_TOKEN` yang sama, lalu aktifkan langganan field `messages`. Jika aplikasi Meta sudah mempunyai callback, periksa penggunaannya dahulu karena menggantinya dapat menghentikan integrasi lain.

Setelah uji yang diizinkan, buka Vercel → Project PMB → Logs dan cari `PMB_WA_STATUS` beserta `wamid` dari respons pengiriman. `status: delivered` atau `read` menunjukkan pesan sampai; `status: failed` memuat `errors[].code` dan `errors[].error_data.details` untuk diagnosis. Webhook yang belum aktif pada saat pengiriman tidak dapat menjelaskan status pesan lama secara pasti.

## Alur saat pengiriman aktif

1. Aktivasi akun: saat `PMB_WA_SIGNUP_ENABLED=true`, route server `/api/akun/daftar` meminta satu kode OTP melalui `auth.admin.generateLink({type:'signup'})`, mengirim kode yang sama lewat SMTP UTDI dan WhatsApp Meta, lalu calon memasukkannya di `/verifikasi-akun`. Ini tidak memakai Send Email Hook, sehingga email Supabase lain seperti reset sandi tetap berjalan seperti semula. Jika salah satu kanal gagal, hasilnya ditampilkan kepada calon dan kanal yang berhasil tetap dapat dipakai. Kirim ulang dari halaman verifikasi saat ini tetap melalui **email** Supabase.
2. Diterima: WhatsApp hanya memberitahu keputusan, tanpa OTP. Surat PDF dan rincian tagihan dibuka dari akun PMB.
3. NIM terbit: WhatsApp hanya memberitahu NIM sudah tersedia, tanpa OTP. Bukti PDF diunduh setelah calon masuk akun.

Sebelum aktif: terapkan migrasi `20261226010000_kuota_otp_pmb.sql`, simpan token Meta serta Phone Number ID di variabel server Vercel, pastikan SMTP UTDI aktif di Vercel, lalu set `PMB_WA_SIGNUP_ENABLED=true` dan terbitkan ulang. Uji dahulu ke satu akun dan nomor uji yang disetujui. Kuota server membatasi total 100 permintaan per hari, 15 per IP per jam, dan 3 per email/WA per hari. Batas tersebut perlu ditinjau terhadap volume pendaftaran nyata sebelum periode sibuk. Jangan mencatat OTP atau token di log. Endpoint Graph API v21.0 perlu dinaikkan sebelum akhir dukungan versinya.
