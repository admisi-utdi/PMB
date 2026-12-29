# NISN pada Tahap 3

- NISN wajib berupa 10 angka untuk S1 RPL maupun Non-RPL sebelum data Tahap 3 disimpan. S2 tidak menampilkan NISN dan tidak memerlukan NISN atau kode pengganti untuk simpan/aktivasi. Angka nol di depan tetap dipertahankan.
- NISN dari Tahap 2, termasuk data KIP, diisikan otomatis. Calon dapat mencari nomor melalui https://nisn.data.kemendikdasmen.go.id/.
- Centang **Tidak punya NISN** mengalokasikan kode **internal PMB**, mulai `9999990001`. Kode ini bukan NISN resmi kementerian.
- Enam angka pertama adalah `999999`; empat angka terakhir merupakan urutan global `0001`–`9999`, tanpa pengulangan. Kode yang sudah teralokasi tidak dipakai ulang, sehingga urutan dapat memiliki jeda.
- Alokasi hanya untuk pendaftaran diterima milik akun Calon aktif. Pemanggilan berulang untuk pendaftaran sama mengembalikan kode sama. Pendaftaran berbeda memakai kode berbeda.
- Alokasi belum mengubah data NISN calon. Penyimpanan Tahap 3 memvalidasi kepemilikan kode dan menyimpan NISN beserta penanda `nisn_pengganti` secara transaksional. Kegagalan validasi keluarga atau berkas membatalkan perubahan data.
- Nomor pada data KIP diselaraskan saat penyimpanan. Detail pendaftaran menampilkan penanda **Kode pengganti NISN (internal PMB)** agar dapat dibedakan dari NISN resmi.
- Calon dapat menghapus centang dan memasukkan NISN resmi ketika sudah tersedia. Reservasi kode internal sebelumnya tetap disimpan.
- Aktivasi baru memerlukan NISN dan data Tahap 3 tersimpan. NIM yang sudah aktif sebelumnya tidak dibatalkan oleh migrasi ini.

Migrasi: `20261229003647_nisn_wajib_tahap3_dan_kode_pengganti.sql`.

Uji database: `scripts/check-nisn-tahap3.mjs`. Uji tampilan serta alur simpan dengan data simulasi: `scripts/check-nisn-tahap3-ui.cjs` (lebar 390 dan 1440 piksel).

Penyesuaian jenjang: `20261229004440_nisn_hanya_s1_rpl_dan_non_rpl.sql`. Uji jenjang dan nama PDF: `scripts/check-nisn-jenjang-ui.cjs`.
