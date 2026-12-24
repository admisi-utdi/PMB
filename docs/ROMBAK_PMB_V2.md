# PMB UTDI versi 2

## Keputusan

- Memakai landing page dan identitas visual yang ada.
- Mengganti tabel aplikasi PMB dengan nama Indonesia. Akun Supabase Auth adalah layanan autentikasi; akun admin dipertahankan.
- Fokus pendaftaran Reguler. Matriks tahap ini mengatur dasar seleksi dan cara kuliah untuk Reguler. RPL, KIP, kemitraan, dan kelas Karyawan belum dibuka.
- Lima prodi S1: Bisnis Digital, Informatika, Manajemen Ritel, Sistem Informasi, Teknik Komputer.
- IPI/SPA S1 Rp15.000.000, kecuali Manajemen Ritel Rp10.000.000.
- S2 Teknologi Informasi: tanpa IPI dan tarif per SKS; SPP bulanan Rp2.000.000, asumsi 18 bulan, proyeksi Rp36.000.000. Semua nominal dapat diubah admin.

## Halaman

1. Publik: informasi PMB, pilihan prodi dan jalur, simulasi lengkap, daftar, masuk.
2. Admin: Ketersediaan, Biaya per prodi, Jadwal pembayaran, Periode dan informasi publik. Satu tombol Simpan rancangan, Pratinjau, lalu Terbitkan. Pilihan publik langsung membaca konfigurasi terbit, tanpa tombol tambahan yang harus dipahami admin.
3. Operator: daftar pendaftar, pencarian/filter, biodata, rincian biaya, pemeriksaan, diterima/ditolak, tagihan.
4. Calon: biodata, kirim pendaftaran, status dan tagihan.

## Tabel utama

| Tabel | Fungsi |
| --- | --- |
| pengguna | Identitas dan peran admin/operator/calon |
| program_studi | Enam prodi dan jenjangnya |
| konfigurasi_pmb | Periode, informasi publik, rancangan dan versi terbit |
| pengaturan_prodi | Matriks ketersediaan, biaya, jadwal angsuran IPI, dan komponen tagihan pertama per prodi/periode |
| pendaftaran | Biodata dan salinan tarif saat formulir dikirim |
| riwayat_pendaftaran | Perubahan status, petugas dan waktunya |
| tagihan | Nominal, rincian, jatuh tempo dan status pembayaran |

## Aturan biaya

- Biaya daftar terpisah, jatuh tempo 7 hari sejak formulir dikirim.
- Tagihan kuliah pertama terdiri dari komponen yang dicentang admin; jatuh tempo 30 hari setelah diterima.
- Total semester 1 = seluruh angsuran IPI pada semester 1 + SPP tetap + tarif per SKS × paket SKS.
- Tagihan pertama merupakan bagian dari total semester 1; bukan biaya tambahan di luar total tersebut.
- Persentase IPI dapat berbeda pada setiap angsuran, jumlah persentase wajib 100%.
- Rincian dan nominal dihitung server dan diperiksa ulang saat pendaftaran.
- Perubahan konfigurasi setelah terbit tidak mengubah tarif pendaftar yang sudah mengirim formulir.
- S2 menggunakan jadwal bulanan tersendiri, dengan proyeksi semester berdasarkan jumlah bulan yang diatur.

## Urutan penggantian

1. Simpan cadangan kode dan ekspor data lama.
2. Selesaikan dan uji skema serta halaman baru secara lokal.
3. Terapkan penggantian tabel aplikasi dan pertahankan akun autentikasi beserta peran admin.
4. Isi konfigurasi awal, periksa matriks dan hitungan.
5. Tayangkan aplikasi baru, uji pendaftaran hingga tagihan dengan akun uji.

Cadangan kode sebelum perombakan ada di `D:\CLAUDE\SIM PMB\cadangan-sebelum-rombak-v2`. Ini bukan cadangan isi database Supabase.

## Status implementasi dan aktivasi

Skema baru: `supabase/rebuild/001_pmb_indonesia.sql` (jalankan satu kali di proyek lama).
Skema ini membuat tabel baru berdampingan dengan tabel lama dan menyalin peran admin dari `profiles`. Akun Auth dipertahankan. Belum menghapus tabel lama agar aplikasi yang masih tayang tidak terputus.

Setelah skema berhasil: tayangkan kode baru, buat rancangan, lengkapi biaya daftar dan periode, pratinjau, lalu terbitkan. Sesudah pemeriksaan produksi dan pencadangan data, bersihkan tabel aplikasi lama sebagai tahap akhir perombakan. Jangan menghapus schema auth/storage milik Supabase.

Pengujian: `node scripts/check-v2.mjs`, `npm run typecheck`, dan `npm run build`.

Batas tahap ini: status tagihan tercatat; pembayaran otomatis BNI belum terhubung. Tagihan angsuran lanjutan belum diterbitkan otomatis; jadwal persentase dan semester sudah dipakai untuk simulasi. Akun operator perlu penetapan peran oleh pengelola database. Biaya daftar sengaja kosong sampai ditetapkan admin. SPP S1 awal Rp2 juta, tarif/SKS Rp200 ribu, paket 18 SKS merupakan nilai awal yang wajib ditinjau admin.

