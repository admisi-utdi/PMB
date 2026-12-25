# Integrasi OTP WhatsApp PMB

Endpoint yang disiapkan: `GET /api/otp/whatsapp` untuk status kanal dan `POST /api/otp/whatsapp` untuk permintaan OTP. Saat ini `GET` menyatakan `tersedia: false`, sedangkan `POST` mengembalikan HTTP 503. Antarmuka akun tetap memakai konfirmasi email.

Sebelum kanal diaktifkan, diperlukan spesifikasi API WhatsApp kampus: URL, autentikasi layanan, format permintaan, batas dan biaya pengiriman, respons, serta mekanisme verifikasi kode. Tentukan pula apakah OTP dipakai untuk verifikasi nomor, masuk akun, atau sebagai pengganti konfirmasi email. Ketiganya berbeda dalam Supabase Auth.

Implementasi berikutnya harus mengikat nomor WhatsApp ke akun yang benar, menyimpan kode hanya dalam bentuk hash bila kode dikelola PMB, memberi masa berlaku dan batas percobaan, membatasi permintaan per nomor/IP/akun, serta mencatat pengiriman tanpa menyimpan kode asli. Kredensial API hanya boleh berada di server. Jangan menganggap pengiriman pesan sebagai bukti bahwa nomor sudah terverifikasi.
