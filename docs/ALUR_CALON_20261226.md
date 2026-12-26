# Alur calon dan pemeriksaan Admisi

1. Calon mengaktifkan akun, lalu mengirim pendaftaran. Beranda calon menunjukkan tahap yang sedang berlangsung.
2. Selama status `dikirim` atau `diperiksa`, calon hanya melihat perkiraan biaya. Tabel `tagihan` dibatasi RLS sehingga calon belum dapat membaca tagihan resmi.
3. Admin/operator dapat mengoreksi prodi, dasar seleksi, cara kuliah, atau paket yang sesuai jalur sebelum keputusan penerimaan. Koreksi wajib disertai alasan dan dicatat dalam `koreksi_pilihan_pmb` serta `riwayat_pendaftaran`. Potongan khusus tetap diputuskan melalui menu Keputusan potongan.
4. Setelah status `diterima`, tagihan resmi terlihat. Tenggat biaya daftar/IPI yang belum dibayar diperpanjang sekurangnya tujuh hari sejak keputusan. Keuangan mengonfirmasi pembayaran; admin/operator mencatat verifikasi manual sesuai konfirmasi tersebut.
5. Petugas menerbitkan NIM dan menyimpan PDF di Drive. Calon melihat bahwa NIM terbit, tetapi nomor dan PDF baru terbuka setelah data registrasi dilengkapi dan tombol Aktivasi NIM ditekan. Waktu aktivasi terlihat pada menu Penerbitan NIM petugas.

## Yang menunggu

- Templat WhatsApp pemberitahuan NIM belum dibuat/disetujui di Meta. Penerbitan NIM saat ini tidak mengirim WhatsApp; integrasi tersebut baru dapat diaktifkan setelah nama templat, bahasa, dan urutan parameternya tersedia.
- Bagian saran awal pada landing page dicatat untuk ditinjau pada pekerjaan berikutnya.

## Pemeriksaan lokal

Jalankan `npm run typecheck`, `npm run build`, dan `node scripts/check-alur-calon.mjs` sebelum merilis kode serta migrasi terkait.
