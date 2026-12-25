# Referensi wilayah PMB

Data wilayah diimpor pada 25 Desember 2026 ke `wilayah_provinsi`, `wilayah_kabupaten_kota`, `wilayah_kecamatan`, dan `wilayah_desa_kelurahan`.

`wilayah.id` menyatakan data API-nya bersumber dari [cahyadsn/wilayah](https://github.com/cahyadsn/wilayah). Impor awal memakai satu dump SQL dari repositori sumber tersebut, kemudian mengubahnya menjadi empat tingkat. Cara ini menghindari ribuan permintaan API per kecamatan. Berkas yang diimpor memiliki SHA-256 `c4c3396d9380d4edee072af1d9dff83573b574d7cd00a6562cf82e200e954031`. Versi dan alamat sumber juga dicatat pada tabel `sumber_wilayah_indonesia`.

| Tingkat | Baris aktif |
|---|---:|
| Provinsi | 38 |
| Kabupaten/kota | 514 |
| Kecamatan | 7.285 |
| Desa/kelurahan/desa adat | 83.762 |

Di tingkat terakhir terdapat 75.252 desa, 8.496 kelurahan, dan 14 desa adat. Relasi induk seluruh baris valid. Contoh `34.02.12.2002` terbaca sebagai Desa Banguntapan, Kecamatan Banguntapan, Kabupaten Bantul, Daerah Istimewa Yogyakarta. Peran `anon` dapat membaca wilayah aktif; perubahan data tetap tertutup bagi calon.

Skrip [siapkan-impor-wilayah.mjs](../scripts/siapkan-impor-wilayah.mjs) mengunduh dan memvalidasi sumber, lalu menyiapkan berkas impor di `.qa/impor-wilayah`. Berkas itu tidak ikut Git atau deploy. Impor berikutnya harus membandingkan versi/hash dan perubahan kode wilayah sebelum mengganti data aktif. Sumber `wilayah.id` menyebut tanggal API 4 Juli 2025, sedangkan dump repositori dapat berubah setelah itu; hash mencatat tepatnya berkas yang dipakai PMB.

Formulir calon Tahap 2 (alamat tinggal) dan Tahap 3 (alamat ayah/ibu) memakai pilihan provinsi → kabupaten/kota → kecamatan → desa/kelurahan. Perubahan induk mengosongkan pilihan di bawahnya. Nama wilayah disimpan pada kolom alamat yang sudah ada; kode wilayah menjadi identitas pilihan pada antarmuka. Nama sekolah tetap pada Tahap 2.
