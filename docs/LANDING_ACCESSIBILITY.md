# Pemeriksaan aksesibilitas landing page — Tahap 18

Lingkup: halaman publik, bukan portal admin/operator/calon. Perubahan belum diterbitkan.

## Perubahan
- Skip link menuju `main#konten-utama` yang dapat menerima fokus.
- Menu ponsel: fokus masuk ke navigasi; Tab berputar di header/menu; Escape menutup dan mengembalikan fokus; latar inert dan scroll dikunci selama menu terbuka. Perubahan ukuran desktop menutup menu.
- Finder: label eksplisit, bantuan terhubung, kesalahan per isian setelah blur/submit, `aria-invalid` dan `aria-describedby`, fokus ke isian pertama yang belum terisi. Submit tetap aktif.
- Ring fokus dua lapis, target navigasi/footer minimal 44px, isian minimal 48px dengan font 16px, dan dukungan forced-colors.
- Ringkasan hasil kalkulator diumumkan melalui status singkat tanpa membacakan ulang seluruh tabel.
- Token teks aksen/status diperbaiki berdasarkan penghitungan kontras. Palet dasar tetap dipertahankan.

## Hasil yang sudah diperiksa
- `npm run build`: berhasil, termasuk TypeScript.
- `node scripts/check-landing-contrast.cjs`: 150 pemeriksaan, 0 kegagalan. Meliputi lima tema terang dan varian gelap UTDI yang saat ini tersedia. Ini tes pasangan token, bukan audit seluruh piksel halaman.
- Browser: Tab pertama menuju skip link; Enter memindahkan fokus ke konten utama.
- Finder kosong: tiga isian invalid dan fokus ke kondisi pendaftar. Setelah diisi: invalid hilang dan hasil tampil.
- Viewport 360px: fokus menu terkurung, latar inert; Escape mengembalikan fokus ke Menu dan memulihkan latar.
- ArrowRight pada tab prodi memilih S2; Enter membuka FAQ.

## Batas verifikasi
- Belum menjalankan Lighthouse/axe atau NVDA/VoiceOver; belum ada klaim skor atau kepatuhan WCAG penuh.
- Kalkulator dengan tarif aktif belum diuji karena konfigurasi terbit tidak tersedia pada pratinjau lokal.
- Konten paket yang bergantung pada data aktif perlu diaudit kembali saat tersedia.
- Peta pihak ketiga mengikuti aksesibilitas Google Maps; tautan petunjuk arah tetap tersedia sebagai alternatif.
- Uji reduced-motion langsung, zoom 200–400%, dan seluruh kombinasi tema pada perangkat nyata masih diperlukan dalam pemeriksaan akhir.
