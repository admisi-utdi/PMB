# Alur calon dan pemeriksaan Admisi

1. Calon mengaktifkan akun, lalu mengirim pendaftaran. Beranda calon menunjukkan tahap yang sedang berlangsung.
2. Selama status `dikirim` atau `diperiksa`, calon hanya melihat perkiraan biaya. Tabel `tagihan` dibatasi RLS sehingga calon belum dapat membaca tagihan resmi.
3. Admin/operator dapat mengoreksi prodi, dasar seleksi, cara kuliah, atau paket yang sesuai jalur sebelum keputusan penerimaan. Koreksi wajib disertai alasan dan dicatat dalam `koreksi_pilihan_pmb` serta `riwayat_pendaftaran`. Potongan khusus tetap diputuskan melalui menu Keputusan potongan.
4. Setelah status `diterima`, tagihan resmi terlihat. Tenggat biaya daftar/IPI yang belum dibayar diperpanjang sekurangnya tujuh hari sejak keputusan. Keuangan mengonfirmasi pembayaran; admin/operator mencatat verifikasi manual sesuai konfirmasi tersebut.
5. Petugas menerbitkan NIM dan menyimpan PDF di Drive. Calon melihat bahwa NIM terbit, tetapi nomor dan PDF baru terbuka setelah data registrasi dilengkapi dan tombol Aktivasi NIM ditekan. Waktu aktivasi terlihat pada menu Penerbitan NIM petugas.

## Yang menunggu

- Templat WhatsApp `info_nim_mahasiswa_baru` berbahasa Indonesia telah disetujui Meta menurut konfirmasi Admisi. Setelah PDF NIM tersimpan di Drive, sistem mengirim enam parameter: nama, tahun akademik, nomor pendaftaran, NIM, prodi, dan email. NIM tetap tersembunyi di aplikasi sampai data registrasi lengkap dan diaktivasi. Status permintaan ke Meta dicatat; jika gagal, petugas dapat mengulang dari halaman NIM.
- Bagian saran awal pada landing page dicatat untuk ditinjau pada pekerjaan berikutnya.

## Pemeriksaan lokal

Jalankan `npm run typecheck`, `npm run build`, dan `node scripts/check-alur-calon.mjs` sebelum merilis kode serta migrasi terkait.

## Tampilan proses petugas

Menu petugas disederhanakan menjadi Ringkasan proses, Calon baru, Pembayaran, dan NIM. Ringkasan proses menampilkan tahap, prodi, status pembayaran awal, dan status NIM untuk 500 pendaftaran terbaru. Halaman pemeriksaan serta keputusan potongan tetap bisa dibuka dari rincian pendaftar. Pengesahan pembayaran manual oleh admin/operator wajib memuat referensi, nama konfirmator Keuangan, tanggal, dan alasan yang tersimpan dalam audit.
