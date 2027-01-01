# Alur kerja RPL PMB UTDI

## Alur pemeriksaan dan serah terima

1. Calon mendaftar pada jalur RPL dan melunasi biaya pendaftaran.
2. Admin dapat mengoreksi jalur pendaftaran di Ringkasan PMB. Setelah pembayaran lunas dan berkas awal terbaca, Admin memilih **Sahkan syarat awal RPL** pada detail pendaftaran PMB. Satu transaksi memindahkan status PMB ke `diperiksa`, membuat atau mengaktifkan pengajuan di Kelola RPL, dan membuka formulir tambahan calon.
3. Calon mengisi biodata tambahan, memilih dasar transfer SKS, perolehan dari pengalaman kerja, atau keduanya, lalu mengunggah berkas RPL.
4. Admin memeriksa setiap berkas dan meminta revisi bila perlu. Pengajuan baru dapat diserahkan setelah semua syarat wajib dinyatakan sesuai.
5. Admin menyerahkan pengajuan ke antrean Pengelola RPL. Pengelola RPL memeriksa ringkasan dan meneruskan ke Kaprodi yang ditugaskan pada prodi tujuan. Kaprodi tidak melihat pengajuan sebelum serah terima ini.
6. Kaprodi menyetarakan mata kuliah dan menerbitkan transkrip sementara versi hasil asesmen.
7. Pengajuan kembali ke Admin untuk pemeriksaan dan penyampaian hasil kepada calon.
8. Calon menyetujui versi hasil dengan waktu serta identitas tercatat, atau mengajukan peninjauan. Peninjauan melalui Admin dan Pengelola RPL sebelum kembali ke Kaprodi.
9. Setelah calon setuju, Admin menetapkan penerimaan, menghitung tagihan registrasi dari paket resmi PMB dan hasil RPL, lalu menerbitkan surat penerimaan melalui layanan surat PMB.
10. Calon melanjutkan pembayaran registrasi dan penerbitan NIM melalui alur PMB yang sudah ada.

Status disimpan pada pengajuan RPL; setiap perpindahan penting dicatat dalam riwayat. Peran Pengelola RPL memiliki ruang kerja dan penugasan tersendiri. Pendaftaran Non-RPL dan KIP tidak menggunakan transisi RPL ini.

Catatan teknis: fungsi penerimaan PMB yang dipakai RPL menerbitkan tagihan saat penerimaan ditetapkan. Karena itu surat diterbitkan segera sesudah penerimaan, sebelum Admin meminta calon melanjutkan registrasi; urutan pembuatan tagihan dan surat di sistem belum terpisah.

Keputusan Pak Kuindra: status pada biodata Tim RPL adalah **status perkawinan**; perguruan tinggi adalah **kampus asal calon**. A1 wajib sesuai kasus (lulusan: ijazah; pindahan: surat pindah; mengundurkan diri: surat pengunduran diri). A2 wajib untuk transfer SKS. Persetujuan hasil memakai tombol yang mencatat aktor, waktu, dan versi. Tarif registrasi berasal dari paket PMB resmi pada prodi dan periode pendaftaran.

## Jalur yang disiapkan

1. Calon membuat pendaftaran PMB jalur RPL melalui alur PMB yang ada. Pengajuan RPL dibuat oleh transisi pemeriksaan Admin di PMB; calon tidak dapat membukanya sebelum itu. Biodata tambahan tersimpan di pengajuan, sedangkan identitas, kontak, prodi, dan periode tetap mengambil data PMB.
2. Admisi memvalidasi tagihan **pendaftaran** yang sudah berstatus lunas. Calon mengunggah A1, A2 bila transfer SKS, dan A3–A16 sesuai aturan Admin. Petugas memeriksa setiap versi berkas. Berkas `perbaiki` harus diganti sebelum asesmen.
3. Admin memasukkan kurikulum resmi dan mata kuliah per prodi. Kurikulum baru dapat diterbitkan bila total SKS mata kuliahnya sama dengan SKS dasar. Admisi memilih kurikulum terbit bagi pengajuan.
4. Pengelola RPL meneruskan pengajuan lengkap kepada Kaprodi yang ditugaskan pada prodi itu. Kaprodi membuat draf, menilai setiap mata kuliah, lalu menerbitkan versi hasil. PDF diturunkan dari data asesmen tersimpan. Admisi menyampaikan versi hasil kepada calon. MFA Kaprodi saat ini bersifat opsional sesuai keputusan uji Pak Kuindra.
5. Calon menyetujui versi yang disampaikan atau meminta peninjauan dengan alasan. Bukti susulan terhubung ke versi hasil yang ditinjau; Admisi meneruskannya ke Kaprodi. Versi lama tidak ditimpa.
6. Setelah persetujuan, Admisi menerbitkan tagihan registrasi PMB melalui hasil asesmen yang disetujui. Sisa SKS dihitung dari SKS dasar dikurangi SKS diakui; harga per SKS harus sama dengan paket resmi dan snapshot ketika hasil disampaikan. Penerimaan serta tagihan memakai fungsi PMB yang sudah ada. Status `lunas` dan `nim_terbit` disinkronkan dari tagihan serta tabel NIM PMB. Penerbitan NIM tetap memakai halaman PMB yang ada.

