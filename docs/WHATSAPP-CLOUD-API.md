# WhatsApp Cloud API PMB UTDI

## Status dan konfigurasi

Pengirim server `src/lib/server/whatsapp-cloud.ts` sudah memakai endpoint Meta `POST https://graph.facebook.com/v21.0/1271520226041255/messages`, Bearer token, dan nomor tujuan internasional tanpa awalan `+` pada payload. Modul hanya dapat dipanggil dari server; token tidak boleh memakai awalan variabel `NEXT_PUBLIC_`.

Di Vercel → Project PMB → Settings → Environments → Production, isi `PMB_WA_ACCESS_TOKEN` sebagai **Secret**. Nama lain ada di `.env.example`. Simpan token hanya di pengaturan server, jangan di Git, chat, atau kode sumber. Setelah mengubah variabel, terbitkan ulang deployment.

Belum ada pengiriman otomatis atau percobaan pesan berbayar. Templat `otp_pendafatran_pmb_26` berbahasa Indonesia sudah disebutkan, tetapi struktur variabel dan tombol templat belum diterima. Nama serta struktur templat pemberitahuan diterima dan NIM terbit juga masih ditunggu. Jangan mengaktifkan pengiriman sampai semua parameter cocok dengan templat yang berstatus approved di Meta.

## Alur yang disepakati

1. Aktivasi akun: OTP dikirim melalui email; WhatsApp menjadi kanal OTP tambahan setelah format templat dan pengikatan kode Supabase Auth ditetapkan. Jangan membuat kode lain yang secara diam-diam mengonfirmasi email yang belum diverifikasi.
2. Diterima: WhatsApp hanya memberitahu keputusan, tanpa OTP. Surat PDF dan rincian tagihan dibuka dari akun PMB.
3. NIM terbit: WhatsApp hanya memberitahu NIM sudah tersedia, tanpa OTP. Bukti PDF diunduh setelah calon masuk akun.

Sebelum aktif, uji pesan ke nomor uji yang disetujui, batasi pengiriman ulang, catat ID pesan serta kegagalan, dan pastikan perubahan status pendaftaran tidak dibatalkan saat pengiriman WhatsApp gagal. Endpoint Graph API v21.0 perlu dinaikkan sebelum akhir dukungan versinya.
