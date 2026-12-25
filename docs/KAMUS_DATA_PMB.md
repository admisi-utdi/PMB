# Kamus data PMB

Nama tabel fisik di Supabase tetap berbahasa Inggris agar migrasi, fungsi SQL, dan kode aplikasi yang sudah berjalan tidak putus. Istilah yang terlihat oleh admin dan calon mahasiswa menggunakan bahasa Indonesia.

| Tabel Supabase | Istilah kerja |
| --- | --- |
| `config_versions` | Versi konfigurasi PMB |
| `programs` | Program studi |
| `pathways` | Dasar seleksi |
| `regular_matrix_options` | Ketersediaan opsi S1 Reguler |
| `pmb_matrix_extra_options` | Ketersediaan skema masuk, pembiayaan, kelas, dan kanal |
| `regular_matrix_tariffs` | Tarif S1 Reguler per prodi, cara kuliah, dan cara bayar |
| `pmb_rpl_tariffs` | Tarif RPL |
| `pmb_flat_tariffs` | Tarif S2 dan kelas Karyawan |
| `offers` | Penawaran pendaftaran per kombinasi jalur |
| `offer_fee_components` | Komponen biaya penawaran |
| `applications` | Pendaftaran calon mahasiswa |
| `invoices` | Tagihan |
| `payment_events` | Riwayat status pembayaran |

Istilah utama pada tarif: `ipi_total_idr` = IPI/SPA total, `spp_fixed_idr` = SPP tetap, `spp_variable_per_sks_idr` = SPP variabel per SKS, `first_installment_idr` = tagihan kuliah pertama, dan `first_semester_total_idr` = proyeksi total semester pertama. Kolom `config_versions.ipi_installments` berisi urutan persentase angsuran IPI dan semester setiap angsuran. Kolom `regular_matrix_tariffs.first_bill_components` menentukan bagian IPI dan SPP mana yang masuk tagihan kuliah pertama pada tiap baris tarif.

Perubahan nama tabel fisik memerlukan migrasi menyeluruh pada fungsi SQL, kebijakan akses, aplikasi, serta integrasi lain. Jika kelak dibutuhkan nama Indonesia untuk analisis langsung di Supabase, buat lapisan tampilan atau laporan dengan hak akses yang dibatasi.