Sakelar RPL dimulai `aktif=false` pada migrasi dan telah diaktifkan setelah kode produksi berhasil dibangun. Semua tabel privat memakai RLS tanpa akses tabel langsung untuk klien. Pembacaan dan perubahan melalui RPC yang memeriksa pemilik, peran, prodi, tahap, serta MFA Kaprodi. Unggahan disimpan pada bucket privat `berkas-pmb` melalui API setelah pemeriksaan file; unduhan memerlukan otorisasi RPC.

## Berkas implementasi

- `supabase/drafts/rpl_*.sql`: fondasi, akses, pengajuan, berkas, kurikulum, asesmen, tanggapan, dan registrasi.
- `supabase/releases/rpl_workflow_review.sql`: gabungan 14 bagian dalam satu transaksi, dibuat dengan `node scripts/assemble-rpl-release.mjs`, diterapkan ke produksi sebagai migrasi `20270101014934_rpl_workflow_20270101`. Bagian pertama menaikkan batas teknis Anvullen PMB dari 60 ke 400 SKS dengan penjaga yang menolak perubahan bila definisi fungsi biaya PMB bergeser.
- `supabase/releases/rpl_katalog_nol_sks.sql`: perbaikan agar katalog menerima mata kuliah 0 SKS, diterapkan sebagai migrasi `20270101015251_rpl_katalog_nol_sks`.
- `src/app/calon/rpl`, `src/app/admin/rpl-kerja`, `src/app/pengelola-rpl`, `src/app/kaprodi`: halaman per peran.
- `supabase/releases/rpl_alur_pengelola_20270101.sql`: tahap pemeriksaan awal, antrean Pengelola RPL, pembatasan akses Kaprodi sebelum serah terima, dan audit transisi.
- `supabase/releases/rpl_gerbang_pemeriksaan_pmb_20270101.sql`: gerbang atomik dari pemeriksaan PMB ke pengajuan RPL, dengan pembatasan khusus paket RPL.
- `src/app/api/rpl/berkas`, `src/app/api/rpl/transkrip`: unggah/unduh privat dan PDF.
- `scripts/check-rpl-schema.mjs`, `scripts/check-rpl-workflow.mjs`, `scripts/check-rpl-transcript.mjs`: uji terisolasi.

## Status produksi dan pemeriksaan lanjutan

Riwayat migrasi di repo memakai sejumlah versi berbeda dari riwayat proyek Supabase produksi. Jangan jalankan `supabase db push` seluruh repo. Migrasi RPL diterapkan secara terpisah setelah pemeriksaan skema produksi. Kode telah digabungkan ke `main`, build Vercel sukses, dan sakelar RPL bernilai `aktif=true`. Pak Kuindra memilih uji lokal sebelum tayang; tidak ada Supabase branch berbayar.

Admin perlu mengisi kurikulum resmi, skala nilai, dan penugasan Kaprodi melalui `/admin/rpl-kerja` agar alur dapat diteruskan ke asesmen. Uji manual dengan akun calon, Admin, Pengelola RPL, dan Kaprodi masih perlu mencakup transfer, perolehan, kombinasi, revisi berkas, peninjauan, surat penerimaan, tagihan, NIM, dan tampilan HP.

