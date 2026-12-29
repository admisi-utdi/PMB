# Audit NIM

Menu **Proses PMB → Audit NIM**, tepat di bawah **NIM**, tersedia untuk Admin. Halaman ini hanya membaca data dan tidak menerbitkan, mengubah, mencadangkan, atau melepaskan nomor.

- Tab mengikuti semua prodi di master, termasuk S2.
- Pilihan tahun akademik memisahkan cohort. Seluruh gelombang/semester pada tahun yang sama memakai peta urutan yang sama, sesuai prefix NIM.
- Tampil 20 **urutan** per halaman. Rentang awal 001–035. Urutan tertinggi 036 memperluas rentang menjadi 045, 046 menjadi 055, dan seterusnya, maksimal 999 sesuai format tiga digit urutan.
- Kelas pagi dan karyawan berbagi urutan. Nomor kosong belum mempunyai digit kelas; halaman tidak mengarang NIM lengkap untuk slot kosong.
- **Terpakai**: NIM berlaku, disertai nama, nomor pendaftaran dan kelas.
- **Kosong**: belum dialokasikan atau sudah dilepas dan dapat digunakan ulang. Riwayat pelepasan tetap dapat dibuka.
- **Dicadangkan · koreksi**: NIM lama tersimpan akibat koreksi penerimaan dan tidak boleh dianggap sebagai urutan bebas.
- **Periksa benturan**: lebih dari satu NIM berlaku pada satu urutan bersama, atau ada NIM berlaku sekaligus catatan pencadangan pada urutan itu.
- **Riwayat** menampilkan seluruh catatan pada urutan, termasuk pemilik lama setelah nomor dipakai ulang. Nama mengikuti data pendaftar saat ini.
- Nomor dengan format/urutan di luar pola ditampilkan sebagai temuan terpisah.
- **Muat ulang** mengambil snapshot baru dan mempertahankan tab/tahun yang dipilih. Waktu snapshot ditampilkan agar audit tidak dianggap sebagai data yang terus berubah otomatis.

RPC `audit_urutan_nim_pmb` dibatasi Admin aktif. Calon, Operator dan anonim tidak dapat membaca audit melalui RPC. Fungsi tidak melakukan penulisan.

Migrasi: `20261229065953_audit_urutan_nim_admin.sql`.

Uji: `scripts/check-audit-nim.cjs`, `scripts/check-audit-nim-db.mjs`, `scripts/check-audit-nim-ui.cjs`. Termasuk batas 35/36/45/46/999, kelas bersama, nomor dilepas/dipakai ulang/dicadangkan, pembatasan akses, pemisahan tahun/prodi, serta HP/desktop.
