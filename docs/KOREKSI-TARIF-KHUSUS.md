# Koreksi biaya khusus setelah diterima

Lokasi: **Proses PMB → Detail calon → Biaya khusus calon → Koreksi biaya khusus**. Hanya Admin aktif; akun Operator/Calon tidak dapat memakai API maupun RPC koreksi.

1. Formulir terisi dari ketetapan biaya khusus saat ini.
2. Koreksi nominal komponen, dasar nominal, cara bayar, dan pilihan 3 bulan di awal sesuai memo.
3. Isi alasan minimal 10 karakter dan unggah memo koreksi PDF maksimal 2 MB.
4. Klik **Pratinjau koreksi tarif**. Tampilkan tagihan lama → baru, selisih, pembayaran tersedia, kredit yang dialihkan, kekurangan dan kelebihan/saldo.
5. Setelah rekonsiliasi dengan Keuangan dan penonaktifan nomor pembayaran lama jika ada, centang konfirmasi dan simpan.

Nominal per semester dibagi enam untuk pembayaran bulanan, dengan pembulatan kumulatif yang sama seperti ketetapan awal. Komponen sekali bayar hanya masuk registrasi pertama. Biaya pendaftaran tidak diubah atau dialihkan dalam koreksi tarif kuliah ini.

Contoh: SPP Rp2.100.000/semester dengan 3 bulan awal menagih Rp1.050.000. Jika dikoreksi menjadi Rp1.800.000/semester, tagihan awal menjadi Rp900.000. Bila Rp1.050.000 sudah dibayar, Rp900.000 menjadi kredit tagihan baru dan Rp150.000 dicatat sebagai saldo untuk keputusan Keuangan. Ini bukan pencatatan refund tunai.

Tagihan kuliah aktif yang sudah diterbitkan dihitung ulang pada periode yang sama. Jika tagihan lanjutan bulan/semester sudah ada, cara bayar dan cakupan tagihan awal dikunci oleh server; nominal komponen tetap boleh dikoreksi. Perubahan siklus pada keadaan tersebut memerlukan penataan jadwal penagihan tersendiri, agar bulan/semester yang sudah berjalan tidak berubah arti. Jika belum ada tagihan lanjutan, cara bayar dan pilihan 1/3 bulan awal dapat dikoreksi.

Koreksi hanya untuk calon berstatus diterima dengan ketetapan individual aktif; tidak berlaku untuk calon mundur/ditolak atau ketetapan yang sudah selesai lulus. Pengaturan ini tidak mengubah fitur Koreksi penerimaan: perubahan data/prodi/jalur tetap memakai alur tersebut dan mempertahankan nominal individual sampai Admin mengoreksi tarif secara khusus.

## Integritas data

- Pratinjau hanya membaca data dan mengunci sementara selama satu permintaan, tanpa menulis tagihan, memo, atau jurnal.
- Penyimpanan memeriksa fingerprint data dan memo, lalu menjalankan satu transaksi database. Pratinjau lama dan permintaan tanpa konfirmasi ditolak.
- Kunci baris pendaftar, memo, tagihan aktif, dan saldo mencegah koreksi ganda berlomba mengalihkan kredit yang sama.
- Tagihan lama dinonaktifkan, bukan dihapus. Transaksi pembayaran asli tetap tersimpan. Tagihan baru menerima kredit pengalihan, dan saldo sisanya tetap tercatat.
- Memo lama dan harga lama/baru diarsipkan privat bersama ID Admin, alasan dan jurnal koreksi. Memo terbaru tetap tersedia pada tombol Unduh memo PDF.
- Memo Drive memakai ID yang sudah dicadangkan dan nama `NO_DAFTAR - MEMO KHUSUS.pdf`. Status sinkronisasi dibersihkan setelah koreksi. Penyelesaian sinkronisasi memeriksa bahwa isi memo masih sama; unggahan versi lama yang berlomba dengan koreksi tidak boleh menandai versi baru sudah tersimpan.
- Surat penerimaan diminta diperbarui melalui antrean. Jika koreksi menimbulkan kekurangan pembayaran, aktivasi NIM direset sampai pembayaran dan proses aktivasi kembali memenuhi syarat; nomor NIM tidak diganti oleh koreksi tarif saja.

## Catat lulus kuliah

Tindakan ini dipindahkan ke **Penagihan lanjutan** dan diberi keterangan bahwa kelulusan berarti lulus kuliah, bukan diterima PMB. Fungsinya menghentikan penerbitan tagihan individual berikutnya; tagihan dan pembayaran yang telah ada tetap tersimpan.

## Navigasi calon di HP

Tombol hamburger membuka sidebar calon yang berisi Akun dan Keluar, selain empat menu di navigasi bawah. Menu tertutup tidak dapat difokuskan. Escape menutup menu dan mengembalikan fokus. Header menjaga ruang tombol Keluar agar tetap dapat diklik pada layar 320/390 px, termasuk nama akun panjang.

## Uji

- `scripts/check-koreksi-tarif-khusus.mjs`: pratinjau tanpa mutasi, fingerprint/konfirmasi, koreksi naik/turun pada tagihan lunas dan kredit parsial, konservasi saldo, memo/transaksi lama, biaya daftar tetap, aktivasi NIM, periode lanjutan, pembatasan peran, write guard, CAS sinkronisasi memo.
- `scripts/check-koreksi-tarif-api.cjs`: Admin aktif, penolakan Operator/Calon/anonim, batas input, PDF valid/tidak valid/aktif, konflik data, sanitasi galat internal.
- `scripts/check-tarif-khusus-ui.cjs`: formulir/pratinjau/konfirmasi/simpan 390/1440 px, penghapusan pratinjau usang, penjelasan kelulusan, header/hamburger/logout calon 320/390 px.
- `scripts/check-individual-accepted-lock.mjs`: jalur penetapan awal tetap terkunci setelah diterima; koreksi melalui jalur khusus terpisah.

Uji memakai simulasi; tidak mengganti tarif, pembayaran, atau memo calon yang sudah ada di produksi.
