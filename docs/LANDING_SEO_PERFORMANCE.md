# Tahap 19 — SEO dan performa

Status: terbit untuk review di https://pmb-xi.vercel.app pada 24 Desember 2026. Versi 1.0.0, build landing19-r1. SEO dasar terpasang, target JavaScript browser modern maksimal 180 KiB gzip terpenuhi.

## Verifikasi deployment review
- Deployment Vercel `dpl_AEkbT4b3D7CRmGc3Rujg33U19sTv`: READY, alias pmb-xi.vercel.app.
- Build dan pemeriksaan TypeScript Vercel berhasil, 24 route.
- Beranda, /masuk, /admin, /robots.txt, dan /sitemap.xml mengembalikan HTTP 200.
- JavaScript modern build Vercel: **172,9 KiB gzip**, 9 chunk (gzip lokal atas aset produksi). Selisih kecil dengan 172,6 KiB lokal berasal dari hasil build lingkungan produksi.
- Footer menampilkan build landing19-r1. FAQ interaktif berfungsi; tidak ada error/warning konsol pada pemeriksaan browser.
- Tetap noindex untuk review. Tarif menampilkan status belum diumumkan karena belum ada periode terbit yang terlihat oleh pengunjung publik.
- Deployment dilakukan dari folder lokal melalui CLI; tidak melakukan push/commit GitHub dan tidak menjalankan migrasi database.

## Implementasi
- Judul/deskripsi, metadataBase, canonical, Open Graph, Twitter Card, dan gambar berbagi 1200×630.
- EducationalOrganization dan FAQPage yang mengikuti isi halaman. Tidak menambahkan Course/Event/VideoObject tanpa halaman dan data yang sesuai.
- Halaman `/akakom-kini-utdi`, ditautkan dari footer.
- Sitemap hanya berisi halaman publik yang benar-benar ada ketika pengindeksan diaktifkan.
- Portal admin, operator, calon, dan login selalu noindex. Robots bukan mekanisme pembatasan akses.
- Halaman publik menggunakan `LandingPublic`, terpisah dari komponen editor dan pengelolaan pendaftar. Tetap memakai konfigurasi terbit, bukan tarif hardcoded.
- Gambar galeri melalui optimasi Next Image (AVIF/WebP) dengan allowlist sumber resmi, lazy loading dan cache.
- Plus Jakarta Sans memakai varian variable tanpa daftar lima berkas bobot.
- Script pengujian metadata dan batas JavaScript disediakan.
- Konten editorial dikomposisi dari server. Data publik memakai PostgREST tanpa SDK Auth/Realtime; portal login tetap menggunakan SDK lengkap.
- Pratinjau paket publik dipisahkan dari alur pendaftaran. Prefetch tautan landing dimatikan agar portal login tidak diunduh otomatis.

## Pengaturan sebelum publikasi resmi
Gunakan environment build/deploy:

```
SITE_URL=https://domain-pmb-yang-benar
PMB_ALLOW_INDEXING=true
```

Default URL saat ini `https://pmb-xi.vercel.app`; default indexing **nonaktif** karena masih tester. Vercel preview tetap tidak diindeks. Perubahan environment membutuhkan build ulang. Jangan mengaktifkan indexing sebelum domain dan isi final ditetapkan.

Saat indexing nonaktif, semua halaman mewarisi noindex, robots melarang crawl dan sitemap kosong. Saat aktif, sitemap memuat beranda serta halaman AKAKOM; portal tetap noindex dan disallow.

## Hasil pengujian
- `npm run build`: berhasil, 24 route.
- `node scripts/check-landing-seo.cjs`: berhasil (canonical, metadata, OG image, satu H1, schema organisasi + 12 FAQ, noindex portal).
- `node scripts/check-landing-contrast.cjs`: 150 pemeriksaan, nol kegagalan.
- Endpoint lokal robots, sitemap, dan gambar OG: HTTP 200. PNG OG 47.849 byte.
- Browser: judul/canonical/noindex benar; enam foto teroptimasi berhasil dimuat.
- `npm run typecheck`: berhasil.
- `node scripts/check-landing-scholarships.cjs`: berhasil untuk penyaringan paket, gelombang, hasil KIP, prodi, program, dan cara belajar.
- JavaScript modern: **172,6 KiB gzip**, 9 chunk, target **180 KiB lolos**. Audit permintaan browser setelah tab prodi, FAQ, saran jalur, scroll ke kontak, dan menu seluler juga menghasilkan **172,6 KiB**; tidak ada chunk tambahan.
- Polyfill `nomodule` untuk browser lama: **38,7 KiB**, dilaporkan terpisah. Semua tag script termasuk fallback = **211,3 KiB**. Angka awal 294,1 KiB dan pengukuran antara 278,4 KiB sebelumnya menghitung fallback ini juga; jangan membandingkannya langsung dengan angka modern.
- HTML termasuk data/hydration inline: **22,7 KiB gzip**, terpisah dari anggaran berkas JavaScript. CSS, font, dan gambar tidak masuk anggaran ini. Ukuran dihitung memakai gzip lokal atas berkas yang diminta, bukan jumlah byte transfer CDN.
- Browser: saran kelas Karyawan tampil, tab S2 berpindah, FAQ terbuka, menu seluler terbuka dan dapat ditutup dengan Escape. Pada lebar 360 piksel tidak ada overflow horizontal. Tidak ada error/warning konsol pada sesi ini.
- Data publik: endpoint program studi mengembalikan 6 prodi dan konfigurasi terbit mengembalikan 0 baris. Tampilan tanpa periode berhasil ditampilkan; tidak ada mutasi database untuk pengujian ini.

## Mengulang pemeriksaan
1. Jalankan `npm run build`, `npm run typecheck`, lalu `npm run test:landing`.
2. Jalankan preview dengan `npm run start -- --port 3010` dan proxy lokal `node scripts/audit-landing-server.cjs` pada terminal terpisah.
3. Buka `http://localhost:3011` pada tab baru, gunakan interaksi landing dan gulir sampai footer. Jangan navigasi ke portal login dalam sesi pengukuran landing.
4. Jalankan `node scripts/check-landing-budget.cjs --network`. Audit hanya menyimpan path JS di `.next/landing-network-audit.json`, bukan cookie atau data formulir. Mulai ulang proxy untuk sesi audit baru.

## Pekerjaan yang masih diperlukan
- Lighthouse mobile dan LCP/CLS/INP belum diukur. Jangan menganggap ukuran gzip sebagai skor Lighthouse atau jaminan kecepatan di jaringan pengguna.
- Validasi Search Console/Rich Results dan pengujian sitemap pada mode produksi setelah domain ditetapkan.
- Data biaya/gelombang masih diambil di klien; pengujian kalkulator dan pratinjau paket dengan konfigurasi terbit diperlukan sebelum penerimaan pendaftar nyata. Sumber data pengujian saat ini belum memiliki periode terbit yang terlihat oleh klien publik.
- Analytics/consent/atribusi pendaftar belum dipasang dalam tahap ini; ID layanan dan rancangan privasi belum tersedia.
- Tidak memasang CDN atau mengubah konfigurasi server produksi pada tahap lokal ini.