## Penyempurnaan UI dan biaya

Jalankan `supabase/rebuild/003_penyempurnaan_biaya.sql` satu kali, sebelum menayangkan komponen baru. Pembaruan bersifat tambahan; data konfigurasi dan pendaftaran yang ada tetap disimpan.

- Setelah simpan, form terkunci dan berwarna abu-abu. Klik Edit untuk membuka kembali.
- Koreksi versi terbit membuat salinan revisi untuk ditinjau lalu diterbitkan ulang. Snapshot biaya pendaftar sebelumnya tidak berubah. Kelompok periode tetap sama agar revisi tidak memungkinkan pendaftaran ganda.
- Nominal input memakai titik ribuan; nilai database tetap numerik.
- Potongan IPI per prodi dapat berupa persen atau nominal. Potongan berlaku untuk semua pendaftar baru dalam versi/prodi itu dan dihitung sebelum pembagian angsuran. Keterangan potongan wajib diisi. S2 tidak memiliki potongan IPI.
- Rincian tagihan pertama terlihat langsung, terpisah dari total semester pertama. Semua estimasi angsuran IPI, termasuk semester berikutnya, ikut tersimpan saat pendaftaran. Pembulatan sisa rupiah ditempatkan pada angsuran terakhir agar jumlahnya tepat.
- Skema khusus hanya dikelola admin dan ditetapkan per pendaftar dengan pratinjau, konfirmasi, dan alasan. Paket bulanan menggantikan IPI/SPP/SKS, mempertahankan biaya daftar. Jumlah bulan wajib ditinjau admin. Perubahan templat tidak mengubah skema pendaftar yang sudah ditetapkan.
- Tagihan pertama belum bayar dapat disesuaikan ketika skema khusus ditetapkan, dengan jatuh tempo yang sama. Status diproses/lunas memblokir perubahan. Riwayat menyimpan biaya sebelum dan sesudah. Tagihan bulanan lanjutan masih estimasi, belum dibuat otomatis.
- Isi halaman publik yang sudah tersimpan tetap dipakai; form pengelolaannya ditunda sesuai arahan. Tab Periode hanya menampilkan nama, tanggal buka, dan tanggal tutup.

Pengujian tambahan: `node scripts/check-v2-refinement.mjs`.

## Pemisahan portal dan pengelolaan akses

Pembaruan berikutnya: jalankan `supabase/rebuild/004_pengguna_hak_akses.sql` satu kali sebelum deploy kode portal. Data tarif dan pendaftaran tetap dipertahankan. Seluruh akun yang ada mendapat `aktif = true` sehingga akses sebelumnya tidak terputus.

- `/`: informasi publik dan simulasi; tidak menampilkan formulir pribadi atau daftar pendaftaran.
- `/admin`: Pengaturan PMB, `/admin/pengguna` untuk Pengguna & Hak Akses, `/admin/akun`, Keluar. Tidak ada menu Informasi atau Operator.
- `/operator`: Pendaftaran masuk, `/operator/pemeriksaan` (dikirim/diperiksa), `/operator/status` (diterima/ditolak), `/operator/akun`, Keluar.
- `/calon`: Pendaftaran saya, `/calon/biaya`, `/calon/tagihan`, `/calon/status`, `/calon/akun`, Keluar.
- Layout portal memeriksa akun, peran yang sesuai, dan status aktif. Login mengarahkan akun ke ruangnya. URL `/admisi` dialihkan ke `/operator`.
- Hak akses data tetap ditegakkan RLS dan fungsi database. Halaman yang tidak sesuai peran menampilkan penolakan serta tautan kembali ke portal akun tersebut. Admin tetap memiliki kewenangan database untuk kebutuhan administrasi, tetapi ruang kerja operator di UI khusus akun operator.
- Admin mencari akun yang telah terdaftar melalui nama/email, memilih peran serta aktif/nonaktif, mengisi alasan, meninjau perubahan, lalu mengonfirmasi. Email petugas harus sudah terkonfirmasi. Tidak ada pembuatan sandi oleh admin atau pengiriman undangan otomatis.
- Peran/status akun admin sendiri dikunci. Perubahan dicatat dalam `riwayat_akses_pengguna`; perubahan bersamaan diperiksa agar tidak menimpa data yang sudah berubah.
- Status nonaktif adalah pembatasan akses aplikasi PMB, bukan penghapusan akun Supabase Auth. Token login yang masih berlaku tidak dapat melewati pemeriksaan database untuk data privat dan operasi PMB. Informasi publik tetap dapat dibaca semua pengunjung.

Pengujian: `node scripts/check-access-v2.mjs` dan `npm run build` lulus. Perlu pemeriksaan halaman produksi setelah SQL diterapkan dan kode ditayangkan.
