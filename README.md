# PMB UTDI

Cabang ini memulai perombakan PMB dari Sheet/Apps Script ke Supabase. Tampilan baru menempatkan pilihan prodi, skema masuk, dan biaya **sebelum** pembuatan akun. Pengiriman pendaftaran menghitung ulang biaya di database dan menerbitkan tagihan pendaftaran H+7. Saat staf menerima pendaftar, fungsi database menerbitkan tagihan angsuran pertama H+30.

## Status saat ini

- Kode antarmuka dan migrasi SQL sudah dibuat. `npm run typecheck` dan `npm run build` lulus.
- Tiga migrasi telah dijalankan pada proyek Supabase `rxmbmnpcqvulyivkqtgi` pada 24 Desember 2026: skema PMB, operasi admin, serta katalog enam prodi dan tujuh jalur. Tidak ada penawaran atau tarif aktif.
- `supabase/seed.sql` hanya memuat enam prodi dan tujuh jalur nonpribadi dari Sheet `TES_PMB`. Tarif 2026 tidak dipublikasikan karena gelombangnya sudah berakhir dan aturan cicilan lama berbeda dari keputusan terbaru.
- Form pendaftaran, status, dan tagihan bergantung pada penawaran yang **sudah diterbitkan** dengan komponen biaya lengkap. Belum ada penawaran aktif sehingga pengiriman tidak dibuka. Halaman `/masuk` tetap tersedia untuk akun staf/admin agar konfigurasi awal dapat dikerjakan tanpa tarif aktif.
- Area staf awal tersedia di `/admisi` untuk melihat antrean dan mengubah status. Editor `/admin` dapat membuat draft, menambah skema serta komponen biaya, menyalin versi terbit, dan menerbitkan versi baru. Integrasi API pembayaran kampus/BNI, perubahan katalog prodi/jalur lewat UI, serta perbaikan biodata setelah dikirim masih harus dibangun sebelum dipakai publik.
- Halaman lama `PmbApp.tsx` dan klien Apps Script tetap ada sebagai referensi migrasi, tetapi halaman utama tidak lagi memanggilnya.

## Menjalankan lokal

1. `npm ci`
2. Salin `.env.example` ke `.env.local`, lalu isi URL proyek dan **publishable key** Supabase. Jangan masukkan secret key ke variabel `NEXT_PUBLIC_*` atau repositori.
3. `npm run dev`

## Migrasi database

Migrasi tersimpan di `supabase/migrations/202612240001_init_pmb.sql`; referensi awal di `supabase/seed.sql`. Jalankan dan uji dahulu di proyek Supabase **pengembangan**. Proyek yang ditunjukkan saat pemeriksaan bertanda `main PRODUCTION` dan skema `public` masih kosong. Setelah CLI Supabase login, tautkan proyek yang dipilih dan jalankan migrasi dengan pemeriksaan perubahan sebelum `db push`. Jalankan seed secara terpisah setelah skema berhasil.

`TES_PMB` belum dipastikan sebagai sumber resmi atau salinan uji dari `WEB_PMB`. Arsip gelombang, matriks SPA, dan cicilan lama disiapkan terpisah di `supabase/staging_tes_pmb_2026.sql`; jangan jalankan sebelum sumbernya dikonfirmasi. Data `pendaftar` dan `otp_log` tidak diekspor atau dimigrasikan pada tahap ini. Tentukan sumber dan kebijakan retensi terlebih dahulu. OTP mentah tidak perlu dipindah.

## Aturan harga

Satu baris `offers` adalah satu kombinasi prodi, jalur utama, cara kuliah, kelas Reguler/Karyawan, varian RPL, pembiayaan, cara bayar, versi konfigurasi, dan rentang berlaku. Rincian harga berada di `offer_fee_components`:

- `registration`: biaya yang ditagih saat formulir dikirim; jatuh tempo H+7.
- `first_installment`: angsuran pertama yang ditagih saat diterima; jatuh tempo H+30.
- `later`: komponen setelah angsuran pertama.
- `semester_multiplier`: banyaknya komponen tersebut masuk ke estimasi semester pertama, misalnya 6 untuk cicilan bulanan yang berulang enam kali. Makna komponen perlu ditetapkan sebelum penawaran diterbitkan.

Penawaran tanpa komponen `registration` dan `first_installment` tidak menghasilkan kutipan harga. Nilai `0` berarti biaya Rp0 yang memang disahkan; baris yang tidak ada berarti tarif belum lengkap. Fungsi `quote_pmb_offer` hanya memberi harga untuk penawaran dan gelombang yang sedang berlaku serta versi konfigurasi yang sudah diterbitkan.

## Keputusan sebelum produksi

PRD dan pemetaan Sheet berada di folder kerja induk (`PRD_PMB_UTDI.md` dan `PEMETAAN_SHEET_SUPABASE_PMB.md`). Keputusan terpenting: biaya pendaftaran final, skema Bulanan/Semesteran per prodi, isi estimasi semester pertama, periode baru, aturan KIP/RPL/S2, sumber Sheet resmi, dan kontrak API pembayaran. Pengaturan di atas adalah rancangan awal, belum kebijakan tarif final.
