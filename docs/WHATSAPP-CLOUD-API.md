# WhatsApp Cloud API PMB UTDI

## Status dan konfigurasi

Pengirim server `src/lib/server/whatsapp-cloud.ts` sudah memakai endpoint Meta `POST https://graph.facebook.com/v21.0/1271520226041255/messages`, Bearer token, dan nomor tujuan internasional tanpa awalan `+` pada payload. Modul hanya dapat dipanggil dari server; token tidak boleh memakai awalan variabel `NEXT_PUBLIC_`.

Di Vercel → Project PMB → Settings → Environments → Production, isi `PMB_WA_ACCESS_TOKEN` sebagai **Secret**. Nama lain ada di `.env.example`. Simpan token hanya di pengaturan server, jangan di Git, chat, atau kode sumber. Setelah mengubah variabel, terbitkan ulang deployment.

Templat aktivasi yang benar adalah `pendaftaran_pmb_26` (bahasa Indonesia), menggantikan nama lama. Isi body mempunyai dua variabel berurutan: `{{1}}` = kode OTP delapan angka yang dibuat Supabase Auth, `{{2}}` = `pendaftaran PMB UTDI`. Nomor bantuan `62 815-7552-1046` adalah teks tetap dalam templat, bukan nomor pengirim API. Masa berlaku OTP Supabase telah disetel menjadi 600 detik di produksi pada 26 Desember 2026, sesuai pernyataan 10 menit dalam templat. Struktur tombol templat Meta belum dikonfirmasi. Nama serta struktur templat pemberitahuan diterima dan NIM terbit dibahas kemudian.

## Alur yang disepakati

1. Aktivasi akun: saat `PMB_WA_SIGNUP_ENABLED=true`, route server `/api/akun/daftar` meminta satu kode OTP melalui `auth.admin.generateLink({type:'signup'})`, mengirim kode yang sama lewat SMTP UTDI dan WhatsApp Meta, lalu calon memasukkannya di `/verifikasi-akun`. Ini tidak memakai Send Email Hook, sehingga email Supabase lain seperti reset sandi tetap berjalan seperti semula. Jika salah satu kanal gagal, hasilnya ditampilkan kepada calon dan kanal yang berhasil tetap dapat dipakai. Kirim ulang dari halaman verifikasi saat ini tetap melalui **email** Supabase.
2. Diterima: WhatsApp hanya memberitahu keputusan, tanpa OTP. Surat PDF dan rincian tagihan dibuka dari akun PMB.
3. NIM terbit: WhatsApp hanya memberitahu NIM sudah tersedia, tanpa OTP. Bukti PDF diunduh setelah calon masuk akun.

Sebelum aktif: terapkan migrasi `20261226010000_kuota_otp_pmb.sql`, simpan token Meta serta Phone Number ID di variabel server Vercel, pastikan SMTP UTDI aktif di Vercel, lalu set `PMB_WA_SIGNUP_ENABLED=true` dan terbitkan ulang. Uji dahulu ke satu akun dan nomor uji yang disetujui. Kuota server membatasi total 100 permintaan per hari, 15 per IP per jam, dan 3 per email/WA per hari. Batas tersebut perlu ditinjau terhadap volume pendaftaran nyata sebelum periode sibuk. Jangan mencatat OTP atau token di log. Endpoint Graph API v21.0 perlu dinaikkan sebelum akhir dukungan versinya.
