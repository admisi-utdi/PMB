# Catatan rilis tertunda

## 26 Desember 2026 — Orbit Dot dan koreksi alur petugas

- Perubahan dikumpulkan pada PR #26. Orbit Dot dipakai saat proses simpan/kirim; skeleton dipakai saat pemeriksaan akses.
- Vercel Hobby menolak build dengan kode `api-deployments-free-per-day`: lebih dari 100 deployment dalam 24 jam. Menghapus deployment lama tidak mengembalikan jatah harian.
- Jangan gabungkan PR sebelum build pratinjau kembali berhasil. Setelah batas pulih, jalankan ulang deployment PR, periksa, gabungkan ke `main`, lalu pastikan deployment Production berhasil.
- Untuk perubahan berikutnya, kirim satu commit per kumpulan perubahan agar pratinjau Vercel tidak terpicu untuk setiap berkas.

