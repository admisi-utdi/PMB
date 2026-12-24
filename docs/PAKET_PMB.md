# Gelombang, paket biaya, dan tagihan PMB

## Pengaturan admin

1. Buka **Pengaturan PMB → Jalur & Paket** pada versi **rancangan**.
2. Atur gelombang dalam waktu WIB, termasuk potongan IPI Reguler. Contoh: Gelombang Khusus 40%, Gelombang 1 30%, Gelombang 2 20%, Gelombang 3 10%. Hanya satu gelombang aktif pada saat yang sama. Admin mengisi tanggal mulai dan selesai masing-masing gelombang. Tarif khusus gelombang boleh diisi sebagian; kolom kosong memakai tarif dasar prodi. Jika IPI diubah untuk gelombang, potongan dihitung dari IPI gelombang tersebut.
3. Periksa paket awal RPL seluruh enam prodi serta Karyawan IF/SI. Ubah nilai sesuai keputusan resmi sebelum diterbitkan.
4. Tambahkan paket kerja sama per mitra/prodi. Isi IPI sekali bayar dan tarif berkala per bulan, semester, atau tahun. IPI pada paket ini tidak dicicil.
5. Untuk KIP, tombol **Siapkan 3 paket** membuat rancangan nonaktif: menunggu hasil (belum ada tagihan kuliah), tidak lolos (tarif cadangan IPI Rp1.000.000 sekali dan Rp500.000/bulan), dan lolos (semua komponen Rp0). Periksa biaya, aktifkan ketiganya, lalu terbitkan. Hanya paket menunggu hasil yang dapat dipilih saat calon mendaftar; operator menetapkan hasilnya kemudian. Tarif cadangan dapat diubah admin pada rancangan.
6. Reguler terlihat dalam daftar **Jalur & Paket**, tetapi sumber tarifnya tetap matriks **Biaya prodi**. Tombol **Edit biaya** membuka matriks tersebut. Tinjau keseluruhan versi, lalu terbitkan. Versi terbit tidak diubah langsung; buat rancangan baru untuk koreksi berikutnya. Pendaftar lama tetap memegang rincian tarif saat mendaftar.

## Alur calon dan operator

- Calon melihat rincian biaya dan gelombang aktif sebelum mengirim formulir. Biaya pendaftaran ditagihkan tujuh hari sejak formulir dikirim jika paket mensyaratkannya. IPI paket dapat diatur ditagih saat daftar; paket yang menunggu hasil tidak boleh menagih IPI lebih awal.
- Potongan IPI gelombang berlaku untuk Reguler S1 dan tersimpan pada rincian saat formulir dikirim. Pilihan **Ikuti gelombang** pada baris prodi memakai persentase tersebut. Jika prodi diatur khusus (persen atau rupiah), aturan prodi menggantikannya. Potongan berdasarkan seleksi/alumni merupakan pilihan lain; satu potongan dipilih, tanpa penjumlahan.
- RPL menunggu penetapan jumlah SKS Anvullen oleh operator. Perkiraan awal menampilkan tarif per SKS tanpa mengarang total. Setelah asesmen dan penerimaan, sistem membuat tagihan kuliah pertama dengan IPI (jika ada), Kemahasiswaan, Anvullen, dan biaya berkala pertama.
- Pada paket bersyarat seperti KIP, operator memilih hasil lolos atau tidak lolos. Tagihan kuliah mengikuti paket hasil. Lolos KIP tidak menghasilkan tagihan kuliah. Riwayat hasil disimpan.
- Operator dapat menerbitkan tagihan berkala berikutnya mendekati jatuh tempo. Setiap tagihan menyimpan komponen, nominal, pembayar, dan nomor unik PMB.

## Serah terima ke Keuangan

Halaman **Operator → Tagihan Keuangan** menyediakan salinan JSON atau CSV untuk sistem Keuangan kampus dan kolom nomor referensi Keuangan. Setelah referensi tercatat, nominal, rincian, dan jatuh tempo dikunci. Integrasi API dan sinkronisasi status pembayaran baru dapat dikerjakan setelah spesifikasi serta akses API kampus tersedia. Pembayaran dan pengembalian dana dikelola Keuangan.

Angka yang ada pada paket awal mengikuti keputusan yang disampaikan: RPL biaya daftar Rp350.000, Kemahasiswaan Rp1.000.000, Anvullen Rp25.000/SKS internal atau Rp50.000/SKS eksternal, SPP Rp1.200.000/bulan; Karyawan IF/SI Non-RPL biaya daftar Rp100.000, Kemahasiswaan Rp1.000.000, kuliah Rp1.200.000/bulan. Paket kerja sama belum diberi angka otomatis. Template KIP tidak aktif sebelum ditinjau admin.

