# Rencana pendaftaran dinamis PMB UTDI

Dokumen kerja. Migrasi basis data dan formulir dinamis diterapkan pada tahap pendaftaran. Pengujian pendaftaran nyata tetap perlu dilakukan dengan akun calon uji.

## Alur calon

1. Masuk dengan akun yang sudah memuat nama, email, dan nomor WhatsApp.
2. Pilih program studi dan lihat simulasi biaya sebelum mengirim pendaftaran.
3. Pilih **Pilihan pendaftaran** yang tersedia untuk prodi dan periode: Reguler, Karyawan, RPL, KIP Kuliah, atau Kerja sama. Detail dasar seleksi, kategori RPL, dan paket biaya hanya tampil jika relevan.
4. Pilih sekolah asal melalui pencarian nama atau NPSN. Tampilkan nama sekolah, NPSN, kabupaten, dan provinsi; sediakan pengisian manual jika belum ditemukan. Untuk RPL atau S2, asal pendidikan tinggi ditangani terpisah.
5. Unggah persyaratan yang ditentukan oleh pilihan pendaftaran. Formulir menampilkan daftar wajib yang berlaku untuk kombinasi tersebut.
6. Tinjau kembali pilihan, rincian biaya, dan dokumen, lalu kirim. Simpan salinan aturan biaya dan persyaratan yang berlaku saat pengiriman.

Status kelulusan dan unggahan rapor universal dihapus dari formulir awal.

## Aturan awal dokumen

| Pilihan | Persyaratan awal |
| --- | --- |
| Reguler Non-RPL dengan seleksi rapor | Rapor semester 4 atau 5; ijazah atau SKL diunggah jika sudah ada. Ijazah menyusul. |
| Kelas Karyawan | Surat keterangan kerja; dokumen lain mengikuti dasar seleksi |
| KIP Kuliah | Bukti desil 1–4; dokumen lain mengikuti jalur dan dasar seleksi |
| RPL | Ijazah terakhir, transkrip, dan dokumen pendukung pengalaman kerja |
| S2 | Ijazah S1, transkrip S1, dan dua rekomendasi dosen S1 |

Semua persyaratan, label, bentuk berkas, dan kewajiban unggah dapat diubah admin. Dokumen tambahan boleh dikaitkan dengan prodi, jalur masuk, dasar seleksi, kelas, paket biaya, dan periode tanpa mengubah kode.

## Referensi sekolah

Sumber awal: [lembar NPSN yang disediakan Pak Kuindra](https://docs.google.com/spreadsheets/d/1Em0AmVA2-KufUvfvxvIW2GFcAmEmj9MvSHnmq69N_nw/edit?gid=690901517#gid=690901517). Impor ke tabel referensi Supabase dengan kolom NPSN, nama sekolah, bentuk, status, alamat, kecamatan, kabupaten, dan provinsi. Pencarian dilakukan di server dengan batas hasil dan indeks nama/NPSN; jangan memuat seluruh daftar ke browser.

## Rencana perubahan basis data

- Tabel referensi sekolah dan proses impor yang dapat diulang berdasarkan NPSN.
- Tabel definisi persyaratan, aturan berlaku, dan pemetaan terhadap pilihan pendaftaran. Admin dapat mengaktifkan, menonaktifkan, mengurutkan, dan mengedit peraturan.
- Berkas pendaftar menyimpan jenis persyaratan, lokasi berkas privat, status pemeriksaan, dan versi aturan.
- Pendaftaran menyimpan pilihan prodi, jalur/paket, sekolah asal, serta salinan biaya dan persyaratan pada saat dikirim.
- Perbarui RPC pengiriman agar memeriksa persyaratan dinamis, bukan kolom `status_kelulusan` dan berkas `rapor` yang sekarang diwajibkan secara tetap.
- Migrasi dilakukan secara bertahap dengan menjaga data pendaftaran lama; perubahan skema ditinjau sebelum penerapan ke proyek produksi.

## Ketentuan dan tindak lanjut

- Calon kelas 12 yang belum memiliki ijazah dapat mengunggah Surat Keterangan Lulus jika sudah tersedia; ijazah menyusul.
- Untuk Karyawan dan KIP, rincian persyaratan tambahan di luar contoh awal ditetapkan admin sebelum dibuka.
